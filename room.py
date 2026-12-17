"""房间、游戏循环与用于渲染的状态。"""
from collections import deque
import json, math, secrets, threading, time
from config import (WIDTH, HEIGHT, MAX_PLAYERS, TEAM_CAPACITY, TEAMS, ROLES, MODE_LABELS,
    MATCH_SECONDS, PLAYER_TIMEOUT, PLAYER_SPEED, DASH_DISTANCE, DASH_COOLDOWN,
    DODGE_IFRAME, ENERGY_REGEN)
from player import Player
from rules.combat import strike
from rules.core import EnergyCore
from rules.flow import flow_for

def json_bytes(value):
    return json.dumps(value, ensure_ascii=False, separators=(",", ":")).encode("utf-8")


class Arena:
    """在持有 lock 时读取和更新状态。测试可传入固定时钟。"""
    def __init__(self, features=(), core=False, flow=False):
        self.features = tuple(features)
        self.core = EnergyCore() if core else None
        self.flow = bool(flow)
        self.team_scores = {}
        self.lock = threading.Lock()
        self.players = {}
        self.serial = self.revision = self.event_id = 0
        self.mode = "join"
        self.ends_at = None
        self.finished = False
        self.results = []
        self.effects = []
        self.log = deque(maxlen=60)
        self._payload = b""
        self.publish(time.monotonic())

    def event(self, kind, **data):
        self.event_id += 1
        self.log.appendleft({"id": self.event_id, "kind": kind, **data})

    def effect(self, kind, now, x, y, role, angle=0, label="", damage=0, pid=0):
        # fx 前 6 项与旧协议一致；label/damage 供技能命中飘字使用；
        # 第 9 项 pid 让前端把「挥击弧 / 施法特效 / 被动光环」钉在当前角色身上，
        # 角色移动后特效跟着走，不会留在原地。
        self.effects.append((kind, now, round(x), round(y), role,
                             round(angle, 2), label, damage, int(pid or 0)))

    def expire(self, now):
        for token, participant in list(self.players.items()):
            if now - participant.seen >= PLAYER_TIMEOUT:
                self.leave(token, now, "超时")

    def join(self, name, role, now, team):
        if team not in TEAMS:
            raise ValueError("请选择小组。")
        self.expire(now)
        if sum(p.team == team for p in self.players.values()) >= TEAM_CAPACITY:
            raise ValueError("这一组已满。")
        if len(self.players) >= MAX_PLAYERS:
            raise ValueError("房间已有 30 人，可以打开观战页。")
        if any(p.name.casefold() == name.casefold() for p in self.players.values()):
            raise ValueError("这个昵称已经在场，请换一个。")
        used = {p.slot for p in self.players.values()}
        slot = next(i for i in range(MAX_PLAYERS) if i not in used)
        self.serial += 1
        token = secrets.token_urlsafe(18)
        p = Player(self.serial, name, role, slot, now)
        p.team = team
        p.spawn(now)
        if not self.finished:
            self.team_scores.setdefault(team, 0)
        self.players[token] = p
        self.effect("spawn", now, p.x, p.y, role, 0, ROLES[role][0], pid=p.id)
        self.event("join", player=name, player_id=p.id, role=ROLES[role][0], team=team)
        self.publish(now)
        return token, p.id

    def leave(self, token, now, reason):
        p = self.players.pop(token)
        for rule in self.features:
            hook = getattr(rule, "drop_player", None)
            if hook:
                hook(p.id)
        if p.hp:
            self.effect("leave", now, p.x, p.y, p.role, pid=p.id)
        self.event("leave", player=p.name, player_id=p.id, reason=reason)
        self.publish(now)

    def submit(self, token, seq, dx, dy, attack, now, dash=False, skill=None, ult=False):
        p = self.players[token]
        p.seen = now
        if seq <= p.seq:
            return
        p.seq = seq
        was_moving = (p.dx, p.dy) != (dx, dy)
        p.dx, p.dy = dx, dy
        p.attack = p.attack or attack
        p.dash = p.dash or dash
        if skill is not None:
            p.skill = skill
        if ult:
            p.ult = True
        if was_moving and (dx or dy) and self.mode != "join" and not self.finished:
            self.event("move", player=p.name, dx=dx, dy=dy, seq=seq)

    def set_mode(self, mode, now, seconds=None):
        self.mode = mode
        self.finished = False
        self.results = []
        # 教师可以自定义本轮时长（30–900 秒），默认 180 秒。
        if mode == "match":
            length = MATCH_SECONDS if seconds is None else max(30, min(900, int(seconds)))
            self.ends_at = now + length
        else:
            self.ends_at = None
        self.effects.clear()
        if mode in {"combat", "match"}:
            self.team_scores = {p.team: 0 for p in self.players.values()}
        for rule in self.features:
            rule.reset(now)
        if self.core:
            self.core.reset(now)
        for p in self.players.values():
            p.dx, p.dy, p.attack, p.dash = 0, 0, False, False
            p.clear_modes()
            if mode in {"combat", "match"}:
                p.score = 0
                p.spawn(now)
                self.effect("spawn", now, p.x, p.y, p.role, 0, ROLES[p.role][0],
                            pid=p.id)
        self.event("mode", label=MODE_LABELS[mode],
                   seconds=None if self.ends_at is None else round(self.ends_at-now))
        self.publish(now)

    def step(self, now, dt):
        self.expire(now)
        self.effects = [e for e in self.effects if now - e[1] < .68]
        if self.ends_at is not None and not self.finished and now >= self.ends_at:
            self.finished = True
            self.results = sorted(
                [[p.name, p.role, p.score] for p in self.players.values()], key=lambda e: -e[2])
            self.event("round_end")
            for rule in self.features:
                hook = getattr(rule, "on_round_end", None)
                if hook:
                    hook(self, now)
        if self.mode == "join" or self.finished:
            for p in self.players.values():
                p.attack = p.dash = False
            self.publish(now)
            return
        players = list(self.players.values())
        combat = self.mode in {"combat", "match"}
        for p in players:
            if not p.hp:
                if now < p.revive_at:
                    p.attack = p.dash = False
                    continue
                p.spawn(now)
                self.effect("spawn", now, p.x, p.y, p.role, 0, ROLES[p.role][0],
                            pid=p.id)
            dx, dy = (p.dx, p.dy) if now - p.seen < .65 else (0, 0)
            if now < p.stun_until:
                dx = dy = 0                      # 昏迷/定身：不能移动
            magnitude = max(1.0, math.hypot(dx, dy))
            if dx or dy:
                p.last_direction = (dx, dy)
            if dx:
                p.facing = 1 if dx > 0 else -1
            speed = p.move_speed(now)
            shift_x = dx * speed * dt / magnitude
            shift_y = dy * speed * dt / magnitude
            dashing, p.dash = p.dash, False
            if combat and dashing and now >= p.dash_ready_at and now >= p.stun_until:
                dash_x, dash_y = p.last_direction
                dash_magnitude = math.hypot(dash_x, dash_y)
                distance = p.dash_distance()
                shift_x += dash_x * distance / dash_magnitude
                shift_y += dash_y * distance / dash_magnitude
                p.dash_ready_at = now + p.dash_cooldown(now)
                # 闪避给一小段无敌窗口：锁定弹飞到时按 K 可躲开。
                p.invuln_until = max(p.invuln_until, now + DODGE_IFRAME)
                self.effect("dash", now, p.x, p.y-12, p.role,
                            math.atan2(dash_y, dash_x), pid=p.id)
                self.event("dash", player=p.name, dx=dash_x, dy=dash_y,
                           dodge=round(DODGE_IFRAME, 2))
                p.on_dash(self, now)
                for rule in self.features:
                    hook = getattr(rule, "on_dash", None)
                    if hook:
                        hook(self, p, now)
            p.x = max(70, min(WIDTH - 70, p.x + shift_x))
            p.y = max(54, min(HEIGHT - 44, p.y + shift_y))
            p.tick_buffs(self, now, dt)
        for p in players:
            slot, p.skill = p.skill, None
            # 连招缓冲：冷却刚好的那一步自动把记住的技能放出去。
            if slot is None and p.skill_buffer:
                buffered, expire = p.skill_buffer
                if now <= expire and now >= p.skill_ready[buffered]:
                    slot = buffered
                    p.skill_buffer = None
                elif now > expire:
                    p.skill_buffer = None
            if slot is not None and p.hp and combat:
                for rule in self.features:
                    hook = getattr(rule, "on_skill", None)
                    if hook:
                        hook(self, p, slot, now)
                        break
        for p in players:
            pressed, p.attack = p.attack, False
            if pressed:
                # 普攻也做 0.22 秒预输入：冷却差一点时按键不会白按。
                p.attack_buffer_until = now + .22
            if p.hp and combat and now >= p.cooldown and now >= p.stun_until \
                    and (pressed or now <= p.attack_buffer_until):
                strike(self, p, players, now)
                p.attack_buffer_until = 0
        for p in players:
            ultimate, p.ult = p.ult, False
            if ultimate and p.hp and combat:
                for rule in self.features:
                    hook = getattr(rule, "on_ult", None)
                    if hook:
                        hook(self, p, now)
                        break
        if combat:
            # 大招能量：打人/挨打会充能；不打架时也慢慢自动回复（约 60 秒满）。
            for p in players:
                if p.hp:
                    p.energy = min(100.0, p.energy + ENERGY_REGEN * max(0.0, dt))
            for rule in self.features:
                rule.tick(self, now, dt)
            if self.core:
                self.core.tick(self, now, dt)
        self.publish(now)

    def publish(self, now):
        self.revision += 1
        # 状态表只发渲染当前画面需要的字段。
        roster = [[p.id, p.name, p.role, round(p.x), round(p.y), p.hp, p.score,
                   p.facing, int(now < p.shield_until), p.team, p.bonus_damage,
                   p.attack_damage(), p.max_hp] for p in self.players.values()]
        effects = [[kind, round(now-stamp,3), x, y, role, angle, label, damage, pid]
                   for kind, stamp, x, y, role, angle, label, damage, pid in self.effects]
        for rule in self.features:
            bind = getattr(rule, "bind", None)
            if bind:
                bind(list(self.players.values()))
        features = {rule.key: rule.snapshot() for rule in self.features}
        if self.core:
            features["core"] = self.core.snapshot(now)
        if self.flow:
            features["flow"] = [[p.id, p.buff_stacks("flow", now),
                                 flow_for(p.role)["key"], flow_for(p.role)["name"]]
                                for p in self.players.values()
                                if p.buff_stacks("flow", now) > 0]
        # 被动状态：只发剩余秒数与层数，名称/颜色走 /api/info 的静态表。
        features["buffs"] = [[p.id, p.buff_snapshot(now)]
                             for p in self.players.values() if p.buffs]
        self._payload = json_bytes({
            "rev": self.revision, "mode": self.mode, "players": roster, "fx": effects,
            "finished": self.finished,
            "results": self.results,
            "teams": sorted([[team, TEAMS[team], score] for team, score in self.team_scores.items()], key=lambda x:(-x[2],x[0])),
            "features": features,
            "seconds": None if self.ends_at is None else max(0, math.ceil(self.ends_at-now)),
        })



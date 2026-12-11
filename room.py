"""房间、游戏循环与用于渲染的状态。"""
from collections import deque
import json, math, secrets, threading, time
from config import (WIDTH, HEIGHT, MAX_PLAYERS, TEAM_CAPACITY, TEAMS, ROLES, MODE_LABELS,
    MATCH_SECONDS, PLAYER_SPEED, DASH_DISTANCE, DASH_COOLDOWN,
    IFRAME_SEC, HITSTUN_SEC, HITSTUN_MOVE_FACTOR, SPEED_FLOOR, ENERGY_START,
    READY_COUNTDOWN, PLAYER_AWAY_SECONDS, PLAYER_REMOVE_SECONDS, ULT_COOLDOWN)
from player import Player
from rules.combat import strike, effective, ultimate_dash
from rules.shrink import inside as zone_inside
import rules.ultimates as ult
import rules.hero_abilities as hero_abilities

def json_bytes(value):
    return json.dumps(value, ensure_ascii=False, separators=(",", ":")).encode("utf-8")


class Arena:
    """在持有 lock 时读取和更新状态。测试可传入固定时钟。"""
    def __init__(self, features=()):
        self.features = tuple(features)
        self.team_scores = {}
        self.lock = threading.Lock()
        self.players = {}
        self.serial = self.revision = self.event_id = 0
        self.mode = "join"
        self.ends_at = None
        self.finished = False
        self.results = []
        self.mvp = None
        self.ready_at = {}       # token -> 准备时刻
        self.starts_at = None    # 全员就绪后的倒计时起点
        self.effects = []
        self.traps = []  # 新增 10 人：绊摔陷阱，回合重置时清空。
        self.fx_seq = 0  # 特效唯一序号：前端用它去重，避免 poll 重包时同一音效重复播放。
        self.log = deque(maxlen=60)
        self._payload = b""
        self.publish(time.monotonic())

    def event(self, kind, **data):
        self.event_id += 1
        self.log.appendleft({"id": self.event_id, "kind": kind, **data})

    def effect(self, kind, now, x, y, role, angle=0, data=None):
        self.fx_seq += 1
        self.effects.append((kind, now, round(x), round(y), role, round(angle, 2), data, self.fx_seq))

    def expire(self, now):
        # 两段式超时：先标记离线（席位还在，回来接着玩），长时间不动才释放席位。
        for token, participant in list(self.players.items()):
            idle = now - participant.seen
            if idle >= PLAYER_REMOVE_SECONDS:
                self.leave(token, now, "长期离线")
            elif idle >= PLAYER_AWAY_SECONDS and not participant.away:
                participant.away = True
                self.ready_at.pop(token, None)  # 离线者不算准备，回来要重新准备
                self.event("away", player=participant.name)
                self.recompute_ready(now)
            elif idle < PLAYER_AWAY_SECONDS and participant.away:
                participant.away = False
                self.event("back", player=participant.name)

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
        self.effect("spawn", now, p.x, p.y, role)
        self.event("join", player=name, player_id=p.id, role=ROLES[role][0], team=team)
        # 准备阶段有人中途加入：他没准备，必须取消已启动的倒计时。
        if self.mode == "ready" and not self.finished:
            self.recompute_ready(now)
        self.publish(now)
        return token, p.id

    def leave(self, token, now, reason):
        p = self.players.pop(token)
        self.ready_at.pop(token, None)
        if p.hp:
            self.effect("leave", now, p.x, p.y, p.role)
        self.event("leave", player=p.name, player_id=p.id, reason=reason)
        # 有人中途退出，就绪人数可能刚刚达标或不再达标，重算倒计时。
        if self.mode == "ready" and not self.finished:
            self.recompute_ready(now)
        self.publish(now)

    def set_ready(self, token, now, ready=True):
        """玩家切换准备状态。返回 (是否成功, 结果说明)。"""
        if self.mode != "ready" or self.finished:
            return False, "当前不是准备阶段。"
        p = self.players.get(token)
        if p is None:
            return False, "席位已释放，请重新加入。"
        if ready:
            if token in self.ready_at:
                return True, "已就绪"
            self.ready_at[token] = now
            self.event("ready", player=p.name)
        else:
            self.ready_at.pop(token, None)
            self.event("unready", player=p.name)
        self.recompute_ready(now)
        self.publish(now)
        return True, "已就绪" if ready else "已取消准备"

    def recompute_ready(self, now):
        """全员就绪则启动倒计时；有人反悔则取消倒计时。"""
        if self.mode != "ready" or self.finished:
            return
        seated = list(self.players.values())
        all_ready = bool(seated) and all(t in self.ready_at for t in self.players)
        if all_ready and self.starts_at is None:
            self.starts_at = now + READY_COUNTDOWN
            self.event("ready_all", count=len(seated))
        elif not all_ready:
            self.starts_at = None

    def force_start(self, now):
        """教师兜底：跳过准备直接开赛。"""
        if self.mode != "ready":
            return False
        self.event("force_start", count=len(self.ready_at), total=len(self.players))
        self.set_mode("match", now)
        return True

    def submit(self, token, seq, dx, dy, attack, now, dash=False, skill=False):
        p = self.players[token]
        p.seen = now
        if seq <= p.seq:
            return
        p.seq = seq
        was_moving = (p.dx, p.dy) != (dx, dy)
        p.dx, p.dy = dx, dy
        p.attack = p.attack or attack
        p.dash = p.dash or dash
        p.skill = p.skill or skill
        if was_moving and (dx or dy) and self.mode != "join" and not self.finished:
            self.event("move", player=p.name, dx=dx, dy=dy, seq=seq)

    def set_mode(self, mode, now):
        self.mode = mode
        self.finished = False
        self.results = []
        self.mvp = None
        self.ends_at = now + MATCH_SECONDS if mode == "match" else None
        self.starts_at = None
        self.ready_at.clear()
        self.effects.clear()
        self.traps.clear()
        if mode in {"combat", "match"}:
            self.team_scores = {p.team: 0 for p in self.players.values()}
        elif mode == "ready":
            # 准备阶段重置分数与统计，但不是新回合——计时还没开始。
            self.team_scores = {p.team: 0 for p in self.players.values()}
        for rule in self.features:
            rule.reset(now)
        for p in self.players.values():
            p.dx, p.dy, p.attack, p.dash, p.skill = 0, 0, False, False, False
            p.invuln_until = p.stun_until = p.skill_until = 0
            p.skill_ready_at = now + ULT_COOLDOWN  # 开局先等 20s，再用宝箱/充能加速
            p.guard_armed = False
            p.ult_active = False
            p.energy = ENERGY_START  # 回合重置到开局能量
            p.damage_dealt = 0
            if mode in {"combat", "match", "ready"}:
                p.score = 0
                p.spawn(now)
                # 后期圈缩到出生点之外时，把复活点挪到圈内——否则复活即连续被毒死。
                for rule in self.features:
                    if hasattr(rule, "clamp_into"):
                        p.x, p.y = rule.clamp_into(p.x, p.y)
                self.effect("spawn", now, p.x, p.y, p.role)
        self.event("mode", label=MODE_LABELS[mode])
        self.publish(now)

    def step(self, now, dt):
        self.expire(now)
        self.effects = [e for e in self.effects if now - e[1] < .68]
        # 全员准备后倒计时到点：自动进入 match。走 set_mode 保证重置干净。
        if self.mode == "ready" and self.starts_at is not None and now >= self.starts_at:
            self.set_mode("match", now)
        if self.ends_at is not None and not self.finished and now >= self.ends_at:
            self.finished = True
            self.results = sorted(
                [[p.name, p.role, p.score] for p in self.players.values()], key=lambda e: -e[2])
            # MVP：优先击倒数，同分比造成伤害——两个维度都在记，不引入新统计。
            best = max(self.players.values(),
                       key=lambda p: (p.score, p.damage_dealt), default=None)
            self.mvp = ([best.name, best.role, best.score, best.damage_dealt]
                        if best else None)
            self.event("round_end", mvp=best.name if best else None)
        if self.mode in {"join", "ready"} or self.finished:
            for p in self.players.values():
                p.attack = p.dash = p.skill = False
            self.publish(now)
            return
        players = list(self.players.values())
        combat = self.mode in {"combat", "match"}
        dashed = set()
        if combat:
            ult.tick(self, now)  # 抓取跟随/释放：先于位移，避免新状态滞后一帧
            hero_abilities.tick(self, now, min(.12, dt))
        for p in players:
            if not p.hp:
                if now < p.revive_at:
                    p.attack = p.dash = p.skill = False
                    continue
                p.spawn(now)
                # 后期圈缩到出生点之外时，把复活点挪到圈内——否则复活即连续被毒死。
                for rule in self.features:
                    if hasattr(rule, "clamp_into"):
                        p.x, p.y = rule.clamp_into(p.x, p.y)
                self.effect("spawn", now, p.x, p.y, p.role)
            # Q 只放大招：计时制，20s 保底；能量只用来缩短冷却。
            # 取消小技能——用户判定两级技能没必要存在。
            pressed_skill, p.skill = p.skill, False
            if pressed_skill and p.hp and combat and now >= p.skill_ready_at and now >= p.stun_until:
                base = ROLES[p.role][3]["skill"]
                cfg = {**base, **base.get("ultimate", {})}
                p.energy = 0  # 释放后能量清零，下一轮重新加速
                p.ult_active = True
                p.skill_ready_at = now + ULT_COOLDOWN
                p.skill_until = now + cfg["duration"]
                self.effect("skill", now, p.x, p.y-20, p.role, 0,
                            {"scheme": cfg.get("scheme"), "kind": cfg.get("kind")})
                self.event("ultimate", player=p.name, skill=cfg["name"], role=p.role)
                # 新增 10 人的全新大招：不走旧 6 招的 scheme 分支。
                if cfg.get("kind"):
                    hero_abilities.cast(self, p, players, now, cfg)
                scheme = cfg.get("scheme")
                if cfg.get("dash_dist"):
                    # 位移型：突刺 + 路径命中，本 tick 跳过常规位移避免双重移动。
                    sx_trail, sy_trail = p.x, p.y
                    ultimate_dash(self, p, players, now, cfg)
                    dashed.add(p.id)
                    if scheme == "trail":
                        trail = next((r for r in self.features if r.key == "trails"), None)
                        if trail:
                            trail.add(now, sx_trail, sy_trail, p.x, p.y, cfg, p.id, p.team)
                            self.effect("trail", now, p.x, p.y, p.role, 0,
                                        {"life": cfg["trail_life"]})
                    if scheme == "mark":
                        cfg = {**cfg, "mark_team": p.team}
                        # 只标记这次冲膝命中路径上的对手，不是全场挂标记。
                        for other in players:
                            if (other.team != p.team and other.hp
                                    and now >= other.shield_until
                                    and math.hypot(other.x-p.x, other.y-p.y) <= 200):
                                ult.mark_target(self, other, now, cfg)
                if scheme == "charge":
                    p.charge_start = now
                    self.effect("charge", now, p.x, p.y-20, p.role)
                if scheme == "roll":
                    ult.setup_roll(p, cfg, now)
                    dashed.add(p.id)
                if scheme == "throw":
                    target = min((o for o in players if o.team != p.team and o.hp
                                  and now >= o.shield_until
                                  and math.hypot(o.x-p.x, o.y-p.y) <= cfg["grab_range"]),
                                 key=lambda o: math.hypot(o.x-p.x, o.y-p.y), default=None)
                    if target:
                        ult.setup_grab(p, target, now, cfg)
                        self.effect("grab", now, p.x, p.y-20, p.role, 0,
                                    {"target": target.id})
                        self.event("grab", player=p.name, target=target.name)
            # 技能期结束清大招标记，避免过期的大招规则残留。
            if p.ult_active and now >= p.skill_until:
                p.ult_active = False
            if combat and p.hp:
                cfg = {**ROLES[p.role][3]["skill"],
                       **ROLES[p.role][3]["skill"].get("ultimate", {})} if p.ult_active else None
                if cfg and cfg.get("scheme") == "roll" and ult.roll_step(self, p, players, now, cfg):
                    dashed.add(p.id)
                if cfg and cfg.get("scheme") == "charge":
                    ult.charge_step(self, p, players, now, cfg)
                if cfg and cfg.get("scheme") == "throw":
                    ult.throw_step(self, p, players, now, cfg)
            dx, dy = (p.dx, p.dy) if now - p.seen < .65 else (0, 0)
            magnitude = max(1.0, math.hypot(dx, dy))
            if dx or dy:
                p.last_direction = (dx, dy)
            if dx:
                p.facing = 1 if dx > 0 else -1
            # 硬直期间移动减速，但不锁死：30 人混战里站桩等于被围殴。
            # 四层移速叠加：硬直 × 武器 × 技能 × 地形，最后 clamp 防站桩。
            _, _, _, move_mult, _ = effective(p, now)
            zone_mult = 1.0
            for rule in self.features:
                if hasattr(rule, "speed_at"):
                    zone_mult *= rule.speed_at(p.x, p.y)
            total_mult = max(SPEED_FLOOR,
                             (HITSTUN_MOVE_FACTOR if now < p.stun_until else 1) * move_mult * zone_mult)
            speed = PLAYER_SPEED * total_mult
            shift_x = dx * speed * dt / magnitude
            shift_y = dy * speed * dt / magnitude
            dashing, p.dash = p.dash, False
            # 大招期禁用闪避，避免突刺 + 闪避双重位移飞出场地。
            if (combat and dashing and not p.ult_active and p.id not in dashed
                    and now >= p.dash_ready_at and now >= p.stun_until):
                dash_x, dash_y = p.last_direction
                dash_magnitude = math.hypot(dash_x, dash_y)
                shift_x += dash_x * DASH_DISTANCE / dash_magnitude
                shift_y += dash_y * DASH_DISTANCE / dash_magnitude
                p.dash_ready_at = now + DASH_COOLDOWN
                p.invuln_until = now + IFRAME_SEC
                self.effect("dash", now, p.x, p.y-12, p.role, math.atan2(dash_y, dash_x))
                self.event("dash", player=p.name, dx=dash_x, dy=dash_y)
                hero_abilities.on_dash(p, now)
            if p.id not in dashed:
                p.x = max(70, min(WIDTH - 70, p.x + shift_x))
                p.y = max(54, min(HEIGHT - 44, p.y + shift_y))
        for p in players:
            pressed, p.attack = p.attack, False
            # 重拳蓄力期间按 J 提前释放（赌快放）；否则走普通攻击。
            if pressed and p.hp and p.charge_start >= 0:
                cfg = {**ROLES[p.role][3]["skill"],
                       **ROLES[p.role][3]["skill"].get("ultimate", {})}
                ult.release_charge(self, p, players, now, cfg,
                                   (now-p.charge_start)/cfg.get("charge_full", .8))
                continue
            if pressed and p.hp and combat and now >= p.cooldown and now >= p.stun_until:
                strike(self, p, players, now)
        if combat:
            for rule in self.features:
                rule.tick(self, now)
        self.publish(now)

    def publish(self, now):
        self.revision += 1
        # 状态表只发渲染当前画面需要的字段。
        shrink = next((r for r in self.features if r.key == "shrink"), None)
        roster = [[p.id, p.name, p.role, round(p.x), round(p.y), p.hp, p.score,
                   p.facing, int(now < p.shield_until), p.team, p.bonus_damage,
                   int(now < p.invuln_until),
                   int(now < p.skill_until),
                   round(max(0, p.skill_ready_at - now), 1),
                   int(p.guard_armed),
                   p.energy,
                   int(p.ult_active),
                   int(token in self.ready_at),
                   int(shrink is not None and shrink.dps > 0
                       and not zone_inside(shrink.rect, p.x, p.y)),
                   int(p.away)]
                  for token, p in self.players.items()]
        effects = [[kind, round(now-stamp,3), x, y, role, angle, data, seq]
                   for kind, stamp, x, y, role, angle, data, seq in self.effects]
        self._payload = json_bytes({
            "rev": self.revision, "mode": self.mode, "players": roster, "fx": effects,
            "finished": self.finished,
            "results": self.results,
            "mvp": self.mvp,
            "ready": {"count": len(self.ready_at), "total": len(self.players),
                      "starts_in": None if self.starts_at is None else max(0, round(self.starts_at-now, 1))},
            "teams": sorted([[team, TEAMS[team], score] for team, score in self.team_scores.items()], key=lambda x:(-x[2],x[0])),
            "features": {rule.key: rule.snapshot() for rule in self.features},
            "ult": ult.snapshot(self.players.values(), now),
            "hero": hero_abilities.snapshot(self.players.values(), self.traps, now),
            "seconds": None if self.ends_at is None else max(0, math.ceil(self.ends_at-now)),
        })



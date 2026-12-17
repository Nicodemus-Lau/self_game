"""争夺空投（M28）：预告 → 落地争夺 → 唯一归属。

设计约定
- 落点与落地时间在预告阶段就定下来，整局只保留一处空投；快照里的 remaining
  由服务端按同一个 now 计算，所以两端看到的倒计时和位置一定一致。
- 归属只由服务端判定：客户端只画快照，不发"我抢到了"。
- 唯一得主：进入争夺半径的存活玩家中距离最近者获得；同距按玩家 ID 升序，
  便于复现。一次空投只结算一次，领走后立即离开可争夺状态。
- 倒地（hp == 0）玩家与训练场木人不参与争夺，避免替队友吞掉奖励。
- 无人争夺则到期回收，不发奖励；回收后重新进入预告计时。

三类空投按 config.AIRDROP_ORDER 固定轮换，抢到的东西不一样：
补给续命、军械换长枪、战术给爆发。轮换顺序固定是为了可预期、可复现。
"""
import math
import random

from config import (AIRDROP_FIRST, AIRDROP_INTERVAL, AIRDROP_WARN,
                    AIRDROP_LIFETIME, AIRDROP_RADIUS, AIRDROP_FADE,
                    AIRDROP_MIN_GAP, AIRDROP_KINDS, AIRDROP_ORDER,
                    SKILL_ENERGY_MAX, WEAPONS, WIDTH, HEIGHT)


class AirdropRule:
    key = "airdrop"
    radius = AIRDROP_RADIUS

    def __init__(self, rng=None):
        self.rng = rng or random.Random()
        self.reset(0)

    def reset(self, now):
        self.drop = None
        self.next_spawn = now + AIRDROP_FIRST
        # 轮次计数决定这一局第几处空投是什么类型，切阶段时同步归零。
        self.round = 0

    def _place(self, arena):
        # 尽量落在离所有人都远的位置，免得"空投砸在某人头上"变成白送。
        for _ in range(16):
            x = self.rng.randint(190, WIDTH - 190)
            y = self.rng.randint(130, HEIGHT - 130)
            if all(math.hypot(x - p.x, y - p.y) >= AIRDROP_MIN_GAP
                   for p in arena.players.values()):
                return x, y
        return WIDTH // 2, HEIGHT // 2

    def _spawn(self, arena, now):
        x, y = self._place(arena)
        kind = AIRDROP_ORDER[self.round % len(AIRDROP_ORDER)]
        self.round += 1
        spec = AIRDROP_KINDS[kind]
        self.drop = {"x": x, "y": y, "kind": kind, "phase": "warn",
                     "open_at": now + AIRDROP_WARN,
                     "close_at": now + AIRDROP_WARN + AIRDROP_LIFETIME,
                     "winner": None, "team": None, "settled_at": None}
        arena.event("airdrop_warn", x=x, y=y, warn=AIRDROP_WARN,
                    drop=kind, name=spec["name"])

    def _grant(self, arena, drop, player, now):
        """把这一处空投的奖励结算给唯一得主，并发布事件。"""
        spec = AIRDROP_KINDS[drop["kind"]]
        healed = min(spec["heal"], player.max_hp - player.hp)
        player.hp += healed
        gain = min(spec["energy"], SKILL_ENERGY_MAX - player.energy)
        player.energy = min(SKILL_ENERGY_MAX, player.energy + spec["energy"])
        if spec["weapon"]:
            # 军械空投直接换枪：与箱子掉落写同一组字段，攻击结算无需改动。
            player.weapon = spec["weapon"]
            player.weapon_uses = WEAPONS[spec["weapon"]]["uses"]
            player.bonus_damage = WEAPONS[spec["weapon"]]["damage"]
        if spec["boost"]:
            # 与加速带共用 speed_boost / boost_until，移速计算不必新增分支。
            player.speed_boost = spec["boost"]
            player.boost_until = now + spec["boost_time"]
        drop.update(phase="claimed", winner=player.name, team=player.team,
                    settled_at=now)
        # 复用拾取类光效：在落点飘出本次充能值，玩家能看懂"捡了就有能量"。
        arena.effect("pickup", now, drop["x"], drop["y"], player.role,
                     0, 1, .68, gain)
        arena.event("airdrop", player=player.name, team=player.team,
                    drop=drop["kind"], name=spec["name"],
                    healed=healed, energy=gain, weapon=spec["weapon"],
                    x=drop["x"], y=drop["y"])

    def tick(self, arena, now):
        drop = self.drop
        if drop is None:
            if now >= self.next_spawn:
                self._spawn(arena, now)
            return

        if drop["phase"] == "warn":
            if now >= drop["open_at"]:
                drop["phase"] = "open"
                arena.effect("airdrop", now, drop["x"], drop["y"], 0, 0, 1, .9)
                arena.event("airdrop_open", x=drop["x"], y=drop["y"],
                            drop=drop["kind"],
                            name=AIRDROP_KINDS[drop["kind"]]["name"])
            return

        if drop["phase"] == "open":
            near = [(math.hypot(p.x - drop["x"], p.y - drop["y"]), p.id, p)
                    for p in arena.players.values()
                    if p.hp and not p.is_dummy]
            near = [row for row in near if row[0] <= self.radius]
            if near:
                self._grant(arena, drop, min(near, key=lambda row: (row[0], row[1]))[2], now)
            elif now >= drop["close_at"]:
                drop.update(phase="expired", settled_at=now)
                arena.event("airdrop_expired", x=drop["x"], y=drop["y"],
                            drop=drop["kind"],
                            name=AIRDROP_KINDS[drop["kind"]]["name"])
            return

        # claimed / expired：留一小段给两端看结果，随后回收并重新计时。
        if drop["settled_at"] is not None and now >= drop["settled_at"] + AIRDROP_FADE:
            self.drop = None
            self.next_spawn = now + AIRDROP_INTERVAL

    def on_attack(self, arena, player, now):
        # 空投只做拾取，不拦截攻击。
        return False

    def snapshot(self, now=0):
        drop = self.drop
        if not drop:
            return []
        if drop["phase"] == "warn":
            total = AIRDROP_WARN
            left = max(0, min(total, drop["open_at"] - now))
        elif drop["phase"] == "open":
            total = AIRDROP_LIFETIME
            left = max(0, min(total, drop["close_at"] - now))
        else:
            total, left = AIRDROP_FADE, 0.0
        return [{"phase": drop["phase"], "kind": drop["kind"],
                 "name": AIRDROP_KINDS[drop["kind"]]["name"],
                 "x": drop["x"], "y": drop["y"],
                 "r": self.radius, "left": round(left, 2), "total": round(total, 2),
                 "winner": drop["winner"], "team": drop["team"]}]

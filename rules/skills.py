"""Q/E 主动技能：用操作列表描述 12 个技能，避免 12 段重复流程。"""
import math
from types import SimpleNamespace

from config import WIDTH, HEIGHT, DAMAGE
from rules.combat import apply_damage

# 每项：name / cd（秒）/ ops（操作列表）/ hint（中文说明）/ repeat+interval（持续或连击）
SKILLS = [
    {"q": {"name": "连环腿", "cd": 7,  "ops": ["dash:120", "cone:60:140:30"],
           "hint": "突进后扫腿，扇形命中"},
     "e": {"name": "听劲",   "cd": 12, "ops": ["shield:0.8", "heal:8"],
           "hint": "短暂无敌并回血"}},
    {"q": {"name": "旋身斩", "cd": 9,  "ops": ["aoe:110:42", "knock:90"],
           "hint": "周身横扫并击退"},
     "e": {"name": "假身",   "cd": 14, "ops": ["dash:200", "shield:0.5"],
           "hint": "长距离闪身，短暂无敌"}},
    {"q": {"name": "组合拳", "cd": 8,  "ops": ["cone:70:80:20"], "repeat": 3, "interval": .12,
           "hint": "0.12 秒间隔连打三拳"},
     "e": {"name": "摇闪",   "cd": 11, "ops": ["dash:90", "heal:10"],
           "hint": "侧闪并回血"}},
    {"q": {"name": "回旋踢", "cd": 8,  "ops": ["cone:110:150:50", "knock:90"],
           "hint": "大角度回旋踢并击退"},
     "e": {"name": "金鸡独立", "cd": 15, "ops": ["aoe:90:35", "shield:1.2"],
           "hint": "周身踢击并获得较长无敌"}},
    {"q": {"name": "飞身扑击", "cd": 10, "ops": ["charge:240:38:1.0"],
           "hint": "突进到终点并震晕命中者"},
     "e": {"name": "锁技",   "cd": 13, "ops": ["root:1.2", "aoe:50:14"],
           "repeat": 3, "interval": .4, "hint": "定身并按每秒 14 点持续压制"}},
    {"q": {"name": "肘击",   "cd": 6,  "ops": ["cone:45:55:54"],
           "hint": "近距离高伤肘击"},
     "e": {"name": "扫腿",   "cd": 10, "ops": ["cone:70:110:26", "slow:0.45:2"],
           "hint": "扇形命中后减速 45%"}},
]


class SkillsRule:
    key = "skills"

    def __init__(self):
        self.reset(0)

    def reset(self, now):
        self.pending = []
        self.now = now
        self.cast_seq = 0
        self.last_cast = None
        self._players = ()

    def cooldown(self, player, slot):
        base = SKILLS[player.role]["qe"[slot]]["cd"]
        focus = min(3, player.up.get("focus", 0))
        return max(.5, base * (1 - .12 * focus))

    def on_skill(self, arena, player, slot, now):
        self.now = now
        if arena.finished or arena.mode not in {"combat", "match"}:
            return False
        if type(slot) is not int or slot not in (0, 1):
            return False
        if now < player.stun_until:
            arena.event("skill_blocked", player=player.name, reason="昏迷")
            return False
        remain = player.skill_ready[slot] - now
        if remain > 0:
            arena.event("skill_wait", player=player.name, slot=slot, remain=round(remain, 1))
            return False
        spec = SKILLS[player.role]["qe"[slot]]
        player.skill_ready[slot] = now + self.cooldown(player, slot)
        player.skill_name = spec["name"]
        direction = math.pi if player.facing < 0 else 0.0
        arena.effect("skill", now, player.x, player.y - 20, player.role, direction)
        arena.event("skill", player=player.name, name=spec["name"], slot=slot,
                    cd=round(self.cooldown(player, slot), 1))
        self.cast_seq += 1
        self.last_cast = [player.id, spec["name"], self.cast_seq]
        self._run(arena, player, spec["ops"], now, self._bonus(player), None)
        repeats = spec.get("repeat", 1)
        for step in range(1, repeats):
            self.pending.append({"at": now + step * spec.get("interval", .12),
                                 "pid": player.id, "ops": spec["ops"],
                                 "bonus": self._bonus(player), "role": player.role})
        return True

    def _bonus(self, player):
        # 秘技 +12% / 层与攻击强化共同加到技能表伤害上，武器不参与技能伤害。
        return player.attack_damage(kind="skill") - DAMAGE

    def _run(self, arena, actor, ops, now, bonus, targets):
        context = {"targets": targets or []}
        for op in ops:
            parts = op.split(":")
            name, args = parts[0], [float(x) for x in parts[1:]]
            if name == "dash":
                self._dash(arena, actor, args[0])
            elif name == "aoe":
                context["targets"] = self._hit(arena, actor, args[0], args[1], now, bonus, "aoe")
            elif name == "cone":  # cone:角度:距离:伤害
                context["targets"] = self._hit(arena, actor, args[1], args[2], now, bonus,
                                               "cone", angle=args[0])
            elif name == "charge":
                self._dash(arena, actor, args[0])
                context["targets"] = self._hit(arena, actor, 50, args[1], now, bonus,
                                               "charge")
                if args[2]:
                    for target in context["targets"]:
                        target.stun_until = max(target.stun_until, now + args[2])
            elif name == "bolt":
                self._bolt(arena, actor, args, now, bonus)
            elif name == "self_buff":
                self._buff(actor, args, now)
            elif name == "heal":
                actor.hp = min(actor.max_hp, actor.hp + int(args[0]))
            elif name == "shield":
                actor.invuln_until = max(actor.invuln_until, now + args[0])
                arena.effect("shield", now, actor.x, actor.y - 16, actor.role)
            elif name == "slow":
                for target in context["targets"]:
                    target.slow_ratio = max(target.slow_ratio, args[0])
                    target.slow_until = max(target.slow_until, now + args[1])
            elif name == "root":
                for target in context["targets"]:
                    target.stun_until = max(target.stun_until, now + args[0])
            elif name == "knock":
                for target in context["targets"]:
                    self._knock(arena, actor, target, args[0])
        return context["targets"]

    def _dash(self, arena, actor, distance):
        actor.x = max(70, min(WIDTH - 70, actor.x + actor.facing * distance))

    def _hit(self, arena, actor, radius, damage, now, bonus, kind, angle=360, replace=False):
        targets = []
        dummy_rule = next((r for r in arena.features if hasattr(r, "damage_dummy")), None)
        if dummy_rule and dummy_rule.damage_dummy(arena, actor.x, actor.y, radius, now, 1):
            pass
        for target in arena.players.values():
            if target.team == actor.team or not target.hp:
                continue  # 同组免伤，统一走 apply_damage
            dx, dy = target.x - actor.x, target.y - actor.y
            dist = math.hypot(dx, dy)
            if dist > radius:
                continue
            if kind == "cone":
                direction = dx * (1 if actor.facing > 0 else -1)
                if direction < 0 or math.degrees(math.atan2(abs(dy), max(.001, direction))) > angle / 2:
                    continue
            raw = max(4, int(round(damage + bonus)))
            if apply_damage(arena, actor, target, raw, now, kind="skill", distance=dist):
                targets.append(target)
        return targets

    def _bolt(self, arena, actor, args, now, bonus):
        rule = next((r for r in arena.features if getattr(r, "key", None) == "weapons"), None)
        if rule is not None:
            rule.bolt(actor, now, max(4, int(round(args[0] + bonus))), args[1], args[2])

    def _buff(self, actor, args, now):
        field = args[0]
        if field.endswith("_until"):
            setattr(actor, field, max(getattr(actor, field, 0), now + args[1]))
        else:
            setattr(actor, field, args[1])

    def _knock(self, arena, actor, target, distance):
        dx, dy = target.x - actor.x, target.y - actor.y
        size = max(1.0, math.hypot(dx, dy))
        target.x = max(70, min(WIDTH - 70, target.x + dx * distance / size))
        target.y = max(54, min(HEIGHT - 44, target.y + dy * distance / size))

    def drop_player(self, player_id):
        self.pending = [item for item in self.pending if item["pid"] != player_id]

    def on_round_end(self, arena, now):
        self.pending.clear()

    def tick(self, arena, now, dt=0):
        self.now = now
        if arena.finished:
            self.pending.clear()
            return
        remaining = []
        for item in self.pending:
            if now < item["at"]:
                remaining.append(item)
                continue
            actor = next((p for p in arena.players.values() if p.id == item["pid"]), None)
            if actor is None:
                continue
            self._run(arena, actor, item["ops"], now, item["bonus"], None)
        self.pending = remaining

    def snapshot(self):
        return {
            "cd": [[p.id, [round(max(0.0, p.skill_ready[0] - self.now), 1),
                            round(max(0.0, p.skill_ready[1] - self.now), 1)]]
                   for p in self._players],
            "names": {i: [s["q"]["name"], s["e"]["name"]] for i, s in enumerate(SKILLS)},
            "cast": self.last_cast,
        }

    def bind(self, players):
        self._players = players

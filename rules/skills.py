"""Q/E 主动技能：用操作列表描述 12 个技能，避免 12 段重复流程。"""
import math
from types import SimpleNamespace

from config import WIDTH, HEIGHT, DAMAGE, ROLE_LINKS
from rules.combat import apply_damage

# 每个技能一种独立施法动画（12 个互不重复），颜色只在服务端定义一次，
# 前端从 features.skills.fx_colors / 静态表读取，两边不会各写一套。
FX_COLORS = {
    "chain_kick":  "#ff8c79",   # 连环腿：突进 + 连环踢击
    "listen":      "#7fd7ff",   # 听劲：护体光环 + 回血
    "spin_slash":  "#62baff",   # 旋身斩：整圈剑风
    "decoy":       "#c69cff",   # 假身：残影脱身
    "triple_fist": "#ffb066",   # 组合拳：三连冲拳
    "sway":        "#6ee0ae",   # 摇闪：侧身摆闪
    "roundhouse":  "#ffd275",   # 回旋踢：大弧腿影
    "crane":       "#43dce8",   # 金鸡独立：金鸡报晓光柱
    "pounce":      "#b8a1ff",   # 飞身扑击：飞扑冲击波
    "grapple":     "#a8e06a",   # 锁技：地面锁链
    "elbow":       "#ff6b6b",   # 肘击：贴身爆点
    "low_sweep":   "#ffa36b",   # 扫腿：贴地扫击
}

# 每项：name / cd（秒）/ ops（操作列表）/ hint / damage（面板展示的单次基础伤害）
# / fx（独立动画类别）/ buff（技能被动：放完技能给自己挂的临时状态）。
# 重复施法用 repeat + interval。
SKILLS = [
    {"q": {"name": "连环腿", "cd": 7,  "ops": ["dash:120", "cone:60:140:30"],
           "hint": "突进后扫腿，扇形命中", "fx": "chain_kick", "damage": 30,
           "buff": {"key": "gale", "duration": 2.5, "name": "疾风",
                    "hint": "移速 +18%，持续 2.5 秒"}},
     "e": {"name": "听劲",   "cd": 12, "ops": ["shield:0.8", "heal:8"],
           "hint": "短暂无敌并回血", "fx": "listen", "damage": 0,
           "buff": {"key": "soften", "duration": 3.0, "name": "化劲",
                    "hint": "受到伤害 -25%，持续 3 秒"}}},
    {"q": {"name": "旋身斩", "cd": 9,  "ops": ["aoe:110:42", "knock:90"],
           "hint": "周身横扫并击退", "fx": "spin_slash", "damage": 42,
           "buff": {"key": "swordsong", "duration": 3.0, "name": "剑势",
                    "hint": "普攻伤害 +20%，持续 3 秒"}},
     "e": {"name": "假身",   "cd": 14, "ops": ["dash:200", "shield:0.5"],
           "hint": "长距离闪身，短暂无敌", "fx": "decoy", "damage": 0,
           "buff": {"key": "mirage", "duration": 3.0, "name": "迷踪",
                    "hint": "闪避冷却 -35%，持续 3 秒"}}},
    {"q": {"name": "组合拳", "cd": 8,  "ops": ["cone:70:80:20"], "repeat": 3, "interval": .12,
           "hint": "0.12 秒间隔连打三拳", "fx": "triple_fist", "damage": 20,
           "buff": {"key": "flurry", "duration": 2.5, "name": "连击",
                    "hint": "攻击间隔 -20%，持续 2.5 秒"}},
     "e": {"name": "摇闪",   "cd": 11, "ops": ["dash:90", "heal:10"],
           "hint": "侧闪并回血", "fx": "sway", "damage": 0,
           "buff": {"key": "regen", "duration": 3.0, "name": "回春",
                    "hint": "每秒回复 3 点生命，持续 3 秒"}}},
    {"q": {"name": "回旋踢", "cd": 8,  "ops": ["cone:110:150:50", "knock:90"],
           "hint": "大角度回旋踢并击退", "fx": "roundhouse", "damage": 50,
           "buff": {"key": "breaker", "duration": 2.0, "name": "破阵",
                    "hint": "命中使目标减速 35%，持续 2 秒", "slow": .35,
                    "slow_dur": 2.0}},
     "e": {"name": "金鸡独立", "cd": 15, "ops": ["aoe:90:35", "shield:1.2"],
           "hint": "周身踢击并获得较长无敌", "fx": "crane", "damage": 35,
           "buff": {"key": "golden", "duration": 2.5, "name": "金身",
                    "hint": "受到伤害 -20%，持续 2.5 秒"}}},
    {"q": {"name": "飞身扑击", "cd": 10, "ops": ["charge:240:38:1.0"],
           "hint": "突进到终点并震晕命中者", "fx": "pounce", "damage": 38,
           "buff": {"key": "rush", "duration": 4.0, "name": "冲势",
                    "hint": "下一击 +30%，命中后消耗"}},
     "e": {"name": "锁技",   "cd": 13, "ops": ["root:1.2", "aoe:50:14"],
           "repeat": 3, "interval": .4, "hint": "定身并按每秒 14 点持续压制",
           "fx": "grapple", "damage": 14,
           "buff": {"key": "suppress", "duration": 3.0, "name": "压制",
                    "hint": "受到伤害 -6，持续 3 秒"}}},
    {"q": {"name": "肘击",   "cd": 6,  "ops": ["cone:45:55:54"],
           "hint": "近距离高伤肘击", "fx": "elbow", "damage": 54,
           "buff": {"key": "stagger", "duration": 1.5, "name": "硬直",
                    "hint": "命中使目标减速 25%，持续 1.5 秒", "slow": .25,
                    "slow_dur": 1.5}},
     "e": {"name": "扫腿",   "cd": 10, "ops": ["cone:70:110:26", "slow:0.45:2"],
           "hint": "扇形命中后减速 45%", "fx": "low_sweep", "damage": 26,
           "buff": {"key": "lowcut", "duration": 2.0, "name": "低扫",
                    "hint": "命中使目标减速 30%，持续 2 秒", "slow": .30,
                    "slow_dur": 2.0}}},
]
# 技能名 → 颜色，供前端给命中飘字上色；从上面的表派生，不重复定义。
SKILL_COLORS = {slot["name"]: FX_COLORS[slot["fx"]]
                for role in SKILLS for slot in role.values()}
# 技能名 → 面板展示的伤害、动画类别与技能被动，/api/info 用它渲染图鉴。
SKILL_INFO = {slot["name"]: {"damage": slot["damage"], "fx": slot["fx"],
                             "passive": slot["buff"]["name"],
                             "passive_hint": slot["buff"]["hint"]}
              for role in SKILLS for slot in role.values()}

# 终极技能：能量满 100 才能放，每人一套独立动画与打击节奏。
ULT_COLORS = {
    "ult_dragon":  "#62baff",
    "ult_serpent": "#ff8c79",
    "ult_storm":   "#ffd275",
    "ult_moon":    "#6ee0ae",
    "ult_quake":   "#c69cff",
    "ult_eight":   "#43dce8",
}
ULTIMATES = [
    {"name": "龙形百裂", "fx": "ult_dragon", "damage": 18,
     "ops": ["dash:150", "cone:70:150:18", "knock:60"],
     "repeat": 5, "interval": .08, "hint": "五段突进连踢，把对手一路推走"},
    {"name": "幻步千杀", "fx": "ult_serpent", "damage": 20,
     "ops": ["shield:0.9", "dash:110", "aoe:90:20", "slow:0.30:1"],
     "repeat": 4, "interval": .10, "hint": "四次穿身连斩，全程带无敌"},
    {"name": "铁拳风暴", "fx": "ult_storm", "damage": 24,
     "ops": ["aoe:120:24", "knock:35"],
     "repeat": 5, "interval": .09, "hint": "原地五连重拳，周身全部击退"},
    {"name": "月轮回旋", "fx": "ult_moon", "damage": 30,
     "ops": ["aoe:170:30", "slow:0.45:2"],
     "repeat": 3, "interval": .15, "hint": "大范围旋踢三连，命中减速 45%"},
    {"name": "地震坐击", "fx": "ult_quake", "damage": 55,
     "ops": ["charge:90:55:1.4", "knock:120"],
     "hint": "跃起砸地，重击并震晕 1.4 秒"},
    {"name": "八臂泰拳", "fx": "ult_eight", "damage": 22,
     "ops": ["cone:90:170:22", "knock:25"],
     "repeat": 6, "interval": .07, "hint": "六段肘膝连击，正面全部命中"},
]
ULT_INFO = {spec["name"]: {"damage": spec["damage"], "fx": spec["fx"],
                           "hint": spec["hint"]} for spec in ULTIMATES}


class SkillsRule:
    key = "skills"
    FX_COLORS = FX_COLORS
    SKILL_COLORS = SKILL_COLORS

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
            # 连招缓冲：冷却只差 0.35 秒以内时记住这次按键，冷却好的一瞬间自动放出。
            if remain <= .35:
                player.skill_buffer = (slot, now + .35)
                return False
            arena.event("skill_wait", player=player.name, slot=slot, remain=round(remain, 1))
            return False
        spec = SKILLS[player.role]["qe"[slot]]
        player.skill_ready[slot] = now + self.cooldown(player, slot)
        player.skill_name = spec["name"]
        link = self._link(player, now)
        bonus = self._bonus(player) + (8 if link else 0)
        aim = self._aim(arena, player, spec)
        direction = aim
        player.aim_angle = aim
        player.facing = 1 if math.cos(aim) >= 0 else -1
        # 每个技能发一种独特的施法动画，kind 带上类别，label 带中文技能名。
        arena.effect("skill_" + spec["fx"], now, player.x, player.y - 20,
                     player.role, direction, spec["name"], 0, pid=player.id)
        arena.event("skill", player=player.name, name=spec["name"], slot=slot,
                    cd=round(self.cooldown(player, slot), 1), fx=spec["fx"],
                    resonance=bool(link))
        self.cast_seq += 1
        self.last_cast = [player.id, spec["name"], self.cast_seq]
        player.on_skill_cast(arena, now, spec, link=link)
        if link:
            self._resonate(arena, player, now, link)
        self._run(arena, player, spec["ops"], now, bonus, None,
                  spec["name"], spec)
        repeats = spec.get("repeat", 1)
        for step in range(1, repeats):
            self.pending.append({"at": now + step * spec.get("interval", .12),
                                 "pid": player.id, "ops": spec["ops"],
                                 "bonus": bonus, "role": player.role,
                                 "label": spec["name"], "spec": spec})
        return True

    def on_ult(self, arena, player, now):
        """终极技能：能量满 100 才能放，放完清空能量。"""
        self.now = now
        if arena.finished or arena.mode not in {"combat", "match"}:
            return False
        if now < player.stun_until:
            arena.event("skill_blocked", player=player.name, reason="昏迷")
            return False
        if player.energy < 100:
            arena.event("ult_wait", player=player.name, energy=round(player.energy))
            return False
        spec = ULTIMATES[player.role]
        player.energy = 0.0
        player.skill_name = spec["name"]
        link = self._link(player, now)
        bonus = self._bonus(player) + (8 if link else 0)
        aim = self._aim(arena, player, spec)
        direction = aim
        player.aim_angle = aim
        player.facing = 1 if math.cos(aim) >= 0 else -1
        arena.effect("skill_" + spec["fx"], now, player.x, player.y - 20,
                     player.role, direction, spec["name"], 0, pid=player.id)
        arena.event("ult", player=player.name, name=spec["name"],
                    resonance=bool(link))
        self.cast_seq += 1
        self.last_cast = [player.id, spec["name"], self.cast_seq]
        player.on_skill_cast(arena, now, spec, link=link)
        if link:
            self._resonate(arena, player, now, link)
        self._run(arena, player, spec["ops"], now, bonus, None,
                  spec["name"], spec)
        for step in range(1, spec.get("repeat", 1)):
            self.pending.append({"at": now + step * spec.get("interval", .1),
                                 "pid": player.id, "ops": spec["ops"],
                                 "bonus": bonus, "role": player.role,
                                 "label": spec["name"], "spec": spec})
        return True

    def _bonus(self, player):
        # 秘技 +12% / 层与攻击强化共同加到技能表伤害上，武器不参与技能伤害。
        return player.attack_damage(kind="skill") - DAMAGE

    def _aim(self, arena, player, spec):
        """技能方向：伤害技能自动瞄准最近敌人；位移/防御技能优先用摇杆方向。"""
        ops = spec.get("ops", ())
        mobility = spec.get("damage", 0) == 0 and any(
            str(op).startswith("dash") for op in ops)
        if mobility:
            if player.dx or player.dy:
                return math.atan2(player.dy, player.dx)
            return 0.0 if player.facing >= 0 else math.pi
        # 伤害/控制技能：最近敌人优先，避免“明明贴着人却朝反方向放”。
        best, bd = None, 560 ** 2
        for other in arena.players.values():
            if other.team == player.team or not other.hp:
                continue
            d2 = (other.x - player.x) ** 2 + (other.y - player.y) ** 2
            if d2 <= bd:
                best, bd = other, d2
        if best is not None:
            return math.atan2(best.y - player.y, best.x - player.x)
        if player.dx or player.dy:
            return math.atan2(player.dy, player.dx)
        return 0.0 if player.facing >= 0 else math.pi

    def _link(self, player, now):
        """技能与角色被动共鸣：对应被动还在身上时，这一发技能得到强化。"""
        link = ROLE_LINKS[player.role]
        return link if player.buff_on(link["key"], now) else None

    def _resonate(self, arena, player, now, link):
        # 共鸣本身给一点能量和 1.2 秒「共鸣」徽章，HUD 与飘字都能看见。
        player.energy = min(100.0, player.energy + 6)
        player.grant("resonance", now, 1.2)
        arena.effect("resonance", now, player.x, player.y - 20, player.role,
                     0, link["name"], 0, pid=player.id)
        arena.event("resonance", player=player.name, name=link["name"],
                    passive=link["key"])

    def _run(self, arena, actor, ops, now, bonus, targets, label="", spec=None):
        context = {"targets": targets or []}
        for op in ops:
            parts = op.split(":")
            name, args = parts[0], [float(x) for x in parts[1:]]
            if name == "dash":
                self._dash(arena, actor, args[0])
            elif name == "aoe":
                context["targets"] = self._hit(arena, actor, args[0], args[1], now, bonus,
                                               "aoe", label=label, spec=spec)
            elif name == "cone":  # cone:角度:距离:伤害
                context["targets"] = self._hit(arena, actor, args[1], args[2], now, bonus,
                                               "cone", angle=args[0], label=label, spec=spec)
            elif name == "charge":
                self._dash(arena, actor, args[0])
                context["targets"] = self._hit(arena, actor, 50, args[1], now, bonus,
                                               "charge", label=label, spec=spec)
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
                arena.effect("shield", now, actor.x, actor.y - 16, actor.role,
                             pid=actor.id)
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
        angle = float(getattr(actor, 'aim_angle', 0.0))
        actor.x = max(70, min(WIDTH - 70, actor.x + math.cos(angle) * distance))
        actor.y = max(54, min(742 - 44, actor.y + math.sin(angle) * distance))

    def _hit(self, arena, actor, radius, damage, now, bonus, kind, angle=360, label="",
             replace=False, spec=None):
        targets = []
        for target in arena.players.values():
            if target.team == actor.team or not target.hp:
                continue  # 同组免伤，统一走 apply_damage
            dx, dy = target.x - actor.x, target.y - actor.y
            dist = math.hypot(dx, dy)
            # 目标不再是一个点：贴身/擦边也能命中，判定更符合技能特效大小。
            if dist > radius + 16:
                continue
            if kind == "cone":
                delta = (math.atan2(dy, dx) - float(getattr(actor, 'aim_angle', 0.0))
                         + math.pi) % (2 * math.pi) - math.pi
                body_angle = math.degrees(math.atan2(18, max(1.0, dist)))
                if abs(delta) > math.radians(angle) / 2 + math.radians(body_angle):
                    continue
            raw = max(4, int(round(damage + bonus)))
            dealt = apply_damage(arena, actor, target, raw, now, kind="skill",
                                 distance=dist, label=label)
            if dealt:
                targets.append(target)
                if spec:
                    actor.on_skill_hit(arena, now, target, dealt, spec)
        return targets

    def _bolt(self, arena, actor, args, now, bonus):
        rule = next((r for r in arena.features if getattr(r, "key", None) == "weapons"), None)
        if rule is not None:
            rule.bolt(actor, now, max(4, int(round(args[0] + bonus))), args[1], args[2],
                      angle=float(getattr(actor, 'aim_angle', 0.0)))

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
            self._run(arena, actor, item["ops"], now, item["bonus"], None,
                      item.get("label", ""), item.get("spec"))
        self.pending = remaining

    def snapshot(self):
        # names/fx_colors/skill_colors 是静态表，走 /api/info 一次下发。
        return {
            "cd": [[p.id, [round(max(0.0, p.skill_ready[0] - self.now), 1),
                            round(max(0.0, p.skill_ready[1] - self.now), 1)]]
                   for p in self._players],
            "energy": [[p.id, round(min(100.0, p.energy))] for p in self._players],
            "cast": self.last_cast,
        }

    def bind(self, players):
        self._players = players

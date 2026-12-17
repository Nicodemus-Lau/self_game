import math
import random
from dataclasses import dataclass, field
from config import (SPAWNS, SPAWN_SHIELD, DAMAGE, PLAYER_SPEED, ATTACK_RADIUS,
                    ATTACK_COOLDOWN, DASH_DISTANCE, DASH_COOLDOWN, PASSIVES,
                    ROLE_ATTACKS)
from rules.weapons import WEAPONS
from rules.buffs import BUFF_NAMES

# 角色被动查表：role → {key: 定义}，避免在公式里写 18 段 if。
ROLE_PASSIVES = [{item["key"]: item for item in row} for row in PASSIVES]


@dataclass
class Player:
    id: int
    name: str
    role: int
    slot: int
    seen: float
    team: int = 1
    bonus_damage: int = 0
    # 局内强化：重生不清空，只在 set_mode 时归零（不进 spawn）。
    upgrade_damage: int = 0
    upgrade_reach: int = 0
    upgrade_armor: int = 0
    upgrade_speed: float = 0
    upgrade_haste: float = 0
    upgrade_dash: float = 0
    x: float = 0
    y: float = 0
    hp: int = 100
    score: int = 0
    facing: int = 1
    aim_angle: float = 0.0
    dx: int = 0
    dy: int = 0
    seq: int = 0
    attack: bool = False
    dash: bool = False
    cooldown: float = 0
    attack_step: int = 0                              # 普攻三连段：0/1/2 循环
    last_attack_at: float = 0.0
    attack_buffer_until: float = 0.0                  # 冷却还差一点时缓冲的普攻
    dash_ready_at: float = 0
    last_direction: tuple = (1, 0)
    revive_at: float = 0
    shield_until: float = 0
    # 角色 + 武器 + 强化三层系统的状态；players 数组仍只发 13 项。
    weapon: str = ""
    ammo: int = 0
    max_hp: int = 100
    stun_until: float = 0
    slow_until: float = 0
    slow_ratio: float = 0
    invuln_until: float = 0
    kill_heal: int = 0
    up: dict = field(default_factory=dict)          # 18 张卡的层数，键为卡 key
    combo_target: int = 0                            # 借力：连续命中的目标
    combo_count: int = 0
    skill_ready: list = field(default_factory=lambda: [0.0, 0.0])
    skill: object = None                             # 本帧排队的技能槽 0/1
    skill_buffer: object = None                      # 冷却还差一点时记下的技能槽 (slot, expire)
    skill_name: str = ""                             # 施法飘字用
    swift_until: float = 0                           # 连捷：击倒后加速截止时刻
    # 被动层：临时状态统一用 buffs[key]={until, stacks}，HUD 与光环读它。
    buffs: dict = field(default_factory=dict)
    still_since: float = 0.0                          # 抱架：开始站定的时刻
    last_move_at: float = 0.0
    chain_target: int = 0                             # 三连/缠斗的计数目标
    chain_count: int = 0
    armor_break_until: float = 0.0                    # 碎石：护甲被削减
    armor_break: int = 0
    regen_left: float = 0.0                           # 回春：剩余治疗秒数
    cast_at: float = 0.0
    dash_at: float = 0.0
    crit_pending: bool = False
    energy: float = 0.0                                # 0–100：打人/挨打积累，满能量放终极技
    ult: bool = False                                 # 本帧排队的终极技请求

    # ── buff 通用接口：角色、武器、技能被动共用 ──
    def buff(self, key, now):
        item = self.buffs.get(key)
        return item if item and item["until"] > now else None

    def buff_on(self, key, now):
        return self.buff(key, now) is not None

    def buff_stacks(self, key, now):
        item = self.buff(key, now)
        return item["stacks"] if item else 0

    def grant(self, key, now, duration, stacks=1, cap=1, stack=False):
        """上 buff。stack=True 时叠加层数，否则只刷新时间。"""
        item = self.buffs.get(key)
        if item and item["until"] > now:
            item["until"] = max(item["until"], now + duration)
            if stack:
                item["stacks"] = min(cap, item["stacks"] + stacks)
            return item
        self.buffs[key] = {"until": now + duration, "stacks": min(cap, stacks)}
        return self.buffs[key]

    def consume(self, key, now):
        if self.buff_on(key, now):
            self.buffs.pop(key, None)
            return True
        return False

    def buff_snapshot(self, now):
        rows = [[key, round(item["until"] - now, 1), item["stacks"]]
                for key, item in sorted(self.buffs.items()) if item["until"] > now]
        return rows

    def buff_float(self, arena, now, key, text=None):
        # 被动触发：角色身上闪一圈 + 头顶「被动 · 名字」，教师台也留一条事件。
        # effect 的 label 发 key，前端据此画每个被动专属的特效与颜色。
        arena.effect("buff", now, self.x, self.y - 22, self.role, 0, key, pid=self.id)
        arena.event("passive", player=self.name, name=BUFF_NAMES.get(key, key))

    # ── 唯一公式来源：战斗、房间、技能与投射物都调用下面几个方法 ──
    def weapon_spec(self):
        """当前手持武器的定义；空手返回 None。武器被动只在这里和公式里读。"""
        return WEAPONS.get(self.weapon) if self.weapon else None

    def weapon_passive(self):
        spec = self.weapon_spec()
        return (spec or {}).get("passive") or {}

    def weapon_extra(self):
        spec = self.weapon_spec()
        return (spec or {}).get("extra") or {}

    def role_attack(self):
        """空手普攻表；持近战武器时由武器覆盖，不读这张表。"""
        return ROLE_ATTACKS[self.role]

    def has_passive(self, key):
        return key in ROLE_PASSIVES[self.role]

    def attack_damage(self, target=None, now=0.0, moving=False, kind=None):
        spec = self.weapon_spec()
        passive = self.weapon_passive()
        extra = self.weapon_extra()
        if kind is None:
            kind = spec["kind"] if spec and (spec["kind"] == "melee" or self.ammo > 0) \
                else "melee"
        # 耐久统一走 ammo：近战 3 次、远程 6 发，用完就回到空手伤害。
        armed = spec and spec["kind"] == kind and self.ammo > 0
        base = spec["damage"] if armed else DAMAGE
        value = float(base + self.bonus_damage + self.upgrade_damage)
        if kind == "melee" and self.up.get("edge"):
            value *= 1 + .10 * min(3, self.up["edge"])
        if kind == "ranged" and self.up.get("venom"):
            value *= 1 + .12 * min(3, self.up["venom"])
        if kind == "skill" and self.up.get("arcane"):
            value *= 1 + .12 * min(3, self.up["arcane"])
        if kind == "melee" and passive.get("bonus"):
            value += passive["bonus"]                      # 战斧：破甲额外伤害
        if kind == "melee" and passive.get("combo") and target is not None \
                and self.combo_target == target.id:
            # 铁剑「连斩」：同一目标连续命中，每次 +7%，最多 3 层。
            value *= 1 + passive["combo"] * min(passive["max"], max(0, self.combo_count))
        # ── 武器附加被动 ──
        if kind == "melee" and self.buff_on("last_throw", now):
            value += 8                                            # 标枪：武器用尽后 3 秒空手 +8
        if kind == "ranged" and extra.get("key") == "moving" and moving:
            value *= 1 + extra["bonus"]                     # 飞镖：轻巧
        if kind == "ranged" and extra.get("key") == "locked" and target is not None:
            value *= 1 + extra["bonus"]                     # 弩：精准
        if kind == "ranged" and extra.get("key") == "still" \
                and self.buff_on("stillair", now):
            value *= 1 + extra["bonus"]                     # 长弓：静气
            self.consume("stillair", now)
        if kind == "melee" and extra.get("key") == "far" and target is not None \
                and math.hypot(target.x - self.x, target.y - self.y) > 90:
            value *= 1 + extra["bonus"]                     # 长枪：拒马
        if kind == "melee" and extra.get("key") == "execute" and target is not None \
                and target.hp < .40 * target.max_hp:
            value *= 1 + extra["bonus"]                     # 战斧：斩弱
        if kind == "melee" and extra.get("key") == "crit" and target is not None \
                and random.random() < extra["chance"]:
            value *= extra["mult"]                          # 铁剑：锋锐暴击
            self.crit_pending = True
        # ── 角色被动 ──
        if self.has_passive("borrow") and target is not None \
                and self.combo_target == target.id and self.combo_count >= 2:
            value *= 1.30                              # 借力
        if self.has_passive("finisher") and kind == "melee" and self.buff_on("finisher", now):
            value *= 1.15                              # 收势：技能后接普攻
        if self.has_passive("riposte") and kind == "melee" and self.buff_on("riposte", now):
            value *= 1.25                              # 回身：闪避后还手
        if self.has_passive("rhythm3") and kind == "melee" \
                and self.buff_on("rhythm3", now):
            value *= 1.10                              # 三连：第四下带击退
        if self.has_passive("rhythm") and moving:
            value *= 1.12                              # 节奏
        if self.has_passive("dance") and kind == "skill" and self.buff_on("dance", now):
            value *= 1.15                              # 舞步：闪避接技能
        if self.has_passive("steel") and self.hp < .40 * self.max_hp:
            value *= 1.20                              # 钢筋铁骨
        if self.up.get("berserk") and self.hp < .35 * self.max_hp:
            value *= 1 + .18 * min(2, self.up["berserk"])
        # 技能被动：剑势（普攻 +20%）/ 冲势（下一击 +30%，消耗）
        if kind == "melee" and self.buff_on("swordsong", now):
            value *= 1.20
        if self.buff_on("rush", now):
            value *= 1.30
            self.consume("rush", now)
        return max(1, int(round(value)))

    def attack_radius(self):
        result = ATTACK_RADIUS + self.upgrade_reach
        spec = self.weapon_spec()
        if spec and spec["kind"] == "melee" and self.ammo > 0:
            result *= spec["radius"]
            result *= 1 + self.weapon_passive().get("reach", 0)      # 长枪：长驱
        return int(round(result))

    def attack_range(self):
        """远程武器的锁定/飞行距离；空手或近战返回攻击半径。"""
        spec = self.weapon_spec()
        if spec and spec["kind"] == "ranged" and self.ammo > 0:
            return int(round(spec["range"] * (1 + self.weapon_passive().get("range", 0))))
        return self.attack_radius()

    def shot_count(self):
        """手里剑「双发」一次射 2 枚，其余 1 枚。"""
        if self.weapon_spec() and self.weapon_spec()["kind"] == "ranged":
            return max(1, int(self.weapon_passive().get("shots", 1)))
        return 1

    def shot_spread(self):
        return float(self.weapon_passive().get("spread", 0))

    def spends_ammo(self):
        """飞镖「回收」有概率不消耗弹药。"""
        thrift = self.weapon_passive().get("thrift", 0)
        return not (thrift and random.random() < thrift)

    def attack_cooldown(self, now=0.0):
        spec = self.weapon_spec()
        if spec and spec["kind"] == "melee" and self.ammo > 0:
            base = spec["cooldown"]
        elif spec and spec["kind"] == "ranged" and self.ammo > 0:
            base = spec["cooldown"]
        else:
            # 空手：每个角色普攻节奏不同（寸拳快、铁山靠慢）。
            base = ATTACK_COOLDOWN * self.role_attack().get("cd", 1.0)
        base *= 1 - self.weapon_passive().get("haste", 0)            # 匕首：迅捷
        if self.buff_on("flurry", now):                              # 组合拳：连击
            base /= 1.25
        return max(.05, base * (1 - min(.48, self.upgrade_haste)))

    def move_speed(self, now=0.0):
        speed = PLAYER_SPEED * (1 + min(.40, self.upgrade_speed))
        speed *= 1 + self.weapon_passive().get("speed", 0)           # 匕首：迅捷
        if self.has_passive("serpent"):
            speed *= 1.08
        if self.buff_on("momentum", now):
            speed *= 1 + .02 * self.buff_stacks("momentum", now)     # 势头
        if self.buff_on("afterglow", now):
            speed *= 1.12                                            # 余韵
        if self.buff_on("gale", now):
            speed *= 1.18                                            # 连环腿：疾风
        if self.buff_on("shuriken_h", now):
            speed *= 1 + .06 * self.buff_stacks("shuriken_h", now)   # 手里剑：疾风步
        if self.buff_on("charged", now):
            speed *= 1.08                                            # 能量核心：聚能
        if now < self.swift_until:
            speed *= 1.25
        if now < self.slow_until:
            speed *= 1 - self.slow_ratio
        return max(40.0, speed)

    def dash_cooldown(self, now=0.0):
        result = max(.1, DASH_COOLDOWN * (1 - min(.75, self.upgrade_dash)))
        if self.has_passive("snakeeye") and self.hp < .50 * self.max_hp:
            result *= .80                                           # 蛇眼
        if self.buff_on("mirage", now):                             # 假身：迷踪
            result *= .65
        return result

    def dash_distance(self):
        extra = 12 if self.has_passive("serpent") else 0            # 灵蛇步
        return DASH_DISTANCE + extra + 12 * min(3, self.up.get("dashlen", 0))

    def take_damage(self, raw, now=0.0, pierce=False, kind="melee"):
        if now < self.invuln_until or now < self.shield_until:
            return 0
        amount = raw
        if not pierce:                                  # 战斧「破甲」无视全部减伤
            amount -= self.upgrade_armor
            if self.has_passive("chin"):
                amount -= 3                            # 铁下巴
            if self.has_passive("guard") and self.buff_on("guard", now):
                amount -= 8                            # 抱架
            amount -= self.weapon_passive().get("flat", 0)   # 短棍：格挡
            amount -= self.weapon_extra().get("flat", 0)     # 短棍：稳守
            if self.armor_break_until > now:
                amount += self.armor_break             # 碎石：护甲被削
        if self.has_passive("unyielding") and self.hp < .30 * self.max_hp:
            amount *= .85                              # 不屈
        if self.has_passive("hard") and kind == "skill":
            amount *= .88                              # 硬桥
        if self.buff_on("soften", now):
            amount *= .75                              # 听劲：化劲
        if self.buff_on("golden", now):
            amount *= .80                              # 金鸡独立：金身
        if self.buff_on("suppress", now):
            amount -= 6                                # 锁技：压制
        return max(5 if self.has_passive("chin") else 4, int(round(amount)))

    # ── 事件钩子：由 combat / skills / room 在对应时机调用 ──
    def on_melee_hit(self, arena, target, now, dealt):
        # 借力/连斩的连续命中计数
        self.combo_count = self.combo_count + 1 if self.combo_target == target.id else 1
        self.combo_target = target.id
        if self.has_passive("momentum"):
            self.grant("momentum", now, 2.5, stack=True, cap=5)
            self.buff_float(arena, now, "momentum")
        if self.has_passive("rhythm3"):
            if self.chain_target == target.id:
                self.chain_count += 1
            else:
                self.chain_target, self.chain_count = target.id, 1
            if self.chain_count >= 3:
                self.chain_count = 0
                self.grant("rhythm3", now, .8)
                target.x = max(70, min(1560, target.x + (1 if target.x > self.x else -1) * 30))
                self.buff_float(arena, now, "rhythm3")
        if self.has_passive("clinch"):
            if self.chain_target == target.id:
                self.chain_count += 1
            else:
                self.chain_target, self.chain_count = target.id, 1
            if self.chain_count % 3 == 0:
                target.slow_ratio = max(target.slow_ratio, .20)
                target.slow_until = max(target.slow_until, now + 1.5)
                self.grant("clinch", now, 3.0)
                self.buff_float(arena, now, "clinch", "缠斗")
        if self.has_passive("riposte") and self.consume("riposte", now):
            target.slow_ratio = max(target.slow_ratio, .25)
            target.slow_until = max(target.slow_until, now + 1.2)
            self.buff_float(arena, now, "riposte")
        extra = self.weapon_extra()
        if extra.get("key") == "knock":                 # 重锤：重压
            scale = max(1.0, math.hypot(target.x - self.x, target.y - self.y))
            target.x = max(70, min(1560, target.x +
                                   (target.x - self.x) / scale * extra["value"]))
        if extra.get("key") == "breakarmor":            # 投石：碎石
            target.armor_break, target.armor_break_until = extra["value"], now + extra["dur"]
            self.buff_float(arena, now, "sunder")
        if extra.get("key") == "still" and not (self.dx or self.dy):
            self.grant("stillair", now, 1.4)            # 长弓：静气准备

    def on_skill_cast(self, arena, now, spec, link=None):
        self.cast_at = now
        if self.has_passive("finisher"):
            self.grant("finisher", now, 2.0)
            self.buff_float(arena, now, "finisher")
        buff = spec.get("buff")
        if buff:
            # 共鸣时技能被动延长 1 秒；流派层数每层再延长 0.15 秒。
            extra = .15 * self.buff_stacks("flow", now) if getattr(arena, "flow", False) else 0
            duration = buff["duration"] + (1.0 if link else 0) + extra
            self.grant(buff["key"], now, duration)
            self.buff_float(arena, now, buff["key"])
        if buff and buff["key"] == "regen":
            extra = .15 * self.buff_stacks("flow", now) if getattr(arena, "flow", False) else 0
            self.regen_left = buff["duration"] + (1.0 if link else 0) + extra

    def on_skill_hit(self, arena, now, target, dealt, spec):
        if self.has_passive("afterglow"):
            self.grant("afterglow", now, 2.0)
            self.buff_float(arena, now, "afterglow")
        buff = spec.get("buff") or {}
        if buff.get("key") in ("breaker", "stagger", "lowcut") and target.hp:
            target.slow_ratio = max(target.slow_ratio, buff.get("slow", .30))
            target.slow_until = max(target.slow_until, now + buff.get("slow_dur", 2.0))
            self.buff_float(arena, now, buff["key"])

    def on_damaged(self, arena, now, attacker, dealt, kind):
        """受击钩子：目前用于把「不屈」这类残血状态在画面上体现出来。"""
        if self.has_passive("unyielding") and self.hp < .30 * self.max_hp \
                and not self.buff_on("unyielding", now):
            self.grant("unyielding", now, 1.0)
            self.buff_float(arena, now, "unyielding")

    def on_dash(self, arena, now):
        self.dash_at = now
        if self.has_passive("riposte"):
            self.grant("riposte", now, 1.5)
            self.buff_float(arena, now, "riposte")
        if self.has_passive("dance"):
            self.grant("dance", now, 2.0)
            self.buff_float(arena, now, "dance")

    def tick_buffs(self, arena, now, dt):
        """回春：按秒回血；势头：超时自动消失；抱架：站定累积护架。"""
        if self.regen_left > 0 and self.hp:
            heal = min(self.regen_left, dt) * 3
            self.regen_left -= dt
            self.hp = min(self.max_hp, self.hp + int(round(heal)))
        moving = bool(self.dx or self.dy)
        if moving and not self.buff_on("guard", now) and self.has_passive("guard"):
            self.still_since = 0
        elif not moving and self.has_passive("guard"):
            if not self.still_since:
                self.still_since = now
            elif now - self.still_since >= 1.0 and not self.buff_on("guard", now):
                self.grant("guard", now, 9999)
                self.buff_float(arena, now, "guard")
        elif moving:
            self.still_since = 0
        if moving and self.buff_on("guard", now):
            self.buffs.pop("guard", None)

    def clear_modes(self):
        """只在 teacher 切换教学阶段时调用；重生不会走到这里。"""
        self.up.clear()
        self.upgrade_damage = self.upgrade_reach = self.upgrade_armor = 0
        self.upgrade_speed = self.upgrade_haste = self.upgrade_dash = 0
        self.kill_heal = self.swift_until = self.stun_until = 0
        self.slow_until = self.slow_ratio = self.invuln_until = 0
        self.weapon, self.ammo = "", 0
        self.skill_ready = [0.0, 0.0]
        self.skill = None
        self.skill_name = ""
        self.combo_target = self.combo_count = 0
        self.attack_step = 0
        self.last_attack_at = 0
        self.attack_buffer_until = 0
        self.buffs.clear()
        self.chain_target = self.chain_count = 0
        self.regen_left = 0
        self.still_since = 0
        self.energy = 0.0

    def spawn(self, now):
        self.x, self.y = SPAWNS[self.slot]
        base = 115 if self.has_passive("thick") else 100
        self.max_hp = base + 15 * min(3, self.up.get("vigor", 0))
        self.hp, self.revive_at = self.max_hp, 0
        self.bonus_damage = 0
        self.weapon, self.ammo = "", 0                 # 武器不属于强化，重生清空
        self.combo_target = self.combo_count = 0       # 借力重新计数
        self.attack_step = 0
        self.last_attack_at = 0
        self.attack_buffer_until = 0
        self.stun_until = self.slow_until = self.slow_ratio = 0
        self.swift_until = 0
        self.cooldown = now
        self.dash_ready_at = now
        self.facing, self.last_direction = 1, (1, 0)
        self.aim_angle = 0.0
        self.shield_until = now + SPAWN_SHIELD + .4 * min(2, self.up.get("aegis", 0))
        self.invuln_until = 0
        self.buffs.clear()
        self.chain_target = self.chain_count = 0
        self.regen_left = 0
        self.still_since = 0
        self.armor_break = self.armor_break_until = 0
        self.crit_pending = False
        self.energy = 0.0
        self.ult = False

import random
from dataclasses import dataclass, field
from config import (SPAWNS, SPAWN_SHIELD, DAMAGE, PLAYER_SPEED, ATTACK_RADIUS,
                    ATTACK_COOLDOWN, DASH_DISTANCE, DASH_COOLDOWN)
from rules.weapons import WEAPONS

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
    dx: int = 0
    dy: int = 0
    seq: int = 0
    attack: bool = False
    dash: bool = False
    cooldown: float = 0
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
    skill_name: str = ""                             # 施法飘字用
    swift_until: float = 0                           # 连捷：击倒后加速截止时刻

    # ── 唯一公式来源：战斗、房间、技能与投射物都调用下面几个方法 ──
    def weapon_spec(self):
        """当前手持武器的定义；空手返回 None。武器被动只在这里和公式里读。"""
        return WEAPONS.get(self.weapon) if self.weapon else None

    def weapon_passive(self):
        spec = self.weapon_spec()
        return (spec or {}).get("passive") or {}

    def attack_damage(self, target=None, now=0.0, moving=False, kind=None):
        spec = self.weapon_spec()
        passive = self.weapon_passive()
        if kind is None:
            kind = spec["kind"] if spec and (spec["kind"] == "melee" or self.ammo > 0) \
                else "melee"
        armed = spec and spec["kind"] == kind and (kind == "melee" or self.ammo > 0)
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
        if self.role == 0 and target is not None and self.combo_target == target.id \
                and self.combo_count >= 2:
            value *= 1.30                              # 借力
        if self.role == 3 and moving:
            value *= 1.12                              # 节奏
        if self.role == 5 and self.hp < .40 * self.max_hp:
            value *= 1.20                              # 钢筋铁骨
        if self.up.get("berserk") and self.hp < .35 * self.max_hp:
            value *= 1 + .18 * min(2, self.up["berserk"])
        return max(1, int(round(value)))

    def attack_radius(self):
        result = ATTACK_RADIUS + self.upgrade_reach
        spec = self.weapon_spec()
        if spec and spec["kind"] == "melee":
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

    def attack_cooldown(self):
        spec = self.weapon_spec()
        base = spec["cooldown"] if spec and (spec["kind"] == "melee" or self.ammo > 0) \
            else ATTACK_COOLDOWN
        base *= 1 - self.weapon_passive().get("haste", 0)            # 匕首：迅捷
        return max(.05, base * (1 - min(.48, self.upgrade_haste)))

    def move_speed(self, now=0.0):
        speed = PLAYER_SPEED * (1 + min(.40, self.upgrade_speed))
        speed *= 1 + self.weapon_passive().get("speed", 0)           # 匕首：迅捷
        if self.role == 1:
            speed *= 1.08
        if now < self.swift_until:
            speed *= 1.25
        if now < self.slow_until:
            speed *= 1 - self.slow_ratio
        return max(40.0, speed)

    def dash_cooldown(self):
        return max(.1, DASH_COOLDOWN * (1 - min(.75, self.upgrade_dash)))

    def dash_distance(self):
        extra = 12 if self.role == 1 else 0            # 灵蛇步
        return DASH_DISTANCE + extra + 12 * min(3, self.up.get("dashlen", 0))

    def take_damage(self, raw, now=0.0, pierce=False):
        if now < self.invuln_until or now < self.shield_until:
            return 0
        amount = raw
        if not pierce:                                  # 战斧「破甲」无视全部减伤
            amount -= self.upgrade_armor
            if self.role == 2:
                amount -= 3                            # 铁下巴
            amount -= self.weapon_passive().get("flat", 0)   # 短棍：格挡
        return max(5 if self.role == 2 else 4, int(round(amount)))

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

    def spawn(self, now):
        self.x, self.y = SPAWNS[self.slot]
        self.max_hp = 115 if self.role == 4 else 100 + 15 * min(3, self.up.get("vigor", 0))
        self.hp, self.revive_at = self.max_hp, 0
        self.bonus_damage = 0
        self.weapon, self.ammo = "", 0                 # 武器不属于强化，重生清空
        self.combo_target = self.combo_count = 0       # 借力重新计数
        self.stun_until = self.slow_until = self.slow_ratio = 0
        self.swift_until = 0
        self.cooldown = now
        self.dash_ready_at = now
        self.facing, self.last_direction = 1, (1, 0)
        self.shield_until = now + SPAWN_SHIELD + .4 * min(2, self.up.get("aegis", 0))
        self.invuln_until = 0

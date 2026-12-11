from dataclasses import dataclass
from config import SPAWNS, SPAWN_SHIELD, DAMAGE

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

    def damage_display(self):
        # 唯一伤害公式：武器与强化相加，不做乘法。
        return DAMAGE + self.bonus_damage + self.upgrade_damage

    def spawn(self, now):
        self.x, self.y = SPAWNS[self.slot]
        self.hp, self.revive_at = 100, 0
        self.bonus_damage = 0
        self.cooldown = now
        self.dash_ready_at = now
        self.facing, self.last_direction = 1, (1, 0)
        self.shield_until = now + SPAWN_SHIELD



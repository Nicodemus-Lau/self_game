from dataclasses import dataclass
from config import (SPAWNS, SPAWN_SHIELD, ENERGY_MAX, ENERGY_START,
                    ENERGY_CD_REDUCE, ULT_MIN_CD)

@dataclass
class Player:
    id: int
    name: str
    role: int
    slot: int
    seen: float
    team: int = 1
    bonus_damage: int = 0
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
    invuln_until: float = 0
    stun_until: float = 0
    damage_dealt: int = 0
    skill_ready_at: float = 0
    skill_until: float = 0
    skill: bool = False
    guard_armed: bool = False
    energy: int = ENERGY_START
    ult_active: bool = False
    dash_block_until: float = 0
    ready: bool = False
    zone_damage: float = 0
    away: bool = False
    # 方案 A 大招状态（见 ultimate-option-matrix.md）
    charge_start: float = -1   # 蓄力起点，-1 表示未蓄力
    roll_remaining: int = 0    # 剩余翻滚次数
    roll_next_at: float = 0    # 下一次翻滚的最早时刻
    grab_target_id: int = 0    # 我抓住的目标 id
    grabbed_by_id: int = 0     # 抓住我的人 id
    grabbed_until: float = 0   # 被抓住的结束时刻
    marked_until: float = 0    # 标记失效时刻
    marked_by: int = 0         # 标记来源小组
    # 新增 10 人的原创技能状态；旧 6 人全部保持 0，不参与结算。
    combo_target: int = 0      # 连击/黏手当前目标 id
    combo_count: int = 0       # 连击层数
    combo_until: float = 0     # 连击窗口截止
    momentum: float = 0        # 助跑势能累计
    riposte_until: float = 0   # 闪身反击窗口
    slow_until: float = 0      # 被缠肘减速截止
    slow_factor: float = 1.0   # 减速倍率，由命中者的被动写入
    clone_until: float = 0     # 影分身躲避窗口
    frenzy_until: float = 0    # 狂攻窗口

    def gain_energy(self, amount, now):
        """能量作为冷却加速器：获得即减冷却，但不早于下限；冷却已好时无意义。"""
        self.energy = min(ENERGY_MAX, self.energy + amount)
        if self.skill_ready_at <= now:
            return
        floor = now + ULT_MIN_CD
        self.skill_ready_at = max(floor, self.skill_ready_at - amount * ENERGY_CD_REDUCE)

    def halve_energy(self):
        # 死亡惩罚：减半但不清零，劣势方留翻盘火种。
        self.energy //= 2

    def spawn(self, now):
        self.x, self.y = SPAWNS[self.slot]
        self.hp, self.revive_at = 100, 0
        self.bonus_damage = 0
        self.cooldown = now
        self.dash_ready_at = now
        self.facing, self.last_direction = 1, (1, 0)
        self.shield_until = now + SPAWN_SHIELD
        self.invuln_until = 0
        self.stun_until = 0
        self.skill_until = 0
        self.skill = False
        self.guard_armed = False
        self.ult_active = False
        self.zone_damage = 0
        # 大招状态清零，避免复活后残留蓄力/翻滚/抓取/标记。
        self.charge_start = -1
        self.roll_remaining = 0
        self.roll_next_at = 0
        self.grab_target_id = 0
        self.grabbed_by_id = 0
        self.grabbed_until = 0
        self.marked_until = 0
        self.marked_by = 0
        self.combo_target = self.combo_count = 0
        self.combo_until = self.momentum = 0
        self.riposte_until = self.slow_until = 0
        self.slow_factor = 1.0
        self.clone_until = self.frenzy_until = 0



"""魂类模式附加规则：苔藓尖刺与灵魂之井（适配 develop 的 Player 与伤害管线）。

设计原则：
- 只做加法：不改动任何原版规则、判定公式与赛制；
- 默认关闭，设置环境变量 SOULS_MODE=1 才注册这条规则，原版行为完全不变；
- 环境伤害不致命：最多把生命打到 1，击倒分仍然只属于玩家；
- 走 develop 的统一伤害管线 apply_damage，因此护盾(barrier)、破甲(vuln)等
  已有机制会自动生效，不会出现"陷阱不吃护盾"的割裂；
- 硬直复用 stunned_until，加速复用 speed_boost/boost_until，不新增玩家字段。

字段对照（魂类原版 -> develop）：
    guard_hp/guard_until   -> barrier/barrier_until
    stagger_until          -> stunned_until
    speed_until            -> boost_until (配合 speed_boost)
    满血 100               -> 满血 max_hp（按比例换算伤害）
"""
import math
import os
import random

from config import WIDTH, HEIGHT
from skills.common import apply_damage, knockback

# 只有显式打开才注册，默认与原版完全一致。
SOULS_MODE = os.environ.get("SOULS_MODE", "0") == "1"

SPIKE = {
    "name": "苔藓尖刺",
    "color": "#4ae8c4",
    "hint": "幽绿符文亮起后荆棘破土，造成伤害、击退与硬直",
    "radius": 52,
    "warn": 0.95,
    "life": 0.62,
    "interval": 6.4,
    "damage_ratio": 0.18,   # 按目标最大生命的比例结算，适配 200 血的新模型
    "knock": 36,
    "stagger": 0.5,
}

WELL = {
    "name": "灵魂之井",
    "color": "#6a8fff",
    "hint": "触碰灵魂之井回复生命并获得短暂加速，先到先得",
    "radius": 30,
    "life": 9.0,
    "interval": 11.0,
    "heal_ratio": 0.09,
    "speed": 1.25,
    "speed_time": 5.0,
}


class SoulsTrapRule:
    """陷阱 + 灵魂之井。实现 develop 规则接口：reset / tick / on_attack / snapshot。"""

    key = "souls"

    def __init__(self, rng=None, map_id=None):
        self.rng = rng or random.Random()
        self.forced_map = map_id
        self.now = 0.0
        self.traps = []
        self.wells = []
        self.next_trap = 0.0
        self.next_well = 0.0

    # ---------- 生命周期 ----------

    def reset(self, now):
        self.now = now
        self.traps = []
        self.wells = []
        # 进场后留 3 秒缓冲，让玩家先站定再面对机关。
        self.next_trap = now + 3.0
        self.next_well = now + 8.0

    def tick(self, arena, now):
        self.now = now
        players = [p for p in arena.players.values() if p.hp > 0]
        if players:
            if now >= self.next_trap and len(self.traps) < 2:
                self.next_trap = now + SPIKE["interval"]
                self._spawn_trap(arena, players, now)
            if now >= self.next_well and not self.wells:
                self.next_well = now + WELL["interval"]
                self._spawn_well(arena, players, now)
        for zone in list(self.traps):
            age = now - zone["born"]
            if not zone["done"] and age >= SPIKE["warn"]:
                zone["done"] = True
                self._burst(arena, zone, now)
            if age >= SPIKE["warn"] + SPIKE["life"]:
                self.traps.remove(zone)
        for well in list(self.wells):
            if now - well["born"] >= WELL["life"]:
                self.wells.remove(well)
                continue
            if self._pick(arena, well, now):
                self.wells.remove(well)

    # ---------- 生成 ----------

    def _spawn_trap(self, arena, players, now):
        pos = self._find_spot(players, 130)
        if pos is None:
            return
        self.traps.append({"x": pos[0], "y": pos[1], "born": now, "done": False})

    def _spawn_well(self, arena, players, now):
        pos = self._find_spot(players, 170)
        if pos is None:
            return
        self.wells.append({"x": pos[0], "y": pos[1], "born": now})

    def _find_spot(self, players, gap):
        """不把机关直接扣在别人脚下，至少留一个身位的反应距离。"""
        for _ in range(16):
            x = self.rng.uniform(160, WIDTH - 160)
            y = self.rng.uniform(130, HEIGHT - 120)
            if any(math.hypot(x - z["x"], y - z["y"]) < gap for z in self.traps + self.wells):
                continue
            if any(math.hypot(x - p.x, y - p.y) < 70 for p in players):
                continue
            return x, y
        return None

    # ---------- 结算 ----------

    @staticmethod
    def _inside(p, zone, pad):
        return math.hypot(p.x - zone["x"], p.y - zone["y"]) <= SPIKE["radius"] + pad

    def _burst(self, arena, zone, now):
        arena.effect("hazard_spike", now, zone["x"], zone["y"], 0)
        hits = []
        for p in list(arena.players.values()):
            if p.hp <= 0 or now < p.shield_until:
                continue
            if not self._inside(p, zone, 14):
                continue
            # 环境伤害不致命：留 1 点生命，收尾仍然交给玩家。
            amount = max(1, int(round(p.max_hp * SPIKE["damage_ratio"])))
            if amount >= p.hp:
                amount = max(1, p.hp - 1)
            apply_damage(arena, None, p, amount, now)
            arena.effect("hurt", now, p.x, p.y - 20, p.role)
            knockback(p, p.x - zone["x"], p.y - zone["y"], SPIKE["knock"])
            p.stunned_until = max(p.stunned_until, now + SPIKE["stagger"])
            p.cooldown = max(p.cooldown, p.stunned_until)
            hits.append(p.name)
        if hits:
            arena.event("hazard", name=SPIKE["name"], hits=len(hits),
                        players=", ".join(hits[:4]))

    def _pick(self, arena, well, now):
        """灵魂之井：圈内最先接触的一名玩家回复生命并获得加速。"""
        if now - well["born"] < 0.3:
            return False
        best, best_distance = None, 1e9
        for p in arena.players.values():
            if p.hp <= 0 or now < p.shield_until:
                continue
            distance = math.hypot(p.x - well["x"], p.y - well["y"])
            if distance <= WELL["radius"] + 18 and distance < best_distance:
                best, best_distance = p, distance
        if best is None:
            return False
        heal = max(1, int(round(best.max_hp * WELL["heal_ratio"])))
        best.hp = min(best.max_hp, best.hp + heal)
        best.speed_boost = max(best.speed_boost, WELL["speed"])
        best.boost_until = max(best.boost_until, now + WELL["speed_time"])
        arena.effect("hazard_well", now, best.x, best.y - 20, best.role)
        arena.event("hazard", name=WELL["name"], player=best.name, hp=best.hp)
        return True

    # ---------- 攻击互动：可以提前砍掉陷阱 ----------

    def on_attack(self, arena, player, now):
        for zone in list(self.traps):
            if zone["done"]:
                continue
            if math.hypot(player.x - zone["x"], player.y - zone["y"]) <= SPIKE["radius"] + 40:
                self.traps.remove(zone)
                arena.event("hazard_trap_cut", player=player.name)
                return True
        return False

    # ---------- 快照：前端按 kind 画预警圈 ----------

    def snapshot(self, now=None):
        now = self.now if now is None else now
        zones = [{
            "kind": "spike", "name": SPIKE["name"], "color": SPIKE["color"],
            "x": round(z["x"]), "y": round(z["y"]), "r": SPIKE["radius"],
            "age": round(max(0.0, now - z["born"]), 2),
            "warn": SPIKE["warn"], "life": SPIKE["life"], "resolved": z["done"],
        } for z in self.traps]
        zones += [{
            "kind": "well", "name": WELL["name"], "color": WELL["color"],
            "x": round(w["x"]), "y": round(w["y"]), "r": WELL["radius"],
            "age": round(max(0.0, now - w["born"]), 2),
            "warn": 0, "life": WELL["life"], "resolved": False,
        } for w in self.wells]
        return zones

"""地图环境机关：每张战场一个专属玩法，全部由服务端权威结算。

设计原则：
- 不改变地图几何、出生点、得分和赛制，只在地面上增加可交互区域；
- 瞬发机关先画预警圈，走位或翻滚无敌帧都能躲开；
- 环境伤害不致命，最多把人打到 1 点生命，倒地分仍然只属于玩家；
- 增益机关是公共资源，位置随机，站进去抢就要承担被攻击的风险。
- 五张地图参考《空洞骑士》区域美术：绿径、泪城、水晶峰、王国边境、深巢。
"""
import math
import random
from config import WIDTH, HEIGHT, STAMINA_MAX, STAMINA_DELAY

# 五张地图各一个机关。kind 决定结算方式，也决定前端画什么。
HAZARDS = {
    "ember": {
        "kind": "eruption", "name": "孢子喷发", "color": "#4ae8c4",
        "hint": "荧光圈预警后孢子炸裂，造成伤害并击退",
        "radius": 64, "warn": 1.35, "life": .7, "interval": 5.2,
        "damage": 26, "knock": 82, "stagger": .55,
    },
    "dusk": {
        "kind": "mote", "name": "灵魂微光", "color": "#6a8fff",
        "hint": "触碰飘浮灵魂光球，获得 5 秒疾行并回复生命，先到先得",
        "radius": 34, "warn": 0, "life": 6.5, "interval": 4.6,
        "heal": 12, "speed": 5.0,
    },
    "frost": {
        "kind": "frost", "name": "晶簇迸裂", "color": "#ffb347",
        "hint": "晶光圈预警后晶体炸开，造成伤害并冻结短暂时间",
        "radius": 58, "warn": 1.2, "life": .65, "interval": 5.0,
        "damage": 18, "knock": 0, "stagger": .85,
    },
    "gold": {
        "kind": "sanctum", "name": "圣巢余晖", "color": "#e8d8a0",
        "hint": "苍白光柱落下，站进去持续回复生命并获得护盾",
        "radius": 46, "warn": 1.1, "life": 3.2, "interval": 5.4,
        "heal_tick": 5, "guard_max": 25, "guard_tick": 8, "tick": .8,
    },
    "blood": {
        "kind": "pact", "name": "感染献祭", "color": "#c43c5a",
        "hint": "感染圈内献祭 14 点生命，换取 8 秒加伤与满耐力",
        "radius": 52, "warn": 1.25, "life": .8, "interval": 5.0,
        "damage": 14, "buff": 8.0,
    },
}


class MapHazardRule:
    key = "hazard"

    def __init__(self, rng=None, map_id=None):
        self.rng = rng or random.Random()
        self.forced_map = map_id
        self.now = 0.0
        self.map_id = None
        self.defn = None
        self.zones = []
        self.next_at = 0.0
        self.max_zones = 2

    def reset(self, now):
        self.now = now
        self.zones = []
        self.map_id = None
        self.defn = None
        # 进场后留两秒半的缓冲，让玩家先站定。
        self.next_at = now + 2.5

    # ---------- 生命周期 ----------

    def tick(self, arena, now):
        self.now = now
        active = self.forced_map or arena.map_snapshot()["active"]
        if active != self.map_id:
            self.map_id = active
            self.defn = HAZARDS.get(active)
            # 机关属于本地图：换图时清掉上一张图遗留的预警/持续区域，
            # 否则会用新地图的参数去结算旧区域（例如拿 frost 的定义读 sanctum 的 tick）。
            self.zones = []
            self.next_at = max(self.next_at, now + .8)
        if not self.defn:
            return
        if now >= self.next_at and len(self.zones) < self.max_zones:
            self.next_at = now + (self.defn["interval"] if self._spawn(arena, now) else 1.0)
        for zone in list(self.zones):
            age = now - zone["born"]
            if zone["kind"] == "mote":
                if age >= .25 and self._pickup(arena, zone, now):
                    self.zones.remove(zone)
                elif age >= zone["life"]:
                    self.zones.remove(zone)
            elif zone["kind"] == "sanctum":
                if age >= zone["warn"]:
                    if now >= zone["next_tick"]:
                        zone["next_tick"] = now + zone["tick"]
                        self._sanctum(arena, zone, now)
                    if age >= zone["warn"] + zone["life"]:
                        self.zones.remove(zone)
            else:
                if not zone["resolved"] and age >= zone["warn"]:
                    zone["resolved"] = True
                    self._burst(arena, zone, now)
                if age >= zone["warn"] + zone["life"]:
                    self.zones.remove(zone)

    def _spawn(self, arena, now):
        players = [p for p in arena.players.values() if p.hp and not p.downed]
        for _ in range(16):
            if players:
                anchor = self.rng.choice(players)
                angle = self.rng.random() * 2 * math.pi
                distance = self.rng.uniform(95, 215)
                x = anchor.x + math.cos(angle) * distance
                y = anchor.y + math.sin(angle) * distance
            else:
                x, y = self.rng.uniform(220, WIDTH - 220), self.rng.uniform(160, HEIGHT - 160)
            if not (120 <= x <= WIDTH - 120 and 110 <= y <= HEIGHT - 100):
                continue
            if any(math.hypot(x - z["x"], y - z["y"]) < 130 for z in self.zones):
                continue
            # 不把机关直接扣在别人脚下，至少给一个身位的反应距离。
            if any(math.hypot(x - p.x, y - p.y) < 55 for p in players):
                continue
            self.zones.append(self._zone(x, y, now))
            return True
        return False

    def _zone(self, x, y, now):
        d = self.defn
        return {
            "kind": d["kind"], "name": d["name"], "color": d["color"],
            "x": float(x), "y": float(y), "r": d["radius"],
            "born": now, "warn": d["warn"], "life": d["life"],
            "resolved": False, "next_tick": now + d["warn"],
            # 结算参数随区域一起保存，换图/复用时不会串到别的地图定义上。
            "tick": d.get("tick", .8), "heal_tick": d.get("heal_tick", 5),
            "guard_max": d.get("guard_max", 25), "guard_tick": d.get("guard_tick", 8),
        }

    # ---------- 结算 ----------

    @staticmethod
    def _inside(p, zone, pad=14):
        return math.hypot(p.x - zone["x"], p.y - zone["y"]) <= zone["r"] + pad

    def _burst(self, arena, zone, now):
        d = self.defn
        hit = []
        for p in arena.players.values():
            if not p.hp or p.downed or now < p.shield_until:
                continue
            if not self._inside(p, zone):
                continue
            # 翻滚中段无敌：机关也能用身法躲掉。
            if p.action == "dodge" and p.invuln_from <= now <= p.invuln_until:
                continue
            if zone["kind"] == "pact":
                # 残血不足 2 点时无法献祭，避免 1 点血白拿加伤。
                if p.hp <= 1:
                    continue
                self._hurt(arena, p, d["damage"], now)
                p.damage_until = max(p.damage_until, now + d["buff"])
                p.stamina = STAMINA_MAX
                arena.effect("hazard_pact", now, p.x, p.y - 20, p.role)
                hit.append(p.name)
            else:
                self._hurt(arena, p, d["damage"], now)
                self._knock(p, zone, d.get("knock", 0))
                self._stagger(arena, p, now, d.get("stagger", 0))
                hit.append(p.name)
        if hit:
            arena.event("hazard", map=self.map_id, name=zone["name"],
                        hazard=zone["kind"], hits=len(hit),
                        players=", ".join(hit[:4]))

    def _hurt(self, arena, p, amount, now):
        # 喝药被打断，这一瓶白喝。
        if p.action == "heal":
            p.action, p.action_until = "idle", 0
        if p.guard_hp > 0 and now < p.guard_until:
            guarded = min(p.guard_hp, amount)
            p.guard_hp -= guarded
            amount -= guarded
            if p.guard_hp <= 0:
                p.guard_until = 0
                arena.effect("guard_break", now, p.x, p.y - 25, p.role)
        # 环境伤害不致命：最多留 1 点生命，让玩家互相收尾。
        if amount:
            p.hp = max(1, p.hp - amount)

    @staticmethod
    def _knock(p, zone, distance):
        if not distance:
            return
        dx, dy = p.x - zone["x"], p.y - zone["y"]
        length = math.hypot(dx, dy) or 1
        p.x = max(70, min(WIDTH - 70, p.x + dx / length * distance))
        p.y = max(54, min(HEIGHT - 44, p.y + dy / length * distance))
        p.dx = p.dy = 0

    @staticmethod
    def _stagger(arena, p, now, duration):
        if not duration:
            return
        p.action = "stagger"
        p.action_until = now + duration
        p.stagger_until = p.action_until
        p.attack_done = True
        p.dx = p.dy = 0
        p.stamina_ready_at = p.action_until + STAMINA_DELAY
        arena.effect("stagger", now, p.x, p.y - 25, p.role)

    def _sanctum(self, arena, zone, now):
        # 用区域自带的参数结算，而不是当前地图的 defn，避免任何跨图串参。
        for p in arena.players.values():
            if not p.hp or p.downed or not self._inside(p, zone, 10):
                continue
            p.hp = min(100, p.hp + zone["heal_tick"])
            p.guard_hp = max(p.guard_hp, min(zone["guard_max"], p.guard_hp + zone["guard_tick"]))
            p.guard_until = max(p.guard_until, now + 6.0)
            if not zone.get("announced"):
                zone["announced"] = p.name
                arena.effect("hazard_sanctum", now, p.x, p.y - 20, p.role)
                arena.event("hazard", map=self.map_id, name=zone["name"],
                            hazard="sanctum", player=p.name, hp=p.hp)

    def _pickup(self, arena, zone, now):
        best, best_distance = None, 1e9
        for p in arena.players.values():
            if not p.hp or p.downed or now < p.shield_until:
                continue
            distance = math.hypot(p.x - zone["x"], p.y - zone["y"])
            if distance <= zone["r"] + 16 and distance < best_distance:
                best, best_distance = p, distance
        if best is None:
            return False
        d = self.defn
        best.hp = min(100, best.hp + d["heal"])
        best.speed_until = max(best.speed_until, now + d["speed"])
        arena.effect("hazard_mote", now, best.x, best.y - 20, best.role)
        arena.event("hazard", map=self.map_id, name=zone["name"],
                    hazard="mote", player=best.name, hp=best.hp)
        return True

    # ---------- 攻击互动 ----------

    def on_attack(self, arena, player, now):
        # 环境机关不响应普通攻击；保留接口供统一遍历，避免攻击落空时报错。
        return False

    # ---------- 快照 ----------

    def snapshot(self):
        now = self.now
        return [{
            "kind": z["kind"], "x": round(z["x"]), "y": round(z["y"]),
            "r": z["r"], "color": z["color"],
            "age": round(max(0.0, now - z["born"]), 2),
            "warn": z["warn"], "life": z["life"],
            "resolved": z["resolved"],
        } for z in self.zones]

"""地图陷阱与灵魂之井：参考《空洞骑士》的美术与机关设计，全部由服务端权威结算。

设计原则：
- 与地图环境机关（rules/hazards.py）分工：机关是每张图固定的爆发/增益区域，
  陷阱是更隐蔽的「冒险代价」——苔藓尖刺、拟态之影、晶体引力、感染虫茧、蛛网腐败；
- 所有陷阱都不致命（最多打到 1 点生命），击倒分数仍然只属于玩家；
- 翻滚无敌帧可以躲开陷阱伤害，护盾符优先吸收，喝药会被打断，判定统一在服务端；
- 每张图的灵魂之井（Soul Well）是公共回复点：触碰回复生命并获得 6 秒加伤，
  先到先得，位置随机刷新；
- 不改变地图几何、出生点、计分与赛制，只在地面增加可交互区域。
- 五张地图参考《空洞骑士》区域美术：绿径、泪城、水晶峰、王国边境、深巢。
"""
import math
import random
from config import (WIDTH, HEIGHT, STAMINA_DELAY, ATTACK_RADIUS)

# 每张战场一个专属陷阱。kind 决定结算方式，也决定前端画什么。
TRAPS = {
    "ember": {
        "kind": "spike", "name": "苔藓尖刺", "color": "#4ae8c4",
        "hint": "幽绿符文亮起后荆棘破土，造成伤害、击退与硬直",
        "radius": 52, "warn": .95, "life": .62, "interval": 6.4,
        "damage": 22, "knock": 36, "stagger": .5,
    },
    "dusk": {
        "kind": "mimic", "name": "拟态之影", "color": "#8a9aff",
        "hint": "地上的残骸其实是拟态影怪：靠近会被咬，提前出刀可斩碎解除",
        "radius": 58, "warn": .45, "life": .55, "interval": 8.5,
        "linger": 15.0, "damage": 26, "knock": 26, "stagger": .7,
    },
    "frost": {
        "kind": "gravity", "name": "晶体引力", "color": "#ffb347",
        "hint": "晶簇符文把圈内玩家向中心牵引，收缩结束后引爆并造成硬直",
        "radius": 86, "warn": 1.45, "life": .65, "interval": 8.0,
        "pull": 58, "damage": 16, "stagger": .75,
    },
    "gold": {
        "kind": "warp", "name": "感染虫茧", "color": "#ff7a5c",
        "hint": "虫茧是感染陷阱：靠近会被传送到远处并短暂眩晕，可提前砍碎",
        "radius": 50, "warn": .35, "life": .55, "interval": 9.5,
        "linger": 16.0, "stagger": .55, "warp_min": 320,
    },
    "blood": {
        "kind": "rot", "name": "蛛网腐败", "color": "#c43c5a",
        "hint": "蛛网扩散成腐败感染池，持续伤害并打断喝药",
        "radius": 60, "warn": .9, "life": 2.2, "interval": 7.2,
        "tick": .55, "damage": 7,
    },
}

# 通用灵魂之井：虚空灵魂凝结的微小光井，触碰回复生命并获得短暂加伤。
GRACE = {
    "name": "灵魂之井", "color": "#a8e8ff",
    "hint": "触碰灵魂之井：回复 18 生命，并获得 6 秒灵魂聚焦（攻击 +12）",
    "radius": 32, "every": 11.0, "life": 9.0, "heal": 18, "buff": 6.0, "pickup": 14,
}


class TrapRule:
    key = "traps"
    max_zones = 2

    def __init__(self, rng=None, map_id=None):
        self.rng = rng or random.Random()
        self.forced_map = map_id
        self.now = 0.0
        self.zones = []
        self.map_id = None
        self.defn = None
        self.next_at = 0.0
        self.grace = None
        self.next_grace = 0.0

    def reset(self, now):
        self.now = now
        self.zones = []
        self.map_id = None
        self.defn = None
        # 进场留 3 秒缓冲，让玩家先站稳；赐福稍晚出现。
        self.next_at = now + 3.0
        self.grace = None
        self.next_grace = now + 5.0

    # ---------- 生命周期 ----------

    def _active_map(self, arena):
        return self.forced_map or arena.map_snapshot()["active"]

    def tick(self, arena, now):
        self.now = now
        active = self._active_map(arena)
        if active != self.map_id:
            # 换图时清掉旧陷阱，避免跨图残留。
            self.zones = []
            self.grace = None
            self.map_id = active
            self.defn = TRAPS.get(active)
            self.next_at = now + 1.6
        if self.defn and now >= self.next_at and len(self.zones) < self.max_zones:
            self.next_at = now + (self.defn["interval"] if self._spawn(arena, now) else 1.0)
        for zone in list(self.zones):
            self._zone_tick(arena, zone, now)
        self._grace_tick(arena, now)

    def _spawn(self, arena, now):
        spot = self._pick_spot(arena, player_gap=82, zone_gap=140)
        if spot is None:
            return False
        x, y = spot
        self.zones.append(self._zone(x, y, now))
        return True

    def _pick_spot(self, arena, player_gap=70, zone_gap=130):
        """在场地内找一个远离玩家、陷阱与已站位玩家之间的空点。"""
        players = [p for p in arena.players.values() if p.hp and not p.downed]
        for _ in range(24):
            if players:
                anchor = self.rng.choice(players)
                angle = self.rng.random() * 2 * math.pi
                distance = self.rng.uniform(115, 245)
                x = anchor.x + math.cos(angle) * distance
                y = anchor.y + math.sin(angle) * distance
            else:
                x, y = self.rng.uniform(220, WIDTH - 220), self.rng.uniform(160, HEIGHT - 160)
            if not (130 <= x <= WIDTH - 130 and 110 <= y <= HEIGHT - 110):
                continue
            if any(math.hypot(x - z["x"], y - z["y"]) < zone_gap for z in self.zones):
                continue
            if any(math.hypot(x - p.x, y - p.y) < player_gap for p in players):
                continue
            return x, y
        return None

    def _zone(self, x, y, now):
        d = self.defn
        return {
            "kind": d["kind"], "name": d["name"], "color": d["color"],
            "x": float(x), "y": float(y), "r": d["radius"],
            "born": now, "warn": d["warn"], "life": d["life"],
            "resolved": False, "trigger": None, "target": None,
            "next_tick": now + d["warn"], "last": now,
        }

    def _zone_tick(self, arena, zone, now):
        d = self.defn
        kind = zone["kind"]
        age = now - zone["born"]
        if kind == "spike":
            if not zone["resolved"] and age >= zone["warn"]:
                zone["resolved"] = True
                self._burst(arena, zone, now)
            if age >= zone["warn"] + zone["life"]:
                self.zones.remove(zone)
        elif kind == "rot":
            if age >= zone["warn"]:
                while now >= zone["next_tick"]:
                    zone["next_tick"] += d["tick"]
                    self._rot_tick(arena, zone, now)
                if age >= zone["warn"] + zone["life"]:
                    self.zones.remove(zone)
        elif kind == "mimic":
            if zone["trigger"] is None:
                if age >= d["linger"]:
                    self.zones.remove(zone)
                    return
                token, target = self._near_target(arena, zone, zone["r"])
                if target is not None:
                    zone["trigger"] = now
                    zone["target"] = token
                    arena.event("trap", map=self.map_id, name=zone["name"],
                                trap="mimic", player=target.name, armed=True)
                return
            if not zone["resolved"] and now - zone["trigger"] >= zone["warn"]:
                zone["resolved"] = True
                self._snap(arena, zone, now)
            if now - zone["trigger"] >= zone["warn"] + zone["life"]:
                self.zones.remove(zone)
        elif kind == "gravity":
            if age < zone["warn"]:
                dt = max(0.0, min(.15, now - zone["last"]))
                zone["last"] = now
                self._pull(arena, zone, dt, now)
            elif not zone["resolved"]:
                zone["resolved"] = True
                self._burst(arena, zone, now)
            if age >= zone["warn"] + zone["life"]:
                self.zones.remove(zone)
        elif kind == "warp":
            if zone["trigger"] is None:
                if age >= d["linger"]:
                    self.zones.remove(zone)
                    return
                token, target = self._near_target(arena, zone, zone["r"])
                if target is not None:
                    zone["trigger"] = now
                    zone["target"] = token
                return
            if not zone["resolved"] and now - zone["trigger"] >= zone["warn"]:
                zone["resolved"] = True
                self._warp(arena, zone, now)
            if now - zone["trigger"] >= zone["warn"] + zone["life"]:
                self.zones.remove(zone)

    # ---------- 判定辅助 ----------

    @staticmethod
    def _inside(p, zone, pad=10):
        return math.hypot(p.x - zone["x"], p.y - zone["y"]) <= zone["r"] + pad

    @staticmethod
    def _dodging(p, now):
        return p.action == "dodge" and p.invuln_from <= now <= p.invuln_until

    def _near_target(self, arena, zone, radius):
        """靠近陷阱触发范围的最近玩家；无敌帧翻滚与出生保护不触发。"""
        now = self.now
        best_token, best, best_distance = None, None, radius + 6
        for token, p in arena.players.items():
            if not p.hp or p.downed or p.spectating:
                continue
            if self._dodging(p, now) or now < p.shield_until:
                continue
            distance = math.hypot(p.x - zone["x"], p.y - zone["y"])
            if distance <= best_distance:
                best_token, best, best_distance = token, p, distance
        return best_token, best

    def _eligible(self, arena, p, now):
        if not p.hp or p.downed or p.spectating or now < p.shield_until:
            return False
        return not self._dodging(p, now)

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
        # 陷阱伤害不致命：最多留 1 点生命，击倒留给玩家自己收尾。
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
        arena.effect("trap_hit", now, p.x, p.y - 17, p.role)

    # ---------- 陷阱结算 ----------

    def _burst(self, arena, zone, now):
        d = self.defn
        hit = []
        for p in arena.players.values():
            if not self._eligible(arena, p, now) or not self._inside(p, zone, 10):
                continue
            self._hurt(arena, p, d["damage"], now)
            self._knock(p, zone, d.get("knock", 0))
            self._stagger(arena, p, now, d.get("stagger", 0))
            hit.append(p.name)
        if hit:
            arena.event("trap", map=self.map_id, name=zone["name"], trap=zone["kind"],
                        hits=len(hit), players=", ".join(hit[:4]))

    def _snap(self, arena, zone, now):
        d = self.defn
        hit = []
        for p in arena.players.values():
            if not self._eligible(arena, p, now) or not self._inside(p, zone, 14):
                continue
            self._hurt(arena, p, d["damage"], now)
            self._knock(p, zone, d.get("knock", 0))
            self._stagger(arena, p, now, d.get("stagger", 0))
            hit.append(p.name)
        arena.event("trap", map=self.map_id, name=zone["name"], trap="mimic",
                    hits=len(hit), players=", ".join(hit[:4]))

    def _rot_tick(self, arena, zone, now):
        d = self.defn
        hit = []
        for p in arena.players.values():
            if not self._eligible(arena, p, now) or not self._inside(p, zone, 6):
                continue
            self._hurt(arena, p, d["damage"], now)
            arena.effect("trap_rot", now, p.x, p.y - 14, p.role)
            hit.append(p.name)
        if hit:
            arena.event("trap", map=self.map_id, name=zone["name"], trap="rot",
                        hits=len(hit), players=", ".join(hit[:4]), tick=True)

    def _pull(self, arena, zone, dt, now):
        if dt <= 0:
            return
        d = self.defn
        for p in arena.players.values():
            if not self._eligible(arena, p, now) or not self._inside(p, zone, 26):
                continue
            dx, dy = zone["x"] - p.x, zone["y"] - p.y
            length = math.hypot(dx, dy)
            if length < 6:
                continue
            step = min(d["pull"] * dt, length)
            p.x = max(70, min(WIDTH - 70, p.x + dx / length * step))
            p.y = max(54, min(HEIGHT - 44, p.y + dy / length * step))

    def _warp(self, arena, zone, now):
        d = self.defn
        target = arena.players.get(zone.get("target"))
        if target is not None and target.hp and not target.downed:
            from_x, from_y = target.x, target.y
            spot = None
            for _ in range(24):
                x = self.rng.uniform(150, WIDTH - 150)
                y = self.rng.uniform(130, HEIGHT - 120)
                if math.hypot(x - zone["x"], y - zone["y"]) < d["warp_min"]:
                    continue
                if any(q.id != target.id and q.hp and math.hypot(x - q.x, y - q.y) < 110
                       for q in arena.players.values()):
                    continue
                spot = (x, y)
                break
            if spot is None:
                spot = (WIDTH - zone["x"], HEIGHT - zone["y"])
            target.x = max(70, min(WIDTH - 70, spot[0]))
            target.y = max(54, min(HEIGHT - 44, spot[1]))
            target.dx = target.dy = 0
            self._stagger(arena, target, now, d["stagger"])
            arena.effect("trap_warp", now, from_x, from_y - 17, target.role)
            arena.event("trap", map=self.map_id, name=zone["name"], trap="warp",
                        player=target.name, x=round(target.x), y=round(target.y))

    # ---------- 赐福 ----------

    def _grace_tick(self, arena, now):
        if self.grace is not None:
            g = self.grace
            if now - g["born"] >= GRACE["life"]:
                self.grace = None
                self.next_grace = now + GRACE["every"]
                return
            best, best_distance = None, GRACE["radius"] + GRACE["pickup"]
            for p in arena.players.values():
                if not p.hp or p.downed or p.spectating or now < p.shield_until:
                    continue
                distance = math.hypot(p.x - g["x"], p.y - g["y"])
                if distance <= best_distance:
                    best, best_distance = p, distance
            if best is not None:
                healed = min(100 - best.hp, GRACE["heal"])
                best.hp += healed
                # 复用加伤药字段：灵魂聚焦 6 秒内攻击 +12，前端状态栏照常显示剩余时间。
                best.damage_until = max(best.damage_until, now + GRACE["buff"])
                arena.effect("trap_grace", now, best.x, best.y - 17, best.role)
                arena.event("trap", map=self.map_id, name=GRACE["name"], trap="grace",
                            player=best.name, hp=best.hp, heal=healed)
                self.grace = None
                self.next_grace = now + GRACE["every"]
            return
        if now >= self.next_grace:
            spot = self._pick_spot(arena, player_gap=64, zone_gap=150)
            if spot is not None:
                self.grace = {"x": float(spot[0]), "y": float(spot[1]), "born": now}
                self.next_grace = now + GRACE["every"]
            else:
                self.next_grace = now + 1.0

    # ---------- 攻击互动 ----------

    def on_attack(self, arena, player, now):
        """可提前打碎尚未触发的拟态/虫茧类陷阱（拟态之影 / 感染虫茧），解除隐患。"""
        near = [z for z in self.zones
                if z["kind"] in {"mimic", "warp"} and z["trigger"] is None
                and math.hypot(player.x - z["x"], player.y - z["y"]) <= ATTACK_RADIUS + 12]
        if not near:
            return False
        zone = min(near, key=lambda z: math.hypot(player.x - z["x"], player.y - z["y"]))
        self.zones.remove(zone)
        arena.effect("trap_break", now, zone["x"], zone["y"] - 17, player.role)
        arena.event("trap", map=self.map_id, name=zone["name"], trap=zone["kind"],
                    player=player.name, broken=True, hp=player.hp)
        return True

    # ---------- 快照 ----------

    def snapshot(self):
        now = self.now
        zones = []
        for z in self.zones:
            age = max(0.0, now - z["born"])
            trigger = None if z["trigger"] is None else round(max(0.0, now - z["trigger"]), 2)
            zones.append({
                "kind": z["kind"], "x": round(z["x"]), "y": round(z["y"]),
                "r": z["r"], "color": z["color"],
                "age": round(age, 2), "warn": z["warn"], "life": z["life"],
                "resolved": z["resolved"], "trigger": trigger,
            })
        grace = None
        if self.grace is not None:
            grace = {
                "x": round(self.grace["x"]), "y": round(self.grace["y"]),
                "r": GRACE["radius"], "age": round(max(0.0, now - self.grace["born"]), 2),
                "life": GRACE["life"],
            }
        return {"zones": zones, "grace": grace}

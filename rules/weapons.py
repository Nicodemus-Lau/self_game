"""武器表与投射物规则。数值集中，铁律：远程单发伤害必须低于近战最低值。"""
import math
import random
from types import SimpleNamespace


# 近战：伤害高、无弹药、有近身距离风险；远程：单发低于近战最低 46。
WEAPONS = {
    "sword":    {"name": "铁剑", "short": "剑", "kind": "melee",  "damage": 50, "cooldown": .62, "radius": 1.0},
    "staff":    {"name": "短棍", "short": "棍", "kind": "melee",  "damage": 46, "cooldown": .52, "radius": 1.2},
    "hammer":   {"name": "重锤", "short": "锤", "kind": "melee",  "damage": 58, "cooldown": .85, "radius": 1.05},
    "dart":     {"name": "飞镖", "short": "镖", "kind": "ranged", "damage": 40, "ammo": 8,  "speed": 700,  "cooldown": .45, "range": 520},
    # 原始提案写 46，与「远程必须严格小于近战最低 46」冲突，按铁律下调到 44。
    "crossbow": {"name": "弩",   "short": "弩", "kind": "ranged", "damage": 44, "ammo": 4,  "speed": 1000, "cooldown": .90, "range": 620},
    "sling":    {"name": "投石", "short": "石", "kind": "ranged", "damage": 36, "ammo": 10, "speed": 520,  "cooldown": .70, "range": 460,
                 "splash_radius": 34, "splash_ratio": .6},
}
MELEE = [key for key, w in WEAPONS.items() if w["kind"] == "melee"]
RANGED = [key for key, w in WEAPONS.items() if w["kind"] == "ranged"]
MIN_MELEE_DAMAGE = min(WEAPONS[key]["damage"] for key in MELEE)
assert max(WEAPONS[key]["damage"] for key in RANGED) < MIN_MELEE_DAMAGE


class WeaponsRule:
    key = "weapons"

    def __init__(self, rng=None):
        self.rng = rng or random.Random()
        self.reset(0)

    def reset(self, now):
        self.shots = []
        self.now = now
        self._players = ()

    def spawn(self, shooter, now, weapon):
        spec = WEAPONS[weapon]
        if shooter.facing < 0:
            vx, angle = -spec["speed"], math.pi
        else:
            vx, angle = spec["speed"], 0.0
        self.shots.append({
            "x": shooter.x + shooter.facing * 18, "y": shooter.y - 18,
            "vx": vx, "vy": 0.0, "angle": angle, "left": spec["range"],
            "speed": spec["speed"], "damage": shooter.attack_damage(kind="ranged"),
            "owner": shooter.id, "team": shooter.team, "role": shooter.role,
            "name": shooter.name, "weapon": weapon,
            "splash": spec.get("splash_radius", 0), "ratio": spec.get("splash_ratio", 1),
        })

    def bolt(self, shooter, now, damage, speed, range, weapon="dart"):
        """技能 bolt 原语复用投射物推进与碰撞，伤害由技能表给出。"""
        vx = -speed if shooter.facing < 0 else speed
        self.shots.append({
            "x": shooter.x + shooter.facing * 18, "y": shooter.y - 18,
            "vx": vx, "vy": 0.0, "angle": math.pi if shooter.facing < 0 else 0.0,
            "left": range, "speed": speed, "damage": damage,
            "owner": shooter.id, "team": shooter.team, "role": shooter.role,
            "name": shooter.name, "weapon": weapon, "splash": 0, "ratio": 1,
        })

    def drop_player(self, player_id):
        self.shots = [shot for shot in self.shots if shot["owner"] != player_id]

    def tick(self, arena, now, dt=0):
        from rules.combat import apply_damage  # 延后导入，避免与 combat 循环依赖
        self.now = now
        alive = []
        dummy_rule = next((r for r in arena.features if hasattr(r, "damage_dummy")), None)
        for shot in self.shots:
            advance = shot["speed"] * dt
            shot["x"] += shot["vx"] * dt
            shot["y"] += shot["vy"] * dt
            shot["left"] -= advance
            if shot["left"] <= 0 or not (40 <= shot["x"] <= 1560 and 30 <= shot["y"] <= 790):
                continue
            owner = next((p for p in arena.players.values() if p.id == shot["owner"]), None)
            actor = owner or SimpleNamespace(id=shot["owner"], team=shot["team"],
                                             role=shot["role"], name=shot["name"],
                                             combo_target=None, combo_count=0)
            hit = False
            for target in arena.players.values():
                if target.team == shot["team"] or not target.hp:
                    continue  # 同组穿透，倒地目标不结算
                if now < target.invuln_until or now < target.shield_until:
                    continue
                if math.hypot(target.x - shot["x"], target.y - shot["y"]) > 18:
                    continue
                apply_damage(arena, actor, target, shot["damage"], now, kind="ranged")
                hit = True
                if shot["splash"]:
                    for other in arena.players.values():
                        if other is target or other.team == shot["team"] or not other.hp:
                            continue
                        if math.hypot(other.x - shot["x"], other.y - shot["y"]) <= shot["splash"]:
                            apply_damage(arena, actor, other,
                                         max(4, round(shot["damage"] * shot["ratio"])),
                                         now, kind="splash")
                break
            if not hit and dummy_rule and dummy_rule.damage_dummy(
                    arena, shot["x"], shot["y"], 16, now, 1):
                hit = True
            if not hit:
                alive.append(shot)
        self.shots = alive

    def on_round_end(self, arena, now):
        self.reset(now)

    def snapshot(self):
        return {
            "shots": [[round(s["x"]), round(s["y"]), round(s["angle"], 2), s["weapon"]]
                      for s in self.shots],
            "self": [[p.id, p.weapon, p.ammo] for p in self._players],
            # 名称与弹匣容量由服务端下发，前端不抄数值表。
            "names": {key: w["name"] for key, w in WEAPONS.items()},
            "mag": {key: w.get("ammo", 0) for key, w in WEAPONS.items()},
        }

    def bind(self, players):
        """由 room.publish 注入当前玩家列表，避免在快照里重复遍历房间。"""
        self._players = players

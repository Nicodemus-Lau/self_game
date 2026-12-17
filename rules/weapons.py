"""武器表、武器被动、掉落外观与投射物规则。

铁律：远程单发伤害必须低于近战最低值，保证远程靠射程、近战靠伤害。
每把武器都有自己的 art（前端建模用）与 passive（服务端结算 + 前端展示），
数值只在本文件定义一次。
"""
import math
import random
from types import SimpleNamespace

# 耐久铁律：近战一把只能挥 3 次，远程一把只能射 6 发。
# 所有武器共用 ammo 字段：近战是剩余挥击次数，远程是剩余弹药；耗尽后近战碎裂、远程空仓。
MELEE_USES = 3
RANGED_AMMO = 6

# art 是前端建模类别（12 把各不相同），tint 是主色，passive 同时用于结算与说明文案。
WEAPONS = {
    "sword": {
        "name": "铁剑", "short": "剑", "kind": "melee", "damage": 50, "cooldown": .62,
        "ammo": MELEE_USES, "radius": 1.0, "arc": 110, "hits": 2, "lunge": 7,
        "art": "sword", "tint": "#cfe4ff",
        "passive": {"key": "combo", "name": "连斩", "combo": .07, "max": 3,
                    "hint": "连续命中同一目标，每次 +7% 伤害（最多 3 层）"},
        "extra": {"key": "crit", "name": "锋锐", "chance": .15, "mult": 1.5,
                    "hint": "15% 概率暴击，伤害 ×1.5"}},
    "staff": {
        "name": "短棍", "short": "棍", "kind": "melee", "damage": 46, "cooldown": .52,
        "ammo": MELEE_USES, "radius": 1.2, "arc": 140, "hits": 2, "lunge": 3,
        "art": "staff", "tint": "#d9b078",
        "passive": {"key": "block", "name": "格挡", "flat": 5,
                    "hint": "持棍时受到伤害 -5（最低 4）"},
        "extra": {"key": "steadfast", "name": "稳守", "flat": 2,
                    "hint": "受到的伤害额外 -2"}},
    "hammer": {
        "name": "重锤", "short": "锤", "kind": "melee", "damage": 58, "cooldown": .85,
        "ammo": MELEE_USES, "radius": 1.05, "arc": 100, "hits": 2, "lunge": 4,
        "art": "hammer", "tint": "#b8c4d8",
        "passive": {"key": "bonebreak", "name": "碎骨", "slow": .30, "dur": 1.2,
                    "hint": "命中使目标减速 30%，持续 1.2 秒"},
        "extra": {"key": "knock", "name": "重压", "value": 25,
                    "hint": "命中击退 25"}},
    "spear": {
        "name": "长枪", "short": "枪", "kind": "melee", "damage": 48, "cooldown": .70,
        "ammo": MELEE_USES, "radius": 1.35, "arc": 50, "hits": 1, "lunge": 14,
        "art": "spear", "tint": "#ffd275",
        "passive": {"key": "reach", "name": "长驱", "reach": .25,
                    "hint": "攻击距离 +25%"},
        "extra": {"key": "far", "name": "拒马", "bonus": .15,
                    "hint": "对 90 距离外的目标伤害 +15%"}},
    "axe": {
        "name": "战斧", "short": "斧", "kind": "melee", "damage": 54, "cooldown": .90,
        "ammo": MELEE_USES, "radius": 1.0, "arc": 120, "hits": 2, "lunge": 8,
        "art": "axe", "tint": "#ff9c5c",
        "passive": {"key": "sunder", "name": "破甲", "pierce": True, "bonus": 6,
                    "hint": "无视减伤与格挡，并额外 +6 伤害"},
        "extra": {"key": "execute", "name": "斩弱", "bonus": .25,
                    "hint": "对生命低于 40% 的目标伤害 +25%"}},
    "dagger": {
        "name": "匕首", "short": "匕", "kind": "melee", "damage": 46, "cooldown": .40,
        "ammo": MELEE_USES, "radius": 0.9, "arc": 80, "hits": 1, "lunge": 11,
        "art": "dagger", "tint": "#a8e0ff",
        "passive": {"key": "swift", "name": "迅捷", "haste": .18, "speed": .06,
                    "hint": "攻击间隔 -18%，移速 +6%"},
        "extra": {"key": "double", "name": "连刺", "chance": .15, "ratio": .5,
                    "hint": "15% 概率追加一段 50% 伤害"}},
    "dart": {
        "name": "飞镖", "short": "镖", "kind": "ranged", "damage": 40, "ammo": RANGED_AMMO,
        "speed": 700, "cooldown": .45, "range": 520, "art": "dart", "tint": "#ffe28a",
        "shot": {"art": "dart", "size": 5.5},
        "passive": {"key": "recover", "name": "回收", "thrift": .25,
                    "hint": "25% 概率不消耗弹药"},
        "extra": {"key": "moving", "name": "轻巧", "bonus": .10,
                    "hint": "移动中射击伤害 +10%"}},
    "crossbow": {
        "name": "弩", "short": "弩", "kind": "ranged", "damage": 44, "ammo": RANGED_AMMO,
        "speed": 1000, "cooldown": .90, "range": 620, "art": "crossbow", "tint": "#c69cff",
        "shot": {"art": "arrow", "size": 6.4},
        "passive": {"key": "pierce", "name": "穿透", "pierce": 1, "bonus": 0,
                    "hint": "贯穿第一个目标后继续飞行"},
        "extra": {"key": "locked", "name": "精准", "bonus": .12,
                    "hint": "对锁定目标伤害 +12%"}},
    "sling": {
        "name": "投石", "short": "石", "kind": "ranged", "damage": 36, "ammo": RANGED_AMMO,
        "speed": 520, "cooldown": .70, "range": 460, "art": "sling", "tint": "#8fe3c0",
        "shot": {"art": "stone", "size": 5.0, "spin": 1},
        "splash_radius": 34, "splash_ratio": .6,
        "passive": {"key": "splash", "name": "溅射", "splash": 1.4, "ratio": .65,
                    "hint": "溅射半径 +40%，溅射伤害 65%"},
        "extra": {"key": "breakarmor", "name": "碎石", "value": 2, "dur": 3,
                    "hint": "命中使目标护甲 -2，持续 3 秒"}},
    "bow": {
        "name": "长弓", "short": "弓", "kind": "ranged", "damage": 42, "ammo": RANGED_AMMO,
        "speed": 820, "cooldown": .60, "range": 560, "art": "bow", "tint": "#6ee0ae",
        "shot": {"art": "arrow", "size": 5.6},
        "passive": {"key": "farsight", "name": "远射", "range": .25,
                    "hint": "射程 +25%，可以锁定更远的目标"},
        "extra": {"key": "still", "name": "静气", "bonus": .20,
                    "hint": "站定 1 秒后下一箭 +20%"}},
    "shuriken": {
        "name": "手里剑", "short": "镖", "kind": "ranged", "damage": 34, "ammo": RANGED_AMMO,
        "speed": 900, "cooldown": .35, "range": 440, "art": "shuriken", "tint": "#62baff",
        "shot": {"art": "shuriken", "size": 5.2, "spin": 1},
        "passive": {"key": "twin", "name": "双发", "shots": 2, "spread": .09,
                    "hint": "一次射出 2 枚，呈小角度扇面"},
        "extra": {"key": "haste", "name": "疾风步", "value": .06, "dur": 1, "cap": 2,
                    "hint": "每次射击移速 +6%，可叠 2 层"}},
    "javelin": {
        "name": "标枪", "short": "标", "kind": "ranged", "damage": 45, "ammo": RANGED_AMMO,
        "speed": 1100, "cooldown": .85, "range": 680, "art": "javelin", "tint": "#ff8c79",
        "shot": {"art": "javelin", "size": 7.0},
        "passive": {"key": "impale", "name": "贯穿冲击", "knock": 60, "break_shield": True,
                    "hint": "命中击退 60 并破除护盾"},
        "extra": {"key": "last_throw", "name": "重投", "flat": 8, "duration": 3.0,
                    "hint": "武器用尽后 3 秒内空手伤害 +8"}},
}
MELEE = [key for key, w in WEAPONS.items() if w["kind"] == "melee"]
RANGED = [key for key, w in WEAPONS.items() if w["kind"] == "ranged"]
MIN_MELEE_DAMAGE = min(WEAPONS[key]["damage"] for key in MELEE)
assert max(WEAPONS[key]["damage"] for key in RANGED) < MIN_MELEE_DAMAGE

# 前端画手持武器、掉落物、投射物用的只读外观表。12 个 art 互不相同。
SKINS = {key: {"name": w["name"], "short": w["short"], "kind": w["kind"],
               "art": w["art"], "tint": w["tint"], "ammo": w.get("ammo", 0),
               "shot": w.get("shot")}
         for key, w in WEAPONS.items()}
# 图鉴/提示用的被动文本表：每把武器两条被动，中文说明由服务端唯一提供。
PASSIVES = {key: {"name": w["passive"]["name"], "hint": w["passive"]["hint"],
                  "extra_name": (w.get("extra") or {}).get("name", ""),
                  "extra_hint": (w.get("extra") or {}).get("hint", "")}
            for key, w in WEAPONS.items()}


class WeaponsRule:
    key = "weapons"

    def __init__(self, rng=None):
        self.rng = rng or random.Random()
        self.reset(0)

    def reset(self, now):
        self.shots = []
        self.now = now
        self._players = ()

    def _launch(self, shooter, now, weapon, damage, speed, left, angle,
                target, splash, ratio, pierce, slow, slow_dur, knock,
                break_shield, skill=False):
        self.shots.append({
            "x": shooter.x + math.cos(angle) * 18,
            "y": (shooter.y - 18) + math.sin(angle) * 8,
            "vx": math.cos(angle) * speed, "vy": math.sin(angle) * speed,
            "angle": angle, "left": left, "speed": speed, "damage": damage,
            "owner": shooter.id, "team": shooter.team, "role": shooter.role,
            "name": shooter.name, "weapon": weapon, "target": target,
            "splash": splash, "ratio": ratio, "pierce": pierce,
            "slow": slow, "slow_dur": slow_dur, "knock": knock,
            "break_shield": break_shield, "skill": skill,
            "hits": set(), "dodged": set(), "born": now,
        })

    def spawn(self, shooter, now, weapon, angle=None, target=None, moving=False,
              damage=None):
        """发射一发投射物。angle 为锁敌方向（弧度），None 时退回朝 facing 水平射。

        武器被动在发射时结算：穿透、减速、击退、破盾、溅射都写进这一发子弹。
        damage 由 combat.strike 在扣弹药之前算好传入，最后一发不会因为 ammo 归零掉回空手伤害。
        """
        spec = WEAPONS[weapon]
        passive = spec.get("passive") or {}
        extra = spec.get("extra") or {}
        if angle is None:
            angle = math.pi if shooter.facing < 0 else 0.0
        if damage is None:
            damage = shooter.attack_damage(kind="ranged", moving=moving)
        if extra.get("key") == "locked" and target is not None:
            damage = max(1, int(round(damage * (1 + extra["bonus"]))))   # 弩：精准
        splash = spec.get("splash_radius", 0) * passive.get("splash", 1)
        ratio = spec.get("splash_ratio", 0) * passive.get("ratio", 1)
        self._launch(shooter, now, weapon, damage, spec["speed"], spec["range"], angle,
                     target, splash, ratio, passive.get("pierce", 0),
                     passive.get("slow", 0), passive.get("dur", 0),
                     passive.get("knock", 0), bool(passive.get("break_shield")))

    def bolt(self, shooter, now, damage, speed, range, weapon="dart", target=None, angle=None):
        """技能 bolt 原语复用投射物推进与碰撞，伤害由技能表给出。"""
        if angle is None:
            angle = math.pi if shooter.facing < 0 else 0.0
        self._launch(shooter, now, weapon, damage, speed, range, angle, target,
                     0, 1, 0, 0, 0, 0, False, skill=True)

    def drop_player(self, player_id):
        self.shots = [shot for shot in self.shots if shot["owner"] != player_id]

    def on_dash(self, arena, player, now):
        """完美闪避：贴着飞来的敌方投射物按 K，触发「见切」。"""
        for shot in self.shots:
            if shot["team"] == player.team or player.id in shot["dodged"]:
                continue
            dx, dy = player.x - shot["x"], (player.y - 18) - shot["y"]
            dist = math.hypot(dx, dy)
            if dist > 130:
                continue
            # 只有朝玩家飞的弹才算；背向飞走的不触发。
            if shot["vx"] * dx + shot["vy"] * dy <= 0:
                continue
            shot["dodged"].add(player.id)
            player.grant("perfect", now, 1.8)
            player.energy = min(100.0, player.energy + 8)
            player.dash_ready_at = min(player.dash_ready_at, now + .15)
            arena.effect("perfect_dodge", now, player.x, player.y - 30, player.role,
                         0, "见切", 8, pid=player.id)
            arena.event("perfect_dodge", player=player.name, dash=round(player.dash_cooldown(now), 2))
            break

    def tick(self, arena, now, dt=0):
        from rules.combat import apply_damage  # 延后导入，避免与 combat 循环依赖
        self.now = now
        alive = []
        for shot in self.shots:
            total = shot["speed"] * dt
            # 细分推进：1100 速度的标枪在 45ms 一帧里会走 49px，一次跨过目标就穿模。
            slices = max(1, math.ceil(total / 14)) if total else 1
            consumed = False
            for _ in range(slices):
                shot["x"] += shot["vx"] * dt / slices
                shot["y"] += shot["vy"] * dt / slices
                shot["left"] -= total / slices
                if shot["left"] <= 0 or not (40 <= shot["x"] <= 1560 and 30 <= shot["y"] <= 790):
                    consumed = True
                    break
                if self._collide(arena, shot, now, apply_damage):
                    consumed = True
                    break
            if not consumed:
                alive.append(shot)
        self.shots = alive

    def _collide(self, arena, shot, now, apply_damage):
        """推进后的一次碰撞结算：命中、穿透、溅射、减速、击退、破盾和闪避提示。"""
        owner = next((p for p in arena.players.values() if p.id == shot["owner"]), None)
        actor = owner or SimpleNamespace(id=shot["owner"], team=shot["team"],
                                         role=shot["role"], name=shot["name"],
                                         combo_target=None, combo_count=0)
        for target in arena.players.values():
            if target.team == shot["team"] or not target.hp:
                continue  # 同组穿透，倒地目标不结算
            if target.id in shot["hits"]:
                continue
            if math.hypot(target.x - shot["x"], target.y - shot["y"]) > 20:
                continue
            if now < target.invuln_until or now < target.shield_until:
                # 锁定弹可以被 K 闪避：无敌帧内子弹穿过去，只留一个「闪避」提示。
                if target.id not in shot["dodged"]:
                    shot["dodged"].add(target.id)
                    arena.effect("dodge", now, target.x, target.y - 20,
                                 target.role, shot["angle"], "闪避", pid=target.id)
                continue
            if shot["break_shield"]:
                target.shield_until = 0
            apply_damage(arena, actor, target, shot["damage"], now,
                         kind="ranged", armor_pierce=bool(shot["pierce"]))
            shot["hits"].add(target.id)
            if shot["slow"]:
                target.slow_ratio = max(target.slow_ratio, shot["slow"])
                target.slow_until = max(target.slow_until, now + shot["slow_dur"])
            if shot["knock"]:
                scale = max(1.0, math.hypot(shot["vx"], shot["vy"]))
                target.x = max(70, min(1560, target.x + shot["vx"] / scale * shot["knock"]))
                target.y = max(54, min(762, target.y + shot["vy"] / scale * shot["knock"]))
            if shot["splash"]:
                for other in arena.players.values():
                    if other is target or other.team == shot["team"] or not other.hp:
                        continue
                    if math.hypot(other.x - shot["x"], other.y - shot["y"]) <= shot["splash"]:
                        apply_damage(arena, actor, other,
                                     max(4, round(shot["damage"] * shot["ratio"])),
                                     now, kind="splash")
            if shot["pierce"] > 0:
                shot["pierce"] -= 1   # 穿透：继续飞，下一个目标还能命中
            else:
                return True
        return False

    def on_round_end(self, arena, now):
        self.reset(now)

    def snapshot(self):
        # 锁定准星：投射物飞行期间，在被锁目标的当前位置画标记。
        by_id = {p.id: p for p in self._players}
        marks = {(round(by_id[s["target"]].x), round(by_id[s["target"]].y))
                 for s in self.shots if s.get("target") in by_id
                 and by_id[s["target"]].hp}
        # 只发每 tick 会变的数据。skins/names/mag 由 /api/info 一次下发。
        return {
            "shots": [[round(s["x"]), round(s["y"]), round(s["angle"], 2), s["weapon"],
                       s["pierce"], s["slow"] > 0, s["knock"] > 0] for s in self.shots],
            "self": [[p.id, p.weapon, p.ammo] for p in self._players],
            "locks": [[x, y] for x, y in sorted(marks)],
        }

    def bind(self, players):
        """由 room.publish 注入当前玩家列表，避免在快照里重复遍历房间。"""
        self._players = players

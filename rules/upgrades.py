"""局内三选一强化：18 张卡、按玩家发牌、服务端生效，角色身上可见层数与光环。"""
import random

from rules.weapons import WEAPONS

# ── 参数集中在类顶部，单位写在注释里 ──
OFFER_SECONDS = 8.0        # 秒：一次待选的有效期
OFFER_COUNT = 3            # 张：一次发出的候选数
MIN_HIT_DAMAGE = 4         # 点：铁壁减免后单次命中的最低伤害
HASTE_CAP = .30            # 比例：快招最多减少 30% 攻击冷却（3 层 × 10%）
SPEED_CAP = .40            # 比例：疾行最多增加 40% 移速
DASH_CAP = .75             # 比例：轻盈最多减少 75% 闪避冷却
ARMOR_CAP = 16             # 点：铁壁最多减伤 16（4 层 × 4）
FOCUS_CAP = .36            # 比例：专注最多减少 36% 技能冷却

# 颜色、名称、字形与上限只在此处定义一次，前端从快照读取。
CARDS = (
    {"key": "damage",  "label": "重拳", "kind": "攻击", "color": "#ff8c79", "glyph": "拳", "max": 4, "value": 6,  "desc": "伤害 +6"},
    {"key": "reach",   "label": "长臂", "kind": "攻击", "color": "#ffd275", "glyph": "长", "max": 3, "value": 10, "desc": "攻击半径 +10"},
    {"key": "haste",   "label": "快招", "kind": "攻击", "color": "#62baff", "glyph": "快", "max": 3, "value": .10, "desc": "攻击冷却 -10%"},
    {"key": "berserk", "label": "逆风", "kind": "攻击", "color": "#ff6b6b", "glyph": "逆", "max": 2, "value": .18, "desc": "生命 <35% 时伤害 +18%"},
    {"key": "armor",   "label": "铁壁", "kind": "防御", "color": "#c69cff", "glyph": "铁", "max": 4, "value": 4,  "desc": "受伤 -4（最低 4）"},
    {"key": "vigor",   "label": "强身", "kind": "防御", "color": "#6ee0ae", "glyph": "强", "max": 3, "value": 15, "desc": "生命上限 +15"},
    {"key": "regen",   "label": "回春", "kind": "防御", "color": "#8fe3c0", "glyph": "回", "max": 3, "value": 10, "desc": "击倒回复 10 生命"},
    {"key": "aegis",   "label": "韧甲", "kind": "防御", "color": "#7fd7ff", "glyph": "韧", "max": 2, "value": .4, "desc": "重生护盾 +0.4 秒"},
    {"key": "speed",   "label": "疾行", "kind": "机动", "color": "#6ee0ae", "glyph": "疾", "max": 3, "value": .08, "desc": "移速 +8%"},
    {"key": "dashcd",  "label": "轻盈", "kind": "机动", "color": "#43dce8", "glyph": "轻", "max": 3, "value": .20, "desc": "闪避冷却 -20%"},
    {"key": "dashlen", "label": "疾风", "kind": "机动", "color": "#43dce8", "glyph": "风", "max": 3, "value": 12, "desc": "闪避距离 +12"},
    {"key": "focus",   "label": "专注", "kind": "技能", "color": "#b8a1ff", "glyph": "专", "max": 3, "value": .12, "desc": "技能冷却 -12%"},
    {"key": "arcane",  "label": "秘技", "kind": "技能", "color": "#b8a1ff", "glyph": "秘", "max": 3, "value": .12, "desc": "技能伤害 +12%"},
    {"key": "edge",    "label": "磨刃", "kind": "武器", "color": "#ffb36b", "glyph": "刃", "max": 3, "value": .10, "desc": "近战伤害 +10%"},
    {"key": "venom",   "label": "淬毒", "kind": "武器", "color": "#a8e06a", "glyph": "毒", "max": 3, "value": .12, "desc": "远程伤害 +12%"},
    {"key": "supply",  "label": "补给", "kind": "武器", "color": "#ffe28a", "glyph": "补", "max": 3, "value": 2,  "desc": "远程弹药 +2（仅持远程时出现）", "ranged_only": True},
    {"key": "scav",    "label": "拾荒", "kind": "武器", "color": "#d0c39a", "glyph": "拾", "max": 2, "value": 20, "desc": "拾取距离 +20"},
    {"key": "swift",   "label": "连捷", "kind": "综合", "color": "#ffd275", "glyph": "捷", "max": 2, "value": .25, "desc": "击倒后 2 秒移速 +25%"},
)
CARD_MAP = {card["key"]: card for card in CARDS}
COLORS = {card["key"]: card["color"] for card in CARDS}
GLYPHS = {card["key"]: card["glyph"] for card in CARDS}


class UpgradeRule:
    key = "upgrades"
    OFFER_SECONDS = OFFER_SECONDS
    OFFER_COUNT = OFFER_COUNT
    MIN_HIT_DAMAGE = MIN_HIT_DAMAGE
    COLORS = COLORS
    GLYPHS = GLYPHS
    CARDS = CARDS

    def __init__(self, rng=None):
        self.rng = rng or random.Random()
        self.reset(0)

    def reset(self, now):
        self.now = now
        self.offers = {}     # player_id -> {"options": [...], "deadline": 绝对时钟}
        self.stacks = {}     # player_id -> {card_key: 层数}
        self.seq = 0

    def on_attack(self, arena, player, now):
        return False

    def on_round_end(self, arena, now):
        self.now = now
        self.offers.clear()

    def tick(self, arena, now, dt=0):
        self.now = now
        if arena.finished:
            self.offers.clear()
            return
        live = {p.id for p in arena.players.values()}
        for player_id in list(self.offers):
            offer = self.offers[player_id]
            if player_id not in live or now >= offer["deadline"]:
                del self.offers[player_id]
        for player_id in list(self.stacks):
            if player_id not in live:
                del self.stacks[player_id]

    def drop_player(self, player_id):
        self.offers.pop(player_id, None)
        self.stacks.pop(player_id, None)

    def on_kill(self, arena, killer, victim, now):
        self.now = now
        if arena.mode != "match" or arena.finished:
            return
        if not getattr(killer, "hp", 0) or victim.hp:
            return
        killer_id = getattr(killer, "id", None)
        if killer_id is None:
            return
        self.offers.pop(victim.id, None)         # 倒地者的待选作废
        existing = self.offers.get(killer_id)
        if existing is not None:                  # 只刷新时间，不叠加
            existing["deadline"] = now + self.OFFER_SECONDS
            return
        options = self._draw(killer)
        if not options:
            return
        self.seq += 1
        self.offers[killer_id] = {"options": options,
                                  "deadline": now + self.OFFER_SECONDS}
        arena.event("upgrade_offer", player=killer.name, target=victim.name)

    def _available(self, player):
        used = self.stacks.get(getattr(player, "id", None), {})
        armed = WEAPONS.get(getattr(player, "weapon", ""), {})
        for card in CARDS:
            level = used.get(card["key"], 0)
            if level >= card["max"]:
                continue
            if card.get("ranged_only") and armed.get("kind") != "ranged":
                continue
            yield card, level

    def _draw(self, player):
        pool = [(card, level) for card, level in self._available(player)]
        if not pool:
            return []
        size = min(self.OFFER_COUNT, len(pool))
        return [{"key": card["key"], "label": card["label"], "kind": card["kind"],
                 "color": card["color"], "glyph": card["glyph"], "stack": level,
                 "max": card["max"], "desc": card["desc"]}
                for card, level in self.rng.sample(pool, size)]

    def choose(self, arena, player, index, now):
        """无 offer、过期、重复提交一律幂等；越界才抛 ValueError → 400。"""
        self.now = now
        offer = self.offers.get(player.id)
        if offer is None:
            return False
        if now >= offer["deadline"]:
            del self.offers[player.id]
            return False
        options = offer["options"]
        if type(index) is not int or not 0 <= index < len(options):
            raise ValueError("请选择当前有效的一张强化卡。")
        card = options[index]
        key = card["key"]
        del self.offers[player.id]
        levels = self.stacks.setdefault(player.id, {})
        level = min(card["max"], levels.get(key, 0) + 1)
        levels[key] = level
        self._apply(player, key, level)
        arena.event("upgrade", player=player.name, key=key,
                    label=card.get("label", CARD_MAP.get(key, {}).get("label", key)),
                    stack=level, maximum=card.get("max", CARD_MAP.get(key, {}).get("max", 1)),
                    color=card.get("color", COLORS.get(key, "")))
        return True

    def _apply(self, player, key, level):
        card = CARD_MAP[key]
        value = card["value"]
        player.up[key] = level
        if key == "damage":
            player.upgrade_damage = level * value
        elif key == "reach":
            player.upgrade_reach = level * value
        elif key == "haste":
            player.upgrade_haste = round(min(HASTE_CAP, level * value), 4)
        elif key == "armor":
            player.upgrade_armor = min(ARMOR_CAP, level * value)
        elif key == "speed":
            player.upgrade_speed = round(min(SPEED_CAP, level * value), 4)
        elif key == "dashcd":
            player.upgrade_dash = round(min(DASH_CAP, level * value), 4)
        elif key == "vigor":
            player.max_hp += value            # 立即生效；重生时由 spawn 按层数重算
            player.hp += value
        elif key == "regen":
            player.kill_heal = level * value
        elif key == "supply":
            if WEAPONS.get(player.weapon, {}).get("kind") == "ranged":
                player.ammo += value
        # berserk / aegis / dashlen / focus / arcane / edge / venom / scav / swift
        # 由 Player 的唯一公式方法直接读 up 字典，不在这里重复写公式。

    def snapshot(self):
        return {
            "offers": [
                {"player": player_id,
                 "remain": round(max(0.0, offer["deadline"] - self.now), 1),
                 "options": [dict(option,
                                  stack=self.stacks.get(player_id, {}).get(option["key"], 0))
                             for option in offer["options"]]}
                for player_id, offer in sorted(self.offers.items())
            ],
            "stacks": [[player_id, [[key, count] for key, count in sorted(levels.items())]]
                       for player_id, levels in sorted(self.stacks.items()) if levels],
            "colors": dict(COLORS),
            "glyphs": dict(GLYPHS),
        }

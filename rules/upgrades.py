"""局内三选一强化：击倒对手后发放限时强化选择。"""
import random


class UpgradeRule:
    key = "upgrades"

    # 参数集中在这里，注释注明单位。3 分钟一局，层数上限为 4。
    OFFER_SECONDS = 8.0        # 秒：一次待选的有效期
    OFFER_COUNT = 3            # 张：一次发出的候选数
    MAX_STACKS = 4             # 层：每张卡的叠加上限
    MIN_HIT_DAMAGE = 4         # 点：铁壁减免后单次命中的最低伤害
    DAMAGE_PER_STACK = 6       # 点：重拳每层攻击加成
    REACH_PER_STACK = 12       # 逻辑距离：长臂每层攻击半径加成
    HASTE_PER_STACK = 0.12     # 比例：快招每层攻击冷却减少
    SPEED_PER_STACK = 0.10     # 比例：疾行每层移动速度增加
    DASH_PER_STACK = 0.25      # 比例：轻盈每层闪避冷却减少
    ARMOR_PER_STACK = 5        # 点：铁壁每层受到伤害减免
    HASTE_CAP = 0.48           # 比例：攻击冷却最多减少 48%
    SPEED_CAP = 0.40           # 比例：移动速度最多增加 40%
    DASH_CAP = 0.75            # 比例：闪避冷却最多减少 75%
    ARMOR_CAP = 15             # 点：每次受击最多减免 15 点

    # 颜色只在本规则定义一次，前端从快照读取，不另抄一份。
    COLORS = {
        "damage": "#ff8c79",
        "reach": "#ffd275",
        "haste": "#62baff",
        "speed": "#6ee0ae",
        "dash": "#43dce8",
        "armor": "#c69cff",
    }
    CARDS = (
        ("damage", "重拳"),
        ("reach", "长臂"),
        ("haste", "快招"),
        ("speed", "疾行"),
        ("dash", "轻盈"),
        ("armor", "铁壁"),
    )

    def __init__(self, rng=None):
        self.rng = rng or random.Random()
        self.reset(0)

    def reset(self, now):
        self.now = now
        # player_id -> {"options": [...], "deadline": 绝对时钟}
        self.offers = {}
        self.stacks = {}  # player_id -> {card_key: 层数}
        self.seq = 0

    def on_attack(self, arena, player, now):
        # 未命中时本机制不处理，留给其他规则（例如箱子）。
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

    def on_kill(self, arena, killer, victim, now):
        self.now = now
        if arena.mode != "match" or arena.finished or victim.hp or not killer.hp:
            return
        # 倒地者手里的待选立即作废；倒地者本身不会因这次击倒获得强化。
        self.offers.pop(victim.id, None)
        existing = self.offers.get(killer.id)
        if existing is not None:
            # 同一时刻最多一个 offer：再次击倒只刷新剩余时间，不叠加。
            existing["deadline"] = now + self.OFFER_SECONDS
            return
        options = self._draw(killer.id)
        if not options:
            return
        self.seq += 1
        self.offers[killer.id] = {
            "options": options,
            "deadline": now + self.OFFER_SECONDS,
        }
        arena.event("upgrade_offer", player=killer.name, target=victim.name)

    def _draw(self, player_id):
        used = self.stacks.get(player_id, {})
        pool = [(key, label) for key, label in self.CARDS
                if used.get(key, 0) < self.MAX_STACKS]
        if not pool:
            return []
        size = min(self.OFFER_COUNT, len(pool))
        return [{"key": key, "label": label, "color": self.COLORS[key],
                 "max": self.MAX_STACKS}
                for key, label in self.rng.sample(pool, size)]

    def choose(self, arena, player, index, now):
        """返回本次是否生效；无 offer、过期、重复提交都按幂等处理。"""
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
        key = options[index]["key"]
        label = options[index]["label"]
        del self.offers[player.id]
        stacks = self.stacks.setdefault(player.id, {})
        stacks[key] = min(self.MAX_STACKS, stacks.get(key, 0) + 1)
        level = stacks[key]
        if key == "damage":
            player.upgrade_damage = level * self.DAMAGE_PER_STACK
        elif key == "reach":
            player.upgrade_reach = level * self.REACH_PER_STACK
        elif key == "haste":
            player.upgrade_haste = round(min(self.HASTE_CAP, level * self.HASTE_PER_STACK), 4)
        elif key == "speed":
            player.upgrade_speed = round(min(self.SPEED_CAP, level * self.SPEED_PER_STACK), 4)
        elif key == "dash":
            player.upgrade_dash = round(min(self.DASH_CAP, level * self.DASH_PER_STACK), 4)
        elif key == "armor":
            player.upgrade_armor = min(self.ARMOR_CAP, level * self.ARMOR_PER_STACK)
        arena.event("upgrade", player=player.name, key=key, label=label,
                    stack=level, maximum=self.MAX_STACKS)
        return True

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
            "colors": dict(self.COLORS),
        }

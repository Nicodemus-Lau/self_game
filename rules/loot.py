"""武器补给：每 10 秒在场地随机刷一把随机武器，走上去自动拾取。

课堂版不再放木桩：没有可以打的靶子，所有武器都来自天上的补给掉落。
"""
import math
import random
from rules.weapons import WEAPONS, SKINS, PASSIVES


class LootRule:
    key = "loot"
    interval = 10.0       # 秒：固定每 10 秒掉一把随机武器
    first_delay = 3.0     # 秒：开战后第一把提前一点，避免开局空手干等
    limit = 6             # 把：场上同时存在的补给上限
    drop_life = 30.0      # 秒：落地后保留时间
    pickup_range = 38     # 逻辑距离：拾取半径

    def __init__(self, rng=None):
        self.rng = rng or random.Random()
        self.reset(0)

    def reset(self, now):
        self.items = []
        self.now = now
        self.next_drop = now + self.first_delay

    def _spot(self, arena):
        for _ in range(14):
            x, y = self.rng.randint(220, 1380), self.rng.randint(150, 670)
            neighbors = [*[(p.x, p.y) for p in arena.players.values()],
                         *[(item["x"], item["y"]) for item in self.items]]
            if all(math.hypot(x - a, y - b) >= 78 for a, b in neighbors):
                return x, y
        return None

    def _drop(self, arena, now):
        """随机一把武器落地：外观、被动、名称都由武器表提供。"""
        weapon = self.rng.choice(list(WEAPONS))
        spot = self._spot(arena)
        if spot is None:
            return
        skin = SKINS[weapon]
        self.items.append({"type": "weapon", "weapon": weapon, "x": spot[0],
                           "y": spot[1], "expires": now + self.drop_life,
                           "born": now})
        arena.effect("loot", now, spot[0], spot[1], 0, 0, skin["name"])
        arena.event("loot", weapon=skin["name"], art=skin["art"],
                    passive=PASSIVES[weapon]["name"])

    def tick(self, arena, now, dt=0):
        self.now = now
        # 固定 10 秒节奏：落后多拍时按 10 秒补，不因为卡顿一次刷一堆。
        while now >= self.next_drop:
            self.next_drop += self.interval
            if sum(item["type"] == "weapon" for item in self.items) < self.limit:
                self._drop(arena, now)
        keep = []
        for item in self.items:
            if item["type"] != "weapon":
                keep.append(item)
                continue
            if now >= item["expires"]:
                continue
            reach = self.pickup_range + 20 * min(2, self._scav(item, arena))
            near = [(math.hypot(p.x - item["x"], p.y - item["y"]), p)
                    for p in arena.players.values() if p.hp]
            if near and min(near, key=lambda pair: pair[0])[0] <= reach:
                p = min(near, key=lambda pair: pair[0])[1]
                p.weapon = item["weapon"]
                p.ammo = WEAPONS[item["weapon"]].get("ammo", 0)  # 近战覆盖并清 0
                passive = PASSIVES[p.weapon]
                arena.effect("pickup", now, p.x, p.y - 24, p.role, 0,
                             WEAPONS[p.weapon]["name"] + ' · ' + passive["name"])
                arena.event("pickup", player=p.name, weapon=WEAPONS[p.weapon]["name"],
                            ammo=p.ammo, passive=passive["name"], hint=passive["hint"])
            else:
                keep.append(item)
        self.items = keep

    def _scav(self, item, arena):
        # 拾荒加成看的是各自玩家，取范围内持有该层数的人。
        level = 0
        for p in arena.players.values():
            if p.hp and math.hypot(p.x - item["x"], p.y - item["y"]) <= self.pickup_range + 40:
                level = max(level, min(2, p.up.get("scav", 0)))
        return level

    def snapshot(self):
        items = []
        for item in self.items:
            if item["type"] != "weapon":
                continue
            skin = SKINS[item["weapon"]]
            passive = PASSIVES[item["weapon"]]
            items.append({"type": "weapon", "weapon": item["weapon"],
                          "x": item["x"], "y": item["y"],
                          "art": skin["art"], "tint": skin["tint"],
                          "name": skin["name"], "passive": passive["name"],
                          "remain": round(max(0.0, item["expires"] - self.now), 1)})
        # next：距离下一次补给还有几秒，HUD 与地面光圈都靠它倒计时。
        return {"items": items, "next": round(max(0.0, self.next_drop - self.now), 1),
                "interval": self.interval}

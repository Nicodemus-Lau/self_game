"""可打碎的木桩与武器掉落。key 保持 crates 不变，快照改为 {"items": [...]}。"""
import math
import random
from rules.weapons import WEAPONS, MELEE, RANGED

class CrateRule:
    key = "crates"
    limit = 5             # 个：场上同时存在的木桩上限
    interval = 3.0        # 秒：补一个木桩的间隔
    dummy_hp = 3          # 点：木桩耐久
    drop_life = 16.0      # 秒：武器掉落在场时间
    pickup_range = 38     # 逻辑距离：拾取半径

    def __init__(self, rng=None):
        self.rng = rng or random.Random()
        self.reset(0)

    def reset(self, now):
        self.items = []
        self.next_spawn = now + 1.5

    def _spot(self, arena):
        for _ in range(12):
            x, y = self.rng.randint(220, 1380), self.rng.randint(150, 670)
            neighbors = [*[(p.x, p.y) for p in arena.players.values()],
                         *[(item["x"], item["y"]) for item in self.items]]
            if all(math.hypot(x - a, y - b) >= 75 for a, b in neighbors):
                return x, y
        return None

    def _weapon(self):
        pool = MELEE if self.rng.random() < .5 else RANGED
        return self.rng.choice(pool)

    def tick(self, arena, now, dt=0):
        if now >= self.next_spawn:
            self.next_spawn = now + self.interval
            if sum(item["type"] == "dummy" for item in self.items) < self.limit:
                spot = self._spot(arena)
                if spot:
                    self.items.append({"type": "dummy", "x": spot[0], "y": spot[1],
                                       "hp": self.dummy_hp})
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
                arena.event("pickup", player=p.name, weapon=WEAPONS[p.weapon]["name"],
                            ammo=p.ammo)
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

    def damage_dummy(self, arena, x, y, radius, now, amount=1):
        """普攻、技能和投射物都通过这里扣木桩耐久。"""
        near = [item for item in self.items if item["type"] == "dummy"
                and math.hypot(item["x"] - x, item["y"] - y) <= radius]
        if not near:
            return False
        item = min(near, key=lambda obj: math.hypot(obj["x"] - x, obj["y"] - y))
        item["hp"] -= amount
        if item["hp"] <= 0:
            item.update(type="weapon", weapon=self._weapon(), expires=now + self.drop_life)
            arena.event("dummy", weapon=WEAPONS[item["weapon"]]["name"])
        return True

    def on_attack(self, arena, player, now):
        return self.damage_dummy(arena, player.x, player.y, player.attack_radius(), now, 1)

    def snapshot(self):
        return {"items": [{"type": item["type"], "x": item["x"], "y": item["y"],
                           **({"hp": item["hp"]} if item["type"] == "dummy"
                              else {"weapon": item["weapon"]})}
                          for item in self.items]}

"""g00 武器三档 + 耐久 的自检。

运行： .\\runtime\\python.exe -X utf8 verify_g00_weapon.py

注意：Arena.set_mode() 会调用 p.spawn()，把站位和武器一起清零。
所以所有测试都必须"先进模式、再摆位/发武器"。
"""
import json
import random
import unittest

from config import CRATE_WEAPON_BONUS, CRATE_WEAPON_LIFE, ROLE_STATS, WEAPONS, WEAPON_ORDER
from room import Arena
from rules.loot import CrateRule


def make(mode="match"):
    rule = CrateRule(random.Random(7))
    arena = Arena([rule])
    p, _ = arena.join("甲", 0, 0, 1)
    q, _ = arena.join("乙", 1, 0, 2)
    arena.set_mode(mode, 0)
    arena.players[p].token = p
    arena.players[q].token = q
    return rule, arena, arena.players[p], arena.players[q]


def arm(p, tier):
    p.weapon = tier
    p.weapon_uses = WEAPONS[tier]["uses"]
    p.bonus_damage = WEAPONS[tier]["damage"]


class WeaponTierChecks(unittest.TestCase):
    # 1 掉落：箱子碎裂后掉出的 kind 必须是三档之一，并带过期时间
    def test_drop_is_one_of_three_tiers(self):
        rule, arena, a, b = make()
        a.x, a.y = 300, 300
        b.x, b.y = 1000, 600
        rule.items = [{"type": "crate", "x": 340, "y": 300, "hp": 2}]
        for seq, now in enumerate((2.0, 2.6), 1):
            arena.submit(a.token, seq, 0, 0, True, now)
            arena.step(now, 0)
        item = rule.items[0]
        self.assertEqual(item["type"], "weapon")
        self.assertIn(item["kind"], WEAPON_ORDER)
        self.assertAlmostEqual(item["expires"], 2.6 + CRATE_WEAPON_LIFE, places=3)

    # 2 拾取：写入档位、次数与伤害加成，地面道具消失，事件带武器名
    def test_pickup_writes_tier_fields(self):
        rule, arena, a, b = make()
        a.x, a.y = 500, 400
        b.x, b.y = 1000, 600
        rule.items = [{"type": "weapon", "kind": "hammer", "x": 505, "y": 400,
                       "expires": 99.0}]
        arena.step(1.0, 0)
        self.assertEqual(a.weapon, "hammer")
        self.assertEqual(a.weapon_uses, WEAPONS["hammer"]["uses"])
        self.assertEqual(a.bonus_damage, WEAPONS["hammer"]["damage"])
        self.assertEqual([i for i in rule.items if i["type"] == "weapon"], [])   # 自动刷新的箱子不算
        self.assertTrue(any(e["kind"] == "pickup" and e.get("weapon") == "hammer"
                            for e in arena.log))

    # 3 耐久：出手即扣，用完立刻回到空手、加成一并清空
    def test_durability_consumed_and_broken(self):
        rule, arena, a, b = make()
        a.x, a.y = 300, 300
        b.x, b.y = 1000, 600
        arm(a, "hammer")
        a.cooldown = 0
        arena.submit(a.token, 1, 0, 0, True, 1.0)
        arena.step(1.0, 0)
        self.assertEqual(a.weapon_uses, WEAPONS["hammer"]["uses"] - 1)
        self.assertEqual(a.weapon, "hammer")
        for seq in range(2, 8):
            a.cooldown = 0
            arena.submit(a.token, seq, 0, 0, True, float(seq))
            arena.step(float(seq), 0)
        self.assertEqual((a.weapon, a.weapon_uses, a.bonus_damage), ("", 0, 0))
        self.assertTrue(any(e["kind"] == "weapon_broken" for e in arena.log))

    # 4 距离：长枪的 reach 加成必须在筛选目标之前生效
    def test_spear_reach_extends_hit(self):
        base = ROLE_STATS[0]["range"]
        gap = base + 20                      # 空手够不到，长枪（+34）够得到
        for tier, expect_hit in (("", False), ("spear", True)):
            rule, arena, a, b = make()
            a.x, a.y = 300, 300
            b.x, b.y = 300 + gap, 300
            b.hp = b.max_hp = 400
            b.shield_until = 0
            if tier:
                arm(a, tier)
            a.cooldown = 0
            arena.submit(a.token, 1, 0, 0, True, 1.0)
            arena.step(1.0, 0)
            self.assertEqual(b.hp < 400, expect_hit, f"tier={tier or '空手'}")

    # 5 移速：档位的速度增量是绝对量，重锤明显更慢
    def test_hammer_slows_movement(self):
        rule, arena, a, b = make("move")
        a.x, a.y = 200, 300
        arena.submit(a.token, 1, 1, 0, False, 0.1)
        arena.step(0.2, 0.1)
        plain = a.x - 200
        a.x = 200
        a.weapon = "hammer"
        arena.submit(a.token, 2, 1, 0, False, 0.3)
        arena.step(0.4, 0.1)
        slowed = a.x - 200
        self.assertLess(slowed, plain)
        self.assertAlmostEqual(plain - slowed, 45 * 0.1, places=4)

    # 6 不叠加：已经持枪时走过另一把不拾取、不覆盖
    def test_no_stacking(self):
        rule, arena, a, b = make()
        a.x, a.y = 500, 400
        b.x, b.y = 1000, 600
        arm(a, "sword")
        rule.items = [{"type": "weapon", "kind": "hammer", "x": 505, "y": 400,
                       "expires": 99.0}]
        arena.step(1.0, 0)
        self.assertEqual(a.weapon, "sword")
        self.assertEqual([i["kind"] for i in rule.items if i["type"] == "weapon"], ["hammer"])

    # 7 快照：前端拿得到 kind，但拿不到服务端过期时间
    def test_snapshot_fields(self):
        rule, arena, a, b = make()
        rule.items = [{"type": "weapon", "kind": "spear", "x": 700, "y": 400,
                       "expires": 99.0}]
        row = rule.snapshot(50.0)[0]
        self.assertEqual(row["type"], "weapon")
        self.assertEqual(row["kind"], "spear")
        self.assertNotIn("expires", row)
        self.assertIn("life", row)

    # 8 状态表：长度 26，原 24 字段顺序不变，尾部是次数与档位序号
    def test_roster_tail_fields(self):
        rule, arena, a, b = make()
        arm(a, "spear")
        arena.publish(1.0)
        row = json.loads(arena._payload)["players"][0]
        self.assertEqual(len(row), 26)
        self.assertEqual(row[24], WEAPONS["spear"]["uses"])
        self.assertEqual(row[25], WEAPON_ORDER.index("spear") + 1)
        self.assertEqual(row[10], WEAPONS["spear"]["damage"])   # 原 bonus 字段位置未变

    # 附：三档伤害都不低于原版固定加成，保证"两击击倒"节奏不被削弱
    def test_all_tiers_keep_baseline_damage(self):
        for tier in WEAPON_ORDER:
            self.assertGreaterEqual(WEAPONS[tier]["damage"], CRATE_WEAPON_BONUS)


if __name__ == "__main__":
    unittest.main(verbosity=2)

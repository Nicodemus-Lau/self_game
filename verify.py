import json, math, random, threading, time, unittest
from concurrent.futures import ThreadPoolExecutor
from urllib.error import HTTPError
from urllib.request import build_opener, ProxyHandler, Request

from config import MATCH_SECONDS
from player import Player
from room import Arena
from rules.combat import apply_damage, strike
from rules.core import EnergyCore
from rules.features import make_features
from rules.loot import LootRule
from rules.skills import (SkillsRule, SKILLS, FX_COLORS, SKILL_COLORS, SKILL_INFO,
                          ULTIMATES, ULT_INFO, ULT_COLORS)
from rules.upgrades import UpgradeRule
from rules.weapons import (WEAPONS, MELEE, RANGED, SKINS, PASSIVES, WeaponsRule,
                           MELEE_USES, RANGED_AMMO, MIN_MELEE_DAMAGE)
from rules.combat import nearest_enemy
from web import ArenaServer, handler_class


def make_arena(count=2, same_team=False, rng=42, flow=False):
    """Fixed random seed and manual clock."""
    loot, arms, skills, upgrades = (LootRule(random.Random(rng)),
                                    WeaponsRule(random.Random(rng + 1)),
                                    SkillsRule(),
                                    UpgradeRule(random.Random(rng + 2)))
    arena = Arena([loot, arms, skills, upgrades], flow=flow)
    tokens = []
    for i in range(count):
        token, _ = arena.join("学员" + str(i), i % 6, 0, 1 if same_team else i + 1)
        tokens.append(token)
    arena.set_mode("match", 0)
    loot.next_drop = 10 ** 9          # 测试自己摆放补给，避免自动刷新干??
    loot.next_heal = 10 ** 9
    return arena, loot, arms, upgrades, tokens


def swing(arena, token, seq, t, x=None, y=None):
    p = arena.players[token]
    if x is not None:
        p.x, p.y = x, y
    p.shield_until = 0
    arena.submit(token, seq, 0, 0, True, t)
    arena.step(t, 0)


def knock(arena, tokens, attacker, victim, t, seq, x0=300, y0=300):
    atk, vic = arena.players[tokens[attacker]], arena.players[tokens[victim]]
    atk.x, atk.y = x0, y0
    vic.x, vic.y = x0 + 70, y0
    atk.hp, atk.revive_at, atk.shield_until = max(atk.hp, 34), 0, 0
    vic.hp, vic.shield_until = 34, 0
    swing(arena, tokens[attacker], seq, t)


class Checks(unittest.TestCase):
    def test_roles_and_stats(self):
        # 火面厚皮：上??115，出生满血??
        a, _, _, _, tokens = make_arena(1)
        fire = a.players[tokens[0]]
        fire.role = 4
        fire.spawn(0)
        self.assertEqual((fire.max_hp, fire.hp), (115, 115))

        # 杰登铁下巴：52 ??49，且最??5 点??
        boxer = Player(99, "拳手", 2, 0, 0)
        self.assertEqual(boxer.take_damage(52), 49)
        self.assertEqual(boxer.take_damage(1), 5)

        # 娜琳钢筋铁骨：血量低??40% ??+20%??
        muay = Player(98, "泰拳", 5, 0, 0)
        muay.hp = 30
        self.assertEqual(muay.attack_damage(), 41)
        muay.hp = 100
        self.assertEqual(muay.attack_damage(), 34)

        # 借力：同一目标连续两次命中后，第三??+30%；换目标清零??
        borrow = Player(97, "功夫", 0, 0, 0)
        target = Player(96, "对手", 1, 0, 0)
        self.assertEqual(borrow.attack_damage(target=target), 34)
        borrow.combo_target, borrow.combo_count = target.id, 2
        self.assertEqual(borrow.attack_damage(target=target), 44)
        self.assertEqual(borrow.attack_damage(target=Player(95, "别队", 1, 0, 0)), 34)

        # 节奏（移动中 +12%）与灵蛇步（移??+8%、闪??+12%）??
        self.assertEqual(Player(94, "卡波耶拉", 3, 0, 0).attack_damage(moving=True), 38)
        serpent = Player(93, "Kalari", 1, 0, 0)
        self.assertGreater(serpent.move_speed(), Player(92, "基线", 0, 0, 0).move_speed())
        self.assertGreater(serpent.dash_distance(), 105)

    def test_loot_and_weapons(self):
        # 没有木桩：补给规则只产武器，??10 秒一把的固定节奏刷新??
        a, loot, arms, _, tokens = make_arena(1)
        x = a.players[tokens[0]]
        self.assertFalse(hasattr(loot, "damage_dummy"))
        self.assertEqual(loot.snapshot()["items"], [])
        loot.next_drop = 1.0
        loot.tick(a, 1.0, 0)
        items = loot.snapshot()["items"]
        self.assertEqual(len(items), 1)
        self.assertEqual(items[0]["type"], "weapon")
        self.assertIn(items[0]["weapon"], WEAPONS)
        self.assertTrue(items[0]["passive"])
        self.assertEqual(loot.snapshot()["interval"], 10.0)
        self.assertAlmostEqual(items[0]["remain"], 8.0, delta=.01)
        # 武器落地 8 秒没被捡走会自动消失；先关掉后续刷新单独观察这一把??
        loot.next_drop = 10 ** 9
        loot.tick(a, 8.9, 0)
        self.assertEqual(len(loot.snapshot()["items"]), 1)
        loot.tick(a, 9.05, 0)
        self.assertEqual(loot.snapshot()["items"], [])
        # 再推 10 秒掉一把，倒计时重新回??10 秒??
        loot.next_drop = 11.0
        loot.tick(a, 11.0, 0)
        self.assertEqual(len(loot.snapshot()["items"]), 1)
        self.assertAlmostEqual(loot.snapshot()["next"], 10.0, delta=.01)

        # 拾取长弓：dmg 42、ammo 6?? 发后回落到空??34??
        x.weapon, x.ammo = "", 0
        x.x, x.y = 300, 300
        loot.items = [{"type": "weapon", "weapon": "bow", "x": 300, "y": 300,
                       "expires": 99}]
        a.step(2.8, 0)
        self.assertEqual((x.weapon, x.ammo), ("bow", 6))
        self.assertTrue(any(e["kind"] == "pickup" and e.get("passive") for e in a.log))
        self.assertEqual(x.attack_damage(kind="ranged"), 42)
        a.publish(2.8)
        self.assertEqual(json.loads(a._payload)["players"][0][11], 42)
        for i in range(6):
            swing(a, tokens[0], 10 + i, 3.2 + i * .7, 300, 300)
        self.assertEqual(x.ammo, 0)
        self.assertEqual((x.weapon, x.ammo), ("", 0))   # 远程射空后武器也直接消失
        self.assertTrue(any(e["kind"] == "depleted" for e in a.log))
        swing(a, tokens[0], 30, 8.0, 300, 300)
        self.assertEqual(x.attack_damage(), 34)          # 下一击已经是空手角色普攻
        a.publish(8.0)
        self.assertEqual(json.loads(a._payload)["players"][0][11], 34)

        # 远程单发严格低于近战最低值；重生清空武器但保留强化??
        self.assertLess(max(WEAPONS[k]["damage"] for k in RANGED), MIN_MELEE_DAMAGE)
        self.assertGreaterEqual(MIN_MELEE_DAMAGE, 46)
        x.upgrade_damage, x.weapon, x.ammo = 6, "sword", 3
        x.spawn(9.0)
        self.assertEqual((x.weapon, x.ammo, x.upgrade_damage), ("", 0, 6))

    def test_heal_pickups_and_energy_regen(self):
        # 回血包：独立刷新，受伤的人拾取恢??25；满血不浪费，超出上限只补到满??
        a, loot, _, _, tokens = make_arena(1)
        p = a.players[tokens[0]]
        p.hp, p.max_hp = 60, 100
        p.x, p.y = 300, 300
        loot.next_heal = 1.0
        loot.tick(a, 1.0, 0)
        heals = [item for item in loot.items if item["type"] == "heal"]
        self.assertEqual(len(heals), 1)
        self.assertEqual(heals[0]["amount"], 25)
        snap = loot.snapshot()
        self.assertTrue(any(item["type"] == "heal" and item["amount"] == 25
                            for item in snap["items"]))
        self.assertIn("nextHeal", snap)
        heals[0]["x"], heals[0]["y"] = p.x, p.y
        loot.tick(a, 1.1, 0)
        self.assertEqual(p.hp, 85)
        self.assertTrue(any(e["kind"] == "heal" and e["amount"] == 25 for e in a.log))
        self.assertTrue(any(e[0] == "heal_pickup" and e[8] == p.id for e in a.effects))
        self.assertFalse(any(item["type"] == "heal" for item in loot.items))
        # 满血站在回血包上不会被消耗??
        loot.items = [{"type": "heal", "x": p.x, "y": p.y, "expires": 99,
                       "born": 0, "amount": 25}]
        p.hp = p.max_hp
        loot.tick(a, 1.2, 0)
        self.assertTrue(any(item["type"] == "heal" for item in loot.items))
        # 残血 5 点只补到上限，多出的治疗不溢出??
        p.hp = p.max_hp - 5
        loot.tick(a, 1.3, 0)
        self.assertEqual(p.hp, p.max_hp)
        self.assertFalse(any(item["type"] == "heal" for item in loot.items))

        # 大招能量：打??挨打充能之外，不打架时自动回复但不能很快??.6/秒）??
        a2, _, _, _, tk2 = make_arena(1)
        x = a2.players[tk2[0]]
        x.energy = 0.0
        a2.step(1.0, 2.0)
        self.assertAlmostEqual(x.energy, 3.2, delta=.001)
        x.energy = 99.0
        a2.step(2.0, 5.0)
        self.assertEqual(x.energy, 100.0)

    def test_role_attacks_and_area_damage(self):
        # 每个角色空手普攻形状不同：掌刀扇形、月轮扫环形、铁山靠击退??
        a, _, _, _, tokens = make_arena(4)
        p = a.players[tokens[0]]
        foes = [a.players[t] for t in tokens[1:]]
        p.role, p.weapon, p.ammo, p.x, p.y, p.facing = 1, "", 0, 300, 300, 1
        p.shield_until = 0
        for foe, (x, y) in zip(foes, [(360, 300), (360, 260), (220, 300)]):
            foe.hp = foe.max_hp = 100
            foe.shield_until = foe.invuln_until = 0
            foe.x, foe.y = x, y
        strike(a, p, list(a.players.values()), 1.0)
        self.assertLess(foes[0].hp, 100)          # 主目??
        self.assertLess(foes[1].hp, 100)          # 扇形内的第二??
        self.assertEqual(foes[2].hp, 100)         # 背后不在扇形??
        self.assertTrue(any(e[0] == "attack" and e[6] == "role:1" for e in a.effects))

        # 露娜月轮扫：周身最??3 人??
        a2, _, _, _, tk2 = make_arena(5)
        q = a2.players[tk2[0]]
        q.role, q.weapon, q.ammo, q.x, q.y = 3, "", 0, 300, 300
        q.shield_until = 0
        around = [a2.players[t] for t in tk2[1:]]
        for i, (foe, (x, y)) in enumerate(zip(around,
                [(360, 300), (300, 360), (240, 300), (300, 240)])):
            foe.hp = foe.max_hp = 100
            foe.shield_until = foe.invuln_until = 0
            foe.x, foe.y = x, y
        strike(a2, q, list(a2.players.values()), 2.0)
        self.assertEqual(sum(foe.hp < 100 for foe in around), 3)
        self.assertTrue(any(e[0] == "attack" and e[6] == "role:3" for e in a2.effects))

        # 火面铁山靠：命中的人被推离，且范围最??3 人??
        a3, _, _, _, tk3 = make_arena(4)
        h = a3.players[tk3[0]]
        h.role, h.weapon, h.ammo, h.x, h.y, h.facing = 4, "", 0, 300, 300, 1
        h.shield_until = 0
        targets = [a3.players[t] for t in tk3[1:]]
        for foe, (x, y) in zip(targets, [(340, 300), (300, 340), (260, 300)]):
            foe.hp = foe.max_hp = 100
            foe.shield_until = foe.invuln_until = 0
            foe.x, foe.y = x, y
        strike(a3, h, list(a3.players.values()), 3.0)
        self.assertGreater(targets[0].x, 340)
        self.assertGreater(targets[1].y, 340)

        # 空手节奏也不一样：铁山靠比寸拳慢??
        fast = Player(60, "功夫", 0, 0, 0)
        slow = Player(61, "摔角", 4, 0, 0)
        fast.weapon, fast.ammo = "", 0
        slow.weapon, slow.ammo = "", 0
        self.assertLess(fast.attack_cooldown(0), slow.attack_cooldown(0))

        # 近战武器扇形：背后不命中，短棍可以扫到前方两个目标；三连段依??0/1/2??
        a4, _, _, _, tk4 = make_arena(4)
        w = a4.players[tk4[0]]
        front1, front2, behind = (a4.players[t] for t in tk4[1:])
        w.role, w.weapon, w.ammo, w.x, w.y, w.facing = 0, "staff", 3, 300, 300, 1
        w.shield_until = 0
        for foe, (x, y) in zip((front1, front2, behind),
                               [(360, 300), (360, 270), (220, 300)]):
            foe.hp = foe.max_hp = 100
            foe.shield_until = foe.invuln_until = 0
            foe.x, foe.y = x, y
        strike(a4, w, list(a4.players.values()), 10.0)
        self.assertLess(front1.hp, 100)
        self.assertLess(front2.hp, 100)
        self.assertEqual(behind.hp, 100)
        attack_fx = [e for e in a4.effects if e[0] == "attack"][-1]
        self.assertEqual(attack_fx[7], 0)             # 第一段动??
        w.cooldown = 0
        strike(a4, w, list(a4.players.values()), 10.2)
        attack_fx = [e for e in a4.effects if e[0] == "attack"][-1]
        self.assertEqual(attack_fx[7], 1)             # 第二段动??
        w.cooldown = 0
        strike(a4, w, list(a4.players.values()), 10.4)
        attack_fx = [e for e in a4.effects if e[0] == "attack"][-1]
        self.assertEqual(attack_fx[7], 2)             # 第三段动??
        self.assertEqual((w.weapon, w.ammo), ("", 0))      # ??3 次后碎裂

        # 站着打背后目标会自动转身，不会出现“明明贴着人却打空”??
        a5, _, _, _, tk5 = make_arena(2)
        x5, y5 = (a5.players[t] for t in tk5)
        x5.role, x5.weapon, x5.ammo, x5.x, x5.y, x5.facing = 0, "", 0, 300, 300, 1
        x5.shield_until = 0
        y5.x, y5.y, y5.hp, y5.max_hp, y5.shield_until = 240, 300, 100, 100, 0
        strike(a5, x5, list(a5.players.values()), 12.0)
        self.assertEqual(x5.facing, -1)
        self.assertLess(y5.hp, 100)

        # 八方向：目标在右上方时，普攻朝斜上方命中，不是只认左右。
        a6, _, _, _, tk6 = make_arena(2)
        x6, y6 = (a6.players[t] for t in tk6)
        x6.role, x6.weapon, x6.ammo, x6.x, x6.y, x6.facing = 0, "", 0, 300, 300, 1
        x6.shield_until = 0
        y6.x, y6.y, y6.hp, y6.max_hp, y6.shield_until = 355, 245, 100, 100, 0
        strike(a6, x6, list(a6.players.values()), 13.0)
        self.assertLess(y6.hp, 100)
        attack6 = [e for e in a6.effects if e[0] == "attack"][-1]
        self.assertGreater(abs(math.sin(attack6[5])), .35)

    def test_weapon_durability_and_follow(self):
        # 近战 3 次、远??6 发：写进武器表，并由 /api/info ??mag 下发??
        self.assertEqual(MELEE_USES, 3)
        self.assertEqual(RANGED_AMMO, 6)
        self.assertTrue(all(WEAPONS[key]["ammo"] == MELEE_USES for key in MELEE))
        self.assertTrue(all(WEAPONS[key]["ammo"] == RANGED_AMMO for key in RANGED))
        self.assertTrue(all(SKINS[key]["ammo"] == MELEE_USES for key in MELEE))

        a, _, arms, _, tokens = make_arena(2)
        p, foe = (a.players[t] for t in tokens)
        p.role = 1
        p.x, p.y, p.facing = 300, 300, 1
        p.shield_until = 0
        foe.x, foe.y, foe.hp, foe.max_hp = 360, 300, 1000, 1000
        foe.shield_until = 0
        # 短棍 46 点?? 次：??3 挥都按武器伤害结算，??3 挥后碎裂回空手??
        p.weapon, p.ammo = "staff", MELEE_USES
        for i in range(3):
            p.cooldown = 0
            strike(a, p, list(a.players.values()), 1.0 + i * .6)
            self.assertEqual(p.ammo, 2 - i)
            if i < 2:
                self.assertEqual(p.weapon, "staff")
        self.assertEqual((p.weapon, p.ammo), ("", 0))
        self.assertEqual(foe.hp, 1000 - 46 * 3)
        self.assertTrue(any(e["kind"] == "broken" and e["max_uses"] == 3 for e in a.log))
        self.assertTrue(any(e[0] == "break" for e in a.effects))
        self.assertEqual(p.attack_damage(), 34)

        # 长弓 6 发：最后一发仍??42 伤害??560 射程锁定目标??
        # 不会因为先扣弹药而掉??34 伤害 / 82 近战半径??
        p.weapon, p.ammo = "bow", RANGED_AMMO
        p.x, p.facing = 300, 1
        foe.x, foe.y, foe.hp = 500, 282, 1000
        foe.shield_until = 0
        arms.reset(2.0)
        for i in range(6):
            p.cooldown = 0
            strike(a, p, list(a.players.values()), 3.0 + i)
        self.assertEqual((p.weapon, p.ammo), ("", 0))    # 远程射空后武器也消失
        self.assertEqual(len(arms.shots), 6)
        self.assertEqual(arms.shots[-1]["damage"], 42)
        self.assertEqual(arms.shots[-1]["target"], foe.id)
        self.assertTrue(any(e["kind"] == "depleted" for e in a.log))
        self.assertEqual(sum(1 for e in a.log if e["kind"] == "shoot"), 6)
        # 空仓后再按攻击：已经是空手，不再生成子弹??
        p.cooldown = 0
        before = len(arms.shots)
        strike(a, p, list(a.players.values()), 12.0)
        self.assertEqual(len(arms.shots), before)
        self.assertEqual(p.weapon, "")
        self.assertEqual(p.attack_damage(), 34)

        # 标枪用完时留下「重投」：3 秒内空手 +8；普通远程不享受这个加成??
        a4, _, arms4, _, tk4 = make_arena(2)
        q4 = a4.players[tk4[0]]
        f4 = a4.players[tk4[1]]
        q4.weapon, q4.ammo = "javelin", 1
        q4.x, q4.y, q4.facing = 300, 300, 1
        f4.x, f4.y, f4.shield_until = 520, 282, 0
        arms4.reset(0)
        q4.cooldown = 0
        strike(a4, q4, list(a4.players.values()), 13.0)
        self.assertEqual((q4.weapon, q4.ammo), ("", 0))
        self.assertTrue(q4.buff_on("last_throw", 13.1))
        self.assertEqual(q4.attack_damage(), 42)          # 34 + 重投 8
        q4.weapon, q4.ammo = "", 0
        q4.buffs.pop("last_throw", None)
        self.assertEqual(q4.attack_damage(), 34)

        # 施法与普攻特效都??pid：前端据此让特效跟随移动中的角色??
        a2, _, _, _, tk2 = make_arena(2)
        x, y = (a2.players[t] for t in tk2)
        x.x, x.y, x.facing = 300, 300, 1
        y.x, y.y, y.hp, y.shield_until = 460, 300, 100, 0
        x.weapon, x.ammo = "sword", 3
        x.skill = 0
        a2.step(1.0, 0)
        fx = json.loads(a2._payload)["fx"]
        self.assertTrue(any(e[0] == "skill_chain_kick" and e[8] == x.id for e in fx))
        x.cooldown = 0
        strike(a2, x, list(a2.players.values()), 1.2)
        a2.publish(1.2)
        fx = json.loads(a2._payload)["fx"]
        self.assertTrue(any(e[0] == "attack" and e[8] == x.id for e in fx))

    def test_weapon_passives(self):
        # 12 把武??12 ??art??2 条被动；被动名与说明由服务端唯一提供??
        self.assertEqual(len(WEAPONS), 12)
        self.assertEqual(len({w["art"] for w in WEAPONS.values()}), 12)
        self.assertEqual(set(PASSIVES), set(WEAPONS))
        for key, spec in WEAPONS.items():
            self.assertTrue({"name", "hint"} <= set(spec["passive"]))
            self.assertEqual(SKINS[key]["art"], spec["art"])

        a, loot, arms, _, tokens = make_arena(2)
        p, foe = (a.players[t] for t in tokens)
        p.x, p.y, p.facing = 300, 300, 1
        foe.x, foe.y, foe.hp, foe.shield_until = 360, 300, 100, 0

        # 铁剑「连斩」：同一目标连击叠加伤害（临时关掉暴击的随机性）??
        class Target:
            id = foe.id
        p.weapon, p.ammo = "sword", 3
        p.combo_target, p.combo_count = foe.id, 0
        original_random = random.random
        try:
            random.random = lambda: 0.99          # 不触发锋锐暴??
            first = p.attack_damage(Target())
            p.combo_count = 2
            self.assertGreater(p.attack_damage(Target()), first)
        finally:
            random.random = original_random
        # 长枪「长驱」加攻击距离；匕首「迅捷」加攻速、移速??
        spear_range = None
        p.weapon, p.ammo = "spear", 3
        spear_range = p.attack_radius()
        p.weapon = ""
        self.assertGreater(spear_range, p.attack_radius())
        p.weapon, p.ammo = "dagger", 3
        dagger_cd = p.attack_cooldown()
        dagger_speed = p.move_speed(0)
        p.weapon, p.ammo = "sword", 3
        self.assertLess(dagger_cd, p.attack_cooldown())
        p.weapon = ""
        self.assertGreater(dagger_speed, p.move_speed(0))
        # 短棍「格挡」减伤，加上附加被动「稳守」，可被战斧「破甲」无视??
        p.weapon, p.ammo = "staff", 3
        p.upgrade_armor = 0
        p.role = 0
        p.shield_until = 0
        self.assertEqual(p.take_damage(20), 13)
        self.assertEqual(p.take_damage(20, pierce=True), 20)
        p.weapon = "axe"
        self.assertEqual(p.take_damage(20), 20)
        # 飞镖「回收」：有概率不消耗弹药??
        p.weapon, p.ammo = "dart", 6
        original_random = random.random
        try:
            random.random = lambda: 0.0
            self.assertFalse(p.spends_ammo())
            random.random = lambda: 0.99
            self.assertTrue(p.spends_ammo())
        finally:
            random.random = original_random
        # 长弓「远射」加射程；手里剑「双发」一次两枚；弩「穿透」写进投射物??
        p.weapon, p.ammo = "bow", 6
        self.assertGreater(p.attack_range(), WEAPONS["bow"]["range"])
        p.weapon, p.ammo = "shuriken", 6
        self.assertEqual(p.shot_count(), 2)
        p.weapon, p.ammo = "crossbow", 6
        arms.reset(0)
        arms.spawn(p, 0, "crossbow", angle=0, target=foe.id)
        self.assertEqual(arms.shots[0]["pierce"], 1)
        p.weapon, p.ammo = "javelin", 6
        arms.spawn(p, 0, "javelin", angle=0, target=foe.id)
        self.assertTrue(arms.shots[-1]["break_shield"])
        self.assertEqual(arms.shots[-1]["knock"], 60)
        # 投石「溅射」半径按被动放大??
        p.weapon, p.ammo = "sling", 6
        arms.spawn(p, 0, "sling", angle=0, target=foe.id)
        self.assertGreater(arms.shots[-1]["splash"], WEAPONS["sling"]["splash_radius"])

        # 一次出手真的射出两发，事件里带 ×2 与被动名??
        p.weapon, p.ammo, p.x, p.facing = "shuriken", 6, 300, 1
        foe.x, foe.y, foe.shield_until, foe.invuln_until, foe.hp = 470, 300, 0, 0, 100
        arms.reset(1.0)
        a.submit(tokens[0], 1, 0, 0, True, 1.0)
        a.step(1.0, 0)
        self.assertEqual(len(arms.shots), 2)
        self.assertTrue(any(e["kind"] == "shoot" and e.get("shots") == 2 for e in a.log))

    def test_passives_and_buffs(self):
        from config import PASSIVES
        from rules.buffs import BUFFS
        # 6 个角色各 3 条被动，12 把武器各 2 条被动，12 个技能各 1 条技能被动??
        self.assertEqual(len(PASSIVES), 6)
        self.assertTrue(all(len(row) == 3 for row in PASSIVES))
        self.assertTrue(all(w.get("extra") for w in WEAPONS.values()))
        self.assertTrue(all(info["passive"] for info in SKILL_INFO.values()))
        self.assertTrue({"gale", "soften", "swordsong"} <= set(BUFFS))

        # 角色被动：梁小岚命中叠「势头」，移速随层数上升??
        a, _, _, _, tokens = make_arena(2)
        p, q = (a.players[t] for t in tokens)
        p.x, q.x, p.y, q.y = 300, 360, 300, 300
        p.shield_until = q.shield_until = 0
        p.role = 0
        base = p.move_speed(1.0)
        p.on_melee_hit(a, q, 1.0, 10)
        p.on_melee_hit(a, q, 1.1, 10)
        self.assertTrue(p.buff_on("momentum", 1.2))
        self.assertGreater(p.move_speed(1.2), base)
        # 放技能后「收势」挂上，普攻伤害更高??
        p.buffs.clear()
        p.skill = 0
        a.step(2.0, 0)
        self.assertTrue(p.buff_on("finisher", 2.1))
        self.assertTrue(p.buff_on("gale", 2.1))
        # 技能被动进快照：features.buffs 带剩余秒数，HUD 与光环读它??
        a.publish(2.1)
        payload = json.loads(a._payload)
        rows = dict(payload["features"]["buffs"]).get(p.id)
        self.assertTrue(rows)
        self.assertIn("gale", [row[0] for row in rows])

        # 杰登「抱架」：站定 1 秒获得护甲；移动后消失??
        a2, _, _, _, tk2 = make_arena(1)
        g = a2.players[tk2[0]]
        g.role = 2
        g.weapon = ""
        g.shield_until = 0
        g.still_since = 0
        g.dx = g.dy = 0
        for i in range(24):
            g.tick_buffs(a2, 3.0 + i * .05, .05)
        self.assertTrue(g.buff_on("guard", 4.0))
        self.assertEqual(g.take_damage(20, 4.0), 9)      # 铁下??3 + 抱架 8
        g.dx = 1
        g.tick_buffs(a2, 4.2, .05)
        self.assertFalse(g.buff_on("guard", 4.2))

        # 火面「反震」：近战打他会被弹回 8% 伤害??
        a3, _, _, _, tk3 = make_arena(2)
        tank, striker = (a3.players[t] for t in tk3)
        tank.role = 4
        tank.weapon = ""
        tank.x, striker.x, tank.y, striker.y = 300, 340, 300, 300
        tank.shield_until = striker.shield_until = 0
        tank.hp, striker.hp = 100, 100
        apply_damage(a3, striker, tank, 40, 5.0, "melee", 40)
        self.assertEqual(tank.hp, 60)
        self.assertLess(striker.hp, 100)
        self.assertTrue(any(e["kind"] == "thorns" for e in a3.log))

        # 技能被动命中减速：露娜 Q 回旋踢给目标挂「破阵」??
        a4, _, _, _, tk4 = make_arena(2)
        luna, foe = (a4.players[t] for t in tk4)
        luna.role = 3
        luna.x, foe.x, luna.y, foe.y = 500, 560, 300, 300
        luna.shield_until = foe.shield_until = 0
        foe.hp = 100
        luna.skill = 0
        a4.step(6.0, 0)
        self.assertGreater(foe.slow_ratio, 0)
        self.assertTrue(luna.buff_on("breaker", 6.1))

    def test_input_feel(self):
        # 按住普攻：每个仿真步都提??attack，服务端按冷却连续出手??
        a, _, _, _, tokens = make_arena(2)
        p, q = (a.players[t] for t in tokens)
        p.x, p.y, q.x, q.y = 300, 300, 360, 300
        p.shield_until = q.shield_until = 0
        q.max_hp = q.hp = 1000
        hits = 0
        for i in range(30):
            t = 1.0 + i * .05
            a.submit(tokens[0], i + 1, 0, 0, True, t)
            before = q.hp
            a.step(t, .05)
            if q.hp < before:
                hits += 1
        self.assertGreaterEqual(hits, 2)          # 1.5 ??/ 0.55 秒冷????2~3 ??

        # 普攻预输入：冷却只差 0.15 秒时按键，冷却好了自动补一次??
        a3, _, _, _, tk3 = make_arena(2)
        p3, q3 = (a3.players[t] for t in tk3)
        p3.x, p3.y, q3.x, q3.y = 300, 300, 360, 300
        p3.shield_until = q3.shield_until = 0
        q3.max_hp = q3.hp = 1000
        p3.cooldown = 5.1
        a3.submit(tk3[0], 1, 0, 0, True, 5.0)
        a3.step(5.0, 0)
        self.assertEqual(q3.hp, 1000)             # 冷却未好，先缓冲
        a3.step(5.15, .15)
        self.assertLess(q3.hp, 1000)              # 冷却好了自动出手

        # 连招缓冲：冷却只??0.2 秒时按键，冷却好后不需要再按也能放出??
        a2, _, _, _, tk2 = make_arena(1)
        x = a2.players[tk2[0]]
        x.skill_ready[0] = 5.2
        x.skill = 0
        a2.step(5.0, 0)
        self.assertFalse(any(e["kind"] == "skill" for e in a2.log))
        a2.step(5.25, .25)
        self.assertTrue(any(e["kind"] == "skill" for e in a2.log))

    def test_ultimate_and_timer(self):
        # 打人攒能量；不满 100 放不出，满了放完清零并广??ult 动画??
        a, _, _, _, tokens = make_arena(2)
        p, q = (a.players[t] for t in tokens)
        p.x, q.x, p.y, q.y = 300, 360, 300, 300
        p.shield_until = q.shield_until = 0
        q.max_hp = q.hp = 2000
        for i in range(6):
            t = 1.0 + i * .6
            a.submit(tokens[0], i + 1, 0, 0, True, t)
            a.step(t, .6)
        self.assertGreater(p.energy, 0)
        p.energy = 40
        a.submit(tokens[0], 90, 0, 0, False, 5.0, ult=True)
        a.step(5.0, 0)
        self.assertTrue(any(e["kind"] == "ult_wait" for e in a.log))
        p.energy = 100
        p.buffs.clear()                      # 不带被动共鸣，单独验证大招清??
        a.submit(tokens[0], 91, 0, 0, False, 6.0, ult=True)
        a.step(6.0, .1)
        self.assertTrue(any(e["kind"] == "ult" for e in a.log))
        self.assertLess(p.energy, 1.0)           # 放完清零，自动回复只补了这一步的一点点
        fx = json.loads(a._payload)["fx"]
        self.assertTrue(any(e[0] == "skill_" + ULTIMATES[p.role]["fx"] for e in fx))

        # 教师自定义时长：30??00 秒夹取，非对战阶段没有倒计时??
        a2 = Arena(make_features())
        a2.set_mode("match", 100.0, 60)
        self.assertEqual(a2.ends_at, 160.0)
        a2.set_mode("match", 100.0, 5000)
        self.assertEqual(a2.ends_at, 1000.0)
        a2.set_mode("combat", 100.0)
        self.assertIsNone(a2.ends_at)

        # 普攻特效带武??key，被动特效带 buff key，前端才能各画各的??
        a3, _, _, _, tk3 = make_arena(2)
        x, y = (a3.players[t] for t in tk3)
        x.weapon, x.ammo = "sword", 3
        x.x, y.x, x.y, y.y = 300, 360, 300, 300
        x.shield_until = y.shield_until = 0
        a3.submit(tk3[0], 1, 0, 0, True, 2.0)
        a3.step(2.0, 0)
        fx3 = json.loads(a3._payload)["fx"]
        self.assertTrue(any(e[0] == "attack" and e[6] == "sword" for e in fx3))
        # 特效??9 项是归属玩家：前端靠它把刀光钉在移动中的角色身上??
        self.assertTrue(all(len(e) == 9 for e in fx3))
        self.assertTrue(any(e[0] == "attack" and e[8] == x.id for e in fx3))
        self.assertTrue(any(e[0] == "buff" and e[6] == "momentum" for e in fx3))

    def test_skills(self):
        def skill_rule(arena):
            return next(r for r in arena.features if getattr(r, "key", None) == "skills")

        # 冷却期间二次施法无效；快照里??cd 是剩余秒数??
        a, _, _, _, tokens = make_arena()
        rules = skill_rule(a)
        actor = a.players[tokens[0]]
        a.submit(tokens[0], 1, 0, 0, False, 1.0)
        actor.skill = 0
        a.step(1.0, 0)
        self.assertTrue(any(e["kind"] == "skill" for e in a.log))
        first = len([e for e in a.log if e["kind"] == "skill"])
        actor.skill = 0
        a.step(1.1, 0)
        self.assertEqual(len([e for e in a.log if e["kind"] == "skill"]), first)
        self.assertTrue(any(e["kind"] == "skill_wait" for e in a.log))
        a.publish(1.1)
        cd = json.loads(a._payload)["features"]["skills"]["cd"]
        self.assertGreater(dict(cd)[actor.id][0], 0)
        self.assertEqual(SKILLS[actor.role]["q"]["name"], "连环腿")

        # 突进不越界；昏迷期间不能移动或施法??
        a, _, _, _, tokens = make_arena(2)
        p = a.players[tokens[0]]
        p.x, p.facing = 1540, 1
        p.skill = 1  # 假身：dash:200
        a.step(2.0, 0)
        self.assertLessEqual(p.x, 1530)
        prior = p.x
        p.stun_until = 6.0
        a.submit(tokens[0], 2, 1, 0, False, 2.1)
        p.skill = 0
        a.step(2.1, .1)
        self.assertEqual(p.x, prior)
        self.assertFalse(any(e["kind"] == "skill" for e in a.log if e.get("remain")))

        # 技能命中同组不掉血；击退把目标推开??90??
        a, _, _, _, tokens = make_arena(2, same_team=True)
        actor, mate = a.players[tokens[0]], a.players[tokens[1]]
        actor.role = 1
        actor.x, mate.x, actor.y, mate.y = 300, 360, 300, 300
        actor.skill = 0
        a.step(3.0, 0)
        self.assertEqual(mate.hp, 100)
        a, _, _, _, tokens = make_arena()
        actor, foe = a.players[tokens[0]], a.players[tokens[1]]
        actor.role = 1
        actor.x, actor.y, actor.facing = 500, 300, 1
        foe.x, foe.y, foe.hp, foe.shield_until = 560, 300, 100, 0
        actor.skill = 0
        a.step(4.0, 0)
        self.assertAlmostEqual(foe.x - 560, 90, delta=2)

    def test_skill_resonance_and_clinch(self):
        # 技能与角色被动共鸣：带「势头」放 Q 会额??+8 伤害、技能被动多 1 秒、回 6 能量??
        a, _, _, _, tokens = make_arena(2)
        p, q = (a.players[t] for t in tokens)
        p.role, p.x, p.y, p.facing = 0, 300, 300, 1
        q.x, q.y, q.hp, q.shield_until = 360, 300, 100, 0
        p.shield_until = 0
        p.on_melee_hit(a, q, 1.0, 10)
        self.assertTrue(p.buff_on("momentum", 1.1))
        p.energy = 0.0
        p.skill = 0
        a.step(1.2, 0)
        self.assertTrue(any(e["kind"] == "resonance" for e in a.log))
        self.assertTrue(p.buff_on("resonance", 1.3))
        self.assertGreaterEqual(p.energy, 6)
        self.assertGreater(p.buffs["gale"]["until"], 4.5)   # 2.5 + 共鸣 1 ??
        fx = json.loads(a._payload)["fx"]
        self.assertTrue(any(e[0] == "resonance" and e[6] == "势如破竹"
                            and e[8] == p.id for e in fx))
        self.assertTrue(any(e["kind"] == "skill" and e.get("resonance") for e in a.log))

        # 角色 5 的「缠斗」现在会真正挂上 buff，才能参与共鸣与 HUD 显示??
        a2, _, _, _, tk2 = make_arena(2)
        x, y = (a2.players[t] for t in tk2)
        x.role = 5
        for i in range(3):
            x.on_melee_hit(a2, y, 2.0 + i * .05, 10)
        self.assertTrue(x.buff_on("clinch", 2.2))
        self.assertFalse(x.buff_on("resonance", 2.2))

    def test_upgrades(self):
        # 投射物、pending ??offer 的清理：发射者死亡后投射物仍飞完??
        a, _, arms, up, tokens = make_arena()
        shooter, victim = a.players[tokens[0]], a.players[tokens[1]]
        shooter.x, shooter.y, shooter.facing = 300, 300, 1
        victim.x, victim.y, victim.hp, victim.shield_until = 500, 282, 100, 0
        shooter.hp = 0
        arms.spawn(shooter, 1.0, "dart")
        for i in range(1, 9):
            arms.tick(a, 1.0 + i * .05, .05)
        self.assertLess(victim.hp, 100)
        arms.reset(2.0)
        arms.spawn(shooter, 2.0, "dart")
        shooter.skill = 0
        skills = next(r for r in a.features if getattr(r, "key", None) == "skills")
        skills.pending.append({"at": 9, "pid": shooter.id, "ops": ["heal:5"], "bonus": 0})
        up.offers[shooter.id] = {"options": [], "deadline": 20}
        a.leave(tokens[0], 2.1, "退出")
        self.assertFalse(arms.shots)
        self.assertFalse(skills.pending)
        self.assertNotIn(shooter.id, up.offers)
        a.finished = True
        arms.on_round_end(a, 2.2)
        skills.on_round_end(a, 2.2)
        up.on_round_end(a, 2.2)
        self.assertFalse(up.offers)

        self.assertEqual(len(UpgradeRule.CARDS), 18)
        self.assertEqual(len(set(c["key"] for c in UpgradeRule.CARDS)), 18)
        colors = set(UpgradeRule.COLORS.values())
        glyphs = set(UpgradeRule.GLYPHS.values())

        # 击倒发??3 张互不重复的卡，字段齐全，倒计时是剩余秒数??
        a, _, _, up, tokens = make_arena()
        x, y = (a.players[t] for t in tokens)
        knock(a, tokens, 0, 1, 1.2, 1)
        offers = up.snapshot()["offers"]
        self.assertEqual(len(offers), 1)
        self.assertEqual(offers[0]["player"], x.id)
        self.assertEqual(len(offers[0]["options"]), 3)
        self.assertEqual(len({o["key"] for o in offers[0]["options"]}), 3)
        self.assertAlmostEqual(offers[0]["remain"], 8.0)
        self.assertTrue(all({"key", "label", "color", "glyph", "stack", "max", "kind"}
                            <= set(o) and o["color"] in colors and o["glyph"] in glyphs
                            for o in offers[0]["options"]))
        self.assertNotIn(y.id, up.offers)

        def force(key, label="强化", maximum=4):
            card = next((c for c in UpgradeRule.CARDS if c["key"] == key), None)
            up.offers[x.id] = {"options": [{"key": key, "label": label, "kind": "攻击",
                                            "color": (card or {}).get("color", "#fff"),
                                            "glyph": (card or {}).get("glyph", "·"),
                                            "stack": 0, "max": card["max"] if card else maximum,
                                            "desc": ""}], "deadline": 20}

        # 重拳两次??4 ??40 ??46；重复提交与过期提交都不再生效??
        force("damage", "重拳")
        self.assertTrue(up.choose(a, x, 0, 2.0))
        self.assertEqual(x.attack_damage(), 40)
        a.publish(2.0)
        self.assertEqual(json.loads(a._payload)["players"][0][11], 40)
        self.assertFalse(up.choose(a, x, 0, 2.1))
        self.assertEqual(x.attack_damage(), 40)
        force("damage", "重拳")
        self.assertTrue(up.choose(a, x, 0, 2.2))
        self.assertEqual(x.attack_damage(), 46)
        force("damage", "重拳")
        up.offers[x.id]["deadline"] = 3.0
        up.tick(a, 3.1)
        self.assertFalse(up.choose(a, x, 0, 3.2))
        self.assertEqual(x.attack_damage(), 46)

        # 铁壁减伤；虚血/强身/补给按服务端公式立即生效??
        force("armor", "铁壁")
        up.choose(a, x, 0, 4.0)
        self.assertEqual(x.take_damage(20), 16)
        self.assertEqual(x.take_damage(4), 4)     # 最低仍??4
        force("vigor", "强身")
        hp0 = x.max_hp
        up.choose(a, x, 0, 4.1)
        self.assertEqual(x.max_hp, hp0 + 15)
        self.assertNotIn("supply", {card["key"] for card, _ in up._available(x)})
        x.weapon, x.ammo = "dart", 6
        self.assertIn("supply", {card["key"] for card, _ in up._available(x)})
        force("supply", "补给")
        up.choose(a, x, 0, 4.2)
        self.assertEqual(x.ammo, 8)
        with self.assertRaises(ValueError):
            force("damage")
            up.choose(a, x, 2, 4.3)               # 超出实际张数 ??400

        # 满层卡被过滤；全满时跳过；只剩一张时少发??
        a, _, _, up, tokens = make_arena()
        x = a.players[tokens[0]]
        up.stacks[x.id] = {c["key"]: c["max"] for c in UpgradeRule.CARDS}
        knock(a, tokens, 0, 1, 1.2, 1)
        self.assertFalse(up.snapshot()["offers"])
        up.stacks[x.id] = {c["key"]: c["max"] for c in UpgradeRule.CARDS
                           if c["key"] != "damage"}
        knock(a, tokens, 0, 1, 2.0, 2)
        self.assertEqual(len(up.snapshot()["offers"][0]["options"]), 1)

        # 倒地者不??offer、击杀者倒地不发；同组击杀不触发??
        a, _, _, up, tokens = make_arena()
        knock(a, tokens, 0, 1, 1.2, 1)
        self.assertIn(x := a.players[tokens[0]].id, up.offers)
        knock(a, tokens, 1, 0, 2.0, 1)
        self.assertNotIn(x, up.offers)
        a, _, _, up, tokens = make_arena(same_team=True)
        swing(a, tokens[0], 1, 1.2)
        self.assertFalse(up.snapshot()["offers"])

        # 重生保留层数、清空武器；set_mode 清空全部层数??
        a, _, _, up, tokens = make_arena()
        x = a.players[tokens[0]]
        up.offers[x.id] = {"options": [{"key": "damage", "label": "重拳", "max": 4,
                                        "kind": "攻击", "color": "#ff8c79", "glyph": "拳"}],
                           "deadline": 10}
        up.choose(a, x, 0, 1.0)
        x.weapon, x.ammo, x.hp, x.revive_at = "sword", 3, 0, 2.0
        a.step(2.1, 0)
        self.assertEqual((x.hp, x.weapon, x.ammo, x.upgrade_damage), (100, "", 0, 6))
        a.set_mode("move", 3.0)
        self.assertFalse(up.offers)
        self.assertFalse(up.stacks)
        self.assertEqual((x.upgrade_damage, x.upgrade_reach, x.upgrade_armor,
                          x.upgrade_speed, x.upgrade_haste, x.upgrade_dash), (0, 0, 0, 0, 0, 0))
        a.publish(3.0)
        self.assertEqual(len(json.loads(a._payload)["players"][0]), 13)

        # HTTP：越??400；无 offer / 重复提交幂等 200，且只生效一次??
        a, _, _, up, tokens = make_arena()
        x = a.players[tokens[0]]
        wall = time.monotonic() + 100
        up.offers[x.id] = {"options": [{"key": "damage", "label": "重拳", "max": 4,
                                        "color": "#ff8c79", "glyph": "拳", "kind": "攻击"}],
                           "deadline": wall}
        with ArenaServer(("127.0.0.1", 0), handler_class(a, [])) as server:
            thread = threading.Thread(target=server.serve_forever, daemon=True)
            thread.start()
            base = f"http://127.0.0.1:{server.server_port}/api/choice"
            def ask(index):
                req = Request(base, json.dumps({"token": tokens[0], "index": index}).encode(),
                              {"Content-Type": "application/json"})
                with build_opener(ProxyHandler({})).open(req, timeout=8) as response:
                    return response.status, json.loads(response.read())
            try:
                self.assertEqual(ask(0)[0], 200)
                self.assertEqual(x.upgrade_damage, 6)
                status, data = ask(0)
                self.assertEqual(status, 200)
                self.assertIn("offers", data["features"]["upgrades"])
                self.assertEqual(x.upgrade_damage, 6)
                up.offers[x.id] = {"options": [{"key": "speed", "label": "疾行", "max": 3,
                                                "color": "#6ee0ae", "glyph": "拳", "kind": "机动"}],
                                   "deadline": wall}
                with self.assertRaises(HTTPError) as bad:
                    ask(1)
                self.assertEqual(bad.exception.code, 400)
            finally:
                server.shutdown()
                thread.join()

    def test_weapon_visuals_and_lock(self):
        # 武器扩到 12 把，近战/远程各半；铁律仍成立??
        self.assertEqual(len(WEAPONS), 12)
        self.assertEqual((len(MELEE), len(RANGED)), (6, 6))
        self.assertLess(max(WEAPONS[k]["damage"] for k in RANGED), MIN_MELEE_DAMAGE)
        self.assertEqual(set(SKINS), set(WEAPONS))
        for key, skin in SKINS.items():
            self.assertTrue({"name", "short", "kind", "art", "tint", "ammo"} <= set(skin))
            self.assertEqual(skin["kind"], WEAPONS[key]["kind"])
        # 远程飞行物是????飞镖，不是把弓或弩本体扔出去??
        self.assertEqual(SKINS["crossbow"]["shot"]["art"], "arrow")
        self.assertEqual(SKINS["bow"]["shot"]["art"], "arrow")
        self.assertEqual(SKINS["sling"]["shot"]["art"], "stone")

        # 快照只发会变的手持数据与锁定准星；外观表??/api/info 的静态表里??
        a, loot, arms, _, tokens = make_arena()
        x, y = (a.players[t] for t in tokens)
        x.weapon, x.ammo = "bow", 6
        a.publish(0)
        snap = json.loads(a._payload)["features"]["weapons"]
        self.assertEqual(set(snap), {"shots", "self", "locks"})
        self.assertIn([x.id, "bow", 6], snap["self"])
        self.assertEqual(len(json.loads(a._payload)["fx"][0]) if json.loads(a._payload)["fx"] else 9, 9)

        # 补给快照??art/tint/被动名，前端不必抄形状??
        loot.items = [{"type": "weapon", "weapon": "hammer", "x": 300, "y": 300,
                       "expires": 99}]
        item = loot.snapshot()["items"][0]
        self.assertEqual((item["art"], item["tint"]), (SKINS["hammer"]["art"], SKINS["hammer"]["tint"]))
        self.assertEqual(item["passive"], PASSIVES["hammer"]["name"])
        self.assertIn("next", loot.snapshot())

        # 锁敌：算出朝最近敌人的角度，不再水平直飞；快照下发目标坐标准星??
        x.x, x.y, x.facing = 300, 300, 1
        y.x, y.y, y.shield_until, y.invuln_until = 520, 240, 0, 0
        target, angle, dist = nearest_enemy(x, list(a.players.values()), 560, 1.0)
        self.assertIs(target, y)
        self.assertLess(angle, 0)              # 目标在右上方
        arms.spawn(x, 1.0, "bow", angle=angle, target=y.id)
        shot = arms.shots[0]
        self.assertEqual(shot["target"], y.id)
        self.assertAlmostEqual(shot["vx"]**2 + shot["vy"]**2, WEAPONS["bow"]["speed"]**2, delta=1)
        self.assertLess(shot["vy"], 0)
        a.publish(1.0)
        self.assertIn([round(y.x), round(y.y)], json.loads(a._payload)["features"]["weapons"]["locks"])

        # 同组不在锁定候选里??
        self.assertIsNone(nearest_enemy(x, [x], 560, 1.0)[0])

        # 闪避无敌帧：dash 之后短窗口内投射物穿过，不掉血??
        a2, _, arms2, _, tk2 = make_arena()
        p, q = (a2.players[t] for t in tk2)
        p.weapon, p.ammo = "dart", 6
        p.x, p.y, p.facing = 300, 300, 1
        q.x, q.y, q.shield_until, q.invuln_until, q.hp = 500, 282, 0, 0, 100
        a2.submit(tk2[1], 1, 0, 0, False, 1.0, dash=True)
        a2.step(1.0, .02)
        self.assertGreater(q.invuln_until, 1.0)
        arms2.spawn(p, 1.0, "dart")
        for i in range(1, 8):
            arms2.tick(a2, 1.0 + i * .03, .03)
        self.assertEqual(q.hp, 100)

        # 高速投射物不穿模：45ms 一帧走 49px，细分推进后仍能命中??
        a3, _, arms3, _, tk3 = make_arena()
        p3, q3 = (a3.players[t] for t in tk3)
        p3.x, p3.y, p3.facing = 300, 300, 1
        q3.x, q3.y, q3.hp = 360, 282, 100
        q3.shield_until = q3.invuln_until = 0
        arms3.spawn(p3, 0, "javelin", angle=0, target=q3.id)
        for i in range(1, 8):
            arms3.tick(a3, i * .045, .045)
        self.assertLess(q3.hp, 100)

    def test_skill_animations_and_hit_floats(self):
        # 12 个技能各有一种施法动画类别，颜色表覆盖全部??
        self.assertEqual(len(SKILLS), 6)
        fxs = {role[slot]["fx"] for role in SKILLS for slot in ("q", "e")}
        names = {role[slot]["name"] for role in SKILLS for slot in ("q", "e")}
        self.assertEqual(fxs, set(FX_COLORS))
        self.assertEqual(names, set(SKILL_COLORS))
        self.assertEqual(len(fxs), 12)                 # 12 个技??12 套独立动??
        self.assertEqual(set(SKILL_INFO), names)

        a, _, _, _, tokens = make_arena()
        x, y = (a.players[t] for t in tokens)
        x.x, x.y, x.facing = 300, 300, 1
        y.x, y.y, y.hp, y.shield_until, y.invuln_until = 470, 300, 100, 0, 0
        x.skill = 0                            # 梁小??Q 连环腿：dash:120 ??cone 命中前方
        a.step(1.0, 0)
        fx = json.loads(a._payload)["fx"]
        cast = [e for e in fx if e[0] == "skill_chain_kick"]
        self.assertTrue(cast)
        self.assertEqual(cast[0][6], "连环腿")   # 施法特效带技能名
        hit = [e for e in fx if e[0] == "skill_hit"]
        self.assertTrue(hit)
        self.assertEqual(hit[0][6], "连环腿")
        self.assertGreater(hit[0][7], 0)         # 命中特效带真实伤??
        self.assertTrue(all(len(e) == 9 for e in fx))
        self.assertTrue(all(e[8] == x.id for e in fx if e[0] == "skill_chain_kick"))
        self.assertTrue(all(e[8] == y.id for e in fx if e[0] == "skill_hit"))
        self.assertEqual(SKILL_INFO["连环腿"]["damage"], 30)
        self.assertEqual(SKILL_INFO["连环腿"]["fx"], "chain_kick")
        self.assertEqual(FX_COLORS["chain_kick"], "#ff8c79")
        # 教师台事件带技能名与伤害??
        self.assertTrue(any(e["kind"] == "skill_hit" and e["name"] == "连环腿"
                            for e in a.log))

        # --no-loot 时技能与武器照常注册，不依赖规则顺序??
        self.assertEqual([r.key for r in make_features(True)],
                         ["weapons", "skills", "upgrades"])

    def test_combo_streak_and_perfect(self):
        # 连击：命中叠层，3 层发金色里程碑；击杀后转成连胜??
        a, _, _, _, tokens = make_arena(2)
        p, q = (a.players[t] for t in tokens)
        p.x, p.y, q.x, q.y = 300, 300, 360, 300
        p.shield_until = q.shield_until = 0
        q.max_hp = q.hp = 200
        for i, t in enumerate((1.0, 1.1, 1.2)):
            p.cooldown = 0
            strike(a, p, list(a.players.values()), t)
        self.assertGreaterEqual(p.buff_stacks("combo", 1.2), 3)
        self.assertTrue(any(e[0] == "combo" and e[6] == "3" for e in a.effects))
        q.hp = 20
        p.cooldown = 0
        strike(a, p, list(a.players.values()), 1.3)
        self.assertTrue(p.buff_on("streak", 1.3))
        self.assertGreaterEqual(p.buff_stacks("streak", 1.3), 1)

        # 见切：敌方箭已经贴脸飞来时按 K，获得完美闪避??
        a2, _, arms, _, tk2 = make_arena(2)
        p2, q2 = (a2.players[t] for t in tk2)
        p2.x, p2.y, q2.x, q2.y, q2.facing = 300, 300, 380, 300, -1
        p2.energy = 0
        p2.dash_ready_at = 10
        arms.spawn(q2, 5.0, "bow", angle=math.pi, target=p2)
        arms.on_dash(a2, p2, 5.0)
        self.assertTrue(p2.buff_on("perfect", 5.0))
        self.assertGreaterEqual(p2.energy, 8)
        self.assertLess(p2.dash_ready_at, 10)
        self.assertTrue(any(e[0] == "perfect_dodge" for e in a2.effects))

        # 能量核心：站进中央金圈回能量并拿「聚能」加速。
        a3, _, _, _, tk3 = make_arena(1)
        a3.mode, a3.ends_at, a3.finished = "match", 100.0, False
        c = EnergyCore()
        c.reset(0)
        c.next_at = 0
        c.tick(a3, 1.0, .1)
        self.assertTrue(c.snapshot(1.0)["active"])
        p3 = a3.players[tk3[0]]
        p3.x, p3.y, p3.energy = c.x, c.y, 0
        c.tick(a3, 1.2, .1)
        self.assertGreater(p3.energy, 0)
        self.assertTrue(p3.buff_on("charged", 1.2))
        self.assertEqual(c.snapshot(1.2)["radius"], 92)

        # 角色流派：适配武器叠层，3 层触发角色核心被动。
        a4, _, _, _, tk4 = make_arena(2, flow=True)
        p4, q4 = (a4.players[t] for t in tk4)
        p4.role, p4.weapon, p4.ammo = 0, "staff", 3
        p4.x, p4.y, q4.x, q4.y = 300, 300, 360, 300
        p4.shield_until = q4.shield_until = 0
        q4.max_hp = q4.hp = 1000
        for i, t in enumerate((1.0, 1.1, 1.2)):
            p4.cooldown = 0
            strike(a4, p4, list(a4.players.values()), t)
        self.assertGreaterEqual(p4.buff_stacks("flow", 1.2), 3)
        self.assertTrue(p4.buff_on("momentum", 1.2))
        self.assertTrue(any(e[0] == "flow" for e in a4.effects))

    def test_baseline(self):
        self.assertEqual(MATCH_SECONDS, 180)
        self.assertEqual([r.key for r in make_features(True)],
                         ["weapons", "skills", "upgrades"])
        self.assertEqual([r.key for r in make_features()],
                         ["loot", "weapons", "skills", "upgrades"])

        # 同组免伤：普攻不掉血，也不发强化??
        a, _, _, up, tokens = make_arena(2, same_team=True)
        swing(a, tokens[0], 1, 1.2)
        self.assertEqual(a.players[tokens[1]].hp, 100)
        self.assertFalse(up.snapshot()["offers"])

        # 击倒加分；players ??13 项、含 max_hp；开局 03:00??
        a, _, _, up, tokens = make_arena()
        a.publish(0)
        roster = json.loads(a._payload)["players"]
        self.assertEqual(len(roster[0]), 13)
        self.assertEqual(roster[0][12], 100)
        self.assertEqual(json.loads(a._payload)["seconds"], 180)
        knock(a, tokens, 0, 1, 1.2, 1)
        self.assertEqual(a.players[tokens[1]].hp, 0)
        self.assertEqual(a.players[tokens[0]].score, 1)
        offers = up.snapshot()["offers"]
        self.assertEqual(len(offers), 1)
        self.assertEqual(len({o["key"] for o in offers[0]["options"]}), 3)
        up.choose(a, a.players[tokens[0]], 0, 1.5)
        self.assertTrue(up.snapshot()["stacks"])

        # 三分钟结束清??offer；切阶段清空层数??
        for p in a.players.values():
            p.seen = 181.2
        a.ends_at = 181.0
        a.step(181.2, 0)
        self.assertTrue(a.finished)
        self.assertFalse(up.snapshot()["offers"])
        a.set_mode("move", 182.0)
        self.assertFalse(up.snapshot()["stacks"])

        # /api/info 提供选角要显示的被动??Q/E 技能（只有展示字段，不含实现细节）??
        with ArenaServer(("127.0.0.1", 0), handler_class(Arena(), [])) as server:
            thread = threading.Thread(target=server.serve_forever, daemon=True)
            thread.start()
            try:
                req = Request(f"http://127.0.0.1:{server.server_port}/api/info")
                with build_opener(ProxyHandler({})).open(req, timeout=8) as response:
                    info = json.loads(response.read())
                self.assertEqual(len(info["passives"]), 6)
                self.assertEqual(len(info["passives"][4]), 3)
                self.assertEqual(len(info["skills"]), 6)
                self.assertEqual(info["passives"][4][0]["name"], "厚皮")
                self.assertEqual(info["skills"][0]["q"]["name"], "连环腿")
                self.assertTrue({"name", "cd", "hint"} <= set(info["skills"][0]["e"]))
                self.assertTrue(info["skills"][0]["q"]["buff"]["name"])
                self.assertIn("gale", info["buffs"])
                self.assertNotIn("ops", info["skills"][0]["q"])  # 不泄露实现细??
                self.assertEqual(info["static"]["weapons"]["mag"]["sword"], 3)
                self.assertEqual(info["static"]["weapons"]["mag"]["bow"], 6)
                self.assertEqual(len(info["roleAttacks"]), 6)
                self.assertEqual(info["energyRegen"], 1.6)
                self.assertTrue(info["roleAttacks"][3]["hint"])
                self.assertEqual(len(info["roleLinks"]), 6)
                self.assertEqual(info["roleLinks"][0]["key"], "momentum")
            finally:
                server.shutdown()
                thread.join()

        # 30 人并发加入仍成功??
        b = Arena()
        with ArenaServer(("127.0.0.1", 0), handler_class(b, ["192.168.1.23"])) as server:
            thread = threading.Thread(target=server.serve_forever, daemon=True)
            thread.start()
            base = f"http://127.0.0.1:{server.server_port}"
            def ask(path, body=None):
                req = Request(base + path, None if body is None else json.dumps(body).encode(),
                              {"Content-Type": "application/json"})
                with build_opener(ProxyHandler({})).open(req, timeout=8) as response:
                    return response.read()
            try:
                with ThreadPoolExecutor(max_workers=30) as pool:
                    seated = list(pool.map(
                        lambda i: json.loads(ask("/api/join", {"name": f"学员{i}",
                                                               "role": i % 6, "team": i // 5 + 1})),
                        range(30)))
                self.assertEqual(len({p["id"] for p in seated}), 30)
                self.assertEqual(len(json.loads(ask("/api/state"))["players"]), 30)
            finally:
                server.shutdown()
                thread.join()


if __name__ == "__main__":
    unittest.main(verbosity=2)

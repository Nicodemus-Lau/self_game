import json, random, threading, time, unittest
from concurrent.futures import ThreadPoolExecutor
from urllib.error import HTTPError
from urllib.request import build_opener, ProxyHandler, Request

from config import MATCH_SECONDS
from player import Player
from room import Arena
from rules.combat import apply_damage
from rules.features import make_features
from rules.loot import CrateRule
from rules.skills import SkillsRule
from rules.upgrades import UpgradeRule
from rules.weapons import WEAPONS, MELEE, RANGED, WeaponsRule, MIN_MELEE_DAMAGE
from web import ArenaServer, handler_class


def make_arena(count=2, same_team=False, rng=42):
    """固定随机种子 + 手工时钟，三个机制都注册。"""
    crates, arms, skills, upgrades = (CrateRule(random.Random(rng)),
                                      WeaponsRule(random.Random(rng + 1)),
                                      SkillsRule(),
                                      UpgradeRule(random.Random(rng + 2)))
    arena = Arena([crates, arms, skills, upgrades])
    tokens = []
    for i in range(count):
        token, _ = arena.join("学员" + str(i), i % 6, 0, 1 if same_team else i + 1)
        tokens.append(token)
    arena.set_mode("match", 0)
    crates.next_spawn = 999          # 测试自己摆放木桩，避免自动刷新干扰
    return arena, crates, arms, upgrades, tokens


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
        # 火面厚皮：上限 115，出生满血。
        a, _, _, _, tokens = make_arena(1)
        fire = a.players[tokens[0]]
        fire.role = 4
        fire.spawn(0)
        self.assertEqual((fire.max_hp, fire.hp), (115, 115))

        # 杰登铁下巴：52 → 49，且最低 5 点。
        boxer = Player(99, "拳手", 2, 0, 0)
        self.assertEqual(boxer.take_damage(52), 49)
        self.assertEqual(boxer.take_damage(1), 5)

        # 娜琳钢筋铁骨：血量低于 40% 时 +20%。
        muay = Player(98, "泰拳", 5, 0, 0)
        muay.hp = 30
        self.assertEqual(muay.attack_damage(), 41)
        muay.hp = 100
        self.assertEqual(muay.attack_damage(), 34)

        # 借力：同一目标连续两次命中后，第三次 +30%；换目标清零。
        borrow = Player(97, "功夫", 0, 0, 0)
        target = Player(96, "对手", 1, 0, 0)
        self.assertEqual(borrow.attack_damage(target=target), 34)
        borrow.combo_target, borrow.combo_count = target.id, 2
        self.assertEqual(borrow.attack_damage(target=target), 44)
        self.assertEqual(borrow.attack_damage(target=Player(95, "别队", 1, 0, 0)), 34)

        # 节奏（移动中 +12%）与灵蛇步（移速 +8%、闪避 +12%）。
        self.assertEqual(Player(94, "卡波耶拉", 3, 0, 0).attack_damage(moving=True), 38)
        serpent = Player(93, "Kalari", 1, 0, 0)
        self.assertGreater(serpent.move_speed(), Player(92, "基线", 0, 0, 0).move_speed())
        self.assertGreater(serpent.dash_distance(), 105)

    def test_dummy_and_weapons(self):
        a, crates, arms, _, tokens = make_arena(1)
        x = a.players[tokens[0]]
        crates.items = [{"type": "dummy", "x": 300, "y": 300, "hp": 3}]
        for i, t in enumerate((1.0, 1.6, 2.2), 1):
            swing(a, tokens[0], i, t, 300, 300)
        self.assertTrue(any(e["kind"] == "dummy" for e in a.log))
        self.assertIn(x.weapon, WEAPONS)  # 掉落随即被站在原地的人拾取

        # 拾取飞镖：dmg 40、ammo 8，8 发后回落到空手 34。
        x.weapon, x.ammo = "", 0
        crates.items = [{"type": "weapon", "x": 300, "y": 300,
                         "weapon": "dart", "expires": 99}]
        a.step(2.8, 0)
        self.assertEqual((x.weapon, x.ammo), ("dart", 8))
        self.assertEqual(x.attack_damage(kind="ranged"), 40)
        a.publish(2.8)
        self.assertEqual(json.loads(a._payload)["players"][0][11], 40)
        for i in range(8):
            swing(a, tokens[0], 10 + i, 3.2 + i * .5, 300, 300)
        self.assertEqual(x.ammo, 0)
        swing(a, tokens[0], 30, 8.0, 300, 300)
        self.assertTrue(any(e["kind"] == "empty" for e in a.log))
        self.assertEqual(x.attack_damage(), 34)
        a.publish(8.0)
        self.assertEqual(json.loads(a._payload)["players"][0][11], 34)

        # 远程单发严格低于近战最低值；重生清空武器但保留强化。
        self.assertLess(max(WEAPONS[k]["damage"] for k in RANGED), MIN_MELEE_DAMAGE)
        self.assertGreaterEqual(MIN_MELEE_DAMAGE, 46)
        x.upgrade_damage, x.weapon, x.ammo = 6, "sword", 3
        x.spawn(9.0)
        self.assertEqual((x.weapon, x.ammo, x.upgrade_damage), ("", 0, 6))

    def test_skills(self):
        def skill_rule(arena):
            return next(r for r in arena.features if getattr(r, "key", None) == "skills")

        # 冷却期间二次施法无效；快照里的 cd 是剩余秒数。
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
        self.assertEqual(json.loads(a._payload)["features"]["skills"]["names"]["0"][0], "连环腿")

        # 突进不越界；昏迷期间不能移动或施法。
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

        # 技能命中同组不掉血；击退把目标推开约 90。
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

    def test_baseline(self):
        self.assertEqual(MATCH_SECONDS, 180)
        self.assertEqual([r.key for r in make_features(True)],
                         ["weapons", "skills", "upgrades"])
        self.assertEqual([r.key for r in make_features()],
                         ["crates", "weapons", "skills", "upgrades"])

        # 同组免伤：普攻不掉血，也不发强化。
        a, _, _, up, tokens = make_arena(2, same_team=True)
        swing(a, tokens[0], 1, 1.2)
        self.assertEqual(a.players[tokens[1]].hp, 100)
        self.assertFalse(up.snapshot()["offers"])

        # 击倒加分；players 行 13 项、含 max_hp；开局 03:00。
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

        # 三分钟结束清空 offer；切阶段清空层数。
        for p in a.players.values():
            p.seen = 181.2
        a.ends_at = 181.0
        a.step(181.2, 0)
        self.assertTrue(a.finished)
        self.assertFalse(up.snapshot()["offers"])
        a.set_mode("move", 182.0)
        self.assertFalse(up.snapshot()["stacks"])

        # 30 人并发加入仍成功。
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

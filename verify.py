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

    def test_upgrades(self):
        # 投射物、pending 与 offer 的清理：发射者死亡后投射物仍飞完。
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

        # 击倒发放 3 张互不重复的卡，字段齐全，倒计时是剩余秒数。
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

        def force(key, label="卡", maximum=4):
            card = next((c for c in UpgradeRule.CARDS if c["key"] == key), None)
            up.offers[x.id] = {"options": [{"key": key, "label": label, "kind": "攻击",
                                            "color": (card or {}).get("color", "#fff"),
                                            "glyph": (card or {}).get("glyph", "·"),
                                            "stack": 0, "max": card["max"] if card else maximum,
                                            "desc": ""}], "deadline": 20}

        # 重拳两次：34 → 40 → 46；重复提交与过期提交都不再生效。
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

        # 铁壁减伤；虚血/强身/补给按服务端公式立即生效。
        force("armor", "铁壁")
        up.choose(a, x, 0, 4.0)
        self.assertEqual(x.take_damage(20), 16)
        self.assertEqual(x.take_damage(4), 4)     # 最低仍为 4
        force("vigor", "强身")
        hp0 = x.max_hp
        up.choose(a, x, 0, 4.1)
        self.assertEqual(x.max_hp, hp0 + 15)
        self.assertNotIn("supply", {card["key"] for card, _ in up._available(x)})
        x.weapon, x.ammo = "dart", 8
        self.assertIn("supply", {card["key"] for card, _ in up._available(x)})
        force("supply", "补给")
        up.choose(a, x, 0, 4.2)
        self.assertEqual(x.ammo, 10)
        with self.assertRaises(ValueError):
            force("damage")
            up.choose(a, x, 2, 4.3)               # 超出实际张数 → 400

        # 满层卡被过滤；全满时跳过；只剩一张时少发。
        a, _, _, up, tokens = make_arena()
        x = a.players[tokens[0]]
        up.stacks[x.id] = {c["key"]: c["max"] for c in UpgradeRule.CARDS}
        knock(a, tokens, 0, 1, 1.2, 1)
        self.assertFalse(up.snapshot()["offers"])
        up.stacks[x.id] = {c["key"]: c["max"] for c in UpgradeRule.CARDS
                           if c["key"] != "damage"}
        knock(a, tokens, 0, 1, 2.0, 2)
        self.assertEqual(len(up.snapshot()["offers"][0]["options"]), 1)

        # 倒地者不拿 offer、击杀者倒地不发；同组击杀不触发。
        a, _, _, up, tokens = make_arena()
        knock(a, tokens, 0, 1, 1.2, 1)
        self.assertIn(x := a.players[tokens[0]].id, up.offers)
        knock(a, tokens, 1, 0, 2.0, 1)
        self.assertNotIn(x, up.offers)
        a, _, _, up, tokens = make_arena(same_team=True)
        swing(a, tokens[0], 1, 1.2)
        self.assertFalse(up.snapshot()["offers"])

        # 重生保留层数、清空武器；set_mode 清空全部层数。
        a, _, _, up, tokens = make_arena()
        x = a.players[tokens[0]]
        up.offers[x.id] = {"options": [{"key": "damage", "label": "重拳", "max": 4,
                                        "kind": "攻击", "color": "#ff8c79", "glyph": "拳"}],
                           "deadline": 10}
        up.choose(a, x, 0, 1.0)
        x.weapon, x.ammo, x.hp, x.revive_at = "sword", 0, 0, 2.0
        a.step(2.1, 0)
        self.assertEqual((x.hp, x.weapon, x.ammo, x.upgrade_damage), (100, "", 0, 6))
        a.set_mode("move", 3.0)
        self.assertFalse(up.offers)
        self.assertFalse(up.stacks)
        self.assertEqual((x.upgrade_damage, x.upgrade_reach, x.upgrade_armor,
                          x.upgrade_speed, x.upgrade_haste, x.upgrade_dash), (0, 0, 0, 0, 0, 0))
        a.publish(3.0)
        self.assertEqual(len(json.loads(a._payload)["players"][0]), 13)

        # HTTP：越界 400；无 offer / 重复提交幂等 200，且只生效一次。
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
                                                "color": "#6ee0ae", "glyph": "疾", "kind": "机动"}],
                                   "deadline": wall}
                with self.assertRaises(HTTPError) as bad:
                    ask(1)
                self.assertEqual(bad.exception.code, 400)
            finally:
                server.shutdown()
                thread.join()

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

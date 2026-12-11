import json, random, threading, time, unittest
from concurrent.futures import ThreadPoolExecutor
from urllib.error import HTTPError
from urllib.request import build_opener,ProxyHandler,Request
from room import Arena
from rules.loot import CrateRule
from rules.upgrades import UpgradeRule
from web import ArenaServer,handler_class

class Checks(unittest.TestCase):
    def test_crates_team_score_and_round(self):
        rule=CrateRule(random.Random(42)); a=Arena([rule])
        p,_=a.join("甲",0,0,1); q,_=a.join("乙",1,0,1); e,_=a.join("丙",2,0,2)
        x,y,z=(a.players[i] for i in (p,q,e))
        a.set_mode("match",0)
        x.x=x.y=y.y=300; y.x=285; z.x=z.y=500
        a.step(1.6,0); self.assertTrue(rule.items)
        rule.items=[{"type":"crate","x":340,"y":300,"hp":2}]
        for i,t in enumerate((2,2.6),1):
            a.submit(p,i,0,0,True,t); a.step(t,0)
        self.assertEqual(y.hp,100)
        self.assertEqual(rule.items[0]["type"],"weapon")
        self.assertEqual(json.loads(a._payload)["players"][0][11],34)
        x.x=338; a.step(2.7,0); self.assertEqual(x.bonus_damage,16)
        roster=json.loads(a._payload)["players"]
        self.assertEqual(len(roster[0]),12)  # 前 11 项不变，末尾追加 dmg
        self.assertEqual(roster[0][11],50)
        z.x,z.y=400,300
        for i,t in enumerate((3.2,3.8),3):
            a.submit(p,i,0,0,True,t); a.step(t,0)
        self.assertEqual(z.hp,0)
        a.leave(p,4,"退出")
        self.assertEqual(json.loads(a._payload)["teams"][0],[1,"第 1 组",1])
        a.set_mode("match",5); self.assertEqual(sum(a.team_scores.values()),0)

    def test_room_capacity_and_http(self):
        a=Arena()
        with ArenaServer(("127.0.0.1",0),handler_class(a,["192.168.1.23"])) as server:
            t=threading.Thread(target=server.serve_forever,daemon=True); t.start()
            base=f"http://127.0.0.1:{server.server_port}"
            def ask(path,body=None):
                req=Request(base+path,None if body is None else json.dumps(body).encode(),{"Content-Type":"application/json"})
                with build_opener(ProxyHandler({})).open(req,timeout=8) as r:
                    return r.read()
            try:
                self.assertIn(b"type=\"module\"",ask("/"))
                self.assertTrue(ask("/net.js"))
                self.assertIn(f"192.168.1.23:{server.server_port}".encode(),ask("/api/room"))
                with ThreadPoolExecutor(max_workers=30) as pool:
                    seated=list(pool.map(lambda i: json.loads(ask("/api/join",{"name":f"学员{i}","role":i%6,"team":i//5+1})),range(30)))
                    self.assertEqual(len({p["id"] for p in seated}),30)
                self.assertEqual(len(json.loads(ask("/api/state"))["players"]),30)
            finally:
                server.shutdown();t.join()

    def test_upgrades(self):
        # 固定随机种子 + 手工时钟：所有时刻都由测试给定。
        def make(count=2, same_team=False):
            rule = UpgradeRule(random.Random(7))
            arena = Arena([rule])
            tokens = []
            for i in range(count):
                team = 1 if same_team else i + 1
                token, _ = arena.join("学员" + str(i), i, 0, team)
                tokens.append(token)
            arena.set_mode("match", 0)
            return arena, rule, tokens

        def knock(arena, tokens, attacker, victim, t, seq, x0=300, y0=300):
            atk = arena.players[tokens[attacker]]
            vic = arena.players[tokens[victim]]
            atk.x, atk.y = x0, y0
            vic.x, vic.y = x0 + 70, y0
            atk.hp = max(atk.hp, 34)
            atk.revive_at = 0
            atk.shield_until = 0
            vic.hp = 34            # 一击倒地，便于断言触发次数
            vic.shield_until = 0   # 越过出生保护
            arena.submit(tokens[attacker], seq, 0, 0, True, t)
            arena.step(t, 0)

        # 正常：击倒发放三张互不重复的卡，倒计时为剩余秒数。
        a, rule, tokens = make()
        x, y = (a.players[t] for t in tokens)
        knock(a, tokens, 0, 1, 1.2, 1)
        self.assertEqual(y.hp, 0)
        offers = rule.snapshot()["offers"]
        self.assertEqual(len(offers), 1)
        self.assertEqual(offers[0]["player"], x.id)
        self.assertEqual(len(offers[0]["options"]), 3)
        self.assertEqual(len({o["key"] for o in offers[0]["options"]}), 3)
        self.assertAlmostEqual(offers[0]["remain"], 8.0)
        self.assertTrue(all({"key", "label", "color", "stack", "max"} <= set(o)
                            for o in offers[0]["options"]))
        self.assertEqual(offers[0]["options"][0]["max"], 4)
        self.assertEqual(rule.snapshot()["colors"]["damage"], "#ff8c79")
        self.assertIn(x.id, rule.offers)
        self.assertNotIn(y.id, rule.offers)  # 倒地者不拿 offer

        # 选中立刻改变数值；重复提交只生效一次；已归零的目标不会再次触发。
        rule.offers[x.id]["options"] = [
            {"key": "damage", "label": "重拳", "color": rule.COLORS["damage"], "max": 4},
            {"key": "speed", "label": "疾行", "color": rule.COLORS["speed"], "max": 4},
            {"key": "armor", "label": "铁壁", "color": rule.COLORS["armor"], "max": 4},
        ]
        self.assertTrue(rule.choose(a, x, 0, 1.9))
        self.assertEqual(x.upgrade_damage, 6)
        self.assertEqual(rule.snapshot()["stacks"], [[x.id, [["damage", 1]]]])
        a.publish(1.9)  # 真实服务下一次 step 会发布；这里手工推进
        self.assertEqual(json.loads(a._payload)["players"][0][11], 40)
        self.assertFalse(rule.snapshot()["offers"])
        self.assertFalse(rule.choose(a, x, 0, 1.95))
        self.assertEqual(x.upgrade_damage, 6)
        a.submit(tokens[0], 2, 0, 0, True, 1.8)
        a.step(1.8, 0)
        self.assertFalse(rule.snapshot()["offers"])
        y.hp = 100
        y.shield_until = 0
        a.submit(tokens[0], 3, 0, 0, True, 2.7)
        a.step(2.7, 0)
        self.assertEqual(y.hp, 60)  # 34 + 6 重拳
        rule.offers[x.id] = {"options": [{"key": "damage", "label": "重拳",
                                          "color": rule.COLORS["damage"], "max": 4}],
                             "deadline": 10}
        self.assertTrue(rule.choose(a, x, 0, 2.8))
        self.assertEqual(x.upgrade_damage, 12)
        a.publish(2.8)
        self.assertEqual(json.loads(a._payload)["players"][0][11], 46)

        # 六张卡的每层数值与 4 层封顶；池子不足时少发但至少一张。
        a, rule, tokens = make()
        x = a.players[tokens[0]]
        values = {"damage": ("upgrade_damage", 24), "reach": ("upgrade_reach", 48),
                  "haste": ("upgrade_haste", .48), "speed": ("upgrade_speed", .40),
                  "dash": ("upgrade_dash", .75), "armor": ("upgrade_armor", 15)}
        for key, (field, total) in values.items():
            for _ in range(5):
                rule.offers[x.id] = {"options": [{"key": key, "label": key,
                                                  "color": rule.COLORS[key], "max": 4}],
                                     "deadline": 10}
                rule.choose(a, x, 0, 1.0)
            self.assertAlmostEqual(getattr(x, field), total)
            self.assertEqual(rule.stacks[x.id][key], 4)
        knock(a, tokens, 0, 1, 1.2, 1)
        self.assertFalse(rule.snapshot()["offers"])  # 六张全满，跳过本次
        rule.stacks[x.id] = {key: 4 for key in
                             ("damage", "reach", "haste", "speed", "dash")}
        knock(a, tokens, 0, 1, 2.0, 2)
        self.assertEqual(len(rule.snapshot()["offers"][0]["options"]), 1)
        with self.assertRaises(ValueError):
            rule.choose(a, x, 2, 2.1)  # 超出实际张数 → 400

        # 超时作废；过期后点击不会二次生效。
        a, rule, tokens = make()
        x = a.players[tokens[0]]
        knock(a, tokens, 0, 1, 1.2, 1)
        rule.tick(a, 9.3)  # deadline = 9.2
        self.assertFalse(rule.snapshot()["offers"])
        self.assertFalse(rule.choose(a, x, 0, 9.4))
        self.assertEqual(x.upgrade_damage, 0)

        # 倒地者手里的 offer 作废；击杀者自己倒地时不发放。
        a, rule, tokens = make()
        x, y = (a.players[t] for t in tokens)
        knock(a, tokens, 0, 1, 1.2, 1)
        self.assertIn(x.id, rule.offers)
        knock(a, tokens, 1, 0, 2.0, 1)
        self.assertNotIn(x.id, rule.offers)
        self.assertIn(y.id, rule.offers)
        a, rule, tokens = make()
        x, y = (a.players[t] for t in tokens)
        y.hp = 0
        rule.on_kill(a, x, y, 1.2)
        self.assertIn(x.id, rule.offers)
        rule.offers.clear()
        x.hp = 0
        rule.on_kill(a, x, y, 1.3)
        self.assertFalse(rule.offers)

        # 同组免伤，不触发强化。
        a, rule, tokens = make(same_team=True)
        knock(a, tokens, 0, 1, 1.2, 1)
        self.assertEqual(a.players[tokens[1]].hp, 34)
        self.assertFalse(rule.snapshot()["offers"])

        # 两人同时持有 offer，按 player_id 区分，选择互不影响。
        a, rule, tokens = make(4)
        knock(a, tokens, 0, 1, 1.2, 1, x0=300, y0=300)
        knock(a, tokens, 2, 3, 1.4, 1, x0=1100, y0=600)
        ids = {o["player"] for o in rule.snapshot()["offers"]}
        self.assertEqual(ids, {a.players[tokens[0]].id, a.players[tokens[2]].id})
        rule.choose(a, a.players[tokens[0]], 0, 1.5)
        self.assertIn(a.players[tokens[2]].id, rule.offers)

        # 重生保留层数但清掉武器加成；set_mode 清空 offer 与全部层数。
        a, rule, tokens = make()
        x = a.players[tokens[0]]
        rule.offers[x.id] = {"options": [{"key": "damage", "label": "重拳"}],
                             "deadline": 10, "seq": 1}
        rule.choose(a, x, 0, 1.0)
        x.bonus_damage = 16
        x.hp, x.revive_at = 0, 2.0
        a.step(2.1, 0)
        self.assertEqual((x.hp, x.bonus_damage, x.upgrade_damage), (100, 0, 6))
        rule.offers[x.id] = {"options": [{"key": "speed", "label": "疾行"}],
                             "deadline": 10, "seq": 2}
        a.set_mode("move", 3.0)
        self.assertFalse(rule.offers)
        self.assertFalse(rule.stacks)
        self.assertEqual((x.upgrade_damage, x.upgrade_reach, x.upgrade_armor,
                          x.upgrade_speed, x.upgrade_haste, x.upgrade_dash), (0, 0, 0, 0, 0, 0))

        # 180 秒结束立即清空 offer 与浮层数据；退房后在下一次 tick 清理 offer 与 stacks。
        a, rule, tokens = make()
        self.assertEqual(len(a.players), 2)
        from config import MATCH_SECONDS
        self.assertEqual(MATCH_SECONDS, 180)
        knock(a, tokens, 0, 1, 1.2, 1)
        for p in a.players.values():
            p.seen = 181.2
        a.ends_at = 181.0
        a.step(181.2, 0)
        self.assertTrue(a.finished)
        self.assertFalse(rule.snapshot()["offers"])
        a, rule, tokens = make()
        x = a.players[tokens[0]]
        knock(a, tokens, 0, 1, 1.2, 1)
        rule.choose(a, x, 0, 1.5)
        self.assertTrue(rule.stacks[x.id])
        rule.offers[x.id] = {"options": [{"key": "speed", "label": "疾行",
                                          "color": rule.COLORS["speed"], "max": 4}],
                             "deadline": 10}
        a.leave(tokens[0], 2.0, "退出")
        self.assertIn(x.id, rule.offers)
        a.step(2.1, 0)
        self.assertNotIn(x.id, rule.offers)
        self.assertNotIn(x.id, rule.stacks)

        # 关闭箱子（或完全无规则）时，击倒钩子用 getattr 保护，不能报错。
        for features in ([], [CrateRule(random.Random(1))]):
            b = Arena(features)
            t0, _ = b.join("甲", 0, 0, 1)
            t1, _ = b.join("乙", 1, 0, 2)
            b.set_mode("match", 0)
            knock(b, (t0, t1), 0, 1, 1.2, 1)
            self.assertEqual(b.players[t1].hp, 0)
        from rules.features import make_features
        self.assertEqual([r.key for r in make_features(True)], ["upgrades"])
        self.assertEqual([r.key for r in make_features()], ["crates", "upgrades"])

        # HTTP：校验 400、重复点击幂等 200，且只生效一次。
        a, rule, tokens = make()
        x = a.players[tokens[0]]
        wall = time.monotonic() + 100  # HTTP 路由用真实时钟，这里对齐
        rule.offers[x.id] = {"options": [{"key": "damage", "label": "重拳"},
                                         {"key": "speed", "label": "疾行"}],
                             "deadline": wall, "seq": 1}
        with ArenaServer(("127.0.0.1", 0), handler_class(a, [])) as server:
            t = threading.Thread(target=server.serve_forever, daemon=True)
            t.start()
            base = f"http://127.0.0.1:{server.server_port}/api/choice"
            def ask(index):
                req = Request(base, json.dumps({"token": tokens[0], "index": index}).encode(),
                              {"Content-Type": "application/json"})
                with build_opener(ProxyHandler({})).open(req, timeout=8) as response:
                    return response.status, json.loads(response.read())
            try:
                status, data = ask(0)
                self.assertEqual(status, 200)
                self.assertIn("offers", data["features"]["upgrades"])
                self.assertEqual(x.upgrade_damage, 6)
                self.assertEqual(ask(0)[0], 200)
                self.assertEqual(x.upgrade_damage, 6)
                with self.assertRaises(HTTPError) as bad:
                    ask(3)
                self.assertEqual(bad.exception.code, 400)
                rule.offers[x.id] = {"options": [{"key": "speed", "label": "疾行"}],
                                     "deadline": wall, "seq": 2}
                with self.assertRaises(HTTPError) as bad2:
                    ask(2)  # 超出这张 offer 的实际张数
                self.assertEqual(bad2.exception.code, 400)
            finally:
                server.shutdown()
                t.join()


if __name__=="__main__":
    unittest.main(verbosity=2)

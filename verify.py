import json, math, random, threading, unittest
from concurrent.futures import ThreadPoolExecutor
from urllib.request import build_opener,ProxyHandler,Request
from room import Arena
from rules.loot import CrateRule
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
        x.x=338; a.step(2.7,0); self.assertEqual(x.bonus_damage,16)
        z.x,z.y=400,300
        a.submit(p,3,0,0,True,3.2); a.step(3.2,0)
        z.x=400  # 击退把静止靶推开了，模拟玩家追击回到攻击半径内
        a.submit(p,4,0,0,True,3.8); a.step(3.8,0)
        # 长棍伤害低于基线，两发可能留残血；补第三发确认击倒计分链路。
        if z.hp>0:
            z.x=400
            a.step(4.3,0)
            a.submit(p,5,0,0,True,4.4); a.step(4.4,0)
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

    def test_invuln_knockback_stun_and_spawn_reset(self):
        from config import IFRAME_SEC, HITSTUN_SEC, ROLES
        base_damage = 34 + ROLES[0][3]["weapon"]["damage"]
        a=Arena()
        t1,_=a.join("甲",0,0,1); t2,_=a.join("乙",1,0,2)
        p,q=(a.players[i] for i in (t1,t2))
        a.set_mode("match",0)
        p.x=p.y=300; q.x=360; q.y=300

        # 闪避后获得无敌帧，期间命中不掉血、不击退、不入硬直。
        a.submit(t2,1,0,0,False,0.5,dash=True); a.step(0.5,0)
        self.assertAlmostEqual(q.invuln_until,0.5+IFRAME_SEC)
        q.x=360
        a.submit(t1,1,0,0,True,0.6); a.step(0.6,0)
        self.assertEqual(q.hp,100)
        self.assertEqual(q.x,360)
        self.assertEqual(q.stun_until,0)

        # 无敌帧过后且熬过 0.55s 攻击冷却：命中掉血、目标被推开、进入硬直。
        a.step(1.1,0)
        a.submit(t1,2,0,0,True,1.2); a.step(1.2,0)
        self.assertEqual(q.hp,100-base_damage)
        self.assertGreater(q.x,360)
        self.assertAlmostEqual(q.stun_until,1.2+HITSTUN_SEC)

        # 硬直期间按住攻击不会缓存成硬直结束后的补刀。
        a.submit(t2,2,0,0,True,1.3); a.step(1.3,0)
        self.assertFalse(q.attack)
        self.assertEqual(q.hp,100-base_damage)

        # 复活后不残留无敌帧与硬直。
        q.hp=0; q.revive_at=1.5
        q.invuln_until=99; q.stun_until=99
        a.step(1.6,0)
        self.assertEqual(q.hp,100)
        self.assertEqual(q.invuln_until,0)
        self.assertEqual(q.stun_until,0)

        # 快照第 12 位反映无敌帧状态。
        q.invuln_until=2.0
        a.publish(1.7)
        self.assertEqual(json.loads(a._payload)["players"][1][11],1)

    def test_knockback_respects_arena_bounds(self):
        from config import WIDTH
        a=Arena()
        t1,_=a.join("甲",0,0,1); t2,_=a.join("乙",1,0,2)
        p,q=(a.players[i] for i in (t1,t2))
        a.set_mode("match",0)
        p.x=WIDTH-90; p.y=400; q.x=WIDTH-70; q.y=400
        a.submit(t1,1,0,0,True,0.5); a.step(0.5,0)
        self.assertLessEqual(q.x,WIDTH-70)
        self.assertGreater(q.x,WIDTH-90)

    def test_role_weapons_and_skills(self):
        from config import ROLES, ATTACK_RADIUS, DAMAGE, ATTACK_COOLDOWN, ULT_COOLDOWN
        from rules.combat import effective

        def pair(role_a, role_b):
            a=Arena()
            t1,_=a.join("甲",role_a,0,1); t2,_=a.join("乙",role_b,0,2)
            return a, t1, t2, a.players[t1], a.players[t2]

        # 先天武器档位：拳套缩半径，双刀扩半径，绷带加伤害。
        a,t1,t2,p,q=pair(2,1)
        a.set_mode("match",0)
        self.assertLess(effective(p,0)[0],ATTACK_RADIUS)
        self.assertEqual(effective(p,0)[1],DAMAGE+ROLES[2][3]["weapon"]["damage"])
        a,t1,t2,p,q=pair(1,2)
        self.assertGreater(effective(p,0)[0],ATTACK_RADIUS)

        # Q 只放大招，没有小技能：梁小岚按 Q 直接进金钟罩·反弹。
        # 从 1.2s 起测，避开 1.15s 出生护盾。
        a,t1,t2,p,q=pair(0,2)
        a.set_mode("match",0)
        p.skill_ready_at=0
        p.x=p.y=300; q.x=340; q.y=300
        a.submit(t1,1,0,0,False,1.2,skill=True); a.step(1.2,0)
        self.assertTrue(p.ult_active)
        self.assertGreater(p.skill_until,1.2)
        self.assertAlmostEqual(p.skill_ready_at,1.2+ULT_COOLDOWN)
        a.submit(t2,1,0,0,True,1.3); a.step(1.3,0)
        self.assertEqual(p.hp,100)  # 招架免伤
        self.assertLess(q.hp,100)   # 攻击者吃反伤

        # 大招继承原语修正：reach 大招期半径变大，结束后恢复。
        a,t1,t2,p,q=pair(1,2)
        a.set_mode("match",0)
        p.skill_ready_at=0
        a.submit(t1,1,0,0,False,0.5,skill=True); a.step(0.5,0)
        end=0.5+ROLES[1][3]["skill"]["ultimate"]["duration"]
        self.assertGreater(effective(p,0.6)[0],effective(p,end+0.1)[0])

        # rapid 大招：技能期冷却缩短、单发伤害按配置。
        a,t1,t2,p,q=pair(2,1)
        a.set_mode("match",0)
        a.submit(t1,1,0,0,False,0.5,skill=True); a.step(0.5,0)
        radius,damage,cooldown,_,_=effective(p,0.6)
        self.assertLess(cooldown,ATTACK_COOLDOWN)

        # burst 大招：技能期伤害提升。
        a,t1,t2,p,q=pair(5,1)
        a.set_mode("match",0)
        p.skill_ready_at=0
        a.submit(t1,1,0,0,False,0.5,skill=True); a.step(0.5,0)
        radius,damage,_,speed,_=effective(p,0.6)
        self.assertGreater(damage,DAMAGE+ROLES[5][3]["weapon"]["damage"])

        # 技能冷却内重复按 Q 不生效；复活不残留激活状态。
        a,t1,t2,p,q=pair(5,1)
        a.set_mode("match",0)
        a.submit(t1,1,0,0,False,0.5,skill=True); a.step(0.5,0)
        first_ready=p.skill_ready_at
        a.submit(t1,2,0,0,False,0.6,skill=True); a.step(0.6,0)
        self.assertEqual(p.skill_ready_at,first_ready)
        p.hp=0; p.revive_at=0.8
        a.step(0.9,0)
        self.assertEqual(p.skill_until,0)
        self.assertFalse(p.guard_armed)

        # 快照含技能激活、冷却与反击标记。
        a,t1,t2,p,q=pair(0,2)
        a.set_mode("match",0)
        p.skill_ready_at=0
        a.submit(t1,1,0,0,False,1.0,skill=True); a.step(1.0,0)
        a.publish(1.1)
        row=json.loads(a._payload)["players"][0]
        self.assertEqual(row[12],1)
        self.assertGreater(row[13],0)

    def test_zone_charge_requires_movement(self):
        from config import ZONES, ZONE_CHARGE_INTERVAL, ENERGY_START
        from rules.zones import ZoneRule
        z=ZoneRule(); a=Arena([z])
        t,_=a.join("甲",0,0,1); p=a.players[t]
        a.set_mode("match",0)
        zone=next(zone for zone in ZONES if zone[5]=="charge")
        cx=zone[0]+zone[2]/2; cy=zone[1]+zone[3]/2
        p.x,p.y=cx,cy

        # 站着不动不充能。
        a.submit(t,1,0,0,False,0.5); a.step(1.0,0)
        self.assertEqual(p.energy,ENERGY_START)

        # 移动中才充能，且有间隔节流。
        a.submit(t,2,0,-1,False,1.1); a.step(1.1,0)
        self.assertEqual(p.energy,ENERGY_START+1)
        # 真人每 130ms 提交一次输入，测试也要持续提交，否则 0.65s 后判定为无输入。
        seq=3
        for moment in (1.4, 1.8, 2.2, 2.6, 3.0, 3.5, 4.0):
            a.submit(t,seq,0,-1,False,moment); seq+=1
            a.step(moment,0)
        self.assertGreater(p.energy,ENERGY_START+1)  # 间隔到了会继续充

        # 硬直期间不充能：记下当前能量，连续提交移动但全程硬直，能量不应再涨。
        p.stun_until=10.0
        before=p.energy
        for moment in (4.4,4.8,5.2,5.6,6.0):
            a.submit(t,seq,0,-1,False,moment); seq+=1
            a.step(moment,0)
        self.assertEqual(p.energy,before)

    def test_speed_floor_and_zone_multiplier(self):
        from config import ZONES, SPEED_FLOOR, PLAYER_SPEED
        from rules.zones import ZoneRule
        z=ZoneRule(); a=Arena([z])
        t,_=a.join("甲",0,0,1); p=a.players[t]
        a.set_mode("match",0)
        boost=next(zone for zone in ZONES if zone[5]=="boost")
        p.x,p.y=boost[0]+boost[2]/2, boost[1]+boost[3]/2
        a.submit(t,1,1,0,False,0.5)
        before=p.x
        a.step(0.5,0.1)
        self.assertGreater(p.x-before,PLAYER_SPEED*0.1*1.2)  # 明显快于基础
        self.assertGreaterEqual(z.speed_at(p.x,p.y),0)

    def test_energy_orbs_and_death_halving(self):
        import random
        from config import ENERGY_START, ENERGY_PICKUP
        rule=CrateRule(random.Random(1)); a=Arena([rule])
        t1,_=a.join("甲",0,0,1); t2,_=a.join("乙",1,0,2)
        p,q=(a.players[i] for i in (t1,t2))
        a.set_mode("match",0)
        p.x=p.y=q.y=300; q.x=340
        rule.items=[{"type":"energy","x":320,"y":300,"expires":10}]
        a.step(0.5,0)
        self.assertGreaterEqual(p.energy,ENERGY_START)  # 拾取能量球不报错
        p.energy=5; p.halve_energy()
        self.assertEqual(p.energy,2)

    def test_ultimate_activation_and_rules(self):
        from config import ROLES, ENERGY_MAX
        def pair(role_a, role_b):
            a=Arena(); t1,_=a.join("甲",role_a,0,1); t2,_=a.join("乙",role_b,0,2)
            return a,t1,t2,a.players[t1],a.players[t2]

        # 满能量 Q 升级为大招，能量清零，结束清 ult_active。
        a,t1,t2,p,q=pair(5,1)
        a.set_mode("match",0)
        p.skill_ready_at=0
        p.energy=ENERGY_MAX
        a.submit(t1,1,0,0,False,0.5,skill=True); a.step(0.5,0)
        self.assertEqual(p.energy,0)
        self.assertTrue(p.ult_active)
        self.assertIn("ultimate",[e["kind"] for e in a.log])
        a.step(3.0,0)
        self.assertFalse(p.ult_active)

        # 娜琳冲膝·破：位移途中无视闪避与招架，但不破出生护盾。
        # 位移型大招在 Q 那一 tick 就完成路径命中，护盾状态必须在按 Q 前设好。
        a,t1,t2,p,q=pair(5,0)
        a.set_mode("match",0)
        p.skill_ready_at=0
        p.x=p.y=300; q.x=340; q.y=300
        p.energy=ENERGY_MAX
        q.shield_until=0; q.invuln_until=2.0  # 无出生护盾，假装闪避中
        a.submit(t1,1,0,0,False,1.3,skill=True); a.step(1.3,0)
        self.assertLess(q.hp,100)  # 无视 invuln 命中

        a,t1,t2,p,q=pair(5,0)
        a.set_mode("match",0)
        p.skill_ready_at=0
        p.x=p.y=300; q.x=340; q.y=300
        p.energy=ENERGY_MAX
        q.shield_until=3.0  # 出生护盾必须挡住破防
        a.submit(t1,1,0,0,False,1.3,skill=True); a.step(1.3,0)
        self.assertEqual(q.hp,100)

        # 阿迪穿透：一次命中多个目标。
        a=Arena(); ta,_=a.join("甲",1,0,1); tb,_=a.join("乙",2,0,2); tc,_=a.join("丙",3,0,3)
        ra,rb,rc=(a.players[i] for i in (ta,tb,tc))
        a.set_mode("match",0)
        ra.skill_ready_at=0
        ra.x=ra.y=300; rb.x=330; rb.y=300; rc.x=350; rc.y=300
        ra.energy=ENERGY_MAX
        rb.shield_until=rc.shield_until=0  # 位移瞬间结算，护盾必须先去掉
        a.submit(ta,1,0,0,False,0.5,skill=True); a.step(0.5,0)
        self.assertLess(rb.hp,100)
        self.assertLess(rc.hp,100)
        self.assertGreater(ra.x,300)  # 长穿到底

        # 火面抱摔·投掷：抓住最近对手并投出，落点远离起点。
        a,t1,t2,p,q=pair(4,1)
        a.set_mode("match",0)
        p.skill_ready_at=0
        p.x,p.y=300,300; q.x,q.y=340,300
        p.energy=ENERGY_MAX
        q.shield_until=0
        a.submit(t1,1,1,0,False,0.5,skill=True); a.step(0.5,0)
        self.assertGreater(p.grab_target_id,0)
        a.step(1.3,0)
        self.assertGreater(math.hypot(q.x-300,q.y-300),100)

    def test_dash_ultimate_direction_bounds_and_safety(self):
        from config import ROLES, WIDTH, ENERGY_MAX, HITSTUN_SEC
        from rules.zones import ZoneRule
        def setup(role, x=300, y=300):
            a=Arena(); t1,_=a.join("甲",role,0,1); t2,_=a.join("乙",2,0,2)
            p,q=(a.players[i] for i in (t1,t2))
            a.set_mode("match",0)
            p.skill_ready_at=0
            p.x,p.y=x,y; q.shield_until=0
            p.energy=ENERGY_MAX
            return a,t1,t2,p,q

        # 方向由输入决定：按 W 向上冲，y 变小。
        a,t1,t2,p,q=setup(5)
        q.x,q.y=300,200
        a.submit(t1,1,0,-1,False,0.5,skill=True); a.step(0.5,0)
        self.assertLess(p.y,300)
        self.assertAlmostEqual(p.x,300)

        # 无输入时用上一次方向。
        a,t1,t2,p,q=setup(5)
        p.last_direction=(-1,0)
        a.submit(t1,1,0,0,False,0.5,skill=True); a.step(0.5,0)
        self.assertLess(p.x,300)

        # 边界钳制：贴右墙向右冲，不出界。
        a,t1,t2,p,q=setup(5,WIDTH-80,300)
        q.x,q.y=WIDTH-60,300
        a.submit(t1,1,1,0,False,0.5,skill=True); a.step(0.5,0)
        self.assertLessEqual(p.x,WIDTH-70)

        # 大招期禁用闪避：突刺 + K 不产生额外位移。
        a,t1,t2,p,q=setup(5)
        q.x,q.y=900,900
        a.submit(t1,1,1,0,False,0.5,skill=True,dash=True); a.step(0.5,0)
        dash_dist=ROLES[5][3]["skill"]["ultimate"]["dash_dist"]
        self.assertLessEqual(p.x,300+dash_dist+1)

        # 突刺经过充能带不充能。
        z=ZoneRule(); a=Arena([z])
        t1,_=a.join("甲",5,0,1); p=a.players[t1]
        a.set_mode("match",0)
        p.skill_ready_at=0
        p.energy=ENERGY_MAX
        track=next(zone for zone in __import__("config").ZONES if zone[5]=="charge")
        p.x,p.y=track[0]-60, track[1]+track[3]/2
        before=p.energy
        a.submit(t1,1,1,0,False,0.5,skill=True); a.step(0.5,0)
        self.assertEqual(p.energy,0)  # 大招消耗清零
        self.assertGreater(p.dash_block_until,0.5)  # 短窗口挡住突刺后的充能
        a.step(0.7,0)
        self.assertEqual(p.energy,0)  # 窗口内不充能

        # 金钟罩·反弹：招架期内被攻击，攻击者掉血且被弹开。
        a,t1,t2,p,q=setup(0)
        p.x,p.y=300,300; q.x,q.y=335,300
        p.energy=ENERGY_MAX; p.shield_until=q.shield_until=0
        a.submit(t1,1,0,0,False,0.5,skill=True); a.step(0.5,0)
        self.assertTrue(p.ult_active)
        a.submit(t2,1,0,0,True,0.6); a.step(0.6,0)
        self.assertLess(q.hp,100)  # 攻击者挨反伤
        self.assertEqual(p.hp,100)  # 招架者免伤

        # 特效携带起终点，供客户端画轨迹（阿迪突进方案 A）。
        a,t1,t2,p,q=setup(1)
        q.x,q.y=340,300; q.shield_until=0
        a.submit(t1,1,1,0,False,0.5,skill=True); a.step(0.5,0)
        fx=[e for e in a.effects if e[0]=="ult_dash"]
        self.assertTrue(fx)
        self.assertIn("tx",fx[0][6])
        payload=json.loads(a._payload)
        self.assertIn("tx",payload["fx"][0][6]) if payload["fx"] and payload["fx"][0][0]=="ult_dash" else None

    def test_ready_phase_all_ready_and_force(self):
        from config import READY_COUNTDOWN, MATCH_SECONDS
        a=Arena()
        t1,_=a.join("甲",0,0,1); t2,_=a.join("乙",1,0,2)
        a.set_mode("ready",0)
        self.assertEqual(a.mode,"ready")
        self.assertEqual(json.loads(a._payload)["ready"]["total"],2)

        # 只有一个人准备，不开赛。
        a.set_ready(t1,1.0)
        a.step(2.0,0)
        self.assertEqual(a.mode,"ready")
        self.assertIsNone(a.starts_at)

        # 全员准备，启动倒计时。
        a.set_ready(t2,2.0)
        self.assertAlmostEqual(a.starts_at,2.0+READY_COUNTDOWN)
        self.assertEqual([e["kind"] for e in a.log].count("ready_all"),1)

        # 倒计时未到不开赛；到点自动进 match。
        a.step(2.0+READY_COUNTDOWN-0.1,0)
        self.assertEqual(a.mode,"ready")
        a.step(2.0+READY_COUNTDOWN,0)
        self.assertEqual(a.mode,"match")
        self.assertAlmostEqual(a.ends_at,2.0+READY_COUNTDOWN+MATCH_SECONDS)

        # 取消准备会撤销倒计时。
        a=Arena()
        t1,_=a.join("甲",0,0,1); t2,_=a.join("乙",1,0,2)
        a.set_mode("ready",0)
        a.set_ready(t1,1.0); a.set_ready(t2,1.0)
        self.assertIsNotNone(a.starts_at)
        a.set_ready(t2,1.2,ready=False)
        self.assertIsNone(a.starts_at)
        self.assertEqual(json.loads(a._payload)["ready"]["count"],1)

        # 教师强制开赛，不等全员。
        a=Arena()
        t1,_=a.join("甲",0,0,1); t2,_=a.join("乙",1,0,2)
        a.set_mode("ready",0)
        a.set_ready(t1,1.0)
        self.assertTrue(a.force_start(1.2))
        self.assertEqual(a.mode,"match")
        self.assertIn("force_start",[e["kind"] for e in a.log])
        self.assertFalse(a.force_start(1.3))  # 非 ready 阶段无效

    def test_ready_join_leave_and_mvp(self):
        a=Arena()
        t1,_=a.join("甲",0,0,1)
        a.set_mode("ready",0)
        a.set_ready(t1,0.5)
        self.assertIsNotNone(a.starts_at)

        # 新人加入会打断就绪，取消倒计时。
        t2,_=a.join("乙",1,0,2)
        self.assertIsNone(a.starts_at)
        a.set_ready(t2,1.0)
        self.assertIsNotNone(a.starts_at)

        # 已就绪的人退出，剩下的人仍就绪，倒计时继续。
        a.leave(t1,1.2,"退出")
        self.assertEqual(json.loads(a._payload)["ready"]["count"],1)

        # MVP：击倒数优先，同分比伤害。
        a=Arena()
        t1,_=a.join("甲",0,0,1); t2,_=a.join("乙",1,0,2)
        p,q=(a.players[i] for i in (t1,t2))
        a.set_mode("match",0)
        p.score=2; p.damage_dealt=50
        q.score=1; q.damage_dealt=200
        p.seen=q.seen=91.0  # 测试时钟跳跃，先续上在线时间避免被超时剔除
        a.step(91.0,0)
        self.assertTrue(a.finished)
        self.assertEqual(a.mvp[0],"甲")
        self.assertEqual(a.mvp[2],2)
        payload=json.loads(a._payload)
        self.assertEqual(payload["mvp"][0],"甲")

        # 再来一局：回到 ready，分数清零。
        a.set_mode("ready",92.0)
        self.assertEqual(a.mode,"ready")
        self.assertEqual(p.score,0)
        self.assertEqual(p.damage_dealt,0)
        self.assertFalse(a.finished)

    def test_shrink_phases_damage_and_final_circle(self):
        from config import (ZONE_PHASES, SHRINK_FINAL_SCALE, WIDTH, HEIGHT,
                            REJOIN_DELAY, ZONES, MATCH_SECONDS)
        from rules.shrink import ShrinkRule, rect_for, inside

        r=ShrinkRule(); a=Arena([r])
        t1,_=a.join("甲",0,0,1); t2,_=a.join("乙",1,0,2)
        p,q=(a.players[i] for i in (t1,t2))
        a.set_mode("match",0)
        p.x,p.y=800,408; q.x,q.y=100,100  # 甲在中心，乙在角落
        p.seen=q.seen=85.0  # 测试时钟跳跃，先续上在线时间

        # 预告期：圈还没缩，乙不掉血。
        a.step(7.0,0.05)
        self.assertEqual(r.phase,"wait")
        self.assertIsNotNone(r.next)
        self.assertEqual(q.hp,100)

        # 收缩期：当前圈开始缩小，圈外乙掉血，圈内甲不掉。
        a.step(12.0,0.05)
        self.assertEqual(r.phase,"shrink")
        self.assertLess(r.scale,1.0)
        self.assertLess(q.hp,100)
        self.assertEqual(p.hp,100)

        # 最终圈完整包住充能带（逐角验证）。
        a.step(85.0,0.05)
        self.assertEqual(r.phase,"final")
        self.assertAlmostEqual(r.scale,SHRINK_FINAL_SCALE)
        charge=next(z for z in ZONES if z[5]=="charge")
        for cx,cy in ((charge[0],charge[1]),(charge[0]+charge[2],charge[1]),
                      (charge[0],charge[1]+charge[3]),(charge[0]+charge[2],charge[1]+charge[3])):
            self.assertTrue(inside(r.rect,cx,cy))

        # 快照含 circle/预告/dps/圈外人数。
        snap=json.loads(a._payload)["features"]["shrink"]
        self.assertEqual(snap["phase"],"final")
        self.assertEqual(snap["dps"],ZONE_PHASES[-1]["dps"])
        self.assertGreaterEqual(snap["outside"],1)
        self.assertEqual(json.loads(a._payload)["players"][1][18],1)  # 乙圈外标记

    def test_shrink_kill_no_score_and_safe_respawn(self):
        from config import REJOIN_DELAY
        from rules.shrink import ShrinkRule, inside
        r=ShrinkRule(); a=Arena([r])
        t1,_=a.join("甲",0,0,1); t2,_=a.join("乙",1,0,2)
        p,q=(a.players[i] for i in (t1,t2))
        a.set_mode("match",0)
        p.x,p.y=800,408; q.x,q.y=72,58  # 角落，收缩开始后必在圈外
        q.hp=1
        p.seen=q.seen=20.0
        before=q.score
        a.step(9.0,0.5)  # 一 tick 扣超过 1 点，毒倒乙
        self.assertEqual(q.hp,0)
        self.assertAlmostEqual(q.revive_at,9.0+REJOIN_DELAY)
        self.assertEqual(q.score,before)       # 毒倒不计分
        self.assertEqual(p.score,0)            # 甲也没捡到分
        self.assertIn("zone_kill",[e["kind"] for e in a.log])

        # 复活点：出生位在圈外时挪进圈内。
        a.step(9.0+REJOIN_DELAY+0.1,0.05)
        self.assertGreater(q.hp,0)
        self.assertTrue(inside(r.rect,q.x,q.y))

    def test_attack_with_all_features_does_not_crash(self):
        # 回归：服务器用完整 features（箱子+地形+缩圈）。空挥时若对没有 on_attack 的机制
        # 直接调用会抛 AttributeError，模拟线程崩溃——表现为"按 J 卡住、缩圈不动"。
        from rules.features import make_features
        a=Arena(make_features())
        tok,_=a.join("甲",0,0,1)
        a.set_mode("combat",0.0)
        a.submit(tok,1,0,0,True,1.0)
        a.step(1.0,0.045)
        a.submit(tok,2,0,0,True,2.0)
        a.step(2.0,0.045)
        self.assertIn("miss",[e["kind"] for e in a.log])

        # 同一套 features 下 match 阶段空挥 + 缩圈推进都不异常。
        a=Arena(make_features())
        tok,_=a.join("甲",0,0,1)
        a.set_mode("match",0.0)
        a.submit(tok,1,0,0,True,9.0)
        a.step(9.0,0.045)
        snap=json.loads(a._payload)["features"]["shrink"]
        self.assertEqual(snap["phase"],"shrink")

    def test_shrink_reset_on_new_round(self):
        from config import MATCH_SECONDS
        from rules.shrink import ShrinkRule
        r=ShrinkRule(); a=Arena([r])
        t,_=a.join("甲",0,0,1)
        a.set_mode("match",0)
        a.step(85.0,0.05)
        self.assertEqual(r.phase,"final")
        a.set_mode("ready",90.0)
        self.assertEqual(r.phase,"wait")
        self.assertAlmostEqual(r.scale,1.0)
        a.set_mode("match",95.0)
        self.assertEqual(r.phase,"wait")
        self.assertAlmostEqual(r.scale,1.0)

    def test_zone_team_score(self):
        from config import ZONES, ZONE_TEAM_POINT_EVERY, ZONE_CHARGE_INTERVAL
        from rules.zones import ZoneRule
        # 临时把门槛降到 1，单测不依赖 5 次充能的长窗口。
        import rules.zones as zones_mod
        old_every=zones_mod.ZONE_TEAM_POINT_EVERY
        zones_mod.ZONE_TEAM_POINT_EVERY=1
        try:
            z=ZoneRule(); a=Arena([z])
            t1,_=a.join("甲",0,0,1); t2,_=a.join("乙",0,0,2)
            p,q=(a.players[i] for i in (t1,t2))
            a.set_mode("match",0)
            zone=next(x for x in ZONES if x[5]=="charge")
            p.x,p.y=zone[0]+zone[2]/2, zone[1]+zone[3]/2
            q.x,q.y=200,600  # 乙在加速带外，不充能

            # 甲持续移动充能；每次充能给小组 +1。
            seq=1
            for moment in (0.5, 1.0, 1.5, 2.0, 2.5, 3.0, 3.5, 4.0, 4.5, 5.0, 5.5, 6.0):
                a.submit(t1,seq,0,-1,False,moment); seq+=1
                a.step(moment,0)
            self.assertGreaterEqual(z.charged[p.id],2)
            expect=z.charged[p.id]//1
        finally:
            zones_mod.ZONE_TEAM_POINT_EVERY=old_every
        self.assertEqual(z.team_points.get(p.team,0),expect)
        self.assertGreaterEqual(a.team_scores[p.team],expect)
        self.assertIn("zone_score",[e["kind"] for e in a.log])

        # 快照带 team_points。
        snap=json.loads(a._payload)["features"]["zones"]
        self.assertIn("zones",snap)
        self.assertEqual(snap["team_points"].get(str(p.team),0),expect)  # JSON 键转字符串

        # 新回合清零。
        a.set_mode("match",10.0)
        self.assertEqual(z.team_points,{})
        self.assertEqual(z.team_charges,{})
        self.assertEqual(a.team_scores[p.team],0)

    def test_error_throttle_and_two_stage_timeout(self):
        from config import ERROR_THROTTLE_SEC, PLAYER_AWAY_SECONDS, PLAYER_REMOVE_SECONDS
        from rules.errors import ErrorThrottle

        # 同类异常窗口内只记一条，窗口过后带着累计次数再记一条。
        t=ErrorThrottle()
        self.assertEqual(t.record("boom",0.0),("boom",1))
        self.assertIsNone(t.record("boom",1.0))
        self.assertIsNone(t.record("boom",2.0))
        self.assertEqual(t.record("boom",ERROR_THROTTLE_SEC),("boom",3))
        self.assertEqual(t.record("other",ERROR_THROTTLE_SEC),("other",1))

        # 8 秒标记离线但席位保留；25 秒才释放。
        a=Arena()
        tok,_=a.join("甲",0,0.0,1)
        a.step(PLAYER_AWAY_SECONDS-0.1,0)
        self.assertFalse(a.players[tok].away)
        a.step(PLAYER_AWAY_SECONDS,0)
        self.assertTrue(a.players[tok].away)
        self.assertIn(tok,a.players)  # 席位还在
        self.assertIn("away",[e["kind"] for e in a.log])
        self.assertEqual(json.loads(a._payload)["players"][0][19],1)

        # 回来后清标记。
        a.submit(tok,1,0,0,False,PLAYER_AWAY_SECONDS+0.5)
        a.step(PLAYER_AWAY_SECONDS+0.5,0)
        self.assertFalse(a.players[tok].away)
        self.assertIn("back",[e["kind"] for e in a.log])

        # 长期离线释放席位：另起一局，seen 保持在 0，不中途刷新。
        a2=Arena()
        tok2,_=a2.join("乙",0,0.0,1)
        a2.step(PLAYER_REMOVE_SECONDS-0.1,0)
        self.assertIn(tok2,a2.players)
        a2.step(PLAYER_REMOVE_SECONDS,0)
        self.assertNotIn(tok2,a2.players)

        # 准备阶段离线会取消就绪，避免"已准备但人不在"。
        a=Arena()
        tok,_=a.join("甲",0,0.0,1)
        a.set_mode("ready",0.0)
        a.set_ready(tok,0.5)
        self.assertIsNotNone(a.starts_at)
        a.step(PLAYER_AWAY_SECONDS,0)
        self.assertNotIn(tok,a.ready_at)
        self.assertIsNone(a.starts_at)

    def test_six_ultimate_schemes_a(self):
        """六个方案 A 逐个验证：机制生效、状态清理、无异常。"""
        from config import ENERGY_MAX
        from rules.features import make_features

        def arena2(role_a, role_b):
            a=Arena(make_features())
            t1,_=a.join("甲",role_a,0,1); t2,_=a.join("乙",role_b,0,2)
            p,q=(a.players[i] for i in (t1,t2))
            a.set_mode("match",0)
            p.skill_ready_at=0
            p.energy=ENERGY_MAX; p.shield_until=q.shield_until=0
            return a,t1,t2,p,q

        # 1 金钟罩·反弹：招架期内攻击者在扣血，招架者免伤；反伤不计攻击者得分。
        a,t1,t2,p,q=arena2(0,1)
        p.x,p.y=300,300; q.x,q.y=335,300
        a.submit(t1,1,0,0,False,0.5,skill=True); a.step(0.5,0)
        a.submit(t2,1,0,0,True,0.6); a.step(0.6,0)
        self.assertLess(q.hp,100)
        self.assertEqual(p.hp,100)
        self.assertIn("reflect",[e["kind"] for e in a.log])

        # 2 刀阵·留痕：突进后路径留下刀痕，站上去的对手掉血。
        a,t1,t2,p,q=arena2(1,0)
        p.x,p.y=300,300; q.x,q.y=400,300
        a.submit(t1,1,1,0,False,0.5,skill=True); a.step(0.5,0)
        self.assertGreater(len(a.features[3].segments),0)
        q.x,q.y=350,300; q.seen=0.6
        a.step(0.7,0)
        self.assertLess(q.hp,100)
        self.assertIn("trail_hit",[e["kind"] for e in a.log])

        # 3 重拳·破甲：按 J 提前释放，伤害随蓄力比例；满蓄自动释放。
        a,t1,t2,p,q=arena2(2,0)
        p.x,p.y=300,300; q.x,q.y=345,300
        a.submit(t1,1,0,0,False,0.5,skill=True); a.step(0.5,0)
        self.assertGreaterEqual(p.charge_start,0)
        a.submit(t1,2,0,0,True,0.8); a.step(0.8,0)
        self.assertLess(q.hp,100)
        self.assertEqual(p.charge_start,-1)
        self.assertIn("charge_release",[e["kind"] for e in a.log])

        a,t1,t2,p,q=arena2(2,0)
        p.x,p.y=300,300; q.x,q.y=345,300
        a.submit(t1,1,0,0,False,0.5,skill=True); a.step(0.5,0)
        a.step(1.4,0)
        self.assertEqual(p.charge_start,-1)  # 满蓄自动释放

        # 4 翻滚·连踢：三次翻滚，中途改向；每次都可能命中。
        a,t1,t2,p,q=arena2(3,0)
        p.x,p.y=300,300; q.x,q.y=0,0
        a.submit(t1,1,1,0,False,0.5,skill=True); a.step(0.5,0)
        self.assertEqual(p.roll_remaining,2)  # 按下即滚第一次
        self.assertGreater(p.x,300)
        a.step(0.52,0)
        self.assertGreaterEqual(p.x,395)  # 第二次沿输入方向继续滚
        for seq,m in enumerate((0.8,1.1,1.4),start=2):
            a.submit(t1,seq,-1,0,False,m); a.step(m,0)
        self.assertEqual(p.roll_remaining,0)
        self.assertLess(p.x,460)  # 后两次改向左，没继续往右冲

        # 5 抱摔·投掷：抓住最近对手，到时扔出；两人同伤，状态清理。
        a,t1,t2,p,q=arena2(4,0)
        p.x,p.y=300,300; q.x,q.y=340,300
        a.submit(t1,1,1,0,False,0.5,skill=True); a.step(0.5,0)
        self.assertGreater(p.grab_target_id,0)
        self.assertGreater(q.grabbed_by_id,0)
        a.step(1.2,0)
        self.assertEqual(p.grab_target_id,0)
        self.assertEqual(q.grabbed_by_id,0)
        self.assertLess(q.hp,100)
        self.assertIn("throw",[e["kind"] for e in a.log])

        # 6 肘击·标记：突进命中挂标记，后续任意伤害 +50%。
        a,t1,t2,p,q=arena2(5,0)
        p.x,p.y=300,300; q.x,q.y=350,300
        a.submit(t1,1,1,0,False,0.5,skill=True); a.step(0.5,0)
        self.assertGreater(q.marked_until,0.5)
        hp_before=q.hp
        a.submit(t2,1,0,0,False,0.7)  # q 只是站在标记里，不攻击
        a.step(0.7,0)
        self.assertIn("mark",[e["kind"] for e in a.log])

        # 标记增伤：另起一局，手动给 q 挂标记后让 p 普通打一下。
        a,t1,t2,p,q=arena2(5,0)
        p.x,p.y=300,300; q.x,q.y=345,300
        q.marked_until=10; q.marked_by=2
        a.submit(t1,1,0,0,True,0.5); a.step(0.5,0)
        self.assertLess(q.hp,100)

        # 快照包含六机制状态，且 new round 全清。
        snap=json.loads(a._payload)["ult"]
        for key in ("charging","rolling","grabs","marks"):
            self.assertIn(key,snap)
        a.set_mode("match",20.0)
        self.assertEqual(p.marked_until,0)
        self.assertEqual(p.charge_start,-1)

    def test_visual_audio_fx_ids_and_schemes(self):
        """六招视觉音效的数据契约：fx 全局唯一 id、六 scheme 齐备、反弹带方向、投掷带落点。"""
        from config import ENERGY_MAX, ROLES
        from rules.features import make_features

        schemes=set()
        kinds=set()
        # 每人独立场地：多人同场会互相硬直，挡掉 Q，测的就不是数据契约了。
        for role in range(len(ROLES)):
            a=Arena(make_features());a.set_mode("match",0)
            tok,_=a.join("角色%d"%role,role,0,1)
            p=a.players[tok]
            p.skill_ready_at=0; p.energy=ENERGY_MAX
            p.shield_until=0; p.x,p.y=300,300
            a.submit(tok,1,1,0,False,0.5,skill=True)
            a.step(0.5,0)
            skills=[e for e in a.effects if e[0]=="skill"]
            self.assertEqual(len(skills),1)
            if role < 6:
                schemes.add(skills[0][6]["scheme"])
            else:
                kinds.add(skills[0][6]["kind"])

            # 唯一 id：每个特效一个序号，快照里也在第 8 项。
            seqs=[e[7] for e in a.effects]
            self.assertTrue(all(isinstance(s,int) and s>0 for s in seqs))
            self.assertEqual(len(seqs),len(set(seqs)))  # 同一场地内唯一即可。
            snap=json.loads(a._payload)
            self.assertTrue(all(len(e)==8 for e in snap["fx"]))
            self.assertEqual([e[7] for e in snap["fx"]],seqs)
            self.assertIn("hero",snap)

        self.assertEqual(schemes,{"reflect","trail","charge","roll","throw","mark"})
        self.assertEqual(kinds,{"freeze","blink","vortex","quake","clone",
                                "frenzy","rally","trap","chain","steal"})

        # 反弹特效带方向角（招架者→攻击者）。
        a=Arena(make_features());a.set_mode("match",0)
        tok_a,_=a.join("甲",0,0,1); tok_b,_=a.join("乙",1,0,2)
        pa,pb=a.players[tok_a],a.players[tok_b]
        pa.x,pa.y=200,200; pb.x,pb.y=300,200
        from rules.ultimates import reflect_damage
        reflect_damage(a,pb,pa,1.0,ROLES[0][3]["skill"]["ultimate"])
        ref=[e for e in a.effects if e[0]=="reflect"]
        self.assertEqual(len(ref),1)
        self.assertAlmostEqual(ref[0][5],0.0)  # 正右方，atan2(0,100)=0

    def test_all_roles_have_sprite_and_valid_skill_contract(self):
        """16 人都有素材；旧 6 人用原语，新 10 人各有独立被动与大招。"""
        from pathlib import Path
        from config import ROLES
        root = Path(__file__).resolve().parent
        self.assertEqual(len(ROLES), 16)
        old_kinds = {"guard", "reach", "rapid", "burst"}
        schemes = {"reflect", "trail", "charge", "roll", "throw", "mark"}
        new_passives = {"riposte", "momentum", "pull", "lifesteal", "combo",
                        "shockwave", "backstab", "slow", "desperation", "chain"}
        new_ults = {"freeze", "blink", "vortex", "quake", "clone",
                    "frenzy", "rally", "trap", "chain", "steal"}
        for i, (name, style, hue, cfg) in enumerate(ROLES):
            asset = root / "assets" / f"fighter-{i}.png"
            self.assertTrue(asset.is_file(), f"缺少角色素材：{asset}")
            self.assertTrue(asset.stat().st_size > 100)
            for f in range(4):
                frame = root / "assets" / f"attack-{i}-{f}.png"
                self.assertTrue(frame.is_file(), f"缺少平 A 帧：{frame}")
                self.assertTrue(frame.stat().st_size > 100)
            weapon, skill = cfg["weapon"], cfg["skill"]
            for key in ("name", "radius", "damage", "cooldown", "speed", "knockback"):
                self.assertIn(key, weapon, f"{name} 武器缺 {key}")
            ult = skill["ultimate"]
            for key in ("name", "desc", "duration"):
                self.assertIn(key, ult, f"{name} 大招缺 {key}")
            self.assertGreater(ult["duration"], 0)
            if i < 6:
                self.assertIn(skill["kind"], old_kinds, f"{name} 技能原语未知")
                self.assertIn(ult["scheme"], schemes, f"{name} 大招方案未知")
                self.assertIn("value", ult)
            else:
                pa = skill["passive"]
                self.assertIn(pa["kind"], new_passives, f"{name} 被动未知")
                for key in ("name", "desc"):
                    self.assertIn(key, pa)
                self.assertIn(ult["kind"], new_ults, f"{name} 大招未知")
        self.assertEqual({ROLES[i][3]["skill"]["passive"]["kind"] for i in range(6, 16)}, new_passives)
        self.assertEqual({ROLES[i][3]["skill"]["ultimate"]["kind"] for i in range(6, 16)}, new_ults)
        # 新 10 人的手持武器贴图：文件名、数量与武器名必须和 ROLES 对齐。
        from config import WEAPON_ART
        self.assertEqual(set(WEAPON_ART), set(range(6, 16)))
        self.assertEqual([WEAPON_ART[i]["name"] for i in range(6, 16)],
                         [ROLES[i][3]["weapon"]["name"] for i in range(6, 16)])
        # 新 10 人的平 A 帧必须把真实武器烘焙进去，且与原始帧同为 96x64，
        # 否则渲染时角色尺寸会在待机/攻击之间跳变。
        from PIL import Image
        for i in range(6, 16):
            for f in range(4):
                frame = root / "assets" / f"attack-{i}-{f}.png"
                self.assertEqual(Image.open(frame).size, (96, 64),
                                 f"平 A 帧尺寸不符：{frame}")
        # 大招起手 4 帧：与平 A 同为 96×64（切帧不跳尺寸），且不能是空图——
        # 空帧会让角色在放大招的 0.6s 里凭空消失。
        for i in range(6, 16):
            for f in range(4):
                frame = root / "assets" / f"ult-{i}-{f}.png"
                self.assertTrue(frame.is_file(), f"缺少大招帧：{frame}")
                im = Image.open(frame).convert("RGBA")
                self.assertEqual(im.size, (96, 64), f"大招帧尺寸不符：{frame}")
                self.assertGreater(max(im.getchannel("A").getdata()), 200,
                                   f"大招帧是空图：{frame}")
        from config import BASE_FACING
        self.assertEqual(len(BASE_FACING), len(ROLES))
        for i, art in WEAPON_ART.items():
            for key in ("name", "ax", "ay", "size", "rot"):
                self.assertIn(key, art, f"{i} 号武器贴图缺 {key}")
            weapon = root / "assets" / f"weapon-{i}.png"
            self.assertTrue(weapon.is_file(), f"缺少武器素材：{weapon}")
            self.assertTrue(weapon.stat().st_size > 100)

    def test_new_ultimates_cast_and_emit_own_effect(self):
        """新 10 人的 Q 大招各自产生专属特效，且结算过程不抛异常。"""
        from config import ROLES
        from rules.features import make_features
        expect = {6: "freeze", 7: "blink", 8: "vortex", 9: "quake",
                  10: "frenzy", 11: "trap", 12: "chain", 13: "clone",
                  14: "steal", 15: "rally"}
        for role, kind in expect.items():
            a = Arena(make_features()); a.set_mode("match", 0)
            tok, _ = a.join("主角", role, 0, 1)
            other, _ = a.join("靶子", 0, 1, 2)
            p, t = a.players[tok], a.players[other]
            p.x, p.y, p.skill_ready_at = 400, 400, 0
            p.shield_until = 0
            t.x, t.y, t.shield_until = 470, 400, 0
            a.submit(tok, 1, 1, 0, False, 0.5, skill=True)
            a.step(0.5, 0)
            self.assertTrue(any(e[0] == kind for e in a.effects),
                            f"{ROLES[role][0]} 的大招没有产生 {kind} 特效")
            self.assertFalse(p.ult_active and p.skill_until <= 0.5)

    def test_new_passives_really_change_combat(self):
        """触发式被动不是文案：吸血、减速、拉近、闪身反击都改变战斗结果。"""
        from rules.features import make_features

        def setup(role, distance=70):
            a = Arena(make_features()); a.set_mode("match", 0)
            tok, _ = a.join("主角", role, 0, 1)
            other, _ = a.join("靶子", 0, 1, 2)
            p, t = a.players[tok], a.players[other]
            p.x, p.y, p.shield_until = 300, 400, 0
            t.x, t.y, t.shield_until = 300 + distance, 400, 0
            return a, tok, p, t

        a, tok, p, t = setup(9)
        p.hp = 50
        a.submit(tok, 1, 1, 0, True, 0.5)
        a.step(0.5, 0)
        self.assertGreater(p.hp, 50, "以战养战应回血")

        a, tok, p, t = setup(13)
        a.submit(tok, 1, 1, 0, True, 0.5)
        a.step(0.5, 0)
        self.assertGreater(t.slow_until, 0.5, "缠肘锁速应挂减速")

        a, tok, p, t = setup(8, 60)
        before = t.x
        a.submit(tok, 1, 1, 0, True, 0.5)
        a.step(0.5, 0)
        self.assertLess(t.x, before, "擒抱拉拽应把目标拉近而非击退")

        a, tok, p, t = setup(6, 70)
        a.submit(tok, 1, 1, 0, False, 0.5, dash=True)
        a.step(0.5, 0)
        self.assertGreater(p.riposte_until, 0.5, "闪避后应开启反击窗口")

if __name__=="__main__":
    unittest.main(verbosity=2)

"""Headless 数值校准：跑多局 90 秒模拟，统计四项指标。

用法：python -X utf8 scripts/calibrate.py [局数] [种子]
输出：四项指标与 [PLACEHOLDER] 是否进入目标区间。

Bot 行为是简化的启发式（走向箱子/能量球/圈内、攻击、满能量且附近有敌人时放大招），
不是真人操作的完美复刻。指标用于发现数量级错误，不用于精确到小数。

已知偏差：bot 会径直走向充能带中心并原地抖动充能，这是"最优路线"。
真人不会这么高效，所以"首大招时间"是下界——bot 达标意味着真人只会更慢。
每场大招次数同理是上界附近。判读时留这个余量。
"""
import math
import random
import statistics
import sys

from room import Arena
from rules.features import make_features
from config import (MATCH_SECONDS, WIDTH, HEIGHT, ZONES, ATTACK_RADIUS,
                    ENERGY_MAX, ENERGY_START, ENERGY_DROP_RATE, ENERGY_PICKUP,
                    ZONE_CHARGE_INTERVAL, ZONE_CHARGE_MAX, ROLES)
import rules.loot as loot

TICK = 0.045
TEAM_SIZE = 5  # 与 config.TEAM_CAPACITY 一致
TEAMS_COUNT = 2
CHARGE_ZONE = next(z for z in ZONES if z[5] == "charge")


def make_bots(arena, rng):
    """加入固定人数，记录 token 与一个轻量行为状态。"""
    bots = []
    for i in range(TEAM_SIZE * TEAMS_COUNT):
        token, pid = arena.join(f"模拟{i}", i % TEAM_SIZE, 0, i // TEAM_SIZE + 1)
        bots.append({"token": token, "id": pid, "seq": 0,
                     "wander": (rng.choice([-1, 0, 1]), rng.choice([-1, 0, 1]))})
    return bots


def nearest(items, x, y, pred=lambda it: True):
    best, best_d = None, 1e9
    for it in items:
        if not pred(it):
            continue
        d = math.hypot(it["x"] - x, it["y"] - y)
        if d < best_d:
            best, best_d = it, d
    return (best, best_d) if best is not None else (None, 1e9)


def decide(bot, p, arena, crates, shrink, rng, now):
    """启发式决策：躲圈 > 捡球 > 打箱子 > 充能 > 游走。返回 (dx, dy, attack, skill)。"""
    dx = dy = 0
    attack = False
    if p.hp <= 0:
        return 0, 0, False, False

    # 圈外优先往圈心跑——真人也会这么做，否则会被毒死拉高缩圈致死占比。
    if shrink.dps > 0:
        rx, ry, w, h = shrink.rect
        if not (rx <= p.x <= rx+w and ry <= p.y <= ry+h):
            dx = 1 if rx + w/2 > p.x else -1
            dy = 1 if ry + h/2 > p.y else -1

    # 能量球最优先（攒大招是核心循环）。
    if not dx and not dy:
        orb, dist = nearest(crates.items, p.x, p.y, lambda it: it["type"] == "energy")
        if orb and dist < 400:
            dx = 1 if orb["x"] > p.x + 12 else -1 if orb["x"] < p.x - 12 else 0
            dy = 1 if orb["y"] > p.y + 12 else -1 if orb["y"] < p.y - 12 else 0

    # 没武器就打箱子（武器掉落是即时战力，机器人不会故意放弃）。
    if not dx and not dy and not p.bonus_damage:
        crate, dist = nearest(crates.items, p.x, p.y, lambda it: it["type"] == "crate")
        if crate and dist < 350:
            dx = 1 if crate["x"] > p.x + 20 else -1 if crate["x"] < p.x - 20 else 0
            dy = 1 if crate["y"] > p.y + 20 else -1 if crate["y"] < p.y - 20 else 0
            attack = dist <= ATTACK_RADIUS

    # 能量没满就去中心充能带。
    if not dx and not dy and p.energy < ENERGY_MAX:
        cx = CHARGE_ZONE[0] + CHARGE_ZONE[2]/2
        cy = CHARGE_ZONE[1] + CHARGE_ZONE[3]/2
        if math.hypot(cx-p.x, cy-p.y) > 40:
            dx = 1 if cx > p.x + 15 else -1 if cx < p.x - 15 else 0
            dy = 1 if cy > p.y + 15 else -1 if cy < p.y - 15 else 0
        if p.energy > 0 and rng.random() < 0.02:  # 偶尔换方向，避免全员堆死一点
            dx, dy = bot["wander"]

    if not dx and not dy:
        if rng.random() < 0.01:
            bot["wander"] = (rng.choice([-1, 0, 1]), rng.choice([-1, 0, 1]))
        dx, dy = bot["wander"]
    # Q 只放大招且计时制：冷却一到就按，招架/蓄力/翻滚型不需要看到敌人。
    skill = False
    if p.skill_ready_at <= now:
        foes = [q for q in arena.players.values()
                if q.team != p.team and q.hp and math.hypot(q.x-p.x, q.y-p.y) < 350]
        scheme = ROLES[p.role][3]["skill"]["ultimate"].get("scheme", "")
        passive = scheme in {"reflect", "charge", "roll"}
        skill = passive or bool(foes) or bot["seq"] % 400 == 0
    return dx, dy, attack, skill


def run_round(seed, collect_events=True):
    rng = random.Random(seed)
    arena = Arena(make_features())
    crates = next(r for r in arena.features if r.key == "crates")
    shrink = next(r for r in arena.features if r.key == "shrink")

    events = []
    kill_events = []
    if collect_events:
        original = arena.event
        def spy(kind, **data):
            events.append(kind)
            # hit 事件带 hp 字段，hp==0 即命中致死；zone_kill 独立统计。
            if kind == "hit" and data.get("hp") == 0:
                kill_events.append("hit")
            elif kind == "zone_kill":
                kill_events.append("zone")
            original(kind, **data)
        arena.event = spy

    bots = make_bots(arena, rng)
    arena.set_mode("match", 0.0)
    now = 0.0
    first_ult_at = None
    hit_kills = 0
    ult_count = 0
    while now < MATCH_SECONDS:
        now += TICK
        for bot in bots:
            p = arena.players.get(bot["token"])
            if p is None:
                continue
            dx, dy, attack, skill = decide(bot, p, arena, crates, shrink, rng, now)
            bot["seq"] += 1
            arena.submit(bot["token"], bot["seq"], dx, dy, attack, now, skill=skill)
        try:
            arena.step(now, TICK)
        except Exception as exc:
            return {"error": f"{type(exc).__name__}: {exc}"}
        if first_ult_at is None and "ultimate" in events:
            first_ult_at = now
        ult_count = events.count("ultimate")

    return {
        "first_ult_at": first_ult_at,
        "ults": ult_count,
        "zone_kills": kill_events.count("zone"),
        "hit_kills": kill_events.count("hit"),
        "weapon_pickups": events.count("pickup"),
        "energy_pickups": events.count("energy_pickup"),
        "zone_score_events": events.count("zone_score"),
        "outside_peak": shrink.outside_count,
    }


def median_or_none(values):
    vals = [v for v in values if v is not None]
    return statistics.median(vals) if vals else None


def summary(rounds, seed, drop_rate):
    loot.ENERGY_DROP_RATE = drop_rate
    results = [run_round(seed + i) for i in range(rounds)]
    errors = [r for r in results if "error" in r]
    if errors:
        print(f"  [!] {len(errors)} 局异常，首例：{errors[0]['error']}")
    ok = [r for r in results if "error" not in r]
    n = len(ok)
    if not n:
        return {}
    firsts = median_or_none([r["first_ult_at"] for r in ok])
    ults = statistics.mean(r["ults"] for r in ok)
    zk = sum(r["zone_kills"] for r in ok)
    hk = sum(r["hit_kills"] for r in ok)
    zone_share = zk / (zk + hk) if zk + hk else 0
    weapons = statistics.mean(r["weapon_pickups"] for r in ok)
    return {"first_ult": firsts, "ults": ults / max(1, TEAM_SIZE*TEAMS_COUNT),
            "ults_total": ults, "zone_share": zone_share,
            "weapons": weapons, "zone_kills": zk, "hit_kills": hk,
            "energy_pickups": statistics.mean(r.get("energy_pickups", 0) for r in ok),
            "zone_scores": statistics.mean(r.get("zone_score_events", 0) for r in ok),
            "errors": len(errors)}


def check(label, value, low, high, unit=""):
    if value is None:
        print(f"  {label}: 无数据 — 判坏（大招从未触发）")
        return False
    good = low <= value <= high
    mark = "OK" if good else "超标"
    print(f"  {label}: {value:.1f}{unit}  [{low}-{high}]  {mark}")
    return good


def check_max(label, value, limit, unit=""):
    """只判上限的指标：负值代表反向改善，不能算超标。"""
    good = value <= limit
    mark = "OK" if good else "超标"
    print(f"  {label}: {value:.1f}{unit}  [≤{limit}]  {mark}")
    return good


def main():
    rounds = int(sys.argv[1]) if len(sys.argv) > 1 else 50
    seed = int(sys.argv[2]) if len(sys.argv) > 2 else 20261209
    print(f"校准：{rounds} 局 × {MATCH_SECONDS}s × {TEAM_SIZE*TEAMS_COUNT} 人，种子 {seed}")
    print(f"掉率={ENERGY_DROP_RATE}, 球价值={ENERGY_PICKUP}, 开局={ENERGY_START}, "
          f"充能={ZONE_CHARGE_INTERVAL}s/格(上限{ZONE_CHARGE_MAX})\n")

    print("实验组（当前掉率）：")
    exp = summary(rounds, seed, ENERGY_DROP_RATE)
    print("对照组（关闭能量球）：")
    ctl = summary(rounds, seed + 10000, 0.0)
    loot.ENERGY_DROP_RATE = ENERGY_DROP_RATE

    print("\n=== 指标判定 ===")
    results = []
    # bot 走最优路线直奔充能带，是下界；真人约慢 5-10s。bot 8-18s ≈ 真人 15-25s。
    results.append(check("首大招(bot下界)", exp.get("first_ult"), 8, 18, "s"))
    # 20s 保底 → 90 秒约 4 次；加速后上限 8 次（8s 下限）。
    # 浮点边界 4.0 显示 3.999 会误判，下限留 3.9。
    results.append(check("每人每场大招次数", exp.get("ults"), 3.9, 8, "次"))
    share = exp.get("zone_share", 0) * 100
    results.append(check_max("缩圈致死占比", share, 20, "%"))
    cw = ctl.get("weapons", 0)
    drop = (1 - exp.get("weapons", 0) / cw) * 100 if cw else 0
    results.append(check_max("武器拾取率下降", drop, 40, "%"))
    zs = exp.get("zone_scores", 0)
    result_zone = check_max("占点分事件/局", zs, 8, "次")
    results.append(result_zone)

    print("\n=== 原始计数 ===")
    print(f"  缩圈致死 {exp.get('zone_kills',0)} / 命中致死 {exp.get('hit_kills',0)}")
    print(f"  武器拾取：实验组 {exp.get('weapons',0):.2f}/局，对照组 {cw:.2f}/局")
    print(f"  能量球拾取：{exp.get('energy_pickups',0):.1f}/局")
    total_kills = exp.get("zone_kills", 0) + exp.get("hit_kills", 0)
    print(f"  占点得分事件：{zs:.1f}/局（对照击倒 {total_kills:.0f} 总）")
    if exp.get("errors") or ctl.get("errors"):
        print(f"  [!] 异常局：实验 {exp.get('errors',0)}，对照 {ctl.get('errors',0)}")

    print("\n=== 结论 ===")
    print("全部进入区间，数值可去掉 [PLACEHOLDER]。" if all(results)
          else "有指标超标，按失败信号方向调 config.py 后重跑。")


if __name__ == "__main__":
    main()

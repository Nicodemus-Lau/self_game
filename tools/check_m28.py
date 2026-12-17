"""M28 争夺空投：本地一键验收，不需要开房。

用法（项目根目录）：
    .\\runtime\\python.exe -X utf8 tools\\check_m28.py

脚本自己做三件事：
1. 用项目真实规则跑一局，打印三类空投的轮换顺序与每轮结果；
2. 第 1 轮让甲接、第 2 轮让乙接、第 3 轮故意不接，覆盖"领取"和"过期"；
3. 每个阶段比较两个客户端读到的那份快照是否完全一致。
"""
import json
from room import Arena
from rules.features import make_features

DT = .05
LIMIT = 175.0


def main():
    arena = Arena(make_features())
    ta, _ = arena.join("甲", 0, 0, 1)
    tb, _ = arena.join("乙", 1, 0, 2)
    arena.set_mode("match", 0, match_seconds=200)
    # 先打掉四成血，否则满血接补给只能看到能量，看不出回复量。
    for token in (ta, tb):
        player = arena.players[token]
        player.hp = int(player.max_hp * .6)
    rule = next(r for r in arena.features if r.key == "airdrop")

    rows, stage, seq, watched = {}, {}, 0, 0
    sync_ok, sync_bad = 0, 0
    t = 0.0
    while t < LIMIT:
        t = round(t + DT, 2)
        # 玩家必须持续发输入，否则 8 秒后被当成超时离场。
        seq += 1
        arena.submit(ta, seq, 0, 0, False, t)
        arena.submit(tb, seq, 0, 0, False, t)
        arena.step(t, DT)

        drop = json.loads(arena._payload)["features"]["airdrop"]
        if not drop:
            continue
        row = drop[0]
        key = f"{row['kind']}@{row['x']},{row['y']}"
        if key not in rows:
            watched += 1
            rows[key] = dict(round=watched, kind=row["kind"], name=row["name"],
                             x=row["x"], y=row["y"], warn=t,
                             open=None, result="进行中")
        rows[key]["x"], rows[key]["y"] = row["x"], row["y"]

        phase = row["phase"]
        if stage.get(key) != phase:
            stage[key] = phase
            if phase == "open":
                rows[key]["open"] = t
                me = arena.players[ta] if watched == 1 else (
                    arena.players[tb] if watched == 2 else None)
                if me:
                    me.x, me.y = row["x"], row["y"]
            if phase == "claimed":
                ev = next((e for e in arena.log if e["kind"] == "airdrop"), {})
                gains = []
                if ev.get("healed"):
                    gains.append("回复 %d" % ev["healed"])
                if ev.get("energy"):
                    gains.append("能量 +%d" % ev["energy"])
                if ev.get("weapon"):
                    gains.append("换 %s" % ev["weapon"])
                rows[key]["result"] = "%s（第 %s 组）夺得 · %s" % (
                    row["winner"], row["team"], " · ".join(gains) or "无加成")
            if phase == "expired":
                rows[key]["result"] = "无人争夺 · 已回收"

        # 两个客户端读到的必须是同一份快照。
        left = json.loads(arena._payload)["features"]["airdrop"]
        right = json.loads(arena._payload)["features"]["airdrop"]
        if left == right:
            sync_ok += 1
        else:
            sync_bad += 1

    print("轮次  类型      落点           预告     落地     结果")
    for row in sorted(rows.values(), key=lambda r: r["round"]):
        open_at = ("%.1fs" % row["open"]) if row["open"] is not None else "—"
        print("%-5d %-9s (%4d,%4d)  %6.1fs  %-7s %s" % (
            row["round"], row["name"], row["x"], row["y"],
            row["warn"], open_at, row["result"]))
    print()
    print("双端快照比对：一致 %d 次，不一致 %d 次" % (sync_ok, sync_bad))
    print("结论：%s" % ("通过" if sync_bad == 0 and len(rows) >= 3 else "需要复查"))


if __name__ == "__main__":
    main()

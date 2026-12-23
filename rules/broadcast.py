"""M47 战况播报与终局提醒。

服务端按统一时点生成公共播报：关键剩余时间、小组比分追平、终局提醒。
所有客户端读取同一份 ``features.broadcast`` 快照，重开一局由 reset 清除旧提示。
"""
from config import TEAMS

BANNER_SECONDS = 3.6
TIME_MARKS = (30, 10)


class BroadcastRule:
    """机制注册表成员：实现 reset、tick、on_finish、snapshot。"""

    key = "broadcast"

    def __init__(self):
        self.reset(0)

    def reset(self, now):
        # 新的一局从零开始，不遗留上一局的时点、追平状态与横幅。
        self.announced = set()
        self.last_lead = (0, ())
        self.serial = 0
        self.until = 0.0
        self.current = {}

    def _say(self, arena, now, kind, text):
        self.serial += 1
        self.until = now + BANNER_SECONDS
        self.current = {"id": self.serial, "kind": kind, "text": text,
                        "remaining": BANNER_SECONDS}
        arena.event("broadcast", banner=kind, text=text)

    def tick(self, arena, now):
        # 横幅到期回收；终局提醒保留到下一局开始，方便课堂投影看结果。
        if self.current:
            if now >= self.until and self.current["kind"] != "end":
                self.current = {}
            else:
                self.current["remaining"] = round(max(0.0, self.until - now), 1)

        if arena.mode != "match" or arena.finished:
            return

        candidates = []
        if arena.ends_at is not None:
            left = arena.ends_at - now
            for seconds in TIME_MARKS:
                mark = "time:%d" % seconds
                if mark not in self.announced and left <= seconds:
                    self.announced.add(mark)
                    candidates.append((0, "time", "距本轮结束还有 %d 秒" % seconds))

        scores = dict(arena.team_scores)
        if scores:
            best = max(scores.values())
            # 只有真正产生得分后才比较领先组，避免 0 分并列被当成追平起点。
            if best > 0:
                leaders = tuple(sorted(t for t, s in scores.items() if s == best))
                # 只在「新出现的并列第一」时播报，持续并列不重复刷屏。
                if len(leaders) > 1 and (best, leaders) != self.last_lead:
                    names = "、".join(TEAMS.get(t, "第 %d 组" % t) for t in leaders)
                    candidates.append((1, "tie", "比分追平 · %d 分，%s 并列第一" % (best, names)))
                self.last_lead = (best, leaders)

        if candidates:
            _, kind, text = min(candidates)
            self._say(arena, now, kind, text)

    def on_finish(self, arena, now):
        """由 Arena 在回合结束当帧调用；tick 在结束后不再执行。"""
        if "end" in self.announced:
            return
        self.announced.add("end")
        standings = sorted(arena.team_scores.items(), key=lambda kv: (-kv[1], kv[0]))
        if standings and standings[0][1] > 0:
            team, score = standings[0]
            text = "本轮结束 · {}以 {} 分领先".format(TEAMS.get(team, "第 %d 组" % team), score)
        else:
            text = "本轮结束 · 本轮没有产生小组得分"
        self._say(arena, now, "end", text)

    def snapshot(self, now=0):
        return dict(self.current)

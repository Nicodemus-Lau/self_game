"""缩圈：和平精英内核压缩到 90 秒。矩形贴地图，最终圈包住充能带。"""
from config import (WIDTH, HEIGHT, ZONE_PHASES, SHRINK_FINAL_SCALE,
                    REJOIN_DELAY, MATCH_SECONDS)

# 移动钳制范围与 room.py 保持一致；圈以此矩形为 100% 基准等比内缩。
BX, BY = 70, 54
BW, BH = WIDTH - 2*BX, HEIGHT - BY - 44
CX, CY = BX + BW/2, BY + BH/2


def rect_for(scale):
    w, h = BW * scale, BH * scale
    return [round(CX - w/2, 1), round(CY - h/2, 1), round(w, 1), round(h, 1)]


def inside(rect, x, y):
    rx, ry, w, h = rect
    return rx <= x <= rx + w and ry <= y <= ry + h


class ShrinkRule:
    key = "shrink"

    def __init__(self):
        self.reset(0)

    def reset(self, now):
        self.started = now
        self.last_tick = now
        self.scale = 1.0
        self.rect = rect_for(1.0)
        self.next = None
        self.dps = 0
        self.phase = "wait"
        self.shrink_in = None
        self.outside_count = 0
        self._compute(now)

    def _compute(self, now):
        """按回合经过时间推算当前圈、预告圈、伤害与阶段。"""
        elapsed = max(0.0, now - self.started)
        prev = 1.0
        self.scale, self.next, self.phase, self.shrink_in = 1.0, None, "wait", None
        for ph in ZONE_PHASES:
            if elapsed < ph["announce"]:
                self.scale, self.shrink_in = prev, ph["announce"] - elapsed
                break
            if elapsed < ph["start"]:
                self.scale = prev
                self.next = rect_for(ph["scale"])
                self.phase = "wait"
                self.shrink_in = ph["start"] - elapsed
                break
            if elapsed < ph["end"]:
                t = (elapsed - ph["start"]) / (ph["end"] - ph["start"])
                self.scale = prev + (ph["scale"] - prev) * t
                self.next = rect_for(ph["scale"])
                self.phase = "shrink"
                self.shrink_in = ph["end"] - elapsed
                break
            prev = ph["scale"]
        else:
            self.scale, self.phase = SHRINK_FINAL_SCALE, "final"
        self.rect = rect_for(self.scale)

        # 伤害取所有已过 start 的阶段里最大的 dps（表内递增，即最后一个）。
        self.dps = 0
        for ph in ZONE_PHASES:
            if elapsed >= ph["start"]:
                self.dps = ph["dps"]
        if self.phase == "final":
            self.dps = ZONE_PHASES[-1]["dps"]

    def clamp_into(self, x, y, margin=30):
        """复活点兜底：出生点在圈外时挪到圈内安全位置。"""
        rx, ry, w, h = self.rect
        return (max(rx+margin, min(rx+w-margin, x)),
                max(ry+margin, min(ry+h-margin, y)))

    def tick(self, arena, now):
        self._compute(now)
        dt = max(0.0, min(0.5, now - self.last_tick))
        self.last_tick = now
        if arena.mode != "match" or self.dps <= 0:
            self.outside_count = 0
            return
        outside = 0
        for p in arena.players.values():
            if not p.hp or inside(self.rect, p.x, p.y):
                p.zone_damage = 0.0
                continue
            outside += 1
            p.zone_damage += self.dps * dt
            while p.zone_damage >= 1 and p.hp > 0:
                p.zone_damage -= 1
                p.hp -= 1
                if p.hp == 0:
                    # 毒圈击倒不计分、不计入任何人的 damage_dealt。
                    p.revive_at = now + REJOIN_DELAY
                    p.halve_energy()
                    p.attack = p.dash = p.skill = False
                    p.zone_damage = 0.0
                    arena.event("zone_kill", player=p.name, elapsed=round(now-self.started, 1))
        self.outside_count = outside

    def snapshot(self):
        return {"rect": self.rect, "next": self.next, "phase": self.phase,
                "shrink_in": None if self.shrink_in is None else round(self.shrink_in, 1),
                "dps": self.dps, "outside": self.outside_count,
                "elapsed": round(max(0.0, self.last_tick-self.started), 1),
                "total": MATCH_SECONDS}

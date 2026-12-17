"""能量核心：擂台中央的争夺据点。

正式 match 中周期性在场地中央亮起金色核心，站在圈内会持续回大招能量并
获得「聚能」加速。它不造成伤害，只逼玩家离开角落、到中央抢资源。
"""
from config import WIDTH, HEIGHT

class EnergyCore:
    key = "core"

    def __init__(self):
        self.reset(0)

    def reset(self, now):
        self.active = False
        self.started = 0.0
        self.next_at = now + 16.0
        self.duration = 11.0
        self.x = WIDTH / 2
        self.y = HEIGHT / 2
        self.radius = 92

    def tick(self, arena, now, dt=0):
        if arena.finished or arena.ends_at is None:
            if self.active:
                self.active = False
            return
        remaining = arena.ends_at - now
        if not self.active:
            if now >= self.next_at:
                self.active = True
                self.started = now
                self.duration = 14.0 if remaining <= 30 else 11.0
                arena.effect("core_spawn", now, self.x, self.y, 0, 0, "能量核心", 0)
                arena.event("core_spawn", seconds=round(remaining))
            return
        age = now - self.started
        if age >= self.duration:
            self.active = False
            self.next_at = now + (18.0 if remaining <= 30 else 26.0)
            arena.effect("core_end", now, self.x, self.y, 0, 0, "能量核心", 0)
            arena.event("core_end")
            return
        # 站在圈内：每秒 +4.5 能量，并刷新 0.4 秒「聚能」加速。
        for p in arena.players.values():
            if not p.hp:
                continue
            if (p.x - self.x) ** 2 + (p.y - self.y) ** 2 <= self.radius ** 2:
                p.energy = min(100.0, p.energy + 4.5 * max(0.0, dt))
                p.grant("charged", now, .4)

    def snapshot(self, now=None):
        now = now if now is not None else 0
        if self.active:
            age = max(0, now - self.started)
            left = max(0, self.duration - age)
        else:
            left = 0
        return {"active": self.active, "t": round(left, 1),
                "next": round(max(0, self.next_at - now), 1),
                "x": round(self.x), "y": round(self.y),
                "radius": self.radius}

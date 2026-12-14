"""地形带：加速带纯机动，减速带边走边充能。"""
from config import ZONES, ZONE_CHARGE_INTERVAL, ZONE_CHARGE_MAX, ZONE_TEAM_POINT_EVERY


def inside(x, y, zone):
    zx, zy, w, h, _, _, _ = zone
    return zx <= x <= zx + w and zy <= y <= zy + h


class ZoneRule:
    key = "zones"

    def __init__(self):
        self.reset(0)

    def reset(self, now):
        self.next_charge = {}
        self.charged = {}  # token -> 本回合已从充能带获得的格数
        self.team_points = {}  # team -> 本回合占点得分
        self.team_charges = {}  # team -> 充能次数，每 2 次给 1 分

    def speed_at(self, x, y):
        """返回位置处的移速倍率，静态地形不需要 tick 更新。"""
        for zone in ZONES:
            if inside(x, y, zone):
                return zone[4]
        return 1.0

    def charge_at(self, x, y):
        for zone in ZONES:
            if inside(x, y, zone) and zone[5] == "charge":
                return True
        return False

    def tick(self, arena, now):
        # 充能只在移动中生效：站着不动不充，防止龟缩在减速带刷能量。
        # 硬直期间也不充——否则被打断还能攒大招。
        for p in arena.players.values():
            # 突刺经过充能带不充能——否则大招位移变成刷能量漏洞。
            if (not p.hp or now < p.stun_until or now < p.dash_block_until
                    or now - p.seen >= .65):
                continue
            if not (p.dx or p.dy) or not self.charge_at(p.x, p.y):
                self.next_charge.pop(p.id, None)
                continue
            # 充能带每局有上限，防止蹲中心无限刷大招。
            if self.charged.get(p.id, 0) >= ZONE_CHARGE_MAX:
                continue
            if now >= self.next_charge.get(p.id, 0):
                self.next_charge[p.id] = now + ZONE_CHARGE_INTERVAL
                self.charged[p.id] = self.charged.get(p.id, 0) + 1
                p.gain_energy(1, now)
                arena.event("charge", player=p.name)
                arena.effect("charge", now, p.x, p.y, p.role)
                # 团队钩子：充能同时给小组得分，让"去中心"从个人选择变成团队贡献。
                # 绑定在成功的充能上（而非单纯站着），守住"站着不动不充"的设计支柱。
                count = self.team_charges.get(p.team, 0) + 1
                self.team_charges[p.team] = count
                if count % ZONE_TEAM_POINT_EVERY == 0:
                    points = self.team_points.get(p.team, 0) + 1
                    self.team_points[p.team] = points
                    arena.team_scores[p.team] = arena.team_scores.get(p.team, 0) + 1
                    arena.event("zone_score", player=p.name, team=p.team, total=points)

    def snapshot(self):
        return {"zones": [{"x": z[0], "y": z[1], "w": z[2], "h": z[3],
                           "kind": z[5], "label": z[6]} for z in ZONES],
                "team_points": self.team_points}

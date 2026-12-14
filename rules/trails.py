"""阿迪·刀阵留痕：大招路径上的持续伤害区域。"""
import math
from config import WIDTH, HEIGHT, HITSTUN_SEC
from rules.combat import path_hit


class TrailRule:
    key = "trails"

    def __init__(self):
        self.reset(0)

    def reset(self, now):
        self.segments = []

    def add(self, now, sx, sy, ex, ey, cfg, owner, team):
        """记录一条刀痕：沿线段每 26px 一个判定圆，持续 life 秒。"""
        life = cfg.get("trail_life", 2.0)
        self.segments.append({"x1": sx, "y1": sy, "x2": ex, "y2": ey,
                              "owner": owner, "team": team, "until": now+life,
                              "damage": cfg.get("trail_damage", 45),
                              "interval": cfg.get("trail_tick", .5),
                              "next": {}})

    def tick(self, arena, now):
        keep = []
        for seg in self.segments:
            if now >= seg["until"]:
                continue
            keep.append(seg)
            for p in arena.players.values():
                if p.team == seg["team"] or not p.hp or now < p.shield_until:
                    continue
                if now < p.invuln_until:
                    continue
                if p.id in seg["next"] and now < seg["next"][p.id]:
                    continue
                if path_hit(seg["x1"], seg["y1"], seg["x2"], seg["y2"], p, 26) is None:
                    continue
                seg["next"][p.id] = now + seg["interval"]
                owner = next((o for o in arena.players.values() if o.id == seg["owner"]), None)
                before = p.hp
                p.hp = max(0, before - seg["damage"])
                if owner:
                    owner.damage_dealt += before - p.hp
                arena.effect("trail_hit", now, p.x, p.y-25, p.role)
                arena.event("trail_hit", player=p.name, damage=before-p.hp)
                if p.hp == 0:
                    from config import REJOIN_DELAY
                    p.revive_at = now + REJOIN_DELAY
                    p.halve_energy()
                    if owner:
                        owner.score += 1
                        arena.team_scores[owner.team] += 1
                else:
                    p.stun_until = now + HITSTUN_SEC
        self.segments = keep

    def snapshot(self):
        return [{"x1": s["x1"], "y1": s["y1"], "x2": s["x2"], "y2": s["y2"]}
                for s in self.segments]

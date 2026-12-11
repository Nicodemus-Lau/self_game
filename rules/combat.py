import math
from config import ATTACK_COOLDOWN, ATTACK_RADIUS, DAMAGE, REJOIN_DELAY
from rules.upgrades import UpgradeRule

def strike(arena, p, players, now):
    p.cooldown = now + max(0.05, ATTACK_COOLDOWN * (1 - p.upgrade_haste))
    radius = ATTACK_RADIUS + p.upgrade_reach
    nearest, distance = None, radius ** 2
    for other in players:
        if other.team == p.team or not other.hp or now < other.shield_until:
            continue
        squared = (other.x - p.x) ** 2 + (other.y - p.y) ** 2
        if squared <= distance:
            nearest, distance = other, squared
    angle = (math.atan2(nearest.y-p.y, nearest.x-p.x) if nearest is not None
             else (0 if p.facing > 0 else math.pi))
    arena.effect("attack", now, p.x, p.y-17, p.role, angle)
    if nearest is None:
        if not any(rule.on_attack(arena, p, now) for rule in arena.features):
            arena.event("miss", player=p.name, range=radius)
        return
    raw = DAMAGE + p.bonus_damage + p.upgrade_damage
    dealt = max(UpgradeRule.MIN_HIT_DAMAGE, raw - nearest.upgrade_armor)
    nearest.hp = max(0, nearest.hp - dealt)
    arena.effect("hit", now, nearest.x, nearest.y-25, p.role)
    if nearest.hp == 0:
        nearest.revive_at = now + REJOIN_DELAY
        p.score += 1
        arena.team_scores[p.team] += 1
        for rule in arena.features:
            hook = getattr(rule, "on_kill", None)
            if hook:
                hook(arena, p, nearest, now)
    arena.event("hit", player=p.name, target=nearest.name, distance=round(math.sqrt(distance),1),
               hp=nearest.hp, score=p.score)


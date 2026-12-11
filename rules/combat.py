"""普攻与统一伤害结算。同组免伤、护盾、击倒钩子只有这一处实现。"""
import math
from config import DAMAGE, REJOIN_DELAY
from rules.weapons import WEAPONS


def apply_damage(arena, attacker, target, raw, now, kind="melee", distance=0):
    """普攻、技能、投射物、溅射共用的唯一伤害入口。返回实际扣血量。"""
    if target.team == attacker.team or not target.hp:
        return 0
    if now < target.invuln_until or now < target.shield_until:
        return 0
    dealt = target.take_damage(raw, now)
    target.hp = max(0, target.hp - dealt)
    if kind == "melee" and hasattr(attacker, "combo_target"):
        attacker.combo_count = attacker.combo_count + 1 \
            if attacker.combo_target == target.id else 1
        attacker.combo_target = target.id
    arena.effect("hit", now, target.x, target.y - 25, attacker.role)
    if target.hp == 0:
        target.revive_at = now + REJOIN_DELAY
        if hasattr(attacker, "score"):
            attacker.score += 1
            arena.team_scores[attacker.team] = arena.team_scores.get(attacker.team, 0) + 1
            heal = attacker.kill_heal  # 回春
            if heal:
                attacker.hp = min(attacker.max_hp, attacker.hp + heal)
            if getattr(attacker, "up", {}).get("swift"):
                attacker.swift_until = now + 2.0  # 连捷
        for rule in arena.features:
            hook = getattr(rule, "on_kill", None)
            if hook:
                hook(arena, attacker, target, now)
    arena.event("hit", player=attacker.name, target=target.name, hit_kind=kind,
                distance=round(distance, 1), damage=dealt, hp=target.hp,
                score=getattr(attacker, "score", 0))
    return dealt


def strike(arena, p, players, now):
    if now < p.stun_until:
        return
    p.cooldown = now + p.attack_cooldown()
    spec = WEAPONS.get(p.weapon) if p.weapon else None
    if spec and spec["kind"] == "ranged":
        if p.ammo > 0:
            p.ammo -= 1
            rule = next((item for item in arena.features
                         if getattr(item, "key", None) == "weapons"), None)
            if rule is not None:
                rule.spawn(p, now, p.weapon)
                arena.effect("bolt", now, p.x + p.facing * 18, p.y - 18, p.role,
                             0 if p.facing > 0 else math.pi)
                arena.event("shoot", player=p.name, weapon=spec["name"], ammo=p.ammo)
                return
        else:
            arena.event("empty", player=p.name, weapon=spec["name"])

    radius = p.attack_radius()
    nearest, distance = None, radius ** 2
    for other in players:
        if other.team == p.team or not other.hp:
            continue
        if now < other.shield_until or now < other.invuln_until:
            continue
        squared = (other.x - p.x) ** 2 + (other.y - p.y) ** 2
        if squared <= distance:
            nearest, distance = other, squared
    angle = (math.atan2(nearest.y - p.y, nearest.x - p.x) if nearest is not None
             else (0 if p.facing > 0 else math.pi))
    arena.effect("attack", now, p.x, p.y - 17, p.role, angle)
    if nearest is None:
        handled = False
        for rule in arena.features:
            hook = getattr(rule, "on_attack", None)
            if hook and hook(arena, p, now):
                handled = True
                break
        if not handled:
            arena.event("miss", player=p.name, range=radius)
        return
    raw = p.attack_damage(target=nearest, now=now, moving=bool(p.dx or p.dy))
    apply_damage(arena, p, nearest, raw, now, "melee", math.sqrt(distance))

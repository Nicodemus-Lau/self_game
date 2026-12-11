"""普攻与统一伤害结算。同组免伤、护盾、击破、被动触发只有这一处实现。"""
import math
import random
from config import DAMAGE, REJOIN_DELAY
from rules.weapons import WEAPONS


def _thorns(arena, attacker, target, dealt, now):
    """火面「反震」：把 8% 伤害弹回攻击者，直接扣血，不再走一遍抗性。"""
    if not target.has_passive("thorns") or not hasattr(attacker, "hp"):
        return
    back = max(1, int(round(dealt * .08)))
    attacker.hp = max(0, attacker.hp - back)
    arena.effect("thorns", now, attacker.x, attacker.y - 22, target.role)
    arena.event("thorns", player=target.name, target=attacker.name, damage=back)
    if attacker.hp == 0 and not attacker.revive_at:
        attacker.revive_at = now + REJOIN_DELAY
        arena.event("hit", player=target.name, target=attacker.name, hit_kind="thorns",
                    distance=0, damage=back, hp=0,
                    score=getattr(target, "score", 0), label="反震")


def apply_damage(arena, attacker, target, raw, now, kind="melee", distance=0, label="",
                 armor_pierce=False):
    """普攻、技能、投射物、溅射共用的唯一伤害入口。返回实际扣血量。

    label 是技能名（普通攻击为空）。技能命中会额外发一个带名字的命中特效，
    让前端画出「独立动画伤害」飘字，而不是千篇一律的 -N。
    armor_pierce 给战斧「破甲」使用：跳过目标的全部减伤。
    """
    if target.team == attacker.team or not target.hp:
        return 0
    if now < target.invuln_until or now < target.shield_until:
        return 0
    dealt = target.take_damage(raw, now, pierce=armor_pierce, kind=kind)
    target.hp = max(0, target.hp - dealt)
    # 终极技能能量：打人 0.55 / 点伤害，挨打 0.35 / 点，击倒额外 +12。
    if hasattr(attacker, "energy"):
        attacker.energy = min(100.0, attacker.energy + dealt * .55)
    if hasattr(target, "energy"):
        target.energy = min(100.0, target.energy + dealt * .35)
    if kind == "melee" and hasattr(attacker, "on_melee_hit"):
        attacker.on_melee_hit(arena, target, now, dealt)
    if getattr(attacker, "crit_pending", False):
        attacker.crit_pending = False
        arena.effect("crit", now, target.x, target.y - 25, attacker.role)
        arena.event("crit", player=attacker.name, target=target.name, damage=dealt)
    target.on_damaged(arena, now, attacker, dealt, kind)
    _thorns(arena, attacker, target, dealt, now)
    arena.effect("hit", now, target.x, target.y - 25, attacker.role)
    if label:
        arena.effect("skill_hit", now, target.x, target.y - 25, attacker.role,
                     0, label, dealt)
    if target.hp == 0:
        target.revive_at = now + REJOIN_DELAY
        if hasattr(attacker, "energy"):
            attacker.energy = min(100.0, attacker.energy + 12)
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
                score=getattr(attacker, "score", 0), label=label)
    if label:
        arena.event("skill_hit", player=attacker.name, target=target.name,
                    name=label, damage=dealt)
    return dealt


def nearest_enemy(shooter, players, reach, now):
    """远程锁敌：选射程内最近的非同组存活目标；返回 (目标, 角度, 距离)。"""
    best, best_d2 = None, reach ** 2
    for other in players:
        if other.team == shooter.team or not other.hp:
            continue
        if now < other.shield_until or now < other.invuln_until:
            continue
        d2 = (other.x - shooter.x) ** 2 + (other.y - (shooter.y - 18)) ** 2
        if d2 <= best_d2:
            best, best_d2 = other, d2
    if best is None:
        return None, (0.0 if shooter.facing > 0 else math.pi), reach
    angle = math.atan2(best.y - (shooter.y - 18), best.x - shooter.x)
    return best, angle, math.sqrt(best_d2)


def strike(arena, p, players, now):
    if now < p.stun_until:
        return
    p.cooldown = now + p.attack_cooldown(now)
    spec = p.weapon_spec()
    passive = p.weapon_passive()
    extra = p.weapon_extra()
    if spec and spec["kind"] == "ranged" and p.ammo > 0:
        if p.spends_ammo():
            p.ammo -= 1
        else:
            arena.event("recover", player=p.name, weapon=spec["name"], ammo=p.ammo)
        rule = next((item for item in arena.features
                     if getattr(item, "key", None) == "weapons"), None)
        if rule is not None:
            reach = p.attack_range()
            target, angle, dist = nearest_enemy(p, players, reach, now)
            count, spread = p.shot_count(), p.shot_spread()
            moving = bool(p.dx or p.dy)
            for i in range(count):
                offset = (i - (count - 1) / 2) * spread
                rule.spawn(p, now, p.weapon, angle=angle + offset,
                           target=target.id if target is not None else None,
                           moving=moving)
            arena.effect("bolt", now, p.x + p.facing * 18, p.y - 18, p.role, angle,
                         0, p.weapon)
            arena.event("shoot", player=p.name, weapon=spec["name"], ammo=p.ammo,
                        locked=target.name if target is not None else "",
                        shots=count, passive=passive.get("name", ""))
            if extra.get("key") == "haste":
                p.grant("shuriken_h", now, extra["dur"], stack=True, cap=extra["cap"])
                p.buff_float(arena, now, "shuriken_h")
            return
    if spec and spec["kind"] == "ranged" and p.ammo <= 0:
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
    arena.effect("attack", now, p.x, p.y - 17, p.role, angle, p.weapon or "")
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
    dealt = apply_damage(arena, p, nearest, raw, now, "melee", math.sqrt(distance),
                         armor_pierce=bool(passive.get("pierce")))
    if dealt and passive.get("slow"):
        # 重锤「碎骨」：命中减速，由同一处伤害结算后挂状态。
        nearest.slow_ratio = max(nearest.slow_ratio, passive["slow"])
        nearest.slow_until = max(nearest.slow_until, now + passive.get("dur", 1.0))
        arena.event("bonebreak", player=p.name, target=nearest.name,
                    slow=round(passive["slow"] * 100))
    if dealt and extra.get("key") == "double" and nearest.hp \
            and random.random() < extra["chance"]:
        # 匕首「连刺」：追加一段 50% 伤害，同一帧结算，不额外触发连击计数。
        apply_damage(arena, p, nearest, max(1, int(round(raw * extra["ratio"]))), now,
                     "melee", math.sqrt(distance))
        arena.event("double", player=p.name, target=nearest.name)

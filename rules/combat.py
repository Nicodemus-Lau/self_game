"""普攻与统一伤害结算。同组免伤、护盾、击破、被动触发只有这一处实现。"""
import math
import random
from config import DAMAGE, REJOIN_DELAY, WIDTH
from rules.weapons import WEAPONS
from rules.flow import favored, flow_for


def _thorns(arena, attacker, target, dealt, now):
    """火面「反震」：把 8% 伤害弹回攻击者，直接扣血，不再走一遍抗性。"""
    if not target.has_passive("thorns") or not hasattr(attacker, "hp"):
        return
    back = max(1, int(round(dealt * .08)))
    attacker.hp = max(0, attacker.hp - back)
    arena.effect("thorns", now, attacker.x, attacker.y - 22, target.role,
                 pid=getattr(attacker, "id", 0))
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
    # 角色流派：普攻/武器/技能都吃「流派」层数；适配武器额外 +10%。
    flow_stacks = 0
    if getattr(arena, "flow", False) and kind in ("melee", "ranged", "skill", "splash") \
            and hasattr(attacker, "buff_stacks"):
        flow_stacks = attacker.buff_stacks("flow", now)
        spec = attacker.weapon_spec() if hasattr(attacker, "weapon_spec") else None
        is_favored = bool(spec and favored(getattr(attacker, "role", -1),
                                           getattr(attacker, "weapon", "")))
        if flow_stacks or is_favored:
            bonus = .035 * flow_stacks + (.10 if is_favored else 0)
            raw = max(1, int(round(raw * (1 + bonus))))
    dealt = target.take_damage(raw, now, pierce=armor_pierce, kind=kind)
    target.hp = max(0, target.hp - dealt)
    # 终极技能能量：打人 0.55 / 点伤害，挨打 0.35 / 点，击倒额外 +12。
    if hasattr(attacker, "energy"):
        attacker.energy = min(100.0, attacker.energy + dealt * .55)
    if hasattr(target, "energy"):
        target.energy = min(100.0, target.energy + dealt * .35)
    # 连击：命中就叠，2.4 秒不命中就断；3/6/9 层给一点大招能量与金色连击提示。
    if dealt and hasattr(attacker, "grant") and kind in ("melee", "skill", "splash"):
        before = attacker.buff_stacks("combo", now)
        attacker.grant("combo", now, 2.4, stack=True, cap=9)
        after = attacker.buff_stacks("combo", now)
        if after in (3, 6, 9) and after > before:
            attacker.energy = min(100.0, attacker.energy + 2)
            arena.effect("combo", now, attacker.x, attacker.y - 32, attacker.role,
                         0, str(after), after, pid=attacker.id)
            arena.event("combo", player=attacker.name, count=after)
    # 流派：命中叠层，3/5 层自动触发该角色的核心被动并画角色色流派环。
    if dealt and getattr(arena, "flow", False) and hasattr(attacker, "grant") \
            and kind in ("melee", "ranged", "skill", "splash"):
        before = flow_stacks
        attacker.grant("flow", now, 3.0, stack=True, cap=5)
        after = attacker.buff_stacks("flow", now)
        if after in (3, 5) and after > before:
            info = flow_for(getattr(attacker, "role", 0))
            attacker.grant(info["key"], now, 2.5)
            attacker.energy = min(100.0, attacker.energy + 2)
            arena.effect("flow", now, attacker.x, attacker.y - 30, attacker.role,
                         0, info["name"], after, pid=attacker.id)
            arena.event("flow", player=attacker.name, name=info["name"],
                        stacks=after, passive=info["key"])
    if kind == "melee" and hasattr(attacker, "on_melee_hit"):
        attacker.on_melee_hit(arena, target, now, dealt)
    if getattr(attacker, "crit_pending", False):
        attacker.crit_pending = False
        arena.effect("crit", now, target.x, target.y - 25, attacker.role, pid=target.id)
        arena.event("crit", player=attacker.name, target=target.name, damage=dealt)
    target.on_damaged(arena, now, attacker, dealt, kind)
    _thorns(arena, attacker, target, dealt, now)
    arena.effect("hit", now, target.x, target.y - 25, attacker.role, pid=target.id)
    if label:
        arena.effect("skill_hit", now, target.x, target.y - 25, attacker.role,
                     0, label, dealt, pid=target.id)
    if target.hp == 0:
        target.revive_at = now + REJOIN_DELAY
        victim_streak = target.buff_stacks("streak", now)
        target.buffs.pop("streak", None)
        target.buffs.pop("combo", None)
        if hasattr(attacker, "grant"):
            attacker.grant("streak", now, 9999, stack=True, cap=9)
            streak = attacker.buff_stacks("streak", now)
            arena.effect("streak", now, attacker.x, attacker.y - 34, attacker.role,
                         0, str(streak), streak, pid=attacker.id)
            arena.event("streak", player=attacker.name, count=streak)
            if victim_streak >= 3:
                attacker.energy = min(100.0, attacker.energy + 10)
                arena.effect("bounty", now, target.x, target.y - 38, target.role,
                             0, "赏金", 10, pid=attacker.id)
                arena.event("bounty", player=attacker.name, target=target.name,
                            streak=victim_streak)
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


def _spend_melee_use(arena, p, now, spec):
    """近战耐久：每一挥消耗 1 次，第 3 次挥完当场碎裂、退回空手。"""
    if not spec or spec["kind"] != "melee" or p.ammo <= 0:
        return
    p.ammo -= 1
    if p.ammo > 0:
        return
    arena.effect("break", now, p.x, p.y - 24, p.role, 0, spec["name"], pid=p.id)
    arena.event("broken", player=p.name, weapon=spec["name"], max_uses=spec.get("ammo", 0))
    p.weapon, p.ammo = "", 0


def _facing_angle(p):
    return math.atan2(p.dy, p.dx) if (p.dx or p.dy) else (0.0 if p.facing > 0 else math.pi)


def _aim_angle(p):
    return float(getattr(p, "aim_angle", _facing_angle(p)))


def _set_aim(p, angle):
    p.aim_angle = float(angle)
    p.facing = 1 if math.cos(angle) >= 0 else -1


def _in_role_shape(actor, target, radius, spec, now):
    """空手普攻的形状判定：single 取最近，cone 看 8 向朝向夹角，circle 不分方向。"""
    if target.team == actor.team or not target.hp:
        return None
    if now < target.shield_until or now < target.invuln_until:
        return None
    dx, dy = target.x - actor.x, target.y - actor.y
    dist = math.hypot(dx, dy)
    if dist > radius + 12:
        return None
    if spec["shape"] == "cone":
        delta = (math.atan2(dy, dx) - _aim_angle(actor) + math.pi) % (2 * math.pi) - math.pi
        if abs(delta) > math.radians(spec.get("angle", 90)) / 2:
            return None
    return dist


def _role_hits(actor, players, now):
    """返回 (spec, radius, primary, extras)；extras 已按范围表限制人数。"""
    spec = actor.role_attack()
    radius = int(round(actor.attack_radius() * spec.get("reach", 1.0)))
    near = []
    for other in players:
        dist = _in_role_shape(actor, other, radius, spec, now)
        if dist is not None:
            near.append((dist, other))
    near.sort(key=lambda pair: pair[0])
    if not near:
        return spec, radius, None, []
    primary = near[0][1]
    if spec["shape"] == "single":
        # 直拳/刺拳：主目标之外只吃主目标周围的余波。
        extras = []
        for other in players:
            if other is primary or other.team == actor.team or not other.hp:
                continue
            if now < other.shield_until or now < other.invuln_until:
                continue
            if math.hypot(other.x - primary.x, other.y - primary.y) <= spec.get("splash", 0):
                extras.append((0, other))
        extras = extras[:max(0, spec.get("max", 1) - 1)]
        return spec, radius, primary, extras
    extras = [(dist, other) for dist, other in near[1:max(1, spec.get("max", 1))]]
    return spec, radius, primary, extras


def _role_knock(actor, targets, distance):
    for target in targets:
        dx, dy = target.x - actor.x, target.y - actor.y
        size = max(1.0, math.hypot(dx, dy))
        target.x = max(70, min(1560, target.x + dx * distance / size))
        target.y = max(54, min(762, target.y + dy * distance / size))


def _face_nearest(actor, players, radius, now):
    """出拳/挥武器前自动锁定 8 向：范围内最近目标优先，没有目标就朝输入方向。"""
    best, best_d2 = None, radius ** 2
    for other in players:
        if other.team == actor.team or not other.hp:
            continue
        if now < other.shield_until or now < other.invuln_until:
            continue
        dx = other.x - actor.x
        d2 = dx * dx + (other.y - actor.y) ** 2
        if d2 <= best_d2:
            best, best_d2 = other, d2
    if best is not None:
        _set_aim(actor, math.atan2(best.y - actor.y, best.x - actor.x))
    elif actor.dx or actor.dy:
        _set_aim(actor, math.atan2(actor.dy, actor.dx))
    else:
        lx, ly = getattr(actor, "last_direction", (actor.facing, 0))
        if lx or ly:
            _set_aim(actor, math.atan2(ly, lx))
        else:
            _set_aim(actor, 0.0 if actor.facing > 0 else math.pi)
    return best


def _arc_targets(actor, players, radius, arc_degrees, now):
    """近战武器判定：8 向扇形内按距离排序，背后目标不命中。"""
    aim = _aim_angle(actor)
    half = math.radians(arc_degrees) / 2
    found = []
    for other in players:
        if other.team == actor.team or not other.hp:
            continue
        if now < other.shield_until or now < other.invuln_until:
            continue
        dx, dy = other.x - actor.x, other.y - actor.y
        dist = math.hypot(dx, dy)
        if dist > radius + 12:
            continue
        delta = (math.atan2(dy, dx) - aim + math.pi) % (2 * math.pi) - math.pi
        if abs(delta) > half:
            continue
        found.append((dist, other))
    found.sort(key=lambda pair: pair[0])
    return found


def _next_attack_step(player, now):
    """三连段：1.15 秒内连续出拳依次用 0/1/2 三套动作，停顿后回到第一段。"""
    if now - player.last_attack_at > 1.15:
        player.attack_step = 0
    step = player.attack_step
    player.attack_step = (step + 1) % 3
    player.last_attack_at = now
    return step


def strike(arena, p, players, now):
    if now < p.stun_until:
        return
    spec = p.weapon_spec()
    # 近战耐久已归零（旧状态或异常调用）：直接碎掉，按空手出拳。
    # 远程 0 弹药仍留在手里，下面会发「没有弹药」事件并改打近战。
    if spec and spec["kind"] == "melee" and p.ammo <= 0:
        arena.effect("break", now, p.x, p.y - 24, p.role, 0, spec["name"], pid=p.id)
        arena.event("broken", player=p.name, weapon=spec["name"],
                    max_uses=spec.get("ammo", 0))
        spec, p.weapon, p.ammo = None, "", 0
    p.cooldown = now + p.attack_cooldown(now)
    passive = p.weapon_passive()
    extra = p.weapon_extra()
    if spec and spec["kind"] == "ranged":
        if p.ammo > 0:
            moving = bool(p.dx or p.dy)
            # 先按“还有弹药”算出这一发伤害与射程，再扣弹药：
            # 最后一发不会掉回 34 点空手伤害，也不会把射程缩回近战半径。
            reach = p.attack_range()
            shot_damage = p.attack_damage(kind="ranged", moving=moving)
            if p.spends_ammo():
                p.ammo -= 1
            else:
                arena.event("recover", player=p.name, weapon=spec["name"], ammo=p.ammo)
            rule = next((item for item in arena.features
                         if getattr(item, "key", None) == "weapons"), None)
            if rule is not None:
                target, angle, dist = nearest_enemy(p, players, reach, now)
                count, spread = p.shot_count(), p.shot_spread()
                if target is not None:
                    _set_aim(p, angle)
                elif p.dx or p.dy:
                    angle = math.atan2(p.dy, p.dx)
                    _set_aim(p, angle)
                else:
                    _set_aim(p, angle)
                for i in range(count):
                    offset = (i - (count - 1) / 2) * spread
                    rule.spawn(p, now, p.weapon, angle=angle + offset,
                               target=target.id if target is not None else None,
                               moving=moving, damage=shot_damage)
                arena.effect("bolt", now, p.x + math.cos(angle) * 18,
                              p.y - 18 + math.sin(angle) * 8, p.role, angle,
                             0, p.weapon, pid=p.id)
                arena.event("shoot", player=p.name, weapon=spec["name"], ammo=p.ammo,
                            locked=target.name if target is not None else "",
                            shots=count, passive=passive.get("name", ""))
            if p.ammo <= 0:
                # 最后一发射完：远程武器也直接消失，回到空手；标枪留下「重投」余势。
                arena.effect("empty", now, p.x, p.y - 26, p.role, 0, spec["name"],
                             pid=p.id)
                arena.event("depleted", player=p.name, weapon=spec["name"])
                if extra.get("key") == "last_throw":
                    p.grant("last_throw", now, extra.get("duration", 3.0))
                    p.buff_float(arena, now, "last_throw")
                p.weapon, p.ammo = "", 0
            if extra.get("key") == "haste":
                p.grant("shuriken_h", now, extra["dur"], stack=True, cap=extra["cap"])
                p.buff_float(arena, now, "shuriken_h")
            return
        arena.event("empty", player=p.name, weapon=spec["name"])

    # 有近战武器：正前方扇形判定，主目标满伤，重武器可以再扫到 1 人。
    # 空手 / 远程弹尽：改用角色专属普攻，带扇形或环形范围伤害。
    weapon_armed = bool(spec and spec["kind"] == "melee" and p.ammo > 0)
    if weapon_armed:
        radius = p.attack_radius()
        _face_nearest(p, players, radius, now)
        # 武器前冲：枪/匕突进最明显，棍几乎原地，重锤小步压上，手感更像“挥出去”。
        lunge = spec.get("lunge", 0)
        if lunge:
            aim = _aim_angle(p)
            p.x = max(70, min(WIDTH - 70, p.x + math.cos(aim) * lunge))
            p.y = max(54, min(742 - 44, p.y + math.sin(aim) * lunge))
        found = _arc_targets(p, players, radius, spec.get("arc", 100), now)
        primary = found[0][1] if found else None
        distance = found[0][0] if found else radius
        extras = found[1:max(1, spec.get("hits", 1))]
        role_spec = None
        angle = _aim_angle(p)
        label = p.weapon or ""
    else:
        role_spec = p.role_attack()
        scope = int(round(p.attack_radius() * role_spec.get("reach", 1.0)))
        _face_nearest(p, players, scope, now)
        role_spec, radius, primary, extras = _role_hits(p, players, now)
        angle = _aim_angle(p)
        label = "role:%d" % p.role
        distance = (math.hypot(primary.x - p.x, primary.y - p.y)
                    if primary is not None else radius)
    step = _next_attack_step(p, now)
    arena.effect("attack", now, p.x, p.y - 17, p.role, angle, label, step, pid=p.id)
    if primary is None:
        handled = False
        for rule in arena.features:
            hook = getattr(rule, "on_attack", None)
            if hook and hook(arena, p, now):
                handled = True
                break
        if not handled:
            arena.event("miss", player=p.name, range=radius)
        _spend_melee_use(arena, p, now, spec)
        return
    raw = p.attack_damage(target=primary, now=now, moving=bool(p.dx or p.dy))
    dealt = apply_damage(arena, p, primary, raw, now, "melee", math.sqrt(distance),
                         armor_pierce=bool(passive.get("pierce")))
    if weapon_armed:
        # 重武器的第二目标只吃 65% 伤害，不触发武器主被动，避免一把武器结算两次。
        for extra_dist, other in extras:
            apply_damage(arena, p, other, max(4, int(round(raw * .65))), now,
                         "splash", extra_dist)
        if dealt and passive.get("slow"):
            # 重锤「碎骨」：命中减速，由同一处伤害结算后挂状态。
            primary.slow_ratio = max(primary.slow_ratio, passive["slow"])
            primary.slow_until = max(primary.slow_until, now + passive.get("dur", 1.0))
            arena.event("bonebreak", player=p.name, target=primary.name,
                        slow=round(passive["slow"] * 100))
        if dealt and extra.get("key") == "double" and primary.hp \
                and random.random() < extra["chance"]:
            # 匕首「连刺」：追加一段 50% 伤害，同一帧结算，不额外触发连击计数。
            apply_damage(arena, p, primary, max(1, int(round(raw * extra["ratio"]))), now,
                         "melee", math.sqrt(distance))
            arena.event("double", player=p.name, target=primary.name)
        _spend_melee_use(arena, p, now, spec)
        return

    # 角色范围普攻：主目标满伤，其余目标吃 range 表里的比例伤害。
    hit_targets = [primary]
    for extra_dist, other in extras:
        secondary = max(4, int(round(raw * role_spec.get("ratio", .65))))
        if apply_damage(arena, p, other, secondary, now, "splash", extra_dist):
            hit_targets.append(other)
    if role_spec.get("knock"):
        _role_knock(p, [target for target in hit_targets if target.hp],
                    role_spec["knock"])
    _spend_melee_use(arena, p, now, spec)

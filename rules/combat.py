import math
from config import (ATTACK_COOLDOWN, ATTACK_RADIUS, DAMAGE, REJOIN_DELAY, ROLES,
                    KNOCKBACK, HITSTUN_SEC, WIDTH, HEIGHT, ZONES)
from rules import hero_abilities

# 击退边界与 room.py 的移动钳制保持一致，避免把角色推出场地。
def knockback(target, source, multiplier=1.0, toward=None):
    if toward is not None:
        dx, dy = toward[0] - target.x, toward[1] - target.y
    else:
        dx, dy = target.x - source.x, target.y - source.y
    norm = math.hypot(dx, dy)
    if not norm:
        dx, dy, norm = (1, 0), 1
    push = KNOCKBACK * multiplier
    target.x = max(70, min(WIDTH - 70, target.x + dx / norm * push))
    target.y = max(54, min(HEIGHT - 44, target.y + dy / norm * push))


def nearest_charge_center(x, y):
    """冲撞·甩：把对手推向最近的充能带中心。"""
    centers = [(z[0]+z[2]/2, z[1]+z[3]/2) for z in ZONES if z[5] == "charge"]
    if not centers:
        return None
    return min(centers, key=lambda c: (x-c[0])**2 + (y-c[1])**2)


def active_skill(p):
    """技能配置；大招激活时用 ultimate 覆盖同名字段。"""
    skill = ROLES[p.role][3]["skill"]
    if p.ult_active and "ultimate" in skill:
        merged = dict(skill)
        merged.update(skill["ultimate"])
        return merged
    return skill


def effective(p, now):
    """角色先天武器档位 + 技能激活期修正。返回 (半径, 伤害, 冷却, 移速倍率, 击退倍率)。"""
    weapon = ROLES[p.role][3]["weapon"]
    radius = ATTACK_RADIUS + weapon["radius"]
    damage = DAMAGE + weapon["damage"]
    cooldown = ATTACK_COOLDOWN + weapon["cooldown"]
    speed = weapon["speed"]
    push = weapon["knockback"]
    if now < p.skill_until:
        skill = active_skill(p)
        kind = skill.get("kind")
        if kind == "reach":
            radius += skill["value"]
        elif kind == "rapid":
            cooldown = skill["value"]
            damage += skill["penalty"]
        elif kind == "burst":
            damage += skill["value"]
            speed *= skill.get("speed", 1)
            push *= skill.get("knockback", 1)
    add, ability_speed, ability_cd = hero_abilities.mods(p, now)
    damage += add
    speed *= ability_speed
    cooldown *= ability_cd
    return radius, damage, cooldown, speed, push


def guard_active(p, now):
    """梁小岚的金钟罩：与闪避无敌帧分开，避免两个来源互相残留。"""
    return (now < p.skill_until and ROLES[p.role][3]["skill"].get("kind") == "guard")


def reflect_active(p, now):
    """招架反弹：任何 scheme=reflect 的英雄在大招期内都生效，不绑定角色编号。"""
    if not p.ult_active or now >= p.skill_until:
        return False
    return ROLES[p.role][3]["skill"]["ultimate"].get("scheme") == "reflect"


def path_hit(ax, ay, bx, by, target, reach):
    """线段-圆判定：返回目标在线段上的投影参数 t，未命中返回 None。"""
    dx, dy = bx - ax, by - ay
    length_sq = dx*dx + dy*dy
    if length_sq < 1e-9:
        return 0.0 if math.hypot(target.x-ax, target.y-ay) <= reach else None
    t = max(0.0, min(1.0, ((target.x-ax)*dx + (target.y-ay)*dy) / length_sq))
    px, py = ax + t*dx, ay + t*dy
    return t if math.hypot(target.x-px, target.y-py) <= reach else None


def ultimate_dash(arena, p, players, now, cfg):
    """大招位移与路径命中：瞬时状态变化，客户端插值演出，不引入投射物实体。"""
    dist = cfg.get("dash_dist")
    if not dist:
        return
    reach = cfg.get("dash_reach", 30)
    mode = cfg.get("dash_mode", "through")
    dx, dy = p.dx, p.dy
    if not (dx or dy):
        dx, dy = p.last_direction
    magnitude = math.hypot(dx, dy) or 1
    ux, uy = dx / magnitude, dy / magnitude
    sx, sy = p.x, p.y
    ex = max(70, min(WIDTH - 70, sx + ux * dist))
    ey = max(54, min(HEIGHT - 44, sy + uy * dist))

    hits = []
    def_pierce = bool(cfg.get("pierce_def"))
    for other in players:
        if other.team == p.team or not other.hp or now < other.shield_until:
            continue
        if now < other.clone_until:
            arena.effect("clone_miss", now, other.x, other.y - 20, other.role)
            arena.event("clone_miss", player=other.name)
            continue
        if now < other.invuln_until and not def_pierce:
            continue
        if guard_active(other, now) and not reflect_active(other, now) and not def_pierce:
            other.guard_armed = True
            arena.event("guard", player=other.name, attacker=p.name)
            continue
        t = path_hit(sx, sy, ex, ey, other, reach)
        if t is not None:
            hits.append((t, other))
    hits.sort(key=lambda item: item[0])

    if mode == "stop" and hits:
        # 铁山靠：撞到第一个人停下，只结算第一个。
        t = hits[0][0]
        step = max(0, t * dist - reach)
        ex = max(70, min(WIDTH - 70, sx + ux * step))
        ey = max(54, min(HEIGHT - 44, sy + uy * step))
        hits = hits[:1]

    p.x, p.y = ex, ey
    # 突刺瞬间不充能：给一个短窗口让 ZoneRule 跳过，防止穿过充能带刷能量。
    p.dash_block_until = now + HITSTUN_SEC
    arena.effect("ult_dash", now, sx, sy, p.role, math.atan2(uy, ux),
                 {"tx": round(ex), "ty": round(ey), "mode": mode})

    _, damage, _, _, push = effective(p, now)
    dealt = damage + p.bonus_damage
    if p.guard_armed and ROLES[p.role][3]["skill"].get("kind") == "guard":
        dealt += ROLES[p.role][3]["skill"]["value"]
        p.guard_armed = False
        arena.event("counter", player=p.name, targets=len(hits))
    for _, target in hits:
        apply_hit(arena, p, target, dealt, now, cfg, push, reach ** 2)


def apply_hit(arena, p, target, dealt, now, skill, push, distance):
    """对单个目标结算伤害、击退与硬直。返回是否击倒。"""
    if target is not p and now < target.clone_until and not skill.get("pierce_def"):
        arena.effect("clone_miss", now, target.x, target.y - 20, target.role)
        arena.event("clone_miss", player=target.name)
        return False
    # 招架反弹优先：被反伤者不结算对目标的伤害；破防原语仍可穿透。
    if reflect_active(target, now) and not skill.get("pierce_def"):
        from rules.ultimates import reflect_damage
        cfg = ROLES[target.role][3]["skill"]["ultimate"]
        return reflect_damage(arena, p, target, now, cfg)
    dealt = hero_abilities.on_hit(arena, p, target, dealt, now, skill)
    # 标记增伤：任何来源打中带标记目标都 +50%。
    if now < target.marked_until:
        dealt = round(dealt * 1.5)
    dealt = round(dealt)
    before_hp = target.hp
    target.hp = max(0, before_hp - dealt)
    p.damage_dealt += before_hp - target.hp
    arena.effect("hit", now, target.x, target.y-25, p.role)
    if target.hp == 0:
        target.revive_at = now + REJOIN_DELAY
        target.halve_energy()
        p.score += 1
        arena.team_scores[p.team] += 1
        arena.event("hit", player=p.name, target=target.name, distance=round(math.sqrt(distance),1),
                    hp=target.hp, score=p.score)
        return True
    # 存活目标才吃击退与硬直：死亡瞬间推开没有意义，复活会重置位置。
    toward = nearest_charge_center(target.x, target.y) if skill.get("push_zone") else None
    if hero_abilities.passive(p).get("kind") == "pull" and not skill.get("no_procs"):
        knockback(target, p, -abs(push) * hero_abilities.passive(p).get("pull", 1.0), toward=toward)
    else:
        knockback(target, p, push, toward=toward)
    stun = HITSTUN_SEC * (2 if skill.get("lock") else 1)
    target.stun_until = now + stun
    # 清掉锁存，避免硬直结束后补一记玩家没按过的攻击。
    target.attack = target.dash = False
    arena.event("hit", player=p.name, target=target.name, distance=round(math.sqrt(distance),1),
                hp=target.hp, score=p.score)
    return False


def strike(arena, p, players, now):
    radius, damage, cooldown, _, push = effective(p, now)
    skill = active_skill(p) if now < p.skill_until else ROLES[p.role][3]["skill"]
    multi = bool(skill.get("pierce") or skill.get("spin"))
    pierce_def = bool(skill.get("pierce_def"))
    p.cooldown = now + cooldown

    targets, guarded = [], []
    riposte = now < p.riposte_until
    def_pierce = (now < p.skill_until and pierce_def) or riposte
    for other in players:
        if other.team == p.team or not other.hp or now < other.shield_until:
            continue
        if now < other.clone_until:
            arena.effect("clone_miss", now, other.x, other.y - 20, other.role)
            arena.event("clone_miss", player=other.name)
            guarded.append(other)
            continue
        # 破防大招与闪身反击只破闪避与招架，不破出生护盾——否则复活瞬间被秒。
        if now < other.invuln_until and not def_pierce:
            continue
        if guard_active(other, now) and not reflect_active(other, now) and not def_pierce:
            other.guard_armed = True
            arena.event("guard", player=other.name, attacker=p.name)
            arena.effect("guard", now, other.x, other.y-25, other.role)
            guarded.append(other)
            continue
        squared = (other.x - p.x) ** 2 + (other.y - p.y) ** 2
        if squared <= radius ** 2:
            targets.append((other, squared))

    angle = (math.atan2(targets[0][0].y-p.y, targets[0][0].x-p.x) if targets
             else (0 if p.facing > 0 else math.pi))
    arena.effect("attack", now, p.x, p.y-17, p.role, angle)
    if skill.get("spin") and now < p.skill_until:
        # 回旋踢·旋：旋转期间自带短暂无敌，这是相对普通 burst 的真正规则变化。
        p.invuln_until = max(p.invuln_until, now + HITSTUN_SEC)

    if not targets:
        # 并非所有机制都实现 on_attack（箱子有，地形和缩圈没有）——跳过缺失的，避免空挥崩溃。
        if riposte:
            p.riposte_until = 0
        if guarded or any(rule.on_attack(arena, p, now) for rule in arena.features
                          if hasattr(rule, "on_attack")):
            return
        arena.event("miss", player=p.name, range=round(radius, 1))
        return

    targets.sort(key=lambda t: t[1])
    if not multi:
        targets = targets[:1]

    dealt = damage + p.bonus_damage
    counter = bool(p.guard_armed and ROLES[p.role][3]["skill"].get("kind") == "guard")
    if counter:
        dealt += ROLES[p.role][3]["skill"]["value"]
        p.guard_armed = False
        arena.event("counter", player=p.name, targets=len(targets))

    for target, squared in targets:
        apply_hit(arena, p, target, dealt, now, skill, push, squared)
    if riposte:
        p.riposte_until = 0

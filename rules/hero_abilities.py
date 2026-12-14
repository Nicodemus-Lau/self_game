"""新增 10 人的原创技能：触发式被动 + 全新 Q 大招。

设计纪律：
- 旧 6 人没有 passive / kind 字段，所有钩子对他们都是零成本 no-op。
- 服务端权威结算；前端只根据 fx 和 hero 快照画图。
- 避免递归：被动溅射调用 apply_hit 时带 no_procs，防止再触发被动。
"""
import math
from config import ROLES, DAMAGE, WIDTH, HEIGHT, ULT_MIN_CD


def passive(p):
    return ROLES[p.role][3]["skill"].get("passive", {})


def ultimate(p):
    return ROLES[p.role][3]["skill"].get("ultimate", {})


def mods(p, now):
    """返回 (附加伤害, 移速倍率, 攻击冷却倍率)，由 combat.effective 叠加。"""
    add, speed, cooldown = 0, 1.0, 1.0
    pa = passive(p)
    kind = pa.get("kind")
    if kind == "momentum":
        add += min(pa.get("max", 20), p.momentum)
    if kind == "desperation" and p.hp < pa.get("threshold", 40):
        add += round(DAMAGE * pa.get("bonus", .25))
        speed *= pa.get("speed", 1.15)
    if now < p.frenzy_until:
        ult = ultimate(p)
        cooldown *= ult.get("cd_factor", .5)
        speed *= ult.get("speed", 1.25)
    if now < p.slow_until:
        speed *= p.slow_factor if 0 < p.slow_factor <= 1 else .6
    return add, speed, cooldown


def tick(arena, now, dt):
    """每 tick 更新助跑势能，并结算地上的绊摔陷阱。"""
    for p in arena.players.values():
        if passive(p).get("kind") != "momentum":
            continue
        cfg = passive(p)
        if p.dx or p.dy:
            p.momentum = min(cfg.get("max", 20), p.momentum + cfg.get("rate", 12) * dt)
        else:
            p.momentum = max(0.0, p.momentum - cfg.get("rate", 12) * 2 * dt)

    traps = getattr(arena, "traps", None)
    if not traps:
        return
    from rules.combat import apply_hit
    kept = []
    for trap in traps:
        if now >= trap["until"]:
            continue
        hit = None
        for other in arena.players.values():
            if other.team == trap["team"] or not other.hp or now < other.shield_until:
                continue
            if now < other.clone_until:
                continue
            if math.hypot(other.x - trap["x"], other.y - trap["y"]) <= trap["radius"]:
                hit = other
                break
        if hit is None:
            kept.append(trap)
            continue
        hit.stun_until = max(hit.stun_until, now + trap["stun"])
        hit.attack = hit.dash = hit.skill = False
        owner = next((o for o in arena.players.values() if o.id == trap["owner"]), None)
        if owner is None:
            continue
        apply_hit(arena, owner, hit, trap["damage"], now,
                  {"no_procs": True, "pierce_def": True}, 0, trap["radius"]**2)
        arena.effect("trap_hit", now, trap["x"], trap["y"], trap["owner"])
        arena.event("trap_hit", target=hit.name, damage=trap["damage"])
    arena.traps = kept


def on_dash(p, now):
    """闪身反击：成功闪避后开一个短窗口。"""
    pa = passive(p)
    if pa.get("kind") == "riposte":
        p.riposte_until = now + pa.get("duration", 1.2)
        return True
    return False


def on_hit(arena, p, target, dealt, now, skill):
    """被动命中钩子；返回修正后的伤害。"""
    if skill.get("no_procs"):
        return dealt
    pa = passive(p)
    kind = pa.get("kind")
    if kind == "riposte" and now < p.riposte_until:
        dealt += pa.get("bonus", 18)
        p.riposte_until = 0
        arena.event("riposte", player=p.name, target=target.name, bonus=pa.get("bonus", 18))
        arena.effect("riposte", now, target.x, target.y - 25, p.role)
    elif kind == "lifesteal":
        p.hp = min(100, p.hp + pa.get("heal", 7))
        arena.event("lifesteal", player=p.name, heal=pa.get("heal", 7))
    elif kind == "combo":
        same = target.id == p.combo_target and now <= p.combo_until
        p.combo_count = p.combo_count + 1 if same else 1
        p.combo_target, p.combo_until = target.id, now + pa.get("window", 1.5)
        if p.combo_count >= pa.get("threshold", 3):
            dealt += pa.get("bonus", 16)
            p.combo_count = 0
            arena.event("combo", player=p.name, target=target.name, bonus=pa.get("bonus", 16))
            arena.effect("combo", now, target.x, target.y - 25, p.role)
    elif kind == "backstab":
        dx, dy = p.x - target.x, p.y - target.y
        norm = math.hypot(dx, dy) or 1
        dot = (target.last_direction[0] * dx + target.last_direction[1] * dy) / norm
        if dot > .35:
            dealt += pa.get("bonus", 14)
            arena.event("backstab", player=p.name, target=target.name, bonus=pa.get("bonus", 14))
    elif kind == "slow":
        target.slow_until = now + pa.get("duration", 1.2)
        target.slow_factor = pa.get("factor", .6)
        arena.effect("slow", now, target.x, target.y - 25, p.role)
    elif kind == "momentum":
        p.momentum = 0
    elif kind == "chain":
        if target.id == p.combo_target and now <= p.combo_until:
            from rules.combat import apply_hit
            extra = None
            for other in arena.players.values():
                if (other is target or other.team == p.team or not other.hp
                        or now < other.shield_until or now < other.clone_until):
                    continue
                if math.hypot(other.x - target.x, other.y - target.y) <= pa.get("range", 130):
                    extra = other
                    break
            if extra:
                apply_hit(arena, p, extra, pa.get("damage", 18), now,
                          {"no_procs": True}, 0, 0)
                arena.effect("chain", now, target.x, target.y - 20, p.role, 0,
                             {"tx": round(extra.x), "ty": round(extra.y)})
                arena.event("chain", player=p.name, target=extra.name)
            p.combo_target = 0
            p.combo_until = 0
        else:
            p.combo_target, p.combo_until = target.id, now + pa.get("window", 1.0)
    elif kind == "shockwave":
        p.combo_count += 1
        if p.combo_count >= pa.get("threshold", 3):
            p.combo_count = 0
            from rules.combat import apply_hit
            for other in arena.players.values():
                if (other is target or other.team == p.team or not other.hp
                        or now < other.shield_until or now < other.clone_until):
                    continue
                if math.hypot(other.x - p.x, other.y - p.y) <= pa.get("radius", 90):
                    apply_hit(arena, p, other, pa.get("damage", 12), now,
                              {"no_procs": True}, 1.2, pa.get("radius", 90)**2)
            arena.effect("shockwave", now, p.x, p.y - 18, p.role, 0,
                         {"r": pa.get("radius", 90)})
            arena.event("shockwave", player=p.name)
    if now < p.frenzy_until and ultimate(p).get("heal"):
        p.hp = min(100, p.hp + ultimate(p)["heal"])
    return dealt


def cast(arena, p, players, now, cfg):
    """新 Q 大招统一入口；返回 True 表示已结算，避免再走旧 scheme 分支。"""
    kind = cfg.get("kind")
    handler = {
        "freeze": _freeze, "blink": _blink, "vortex": _vortex,
        "quake": _quake, "clone": _clone, "frenzy": _frenzy,
        "rally": _rally, "trap": _trap, "chain": _chain, "steal": _steal,
    }.get(kind)
    if not handler:
        return False
    handler(arena, p, players, now, cfg)
    return True


def _enemies(p, players, radius, now, x=None, y=None):
    cx = p.x if x is None else x
    cy = p.y if y is None else y
    return [o for o in players
            if o.team != p.team and o.hp and now >= o.shield_until
            and now >= o.clone_until
            and math.hypot(o.x - cx, o.y - cy) <= radius]


def _freeze(arena, p, players, now, cfg):
    for other in _enemies(p, players, cfg.get("radius", 140), now):
        other.stun_until = max(other.stun_until, now + cfg.get("stun", 1.4))
        other.attack = other.dash = other.skill = False
        arena.effect("freeze", now, other.x, other.y - 20, other.role, 0,
                     {"dur": cfg.get("stun", 1.4)})
        arena.event("frozen", player=p.name, target=other.name)


def _blink(arena, p, players, now, cfg):
    from rules.combat import apply_hit
    enemies = sorted(_enemies(p, players, cfg.get("range", 280), now),
                     key=lambda o: math.hypot(o.x - p.x, o.y - p.y))
    if not enemies:
        arena.effect("blink", now, p.x, p.y, p.role, 0,
                     {"tx": round(p.x), "ty": round(p.y)})
        return
    target = enemies[0]
    dx, dy = target.last_direction
    back = cfg.get("back", 60)
    bx = max(70, min(WIDTH - 70, target.x - dx * back))
    by = max(54, min(HEIGHT - 44, target.y - dy * back))
    arena.effect("blink", now, p.x, p.y, p.role, 0,
                 {"tx": round(bx), "ty": round(by)})
    p.x, p.y, p.last_direction = bx, by, (dx, dy)
    apply_hit(arena, p, target, cfg.get("damage", 45), now,
              {"no_procs": True, "pierce_def": True}, 1.0, 0)


def _vortex(arena, p, players, now, cfg):
    from rules.combat import apply_hit
    for other in _enemies(p, players, cfg.get("radius", 220), now):
        dx, dy = p.x - other.x, p.y - other.y
        d = math.hypot(dx, dy) or 1
        keep = cfg.get("keep", 54)
        other.x = max(70, min(WIDTH - 70, p.x + dx / d * keep))
        other.y = max(54, min(HEIGHT - 44, p.y + dy / d * keep))
        other.stun_until = max(other.stun_until, now + cfg.get("stun", .5))
        apply_hit(arena, p, other, cfg.get("damage", 20), now,
                  {"no_procs": True, "pierce_def": True}, 0, 0)
        arena.effect("vortex", now, other.x, other.y - 20, p.role, 0,
                     {"tx": round(p.x), "ty": round(p.y)})
        arena.event("vortex", player=p.name, target=other.name)


def _quake(arena, p, players, now, cfg):
    from rules.combat import apply_hit
    radius = cfg.get("radius", 120)
    for other in _enemies(p, players, radius, now):
        apply_hit(arena, p, other, cfg.get("damage", 40), now,
                  {"no_procs": True, "pierce_def": True}, cfg.get("push", 3.0), radius**2)
        other.stun_until = max(other.stun_until, now + cfg.get("stun", .6))
    arena.effect("quake", now, p.x, p.y - 18, p.role, 0, {"r": radius})
    arena.event("quake", player=p.name, radius=radius)


def _clone(arena, p, players, now, cfg):
    p.clone_until = now + cfg.get("duration", 2.5)
    arena.effect("clone", now, p.x, p.y - 20, p.role, 0,
                 {"dur": cfg.get("duration", 2.5)})
    arena.event("clone", player=p.name)


def _frenzy(arena, p, players, now, cfg):
    p.frenzy_until = now + cfg.get("duration", 3.0)
    arena.effect("frenzy", now, p.x, p.y - 20, p.role, 0,
                 {"dur": cfg.get("duration", 3.0)})
    arena.event("frenzy", player=p.name)


def _rally(arena, p, players, now, cfg):
    radius = cfg.get("radius", 150)
    for other in players:
        if other.team != p.team or not other.hp:
            continue
        if math.hypot(other.x - p.x, other.y - p.y) > radius:
            continue
        other.hp = min(100, other.hp + cfg.get("heal", 25))
        other.shield_until = max(other.shield_until, now + cfg.get("shield", 1.0))
        arena.effect("rally", now, other.x, other.y - 20, other.role, 0,
                     {"heal": cfg.get("heal", 25)})
        arena.event("rally", player=p.name, target=other.name)


def _trap(arena, p, players, now, cfg):
    trap = {
        "x": round(p.x), "y": round(p.y), "owner": p.id, "team": p.team,
        "until": now + cfg.get("life", 2.5), "radius": cfg.get("radius", 42),
        "damage": cfg.get("damage", 30), "stun": cfg.get("stun", 1.0),
    }
    if not hasattr(arena, "traps"):
        arena.traps = []
    arena.traps.append(trap)
    arena.effect("trap", now, p.x, p.y, p.role, 0, {"life": cfg.get("life", 2.5)})
    arena.event("trap_set", player=p.name)


def _chain(arena, p, players, now, cfg):
    from rules.combat import apply_hit
    targets = sorted(_enemies(p, players, cfg.get("range", 260), now),
                     key=lambda o: math.hypot(o.x - p.x, o.y - p.y))
    prev_x, prev_y = p.x, p.y - 18
    for other in targets[:cfg.get("jumps", 3)]:
        apply_hit(arena, p, other, cfg.get("damage", 34), now,
                  {"no_procs": True, "pierce_def": True}, 1.0, 0)
        arena.effect("chain", now, prev_x, prev_y, p.role, 0,
                     {"tx": round(other.x), "ty": round(other.y - 18)})
        arena.event("chain_hit", player=p.name, target=other.name)
        prev_x, prev_y = other.x, other.y - 18


def _steal(arena, p, players, now, cfg):
    from rules.combat import apply_hit
    targets = sorted(_enemies(p, players, cfg.get("range", 240), now),
                     key=lambda o: math.hypot(o.x - p.x, o.y - p.y))
    if not targets:
        arena.effect("steal", now, p.x, p.y, p.role, 0,
                     {"tx": round(p.x), "ty": round(p.y)})
        return
    target = targets[0]
    apply_hit(arena, p, target, cfg.get("damage", 25), now,
              {"no_procs": True, "pierce_def": True}, 1.0, 0)
    stolen = min(target.energy, cfg.get("energy", 2))
    target.energy -= stolen
    p.energy = min(5, p.energy + stolen)
    p.skill_ready_at = max(now + ULT_MIN_CD, p.skill_ready_at - cfg.get("cd_reduce", 6.0))
    arena.effect("steal", now, p.x, p.y - 18, p.role, 0,
                 {"tx": round(target.x), "ty": round(target.y - 18)})
    arena.event("steal", player=p.name, target=target.name, energy=stolen)


def snapshot(players, traps, now=0):
    """给前端画持续状态的轻量快照。"""
    return {
        "traps": [[t["x"], t["y"], round(max(0.0, t["until"] - now), 1)]
                  for t in (traps or [])],
        "clones": [[p.id, round(max(0.0, p.clone_until - now), 1)]
                   for p in players if now < p.clone_until],
        "frenzy": [[p.id, round(max(0.0, p.frenzy_until - now), 1)]
                   for p in players if now < p.frenzy_until],
        "slow": [[p.id, round(max(0.0, p.slow_until - now), 1)]
                 for p in players if now < p.slow_until],
    }

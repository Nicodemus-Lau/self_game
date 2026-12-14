"""方案 A 大招的持续机制：反伤、刀痕、蓄力、翻滚、抓取投掷、标记。

设计纪律：
- 服务端权威结算，客户端只画特效；不引入投射物实体（130ms 轮询会飘）。
- 所有状态挂在 Player 上，回合重置时清零。
- 抓人状态用 id 引用而非对象引用，退出/复活时按 id 查找，避免悬空引用。
"""
import math
from config import WIDTH, HEIGHT, HITSTUN_SEC, REJOIN_DELAY

BY_ID_CACHE = {}


def find_player(players, pid):
    if not pid:
        return None
    return next((p for p in players if p.id == pid), None)


def reflect_damage(arena, attacker, defender, now, cfg):
    """梁小岚·金钟罩反弹：把命中转给攻击者。返回 True 表示攻击被完全吸收。"""
    dealt = cfg.get("value", 35)
    before = attacker.hp
    attacker.hp = max(0, before - dealt)
    defender.damage_dealt += before - attacker.hp
    # angle 传反弹方向（从招架者指向攻击者），前端画回弹射线用。
    arena.effect("reflect", now, attacker.x, attacker.y-25, defender.role,
                 math.atan2(attacker.y-defender.y, attacker.x-defender.x))
    arena.event("reflect", player=defender.name, attacker=attacker.name,
                damage=before-attacker.hp)
    if attacker.hp == 0:
        attacker.revive_at = now + REJOIN_DELAY
        attacker.halve_energy()
        defender.score += 1
        arena.team_scores[defender.team] += 1
    else:
        dx, dy = attacker.x-defender.x, attacker.y-defender.y
        norm = math.hypot(dx, dy) or 1
        push = cfg.get("reflect_push", 2.0)
        attacker.x = max(70, min(WIDTH-70, attacker.x + dx/norm*42*push))
        attacker.y = max(54, min(HEIGHT-44, attacker.y + dy/norm*42*push))
        attacker.stun_until = now + HITSTUN_SEC
    return True


def mark_target(arena, target, now, cfg):
    """娜琳·肘击标记：标记期间任何来源伤害 +50%。"""
    target.marked_until = now + cfg.get("mark_life", 3.0)
    target.marked_by = cfg.get("mark_team", 0)
    arena.effect("mark", now, target.x, target.y-25, target.role)
    arena.event("mark", player=target.name, seconds=cfg.get("mark_life", 3.0))


def setup_roll(p, cfg, now):
    """露娜·翻滚连踢：初始化翻滚次数。"""
    p.roll_remaining = cfg.get("roll_count", 3)
    p.roll_next_at = now
    p.dash_block_until = now + cfg.get("duration", 2.0)


def roll_step(arena, p, players, now, cfg):
    """每 tick 最多执行一次翻滚；方向取当前输入，可中途改向。"""
    if p.roll_remaining <= 0 or now < p.roll_next_at or not p.hp:
        return False
    dx, dy = p.dx, p.dy
    if not (dx or dy):
        dx, dy = p.last_direction
    norm = math.hypot(dx, dy) or 1
    ux, uy = dx/norm, dy/norm
    sx, sy = p.x, p.y
    dist = cfg.get("roll_dist", 95)
    ex = max(70, min(WIDTH-70, sx+ux*dist))
    ey = max(54, min(HEIGHT-44, sy+uy*dist))
    p.x, p.y = ex, ey
    p.roll_remaining -= 1
    p.roll_next_at = now + cfg.get("roll_gap", .22)
    arena.effect("ult_dash", now, sx, sy, p.role, math.atan2(uy, ux),
                 {"tx": round(ex), "ty": round(ey), "mode": "roll"})
    # 路径命中：每个对手每次翻滚最多吃一次。
    from rules.combat import path_hit, apply_hit
    reach = cfg.get("roll_reach", 30)
    for other in players:
        if other.team == p.team or not other.hp or now < other.shield_until:
            continue
        if now < other.invuln_until:
            continue
        t = path_hit(sx, sy, ex, ey, other, reach)
        if t is not None:
            apply_hit(arena, p, other, cfg.get("roll_damage", 26), now,
                      cfg, 1.0, reach**2)
    return True


def release_charge(arena, p, players, now, cfg, ratio):
    """杰登·重拳破甲：按蓄力比例结算一次重击，无视闪避招架。"""
    p.charge_start = -1
    if not p.hp:
        return False
    lo, hi = cfg.get("charge_min", 60), cfg.get("charge_max", 140)
    dealt = int(lo + (hi-lo)*max(0.0, min(1.0, ratio)))
    radius = 82 + 12  # 略大于普通攻击，近身重拳
    targets = []
    for other in players:
        if other.team == p.team or not other.hp or now < other.shield_until:
            continue
        if math.hypot(other.x-p.x, other.y-p.y) <= radius:
            targets.append(other)
    arena.effect("charge_hit", now, p.x, p.y-17, p.role, ratio)
    arena.event("charge_release", player=p.name, damage=dealt,
                ratio=round(ratio, 2), targets=len(targets))
    from rules.combat import apply_hit
    # 破防：短硬直；高伤来自蓄力而非多次命中。
    heavy = {**cfg, "lock": True}
    for other in targets:
        apply_hit(arena, p, other, dealt, now, heavy, 1.6, radius**2)
    return True


def charge_step(arena, p, players, now, cfg):
    """蓄力自动释放（蓄满或技能期结束），手动提前释放由 room 的攻击键触发。"""
    if p.charge_start < 0 or not p.hp:
        return False
    full = cfg.get("charge_full", .8)
    ratio = (now - p.charge_start) / full
    if ratio >= 1.0:
        return release_charge(arena, p, players, now, cfg, 1.0)
    return False


def setup_grab(p, target, now, cfg):
    """火面·抱摔投掷：抓住单人，锁定双方状态。"""
    p.grab_target_id = target.id
    target.grabbed_by_id = p.id
    target.grabbed_until = now + cfg.get("grab_time", .6)
    target.stun_until = target.grabbed_until


def throw_step(arena, p, players, now, cfg):
    """到时或再次按攻击键时投掷；目标与落点对手同伤。"""
    if not p.grab_target_id or not p.hp:
        return False
    target = find_player(players, p.grab_target_id)
    p.grab_target_id = 0
    if target is None:
        return False
    # 时间是记在被抓者身上的——抓人者自己没有 grabbed_until。
    if now < target.grabbed_until:
        p.grab_target_id = target.id
        return False
    target.grabbed_by_id = 0
    if not target.hp:
        return False
    # 落点：输入方向优先，无输入用朝向。
    dx, dy = p.dx, p.dy
    if not (dx or dy):
        dx, dy = p.last_direction
    norm = math.hypot(dx, dy) or 1
    ux, uy = dx/norm, dy/norm
    reach = cfg.get("throw_range", 240)
    tx = max(70, min(WIDTH-70, p.x+ux*reach))
    ty = max(54, min(HEIGHT-44, p.y+uy*reach))
    target.x, target.y = tx, ty
    dealt = cfg.get("throw_damage", 45)
    arena.effect("throw", now, p.x, p.y-17, p.role, 0,
                 {"tx": round(tx), "ty": round(ty)})
    # 落点附近的另一名对手吃同伤。
    collide = []
    for other in players:
        if other is target or other.team == p.team or not other.hp:
            continue
        if now < other.shield_until or now < other.invuln_until:
            continue
        if math.hypot(other.x-tx, other.y-ty) <= 45:
            collide.append(other)
    arena.event("throw", player=p.name, target=target.name,
                collide=len(collide), damage=dealt)
    from rules.combat import apply_hit
    apply_hit(arena, p, target, dealt, now, cfg, 2.5, 0)
    for other in collide:
        apply_hit(arena, p, other, dealt, now, cfg, 2.0, 0)
    return True


def tick(arena, now):
    """每 tick 清理抓取状态：抓人者死亡/退出时释放被抓者。"""
    players = list(arena.players.values())
    for p in players:
        if not p.grabbed_by_id:
            continue
        holder = find_player(players, p.grabbed_by_id)
        if holder is None or holder.grab_target_id != p.id or not holder.hp:
            p.grabbed_by_id = 0
            p.grabbed_until = 0
        elif p.hp:
            # 被抓者跟随抓取者，保持在身前 36px。
            dx, dy = p.dx, p.dy
            if not (dx or dy):
                dx, dy = holder.last_direction
            norm = math.hypot(dx, dy) or 1
            p.x = max(70, min(WIDTH-70, holder.x+dx/norm*36))
            p.y = max(54, min(HEIGHT-44, holder.y+dy/norm*36))


def snapshot(players, now=0):
    """供前端绘制状态：蓄力（比例）、翻滚、抓取、标记。"""
    return {
        "charging": [[p.id, round(max(0.0, min(1.0, (now-p.charge_start)/.8)), 2)]
                     for p in players if p.charge_start >= 0],
        "rolling": [[p.id, p.roll_remaining] for p in players if p.roll_remaining > 0],
        "grabs": [[p.id, p.grab_target_id] for p in players if p.grab_target_id],
        "marks": [[p.id, round(max(0.0, p.marked_until), 2)]
                  for p in players if p.marked_until > 0],
    }

"""机制注册表。

规则类可按需实现以下接口：
- reset(now)：切换教学阶段或开新局时重置机制状态。
- tick(arena, now, dt=0)：仿真步进；处理刷怪/补给、过期、拾取与投射物。
- on_attack(arena, player, now)：攻击没有合格对手时询问，处理了本次攻击返回 True。
- on_kill(arena, killer, victim, now)：击倒结算时调用。服务端用 getattr 保护。
- on_round_end(arena, now)：回合结束（180 秒）、finished 置位的瞬间调用。
- on_skill(arena, player, slot, now)：Q/E 施法请求，服务端校验冷却后执行。
- drop_player(player_id)：玩家离场时清理该玩家的待处理状态。
- snapshot()：发布到 state.features[key] 的只读画面数据。

画面约定：arena.effect(kind, now, x, y, role, angle, label, damage, pid) 的特效前 6 项与旧协议一致，
label 携带中文技能名/武器被动名、damage 携带命中伤害，供前端画独立动画与伤害飘字；
pid 是特效归属的玩家编号（0 表示无归属），前端据此让挥击弧与施法动画跟随当前角色位置；
feature_views.js 从 features.<key> 快照读取该机制的只读数据。
"""
from rules.loot import LootRule
from rules.weapons import WeaponsRule
from rules.skills import SkillsRule
from rules.upgrades import UpgradeRule

def make_features(no_loot=False):
    # --no-loot 只关闭武器补给；技能、投射物与强化照常运行（不再有木桩可打）。
    return ([WeaponsRule(), SkillsRule(), UpgradeRule()] if no_loot
            else [LootRule(), WeaponsRule(), SkillsRule(), UpgradeRule()])

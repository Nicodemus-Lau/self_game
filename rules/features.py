"""机制注册表。

规则类可按需实现以下接口：
- reset(now)：切换教学阶段或开新局时重置机制状态。
- tick(arena, now)：命中练习/全班对战的每次仿真步进，处理刷新、过期与拾取。
- on_attack(arena, player, now)：攻击没有合格对手时询问，处理了本次攻击返回 True。
- on_kill(arena, killer, victim, now)：击倒结算时调用。服务端用 getattr 保护，
  未实现该钩子的规则（例如 CrateRule）不受影响。
- on_round_end(arena, now)：回合结束（180 秒）、finished 置位的瞬间调用，同样用 getattr 保护。
- on_skill(arena, player, slot, now)：Q/E 施法请求，服务端校验冷却后执行，未实现的规则不受影响。
- drop_player(player_id)：玩家离场时清理该玩家的待处理状态。
- tick(arena, now, dt=0)：仿真步进；投射物按 dt 推进。
- snapshot()：发布到 state.features[key] 的只读画面数据。
"""
from rules.loot import CrateRule
from rules.weapons import WeaponsRule
from rules.skills import SkillsRule
from rules.upgrades import UpgradeRule

def make_features(no_crates=False):
    # --no-crates 只关闭木桩；武器、技能与强化照常运行。
    return ([WeaponsRule(), SkillsRule(), UpgradeRule()] if no_crates
            else [CrateRule(), WeaponsRule(), SkillsRule(), UpgradeRule()])

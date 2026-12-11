"""机制注册表。

规则类可按需实现以下接口：
- reset(now)：切换教学阶段或开新局时重置机制状态。
- tick(arena, now)：命中练习/全班对战的每次仿真步进，处理刷新、过期与拾取。
- on_attack(arena, player, now)：攻击没有合格对手时询问，处理了本次攻击返回 True。
- on_kill(arena, killer, victim, now)：击倒结算时调用。服务端用 getattr 保护，
  未实现该钩子的规则（例如 CrateRule）不受影响。
- on_round_end(arena, now)：回合结束（180 秒）、finished 置位的瞬间调用，同样用 getattr 保护。
- snapshot()：发布到 state.features[key] 的只读画面数据。
"""
from rules.loot import CrateRule
from rules.upgrades import UpgradeRule

def make_features(no_crates=False):
    # --no-crates 只关闭箱子示例；关闭强化请从这两个列表里移除 UpgradeRule。
    return [UpgradeRule()] if no_crates else [CrateRule(), UpgradeRule()]

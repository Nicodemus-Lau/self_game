"""机制注册表。新模块可实现 reset、tick、on_attack、on_hit、snapshot。"""
from rules.loot import CrateRule
from rules.regen import RegenRule
from rules.supply import SupplyRule
from rules.combo import ComboRule
from rules.boost import BoostRule
# 魂类模式（默认关闭）：只有设置环境变量 SOULS_MODE=1 才注册，原版行为不变。
from rules.souls_traps import SoulsTrapRule, SOULS_MODE

def make_features(no_crates=False):
    # --no-crates 只关闭箱子，生命回复默认常开（与 develop 的行为一致）。
    features = [] if no_crates else [CrateRule()]
    rules = [*features, RegenRule(), SupplyRule(), ComboRule(), BoostRule()]
    if SOULS_MODE:
        rules.append(SoulsTrapRule())
    return rules

"""机制注册表。新模块可实现 reset、tick、on_attack、snapshot。"""
from rules.loot import CrateRule
from rules.zones import ZoneRule
from rules.shrink import ShrinkRule
from rules.trails import TrailRule

def make_features(no_crates=False):
    zones, shrink, trails = ZoneRule(), ShrinkRule(), TrailRule()
    return [zones, shrink, trails] if no_crates else [CrateRule(), zones, shrink, trails]

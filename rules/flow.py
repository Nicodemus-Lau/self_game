"""角色流派（Role Flow）：把角色被动、武器、技能和 buff 层数连成一套。

每个角色有一个「流派」：对应的角色被动是核心，两把武器是适配武器，
普攻/技能/武器命中都会叠「流派」层数（最多 5 层，3 秒不命中断开）。
- 普攻/技能伤害随层数提高；
- 适配武器额外 +10% 武器伤害，并在武器模型上发光；
- 3/5 层时自动触发该角色核心被动；
- 技能被动持续时间随层数延长。
"""

ROLE_FLOW = [
    {
        "key": "momentum", "name": "借力连打", "color": "#62baff",
        "favored": ["sword", "staff"],
        "hint": "借力/势头：剑与棍每次命中叠流派，3 层回「势头」，技能后接普攻更疼",
    },
    {
        "key": "riposte", "name": "灵蛇反击", "color": "#ff8c79",
        "favored": ["spear", "dagger"],
        "hint": "回身：枪与匕在闪避后反击，流派层数让技能与普攻更重",
    },
    {
        "key": "guard", "name": "铁壁三连", "color": "#ffd275",
        "favored": ["hammer", "sword"],
        "hint": "抱架/三连：锤与剑站定叠流派，3 层自动抱架，三连最后一下更重",
    },
    {
        "key": "afterglow", "name": "舞步余韵", "color": "#6ee0ae",
        "favored": ["staff", "bow"],
        "hint": "余韵/舞步：棍与弓拉距离，流派层数让技能命中后越走越快",
    },
    {
        "key": "unyielding", "name": "残血不屈", "color": "#c69cff",
        "favored": ["axe", "hammer"],
        "hint": "不屈：斧与锤在残血时更凶，流派层数把护甲换成反打",
    },
    {
        "key": "clinch", "name": "缠斗压制", "color": "#43dce8",
        "favored": ["javelin", "spear"],
        "hint": "缠斗/钢筋铁骨：枪与标枪贴脸缠斗，流派层数让减速和技能更黏",
    },
]
FLOW_BY_ROLE = {i: item for i, item in enumerate(ROLE_FLOW)}

def favored(role, weapon):
    item = FLOW_BY_ROLE.get(role)
    return bool(item and weapon and weapon in item["favored"])

def flow_for(role):
    return FLOW_BY_ROLE.get(role) or ROLE_FLOW[0]

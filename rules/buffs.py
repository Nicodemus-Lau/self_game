"""临时状态（buff）登记表。

角色被动、武器附加被动与技能被动都用同一套 buff：服务端只存 key + 剩余秒数，
名称、颜色、类型在这里定义一次，HUD 徽章、头顶光环与「被动 · 名字」飘字都读它。
"""
BUFFS = {
    # ── 角色被动 ──
    "momentum":  {"name": "势头", "color": "#8fd0ff", "kind": "角色"},
    "finisher":  {"name": "收势", "color": "#4fa8ff", "kind": "角色"},
    "riposte":   {"name": "回身", "color": "#ffab98", "kind": "角色"},
    "guard":     {"name": "抱架", "color": "#ffe3a0", "kind": "角色"},
    "rhythm3":   {"name": "三连", "color": "#ffbe4d", "kind": "角色"},
    "afterglow": {"name": "余韵", "color": "#96f0c8", "kind": "角色"},
    "dance":     {"name": "舞步", "color": "#43c98d", "kind": "角色"},
    "thorns":    {"name": "反震", "color": "#d8bcff", "kind": "角色"},
    "unyielding": {"name": "不屈", "color": "#a97bff", "kind": "角色"},
    "clinch":    {"name": "缠斗", "color": "#7ff0f8", "kind": "角色"},
    # ── 武器附加被动 ──
    "steadfast": {"name": "稳守", "color": "#d9b078", "kind": "武器"},
    "stillair":  {"name": "静气", "color": "#6ee0ae", "kind": "武器"},
    "lightfoot": {"name": "轻巧", "color": "#8fe3c0", "kind": "武器"},
    "shuriken_h": {"name": "疾风步", "color": "#62baff", "kind": "武器"},
    "sunder":    {"name": "碎石", "color": "#a8e06a", "kind": "武器"},
    "last_throw": {"name": "重投", "color": "#ff8c79", "kind": "武器"},
    # ── 技能被动 ──
    "gale":      {"name": "疾风", "color": "#ff8c79", "kind": "技能"},
    "soften":    {"name": "化劲", "color": "#7fd7ff", "kind": "技能"},
    "swordsong": {"name": "剑势", "color": "#62baff", "kind": "技能"},
    "mirage":    {"name": "迷踪", "color": "#c69cff", "kind": "技能"},
    "flurry":    {"name": "连击", "color": "#ffb066", "kind": "技能"},
    "regen":     {"name": "回春", "color": "#6ee0ae", "kind": "技能"},
    "breaker":   {"name": "破阵", "color": "#ffd275", "kind": "技能"},
    "golden":    {"name": "金身", "color": "#43dce8", "kind": "技能"},
    "rush":      {"name": "冲势", "color": "#b8a1ff", "kind": "技能"},
    "suppress":  {"name": "压制", "color": "#a8e06a", "kind": "技能"},
    "stagger":   {"name": "硬直", "color": "#ff6b6b", "kind": "技能"},
    "lowcut":    {"name": "低扫", "color": "#ffa36b", "kind": "技能"},
    "resonance": {"name": "共鸣", "color": "#ffd275", "kind": "技能"},
    # ── 战斗节奏 / 事件 ──
    "combo":   {"name": "连击", "color": "#ffd275", "kind": "战斗"},
    "streak":  {"name": "连胜", "color": "#ff9c5c", "kind": "战斗"},
    "perfect": {"name": "见切", "color": "#43dce8", "kind": "战斗"},
    "charged": {"name": "聚能", "color": "#ffd275", "kind": "战斗"},
    "flow":    {"name": "流派", "color": "#ffe9a9", "kind": "流派"},
}
# key → 中文名，服务端发事件、前端画飘字都从这里取。
BUFF_NAMES = {key: item["name"] for key, item in BUFFS.items()}

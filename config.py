# 画布仍是 1600×806，但可走区域底部留出 64px 给装备栏，角色不会躲到栏后面。
WIDTH, HEIGHT, MAX_PLAYERS = 1600, 742, 30
MATCH_SECONDS = 180
PLAYER_TIMEOUT = 8.0
PLAYER_SPEED, ATTACK_RADIUS, DAMAGE = 285, 82, 34
ATTACK_COOLDOWN, REJOIN_DELAY, SPAWN_SHIELD = .48, 2.2, 1.15
DASH_DISTANCE, DASH_COOLDOWN = 105, 1.2
DODGE_IFRAME = .35        # 秒：按 K 闪避后的短暂无敌窗口，用来躲开锁定弹
ENERGY_REGEN = 1.6        # 点/秒：大招能量自动回复，约 60 秒攒满；打人另有伤害充能
SPAWNS = [(175 + 245 * col + (row % 2) * 12, 112 + 145 * row)
          for row in range(5) for col in range(6)]
MODE_LABELS = {"join": "进退房间", "move": "同步移动",
               "combat": "命中练习", "match": "全班对战"}
ROLES = [
    ("梁小岚", "中国功夫", "#62baff"),
    ("阿迪", "印度·Kalari", "#ff8c79"),
    ("杰登", "美国·拳击", "#ffd275"),
    ("露娜", "巴西·卡波耶拉", "#6ee0ae"),
    ("火面", "墨西哥·摔角", "#c69cff"),
    ("娜琳", "泰国·泰拳", "#43dce8"),
]
# 每个角色的空手普攻：形状、距离、最多命中人数与范围余波都不一样。
# 持近战武器时改用武器本身的造型与攻击轨迹；这里只影响空手/远程弹尽的角色。
ROLE_ATTACKS = [
    {"name": "寸拳", "shape": "single", "reach": 1.0, "max": 2,
     "splash": 34, "ratio": .45, "cd": .92, "knock": 0,
     "hint": "快速直拳，命中点带小范围余波"},
    {"name": "掌刀", "shape": "cone", "angle": 110, "reach": 1.22, "max": 3,
     "splash": 0, "ratio": .70, "cd": 1.06, "knock": 0,
     "hint": "前方大扇形，最多同时扫到 3 人"},
    {"name": "双刺拳", "shape": "single", "reach": 1.0, "max": 2,
     "splash": 46, "ratio": .50, "cd": .88, "knock": 0,
     "hint": "两记快拳，第二下带小范围"},
    {"name": "月轮扫", "shape": "circle", "reach": 1.15, "max": 3,
     "splash": 0, "ratio": .65, "cd": 1.10, "knock": 0,
     "hint": "周身扫腿一圈，最多命中 3 人"},
    {"name": "铁山靠", "shape": "circle", "reach": 1.05, "max": 3,
     "splash": 0, "ratio": .75, "cd": 1.18, "knock": 30,
     "hint": "近身震荡，最多 3 人并被击退"},
    {"name": "肘膝连击", "shape": "cone", "angle": 95, "reach": 1.10, "max": 2,
     "splash": 0, "ratio": .75, "cd": .96, "knock": 0,
     "hint": "前方短扇形，最多同时打 2 人"},
]
# 技能与角色被动的「共鸣」：身上有对应被动时放技能，伤害与技能被动都加强。
ROLE_LINKS = [
    {"key": "momentum", "name": "势如破竹", "hint": "带「势头」放技能：伤害 +8、技能被动 +1 秒、回 6 能量"},
    {"key": "riposte", "name": "回身连击", "hint": "带「回身」放技能：伤害 +8、技能被动 +1 秒、回 6 能量"},
    {"key": "guard", "name": "铁壁架势", "hint": "带「抱架」放技能：伤害 +8、技能被动 +1 秒、回 6 能量"},
    {"key": "afterglow", "name": "余韵共鸣", "hint": "带「余韵」放技能：伤害 +8、技能被动 +1 秒、回 6 能量"},
    {"key": "unyielding", "name": "不屈斗志", "hint": "带「不屈」放技能：伤害 +8、技能被动 +1 秒、回 6 能量"},
    {"key": "clinch", "name": "缠斗压制", "hint": "带「缠斗」放技能：伤害 +8、技能被动 +1 秒、回 6 能量"},
]
# 每个角色 3 条被动：一条数值常驻、一条连招/姿态、一条残血或受击触发。
# 数值由 Player 的方法统一读取；触发时会发 buff 特效与「被动 · 名字」飘字。
PASSIVES = [
    [{"key": "borrow", "name": "借力", "desc": "连续命中同一目标 2 次后，下一击 +30%",
      "hint": "连打同一人第三下最疼"},
     {"key": "momentum", "name": "势头", "desc": "每次命中叠 1 层势头，每层移速 +2%，最多 5 层，2.5 秒未命中清空",
      "hint": "越打越快"},
     {"key": "finisher", "name": "收势", "desc": "放完技能后 2 秒内普攻伤害 +15%",
      "hint": "技能接普攻更疼"}],
    [{"key": "serpent", "name": "灵蛇步", "desc": "移速 +8%，闪避距离 +12%",
      "hint": "跑得快、闪得远"},
     {"key": "riposte", "name": "回身", "desc": "闪避后 1.5 秒内下一击 +25% 并使目标减速 25%",
      "hint": "闪完立刻还手"},
     {"key": "snakeeye", "name": "蛇眼", "desc": "生命低于 50% 时闪避冷却 -20%",
      "hint": "残血更能闪"}],
    [{"key": "chin", "name": "铁下巴", "desc": "受到伤害 -3，每次最低 5",
      "hint": "扛揍，单次伤害不低于 5"},
     {"key": "guard", "name": "抱架", "desc": "站定 1 秒后获得 8 点护甲，移动即失效",
      "hint": "站住更抗打"},
     {"key": "rhythm3", "name": "三连", "desc": "连续 3 次普攻命中后，第 4 次击退目标",
      "hint": "三拳之后有一记重推"}],
    [{"key": "rhythm", "name": "节奏", "desc": "移动中攻击伤害 +12%",
      "hint": "边走边打伤害更高"},
     {"key": "afterglow", "name": "余韵", "desc": "技能命中后 2 秒移速 +12%",
      "hint": "技能命中后更好走位"},
     {"key": "dance", "name": "舞步", "desc": "闪避后 2 秒内下一次技能伤害 +15%",
      "hint": "闪避接技能更狠"}],
    [{"key": "thick", "name": "厚皮", "desc": "生命上限 115，出生时满血",
      "hint": "血更厚"},
     {"key": "thorns", "name": "反震", "desc": "受击时把 8% 伤害反弹给攻击者",
      "hint": "贴脸打你会吃亏"},
     {"key": "unyielding", "name": "不屈", "desc": "生命低于 30% 时受到伤害 -15%",
      "hint": "残血更硬"}],
    [{"key": "steel", "name": "钢筋铁骨", "desc": "生命低于 40% 时伤害 +20%",
      "hint": "残血时打得更狠"},
     {"key": "clinch", "name": "缠斗", "desc": "对同一目标第 3 次命中使其减速 20%，持续 1.5 秒",
      "hint": "黏住对手"},
     {"key": "hard", "name": "硬桥", "desc": "受到的技能伤害 -12%",
      "hint": "更抗技能"}],
]
# 被动显示名与颜色，前端图鉴与 HUD 徽章共用这一份。
PASSIVE_COLORS = {
    "borrow": "#62baff", "momentum": "#8fd0ff", "finisher": "#4fa8ff",
    "serpent": "#ff8c79", "riposte": "#ffab98", "snakeeye": "#ff7060",
    "chin": "#ffd275", "guard": "#ffe3a0", "rhythm3": "#ffbe4d",
    "rhythm": "#6ee0ae", "afterglow": "#96f0c8", "dance": "#43c98d",
    "thick": "#c69cff", "thorns": "#d8bcff", "unyielding": "#a97bff",
    "steel": "#43dce8", "clinch": "#7ff0f8", "hard": "#22b9c4",
}


TEAMS = {i: f"第 {i} 组" for i in range(1,7)}
TEAM_CAPACITY = 5

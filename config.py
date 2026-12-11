WIDTH, HEIGHT, MAX_PLAYERS = 1600, 806, 30
MATCH_SECONDS = 180
PLAYER_TIMEOUT = 8.0
PLAYER_SPEED, ATTACK_RADIUS, DAMAGE = 285, 82, 34
ATTACK_COOLDOWN, REJOIN_DELAY, SPAWN_SHIELD = .55, 2.2, 1.15
DASH_DISTANCE, DASH_COOLDOWN = 105, 1.2
DODGE_IFRAME = .35        # 秒：按 K 闪避后的短暂无敌窗口，用来躲开锁定弹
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
# 被动与角色一一对应，join 时套用；数值由玩家方法统一读取，不散落在战斗里。
PASSIVES = [
    {"key": "borrow", "name": "借力", "desc": "对同一目标连续命中 2 次后，下一次攻击 +30%", "hint": "连打同一人第三下最疼"},
    {"key": "serpent", "name": "灵蛇步", "desc": "移速 +8%，闪避距离 +12%", "hint": "跑得快、闪得远"},
    {"key": "chin", "name": "铁下巴", "desc": "受到伤害 -3，每次最低 5", "hint": "扛揍，单次伤害不低于 5"},
    {"key": "rhythm", "name": "节奏", "desc": "移动中攻击伤害 +12%", "hint": "边走边打伤害更高"},
    {"key": "thick", "name": "厚皮", "desc": "生命上限 115，出生时满血", "hint": "血更厚"},
    {"key": "steel", "name": "钢筋铁骨", "desc": "生命低于 40% 时伤害 +20%", "hint": "残血时打得更狠"},
]


TEAMS = {i: f"第 {i} 组" for i in range(1,7)}
TEAM_CAPACITY = 5

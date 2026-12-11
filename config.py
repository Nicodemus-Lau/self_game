WIDTH, HEIGHT, MAX_PLAYERS = 1600, 806, 30
MATCH_SECONDS = 90
# 超时分两段：8s 标记离线（保留席位），25s 才真正释放。
# 课堂上学生起身、切窗口很容易超过 8s，直接踢席位太激进。
PLAYER_AWAY_SECONDS = 8.0
PLAYER_REMOVE_SECONDS = 25.0
# [PLACEHOLDER] 同类异常 5 秒内只记一条，防止 60 条事件日志被刷屏。
ERROR_THROTTLE_SEC = 5.0
PLAYER_SPEED, ATTACK_RADIUS, DAMAGE = 285, 82, 34
ATTACK_COOLDOWN, REJOIN_DELAY, SPAWN_SHIELD = .55, 2.2, 1.15
DASH_DISTANCE, DASH_COOLDOWN = 105, 1.2

# [PLACEHOLDER] 手感调校常量。数值来源与验证路径见 proposal-手感派.md 第 4 节。
# 顿帧只作用于客户端表现，服务端模拟不暂停；70ms 是猜测值，40-110ms 待实测。
HITSTOP_VISUAL_MS = 70
# 击退必须 < ATTACK_RADIUS(82)，否则目标脱离交战。42 是猜测值，验证 20 次命中间距。
KNOCKBACK = 42
# 闪避免伤窗口。冷却 1.2s 下占 17%；验证每场跳过次数（目标 2-15 次）。
IFRAME_SEC = 0.20
# 硬直刻意 < ATTACK_COOLDOWN(0.55s)，30 人房间里不能用处决级硬直。
HITSTUN_SEC = 0.25
# 硬直期间移动倍率。0 = 站桩等死，1 = 无代价；0.5 待验证。
HITSTUN_MOVE_FACTOR = 0.5

# [PLACEHOLDER] 地形带：加速带纯机动，减速带边走边充能（站着不动不充，防龟缩）。
# 格式 (x, y, w, h, 移速倍率, 类型, 标签)；中心减速带是能量争夺点。
ZONES = [
    (180, 180, 200, 90, 1.35, "boost", "加速带"),
    (1220, 180, 200, 90, 1.35, "boost", "加速带"),
    (180, 600, 200, 90, 1.35, "boost", "加速带"),
    (1220, 600, 200, 90, 1.35, "boost", "加速带"),
    (700, 358, 200, 90, 0.7, "charge", "充能带"),
]
SPEED_FLOOR = 0.5            # [PLACEHOLDER] 移速倍率下限，防止减速带×burst 站桩
# 大招释放：计时制，Q 只放大招，取消小技能。
# ULT_COOLDOWN=20s 是用户明确要求——90 秒局保底 4 个大招，不再看运气攒能量。
# 能量球/充能带保留为「加速」：每获得 1 格，当前大招冷却提前 ENERGY_CD_REDUCE 秒，
# 最低压到 ULT_MIN_CD 秒，防止叠满资源瞬间连放。
ULT_COOLDOWN = 20.0
ULT_MIN_CD = 8.0             # [PLACEHOLDER] 冷却缩减下限，验证最快连放间隔
ENERGY_CD_REDUCE = 1.5       # [PLACEHOLDER] 每格能量减 1.5s 冷却；5 格满减 7.5s
ENERGY_MAX = 5               # 能量上限，满格不再触发释放，只用于显示
ENERGY_START = 0             # 开局 0 格
ENERGY_DROP_RATE = 0.25      # 箱子额外掉能量球概率
ENERGY_PICKUP = 3            # 每颗球价值 3 格 = 减 7.5s 冷却
ZONE_CHARGE_INTERVAL = 2.8  # 秒/格
ZONE_CHARGE_MAX = 3         # 每局充能带最多供 3 格，防蹲中心无限刷
# 团队钩子：每 5 次成功充能给小组 +1 分。
# 校准：每 2 次 → 14 分/局，压过击倒（13/局）；每 5 次约 6 分/局，是辅助而非主角。
ZONE_TEAM_POINT_EVERY = 5
# [PLACEHOLDER] 全员准备后的开赛倒计时：给最后准备的人 3 秒站回位置。
READY_COUNTDOWN = 3.0

# 缩圈四阶段（和平精英内核压缩到 90 秒）。时间单位为回合开始后的秒数。
# announce=预告圈出现 / start=开始收缩 / end=收缩完成 / scale=目标占比 / dps=圈外每秒伤害。
# 收缩时长 18→16→13→10s 递减，伤害 3→6→10→15 递增，复刻"越往后越急越疼"。
# 校准结果：缩圈致死占比 0.0%，数值温和——真人实机若出现站桩被毒死再上调 dps。
# 最终圈 16% 矩形为 234×113，完整包住充能带(200×90)——缩圈即催大招。
ZONE_PHASES = [
    {"announce": 6,  "start": 8,  "end": 26, "scale": .70, "dps": 3},
    {"announce": 26, "start": 32, "end": 48, "scale": .48, "dps": 6},
    {"announce": 48, "start": 53, "end": 66, "scale": .30, "dps": 10},
    {"announce": 66, "start": 70, "end": 80, "scale": .16, "dps": 15},
]
SHRINK_FINAL_SCALE = .16  # 决赛圈占比，80s 起锁定到回合结束

SPAWNS = [(175 + 245 * col + (row % 2) * 12, 112 + 145 * row)
          for row in range(5) for col in range(6)]
MODE_LABELS = {"join": "进退房间", "move": "同步移动", "combat": "命中练习",
               "ready": "等待全员准备", "match": "全班对战"}
# 角色配置：前 3 项保持原样（名字/流派/颜色），第 4 项为武器与技能参数。
# 前 6 人沿用旧 4 种技能原语 + 6 种大招方案；后 10 人使用独立 passive/kind 字段，
# 机制全部由 rules/hero_abilities.py 结算，与旧 6 人不共用技能池。
# 所有技能数值均为 [PLACEHOLDER]，验证路径见 hero-weapon-skill-list.md 第 4 节。
# weapon 偏移：radius/damage/cooldown 为加法，speed/knockback 为乘数。
# skill 原语：guard 免伤并蓄反击 / reach 放大攻击半径 / rapid 降冷却降伤害 / burst 增伤改移速。
# 大招方案 A（全 [PLACEHOLDER]，见 ultimate-option-matrix.md）：
#   六个大招按「决策类型」区分，不再全是「选方向→冲」。
#   scheme: reflect=招架反伤 / trail=路径留痕 / charge=蓄力破甲 /
#           roll=多段翻滚 / throw=抓人投掷 / mark=命中标记。
#   方向由玩家当前 WASD 输入决定，无输入则用 last_direction。服务端权威结算。
ROLES = [
    ("梁小岚", "中国功夫", "#62baff", {
        "weapon": {"name": "长棍", "radius": 10, "damage": -2, "cooldown": 0, "speed": 1.0, "knockback": 1.0},
        "skill": {"kind": "guard", "name": "金钟罩", "desc": "0.4s 免伤，挡下后反击 +18",
                  "cooldown": 5.0, "duration": 0.4, "value": 18,
                  "ultimate": {"name": "金钟罩·反弹", "desc": "1.2s 招架，被击中时弹开对手并反伤",
                               "duration": 1.2, "value": 35, "scheme": "reflect",
                               "reflect_push": 2.0}},
    }),
    ("阿迪", "印度·Kalari", "#ff8c79", {
        "weapon": {"name": "双刀", "radius": 25, "damage": 0, "cooldown": 0.05, "speed": 1.0, "knockback": 1.0},
        "skill": {"kind": "reach", "name": "蛇形步", "desc": "1.5s 内攻击距离大幅延长",
                  "cooldown": 6.0, "duration": 1.5, "value": 23,
                  "ultimate": {"name": "刀阵·留痕", "desc": "突进并在路径留下刀痕，踩中者受伤",
                               "duration": 2.5, "value": 60, "scheme": "trail",
                               "dash_dist": 260, "dash_reach": 30, "dash_mode": "through",
                               "trail_life": 2.0, "trail_damage": 45, "trail_tick": .5}},
    }),
    ("杰登", "美国·拳击", "#ffd275", {
        "weapon": {"name": "铁指虎", "radius": -8, "damage": 0, "cooldown": -0.08, "speed": 1.0, "knockback": 1.0},
        "skill": {"kind": "rapid", "name": "连打", "desc": "2s 内出拳更快，单发伤害降低",
                  "cooldown": 8.0, "duration": 2.0, "value": 0.28, "penalty": -8,
                  "ultimate": {"name": "重拳·破甲", "desc": "原地蓄力 0.8s，伤害随蓄力增长并破防",
                               "duration": 2.5, "value": 0.18, "penalty": 0, "lock": True,
                               "scheme": "charge", "charge_full": .8,
                               "charge_min": 60, "charge_max": 140}},
    }),
    ("露娜", "巴西·卡波耶拉", "#6ee0ae", {
        "weapon": {"name": "短鞭", "radius": 0, "damage": -4, "cooldown": 0, "speed": 1.04, "knockback": 1.0},
        "skill": {"kind": "burst", "name": "回旋踢", "desc": "1.2s 内伤害与移速提升",
                  "cooldown": 6.0, "duration": 1.2, "value": 14, "speed": 1.3,
                  "ultimate": {"name": "翻滚·连踢", "desc": "三次翻滚，每次按 WASD 改方向，踢中路径对手",
                               "duration": 2.0, "value": 30, "speed": 1.2, "scheme": "roll",
                               "roll_count": 3, "roll_dist": 95, "roll_gap": .22,
                               "roll_reach": 30, "roll_damage": 26}},
    }),
    ("火面", "墨西哥·摔角", "#c69cff", {
        "weapon": {"name": "链锤", "radius": 0, "damage": -3, "cooldown": 0, "speed": 1.0, "knockback": 1.4},
        "skill": {"kind": "burst", "name": "冲撞", "desc": "1s 内击退翻倍，移速下降",
                  "cooldown": 6.0, "duration": 1.0, "value": 6, "speed": 0.8, "knockback": 2.0,
                  "ultimate": {"name": "抱摔·投掷", "desc": "抓住最近对手，扔向另一名对手，两人同伤",
                               "duration": 1.5, "value": 15, "speed": 0.9, "knockback": 3.0,
                               "scheme": "throw", "grab_range": 75, "throw_range": 240,
                               "throw_damage": 45, "grab_time": .6}},
    }),
    ("娜琳", "泰国·泰拳", "#43dce8", {
        "weapon": {"name": "短匕", "radius": -12, "damage": 8, "cooldown": 0, "speed": 1.0, "knockback": 1.0},
        "skill": {"kind": "burst", "name": "肘击", "desc": "1.5s 内伤害提升，移速下降",
                  "cooldown": 7.0, "duration": 1.5, "value": 20, "speed": 0.7,
                  "ultimate": {"name": "肘击·标记", "desc": "冲膝命中挂标记，标记期间受伤 +50%",
                               "duration": 2.0, "value": 40, "speed": 0.85, "pierce_def": True,
                               "scheme": "mark", "dash_dist": 160, "dash_reach": 30,
                               "dash_mode": "through", "mark_life": 3.0, "mark_bonus": 1.5}},
    }),
    # ---- 新增 10 人：每人一套全新「触发式被动 + 全新 Q 大招」，与原 6 人机制不同。----
    # passive 与 ultimate 用独立字段，避免和旧版 kind/scheme 冲突；全部服务端权威结算。
    ("健太郎", "日本·空手道", "#dceaff", {
        "weapon": {"name": "木刀", "radius": -6, "damage": 6, "cooldown": 0, "speed": 1.0, "knockback": 1.0},
        "skill": {
            "passive": {"kind": "riposte", "name": "闪身反击", "desc": "闪避后 1.2s 内下次攻击破防并 +18",
                        "duration": 1.2, "bonus": 18},
            "ultimate": {"name": "止息·定身", "desc": "半径 140 内敌人定身 1.4s，不造成伤害",
                         "kind": "freeze", "duration": 1.4, "radius": 140, "stun": 1.4},
        },
    }),
    ("敏智", "韩国·跆拳道", "#ff8fd0", {
        "weapon": {"name": "铁扇", "radius": 14, "damage": -2, "cooldown": 0.03, "speed": 1.02, "knockback": 1.0},
        "skill": {
            "passive": {"kind": "momentum", "name": "助跑势能", "desc": "持续移动积攒伤害，最多 +20，停下即衰减",
                        "max": 20, "rate": 12},
            "ultimate": {"name": "瞬影踢", "desc": "闪到最近敌人身后并立即踢击，造成 45 伤害",
                         "kind": "blink", "duration": 0.8, "range": 280, "back": 62, "damage": 45},
        },
    }),
    ("阿列克谢", "俄罗斯·桑博", "#ff6b5b", {
        "weapon": {"name": "抓钩", "radius": -10, "damage": 4, "cooldown": 0, "speed": 0.98, "knockback": 1.2},
        "skill": {
            "passive": {"kind": "pull", "name": "擒抱拉拽", "desc": "命中时把目标拉近而非击退，打断其后撤",
                        "pull": 1.0},
            "ultimate": {"name": "漩涡摔", "desc": "把 220 内敌人拉到身边，短硬直并各受 20 伤害",
                         "kind": "vortex", "duration": 1.2, "radius": 220, "damage": 20,
                         "stun": .5, "keep": 54},
        },
    }),
    ("阿米尔", "土耳其·油摔", "#ffae57", {
        "weapon": {"name": "油摔带", "radius": -8, "damage": 2, "cooldown": 0, "speed": 0.96, "knockback": 1.6},
        "skill": {
            "passive": {"kind": "lifesteal", "name": "以战养战", "desc": "每次命中回复 7 HP，上限 100",
                        "heal": 7},
            "ultimate": {"name": "油摔震地", "desc": "半径 120 内敌人受 40 伤害并被强力击退",
                         "kind": "quake", "duration": 1.0, "radius": 120, "damage": 40,
                         "push": 3.0, "stun": .6},
        },
    }),
    ("玛丽亚", "法国·萨瓦特", "#8fa9ff", {
        "weapon": {"name": "手杖", "radius": 8, "damage": -2, "cooldown": 0, "speed": 1.06, "knockback": 1.0},
        "skill": {
            "passive": {"kind": "combo", "name": "三连踢", "desc": "1.5s 内连续命中同一目标 3 次，第三下 +16",
                        "threshold": 3, "bonus": 16, "window": 1.5},
            "ultimate": {"name": "萨瓦特狂攻", "desc": "3s 内攻速 ×0.5、移速 ×1.25，命中回 6 HP",
                         "kind": "frenzy", "duration": 3.0, "heal": 6,
                         "cd_factor": .5, "speed": 1.25},
        },
    }),
    ("巴图", "蒙古·搏克", "#d4a05b", {
        "weapon": {"name": "骨柄短刀", "radius": -14, "damage": 10, "cooldown": 0.04, "speed": 0.94, "knockback": 1.3},
        "skill": {
            "passive": {"kind": "shockwave", "name": "震地靠", "desc": "每第 3 次命中溅射周围 90 内敌人 12 伤害",
                        "threshold": 3, "radius": 90, "damage": 12},
            "ultimate": {"name": "绊摔陷阱", "desc": "脚下放置陷阱 2.5s，踩中者受 30 伤害并定身 1s",
                         "kind": "trap", "duration": 2.5, "life": 2.5, "radius": 42,
                         "damage": 30, "stun": 1.0},
        },
    }),
    ("卡利", "菲律宾·Arnis", "#ff9f68", {
        "weapon": {"name": "短棍", "radius": 18, "damage": -4, "cooldown": 0, "speed": 1.0, "knockback": 1.0},
        "skill": {
            "passive": {"kind": "backstab", "name": "绕后棍扫", "desc": "从目标背后攻击时额外造成 14 伤害",
                        "bonus": 14},
            "ultimate": {"name": "棍影连锁", "desc": "依次弹射命中最多 3 名敌人，各受 34 伤害",
                         "kind": "chain", "duration": 1.2, "range": 260, "jumps": 3,
                         "damage": 34},
        },
    }),
    ("阿尤", "印尼·班卡西拉", "#ff6fa8", {
        "weapon": {"name": "克里斯短剑", "radius": -10, "damage": 7, "cooldown": -0.02, "speed": 1.0, "knockback": 1.0},
        "skill": {
            "passive": {"kind": "slow", "name": "缠肘锁速", "desc": "命中使目标 1.2s 内移速 ×0.6",
                        "duration": 1.2, "factor": 0.6},
            "ultimate": {"name": "影分身", "desc": "2.5s 内下一次针对你的攻击必定落空",
                         "kind": "clone", "duration": 2.5},
        },
    }),
    ("丹妮尔", "以色列·Krav Maga", "#a3d36b", {
        "weapon": {"name": "战术匕首", "radius": -4, "damage": 3, "cooldown": -0.03, "speed": 1.08, "knockback": 1.0},
        "skill": {
            "passive": {"kind": "desperation", "name": "绝境反击", "desc": "HP 低于 40 时伤害 +25%、移速 ×1.15",
                        "threshold": 40, "bonus": 0.25, "speed": 1.15},
            "ultimate": {"name": "夺能压制", "desc": "最近敌人受 25 伤害，你偷取其能量并缩短 Q 冷却 6s",
                         "kind": "steal", "duration": 1.2, "range": 240, "damage": 25,
                         "energy": 2, "cd_reduce": 6.0},
        },
    }),
    ("陈小梅", "中国·咏春", "#ff5f8d", {
        "weapon": {"name": "八斩刀", "radius": -12, "damage": 9, "cooldown": -0.06, "speed": 1.0, "knockback": 0.9},
        "skill": {
            "passive": {"kind": "chain", "name": "黏手连打", "desc": "命中后 1s 内下次攻击自动溅射另一名敌人 18 伤害",
                        "damage": 18, "range": 130, "window": 1.0},
            "ultimate": {"name": "群战之心", "desc": "治疗自己与 150 内队友 25 HP，并给队友 1s 护盾",
                         "kind": "rally", "duration": 1.2, "radius": 150,
                         "heal": 25, "shield": 1.0},
        },
    }),
]

# 新 10 人的手持武器贴图（下标 6–15，顺序与 ROLES 一一对应）。
# ax / ay：256×256 原图中的握把锚点，绘制时该点落在角色手上。
# size：绘制到画布上的整张贴图尺寸（像素）；rot：握持时的额外旋转（弧度）。
# 铁扇原图扇面向上，旋转 +90° 后指向右手前方。
WEAPON_ART = {
    6:  {"name": "木刀",     "ax": 60,  "ay": 128, "size": 54, "rot": 0},
    7:  {"name": "铁扇",     "ax": 130, "ay": 175, "size": 44, "rot": 1.5708},
    8:  {"name": "抓钩",     "ax": 150, "ay": 128, "size": 50, "rot": -1.5708},
    9:  {"name": "油摔带",   "ax": 115, "ay": 105, "size": 48, "rot": -1.5708},
    10: {"name": "手杖",     "ax": 70,  "ay": 128, "size": 54, "rot": 0},
    11: {"name": "骨柄短刀", "ax": 85,  "ay": 128, "size": 50, "rot": 0},
    12: {"name": "短棍",     "ax": 110, "ay": 128, "size": 48, "rot": 0},
    13: {"name": "克里斯短剑", "ax": 70, "ay": 128, "size": 50, "rot": 0},
    14: {"name": "战术匕首", "ax": 75,  "ay": 128, "size": 48, "rot": 0},
    15: {"name": "八斩刀",   "ax": 70,  "ay": 128, "size": 48, "rot": 0},
}

# 立绘默认朝向基准，和 ROLES 一一对应（下标 0–15）。
# 素材是混着画的：多数角色原图朝右，但 #2/#7/#10/#11/#12/#13/#14 原图朝左。
# 渲染时用 scale(facing * baseFacing) 让所有人统一跟随操作方向：
#   baseFacing = +1 → 原图已朝右，facing=1(右移) 不翻转即朝右；
#   baseFacing = -1 → 原图朝左，facing=1(右移) 水平翻转后才朝右。
# 武器挂点同理乘 baseFacing，保证武器始终落在面朝方向那只手上。
BASE_FACING = [1, 1, -1, 1, 1, 1, 1, -1, 1, 1, -1, -1, -1, -1, -1, 1]


TEAMS = {i: f"第 {i} 组" for i in range(1,7)}
TEAM_CAPACITY = 5

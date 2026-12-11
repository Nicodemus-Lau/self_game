# 测试报告｜16 英雄完整对战系统：战斗、道具、缩圈、教学与结算

| 项目 | 填写 |
| --- | --- |
| 学生姓名、班级和 GitHub 账号 | 李远志 / 软件技术2502班 / [liyuanzhi-xiaoli](https://github.com/liyuanzhi-xiaoli) |
| 测试日期、功能提交号和分支 | 2026-12-11；分支 `feature/liyuanzhi-battle`（基于上游 `develop`） |
| 系统、浏览器版本 | Windows；Chrome 157（无头自动化验证）；1600×806 画布 |
| 测试模式与参与端数 | 本机 Python 自检 23 项；HTTP 双客户端接口测试；本机两端 + 教师台真浏览器操作 |
| 改动内容与涉及文件 | 见下方「涉及文件」表格 |

## 涉及文件

| 文件 | 改动 |
| --- | --- |
| config.py | 16 英雄配置（ROLES 16 项）、10 把专属武器挂点（WEAPON_ART）、16 项立绘朝向基准（BASE_FACING）；20 秒保底冷却与 8 秒缩减下限；命中硬直、击退、无敌与复活参数；缩圈四阶段、充能带、团队占点与数值校准常量 |
| player.py | 每角色独立血量/攻防；能量、护盾、破甲、连击、加速、复活状态；新 10 人专属被动与大招状态；大招释放与状态清理 |
| room.py | 五阶段教学调度（等待 / 准备 / 开赛 / 对战 / 结算）、全员准备与强制开赛、MVP 结算与再来一局；多模式回合、击退/硬直/无敌判定；16 人 roster 下发 |
| rules/combat.py | 统一伤害管线：正面扇形判定、倍率、破甲、护盾、反伤、击退与攻击路径判定；新被动（吸血/减速/拉近/闪身反击）生效 |
| rules/ultimates.py | 新增并扩展：16 英雄差异化大招的持续机制（反伤、刀痕、蓄力、翻滚、抓取投掷、标记，及新 10 人专属大招） |
| rules/shrink.py | 新增：四阶段缩圈、预告圈、圈外伤害、最终圈与回合重置 |
| rules/zones.py | 新增：加速带、充能带与团队占点计分；站立与硬直期间不充能 |
| rules/trails.py | 新增：大招路径上的持续伤害刀痕 |
| rules/errors.py | 新增：同类异常时间窗节流，防止事件流刷屏 |
| rules/loot.py | 随机宝箱刷新、两击变武器、武器拾取与加成、重生清除 |
| rules/features.py | 注册缩圈、地形带、刀痕等机制 |
| scripts/calibrate.py | 新增：无界面 50 局数值校准脚本与多项指标统计 |
| audio.js | 新增：零素材程序化音效，专属音色与服务端 fx id 去重 |
| game.html / game.js / render.js / feature_views.js / style.css | 16 招专属特效、能量/冷却条、缩圈与地形带绘制、教师台与观战页入口；新 16 人武器握持与打击特效 |
| server.py / web.py | 教学阶段、准备状态、MVP 结算与再来一局的 HTTP 接口；异常节流接入 |
| verify.py | 23 项回归自检（含 16 人素材、新被动、新大招专属特效） |
| assets/ | 16 人 × 4 帧平A + 新 10 人 × 4 帧大招，共 96 张 96×64 RGBA 动画帧 |
| README.md / test-reports/liyuanzhi-battle-system.md | 贡献者索引与本报告 |

## 基础自检

- 执行命令：`.\runtime\python.exe -X utf8 verify.py`（仓库自带 runtime；含 PIL 的系统 Python 同样通过）
- 结果：`Ran 23 tests` → `OK`，23/23 通过。
- 教师台与学生端：真浏览器验证通过，教师台、观战页、玩家端均可打开并操作，控制台 0 报错。

## 用例记录

| 编号 | 类型 | 前置条件与复现步骤 | 预期结果 | 实测结果 | 状态 | 证据链接 |
| --- | --- | --- | --- | --- | --- | --- |
| T01 | 正常 | 进入对战，运行 `test_all_roles_have_sprite_and_valid_skill_contract`、`test_new_passives_really_change_combat`、`test_new_ultimates_cast_and_emit_own_effect`、`test_six_ultimate_schemes_a` | 16 人都有素材与合法技能契约；新被动真实改变战斗；新大招各自产生专属特效 | 全部通过；96 帧加载正常；16 人同场放大招 0 报错 | 通过 | `verify.py` 同名用例 |
| T02 | 边界 | 运行 `test_shrink_phases_damage_and_final_circle`、`test_speed_floor_and_zone_multiplier`、`test_error_throttle_and_two_stage_timeout`、`test_knockback_respects_arena_bounds` | 缩圈分阶段且圈外受伤；移速有下限；异常被节流；击退不越界 | 四项用例全部通过 | 通过 | `verify.py` 同名用例 |
| T03 | 双端同步 | 运行 `test_room_capacity_and_http`；本机两端 + 教师台真浏览器同时连接 | 两端读取同一房间状态与版本号一致 | 用例通过；真浏览器两端角色、积分、缩圈显示一致 | 通过 | `verify.py::test_room_capacity_and_http` |
| T04 | 相关回归 | 运行 `test_crates_team_score_and_round`、`test_energy_orbs_and_death_halving`、`test_invuln_knockback_stun_and_spawn_reset`、`test_attack_with_all_features_does_not_crash`、`test_ready_join_leave_and_mvp` | 宝箱/武器/小组积分、能量球、无敌硬直击退、复活重置、准备开赛与 MVP 不被新机制破坏 | 五项用例全部通过 | 通过 | `verify.py` 同名用例 |
| T05 | 数值校准 | `.\runtime\python.exe -X utf8 scripts/calibrate.py 50`（50 局 × 90s × 10 人，种子 20261209） | 各项指标落在目标区间 | 首大招 15.5s（8–18）OK；每人每场大招 4.0 次（3.9–8）OK；缩圈致死 1.7%（≤20）OK；武器拾取率下降 −2.8%（≤40）OK；占点分事件 6.0 次/局（≤8）OK | 通过 | `scripts/calibrate.py` 输出；原始计数：缩圈致死 30 / 命中致死 1766 |
| T06 | 动画帧 | 浏览器逐帧加载 96 张动画帧；真浏览器触发平A与大招 | 全部 96×64 RGBA、无空帧、加载成功；攻击/大招特效出现且 0 报错 | 96/96 帧加载成功；平A attack 特效 707 次、hit 579 次、HP 下降 218 次；大招 10 人同放、0 报错 | 通过 | `01_生成工具/帧图总览生成器.py`；浏览器实测 |

## 数值校准

`scripts/calibrate.py 50`（50 局 × 90s × 10 人，种子 20261209）：

- 首大招 15.5s（区间 8–18）OK
- 每人每场大招 4.0 次（3.9–8）OK
- 缩圈致死占比 1.7%（≤20）OK
- 武器拾取率下降 −2.8%（≤40）OK
- 占点分事件 6.0 次/局（≤8）OK
- 原始计数：缩圈致死 30 / 命中致死 1766；武器拾取实验 14.10/局、对照 13.71/局；能量球拾取 4.1/局
- 对照实验（关闭能量球）有 1 局校准脚本自身异常 `ValueError: not enough values to unpack`，实验组 0 异常，指标判定不受影响；已记录待修。

## 已知问题与复测

- 未执行真实路由器双机与手机浏览器人工验证：当前环境只有本机；接口级双客户端同步已由 T03 覆盖，网络层与真机手感结论需课堂实测补充。
- 数值校准使用启发式 bot，不是真人操作的复刻；bot 在充能带会原地抖动充能，因此「首大招时间」是下界、「每场大招次数」接近上界，判读需留余量。
- 程序化音效遵守浏览器自动播放策略，需首次用户手势后解锁；未做真机听感与音量舒适度人工确认。
- 本次为基于 `develop` 的整包功能移植：上游仓库其他文件均保留，未删除任何文件；核心战斗/房间/前端文件采用本人在课堂基础版（`main`）上完成的版本，相对 `develop` 表现为整体改写。请老师按「整包替换」审查，如需语义级合并再按意见拆改。

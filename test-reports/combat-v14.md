# 测试报告｜连击、见切、连胜与熔岩喷发（combat-v14）

> **后续更正（combat-v16）**：应要求移除熔岩喷发，`rules/hazards.py` 已删除，改为中央「能量核心」；本报告的熔岩部分仅保留为当时试验记录，当前游戏内没有熔岩。

| 项目 | 填写 |
| --- | --- |
| 测试日期、分支 | 2026-12-11；`main`（在 combat-v13 之上） |
| 系统与浏览器 | Windows 11；`runtime/python.exe` 3.12.14；Edge 158（无头 + CDP，桌面 1600×1000） |
| 改动文件 | `rules/{combat,weapons,buffs,hazards}.py`、`room.py`、`server.py`、`render.js`、`feature_views.js`、`game.js`、`verify.py`、README、开课指南 |
| 参与端数 | 本地自动化 16 用例；桌面单机；熔岩视觉截图 |

## 本轮新增

1. **连击**：命中叠 `combo`（2.4 秒、最多 9 层），3/6/9 层发金色里程碑、回 2 大招能量；HUD 显示连击层数。
2. **见切（完美闪避）**：敌方投射物贴脸飞来时按 K，触发 `perfect`：+8 能量、缩短闪避冷却，画青金色闪环。
3. **连胜**：连续击倒不阵亡叠 `streak`；3 层起脚下橙色火环，成为赏金目标；终结 3 连胜以上奖励 +10 能量。
4. **熔岩喷发**：正式 match 每 14 秒左右先出现 1.2 秒预警圈，再喷发 1.4 秒；圈内伤害 + 击退。最后 30 秒「熔岩狂暴」：更密、更大、更疼。测试/教学 combat 默认关闭。

## 基础自检

- `verify.py` → **16 个用例全部通过**（新增 `test_combo_streak_perfect_and_hazard`）。
- `node --check game.js / render.js / feature_views.js / fighter_model.js` 通过。
- 熔岩实机：90 秒 match 在 14 秒出现 `warn` 圈，1.2 秒后进入 `active` 火柱；截图无控制台 error。
- 服务器快照：`features.hazards = {vents, sudden, next}`；客户端 `drawFeatures` 读取。
- 完美闪避自动化：近距离来箭 → `perfect` buff、能量 +8、闪避冷却缩短、`perfect_dodge` 特效。
- 连击/连胜自动化：3 次命中 → combo 层数 ≥3 且发 `combo`；击杀 → `streak` 层数 ≥1。
- 熔岩自动化：预警后喷发，圈内玩家掉血，快照 vents 存在。
- 默认测试 Arena 关闭熔岩，`make_features()` 的规则列表保持 `loot/weapons/skills/upgrades`，不破坏原有回归。

## 用例记录

| 编号 | 类型 | 步骤 | 预期 | 实测 | 状态 |
| --- | --- | --- | --- | --- | --- |
| T01 | 正常 | 连续命中 3 次 | 连击里程碑、回能量 | combo 层数 ≥3；`combo` 特效；能量增加 | 通过 |
| T02 | 边界 | 停手超过 2.4 秒 | 连击断 | buff 到期；再命中从 1 层开始 | 通过 |
| T03 | 正常 | 击杀对手 | 获得连胜 | `streak` buff、`streak` 特效 | 通过 |
| T04 | 正常 | 终结 3 连胜对手 | 赏金 +10 能量 | `bounty` 事件/特效；能量增加 | 通过 |
| T05 | 正常 | 来箭贴脸按 K | 见切 | `perfect` buff、+8 能量、dash_ready 缩短、特效 | 通过 |
| T06 | 边界 | 近处但没有朝自己飞的弹 | 不触发见切 | dot 检查为负，无 perfect | 通过 |
| T07 | 正常 | match 等待 14 秒 | 预警圈 | `features.hazards.vents` warn；截图 | 通过 |
| T08 | 正常 | 预警后 1.2 秒 | 喷发火柱 + 伤害 | active 快照；圈内玩家掉血 | 通过 |
| T09 | 正常 | 最后 30 秒 | 熔岩狂暴 | `sudden=true`；频率/半径/伤害提升 | 通过 |
| T10 | 回归 | 原有武器/技能/强化/手机 | 行为不变 | 16 用例全绿；桌面 0 error | 通过 |
| T11 | 双端同步 | 两台真机 + 教师台 | 同一熔岩/连胜/见切 | 未执行（需要课堂环境） | 未执行 |

## 参数速查

| 项目 | 值 | 位置 |
| --- | --- | --- |
| 连击窗口 / 上限 | 2.4 秒 / 9 层 | `rules/combat.py` |
| 连击奖励 | 3/6/9 层 +2 能量 | `rules/combat.py` |
| 见切触发 | 投射物 ≤130、正在飞来 | `rules/weapons.py` |
| 见切奖励 | +8 能量、闪避冷却缩至 0.15 秒 | `rules/weapons.py` |
| 连胜 | 持续到阵亡；3 层火环 | `rules/combat.py` / `render.js` |
| 熔岩 | 14 秒首喷、17 秒间隔；狂暴 8 秒 | `rules/hazards.py` |
| 熔岩伤害 | 普通 12 / 狂暴 18 | `rules/hazards.py` |
| 熔岩半径 | 66 / 80 | `rules/hazards.py` |

## 截图

- 熔岩预警/喷发截图已随 v16 移除熔岩一并删除；当前玩法见 `combat-v16.md` 的能量核心。

## 已知问题与复测

- 两台真机 + 教师台同步未执行；熔岩位置是随机的，课堂最好先用 90 秒 match 预演一次。
- 熔岩伤害是真实伤害，不经过护甲/格挡；如果课堂觉得太痛，改 `rules/hazards.py` 的 `damage` 即可。
- 连击目前只给能量和视觉，不直接加伤害，避免破坏武器/技能已有数值；如果希望更爽可以把 3/6/9 层改成伤害加成。
- 见切只识别投射物，不识别近战挥击；近战闪避仍靠原有 0.35 秒无敌窗口。

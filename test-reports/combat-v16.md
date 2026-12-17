# 测试报告｜三选一遮挡修复 + 能量核心（combat-v16）

| 项目 | 填写 |
| --- | --- |
| 测试日期、分支 | 2026-12-11；`main`（combat-v16） |
| 系统与浏览器 | Windows 11；`runtime/python.exe` 3.12.14；Edge 158（无头 + CDP，桌面 1600×1000） |
| 改动 | `style.css` 三选一上移；删除 `rules/hazards.py`；新增 `rules/core.py`；`room.py/server.py` 接入核心；`feature_views.js` 绘制金圈 |
| 参与端数 | 本地自动化 16 用例；桌面单机；三选一/核心截图 |

## 1. 三选一不再被底栏挡住

- `.upgrade-offer` 从 `bottom:10px` 上移到 **78px**，`z-index 7` 高于 `.loadout` 的 6。
- 实测：1600×1000 下三选一 `bottom=816`、装备栏 `top=821.5`，**不重叠**；卡片完整显示。
- 手机横屏仍保留 `bottom:112px` 的独立布局。

## 2. 移除熔岩喷发

- 删除 `rules/hazards.py`。
- `room.py` / `server.py` 不再创建或 tick 熔岩。
- `features.hazards` 不再下发；前端 `drawHazards` 已删除。
- 历史 v14 报告保留并标注“已移除”。

## 3. 新玩法：能量核心

- 正式 match 第 16 秒首次在中央出现，之后约每 26 秒一次，持续 11 秒。
- 最后 30 秒：持续 14 秒、间隔 18 秒，更频繁。
- 站进金圈：每秒 **+4.5 大招能量**，并获得 0.4 秒「聚能」移速 +8%。
- 不造成任何伤害，只把玩家往中央引，制造争夺和团战。
- 快照：`features.core = {active,t,next,x,y,radius}`；前端画金色符文圈、上升光点和「能量核心」。
- 服务端默认 `Arena()` 不开启核心（`core=False`），测试与课堂 combat 演示不受影响；正式 `server.py` 用 `core=True`。

## 4. 基础自检

- `verify.py` → **16 个用例全部通过**（新增核心回能/聚能断言）。
- `node --check render.js / feature_views.js / game.js` 通过。
- 三选一实测布局：`overlap=false`。
- 能量核心实机：`active=true, t=11, x=800, y=371, radius=92`；截图无控制台 error。
- 原角色 PNG 模型与 v15 一致，没有换模。

## 5. 截图

- `screenshots/combat-v16-upgrade.png`：三选一完整显示在装备栏上方。
- `screenshots/combat-v16-core.png`：场地中央「能量核心」金圈。

## 6. 已知问题

- 两台真机 + 教师台同步未执行。
- 核心只在正式 match 出现；`combat` 教学模式不会出现（避免公开课演示被资源点干扰）。
- 核心回能对所有人开放，强队滚雪球更快；如果课堂觉得差距过大，可把 `rules/core.py` 的 `4.5` 调到 3 或缩短持续时间。

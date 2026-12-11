# 测试报告｜12 把武器建模与被动 + 12 套技能动画（combat-v4）

| 项目 | 填写 |
| --- | --- |
| 学生姓名、班级和 GitHub 账号 | AI 协作实现，待课堂小组认领与复测 |
| 测试日期、功能提交号和分支 | 2026-12-11；`combat-v4` 工作区（在 `fcf0b87` C 批之上）；`main` |
| 系统、浏览器版本 | Windows；`runtime/python.exe` 3.12；Microsoft Edge（无头模式截图核对） |
| 测试模式与参与端数 | 本地自动化 8 用例；四实体演示房间 + 无头浏览器截图；教师台与双学生机待课堂联调 |
| 改动内容与涉及文件 | `config.py`、`player.py`、`room.py`、`web.py`、`server.py`、`game.html`、`game.js`、`render.js`、`style.css`、`feature_views.js`、`rules/{combat,loot,weapons,skills,features}.py`、`verify.py`、`README.md` |

## 本轮要解决的问题

学生反馈上一版「技能没有体现、武器没有拿在手里、木桩太假、掉落不看节奏」，本轮按五条要求重做：

1. 每个技能有独立动画和独立伤害数字；
2. 每把武器都有建模，角色真的拿在手里；
3. 远程武器可以锁敌，但被锁定的人可以闪避；
4. 去掉木桩，改成每 10 秒掉落一把随机武器；
5. 每把武器都带被动，并全部在画面和界面上体现。

## 基础自检

- `.\runtime\python.exe -X utf8 verify.py` → 8 个用例全部 `ok`（`Ran 8 tests ... OK`）。
- `node --check game.js / render.js / feature_views.js / net.js` 通过。
- 无头 Edge 截图核对：`/?codex` 图鉴页 12 把武器与 12 个技能全部列出；观战页可见手持剑/弓/锤/手里剑、挥击弧、技能动画（连环腿、听劲、摇闪、金鸡独立等）、飞行弹药、锁定准星、补给光柱与「下一次补给 0x.xs」倒计时。

## 用例记录

| 编号 | 类型 | 前置条件与复现步骤 | 预期结果 | 实测结果 | 状态 | 证据 |
| --- | --- | --- | --- | --- | --- | --- |
| T01 | 正常 | 开对战，等 3 秒后观察场上 | 不再出现木桩；每 10 秒在随机位置掉一把随机武器，右上角倒计时同步归零重计 | 自动化：`test_loot_and_weapons`（首把 3 秒、之后每 10 秒、`next` 回到 10.0、快照无 dummy）；截图核对补给光柱与倒计时 | 通过 | `verify.py::test_loot_and_weapons`、观战截图 |
| T02 | 正常 | 走到补给上 | 自动拾取并按武器表补满弹药，事件与飘字带武器名和被动名；近战清空弹药 | 自动化：拾取长弓后 `("bow", 6)`、攻击力 42、6 发后回 34；事件含 `passive` | 通过 | `verify.py::test_loot_and_weapons` |
| T03 | 正常 | 12 把武器逐一装备 | 各有独立 art；被动在伤害、距离、攻速、移速、减伤、弹药、穿透、溅射、击退上生效 | 自动化：`test_weapon_passives` 覆盖连斩/长驱/迅捷/格挡/破甲/远射/双发/穿透/击退/溅射/回收；`len({art})==12` | 通过 | `verify.py::test_weapon_passives` |
| T04 | 正常 | 手持远程武器对最近敌人出手 | 自动锁定、准星画在目标脚下、子弹朝锁定角度飞行；手里剑一次两发 | 自动化：`nearest_enemy` 角度、`locks` 坐标、`shots==2` 与 `shoot.shots==2` | 通过 | `verify.py::test_weapon_visuals_and_lock` |
| T05 | 边界 | 被锁定的目标按 K 闪避 | 0.35 秒无敌窗内子弹穿过不掉血，并画残影 +「闪避」提示 | 自动化：dash 后 `invuln_until` 提前，投射物飞过血量不变 | 通过 | `verify.py::test_weapon_visuals_and_lock` |
| T06 | 边界 | 高速投射物（标枪 1100）在 45ms 一帧内飞过目标 | 细分推进后仍命中，不穿模 | 自动化：`javelin` 45ms × 7 帧后目标掉血 | 通过 | `verify.py::test_weapon_visuals_and_lock` |
| T07 | 正常 | 12 个技能各放一次 | 12 个互不重复的 `fx` 类别，每个都有独立动画形状、颜色、技能名与伤害飘字 | 自动化：`len(fxs)==12`、`skill_chain_kick` 特效带技能名、`skill_hit` 带真实伤害；截图核对连环腿/听劲/摇闪等动画 | 通过 | `verify.py::test_skill_animations_and_hit_floats`、观战截图 |
| T08 | 相关回归 | 原加入/退出、30 人并发、同组免伤、击倒计分、3 分钟结束、强化三选一；`--no-loot` 启动 | 原行为不变；`--no-loot` 只关补给，技能/投射物/强化照常 | 自动化通过；`make_features(True)` 返回 weapons/skills/upgrades | 通过 | `verify.py::test_baseline`、`test_skills`、`test_upgrades` |
| T09 | 双端同步 | 两台学生机 + 教师台 + 观战页进同一房，一人捡武器、一人被锁定后闪避 | 四端同一 tick 看到相同武器、准星与闪避；教师台出现中文事件 | 未执行（需要课堂路由器与两台学生机） | 未执行 | — |

## 已知问题与复测

- 未执行：T09 需要课堂局域网与两台学生机；30 人 1600 宽帧率实测仍未做。本轮新增的细分投射物推进按每 14px 一步计算，单发最多几十步，实测 8 个用例总耗时 1.6 秒，冲突面很小，但 30 人满场仍需课堂复测。
- 课件 PDF/PPTX 仍写 90 秒，按任务要求未改动；课堂以页面 `03:00` 为准。
- 补给上限 6 把、落地保留 30 秒；如需更密或更稀有，改 `rules/loot.py` 顶部常量即可。

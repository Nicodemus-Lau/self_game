# 测试报告｜M47 战况播报与终局提醒

| 项目 | 填写 |
| --- | --- |
| 学生姓名、班级和 GitHub 账号 | 谭齐泽 · 软件2502 · @1325irhgurh |
| 测试日期、功能提交号和分支 | 2026-12-23 · 功能提交 `ab5def0` · 分支 `feature/m47-broadcast`（基于 `develop` 的 `24fe9bb`） |
| 系统、浏览器版本 | Windows（win32）· Microsoft Edge 159.0.4402.72（无头 `--headless=new`，`--screenshot` 抓图） |
| 测试模式与参与端数 | 本机双端：投影页 `/screen/brawl` 与玩家页 `/play` 两个独立无头 Edge 实例；另用 HTTP 两次请求模拟两个客户端读同一快照 |
| 改动内容与涉及文件 | 新增 `rules/broadcast.py`、`rules/features.py` 注册、`room.py` 增加 `on_finish` 钩子、`game.html`/`style.css`/`game.js` 播报横幅与教师台事件文案、`verify.py` 3 个用例、本报告与 4 张截图、`README.md` 索引 |

## 基础自检

- 执行命令与结果：`.\runtime\python.exe -X utf8 verify.py` → `Ran 160 tests`、`OK`（约 12s）。原有 157 项全部通过，新增 3 项覆盖正常时点、边界与双端同步。
- 语法检查：工作区全部 `.js` 文件 `node --check` 通过；`*.py`、`rules/*.py`、`skills/*.py` 全部 `py_compile` 通过。
- 教师台与学生端是否正常打开：正常。`/teacher` 需教师登录（符合原有鉴权）；`/play` 与 `/screen/brawl` 均返回含 `broadcast`、`broadcast-kind`、`broadcast-text`、`broadcast-progress` 四个节点的页面；`/api/state` 的 `features` 含 `broadcast` 键，`/game.js` 含 `renderBroadcast()` 与 `broadcast` 事件文案，`/style.css` 含三色横幅样式。
- 验收夹具：为便于观察关键时点，用临时脚本把回合结束时间拉近到 24 秒并循环开局（`test-reports/` 之外的本机临时文件，未提交），实际游戏规则未修改；正式回合为 120 秒且支持教师自定义时长，30 秒与 10 秒时点在 `config.MATCH_SECONDS` 下同样成立。

## 用例记录

| 编号 | 类型 | 前置条件与复现步骤 | 预期结果 | 实测结果 | 状态 | 证据链接 |
| --- | --- | --- | --- | --- | --- | --- |
| T01 | 正常 | 教师台开一局「全班对战」，观察剩余 30 秒、10 秒两个时点，并让两个小组同分；终局观察提醒 | 服务端在剩余 30 秒、10 秒各播报一次；新出现并列第一时播报「比分追平」，持续并列不重复；终局播报领先小组与得分 | 夹具一轮内三次播报依次为「距本轮结束还有 30 秒」（`seconds=24`）、「距本轮结束还有 10 秒」（`seconds=10`）、「本轮结束 · 本轮没有产生小组得分」（`seconds=0`）；教师台事件日志出现对应 `broadcast` 事件；自动用例验证持续并列不重复、终局只发一次、有得分时给出「第 1 组以 1 分领先」 | 通过 | [30 秒横幅](./m47-broadcast-30s.jpg) · [10 秒横幅](./m47-broadcast-10s.jpg) · [终局横幅](./m47-broadcast-end.jpg) |
| T02 | 边界 | 横幅显示 3.6 秒后；全程无人得分直接终局；教师点「开始 90 秒对战」重开一局 | 普通横幅到期回收；无人得分给出明确结论；重开清空上一局时点、追平状态与横幅，新局时点可再次触发 | `step(64.0)` 后 `features.broadcast` 为 `{}`；无人得分终局文案为「本轮结束 · 本轮没有产生小组得分」；`set_mode` 后快照为 `{}`、`announced` 为空，下一局剩余 30 秒时再次播报 | 通过 | `verify.py::test_broadcast_milestones_tie_and_reset`、`verify.py::test_broadcast_end_without_score` |
| T03 | 双端同步 | 投影页与玩家页同时打开，抓取同一时刻的 `/api/state` 与页面横幅文本 | 两端读同一份 `features.broadcast` 快照（`id`/`kind`/`text`/`remaining` 相同），横幅文本与标签一致 | HTTP 两次请求返回完全相同的 `broadcast` 对象（`text=距本轮结束还有 30 秒`、`remaining=3.6`）；教师登录后 `/api/log` 首条为 `broadcast`；投影页与玩家页在同一时点均显示「距本轮结束还有 30 秒」，教师台事件日志同样可读到播报 | 通过 | `verify.py::test_broadcast_two_clients_same_banner`、[投影页](./m47-broadcast-30s.jpg) · [玩家页](./m47-broadcast-player.jpg) |
| T04 | 相关回归 | 运行原有 157 项用例；检查 `make_features`、`--no-crates`、`players` 快照列数；观察与 develop 已有「最后 10 秒」大倒数的叠加显示 | 原有机制不受影响，两套 10 秒提示互不遮挡 | 原有 157 项全通过；`BroadcastRule` 追加在 `BoostRule` 之后，`--no-crates` 仍只关闭箱子；`players` 快照列数不变，新增的只是 `features.broadcast` 键；10 秒横幅位于「最后 10 秒」倒数下方，无重叠（见 10 秒截图） | 通过 | `verify.py` 基础自检输出、[10 秒横幅](./m47-broadcast-10s.jpg) |

## 已知问题与复测

- 两端横幅切换存在约 0.13 秒的先后：各页面按自己的轮询间隔刷新 DOM，属于既有轮询机制。公共时点由服务端统一判定并写入同一份快照，不依赖各端本地计时；等一个完整轮询周期后两端文本与快照完全一致（T03 复测通过）。
- 播报横幅在终局后保留到下一局开始，便于课堂投影看结果；`set_mode` 会清除，不会出现「重开遗留旧提示」。
- 玩家页截图在未加入角色时抓取，横幅会盖住部分登录浮层；已加入角色的玩家看不到该浮层，公共播报对所有在场/未入场页面一致可见，不影响功能判定。
- 未执行：真实路由器双机测试。本次为本机双端（两个独立无头浏览器实例）验证，按测试流程说明「双机网络结论应来自实际双机测试」，故不据此下双机结论；课堂联机时建议补一次同路由器双机复测。
- 无阻断问题；修复广播事件字段命名冲突（`arena.event` 的 `kind` 是位置参数）后复测 160 项全通过。

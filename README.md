<div align="center">

# ⚔️ 局域网擂台

### 把一间教室，变成一场可共同开发的 2D 团队赛

<p>
  <a href="https://github.com/Nicodemus-Lau/self_game/archive/refs/heads/main.zip">下载课堂基础版 ZIP</a> ·
  <a href="./开课与共创指南.md">教师开课指南</a> ·
  <a href="https://github.com/Nicodemus-Lau/self_game/tree/develop">查看共创版</a> ·
  <a href="#游戏机制与认领">游戏机制清单</a> ·
  <a href="https://github.com/Nicodemus-Lau/self_game/issues/10">登记认领</a> ·
  <a href="#贡献者名单">贡献者名单</a>
</p>

<p>
  <img src="https://img.shields.io/badge/Python-3.11%2B-3776AB?logo=python&logoColor=white" alt="Python 3.11+">
  <img src="https://img.shields.io/badge/LAN-30%20players-00A98F?logo=serverfault&logoColor=white" alt="LAN 30 players">
  <img src="https://img.shields.io/badge/Mode-6%20teams%20%C3%97%205%20players-6C5CE7" alt="6 teams by 5 players">
  <img src="https://img.shields.io/badge/Review-PR%20required-F39C12?logo=github&logoColor=white" alt="PR required">
</p>

</div>

教师电脑运行 Python 服务，同一局域网里的学生用浏览器进房、选组和选角色。项目面向已掌握 Python 基础的学生，适合作为网络编程、多人状态同步和小组共创的课堂项目。

> **一句话玩法：** 连接同一路由器 → 浏览器进房 → 选组/选角 → 用 WASD 与 J/K 对战 → 小组计分。

<table>
<tr>
<td width="33%" align="center"><strong>👥 30 人</strong><br>6 组 × 5 人</td>
<td width="33%" align="center"><strong>🎮 2D 对战</strong><br>浏览器直接运行</td>
<td width="33%" align="center"><strong>🧩 可共创</strong><br>规则、道具、技能都能扩展</td>
</tr>
</table>

## 游戏机制与认领

最终版覆盖快速组局、角色对战、大地图、Boss、班赛前三和战后复盘。机制表记录已经完成的功能、在审方案和可认领任务。每项都有编号、名称、描述和归属。

**[查看 48 项游戏机制](./docs/ai-studio/TASKS.md)** · [最终版发展路线](./docs/ai-studio/ROADMAP.md) · [登记认领 #10](https://github.com/Nicodemus-Lau/self_game/issues/10)

## 用 AI 开发下一版

学生用中文描述本组机制的规则，交给 AI 实现，再亲手试玩和交叉验收。共创从 [develop](https://github.com/Nicodemus-Lau/self_game/tree/develop) 开分支，PR 交老师审核。

| 我想做什么 | 从这里开始 |
| --- | --- |
| 选题和分组 | [发展路线](./docs/ai-studio/ROADMAP.md) · [离线选题与提示词](./docs/ai-studio/board.html) · [认领登记](https://github.com/Nicodemus-Lau/self_game/issues/10) |
| 跟着做一次 | [学生操作单](./docs/ai-studio/STUDENT.md) · [倒计时找错实验](./docs/ai-studio/lab.html) · [分方向练习](./docs/ai-studio/WORKSHOPS.md) · [交付单](./docs/ai-studio/HANDOFF.md) |
| 准备上课 | [课程总览](./docs/ai-studio/README.md) · [在线课件 PDF](./docs/ai-studio/AI-Game-Studio.pdf) · [可编辑 PPTX](./docs/ai-studio/AI-Game-Studio.pptx) · [教师讲稿与评分](./docs/ai-studio/TEACHER.md) |

两个 HTML 工具请下载原始文件后双击打开。选题工具不自动登记，认领状态以 #10 和教师确认为准。

## 🚀 三分钟开局（main 课堂基础版）

1. 教师电脑解压项目，双击 `启动擂台.bat`。
2. 教师和学生连接同一路由器；学生打开教师台显示的局域网地址。
3. 学生填写昵称、选组、选角色，教师切换到练习或对战模式。

> 默认端口为 `8770`。教师台中的 `127.0.0.1` 只供教师电脑使用；学生必须使用教师台显示的实际局域网地址。

### 操作

| 移动 | 攻击 | 闪避 |
| --- | --- | --- |
| `W` `A` `S` `D` / 方向键 | `J` | `K` |

### 📚 原版课程资料

[授课课件 PDF](./局域网擂台_学生共创项目授课课件.pdf) · [下载授课 PPTX](https://github.com/Nicodemus-Lau/self_game/raw/refs/heads/main/%E5%B1%80%E5%9F%9F%E7%BD%91%E6%93%82%E5%8F%B0_%E5%AD%A6%E7%94%9F%E5%85%B1%E5%88%9B%E9%A1%B9%E7%9B%AE%E6%8E%88%E8%AF%BE%E8%AF%BE%E4%BB%B6.pptx) · [美术与代码规范](./局域网擂台_学生共创美术与代码规范.md)

### 🧭 快速导航

[学生提交流程](#学生怎样提交) · [贡献者名单](#贡献者名单) · [测试文档列表](#测试文档列表) · [从游戏现象读源码](#从游戏现象读源码) · [共创一个机制](#共创一个机制)

![局域网擂台游戏内地图素材](./assets/arena.jpg)

> **课程共创进度**　已合并 **4 个学生 PR** · **5 位学生**留有公开贡献记录 · 6 组 × 5 席课堂配置
>
> [查看贡献者名单 ↓](#贡献者名单)　·　[查看测试报告 ↓](#测试文档列表)　·　[浏览 develop 最新版本](https://github.com/Nicodemus-Lau/self_game/tree/develop)

## 学生怎样提交

1. 在原仓库点 **Fork**，把仓库复制到自己的 GitHub 账号。修改前同步上游 `develop`，在自己的 Fork 从 `develop` 建分支，例如 `feature/supply-pickup`。
2. 一次 PR 提交一个主题。改完后按[测试流程](./test-reports/README.md)验证，从[报告模板](./test-reports/TEMPLATE.md)复制一份到 `test-reports/`，并在本次 PR 中追加历次参与者的分工和报告索引。
3. 发 PR 时检查 **base repository** 为 `Nicodemus-Lau/self_game`、**base** 为 `develop`，**head** 为你 Fork 里的改动分支。标题写成 `[类型] 改动摘要`，例如 `[机制] 增加一次性回血补给`。
4. 用 [PR 模板](./.github/pull_request_template.md)写清**姓名、完整班级、GitHub 账号、具体改动、涉及文件和测试报告链接**。多人共创要逐人列出姓名、班级和各自负责的内容。
5. 提交后等老师 `@Nicodemus-Lau` 审核。收到修改意见就把新提交推到同一个分支，并更新报告。通过审核后由老师合入 `develop`，供后续集成。

仓库和 PR 是公开可见的。姓名和班级按课堂约定填写，截图与报告请去掉学号、联系方式、会话令牌等额外信息。在 PR 正文的报告链接使用自己 Fork 对应分支的完整文件链接，这样合并前老师也能打开。

## 贡献者名单

按项目全过程登记。设计、原型实现、美术、后续接入、联调、测试和提交评审有记录即可署名。同一机制后来由其他同学迭代时，前期成员和证据继续保留。当前确认有 5 位学生留有公开贡献记录。

| 姓名 | 班级 | GitHub | 参与阶段与贡献 | 状态与记录 |
| --- | --- | --- | --- | --- |
| 谢广福 | 软件2504 | [@baiye123434](https://github.com/baiye123434) | 实现自然回血和移动端触屏操控的初版，补回归记录。后续版本接入这两项后继续保留原作者。 | 已合并 · [#2](https://github.com/Nicodemus-Lau/self_game/pull/2)、[#3](https://github.com/Nicodemus-Lau/self_game/pull/3) |
| 罗俊杰 | 软件2502 | [@Luo-j-j](https://github.com/Luo-j-j) | 实现多房间、账号大厅、决斗、角色技能、道具经济与训练。接续触屏、横屏修复和大乱斗入场。 | 已合并 · [#4](https://github.com/Nicodemus-Lau/self_game/pull/4)、[#5](https://github.com/Nicodemus-Lau/self_game/pull/5) |
| 姜怡聪 | 软件2502 | — | 共同参与完整对战版本，负责开发协作、联调与测试。参与横屏、摇杆和大乱斗入场复测。 | 已合并 · [#4](https://github.com/Nicodemus-Lau/self_game/pull/4)、[#5](https://github.com/Nicodemus-Lau/self_game/pull/5) |
| 李远志 | 软件技术2502班 | [@liyuanzhi-xiaoli](https://github.com/liyuanzhi-xiaoli) | 提交对战候选方案，包含六英雄大招、占点、缩圈、开赛调度、结算及程序化音效。 | 在审 · [#7](https://github.com/Nicodemus-Lau/self_game/pull/7) |
| 李言浩 | 软件技术2502班 | [@lyh709](https://github.com/lyh709) | 提交短剑、长枪、重锤的分档、耐久和像素贴图方案。当前提交与说明需复核。 | 在审 · [#8](https://github.com/Nicodemus-Lau/self_game/pull/8) |
| 项目维护者 | — | [@Nicodemus-Lau](https://github.com/Nicodemus-Lau) | 制作并维护项目基础版，整理课程材料、测试流程和审核记录。 | 课堂基础版 · [#1](https://github.com/Nicodemus-Lau/self_game/pull/1)、[#9](https://github.com/Nicodemus-Lau/self_game/pull/9)、[#11](https://github.com/Nicodemus-Lau/self_game/pull/11) |

追加参与者时请在 PR 或报告逐人写明姓名、班级、分工与证据。课程中的小组认领状态请到 [#10](https://github.com/Nicodemus-Lau/self_game/issues/10) 更新。

## 测试文档列表

贡献者名单与测试报告分开维护：上方登记“谁做了什么”，本节登记“如何验证”。

[查看已合并报告目录](https://github.com/Nicodemus-Lau/self_game/tree/develop/test-reports) · [查看测试流程](./test-reports/README.md) · [使用报告模板](./test-reports/TEMPLATE.md)

| 测试主题 | 提交者 | 报告 | PR |
| --- | --- | --- | --- |
| 生命回复机制 | 谢广福 | [查看报告](https://github.com/Nicodemus-Lau/self_game/blob/develop/test-reports/regen.md) | [#2](https://github.com/Nicodemus-Lau/self_game/pull/2) |
| 手机端触屏摇杆与操作按钮 | 谢广福 | [查看报告](https://github.com/Nicodemus-Lau/self_game/blob/develop/test-reports/touch-controls.md) | [#3](https://github.com/Nicodemus-Lau/self_game/pull/3) |
| 完整对战版本（3v3、技能、账号大厅与道具） | 罗俊杰、姜怡聪 | [查看联合报告](https://github.com/Nicodemus-Lau/self_game/blob/develop/test-reports/luo-j-j-full-baseline.md) | [#4](https://github.com/Nicodemus-Lau/self_game/pull/4) |
| 横屏、摇杆与大乱斗入口 | 罗俊杰、姜怡聪 | [查看联合报告](https://github.com/Nicodemus-Lau/self_game/blob/develop/test-reports/luo-j-j-front-lobby.md) | [#5](https://github.com/Nicodemus-Lau/self_game/pull/5) |

在审方案另行查询。[#7 候选版测试报告](https://github.com/liyuanzhi-xiaoli/self_game/blob/2f44ada1b6f6517fb7f9b829a6a74556e6e80106/test-reports/liyuanzhi-battle-system.md) · [#8 评审记录，报告待核对](https://github.com/Nicodemus-Lau/self_game/pull/8)

## 开一局

1. **教师开房。** 在 Windows x64 电脑上完整解压项目 ZIP，双击 `启动擂台.bat`。仓库内含 Python 运行环境。保留开房窗口，浏览器会打开本机教师台。
2. **学生进房。** 教师和学生电脑接到同一台路由器。把教师台显示的实际学生地址发给大家，在浏览器里打开，填写昵称并选组、选角色。默认端口为 `8770`，被占用时程序会自动换端口。
3. **开始比赛。** 先用「同步移动」和「命中练习」试操作，再点「开始 90 秒对战」。投影可打开教师台里的观战页。

| 动作 | 按键 |
| --- | --- |
| 移动 | `W` `A` `S` `D` 或方向键 |
| 攻击 | `J` |
| 闪避 | `K` |

同组免伤，击倒一名对手为本组加 1 分。用两次有效攻击打碎箱子，然后走近拾取武器，基础伤害从 34 提高到 50。回合结束展示前三组，同分按组号升序排列。

> 教师台的 `127.0.0.1` 只供开房电脑使用。本机正常、学生端打不开时，先核对实际局域网地址、端口和路由器是否启用了访客隔离。

## 从游戏现象读源码

| 在场上看到什么 | 从哪里读起 |
| --- | --- |
| 加入、退出，角色出现和消失 | [HTTP 接口](./web.py)、[房间与玩家生命周期](./room.py) |
| 另一个屏幕看到自己移动 | [浏览器输入与轮询](./game.js)、[场景渲染](./render.js) |
| 命中扣血，小组比分变化 | [服务端战斗规则](./rules/combat.py) |
| 箱子刷新，武器出现和消失 | [道具规则](./rules/loot.py)、[Canvas 道具绘制](./feature_views.js) |

## 共创一个机制

面向最终版开发时先从[游戏机制清单](./docs/ai-studio/TASKS.md)认领一项，以[学生操作单](./docs/ai-studio/STUDENT.md)组织 AI 开发。下方是原课堂版的编程练习。

可先尝试修改箱子刷新间隔或武器加成。也可以新写一个规则类，例如一次性回血补给，在 [机制注册表](./rules/features.py) 登记，有画面变化时再到 [绘制注册表](./feature_views.js) 登记同名绘制函数。伤害、拾取和计分均由服务端判定。

提交时附上改动文件、复现步骤、预期与实测结果。至少检查一次正常触发、一个边界条件，以及两个浏览器是否显示同一个结果。基础自检命令如下。

```powershell
.\runtime\python.exe -X utf8 verify.py
```

教师可按 [开课与共创指南](./开课与共创指南.md) 组织实验和收集小组提交。

## 许可证

见 [MIT 许可证](./LICENSE)。

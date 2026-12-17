<div align="center">

# ⚔️ 经典擂台与雾境战旗

### 在同一个大厅选择局域网对战或像素风游击战

<p>
  <a href="#版本选择">版本选择</a> ·
  <a href="https://github.com/Nicodemus-Lau/self_game/archive/refs/heads/main.zip">下载 main 正式版</a> ·
  <a href="./开课与共创指南.md">教师开课指南</a> ·
  <a href="https://github.com/Nicodemus-Lau/self_game/tree/develop">学生提交分支</a> ·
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

## 版本选择

解压包含本次更新的完整项目，双击 `启动登录器.bat`，启动服务，在「快速打开 → 游戏版本」选择入口。右侧会显示玩法和实机图。复制「学生访问地址」可把对应页面发给同一局域网内的同学。直接访问服务根地址也能在大厅顶部切换。

| 入口 | 访问路径 | 可以做什么 |
| --- | --- | --- |
| 经典擂台（默认） | `/home` | 组队参加 3v3 决斗，在教师台组织最多 30 人的局域网乱斗，或从大厅进入课堂练习。 |
| 雾境战旗（新版） | `/realm/` | 免登录，控制多支队伍与电脑进行 1v1 游击战。每台设备独立运行，成绩不写入经典账号。 |
| 战术地图 | `/realm/atlas.html` | 查看 1v1、3v3、5v1 布阵，测算行军时间。可用同一种子开始 1v1 人机对战。3v3 和 5v1 仅供预览。 |

### 雾境战旗怎么打

![松风桥争夺招募券](./assets/realm-preview.jpg)

1. 从六位英雄中免费选一位，也可不带英雄出发。点选或框选队员，右键下达命令，按 `WASD` 直接移动。先拿 8 箱普通补给或击败全部敌军即可获胜。
2. 独占补给圈 1 秒，拿到 1 分、55 金币和一颗强化石。石头归圈内最近且有空位的队员，每人最多三颗，阵亡或本局结束时清除。按 `I` 查看属性与物品。
3. 招募券提前 22 秒全图通报，按 `J` 定位。独占 12 秒得券，双方同圈暂停，空圈或换边清零。用券可以直接招募一位野外英雄，招募券不计补给分。
4. 按 `B` 查看英雄，按 `C` 扎营休整，按 `V` 训练已解锁的专属兵。按 `G` 看全图，按 `T` 查地形。暂停菜单可以查看同图布阵或返回经典大厅。

**离线试玩**　完整项目可直接打开 `realm/index.html` 和 `realm/atlas.html`。需要分发单文件时，在仓库根目录运行 `node realm/pack.js`，从 `dist/` 取出两份 HTML。离线单文件不需要服务器，未显示返回大厅入口。

### 经典擂台怎么打

教师电脑运行 Python 服务，同一局域网里的学生用浏览器进房、选组和选角色。教师台、账号、好友、训练场和组队规则沿用经典版。

> **一句话玩法：** 接入能访问教师机的网络 → 浏览器进房 → 选组/选角 → 用 WASD 与 J/K 对战 → 小组计分。

<table>
<tr>
<td width="33%" align="center"><strong>👥 30 人</strong><br>6 组 × 5 人</td>
<td width="33%" align="center"><strong>🎮 2D 对战</strong><br>浏览器直接运行</td>
<td width="33%" align="center"><strong>🧩 可共创</strong><br>规则、道具、技能都能扩展</td>
</tr>
</table>

## 游戏机制与认领

选好待认领的机制后，请到 [#10 留言认领](https://github.com/Nicodemus-Lau/self_game/issues/10)，填写任务编号、班级、小组和成员分工，等老师确认。最新认领进度以 #10 为准。

| 任务序号 | 任务名称 | 任务描述 | 状态 | 认领人 |
| --- | --- | --- | --- | --- |
| M01 | 联机进退场与键盘操作 | 玩家用浏览器加入局域网战场，键盘移动、攻击和闪避。离场后角色从战场消失。 | 已完成 | 项目基础版 [基础版记录](https://github.com/Nicodemus-Lau/self_game/commit/145a7b8) |
| M02 | 账号、好友与邀请 | 玩家可注册本地账号，以昵称或 UID 添加好友，并发出或接受对局邀请。 | 已完成 | 罗俊杰、姜怡聪 [#4](https://github.com/Nicodemus-Lau/self_game/pull/4) |
| M03 | 房码房间与自定义规则 | 房主创建房间并分享房码，成员选择红蓝席位，房主在开战前设置回合、复活和人机难度。 | 已完成 | 罗俊杰、姜怡聪 [#4](https://github.com/Nicodemus-Lau/self_game/pull/4) |
| M04 | 多房间同时开战 | 课堂大厅和独立决斗分开运行。各房间的角色、回合和比分分别推进。 | 已完成 | 罗俊杰、姜怡聪 [#4](https://github.com/Nicodemus-Lau/self_game/pull/4) |
| M05 | 触屏操控与横屏适配 | 手机用摇杆和按钮操作，自动横屏时画面和方向正确。键盘玩家仍用原有按键。 | 已完成 | 谢广福（初版）、罗俊杰与姜怡聪（后续接入与联调） [#3](https://github.com/Nicodemus-Lau/self_game/pull/3)、[#4](https://github.com/Nicodemus-Lau/self_game/pull/4)、[#5](https://github.com/Nicodemus-Lau/self_game/pull/5) |
| M06 | 一键快速组局 | 在现有大厅中一键按预设创建快局并生成可分享的入场链接。队友打开即可入席，房主能快速均分两队并开局。 | 待认领 | — |
| M07 | 候补队列与局间补位 | 满员时允许观众加入候补。下局开始前按队列与队伍空位通知候补者确认入场。 | 待认领 | — |
| M08 | 断线返回对局 | 短暂掉线后在约定时限内返回原房间和原席位，恢复当前对局状态。主动退房释放席位。 | 待认领 | — |
| M09 | 固定队伍与战队识别 | 为班赛设置固定名单、队名和队徽，在房间、战场与榜单保持一致。临时练习仍可自由选组。 | 待认领 | — |
| M10 | 团队攻防与击倒得分 | 玩家近身攻击或闪避。队友免伤，击倒对手为所属队计分，所有客户端按同一结果更新。 | 已完成 | 项目基础版 [基础版记录](https://github.com/Nicodemus-Lau/self_game/commit/145a7b8) |
| M11 | 六角色属性与专属技能 | 六个角色各有战斗属性、被动和主动技能。玩家通过有效命中或道具获取能量，达到条件后释放技能。 | 已完成 | 罗俊杰、姜怡聪 [#4](https://github.com/Nicodemus-Lau/self_game/pull/4) |
| M12 | 随机箱子与武器拾取 | 箱子随机出现。击碎后掉落武器，角色靠近拾取后获得攻击加成，所有玩家看到同一掉落和归属。 | 已完成 | 项目基础版，罗俊杰与姜怡聪（后续道具经济） [#4](https://github.com/Nicodemus-Lau/self_game/pull/4) |
| M13 | 角色自然回复 | 特定战斗阶段，存活且受伤的角色按既定间隔与概率回复生命。最初实现接入后续角色血量上限。 | 已完成 | 谢广福（初版）、罗俊杰与姜怡聪（后续接入与联调） [#2](https://github.com/Nicodemus-Lau/self_game/pull/2)、[#4](https://github.com/Nicodemus-Lau/self_game/pull/4) |
| M14 | 战场补给与加速地带 | 地图刷出一次性补给，玩家可拾取恢复状态。角色进出加速带时感受到移动速度变化。 | 已完成 | 罗俊杰、姜怡聪 [#4](https://github.com/Nicodemus-Lau/self_game/pull/4) |
| M15 | 连击、护盾与破甲 | 连续命中积累连击，护盾吸收部分伤害，破甲改变受击结算。玩家能从状态表现理解伤害变化。 | 已完成 | 罗俊杰、姜怡聪 [#4](https://github.com/Nicodemus-Lau/self_game/pull/4) |
| M16 | 武器三档与耐久 | 短剑、长枪和重锤具有不同攻击距离、移速影响和使用次数。出手消耗耐久，用尽后清除加成。 | 在审 | 李言浩（版本待核对） [#8](https://github.com/Nicodemus-Lau/self_game/pull/8) |
| M17 | 战斗音效与技能反馈 | 攻击、受击、拾取与六种大招使用可辨认的反馈与音效，玩家能按提示理解战况。 | 在审 | 李远志 [#7](https://github.com/Nicodemus-Lau/self_game/pull/7) |
| M18 | 六英雄大招规则扩展 | 在已有主动技能上验证另一套英雄专属大招、装备表现与保底触发规则。需要评审确认与现有角色机制的整合方式。 | 在审 | 李远志 [#7](https://github.com/Nicodemus-Lau/self_game/pull/7) |
| M19 | 队友救援与倒地抉择 | 给独立模式加入短时倒地与读条救援，队友可冒险上前救人，受击或离开时中断。与既有复活次数一并结算。 | 待认领 | — |
| M20 | 队友技能连携 | 同组成员先后满足两种技能条件时触发一次组合效果，对方可以看出预兆并选择躲开。 | 待认领 | — |
| M21 | 角色定位与阵容预设 | 开局前选择突击、控场或支援等阵容预设，给队友推荐互补角色。房间可继续使用自由选角。 | 待认领 | — |
| M22 | 大地图与镜头导航 | 制作包含多个相连区域的大地图，让镜头跟随角色。标出本队出生区、通道和关键目标，两队能沿可读路线到达目标。 | 待认领 | — |
| M23 | 地图选择与轮换 | 房间在局间选择擂台或多区域地图，或按房主设定轮换。新局同步相同出生点与目标位置。 | 待认领 | — |
| M24 | 地形机关与风险捷径 | 设计一条更短但有代价的路径，例如按时开闭的闸门。玩家可看见机关预告，原绕行路线始终可用。 | 待认领 | — |
| M25 | 团队占点 | 固定据点按场内队伍与争夺状态计分，双方同时在场时按同一中立规则处理。 | 在审 | 李远志 [#7](https://github.com/Nicodemus-Lau/self_game/pull/7) |
| M26 | 分阶段缩圈 | 可选模式逐段缩小安全区，提前显示下一圈。圈外持续受影响，最终圈状态两端一致。 | 在审 | 李远志 [#7](https://github.com/Nicodemus-Lau/self_game/pull/7) |
| M27 | Boss 首领争夺 | 可选对局中预告并刷新首领。玩家识别首领的招式提示，按阶段应对，击败后按规则发一次团队奖励。 | 待认领 | — |
| M28 | 争夺空投事件 | 开局后在预告地点投下稀有补给。各队看到同一到达时间与位置，奖励只发给成功争得的一方。 | 待认领 | — |
| M29 | 运载护送目标 | 队伍推进一辆运载车到检查点，对手进入争夺区可阻停。到达终点或时间耗尽后结算。 | 待认领 | — |
| M30 | 轮换出生点与防守保护 | 按场上位置轮换候选重生点，降低刚重生就被围住的概率。短保护在离开区域或主动出手时结束。 | 待认领 | — |
| M31 | 可破坏掩体 | 让特定墙体承受若干次命中后倒塌，打开一条新通路。同房玩家看到同样的碰撞变化。 | 待认领 | — |
| M32 | 30 席课堂团队大乱斗 | 六个小组可从大厅入场，教师控制开始。当前共创版设有 30 席，默认 120 秒并支持教师自定义时长，回合结束展示小组排名。 | 已完成 | 项目基础版，罗俊杰与姜怡聪（大厅入场与开局联调） [#4](https://github.com/Nicodemus-Lau/self_game/pull/4)、[#5](https://github.com/Nicodemus-Lau/self_game/pull/5) |
| M33 | 3v3 多回合决斗 | 红蓝选角后进入回合制对战，默认七回合先胜四。支持每回合有限复活、自定义局和人机补位。 | 已完成 | 罗俊杰、姜怡聪 [#4](https://github.com/Nicodemus-Lau/self_game/pull/4) |
| M34 | 训练场与人机陪练 | 在教师控制的训练场测试移动、普攻和技能，可设置假人行为、难度或相关训练参数。 | 已完成 | 罗俊杰、姜怡聪 [#4](https://github.com/Nicodemus-Lau/self_game/pull/4) |
| M35 | 全员准备与开赛调度 | 课堂整班战斗在开始前显示每人准备状态。全员就绪后开局，也允许教师按规则强制开始。 | 在审 | 李远志 [#7](https://github.com/Nicodemus-Lau/self_game/pull/7) |
| M36 | 回合限时与平局决胜 | 给决斗每回合加入可见时限，依约定指标判胜。完全相同走明确平局或决胜流程。 | 待认领 | — |
| M37 | MVP 结算与原队再战 | 终局用可解释指标展示 MVP 与结果，允许原队进入下一局，清除上一局得分和临时状态。 | 在审 | 李远志 [#7](https://github.com/Nicodemus-Lau/self_game/pull/7) |
| M38 | 双队夺旗 | 双方争夺对方旗帜并返回己方区域得分。掉旗可被归还，重开清理所有旗帜状态。 | 待认领 | — |
| M39 | 组队 PvE 闯关 | 同组成员抵御分波刷新的敌人，守住目标并在终局挑战首领，关卡可在失败后重新开始。 | 待认领 | — |
| M40 | 擂台车轮战 | 参赛者轮流出场，胜者留场、败者回到队列。教师可设轮数与计分，观众能看到下一位。 | 待认领 | — |
| M41 | 教师开房与赛务控制 | 教师在电脑启动服务，获得学生使用的局域网地址和端口，可开局、回到等待并打开投影。 | 已完成 | 项目基础版，罗俊杰与姜怡聪（登录器及赛务入口） [#4](https://github.com/Nicodemus-Lau/self_game/pull/4)、[#5](https://github.com/Nicodemus-Lau/self_game/pull/5) |
| M42 | 班级赛程与前三小组 | 教师编排六组的多场比赛，记录胜负与积分。按照赛前公示的同分规则从多局成绩得出前三组。 | 待认领 | — |
| M43 | 多房间实时观战 | 教师和观众从可观战列表选择正在进行的房间，看到对应对局的地图、角色和比赛状态。 | 已完成 | 罗俊杰、姜怡聪 [#4](https://github.com/Nicodemus-Lau/self_game/pull/4) |
| M44 | 账号战绩与对局历史 | 已登录的玩家查看已记录的对局信息，例如胜负、时间和表现。战绩与自己的账号关联。 | 已完成 | 罗俊杰、姜怡聪 [#4](https://github.com/Nicodemus-Lau/self_game/pull/4) |
| M45 | 班赛导播与事件回放 | 教师投影显示赛程、当前对局和关键事件，可选择回看最近事件。回放有明确标识，直播保持推进。 | 待认领 | — |
| M46 | 赛后战报与数据复盘 | 按局产出匿名的小组得分、占点或首领事件时间线，让学生对照比分变动解释关键局势。 | 待认领 | — |
| M47 | 战况播报与终局提醒 | 对关键时间、比分追平和局末发简短提示。玩家在不同设备上看到的公共时点一致，重开不遗留旧提示。 | 待认领 | — |
| M48 | 画面可读性与个人设置 | 提供减少闪动、敌友高对比和独立音量选项。在同一局里，个人设置只影响本人的显示与听感。 | 待认领 | — |

[最终版发展路线](./docs/ai-studio/ROADMAP.md) · [贡献者名单](#贡献者名单)

## 用 AI 开发下一版

学生用中文描述本组机制的规则，交给 AI 实现，再亲手试玩和交叉验收。共创从 [develop](https://github.com/Nicodemus-Lau/self_game/tree/develop) 开分支，PR 交老师审核。

| 我想做什么 | 从这里开始 |
| --- | --- |
| 选题和分组 | [发展路线](./docs/ai-studio/ROADMAP.md) · [离线选题与提示词](./docs/ai-studio/board.html) · [认领登记](https://github.com/Nicodemus-Lau/self_game/issues/10) |
| 跟着做一次 | [学生操作单](./docs/ai-studio/STUDENT.md) · [倒计时找错实验](./docs/ai-studio/lab.html) · [分方向练习](./docs/ai-studio/WORKSHOPS.md) · [交付单](./docs/ai-studio/HANDOFF.md) |
| 准备上课 | [课程总览](./docs/ai-studio/README.md) · [在线课件 PDF](./docs/ai-studio/AI-Game-Studio.pdf) · [可编辑 PPTX](./docs/ai-studio/AI-Game-Studio.pptx) · [教师讲稿与评分](./docs/ai-studio/TEACHER.md) |

两个 HTML 工具请下载原始文件后双击打开。选题工具不自动登记，认领状态以 #10 和教师确认为准。

## 🚀 经典擂台三分钟开局

仓库首页发布局域网擂台共创版，`develop` 用于学生共创提交。

1. 教师电脑解压共创版 ZIP，双击 `启动擂台.bat`，登录教师台。
2. 教师和学生接入可互通的有线网络或 Wi-Fi。学生打开教师台显示的联机地址。
3. 学生从决斗大厅进入大乱斗或课堂练习。教师可在教师台设置下一局时长（默认 120 秒，可设为 1 至 3600 秒的整数），再点击「开始乱斗」。顶部「对局剩余时间」持续更新，场内只在最后 10 至 1 秒显示琥珀色大字。教师可打开「乱斗投影」单独投影计时和对局。

> 默认端口为 `8770`。教师台中的 `127.0.0.1` 只供教师电脑使用；学生必须使用教师台显示的实际局域网地址。

### 操作

| 移动 | 攻击 | 闪避 | 技能 |
| --- | --- | --- | --- |
| `W` `A` `S` `D` / 方向键 | `J` | `K` | `L` |

### 📚 原版课程资料

[授课课件 PDF](./局域网擂台_学生共创项目授课课件.pdf) · [下载授课 PPTX](https://github.com/Nicodemus-Lau/self_game/raw/refs/heads/main/%E5%B1%80%E5%9F%9F%E7%BD%91%E6%93%82%E5%8F%B0_%E5%AD%A6%E7%94%9F%E5%85%B1%E5%88%9B%E9%A1%B9%E7%9B%AE%E6%8E%88%E8%AF%BE%E8%AF%BE%E4%BB%B6.pptx) · [美术与代码规范](./局域网擂台_学生共创美术与代码规范.md)

### 🧭 快速导航

[学生提交流程](#学生怎样提交) · [贡献者名单](#贡献者名单) · [测试文档列表](#测试文档列表) · [从游戏现象读源码](#从游戏现象读源码) · [共创一个机制](#共创一个机制)

![局域网擂台游戏内地图素材](./assets/arena.jpg)

> **课程共创进度**　[查看已合并的提交](https://github.com/Nicodemus-Lau/self_game/pulls?q=is%3Apr+is%3Amerged) · 6 组 × 5 席课堂配置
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
| 谢广福 | 软件2504 | [@baiye123434](https://github.com/baiye123434) | 自然回血、触屏操控初版与回归记录。雾境战旗玩法设计、版本整合与测试。 | 已合并 · [#2](https://github.com/Nicodemus-Lau/self_game/pull/2)、[#3](https://github.com/Nicodemus-Lau/self_game/pull/3) · [雾境战旗报告](./test-reports/baiye123434-realm.md) |
| 罗俊杰 | 软件2502 | [@Luo-j-j](https://github.com/Luo-j-j) | 实现多房间、账号大厅、决斗、角色技能、道具经济与训练。接续触屏、横屏修复和大乱斗入场。 | 已合并 · [#4](https://github.com/Nicodemus-Lau/self_game/pull/4)、[#5](https://github.com/Nicodemus-Lau/self_game/pull/5) |
| 姜怡聪 | 软件2502 | — | 共同参与完整对战版本，负责开发协作、联调与测试。参与横屏、摇杆和大乱斗入场复测。 | 已合并 · [#4](https://github.com/Nicodemus-Lau/self_game/pull/4)、[#5](https://github.com/Nicodemus-Lau/self_game/pull/5) |
| 李远志 | 软件技术2502班 | [@liyuanzhi-xiaoli](https://github.com/liyuanzhi-xiaoli) | 提交对战候选方案，包含六英雄大招、占点、缩圈、开赛调度、结算及程序化音效。 | 在审 · [#7](https://github.com/Nicodemus-Lau/self_game/pull/7) |
| 李言浩 | 软件技术2502班 | [@lyh709](https://github.com/lyh709) | 提交短剑、长枪、重锤的分档、耐久和像素贴图方案。 | 已合并 · [#8](https://github.com/Nicodemus-Lau/self_game/pull/8) |
| 项目维护者 | — | [@Nicodemus-Lau](https://github.com/Nicodemus-Lau) | 制作并维护项目基础版，整理课程材料、测试流程和审核记录。 | 课堂基础版 · [#1](https://github.com/Nicodemus-Lau/self_game/pull/1)、[#9](https://github.com/Nicodemus-Lau/self_game/pull/9)、[#11](https://github.com/Nicodemus-Lau/self_game/pull/11) |

追加参与者时请在 PR 或报告逐人写明姓名、班级、分工与证据。课程中的小组认领状态请到 [#10](https://github.com/Nicodemus-Lau/self_game/issues/10) 更新。

## 测试文档列表

贡献者名单与测试报告分开维护：上方登记“谁做了什么”，本节登记“如何验证”。

[查看已合并报告目录](https://github.com/Nicodemus-Lau/self_game/tree/develop/test-reports) · [查看测试流程](./test-reports/README.md) · [使用报告模板](./test-reports/TEMPLATE.md)

| 测试主题 | 提交者 | 报告 | PR |
| --- | --- | --- | --- |
| 雾境战旗与版本选择 | 谢广福 | [查看报告](./test-reports/baiye123434-realm.md) | 本次提交 |
| 经典擂台三档武器与耐久 | 李言浩 | [查看报告](./test-reports/g00-weapon-tiers.md) | [#8](https://github.com/Nicodemus-Lau/self_game/pull/8) |
| 生命回复机制 | 谢广福 | [查看报告](https://github.com/Nicodemus-Lau/self_game/blob/develop/test-reports/regen.md) | [#2](https://github.com/Nicodemus-Lau/self_game/pull/2) |
| 手机端触屏摇杆与操作按钮 | 谢广福 | [查看报告](https://github.com/Nicodemus-Lau/self_game/blob/develop/test-reports/touch-controls.md) | [#3](https://github.com/Nicodemus-Lau/self_game/pull/3) |
| 完整对战版本（3v3、技能、账号大厅与道具） | 罗俊杰、姜怡聪 | [查看联合报告](https://github.com/Nicodemus-Lau/self_game/blob/develop/test-reports/luo-j-j-full-baseline.md) | [#4](https://github.com/Nicodemus-Lau/self_game/pull/4) |
| 横屏、摇杆与大乱斗入口 | 罗俊杰、姜怡聪 | [查看联合报告](https://github.com/Nicodemus-Lau/self_game/blob/develop/test-reports/luo-j-j-front-lobby.md) | [#5](https://github.com/Nicodemus-Lau/self_game/pull/5) |

在审方案另行查询。[#7 候选版测试报告](https://github.com/liyuanzhi-xiaoli/self_game/blob/2f44ada1b6f6517fb7f9b829a6a74556e6e80106/test-reports/liyuanzhi-battle-system.md)

## 经典擂台开房与计时

1. **教师开房。** 在 Windows x64 电脑上完整解压项目 ZIP，双击 `启动擂台.bat`。仓库内含 Python 运行环境。保留开房窗口，浏览器会打开本机教师台登录页。
2. **学生进房。** 通过有线网络或 Wi-Fi 接入能访问教师机的网络。把教师台显示的学生地址发给大家，在浏览器里打开决斗大厅。进入大乱斗后，填写昵称并选组、选角色。默认端口为 `8770`，被占用时程序会自动换端口。
3. **开始比赛。** 先在训练场试操作。点击教师台顶部的「自定义时长」，输入下一局秒数（默认 120 秒，可设为 1 至 3600 的整数），再点「开始乱斗」。从顶部「对局剩余时间」读取分秒。场内在最后 10 至 1 秒显示琥珀色大字，结算时收起大字，顶部显示 `00:00`。

| 动作 | 按键 |
| --- | --- |
| 移动 | `W` `A` `S` `D` 或方向键 |
| 攻击 | `J` |
| 闪避 | `K` |
| 技能 | `L` |

大乱斗中同组免伤，每击倒一名对手为本组加 1 分。击碎箱子后可以拾取武器。回合结束时展示小组排名。

> 教师台的 `127.0.0.1` 只供开房电脑使用。每次开房从本机可用的 IPv4 中随机选一个，开房期间沿用这个地址。教师可切换网卡，换网络后点「重新检测」。也可用 `启动擂台.bat --lan-ip 10.20.30.40` 指定教师机已分配的 IPv4。若学生无法打开，核对所选 IPv4、端口、防火墙和校园网的设备隔离。

## 从游戏现象读源码

| 在场上看到什么 | 从哪里读起 |
| --- | --- |
| 大厅和登录器的版本选项 | [版本清单](./assets/versions.js)、[入口与静态文件](./web.py) |
| 雾境战旗里为什么绕路、怎样抢到招募券 | [地图](./realm/world.js)、[地形](./realm/terrain.js)、[寻路](./realm/path.js)、[争夺与战斗](./realm/battle.js) |
| 加入、退出，角色出现和消失 | [HTTP 接口](./web.py)、[房间与玩家生命周期](./room.py) |
| 另一个屏幕看到自己移动 | [输入与实时快照](./net.js)、[场景渲染](./render.js) |
| 命中扣血，小组比分变化 | [服务端战斗规则](./rules/combat.py) |
| 箱子刷新，武器出现和消失 | [道具规则](./rules/loot.py)、[Canvas 道具绘制](./feature_views.js) |

## 共创一个机制

面向最终版开发时先从[游戏机制清单](./docs/ai-studio/TASKS.md)认领一项，以[学生操作单](./docs/ai-studio/STUDENT.md)组织 AI 开发。下方练习可在共创版源码上完成。

可先尝试修改箱子刷新间隔或武器加成。也可以新写一个规则类，例如一次性回血补给，在 [机制注册表](./rules/features.py) 登记，有画面变化时再到 [绘制注册表](./feature_views.js) 登记同名绘制函数。伤害、拾取和计分均由服务端判定。

提交时附上改动文件、复现步骤、预期与实测结果。至少检查一次正常触发、一个边界条件，以及两个浏览器是否显示同一个结果。基础自检命令如下。

```powershell
.\runtime\python.exe -X utf8 verify.py
```

教师可按 [开课与共创指南](./开课与共创指南.md) 组织实验和收集小组提交。

## 许可证

见 [MIT 许可证](./LICENSE)。

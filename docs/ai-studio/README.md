# 用 AI 开发局域网擂台

先玩一局，选一个你希望改变的地方。用中文让 AI 检查项目、修改文件、运行测试和准备提交。你来定规则、找反例，邀请另一组试玩，再把证据交给老师。全程可以不读写源码。

**[到 #10 认领任务](https://github.com/Nicodemus-Lau/self_game/issues/10)　/　[浏览游戏机制认领表](TASKS.md)　/　[学生第一次操作](STUDENT.md)**

## 老师怎么开课

先放[投影课件 PDF](AI-Game-Studio.pdf)第 2 页，问学生“同一局还剩十秒，你更容易看见哪一块表？” 再打开离线实验，让全班找出三个故意做错的版本。接着演示用自然语言让 AI 修改本组副本，最后由各组认领不同的任务。

| 材料 | 用法 |
| --- | --- |
| [可编辑 PowerPoint](AI-Game-Studio.pptx) / [PDF 预览](AI-Game-Studio.pdf) | 25 页，PPTX 每页有演讲者备注。GitHub 文件页可用 Download raw file 下载 |
| [教师逐页讲稿](TEACHER.md) | 课前准备、提问、预期产出、故障备用方案、百分制评分。建议 6 次课，每次 45 分钟，可跨周 |
| [发展路线与分组](ROADMAP.md) | 最终成品目标、版本里程碑、六组首选与小组交接 |
| [离线找错实验](lab.html) | 下载 HTML 后双击，用两块模拟计时器检验边界、晚入场和重开。网页内含教师答案 |

## 学生怎么开始

1. 读[游戏机制任务表](TASKS.md)。下载[离线认领工作台](board.html)后双击打开，可以按方向和状态筛选。点可认领的任务名称，填写工作单并复制分轮提示词。HTML 在 GitHub 文件页显示源码，点击下载原始文件后在本地浏览器运行。
2. 在 [#10](https://github.com/Nicodemus-Lau/self_game/issues/10) 搜索编号，查看[在做的 PR](https://github.com/Nicodemus-Lau/self_game/pulls)。发一条认领评论，写明主选、备选、分工和验证办法。老师确认后在原评论更新进度。工作台不会自动登记。
3. 跟着[学生操作单](STUDENT.md)准备自己的副本。把工作台里的提示词分轮交给 AI。可以照[五组练习](WORKSHOPS.md)学做界面、机制、美术、数据和联机验证。
4. 实测后保存工作单，按[交付单](HANDOFF.md)核对分工与报告。目标选原仓库 develop，提交 PR 交老师审核。工作台不上传输入，刷新前请下载草稿。

## 版本与网络

- 上课开发从[最新 develop](https://github.com/Nicodemus-Lau/self_game/tree/develop)开始。[下载共创版 ZIP](https://github.com/Nicodemus-Lau/self_game/archive/refs/heads/develop.zip)适合试玩。正式提交让 AI 从最新 develop 建独立分支。main 根目录保留原课堂基础版，两个版本的入口和时长不同。
- 本课核对版本为 [25fd8a1](https://github.com/Nicodemus-Lau/self_game/tree/25fd8a1662f1f17a461820e37578efbef8057301)。截图中的倒计时强调是课堂临时示范。成品清单同时登记已完成、在审和可认领机制。最新状态看登记帖、教师确认与实际 PR。
- 课件、离线工作台和找错实验可在断网时使用。局域网实机需要可互访的设备。AI 实现需要能操作项目的助手，云端模型和 GitHub 需联网并有相应权限。仅在可信课堂网络使用测试身份，不把管理员信息、真实账号数据或私人日志贴进对话或仓库。

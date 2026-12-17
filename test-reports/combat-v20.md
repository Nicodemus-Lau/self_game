# 测试报告｜商业感战斗反馈（combat-v20）

| 项目 | 填写 |
| --- | --- |
| 测试日期、分支 | 2026-12-11；`main`（combat-v20） |
| 系统与浏览器 | Windows 11；`runtime/python.exe` 3.12.14；Edge 158（无头 + CDP，桌面 1600×1000） |
| 改动 | 新增 `audio.js`；`web.py` 增加音效路由；`game.js` 音效/连击横幅/击杀播报/胜利音；`render.js` 受击白闪；`style.css` HUD 样式 |
| 参与端数 | 本地自动化 16 用例；桌面单机；HUD/音效冒烟 |

## 1. 音效

- 纯 WebAudio 程序化合成，没有音频文件：挥击、命中、受伤、技能、终极技、升级、击杀、胜利。
- 首次点击/按键解锁 AudioContext；浏览器自动播放策略下不会报错。
- 右下「音效 开/关」按钮，静音状态持久到本页刷新。

## 2. 战斗 HUD

- **顶部连击横幅**：读取 `features.buffs` 的 combo 层数，2 层以上显示「×N 连击」，每次变化弹一下。
- **右侧击杀播报**：积分变化时显示「A 击倒 B」，最多 4 条，4 秒自动消失。
- **受击白闪**：`render.js` 用原图白色剪影叠 110ms，不改模型、不依赖额外贴图。
- **胜负音**：本局结束时播胜利/结束音，只播一次。

## 3. 验证

- `audio.js / game.js / render.js / feature_views.js` 全部 `node --check` 通过。
- `verify.py` → **16 个用例全部通过**。
- 冒烟：页面 `body.playing=true`，无 Runtime exception；`sound-toggle` 文本「音效 开」，combo 默认隐藏，kill-feed 正常挂载。
- 8770 重启后 `/audio.js` 200，`/game.js` 含 `AudioFX`/`addKillFeed`，HUD 含 `combo-banner`/`sound-toggle`。

## 截图

- `screenshots/combat-v18-attack.png`、`combat-v18-skill.png`：现有普攻/技能特效；v20 在其上增加受击白闪、连击横幅、击杀播报。

## 已知问题

- 两台真机 + 教师台同步未执行；无头浏览器无法验证实际扬声器音量。
- 音效是合成音，不是录制素材；音量/音色可在 `audio.js` 里调 `master.gain` 和各函数峰值。
- 击杀播报用积分变化推断，不区分助攻/多人击杀。

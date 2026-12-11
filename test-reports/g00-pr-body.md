## 贡献者

- 李言浩 · 软件技术2502班 · GitHub：[lyh709](https://github.com/lyh709)（Fork 地址 `https://github.com/lyh709/self_game`）

## 改动主题

`[机制]` 武器三档 + 耐久：箱子破碎后随机掉出短剑 / 长枪 / 重锤，各有距离、移速与可用次数差异；武器出手即耗耐久，用完自动销毁。

## 具体改动

- 三档武器（`config.WEAPONS`）：

| 档位 | 伤害增量 | 距离增量 | 移速增量 | 可用次数 |
| --- | --- | --- | --- | --- |
| 短剑 | +20 | +6 | 0 | 4 |
| 长枪 | +20 | +34 | −15 | 2 |
| 重锤 | +28 | −10 | −45 | 2 |

- 拾取：存活且空手的玩家进入 38 单位半径拾取；已持枪不叠加、不覆盖；掉落武器 20 秒未拾取过期消失。
- 耐久：每出手一次（命中或落空）扣 1 次；次数归零清空武器与伤害加成，发 `weapon_broken` 事件并飘字提示。
- 画面：地面武器深色底座 + 档位色圆环 + 虚线拾取圈 + 分档像素贴图；血条右上 `×N` 角标；HUD 显示档位名与剩余次数。
- 兼容：原 `players` 前 24 字段顺序与含义不变，新增的剩余次数、档位序号追加在尾部；内部倒计时 `expires` 不发给前端。

## 涉及文件

- `config.py`、`player.py`、`rules/loot.py`、`rules/combat.py`、`room.py`
- `game.js`、`render.js`、`feature_views.js`、`web.py`
- `tools/make_weapons.py`（早期草稿脚本，遗留保留）、`assets/g00-weapon-sword.png`、`assets/g00-weapon-spear.png`、`assets/g00-weapon-hammer.png`（教师素材包 v3，32×32 RGBA 透明 PNG）
- `verify_g00_weapon.py`（新增 9 条用例）、`verify.py`（两处旧断言适配）

## 测试报告

- 报告：[`test-reports/g00-weapon-tiers.md`](test-reports/g00-weapon-tiers.md)
- 自检：`verify.py` 152 条全过；`verify_g00_weapon.py` 9 条全过。
- 截图与素材预览见报告第五节。

## 备注

- 本组为单人提交；未做两台独立学生电脑真机联调，仅本机服务端 + 浏览器快照核对。
- 三档运行时贴图来自教师素材包 v3：源图 32×32 RGBA 透明 PNG，场上绘制 30 逻辑单位，符合规范建议的 32×32 / 22–32 单位区间。

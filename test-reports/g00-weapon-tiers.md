# 测试报告｜g00 武器三档 + 耐久（短剑 / 长枪 / 重锤）

| 项目 | 填写 |
| --- | --- |
| 学生姓名、班级和 GitHub 账号 | 李言浩 · 软件技术2502班 · GitHub [lyh709](https://github.com/lyh709) |
| 测试日期、功能提交号和分支 | 2026-12-10 · 分支 `feature/g00-weapon-tiers`（基于上游 `develop`，提交号以分支最新 commit 为准） |
| 系统、浏览器版本 | Windows · Microsoft Edge（Chromium），服务端用仓库自带 `runtime/python.exe`，不依赖本机 Python |
| 测试模式与参与端数 | 本机单端浏览器 + 服务端 HTTP 快照核对；未做两台独立学生电脑真机联调 |
| 改动内容与涉及文件 | 见本报告「改动文件清单」与 PR 描述 |

## 一、机制说明

**触发条件。** 箱子被击碎后，按 `config.WEAPON_ORDER` 随机掉出一档武器，留在原地 20 秒（`CRATE_WEAPON_LIFE`）；存活且空手的玩家进入 38 单位拾取半径即拾取，已持枪玩家不再拾取第二把。

**三档参数（`config.WEAPONS`，均为相对空手的增量）。**

| 档位 | 键 | 伤害增量 | 距离增量（逻辑单位） | 移速增量（逻辑单位/秒） | 可用次数 |
| --- | --- | --- | --- | --- | --- |
| 短剑 | `sword` | +20 | +6 | 0 | 4 |
| 长枪 | `spear` | +20 | +34 | −15 | 2 |
| 重锤 | `hammer` | +28 | −10 | −45 | 2 |

**如何结束。** 每出手一次（命中或落空都算）扣 1 次耐久；次数归零立刻销毁武器，`weapon / weapon_uses / bonus_damage` 一并清空，并触发 `weapon_broken` 事件与飘字提示。武器掉落后 20 秒未被拾取也会过期消失。

**如何还原。** 去掉 `config.WEAPONS` 表与各文件里的分档分支，即回到原版「箱子武器固定攻击 +20、无耐久」的行为；原有 `CRATE_WEAPON_BONUS=20` 常量保留作兼容。

**兼容说明。** `players` 快照仍保持原有 24 个字段的顺序与含义，新增的「剩余次数」「档位序号」追加在数组尾部（第 25、26 位），旧前端读不到新字段不会崩；服务端未把 `expires`（内部倒计时）发给前端，只发 `life` 剩余比例。

## 二、改动文件清单

| 文件 | 改动 |
| --- | --- |
| `config.py` | 新增 `WEAPONS` 三档表与 `WEAPON_ORDER` |
| `player.py` | 新增 `weapon`、`weapon_uses` 字段；`spawn()` 时清零 |
| `rules/loot.py` | 碎箱随机分档掉落；拾取写入档位/次数/伤害；快照带 `kind`、`life` |
| `rules/combat.py` | 档位距离增量在筛选目标之前并入 `reach`；出手扣耐久、用完销毁 |
| `room.py` | 档位移速增量作用在倍率之后、下限 120 之前；roster 尾部追加两字段 |
| `game.js` | 解包新字段；HUD 显示「档位名 ×次数」；拾取/碎箱/损坏事件文案 |
| `render.js` | 血条右上档位色 `×N` 角标；刚捡到/刚损坏的头顶飘字 |
| `feature_views.js` | 地面武器：深色底座 + 档位色圆环 + 38 单位虚线拾取圈 + 分档贴图 |
| `web.py` | 静态资源表登记 `g00-weapon-sword/spear/hammer.png` |
| `tools/make_weapons.py` | 早期本地草稿的 PNG 生成脚本（遗留保留；运行时贴图不由此脚本出图） |
| `assets/g00-weapon-sword.png` | 短剑贴图（32×32 RGBA 透明，781 B，教师素材包 v3） |
| `assets/g00-weapon-spear.png` | 长枪贴图（32×32 RGBA 透明，562 B，教师素材包 v3） |
| `assets/g00-weapon-hammer.png` | 重锤贴图（32×32 RGBA 透明，924 B，教师素材包 v3） |
| `verify_g00_weapon.py` | 本组新增 9 条自检用例 |
| `verify.py` | 两处旧断言适配：武器加成由固定 20 改为 `>=20`；状态表长度 24 → 26 |

## 三、素材来源清单

| 文件 | 来源 | 授权/使用条件 |
| --- | --- | --- |
| `assets/g00-weapon-sword.png` | 教师提供素材包 `self_game_weapon_asset_pack_v3`（短剑运行时贴图） | 课堂共创使用，无第三方版权素材、无版权字体 |
| `assets/g00-weapon-spear.png` | 同上（长枪运行时贴图） | 同上 |
| `assets/g00-weapon-hammer.png` | 同上（重锤运行时贴图） | 同上 |
| `assets/g00-preview-weapons.png` | 素材包自带三档横排预览，仅作文档素材，不进运行时静态表 | 同上 |

**与美术规格对齐情况。** 规范建议道具 PNG 用 32×32 源图、绘制 22–32 逻辑单位；本组三张运行时源图均为 32×32 RGBA 透明 PNG（来自教师素材包 v3），场上贴图绘制 30 逻辑单位，落在建议区间内；文件名采用小写 ASCII 短横线，已在 `web.py` 静态资源表登记。

## 四、用例记录

| 编号 | 类型 | 前置条件与复现步骤 | 预期结果 | 实测结果 | 状态 | 证据 |
| --- | --- | --- | --- | --- | --- | --- |
| T01 | 正常 | 构造 2 血箱子，角色近身攻击两次击碎 | 掉出的武器属于三档之一，快照带 `kind`，内部 `expires` 存在 | 掉档 ∈ `{sword,spear,hammer}`，`expires=now+20` | 通过 | `verify_g00_weapon.py::test_drop_is_one_of_three_tiers` |
| T02 | 正常 | 空手玩家站在地面武器上进入 tick | 写入 `weapon/weapon_uses/bonus_damage`，道具消失，事件带档位名与次数 | 三字段与 `WEAPONS` 一致，地面武器清空，`pickup` 事件带 `weapon/uses` | 通过 | `test_pickup_writes_tier_fields` |
| T03 | 正常 | 持枪角色连续出手直到次数用完 | 每击扣 1 次；归零后回到空手、加成清空，发出损坏事件 | 次数逐次 −1；归零后 `(weapon,uses,bonus)=("","",0)`，`weapon_broken` 事件存在 | 通过 | `test_durability_consumed_and_broken` |
| T04 | 边界 | 已持枪玩家走过另一把地面武器 | 不覆盖、不换档，原武器保留 | 档位不变，第二把仍留在地上 | 通过 | `test_no_stacking` |
| T05 | 边界 | 目标在空手射程 +20 处（空手够不到），分别空手 / 持长枪攻击 | 空手不中；长枪 +34 距离后命中 | 空手 `hp` 不变；长枪命中掉血 | 通过 | `test_spear_reach_extends_hit` |
| T06 | 边界 | 持重锤角色直线移动 0.1 秒，与空手位移对比 | 重锤 −45 移速，位移明显更短 | 减速位移 < 空手位移，差值 = 45×0.1 | 通过 | `test_hammer_slows_movement` |
| T07 | 回归 | 运行仓库自带全量回归 `verify.py` | 原有 152 条用例全部通过 | `Ran 152 tests … OK` | 通过 | `verify.py` |
| T08 | 回归 | 核对三档伤害是否不低于原版固定加成 | 任一档位 `damage ≥ 20`，不削弱两击击倒节奏 | 三档均 ≥ 20 | 通过 | `test_all_tiers_keep_baseline_damage` |
| T09 | 快照 | 读取武器道具快照 | 前端拿得到 `kind`，拿不到服务端 `expires`，有 `life` 剩余比例 | `kind` 存在、`expires` 不存在、`life` 存在 | 通过 | `test_snapshot_fields` |
| T10 | 结构 | 读取玩家状态表一行 | 长度 26，尾部两字段为剩余次数与档位序号，原 24 字段顺序不变 | 长度 26，`row[24]=uses`、`row[25]=1..3`、`row[10]=bonus` | 通过 | `test_roster_tail_fields` |

**自检命令与结果。**

```powershell
.\runtime\python.exe -X utf8 verify.py              # 147 tests OK
.\runtime\python.exe -X utf8 verify_g00_weapon.py  # 9 tests OK
```

## 五、游戏内截图

全场练习场景（6 人在场、箱子与地面道具、底部 HUD 武器信息栏）：

![g00 全场场景](g00-player.png)

三档武器贴图横排预览：

![武器贴图预览](../assets/g00-preview-weapons.png)

## 六、已知问题与待补

- **未做真机双端联调。** 只在本机跑了服务端 + 浏览器快照核对；两台独立学生电脑连同一擂台的访问与同步，留待课堂真机复测。
- **地面武器特写未单独截。** 附图为全场；贴图与拾取圈的近距离特写可在本机浏览器复测时补拍。
- 未发现回归失败项；改动后全量 152 条 + 新增 9 条全部通过。

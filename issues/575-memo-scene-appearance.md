# 575 · 备忘录自定义场景可配颜色与图标（GitHub issue #3）

- 状态：实现已落地（2026-12-02，worktree `bz-memo-scene-style`；只部署测试库，未合并主分支）
- 提出：GitHub issue #3——「备忘录自定义场景支持自动分配彩色圆点或配置颜色」。作者 2026-12-01 回复「下个版本中可以同时添加颜色和内置图标，效果类似重要前面的星星」。
- 用户拍板（2026-12-02，看过原型后）：行头 A 图标染色 / 弹窗甲一屏直选 / 色板①暖调衔接盘 / 自动分色按名字哈希 / 图标用常用精选 / 设置面板这轮不做可视化清单。
- 相关：issue 200（场景行头三槽）、issue 197（场景栏）、ADR-0117（备忘录正名）、ADR-0270（数据路径）

## 背景

备忘录左栏与移动端场景条的行头目前只有三种来源：伪场景图标（全部/今日/重要）、场景名首 emoji、六内置场景的固定色点。自定义场景（如「健身」「副业」）不在固定色表里，`sceneDot()` 一律回落灰 `#8b8f9a`——场景越多越难分辨。issue #3 要求至少满足其一：自动分色，或支持配置颜色；作者回复把颜色和内置图标一起做。

## 设计

- **新设置键 `memoSceneStyles`**（JSON 字符串，缺省 `{}`），值形如 `{"健身":{"color":"#d1603d","icon":"dumbbell"}}`。不塞进与旧 memo 共享的 `memoScenarios`：旧键是逗号分隔串，塞后缀会污染并存期兼容。
- **颜色优先级**：自定义色 > 内置六场景固定色 > 按名字哈希的自动色。哈希（djb2 % 12）保证同名恒同色，增删场景不影响其他场景。
- **行头优先级**：伪场景图标 > 自定义图标 > 首 emoji > 色点；显式配过颜色的 emoji 场景由色点压过 emoji（否则颜色无处可见，自审补）。图标按场景色染色，选中/unselected 走各自皮肤的可读色。
- **图标白名单**：`scene-style.ts` 里 48 枚常用图标（全部经 `belongings/catalog/icon-pool.json` 校验存在于 Obsidian 内置表），未知图标名读取时丢弃，避免 setIcon 静默空白。
- **重命名/删除迁移**：场景改名把样式键搬到新名，删除场景一并删样式；设置面板文本改名的残留键在 `init` 时按当前场景列表剪掉（不写盘，下次写样式时自然收敛）。
- **弹窗**：添加场景弹窗加「颜色」色板（12 色 + 自动）与「图标」网格（可再点取消）；场景右键菜单加「设置外观」，默认六场景也能改色/加图标。
- **不做**：设置面板可视化清单、图标搜索全量、任意色值（见「不在本轮」）。

## 改动清单

| 文件 | 改动 |
|---|---|
| `src/memo/scene-style.ts`（新） | 纯函数：样式解析/序列化/剪枝、自动分色哈希、48 枚图标白名单、12 色板 |
| `src/memo/render.ts` | `sceneDot` 改为按场景色（自定义 > 固定 > 自动）；`sceneLeadHtml` 支持自定义图标槽；导出 `sceneColor` |
| `src/memo/data.ts` | `MemoSettingsLike` 加 `memoSceneStyles`；`init` 解析并按当前场景剪枝；`getSceneStyles()` |
| `src/memo/ui.ts` | 场景选项带 icon；添加场景弹窗颜色/图标；`openSceneStyleDialog`；右键菜单「设置外观」；改名/删除迁移样式 |
| `src/settings.ts` | 新增 `memoSceneStyles` 默认值 `'{}'` |
| `src/memo/styles.css` | 行头图标染色、色板圆点、图标网格、外观弹窗布局 |
| `tests/memo/scene-style.test.ts`（新） | 解析容错、序列化、剪枝、哈希稳定、白名单 |
| `tests/memo/render.test.ts` | 自动分色与图标槽断言 |
| `tests/memo/scene-style-ui.test.ts`（新） | 添加场景弹窗带外观保存、设置外观改色、改名搬键、删除清键 |

## 不在本轮

- 设置面板「场景列表」的可视化清单（保持逗号文本）；
- 图标搜索全量（只用 48 枚精选）；
- 任意 hex 色值输入（只用 12 色板）；
- 场景排序、分组、条目卡上的场景色条。

## 自审修复（2026-12-02）

- 色板外合法 hex（手改设置）在「设置外观」初值里保留并补一枚临时色点，打开不点颜色直接保存不会被静默降级。
- emoji 场景显式配色时色点压过 emoji（`sceneLeadHtml` 增 `custom` 标记）。
- 内置六场景色收敛到 `scene-style.ts` 单源（`SCENE_DOTS` 转引用），色板前六枚与固定色同值同序。
- 三处「改样式 → 落盘 → 刷新」抽成 `persistSceneStyles`；`getSceneStyles()` 返回浅拷贝。
- 弹窗限高只给带颜色/图标控件的两个框（重命名框不受影响）；删掉无 CSS 规则的死类，统一 `.bz-memo-sceneform`。
- 颜色选中值经 CSS 变量注入（`--bz-memo-sw`），不再写内联 `background`。
- 门禁两次 flake（`tests/scripts/test-affected.test.mjs` 并发超时、vitest worker 崩溃）重跑第三次全绿，与本次改动路径无关。

## 验收

- `node scripts/test-affected.mjs --since master` 全绿；
- `npx tsc --noEmit` 干净；
- 真机按 `obsidian-visual-test`：添加场景配颜色与图标 → 左栏与移动端场景条显示 → 右键「设置外观」改色 → 重命名/删除后样式跟随；桌面 + 移动两套过程截图，逐张看。

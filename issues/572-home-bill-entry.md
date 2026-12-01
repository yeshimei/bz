# 572 · 首页「记账本」入口：直装独立插件 bz bill，未装灰化 + 小窗安装

- 状态：实现已落地（2026-12-01，worktree `bz-wt-bill-entry`；只部署测试库，未合并主分支）
- 提出：2026-12-01 用户原话——「把 bz Bill 也类似于 Reader 和 Real 一样，放到下载当中。另外把 Bill 也放在首页内容的左侧栏，名字为记账本。不过这有一个特殊的处理。如果用户没有安装 Bill 会整体变灰，用户点击直接弹出一个小窗。会说明这个插件的描述，用 GitHub 上面的。它是一个上架 Obsidian 的独立插件。用户可以点击直接安装，安装后自动启动，启动好了自动打开。」
- 相关：ADR-0303（本决策）、ADR-0284（配套插件安装器）、ADR-0298（书库未装 reader 的引导口径）、ADR-0301（首屏壳）

## 背景

bz bill（AI 记账本）是作者的另一款独立插件，已上架 Obsidian 社区市场（`community-plugins.json` 里 id `bz-bill`，标注「未经官方人工审核」）。它只写自己的 `bz-bill/` 数据目录，不依赖 bz 的任何数据，也不在 bz 的域体系里。

用户要两件事：① 像 bz reader / bz review 一样进配套插件下载/安装体系；② 首页左侧入口列加「记账本」，没装时整行变灰、点击弹说明小窗并直接安装，装好自动启用并打开。

## 需求拆分（用户确认后的口径）

| 要求 | 落点 |
|---|---|
| 像 reader / review 一样「放到下载当中」 | `COMPANION_SPECS` 加 `BILL_SPEC`：设置「插件」组、引导页检测屏、③ 首装队列、启动自动更新四条线 |
| 首页左侧栏加「记账本」 | `home/shared.ts` 的 `DOMAINS` 加 `bill`（收藏本之后，`external{dimHint}`；对方命令取该条 `commandId`） |
| 没装 → 整体变灰 | 入口行 / 移动瓦片加 `--dim` 类：降透明度 + 图标去色；灰字写「未安装 · 点击安装」（增强 3） |
| 点击 → 小窗说明 | `home/bill-modal.ts`（`uiModal` + 本域皮肤 `bz-home-bill-modal`） |
| 描述用 GitHub 上的 | 取 GitHub About 中文原文：「AI 记账本，更快、更准，更懂你。认商户、标注分歧、给建议、截图速记，收支、分类、订阅与异常全掌握。」 |
| 它是上架 Obsidian 的独立插件 | 小窗一句「已在 Obsidian 社区插件市场上架」，并给 GitHub 入口 + 「稍后」（增强 4） |
| 点一下直接安装 | `installBillPlugin`（三件套 + 启用），与设置面板、引导页同一条链路 |
| 安装后自动启动 | `installPlugin` 内部 `enablePluginAndSave` 软加载启用 |
| 启动好了自动打开 | 执行对方命令 `bz-bill:open-home`；刚启用时命令表可能未就绪，最多等 12 秒 |
| 进首装自动队列（第 6 条） | `buildSetupTasks` 加 `billMissing`，顺序 reader → review → bill |
| 装了但禁用不灰（第 7 条） | 点击时 `enableCompanionPlugin` 先启用再打开 |
| 失败原地可重试（增强 5） | 小窗内显示原因，按钮变「重试」 |

## 改动清单

| 文件 | 改动 |
|---|---|
| `src/core/reader-install.ts` | 新增 `BILL_SPEC`（`autoInstall: false`）+ `COMPANION_SPECS` 第三项 + `enableCompanionPlugin` / `readBillInstall` / `installBillPlugin` |
| `src/core/setup-wizard.ts` | `SetupKind` 加 `bill`；`buildSetupTasks` / `planSetupItems` 加 `billMissing`；`isReady` 分支；检测屏第三个插件行；`beginInstall` 读磁盘 |
| `src/core/domain-icons.ts` | `bill: 'wallet'` |
| `src/home/shared.ts` | `HomeDomain.external` 字段；DOMAINS 加 bill（收藏本之后）；`DOMAIN_DOT.bill` |
| `src/home/layouts/river/render.ts` | `entriesHtml` / `tilesHtml` 加 `dimmed` 参数：灰化类 + 灰字换 `dimHint` |
| `src/home/bill-entry.ts`（新） | 状态读取（5 秒缓存 + fresh）、灰化判据、`launchBill`（启用 → 等命令 → 执行） |
| `src/home/bill-modal.ts`（新） | 说明 / 安装小窗：描述、市场说明、GitHub、稍后、安装阶段文案、失败重试、装完自动打开 |
| `src/home/ui.ts` | `openDomain` 分流外部入口；`refreshBillDim` / `patchExternalRows` 异步补丁；`patchRowEl` 保住灰字 |
| `src/home/styles.css` | 灰化样式；小窗皮肤（自带浅/暗 token） |
| `tests/` | 新增 `bill-entry` / `bill-entry-ui`；插件组三行、首装队列、入口图标计数、拖拽行数、契约基线同步 |

## 边界（知情项）

- **启动链不顺手装**：`BILL_SPEC.autoInstall = false`——没装时启动链不静默安装，否则「灰化 → 点击安装」这条路永远走不到；已有安装时照常跟随自动更新。
- **列表位置**：入口声明在「收藏本」之后；存量用户 home.json 里已持久化的顺序会把新入口按「声明位前驱」插入（`applyOrder` 既有规则），不会跑到末尾。
- **移动端可装**：小窗与安装链路在移动端同样可用（写盘走 adapter）；但启动自动更新仍只在桌面端跑（`autoUpdateCompanionPlugins` 口径不变）。
- **Obsidian 版本**：bz bill 的 `minAppVersion` 是 1.8.7，bz 自己是 1.4.0；低版本 Obsidian 装了 bill 会加载失败，本轮不拦（安装失败/未启用会如实提示）。
- **不参与 bz 的其他体系**：不进「明天预告」、不进时间线统计、不进环境自检、不进 `DOMAIN_MENU`（没有域自己的快捷动作）。
- **市场不是安装通道**：小窗直装走 Release 三件套（GitHub 主 / 码云备），与 reader / review 一致；市场里那一份照旧存在，用户以后想从市场更新也行。

## 守卫

- `tests/home/bill-entry.test.ts`：灰化四态（未装 / 半装 / 装好 / 禁用）、`billDimmedIds`、5 秒缓存与 fresh、`launchBill` 三分支（未装不执行 / 已装直接执行 / 禁用先启用）。
- `tests/home/bill-entry-ui.test.ts`：入口灰化与灰字、点灰行弹小窗且不执行命令、装好点击直接执行命令。
- `tests/core/setup-wizard.test.ts`：bill 进首装队列且排在 review 之后、已装不进队列。
- `tests/settings-panel/plugin-resources.test.ts`：插件组四行（全部更新 + 三插件）、bill 行版本/安装/更新独立不串台。
- `tests/review-fix-b.test.ts`、`tests/home/entry-drag.test.ts`、`tests/sp-contract-lock.test.ts`：入口数量类基线同步。

## 验收

- `node scripts/test-affected.mjs --since master` → 711 文件 / 10510 用例全绿；
- `npx tsc --noEmit` 干净；
- 真机（独立实例 `bill-a`，桌面 1024×800 + 移动 390×844@3x）：灰行 → 小窗 → 安装失败红条 → 装好不灰 → 点击直达，桌面与移动各一套过程图，报告 `D:\Obsidian\bz-private\verify-issue-572\report.md`，
  截图 `D:\Obsidian\bz-media-archive\未归版本\bill-home-entry\screenshots\`（10 张，不入库）。

## 待办（上线前）

- **bz-bill 的码云仓要补一个 Release**：bz 的插件安装是「GitHub 主 → 码云备」，`ntbl/bz-bill` 目前只有 tag、没有 Release，备用通道对它恒 404；本次真机就是 GitHub 资产不通 + 码云 404 两侧都断，真实用户在国内可能装不上。reader / review 都有码云 Release，bill 缺这一步。

# 573 · 首页「复习计划」换成 bz review 插件入口，改名「复习」

- 状态：实现已落地（2026-12-01，worktree `bz-review-entry`；只部署测试库，未合并主分支）
- 提出：2026-12-01 用户原话——「复习计划替换成 bz review 和 bz bill 流程一样，复习计划改为复习」
- 相关：ADR-0304（本决策）、ADR-0303（记账本入口，同一套机制）、ADR-0284（配套插件安装器）、ADR-0009（共享数据路径）

## 背景

首页左侧入口列的「复习计划」一直指向 **bz 自己的复习域**（命令 `bz-review-open`，FSRS v4 + 做题家，数据 `CONFIG/STORAGE/review.json`）。bz review 独立插件（FSRS-7 + AI 制卡）已上架并更新到 1.0.4，是复习功能的正式去处。用户要求把首页这条入口换成它，交互与前一天上线的「记账本」完全一致，名字从「复习计划」改成「复习」。

前一天的记账本实现（`home/bill-entry.ts` / `home/bill-modal.ts`）是按「只有一个外部插件」写的：状态缓存单例、灰化集合只认 bill、小窗文案与类名全带 bill。第二条入口进来前必须先泛化。

## 需求拆分（用户确认后的口径）

| 要求 | 落点 |
|---|---|
| 复习计划换成 bz review | `DOMAINS.review` 的 `commandId` 改成对方命令 `bz-review:review-open`，加 `external.dimHint` |
| 和 bz bill 流程一样 | 走 `home/external-entry` 的灰化 / 缓存 / 打开，`home/external-modal` 的说明小窗与直装 |
| 名字改成「复习」 | `DOMAINS.review.name` = 「复习」；预览卡「去复习计划 →」改「去复习 →」 |
| 没装变灰（增强 4） | 入口行 / 移动瓦片 `--dim`：降透明度 + 图标去色；灰字「未安装 · 点击安装」 |
| 装完自动打开、首页让位（增强 4） | 小窗 `onInstalled` 先关首页，再执行对方命令 |
| 失败可重试、带 GitHub 链接（增强 4） | 小窗内红条显示原因，按钮变「重试」；按钮跳 GitHub 仓 |
| 移动端瓦片同灰（增强 4） | `tilesHtml` 的 `dimmed` 参数（记账本已铺好，本次共用） |
| 计数与逾期彩点（增强 5） | 口径不变，**来源换成插件那份**：`core/review-source` 按「bz review 装没装」分两条（它自己的 `bz-review/storage` / bz 的 `CONFIG/STORAGE`） |
| 右侧快捷菜单（忽略 2） | `DOMAIN_MENU_RAW.review` 整条移除，不挂 |
| 时间线痕迹（忽略 3） | 跟着计数换来源（同读 `core/review-source`）；字段两边一致，痕迹照常 |
| bz 自己的复习域（第 6 条） | 本次不动，仅让出首页入口位 |

## 改动清单

| 文件 | 改动 |
|---|---|
| `src/home/external-entry.ts`（新） | 由 `bill-entry.ts` 泛化：`EXTERNAL_SPECS` 表、按域 id 的状态缓存 / 灰化集合 / 异步补丁 / `launchExternal` |
| `src/home/external-modal.ts`（新） | 由 `bill-modal.ts` 泛化：`COPY` 表（bill / review 各自副题与 About 原文）、标题与图标取自 DOMAINS、强调色取自域色 |
| `src/home/bill-entry.ts` / `bill-modal.ts` | 删除（被上面两个替代） |
| `src/home/shared.ts` | `review` 条目改外部入口 + 改名「复习」+ 新命令；删 `DOMAIN_MENU_RAW.review`；`external` 注释补外部入口契约；预览卡文案改名；`DOMAIN_MENU` 域数注释 15 → 14 |
| `src/home/ui.ts` | import 换成 external 版；`openExternalEntry` 传域 id；`refreshBillDim` → `refreshExternalDim` |
| `src/home/index.ts` | 卸载时清 `resetExternalEntryCache` |
| `src/home/styles.css` | 弹窗类名 `bz-home-bill-*` → `bz-home-ext-*`；局部 token `--hb-*` → `--hx-*`；强调色改 `--hx-accent`（域色注入），图标底与阶段条用 `color-mix` 取 12% / 8% |
| `src/core/reader-install.ts` | `REVIEW_SPEC` 加 `autoInstall: false`；删掉不再有调用方的 `readBillInstall` / `installBillPlugin` 包装；注释同步 |
| `src/core/review-source.ts`（新） | 复习数据来源解析：读 bz review 的 `data.json` → `storagePath` → 它的 `review.json`；没装回落 bz 自己的工作副本；`reviewStatsOf` 算在册 / 逾期 / 明天到期 |
| `src/home/river.ts` | `collectReviewCounts` 优先读 bz review 那份，没装才走原 `loadItems` 路径 |
| `src/home/timeline-collect.ts` | `collectReview` 改用 `readReviewItems`（跟着计数换来源） |
| `src/bookshelf/review-usage.ts` | 删本地 `storageDirOf`，改用 `bzReviewStorageDirOf`（顺手修正过期的 `CONFIG/STORAGE` 缺省） |
| `tests/core/review-source.test.ts`（新） | 目录安全、两条来源与优先顺序、旧形态与坏 data.json、三个人数口径 |
| `tests/home/external-entry.test.ts`（新） | 由 bill 版迁移 + 补 review：登记表、灰化四态、两条入口各算各的、双份缓存、`launchExternal` 三分支 + commandId 回落 |
| `tests/home/external-entry-ui.test.ts`（新） | 两条入口各跑一遍：灰行与灰字、点灰行弹小窗且不执行命令、装好点击直达 |

## 边界（知情项）

- **bz 自己的复习域还在**：命令面板仍有 `bz-review-open` 等一套命令，设置面板仍有「复习计划」页；本次只让出首页入口位。整体退役另立事项。
- **自动进「首页入口」编辑器**：两条外部入口就是 `DOMAINS` 里的条目，所以「设置 → 首页 → 入口」里天然有「复习」「记账本」两行——能拖动排序、点 × 隐藏、点 + 加回，与普通域完全一样（桌面端与移动端各一份、互不影响）；隐藏只影响首页显示，不影响插件装没装。位置上**不在**「通用」页（那页是通知、存储路径与外观）。
- **数据来源换了**：bz review 的缺省存储目录是库根 `bz-review/storage`（它自己 `settings.ts` 写明「与 bz 的默认值故意不同……不会抢同一个 review.json」），**不是** bz 的 `CONFIG/STORAGE`。所以计数、逾期彩点、时间线痕迹都改由 `core/review-source` 解析来源：装了 bz review 读它那份，没装才回落 bz 自己的工作副本；装了但一张卡都没有时报 0（不拿 bz 的旧数据冒充）。顺带修正了 `bookshelf/review-usage` 里过期的缺省目录常量（还写着 `CONFIG/STORAGE`）。
- **引导页仍自动装 review**：首装队列（reader → review → bill）不变；`autoInstall: false` 只关掉启动链的静默补装。
- **菜单少四条**：开始复习 / 加入复习计划 / 复习计划分析报告三条域动作，加上 `DOMAIN_MENU` 末尾统一追加的「设置」直达（bz 复习设置页），都从首页右键与长按抽屉里消失（整条 `DOMAIN_MENU.review` 移除）；同样的动作在 bz review 插件的命令面板与面板里都有，bz 自己的复习设置页仍可从「设置」面板进。
- **灰化依赖域色**：小窗强调色取 `DOMAIN_DOT.review`（紫 `#7c5cd6`），暗色主题提亮 28%；记账本沿用绿 `#5f7f57`。

## 守卫

- `tests/home/external-entry.test.ts`：`externalSpecOf` 只认两个域；灰化四态；`externalDimmedIds` 两条入口各算各的（都没装 / 只装 bill / 都装）；`dimmedFromCache` 同步集合；5 秒缓存 + fresh + 双份缓存；`launchExternal` 未装 / 已装 / 禁用先启用 / commandId 回落。
- `tests/home/external-entry-ui.test.ts`：`describe.each` 对 bill 与 review 各跑三例——灰行灰字、点灰行弹 `.bz-home-ext-modal` 且不执行命令、装好不灰且点击执行对方命令。
- `tests/core/reader-install.test.ts`：bill 的 `autoInstall: false` 用例照旧；review 新加三条（spec 上就是 false / 没装不发请求 / 装了照常更）。
- `tests/core/review-source.test.ts`：存储目录安全（上跳与点目录回落库根）、装了读插件那份、没装回落 bz 自己、装了没卡返回空数组、`{ items: [] }` 旧形态、坏 data.json、优先顺序、三个人数口径。
- `tests/bookshelf/review-usage.test.ts`：缺省目录常量跟着改正（`bz-review/storage`）。
- `tests/core/setup-wizard.test.ts`：首装队列 order 不变。
- `tests/home/entry-menu.test.ts`：`DOMAIN_MENU` 形状契约（review 不再有菜单）。

## 验收

- `node scripts/test-affected.mjs --since master` → 712 文件 / 10533 用例全绿；
- `npx tsc --noEmit` 干净；
- 真机（独立实例 `review-a`，桌面 1024×800 + 移动 390×844@3x）：灰行 → 小窗 → 真实安装（GitHub Release 可达，装的是 1.0.4）→ 自动打开 → 装完不灰 → 已装直开 → 禁用不灰 → 禁用点击自动启用；另验「计数 / 彩点 / 时间线改读 bz-review 那份数据」（往它存储目录放一张逾期卡，首页显示 1 张 · 逾期 1）。
  报告 `D:\Obsidian\bz-private\verify-issue-573\report.md`，截图 12 张（`screenshots/` 与 `D:\Obsidian\bz-media-archive\未归版本\review-home-entry\screenshots\` 各一份，不入库）。

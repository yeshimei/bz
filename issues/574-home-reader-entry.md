# 574 · 首页「读书」入口：指向 bz reader，副题与书库同口径

- 状态：实现已落地（2026-12-01，worktree `bz-review-entry` 之后的同一批；只部署测试库，未合并主分支）
- 提出：2026-12-01 用户原话——「对于 BZ Reader：标题显示为『读书』，副标题和书架保持一致，也显示对应读书的数量。放到复习的上面」
- 相关：ADR-0304（外部入口机制）、ADR-0303（记账本入口）、ADR-0298（书库未装 reader 的引导口径）

## 背景

首页入口列里已经有「书库」（bz 自己的 bookshelf 域）与「复习」（bz review 插件）。bz reader 是配套阅读器插件，此前首页只有「书库」这一格代表书，没有直达阅读器的入口。用户要求补一条，形态与记账本 / 复习一致（外部插件入口），并明确三件事：名字叫「读书」、副题与书库一致、位置在复习上面。

## 需求拆分

| 要求 | 落点 |
|---|---|
| 标题「读书」 | `DOMAINS.reader.name`；图标 `book-open-text`（书库的 `book-open` 让开，一个是我收的书、一个是我正在读） |
| 副题和书架一致、显示读书数量 | `riverCountText` 加 `case 'reader'`，与 `case 'bookshelf'` 同一句「在读 N · 读完 M」；采集层不用动（复用 `collectBookshelfCounts` 的结果） |
| 放到复习上面 | `DOMAINS` 声明位置从书库之后移到影院与复习之间；老用户的 home.json 经 `applyOrder` 的「声明位前驱」规则会落到复习之前（前驱是影院） |
| 与记账本 / 复习同一套交互 | `EXTERNAL_SPECS.reader = READER_SPEC`；灰化、小窗直装、装完自动打开、禁用先启用全部复用 |

## 边界

- **不是 bz 的域**：`bz-reader:open` 是对方命令，不进 bz 命令表，不进 `DOMAIN_MENU`，不参与彩点与时间线。
- **首屏壳期**：`riverCountText` 在 `pending` 时返回 null，入口行回落域副题「EPUB / PDF · 划线 · 听书」；慢数据到了再换成「在读 N · 读完 M」。
- **autoInstall 改成 false**：与记账本 / 复习同口径——没装时启动链不静默装，首页「读书」才会出现「灰化 → 点击安装」那条路；引导页首装队列不受影响，新机器照样一次配齐。已装用户照常跟随自动更新。
- **与「书库」并存**：两个入口都留着，一个进书架墙、一个进阅读器；这是用户要的，不是重复。

## 守卫

- `tests/home/river.test.ts`：`riverCountText('reader')` 与 `bookshelf` 同句；空数据时「在读 0 · 读完 0」。
- `tests/home/external-entry.test.ts`：`externalSpecOf('reader')` 指向 bz reader；`externalDimmedIds` 三条入口各算各的（都没装 / 只装 bill / 装 bill+review / 全装）。
- `tests/home/external-entry-ui.test.ts`：`describe.each` 加 reader 一例，跑灰行灰字、点灰行弹小窗不执行命令、装好点击直达。
- `tests/review-fix-b.test.ts`：`iconOf()` 条目数基线 19 → 20。
- `tests/core/reader-install.test.ts`：adapter 未就绪（exists 抛错）时信内存清单，不把装好的说成没装。

## 验收

- `node scripts/test-affected.mjs --since master` → 712 文件 / 10537 用例全绿；
- `npx tsc --noEmit` 干净；
- 真机（独立实例 `reader-a` / `reader-b`，桌面 1024×800 + 移动 390×844@3x）：读书在影院与复习之间、副题「在读 0 · 读完 0」与书库同句、首帧不灰；
  报告 `D:\Obsidian\bz-private\verify-issue-574\report.md`，截图 2 张（`screenshots/` 与素材库各一份，不入库）。

## 顺带修的（真机撞上，不在原始需求里）

`readPluginInstall` 的首帧误判：adapter 未就绪时会把「装着」判成「未装 + 半装」，外部入口先灰一下、重开才好。改成「查不成不覆盖内存清单」「有清单记录不算 broken」两条，见 ADR 无关，落在 `src/core/reader-install.ts` 的注释里。

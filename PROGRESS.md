# PROGRESS — 包仔（bz）插件开发进度

> 进度同步总表（AGENTS.md）。每票一节，状态：计划中 → 进行中 → 门禁 → 已交付。

## Issue 576 — 自动更新只更新已安装的配套插件（卸载后不装回）

**状态：已交付**（2026-12-17，已合并 master @ `f5022e2d`；来自 QQ 交流群反馈，只部署测试库）

- [x] 契约页 `.scratch/update-installed-only/spec.md`
- [x] 测试（红）：未装/半装跳过、force 不装回、整趟不装回、未装不查最新版、全未装时「全部更新」禁用、全部更新只更已装
- [x] 实现：`autoUpdatePlugin` 健康安装检查；设置面板 `healthy` 过滤刷新/全部更新；注释同步
- [x] 文档：ADR-0306、issue 576、`CONTEXT.md`
- [x] 门禁：`test-affected --since master` 720 文件 / 10632 用例全绿 + `tsc --noEmit` 干净 + esbuild 成功
- [x] 自审：`code-review` 两轴 + `git diff master...HEAD`
- [x] 真机：桌面 + 移动（未装不查最新版、卸载后不装回、已装照常更新、手动安装可用），报告 `D:\Obsidian\bz-private\update-installed-only\report.md`
- [x] 外部反馈闭环：合并 master、写 `bzr-data.json`（fb-20261217-qqg-02）、推 JSON、QQ 频道反馈看板跟踪帖、QQ 群回复 @睡觉时不困

## Issue 574 — 首页「读书」入口：指向 bz reader，副题与书库同口径

**状态：进行中**（2026-12-01，复用 issue 573 的外部入口机制；只部署测试库）

- [x] `DOMAINS` 加 `reader`（名字「读书」、图标 `book-open-text`、品牌棕 `#8a6a3a`），声明在影院与复习之间：
      老用户的 home.json 经 `applyOrder` 的「声明位前驱」落到复习之前
- [x] 副题与书库同口径：`riverCountText` 的 `reader` 分支复用 `bookshelf` 那句「在读 N · 读完 M」，
      采集层不动（同一个书架，一个管收、一个管读）；首屏壳期回落域副题
- [x] `EXTERNAL_SPECS` 加 `reader: READER_SPEC`：灰化 / 小窗直装 / 装完自动打开 / 禁用先启用全套复用
- [x] `READER_SPEC.autoInstall` 改成 false（与记账本 / 复习同口径）：没装时启动链不静默装，
      「灰化 → 点击安装」那条路才留得住；引导页首装队列不变
- [x] 读书小窗的描述改回 bz reader 的 GitHub About 中文原文（原先写的是意译版）
- [x] 测试：`riverCountText('reader')` 同句断言、`externalDimmedIds` 三条入口各算各的、
      UI 用例加 reader 一例、`iconOf()` 基线 19 → 20
- [x] 门禁：712 文件 / 10537 用例全绿 + `tsc --noEmit` 干净
- [x] 真机：桌面 + 移动各一套（读书在影院与复习之间、副题「在读 0 · 读完 0」与书库同句），
      并卸载 bz reader 复验「灰行 → 小窗 → 真实下载 → 自动打开 → 回首页不灰」，
      报告 `D:\Obsidian\bz-private\verify-issue-574\report.md`
- [x] 顺带修 `readPluginInstall` 首帧误判（adapter 未就绪时把「装着」判成「未装 + 半装」，
      外部入口先灰一下）——读书是必装项，这条最明显

## Issue 573 — 首页「复习计划」换成 bz review 插件入口，改名「复习」（ADR-0304）

**状态：进行中**（2026-12-01，worktree `bz-review-entry`，基于 `feat/bill-entry`；只部署测试库）

- [x] 外部入口机制泛化：`home/external-entry.ts` 用 `EXTERNAL_SPECS`（域 id → PluginSpec）登记，
      状态缓存从单例改 `Map`，灰化集合 / 异步补丁 / 打开命令都按域 id 走；加第三个入口只需
      `DOMAINS` 与 `EXTERNAL_SPECS` 各加一行
- [x] 一扇窗服务两条入口：`home/external-modal.ts` 用 `COPY` 表放各自副题与 GitHub About 原文，
      标题与图标取自 DOMAINS、强调色取自域色（暗色提亮 28%），账单类文案不再硬编码 bill
- [x] `DOMAINS.review` 换绑：`commandId` = `bz-review:review-open`，加 `external.dimHint`，
      名字「复习」、副题「到期卡片队列」不变；预览卡「去复习计划 →」改「去复习 →」
- [x] `DOMAIN_MENU_RAW.review` 三条整条移除（入口已指向另一套面板，菜单会让同一入口通向两处）：
      `DOMAIN_MENU` 15 域 → 14 域
- [x] 数据来源跟着入口走：新增 `core/review-source`（读 bz review 的 `data.json` → `storagePath`
      → 它的 `review.json`；没装回落 bz 自己的工作副本），计数、逾期彩点、时间线痕迹三处一起换
      来源；顺手修正 `bookshelf/review-usage` 里过期的缺省目录常量（bz review 的缺省是库根
      `bz-review/storage`，不是 `CONFIG/STORAGE`）
- [x] `REVIEW_SPEC` 加 `autoInstall: false`（与 bill 同口径，留住「灰化 → 点击安装」）；引导页
      首装队列（reader → review → bill）不变；删掉无调用方的 `readBillInstall` / `installBillPlugin`
- [x] 门禁：`test-affected --since master` + `tsc --noEmit`
- [ ] 真机：独立实例（灰行 → 小窗 → 装好不灰 → 点击直达，桌面 + 移动各一套）
      + 补测「已装直开」「装了但禁用」
- [ ] bz 自己的复习域（`src/review/`）整体退役 —— 不在本次范围

## Issue 572 — 首页「记账本」入口：直装独立插件 bz bill，未装灰化 + 小窗安装（ADR-0303）

**状态：进行中**（2026-12-01，worktree `bz-wt-bill-entry`；门禁与真机待走，只部署测试库）

- [x] `COMPANION_SPECS` 加 `BILL_SPEC`（reader → review → bill）：设置「插件」组、引导页检测屏、
      ③ 首装队列、启动自动更新四条线共用一份，安装链路零复制；`autoInstall: false` 让启动链只更不装
      （没装时保留「灰化 → 点击安装」那条路）
- [x] `DOMAINS` 加 `bill`（收藏本之后、`external{pluginId, dimHint}`），图标 `wallet`、品牌绿 `#5f7f57`
- [x] 未装 / 半装 → 入口行与移动瓦片灰化（`--dim`）+ 灰字「未安装 · 点击安装」；
      装了但禁用 → 不灰，点击先启用
- [x] 点击未装 → 本域小窗（`uiModal` 皮肤 `bz-home-bill-modal`）：GitHub About 中文描述、
      「已上架社区市场」说明、GitHub 入口 + 稍后；主按钮直装三件套 → 自动启用 → 执行
      `bz-bill:open-home` 打开主面板；失败原地显示原因并可重试
- [x] 状态读盘 5 秒缓存 + 点击恒 fresh；首帧按缓存同步渲染、异步核对后就地补丁
- [x] 门禁：`test-affected --since master`（711 文件 / 10510 用例）+ `tsc --noEmit` 全绿
- [x] 真机：独立实例桌面 + 移动各一套（灰行 → 小窗 → 失败红条 → 装好不灰 → 点击直达），
      报告 `D:\Obsidian\bz-private\verify-issue-572\report.md`
- [ ] 上线前：给 bz-bill 的码云仓补 Release（备用通道现在恒 404）

## Issue 494 — 在线资源机制四改：清单驱动行集合 + 组级全部更新 + doc 版本区间 + 条目体积（ADR-0207）

**状态：已交付**（2026-09-27，用户采纳 `review-online-resources.md` 第 1–5 条）

- [x] 第 1 条（纲）：「在线资源」组改**清单驱动**——删 `FALLBACK_ROWS`（写死的四行），
      行集合与行序改由清单顶层 `rowOrder` 决定（保留 id `'skins'` = 皮肤聚合行）；
      缺席回落「docs 顺序 + skins 末位」、漏提的 doc 与 `skins` 都补末尾；**无缓存清单则没有资源行**（只剩两行操作行）
- [x] 第 2 条：新增组级「全部更新」行恒在 `rows[1]`（`rows[0]` 仍是 `visibleWhen` 门控的「检查更新」）——
      有待办且有更新 → 全部更新 N（N = 待办**行数**）、只有未下载 → 全部下载 N、全部就绪 → 全部更新禁用（字面保持动作词，
      不换成「已是最新」）、无清单 → 等待检查更新禁用；按行序**串行**跑未就绪行、每条落盘后同步一次行态、失败聚合一条 error 通知、
      `__all__` 哨兵拦重入（置忙提到首个 `await` 之前，与 issue 492 同口径）
- [x] 第 3 条：`ManifestDocEntry` 补 `since` / `until`，判定复用 `skin-pack` 的 `isInVersionRange`
      （首参泛化为 `{ since?: string; until?: string }`）；**区间外 = 该行不呈现**（旧版插件不误报可下载）；
      `readPluginVersion` 加 `export` 供面板做过滤
- [x] 第 4 条：清单 docs 与 skins 条目各加 `size`（构建期 `fileSize` 对 `downloads/` 已出版产物 `statSync` 现算，
      与 `sha256` 同源）；行描述只在**已就绪**态捎带体积（doc 单文件 / 皮肤取区间内合计），
      清单没登记 `size` 时逐字退回旧口径（不出空括号）
- [x] 第 5 条：双源基址收成零依赖叶子模块 `core/remote-base.ts`（`REPO_BASES` / `repoRemotesFor` /
      `downloadRemotesFor`），`remote-asset.ts` 的 `remotesFor` 与 `self-update.ts` 的 `REMOTE_BASES` 都改为消费它，行为逐字不变
- [x] 构建期守卫：`build-manifest.mjs` 显式维护 `ROW_ORDER` 并守卫三件事——覆盖 `DOCS` 全部 id、
      含保留 id `'skins'`、除 `'skins'` 外不得有 `DOCS` 没有的 id（漏登记后果是**资源在组里掉行**，只在用户机器可见，必须构建期炸）
- [x] 解析宽容度：`since`/`until` 只认非空字符串、`size` 只认有限正数、`rowOrder` 必须是逐项非空字符串的数组——
      任一不合格**只丢弃该字段**（回落默认），不让整份清单失效；故新旧清单**双向兼容、发布顺序无硬约束**
- [x] 测试：`download-manifest.test.ts`（doc 的 since/until/size + skin 的 size + rowOrder 正常/坏形/缺席 +
      必填字段缺失仍整份失效）、`online-resources.test.ts`（清单驱动行集合与顺序、版本区间过滤、体积、
      全部更新行四态与组级动作、原有失败态/跨入口同步/补丁边界按新索引对齐，30 例）、`smoke.test.ts`（无清单只剩两行）
- [x] 原型产物重出（`node scripts/build-preview.mjs`）——`download-manifest` / `remote-asset` / `skin-pack` 是 8 个域
      `prototype-behavior.js` 的声明输入，改完必须重出，否则 `preview-freshness` 守卫红
- [x] `downloads/manifest.json` 重出（新增 `size` 与 `rowOrder`）——不重出则体积与行序不生效，`pnpm manifest --check` 会标不同步
- [x] 门禁（worktree）：`pnpm exec tsc --noEmit` 0 错 + 全量 **545 文件 / 8156 用例、8155 绿**——
      1 例 `tests/memo/ui.test.ts`「行内勾选完成」为**环境计时抖动**（该文件单独跑 60/60 全绿，且不引用原型产物）；
      前一轮全量同一位置落在 `tests/pomodoro/ui.test.ts` 超时、干净主仓亦可复现同型——**失败项每轮游走**，与源码无关；
      主仓同口径复跑：`tsc` 0 错 + **545 文件 / 8156 用例、8155 绿**（该轮落在 `tests/people/generate-ui.test.ts`，单独跑 25/25 全绿）。
      三轮全量的失败项分别是 pomodoro / memo / people，**互不相同且各自单独跑全绿**——据此定性为机器负载抖动
- [x] 收尾：合并回主仓（fast-forward 至 `2b8a0551`）+ `skin-pack` / `changelog` / `catalog` / `manifest` 按序重出
      + 主仓构建部署（`pnpm run build`，同步 main.js）
- [x] 顺带补齐：`package.json` 从来就没有 `manifest` 脚本（`skin-pack` / `catalog` / `changelog` 都有），
      而 ADR-0203 / 0204 / 0207 与 CONTEXT.md 一直写「跑 `pnpm manifest`」——补 `"manifest": "node scripts/build-manifest.mjs"`，让文档里的发布链真能跑
- [x] 复检修正（用户反馈）：组级「全部更新」行按钮字面**恒为动作词**——全就绪时不再换成「已是最新」
      （行名说动作、钮上却是状态词，读起来像状态提示而不是按钮；「没得做」改由禁用态表达，就绪事实由各行自述）。
      同步 ADR-0207 §3 表、测试断言、「全部更新」行的 `allButton` 注释，5 个域原型产物重出
      （`commit 30f93a9e` → 主仓部署 `936cca87`，同时刷新 changelog / manifest）
- [x] 门禁（复检修正）：`tsc` 0 错 + 全量 **545 文件 / 8156 用例、8155 绿**——唯一一例
      `tests/pomodoro/ui.test.ts`「第 4 个专注完成 → 长休开始声（392Hz）」仍是已知环境计时抖动（隔离复跑 6.2s 通过）
- [x] 复检修正二（用户反馈）：组标题下凭空多一条线——行分隔线是行的 `border-top`，首行靠
      `.bz-sp-group-body .bz-sp-set-row:first-child { border-top: 0 }` 抑制；当**首位是看不见的门控行**
      （本组「检查更新」恒在首位且按需隐藏）时，抑制落在隐藏行头上，下面那行就把线画到了标题底下。
      补一条同族规则：`…:first-child[style*="display: none"] + .bz-sp-set-row { border-top: 0 }`——
      **只治「首位被隐藏」这一种情形**，中间行被搜索过滤藏起来时分隔线照旧保留（那正是该有的样子）。
      根 `styles.css` 由 `scripts/build-css.mjs` 聚合，已重出
- [x] 门禁（复检修正二）：`tsc` 0 错 + 全量 **545 文件 / 8156 用例、8155 绿**——仍是同一条
      `tests/pomodoro/ui.test.ts`「第 4 个专注完成 → 长休开始声（392Hz）」超时（隔离复跑通过，本次 10.0s／上轮 6.2s，
      耗时本身在 6–10s 浮动，全量并发下越过 20s 上限）。**本次改动是纯 CSS 聚合产物，与番茄钟计时逻辑无交集**


## Issue 325 — 自动关联迁入知识盒：三盒为界、三盒恒含索引（ADR-0141 / ADR-0142）

**状态：已交付**（worktree 门禁：tsc 0 错 + 全量 319 文件 5053 用例绿——仅原型产物新鲜度 8 项待主仓重出）

- [x] 正名**自动关联**并迁归属不迁内核：设置组从第二大脑设置页迁到知识盒「自动关联」组、
      两条命令改 `bz-knowledge-relink` / `bz-knowledge-link-all`（`bz-secondbrain-rebuild-index` 留本域）；
      引擎 `src/secondbrain/link-agent/` 与向量索引原地不动，知识盒仍经 `core/link-now.ts` 的 LinkBridge 消费
- [x] 范围恒为三个盒子（`core/knowledge-boxes.ts` 新增 = 解析单源）：被处理端与候选端都限，
      `linkAgentScopes` 键退役（onload 忽略旧值），**手动命令与知识盒通道不再豁免**（盒外 `out-of-scope` 拒绝并提示）
- [x] 三盒恒含索引：`ALLOW_PATHS` = 三盒 ∪ 白名单额外目录（值里三盒条目 onload 剔除、幂等）；
      「白名单空 = 什么也不录」分支删除；两处「请去补白名单」引导退役；白名单行降级为「额外检索目录」
- [x] canvas 只作候选来源：`chunk.canvasToText` 抽节点文本（text > label > file > url），
      索引来源扩「md + canvas」；`computeBackfillTargets` 仍只收 `.md`（canvas 无 frontmatter 无处写 related）
- [x] 存量补链堵漏：`link.state` 记「已尝试且 0 条」——AI 判无关联的笔记正文未变不再重跑（此前每次启动重跑）
- [x] 挂载建议召回改**卡片盒白名单**（ADR-0142，修订 ADR-0140 排除式）：六类形态缩编为四类
      （image/video 目标退化为只服务用户自己写的双链），空卡片盒 = 空建议集；缓存版本 v3 → v4
- [x] 测试：新增 core/knowledge-boxes、secondbrain/allow-paths、core/auto-link-migration 三文件；
      改写 link-agent 数据/UI、vector-store、mount-suggest、smoke 命令清单、知识盒 schema 断言；
      知识盒 schema 纳入文案 lint（域组 C）
- [x] 交付后双轴 review（子代理跑 Standards + Spec，固定点 `e02ebabb`）：无硬违规、无缺失项；
      三条待办已修（范围判定真走 core 单源 / 逗号目录串解析收进 core `parseDirList` /
      processNote 与 applyLinks 合并为同一守卫），并校正 `docs/agents/issue-tracker.md`
      （原文写的是 `.scratch/` 那套，与本仓 `issues/` + `docs/adr/` 不符）


## Issues 309-313 — 知识盒录入改版：四名词入口 + 关联行显式双链 + 影像两界面 + AI 多模态 + 图版（ADR-0135/0136）

**状态：已交付**（主仓库全量 4802 测试绿 + tsc 0 错 + 原型 CDP 自检 42/42；2026-09-14 合并并构建部署）

- [x] issue 309：录入入口收四枚名词（名词 / 段落 / 图版 / 影像，图版在影像前——复核改序）；
      段落录入与名词同壳（AI 自动标题）；属性区「关联」行 = AI 出内容即起跑第二大脑预演
      （preview/apply/now 三段显式通道 `core/link-now.ts`），删除 link agent 对 knowledge:tasks 的被动订阅
- [x] issue 310：影像入口直达录入界面（解析后才展开下半表单）；处理面板 660×480 不遮挡主窗、
      头部左计数/右图标组、历史并入面板内切换；emoji 全部退役改 lucide 图标；
      数据层 `read()` 非数组形状兜底（实测 `data.push is not a function` 事故）
- [x] issue 311：`core/ai` 多模态通道（`AIInput = string | {text, images}`，OpenAI content 数组 +
      base64 data URL；DeepSeek V4.1-Flash 原生读图；带图空闲超时 180s；纯文本报文零变化）
- [x] issue 312/313：图版 = 第四类录入（拖入 / 点选 / Ctrl+V 粘贴，**多图上限 9**，缩略图网格可删），
      读图成文 → 预览 → 确认写入（图先在内存、写入才落盘）；笔记正文**文字在上、图片在下**；
      图片目录设置键 `knowledgeImageFolder`（留空回落 `<文献目录>/assets`，设置行带 fallbackValue）

## Issue 307 — b23.tv 短链解析：落地页补全元信息 + 写回规范链接（ADR-0134）

**状态：已交付**（主仓库全量 4772 测试绿 + tsc 0 错 + 真网络端到端核对 + 原型 CDP 自检 16/16；2026-09-14 合并并构建部署）

- [x] 反馈（用户手机端实测，2026-09-14）：App 分享短链 `https://b23.tv/AtDgBVH` 解析后只有标题，
      UP主「（未取到）」/分P 空框/清晰度只剩「最高」
- [x] 根因：**与移动端无关**——短链 URL 无 BV 字样 → 只走 ADR-0133 明写的「页面 `<title>` 清洗」兜底；
      实测落地页 HTML 里其实带 `og:url`（BV 号）与 `__INITIAL_STATE__`（桌面 `videoData` / 手机 `video.viewInfo`，
      字段与 view API `data` 同名；多 P 视频三方逐字段比对一致）；同根因第二处伤：下载器 `extractBv` 只认
      URL 里的 BV 号，短链任务进队列后在下载阶段报「无法识别 BV 号」
- [x] 实现：`video-meta.ts`（parseBvidFromHtml / extractInitialState 平衡括号扫描 / videoDataFromState /
      metaFromVideoData 净化单源 / fetchFromPage 带桌面 UA+Referer；降级链 view API → 落地页 state → `<title>`
      → 失败态；`VideoMeta.bvid` 回传；resolveVideo 用 meta.bvid 查档）；`source.ts` canonicalVideoUrl；
      `ui.ts`（解析成功写回规范链接 / 切 P 用 meta.bvid / 保存落库规范 URL / backfill 筛选扩为「缺标题或 URL 无 BV」
      + `_persistResolved` 补 url → 存量短链任务自愈）
- [x] 测试：video-meta 15→24、ui 33→35（短链 state 补全 / 手机形态 / 坏 JSON / API 失败回退 / 写回规范链接 /
      切 P 查档 / 落库规范 URL / 存量自愈）；**真网络端到端核对**（真实短链 → 标题+央视频+BV1twYY6dEwB+199s，
      cookie 下档位 [1080,720,480,360]，完整链接仍单请求）；原型 fake 加 b23 落地页罐头，CDP 自检 knowledge 16/16
- [x] 独立 review（子代理）：P2×1（非视频 B 站页 bvid 误提取会静默改写 URL，已修：og:url 只认 /video/ 路径段、
      state bvid 只从 videoData/viewInfo 取、needsBvidRepair 收口 backfill 与落库）+ P3×6 逐条收口
      （bvid-only 成功判据 / backfill 域与状态收口 / 切 P 档位查询补序列号判据 / state 边界与请求顺序用例 /
      写回保护与 meta.bvid 兜底隔离 / 短链超时上界写进 ADR）
- [x] 文档：ADR-0134、CONTEXT（录入元信息补短链路径 + 新增「短链解析」词条）、spec、issues/307
- [x] 合并回主仓库（99820b1b）→ 产物重出（bc2ecf63）→ 构建部署（主 main.js 08:31）


## Issue 306 — 知识盒视频录入改链接解析式（ADR-0133）

**状态：已交付**（全量 4752 测试绿 + tsc 0 错 + 真机 CDP 自检 13/13；2026-09-14 合并并构建部署）

- [x] 拍板链（grill-with-docs 四轮，2026-09-14）：解析按钮替 450ms 防抖；只读信息区（标题/UP/分 P 下拉/时长）；
      双把手进度条 + 时间框双向联动（↑/↓ ±1s，Shift ±10）；失败态手填分 P 与时间范围、下次打开自动重抓并替换显示；
      抓取成功即落库（只补缺失）；单 P 隐藏分 P 字段；B站 cookie 内置插件设置支持移动端（设置行「从 CLI 导入」）；
      AI 组改名「AI 与凭据」并收编影院 ApiZero Key / 豆瓣 Cookie；档位默认全局档（不可用回落最高可用并提示）；
      两端统一「保存」仅入队不自动处理；打开主面板对缺标题任务自动重抓
- [x] 实测支撑：view API 单响应含 pages/duration（现 video-meta 已在调同一接口，零新增请求；54P 全量返回、时长逐项求和一致）；
      未登录 playurl 档位上限 720P（账号级限制与视频无关）；带登录 cookie 完整档位（[1080,720,480,360]）；
      **实现期实测确认免 wbi 签名**（未签名带 cookie 即通，不移植 wbi/md5）；档位采用前置 nav 登录态校验
- [x] 实现：`src/knowledge/range-bar.ts`（新，自绘双把手：set 钳制 / 键盘 / pointer 拖拽 / touch-action 仲裁）；
      `video-meta.ts`（pages/duration 净化 + isCookieLoggedIn + fetchVideoQualities + resolveVideo 组合）；
      `ui.ts` 弹窗重构（解析态机 + 序列号过期丢弃 + 自动重抓不阻塞保存 + 卡片分 P/时长）；
      `data.ts`（secToTimeText/timeTextToSec + duration 字段）；`settings.ts`（bilibiliCookie 键）；
      `settings-main-schema.ts`（AI 与凭据组 + 从 CLI 导入按钮）；`cinema/settings.ts`（两项挪走）；
      `tools/bili-downloader/core.js`（quality 映射任意档位数字串）
- [x] 测试：知识盒域 168 passed（data helper 往返 / range-bar / 解析态机 / 范围联动 / 档位默认规则 / 自动重抓 / 切P门禁 / 编辑态落库）；
      设置面测试适配（组名/徽标/组序/行序）；原型产物重出（knowledge 等 7 域）
- [x] 文档：ADR-0133、CONTEXT（录入元信息重写 + 清晰度档位 + 凭据）、spec、issues/306
- [x] 合并回主仓库（675fead6）→ 主仓库构建部署（58801457）→ 清理 worktree


## Issue 266 — 备忘录移动端真全屏三处 UI 缺陷（ADR-0120）

**状态：已交付**

- [x] 需求（用户拍板，2026-09-10）：移动端真全屏下三条 UI 问题，**均不改功能逻辑**——
      ① 没有关闭按钮；② 没有「添加备忘的弹窗按钮」；③ 输入框不跟随软键盘、被键盘盖住
- [x] 根因 A（无关闭钮）：头行 markup 与行为接线一直都在，被两层叠加藏掉——
      皮肤层 `.bz-memo-skin-{paper,editorial} .bz-panel-head-btns{display:none}` 藏整组
      （**默认皮肤即 paper**，`src/settings.ts:488`，故是开箱即中的默认路径）
      + 移动端无恢复规则；真全屏下点遮罩关闭不可能触发（面板盖住遮罩）、手机无 ESC 键，
      故钮组藏掉后无任何可用关闭入口
- [x] 根因 B（无新建入口）：新建钮在 `.bz-main-head` 内，被移动端 `display:none` 整行隐藏，
      新建只剩底部录入条（一句话快速添加，不是完整表单弹窗）
- [x] 根因 C（键盘遮挡）：真全屏面板写死 `height: 100vh`，而 `100vh` 是布局视口高度、
      **不随软键盘收缩**；项目此前无任何 core 级视口层（`dvh`/`--bz-vh` 全仓零命中）。
      另有隐蔽一环：面板父层 `.bz-panel-overlay` 是 `align-items: center` 且 `fixed; inset:0`
      不随键盘收缩——只缩短子面板高度会上下居中内缩，底边仍落在键盘下，必须同时改顶部对齐
- [x] 修复 A（`src/memo/render.ts` + `styles.css`）：关闭钮加独立类 `bz-memo-head-close`
      （不吃核心层 `.bz-icon-btn--close` 等四类历史隐藏规则）
- [x] 修复 B（同上）：头行钮组内新增移动端专属 `.bz-memo-head-new`，
      **复用同一 `data-memo-newbtn` 钩子** → 命中 `ui.ts` 既有委托 `openEditor(null)`，零新增行为；
      桌面隐藏走 `@media (min-width: 769px)` 与全局移动档互补，免掉「后写者赢」的顺序陷阱
- [x] 修复 C 之一（core 只给资源，不代域改几何）：新增 `src/core/viewport.ts`，
      `main.ts` onload/unload 成对 bind/unbind，把 `visualViewport.height` 写进 `--bz-vvh`
      （resize + scroll，iOS 键盘只发 scroll；window resize/orientationchange 兜底）；
      `components.css` 在 `.bz-panel-mtop` 段后补基线 `:root{--bz-vvh:100vh}` +
      `@supports (height:100dvh)` 升级，**核心层不改任何面板高度**
- [x] 修复 C 之二（memo 域消费）：移动端块 `.bz-memo-panel { height/max-height: var(--bz-vvh, 100vh);
      align-self: flex-start; }`——高度随可视视口收缩 + 顶部对齐破父层居中
- [x] 否决「core 一处覆盖全域 13 面板」（曾设计后撤回）：`.bz-panel-mtop` 字面语义只是
      「移动端顶部避让档」，并非「100vh 定高的面板根」——knowledge `.bz-kb-window.bz-panel-mtop`
      是 `top/bottom` 锚定 + `height: auto`、clipbook `.bz-clip-mob-detail.bz-panel-mtop`
      是父级 `inset:0` 的嵌套层，强行 `!important` 会打断这两处；且面板几何归域（ADR-0002 分层）
- [x] 移动端收口段：`src/memo/styles.css` **文件末尾**新增「移动端收口段（issue 266）」
      （头行钮组 `display:flex` 放回 + 关闭/新建钮抬到 32px 可视档，命中区走
      markup 的 `.bz-touch-target` → 44px，与归物本移动端关闭钮同款先例）。
      皮肤段在同文件 :349/:459 更靠前，
      同特异性后写赢 → **无需改 CSS 聚合顺序**（`scripts/build-css.mjs` 未改动）
- [x] 边界核实（未误伤）：核心层未改任何面板几何 → 另外 12 个真全屏域与全部非全屏浮窗
      （小橘 `#chat-panel` 60vh、第二大脑侧浮窗、密码本底部 sheet）**零影响**
- [x] 测试：新增 `tests/memo/mobile-ui-3fix.test.ts` 12 用例（样式源/markup 源/接线源静态断言，
      对齐 ticket 265 手法），覆盖三条修复 + `align-self` 居中陷阱 + 桌面零影响
      + 「核心层不得强改 `.bz-panel-mtop` 高度」反回归锁
- [x] 文档：`issues/266-memo-mobile-fullscreen-3fix.md` + `docs/adr/0120-mobile-viewport-keyboard-height.md`
      + CONTEXT.md 新增词条「移动端真全屏面板标记类 `.bz-panel-mtop`」「移动端可视视口高度 `--bz-vvh`」
      （并修正 `.bz-win-mfs` 已退役的旧表述）
- [x] 门禁：`tsc --noEmit` 0 错 + 全量 **255 文件 / 4116 用例全绿** + CSS 聚合构建验证


## Ticket 177 — 剪藏本×聚合讯融合（clipbook 域，ADR-0082）

**状态：已交付**

- [x] 需求（用户拍板）：news（聚合讯）+ clipping（剪藏本）融合成单一「剪藏本」工作台——聚合讯未读自动进收件流，中意内容一键「保存到剪藏本」转正式剪藏，全程无窗口跳转；原型 .zcode/ui-prototypes/clipping-p3-siteboxes.html
- [x] 新域 src/clipbook/：桌面三栏（rail 源列表/中栏条目/右栏阅读）+ 移动双屏（源胶囊列表 + 详情头栏保存钮），组件库消费 + .bz-clip-* 域样式；数据 news.json（不新增段）+ 剪藏目录扫描 + clipbook.json 侧写（reading/savedArchive）
- [x] 动作闭环：保存 = 写 `归档/网页剪藏/<cleanTitle>.md`（frontmatter 契约 P1-24 + dataviewjs 摘要块）+ 标 news 已处理（read+saved、删 body、stats +1、news:read/saved 域事件——smartcat 行为流三跳依赖保留）；B站视频条目保存分流文献盒（ADR-0068）；移出仅清侧写/news state，目录保留
- [x] 接线：main.ts `bz-clipbook-open` 替换 `bz-clipping-open`/`bz-news-open`（旧域保留并存待删）；settings-panel clipping 域 schema 指向新域；settings.ts 增 clipbookMobileDefaultFullscreen（默认 true）；build-css 收 src/clipbook/styles.css
- [x] 测试：clipbook 29 用例（md/scan/data/ui）+ smoke/lifecycle/settings-panel 适配
- [x] 门禁：tsc 0 错 + 全量 3904 用例绿 + 主仓 build 直出部署（vault 插件目录同步，根 styles.css 含 .bz-clip-*）

## Ticket 175 — 输入框点击聚焦去强化外轮廓（outline）

**状态：已交付**

- [x] 需求（用户拍板）：点击输入框时外围出现的加强外轮廓（outline 焦点环）去除——浏览器对文本录入元素点击聚焦恒匹配 `:focus-visible`，被 core p3 焦点伞规则套上 2px accent 外环
- [x] 方案：`src/core/styles.css` 伞规则后追加精确覆盖——文本录入元素（`input/select/textarea/[contenteditable]`）`:focus-visible` 一律 `outline: none`；选择器与伞规则同构（bz- 伞 + 遗留根 id/类清单），同特异性源顺序胜出；按钮/链接/[tabindex] 键盘焦点环保留
- [x] 核查：各域输入框（review 搜索框、settings-panel `.bz-sp-input`、secondbrain/smartcat 聊天输入、日记搜索框等）均自带 `outline: none` 或经 bz- 伞覆盖，行为统一；checkbox/radio 一并去外环（原生选中态仍可见）
- [x] 门禁：tsc 0 错 + 全量 232 文件 3741 用例绿 + 构建通过（根 styles.css 聚合含覆盖规则，vault 插件目录同步）

## Ticket 回忆墙 — 新域 diary-wall 接入主入口与设置体系（ADR-0081）

**状态：进行中**（数据层/UI 层由并行子代理编写，本票接主线）

- [x] 需求（用户拍板）：日记本域 UI 兼容性冻结，另建全新「回忆墙」媒体优先形态（真实图片/视频/音频瀑布流 + 固定章节栏滚动高亮），不动旧 diary 数据/UI
- [x] ADR-0081：新独立域 diary-wall，复用 diary parser 只读 `我的/日记/*.md`，媒体走 vault getResourcePath，reset 隔离 `bz-` 命名空间，懒加载 + 视口媒体懒加载性能
- [x] main.ts：import `openDiaryWall/unloadDiaryWall` + 命令 `bz-diary-wall-open`（名称「回忆墙」，icon `images`）裸注册 + onunload `unloadDiaryWall`
- [x] settings.ts：`diaryWallMobileDefaultFullscreen` 键（默认 true——媒体优先真全屏设计）+ Settings 接口 + DEFAULT_SETTINGS
- [x] `src/diary-wall/settings.ts`：`diaryWallSettingsSchema()`（`mobileFullscreenGroup` 预设，仅移动端显示）
- [x] `src/diary-wall/index.ts`：`ensureDiaryWall`（幂等懒加载）/ `openDiaryWall` / `unloadDiaryWall`（适配 UI 代理 `DiaryWallAppController.show()` 接口）
- [x] build-css.mjs SOURCES 登记 `src/diary-wall/styles.css`
- [x] 文档：ADR-0081 + CONTEXT.md「回忆墙 (Diary Wall)」词条 + AGENTS.md 领域清单行
- [x] 测试：smoke.test.ts 命令全集加 `bz-diary-wall-open` + 独立用例（命令注册/名称/图标/回调不抛/ensureDiaryWall 幂等）
- [ ] 门禁：tsc 0 错 + 全量测试绿 + 构建验证（等待数据层/UI 层子代理合入后统一跑）

## Ticket 172 — 设置面板新域（settings-panel，ADR-0080）+ 公用样式层提炼

**状态：已交付**

- [x] 需求（用户拍板，grill-with-docs 多轮 + 原型评审）：全域设置聚合入口；桌面 B 侧栏工作台（左导航+右内容，无底部提示/右侧导航条）、移动 M1 命令面板（主面板真全屏+关闭按钮，子面板一律居中弹窗、遮罩点击关闭）；参考 bz 保险库（encrypt）质感；文件选择器与各域设置面板**仿照源码已有实现**（core/path-picker + 各域 schema + settings-modal），功能性一致
- [x] 原型：`.scratch/global-settings-panel-prototype.html`（桌面 B + 移动 M1，控件全部可交互，headless 探针 11/11 通过；后续迭代移动端 5 版→定稿 M1、去灰底分割线/滚动条）
- [x] 新域 `src/settings-panel/`（index.ts 懒加载 + ui.ts + styles.css）：桌面侧栏工作台（⚙️ 品牌「设置」+ 搜索 + 22 域导航 + 右侧域预览/打开设置按钮）、移动命令面板（搜索过滤域+设置项、❌ 关闭、空态）；域设置点开 = `openSettingsModal` + 各域真实 schema（review 走 reviewApp.ensure 构造 dataManager，与 ⚙️ 同源）；全局域打开 Obsidian 设置页
- [x] main.ts：命令 `bz-settings-panel-open`（icon settings-2）裸注册 + onunload `unloadSettingsPanel`；settings.ts 新增 `settingsPanelMobileDefaultFullscreen`（默认 true）
- [x] scripts/build-css.mjs SOURCES 加入 `src/settings-panel/styles.css`
- [x] 样式对比：保险库（encrypt）vs 原型提炼公用层结论——主窗口/弹窗/路径选择器直接复用 core 既有（.bz-win-head/.bz-overlay-popup/.bz-path-picker），新域样式走 `bz-sp-*` 命名空间；公用组件（设置卡/设置行/开关/输入/下拉/空态/域图标/滑块）拟提炼进 core（后续各域重设计逐步落地）
- [x] ADR-0080 + CONTEXT.md「设置面板」术语
- [x] 测试：`tests/settings-panel.test.ts` 8 用例（桌面构建/导航切换/搜索过滤/移动构建/全屏类/关闭按钮/命令入口/遮罩关闭）；smoke.test.ts 命令全集 + `bz-settings-panel-open`
- [x] 门禁：tsc 0 错 + 全量 230 文件 3671 用例绿 + 构建通过 + 产物验证（styles.css 聚合含 bz-sp-*，main.js 命令注册正确）

## Ticket 171 — AI 提供商注册表策略模式完整化（常见提供商全量内置）

**状态：已交付**

- [x] 备忘闭环：memo「AI 这边使用策略模式，把市面上常用的 AI 提供商都给列出来，而不是只给一个什么兼容模式」——ticket 170 的三项注册表（deepseek/opencode-go/custom）扩展为 16 家全量注册表
- [x] `core/ai.ts` `AI_PROVIDER_REGISTRY` 扩展：deepseek / opencode-go / openai / anthropic / google / moonshot / zhipu / dashscope / siliconflow / openrouter / xai / groq / mistral / together / ollama / custom（每家 descriptor 含端点/默认模型/密钥键/密钥行文案/默认 maxTokens/可选 extraHeaders）
- [x] 设置 schema 注册表驱动：`settings-main-schema.ts` 密钥行由注册表 apiKeyLabel/apiKeyDesc 自动生成（新增提供商零 schema 改动）；custom 端点/模型/密钥三行顺序契约保持
- [x] `settings.ts` 新增 13 个提供商密钥键（openai/anthropic/google/moonshot/zhipu/dashscope/siliconflow/openrouter/xai/groq/mistral/together/ollama）+ DEFAULT_SETTINGS 默认空串
- [x] `getAIProvider` 泛化：全部注册表提供商查表解析，无需 if-else；extraHeaders 注入请求头（anthropic-version 等）；ollama 本地无鉴权空密钥放行；deepseek QuickAdd 兜底 / custom 自填行为零变化
- [x] `favorites/ai.ts` `isAvailable` 注册表驱动判定（ollama 恒 true、deepseek 不判死、其余查 apiKeyKey）
- [x] **ticket 172 追加 per-provider 配置**：`aiModelOverrides`/`aiContextOverrides`/`aiMaxTokensOverrides` 三 map（键 = provider id），设置页「模型名称/上下文窗口/最大输出 token」三行默认填该模型最大输出值、切换 provider 联动刷新；注册表默认 max output 校准（anthropic 64000 / kimi 131072 等）
- [x] 测试：注册表解析（openai 端点/模型）、缺密钥报错、anthropic extraHeaders 注入、ollama 空密钥、favorites 各提供商判定、per-provider 覆盖解析/隔离/请求体、设置页三行渲染/写入/切换联动；schema/lint 断言改注册表驱动
- [x] 门禁：tsc 0 错 + 全量 222 文件 3594 用例绿 + 构建通过

## Ticket 170 — AI 提供商策略模式 + 影视 10 分制（memo 闭环）

**状态：已交付**（vault 影视数据迁移待 Obsidian 关闭后执行脚本）

- [x] 备忘闭环：`memo.json` 两条代码备忘（ai「策略模式提供商」+ 影视「6→10 分制」）并行 worktree 开发
- [x] AI Part A：`core/ai.ts` `AI_PROVIDER_REGISTRY` 注册表（deepseek/opencode-go/custom），`getAIProvider` 查表解析；custom OpenAI 兼容端点（可覆盖 commandcode 等）；设置 `aiCustomEndpoint/aiCustomModel/aiCustomApiKey/aiMaxTokens`；主设置页服务商下拉扩三项 + 自定义三行 + max token；`prompt` max_tokens 优先级 modelOptions > 设置 > 4096；favorites `isAvailable` 支持 custom
- [x] 影视 Part B：10 分制（滑块/输入/默认分 5）+ 半星渲染（⯪，0.25~0.75）；movie-report 删 `R6to10` 换算改十桶、宝藏 ≥9/失望 ≤4、文案同步；recommend prompt 1~10
- [x] 数据迁移脚本 `.scratch/migrate-movie-rating.py`（×10/6 保留 1 位；干跑 559 换算 30 跳过）——**待 Obsidian 关闭后执行**
- [x] 测试：AI custom 解析/报错/max_tokens 生效；设置页 custom 显隐；lint 行列表补齐；影视滑块/半星/十桶/双榜新阈值
- [x] 门禁：tsc 0 错 + 全量 222 文件 3581 用例绿 + 构建部署

## Ticket 169 — 密码本搜索框首点展开（memo 闭环）

**状态：已交付**

- [x] 备忘闭环：`memo.json` 代码备忘「搜索框点两次才会打开」
- [x] 根因：搜索容器 CSS `display:none` 隐藏，但 toggle 只读内联 `style.display`（初始 `''`）→ 首点误判「可见」只写 none
- [x] 修复：`ensureElements` 创建时即设内联 `display:none`（单一事实源）；测试改首点即展开断言
- [x] 门禁：tsc 0 错 + 全量绿 + 构建部署

## Ticket 168 — 重做终局遮罩残留卡死（memo 闭环）

**状态：已交付**

- [x] 备忘闭环：`memo.json` 代码备忘「重做题结算面板点完成不消失、遮罩无反应卡死」
- [x] 根因：`redoReviewLoop` 终局「完成复习」只 resolve 不调 `endReviewSession`，`#quiz-mask` 残留且 `onComplete` 已置 null → 遮罩/ESC 点击卡死
- [x] 修复：终局「完成复习」= 结束会话（拆遮罩收尾 + 返回通过集）；测试 mock 真实拆 DOM + 终局遮罩拆除断言
- [x] 门禁：tsc 0 错 + 全量绿 + 构建部署

## Ticket 167 — 已有 related 不再触发自动双链

**状态：已交付**

- [x] 需求确认（用户拍板，grill-with-docs：三条自动路径统一跳过 / related 非空才算「有」/ 手动重跑豁免 / 加开关默认开）
- [x] 规格：`issues/167-link-agent-respect-related.md` + spec.md v1.7 节（尊重开关 + 自动路径统一跳过）
- [x] 数据层：`link-agent/data.ts` 新增 `hasRelatedEntries`（related 非空判定统一出口）；settings.ts 新增 `linkAgentRespectRelated` 默认 true
- [x] 管线：`pipeline.ts` `processNote` 尊重门（related 非空 → `skipped-related`，不探测不裁判不写入）；`consumeQueue` 已连接条目顺带移除队列；`runBatch` 静默不计
- [x] 手动命令：`index.ts` `rebuildSecondBrainLinks` 传 `respectRelated:false` 豁免（显式意图强制重跑）
- [x] ⚙️ 弹窗：`panel.ts` 自动双链组新增 toggle「已有关联不再建链」
- [x] 测试：数据层 `hasRelatedEntries` + 七键断言；UI 层尊重门/空值语义/豁免/开关关闭恢复旧行为/队列消费移除；既有 3 处幂等重跑用例改豁免模式
- [x] 构建验证 + 部署产物同步（worktree/167 合并 master 后，push origin master）

## Ticket 165 — 通知 z-index 与小橘对齐 + 桌面端位置下移

**状态：已交付**

- [x] 调研：toast 已接入 ADR-0067 动态层级（`notice.ts:447` allocZ 抬顶），小橘猫恒压最高层但不与 toast 重叠（猫底部中央、toast 右上角）——z-index 无需改，改静态反而倒退
- [x] 实现：`src/core/styles.css:190` 桌面端 `#bz-notice-container` top 16px → 56px（下移 40px 避开顶部栏）；移动端断点不动
- [x] 测试：tsc 0 错 + 全量 221 文件 3563 用例绿（notice 无位置/z 断言）
- [x] 构建验证 + 部署产物同步（worktree/165 合并 master 后）

## Ticket 166 — 开始复习双 progress 通知合并为一条

**状态：已交付**

- [x] 根因：`review/app.ts:206`（key `review-generate`）与 `quiz/ui.ts:139`（key `quiz-generate`）两个不同 dedupeKey 的 progress 框并存，去重不生效
- [x] 实现：`review/app.ts:206` dedupeKey 统一为 `'quiz-generate'`，同键原地合并更新文案，只留一条；失败/逐篇降级路径共用同键行为不变
- [x] 测试：tsc 0 错 + 全量 221 文件 3563 用例绿（review/quiz/notice 测试无 key 断言）
- [x] 构建验证 + 部署产物同步（worktree/166 合并 master 后）

## Ticket 164 — 通知操作按钮高度与文字对齐（button → span）

**状态：已交付**

- [x] 需求确认（用户拍板：按钮不用 HTML button，改用 span）
- [x] 根因：Obsidian 核心 `button{height: var(--input-height)}` 32px 硬撑，`.bz-notice-action` 只覆盖 padding 未覆盖 height
- [x] 实现：`core/notice.ts` + `auto-summary/processor.ts` 操作按钮改 span + `role="button"`；`core/styles.css` 补 `line-height: 1`
- [x] 测试：tsc 0 错 + 全量 221 文件 3563 用例绿（既有断言只查文本不查标签类型）
- [x] 构建验证 + 部署产物同步

## Ticket 163 — 洞察条数上限 + 记忆来源分布按追查目录 + 小橘对我的称呼

**状态：门禁（实现/测试全绿，构建部署收尾）**

- [x] 需求确认（用户拍板：洞察上限默认 3 放面板；来源分布洞察计入 + note 按追查目录分行；称呼默认包仔，所有喂记忆/行为流的 AI 调用替换「你/用户」）
- [x] 规格：`issues/163-smartcat-insight-cap-source-dist-nickname.md`（spec.md「洞察上限 + 来源分布按追查目录 + 称呼替换」节同步）
- [x] 文档：ADR-0076（洞察上限 + 来源分布口径 + 称呼替换；CONTEXT.md「三层记忆流水线」词条修订 + 新增「小橘对我的称呼」词条）
- [x] 数据层：settings.ts 两新键；memory.ts getConsolidationConfig.maxInsights + getUserNickname/replaceUserReference + 反思/小结/追标/格式化四处内容替换 + 洞察 `.slice(0,N)` 截断
- [x] UI 层：⚙️ 互动组「小橘对我的称呼」+ 记忆巩固组「反思洞察条数上限」；dashboard 来源分布（洞察单列 + note 按追查目录分行 + 最近记忆列表同口径）
- [x] 测试：memory/dashboard/report/companion-context/settings 新增 + trait-attribution/adr0069-core 断言同步；tsc 0 错 + 全量 221 文件 3563 用例绿
- [x] 构建验证 + 部署 E 盘（worktree/dash-tweaks-163 合并 master 后）

## Ticket 136 — 文献盒改版（literature 域 / 术语生成 / AI 回迁 / 去网页版）

**状态：已交付（含终审全项闭环）**

- [x] 设计定稿（grill-with-docs 五轮拍板，契约见 `issues/136-literature-box-redesign.md`）
- [x] 文档：ADR-0071（AI 回迁+去网页版）/ ADR-0072（新域迁出+literature.json）/ ADR-0073（type+domain）
- [x] CONTEXT.md 词条更新（文献盒/B站下载/快速流程/文献笔记/文献类型/领域/术语文献/文献目录）
- [x] Worktree A `worktree/tools-literature`：CLI 去 AI 去网页版、转录临时文件、压缩步骤 → 已合并 master（531bcd2）
- [x] Worktree B `worktree/literature-domain`：src/literature 域全量实现 + 集成 + 测试 + 构建 → 已合并 master（77e9222）
- [x] 全量测试绿 + tsc 0 错 + 构建通过 + 部署产物与仓库一致
- [x] 命令：bz-literature-open（文献盒）/ bz-literature-note-term（术语生成文献笔记）；移除 bz-bili-open / bz-bili-tasks-open
- [x] 独立终审（46172556）：P1×4（bz-bili 样式恢复/backfill type 回滚/instanceof 字符串/术语确认重跑 AI）+ P2×4 + P3×5 全部闭环

## Ticket 138 — 文献盒 UX 修复与增强（用户实测反馈）

**状态：已交付**

- [x] 规格：`issues/138-literature-ux-fixes.md`
- [x] 硬 bug：openTermNote 改 getActiveViewOfType(MarkdownView)（修 instanceof）；ensureLiterature 失败可重试 + createMainUI 自愈（点两次才打开）；backfill AI 25s 超时跳过（补全不卡批）
- [x] 术语流程：generateTermDraft 纯 AI 预览不落盘；确认写入 generateTermNote 传面板值所见即所得、不重跑 AI
- [x] 主面板 UI：emoji 按钮 📝🎬、🔍 前移、去类型分类栏、去类型徽章、样式对齐日记本、loadNotes 递归
- [x] worktree/literature-ux 3 提交合并 master（dc8728e）+ 全量 218 文件/3468 用例绿 + 构建部署

## Ticket 139 — 文献盒 UX 二轮（用户清单拍板 10 项 + 关闭按钮统一）

**状态：已交付**

- [x] 规格：`issues/139-literature-ux-round2.md`（spec.md「文献盒 UX 二轮」节同步）
- [x] 交互：📝/🎬 子面板叠开不隐藏主面板（关闭子面板回列表）；openNote 收起文献盒全部窗口
- [x] 增量刷新：新增 core/list-patch.ts 键控卡片 diff；literature + clipping 文件事件只 patch 差异卡片（滚动不跳顶）；diary/movie 单列后续
- [x] 视频队列：失败原因白话化（humanizeError，原文在 title）+ 失败卡片点击进编辑弹窗带原因提示条；移动端仅 ➕ + ❌；移动端默认全屏补齐
- [x] 弹窗：添加任务「整片/剪辑」分段开关 + 校验失败聚焦 + Enter 提交；术语面板重设计（输入同行/状态行/预览卡片化）+ 重新生成手改确认
- [x] 样式：筛选/搜索留白 16px 对齐卡片；关闭按钮 ✕→❌ 三处统一；加载中占位
- [x] worktree/literature-ux-139 合并 master（1e340df）+ 全量 219 文件/3484 用例绿 + tsc + 构建部署

## Ticket 140 — 收藏本抽屉归档（纯冷存，ADR-0074）

**状态：已交付**

- [x] 规格：`issues/140-favorites-archive.md`（grill-with-docs 五轮拍板 Q1-Q8）
- [x] 抽屉动作序：打开 → 置顶 → 跳转笔记 → 刷新余额 → 编辑 → 归档 → 删除；归档 openFlowDialog 确认 → archived+archivedAt 落盘 → 冷存消失 + 📁 toast + 观察流「你归档了收藏《X》」
- [x] 冷存全排除：主列表/搜索/标签计数/批量余额（refreshData 唯一装载点过滤，data.ts 零改动零迁移）
- [x] 文档：ADR-0074（归档=纯冷存不可见）+ CONTEXT.md「归档」词条 + 收藏本动作序更新
- [x] worktree/favorites-archive 合并 master（263b47e）+ 全量 219 文件/3493 用例绿 + tsc + 构建部署


## Ticket 141 — 小橘「对话即操作」助手（待实现计划）

**状态：计划中**（仅记录需求 + 设计概要 + 待拍板项，未实施）

- [ ] 需求：小橘聊天说一句话（如「添加关于黑洞的文献笔记」）→ 直接调用对应域函数生成产物，无需打开域面板
- [ ] 设计：三层结构——① 技能注册表（每域动作 = 一条技能：detect/execute/confirm?/summary，新域接入零改聊天主流程）② 意图识别（词法快路径 + AI 慢路径兜底，不命中则照常聊天）③ 执行与反馈（复用域既有函数落盘 + emit 域事件入行为流 + 结果注入 AI 回复 + 自动打开产物）
- [ ] 边界：数据格式零变化、域事件契约复用（与 UI 手动生成同口径）、命令单点不动、纯增量
- [ ] 待拍板：直接执行 vs 预览确认／参数缺失行为（多轮追问/开面板/不执行）／V1 范围（文献盒+备忘录 / 仅文献盒 / 多域）
- [ ] 详细记录：`issues/141-smartcat-agent-assistant-plan.md`

## Ticket 142 — 术语生成文献笔记面板简洁版（用户逐条拍板）

**状态：已交付**

- [x] 规格：`issues/142-term-note-panel-simple.md`（spec.md「术语生成面板简洁版」节同步）；原型 `.scratch/term-note-panel/index.html`（方案 A 属性表定稿，.scratch 不入库）
- [x] 删：弹窗标题（bz-win-head 整行）/「术语」label / 输入框 placeholder / 输入框下红色提示小字（生成中状态行并入按钮「生成中…」，输入行下方无文字）；「类型」行不展示
- [x] 预览只读：领域 input / 简介 textarea 删除，上属性卡（术语/领域/日期）下内容卡，无「属性/内容」区标题
- [x] 「重新生成」手改守卫删除（ticket 139 的 flow-dialog 确认随预览只读一并移除）；确认写入仍传面板 term+预览值（所见即所得不重跑 AI）
- [x] 测试改写：无标题/label/placeholder/状态行断言 + 预览只读 input/textarea 为空断言 + 重新生成直接覆盖无守卫用例；全量测试绿 + tsc 0 错 + 构建部署

## Ticket 143 — 文献盒桌面窗口简洁版（用户拍板：主面板/视频录入保留标题；worktree 交付）

**状态：进行中 → 已交付**

- [x] 规格：`issues/143-literature-simple-layouts.md`（spec.md「文献盒桌面窗口简洁版」节同步）；原型 `.scratch/literature-minimal/index.html` 每窗 4 套布局走查后全部拍板 A（.scratch 不入库）
- [x] 主面板/视频录入：**保留原标题**（用户拍板），仅搜索框简洁化（去 placeholder，盒内 🔍 图标）
- [x] 历史：去标题，工具栏 = 「🕘 历史 · 共 N 条」+ ❌；组头去「UP主」前缀与「N 条笔记」计数；笔记行 `shortNoteName` 去目录去 .md；时间 `formatRelativeTime` 相对显示
- [x] 添加任务：去 h4 标题（编辑态右上角 `#lit-add-mode` 标签）；链接输入 label + 整片/剪辑开关同行；新任务默认剪辑片段（编辑按 start/end 回显）；分P 去括号；去 placeholder；失败提示条红色 → 中性化
- [x] 移动端：表单行 / 链接行折单列，每行一个输入框
- [x] 测试：新增 4 用例 + 改写默认剪辑/mode 标签/历史路径与标题断言；全量测试绿 + tsc 0 错 + 构建部署（worktree/literature-simple → master 合并）

## Ticket 144 — 全站 UX/UI 批次第一波（19 域审查拍板，分波交付）

**状态：第一波已交付；待办归档见 issues/144-ux-batch.md**（原编号 141 与并行会话撞号重编；代码提交信息保留旧号）

- [x] core：notifyUndo/notifySaveError/confirmDiscard helper + toast action 按钮减重
- [x] review：flow-dialog 迁移 / ESC 层级 / 搜索防抖 / 移出可撤销 / 通知类型修复 / 样式收敛
- [x] quiz：普通模式删除（纯复习会话语义）/ 键盘快捷键 / 去 800ms 强制跳题 / 对错计数 / 样式收敛
- [x] secondbrain：对话可取消+流式 / 历史持久化+清空 / 多行输入 / 移动端吞错修复 / 移除 AI 生成概括 / ESC 层级
- [x] favorites：分页 / 排序（favoritesSortKey 设置键）/ 搜索空态区分 / 删除可撤销 / 保存防假死 / 脏表单拦截 / 样式收敛
- [x] 全量 221 文件 / 3528 用例绿 + tsc 零错误；待办（真 Bug 剪藏/影视、通病接入、加密盒/密码/番茄钟/聚合讯/小橘/自动摘要/影视报告/阅读报告）见 issues/144-ux-batch.md

## Ticket 146 — 文献盒交互第三轮（用户三条拍板；worktree 交付）

**状态：进行中 → 已交付**

- [x] 规格：`issues/146-literature-ux-round3.md`（spec.md「文献盒交互第三轮」节同步）
- [x] 主面板列表：标题↔简介↔时间分档加大间距（summary 6→10px、date 6→12px）；日期改 `formatRelativeTime` 相对显示（无效回退原文、空不显示）
- [x] 视频录入单钮态机：删独立 `#lit-btn-video-abort`；空闲「▶️ 批量处理」（无工作禁用）↔ 运行中「⏹ 终止」（仅失败项续跑「⏹ 终止整批」）；完成有失败可再点续跑；移动端整钮隐藏（`.bz-lit-run-btn` 文本钮）
- [x] 测试：改写视频面板/移动端用例（无 abort、三态断言）+ 新增主面板日期用例 + 新增单钮态机用例（含失败续跑）；全量测试绿 + tsc 0 错 + 构建部署（worktree → master 合并）

## Ticket 145 — bili-dl 压缩回退（压缩件比原文件大则采纳原文件；用户拍板，tools 交付）

**状态：进行中 → 已交付**

- [x] 规格：`issues/145-bili-downloader-compress-fallback.md`（spec.md「压缩回退」节同步；CONTEXT/README/cli.js 注释同步）
- [x] tools/bili-downloader core.js ③.5：`needsCompressFallback`（压缩件严格更大 → 删压缩件沿用输入、不写压缩缓存、交付文件名不带 `_crf` 标记）；断点续跑命中缓存恒为采纳
- [x] 测试：`needsCompressFallback` 单测（更大回退/更小·相等·stat 异常不回退）；tools `node --test` 49 全绿
- [x] bz 侧 tsc + 全量测试 + 构建不回归；全局安装副本 core.js/文档同步生效

## Ticket 152 — secondbrain Syncthing 冲突文件自动自愈（worktree 交付）

**状态：进行中 → 已交付**

- [x] 诊断：冲突文件 `.sync-conflict-20260830-*.json/.vec` 为双设备并发 refresh 索引不同新笔记的真实分叉（conf 多 1 篇 + vec 恰好多 1 行，见 issues/152）；写前比对（2026-08-29 止血）挡不住「两端真写不同内容」
- [x] 设计：store-file 每次读取扫描 `*.sync-conflict-*` —— JSON 段级 union（meta.notes 键并集取 mtime 大者 / panel 取 generatedAt 大者 / queue-state-chatHistory 并集去重）+ .vec 按合并后 meta 键序行级重排（meta 未变则主 .vec 复用）；兜底删向量走 indexIncomplete 全量重建（ticket 107）；损坏冲突 JSON 保留待人工处置
- [x] 规格：`issues/152-secondbrain-syncthing-conflict-selfheal.md`；spec.md「冲突文件自愈」节（v1.6）同步；CONTEXT 第二大脑词条补冲突自愈
- [x] 代码：`src/secondbrain/store-file.ts`（mergeStoreWithConflict / mergeVecByMeta / reconcileConflicts / reconcileVecConflicts / nukeVectorsForRebuild + readStoreRaw 出口统一收敛）；`tests/mock-vault.ts` adapter 补 readBinary/writeBinary + list 纳入 binaryFiles
- [x] 测试：store-file 冲突自愈 7 用例（段级 union / vec 行级重排 / meta 未变复用 / 损坏保留 / 无冲突零行为 / 纯函数 / 无 list 降级）；全量 221 文件 3542 用例绿 + tsc 0 错
- [x] 构建部署：worktree → master 合并后构建，产物同步 E 盘插件目录与仓库根目录三件套

## Ticket 153 — 通知「去复习」走做题流程 + 做题答对自动跳下一题

**状态：已交付**（2026-08-30；worktree/review-notify-quiz）

- [x] 规格：`issues/153-review-notify-quiz-flow.md`（CONTEXT.md 词条「到期提醒」同步）
- [x] **bug 修复**：逾期通知「去复习」action 由「裸开最早逾期笔记」改为 `reviewApp.autoJumpOverdue()`——按「用做题测难度」（forceQuizForReview）分流：开启 → 批量出题做题；关闭 → 普通复习；删单篇跳转与 earliest 目标计算（newly diff 去重语义保留）
- [x] **交互拍板**：做题答对（单选/多选）持久化成功后自动 `showQuestion()` 进入下一题，不再挂「下一题」按钮；答错才显示按钮（点按或 Enter）；删 `_enableNextButton`/`_removeNextButton`/disabled 占位参数与 `.quiz-next-btn--pending` 样式
- [x] 测试：review/app.test.ts ticket 58 两用例改写 153 语义（「去复习」触发 autoJumpOverdue、不裸开单篇）；quiz/ui.test.ts 答对类用例改自动跳题断言 + 新增键盘 Enter 答错跳题用例；全量 3536 绿 + tsc 0 错 + 构建部署

## Ticket 154 — 主页统计条「索引」改「文献」开文献盒

**状态：已交付**（2026-08-30；vault 主页.js 仓库外改动）

- [x] 规格：`issues/154-home-index-to-literature.md`（CONTEXT.md「主页统计条」词条同步）
- [x] vault `CONFIG/SCRIPTS/DataView/主页.js`：计数 `indexCount`→`literatureCount`（`文献盒/` 笔记数，与卡片/主题口径一致）；点击动作 `__homeActions.文献` → `bz-literature-open` 开主面板
- [x] 插件侧零改动（`bz-literature-open` → `openLiteraturePanel` 既有）；文档型提交

## Ticket 155 — 术语窗口自动生成 + 生成/重新生成/总结按钮

**状态：已交付**（2026-08-30）

- [x] 规格：`issues/155-literature-term-autogen-summary.md`（spec.md「术语面板自动生成 + 总结按钮」节同步）
- [x] `showTermEntry(term)` 预填非空自动生成（选中文字打开即生成）；`termHasDraft` 态机：生成成功输入行按钮「生成」→「重新生成」
- [x] 底部按钮「重新生成」→「总结」（`#lit-term-regenerate` id 契约不变）：`summarizeTermSummary` AI 精简预览正文回填，所见即所得落入确认写入；无预览提示先生成，`termSummarizing` 防并发
- [x] 测试：literature 121 用例绿（ui 622/732 改写 + 总结落盘新用例、note-gen 精简用例、index-cov 打桩断言自动生成）+ tsc 0 错

## Ticket 156 — 做题家：答对 0.8s 亮绿跳题 + 去右上角统计 + 逾期复习出新题

**状态：已交付**（2026-08-30）

- [x] 规格：`issues/156-quiz-correct-jump-stats-newq.md`（spec.md「做题家作答节奏与出题语义」节同步）
- [x] 答对延时 800ms 自动跳题（亮绿反馈窗口；放弃/强制关闭清除延时 + `_sessionActive` 守卫防僵尸弹窗）
- [x] 删头部 `.bz-quiz-stats` 对错统计（元素/字段/方法/样式）；结算面板统计保留
- [x] `batchGenerateQuestions` 改「先清后生」：逐笔记清空 quiz.json 存量题再全新生成（上轮错题不再重考）
- [x] 测试：quiz+review 187 用例绿（答对类补延时等待、新增延时竞态用例、批量出题断言先清空）+ tsc 0 错

## Ticket 157 — 入口页：移动端长按无法拖拽图标（长按同手势直接拖）

**状态：已交付**（2026-08-30）

- [x] 规格：`issues/157-launcher-longpress-drag-mobile.md`（spec.md「入口页长按同手势拖拽」节同步）
- [x] 根因（移动端）：长按只进编辑重建 DOM（拖拽需松手重按）+ touchmove 无阻断/touch-action 缺失（滚动抢占 pointercancel 杀手势）+ 系统长按菜单未拦
- [x] 修复：长按触发后同手势延续监听（>10px 直接 startDrag）+ document 非被动 touchmove preventDefault（拖拽全程、抬起解除）+ `.launcher-tile.editing` touch-action:none + grid contextmenu 拦截 + callout 禁用
- [x] 测试：launcher 76 用例绿（helper 补 pointerup 释放防悬空手势、新增同手势拖拽/仅进编辑两用例）+ tsc 0 错

## Ticket 158 — 小橘：日小结/洞察/周报未生效（记忆流断粮饿死修复）

**状态：已交付**（2026-08-30）

- [x] 规格：`issues/158-smartcat-reflect-digest-weekly-starvation.md`（spec.md「小橘反思/日小结/周报饿死修复」节同步）
- [x] 根因：ADR-0069 R2 后记忆流断粮——反思证据<2 静默空转、首次日小结被 `!lastReflect` 卡死、周报门槛/原料读记忆流恒<3
- [x] 修复：`behaviorToObservations` 派生视图（wording+credibility）——反思证据池并入（双写去重）、周报门槛/原料并入；`shouldReflect` 行为流 20 条触发首次反思；`shouldDigest` 首次解耦反思（3 条即触发）；周报 `hour>=10` 防相位跳档
- [x] 测试：smartcat 1137 用例绿（重写 2 旧语义用例 + 新增 4 用例）+ tsc 0 错

## Ticket 159 — 备忘录：删除未入小橘行为流（落盘时序加固）

**状态：已交付**（2026-08-30）

- [x] 规格：`issues/159-memo-delete-behavior-flush.md`（spec.md「备忘录删除行为流落盘加固」节同步）
- [x] 实证：事件链路完整且有测试；真实行为流 added×8/completed×7/edited×3/deleted×0 ⇒ 症状=落盘时序（30s 防抖 + 卸载 fire-and-forget，删除后 30s 内退出即丢）
- [x] 加固：`markBehaviorDirty` 追加 5s 短防抖直写（窗口内合并；与 30s tick 并存）；`stopScheduler` 清定时器
- [x] 测试：新增 5s 直写/合并/停止清理用例；smartcat 1138 用例绿 + tsc 0 错

## Ticket 160 — 小橘：三层记忆流水线 + 巩固参数设置面板（推翻 158 合并池）

**状态：已交付**（2026-08-30）

- [x] 规格：`issues/160-three-tier-memory-pipeline.md`（spec.md「三层记忆流水线 + 巩固参数面板」节同步；ADR-0075）
- [x] 数据层：digest 产出 `makeDigestObservation`（observation/source=digest/evidenceIds 溯源，〔今日小结〕前缀取消）；reflect 证据池只吃记忆流观察（删 behaviorToObservations 并池与描述去重）+ ref 条目贴「原文摘录」（refResolver，读失败回退路径）；shouldReflect 改「≥间隔 且 新素材≥阈值」双闸（新素材=max(pending 计数, created 扫描)，计数落 memory 路由分支/日小结批量/记忆目录新建）；周报只吃本周新增 insight（buildWeeklyReportData 重写：themeDist/insights/padAvg，统计字段退役）；SOURCE_LABELS 补 digest/weekly-report/note
- [x] 设置层：BzSettings +11 键（smartcatReflect*/smartcatDigest*/smartcatWeeklyMinInsights/smartcatRefExcerptLimit）+ ⚙️ 弹窗「记忆巩固」组 11 滑杆；getConsolidationConfig 统一读取（MEMORY_CONFIG 缺省，非法值回退）；旧设置清点：无既有键重叠，废弃面为内部常量语义与死代码
- [x] 测试：memory.test 158 三用例改写（行为流不再直进反思证据/首反思只看记忆流）+ ref 原文（截断/失效回退/0 关闭）+ digest→reflect 全链路 + getConsolidationConfig 覆盖 + shouldReflect 双闸；report.test 重写洞察语义；adr0069-core 计数语义更新；index-cov 周报链路种子加洞察；settings.test 九组快照
- [x] 门禁：tsc 0 错 + 全量 221 文件 3557 用例绿 + 构建部署 E 盘

## Ticket 161 — 小橘：巩固参数滑杆改输入框

**状态：已交付**（2026-08-30）

- [x] 规格：`issues/161-smartcat-consolidation-number-input.md`（spec.md「巩固参数滑杆改输入框」节同步）
- [x] 实现：src/smartcat/ui.ts 17 处 slider 行改 number 行（min/max/step/绑定/文案不变）；设置面板下滑误触滑杆问题消除
- [x] 测试：smartcat ui/settings + settings-schema-ui 用例绿 + tsc 0 错 + 构建部署 E 盘

## Ticket 162 — 小橘：巩固语义重定义（行为小结并入反思 + 阈值精简 + 周报锚定首洞察）

**状态：已交付**（2026-08-30）

- [x] 规格：`issues/162-consolidation-semantics-simplify.md`（spec.md「巩固语义重定义」节同步；CONTEXT.md「三层记忆流水线」词条改写）
- [x] 语义：反思只看素材阈值（默认 20，无间隔闸）；「日小结」更名「行为小结」并改为反思前置步骤（上次反思以来全部行为流 →1 条 observation，首次 24h，不占素材额度）；反思证据池全量按重要度排序（洞察条数 AI 自定）；周报窗口锚定第一条洞察按 7 天链式推进（空窗静默推进、洞察门槛退役）
- [x] 设置：巩固参数 11 → 2（反思观察阈值 + 引用摘录字数）；「移动端默认全屏」组挪面板最下；6 个退役设置键 data.json 残留值忽略
- [x] 测试：memory.test「睡前巩固」describe 整体重写为「行为小结」+ routedFetch 路由 mock；insight-version/emotion-recall/adr0069-core/trait-attribution/index-cov/behavior-wording/settings 同步
- [x] 门禁：tsc 0 错 + 全量 221 文件 3553 用例绿 + 构建部署 E 盘

## Issue 256 — 回忆墙升格日记本（旧 diary 编辑域退役 + 单源原型化）

**状态：已交付**（2026-09-10，ADR-0115）

- [x] 规格：`issues/256-diary-wall-promoted-diary.md`（spec.md「回忆墙升格日记本」节同步；ADR-0115）
- [x] 实现：src/diary-wall→src/diary 正名升格；写链路迁入（写弹窗/时间标签选择器/store 写层/守卫/修复引擎/加密编排）；旧编辑面板退役；设置 12 键收编 3 键 + 2 跨域读；单源原型化全套（render.ts/fake-sim/fake-obsidian/双 iframe 壳/PROTOTYPE.md）+ 双清单登记；外围归一（home 磁贴合一/settings-panel/domain-icons/smoke.test/tests 并归/recap/smartcat）
- [x] 门禁：tsc 0 错 + 全量 252 文件 4039 用例绿；merge master（todo→memo 正名/issue 261）解 7 处冲突

## Issue 262 — 日记本 UI 精修批（取帧根治 + 交互细节 + 视觉收口）

**状态：已交付**（2026-09-10）

- [x] 规格：`issues/262-diary-ui-polish.md`（spec.md「日记本 UI 精修批」节同步；可逆域内改动，无 ADR / 无 CONTEXT 词条）
- [x] 修（真 bug，全部先实测定位）：① 章节栏视频缩略图全黑 —— 取首帧等 `loadeddata` 帧未合成即 drawImage → 48×48 纯黑且写入 IndexedDB 永久命中；改等 `canplay`，连带空帧判据（逐通道极差）、seek 换落点重试、缓存换库 `-v2` 并删旧库、取帧改直挂 URL 流式 + 跨源才走 blob 且限 48MB（旧实现整片 fetch，单条实测 16.9MB）；② 日期筛选弹窗无背景色 —— `--dw-*` 只声明在 `.bz-diary`，弹窗挂 body 在根外；token 选择器组补 `.bz-diary-datefilter`；③ 日节头粘顶空隙 —— sticky 包含块是滚动容器内容框，`.bz-diary-wall` 顶垫 4px→0
- [x] 精修：头行删「关闭/设置/按年月跳转」三枚（日期入口留品牌行）；章节栏视频格三条路径全清播放角标；开墙即高亮当前月；日期弹窗默认选中当前年 + 整块视觉重做（对齐域内 chips/节头语言）；章节栏「章 节」标题块移除
- [x] 探索撤回：四版皮肤（铅印/毛玻璃/终端/印样）经用户评判「都不好看」，全数撤下、不留皮肤代码
- [x] 门禁：tsc 0 错 + diary/core/smoke 52 文件 782 用例绿（新增 7 项回归：空帧判据 6 例 / 视频格无角标 / 时光条视频格 / 开墙高亮 / wall 顶垫为 0 / 日期弹窗默认年 + 变量作用域 / 章节栏无标题块）

## Issue 265 — 模型选择器弹窗移动端错乱（黑底黑字）+ 面板 44px 错位

**状态：已交付**（2026-09-10）

- [x] 规格：`issues/265-model-picker-mobile-dark-skin.md`（纯样式 + 定位修复，无 ADR / 无 CONTEXT 词条）
- [x] 修（两处真 bug）：① 暗色 token 选择器断链 —— `.theme-dark #bz-up-manager-popup, #bz-model-picker-popup` 逗号后丢 `.theme-dark` 前缀，该条无条件命中浅色块，深色下弹窗退回 Obsidian 原生变量（弹窗壳 `--background-primary` 黑底 + 行 hover `--background-modifier-hover` + 名称/来源 `--text-muted`）→ 黑底黑字；② 移动端定位 —— `.bz-sp-mobile` 只给 `height:100%` 未脱开 core `fixed+translate` 居中链，与 Obsidian 头部安全区叠加压出 44px 空白，且未挂全站顶距类
- [x] 修法：token 选择器补齐前缀 + 删 `.bz-sp-mobile` 重复条；弹窗内部皮收口（头部描边/内容区/列表行 hover·选中/名称·来源/空态全挂 `--sp-*`）；移动端面板改 `inset:0` 真全屏 + 挂 `.bz-panel-mtop` 接管 44px；弹窗保持居中卡片（用户拍板），`max-height` 夹进上下安全区、宽放开 94vw
- [x] 守卫：暗色 token 每条选择器须带 `.theme-dark ` 前缀（含两个弹窗 id）、皮收口段禁原生变量（静态源断言）；移动端面板挂 `bz-panel-mtop` 断言
- [x] 门禁：tsc 0 错 + 全量 254 文件 4104 用例绿 + 主仓库构建部署

## Issue 379 — memo 代码闭环批：影院想看编码 + 日记创建后打开笔记

**状态：已交付**（2026-09-18，memo-code-fix 流程，两 worktree 并行）

- [x] 规格：`issues/379-memo-cinema-want-encode-diary-open.md`（memo 两条 scene=代码；无 ADR / 无 CONTEXT 词条）
- [x] 影院（item-1789722741019-t82vuk）：编辑/新增「想看」rating 收 null 被 `?? 0` 落盘成 0 → 重解析弹回「在看」；openForm 保存回调想看分支改 -1（saveEdit/saveNew 单点全修）+ tests/cinema/ui.test.ts 回归 2 例 + 行为包重出
- [x] 日记本（item-1789672493967-y11jgy）：创建成功后 jumpToDiaryEntry 打开新笔记 + openAddDialog 增 onSaved 回调（墙注入 hide，openDiaryWrite 不传）+ tests/diary/dialogs-entries.test.ts 回归 2 例（失败路径不打开不回调）
- [x] 门禁：tsc 0 错 + 全量 366 文件 5780 用例绿 + 主仓库构建部署

## Issue 381 — 日记本：启动后台预热墙数据 + 四目录并行加载（ADR-0170）

**状态：已交付**（2026-09-19，worktree 门禁全绿 + 双轴 review 闭环；主仓构建部署随本次合并执行）

- [x] 规格：`issues/381-diary-wall-prewarm-parallel-load.md` + `docs/adr/adr-0170-diary-wall-prewarm-cache.md`（ADR-0170 新增；③ 跨会话持久缓存本轮缓议）
- [x] ① 四目录并行：`readWallEntriesFresh` 日记/影视/信/书四段 `await` 串行 → `Promise.all`，wall-clock ≈ 最慢目录；合并/排序语义零变化
- [x] ② 启动后台预热：`onLayoutReady` 尾段 `prewarmDiary`（rAF + setTimeout 到空闲，只 `loadWallEntries` 填缓存、不建 DOM 不实例化控制器——ADR-0003 UI 仍懒加载）；幂等；禁用插件 C13 守卫不预热
- [x] ② 会话级缓存：`loadWallEntries` 按 app 键控——在途去重 + 新鲜命中；失效订 `core/domain-bus` `vault:md-*`（adaptor 通用路，ADR-0047；命中四目录即作废，语义通道订阅冗余已退）；目录判定抽 `config.inWallDirs` 单源（data 失效 + ui 订阅/引用同步共用）
- [x] 口径：开墙（含关墙后再开）吃缓存秒开；刷新/写后回刷/重试恒 `invalidateWallCache()` 回源；读盘期被事件作废不落缓存；加密条目不进缓存（UI 层现取）；失败不缓存下次回源
- [x] 测试：data 层 9 例（并行合并 + 在途去重 + 读盘期作废 + 失败不缓存 + 订阅卫生）+ ui 层缓存闸门 1 例 + smoke 真预热 1 例（rAF 调度 → 缓存命中 → 无 DOM → unload 复位）
- [x] 交付后双轴 review（子代理 Standards + Spec，固定点 `master`）：硬违规 2 已修（ADR 交叉引用 0122→0047、UI 层测试缺口）；判断项 3 已清（目录判定单源 / 死字段 `attached` / 中间人 `resetWallCache`）；Spec 口径 1 已对齐（"仅首开"→"开墙含再开"，ADR/issue/注释/spec.md 同步）
- [x] 门禁：tsc 0 错 + 全量 390 文件 6047 用例 6037 绿（2 红均既存：clipbook 会话冻结序 4 例他会话在修、原型新鲜度 6 项主仓存量陈旧；已核 clean master 同样红）+ 日记行为包重出（源指纹同步）

## Issue 382 — 修复既存红×2：原型新鲜度守卫行尾敏感 + clipbook 冻结序时间敏感 fixture

**状态：已实现**（2026-09-19，worktree 门禁）

- [x] 规格：`issues/382-red-preview-freshness-and-clipbook-fixture.md`（无 ADR——修复既有守卫生效口径，不改语义）
- [x] clipbook 冻结序 4 例：`seedFrozen` 已读骨架写死 2026-08-20 恰满 30 天保留线被 `applyRetention` 清出 → 日期动态化（恒取 5 天前）；生产保留逻辑不动
- [x] 新鲜度守卫：指纹「原始字节 sha1」→ 双侧 CRLF→LF 归一（`build-preview.mjs` 导出 `normalizeEndings`，测试端 import 复用），跨构建位置/行尾稳定；全量重出 28 产物
- [x] 顺手补齐：6 条行为包真陈旧（clipbook/gameshelf/home/memo/review/settings-panel，clipbook 行为包还带已退役行内 ✓✓ 钮代码）——守卫按设计正确抓到
- [x] 门禁：tsc 0 错 + 全量测试 + 主仓构建部署 + 主仓重出幂等校验（归一后跨环境同指纹）

## Issue 383 — 日记本打开「先面板后内容」：首帧让位读盘与整墙渲染

**状态：已实现**（2026-09-19，worktree 门禁）

- [x] 规格：`issues/383-diary-open-first-paint.md` + `docs/adr/adr-0171-diary-open-first-paint.md`（spec 日记段 item 29）
- [x] 根因：issue 381 后缓存命中时 `loadWallEntries` 立即 resolve，`show() → loadAndRender` 微任务里一口气跑到 `renderAll`，首帧被「读盘 + 整墙 DOM 构建」堵住 → 观感「点了没反应，然后整墙突然出现」
- [x] 修法：`loadAndRender` 在 `showSkeleton()` 后 `await this.afterPaint()`（rAF→setTimeout 一拍；`document.hidden`/无 rAF → setTimeout(0)，后台标签页 rAF 不触发不能等）——面板+骨架先上屏才放行读盘/整墙渲染；插一处覆盖全部调用点
- [x] 边界：数据层零改动（ADR-0170 语义原样）；重开旧墙 `showSkeleton` 跳过（旧内容留场无骨闪烁）；不加人为 loading 下限
- [x] 测试：`tests/diary/ui.test.ts` 新增 2 例（冷开 / 缓存命中命中路径均「openManager 返回时骨架在位、内容未到」，内容到达后骨架退场）
- [x] 门禁：tsc 0 错 + diary 子集 79/79 + 全量测试 + 自审 + diff 审查 + 主仓构建部署

## Issue 384 — 剪藏本：保存图片后自动复制嵌入 wikilink 到剪贴板

**状态：已实现**（2026-09-19，memo-code-fix worktree 门禁）

- [x] 规格：`issues/384-clipbook-save-image-copy-embed-wikilink.md`（备忘录 item-1789790237962-3884qs）
- [x] `actSaveImage` 成功路径新增 `copyImageEmbedLink`：`![[本地路径]]` 写剪贴板；不另发成功通知防双弹；API 缺席静默、被拒 notifyActionError 带因
- [x] 测试：`tests/clipbook/image-save-clipboard.test.ts` 3 例（成功格式 / 写入被拒容错 / 无 clipboard API 静默）
- [x] 门禁：tsc 0 错 + worktree 全量 6127/6127 + 自审 + diff 审查 + 主仓终态全量 + 构建部署

## Issue 385 — 日记本：头行与弹窗 UI 减法（今天/关闭钮、筛选窗 ✕、写弹窗此刻/昨天 chips 与筛选类型框）

**状态：已实现**（2026-09-19，memo-code-fix worktree 门禁）

- [x] 规格：`issues/385-diary-ui-subtraction-today-close-chips.md`（备忘录 item-1789787088977-ua9g8n；覆盖 2026-09-11 移动端关闭钮补回决定）
- [x] 三处纯减法：头行 today/close 钮（backToToday 连带删）、mkDateFilter ✕ 钮（关闭走遮罩/ESC）、写弹窗 dt-quick chips 与 createTagFilter 写弹窗挂载
- [x] 口径：滚轮弹层内「此刻」钮保留（二级选择器功能钮）；标签选择器浮层过滤框保留；`.bz-diary-tag-filter` 样式保留
- [x] 测试同步 6 处：ui.test 头行断言收敛 + 关闭复位优先退役 + E6 改遮罩关闭；wall-fix-c 今天钮退役；datetime-picker-fix chips 2 例退役；dialogs-fix-a 改回归钉
- [x] 原型 `prototypes/diary/` build-preview 重出；门禁：tsc 0 错 + worktree 全量 6118/6118 + 自审 + diff 审查 + 主仓终态全量 + 构建部署

## Issue 410 — 游戏库：成就图标改远端直取（`成就` 行恒 6 段）

**状态：已实现**（2026-09-22，bz-gs-media-trim worktree 门禁）

- [x] 规格：`issues/410-gameshelf-ach-icon-remote.md` + `docs/adr/adr-0176-gameshelf-ach-icon-remote.md`（取代 ADR-0167）
- [x] 只读盘点：vault 26,247 文件 / 游戏海报盒 9,512（成就图标 8,118 + 截图 1,104 + 库内图标 146 + 封面 144）——负担在**文件数量**不在体积（635 MB / 均 70 KB）
- [x] 判据：**是否随条目数膨胀**——封面 / 库内小图标 / 截图是每款一两张的固定量，照旧本地化；成就图标是「每条成就 × 两色」，改远端直取
- [x] 数据层：`posters.ts` 删 `localAchIconPath` / `achIconDisplayUrl` / `AchIconJob` / `ensureAchIcons` / `achIconsMissing` / `safeNameSeg`；封面 / 库内图标 / 截图三条路径逻辑不动
- [x] 成就行：`achRowText` 恒 6 段、`achRowFromText` 不再反解第 7/8 段、`achRowSegCount` 与 `achIconPathsMissing` 删除；`backfillNeeds` 判据收窄为「缺全量列表」
- [x] 界面：成就行**保留图标列**，`<img src>` 直吃 Schema 远端 URL，无地址画占位块；**详情弹窗游戏名小图标保留**；`modalRepaintFn` 收窄为只重画截图段
- [x] 假层：`fake-sim.ts` 行改 6 段（`SEED_MARK` v10）；`fake-obsidian.ts` 删「ach 文件名 → 罐头远端源」映射与 `safeNameSeg`（截图映射保留）
- [x] 测试同步 5 文件（posters / detail / reconcile / backfill / ui）
- [x] 门禁：tsc 0 错 + worktree 全量 474 文件 / 7038 例全绿（域内 12 文件 / 172 例）
- [x] 存量清理：8,119 个 `*-ach-*.jpg`（89 MB）已同盘归档到 vault 外 `E:\Obsidian\_bz-media-archive\20260922-ach-icons\`；盒内剩 1,394 个、`-icon` 146 / `-shot-` 1,104 / 封面 144 完好
- [ ] 收尾：原型产物重出 + 合并回主仓 + 主仓构建部署

## Issue 411 — AI 服务商收敛三条通道 + 思考档位按 provider 单源（ADR-0179）

**状态：进行中**（2026-09-23，用户拍板「只保留 deepseek 和智谱套餐即可，其他的用到了再添加」「也要保留 ollama」「思考参数和强度各家不同，在设置面板正确显示，而不是一律几个档位省事」）

- [x] 病因核实：面板「关闭思考」对 deepseek 发的是 `enable_thinking`（Qwen/自建 vLLM 词表），
      DeepSeek 官方 V4 认 `thinking:{type:enabled|disabled}`；官方口径「未知参数不报错也不生效」→ 静默失效
- [x] 注册表收敛：只留 `deepseek`（缺省，新增 `DEFAULT_AI_PROVIDER`）/ `zhipu-plan` / `ollama`；
      其余 14 家 + `custom` 连同密钥键、设置两行一并退役（对象 override 保留给脚本内端点）
- [x] 思考档位表 = descriptor.thinking（单一事实源）：deepseek 关闭/低/高/最高、智谱 Plan 低/高/最高
      （glm-5.3 系强制思考，不摆无效的关闭档）、ollama 关闭(none)/低/中/高；
      `thinkingBodyFor` 对 auto / 表外档 / 无注册表身份一律不注入
- [x] 值按 provider 存 `aiThinkingOverrides`（与模型/上限两行同族）；删除旧全局 `aiThinking` 与
      `AI_THINKING_STYLE`/`thinkingOptionsFor`，删除死 API `reason()`/`search()`/`reasonAndSearch()`
- [x] 渲染器支持函数型 `SelectRow.options`（+ `refreshKey`）：core 渲染器与面板自绘渲染器同口径
      ——选项集变了整只下拉重建，否则只回填当前值（不落盘不置脏），显示值不在选项内回落首项
- [x] 迁移 `migrateRetiredAIKeys` 扩写五步：退役键 / 存量非法 aiProvider 回落缺省 / 覆盖表清退役键 /
      全局 aiThinking 迁 per-provider（「中」按官方映射折 high）/ 幂等
- [x] 顺带补录：`model-limits` 补 glm-5.3 系（131072 / 1M）；`zhipu-plan` 默认 max_tokens 8192→131072
- [x] 测试同步 12 文件（含新增「面板思考行换表 + 值按家存 + 切回不丢」「迁移八例」「三张档位表自洽」）
- [x] 原型产物重出（`node scripts/build-preview.mjs`，14 个行为单源域）
- [ ] 门禁：`pnpm test` + `tsc --noEmit` + 自审 + diff 审查 → 合并回主仓 → 主仓构建部署

## Issue 553 — 移动详情头行保存钮左移，正文左右滑动换篇（memo item-1792395419930）

**状态：已交付**（2026-10-19，memo-code-fix 流程）

- [x] 头行「返回 / 存为剪藏」互换：保存居左（主操作）、返回居右并翻箭头；`data-clip-mob-*` 钩子不变
- [x] 正文左右滑动换篇：位移 ≥96px、横向 ≥2×纵向、≤700ms、划选中不接管；章首章末不动作
- [x] 「读下一则」与滑动共用 `stepMobArticle(delta)`，邻位口径单源
- [x] 第 3 条（保存后前进的下一篇未跳顶部/未标已读）与 `zrurtk` 同因，`865fbac9` 已修；本轮复跑四条回归全绿，按已修回写
- [x] 门禁：clipbook 539 例 + affected 1514 例全绿，tsc 干净；主仓四步产物已重出
- [x] 闭环：memo.json `completed` + smartcat 行为流条目已写（Obsidian 未运行）

## Issue 554 — 笔记删除一律进 Obsidian 库内回收站（.trash）

**状态：已交付**（2026-10-19，worktree `note-trash`，ADR-0245）

- [x] 根因：`Vault.trash(file, system)` 的布尔是「是否用系统回收站」；影院 / 剪藏 / 收藏全写 `true`，
      日记 `vault.delete` 更是硬删；`tests/mock-vault.ts` 还按反语义打桩，测试一直给系统回收站背书
- [x] 新增 `src/core/note-trash.ts`（`trashNote` = `vault.trash(file, false)`）作笔记删除唯一入口
- [x] 接入影院详情删除 / 剪藏删除 / 日记条目删除；文案统一改「Obsidian 回收站」
- [x] 例外：加密摘明文（`encrypt/data.ts`、日记 `purge: true`）保持硬删，回收站不留明文
- [x] 夹具语义按真实 API 重写；剪藏 4 处断言改 `system === false`；日记补 `.trash` 落位与 `purge` 两条用例
- [x] 门禁：全量 600 文件 / 9251 例通过，tsc 干净；主仓四步产物已重出（skin-pack / changelog / manifest / build）

## Issue 555 — 影院保存后面板不生效，必须重开

**状态：已交付**（2026-10-19，worktree `cinema-refresh`）

- [x] 根因：写盘路径内存先行 + renderAll 本已生效，但 300ms 后 `registerAutoRefresh` 的 `rebuildItems`
      读 `metadataCache` 重建 —— Obsidian 缓存解析异步，这一拍拿到写前那份 frontmatter，把新值盖回旧值
- [x] 自写登记 `state.noteSelfWrite` / `isRecentSelfWrite`（1500ms 窗口），`resetCinemaState` 一并清
- [x] 写盘统一入口 `ui.writeFm`（processFrontMatter + 成功后登记），面板 7 处直写全改走它
- [x] 后台刷新对自写文件跳过这一次重建（外部编辑照旧）；顺手补 `renamed` 通道（改名不再要重开）
- [x] 测试：自写回灌守卫（去掉守卫即红）、外部改名刷新、窗口语义三例
- [x] 门禁：全量 600 文件 / 9254 例通过，tsc 干净；主仓四步产物已重出

## Issue 556 — 影院新增和更新都不同步，必须关掉面板重开

**状态：已交付**（2026-10-23，worktree `cinema-live-sync`）

- [x] 根因：重建挂在 vault 的 create/modify 上，而它早于 metadataCache 解析——那一拍重扫读到的是
      写前那份 frontmatter：新增的片解析成 null（卡不出现）、改过的片回读旧值。555 只堵了自写那一半
- [x] 适配层新增缓存就绪通道 `vault:md-indexed`（metadataCache `changed`）；事件引用改 `{ host, ref }`
      记账，detach 时 vault / metadataCache 各归各家
- [x] 影院重建改认 `md-indexed`；删除 / 改名仍走 `vault:md-*`；`created/modified` 四条订阅撤掉
- [x] `writeFm` 写盘前后各登记一拍自写（modify 事件早于 await 返回，等 resolve 再登记就晚了）；
      建档 `vault.create` 前同样先登记
- [x] 测试：外部更新 / 外部新增走就绪信号、写盘途中事件抢先到不回灌、适配层三例；撤掉通道即红（已验）
- [x] 门禁：受影响 604 文件 / 9310 例通过，tsc 干净；主仓四步产物已重出（build-preview 一并重出）

## Issue 564 — 移动端第二大脑建立索引界面没有关闭出口（memo item-1794707640585-ajl4p7）

**状态：已交付**（2026-11-15，worktree `.dsh-worktrees/sb-close`）

- [x] 根因：引导 / 进度态把头行 `.bz-sb-panel-func` 整组收起（常规 ✕ 在组内），移动端全屏点不到遮罩、按不了 Esc
- [x] 头行加独立类的 `#bz-sb-mb-close`，三态反着切：引导 / 进度态放出，内容态让位给常规 ✕；点击直接关面板
- [x] 样式默认隐藏、仅 ≤768px 显示；测试守「可见且点了就关 / 内容态不重复 / 桌面零影响」
- [x] 门禁：secondbrain 域 39 文件 / 558 例，受影响 544 文件 / 8434 例，tsc 干净

## Issue 565 — 备忘录主界面触屏关闭钮被皮肤级联吃掉（memo item-1794707517386-c1niyn）

**状态：已交付**（2026-11-15，worktree `.dsh-worktrees/memo-close`）

- [x] 根因：远端纸感皮肤包运行期后注入，`.bz-panel-head-btns{display:none}` 压过收口段恢复规则；宽屏触屏（平板 / 横屏）不进 ≤768px 规则，编辑部皮肤同样藏钮
- [x] 末尾补 `@media (pointer: coarse)` 段，用 (0,3,0) 选择器放回两套皮肤的钮组；桌面鼠标端零影响
- [x] 测试四条静态守卫；补丁段不写会被既有 `lastIndexOf` 守卫命中的字面量
- [x] 门禁：memo 域 23 文件 / 252 例，受影响 27 文件 / 520 例，tsc 干净

## Issue 566 — 写日记确认框穿皮 + 草稿跨重启留存（memo item-1794707500591-qyof20）

**状态：已交付**（2026-11-15，worktree `.dsh-worktrees/diary-draft`，ADR-0299）

- [x] `requestClose()` 的 `openFlowDialog` 补回 `className: 'bz-diary-flow-dialog'`（域内其余五处早有）
- [x] 新增 `src/diary/draft-store.ts`：草稿按库分键同步落 localStorage；正文 / 日子时辰 / 贴纸 / 改字目标一起存
- [x] 输入停 800ms、改日子或贴纸、收起整本、插件卸载四处落盘；重开 `show()` 先摊回纸，落笔 / 揉掉 / 新开空纸 / 改字即删键
- [x] 测试：纯数据层 5 例 + 控制器 3 例（确认框穿皮、强杀重开接着写、落笔清键）
- [x] 门禁：diary 域 30 文件 / 556 例，受影响 691 文件 / 10272 例，tsc 干净

## Issue 567 — 首页每次重开卡一小会儿（ADR-0300）

**状态：已交付**（2026-11-15，worktree `bz-wt-homecache`，分支 `feat/home-reopen-cache`）

- [x] 根因：重开无条件重采约 20 轮全库遍历 + 五区全量 `innerHTML` 重建 + 约 20 个错峰动画；issue 290 的 DOM 常驻秒显收益被吃掉
- [x] 新增 `src/home/river-cache.ts`：按 app 键控 / 在途去重 / 失败不缓存 / 刷新恒回源；失效 = 域事件 + `vault:md-*` + 跨天 + 5 分钟兜底 + 首页设置快照
- [x] 命中缓存（同一份 `RiverData` 引用）时跳过 `renderAll()`：不重建五区、不重挂图标菜单、不重放编排、不动滚位焦点
- [x] `afterPaint()` 让出首帧；启动空闲 `prewarmHome()` 只填数据不建 DOM；动作落地 / 重试走 force 恒回源；`__BZ_DEV__` 下加耗时探针
- [x] 守住三条旧口径：设置每次现读（设置快照入缓存键）、既有回归的「重开必回源/必重建」改为显式模拟数据变更、点前缀目录收不到 vault modify（TTL 兜底）
- [x] 测试：新增 16 例（数据层 12 + UI 4），同步调整 5 条既有回归，3 处固定 sleep 改 waitFor
- [x] 门禁：`tsc` 0；home 域 19 文件 / 178 例；`test-affected --since HEAD~1` 695 文件 / 10295 例全绿
- [ ] 后续（等真机 A/B 数字再定）：7 天回顾共用一份 `mdFiles`、渲染层 diff / 容器级委托、时间线可视区懒加载、计数事件增量维护

## Issue 568 — 首次启动第一次打开仍慢：首屏壳 + 时间线后台补画（ADR-0301）

**状态：已交付**（2026-11-15，worktree `.dsh-worktrees/home-fast-shell`，分支 `feat/home-fast-shell`）

- [x] 根因：issue 567 的缓存只治重开；首开仍等 `collectRiver` 整轮（约 20 轮全库遍历）才换掉空骨架，预热最坏 8 秒才起跑
- [x] 新增 `src/home/river-shell.ts`：纯算零 IO 造 7 天窗口 + `pending` 壳；`createOverlay()` 同步段就铺出周历 / 全部域入口 / 预告骨架 / 移动瓦片，中间保留「正在汇入…」
- [x] `pending` 让 `riverCountText` 回落域副题、预告走 `loadingNextHtml()`，首屏不显示「0 条待办」「剪藏库已清空」这类未采集就下结论的假数
- [x] 新增 `renderSlowData()`：慢数据到位只重写 `[data-home-flow]`，周历 / 入口 / 瓦片就地切 class 与文本，节点原地复用（不整屏重建、不重放编排、不丢焦点与菜单绑定）
- [x] `fromShell` 阶段标记隔离缓存判据：壳阶段不算命中缓存，也不让新对象一到就触发整屏重建；顺序异步读回不一致时退回 `renderAll()`
- [x] 补上「默认打开日＝最后有动静」的周历 `--sel` / `aria-pressed`；壳期周历可点选（只记查看日，不拿空数据冒充 flow）
- [x] 预热空闲兜底 8s → 1.2s；否决「快慢段拆采集」（纯算壳已省掉便宜那趟，拆了反而双份口径 + 缓存阶段化）
- [x] 测试：新增 `first-open-shell.test.ts` 4 例（先红后绿），`reopen-cache.test.ts` / `ui-river.test.ts` 的「结构在场 = 数据已到」等待条件改为等真数据
- [x] 门禁：`tsc` 0；home 域 19 文件 / 170 例；`test-affected --since master` 696 文件 / 10299 例；合并回主仓后 `--since HEAD~1` 同口径复跑全绿
- [x] 收尾：合并回 master（`93fda8db`）+ 归档 issue 568 / ADR-0301 + 开发构建部署到主笔记库
- [ ] 后续（同 567，等真机 A/B 数字再定）：快慢段拆采集 / 缓存阶段化、渲染层 diff、容器级委托、时间线懒加载

## Issue 569 — 第二大脑面板图标缺失：引导 / 进度态停在空方块

**状态：已交付**（2026-11-15，worktree `D:\Obsidian\bz-wt-sb-icons`，分支 `fix/sb-icons`）

- [x] 根因：`panel.ts` 的 `createUI()` 写完 `panelShellHtml()` 后没有 `mountIcons`，全文件只在 `renderStats` / `renderDist` 末尾物化；引导态与进度态在 `render()` 提前 return，永远走不到那两处，头行 glyph、引导页大图标、功能钮与移动关闭钮的 × 全停在空占位上（桌面 / 移动共用同一方法，两端同症状）
- [x] 修法：建壳即 `mountIcons(popup)`，三态一次修好；内容态原有的动态物化保留不删
- [x] 同域同类漏挂一并补：对话气泡 who 行（含检索中态）与本周动态弹层头行；`mobile-panel` / `panel` 的其余 `innerHTML` 逐点核对过，模板不含 `ic()` 占位
- [x] 尺寸收口：`mountIcons` 只复制 className、丢 `ic()` 的内联宽高，故在 `styles.css` 按容器补（头行 19 / 引导页 34 / 功能钮 14 / 分节标题 13 等，14px 兜底）；不改全局 `mountIcons`，避免波及所有域
- [x] 测试：新增 `tests/secondbrain/shell-icons.test.ts` 5 例（先红后绿）
- [x] 门禁：`tsc` 0；`test-affected --since master` 546 文件 / 8437 例全绿
- [x] 真机双端复验（实例 `sb-icon-check`，同一空库与基线对比）：桌面 / 移动均 `[data-lucide]` 0、`.bz-ic` 14，`shots/08-desktop-after.png`、`shots/09-mobile-panel-after.png`
- [x] 收尾：合并回 master（`c8c531f9`）+ 归档 issue 569 + 开发构建部署到测试库
- [ ] 后续：主笔记库等用户点头再部署

## v1.44.4 发版 — 发版前置 review（2026-11-15）

**状态：已发布**（tag `v1.44.4` 已转正；GitHub 15 资产 + 码云镜像 + 网盘已更新）

- [x] review 范围：`v1.44.3..HEAD` 16 个提交 / 40 个文件；四维度出编号清单 13 条 + 两路深读追加 6 条；用户勾选除 #6 外全修
- [x] 首页：首开壳按用户顺序铺（顺序启动预热进缓存）、壳阶段不挂入口菜单、pending 彩点不落色、收起面板重开补画河面、跨午夜整屏重建、采集途中置脏改串行续采、无 rIC 宿主预热退 1.2 秒、入口行数据面收成 `patchRowEl`
- [x] 日记：草稿恢复排到文件夹引导之后；`b64:` 遮挡正文（非加密，旧明文稿兼容）；多窗口各占一槽、读最新、清整组；连续输入 4 秒强制落盘 + `visibilitychange` 立刻落一次；改字草稿按正文重定位（找不到转新写）；「贴一件」补落盘；移动端按库名分键
- [x] 备忘录：>768px 触屏补 28px 档与两套皮肤形态；第二大脑对话「顺着追问」图标按容器回到 11px
- [x] 测试：新增 `tests/home/first-open-review.test.ts` 6 例、`draft-store` 3 例、`ui-book` 1 例（先红后绿）
- [x] 门禁：`tsc` 0；`test-affected --since master` 557 文件 / 8560 例全绿
- [x] 真机（实例 `rel1444`）：桌面首页与右键菜单盒头、日记草稿强杀恢复、未配目录引导态不摊写作页、移动首页 / 备忘录关闭钮 / 第二大脑引导图标
- [x] 发版：note `docs/note-v1.44.4.md` 过 note 闸与 publish 闸，tag 与 manifest 逐字一致，两通道校验 1.44.4
- [ ] 未修（用户未选）：#6 启动后无条件后台预热首页，从不打开首页的人也会白跑一遍全库采集
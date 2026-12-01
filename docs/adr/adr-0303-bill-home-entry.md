# ADR-0303：首页「记账本」入口 —— 用首页入口直装独立插件 bz bill

- 状态：已采纳（2026-12-01）
- 关联：ADR-0284（配套插件安装器）、ADR-0292（安装单飞）、ADR-0298（书库未装 reader 的引导口径）、ADR-0104（首页布局）、ADR-0301（首屏壳）
- 对端：bz-bill 仓 `manifest.json`（id `bz-bill`，命令 `open-home`）

## 背景

bz bill（AI 记账本）是作者的另一款独立插件，已上架 Obsidian 社区市场（清单里 id `bz-bill`，标签「未经 Obsidian 官方人工审核」）。它不依赖 bz 的任何数据，也不在 bz 的域体系里。

用户要求两件事：① 把 bz bill 像 bz reader / bz review 一样纳入配套插件的下载/安装体系；② 在首页左侧入口列里加一条「记账本」。②有一个特殊处理：**没装 bz bill 时整行变灰，点击弹一个小窗说明它是什么并直接安装，装好自动启用、然后自动打开**。

## 决策

1. **登记为第三个配套插件**：`core/reader-install` 的 `COMPANION_SPECS` 加 `BILL_SPEC`（id `bz-bill`、repo `yeshimei/bz-bill`、镜像 `ntbl/bz-bill`、`autoInstall: false`），排最后。设置「插件」组、引导页检测屏的「Obsidian 插件」组、③ 首装队列、启动自动更新四条线都从这一份清单派生，安装链路零复制。**`autoInstall: false` 是启动链的例外**：`autoUpdatePlugin` 遇到「没装」不静默装（reader / review 保持缺省 true），否则每个用户下次启动就被装上一个 bz bill，首页那条「没装 → 灰化 → 点击安装」的路永远走不到。
2. **进首装队列**（用户拍板）：`buildSetupTasks` 加 `billMissing` 一项，排在 reader → review 之后。理由与另两个一致——首页那条入口没装时是灰的，首装顺手装上，点进去就能用。它不与前两个争前置（review 依赖 reader 的划线，bill 谁也不依赖）。
3. **首页入口用 `external` 标记**：`home/shared.ts` 的 `HomeDomain` 加可选 `external: { dimHint }`；DOMAINS 加 `bill` 一条（名字「记账本」、图标 `wallet`、品牌绿 `#5f7f57`、声明在「收藏本」之后）。`commandId` 写**对方插件**的命令 `bz-bill:open-home`（`openExternalEntry` 直接取这条命令执行，不再另立常量），不进 bz 命令表。
4. **灰化只在「没装好」时**：未装 / 半装 → 入口行与移动瓦片加 `--dim` 类（整行降透明度 + 图标去色），灰字换成 `dimHint`（「未安装 · 点击安装」）；装了但被禁用 → **不灰**，点击先调 `enableCompanionPlugin` 启用再打开。仍可点，不设 `pointer-events: none`——点它的目的就是装。
5. **点击未装 → 本域小窗 + 直装**：`home/bill-modal.ts` 用 `uiModal`（皮肤类 `bz-home-bill-modal`，样式在 `home/styles.css`），描述取 **GitHub 仓库 About 的中文原文**；主按钮走 `installBillPlugin`（三件套 + 启用），装好后先由 `onInstalled` **关掉首页让位**（对方是整页面板，不让位就会被首页遮罩压住，用户看到的还是那扇灰首页），再执行 `bz-bill:open-home` 打开主面板。首页在弹窗期间不关——关掉小窗能接着看首页。
6. **状态读取**：`home/bill-entry.ts` 读磁盘（`readPluginInstall`，与设置面板同源），5 秒缓存；首帧先按缓存同步渲染（没读过 = 不灰），随后异步核对并就地补丁类与灰字，不重建整屏；点击路径恒 `fresh: true`。
7. **打开顺序**：先关首页，再执行对方命令。对方命令可能还没注册（刚启用时 `onload` 未完），最多等 12 秒轮询 `app.commands.commands`；等不到就提示「已就绪，从侧边栏点 bz 图标进入」，不假装打开成功。
8. **灰字口径单源**：`shared.entryCaption(d, data, dim)` 一处算「计数 / 副题 / 未安装提示」，入口行渲染、移动瓦片渲染、慢数据就地补画、灰化补丁四个消费方共用——加灰化时不再四处各改一遍。


## 取舍

- **为什么不用 `obsidian://show-plugin?id=bz-bill` 跳市场**：市场详情页只能把人送到页面，「安装 → 启用」还得点两下，且详情页在旧版 Obsidian 上可能打不开。直装一键，装完自动启用并打开——这正是用户要的「安装后自动启动，启动好了自动打开」（同 ADR-0284 对 reader 的判断）。
- **为什么不把「记账本」做成 bz 自己的命令**：命令面板里已有对方的 `bz-bill:open-home`；再注册一条同名命令只会在搜索里出现两个入口，且未装时那条命令没有功能可执行。
- **为什么灰化但不禁用**：灰化回答「这条还没生效」，点击是唯一的补救路径；禁点击会让用户以为它坏了。
- **为什么装了但禁用不灰**：用户装过就是装过，灰化会让人以为要重装；点击先启用是更短的路径，也避免为改一个开关重下 0.8 MB。
- **为什么不把 bill 加进 `DOMAIN_MENU`**：它没有「域自己的快捷动作」；菜单尾部自动追加的「设置」直达项也不适用（bz 设置里没有记账本的页面）。
- **为什么状态缓存 5 秒**：一次打开首页里「首帧同步渲染 / 异步补丁 / 重开再补丁」会连着问几遍，不缓存就是同一秒反复读 `manifest.json`；5 秒同时又保证「刚装完」在重开首页时看得见，点击路径另有 fresh 兜底。
- **为什么小窗装完要关首页**：小窗是叠在首页遮罩上的，对方的 `open-home` 是整页面板；不让位就执行命令，新面板会落在遮罩后面，用户看到的是「什么都没发生」。
- **为什么没装时不让启动链顺手装**：`autoInstall: false` 只给 bill——灰化入口的全部意义是「点它才会装」，启动静默装掉后这条交互永远不出现；reader / review 保持自动装（它们是 bz 的功能依赖，用户预期首装就齐）。
- **对小窗文案的来源**：GitHub About 是中文原文，`manifest.description` 是英文——照英文翻会丢掉作者定的调子，故直接取 About 中文。

## 后续（2026-12-01，ADR-0304）

首页当天又来了第二条外部入口（「复习」= bz review），这套机制随之泛化：`home/bill-entry.ts` / `home/bill-modal.ts` 合并成 `home/external-entry.ts` / `home/external-modal.ts`（按域 id 查 `EXTERNAL_SPECS`、一张 `COPY` 表管各入口文案，标题与图标取 `DOMAINS`、强调色取域色），皮肤类 `bz-home-bill-modal` 改名 `bz-home-ext-modal`。本文正文保留当时的分工，读实现请以 ADR-0304 为准。

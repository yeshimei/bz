/**
 * 内容首页（home 域）渲染纯层·共享层（ADR-0104 markup 单源 + ADR-0105 布局×主题分层）。
 *
 * 本文件是「原型 × 插件」跨布局共享的唯一事实源：域清单/活动河类型与口径/
 * 规则纯函数（点评/预告/彩点/计数文案）/日期文案全部出自这里——
 *   - 插件侧：ui.ts / river.ts 直接 import（事件绑定/core 服务/数据读写留各自实现）；
 *   - （旧评审壳曾打成 prototype-render.js 消费同一份，已退役 ADR-0276。）
 * 纯层契约（纯度现为约定）：import 白名单仅 `../core/ui/str`
 * 与 `../core/domain-icons`（零依赖常量表）；recap 类型仅 type-only（编译期擦除）。
 * 禁 obsidian/moment/core 服务/组件库 barrel；禁模块级可变状态（活动河数据与视图状态
 * 显式入参）；图标一律 `<i data-lucide>` 占位，由各端 mountIcons 物化。
 * 布局差异层（面板骨架/周历/河卡）见 layouts/river/render.ts；域入口 render.ts 聚合两者。
 */
import { esc, iconSpan, pad2 } from '../core/ui/str';
import { DOMAIN_ICONS } from '../core/domain-icons';
import type { PomodoroPhase } from '../core/pomodoro-phase';
import type { RecapSummary } from '../recap/aggregate';

// 再出口（插件 ui.ts 统一从这里取）
export { esc, iconSpan };
export { DOMAIN_ICONS };

/* ---------- 域清单（原 domains.ts 收编；domains.ts re-export 兼容旧引用） ---------- */

/** 磁贴 id → 事实源键（settings/vault 与域 id 异名，其余同键；wall 随日记本正名并一，ADR-0115） */
const ICON_KEY: Record<string, string> = { settings: 'settings-panel', vault: 'password-vault' };
/** 图标一律取 core/domain-icons 单一事实源（终局 review 批 B：17 条字面量迁移，值不变） */
const iconOf = (id: string): string => DOMAIN_ICONS[ICON_KEY[id] ?? id];

export interface HomeDomain {
  /** 域名 id（home.json pinned 存储值） */
  id: string;
  /** 命令 id（点卡执行） */
  commandId: string;
  name: string;
  /** 卡片副题（静态；动态统计见徽标） */
  sub: string;
  /** lucide 图标名（Obsidian setIcon 已注册名） */
  icon: string;
  /**
   * 这一条入口背后是**另一个插件**（不是 bz 自己的域，2026-12-01）。
   *
   * 勾了这一条 = 走「没装变灰 → 点击弹安装小窗 → 装完自动打开」那条路径，
   * 命令 id 必须是**对方插件**的（不是 bz-<域>-*）。
   *
   * 纯层只放静态描述：装没装由 home/external-entry.ts 异步查磁盘，本层不碰 IO。
   * `sub` / `desc` 只给安装小窗用（入口行右侧用的仍是 `dimHint` 与上方的 `sub`）：
   * 三句话跟着入口一起声明，加一条外部入口就只在 DOMAINS 与 EXTERNAL_SPECS 各加一行。
   */
  external?: {
    /** 未安装时入口行 / 瓦片右侧替换计数的那句灰字 */
    dimHint: string;
    /** 安装小窗的副题：它是什么插件 */
    sub: string;
    /** 安装小窗的正文：GitHub 仓库 About 的中文原文（照英文 manifest 翻会丢作者的调子） */
    desc: string;
  };
}

export const DOMAINS: HomeDomain[] = [
  { id: 'diary', commandId: 'bz-diary-open', name: '日记本', sub: '写今天的闪念 · 回忆媒体墙', icon: iconOf('diary') },
  // 备忘录（memo 域，ADR-0092/0117）：2026-09-10 用户拍板补入首页入口（此前只在命令面板可达）
  { id: 'memo', commandId: 'bz-memo-open', name: '备忘录', sub: '随手记与待办', icon: iconOf('memo') },
  { id: 'cinema', commandId: 'bz-cinema-open', name: '影院', sub: '影视想看与在看', icon: iconOf('cinema') },
  // 读书（2026-12-01 用户要求）：独立插件 bz reader 的入口，不是 bz 的域。
  // 名字叫「读书」不与 bz 自己的「书库」撞；副题与书库同口径（在读 N · 读完 M，
  // 见下面 riverCountText 的 reader 分支）——同一个书架，一个管收、一个管读。
  // 没装时整行灰化、点击弹安装小窗（home/external-entry.ts）；commandId 是**对方插件**的命令。
  {
    id: 'reader',
    commandId: 'bz-reader:open',
    name: '读书',
    sub: 'EPUB / PDF · 划线 · 听书',
    icon: iconOf('reader'),
    external: {
      dimHint: '未安装 · 点击安装',
      sub: 'bz reader · 阅读器 · 独立插件',
      // GitHub About 中文原文（https://github.com/yeshimei/bz-reader，2026-12-01 对过）
      desc: '把 Obsidian 变成一个能读书的地方。桌面端 + 移动端、多格式（包括 PDF，漫画），'
        + '多语言、AI 锚定追问 / 全书问答 / 语义搜索 / 知识库、离线听书、双链，统计，数据全部本地。',
    },
  },
  // 复习（2026-12-01 用户要求）：原先指向 bz 自己的复习计划域，现改为独立插件 bz review 的
  // 入口，与记账本同一套「没装变灰 → 点击安装 → 装完自动打开」的流程（home/external-entry）。
  // 名字从「复习计划」改成「复习」（用户点名），副题沿用原来的计数口径。
  // 复习数据在 bz review 自己的目录（库根 bz-review/storage，它刻意不与 bz 共用）：
  // 入口行右侧的「N 张 · 逾期 M」、逾期彩点、时间线痕迹都经 core/review-source 读它那份。
  {
    id: 'review',
    commandId: 'bz-review:review-open',
    name: '复习',
    sub: '到期卡片队列',
    icon: iconOf('review'),
    external: {
      dimHint: '未安装 · 点击安装',
      sub: 'bz review · AI 制卡与间隔重复 · 独立插件',
      // GitHub About 中文原文（https://github.com/yeshimei/bz-review）
      desc: 'bz review 把制卡、整卡交给 AI，让你专注阅读与复习。'
        + '内置 FSRS 间隔重复算法，依据记忆稳定性动态排期，并按你的复习记录自适应拟合参数。'
        + '用更少的复习次数，记得更牢。',
    },
  },
  { id: 'pomodoro', commandId: 'bz-pomodoro-open', name: '番茄钟', sub: '专注计时', icon: iconOf('pomodoro') },
  { id: 'favorites', commandId: 'bz-favorites-open', name: '收藏本', sub: '收藏条目', icon: iconOf('favorites') },
  // 记账本（2026-12-01 用户要求）：独立插件 bz bill 的入口，不是 bz 的域。
  // 声明在收藏本之后 —— 同属「记录本」类，与后面的内容域（剪藏/脸谱/知识盒）分开。
  // 没装时整行灰化、点击弹安装小窗（home/external-entry.ts）；commandId 是**对方插件**的命令，
  // 已装且启用时由 openDomain 直接执行，不走 bz 自己的命令表。
  {
    id: 'bill',
    commandId: 'bz-bill:open-home',
    name: '记账本',
    sub: '收支 · 分类 · 分析',
    icon: iconOf('bill'),
    external: {
      dimHint: '未安装 · 点击安装',
      sub: 'bz bill · AI 记账本 · 独立插件',
      // GitHub About 中文原文（https://github.com/yeshimei/bz-bill）
      desc: 'AI 记账本，更快、更准，更懂你。认商户、标注分歧、给建议、截图速记，'
        + '收支、分类、订阅与异常全掌握。',
    },
  },
  { id: 'clipping', commandId: 'bz-clipbook-open', name: '剪藏本', sub: '未读流与剪藏', icon: iconOf('clipping') },
  // 脸谱（people 域，issue 435/ADR-0191；issue 449 D 补首页入口）：聊天记录里的人物画像，
  // 与剪藏本同属「外部内容进库」域（网页剪藏 / 微信聊天导入），声明序紧随其后；
  // 存量用户经 applyOrder「声明位前驱」落位在剪藏本之后，不打断既有阅读/复习主线顺序
  { id: 'people', commandId: 'bz-people-open', name: '脸谱', sub: '聊天记录里的人物画像', icon: iconOf('people') },
  // 文献盒（literature 域，ADR-0072）：文献笔记列表 + 视频/术语录入（补内容域曝光位）
  { id: 'knowledge', commandId: 'bz-knowledge-open', name: '知识盒', sub: '文献录入 · 卡片 · 主题', icon: iconOf('knowledge') },
  // 旧书库（library）域退役：本卡由书架墙（bookshelf）承接（id 变更后旧 home.json 里钉选的 library 自动失效，可在编辑模式重钉）
  { id: 'bookshelf', commandId: 'bz-bookshelf-open', name: '书库', sub: '藏书与读书笔记', icon: iconOf('bookshelf') },
  // 游戏库（gameshelf 域，issue 368）：Steam 自动拉库，无手动登记
  { id: 'gameshelf', commandId: 'bz-gameshelf-open', name: '游戏库', sub: 'Steam 库存与时长', icon: iconOf('gameshelf') },
  // 第二大脑（secondbrain 域，issue 251）：主面板统一入口（检索/对话/灵感参考都从面板进）
  { id: 'secondbrain', commandId: 'bz-secondbrain-panel', name: '第二大脑', sub: '笔记检索与问答', icon: iconOf('secondbrain') },
  { id: 'belongings', commandId: 'bz-belongings-open', name: '归物本', sub: '物品登记', icon: iconOf('belongings') },
  // 移动附件（attach 域）：2026-09-10 用户拍板自首页入口移除（命令仍可在命令面板调用）
  // 保险库入口副题两资产口径（ADR-0158：密码视图已摘，密码入口在密码本磁贴）
  { id: 'encrypt', commandId: 'bz-encrypt-open', name: '保险库', sub: '加密笔记·加密日记', icon: iconOf('encrypt') },
  // 密码本（password-vault 域，ADR-0109 拆回独立域；id 沿用合并前磁贴 id，旧钉选自动复活）
  { id: 'vault', commandId: 'bz-password-vault-open', name: '密码本', sub: '密码与密钥', icon: iconOf('vault') },
  // 工具坞（dock 域，ADR-0235）：外部工具的登记 / 启动 / 观测台。
  // 2026-10-04 用户拍板补入首页入口；声明在「设置」之前 —— 它与设置同属「系统/工具」类，不掺进内容域。
  { id: 'dock', commandId: 'bz-dock-open', name: '工具坞', sub: '外部工具的运行与观测', icon: iconOf('dock') },
  { id: 'settings', commandId: 'bz-settings-panel-open', name: '设置', sub: '全域设置', icon: iconOf('settings') },
];

export const DOMAIN_MAP: Map<string, HomeDomain> = new Map(DOMAINS.map((d) => [d.id, d]));

/** 徽标功能色（数据语义，双主题一致） */
export const DOMAIN_DOT: Record<string, string> = {
  diary: '#e67341',
  memo: '#e8590c',
  cinema: '#e6951d',
  // 读书（bz reader 品牌棕，取自其 README 的 BZ READER 徽章色；与书库的蓝分开：
  // 蓝=我收的书，棕=我在读的书）
  reader: '#8a6a3a',
  review: '#7c5cd6',
  pomodoro: '#e5534b',
  favorites: '#f0b429',
  // 记账本（bz bill 品牌绿，取自其 README 的 PLATFORM 徽章色；与归物本的绿分开用）
  bill: '#5f7f57',
  clipping: '#2f9e5f',
  knowledge: '#c2559d',
  bookshelf: '#3d7bd6',
  secondbrain: '#a33d2a',
  'reading-report': '#3fa7a0',
  belongings: '#45a35c',
  attach: '#8a8f99',
  encrypt: '#8a8f99',
  vault: '#c9a227',
  smartcat: '#e67341',
  dock: '#5c7c9a',
  settings: '#8a8f99',
};

/** 全量域 id（钉选候选/迷你 chips 遍历顺序） */
export const ALL_DOMAIN_IDS: string[] = DOMAINS.map((d) => d.id);

/* ---------- 入口顺序（2026-09-10 用户拍板：桌面/移动各排各的，持久化 home.json） ---------- */

/**
 * 按持久化顺序重排域清单（纯函数，node 可测）。
 *  - 已列出的域按 order 先后排（sort 稳定 → 重复 id 取首次出现的位次）；
 *  - **未列出的域（此后新增的域）插到「声明序上紧邻的前驱」之后**，不落在末尾：
 *    2026-09-17 用户点名（新域游戏库被排到「设置」后面，看着像没位置）。按声明位置落点
 *    才是 DOMAINS 里那份次序的意图（游戏库声明在书库之后 → 就落在书库之后）。
 *    多个新域按声明序逐个落位，紧邻的前驱允许是刚插入的新域（链式）；
 *    前驱一个都没有（新域声明在首位）→ 落最前；
 *  - 已退役/未知 id 自然被忽略（不在 domains 里就不参与排序）。
 */
export function applyOrder(order: readonly string[] | null | undefined, domains: HomeDomain[] = DOMAINS): HomeDomain[] {
  if (!order || !order.length) return domains;
  const rank = new Map<string, number>();
  order.forEach((id, i) => { if (!rank.has(id)) rank.set(id, i); });
  const listed = domains.filter((d) => rank.has(d.id)).sort((a, b) => rank.get(a.id)! - rank.get(b.id)!);
  if (listed.length === domains.length) return listed;
  const out = [...listed];
  for (const d of domains) {
    if (rank.has(d.id)) continue; // 有持久化位次 → 已在 out 里
    let anchor = -1;
    for (let k = domains.indexOf(d) - 1; k >= 0; k--) {
      const pos = out.indexOf(domains[k]);
      if (pos >= 0) { anchor = pos; break; }
    }
    out.splice(anchor + 1, 0, d);
  }
  return out;
}

/**
 * 把 id 在**可见序列**内挪到指定下标（纯函数，node 可测；拖拽排序的落点计算用）。
 * 入参 order 先归一化成**完整顺序**（= applyOrder 的 id 序列，补齐未列出域）：
 * 首次排序时 order 为空，拖一次就要落盘完整 14 项，而不是只存动过的那两项。
 *
 * 下标口径：**只对可见域计数**（hidden 里的域不占位），落盘结果 = 新可见序列 + hidden 追尾。
 * 为何不按完整序列计数：设置面板里的列表是「可见域在前、移除的域排最下面」（用户 2026-09-10 拍板），
 * 拖拽下标取自该列表；若按完整序列解释，隐藏项插在中间时下标会整体错位。
 * 越界 / 未知 id → 返回归一化结果（不抛错）。
 */
export function reorderTo(
  order: readonly string[] | null | undefined,
  id: string,
  toIndex: number,
  hidden: readonly string[] = [],
  domains: HomeDomain[] = DOMAINS,
): string[] {
  const all = applyOrder(order, domains).map((d) => d.id);
  const off = new Set(hidden);
  const visible = all.filter((x) => !off.has(x));
  const from = visible.indexOf(id);
  if (from < 0 || toIndex < 0 || toIndex >= visible.length) return all;
  visible.splice(from, 1);
  visible.splice(toIndex, 0, id);
  return [...visible, ...all.filter((x) => off.has(x))];
}

/** 排序作用端：桌面入口行（desk）/ 移动瓦片（mob）——两套顺序互不影响 */
export type HomeOrderScope = 'desk' | 'mob';

/** 入口顺序持久化形状（home.json / 见 ./order 读写）
 *  v3（2026-09-10 用户拍板「两端互不影响、互相不能修改」）：**顺序与隐藏都按端各一份** ——
 *  在桌面端删掉的域不会从移动端消失，反之亦然。v2 的单一 `hidden` 读取时两端各继承一份（见 ./order）。 */
export interface HomeOrder {
  version: number;
  desk: string[];
  mob: string[];
  /** 桌面端隐藏的域 id（只作用于桌面入口行） */
  hiddenDesk: string[];
  /** 移动端隐藏的域 id（只作用于移动瓦片） */
  hiddenMob: string[];
}

/** 取某端的隐藏域清单（纯函数，node 可测）：desk/mob 各一份，互不影响 */
export function hiddenOf(order: HomeOrder, scope: HomeOrderScope): string[] {
  return scope === 'mob' ? order.hiddenMob : order.hiddenDesk;
}

/**
 * 首页实际展示的域清单 = 该端持久化顺序 + 剔除隐藏域（渲染层与设置弹窗共用，单一口径）。
 * order 为空 → DOMAINS 默认顺序；hidden 为空 → 全部展示。
 */
export function visibleDomains(
  order?: readonly string[] | null,
  hidden?: readonly string[] | null,
  domains: HomeDomain[] = DOMAINS,
): HomeDomain[] {
  const hide = new Set(hidden ?? []);
  return applyOrder(order, domains.filter((d) => !hide.has(d.id)));
}

/* ---------- 入口菜单（桌面右键 / 移动长按抽屉） ---------- */

/** 菜单里一条域动作：文案 + 直达命令 id + lucide 图标名（执行在 ui.ts，本层只出清单） */
export interface DomainMenuAction {
  label: string;
  commandId: string;
  icon: string;
  /**
   * **相位敏感单动作**槽位（番茄钟专用）：ui.ts 挂菜单时用 `pomodoroMenuAction(H.pomodoroPhase)`
   * 的结果**整体盖掉** label / commandId / icon —— 一个相位只出**一条**，
   * 不是「多条按状态显示不同文案」（曾把三项并列写出「停止专注 + 继续专注」自相矛盾的菜单，2026-09-11 修正）。
   */
  dynamic?: 'phase';
  /** 危险动作（清空/批量改数据类）：菜单项与抽屉项红色强调 */
  kind?: 'danger';
  /**
   * 执行后**不关首页面板**（只读/即时类动作，如锁定保险库、暂停专注）——
   * 关面板再执行会让用户看不到结果，且下次打开还要重走一遍。执行完由 ui.ts 刷新面板数据。
   * 缺省 false = 关首页再执行（打开别域面板/需要确认框的动作走这条）。
   */
  keepHome?: boolean;
  /**
   * 慢动作 busy 提示（eff P3-2）：点击瞬间到域内完成反馈之间的静默窗口（网络 IO / 全库
   * 重建类 1-3 秒），home 侧出这条轻提示 + 在途防重入。文案单源在声明处，home 不硬编码
   * 域语义；只给「真慢」的动作挂（锁定/暂停等即时类有域内反馈，不挂）。
   */
  busyText?: string;
  /**
   * 设置直达槽位（2026-09-21 拍板，issues 388）：填 **settings-panel 的域 id**——
   * ui.ts 据此改走 `openSettingsPanel(app, 该 id)`（定位到该域设置页）而非 executeCommandById；
   * commandId 仍恒填 `bz-settings-panel-open`（类型契约不动，兜底路径可直跑命令）。
   */
  settingsDeep?: string;
}

/**
 * 番茄钟那一条菜单项（纯函数，node 可测）：**相位敏感的单个动作**，四相位互斥、一次只出一条。
 * 用户 2026-09-11 拍板的口径（原先把「停止专注/跳过休息/继续专注」并列 —— 停止与继续互斥，
 * 并列必自相矛盾）：
 *   ① 没开始任何专注 → 开始专注
 *   ② 正在专注       → 暂停专注（= 暂停；点完就落到③那一支，故两条不会同现）
 *   ③ 暂停专注了     → 继续专注
 *   ④ 在休息阶段     → 跳过休息
 * PM2 残款（2026-09-19）：② 的 label 随 pomodoro 命令侧「开始/重置专注」定稿对齐为
 * 「暂停专注」——「停止」与命令钮的重置语义相撞，暂停才是这条 bz-pomodoro-pause 的实义。
 * 三支命令都是现成的：②③ 共用 bz-pomodoro-pause（计时中暂停 / 暂停中继续），
 * ① 走 bz-pomodoro-focus-toggle（idle 分支即开始），④ 走 bz-pomodoro-skip。
 * 类型单源 = core/pomodoro-phase（与 pomodoro/ui.ts::menuPhase 的返回值一一对应）。
 */
export function pomodoroMenuAction(phase: PomodoroPhase): DomainMenuAction {
  if (phase === 'focusing') return { label: '暂停专注', commandId: 'bz-pomodoro-pause', icon: 'pause' };
  if (phase === 'paused') return { label: '继续专注', commandId: 'bz-pomodoro-pause', icon: 'play' };
  if (phase === 'break') return { label: '跳过休息', commandId: 'bz-pomodoro-skip', icon: 'skip-forward' };
  return { label: '开始专注', commandId: 'bz-pomodoro-focus-toggle', icon: 'timer' };
}

/**
 * 域菜单动作（2026-09-10 用户拍板：菜单只放**域自己的快捷功能**——
 * 不放「打开 X」（入口本身就是打开）、不放「整理顺序」（排序改直接拖拽，见 shared.reorderTo）。
 * **本表没有条目的域 = 不挂右键菜单 / 长按抽屉**（空的就别弹），ui.ts 依此判断。
 * 图标一律取「其他域右键菜单已在用」的 lucide 名（原型图标表按名查，
 * 不在表里的名字会静默渲染成空 —— 新增图标用 lucide 名即可）。
 *
 * 2026-09-11 补 9 条（用户点名采纳）：全部是「不开面板、一步完成」的动作，
 * 其中即时类带 `keepHome`（不关首页）；清空类带 `kind: 'danger'`（红字 + 二次确认）。
 *
 * 2026-09-21 修订（用户拍板，issues 388）：导出表 `DOMAIN_MENU` 在每域动作末尾**统一追加
 * 「设置」直达项**（settingsMenuAction）——唯一例外于「只放域自己的快捷功能」的通用尾部项，
 * 直达该域设置页；本表（DOMAIN_MENU_RAW）仍只声明域自己的动作。
 */
const DOMAIN_MENU_RAW: Record<string, DomainMenuAction[]> = {
  diary: [{ label: '写日记', commandId: 'bz-diary-write', icon: 'pen-line' }],
  memo: [
    { label: '写备忘', commandId: 'bz-memo-add', icon: 'clipboard-list' },
    // 打开备忘录编辑器并把**当前打开的笔记**绑定为关联（定位 chip 预置），不弹添加窗再手点定位
    { label: '给当前笔记记一笔', commandId: 'bz-memo-note-binding', icon: 'notebook-pen' },
  ],
  cinema: [
    { label: '加影视', commandId: 'bz-cinema-add', icon: 'plus' },
    { label: '影视分析报告', commandId: 'bz-cinema-analysis', icon: 'bar-chart-3' },
    // 从「想看」池随机抽一部并直接开详情（抽不动脑子时的入口）
    { label: '随机抽一部', commandId: 'bz-cinema-random-pick', icon: 'shuffle' },
  ],
  // 复习（2026-12-01 起外部入口）：原先挂过「开始复习 / 加入复习计划 / 复习计划分析报告」三条
  // bz 自己的命令；入口改成独立插件后这三条会打开**另一套**面板，与首页入口指向的地方不一致，
  // 故整条移除（记账本同样不挂菜单）。需要这些动作时从命令面板或 bz review 自己的界面进。
  // 番茄钟：**相位敏感的单个动作**（见 pomodoroMenuAction）——静态项只是 idle 兜底，
  // 挂菜单时整条按实时相位替换（文案/命令/图标），四相位互斥、一次只出一条。
  pomodoro: [
    { label: '开始专注', commandId: 'bz-pomodoro-focus-toggle', icon: 'timer', dynamic: 'phase', keepHome: true },
  ],
  favorites: [{ label: '加收藏', commandId: 'bz-favorites-add', icon: 'bookmark' }],
  // 剪藏本此前是空菜单（无域快捷动作）；这条是唯一「不开面板」的批量动作，故挂在入口上。
  // 危险项：一次改 N 条 read 状态（面板里同款动作也是走确认框），故 kind: 'danger' + 确认框；
  // keepHome = 确认框叠在首页上、清完当场看到「未读 N 篇」归零。
  clipping: [
    { label: '未读全部标为已读', commandId: 'bz-clipbook-mark-all-read', icon: 'check-check', kind: 'danger', keepHome: true },
  ],
  // 脸谱（issue 449 D）：「打开脸谱」是用户点名的右键/长按直达——全表唯一带「打开」前缀的
  // 条目（形状契约测试对 people 显式豁免）；导入 = 微信聊天备份进库，folder-down 与 attach
  // 「入库」同语义且已在原型图标表；打开类与磁贴同源用 drama（磁贴本就用它，原型表补一处即可）。
  people: [
    { label: '打开脸谱', commandId: 'bz-people-open', icon: 'drama' },
    { label: '导入聊天数据源', commandId: 'bz-people-import', icon: 'folder-down' },
  ],
  // 知识盒：四入口补齐（2026-09-16 用户点名——此前只有名词与影像两条，段落/图版缺）。
  // 顺序与主窗录入入口行同源（名词 → 段落 → 图版 → 影像，见 knowledge/ui.ts renderLiterature），
  // 不在这里另立一套次序。四条都是「打开录入弹层」类动作，故都不带 keepHome（关首页再弹）。
  knowledge: [
    { label: '名词生成文献笔记', commandId: 'bz-knowledge-note-term', icon: 'file-text' },
    { label: '段落生成文献笔记', commandId: 'bz-knowledge-note-passage', icon: 'align-left' },
    { label: '图版生成文献笔记', commandId: 'bz-knowledge-note-image', icon: 'image' },
    { label: '影像生成文献笔记', commandId: 'bz-knowledge-note-video', icon: 'list-video' },
  ],
  bookshelf: [
    { label: '阅读分析报告', commandId: 'bz-reading-report-open', icon: 'bar-chart-3' },
    // 直开书架墙并切到「在读」分栏（有在读时才点亮入口彩点，见 buildDots）
    { label: '继续在读', commandId: 'bz-bookshelf-continue', icon: 'book-open' },
  ],
  // 游戏库（2026-09-17 用户点名补快捷命令）：两条都是「一步成事」——
  // 立即同步 = 即时类（不关首页，拉完原地看计数）/ 数据统计 = 开面板落统计页（影院分析报告同范式）。
  // busyText：Steam 网络拉取 1-3 秒，点击瞬间给「正在同步」反馈防重复点击（eff P3-2）。
  gameshelf: [
    { label: '立即同步', commandId: 'bz-gameshelf-sync', icon: 'refresh-cw', keepHome: true, busyText: '正在同步游戏库…' },
    // 图标 chart-bar 与「阅读分析报告」的 bar-chart-3 错开（enh-sweep-a 起报告/统计类图标互异的惯例）
    { label: '数据统计', commandId: 'bz-gameshelf-stats', icon: 'chart-bar' },
  ],
  secondbrain: [
    { label: '第二大脑对话', commandId: 'bz-secondbrain-chat', icon: 'message-circle' },
    { label: '参考侧栏', commandId: 'bz-secondbrain-open', icon: 'zap' },
    // 全库重建向量索引（函数早已存在、此前没有命令入口）：全库 IO 慢动作挂 busy 反馈
    { label: '重建索引', commandId: 'bz-secondbrain-rebuild-index', icon: 'refresh-cw', keepHome: true, busyText: '正在重建索引…' },
  ],
  belongings: [{ label: '加物品', commandId: 'bz-belongings-add', icon: 'archive' }],
  // 保险库：此前是空菜单（无域快捷动作）；锁定是唯一「不开面板」的一步动作
  // （加密当前笔记虽已有命令，但属「作用于当前笔记」，不在本次采纳范围；
  //   快速取密已随 ADR-0158 归并密码本域——bz-encrypt-copy-password 退役）
  encrypt: [
    { label: '锁定保险库', commandId: 'bz-encrypt-lock-vault', icon: 'lock', keepHome: true },
  ],
  vault: [
    // ADR-0158 统一快速取密：fuzzy 列现有密码 + 顶部「生成新」，同 id 承接旧「快速生成密码」
    { label: '快速取密', commandId: 'bz-password-vault-gen', icon: 'key' },
    // 快速生成密码（2026-09-24 用户点名）：跳过选择器直接生成并复制剪贴板，同时记一笔
    // 待存状态——下次解锁密码本自动弹录入窗并预填该密码（与上条差异：不出选择器）
    { label: '快速生成密码', commandId: 'bz-password-vault-quick-gen', icon: 'wand-sparkles' },
    // 与保险库同库同锁（一把主密码）：文案按本域名口径，行为是同一个 lockSafe
    { label: '锁定密码本', commandId: 'bz-password-vault-lock', icon: 'lock', keepHome: true },
  ],
};

/** home 域 id → settings-panel 域 id（仅异名处登记，ICON_KEY 同款惯例；缺省同名直通） */
const SETTINGS_DOMAIN_KEY: Record<string, string> = { vault: 'password-vault' };

/**
 * 每域菜单末尾统一追加的「设置」直达项（2026-09-21 拍板，issues 388；纯函数，node 可测）。
 * 文案就叫「设置」——桌面菜单有单行盒头标域名，不违反「无『打开 X』」形状契约；
 * 图标与「设置」入口磁贴同源（settings-2，已在原型图标表，零新增）。
 * 声明序注意：消费表 DOMAIN_MENU 在模块顶层初始化即调用本函数，SETTINGS_DOMAIN_KEY 必须先初始化。
 */
export function settingsMenuAction(id: string): DomainMenuAction {
  return {
    label: '设置',
    commandId: 'bz-settings-panel-open',
    icon: iconOf('settings'),
    settingsDeep: SETTINGS_DOMAIN_KEY[id] ?? id,
  };
}

/** 消费表 = DOMAIN_MENU_RAW 每域动作 + 末尾统一「设置」直达（14 域全追加）；
 *  settings/attach 本就不在 RAW 表内 = 维持不挂浮层，形状契约测试锁死。
 *  review 2026-12-01 起是外部插件入口（bz review），也不再挂 bz 自己的快捷动作。 */
export const DOMAIN_MENU: Record<string, DomainMenuAction[]> = Object.fromEntries(
  Object.entries(DOMAIN_MENU_RAW).map(([id, actions]) => [id, [...actions, settingsMenuAction(id)]]),
);

/** 域色（入口行 / 移动瓦片 / 抽屉盒头共用单一口径；未登记的域回落中性灰） */
export function domainColor(id: string): string {
  return DOMAIN_DOT[id] ?? '#8a8f99';
}

/**
 * 桌面右键菜单盒头 markup（B 方案，2026-09-11 用户选）——**一行**：
 * 「域色点 + 域名 ……… 计数」。与长按抽屉的两行盒头（sheetHeadHtml）同源口径，
 * 但桌面菜单是窄条，塞两行会把菜单撑高，故各自出 markup：
 *  - 右侧计数 = `riverCountText`（无计数就**留空**，不回落域副题 —— 副题偏长会把菜单顶宽）；
 *  - 域色点走内联 style（各域色不同，CSS 侧不枚举）；文本一律 esc。
 * 只有 home 传了它（其他域不传 = 不渲染盒头，见 core/item-actions 的 menuHeadHtml）。
 */
export function menuHeadHtml(d: HomeDomain, data: RiverData): string {
  const ct = riverCountText(d.id, data) ?? '';
  return '<span class="bz-item-menu-head-dot" style="background:' + domainColor(d.id) + '"></span>'
    + '<span class="bz-item-menu-head-nm">' + esc(d.name) + '</span>'
    + (ct ? '<span class="bz-item-menu-head-cnt">' + esc(ct) + '</span>' : '');
}

/**
 * 长按抽屉盒头 markup（2026-09-10 用户拍板：盒头要更详细）：
 * **上排 = 域彩色图标 + 域名（同一行）**，**下排 = 入口行右侧那行灰字**（不与图标同排、
 * 也不缩进到图标右侧 —— 整行起于盒头左边）。灰字口径与列表同源（见 riverCountText；
 * 该域没有计数文案时回落域副题 sub —— 与入口行 `riverCountText(...) ?? d.sub` 完全一致）。
 * 纯层只出 markup，ui.ts 建节点后 mountIcons 物化图标（图标一律 data-lucide 占位）。
 */
export function sheetHeadHtml(d: HomeDomain, data: RiverData): string {
  const ct = riverCountText(d.id, data) ?? d.sub;
  return '<div class="bz-home-sheet-head">'
    + '<div class="bz-home-sheet-top">'
    + '<span class="bz-home-sheet-ic" style="color:' + domainColor(d.id) + '">' + iconSpan(d.icon) + '</span>'
    + '<div class="bz-home-sheet-nm">' + esc(d.name) + '</div>'
    + '</div>'
    + '<div class="bz-home-sheet-sub">' + esc(ct) + '</div>'
    + '</div>';
}

/* ---------- 活动河类型（原 river.ts 纯类型段收编；river.ts re-export 兼容） ---------- */

/** 时间线一条痕迹（issue 305 / ADR-0132：痕迹源 = 小橘行为流，不再是 recap 文件统计）。
 *  domain = **首页域 id**（cinema/clipping/knowledge…，渲染据此取图标/色/名；行为流 source
 *  经 behavior-timeline 的映射表归一）；kind 在映射时定死（见 TimelineKind）。 */
export interface RiverEvent {
  domain: string;
  /** 排序与展示时刻（当天窗口内毫秒） */
  ts: number;
  /** 时间标签 'HH:mm' */
  timeLabel: string;
  /** 一句话正文（如「标记《X》已看」「完成『X』」） */
  text: string;
  /** 类别；缺省 = 无 kind 的旧形态，过滤回落文案前缀判类（eventKind） */
  kind?: TimelineKind | 'skipped';
}

/** 日记连击态 */
export interface RiverStreak {
  /** 从今天（未写不算断）往回连续写日记的天数 */
  diaryStreak: number;
  diaryWrittenToday: boolean;
}

/** 全部域入口实时计数（口径注释见 river.ts 各采集分支） */
export interface RiverCounts {
  diaryTotal: number;
  /** 备忘录未完成条数（2026-09-10 memo 入首页入口时补） */
  memoOpen: number;
  /** 备忘录重要未完成条数（priority==='important' && !completed；memo 彩点 hot 用，item-1789106079981） */
  memoUrgentOpen: number;
  reviewTotal: number;
  reviewOverdue: number;
  reviewDueTomorrow: number;
  cinemaWant: number;
  cinemaWatching: number;
  bookshelfReading: number;
  bookshelfFinished: number;
  clippingUnread: number;
  favoritesTotal: number;
  belongingsTotal: number;
  /** 游戏库：游戏款数（游戏目录 AppID 合法笔记数，含已下架；采集走 gameshelf rebuildItems 单源口径） */
  gameshelfTotal: number;
  /** 游戏库：总游玩分钟（「游玩分钟/playtimeMin」合计；入口行换算成小时展示） */
  gameshelfMinutes: number;
  /** 知识盒：文献盒笔记数（目录前缀 md 计数） */
  knowledgeLit: number;
  /** 知识盒：卡片盒笔记数 */
  knowledgeCards: number;
  /** 知识盒：主题盒笔记数 */
  knowledgeTopics: number;
  /** 第二大脑：存储占用字节数（secondbrain.json + secondbrain.vec；文件缺失跳过） */
  secondbrainBytes: number;
  /** 番茄钟：累计专注轮数（pomodoro.json history 明细 + 周归档 count 合计） */
  pomodoroTotal: number;
}

export const EMPTY_COUNTS: RiverCounts = {
  diaryTotal: 0,
  memoOpen: 0,
  memoUrgentOpen: 0,
  reviewTotal: 0,
  reviewOverdue: 0,
  reviewDueTomorrow: 0,
  cinemaWant: 0,
  cinemaWatching: 0,
  bookshelfReading: 0,
  bookshelfFinished: 0,
  clippingUnread: 0,
  favoritesTotal: 0,
  belongingsTotal: 0,
  gameshelfTotal: 0,
  gameshelfMinutes: 0,
  knowledgeLit: 0,
  knowledgeCards: 0,
  knowledgeTopics: 0,
  secondbrainBytes: 0,
  pomodoroTotal: 0,
};

/** 时间线摘要（recap RecapSummary + memoCreated：彩点规则的需要） */
export interface RiverSummary extends RecapSummary {
  /** 今日新增备忘录条数（recap 摘要无此字段，由时间线「新增备忘录」条目数派生） */
  memoCreated: number;
}

export const EMPTY_SUMMARY: RiverSummary = {
  diary: 0, movies: 0, books: 0, memoDone: 0, memoCreated: 0, pomodoros: 0, pomodoroMinutes: 0,
};

/** 一天的时间线（今天/昨天同构） */
export interface RiverDay {
  dateStr: string;
  events: RiverEvent[];
  summary: RiverSummary;
  /** 第一条痕迹时刻（无痕迹为 null；点评「动手早晚」比较用） */
  firstTs: number | null;
}

/** 周历一格（头行动静历，可点切天） */
export interface RiverWeekDay {
  /** 完整日期 'YYYY-MM-DD'（视图键，与 days[].dateStr 同键） */
  dateStr: string;
  /** 展示用 'MM-DD' */
  label: string;
  dayOfMonth: number;
  weekday: string;
  /** 当天有动静（时间线非空） */
  hit: boolean;
}

/** 活动河聚合结果 */
export interface RiverData {
  today: RiverDay;
  yesterday: RiverDay;
  /** 本周 7 天窗口（index 0 = 今天，往回 6 天；周历切天的数据源） */
  days: RiverDay[];
  week: RiverWeekDay[];
  streak: RiverStreak;
  counts: RiverCounts;
  /** 番茄钟正在专注（计时中或暂停中；采集层动态 import 跨域只读，失败回落 false）。
   *  纯层不做跨域 import（渲染纯层契约），专注态只能作为数据入参进彩点规则（item-1789106079981）。 */
  pomodoroFocusing: boolean;
  /**
   * 首屏壳标记（2026-11-15 首开分段渲染）：`makeRiverShell()` 造的纯算占位数据。
   * 只有日期窗口可信，counts/streak/events/summary 都还没采——渲染层据此回落域副题，
   * 不许把 0 当真数糊上去。真数据（collectRiver 结果）不带此字段，零影响。
   */
  pending?: boolean;
}

/* ---------- 时间线类别（内容过滤 / 范围 / 字号 口径；issue 287，2026-09-11 用户点名） ---------- */

/** 时间线一条痕迹的类别（设置面板「时间线内容过滤」的勾选单位）。
 *  分法只认「这条痕迹说了什么」，不认域——同一条日记痕迹永远是 produce，
 *  不会因为改了域清单而换类。issue 305 起由行为流映射时定死（见 behavior-timeline）。 */
export type TimelineKind =
  /** 产出：写出了/收进了/记下了东西（日记条目、剪藏保存、读完一本、看完一部、写完备忘、专注完） */
  | 'produce'
  /** 状态推进：改的是已有东西的状态（加入片单、读到 N%、新增待办、标记在看） */
  | 'progress'
  /** 点评 ✦：小橘挂在痕迹下面的那句话，以及你给影片打的星级（行为流 movie:rated） */
  | 'note';

/** 时间线痕迹的类别集合（三类 + 第四类「已跳过」） */
export type TimelineEventKind = TimelineKind | 'skipped';

/** 时间线过滤设置（四个键的读值快照；缺省全开产出/状态推进/点评，「已跳过」默认关）
 *  issue 305 / ADR-0132：时间线痕迹源改吃小橘行为流，「已跳过」回归（issue 288 的
 *  「行为流数据时间线吃不到」前提反转——数据源已整体替换）。 */
export interface TimelineFilter {
  produce: boolean;
  progress: boolean;
  notes: boolean;
  skipped: boolean;
}

export const DEFAULT_TIMELINE_FILTER: TimelineFilter = {
  produce: true, progress: true, notes: true, skipped: false,
};

/** 时间线时间范围（「最近 N 天」的分子；week = 周历窗口全长 7 天） */
export type TimelineRange = 'today' | '3d' | 'week';

/** 范围 → 天数（today=1 只渲染今天那一格；3d=3；week=7 与周历同窗口） */
export function timelineRangeDays(range: string | null | undefined): number {
  if (range === '3d') return 3;
  if (range === 'week') return 7;
  return 1;
}

/**
 * 旧形态（无 kind）痕迹 → 类别：按**文案前缀**判。
 * issue 305 起痕迹由行为流映射时直带 kind，本函数只剩两个用途：原型/测试里的手搓数据、
 * 以及历史存档数据的回落。判据仍取文案——同一域两种动作分属两类是常态
 * （影院「标记已看」= 产出，「加入片单」= 状态推进）。
 */
export function timelineKind(text: string): TimelineKind {
  // 状态推进：只有「还没发生成事实」的动作落这里
  if (
    text.startsWith('新增备忘录')       // 记下来了，但还没做完
    || text.includes('加入片单')        // 想看，不是看过
    || text.includes('读到 ')           // 进度，不是读完
  ) return 'progress';
  return 'produce';
}

/** 一条痕迹的类别：事件直带 kind 优先，缺省回落文案前缀判类（纯函数，node 可测）。 */
export function eventKind(e: { text: string; kind?: string }): TimelineEventKind {
  const k = e.kind as TimelineEventKind | undefined;
  return k ?? timelineKind(e.text);
}

/** 单条痕迹是否该显示（纯函数）：过滤判据单源——filterEvents 与渲染层（flowHtml）共用。 */
export function eventVisible(e: { text: string; kind?: string }, filter: TimelineFilter): boolean {
  switch (eventKind(e)) {
    case 'skipped': return filter.skipped;
    case 'note': return filter.notes;
    case 'progress': return filter.progress;
    default: return filter.produce;
  }
}

/** 按设置过滤时间线痕迹（纯函数，node 可测）。 */
export function filterEvents<T extends { text: string; kind?: string }>(events: T[], filter: TimelineFilter): T[] {
  return events.filter((e) => eventVisible(e, filter));
}

/* ---------- 日期/文案小工具 ---------- */

/** 'YYYY-MM-DD'（本地时区） */
export function dateStrOf(anchor: number): string {
  const d = new Date(anchor);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function fmtHm(t: number): string {
  const d = new Date(t);
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

/** 字节数 → 人读尺寸（入口行第二大脑「存储占用」用；1 位小数且整数不带小数点） */
function fmtSize(bytes: number): string {
  const n = Number.isFinite(bytes) && bytes > 0 ? bytes : 0;
  const trim1 = (v: number): string => String(Math.round(v * 10) / 10);
  if (n >= 1073741824) return trim1(n / 1073741824) + ' GB';
  if (n >= 1048576) return trim1(n / 1048576) + ' MB';
  if (n >= 1024) return trim1(n / 1024) + ' KB';
  return `${Math.floor(n)} B`;
}

/** 头行日期文案：'YYYY-MM-DD 周X · HH:mm'（打开时刻现取，非模块级状态） */
export function headDateText(now: number = Date.now()): string {
  const d = new Date(now);
  const wd = '日一二三四五六'[d.getDay()];
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} 周${wd} · ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

/* ---------- 规则纯函数（原型 buildNotes/buildPreviews/buildDots 一比一移植） ---------- */

/** 时间线规则点评：index = 挂靠的事件下标（-1 = 空河整条点评，UI 层渲染在时间线顶部） */
export interface RiverNote {
  index: number;
  text: string;
}

/** 时刻 → 当日内毫秒偏移（本地时区） */
function dayOffsetMs(t: number): number {
  const d = new Date(t);
  return d.getHours() * 3600000 + d.getMinutes() * 60000 + d.getSeconds() * 1000 + d.getMilliseconds();
}

/** 点评规则（node 可测）：
 *  - 首条动静 vs 昨天首条：早晚分钟差点评（昨天无痕迹则报首动时刻）；
 *  - 今晚（≥18 点）有动静、日记还空着且连击 >0 → 末条挂连击提醒 */
export function buildNotes(data: RiverData): RiverNote[] {
  const notes: RiverNote[] = [];
  const day = data.today;
  if (!day.events.length) return notes;
  if (day.firstTs !== null) {
    if (data.yesterday.firstTs !== null) {
      // 「动手早晚」比的是两天各自的**钟点**，必须归一化到日内偏移再相减：
      // firstTs 是绝对时间戳（跨天差 ~24h），直接减会在真实数据上恒得「晚了 1300+ 分钟」
      // （2026-09-10 修复；此前测试把昨天时刻也设成今天，掩盖了该缺陷）。
      const diff = Math.round((dayOffsetMs(day.firstTs) - dayOffsetMs(data.yesterday.firstTs)) / 60000);
      if (diff > 0) notes.push({ index: 0, text: `动手比昨天晚了 ${diff} 分钟，不过来了就好。` });
      else if (diff < 0) notes.push({ index: 0, text: `动手比昨天早了 ${-diff} 分钟，好开头。` });
      else notes.push({ index: 0, text: '和昨天几乎同一时间动手，节奏很稳。' });
    } else {
      notes.push({ index: 0, text: `今天第一笔动静在 ${fmtHm(day.firstTs)}。` });
    }
  }
  const last = day.events[day.events.length - 1];
  const evening = new Date(last.ts);
  evening.setHours(18, 0, 0, 0);
  if (!data.streak.diaryWrittenToday && data.streak.diaryStreak > 0 && last.ts >= evening.getTime()) {
    notes.push({ index: day.events.length - 1, text: `晚上效率回来了——但日记还空着，×${data.streak.diaryStreak} 连击在等你。` });
  }
  return notes;
}

/** 明天预告卡 */
export interface RiverPreview {
  h: string;
  b: string;
  go: string;
  goLabel: string;
}

/** 预告规则（node 可测）：复习到期/逾期 → 剪藏库存 → 日记连击，三张卡 */
export function buildPreviews(data: RiverData): RiverPreview[] {
  const c = data.counts;
  const t = data.today.summary;
  const s = data.streak;
  const out: RiverPreview[] = [];
  if (c.reviewDueTomorrow > 0) {
    out.push({ h: `复习将到期 ${c.reviewDueTomorrow} 张`, b: '按 SRS 间隔推算，明天到期。今晚顺手过一遍队列，明天正好清干净。', go: 'review', goLabel: '去复习 →' });
  } else if (c.reviewOverdue > 0) {
    out.push({ h: `还有 ${c.reviewOverdue} 张逾期卡`, b: '逾期是唯一会随时间变贵的债。约 4 分钟一张，还掉最划算。', go: 'review', goLabel: '去还卡 →' });
  } else {
    out.push({ h: t.pomodoros > 0 ? `今天已专注 ${t.pomodoros} 轮` : '番茄引擎待命', b: '排一轮 25 分钟给明天最重要的那件事。', go: 'pomodoro', goLabel: '开番茄钟 →' });
  }
  out.push(
    c.clippingUnread > 0
      ? { h: `剪藏还压 ${c.clippingUnread} 篇`, b: '挑 1 篇放进明早：通勤读一篇，保持进出平衡。', go: 'clipping', goLabel: '挑一篇放明早 →' }
      : { h: '剪藏库已清空', b: '库存干净了，明天遇到好文章放心收。', go: 'clipping', goLabel: '去剪藏本 →' }
  );
  if (!s.diaryWrittenToday && s.diaryStreak > 0) {
    out.push({ h: `日记连击 ×${s.diaryStreak} 待续`, b: '写三行也算数。今晚补上，明天它自己接着长。', go: 'diary', goLabel: '去写日记 →' });
  } else if (s.diaryWrittenToday) {
    // 连击口径（H11）：diaryStreak 已含今天（writtenToday 时从今天起算），不再 +1（恒多算一天的回归）
    out.push({ h: `今日日记已写 · 连击 ×${s.diaryStreak}`, b: '明天同一时间回来续上，连击就是这么长起来的。', go: 'diary', goLabel: '看日记本 →' });
  } else {
    out.push({ h: '给明天留一句话', b: '今晚写一篇日记，明晚它会变成日记本媒体墙上的新格子。', go: 'diary', goLabel: '去写日记 →' });
  }
  return out;
}

/** 入口行彩点状态：ok=今日有动静 / warn=进行中·待处理（日记连击、专注中、剪藏未读、影院在看、书库在读）/ hot=逾期·需立即关注（复习逾期、重要备忘未完成）/ off=无动静 */
export type RiverDot = 'ok' | 'warn' | 'hot' | 'off';

/** 彩点规则（node 可测；与原型 buildDots 一致，映射到 home 域 id：memo/memo 同源）。
 *  点亮等级语义（item-1789106079981 定案）：ok=今日有动静；warn=进行中/待处理；hot=逾期/需立即关注；
 *  同域多条件取高（off<ok<warn<hot）。 */
export function buildDots(data: RiverData): Record<string, RiverDot> {
  const day = data.today;
  const hasEvent = (d: string): boolean => day.events.some((e) => e.domain === d);
  const c = data.counts;
  return {
    diary: day.summary.diary > 0 ? 'ok' : data.streak.diaryStreak > 0 ? 'warn' : 'off',
    review: c.reviewOverdue > 0 ? 'hot' : 'off',
    memo: c.memoUrgentOpen > 0 ? 'hot' : day.summary.memoDone + day.summary.memoCreated > 0 ? 'ok' : 'off',
    pomodoro: data.pomodoroFocusing ? 'warn' : day.summary.pomodoros > 0 ? 'ok' : 'off',
    cinema: c.cinemaWatching > 0 ? 'warn' : hasEvent('cinema') ? 'ok' : 'off',
    // 书库（2026-09-11 用户要求）：**有在读 = warn**，与影院「有在看」同口径——
    // 「在读 N 本」是进行中的事，比「今天动过书库」更该亮；没在读才看今日动静。
    bookshelf: c.bookshelfReading > 0 ? 'warn' : hasEvent('bookshelf') ? 'ok' : 'off',
    clipping: c.clippingUnread > 0 ? 'warn' : 'off',
  };
}

/** 入口行彩点（river 规则只覆盖有动静语义的 6 域，其余恒 off） */
export function dotOf(dots: Record<string, RiverDot>, id: string): RiverDot {
  return dots[id] ?? 'off';
}

/** 全部域入口行计数文案（id 与 DOMAINS 一致；缺数据回落域副题） */
export function riverCountText(id: string, data: RiverData): string | null {
  // 首屏壳还没采到计数：入口行/瓦片回落域副题，菜单盒头不显计数，不许把 0 当真数糊上去
  if (data.pending) return null;
  const c = data.counts;
  switch (id) {
    case 'diary':
      return `${c.diaryTotal} 篇${data.streak.diaryWrittenToday ? ' · 今日已写' : ''}`;
    case 'memo':
      return `${c.memoOpen} 条待办`;
    case 'review':
      return c.reviewOverdue > 0 ? `${c.reviewTotal} 张 · 逾期 ${c.reviewOverdue}` : `${c.reviewTotal} 张在册`;
    case 'cinema':
      return `想看 ${c.cinemaWant} · 在看 ${c.cinemaWatching}`;
    case 'bookshelf':
      return `在读 ${c.bookshelfReading} · 读完 ${c.bookshelfFinished}`;
    // 读书（2026-12-01 用户要求「副标题和书架保持一致」）：与上面 bookshelf 同一句——
    // 两个入口指向同一个书架，只是一个管收（书库）、一个管读（bz reader），数字不该有两套口径
    case 'reader':
      return `在读 ${c.bookshelfReading} · 读完 ${c.bookshelfFinished}`;
    case 'clipping':
      return `未读 ${c.clippingUnread} 篇`;
    case 'favorites':
      return `${c.favoritesTotal} 条`;
    case 'belongings':
      return `登记 ${c.belongingsTotal} 件`;
    // 游戏库（2026-09-18 用户点名）：款数 + 总时长（分钟换算小时取整）
    case 'gameshelf':
      return `${c.gameshelfTotal} 款 · ${Math.round((c.gameshelfMinutes || 0) / 60)} 小时`;
    // 知识盒（2026-09-18 用户点名）：文献/卡片/主题三盒各自笔记总数
    case 'knowledge':
      return `文献 ${c.knowledgeLit} · 卡片 ${c.knowledgeCards} · 主题 ${c.knowledgeTopics}`;
    // 第二大脑（2026-09-18 用户点名）：存储占用（json + 向量二进制）
    case 'secondbrain':
      return fmtSize(c.secondbrainBytes);
    // 番茄钟（2026-09-18 用户点名）：专注过的番茄总数（明细 + 周归档）
    case 'pomodoro':
      return `累计 ${c.pomodoroTotal} 轮`;
    default:
      return null; // attach/encrypt/vault/smartcat/settings/wall 走域副题
  }
}

/**
 * 入口行 / 瓦片右侧那一格灰字（2026-12-01 收口，唯一口径）。
 *
 * 四个消费方：入口行渲染、移动瓦片渲染、慢数据就地补画、外部入口灰化补丁。
 * 此前每处各写一遍 `riverCountText(...) ?? d.sub`，加灰化时每一处都得跟一遍——
 * 收在这里，改一次全绿。
 *
 * `dim` = 该入口背后是外部插件且本机没装好（见 home/external-entry 的判据）：
 * 灰字换成该域自己的 `dimHint`（「未安装 · 点击安装」），别让灰行右侧还挂着副题让人猜。
 * `data` 为 null（首屏壳还没采到计数）时回落域副题，与 pending 口径一致。
 */
export function entryCaption(d: HomeDomain, data: RiverData | null, dim: boolean): string {
  if (dim && d.external) return d.external.dimHint;
  if (data) return riverCountText(d.id, data) ?? d.sub;
  return d.sub;
}


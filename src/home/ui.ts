/**
 * 内容首页（home 域）UI 行为层（issue 232 活动河全域入口版）。
 *
 * 形态（桌面/移动同一 overlay，CSS ≤768px 断点切换；与 cinema 同构）：
 *  - 桌面：头行（今日活动河 + 日期）+ 三栏 grid（全部域 | 时间线 | 明天预告）；
 *          点遮罩/ESC 关闭（无关闭钮，头行去设置/关闭范式）
 *  - 移动：头行（活动河 + 关闭钮）+ 单列（全部域单列瓦片 → 明天预告 → 时间线沉底；
 *          顺序以 styles.css 移动档 order 值为准——瓦片 order:-1 置顶，入口第一屏可达）
 *  - 入口行/瓦片：今日动静彩点（ok/warn/hot/off）+ lucide 图标 + 实时计数，点击执行域命令
 *  - 入口菜单（2026-09-10 用户拍板）：桌面右键跟手菜单 / 移动长按底部抽屉（core/item-actions
 *    统一件）——菜单内容 = `shared.DOMAIN_MENU` 里的域快捷动作；
 *    **没有快捷动作的域不挂菜单**（空菜单不如不弹）。
 *    抽屉盒头 = 域彩色图标 + 域名 + 入口行右侧那行灰字（markup 见 render.sheetHeadHtml）；
 *    动态文案按 `dynamic` 槽位改写（focus → 开始/停止专注；pause → 暂停/继续专注，
 *    读 ./state.H.pomodoroPhase → shared.pomodoroMenuAction）；`keepHome` 的即时类动作不关面板。
 *  - 入口顺序 / 显隐：**本页不做任何编辑交互**，统一由「设置 → 首页入口」弹窗打理
 *    （顺序两端各一套 + 隐藏域，存 home.json，见 ./order）；本页只按序渲染可见域。
 *  - 时间线：小橘行为流痕迹 + 规则点评（✦ 域内自算，非 AI 调用）；痕迹**新 → 旧**排
 *    （2026-09-17 用户点名；翻转在 render 层，见 ./layouts/river/render flowHtml）
 *  - 明天预告：复习/剪藏/日记三张规则卡，点击直达
 * markup 单源（ADR-0104）：面板骨架/周历/入口行/河卡/预告卡 HTML 全部出自 ./render
 * （渲染纯层，与原型壳消费同一份）；本文件只剩行为层——生命周期/事件绑定/ESC/命令直达。
 */
import type { IconName } from 'obsidian';
import { registerPanelEsc, unregisterPanelEsc } from '../core/esc-manager';
import { bindMaskDismiss } from '../core/mask-dismiss';
import { trapPanelFocus } from '../core/ui/focus-trap';
import { notice } from '../core/notice';
import { mountIcons, uiEmpty, uiBtn, uiResizable } from '../core/ui';
import { topifyZ } from '../core/dom';
import { attachItemActions, type ItemAction } from '../core/item-actions';
import { isMobileEnv } from '../core/mobile';
import { tryGetSettings, panelSizePersist } from '../core/settings-provider';
import type { BzResizablePersist } from '../core/ui/resize';
import { armHomeReturn, disarmHomeReturn, notifyActionDone } from '../core/home-return';
import { bzHomeTakesOver, revealBzHome } from '../core/bz-home-handoff';
import { H } from './state';
import { DOMAIN_MAP } from './domains';
import {
  dimmedFromCache, externalSpecOf, isExternalEntryDim, launchExternal, readExternalState,
  refreshExternalDim, resetExternalEntryCache,
} from './external-entry';
import { ensurePluginFromLatest } from '../core/reader-install';
import { markAutoUpdateChecked } from '../core/update-cache';
import {
  DOMAIN_MENU, pomodoroMenuAction,
  DEFAULT_TIMELINE_FILTER, timelineRangeDays, riverCountText, buildDots, dotOf, entryCaption,
  type TimelineFilter, type HomeDomain,
} from './shared';
import type { PomodoroPhase } from '../core/pomodoro-phase';
import { isFocusingPhase } from '../core/pomodoro-phase';
import type { RiverData } from './river';
import { loadRiverCached } from './river-cache';
import { makeRiverShell } from './river-shell';
import { loadHomeOrder, cachedHomeOrder } from './order';
import {
  motionDaySwitch, motionPanelIn, motionPanelOut, motionRendered, motionWeekPop, repaintRiverSurface,
  setHomeMotionDisabled,
} from './motion';
import {
  headDateText, panelFrameHtml, loadingEntriesHtml, loadingFlowHtml, loadingNextHtml, flowFailedHtml,
  weekHtml, entriesHtml, flowHtml, nextHtml, tilesHtml, sheetHeadHtml, menuHeadHtml, type FlowOpts,
} from './render';

/* ---------- 设置读取（issue 287：首页时间线六项） ---------- */

/**
 * 读首页时间线相关设置。**每次开面板现读**（不从模块状态缓存）——
 * 用户在设置面板里改完立刻再开首页就该生效，缓存一层就多一个不同步的机会。
 * 键缺失/类型不符一律回落默认值（旧 data.json 没有这些键，不能让首页崩）。
 */
function readHomeSettings(): { filter: TimelineFilter; flow: FlowOpts; rangeDays: number; defaultDay: string; next: boolean; disableMotion: boolean } {
  const s = tryGetSettings() as Record<string, unknown>;
  const bool = (v: unknown, def: boolean): boolean => (typeof v === 'boolean' ? v : def);
  const str = (v: unknown): string | undefined => (typeof v === 'string' && v ? v : undefined);
  const filter: TimelineFilter = {
    produce: bool(s.homeTimelineProduce, DEFAULT_TIMELINE_FILTER.produce),
    progress: bool(s.homeTimelineProgress, DEFAULT_TIMELINE_FILTER.progress),
    notes: bool(s.homeTimelineNotes, DEFAULT_TIMELINE_FILTER.notes),
    // skipped 保留在过滤器里（渲染层老数据回落），但已经没有设置项与事件源：恒按默认关
    skipped: DEFAULT_TIMELINE_FILTER.skipped,
  };
  // 范围缺省 = week（用户 2026-09-11 拍板：默认能往回翻整周）；老 data.json 无此键时同样落 week
  const range = str(s.homeTimelineRange) ?? 'week';
  // 字号档白名单（ui P3-1）：data-tl-size 进 markup 属性位，非法旧值/手改值一律回落 normal——
  // 域内「插值一律 esc」纪律下这里是唯一属性直插点，白名单在源头收口（渲染层零改）
  const TL_SIZES = ['compact', 'normal', 'loose'];
  const sizeRaw = str(s.homeTimelineSize) ?? 'normal';
  return {
    filter,
    flow: {
      filter,
      showTime: bool(s.homeTimelineTime, true),
      size: TL_SIZES.includes(sizeRaw) ? sizeRaw : 'normal',
    },
    rangeDays: timelineRangeDays(range),
    defaultDay: str(s.homeDefaultDay) ?? 'today',
    next: bool(s.homeNextCards, true),
    // 关闭动效默认关：键缺失/旧库 false → 保留现有观感；打开才停
    disableMotion: bool(s.homeDisableMotion, false),
  };
}

/**
 * 打开时默认落到哪天（issue 287「默认打开日」）。
 * lastActive = 时间线窗口内**最近一天有痕迹的**那天——避免「今天还没动，面板一片空」，
 * 直接落到昨天/前天，用户打开就有东西看。窗口内全空则仍回今天。
 * 只跑一次（首次渲染前定 H.riverView），用户在面板里点周历切天不受影响。
 */
function pickInitialView(river: RiverData, defaultDay: string, rangeDays: number): string | null {
  const today = river.today.dateStr;
  if (defaultDay !== 'lastActive') return null;
  const window = river.days.slice(0, Math.max(1, rangeDays));
  const hit = window.find((d) => d.events.length > 0);
  return hit && hit.dateStr !== today ? hit.dateStr : null;
}

/* ---------- 滚位记忆（eff P2-2；clipbook 效率#17 样板） ---------- */

/** 两滚动容器：桌面时间线列内部滚（.bz-home-flow）、移动整页滚（.bz-home-body）。
 *  触发面 = 重开（display:none 复用丢滚位）与 renderAll 全量重建（keepHome 动作落地/失败重试），
 *  移动单列时间线沉底（order:1）放大跳顶感——归零即跳过瓦片+预告两段。 */
function saveScroll(overlay: HTMLElement): void {
  const body = overlay.querySelector<HTMLElement>('.bz-home-body');
  const flow = overlay.querySelector<HTMLElement>('.bz-home-flow');
  H.scroll.body = body ? body.scrollTop : 0;
  H.scroll.flow = flow ? flow.scrollTop : 0;
}

/** 写回滚位（仅显示中；隐藏期间写回无效——display:none 的元素 scrollTop 恒 0） */
function restoreScroll(overlay: HTMLElement): void {
  if (!H.overlayVisible) return;
  const body = overlay.querySelector<HTMLElement>('.bz-home-body');
  const flow = overlay.querySelector<HTMLElement>('.bz-home-flow');
  if (body) body.scrollTop = H.scroll.body;
  if (flow) flow.scrollTop = H.scroll.flow;
}

/* ---------- 生命周期 ---------- */

/** 主面板拖拽缩放口径（ADR-0084）：下限挡住三栏 grid 塌缩，上限留视口余量；
 *  视口 92% 逐帧钳制在 core uiResizable 内，此处只给硬边界 */
const PANEL = { MIN_W: 640, MIN_H: 420, MAX_W: 1200, MAX_H: 820 };

/**
 * 默认高度，与 styles.css 里 `.bz-home-panel` 的 `height` 是**同一个数**（改一处必须同步另一处）。
 * 来由（2026-11-09 用户报「默认高度把『设置』挡住了」）：默认 580 装不下左栏全部入口——
 * 17 行约 665px，最后一行就是「设置」，被面板底边裁掉；全站滚动条隐藏（ADR-0122），
 * 用户看不出还能往下滚，只觉得那一行被遮了。680 留出余量。
 */
const PANEL_DEFAULT_H = 680;

/**
 * 首页专用尺寸记忆：在通用 panelSizePersist 之上加一条高度下限。
 * **只抬高度、不抬宽度**：宽度记忆（882 之类）本来就够用，抬宽会让面板莫名其妙变宽；
 * 高度则是旧版本（默认 580 时代）拖出来的 635 之类仍装不下全部入口，升级后照样被裁——
 * 低于默认就按默认算，用户不必为了看见「设置」再拖一次鼠标。
 * 代价（有意取舍）：手动把面板拖到 680 以下，下次打开会被抬回 680——680 以下本就装不下
 * 全部入口，允许它保持等于默认值「每次都要再滚」。
 */
function homePanelPersist(): BzResizablePersist {
  const base = panelSizePersist('homePanelWidth', 'homePanelHeight', PANEL.MIN_W, PANEL.MIN_H);
  return {
    load: () => {
      const saved = base.load?.();
      if (!saved) return null;
      return { w: saved.w, h: Math.max(saved.h, PANEL_DEFAULT_H) };
    },
    save: base.save,
  };
}

/** 面板当前 resize 句柄（显示期间非空，隐藏/卸载摘除清空） */
let panelResizeDetach: { flush: () => void; detach: () => void } | null = null;

/**
 * 挂桌面拖拽缩放（ADR-0084/0094，createOverlay 首建与 showOverlay 复用显两路都走）。
 * 三态复用同一 DOM 可能重复走到：挂前判句柄非空**直接跳过**（旧句柄的监听还活着，
 * 先 detach 再挂反而白拆一遍还丢掉未落盘的防抖尾值）；移动端不挂（CSS 撑满视口）。
 * 不变式：句柄非空 ⟺ 面板显示中（closeOverlay/unloadHome 双路摘除保证）
 */
function mountPanelResize(overlay: HTMLElement): void {
  if (isMobileEnv() || panelResizeDetach) return;
  const panel = overlay.querySelector<HTMLElement>('.bz-home-panel');
  if (!panel) return;
  panelResizeDetach = uiResizable(panel, {
    minW: PANEL.MIN_W, minH: PANEL.MIN_H,
    maxW: PANEL.MAX_W, maxH: PANEL.MAX_H,
    persist: homePanelPersist(),
  });
}

/** 摘拖拽缩放（closeOverlay 隐藏与 unloadHome 卸载共用；persist 未落盘尾值由 detach 补存） */
export function unmountPanelResize(): void {
  if (!panelResizeDetach) return;
  panelResizeDetach.detach();
  panelResizeDetach = null;
}

export function createOverlay(app: any): void {
  const homeSettings = readHomeSettings();
  setHomeMotionDisabled(homeSettings.disableMotion); // 首开前先落总闸，renderAll 里的编排才认
  const overlay = document.createElement('div');
  overlay.className = 'bz-panel-overlay bz-home-overlay';
  overlay.innerHTML = panelFrameHtml();
  document.body.appendChild(overlay);
  topifyZ(overlay); // ADR-0067：显示即发号（cinema 等后开面板可压过首页）
  H.currentOverlay = overlay;
  H.overlayVisible = true;
  mountIcons(overlay); // 头行关闭钮等静态占位（renderAll 只挂数据区图标）
  bindEvents(overlay, app);
  // 首开同步铺壳（2026-11-15）：纯算 7 天日期 + 空计数，零 IO、零 await。
  // 左右入口 / 明天预告 / 周历 / 移动瓦片当场可见，只有中间时间线等后台那一轮全量采集。
  // 顺序优先用预热缓存（一次 readFile，启动时就该有了）：否则壳按默认顺序铺，真顺序回来
  // 一比对就整屏重排——设过自定义顺序 / 隐藏过域的人每次首开都要闪这一下。
  const knownOrder = cachedHomeOrder(app);
  if (knownOrder) H.order = knownOrder;
  H.riverShell = makeRiverShell();
  renderAll();
  motionPanelIn(overlay, false); // 动效层：面板壳入场（渲染编排由 renderAll 内的 motionRendered 管）
  // 评审便利：#replay 重播首屏编排（motion.ts 的 hashchange 钩子消费；插件内无害）
  (window as unknown as Record<string, unknown>).__bzHomeReplay = () => {
    motionPanelIn(overlay, false);
    motionRendered(overlay, true);
  };
  // 打开即入焦 + Tab 圈闭（呈报#13 F3+H3 全域范式，core trapPanelFocus 单源）
  trapPanelFocus(overlay);
  mountPanelResize(overlay); // 桌面拖拽缩放 + 尺寸记忆（ADR-0084/0094）
  // 外部插件入口（记账本）装没装：异步核对后补丁灰化，不阻塞首帧
  void refreshExternalDim(app, overlay);
  scheduleRefresh();
}

/**
 * 番茄钟实时界面相位（idle / focusing / paused / break）——入口菜单唯一那条番茄钟项的文案与
 * 命令由它决定（彩点数据流也在这里校准）。跨域**只读**，动态 import 遵守 ADR-0002
 * （home 不静态依赖 pomodoro 域）。先 ensurePomodoro 再读相位：插件 onload 已初始化，
 * 这里是幂等的兜底（原型壳／竞态下也拿得到真实相位）；失败按未开始处理。
 */
async function readPomodoroPhase(app: any): Promise<PomodoroPhase> {
  try {
    const m = await import('../pomodoro');
    await m.ensurePomodoro(app);
    return m.menuPhase();
  } catch {
    return 'idle';
  }
}

/** 刷新代次（arch A3）：并发刷新（showOverlay 与 keepHome 落地同时发）时晚完成者不得
 *  用旧数据覆盖新数据——发号在采集前、校验在写回前，非最新代次直接作废 */
let refreshSeq = 0;

/* ---------- 开发期耗时探针（issue：首页每次重开卡一小会儿） ----------
 * __BZ_DEV__ 是编译期旗标，只有 BZ_VAULT_DIR 指向测试库的开发构建为 true；
 * production 恒 false，整段被 esbuild 消掉，发布版零残留。测试环境未注入该全局，
 * typeof 守卫保证不报 ReferenceError。 */
function devNow(): number {
  return typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now();
}
function devPerf(label: string, ms: number): void {
  if (typeof __BZ_DEV__ !== 'undefined' && __BZ_DEV__) {
    console.debug(`[home:perf] ${label} ${ms.toFixed(1)}ms`);
  }
}

/** 让位首帧（issue 383）：rAF 后再落一拍，等面板画出来再做采集/排版，
 *  否则缓存命中时整条链在微任务里一口气跑到 renderAll，反而堵住「打开」那一帧。 */
function afterPaint(): Promise<void> {
  return new Promise((resolve) => {
    if (typeof requestAnimationFrame !== 'function' || document.hidden) {
      setTimeout(resolve, 0);
      return;
    }
    requestAnimationFrame(() => setTimeout(resolve, 0));
  });
}

/** 排一轮刷新：默认吃会话缓存；force = 手动刷新 / 动作落地 / 重试，恒回源。 */
function scheduleRefresh(force = false): void {
  void afterPaint().then(() => refreshRiverAndRender({ force }));
}

/** 重新采集活动河数据 + 读入口顺序/番茄钟相位（并发取回，避免多趟闪）。
 *  数据层命中缓存时 river 与 H.river 是同一份对象引用 —— 五区内容没变，直接收手不重排，
 *  既不重扫全库也不整屏重建（用户报的「每次打开卡一小会儿」就是这两件事）。 */
async function refreshRiverAndRender(opts: { force?: boolean } = {}): Promise<void> {
  if (!H.currentOverlay || !H.appRef) return;
  const overlay = H.currentOverlay;
  const seq = ++refreshSeq;
  const t0 = devNow();
  const prevRiver = H.river;
  const prevPhase = H.pomodoroPhase;
  const prevOrderJson = JSON.stringify(H.order);
  const [river, order, phase] = await Promise.all([
    loadRiverCached(H.appRef, { force: opts.force }).catch(() => null),
    loadHomeOrder(H.appRef),
    readPomodoroPhase(H.appRef),
  ]);
  devPerf(opts.force ? 'collect(force)' : 'collect', devNow() - t0);
  // 存活守卫（arch A3）：await 期间面板被卸载（unloadHome → remove + resetHomeState 全字段
  // 归零）或重建（currentOverlay 换新）→ 本次采集作废，不得把脏数据写回已清零的 H
  //（否则同会话禁用→重启用首页会闪现上一会话旧渲染，跨天时头行日期与时间线列错位）
  if (H.currentOverlay !== overlay) return;
  // 代次守卫（arch A3）：晚完成的旧一轮不得覆盖新一轮数据
  if (seq !== refreshSeq) return;
  // 番茄相位并入数据流（item-1789106079981：彩点 warn 条件）——collectRiver 只读裸相位，
  // 这里以 ensure 兜底后的实时值为准写回。彩点口径 = **专注进行中（计时或暂停）**，
  // 休息阶段不算；布尔口径与 pomodoro/ui.isFocusing 同出 core.isFocusingPhase 单源。
  const focusing = isFocusingPhase(phase);
  if (river) river.pomodoroFocusing = focusing;
  // 采集失败标记（H12）：聚合层异常被 catch(() => null) 吞成 null 时置位——渲染出「失败 + 重试」
  // 空态而非永挂加载骨架；成功采集即清位。
  // issue 290：失败只兜「从没有过数据」——H.river 不再随失败回 null，常驻 DOM 里已有的
  // 好渲染不被一次刷新失败换成失败空态（重试路径 renderAll 读的也是旧数据，语义不变）。
  H.riverFailed = river === null;
  if (!river) H.riverShell = null; // 采集失败：既有失败态接管，壳不留
  if (river) H.river = river;
  if (!river && H.river) return;
  if (order) H.order = order;
  H.pomodoroPhase = phase;
  // 「默认打开日」只在数据刚到、用户还没点过周历时定一次（H.riverView 为 null = 没点过）
  if (river && !H.riverView) {
    const { defaultDay, rangeDays } = readHomeSettings();
    H.riverView = pickInitialView(river, defaultDay, rangeDays);
  }
  // 首开壳 → 真数据：走局部补画，不整屏重建。引用判据在此天然不成立（壳与真数据是两份对象），
  // 所以显式认「阶段」，别让 unchanged 把慢数据吞掉，也别让 renderAll 把左右重放一遍。
  const shell = H.riverShell;
  const fromShell = !!river && !!shell;
  if (fromShell) H.riverShell = null;
  // 壳是同步铺的，入口顺序却来自异步 loadHomeOrder：真顺序与壳不同就得整屏重排一次
  const shellOrderChanged = fromShell && H.shellOrderJson !== null
    && H.shellOrderJson !== JSON.stringify(H.order);
  H.shellOrderJson = null;
  // 壳铺好到采集回来之间跨过了零点（发版 review）：壳的周历 --today 与头行日期都还停在
  // 前一天，局部补画只切 --hit/--sel，写着「今天」的那一格会错位。这种一晚上一回的边角
  // 直接整屏重建，比在补画里重算整个周历便宜。
  const crossedMidnight = !!shell && !!river && shell.today.dateStr !== river.today.dateStr;
  // 缓存命中（同一份 RiverData）+ 相位/顺序都没变 + 上次已渲染过真数据 ⇒ 五区内容原样，
  // 不重建 DOM、不重放编排、不动焦点与滚位。首次开（prevRiver 为 null，壳待补）不在此列。
  const unchanged =
    !fromShell && !!river && !!prevRiver && river === prevRiver && !H.riverFailed &&
    phase === prevPhase && JSON.stringify(H.order) === prevOrderJson;
  if (unchanged) {
    devPerf('cache-hit 跳过重建', devNow() - t0);
    return;
  }
  const slow = fromShell && !shellOrderChanged && !crossedMidnight;
  const tRender = devNow();
  if (slow) renderSlowData();
  else renderAll();
  devPerf(slow ? 'renderSlowData' : 'renderAll', devNow() - tRender);
}

/**
 * 关闭（issue 290）= 隐藏保留 DOM：面板壳、上次渲染、采集数据、入口顺序、查看日全部原地保留，
 * 重开（openHome → showOverlay）秒显旧内容再动态刷新，不重建不闪骨架。
 * 真销毁只有一条路：unloadHome（插件卸载，remove + resetHomeState）。
 * 滚位（eff P2-2）：display:none 期间 Chromium 丢布局 → scrollTop 归零，隐藏前先存。
 */
export function closeOverlay(): void {
  if (!H.currentOverlay || !H.overlayVisible) return;
  // 用户自己关首页 = 结束这次「从首页进入」的会话，别再等某个功能关闭后拉回首页
  disarmHomeReturn();
  const overlay = H.currentOverlay;
  saveScroll(overlay);
  unmountPanelResize(); // 隐藏即摘缩放句柄（常驻 DOM 面板，重开 showOverlay 再挂）
  H.overlayVisible = false;
  // 动效层：先演退场再收 display（重开竞态由 motionPanelOut 的 done 判 H.overlayVisible 兜住）
  motionPanelOut(overlay, () => {
    if (!H.overlayVisible && H.currentOverlay === overlay) overlay.style.display = 'none';
  });
}

/** 重开复用（issue 290）：恢复显示 + 重新发号（谁后显示谁在上）+ 立即动态刷新数据；滚位写回 */
export function showOverlay(): void {
  const overlay = H.currentOverlay;
  if (!overlay || H.overlayVisible) return;
  overlay.style.display = '';
  setHomeMotionDisabled(readHomeSettings().disableMotion); // 重开现读：设置里改完关掉再开即生效
  topifyZ(overlay);
  H.overlayVisible = true;
  restoreScroll(overlay);
  motionPanelIn(overlay, true);
  mountPanelResize(overlay); // 复用显重挂（closeOverlay 隐藏时已摘，此处句柄恒空，幂等由 mount 自守）
  // 隐藏期间可能在设置 / 引导里装上了记账本：重开时重新核对一次灰化
  if (H.appRef) void refreshExternalDim(H.appRef, overlay);
  scheduleRefresh(); // 重开：数据没变就只显不重排，变了才回源（域事件 / 跨天 / 5 分钟兜底）
  // 隐藏期间慢数据到达时量不到尺寸（display:none 下 0×0），河面 SVG 没画成；显示后补一次。
  // 幂等：已经画过的（.has-river）不再动；数据没变的快路重开正是靠这一步补回来。
  requestAnimationFrame(() => repaintRiverSurface(overlay));
}

/**
 * 确保首页可见（不 toggle）：从功能关闭后返回首页专用（core/home-return 回调）。
 * 与 openHome 的差异只有一处——**已显示时不动**：openHome 是 toggle，回首页若撞上
 * 用户刚亲手打开的首页，会把首页又关掉。隐藏的恢复显示、从未建的新建。
 */
export function ensureHomeVisible(app: any): void {
  // 接管后「首页」就是 bz home：回首页/引导收尾都该落到它，不能再打开 bz 自己的 overlay
  if (bzHomeTakesOver(app) && revealBzHome(app)) return;
  if (H.currentOverlay) {
    if (!H.overlayVisible) showOverlay();
    else topifyZ(H.currentOverlay); // 已可见也抬到顶，防被残留浮层压住
    return;
  }
  if (!H.appRef) H.appRef = app;
  registerEscapeHandler();
  createOverlay(app);
}

/* ---------- 事件 ---------- */

function bindEvents(overlay: HTMLElement, app: any): void {
  // 键盘可达性：role=button 元素响应 Enter/Space（button 换 div 后的补偿）
  overlay.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const t = e.target as HTMLElement;
    const el = t.closest('[role="button"]') as HTMLElement | null;
    if (el) {
      e.preventDefault();
      el.click();
    }
  });
  // 点遮罩关闭：手势配对判据（core/mask-dismiss）——跨元素松手（弹窗内选字划出）不算点击
  bindMaskDismiss(overlay, closeOverlay);
  overlay.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    if (t.closest('[data-home-close]')) {
      closeOverlay();
      return;
    }
    const go = t.closest('[data-home-go]') as HTMLElement | null;
    if (go) {
      const id = go.dataset.homeGo || '';
      if (id && DOMAIN_MAP.has(id)) openDomain(id, app);
      return;
    }
    // 周历切天：切换选中格并只重渲时间线（数据已在采集窗口内）。
    // aria-pressed 同步（ui P3-3）：选中态只存在于视觉 class 的话，读屏听不出「当前在看哪天」
    const wk = t.closest('[data-home-weekday]') as HTMLElement | null;
    // 首屏壳阶段也允许切天：只记选中态，中间列继续挂「正在汇入…」，慢数据到位后
    // renderSlowData 会按 H.riverView 补画那一天。否则首开那几百毫秒里周历点了没反应。
    if (wk && (H.river || H.riverShell)) {
      H.riverView = wk.dataset.homeWeekday || null;
      const overlay2 = H.currentOverlay;
      if (overlay2) {
        let selEl: HTMLElement | null = null;
        overlay2.querySelectorAll('[data-home-weekday]').forEach((b) => {
          const sel = (b as HTMLElement).dataset.homeWeekday === H.riverView;
          b.classList.toggle('bz-home-wk--sel', sel);
          b.setAttribute('aria-pressed', sel ? 'true' : 'false');
          if (sel) selEl = b as HTMLElement;
        });
        if (selEl) motionWeekPop(selEl); // 选中彩条弹跳（动效层）
        const flow = overlay2.querySelector('[data-home-flow]') as HTMLElement | null;
        if (flow && H.river) {
          // 切天编排（动效层）：旧河 blur 退场 → 重写（markup 单源不动）→ 新河接力揭出
          motionDaySwitch(flow, () => {
            flow.innerHTML = flowHtml(H.river!, H.riverView ?? '', readHomeSettings().flow);
            mountIcons(flow);
          });
        }
      }
    }
  });
}

/** 首页「关闭后回到首页」开关（2026-11-10 用户拍板，设置 → 首页 → 行为）：默认关 */
function returnToHomeEnabled(): boolean {
  return (tryGetSettings() as Record<string, unknown>)?.homeReturnAfterClose === true;
}

/** 进入功能前：开关开着就上膛——功能关闭后由 core/home-return 把首页拉回来。
 *  只覆盖「从首页进入」的入口，直接开功能不经过这里（也就不会回首页）。 */
function armReturnIfEnabled(app: any): void {
  if (returnToHomeEnabled()) armHomeReturn(() => ensureHomeVisible(app));
}

function openDomain(id: string, app: any): void {
  const d = DOMAIN_MAP.get(id);
  if (!d) return;
  // 外部插件入口（2026-12-01）：不走 bz 命令表——没装直接装，装了直接开对方面板
  if (d.external) {
    // 读盘是异步的：失败在这里兜成人话，别留一条未处理的 rejection
    void openExternalEntry(app, d).catch((e) => {
      notice(`打开「${d.name}」失败：${String((e as Error)?.message || e)}`, 'error');
    });
    return;
  }
  closeOverlay(); // 先关（顺带 disarm 上一次会话），再按开关重新上膛
  armReturnIfEnabled(app);
  runCommand(d.commandId, app, `「${d.name}」暂时不可用`);
}

/** 安装动效的三句固定文案（阶段文案只 externalStage 一份真值，这两句写死） */
const STAGE_PREPARE = '准备安装…';
const CAPTION_DONE = '已安装';
const CAPTION_FAIL = '安装失败 · 点击重试';

/** 正在安装的入口 id：连点 / 桌面行与移动瓦片同时点，只跑一趟 */
const externalInstalling = new Set<string>();
/** 安装中每一行该显示的那句阶段文案（重铺后要原样还回去，不能退回「准备安装…」） */
const externalStage = new Map<string, string>();

/**
 * 装的过程中时间线数据回来会整屏重铺一次（innerHTML 换掉），动效类与阶段文案随旧节点一起没了。
 * 重铺之后立刻按在装的 id 再打一遍，别让用户看到行在半路闪回「未安装 · 点击安装」。
 */
function reapplyExternalMarks(): void {
  for (const id of externalInstalling) markExternalNodes(id, 'installing', externalStage.get(id) || STAGE_PREPARE);
}


/** 安装器给的是长句，入口行右侧只放得下一小段 */
function installStageText(raw: string): string {
  if (raw.includes('下载')) return '下载中…';
  if (raw.includes('写入') || raw.includes('核对')) return '正在安装…';
  if (raw.includes('启用')) return '正在启用…';
  if (raw.includes('检查最新版')) return '检查最新版…';
  return raw;
}

/** 把安装动效打到该入口的所有节点上（桌面行 + 移动瓦片可能同时在 DOM 里） */
function markExternalNodes(id: string, phase: 'installing' | 'done' | 'fail', caption?: string): void {
  const overlay = H.currentOverlay;
  if (!overlay) return;
  for (const node of overlay.findAll(`[data-home-go="${id}"]`)) {
    node.classList.toggle('bz-home-entry--installing', phase === 'installing');
    node.classList.toggle('bz-home-entry--done', phase === 'done');
    node.classList.toggle('bz-home-entry--fail', phase === 'fail');
    node.setAttribute('aria-busy', phase === 'installing' ? 'true' : 'false');
    const cap = node.querySelector<HTMLElement>('.bz-home-ect');
    if (!cap) continue;
    if (phase === 'done') cap.textContent = CAPTION_DONE;
    else if (phase === 'fail') cap.textContent = CAPTION_FAIL;
    else if (caption) cap.textContent = caption;
  }
}

/**
 * 外部插件入口（首页「读书」「复习」「记账本」）的分流：
 *  - 没装好 → **不再弹说明小窗**（2026-12-03 用户拍板），点击就装；
 *    安装通道与设置面板「插件」组同源（core/reader-install.ensurePluginFromLatest），
 *    入口行 / 瓦片就地演「转圈 → 下载中 → 已安装」；
 *  - 装了 → 关首页，直接开对方主面板（装了但禁用着由 launchExternal 先启用）。
 */
async function openExternalEntry(app: any, d: HomeDomain): Promise<void> {
  const state = await readExternalState(app, d.id, { fresh: true });
  if (!isExternalEntryDim(state)) {
    closeOverlay();
    await launchExternal(app, d.id, { state, commandId: d.commandId });
    return;
  }
  const spec = externalSpecOf(d.id);
  if (!spec) {
    notice(`「${d.name}」还没有登记安装信息`, 'warning');
    return;
  }
  if (externalInstalling.has(d.id)) return;
  externalInstalling.add(d.id);
  externalStage.set(d.id, STAGE_PREPARE);
  markExternalNodes(d.id, 'installing', STAGE_PREPARE);
  try {
    await ensurePluginFromLatest(app, spec, {
      onStage: (text) => {
        const label = installStageText(text);
        externalStage.set(d.id, label);
        markExternalNodes(d.id, 'installing', label);
      },
    });
    // 手动装的也算一次成功检查：刷新 24 小时时间戳，下次启动不用马上重查
    markAutoUpdateChecked();
    resetExternalEntryCache();
    markExternalNodes(d.id, 'done');
    // 让「已安装」这一拍演完再关首页；不拖住安装结果
    await new Promise<void>((resolve) => window.setTimeout(resolve, 460));
    closeOverlay();
    await launchExternal(app, d.id, { commandId: d.commandId });
  } catch (e) {
    resetExternalEntryCache();
    markExternalNodes(d.id, 'fail');
    notice(`「${d.name}」安装失败：${String((e as Error)?.message || e)}`, 'error');
  } finally {
    externalInstalling.delete(d.id);
    externalStage.delete(d.id);
  }
}


/** 直达命令（菜单快捷动作/入口打开共用）：FakeApp 等无 commands 环境降级为通知，不崩。
 *  异步失败不再静默（func P3-2）：命令 Promise reject 时原样 void 丢弃 = 用户面对
 *  「点了没反应」，挂 catch 出人话提示（同步异常走同一文案）。
 *  命令落地后向返回总线报一次「动作完成」（发版 review #2）：只复制文本、发通知的动作
 *  压根不开窗口，不报这一句就永远等不到「关闭」，首页回不来；真开了窗口的动作由
 *  notifyActionDone 看一眼 DOM 后自行忽略，不会提前把首页拉回来。 */
function runCommand(commandId: string, app: any, failText = '该功能暂时不可用'): void {
  let ret: unknown;
  try {
    ret = app.commands.executeCommandById(commandId) as unknown;
  } catch {
    notice(failText, 'warning');
    notifyActionDone();
    return;
  }
  if (ret && typeof (ret as Promise<unknown>).then === 'function') {
    void (ret as Promise<unknown>).then(notifyActionDone, () => {
      notice(failText, 'warning');
      notifyActionDone();
    });
  } else {
    notifyActionDone();
  }
}

/**
 * 直达命令 + 跑完刷新首页数据（`keepHome` 动作专用）。
 * executeCommandById 返回 Promise（命令可能是异步：先弹确认框再写盘）——等它落地再刷新，
 * 否则会在用户还没确认时就刷新（看不到计数变化），或在写入前读到旧值。
 * 无 commands / 非 Promise 环境（原型壳）就地跳过刷新，不崩。
 * 慢动作即时反馈 + 防重入（eff P3-2）：立即同步/重建索引类网络/全库 IO 落地前面板纹丝不动，
 * 点击瞬间出 busyText 轻提示（文案单源在 DOMAIN_MENU 声明，home 不硬编码域语义）；
 * 在途命令重复点击不再重复发（会话级在途表，落地即清）。
 */
const activeCommands = new Set<string>();

function runCommandAndRefresh(commandId: string, app: any, busyText?: string): void {
  if (activeCommands.has(commandId)) return; // 在途：静默忽略重复点击（反馈已在首击的提示上）
  let ret: unknown;
  try {
    ret = app.commands.executeCommandById(commandId);
  } catch {
    notice('该功能暂时不可用', 'warning');
    return;
  }
  if (busyText) notice(busyText, 'info');
  if (ret && typeof (ret as Promise<unknown>).then === 'function') {
    activeCommands.add(commandId);
    void (ret as Promise<unknown>).then(
      () => {
        activeCommands.delete(commandId);
        return refreshRiverAndRender({ force: true });
      },
      () => {
        // 失败分支（func P3-2 同刀）：不再静默刷新（用户视角「点了像没点」）
        activeCommands.delete(commandId);
        notice('动作没有执行成功', 'warning');
        return refreshRiverAndRender({ force: true });
      },
    );
  } else {
    void refreshRiverAndRender({ force: true });
  }
}

/* ---------- 入口行交互：域快捷菜单 ---------- */

/** 容器内的入口元素（桌面容器只有入口行、移动容器只有瓦片） */
function rowEls(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>('.bz-home-erow, .bz-home-m-tile'));
}

/**
 * 挂统一操作浮层（core/item-actions：桌面右键菜单、移动长按抽屉）。
 * **DOMAIN_MENU 没有条目的域直接不挂** —— 右键/长按不弹任何东西。
 * 抽屉盒头 = 域彩色图标 + 域名 + 入口行那行灰字（markup 出自 render.sheetHeadHtml）；
 * `dynamic: 'phase'` 的项（番茄钟）按实时相位**整条替换**（文案/命令/图标）——
 * 四相位互斥、一次只出一条，不会出现「停止专注 + 继续专注」并列。
 * `keepHome` 的动作**不关首页**（即时类，如锁定保险库/暂停专注）：关面板再执行会让用户
 * 看不到结果、下次还得重开；执行完刷新面板数据（未读计数/彩点即时归位）。
 * 其余动作（开别域面板、需要确认框的批量改写）先关首页再执行——避免两层面板叠着。
 * `settingsDeep` 项（shared 层统一追加的「设置」直达，issues 388）：同「开别域面板」先关
 * 首页，再动态 import 设置面板定位到该域设置页（函数级依赖，同 memo/gameshelf 惯例）。
 */
function attachRowMenu(el: HTMLElement, app: any, river: RiverData): void {
  const d = DOMAIN_MAP.get(el.dataset.homeGo || '');
  if (!d) return;
  const menu = DOMAIN_MENU[d.id];
  if (!menu || !menu.length) return;
  const actions: ItemAction[] = menu.map((a) => {
    // 相位敏感项：静态声明只是 idle 兜底，这里按实时相位整体换掉（见 shared.pomodoroMenuAction）
    const spec = a.dynamic === 'phase' ? { ...a, ...pomodoroMenuAction(H.pomodoroPhase) } : a;
    const deep = spec.settingsDeep;
    return {
      icon: spec.icon as IconName,
      label: spec.label,
      kind: spec.kind === 'danger' ? 'danger' : 'normal',
      onClick: () => {
        if (deep) {
          // 设置直达：关首页再开设置面板（定位该域设置页），避免两层面板叠着
          closeOverlay();
          armReturnIfEnabled(app);
          void import('../settings-panel').then((m) => m.openSettingsPanel(app, deep));
          return;
        }
        if (spec.keepHome) {
          // 即时类：面板留着，动作跑完刷新一次数据（计数/彩点当场归位）；
          // busyText 槽位 = 慢动作（同步/重建索引）点击瞬间的即时反馈（eff P3-2）
          runCommandAndRefresh(spec.commandId, app, spec.busyText);
          return;
        }
        closeOverlay();
        armReturnIfEnabled(app);
        runCommand(spec.commandId, app);
      },
    };
  });
  const head = document.createElement('div');
  head.innerHTML = sheetHeadHtml(d, river);
  mountIcons(head); // data-lucide 占位 → 真 SVG（抽屉盒头消费它）
  // bz-home-menu = home 浮层皮肤类：两端都传（桌面菜单 + 移动抽屉），字号口径见 styles.css
  attachItemActions(el, actions, {
    sheetHead: head,
    // 桌面菜单另给一行版盒头（B 方案 2026-09-11）：跨 21 个域，右键后要知道自己点的是哪个域
    menuHeadHtml: menuHeadHtml(d, river),
    menuClass: 'bz-home-menu',
    sheetClass: 'bz-home-menu',
  });
}

/** 渲染后重挂入口菜单；render 是 innerHTML 重建，元素全新不会重复绑定。
 *  前端门控（eff P3-1）：只挂当前布局可见端的容器——桌面 tiles 整块 display:none、
 *  移动 entries 同，隐藏容器里的行永不可达，照挂菜单+预构建盒头等于白花一半开销。
 *  判据用面板容器宽度（对齐 CSS @container/@media 的 768 断点，桌面窄窗口同切移动布局；
 *  不用 Platform.isMobile——它判平台不判宽度）。宽度 0（未布局/测试环境）保守全挂，
 *  行为与旧版一致。 */
function mountRowInteractions(overlay: HTMLElement, app: any, river: RiverData): void {
  const panel = overlay.querySelector<HTMLElement>('.bz-home-panel');
  const w = panel?.clientWidth ?? 0;
  const narrow = w > 0 && w <= 768;
  if (w === 0 || !narrow) {
    const entries = overlay.querySelector<HTMLElement>('[data-home-entries]');
    if (entries) for (const el of rowEls(entries)) attachRowMenu(el, app, river);
  }
  if (w === 0 || narrow) {
    const tiles = overlay.querySelector<HTMLElement>('[data-home-tiles]');
    if (tiles) for (const el of rowEls(tiles)) attachRowMenu(el, app, river);
  }
}

/* ---------- 渲染（胶水：把单源 markup 灌进骨架数据区） ---------- */

/** 焦点定位键（ui P3-4）：renderAll 全量重建会丢焦点——重建前从 activeElement 提取
 *  委托定位键（入口行/瓦片/预告卡的 data-home-go、周历格的 data-home-weekday），
 *  重建后对等价新元素回焦；找不到（域被隐藏等）即放弃，不抢焦点。 */
function focusKeyOf(el: Element | null): { attr: string; value: string } | null {
  if (!el) return null;
  const go = el.closest('[data-home-go]') as HTMLElement | null;
  if (go) return { attr: 'data-home-go', value: go.dataset.homeGo || '' };
  const wk = el.closest('[data-home-weekday]') as HTMLElement | null;
  if (wk) return { attr: 'data-home-weekday', value: wk.dataset.homeWeekday || '' };
  return null;
}

function renderAll(): void {
  const overlay = H.currentOverlay;
  if (!overlay) return;
  // 骨架完整性守卫：卸载 / 重建瞬间晚到的异步刷新不再往半截 DOM 上写（数据区没建好就放弃本轮）
  if (!overlay.querySelector('[data-home-flow]')) return;
  const date = overlay.querySelector('[data-home-date]');
  if (date) date.textContent = headDateText();

  // 全量重建前的双记忆（eff P2-2 / ui P3-4）：滚位 + 焦点——keepHome 动作落地刷新
  // 与失败重试不再把浏览位置/键盘焦点打回面板顶部
  const preGrid = overlay.querySelector('.bz-home-grid');
  saveScroll(overlay);
  const active = document.activeElement as HTMLElement | null;
  const fk = active && overlay.contains(active) ? focusKeyOf(active) : null;

  if (!H.river) {
    // 数据未到：首开铺壳 / 采集失败出空态 / 兜底骨架；三态都按设置收敛第三栏
    const cfg = readHomeSettings();
    preGrid?.classList.toggle('bz-home-grid--no-next', !cfg.next);
    const entries = overlay.querySelector('[data-home-entries]') as HTMLElement;
    const flow = overlay.querySelector('[data-home-flow]') as HTMLElement;
    const next = overlay.querySelector('[data-home-next]') as HTMLElement;
    const tiles = overlay.querySelector('[data-home-tiles]') as HTMLElement;
    const week = overlay.querySelector('[data-home-week]') as HTMLElement;
    if (H.riverFailed) {
      // 采集失败（H12）：收掉壳，沿用既有「失败 + 重试」空态，不永挂骨架/汇入文案
      H.riverShell = null;
      H.shellOrderJson = null;
      const empty = uiEmpty({
        icon: 'alert-circle',
        title: '首页数据采集失败',
        desc: '活动河数据暂时读不出来',
      });
      const retry = uiBtn({ label: '重试', onClick: () => {
        H.riverFailed = false;
        renderAll();
        void refreshRiverAndRender({ force: true });
      } });
      const row = document.createElement('div');
      row.className = 'bz-btn-row bz-btn-row--center';
      row.appendChild(retry);
      empty.appendChild(row);
      entries.innerHTML = '';
      entries.appendChild(empty);
      mountIcons(entries);
      // 失败三态（func P3-1）：flow 列同步出失败位（行级文案，避免「正在汇入…」假加载）
      flow.innerHTML = flowFailedHtml();
      next.innerHTML = '';
      tiles.innerHTML = '';
      week.innerHTML = '';
      return;
    }
    if (H.riverShell) {
      // 首开壳：左右 / 周历 / 瓦片当场出结构，中间时间线留「正在汇入…」等慢数据。
      // 计数尚未采到，entriesHtml/tilesHtml 靠 pending 回落域副题，不显示假 0。
      const shell = H.riverShell;
      H.shellOrderJson = JSON.stringify(H.order);
      week.innerHTML = weekHtml(shell.week.slice(0, cfg.rangeDays), shell.today.dateStr, shell.today.dateStr);
      entries.innerHTML = entriesHtml(shell, H.order.desk, H.order.hiddenDesk, dimmedFromCache());
      flow.innerHTML = loadingFlowHtml();
      next.innerHTML = cfg.next ? loadingNextHtml() : '';
      next.style.display = cfg.next ? '' : 'none';
      tiles.innerHTML = tilesHtml(shell, H.order.mob, H.order.hiddenMob, dimmedFromCache());
      mountIcons(week);
      mountIcons(entries);
      mountIcons(next);
      mountIcons(tiles);
      reapplyExternalMarks();
      // 菜单不在这里挂（发版 review）：壳的计数是空快照，绑进去的盒头会一直停在空值上
      // （慢数据只改文字，不重挂绑定件）。等真数据到位那次 renderSlowData 再一次性挂，
      // 代价只是首开那几百毫秒里右键没有菜单。
      motionRendered(overlay, true); // 首屏编排：周历翻落 / 入口涟漪（时间线未到，河道段自跳）
      return;
    }
    // 无壳、无数据、未失败（手工构造状态 / 卸载间隙）：保留旧骨架兜底
    entries.innerHTML = loadingEntriesHtml();
    flow.innerHTML = loadingFlowHtml();
    next.innerHTML = '';
    tiles.innerHTML = '';
    week.innerHTML = '';
    return;
  }
  const river = H.river;
  const cfg = readHomeSettings();
  // 时间范围：只放窗口内的天可选（week 档 = 采集窗口全长 7 天，越界自然回落今天）
  const windowDays = river.days.slice(0, cfg.rangeDays);
  const view = H.riverView && windowDays.some((d) => d.dateStr === H.riverView) ? H.riverView : null;
  H.riverView = view;
  const today = river.today.dateStr;
  const week = overlay.querySelector('[data-home-week]') as HTMLElement;
  const entries = overlay.querySelector('[data-home-entries]') as HTMLElement;
  const flow = overlay.querySelector('[data-home-flow]') as HTMLElement;
  // 动效层 boot 判定：重写前 flow 还处于「骨架 / 汇入中 / 失败位」= 数据首次到达 → 走首屏编排；
  // 已有渲染的 keepHome 刷新走静默（整屏不闪，对齐 cinema issue 402 的 identity 口径）
  const flowBoot = !!flow.querySelector('.bz-home-sk-line, .bz-home-flow-empty');
  // 周历只画范围窗口内的格子（today 档就一格「今」——范围设置本身在管「能翻到多远」）
  if (week) week.innerHTML = weekHtml(river.week.slice(0, cfg.rangeDays), today, view ?? today);
  const next = overlay.querySelector('[data-home-next]') as HTMLElement;
  entries.innerHTML = entriesHtml(river, H.order.desk, H.order.hiddenDesk, dimmedFromCache());
  flow.innerHTML = flowHtml(river, view ?? today, cfg.flow);
  next.innerHTML = nextHtml(river, cfg.next);
  // 预告卡关掉 → 第三栏整块收掉：桌面 grid 显式三轨道不随空 item 塌缩（display:none 只对
  // 移动 flex 生效），修饰类同步切两列轨道（ui P3-2——原实现注释宣称收掉、实际留 224px 白）
  const nextOff = !cfg.next;
  next.style.display = nextOff ? 'none' : '';
  preGrid?.classList.toggle('bz-home-grid--no-next', nextOff);
  const tiles = overlay.querySelector('[data-home-tiles]') as HTMLElement;
  tiles.innerHTML = tilesHtml(river, H.order.mob, H.order.hiddenMob, dimmedFromCache());
  mountIcons(week);
  mountIcons(entries);
  reapplyExternalMarks();
  mountIcons(flow);
  mountIcons(next);
  mountIcons(tiles);
  mountRowInteractions(overlay, H.appRef, river);
  restoreScroll(overlay);
  motionRendered(overlay, flowBoot); // 动效层：首屏编排 / 刷新静默补挂河道
  // 焦点回置（ui P3-4）：等价新元素在场且面板显示中才回焦，找不到不抢
  if (fk && fk.value && H.overlayVisible) {
    const target = overlay.querySelector(`[${fk.attr}="${fk.value}"]`) as HTMLElement | null;
    target?.focus();
  }
}

/**
 * 入口行的数据面（副题计数 + 彩点）。壳（整段 HTML，见 layouts/river/render.ts 的
 * entriesHtml / tilesHtml）与慢数据（就地改）共用这一条规则：**新增数据字段改这里，
 * 并同步那两处初值**，别让慢数据漏掉一格。
 */
function patchRowEl(el: HTMLElement, data: RiverData, dots: ReturnType<typeof buildDots>): void {
  const id = el.dataset.homeGo || '';
  const d = DOMAIN_MAP.get(id);
  // 灰化中的外部入口（记账本没装）：慢数据补画不能把「未安装 · 点击安装」冲回副题
  const dim = el.classList.contains('bz-home-erow--dim') || el.classList.contains('bz-home-m-tile--dim');
  const slot = el.querySelector('.bz-home-ect');
  // 正在演的安装动效（2026-12-11 修）：慢数据这一拍不能拿计数/副题盖掉
  // 「下载中…」「已安装」——那会让行在半路闪回「未安装 · 点击安装」。
  const animated = externalCaptionOf(id, el);
  const text = animated ?? (d ? entryCaption(d, data, dim) : riverCountText(id, data));
  if (slot && text) slot.textContent = text;
  const dot = el.querySelector('.bz-home-dot');
  if (!dot) return;
  const kind = data.pending ? 'pending' : dotOf(dots, id);
  dot.className = 'bz-home-dot bz-home-dot--' + kind;
}

/**
 * 安装动效期间该入口应有的那句灰字（没在演动效 → null，调用方走常规计数/副题）。
 *
 * 为什么要有这一条：行 / 瓦片的 HTML 会被时间线数据整段重铺，重铺后靠
 * `reapplyExternalMarks` 补回类与阶段文案；而**没重铺**的那一拍，慢数据补画
 * （patchRowEl）会把 `.bz-home-ect` 改回计数或「未安装 · 点击安装」——类还在、
 * 句子没了，用户看到行在半路闪一下（2026-12-11 真机/压测里抓到的就是这个）。
 * 阶段文案只有 externalStage 一份真值，已装 / 失败两句写死。
 */
function externalCaptionOf(id: string, el: Element): string | null {
  if (el.classList.contains('bz-home-entry--installing')) return externalStage.get(id) || STAGE_PREPARE;
  if (el.classList.contains('bz-home-entry--done')) return CAPTION_DONE;
  if (el.classList.contains('bz-home-entry--fail')) return CAPTION_FAIL;
  return null;
}

/**
 * 慢数据到位的局部补画（2026-11-15 首开分段渲染）。
 * 首屏壳已经把左右 / 周历 / 瓦片铺好，这里**绝不整屏重建**：
 * 只换中间时间线、就地改入口行文字与彩点、切周历动静标记、把预告骨架换成三张真卡。
 * 节点原地复用 ⇒ 不闪、不重放编排、不丢焦点/滚位。
 * 菜单绑定件在真数据这一步才挂（壳的计数是空快照，先挂会把空盒头钉死）。
 */
function renderSlowData(): void {
  const overlay = H.currentOverlay;
  const river = H.river;
  if (!overlay || !river || !overlay.querySelector('[data-home-flow]')) return;
  const cfg = readHomeSettings();
  const windowDays = river.days.slice(0, cfg.rangeDays);
  const view = H.riverView && windowDays.some((d) => d.dateStr === H.riverView) ? H.riverView : null;
  H.riverView = view;
  const today = river.today.dateStr;
  const viewKey = view ?? today;

  // 中间列：只重写这一列（用户要的「后台慢慢抓，抓到了再显示」）
  const flow = overlay.querySelector('[data-home-flow]') as HTMLElement | null;
  if (flow) {
    flow.innerHTML = flowHtml(river, view ?? today, cfg.flow);
    mountIcons(flow);
  }

  // 周历：只切 --hit 与 aria，格子节点原地复用（焦点 / 翻落动效不丢）
  const week = overlay.querySelector('[data-home-week]') as HTMLElement | null;
  if (week) {
    const byDate = new Map<string, (typeof river.week)[number]>();
    for (const w of river.week) byDate.set(w.dateStr, w);
    week.querySelectorAll<HTMLElement>('[data-home-weekday]').forEach((cell) => {
      const key = cell.dataset.homeWeekday || '';
      const w = byDate.get(key);
      const hit = !!w?.hit;
      const sel = key === viewKey;
      cell.classList.toggle('bz-home-wk--hit', hit);
      cell.classList.toggle('bz-home-wk--sel', sel);
      cell.setAttribute('aria-pressed', sel ? 'true' : 'false');
      cell.setAttribute('aria-label', (key === today ? '今天' : (w?.label ?? '')) + (hit ? '，有动静' : ''));
    });
  }

  // 左右两栏：副题/骨架就地换成真计数与真彩点，节点不换 → 焦点与滚位都还在
  const dots = buildDots(river);
  for (const container of [
    overlay.querySelector('[data-home-entries]'),
    overlay.querySelector('[data-home-tiles]'),
  ]) {
    if (!container) continue;
    container.querySelectorAll<HTMLElement>('[data-home-go]').forEach((el) => patchRowEl(el, river, dots));
  }

  // 入口菜单绑定件：壳阶段没挂（计数是空快照，挂上去盒头就停在空值），在这里用真数据挂一次。
  // DOM 节点没换，所以只挂这一次；之后整屏重建会随新节点重挂。
  mountRowInteractions(overlay, H.appRef, river);

  // 预告卡：骨架 → 三张规则卡（点击是 overlay 上的委托，无独立绑定件要迁）
  const next = overlay.querySelector('[data-home-next]') as HTMLElement | null;
  if (next) {
    next.innerHTML = nextHtml(river, cfg.next);
    next.style.display = cfg.next ? '' : 'none';
    mountIcons(next);
    overlay.querySelector('.bz-home-grid')?.classList.toggle('bz-home-grid--no-next', !cfg.next);
  }

  // 静默档：innerHTML 重写会冲掉注入件，重挂河面与预告绑定件，但不重放整屏编排
  motionRendered(overlay, false);
}

/* ---------- ESC / 通知 ---------- */

export function registerEscapeHandler(): void {
  // DOM 常驻（issue 290）后 currentOverlay 恒非 null，判活必须带上「显示中」——
  // 隐藏保留的首页层不得截胡其他面板的 ESC
  registerPanelEsc('bz-home', () => !!H.currentOverlay && H.overlayVisible, closeOverlay);
}

/** 注销 ESC 层（关闭面板/卸载时调用；escManager 层不随插件卸载自动清理） */
export function unregisterEscapeHandler(): void {
  unregisterPanelEsc('bz-home');
}

/**
 * 归物本 UI（issue 237/ADR-0104 起 markup 单源：面板/网格/详情/表单的 HTML 全部出自
 * ./render.ts（渲染纯层，ui.ts 消费同一份）——
 * 本文件只保留行为层：生命周期、事件绑定、core 服务接线、数据读写。
 *
 * 桌面：无壳头行（issue 219b/c 收藏本完全原型化范式）：海报 hero 即头，点遮罩/Esc 关闭 →
 *   海报主区——特大字标题（= 筛选名，issue 208 头行标题语义）+ 字距标语 + KPI 行
 *   （在库件数强调/在库投入/日均成本/已离场·回收）→ 筛选 chips（全部/资产/四态带计数，
 *   再点回全部，issue 208 范式）→ 工具行（搜索 + 年份 + 排序三档 segmented + 记一笔）→
 *   大字网格（3 列纸面卡：NO.XX 编号 + 状态徽章 + 特大 emoji + 名称 + 大字价格 + meta；
 *   hover 整卡反色；离场卡灰化；末行空位补纸面 filler 防露格线）。
 *   点卡片 = 详情弹窗（字段全览 + 四态流转条 + 编辑/删除）；操作菜单仍走右键（issue 202）。
 *   设置无域内 ⚙（已退役），四设置键挂统一设置面板（issue 294/ADR-0105）。
 * 移动 ≤768：真全屏；印章头 + 常驻工具行（搜索/年份/排序/记一笔）；hero 压缩 2×2；
 *   网格单列；点卡弹底部抽屉（core/item-actions）。全 icon lucide；分类图标走 `item.icon`
 *   字段（issue 231/ADR-0102），未设回落 emoji/首字文本（issue 477/ADR-0201 起映射表已退役）。
 *
 * 契约保留：belongings.json 零迁移；smartcat 事件（add/edit/status/delete + belongingsEditChanges）；
 *   belongingsDefaultStatus 设置键；命令路径 openForm（面板未开可弹）；
 *   自动刷新（数据文件 modify，自写短路）；主题变化重渲染；ESC 分层（详情→表单→主面板）；
 *   脏表单 confirmDiscard；notifyUndo 撤销；主面板 topifyZ 动态发号（ADR-0067），
 *   表单/详情弹窗壳已收编 core uiModal（issue 365 第 5 项，z 发号随壳归 allocZ 单源）。
 * 视觉换血按 ADR-0097 判例：.bz-bel--poster 域内 token 作用域覆盖 + .bz-bel-* 装饰类，
 *   chips/segmented/空态在 render.ts 串里沿用组件库皮（bz-chip/bz-segmented/bz-empty，ADR-0094 视觉）。
 */
import { notice, notifyUndo, notifySaveError, notifyActionError } from '../core/notice';
import { bindMaskDismiss } from '../core/mask-dismiss';
import { topifyZ } from '../core/z-order';
import { getApp } from '../core/app';
import { registerPanelEsc } from '../core/esc-manager';
import { trapPanelFocus } from '../core/ui/focus-trap';
import { isMobileEnv } from '../core/mobile';
import { debounce } from '../core/utils';
import { localNow } from '../core/ui/str';
import { longPress } from '../core/dom';
import { tryGetSettings, panelSizePersist } from '../core/settings-provider';
import { confirmDiscard } from '../core/flow-dialog';
import { mountIcons, uiModal, uiSuggest, uiIconSpan, uiResizable } from '../core/ui';
import { bindFormSubmit } from '../core/ui/modal';
import { openItemMenu, openItemSheet, refreshItemSheet, registerSheetCompanion, unregisterSheetCompanion, closeItemMenu, type ItemAction, resetItemMenuClickGuard } from '../core/item-actions';
import { emitDomainEvent } from '../core/domain-bus';
import { t } from '../i18n';
import { belongingsEditChanges } from '../smartcat/belongings-source';
import type { SettingsSchema } from '../core/settings-schema';
import { loadDatabase, saveDatabase, getDataFilePath } from './data';
import {
  openBelReport, closeBelReport, unloadBelReport, isBelReportOpen,
} from './report';
import {
  renderPanelView, panelHtml,
  belDetailHtml, flowBtnsHtml, belFormHtml, belFormInit, statusPickHtml, sheetHeadHtml,
  actionSpecs, todayStr, isExited, exitedStatus, SORT_OPTS,
  STATUS, STATUS_ORDER, MAX_PRICE, statusDisplay,
  type MoneyUnit,
} from './render';
import type { BelongingsDatabase, BelongingsItem } from './types';
import { aiSuggestCategory } from './ai';
import { loadCategoryTable } from '../core/category-table';
import { buildCatSuggest } from './catalog-suggest';
import { openIconPicker } from './icon-picker';
import {
  motionBeforePaint, motionRendered, motionCellFlow, motionCellStamp, motionCellStrike,
  motionDetailIn, motionDropOpen, motionFormIn, motionPanelIn, motionPanelOut,
  motionTeardown, type BelRenderMotion,
} from './motion';

const THEME_CLASSES = new Set(['theme-dark', 'theme-light']);

/** 搜索防抖（对齐剪藏本/保险库/备忘录） */
const SEARCH_DEBOUNCE_MS = 180;

// ==================== 模块状态 ====================

interface BelState {
  overlay: HTMLElement | null;
  db: BelongingsDatabase | null;
  /** 状态筛选 key（null = 全部；asset = 在库合成） */
  status: string | null;
  /** 年份筛选（'' = 全部） */
  year: string;
  q: string;
  /** 排序档（recent 最近购入 / price 投入最高 / daily 日均最高） */
  sort: 'recent' | 'price' | 'daily';
  renderFn: (() => void) | null;
}

const M: BelState = {
  overlay: null,
  db: null,
  status: null,
  year: '',
  q: '',
  sort: 'recent',
  renderFn: null,
};

/** 自绘下拉的 document 外点收起监听（openPanel 挂，closePanel 摘） */
let dropDocClick: ((e: MouseEvent) => void) | null = null;

/** 桌面面板拖拽缩放限界（ADR-0084）+ 缩放句柄（开关重建型面板：openPanelInner 挂，closePanel 摘） */
const PANEL = { MIN_W: 640, MIN_H: 460, MAX_W: 1280, MAX_H: 900 };
let panelResizeDetach: { flush: () => void; detach: () => void } | null = null;

/** 动效意图（动效层消费，renderAll 单点复位）：boot=开册编排 / flip=重排 FLIP（默认）/
 *  silent=静默（外部 modify 自动刷新、主题切换等非用户触发的全量重渲不重播任何编排） */
let motionIntent: BelRenderMotion = 'flip';

export function resetBelongingsState(): void {
  M.overlay = null;
  M.db = null;
  M.status = null;
  M.year = '';
  M.q = '';
  M.sort = 'recent';
  M.renderFn = null;
}

// ==================== 设置 schema ====================

/** 金额单位读取（belongingsCurrency，issue 294；非法值回落 cny）——纯层显式入参，设置只在本层读 */
function currencyUnit(): MoneyUnit {
  const v = (tryGetSettings() as Record<string, unknown>).belongingsCurrency;
  return v === 'yuan' || v === 'usd' || v === 'none' || v === 'cny' ? v : 'cny';
}

/** 新记条目默认状态（belongingsNewStatus，issue 294；非法值回落「使用中」；编辑回填不受影响）。
 *  状态串消费 STATUS 单源（cons P3-7 禁手抄） */
function newItemStatus(): string {
  return (tryGetSettings() as Record<string, unknown>).belongingsNewStatus === STATUS.idle.label
    ? STATUS.idle.label
    : STATUS.using.label;
}

/** 默认状态筛选合法值（与 chips 同源；空串=全部）——从 STATUS_ORDER 派生，禁再手抄（cons P3-7） */
const DEFAULT_STATUS_VALUES = ['', 'asset', ...STATUS_ORDER.map((s) => s.key)];

export function belongingSettingsSchema(): SettingsSchema {
  return {
    groups: [
      {
        // 外观组与备忘录同构（上布局行下主题行）；占位单卡（用户拍板 C）：当前仅 P20 大字报 × 暖白，
        // 布局/主题扩展待将来开模——键与联动契约已按可扩展形态立好
        icon: 'palette',
        name: t('外观'),
        rows: [
          {
            type: 'choiceCards',
            name: t('面板布局'),
            binding: { key: 'belSkin' },
            options: [
              { value: 'poster', label: t('大字报'), prevClass: 'bz-sp-prev-poster' },
            ],
          },
          {
            type: 'choiceCards',
            name: t('面板主题'),
            binding: { key: 'belSkinTheme' },
            layoutKey: 'belSkin',
            options: [
              { value: 'warmwhite', label: t('暖白'), layout: 'poster', prevClass: 'bz-sp-prev-warmwhite' },
            ],
          },
        ],
      },
      {
        icon: 'eye',
        name: t('显示'),
        rows: [
          {
            type: 'select',
            name: t('默认状态筛选'),
            desc: t('打开面板时选中的物品状态'),
            binding: { key: 'belongingsDefaultStatus' },
            // 选项从 STATUS_ORDER 派生（cons P3-7：key/label 不再手抄第二份；「全部」置顶）
            options: [
              { value: '', label: t('全部') },
              ...STATUS_ORDER.map((s) => ({ value: s.key, label: statusDisplay(s.label) })),
            ],
          },
          {
            type: 'select',
            name: t('默认排序'),
            desc: t('打开面板时物品的排列方式'),
            binding: { key: 'belongingsDefaultSort' },
            options: [
              { value: 'recent', label: t('最近购入') },
              { value: 'price', label: t('投入最高') },
              { value: 'daily', label: t('日均最高') },
            ],
          },
          {
            type: 'select',
            name: t('金额单位'),
            desc: t('价格与统计的金额显示方式'),
            binding: { key: 'belongingsCurrency' },
            options: [
              { value: 'cny', label: '￥' },
              { value: 'yuan', label: t('元') },
              { value: 'usd', label: '$' },
              { value: 'none', label: t('无符号') },
            ],
          },
        ],
      },
      {
        icon: 'pencil-line',
        name: t('记一笔'),
        rows: [
          {
            type: 'select',
            name: t('新增物品默认状态'),
            desc: t('记一笔时物品的初始状态'),
            binding: { key: 'belongingsNewStatus' },
            // 在库两态（出离态不作为新记默认；选项随 STATUS 单源派生，cons P3-7）
            options: [STATUS.using, STATUS.idle].map((s) => ({ value: s.label, label: statusDisplay(s.label) })),
          },
        ],
      },
    ],
  };
}

// ==================== 数据存取 ====================

function itemList(): BelongingsItem[] {
  return M.db ? Object.values(M.db.items) : [];
}
function itemById(id: string): BelongingsItem | undefined {
  return M.db?.items[id];
}

/** 收全部自绘下拉 + 清键盘高亮（呈报#12-B5：ESC 二段第一段 / 外点收起 / 选项提交共用） */
function closeAllDrops(): void {
  document.querySelectorAll('.bz-bel-yearsel.is-open').forEach((w) => {
    w.classList.remove('is-open');
    w.querySelectorAll('.bz-bel-dropopt.is-active').forEach((o) => o.classList.remove('is-active'));
  });
}

// ==================== 主面板生命周期 ====================

/** ESC 层（bz-bel）：主面板兜底层——表单/详情已各自成为 uiModal 'bz-modal' 层（后注册先关），
 *  本层的表单/详情分支仅作兜底（选择器已迁 popup 类）；年度报告（issue 356）仍为自绘遮罩，
 *  层序在详情之下、主面板之上。顶层先关，不穿透（对照 favorites bz-fav）。 */
function ensureBelongingsEsc(): void {
  // 收编 core registerPanelEsc 幂等样板（arch 注记 N1：同 id 已注册静默跳过，层常驻 isVisible 判活）
  registerPanelEsc('bz-bel', () => !!M.overlay || !!document.querySelector('.bz-bel-form') || !!document.querySelector('.bz-bel-detail') || !!document.querySelector('.bz-bel-report-mask'), () => {
      if (document.querySelector('.bz-bel-form')) {
        // 脏表单走 confirmDiscard 拦截（ticket 189，对照 favorites）
        requestCloseBelForm();
        return;
      }
      if (document.querySelector('.bz-bel-detail')) {
        closeBelDetail();
        return;
      }
      // 年度报告（issue 356）：层序在详情之下、主面板之上——报告先关，再落主面板
      if (document.querySelector('.bz-bel-report-mask')) {
        closeBelReport();
        return;
      }
      // 呈报#12-B5：自绘下拉开态 ESC 只收下拉（二段第一段），面板层保持可见——
      // 再按一次才退出面板；语义收在 registerPanelEsc 层内，不私挂 document 监听
      if (document.querySelector('.bz-bel-yearsel.is-open')) {
        closeAllDrops();
        return;
      }
      closePanel();
    }
  );
}
/** 数据文件 modify 自动刷新（打开期间注册，关闭注销——用户拍板实时刷新） */
let autoRefreshOff: (() => void) | null = null;
/** 本会话写盘在途计数（自写短路：modify 事件不回读重渲，P44 去双渲染）。
 *  arch A4 整改：单布尔在并发 saveAndRender 交叠时先完成者 finally 复位会让后写者的
 *  落盘 modify 穿透守卫——改引用计数，>0 即短路，窗口覆盖全部在途写 */
let selfWritePending = 0;
/** 主题变化监听（模块级持有，卸载时断开） */
let bodyThemeObserver: MutationObserver | null = null;
/** 打开中互斥（loadDatabase await 窗口内重入直接忽略，杜绝双触发双遮罩——僵尸遮罩只能重载） */
let opening = false;

export async function openPanel(): Promise<void> {
  if (M.overlay) {
    closePanel();
    return;
  }
  if (opening) return;
  opening = true;
  try {
    await openPanelInner();
  } catch (e: unknown) {
    // func P3-2/深审批A：loadDatabase reject（IO 失败/目录创建失败等非解析类错误）不再
    // 被 void 吞成「点了没反应」——三入口兜底对称（openForm B7 / 报告 / 本入口），
    // 统一 notifyActionError + 重试出口（cons P3-3 范式）
    notifyActionError(e, t('归物本数据加载'), { onRetry: () => void openPanel() });
  } finally {
    opening = false;
  }
}

async function openPanelInner(): Promise<void> {
  // 默认状态筛选接线（issue 194）：每次打开读设置，非法值回全部（设置是「下次打开的初始值」，
  // 面板内改选为会话内临时态，同收藏本 openPanel 语义）
  const st = (tryGetSettings() as Record<string, unknown>).belongingsDefaultStatus;
  M.status = typeof st === 'string' && DEFAULT_STATUS_VALUES.includes(st) && st !== '' ? st : null;
  // 默认排序接线（belongingsDefaultSort，issue 294）：每次打开读设置，非法值回「最近购入」
  const srt = (tryGetSettings() as Record<string, unknown>).belongingsDefaultSort;
  M.sort = SORT_OPTS.some((o) => o.v === srt) ? (srt as BelState['sort']) : 'recent';
  // 年份筛选纳入同款回落口径（批B 修复8）：设置是「下次打开的初始值」，面板内改选为会话内临时态——
  // 修复前 year 跨开合残留，重开面板列表隐性只剩旧年份（status/sort 均回落、唯独 year 成孤儿）
  M.year = '';
  M.db = await loadDatabase();
  const overlay = document.createElement('div');
  overlay.className = 'bz-panel-overlay';
  overlay.innerHTML = panelHtml();
  document.body.appendChild(overlay);
  topifyZ(overlay); // ADR-0067：显示即发号（原静态 z-index:100000 已删）
  M.overlay = overlay;
  M.renderFn = () => renderAll();
  mountIcons(overlay);
  motionPanelIn(overlay); // 动效层：海报上墙（内容编排由 renderAll 的 boot 模式管）

  // ESC（主面板 + 表单/详情多窗口径；表单也可能先于面板打开——命令路径）
  ensureBelongingsEsc();

  // 打开即入焦 + Tab 圈闭（呈报#13 F3+H3 全域范式；本域 uiModal 表单先例的容器版，
  // 纯接线一行：core trapPanelFocus 单源，焦点落面板容器不落输入框防软键盘）
  trapPanelFocus(overlay.querySelector<HTMLElement>('.bz-bel-panel') ?? overlay);

  // 桌面拖动缩放（ADR-0084）+ 尺寸记忆（ADR-0094）：面板开关重建型，open 挂 / closePanel 摘
  if (!isMobileEnv()) {
    const panelEl = overlay.querySelector<HTMLElement>('.bz-bel-panel');
    if (panelEl) {
      panelResizeDetach = uiResizable(panelEl, {
        minW: PANEL.MIN_W, minH: PANEL.MIN_H,
        maxW: PANEL.MAX_W, maxH: PANEL.MAX_H,
        persist: panelSizePersist('belongingsPanelWidth', 'belongingsPanelHeight', PANEL.MIN_W, PANEL.MIN_H),
      });
    }
  }

  // ---- 年份/移动排序下拉（自绘海报菜单，原生 select 弹层退役；与桌面 seg 双向同步） ----
  // 触发器开合 + 选项点选 + 外点收起，一处 document 委托；closePanel 时摘除。
  // 呈报#12-B5 键盘路径：触发器关态 ↓/↑ 开下拉并定位当前项；开态 ↑↓ 移高亮（is-active，
  // 钳界不回绕）、Enter 提交高亮项（无高亮仅收起，settings-panel select 同口径）
  const moveDropActive = (wrap: HTMLElement, delta: number) => {
    const items = [...wrap.querySelectorAll('.bz-bel-dropopt')] as HTMLElement[];
    if (!items.length) return;
    const cur = items.findIndex((o) => o.classList.contains('is-active'));
    const next = Math.min(items.length - 1, Math.max(0, (cur < 0 ? 0 : cur) + delta));
    items.forEach((o, i) => o.classList.toggle('is-active', i === next));
  };
  /** 选项提交（点击与键盘 Enter 同路）：收下拉 + 写状态 + 全量重渲 */
  const pickDropOpt = (opt: HTMLElement) => {
    closeAllDrops();
    const v = opt.dataset.v ?? '';
    if (opt.closest('[data-bel-yearmenu]')) M.year = v;
    else M.sort = v as BelState['sort'];
    renderAll();
  };
  const onDocClick = (e: MouseEvent) => {
    const t = e.target as HTMLElement;
    const trig = t.closest('[data-bel-year],[data-bel-mobsortsel]') as HTMLElement | null;
    if (trig) {
      const wrap = trig.parentElement as HTMLElement;
      const wasOpen = wrap.classList.contains('is-open');
      closeAllDrops();
      if (!wasOpen) {
        wrap.classList.add('is-open');
        // 开时定位当前值（is-cur）为键盘高亮项——原生 select 打开即停在所选
        wrap.querySelector('.bz-bel-dropopt.is-cur')?.classList.add('is-active');
        motionDropOpen(wrap); // 动效层：纸签弹出
      }
      return;
    }
    const opt = t.closest('.bz-bel-dropopt') as HTMLElement | null;
    if (opt) {
      pickDropOpt(opt);
      return;
    }
    closeAllDrops();
  };
  const onDropKey = (e: KeyboardEvent) => {
    const t = e.target as HTMLElement;
    const openWrap = overlay.querySelector('.bz-bel-yearsel.is-open') as HTMLElement | null;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (openWrap) {
        e.preventDefault();
        moveDropActive(openWrap, e.key === 'ArrowDown' ? 1 : -1);
        return;
      }
      // 关态：触发器上 ↓/↑ = 开下拉并定位当前项（原生 select 键入同款）
      if (t.closest?.('[data-bel-year],[data-bel-mobsortsel]')) {
        e.preventDefault();
        (t as HTMLElement).click();
      }
      return;
    }
    // 开态 Enter = 提交（选项行直提；否则提高亮项，无高亮仅收起）
    if (e.key === 'Enter' && openWrap) {
      e.preventDefault();
      const opt = (t.closest('.bz-bel-dropopt') as HTMLElement | null)
        || (openWrap.querySelector('.bz-bel-dropopt.is-active') as HTMLElement | null);
      if (opt) pickDropOpt(opt);
      else closeAllDrops();
      return;
    }
    if ((e.key === 'Enter' || e.key === ' ') && t.closest('.bz-bel-select')) {
      e.preventDefault();
      (t as HTMLElement).click();
    }
  };
  document.addEventListener('click', onDocClick);
  overlay.addEventListener('keydown', onDropKey);
  dropDocClick = onDocClick;

  // ---- 事件委托（chips/排序/KPI 一处接管；桌面与移动横滑条共用 data-bel-st 钩子） ----
  // 点遮罩关闭：手势配对判据（core/mask-dismiss）——跨元素松手（弹窗内选字划出）不算点击
  bindMaskDismiss(overlay, closePanel);
  overlay.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    if (t.closest('[data-bel-add]')) { void openForm(null); return; }
    // 年度报告（issue 356）：以当前库开报告页（命令路径共用同一视图入口）
    if (t.closest('[data-bel-report]')) { void openBelongingsReportView(); return; }
    if (t.closest('[data-bel-close]')) { closePanel(); return; }
    // 状态 chips：再点「全部」= 取消筛选回未筛选；再点当前项 = 取消筛选回全部
    const chip = t.closest('[data-bel-st]') as HTMLElement | null;
    if (chip) { applyStatusFilter(chip.dataset.belSt as string); return; }
    // 排序三档 segmented（桌面；移动走上方下拉 change）
    const segBtn = t.closest('.bz-segmented-btn') as HTMLElement | null;
    if (segBtn) {
      M.sort = segBtn.dataset.k as BelState['sort'];
      renderAll();
      return;
    }
    // KPI 可点（ticket 189 语义保留）：在库件数/在库投入 = 在库合成筛选（再点取消）
    const kpi = t.closest('[data-bel-statclick]') as HTMLElement | null;
    if (kpi) {
      const kind = kpi.dataset.belStatclick;
      if (kind === 'asset') M.status = M.status === 'asset' ? null : 'asset';
      renderAll();
      return;
    }
  });
  // 搜索（B3：防抖定时器在面板关闭后仍会触发——回调验面板身份而非仅存活（批B 修复9）：
  // 关后 180ms 内重开时 M.overlay 已是新面板，存活守卫会穿透把旧搜索词灌进新面板；
  // 渲染序列含 hero，副题「N 件在列」计数随搜索刷新）
  const bindSearch = (inp: HTMLInputElement) => {
    // issue 365 收编 core debounce（尾触防抖 + cancel 供清词出口取消防抖尾触）
    const debounced = debounce(() => {
      if (M.overlay !== overlay) return;
      M.q = inp.value.trim();
      renderAll();
    }, SEARCH_DEBOUNCE_MS);
    // 框尾 ✕ 一键清除（批B 修复7，效率#12 clipbook 范式）：有词才显示，input 同步显隐
    const clearBtn = overlay.querySelector('[data-bel-search-clear]') as HTMLButtonElement | null;
    const syncClear = () => { if (clearBtn) clearBtn.hidden = !inp.value; };
    const clearSearch = (refocus: boolean) => {
      debounced.cancel(); // 先取消防抖尾触，防清词后关键词「复活」（diary D-UI3 同款）
      inp.value = '';
      M.q = '';
      syncClear();
      renderAll();
      if (refocus) inp.focus();
    };
    syncClear();
    clearBtn?.addEventListener('click', () => clearSearch(true));
    inp.addEventListener('input', () => { syncClear(); debounced(); });
    // 效率#11：搜索框内 ESC 二段语义——有词 = 只清词不冒泡（escManager document 层收不到，
    // 防「清词变成关整个面板」）；无词放行（关面板语义不变）
    inp.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || !inp.value) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      clearSearch(false);
      inp.blur();
    });
  };
  bindSearch(overlay.querySelector('[data-bel-search]') as HTMLInputElement);

  // 内容区：卡片点击（桌面=详情弹窗；移动=底部抽屉）+ 右键菜单
  const content = overlay.querySelector('[data-bel-content]') as HTMLElement;
  content.addEventListener('click', (e) => {
    const cell = (e.target as HTMLElement).closest('[data-bel-id]') as HTMLElement | null;
    if (!cell) return;
    e.stopPropagation();
    const it = itemById(cell.dataset.belId as string);
    if (!it) return;
    // 桌面点卡 = 详情弹窗（P20）；移动点卡 = 底部详情抽屉（issue 202：动作菜单只走右键/抽屉）
    if (isMobileEnv()) openMobSheet(it);
    else openBelDetail(it);
  });
  // 键盘可达（批B 修复6，eff E2 / clipbook C-UI5 先例）：卡片 role=button tabindex=0（markup 侧），
  // Enter/Space 走与点击同路——桌面开详情、移动开抽屉；preventDefault 顺带压掉 Space 滚页
  content.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const cell = (e.target as HTMLElement).closest('[data-bel-id]') as HTMLElement | null;
    if (!cell) return;
    e.preventDefault();
    const it = itemById(cell.dataset.belId as string);
    if (!it) return;
    if (isMobileEnv()) openMobSheet(it);
    else openBelDetail(it);
  });
  content.addEventListener('contextmenu', (e) => {
    const cell = (e.target as HTMLElement).closest('[data-bel-id]') as HTMLElement | null;
    if (!cell || isMobileEnv()) return;
    e.preventDefault();
    const it = itemById(cell.dataset.belId as string);
    if (it) openRowMenuAt(it, e.clientX, e.clientY);
  });
  // 移动端长按卡片 → 底部抽屉（统一手势 core/dom.longPress：与 core/item-actions 同源，
  // 触屏滚动不受影响——被动监听 + 10px 移动取消）。点卡开抽屉的既有入口保留，长按为新增入口。
  longPress(
    content,
    (ev: any) => {
      const cell = (ev.target as HTMLElement)?.closest?.('[data-bel-id]') as HTMLElement | null;
      if (!cell) return;
      const it = itemById(cell.dataset.belId as string);
      if (it) openMobSheet(it);
    },
    undefined,
    (ev: any) => isMobileEnv() && !!(ev.target as HTMLElement)?.closest?.('[data-bel-id]')
  );

  motionIntent = 'boot'; // 动效层：本次是首屏（开册编排；后续重渲默认走 flip）
  renderAll();
  startAutoRefresh();
  observeTheme();
}

export function closePanel(): void {
  stopAutoRefresh();
  // 浮层收口（批B 修复1）：表单/右键菜单/移动抽屉开着时命令再触发（toggle 分支），面板关而浮层悬空——
  // 表单脏态走 requestCloseBelForm（confirmDiscard 拦截，与 ESC 分支 :222-226 同语义；无表单幂等 no-op）；
  // 右键菜单与移动抽屉一并归 core closeItemMenu（幂等）
  requestCloseBelForm();
  closeItemMenu();
  closeBelDetail();
  // 年度报告随面板关闭收口（issue 356：报告是面板上下文的派生视图，不留孤儿在途渲染）
  closeBelReport();
  // 主题监听随面板关闭断开（H17）：面板关闭期间 body class 变动不再空转回调（有界泄漏）
  if (bodyThemeObserver) {
    bodyThemeObserver.disconnect();
    bodyThemeObserver = null;
  }
  if (dropDocClick) { document.removeEventListener('click', dropDocClick); dropDocClick = null; }
  // 拖拽缩放随面板关闭摘除（防抖尾值 detach 内自动 flush，尺寸不丢；先于 overlay 拆除）
  panelResizeDetach?.detach();
  panelResizeDetach = null;
  if (M.overlay) {
    const ov = M.overlay;
    M.overlay = null;
    // 动效层：合册退场（演完再摘；重开竞态——新面板即刻 append，退场件由 done 兜底移除）
    motionPanelOut(ov, () => ov.remove());
  }
  M.renderFn = null;
  // 会话态一并清（B1/B3）：面板关后命令/撤销路径若复用陈旧库会把外部改动覆盖写盘；
  // 搜索词残留会让重开面板「空搜索框配过滤后列表」。库按需重载（openForm/撤销回调自补）
  M.db = null;
  M.q = '';
  motionTeardown(); // 动效层：作废在途延时编排 + 丢弃 FLIP 台账（退场收口走裸定时器，不受此清）
}

export function cleanupBelongings(): void {
  closePanel();
  if (bodyThemeObserver) {
    bodyThemeObserver.disconnect();
    bodyThemeObserver = null;
  }
  // 卸载收口（issue 356）：作废在途报告渲染 + 复位报告模块状态（面板可能从未开过）
  unloadBelReport();
  resetBelongingsState();
}

// ==================== 数据文件自动刷新 / 主题监听 ====================

/** 打开期间监听数据文件变更（modify）自动刷新；自写短路吸收（P44 去双渲染） */
function startAutoRefresh(): void {
  stopAutoRefresh();
  const app = getApp();
  const filePath = getDataFilePath();
  const off = (app.vault as any).on('modify', (file: any) => {
    if (file?.path !== filePath) return;
    if (selfWritePending > 0) return;
    void (async () => {
      try {
        M.db = await loadDatabase();
        motionIntent = 'silent'; // 动效层：外部数据刷新非用户动作，静默重渲不重播编排
        M.renderFn?.();
      } catch (e: unknown) {
        // arch A2：自动刷新路径 reject 不再 unhandled rejection（旧库保留，下次 modify 自然重试，
        // 重试按钮给即时出口）——通知口径与三入口统一
        notifyActionError(e, t('归物本数据自动刷新'), {
          onRetry: () => {
            void (async () => {
              try {
                M.db = await loadDatabase();
                motionIntent = 'silent'; // 动效层：重试同走静默（与首刷同口径）
                M.renderFn?.();
              } catch { /* 重试仍失败：通知由 notifyActionError 本轮已给，静默等下次 modify */ }
            })();
          },
        });
      }
    })();
  });
  autoRefreshOff = () => (app.vault as any).offref(off);
}
function stopAutoRefresh(): void {
  if (autoRefreshOff) {
    try { autoRefreshOff(); } catch (e) { /* 忽略 */ }
    autoRefreshOff = null;
  }
}

/** 主题变化重渲染（仅关心 body theme 类差异，P44 去全量） */
function observeTheme(): void {
  if (bodyThemeObserver) {
    bodyThemeObserver.disconnect();
    bodyThemeObserver = null;
  }
  const themeOf = () => {
    const cls = document.body.className.split(' ').find((c) => THEME_CLASSES.has(c));
    return cls || '';
  };
  let prev = themeOf();
  bodyThemeObserver = new MutationObserver(() => {
    const now = themeOf();
    if (now !== prev) {
      prev = now;
      motionIntent = 'silent'; // 动效层：主题换壳重渲静默（不重播开册编排）
      M.renderFn?.();
    }
  });
  bodyThemeObserver.observe(document.body, { attributes: true, attributeFilter: ['class'] });
}

/** 保存 + 渲染单点入口（自写短路标记：引用计数，见 selfWritePending 注释） */
async function saveAndRender(): Promise<void> {
  if (!M.db) return;
  selfWritePending++;
  try {
    await saveDatabase(M.db);
  } finally {
    selfWritePending--;
  }
  M.renderFn?.();
}

// ==================== 渲染（单源胶水：render.ts renderPanelView 六步全量） ====================

function renderAll(): void {
  if (!M.overlay) return;
  const panel = M.overlay.querySelector('.bz-bel-panel') as HTMLElement | null;
  if (!panel) return;
  // BelState 与 render.BelViewState 结构兼容（status/year/q/sort）；view.year 悬空回写直通 M
  motionBeforePaint(panel); // 动效层：先量（旧坑位台账）
  renderPanelView(panel, itemList(), M, { mountIcons }, currencyUnit());
  motionRendered(panel, motionIntent); // 动效层：后演（开册编排 / 货架重排 FLIP / 静默）
  motionIntent = 'flip';
}

/** 状态筛选切换语义（chips 与移动横滑条委托共用）：
 *  再点「全部」= 取消筛选回未筛选；再点当前项 = 取消筛选回全部 */
function applyStatusFilter(k: string): void {
  if (k === '__all') M.status = null;
  else M.status = M.status === k ? null : k;
  renderAll();
}

// ==================== 年度报告视图（issue 356：工具行入口 + 命令共用） ====================

/**
 * 打开年度资产报告页：面板开着以当前库快照直开；面板未开（命令路径）从盘载库，
 * 不牵动面板状态（M.db 仍空，报告页自持快照）。已开着 = 就地用新快照重开（report 层语义）。
 */
export async function openBelongingsReportView(): Promise<void> {
  ensureBelongingsEsc(); // 命令路径可先于面板开报告——ESC 层在此保证已注册
  let items: BelongingsItem[];
  if (M.db) {
    items = itemList();
  } else {
    try {
      items = Object.values((await loadDatabase()).items);
    } catch (e: unknown) {
      // cons P3-3：与主面板/表单入口同款 notifyActionError + 重试出口（三入口对称）
      notifyActionError(e, t('归物本数据加载'), { onRetry: () => void openBelongingsReportView() });
      return;
    }
  }
  openBelReport(items, currencyUnit(), { onAdd: () => { void openForm(null); } });
}

// ==================== 详情弹窗（P20 桌面点卡；壳收编 core uiModal，issue 365 第 5 项） ====================

/** 详情弹窗关闭句柄（core uiModal close；closePanel/closeBelDetail 统一走此单路径） */
let belDetailClose: (() => void) | null = null;

function closeBelDetail(): void {
  // uiModal close（幂等）：遮罩与 ESC 层一并移除（不留全屏空遮罩挡住下层交互）
  belDetailClose?.();
  belDetailClose = null;
}

function openBelDetail(it: BelongingsItem): void {
  closeBelDetail();
  const host = document.createElement('div');
  host.innerHTML = belDetailHtml(it, currencyUnit());
  ensureBelongingsEsc(); // 详情可在面板未开时被带起（命令路径保险），且先于 uiModal 层入栈
  const { mask, close } = uiModal({
    content: host.firstElementChild as HTMLElement,
    className: 'bz-bel-detail', // 海报卡皮挂 popup（.bz-overlay-popup.bz-bel-detail），内容规则照旧
    onClose: () => { belDetailClose = null; },
  });
  belDetailClose = close; // 遮罩点击/ESC 关已归 uiModal（详情无脏态，直接关）
  mountIcons(mask);
  motionDetailIn(mask); // 动效层：抽档案卡（字段接力显影）

  // 四态流转条（当前态高亮；点击 = 同右键菜单流转，带撤销）
  const acts = mask.querySelector('[data-bd-acts]') as HTMLElement;
  const drawActs = () => {
    const cur = itemById(it.id);
    if (!cur) return;
    acts.innerHTML = flowBtnsHtml(cur.current_status);
  };
  drawActs();
  acts.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest('[data-bd-flow]') as HTMLElement | null;
    if (!b) return;
    const cur = itemById(it.id);
    if (!cur) { closeBelDetail(); return; }
    void (async () => {
      await applyFlowWithUndo(cur, b.dataset.bdFlow as string);
      const now = itemById(it.id);
      if (!now) { closeBelDetail(); return; }
      // 详情头行字段同步（状态徽章/出离行随流转刷新；openBelDetail 全量重建含操作钮）
      openBelDetail(now);
    })();
  });
  // 遮罩点击关闭已归 uiModal（点遮罩直接关，详情无脏态）；编辑/删除绑定照旧
  mask.querySelector('[data-bd-edit]')?.addEventListener('click', () => {
    const cur = itemById(it.id);
    if (cur) openForm(cur);
  });
  mask.querySelector('[data-bd-del]')?.addEventListener('click', () => {
    const cur = itemById(it.id);
    if (cur) void deleteItem(cur);
  });
}

// ==================== 行操作浮层 ====================

/** 抽屉头：render.ts 串 → 元素（core/item-actions 契约收 HTMLElement；占位图标在此兑现） */
function sheetHeadEl(it: BelongingsItem): HTMLElement {
  const holder = document.createElement('div');
  holder.innerHTML = sheetHeadHtml(it, currencyUnit());
  mountIcons(holder);
  return holder.firstElementChild as HTMLElement;
}

/** 状态流转核心（右键菜单 / 详情流转条共用）：落盘 + status 事件 + notifyUndo（回写旧状态 + 恢复出离日期）
 *  ticket 189：转卖/丢弃落 exit_date（ADR-0089）；B4：已是出离态再流转保留原封口日期 */
async function applyFlowWithUndo(it: BelongingsItem, s: string): Promise<void> {
  // 外部 modify 自动刷新会把 M.db 整体换新——按 id 从当前库重取再改，防旧引用改动静默丢失
  const cur = itemById(it.id);
  if (!cur) {
    notice(t('该物品已被外部变更删除，列表已刷新'), 'warning');
    M.renderFn?.();
    return;
  }
  const prevStatus = cur.current_status;
  const prevExit = cur.exit_date;
  const prevStatusAt = cur.status_at;
  cur.current_status = s;
  // 状态变更时刻：首页时间线要按分钟排「挂成闲置 / 转卖」，只有日期排不进当天
  if (prevStatus !== s) cur.status_at = new Date().toISOString();
  // 出离闭环（ADR-0089）：从非出离态转入出离态记当天封口；已是出离态再流转保留原封口日期
  // （与表单编辑路径对齐，修复前转卖→丢弃会把锚点重置成今天）；退出出离态且旧值存在才清（避免写冗余 null）
  if (isExited(cur)) {
    if (!exitedStatus(prevStatus)) cur.exit_date = localNow(); // 到分钟：时间线要按时刻落位（展示侧 slice(0,10)）
  } else if (cur.exit_date != null) {
    cur.exit_date = null;
  }
  cur.last_updated = new Date().toISOString();
  // 写盘失败兜底（B5）：内存已改必须从盘回滚——否则后续任意保存会把未落盘的改动补刀持久化
  try {
    await saveAndRender();
  } catch (e) {
    notifySaveError(e, t('状态流转'));
    M.db = await loadDatabase().catch(() => null);
    M.renderFn?.();
    return; // 失败路径不发领域事件、不弹撤销 toast
  }
  emitDomainEvent('belongings', { kind: 'status', title: cur.name, status: s });
  // 动效层：换牌——纸面一闪 + 状态徽章重盖（出库偏灰、回库偏橙），让「流转了」被看见
  const flowCell = M.overlay?.querySelector<HTMLElement>(`[data-bel-id="${CSS.escape(cur.id)}"]`);
  if (flowCell) motionCellFlow(flowCell, exitedStatus(s));
  notifyUndo(t('「{name}」已标记为{status}', { name: cur.name, status: statusDisplay(s) }), () => {
    void (async () => {
      try {
        // B1：面板已关（closePanel 清 M.db）后撤销从盘重载，不误报「已被外部变更删除」
        if (!M.db) M.db = await loadDatabase();
        const now = itemById(it.id);
        if (!now) {
          notice(t('该物品已被外部变更删除，无法撤销'), 'warning');
          return;
        }
        now.current_status = prevStatus;
        now.status_at = prevStatusAt ?? null; // 撤销 = 回到旧状态，状态时刻一并回退
        // B4：恢复流转前封口快照（出离→出离撤销不丢原日期）；无快照且现值非空才清（避免写冗余 null）
        if (prevExit != null) now.exit_date = prevExit;
        else if (now.exit_date != null) now.exit_date = null;
        now.last_updated = new Date().toISOString();
        await saveAndRender();
        // func P3-8/深审批A：撤销 = 一次状态回转，补发 status 事件（favorites unarchive 先例）——
        // 复用既有 kind 契约（smartcat 文案层已有四态动词，「转卖」撤销记「你重新用起了《X》」），
        // 修复前行为流单向失真（记了转卖、无撤销记录）。写失败路径仍不发（catch 分支）
        emitDomainEvent('belongings', { kind: 'status', title: now.name, status: prevStatus });
        notice(t('已撤销，「{name}」回到{status}', { name: now.name, status: statusDisplay(prevStatus) }), 'success');
      } catch (e) {
        // 撤销写盘失败（H15）：内存已改必须从盘回滚，否则后续任意保存把未落盘的撤销补刀持久化
        notifySaveError(e, t('撤销状态'));
        M.db = await loadDatabase().catch(() => null);
        M.renderFn?.();
      }
    })();
  }, { type: 'restore' });
}

/** 行操作（specs → ItemAction：序列/图标/文案单源在 render.actionSpecs，onClick 行为在本侧） */
function buildActions(it: BelongingsItem, rebuild: () => void): ItemAction[] {
  return actionSpecs(it).map((sp) => ({
    icon: sp.icon,
    label: sp.label,
    keepOpen: sp.keepOpen,
    kind: sp.danger ? 'danger' : undefined,
    onClick: () => {
      if (sp.act === 'flow' && sp.status) {
        void (async () => {
          await applyFlowWithUndo(it, sp.status!);
          rebuild();
        })();
        return;
      }
      if (sp.act === 'edit') {
        openForm(it);
        return;
      }
      void deleteItem(it);
    },
  }));
}

/** 菜单/抽屉动作回调后按最新条目重建（条目可能已被替换，按 id 回查） */
function makeSheetRebuild(it: BelongingsItem): () => void {
  const rebuild = () => {
    const it2 = itemById(it.id);
    if (it2) refreshItemSheet(buildActions(it2, rebuild), sheetHeadEl(it2));
  };
  return rebuild;
}

function openRowMenuAt(it: BelongingsItem, x: number, y: number): void {
  const rebuild = makeSheetRebuild(it);
  openItemMenu(x, y, buildActions(it, rebuild), true, 'bz-bel-menu');
  // 复位残余 click 抑制（issue 198 同款 P1）：右键时序会置位 armed 吞下一次左键；右键无补发 click，直接复位
  resetItemMenuClickGuard();
}
function openMobSheet(it: BelongingsItem): void {
  const rebuild = makeSheetRebuild(it);
  openItemSheet(buildActions(it, rebuild), { sheetHead: sheetHeadEl(it) });
}

// ==================== 删除（eff E5 拍板落地：免确认直达 + notifyUndo 撤销链） ====================

/**
 * 可撤销删除免确认（core/notice.ts 效率整改 5 口径：接了 notifyUndo 的删除不走
 * openFlowDialog 二次确认——撤销兜底已覆盖误删风险，favorites 先例；本域删除按快照
 * 原样写回完全可逆，无不可逆销毁类操作，故全量免确认）。顺带消解 func P3-3
 * 「确认框在途时命令关面板 → 确认后静默 no-op」死端（确认框不复存在）。
 */
async function deleteItem(it: BelongingsItem): Promise<void> {
  if (!M.db) return;
  // 外部 modify 自动刷新会把 M.db 整体换新——按 id 校验当前库中存在
  if (!M.db.items[it.id]) {
    notice(t('该物品已被外部变更删除，列表已刷新'), 'warning');
    M.renderFn?.();
    return;
  }
  const snapshot = { ...M.db.items[it.id] };
  // 动效层：勾销——在旧 DOM 上演划线 + 卡面隐去（真渲染随后接管，货架 FLIP 补位）
  const strikeCell = M.overlay?.querySelector<HTMLElement>(`[data-bel-id="${CSS.escape(it.id)}"]`);
  if (strikeCell) motionCellStrike(strikeCell);
  delete M.db.items[it.id];
  closeBelDetail(); // 详情内删除：详情随之关闭
  // 写盘失败兜底（B5）：条目已在内存摘除，须回滚——否则后续任意保存把删除补刀持久化
  try {
    await saveAndRender();
  } catch (e) {
    M.db.items[snapshot.id] = snapshot;
    notifySaveError(e, t('删除物品'));
    M.db = await loadDatabase().catch(() => null);
    M.renderFn?.();
    return; // 失败路径不发领域事件、不弹撤销 toast
  }
  emitDomainEvent('belongings', { kind: 'delete', title: it.name });
  notifyUndo(t('已删除「{name}」', { name: it.name }), () => {
    void (async () => {
      try {
        if (!M.db) M.db = await loadDatabase(); // B1：面板已关后撤销从盘重载
        if (M.db.items[snapshot.id]) {
          notice(t('已存在同 id 物品（{id}），跳过恢复', { id: snapshot.id }), 'warning');
          return;
        }
        M.db.items[snapshot.id] = snapshot;
        await saveAndRender();
        notice(t('已恢复「{name}」', { name: snapshot.name }), 'success');
      } catch (e) {
        // 撤销写盘失败（H15）：内存已改必须从盘回滚，并明确提示
        notifySaveError(e, t('撤销删除'));
        M.db = await loadDatabase().catch(() => null);
        M.renderFn?.();
      }
    })();
  }, { type: 'restore' });
}

// ==================== 表单（记一笔 / 编辑；markup 单源 = render.belFormHtml） ====================

// 表单防丢（ticket 189，对照 favorites）：开表单时的全字段快照，脏表单关前 confirmDiscard

interface BelFormBaseline {
  name: string;
  cat: string;
  price: string;
  date: string;
  status: string;
  desc: string;
  exitDate: string;
  soldPrice: string;
}
let _belBaseline: BelFormBaseline | null = null;
/** 当前表单的编辑目标 id（null = 新建；H14：防叠开时区分「同一物品聚焦」与「另一物品误聚焦」） */
let _belFormTargetId: string | null = null;

function belFormStatusNow(mask: HTMLElement): string {
  return (mask.querySelector('[data-status].is-on') as HTMLElement | null)?.dataset.status || '';
}

function belFormDirty(): boolean {
  if (!_belBaseline) return false;
  // 表单壳已收编 core uiModal（issue 365 第 5 项）：popup 挂 bz-bel-form，字段都在其下
  const pop = document.querySelector('.bz-bel-form') as HTMLElement | null;
  if (!pop) return false;
  const g = (id: string) => (pop.querySelector(id) as HTMLInputElement | null)?.value ?? '';
  return (
    g('#bm-name') !== _belBaseline.name ||
    g('#bm-cat') !== _belBaseline.cat ||
    g('#bm-price') !== _belBaseline.price ||
    g('#bm-date') !== _belBaseline.date ||
    g('#bm-desc') !== _belBaseline.desc ||
    g('#bm-exitdate') !== _belBaseline.exitDate ||
    g('#bm-soldprice') !== _belBaseline.soldPrice ||
    belFormStatusNow(pop) !== _belBaseline.status
  );
}

/** 表单弹窗关闭句柄与遮罩引用（core uiModal；closeBelForm 统一走此单路径，companion 注销也要遮罩） */
let belFormClose: (() => void) | null = null;
let belFormMask: HTMLElement | null = null;

function closeBelForm(): void {
  _belBaseline = null;
  _belFormTargetId = null;
  if (belFormMask) unregisterSheetCompanion(belFormMask);
  belFormMask = null;
  // uiModal close（幂等）：遮罩与 ESC 层一并收，onClose 清句柄
  belFormClose?.();
  belFormClose = null;
}

function requestCloseBelForm(): void {
  // 第三个参数 = 皮肤类（issue 291）：confirmDiscard 的确认框同样是 body 弹窗，
  // 不传就与刚被它拦住的表单弹窗（.bz-bel-form 海报皮）两张脸
  if (belFormDirty()) confirmDiscard(() => closeBelForm(), undefined, 'bz-bel-flow-dialog');
  else closeBelForm();
}

export function openForm(it: BelongingsItem | null): void {
  // B8 防叠开：已有表单悬浮时聚焦既有表单直接返回——重复开会让模块级 _belBaseline 互踩、脏拦截失效。
  // H14：仅同一目标（同物品编辑 / 同为新建）才静默聚焦；目标是另一物品时明确提示，
  // 不再让 B 的编辑窗没开、内容可能填进 A
  const existing = document.querySelector('.bz-bel-form') as HTMLElement | null;
  if (existing) {
    const targetId = it?.id ?? null;
    if (_belFormTargetId === targetId) {
      (existing.querySelector('input, textarea') as HTMLInputElement | null)?.focus();
    } else {
      notice(t('已有打开的表单，请先保存或关闭后再编辑其他物品'), 'warning');
    }
    return;
  }
  // 命令路径（面板未开）先确保 db 已载（旧 addBelongingsItemCommand 语义）；B7：失败弹提示，不静默
  if (!M.db) {
    void loadDatabase()
      .then((db) => {
        M.db = db;
        openForm(it);
      })
      .catch((e: unknown) => {
        // cons P3-3：与主面板/报告入口同款 notifyActionError + 重试出口（三入口对称）
        notifyActionError(e, t('归物本数据加载'), { onRetry: () => openForm(it) });
      });
    return;
  }
  const init = belFormInit(it);
  // ESC 层先于 uiModal 入栈（弹窗层恒压主面板层）；表单可在面板未开时打开（命令路径）
  ensureBelongingsEsc();
  // 壳走 core uiModal 单源（issue 365 第 5 项）：遮罩创建/z 发号/遮罩点击关/ESC 关全归 uiModal，
  // 脏拦截经 requestClose 通道（遮罩点击/ESC → requestCloseBelForm，脏表单先弹放弃确认）
  const host = document.createElement('div');
  host.innerHTML = belFormHtml(it, currencyUnit());
  const { mask, close } = uiModal({
    content: host.firstElementChild as HTMLElement,
    className: 'bz-bel-form', // 海报卡皮挂 popup（.bz-overlay-popup.bz-bel-form），内容规则照旧
    requestClose: () => requestCloseBelForm(),
    onClose: () => { belFormClose = null; },
  });
  belFormClose = close;
  belFormMask = mask;
  _belFormTargetId = it?.id ?? null;
  mountIcons(mask);
  motionFormIn(mask); // 动效层：填入库单（标题与字段接力落纸）
  // 编辑自抽屉：companion 防误关
  const sheetOpen = !!document.querySelector('.bz-item-sheet-mask');
  if (it && sheetOpen) registerSheetCompanion(mask);

  // 防丢基线（ticket 189）：开表单时的全字段快照（初值口径与 belFormHtml 同源）
  _belBaseline = {
    name: it?.name ?? '',
    cat: init.catVal,
    price: init.priceVal,
    date: init.dateVal,
    status: it?.current_status || newItemStatus(),
    desc: init.descVal,
    exitDate: init.exitDateVal,
    soldPrice: init.soldPriceVal,
  };

  // 分类搜索联想（组件库 uiSuggest，issue 203）+ 表单图标状态（issue 231/ADR-0102）：
  // 候选 = 历史分类（在前）+ 分类表（在后，issue 488——表直接作下拉，模态选择器退役）；
  // 点选带图标（历史记档 > 表内）；表未下载 = 纯历史模式，加载失败不阻断手填。
  const catInput = mask.querySelector('#bm-cat') as HTMLInputElement;
  let formIcon: string | null = it?.icon || null;
  const iconChip = mask.querySelector('#bm-icon') as HTMLElement;
  // 未设图标时的占位图标（中性、可点；不落进条目）——钮常驻，点开图标选择面板手动更换
  const PLACEHOLDER_ICON = 'image-plus';
  const drawIconChip = () => {
    iconChip.replaceChildren();
    iconChip.appendChild(uiIconSpan(formIcon || PLACEHOLDER_ICON));
    iconChip.classList.toggle('is-empty', !formIcon);
  };
  drawIconChip();
  iconChip.addEventListener('click', () => {
    openIconPicker({
      current: formIcon,
      onPick: (name) => { formIcon = name; drawIconChip(); },
    });
  });
  const historyIconOf = (cat: string): string => (M.db?.categoryIcons?.[cat] as string) || '';
  let catSrc = buildCatSuggest(M.db?.categories ?? [], historyIconOf, null);
  void loadCategoryTable(getApp())
    .then((t) => { if (t) catSrc = buildCatSuggest(M.db?.categories ?? [], historyIconOf, t); })
    .catch(() => { /* 表读取失败 → 保持纯历史候选（下载走设置页，此处不联网） */ });
  uiSuggest({
    anchor: catInput,
    source: () => catSrc.list,
    max: 60,
    iconOf: (raw: string) => {
      // 展示走 displayIconOf（历史无记档时兜底 tag）；点选落值走真实图标，兜底不写进物品
      const name = catSrc.displayIconOf(raw) || historyIconOf(raw);
      return name ? uiIconSpan(name) : '';
    },
    keywordsOf: (raw: string) => catSrc.keywordsOf(raw),
    hintOf: (raw: string) => catSrc.aliasHintOf(raw),
    onPick: (raw: string) => {
      const name = catSrc.iconOf(raw) || historyIconOf(raw);
      if (name) { formIcon = name; drawIconChip(); }
    },
  });
  // 状态单选（平铺胶囊，markup = render.statusPickHtml）；出离态展开出离记录行（ADR-0089）
  const statusPick = mask.querySelector('#bm-status') as HTMLElement;
  const exitRow = mask.querySelector('#bm-exit') as HTMLElement;
  const soldField = mask.querySelector('#bm-soldfield') as HTMLElement;
  let curStatus = it?.current_status || newItemStatus();
  const syncExitRow = () => {
    const exited = exitedStatus(curStatus);
    exitRow.hidden = !exited;
    soldField.hidden = curStatus !== STATUS.sold.label;
  };
  const drawStatus = () => {
    statusPick.innerHTML = statusPickHtml(curStatus);
    mountIcons(statusPick);
    statusPick.querySelectorAll('[data-status]').forEach((b) => b.addEventListener('click', () => {
      curStatus = (b as HTMLElement).dataset.status as string;
      drawStatus();
    }));
    syncExitRow();
  };
  drawStatus();

  const errEl = mask.querySelector('#bm-err') as HTMLElement;
  const fail = (msg: string) => { errEl.textContent = msg; };
  const saveBtn = mask.querySelector('#bm-save') as HTMLButtonElement;
  // 保存防重入（对齐 favorites：双击/连点不并发双写——ticket 141 通病 4）
  let saving = false;

  // AI 归类（issue 231/ADR-0102）：按名称建议分类 + 图标；未配置/失败内联降级，不阻塞手填
  const aiBtn = mask.querySelector('#bm-ai') as HTMLButtonElement;
  aiBtn.addEventListener('click', () => {
    if (aiBtn.disabled) return;
    const aiName = (mask.querySelector('#bm-name') as HTMLInputElement).value.trim();
    if (!aiName) { fail(t('先填物品名称，AI 才能归类')); return; }
    aiBtn.disabled = true;
    aiBtn.classList.add('is-busy');
    void (async () => {
      try {
        const sug = await aiSuggestCategory(aiName, M.db?.categories?.slice(0, 40) ?? []);
        catInput.value = sug.category;
        formIcon = sug.icon;
        drawIconChip();
        errEl.textContent = '';
      } catch (e: any) {
        fail(t('AI 归类失败：{message}', { message: e?.message || t('未知错误') }));
      } finally {
        aiBtn.disabled = false;
        aiBtn.classList.remove('is-busy');
      }
    })();
  });

  // 取消 → 脏拦截（遮罩点击关闭已归 uiModal requestClose 通道，不再自挂 mousedown）
  mask.querySelector('[data-bm-cancel]')?.addEventListener('click', () => requestCloseBelForm());
  saveBtn.addEventListener('click', () => {
    if (saving) return;
    const name = (mask.querySelector('#bm-name') as HTMLInputElement).value.trim();
    const price = parseFloat((mask.querySelector('#bm-price') as HTMLInputElement).value);
    const date = (mask.querySelector('#bm-date') as HTMLInputElement).value;
    if (!name) { fail(t('请输入物品名称')); return; }
    // 价格校验（func P3-6/深审批A）：非有限值（Infinity 粘贴）与超上限（1e308 一类科学
    // 计数法会把 Math.round(price*100) 变 Infinity → JSON 落盘 null → 读回 0 静默丢值）
    // 一律拦截，人话提示
    if (!Number.isFinite(price) || price < 0) { fail(t('请输入有效的价格')); return; }
    if (price > MAX_PRICE) { fail(t('价格超出可记录范围（上限一万亿），请检查是否多输了几位')); return; }
    if (!date) { fail(t('请选择购买日期')); return; }
    // 分类校验（func P3-7/深审批A）：编辑清空与新增同口径——去掉 `|| init.catVal` 静默回填，
    // 清空即 fail 提示（修复前「我明明删了」的静默回填困惑点）
    const category = catInput.value.trim();
    if (!category) { fail(t('请选择或输入分类')); return; }
    // 出离字段（ADR-0089）：转卖售价可选但填了必须合法
    const exited = exitedStatus(curStatus);
    const exitVal = exited ? (mask.querySelector('#bm-exitdate') as HTMLInputElement).value : '';
    // 出离日期倒挂校验（H16）：早于购买日期会让「陪伴 N 天」与日均成本分母口径失真，保存前拦下
    const exitDate = exited ? (exitVal || todayStr()) : '';
    if (exitDate && exitDate < date) {
      fail(t('出离日期不能早于购买日期'));
      return;
    }
    const soldRaw = curStatus === STATUS.sold.label ? (mask.querySelector('#bm-soldprice') as HTMLInputElement).value.trim() : '';
    let soldPrice: number | null = null;
    if (soldRaw !== '') {
      const sp = parseFloat(soldRaw);
      if (!Number.isFinite(sp) || sp < 0) { fail(t('请输入有效的售价')); return; }
      if (sp > MAX_PRICE) { fail(t('售价超出可记录范围（上限一万亿），请检查是否多输了几位')); return; }
      soldPrice = Math.round(sp * 100) / 100;
    }
    const desc = (mask.querySelector('#bm-desc') as HTMLTextAreaElement).value.trim();
    saving = true;
    saveBtn.disabled = true;
    saveBtn.textContent = t('保存中…');
    void (async () => {
      try {
        // B1：面板可能已在表单开启期间被遮罩点击关闭（closePanel 清 M.db）——按需从盘重载，
        // 不然编辑路径按 id 重取落空误报「已被外部变更删除」、新增路径直接「数据库未加载」
        if (!M.db) M.db = await loadDatabase();
        if (it) {
          // 外部 modify 自动刷新会把 M.db 整体换新——保存前按 id 从当前库重取，防旧引用改动静默丢失
          const cur = itemById(it.id);
          if (!cur) {
            notice(t('该物品已被外部变更删除，本次保存未写入'), 'warning');
            closeItemMenu();
            closeBelForm(); // uiModal 单一关闭路径（companion/基线/遮罩一并收）
            return;
          }
          const snapshot = { ...cur };
          cur.name = name;
          cur.category = category;
          cur.icon = formIcon;
          cur.purchase_price = Math.round(price * 100) / 100;
          cur.purchase_date = date;
          cur.current_status = curStatus;
          if (snapshot.current_status !== curStatus) cur.status_at = new Date().toISOString();
          cur.description = desc;
          // 出离字段（ADR-0089）：只在出离态写值；退出出离态且旧值存在才清（避免给老记录写冗余 null）
          if (exited) cur.exit_date = exitDate;
          else if (cur.exit_date != null) cur.exit_date = null;
          if (curStatus === STATUS.sold.label) cur.sold_price = soldPrice;
          else if (cur.sold_price != null) cur.sold_price = null; // 丢弃/在用态无售价语义
          cur.last_updated = new Date().toISOString();
          await saveAndRender();
          // 详情开着（编辑来源 = 详情弹窗）→ 按当前详情 id 就地重建（批B 修复2）：
          // openBelDetail 开头 closeBelDetail，保存后详情头行/徽章/流转条不再残留旧数据
          if (document.querySelector('.bz-bel-detail')) {
            const redrew = itemById(it.id);
            if (redrew) openBelDetail(redrew);
          }
          // 审查修复批（issue 356）：报告持一次性快照，开着时保存后就地重开刷新（openBelReport 重入语义）
          if (isBelReportOpen()) void openBelongingsReportView();
          // 动效层：编辑里改了状态 = 一次换牌（与右键流转同款，出库偏灰、回库偏橙）
          if (snapshot.current_status !== curStatus) {
            const editCell = M.overlay?.querySelector<HTMLElement>(`[data-bel-id="${CSS.escape(cur.id)}"]`);
            if (editCell) motionCellFlow(editCell, exitedStatus(curStatus));
          }
          emitDomainEvent('belongings', { kind: 'edit', title: name, changes: belongingsEditChanges(snapshot, cur) });
        } else {
          if (!M.db) throw new Error(t('数据库未加载'));
          const newItem: BelongingsItem = {
            // id 拼随机后缀（H18）：裸 Date.now() 同毫秒两条（批量导入等）会互相覆盖
            id: 'item_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8),
            name,
            category,
            purchase_price: Math.round(price * 100) / 100,
            purchase_date: date,
            current_status: curStatus,
            description: desc,
            created_date: new Date().toISOString(),
            last_updated: new Date().toISOString(),
            status_at: new Date().toISOString(),
            ...(exited ? { exit_date: exitDate } : {}),
            ...(curStatus === STATUS.sold.label ? { sold_price: soldPrice } : {}),
            ...(formIcon ? { icon: formIcon } : {}),
          };
          M.db.items[newItem.id] = newItem; // 用当前库（外部 modify 换新后旧 db 引用会丢写）
          await saveAndRender();
          // 动效层：盖章——新件入库，印圈一压（卡片上浮由 FLIP「新入列」分支给出）
          const newCell = M.overlay?.querySelector<HTMLElement>(`[data-bel-id="${CSS.escape(newItem.id)}"]`);
          if (newCell) motionCellStamp(newCell);
          // 审查修复批（issue 356）：报告开着时空态「记一笔」保存后就地刷新（旧快照仍显示空）
          if (isBelReportOpen()) void openBelongingsReportView();
          emitDomainEvent('belongings', { kind: 'add', item: newItem });
        }
        closeItemMenu();
        closeBelForm(); // 统一关闭单路径（cons⑩ 收口：原手工五连不置 belFormMask=null，模块级滞留已关遮罩引用）
      } catch (e: any) {
        notifySaveError(e);
        saving = false;
        saveBtn.disabled = false;
        saveBtn.textContent = it ? t('保存') : t('添加');
      }
    })();
  });
  // 键盘提交（批B 修复5，eff E1）：core bindFormSubmit——Ctrl/⌘+Enter 恒提交、单行 input 纯 Enter 提交
  // （textarea 换行放行、uiSuggest 回填不双发口径内建，diary/password-vault 同款）；
  // saving 防重入由上方 click handler 自担。原域内 100ms setTimeout 强制聚焦已删（批B 修复3）：
  // 自绘时代遗留，移动端绕过 uiModal 防软键盘口径（focus-trap 跳过 input/textarea）唤起软键盘，
  // 桌面首焦点已由 uiModal firstFocusable 接管（首个可交互即 #bm-name，语义不变）
  bindFormSubmit(mask, () => saveBtn.click());
}

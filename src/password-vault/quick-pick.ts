/**
 * 快速取密轻量选择器（password-vault 域；命令 bz-password-vault-gen「快速取密」专用，
 * ADR-0158 统一流：自 encrypt/pw-picker.ts 移植升级）。
 * 复用 path-picker 范式（createOverlay + escManager 层级 + 搜索即时过滤）：
 * 搜索框 + 现有密码条目行（平台/账号）fuzzy 过滤（连续子串优先、子序列兜底），
 * **顶部固定「生成新密码」选项**（不受过滤影响，恒在首位）——选中现有条目回调复制，
 * 选「生成新」回调生成；复制与 60s 自动清空由调用方执行（本模块不碰剪贴板内容）。
 * z-index 动态发号（ADR-0067）：每次打开新建 DOM，创建即显示，谁后开谁在上。
 */
import { createOverlay } from '../core/dom';
import { escManager } from '../core/esc-manager';
import { t } from '../i18n';
import { motionQuickPickIn, motionQpPick } from './motion';
import type { PasswordVaultEntry } from './data';

/** 选中动作：现有条目（复制该密码）| 生成新（按设置生成并复制） */
export type QuickPickAction =
  | { type: 'entry'; entry: PasswordVaultEntry }
  | { type: 'generate' };

/**
 * fuzzy 匹配得分（大小写不敏感）：未命中 -1；
 * 连续子串命中 = 高分段（越靠前越高）；子序列命中 = 普通段（fuzzy 容错）。
 */
export function fuzzyScore(hay: string, query: string): number {
  if (!query) return 0;
  const h = (hay || '').toLowerCase();
  const q = query.toLowerCase();
  const idx = h.indexOf(q);
  if (idx >= 0) return 1000 - idx; // 连续子串：位置越靠前分越高
  let hi = 0;
  for (let qi = 0; qi < q.length; qi++) {
    hi = h.indexOf(q[qi], hi);
    if (hi === -1) return -1;
    hi++;
  }
  return 100; // 子序列命中（如 "gh" 命中 "GitHub"）
}

/** fuzzy 过滤 + 排序（得分降序，平分按创建时间倒序）：返回命中条目（不含得分） */
export function fuzzyFilterEntries(
  entries: PasswordVaultEntry[],
  query: string
): PasswordVaultEntry[] {
  const hits: Array<{ e: PasswordVaultEntry; score: number }> = [];
  for (const e of entries) {
    const score = Math.max(
      fuzzyScore(e.platform || '', query),
      fuzzyScore(e.account || '', query),
      fuzzyScore(e.note || '', query)
    );
    if (score >= 0) hits.push({ e, score });
  }
  hits.sort((a, b) => b.score - a.score || (b.e.createdAt || '').localeCompare(a.e.createdAt || ''));
  return hits.map((h) => h.e);
}

/** 渲染上限（密码条目量级远小于目录树，一般触不到；超出提示缩关键词） */
const LIMIT = 100;

let currentMask: HTMLElement | null = null;
let currentPopup: HTMLElement | null = null;
let currentHandle: { unregister: () => void } | null = null;
let focusTimer: number | null = null;

/** 关闭当前快速取密选择器（无则静默；取消语义：不回调 onPick） */
export function closePasswordQuickPicker(): void {
  if (currentMask) {
    currentMask.remove();
    currentMask = null;
  }
  if (currentPopup) {
    currentPopup.remove();
    currentPopup = null;
  }
  if (currentHandle) {
    currentHandle.unregister();
    currentHandle = null;
  }
  if (focusTimer !== null) {
    window.clearTimeout(focusTimer);
    focusTimer = null;
  }
}

/**
 * 打开快速取密选择器（幂等：已开先关）。onPick 在选择器关闭后回调选中动作，
 * 复制与 60s 自动清空由调用方执行（copySensitiveWithFallback 已收口 core/utils，issue 365）。
 * 顶部固定「生成新密码」项不受过滤影响；无命中时列表只剩该项（ADR-0158 口径：搜到即复制、
 * 无命中生成）。
 */
export function openPasswordQuickPicker(
  entries: PasswordVaultEntry[],
  onPick: (action: QuickPickAction) => void
): void {
  closePasswordQuickPicker();
  const { mask, popup } = createOverlay({
    maskId: 'bz-password-vault-qp-mask',
    popupId: 'bz-password-vault-qp-popup',
    width: 'min(calc(100vw - 32px), 420px)',
    maxWidth: 420,
    onMaskClick: () => closePasswordQuickPicker(),
  });
  currentMask = mask;
  currentPopup = popup;
  popup.classList.add('bz-password-vault-qp');
  popup.style.height = 'min(420px, 72vh)'; // 功能性几何（铁律 8：视觉收敛 CSS，尺寸内联）

  const head = document.createElement('div');
  head.className = 'bz-password-vault-qp-head';
  const title = document.createElement('h3');
  title.className = 'bz-password-vault-qp-title';
  title.textContent = t('快速取密');
  head.appendChild(title);

  const search = document.createElement('input');
  search.type = 'text';
  search.className = 'bz-input bz-password-vault-qp-search'; // 输入基线走样式库 .bz-input；域内类只管弹窗内边距
  search.placeholder = t('搜索平台 / 账号，或选「生成新密码」…');
  search.spellcheck = false;
  search.setAttribute('aria-label', t('搜索密码条目或生成新密码'));

  const listEl = document.createElement('div');
  // 呈报#12-P3：listbox 语义（行 = option，活动行经 aria-activedescendant 播报）
  listEl.className = 'bz-password-vault-qp-list';
  listEl.setAttribute('role', 'listbox');

  // 状态：过滤结果 + 键盘活动行（0 = 顶部「生成新」，1..n = 命中条目）
  const state: { hits: PasswordVaultEntry[]; active: number } = { hits: [], active: 0 };

  const setActive = (i: number): void => {
    // 活动行总跨度 = 1（生成新）+ 渲染段命中数（深审新-3：钳到 LIMIT，键盘活动行与渲染段
    // 一致——超量命中时 ↑/↓ 不得选中「从未渲染」的条目）
    const total = 1 + Math.min(state.hits.length, LIMIT);
    state.active = Math.max(0, Math.min(total - 1, i));
    const items = listEl.querySelectorAll('.bz-popover-item');
    items.forEach((el, k) => {
      el.classList.toggle('is-on', k === state.active);
      el.setAttribute('aria-selected', k === state.active ? 'true' : 'false');
    });
    // 呈报#12-P3：活动行 id 同步给 listbox（读屏 aria-activedescendant 播报）
    const on = listEl.querySelector('.bz-popover-item.is-on');
    if (on) {
      if (!on.id) on.id = 'bz-password-vault-qp-opt-' + state.active;
      listEl.setAttribute('aria-activedescendant', on.id);
    }
    listEl.querySelector('.bz-popover-item.is-on')?.scrollIntoView({ block: 'nearest' });
  };

  /** 顶部固定项：生成新密码（不受过滤影响，恒在首位） */
  const buildGenerateRow = (): HTMLElement => {
    const row = document.createElement('div');
    row.className = 'bz-popover-item';
    row.setAttribute('role', 'option');
    const mid = document.createElement('div');
    mid.className = 'mid';
    const pl = document.createElement('div');
    pl.className = 'pl';
    pl.textContent = t('生成新密码');
    const ac = document.createElement('div');
    ac.className = 'ac';
    ac.textContent = t('按设置的长度与字符集随机生成');
    mid.appendChild(pl);
    mid.appendChild(ac);
    const key = document.createElement('span');
    key.className = 'key';
    key.textContent = t('Enter 生成');
    row.appendChild(mid);
    row.appendChild(key);
    // 呈报#12-P3：mousedown 圈闭——按下行不把焦点从搜索框抢走（选择仍由 click 完成）
    row.addEventListener('mousedown', (e) => e.preventDefault());
    row.addEventListener('click', () => {
      motionQpPick(row); // 动效层：金光抽出（覆层独立于选择器生命周期，先关后散互不拖拽）
      closePasswordQuickPicker();
      onPick({ type: 'generate' });
    });
    return row;
  };

  const renderList = (): void => {
    // 逐键收紧关键词时记住当前选中（active>0 时 active-1 即命中下标；0 = 生成新，无保持需求）
    const prevId = state.active > 0 ? state.hits[state.active - 1]?.id : undefined;
    listEl.innerHTML = '';
    state.hits = fuzzyFilterEntries(entries, search.value.trim());
    listEl.appendChild(buildGenerateRow());
    // 活动行默认落点（深审新-1，ADR-0158「搜到即复制、无命中生成」）：命中非空 → 首个命中项
    // （Enter 直接复制，不再误触「生成新」；空查询时命中=全库，同口径落首个条目）；
    // 命中为空（空库/关键词无命中）才落顶部「生成新」。上个选中项仍在命中里则保持不动
    // （逐键收紧不丢选中）
    const prevIdx = prevId ? state.hits.findIndex((d) => d.id === prevId) : -1;
    state.active = state.hits.length ? (prevIdx >= 0 ? prevIdx + 1 : 1) : 0;
    if (state.hits.length) {
      const shown = state.hits.slice(0, LIMIT);
      shown.forEach((d, i) => {
        const row = document.createElement('div');
        row.className = 'bz-popover-item';
        row.setAttribute('role', 'option');
        const mid = document.createElement('div');
        mid.className = 'mid';
        const pl = document.createElement('div');
        pl.className = 'pl';
        pl.textContent = d.platform || t('(无平台)');
        const ac = document.createElement('div');
        ac.className = 'ac';
        ac.textContent = d.account || t('(无账号)');
        mid.appendChild(pl);
        mid.appendChild(ac);
        const key = document.createElement('span');
        key.className = 'key';
        key.textContent = t('Enter 复制');
        row.appendChild(mid);
        row.appendChild(key);
        // 呈报#12-P3：同上，行按下不抢焦点
        row.addEventListener('mousedown', (e) => e.preventDefault());
        row.addEventListener('click', () => {
          motionQpPick(row); // 动效层：金光抽出（同上）
          closePasswordQuickPicker();
          onPick({ type: 'entry', entry: d });
        });
        listEl.appendChild(row);
      });
      if (state.hits.length > LIMIT) {
        const more = document.createElement('div');
        more.className = 'bz-popover-empty';
        more.textContent = t('已显示前 {limit} 条（共 {total} 条命中），请输入关键词缩小范围', { limit: LIMIT, total: state.hits.length });
        listEl.appendChild(more);
      }
    } else if (entries.length) {
      const empty = document.createElement('div');
      empty.className = 'bz-popover-empty';
      empty.textContent = t('没有匹配的密码条目');
      listEl.appendChild(empty);
    }
    setActive(state.active);
  };

  search.addEventListener('input', () => renderList());
  // 键盘：↑/↓ 换活动行（含顶部「生成新」），Enter 走活动行，Esc 走 escManager 层。
  // 呈报#12-P3（键盘圈闭）：监听挂弹窗容器而非搜索框——焦点出框（Tab 移出/点过列表空白）
  // 后 ↑↓/Enter 依然生效；可打印字符自动把焦点领回搜索框继续输入，全程焦点不丢。
  popup.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      setActive(state.active + (e.key === 'ArrowDown' ? 1 : -1));
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      if (state.active === 0) {
        closePasswordQuickPicker();
        onPick({ type: 'generate' });
        return;
      }
      const d = state.hits[state.active - 1];
      if (d) {
        closePasswordQuickPicker();
        onPick({ type: 'entry', entry: d });
      }
      return;
    }
    // 焦点不在搜索框时来了可打印字符 → 领回搜索框让字符正常落入（不拦截默认行为）
    if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey && document.activeElement !== search) {
      search.focus();
    }
  });

  popup.append(head, search, listEl);
  document.body.appendChild(mask);
  document.body.appendChild(popup);
  mask.style.display = 'block';
  popup.style.display = 'flex';

  currentHandle = escManager.register('bz-password-vault-qp', {
    isVisible: () => !!currentMask,
    close: () => closePasswordQuickPicker(),
  });
  renderList();
  motionQuickPickIn(popup); // 动效层：选择器弹入 + 行接力（在 renderList 之后才有行可揭）
  // 打开聚焦搜索框（30ms 等 DOM 挂载，与 path-picker 同范式）
  focusTimer = window.setTimeout(() => {
    focusTimer = null;
    if (mask.isConnected) search.focus();
  }, 30);
}

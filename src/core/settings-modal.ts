/**
 * 通用设置弹窗（ADR-0009 域设置弹窗）：各功能主面板右上角 ⚙️ 打开的功能专属设置弹窗。
 * 单例管理：同一时刻至多一个设置弹窗；重复调用先关闭旧弹窗（toggle 语义）。
 * 结构：mask + popup（标题栏 + 可滚动设置区），点击遮罩 / Esc 关闭（不放右上角关闭按钮）。
 * 内容入口（ticket 131，ADR-0064）：`schema`（声明式渲染器 renderSettingsInto）。未挂任何
 * .setting-item 时显示空态。
 * 重设计（2026-08 用户拍板方案 A 分组卡片）：schema 内可用分组卡片
 * 「分组卡片」（原生图标+组名+项数徽标头 + 设置项体）；弹窗打开后徽标自动回填。
 * 焦点管理（UX 整改 37）：打开聚焦弹窗内首个可交互设置项（跳过隐藏项；
 * 移动端再跳过 input/textarea，避免弹软键盘遮挡并聚焦到按钮/开关/下拉），
 * 关闭（遮罩/Esc/被顶替）还原焦点到触发元素；popup 挂 role="dialog" aria-modal="true"。
 */
import { Setting, setIcon } from 'obsidian';
import { createOverlay } from './dom';
import { escManager } from './esc-manager';
import { isMobileEnv } from './mobile';
import { renderSettingsInto } from './settings-schema';
import { trapFocus } from './ui/focus-trap';
import type { SettingsSchema } from './settings-schema';
import { t } from '../i18n/strings';

/** 弹窗内可交互元素选择器（读屏/焦点管理的通用口径） */
const FOCUSABLE_SELECTOR = 'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])';

export interface SettingsModalOptions {
  /** 弹窗标题，如「书库设置」 */
  title: string;
  /** 声明式设置 schema（ADR-0064，唯一内容入口） */
  schema?: SettingsSchema;
  /** 空态主文案（无设置项时显示；归物本/收藏本用） */
  emptyText?: string;
  /** 空态二级说明 */
  emptyDesc?: string;
  /** 弹窗最大宽度 px（默认 400；分组卡片方案建议 520 更透气） */
  maxWidth?: number;
  /**
   * 关闭回调：遮罩点击 / Esc / 被新弹窗顶替时触发（dispose 后调用一次）。
   * 域内用它复位打开时置位的状态（如 smartcat 的交互锁——否则移动端长按开设置
   * 再关闭后，isSettingsOpen 卡在 true，拖拽永久失效）。
   */
  onClose?: () => void;
}

/** 建「分组卡片」：head（原生图标+组名+项数徽标）+ body（挂 Setting），返回 body。
 *  icon 为 lucide 原生图标名（setIcon 渲染，如 folder-open/eye/monitor/smartphone）。
 *  项数徽标由 openSettingsModal 在 build 后统一回填（隐藏项不计）；
 *  动态显隐后可调 refreshSettingsGroupCounts 手动刷新。 */
export function createSettingsGroup(container: HTMLElement, opts: { icon: string; name: string }): HTMLElement {
  const group = document.createElement('div');
  group.className = 'bz-settings-group';
  const head = document.createElement('div');
  head.className = 'bz-settings-group-head';
  const icon = document.createElement('span');
  icon.className = 'bz-settings-group-icon';
  setIcon(icon, opts.icon);
  const name = document.createElement('span');
  name.className = 'bz-settings-group-name';
  name.textContent = opts.name;
  const count = document.createElement('span');
  count.className = 'bz-settings-group-count';
  count.textContent = t('0 项');
  head.append(icon, name, count);
  const body = document.createElement('div');
  body.className = 'bz-settings-group-body';
  group.append(head, body);
  container.appendChild(group);
  return body;
}

/** 设置项是否不可见：自身或任一祖先挂 bz-setting-hidden / 内联 display none（review 做题家容器、番茄钟自定义行等动态隐藏场景）。 */
function isItemHidden(el: HTMLElement): boolean {
  let cur: HTMLElement | null = el;
  while (cur && cur !== document.body) {
    if (cur.classList.contains('bz-setting-hidden')) return true;
    if (cur.style.display === 'none') return true;
    cur = cur.parentElement;
  }
  return false;
}

/** 回填分组卡片项数徽标（实际可见设置项数；隐藏项与纯操作行不计）。幂等；导出供域内动态显隐后刷新。
 *  纯操作行（如「添加监听文件夹」按钮行）复用 .setting-item 布局但非设置项，约定挂 bz-setting-action-row 豁免。
 *  计数为 0 的组（纯自定义内容组，如 smartcat 皮肤网格）隐藏徽标，避免出现「0 项」。 */
export function refreshSettingsGroupCounts(content: HTMLElement): void {
  content.querySelectorAll('.bz-settings-group').forEach((g) => {
    const body = g.querySelector('.bz-settings-group-body');
    const countEl = g.querySelector('.bz-settings-group-count') as HTMLElement | null;
    if (!body || !countEl) return;
    const n = [...body.querySelectorAll('.setting-item')].filter((el) => {
      const h = el as HTMLElement;
      return !h.classList.contains('bz-setting-action-row') && !isItemHidden(h);
    }).length;
    countEl.textContent = t('{n} 项', { n });
    // 功能性显隐（铁律 8 允许）：0 项组隐藏徽标
    countEl.style.display = n > 0 ? '' : 'none';
  });
}

/**
 * 移动端两行式标注（ticket 128，ADR-0061）：控件区（.setting-item-control）含 ≥2 个子元素的
 * 设置行挂 .bz-setting-split 类（如「搜索框 + 下拉」等组合控件），纯 CSS 在窄视口拆成两行
 * （名称+描述一行、控件区一行并允许内部折行）；单控件行（开关/下拉/单按钮）不挂类保持原生。
 * ticket 133：路径设置行（.bz-path-picker-setting-row）直接跳过——空态控件区为「按钮 + chips 容器」
 * 两个子元素，按计数会被误标两行式；其移动端单行由兜底类 CSS 保证（src/core/styles.css）。
 * 实现口径：不依赖 `:has()`（顾虑 Obsidian 移动端 WebView 兼容性），由 JS 在 build 后遍历挂类
 * （ADRs 对票二选一中选了挂类方案）。调用点：域设置弹窗 build 后（本模块）、主设置页 display
 * 末尾（main.ts BzSettingTab）、动态重渲染处按需调用（如第二大脑自动双链明细）。
 * 幂等：可对同一容器重复调用。类名仅 bz JS 挂载，原生非 bz 设置行不落类，天然不误伤。
 */
export function markSettingSplitRows(container: HTMLElement): void {
  container.querySelectorAll('.setting-item').forEach((el) => {
    if ((el as HTMLElement).classList.contains('bz-path-picker-setting-row')) return;
    const ctl = (el as HTMLElement).querySelector('.setting-item-control');
    (el as HTMLElement).classList.toggle('bz-setting-split', !!ctl && ctl.children.length >= 2);
  });
}

let currentModal: { mask: HTMLElement; popup: HTMLElement; dispose: () => void; onClose?: () => void } | null = null;

/** 关闭当前设置弹窗（无则静默）；触发该弹窗的 onClose（至多一次） */
export function closeSettingsModal(): void {
  if (currentModal) {
    const m = currentModal;
    currentModal = null;
    // 新-1：浏览器对「从 DOM 移除聚焦元素」不派发 blur——防抖窗口内 ESC/程序化关闭会静默丢编辑。
    // 关闭前主动 blur 弹窗内聚焦元素，触发文本行的失焦 commit（立即落盘）
    const active = document.activeElement;
    if (active instanceof HTMLElement && m.popup.contains(active)) active.blur();
    m.dispose();
    m.onClose?.();
  }
}

/** 打开域设置弹窗（幂等：已开先关） */
export function openSettingsModal(opts: SettingsModalOptions): void {
  closeSettingsModal();
  // 打开前记录焦点归属，关闭时还原（被顶替/遮罩/Esc 均走 dispose）
  const prevActive = document.activeElement;

  const { mask, popup } = createOverlay({
    maskId: 'bz-settings-modal-mask',
    popupId: 'bz-settings-modal-popup',
    // z-index 动态发号（ADR-0067）：原静态层规家族表随动态层级制退役，
    // 全站规则只有一条——谁后显示谁在上（settings-modal 每次打开新建 DOM，创建即显示）
    maxWidth: opts.maxWidth,
    onMaskClick: () => closeSettingsModal(),
  });

  const header = document.createElement('div');
  header.className = 'bz-settings-header';
  const title = document.createElement('h3');
  title.className = 'bz-settings-title';
  title.textContent = opts.title;
  // 不放右上角关闭按钮（用户拍板 2026-08：弹窗不放关闭按钮，靠遮罩 + ESC，与主窗口规范一致）
  header.appendChild(title);

  const content = document.createElement('div');
  content.className = 'bz-settings-content';

  // ADR-0064 声明式渲染路径：渲染器内部完成徽标回填/两行式标注/显隐求值
  renderSettingsInto(content, opts.schema ?? { groups: [] });

  // 空态：无任何「可见设置项」（隐藏项/纯操作行不抑制空态——对齐 refreshSettingsGroupCounts 口径；
  // 归物本/收藏本等仅移动端组或空 schema 的域，桌面端照常显示空态文案）
  const hasVisibleItem = Array.from(content.querySelectorAll<HTMLElement>('.setting-item')).some(
    (el) => !el.classList.contains('bz-setting-action-row') && !isItemHidden(el)
  );
  if (!hasVisibleItem) {
    content.innerHTML = '';
    const empty = document.createElement('div');
    empty.className = 'bz-settings-empty';
    empty.textContent = opts.emptyText || t('暂无设置项');
    if (opts.emptyDesc) {
      const desc = document.createElement('div');
      desc.className = 'bz-settings-empty-desc';
      desc.textContent = opts.emptyDesc;
      empty.appendChild(desc);
    }
    content.appendChild(empty);
  }

  popup.appendChild(header);
  popup.appendChild(content);
  document.body.appendChild(mask);
  document.body.appendChild(popup);
  mask.style.display = 'block';
  popup.style.display = 'flex';
  // UX 整改 37：读屏语义——弹窗容器为 dialog 模态（挂载后设置）
  popup.setAttribute('role', 'dialog');
  popup.setAttribute('aria-modal', 'true');
  // 聚焦首个可交互设置项：跳过隐藏项（bz-setting-hidden / 内联 display none）；
  // 移动端再跳过 input/textarea（避免弹软键盘遮挡，仅聚焦按钮/开关/下拉）
  const firstFocusable = Array.from(popup.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).find((el) => {
    if (isItemHidden(el)) return false;
    if (isMobileEnv()) {
      const tag = el.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return false;
    }
    return true;
  });
  if (firstFocusable) firstFocusable.focus();

  // 焦点圈闭（效率整改 6）：Tab 循环钳制在弹窗内，不再跑到被遮罩盖住的背景上
  const releaseFocusTrap = trapFocus(popup);

  const handle = escManager.register('bz-settings-modal', {
    isVisible: () => !!currentModal,
    close: () => closeSettingsModal(),
  });
  currentModal = {
    mask,
    popup,
    onClose: opts.onClose,
    dispose: () => {
      releaseFocusTrap();
      mask.remove();
      popup.remove();
      handle.unregister();
      // 关闭后还原焦点到触发元素（元素仍连接时；被外部清理时跳过）
      if (prevActive && prevActive instanceof HTMLElement && prevActive.isConnected) {
        prevActive.focus();
      }
    },
  };
}

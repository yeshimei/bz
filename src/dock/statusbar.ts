/**
 * 状态栏 —— 面板没开的时候，也得知道「有东西在跑」。
 *
 * 只用原生 DOM 方法（classList / textContent）：状态栏元素由宿主传入，
 * 测试桩里它是纯 jsdom 元素，没有 Obsidian 那套 `addClass` / `empty` 扩展。
 * 为了这么一小块去依赖扩展方法，代价是整条启动链在测试里必崩 —— 不值。
 *
 * 没有开关（ADR-0257）：这块只在有工具跑着的时候占位，其余时候就是「工具坞」三个字，
 * 藏起来省不出一寸地方，却要多读一次盘、多一条改不回来的状态。
 */

import { liveAll, onLiveChanged } from './exec';
import { t } from '../i18n/strings';

let el: HTMLElement | null = null;
let off: (() => void) | null = null;
let onOpen: (() => void) | null = null;

export function mountDockStatusBar(item: HTMLElement, open: () => void): void {
  el = item;
  onOpen = open;
  item.classList.add('bz-dock-statusbar');
  item.addEventListener('click', () => onOpen?.());
  off = onLiveChanged(render);
  render();
}

export function unmountDockStatusBar(): void {
  off?.();
  off = null;
  if (el) {
    el.textContent = '';
    el.classList.remove('bz-dock-statusbar');
    el.classList.remove('is-active');
    el.remove();
  }
  el = null;
  onOpen = null;
}

function render(): void {
  if (!el) return;
  const runs = liveAll();
  el.textContent = '';
  if (!runs.length) {
    el.classList.remove('is-active');
    el.setAttribute('aria-label', t('工具坞'));
    el.textContent = t('工具坞');
    return;
  }
  el.classList.add('is-active');
  el.setAttribute('aria-label', t('{n} 个工具在跑', { n: runs.length }));
  el.textContent = t('{n} 个在跑', { n: runs.length });
}

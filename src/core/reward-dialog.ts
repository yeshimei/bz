/* ============================================================
 * bz · 支持作者弹窗（core/reward-dialog.ts）
 *
 * 2026-12-31 起与其余五插件统一：跟随宿主主题与强调色，桌面居中、
 * 手机底部抽屉；抬头一句实话 + 微信赞赏码 + 赞助人 / Star 两个出口 +
 * 支持者名单 + 页脚。不再保留旧的米白金纸风。
 *
 * 名单是在线数据（主仓 docs/patrons.json）：先按缓存画，拉到新名单
 * 只换名单区；关窗退订；失败给重试。
 * ============================================================ */
import { uiModal } from './ui/modal';
import { escapeHtml, openExternalUrl } from './utils';
import { getApp } from './app';
import { REPO_SLUG } from './remote-base';
import { formatRewardDate, type RewardName } from './reward-names';
import {
  currentPatrons,
  onPatronsChange,
  patronsStatus,
  refreshPatrons,
  type PatronsStatus,
} from './patron-list';
import rewardCodeUrl from './assets/reward-code.png';
import { t } from '../i18n/strings';

/** 赞助商店：不走赞赏码的那条路——在店里买东西也算支持。 */
export const SPONSOR_URL = 'https://wzyp.cn/shop/IFCEI5I3';
/** 本仓库：不花钱的另一种支持——打开仓库页，Star 在页面右上角。 */
export const REPO_URL = `https://github.com/${REPO_SLUG}`;

export { formatRewardDate };
export type { RewardName };

const CLOSE_SVG =
  '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" ' +
  'stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>';

function amountHtml(amount: number | 'patron'): string {
  return amount === 'patron' ? t('赞助人') : `¥${amount}`;
}

/** 名单列表（序号倒排：最新一位是最大号） */
export function renderRewardList(names: readonly RewardName[]): HTMLOListElement {
  const ol = document.createElement('ol');
  ol.className = 'bz-rw-names';
  const total = names.length;
  ol.innerHTML = names
    .map((it, i) => {
      const no = String(total - i).padStart(2, '0');
      const msg = it.message ? `<p class="bz-rw-msg">${escapeHtml(it.message)}</p>` : '';
      const amt = escapeHtml(amountHtml(it.amount));
      return `<li class="bz-rw-item">
        <span class="bz-rw-no">${no}</span>
        <div class="bz-rw-who-col">
          <div class="bz-rw-who-row">
            <b class="bz-rw-who">${escapeHtml(it.name)}</b>
            <span class="bz-rw-meta">
              <span class="bz-rw-amt">${amt}</span>
              <time class="bz-rw-when">${escapeHtml(formatRewardDate(it.date))}</time>
            </span>
          </div>
          ${msg}
        </div>
      </li>`;
    })
    .join('');
  return ol;
}

function renderRewardNote(text: string, retry = false): HTMLElement {
  const el = document.createElement('div');
  el.className = 'bz-rw-empty';
  if (retry) el.classList.add('bz-rw-empty-failed');
  const span = document.createElement('span');
  span.textContent = text;
  el.appendChild(span);
  if (retry) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'bz-rw-retry';
    btn.setAttribute('data-role', 'rwretry');
    btn.textContent = t('重试');
    el.appendChild(btn);
  }
  return el;
}

/** 空态：真的没人留名 */
export function renderRewardEmpty(): HTMLElement {
  return renderRewardNote(t('还没有人留名。'));
}

/** 名单区（列表 / 加载中 / 拉失败 / 空态） */
export function renderRewardListArea(
  names: readonly RewardName[],
  status: PatronsStatus = 'ready',
): HTMLElement {
  if (names.length) return renderRewardList(names);
  if (status === 'loading') return renderRewardNote(t('名单正在加载…'));
  if (status === 'failed') return renderRewardNote(t('名单还没拉到，稍后再试。'), true);
  return renderRewardEmpty();
}

/** 一个出口：长得像链接，点起来走 openExternalUrl——裸 `<a>` 在 Obsidian 里
 *  会被阅读视图接管、移动端常常点了没反应。 */
function exitLink(text: string, url: string, cls: string, role: string): HTMLAnchorElement {
  const a = document.createElement('a');
  a.className = `bz-rw-link ${cls}`;
  a.href = url;
  a.rel = 'noopener noreferrer';
  a.textContent = text;
  a.setAttribute('data-role', role);
  a.addEventListener('click', (e) => {
    e.preventDefault();
    openExternalUrl(getApp(), url);
  });
  return a;
}

/** 弹窗正文（整块）。`onClose` 由「知道了」与右上角 × 调用。 */
export function buildRewardBody(
  names: readonly RewardName[],
  onClose: () => void = () => undefined,
  status: PatronsStatus = 'ready',
): HTMLElement {
  const root = document.createElement('div');
  root.className = 'bz-rw';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-label', t('支持作者'));

  root.innerHTML = `
    <button class="bz-rw-close" type="button" data-role="rwclose" aria-label="${t('关闭')}">${CLOSE_SVG}</button>
    <header class="bz-rw-hd">
      <div class="bz-rw-kicker">${t('支持作者')}</div>
      <p class="bz-rw-lead">${t('插件、教程和维护都是一个人在做。用得顺手的话，扫码赞赏一杯咖啡；留名会出现在下面的名单里。')}</p>
    </header>
    <div class="bz-rw-code">
      <div class="bz-rw-code-box"><img src="${rewardCodeUrl}" alt="${t('微信赞赏码')}" draggable="false" /></div>
      <p class="bz-rw-ways">${t('扫码后用微信赞赏')}</p>
      <div class="bz-rw-exits">
        <span class="bz-rw-exit-slot"></span>
        <span class="bz-rw-exit-sep" aria-hidden="true">·</span>
        <span class="bz-rw-exit-slot2"></span>
      </div>
    </div>
    <div class="bz-rw-list">
      <div class="bz-rw-list-hd">
        <b>${t('支持者名单')}</b>
        <span data-role="rwcount">${names.length}</span>
      </div>
      <div class="bz-rw-list-body" data-role="rwlist"></div>
    </div>
    <footer class="bz-rw-ft">
      <span class="bz-rw-note">${t('谢谢每一位留名的人')}</span>
      <button class="bz-rw-done" type="button" data-role="rwdone">${t('知道了')}</button>
    </footer>`;

  const exits = root.querySelector<HTMLElement>('.bz-rw-exits');
  const slot1 = exits?.querySelector<HTMLElement>('.bz-rw-exit-slot');
  const slot2 = exits?.querySelector<HTMLElement>('.bz-rw-exit-slot2');
  if (slot1 && slot2) {
    slot1.replaceWith(exitLink(t('成为赞助人'), SPONSOR_URL, 'bz-rw-sponsor', 'rwsponsor'));
    slot2.replaceWith(exitLink(t('给个 Star'), REPO_URL, 'bz-rw-star', 'rwstar'));
  }

  const listEl = root.querySelector<HTMLElement>('[data-role="rwlist"]');
  listEl?.appendChild(renderRewardListArea(names, status));

  root.addEventListener('click', (e) => {
    const target = e.target as HTMLElement | null;
    if (!target?.closest) return;
    if (target.closest('[data-role="rwclose"]') || target.closest('[data-role="rwdone"]')) {
      onClose();
    }
  });
  return root;
}

/** 打开支持作者弹窗（设置「关于」组 → 「支持作者」、更新日志页脚）。 */
export function openRewardDialog(): void {
  let handle: { close: () => void } | null = null;
  let off: () => void = () => undefined;

  const body = buildRewardBody(currentPatrons(), () => handle?.close(), patronsStatus());
  const listEl = body.querySelector<HTMLElement>('[data-role="rwlist"]');
  const countEl = body.querySelector<HTMLElement>('[data-role="rwcount"]');

  const modal = uiModal({
    content: body,
    maxWidth: 460,
    className: 'bz-rw-modal',
    title: t('支持作者'),
    autofocus: false,
    onClose: () => off(),
  });
  modal.mask.classList.add('bz-rw-mask');
  handle = modal;

  const render = (): void => {
    const names = currentPatrons();
    if (listEl) listEl.replaceChildren(renderRewardListArea(names, patronsStatus()));
    if (countEl) countEl.textContent = String(names.length);
  };
  off = onPatronsChange(render);

  body.addEventListener('click', (e) => {
    const target = e.target as HTMLElement | null;
    if (!target?.closest) return;
    if (target.closest('[data-role="rwretry"]')) {
      if (!currentPatrons().length && listEl) {
        listEl.replaceChildren(renderRewardListArea([], 'loading'));
      }
      void refreshPatrons({ force: true }).then(() => render());
    }
  });

  const first = refreshPatrons();
  if (!currentPatrons().length) render();
  void first.then(() => render());
}

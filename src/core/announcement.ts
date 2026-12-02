/* ============================================================
 * bz · 公告弹窗（core/announcement.ts）
 *
 * 内容随 docs/bzr-data.json 的 `announcement` 下发：文字 / 图片 /
 * 带链接的文字 / 视频四类块，支持 `until` 截止日；按 id 只弹一次。
 * 拉不到远端就读缓存，缓存也没有 = 不弹（绝不拿过期内容打扰）。
 * ============================================================ */
import {
  currentAnnouncement,
  refreshBzrData,
  type BzrAnnouncement,
  type BzrAnnouncementBlock,
  type BzrL10n,
} from './bzr-data';
import { getSettings, saveSettings } from './settings-provider';
import { escapeHtml, openExternalUrl } from './utils';
import { getApp } from './app';
import { uiModal } from './ui/modal';

function pickText(t: BzrL10n): string {
  return (t.zh || t.en || '').trim();
}

function blockHtml(b: BzrAnnouncementBlock): string {
  if (b.type === 'text') {
    return `<p class="bz-ann-text">${escapeHtml(pickText(b.text))}</p>`;
  }
  if (b.type === 'image') {
    return `<figure class="bz-ann-figure"><img class="bz-ann-img" src="${escapeHtml(b.src)}" alt="" referrerpolicy="no-referrer" loading="lazy"></figure>`;
  }
  if (b.type === 'link') {
    return `<a class="bz-ann-link" href="${escapeHtml(b.href)}" target="_blank" rel="noopener noreferrer">${escapeHtml(pickText(b.text))}</a>`;
  }
  // 视频：直链给播放器，页面链接给「打开视频」卡片
  if (/\.(mp4|webm|ogg|m3u8)(\?|#|$)/i.test(b.href)) {
    return `<video class="bz-ann-video" src="${escapeHtml(b.href)}" controls preload="metadata"></video>`;
  }
  return `<button type="button" class="bz-ann-videolink" data-href="${escapeHtml(b.href)}">▶ 打开视频</button>`;
}

/** 纯展示弹窗；返回关闭函数 */
export function openAnnouncementDialog(a: BzrAnnouncement): () => void {
  const body = a.blocks.map(blockHtml).join('');
  const title = a.title ? pickText(a.title) : '公告';
  const summary = a.summary ? `<p class="bz-ann-summary">${escapeHtml(pickText(a.summary))}</p>` : '';
  const { mask, popup, close } = uiModal({
    title,
    head: false,
    className: 'bz-ann-popup',
    content:
      '<div class="bz-ann">' +
      '<div class="bz-ann-head">' +
      '<div class="bz-ann-brand"><span class="bz-ann-seal">BZ</span>' +
      '<span class="bz-ann-kicker">BZ · 公告</span></div>' +
      '<button type="button" class="bz-ann-x"><span class="bz-ann-sr">关闭</span>×</button>' +
      '</div>' +
      '<div class="bz-ann-scroll">' +
      `<h1 class="bz-ann-title">${escapeHtml(title)}</h1>${summary}` +
      `<div class="bz-ann-body">${body}</div>` +
      '</div>' +
      '<div class="bz-ann-foot">' +
      '<button type="button" class="bz-ann-ok">知道了</button></div>' +
      '</div>',
  });
  mask.classList.add('bz-ann-mask');
  popup.querySelector<HTMLButtonElement>('.bz-ann-x')?.addEventListener('click', () => close());
  popup.querySelector<HTMLButtonElement>('.bz-ann-ok')?.addEventListener('click', () => close());
  popup.querySelectorAll<HTMLAnchorElement>('.bz-ann-link').forEach((el) => {
    el.addEventListener('click', (ev) => {
      ev.preventDefault();
      void openExternalUrl(getApp(), el.href);
    });
  });
  popup.querySelector<HTMLElement>('.bz-ann-videolink')?.addEventListener('click', (ev) => {
    const href = (ev.currentTarget as HTMLElement).dataset.href || '';
    if (href) void openExternalUrl(getApp(), href);
  });
  popup.querySelectorAll<HTMLImageElement>('.bz-ann-img').forEach((el) => {
    el.addEventListener('error', () => el.closest('.bz-ann-figure')?.remove());
  });
  return close;
}

/**
 * 首屏判定：拉一次远端（有缓存也照拉，6 小时内不重复）→ 有未过期且没看过的公告就弹。
 * 先写盘再弹；写失败就回滚、这次不弹，下次启动再试。
 */
export async function maybeShowAnnouncement(): Promise<void> {
  await refreshBzrData();
  const a = currentAnnouncement();
  if (!a) return;
  let seen = '';
  try {
    seen = String(getSettings().announcementSeenId || '');
  } catch {
    return;
  }
  if (seen === a.id) return;
  const settings = getSettings();
  const prev = settings.announcementSeenId;
  settings.announcementSeenId = a.id;
  try {
    await saveSettings();
  } catch {
    settings.announcementSeenId = prev;
    return;
  }
  openAnnouncementDialog(a);
}

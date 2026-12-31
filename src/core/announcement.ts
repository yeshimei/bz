/* ============================================================
 * bz · 公告弹窗（core/announcement.ts）
 *
 * 内容随 docs/bzr-data.json 的 `announcement` 下发，规格见
 * docs/announcement-spec.md（2026-12-31 六插件统一）：
 *   - 过滤 / 选文全在 core/bzr-data 的 resolveAnnouncement（纯函数），
 *     这里只负责画；简体中文界面取中文，其余语言一律取英文（缺英文回退中文）。
 *   - 块：文字 / 图片 / 链接（https 外链或 qq-group 复制群号）/ 视频 /
 *     站内动作（settings 打开设置面板，changelog 打开更新日志）。
 *   - 已读：六插件共用 <configDir>/bz-announcement-seen.json，同时照旧写
 *     本插件自己的 announcementSeenId 兜底。
 * 拉不到远端就读缓存，缓存也没有 = 不弹（绝不拿过期内容打扰）。
 * ============================================================ */
import {
  currentBzrData,
  refreshBzrData,
  resolveAnnouncement,
  type BzrAnnouncementTier,
  type ResolvedAnnouncement,
  type ResolvedAnnouncementBlock,
} from './bzr-data';
import { readAnnouncementSeen, markAnnouncementSeen } from './announcement-seen';
import { CHANGELOG_RELEASES } from './changelog-data';
import { copyQqNumber } from './qq-group';
import { getSettings, saveSettings } from './settings-provider';
import { escapeHtml, openExternalUrl } from './utils';
import { getApp } from './app';
import { uiModal } from './ui/modal';

const QQ_GROUP_PREFIX = 'qq-group:';
/** 直链视频走内嵌播放器；其余链接走「打开视频」卡片 */
const DIRECT_VIDEO_RE = /\.(mp4|webm|ogv|ogg|mov)(\?.*)?$/i;
const PLAY_SVG =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  '<circle cx="12" cy="12" r="9"/><path d="m10 8.5 6 3.5-6 3.5Z"/></svg>';

interface AnnStrings {
  defaultTitle: string;
  kicker: string;
  close: string;
  ok: string;
  video: string;
}

const STRINGS: Record<'zh' | 'en', AnnStrings> = {
  zh: { defaultTitle: '公告', kicker: 'BZ · 公告', close: '关闭', ok: '知道了', video: '打开视频' },
  en: { defaultTitle: 'Notice', kicker: 'BZ · Notice', close: 'Close', ok: 'Got it', video: 'Watch video' },
};

function blockHtml(b: ResolvedAnnouncementBlock, s: AnnStrings): string {
  if (b.type === 'text') {
    return `<p class="bz-ann-text">${escapeHtml(b.text)}</p>`;
  }
  if (b.type === 'image') {
    return `<figure class="bz-ann-figure"><img class="bz-ann-img" src="${escapeHtml(b.src)}" alt="" referrerpolicy="no-referrer" loading="lazy"></figure>`;
  }
  if (b.type === 'link') {
    const copy = b.href.startsWith(QQ_GROUP_PREFIX);
    return (
      `<button type="button" class="bz-ann-link${copy ? ' bz-ann-link--copy' : ''}" data-href="${escapeHtml(b.href)}">` +
      `<span class="bz-ann-link-text">${escapeHtml(b.text)}</span>` +
      (copy ? '' : '<span class="bz-ann-link-arrow">↗</span>') +
      '</button>'
    );
  }
  if (b.type === 'video') {
    if (DIRECT_VIDEO_RE.test(b.href)) {
      return `<video class="bz-ann-video" src="${escapeHtml(b.href)}" controls preload="metadata"></video>`;
    }
    return (
      `<button type="button" class="bz-ann-link bz-ann-video-card" data-href="${escapeHtml(b.href)}">` +
      `<span class="bz-ann-play">${PLAY_SVG}</span>` +
      `<span class="bz-ann-video-text">${escapeHtml(s.video)}</span></button>`
    );
  }
  /* action：站内动作按钮 */
  return (
    `<button type="button" class="bz-ann-link bz-ann-action" data-action="${escapeHtml(b.action)}">` +
    `<span class="bz-ann-link-text">${escapeHtml(b.text)}</span></button>`
  );
}

async function openSettingsPanelAction(): Promise<void> {
  try {
    const mod = await import('../settings-panel');
    mod.openSettingsPanel(getApp());
  } catch (e) {
    console.error('[bz] 公告动作：打开设置面板失败', e);
  }
}

async function openChangelogAction(): Promise<void> {
  try {
    const mod = await import('../settings-panel/changelog-note');
    mod.openChangelogNote(CHANGELOG_RELEASES);
  } catch (e) {
    console.error('[bz] 公告动作：打开更新日志失败', e);
  }
}

/** 纯展示弹窗（已按当前条件解析好）；返回关闭函数 */
export function openAnnouncementDialog(a: ResolvedAnnouncement): () => void {
  const s = STRINGS[a.lang === 'en' ? 'en' : 'zh'];
  const body = a.blocks.map((b) => blockHtml(b, s)).join('');
  const title = a.title || s.defaultTitle;
  const summary = a.summary ? `<p class="bz-ann-summary">${escapeHtml(a.summary)}</p>` : '';
  const { mask, popup, close } = uiModal({
    title,
    head: false,
    className: 'bz-ann-popup',
    content:
      '<div class="bz-ann">' +
      '<div class="bz-ann-head">' +
      `<div class="bz-ann-brand"><span class="bz-ann-seal">BZ</span>` +
      `<span class="bz-ann-kicker">${escapeHtml(s.kicker)}</span></div>` +
      `<button type="button" class="bz-ann-x"><span class="bz-ann-sr">${escapeHtml(s.close)}</span>×</button>` +
      '</div>' +
      '<div class="bz-ann-scroll">' +
      `<h1 class="bz-ann-title">${escapeHtml(title)}</h1>${summary}` +
      `<div class="bz-ann-body">${body}</div>` +
      '</div>' +
      '<div class="bz-ann-foot">' +
      `<button type="button" class="bz-ann-ok">${escapeHtml(s.ok)}</button></div>` +
      '</div>',
  });
  mask.classList.add('bz-ann-mask');
  popup.querySelector<HTMLButtonElement>('.bz-ann-x')?.addEventListener('click', () => close());
  popup.querySelector<HTMLButtonElement>('.bz-ann-ok')?.addEventListener('click', () => close());
  popup.addEventListener('click', (ev) => {
    const target = ev.target as HTMLElement | null;
    if (!target?.closest) return;
    const linkEl = target.closest<HTMLElement>('[data-href]');
    if (linkEl) {
      const href = linkEl.dataset.href || '';
      if (!href) return;
      if (href.startsWith(QQ_GROUP_PREFIX)) {
        const id = href.slice(QQ_GROUP_PREFIX.length).trim();
        if (id) void copyQqNumber(id);
        return;
      }
      void openExternalUrl(getApp(), href);
      close();
      return;
    }
    const actEl = target.closest<HTMLElement>('[data-action]');
    if (actEl) {
      const action = actEl.dataset.action;
      close();
      if (action === 'settings') void openSettingsPanelAction();
      else if (action === 'changelog') void openChangelogAction();
    }
  });
  popup.querySelectorAll<HTMLImageElement>('.bz-ann-img').forEach((el) => {
    el.addEventListener('error', () => el.closest('.bz-ann-figure')?.remove());
  });
  return close;
}

/** 界面语言码：拿不到就空串（按非中文处理） */
async function hostLocale(): Promise<string> {
  try {
    const mod = (await import('obsidian')) as { getLanguage?: () => string };
    if (typeof mod.getLanguage === 'function') {
      const v = String(mod.getLanguage() || '').trim();
      if (v) return v;
    }
  } catch {
    /* 测试环境 / 旧宿主没有这个接口 */
  }
  try {
    const v = String(window.localStorage.getItem('language') || '').trim();
    if (v) return v;
  } catch {
    /* 读不到 localStorage */
  }
  try {
    return Intl.DateTimeFormat().resolvedOptions().locale || '';
  } catch {
    return '';
  }
}

/**
 * bz 本体没有授权，按 spec 第 3 节：读配套插件 reader / review / bill 的档位——
 * 任一赞助人码 → sponsor；任一高级版码 → pro；都读不到 → basic。
 */
async function detectAnnouncementTier(): Promise<BzrAnnouncementTier> {
  try {
    const { probeCompanions } = await import('./companions/companion-usage');
    const map = await probeCompanions(getApp());
    const tiers = [map.reader?.tier, map.review?.tier, map.bill?.tier];
    if (tiers.includes('patron')) return 'sponsor';
    if (tiers.includes('paid')) return 'pro';
  } catch {
    /* 读不到授权信息一律算基础用户 */
  }
  return 'basic';
}

/**
 * 首屏判定：拉一次远端（有缓存也照拉，6 小时内不重复）→ 按时间窗 / 插件 /
 * 档位 / 语言过滤 → 没看过就弹。先写盘再弹；写失败就回滚、这次不弹，下次启动再试。
 */
export async function maybeShowAnnouncement(): Promise<void> {
  await refreshBzrData();
  const a = currentBzrData().announcement;
  if (!a) return;
  const tier = await detectAnnouncementTier();
  const locale = await hostLocale();
  const resolved = resolveAnnouncement(a, { now: new Date(), plugin: 'bz', tier, locale });
  if (!resolved) return;
  let seen = '';
  try {
    seen = String(getSettings().announcementSeenId || '');
  } catch {
    return;
  }
  if (seen === a.id) return;
  const app = getApp();
  const shared = await readAnnouncementSeen(app);
  if (shared.includes(a.id)) return;
  const settings = getSettings();
  const prev = settings.announcementSeenId;
  settings.announcementSeenId = a.id;
  try {
    await saveSettings();
  } catch {
    settings.announcementSeenId = prev;
    return;
  }
  await markAnnouncementSeen(app, a.id);
  openAnnouncementDialog(resolved);
}

/* ============================================================
 * bz · 更新日志弹窗（settings-panel/changelog-note.ts）
 *
 * 一个弹窗，两个门面（2026-11-02 用户拍板「两者就是一个」）：
 *  - 升级后第一次打开 bz 任何界面时自动弹（main.ts showChangelogNote）；
 *  - 设置页左侧「文档 → 更新日志」打开它。
 * 内容全部吃内置数据（core/changelog-data），不下载、不联网、不读远端 html。
 *
 * 版式 1:1 复刻原型 .scratch/proto-changelog/unified-log.html：
 *  桌面（>768px） 214px 版本时间轴（细线串点，当前版实心点）+ 右侧单版正文
 *                （眉标 / 大号等宽版本号 / 改动统计 → 三段 → 右下入口图标）；
 *  移动（body.is-mobile） 底部抽屉约九成屏高：顶栏（标题 + 关闭）+ 统计行 + 全部版本按新→旧铺成一篇文档流
 *                + 底部固定入口条（抽屉最底一行占位，不压正文）。
 *
 * 两端共用一份 DOM，靠 CSS 的 body.is-mobile 切换（2026-12-31 起不再用宽度媒体查询，避免个别手机上「移动 DOM + 桌面壳」错配）——不在 JS 里判断宽度。
 * 正文滚动条两端都藏掉，靠上下渐隐提示「还有内容」。
 *
 * 关窗就关窗（2026-12-11 用户改口径）：点 × / 点遮罩 / ESC 都直接收，不再叠「支持作者」
 * 提醒。三条关闭路径仍共用一个出口，只是这个出口不再拦一道。
 * ============================================================ */
import { uiModal } from '../core/ui/modal';
import { escapeHtml } from '../core/utils';
import { normalizeVersion } from '../core/version';
import { releaseEntryCount, type ChangelogEntry, type ChangelogRelease } from '../core/changelog-data';
import { bindChangelogLinks, changelogLinksHtml } from './changelog-links';
import { refreshPatrons } from '../core/patron-list';
import { safeFeedbackUrl } from '../core/bzr-data';
import { t } from '../i18n/strings';

/** bz 主仓地址：条目尾部的 #N 角标指这里 */
const BZ_REPO_URL = 'https://github.com/yeshimei/bz';

/** 统计卡文案（bz 弹窗是中文的，和 bz-reader 同一套口径） */
const U = {
  reward: '打赏', pro: '高级用户', patrons: '赞助人',
};

/** 三段定义（顺序即渲染顺序；标签与线上日志文档同一套措辞） */
const SECTIONS: { key: 'added' | 'improved' | 'fixed'; label: string; cls: string }[] = [
  { key: 'added', label: '新功能', cls: 'bz-chgn-g-add' },
  { key: 'improved', label: '体验优化', cls: 'bz-chgn-g-imp' },
  { key: 'fixed', label: '修复', cls: 'bz-chgn-g-fix' },
];

/** 2026-11-02 → 2026.11.02（等宽数字里点比短横线安静） */
function fmtDate(date?: string): string {
  return escapeHtml((date || '').replace(/-/g, '.'));
}

/* ── bz-reader 同款：统计卡 ─────────────────────────────
   与 bz-reader 共用 bzs-chgn-* 样式（已聚合进 styles.css），外观一致；
   唯一差别：bz 不显示「高级用户」那颗统计卡（用户要求）。
   2026-12-12 起弹窗去掉路线图 / 功能建议 / 问题反馈三视图（作者要求），只留打赏 + 赞助人两格。 */
const STAT_ICON_HEART =
  '<svg class="bzs-chgn-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" ' +
  'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  '<path d="M19 14c1.5-1.5 3-3.2 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.8 0-3 .5-4.5 2-1.5-1.5-2.7-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4 3 5.5l7 7Z"/></svg>';
const STAT_ICON_STAR =
  '<svg class="bzs-chgn-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" ' +
  'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  '<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1 6.2-5.5-2.9-5.5 2.9 1-6.2L3 9.6l6.2-.9L12 3Z"/></svg>';
const STAT_ICON_SHIELD =
  '<svg class="bzs-chgn-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" ' +
  'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  '<path d="M12 3l7 3v6c0 4-3 7-7 9-4-2-7-5-7-9V6Z"/><path d="m9 12 2 2 4-4"/></svg>';

/** 统计卡：打赏 + 高级用户 + 赞助人（与其余五插件一致）
 *  数字固定写死、不读在线 stats（2026-11-19 用户要求）：随版本发版冻结，
 *  每次发版由发版流程更新这三个常量。当前 = 打赏 7 / 高级用户 188 / 赞助人 66。 */
const PIN_REWARD = 7;
const PIN_PRO = 188;
const PIN_PATRONS = 66;
function statsHtml(): string {
  const reward = PIN_REWARD.toLocaleString();
  const pro = PIN_PRO.toLocaleString();
  const patrons = PIN_PATRONS.toLocaleString();
  const chev = '<i class="bzs-chgn-mini-chev" aria-hidden="true">›</i>';
  /* 不再自带 .bzs-chgn-mini 包装：模板里的 [data-stats] 已经是那层容器，
     再包一层会让 grid 下内层被压窄、按钮文字挤成一团（2026-11-19 真机踩到）。 */
  return (
    `<button class="bzs-chgn-mini-stat reward" type="button" data-stat="reward">${STAT_ICON_HEART}<b>${escapeHtml(String(reward))}</b><span>${t(U.reward)}</span>${chev}</button>` +
    `<button class="bzs-chgn-mini-stat" type="button" data-stat="pro">${STAT_ICON_STAR}<b>${escapeHtml(String(pro))}</b><span>${t(U.pro)}</span>${chev}</button>` +
    `<button class="bzs-chgn-mini-stat sponsor" type="button" data-stat="patrons">${STAT_ICON_SHIELD}<b>${escapeHtml(String(patrons))}</b><span>${t(U.patrons)}</span>${chev}</button>`
  );
}

function countText(n: number): string {
  return t('{n} 处改动', { n });
}

/** 条目尾部的 #N 角标：issue 号来自内置日志定稿；点开新标签跳仓库 issue。
 *  只认正整数，脏数据不渲染——和 bz-reader 同款口径。 */
function issueLinkHtml(n?: number): string {
  if (typeof n !== 'number' || !Number.isInteger(n) || n <= 0) return '';
  return `<a class="bzs-chgn-issue" href="${escapeHtml(BZ_REPO_URL)}/issues/${n}" target="_blank" rel="noopener">#${n} ↗</a>`;
}

/** 角标可用的来源文字（与 scripts/_gen-changelog.mjs 的 QQ_LABELS 同口径）：
 *  地址仍指频道帖子，标题写真实来源；白名单之外的文字一律回落「QQ 频道」，防注入。 */
const QQ_LABELS = ['QQ 频道', 'QQ 交流群', 'QQ 好友', 'B 站私信', 'B 站评论区'];

/** 条目尾部的频道帖子角标：地址过 safeFeedbackUrl 白名单才渲染成可点链接；
 *  文字取内置日志里的真实来源（qqLabel），过白名单后才用。 */
function qqLinkHtml(raw?: string, label?: string): string {
  const href = safeFeedbackUrl(raw ?? '');
  if (!href) return '';
  const text = typeof label === 'string' && QQ_LABELS.includes(label.trim()) ? t(label.trim()) : t('QQ 频道');
  return `<a class="bzs-chgn-qq" href="${escapeHtml(href)}" target="_blank" rel="noopener">${text} ↗</a>`;
}

/** 一条日志正文 + 尾部角标（桌面 / 移动端共用一份） */
function entryLinksHtml(e: ChangelogEntry): string {
  return issueLinkHtml(e.issue) + qqLinkHtml(e.qq, e.qqLabel);
}

/* ── 右栏正文（桌面） ─────────────────────────────── */

function rowsHtml(list: readonly ChangelogEntry[]): string {
  return list
    .map(
      (e) =>
        '<div class="bz-chgn-row">' +
        `<span class="bz-chgn-k">${escapeHtml(e.domain || '')}</span>` +
        `<span class="bz-chgn-t">${escapeHtml(e.text || '')}${entryLinksHtml(e)}</span>` +
        '</div>',
    )
    .join('');
}

function groupsHtml(release: ChangelogRelease): string {
  const out = SECTIONS.map((sec) => {
    const list = release[sec.key] || [];
    if (!list.length) return '';
    return (
      '<section class="bz-chgn-grp">' +
      `<div class="bz-chgn-grp-hd"><i class="${sec.cls}"></i>${t(sec.label)}` +
      `<span class="bz-chgn-grp-cnt">${list.length}</span></div>` +
      rowsHtml(list) +
      '</section>'
    );
  }).join('');
  return out || `<div class="bz-chgn-empty">${t('这一版没有记录。')}</div>`;
}

/** 右栏头部：眉标 + 版本号 + 统计（选中项变了只换这一块和正文） */
function headHtml(release: ChangelogRelease, isNewest: boolean): string {
  const total = releaseEntryCount(release);
  const parts = SECTIONS.filter((s) => (release[s.key] || []).length).map(
    (s) => `${t(s.label)} ${(release[s.key] || []).length}`,
  );
  const meta = [t('共 {total} 处改动', { total }), ...parts].join('<span class="bz-chgn-sep"></span>');
  return (
    `<div class="bz-chgn-eyebrow">${isNewest ? t('本次更新') : t('历史版本')}</div>` +
    `<h1 class="bz-chgn-ver">v${escapeHtml(release.version)}` +
    `<small>${fmtDate(release.date)}</small></h1>` +
    `<div class="bz-chgn-meta">${meta}</div>`
  );
}

/* ── 移动端正文（整篇文档流） ─────────────────────── */

function mobBlocksHtml(release: ChangelogRelease): string {
  return SECTIONS.map((sec) => {
    const list = release[sec.key] || [];
    if (!list.length) return '';
    return (
      '<div class="bz-chgn-mblk">' +
      `<div class="bz-chgn-mblk-t"><i class="${sec.cls}"></i>${t(sec.label)}` +
      `<span class="bz-chgn-mcnt">${list.length}</span></div>` +
      list
        .map(
          (e) =>
            '<div class="bz-chgn-mit">' +
            `<span class="bz-chgn-mdom">${escapeHtml(e.domain || '')}</span>` +
            `<span class="bz-chgn-mtxt">${escapeHtml(e.text || '')}${entryLinksHtml(e)}</span>` +
            '</div>',
        )
        .join('') +
      '</div>'
    );
  }).join('');
}

function mobPageHtml(list: readonly ChangelogRelease[]): string {
  return list
    .map(
      (r, i) =>
        '<section class="bz-chgn-mrel">' +
        '<div class="bz-chgn-mrel-hd">' +
        `<span class="bz-chgn-mver">v${escapeHtml(r.version)}</span>` +
        (i === 0 ? `<span class="bz-chgn-mcur">${t('当前')}</span>` : '') +
        `<span class="bz-chgn-mdate">${fmtDate(r.date)}</span>` +
        '</div>' +
        mobBlocksHtml(r) +
        '</section>',
    )
    .join('');
}

/* ── 左栏版本时间轴（桌面） ───────────────────────── */

function railHtml(list: readonly ChangelogRelease[], active: number): string {
  const items = list
    .map(
      (r, i) =>
        `<button class="bz-chgn-v${i === active ? ' on' : ''}" type="button" data-i="${i}"` +
        `${i === active ? ' aria-current="true"' : ''}>` +
        `<span class="v">v${escapeHtml(r.version)}</span>` +
        `<span class="d">${fmtDate(r.date)}</span>` +
        `<span class="n">${countText(releaseEntryCount(r))}</span>` +
        '</button>',
    )
    .join('');
  return (
    `<div class="bz-chgn-rail-hd"><b>${t('版本历史')}</b>` +
    `<span>${t('{n} 版', { n: list.length })}</span></div>` +
    `<div class="bz-chgn-rail-list">${items}</div>`
  );
}

const CLOSE_SVG =
  '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" ' +
  'stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>';

const CLOCK_SVG =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" ' +
  'stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>' +
  '<path d="M12 7v5l3 2"/></svg>';

export interface ChangelogNoteHandle {
  close: () => void;
}

/**
 * 打开更新日志弹窗。`releases` 按**新→旧**给（内置数据本就是）。
 *
 * `expectVersion`：本次要提示的版本（main.ts 已用 `pickReleaseFor` 验过它在数据里）。
 * 桌面端据此把时间轴停在那一版；不给则停在最新一版。移动端是整篇文档流，用不到它。
 *
 * 返回关闭句柄（插件卸载 / 测试收口用）；正常交互走右上 × 、点遮罩、ESC。
 */
export function openChangelogNote(
  releases: readonly ChangelogRelease[],
  expectVersion?: string,
): ChangelogNoteHandle {
  const list = releases.filter((r) => releaseEntryCount(r) > 0);
  if (!list.length) return { close: () => {} };

  const target = expectVersion ? normalizeVersion(expectVersion) : '';
  const at = target ? list.findIndex((r) => normalizeVersion(r.version) === target) : 0;
  const start = at >= 0 ? at : 0;

  const links = changelogLinksHtml();
  const content =
    // 桌面：时间轴 + 单版正文 + 页脚（关闭钮与页脚留在固定层，切版本不重建，省得反复绑事件）
    /* 双类名：bz-chgn-* 保留原有版式，bzs-chgn 让沿用自 bz-reader 的统计卡 CSS 命中 */
    '<div class="bz-chgn bzs-chgn">' +
    '<aside class="bz-chgn-rail"></aside>' +
    '<main class="bz-chgn-pane">' +
    '<div class="bz-chgn-hd"></div>' +
    '<div class="bzs-chgn-topbar" data-topbar><div class="bzs-chgn-toolbar">' +
    `<div class="bzs-chgn-mini" data-stats>${statsHtml()}</div>` +
    '</div></div>' +
    '<div class="bz-chgn-wrap">' +
    '<div class="bz-chgn-fade-top"></div>' +
    '<div class="bz-chgn-body"></div>' +
    '<div class="bz-chgn-fade-bot"></div>' +
    '</div>' +
    '</main>' +
    `<footer class="bz-chgn-ft"><span class="bz-chgn-grow"></span>${links}</footer>` +
    `<button class="bz-chgn-close" type="button" aria-label="${t('关闭更新日志')}" title="${t('关闭')}">${CLOSE_SVG}</button>` +
    '</div>' +
    // 移动端：底部抽屉里的整篇文档流（同一份数据再排一遍，body.is-mobile 由 CSS 切过来）
    '<div class="bz-chgn-m bzs-chgn-m">' +
    `<div class="bz-chgn-mbar"><div class="bz-chgn-mtitle">${CLOCK_SVG}${t('更新日志')}</div>` +
    `<button class="bz-chgn-close" type="button" aria-label="${t('关闭更新日志')}" title="${t('关闭')}">${CLOSE_SVG}</button>` +
    '</div>' +
    '<div class="bzs-chgn-mtop" data-topbar><div class="bzs-chgn-toolbar">' +
    `<div class="bzs-chgn-mini" data-stats>${statsHtml()}</div>` +
    '</div></div>' +
    `<div class="bz-chgn-mpage">${mobPageHtml(list)}</div>` +
    `<div class="bz-chgn-mtools">${links}</div>` +
    '</div>';

  // bz-sp-skin 不能省：本窗配色全吃 --sp-* 令牌，而令牌只定义在 .bz-sp-skin 作用域里。
  // onClose 摘 resize 监听：遮罩 / ESC / × 关窗都不经过下面返回的句柄，只挂在句柄上
  // 得等下一次窗口 resize 才自清。（syncFade 是函数声明，此处引用已在提升范围内。）
  //
  // requestClose（2026-12-11 用户改口径）：关窗就是关窗，不再追问要不要支持作者。
  // ×、点遮罩、ESC 三条路都直接收，日志窗关掉就完事；「支持作者」还在页脚与设置里，
  // 想支持的人自己点得到，不在关闭动作上拦一道。
  const modal = uiModal({
    content,
    className: 'bz-chg-note bz-sp-skin',
    title: t('更新日志'),
    onClose: () => window.removeEventListener('resize', syncFade),
    requestClose: () => closeNote(),
  });
  const popup = modal.popup;

  /* 名单订阅的退订句柄：正常关闭（点 × / 遮罩 / ESC 都会走 closeNote）
     与卸载 / 测试收口（返回的 close）都退掉——不然反复开关弹窗会在
     core/patron-list 的监听集合里留一堆已关闭的弹窗。 */
  let offLinks: () => void = () => {};

  /** 关窗：退订名单，然后把日志窗收掉。
   *  2026-12-11 起不再先弹「支持作者」提醒（用户拍板：关掉就关掉）。 */
  function closeNote(): void {
    offLinks();
    modal.close();
  }

  const rail = popup.querySelector<HTMLElement>('.bz-chgn-rail');
  const hd = popup.querySelector<HTMLElement>('.bz-chgn-hd');
  const body = popup.querySelector<HTMLElement>('.bz-chgn-body');
  const fadeTop = popup.querySelector<HTMLElement>('.bz-chgn-fade-top');
  const fadeBot = popup.querySelector<HTMLElement>('.bz-chgn-fade-bot');

  // 上下渐隐：有溢出才提示，已经到头/到底就撤——别拿假的「还有内容」骗人
  function syncFade(): void {
    if (!body || !body.isConnected) {
      window.removeEventListener('resize', syncFade);
      return;
    }
    const more = body.scrollHeight - body.clientHeight > 2;
    fadeTop?.classList.toggle('show', more && body.scrollTop > 4);
    fadeBot?.classList.toggle('show', more && body.scrollTop + body.clientHeight < body.scrollHeight - 4);
  }

  let cur = start;
  const select = (i: number): void => {
    cur = i;
    const r = list[i];
    if (hd) hd.innerHTML = headHtml(r, i === 0);
    if (body) {
      body.innerHTML = groupsHtml(r);
      body.scrollTop = 0;
    }
    rail?.querySelectorAll<HTMLElement>('.bz-chgn-v').forEach((el) => {
      const on = Number(el.dataset.i) === i;
      el.classList.toggle('on', on);
      if (on) el.setAttribute('aria-current', 'true');
      else el.removeAttribute('aria-current');
    });
    requestAnimationFrame(syncFade);
  };

  if (rail) rail.innerHTML = railHtml(list, start);
  rail?.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLElement>('.bz-chgn-v');
    if (!btn) return;
    select(Number(btn.dataset.i) || 0);
  });
  select(start);

  body?.addEventListener('scroll', syncFade, { passive: true });
  window.addEventListener('resize', syncFade);
  // wrap 高度随排版落定才准，首帧量一次会拿到 0
  requestAnimationFrame(syncFade);

  popup.querySelectorAll<HTMLElement>('.bz-chgn-close').forEach((btn) => {
    btn.addEventListener('click', () => closeNote());
  });
  popup.addEventListener('click', (e) => {
    const stat = (e.target as HTMLElement | null)?.closest<HTMLElement>('[data-stat]');
    if (!stat) return;
    void import('../core/reward-dialog').then((m) => m.openRewardDialog());
  });
  /* 名单是在线拉的：先按缓存画出人数，拉到后 bindChangelogLinks 的订阅原地补；
     打开时顺手拉一次（60 秒节流在 core/patron-list）。 */
  offLinks = bindChangelogLinks(popup);
  void refreshPatrons();

  return {
    close: () => {
      // 卸载 / 测试收口走这条路：与正常关闭同一条出口（都不弹提醒）
      window.removeEventListener('resize', syncFade);
      offLinks();
      modal.close();
    },
  };
}

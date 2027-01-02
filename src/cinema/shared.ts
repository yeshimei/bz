/**
 * 影院（cinema）渲染纯层·跨布局共享件（ADR-0104 markup 单源 + ADR-0105 布局分层）。
 *
 * 本文件是「原型 × 插件」markup 的共享口径层：格式化（星串/状态·类型色/相对日期兜底语义）、
 * 稳定键、海报内芯、片卡、共享弹窗（详情/表单/设置——ADR-0103 §3 三风格共用；删除确认
 * 已收编 core/flow-dialog）、AI 荐片页与菜单/抽屉行等跨布局件全部出自这里——
 *   - 插件侧：ui.ts 直接 import（事件绑定/core 服务/数据读写留 ui.ts）；
 *   - （旧评审壳曾打成 prototype-render.js 消费同一份，已退役 ADR-0276。）
 * 布局差异层（午夜场 desk/mob 壳、侧栏、chips、视图装配）在 layouts/midnight/，
 * 域入口 render.ts 聚合两者。
 * 纯层契约（import 白名单现为约定）：
 * 白名单仅 `../core/ui/str` 与域内 constants/types（state 仅 type-only，编译期擦除）；
 * 禁模块级可变状态（条目与视图状态显式入参）；图标一律 `<i data-lucide>` 占位，由各端 mountIcons 物化。
 * 演示数据字段与插件形状不同处取兼容回退（AI 推荐 name/meta、itemKey 回退 new:name、
 * status 中文串经 statusNum 归一——壳 localStorage 旧档与演示字段是串）。
 */
import { esc, iconSpan, localNow } from '../core/ui/str';
import { t } from '../i18n/strings';
import {
  STATUS_WANT, STATUS_WATCHING, STATUS_WATCHED, DEFAULT_RATING,
  GROUP_ORDER, TYPE_COLORS, getGroupForTag, getStarString, rewatchCount, avgRating, REWATCH_SHELF,
} from './constants';
import type { CinemaItem } from './state';
import type { CardEntry, SeasonSlot, SeriesCard } from './seasons';
import { cmpByRelease, seasonsByRelease } from './seasons';

// ---------- 图标名 ----------

/** lucide 图标名（均为 Obsidian setIcon 已注册名） */
export const ICON = {
  ai: 'bot',
  stat: 'bar-chart-3',
  close: 'x',
  search: 'search',
  add: 'plus',
  edit: 'pencil',
  del: 'trash-2',
  back: 'chevron-left',
  grid: 'layout-grid',
  eye: 'eye',
  play: 'play',
  globe: 'globe',
  repeat: 'rotate-ccw',
  shelf: 'bookmark',
  listPlus: 'list-plus',
  import: 'download',
  /** 我账号的影片（豆瓣个人收藏导入入口；与「导入片单」并排） */
  mine: 'user-round',
  note: 'file-text',
  merge: 'combine',
} as const;

// ---------- 格式化/口径 ----------

/** 类型色（原型 TYPE_C 口径：其他 = #8a8578） */
export function typeColor(group: string): string {
  return group === '其他' ? '#8a8578' : (TYPE_COLORS[group] ?? '#8a8578');
}

/** 状态色（原型 ST_C 口径） */
export const ST_COLOR: Record<string, string> = { 想看: '#98917f', 在看: '#d97c1d', 已看: '#4a9a5c' };
/** 演示数据兼容：status 可能是中文串（旧评审壳（已退役） localStorage 旧档/演示字段直读），归一为数值口径 */
export function statusNum(status: number | string): number {
  if (typeof status === 'number') return status;
  return status === '想看' ? STATUS_WANT : status === '在看' ? STATUS_WATCHING : STATUS_WATCHED;
}
export function statusColor(status: number | string): string {
  const v = statusNum(status);
  return v === STATUS_WANT ? ST_COLOR['想看'] : v === STATUS_WATCHING ? ST_COLOR['在看'] : ST_COLOR['已看'];
}
export function statusText(status: number | string): string {
  const v = statusNum(status);
  return v === STATUS_WANT ? '想看' : v === STATUS_WATCHING ? '在看' : '已看';
}

/** 豆瓣搜索页 URL（无豆瓣链接条目的直达兜底） */
export function doubanSearchUrl(name: string): string {
  return 'https://movie.douban.com/search?q=' + encodeURIComponent(name);
}

// ---------- 稳定键（CM3：file.path / new:name；演示数据无 file 回退 new:name） ----------

export function itemKey(it: CinemaItem): string {
  return it.file?.path ?? `new:${it.name}`;
}
export function itemByKey(items: CinemaItem[], key: string | undefined): CinemaItem | undefined {
  if (!key) return undefined;
  return items.find((it) => itemKey(it) === key);
}

// ---------- 海报 ----------

/** 海报内芯 HTML：有图出图（onerror 兜底换首字占位），无图出首字占位（原型 .pw>.ph 同构）；
 *  资源 URL 由调用方解析（插件 vault resourcePath，壳直接给演示字段） */
export function posterInner(item: CinemaItem, url: string | null): string {
  const ph = `<div class="ph">${esc(item.name[0] ?? '')}</div>`;
  if (!url) return ph;
  return `<img loading="lazy" src="${esc(url)}" onerror="this.outerHTML='<div class=\\'ph\\'>${esc(item.name[0] ?? '')}</div>'">`;
}

// ---------- 剧集按季合并（cinemaMergeSeasons；分组口径在 ./seasons 单源） ----------

/** 季段状态三态：已看=金实 / 在看=橙斜纹 / 未看·想看=空段（用户 2026-09-18 拍板口径） */
type SeasonSegState = 'watched' | 'watching' | 'empty';

export function seasonSegState(item: CinemaItem): SeasonSegState {
  const st = statusNum(item.status);
  return st === STATUS_WATCHED ? 'watched' : st === STATUS_WATCHING ? 'watching' : 'empty';
}

/** 合并卡聚合状态（角标口径）：任一看在 → 在看；否则任一想看 → 想看；全已看 → 已看。
 *  `extra` = 特别篇：聚合口径**含**它们（电影版特别篇刚看完，badge 该亮「已看」而不是被季拉成「在看」）。 */
export function seriesStatus(seasons: SeasonSlot[], extra: CinemaItem[] = []): number {
  const states = seasons.map((s) => statusNum(s.item.status)).concat(extra.map((it) => statusNum(it.status)));
  if (states.includes(STATUS_WATCHING)) return STATUS_WATCHING;
  if (states.includes(STATUS_WANT)) return STATUS_WANT;
  return STATUS_WATCHED;
}

/** 卡片状态（rail 计数与角标共用；合并卡取聚合态） */
export function cardStatus(e: CardEntry): number {
  return e.kind === 'series' ? seriesStatus(e.seasons, e.specials) : statusNum(e.item.status);
}

/**
 * 季圆点（2026-09-18 用户二次点名形态）：**一个圆点 = 一季**，贴在**海报左下角**，
 * **不出注释文字**——原 D1 的那句「全 N 季已看 / S6 在看 · 6/7 季」按用户要求整条去掉
 * （卡片因此回到原高度，季进度也不占名字上方的行）。
 * 三态与分段条同口径：金实 = 已看 / 橙实 = 在看 / 空心描边 = 未看·想看；季号顺序即左右顺序，
 * 季多时换行且仍左对齐（方位由用户 2026-09-18 订正为左下，原写右下）。
 * 文字去掉后信息只剩颜色，故补 `role=img` + aria-label 供读屏。
 */
export function seasonDotsHtml(seasons: SeasonSlot[]): string {
  const n = { watched: 0, watching: 0, empty: 0 };
  const dots = seasons.map((s) => {
    const st = seasonSegState(s.item);
    n[st]++;
    // data-cinema-season-key：行为层据此在悬浮该圆点时把卡片正脸换成这一季（ui.ts 委托处理）
    return `<i class="${st}" data-cinema-season-key="${esc(itemKey(s.item))}"></i>`;
  }).join('');
  const label = t('各季进度：共 {total} 季，已看 {watched}、在看 {watching}、未看 {empty}', { total: seasons.length, watched: n.watched, watching: n.watching, empty: n.empty });
  return `<span class="season-dots" role="img" aria-label="${esc(label)}">${dots}</span>`;
}

/** 卡片正脸四件（海报内芯 / 名字 / meta / 星级；`name`/`rating` 可覆盖 = 合并卡口径） */
interface CardFacePieces { poster: string; name: string; meta: string; stars: string }

/**
 * 卡片正脸件**唯一出口**：卡面渲染与「悬浮季圆点换脸」共用它——行为层不许自己拼第二套
 * 名字/meta/星级 格式（否则悬浮前后的排版口径会漂）。
 * opts.name：合并卡正脸写归一名称（老友记）而非该季全名；opts.rating：合并卡评分取**最新已评季**
 * （正脸季可能是在看不评分），普通卡留空即用条目自身评分。
 * **评分一律走平均评分**（ADR-0240）：卡片星级与数字读 avgRating，不读首评分——
 * 否则会出现「卡片显示 7.5、按评分排序却按首评分 9.0 排」的自相矛盾。
 */
export function facePiecesHtml(
  it: CinemaItem, posterUrl: string | null, opts: { name?: string; rating?: number | null } = {},
): CardFacePieces {
  const r = opts.rating !== undefined ? opts.rating : avgRating(it);
  return {
    poster: posterInner(it, posterUrl),
    name: esc(opts.name ?? it.name),
    meta: esc([it.year || '', it.director || ''].filter(Boolean).join(' · ')),
    stars: r && r > 0 ? starsHtml(r) + `<span class="num">${Number(r).toFixed(1)}</span>` : `<span class="star-none">${t('未评分')}</span>`,
  };
}

/** 星级**元素化**唯一出口（issue 403）：逐颗点亮要有可动画的「颗」，故由纯文本 ★☆ 改成五个 `<i>`。
 *  星数口径仍走 `getStarString`（含半星取整规则），文本内容逐字不变
 *  （textContent 依然是「★★★★☆」），按文本断言的消费方不受影响。
 *  `is-on` = 点亮的颗（卡片保存后逐颗点亮、表单滑杆预览都用它）。 */
export function starsHtml(rating: number): string {
  const lit = starsLit(rating);
  return Array.from({ length: 5 }, (_, i) => (i < lit ? '<i class="is-on">★</i>' : '<i>☆</i>')).join('');
}

/** 点亮的颗数（表单滑杆预览按它判断「有没有多点亮一颗」；口径同 getStarString 的 ★ 数） */
export function starsLit(rating: number): number {
  return (getStarString(rating).match(/★/g) ?? []).length;
}

/**
 * 片卡 HTML 唯一出口（desk 网格 / mob 网格 / 局部重刷共用；data-cinema-key = CM3 稳定键，
 * 合并卡为 `series:` 键）。fetching=后台抓取中 → 海报区遮罩 spinner（ADR-0113）。
 * 合并卡与普通卡同构：海报区（含季圆点）/ 名字 / meta / 星级——季圆点贴在**海报左下角**，
 * 不额外占卡片高度；正脸 = 最近观看的一季，评分取最新已评季（读作「你最近在追的那一季」）。
 * `.pw-face` 是海报内芯的独立包裹层：悬浮季圆点时行为层只换它，抓取遮罩/角标/圆点原地不动。
 */
export function cardHtml(e: CardEntry, posterUrl: string | null, fetching = false): string {
  const it = e.kind === 'series' ? e.face : e.item;
  const st = cardStatus(e);
  const p = facePiecesHtml(it, posterUrl, e.kind === 'series' ? { name: e.name, rating: e.rating } : {});
  // 深审批 B #4：卡片键盘可达——裸 div 补 tabindex/role/aria-label（片名+状态），
  // Enter/Space 开详情由 ui.ts 委托层承接（按键盘可达统一范式）
  const label = t('{name}，{status}', { name: e.kind === 'series' ? e.name : it.name, status: t(statusText(st)) });
  return `<div class="pcard${e.kind === 'series' ? ' pcard-series' : ''}" data-cinema-key="${esc(e.kind === 'series' ? e.key : itemKey(it))}" tabindex="0" role="button" aria-label="${esc(label)}"><div class="pw"><div class="pw-face">${p.poster}</div>${fetching ? '<div class="pw-fetch"><span class="pw-spin"></span></div>' : ''}
    ${st !== STATUS_WATCHED ? `<span class="badge" style="background:${statusColor(st)}">${t(statusText(st))}</span>` : ''}${it.rewatches.length ? `<span class="badge badge--re" role="img" aria-label="${esc(t('共看过 {n} 刷', { n: rewatchCount(it) }))}">${t('{n} 刷', { n: rewatchCount(it) })}</span>` : ''}${e.kind === 'series' ? seasonDotsHtml(e.seasons) : ''}</div>
    <div class="pname">${p.name}</div>
    <div class="pmeta">${p.meta}</div>
    <div class="pstars">${p.stars}</div></div>`;
}

/** 单条目片卡（pcardHtml 调用点先于合并卡存在：douban-queue 测试与语义单条入口仍用此名） */
export function pcardHtml(it: CinemaItem, posterUrl: string | null, fetching = false): string {
  return cardHtml({ kind: 'single', item: it }, posterUrl, fetching);
}

// ---------- 视图状态快照（纯层禁读 M：筛选/排序/视图显式入参） ----------

export type CinemaViewKind = 'list' | 'ai';

export interface CinemaView {
  view: CinemaViewKind;
  typeFilter: string | null;
  statusFilter: string | null;
  /** 片单筛选（null=全部；与类型/状态叠加） */
  listFilter: string | null;
  sortMode: string;
  searchKeyword: string;
}

/** 任一筛选激活（空态文案口径） */
export function viewFiltered(view: CinemaView): boolean {
  return !!(view.typeFilter || view.statusFilter || view.listFilter || view.searchKeyword);
}

/** 卡片条目是否在片单里：合并卡 = 任一季/特别篇成员命中（片单是片级语义，不认「正脸季」） */
export function cardInList(e: CardEntry, list: string): boolean {
  const members = e.kind === 'series' ? [...e.seasons.map((s) => s.item), ...e.specials] : [e.item];
  return members.some((m) => m.lists.includes(list));
}

// ---------- 共享弹窗（ADR-0103 §3：三风格共用，scoped 午夜场锚样式零复制） ----------

/** 热门短评折叠阈值（字）：超过则收成 3 行（451/687 有值，中位 39 字、最长 465） */
const HOT_FOLD_MIN = 120;

/** 详情弹窗内容（.cn-modal dm-*；海报 URL 由调用方解析） */
export function detailModalHtml(it: CinemaItem, posterUrl: string | null): string {
  const badge = (color: string, text: string) => `<span class="dm-chip" style="background:${color}">${esc(text)}</span>`;
  const rows: [string, string][] = ([
    ['类型', it.genre ?? ''],
    ['导演', it.director ?? ''],
    ['主演', it.actors ?? ''],
    ['制片国家/地区', it.region ?? ''],
    ['上映日期', it.releaseDate ?? it.year ?? ''], // 完整年月日（year 只留年，卡片/统计用）
    ['片长', it.duration ?? ''],
    ['季集', it.seasonText ? t('{ep} 集', { ep: it.seasonText }) : ''],
    ['豆瓣评分', it.doubanRating ?? ''],
  ] as [string, string][]).filter(([, v]) => v !== '');
  const hot = (it.hotComment ?? '').trim();
  const hotFold = hot.length > HOT_FOLD_MIN; // 长评收起，行为层 data-dm-fold 接线展开/收起
  const rewatched = it.rewatches.length > 0; // 重温实据：徽标 + 时间线 + 动作按钮同条件出
  // 观影足迹时间线（2026-09-30 拍板：状态日期从日期徽标挪进时间线）：
  // 想看 → 在看 → 首看 → 重温逐条升序；无重温时首看行标「已看」，有重温改标「首看」；
  // 重温记录带时刻（同日多刷可辨），行内显示到分钟，旧 date-only 档照旧
  // 「已看」行读**已看日期**、不读观影日期（issue 536）：观影日期是排序时间戳，建档/导入/标记在看
  // 都会刷它——照它渲染，一条从没看过的在看条目就会凭空多出一行「已看」（日期还是入库那天）
  const firstDate = (it.watchedDate || '').slice(0, 10);
  const wantD = (it.wantDate || '').slice(0, 10);
  const watchingD = (it.watchingDate || '').slice(0, 10);
  // 每行可带一个分值标签（ADR-0240）：平均分的来源要看得见——首看行挂首评分、每刷行挂当刷分，
  // 没打分的行如实留空（与「缺分不进分母」同一口径，不拿首评分顶替）。
  const nodes: { d: string; tag: string; score?: string; first?: boolean }[] = [];
  if (wantD) nodes.push({ d: wantD, tag: '想看' });
  if (watchingD) nodes.push({ d: watchingD, tag: '在看' });
  if (firstDate) {
    nodes.push({
      d: firstDate,
      tag: rewatched ? '首看' : '已看',
      score: it.rating && it.rating > 0 ? it.rating.toFixed(1) : '',
      first: true,
    });
  }
  for (const r of [...it.rewatches].sort((a, b) => a.at.localeCompare(b.at))) {
    nodes.push({ d: r.at.slice(0, 16), tag: '', score: r.rating && r.rating > 0 ? r.rating.toFixed(1) : '' });
  }
  nodes.sort((a, b) => a.d.localeCompare(b.d));
  // is-first = 首看节点金色高亮（非 DOM 首行——想看/在看日期可能更早排在前面）
  const timeline = nodes.length
    ? `<div class="dm-tl">${nodes.map((n) => `<div class="dm-tl-row${n.first ? ' is-first' : ''}"><i></i><span class="d">${esc(n.d)}</span>${n.tag ? `<span class="tag">${esc(t(n.tag))}</span>` : ''}${n.score ? `<span class="tag">${esc(n.score)}</span>` : ''}</div>`).join('')}</div>`
    : '';
  // 所有片单徽章（重映厅恒排最前；金实底与原重映厅 chip 同款），列在评分前
  const listChips = [...it.lists]
    .sort((a, b) => (a === REWATCH_SHELF ? -1 : b === REWATCH_SHELF ? 1 : 0))
    .map((l) => `<span class="dm-chip dm-chip--shelf">${esc(l)}</span>`)
    .join('');
  // 详情头部评分 = 平均评分（ADR-0240）；首评分与每刷分在时间线里逐行可查
  const avg = avgRating(it);
  return `<div class="cn-modal cn-modal--detail">
    <div class="dm-head"><div class="dm-poster">${posterUrl ? `<img src="${esc(posterUrl)}" onerror="this.remove()">` : ''}</div>
      <div style="flex:1;min-width:0"><div class="dm-title">${esc(it.name)}</div>
        <div class="dm-badges">${badge(typeColor(it.group), t(it.typeTag))}
          ${(() => { const st = statusNum(it.status); return st !== STATUS_WATCHED ? badge(statusColor(st), t(statusText(st))) : ''; })()}
          ${rewatched ? `<span class="dm-chip dm-chip--re">${t('{n} 刷', { n: rewatchCount(it) })}</span>` : ''}
          ${listChips}
          ${avg && avg > 0 ? `<span class="dm-stars">${getStarString(avg)}</span><span class="dm-rating">${avg.toFixed(1)}</span>` : ''}</div>
        ${it.review ? `<div class="dm-review">${esc(it.review)}</div>` : ''}
        ${timeline}</div></div>
    ${rows.length ? `<div class="dm-sec">${t('豆 瓣 信 息')}</div>` + rows.map(([k, v]) => `<div class="dm-kv"><span class="dm-kv-k">${t(k)}</span><span class="dm-kv-v">${esc(v)}</span></div>`).join('') : ''}
    ${it.doubanUrl ? `<div class="dm-kv"><span class="dm-kv-k">${t('豆瓣链接')}</span><span class="dm-kv-v"><a href="${esc(it.doubanUrl)}" target="_blank" rel="noopener">${esc(it.doubanUrl)}</a></span></div>` : ''}
    ${hot ? `<div class="dm-sec">${t('热 门 短 评')}</div><div class="dm-quote${hotFold ? ' is-fold' : ''}" data-dm-quote>${esc(hot)}</div>${hotFold ? `<button type="button" class="dm-fold j-quote-fold" data-dm-fold>${t('展开全文（{n} 字）', { n: hot.length })}</button>` : ''}` : ''}
    ${it.synopsis ? `<div class="dm-sec">${t('简 介')}</div><div class="dm-synopsis">${esc(it.synopsis)}</div>` : ''}
    <div class="dm-actions">${statusNum(it.status) === STATUS_WATCHED ? `<button class="dm-btn j-rewatch">${iconSpan(ICON.repeat)}${t('重温 +1')}</button>` : ''}<button class="dm-btn j-similar">${iconSpan(ICON.ai)}${t('找同类')}</button><button class="dm-btn j-edit">${iconSpan(ICON.edit)}${t('编辑')}</button><button class="dm-btn danger j-del">${iconSpan(ICON.del)}${t('删除')}</button></div>
  </div>`;
}

// ---------- 重温评分弹窗（ADR-0240） ----------

/**
 * 重温 +1 的二次打分弹窗（markup 单源；滑块联动 / 确定取消接线留 ui.ts）。
 * **只有评分一项**——重温是高频快操作，不该退化成填表。预填**首评分**（多数情况下这一刷与首看
 * 观感一致，拖一下就能提交），无首评分时回落 DEFAULT_RATING。
 * 出口三条（ESC / 点遮罩 / 取消钮）**一律不落盘**：不打分即取消，这次 +1 完全不生效
 * （`重看` 不追加、观影日期不刷新）。确定后分进该刷的 rating，界面评分随即按平均显示。
 */
export function rewatchRatingHtml(it: CinemaItem, nextBrush: number): string {
  const init = it.rating && it.rating > 0 ? it.rating : DEFAULT_RATING;
  return `<div class="cn-modal">
    <div class="cn-modal-title">${t('《{name}》第 {n} 刷', { name: esc(it.name), n: nextBrush })}</div>
    <div class="f-field"><span class="f-label">${t('这次的评分')}</span>
      <div class="f-range-row"><input type="range" class="f-range j-rr-range" min="1" max="10" step="0.1" value="${init}"><span class="f-range-val j-rr-val">${Number(init).toFixed(1)}</span><span class="f-stars j-rr-stars" data-lit="${starsLit(init)}">${starsHtml(init)}</span></div></div>
    <div class="dm-actions"><button class="dm-btn gold j-rr-ok">${t('记下这一刷')}</button><button class="dm-btn j-rr-cancel">${t('取消')}</button></div>
  </div>`;
}

// ---------- 合并卡详情弹窗（D1）：头部 + 各季明细行 ----------

/** 合并卡条目计数文案（`共 N 季 · M 部电影`）：季按季数；并入的条目**按各自类型**（细分 tag：
 *  电影 / 纪录片 / 日漫…）归类计数，同类合并成一个数字——2026-09-20 用户指出笼统写「特别篇」
 *  不如写对应类型（「2 部电影」一眼知道多出来的是什么）。类型为空回落所属组。
 *  卡片详情弹窗头与移动端抽屉头**同源**，禁各写一遍。 */
export function seriesCountsText(card: SeriesCard): string {
  const byType = new Map<string, number>();
  for (const it of card.specials) {
    const tag = it.typeTag || it.group;
    byType.set(tag, (byType.get(tag) ?? 0) + 1);
  }
  const extra = [...byType].map(([tag, n]) => t('{n} 部{type}', { n, type: t(tag) })).join(' · ');
  return t('共 {n} 季', { n: card.seasons.length }) + (extra ? ` · ${extra}` : '');
}

/**
 * 合并卡详情弹窗内容。头部 = 正脸（最近看的）海报 + 片名 + 共 N 季（并入条目按类型再带
 * 「· M 部电影」）+ 聚合状态 + 最新评分；正文 = 明细行，**特别篇不单开区段**
 * （2026-09-20 用户拍板：不区分季与特别篇；同日拍板整列一个口径——各季与特别篇
 * **统一按上映日期升序**，不再是「先排季、特别篇顺在其后」），行内
 * `data-cinema-season-key` = 行内条目键，点击进该条目详情、右键 / 长按出该条目的动作——
 * 季行与特别篇行同一套结构与同一套绑定。
 * **不放分节小标题与操作提示**（用户 2026-09-20 点名去掉，弹窗只留头部 + 行）。
 * **不放 找同类/编辑/删除**：三者都作用在一条笔记上，合集级无落点（口径见 ADR-0168）；
 * 行级动作落在行上。
 */
export function seriesDetailModalHtml(card: SeriesCard, posterOf: (it: CinemaItem) => string | null): string {
  const face = card.face;
  const url = posterOf(face);
  const st = seriesStatus(card.seasons, card.specials);
  const badge = (color: string, text: string) => `<span class="dm-chip" style="background:${color}">${esc(text)}</span>`;
  const thumb = (it: CinemaItem): string => {
    const url = posterOf(it);
    return `<div class="s-thumb">${url ? `<img src="${esc(url)}" alt="" onerror="this.remove()">` : ''}</div>`;
  };
  const rowOf = (it: CinemaItem, cls: string): string => {
    const sub = [
      it.group !== card.group ? esc(t(it.group)) : '', // 特别篇常是电影/纪录片：标出组，免得看着像「某一季」
      it.watchedDate ? t('观影 {date}', { date: esc(it.watchedDate.slice(0, 10)) }) : '', // 同时间线口径：读已看日期，非排序用的观影日期（issue 536）
      it.seasonText ? esc(it.seasonText) : '', // 深审批 B #6：季集原文自带单位（「2季」），不再拼「 集」出「2季 集」叠字
    ].filter(Boolean).join(' · ');
    const r = avgRating(it); // 各季行同样显示平均评分（ADR-0240，与卡片/详情同一口径）
    return `<div class="s-row${cls}" data-cinema-season-key="${esc(itemKey(it))}">${thumb(it)}
      <div class="s-mid"><div class="s-name">${esc(it.name)}</div>${sub ? `<div class="s-sub">${sub}</div>` : ''}</div>
      ${it.rewatches.length ? `<span class="s-chip s-chip--re" role="img" aria-label="${esc(t('共看过 {n} 刷', { n: rewatchCount(it) }))}">${t('{n} 刷', { n: rewatchCount(it) })}</span>` : ''}
      <span class="s-chip" style="background:${statusColor(it.status)}">${t(statusText(it.status))}</span>
      <span class="s-rate${r && r > 0 ? '' : ' none'}">${r && r > 0 ? Number(r).toFixed(1) : '—'}</span></div>`;
  };
  // 行序 = **各季与特别篇统一按上映日期升序**（最早在前）——2026-09-20 用户拍板：不再
  // 「先排季、特别篇顺在其后」，整列一个口径看上映先后。缺上映日期的排最后；日期相同
  // 季在前（季内按季号）、特别篇之间保库内原序（sort 稳定）。
  // 整列包一层 .s-list：原来头部与首行之间的间隔由「各 季 明 细」小标题的 border-top + margin 顶着，
  // 小标题去掉后首行贴住头部（2026-09-20 用户看图指出），间隔改由列表自己给（styles.css）。
  const rowSrc: { it: CinemaItem; special: boolean }[] = [
    ...seasonsByRelease(card.seasons).map((s) => ({ it: s.item, special: false })),
    ...card.specials.map((it) => ({ it, special: true })),
  ].sort((a, b) => cmpByRelease(a.it, b.it) || (a.special === b.special ? 0 : a.special ? 1 : -1));
  const rows = rowSrc.map(({ it, special }) => rowOf(it, special ? ' s-row-special' : '')).join('');
  // 头部日期徽章（issue 536）：取全卡**最晚的已看日期**——原来取 face.watchDate（正脸季的排序戳），
  // 一条在看剧也会带出「今天」看着像看过日；改用真看过的凭据，一次都没看过就不出这一格
  const watchedDays = rowSrc.map(({ it }) => it.watchedDate).filter((d): d is string => !!d).sort();
  const lastWatched = (watchedDays[watchedDays.length - 1] ?? '').slice(0, 10);
  return `<div class="cn-modal cn-modal--detail">
    <div class="dm-head"><div class="dm-poster">${url ? `<img src="${esc(url)}" onerror="this.remove()">` : ''}</div>
      <div style="flex:1;min-width:0"><div class="dm-title">${esc(card.name)}<span class="dm-n">${seriesCountsText(card)}</span></div>
        <div class="dm-badges">${badge(typeColor(card.group), t(face.typeTag))}
          ${st !== STATUS_WATCHED ? badge(statusColor(st), t(statusText(st))) : ''}
          ${card.rating && card.rating > 0 ? `<span class="dm-stars">${getStarString(card.rating)}</span><span class="dm-rating">${Number(card.rating).toFixed(1)}</span>` : ''}
          ${lastWatched ? `<span class="dm-date">${esc(lastWatched)}</span>` : ''}</div></div></div>
    <div class="s-list">${rows}</div>
  </div>`;
}

/** 组 → 细分 tag 映射（表单 choices 用；与原型 GROUP_SUBS 同序） */
export const GROUP_SUBS_OF: Record<string, string[]> = {
  电影: [], 剧集: ['国产剧', '美剧', '英剧', '德剧', '日剧', '韩剧', '哥伦比亚剧'], 动漫: ['日漫', '国漫', '美漫'], 纪录片: [], 公开课: ['公开课'],
};

/** 表单可选类型（组顺序展开细分；「其他」不入表单） */
export function formAllTags(): string[] {
  const out: string[] = [];
  for (const g of GROUP_ORDER) {
    if (g === '其他') continue;
    const subs = GROUP_SUBS_OF[g];
    if (subs.length) subs.forEach((tag) => out.push(tag));
    else out.push(g);
  }
  return out;
}

/** 表单 choices 行（类型/状态 chip；dot 色按 attr 取类型色或状态色） */
export function formChoicesHtml(values: string[], cur: string, attr: string): string {
  return values.map((v) =>
    `<button type="button" class="f-choice-btn${v === cur ? ' is-on' : ''}" data-${attr}="${v}"><span class="dot" style="background:${attr === 'f-tag' ? typeColor(getGroupForTag(v) ?? '其他') : ST_COLOR[v] ?? '#888'}"></span>${t(v)}</button>`).join('');
}

/** 状态日期行标签：三个状态各一条（编辑 / 新增正面共用） */
export function stDateLabel(stText: string): string {
  return t(stText === '想看' ? '想 看 时 间' : stText === '在看' ? '在 看 时 间' : '已 看 时 间');
}

/** 状态日期戳拆成日期 + 时刻（编辑 / 新增 / 快速标记共用）。
 *  空 = 新记录，默认当下；只有日期没有时刻的旧档，时刻先显示 00:00——不硬补。 */
export function splitStDateTime(stamp: string | null): { date: string; time: string } {
  const now = localNow();
  const clean = stamp?.trim() ?? '';
  const raw = (clean || now).replace('T', ' ');
  return {
    date: raw.slice(0, 10),
    time: raw.length >= 16 ? raw.slice(11, 16) : (clean ? '00:00' : now.slice(11, 16)),
  };
}

/** 状态日期 + 时刻行（编辑 / 新增正面共用）。 */
export function statusDateFieldHtml(stText: string, stamp: string | null): string {
  const now = localNow();
  const { date: day, time } = splitStDateTime(stamp);
  return `<div class="f-field j-st-date">
    <span class="f-label j-st-date-label">${stDateLabel(stText)}</span>
    <div class="f-date-row">
      <input type="date" class="f-input j-st-date-date" max="${esc(now.slice(0, 10))}" value="${esc(day)}">
      <input type="time" class="f-input j-st-date-time" step="60" value="${esc(time)}">
    </div>
    <div class="f-date-meta j-st-date-meta"></div>
    <div class="f-date-err j-st-date-err"></div>
  </div>`;
}

/** 添加/编辑表单弹窗内容（保存 / 解析 / 换面等接线留行为层）。
 *  新增态 = **双面卡片**（issue 395）：正面 = 名称 + 状态 + 状态日期/时刻 +（已看点开）评分/影评 + 解析按钮；
 *  点「解析」拉豆瓣 → 换到背面看全部信息。评分/影评收在正面状态下方（2026-09-21 用户拍板：
 *  点已看就要当场能填，不必等解析换面；背面是豆瓣形制信息，不放记录段）。
 *  编辑态 = 单面到底：已有笔记不必重新解析，全字段直出 + 保存。 */
export function formModalHtml(opts: { editing: boolean; name: string; typeTag: string; stText: string; rating: number; review: string; stDate?: string | null }): string {
  const { editing } = opts;
  const initSt = opts.stText;
  // f-field--name：联想下拉（issue 498 uiSuggest）的定位锚——浮层绝对定位于本字段内，须 relative
  const nameField = `<div class="f-field f-field--name"><span class="f-label">${t('名 称')}</span><input class="f-input j-name" value="${esc(opts.name)}" placeholder="${t('影视名称')}"></div>`;
  const stField = `<div class="f-field"><span class="f-label">${t('状 态')}</span><div class="f-choice j-sts">${formChoicesHtml(['想看', '在看', '已看'], initSt, 'f-st')}</div></div>`;
  const stDateField = statusDateFieldHtml(initSt, opts.stDate ?? null);
  const ratingField = `<div class="f-field j-rating" style="display:${initSt === '已看' ? '' : 'none'}"><span class="f-label">${t('评 分')}</span>
      <div class="f-range-row"><input type="range" class="f-range j-range" min="1" max="10" step="0.1" value="${opts.rating}"><span class="f-range-val j-rval">${Number(opts.rating).toFixed(1)}</span><span class="f-stars j-stars" data-lit="${starsLit(opts.rating)}">${starsHtml(opts.rating)}</span></div></div>`;
  const reviewField = `<div class="f-field j-review" style="display:${initSt === '已看' ? '' : 'none'}"><span class="f-label">${t('影 评')}</span><textarea class="f-input j-review-t" placeholder="${t('写点什么…')}">${esc(opts.review)}</textarea></div>`;
  if (editing) {
    return `<div class="cn-modal" style="width:100%">
    <div class="cn-modal-title">${t('编辑影视')}</div>
    ${nameField}
    <div class="f-field"><span class="f-label">${t('类 型')}</span><div class="f-choice j-tags">${formChoicesHtml(formAllTags(), opts.typeTag, 'f-tag')}</div></div>
    ${stField}${stDateField}${ratingField}${reviewField}
    <div class="dm-actions"><button class="dm-btn gold j-save">${t('保存')}</button></div>
  </div>`;
  }
  // 解析按钮：转圈与文案分开两个节点——行为层改文案若用 textContent 会连转圈一起抹掉。
  // 背面不再有「返回」按钮（2026-09-21 用户拍板去掉：解析完就是最终形态，没有回头路要留）
  return `<div class="cn-modal cn-modal--flip" style="width:100%">
    <div class="form-flip j-flip">
      <div class="form-face form-face--front">
        <div class="cn-modal-title">${t('添加影视')}</div>
        ${nameField}${stField}${stDateField}${ratingField}${reviewField}
        <div class="dm-actions"><button class="dm-btn gold j-parse"><span class="f-spin"></span><span class="j-parse-text">${t('解析')}</span></button></div>
      </div>
      <div class="form-face form-face--back">
        <div class="j-back"></div>
        <div class="dm-actions"><button class="dm-btn gold j-save">${t('保存')}</button></div>
      </div>
    </div>
  </div>`;
}

/** 卡片背面的豆瓣字段（数据来自豆瓣查询，**尚未落盘**——展示的是「即将写入」的值） */
export interface FormPreviewData {
  posterUrl: string;
  title: string;
  typeTag: string;
  genre: string;
  director: string;
  actors: string;
  region: string;
  releaseDate: string;
  duration: string;
  doubanRating: string;
  doubanUrl: string;
  hotComment: string;
}

/** 背面里需要由行为层回填的当前值（分类与状态可点改，见下方下拉） */
interface FormBackOpts {
  typeTag: string;
  stText: string;
  /** 分类仍在判定中（2026-09-21）：徽标显示占位骨架，出结果后由行为层就地替换 */
  classifying?: boolean;
  /** 我的记录（2026-09-21 用户拍板）：解析翻到背面后，正面填的**评分 / 影评**与**观影日期**
   *  也要看得见——与详情弹窗同形制（星级+分数、日期、影评）**只读展示，不带控件**。
   *  取值口径由行为层给：评分/影评取正面已填值，日期走保存时的同一判据（ui.watchDateOf）。
   *  ⚠ 星级/日期**不能塞进 `.dm-badges` 行**：分类判定回来的 `updateBadges()` 整行重写，
   *  塞那儿会被冲掉（2026-09-21 用户实测「分类填充后观影日期和评分又消失了」）。 */
  rating?: number;
  watchDate?: string;
  review?: string;
}

/** 分类徽标：判定中显示占位骨架（不预告默认值，避免「先看到一个错值再变」），
 *  出结果后可点开候选清单。渲染与就地更新共用同一份 markup（行为层别手拼第二份）。 */
export function formTagChipHtml(typeTag: string, pending = false): string {
  if (pending) return '<span class="dm-chip dm-chip--pick is-pending"><span class="dm-skel"></span></span>';
  return `<button type="button" class="dm-chip dm-chip--pick" data-pick="tag" style="background:${typeColor(getGroupForTag(typeTag) ?? '其他')}">${esc(t(typeTag))}</button>`;
}

/** 状态徽标：与分类同形制、同一套 dm-pick 机制 */
export function formStChipHtml(stText: string): string {
  return `<button type="button" class="dm-chip dm-chip--pick" data-pick="st" style="background:${ST_COLOR[stText] ?? '#888'}">${esc(t(stText))}</button>`;
}

/** 卡片背面（issue 395）：**与详情弹窗同形制**（dm-head + 豆瓣信息 + 热门短评）。
 *  唯一区别：详情弹窗的类型/状态是只读徽标，这里是可点下拉（点击展开候选，选中即回填）。
 *  评分/影评的可填控件在正面状态下方（2026-09-21 拍板：点已看当场能填）；背面把那三项
 *  **显示**出来（issue 409 追加拍板：解析后翻不过去，背面得看得见自己填了什么）。
 *  徽标不带小三角（2026-09-21 用户拍板：能点就够了，不额外加装饰性指示）。 */
export function formBackHtml(d: FormPreviewData | null, o: FormBackOpts): string {
  if (!d) return '';
  const rows = ([
    ['豆瓣类型', d.genre],
    ['导演', d.director],
    ['主演', d.actors],
    ['制片国家/地区', d.region],
    ['上映日期', d.releaseDate],
    ['片长', d.duration],
    ['豆瓣评分', d.doubanRating],
  ] as [string, string][]).filter(([, v]) => v !== '');
  const hot = (d.hotComment ?? '').trim();
  const rc = (o.rating ?? 0) > 0 ? (o.rating as number) : 0;
  const dateText = (o.watchDate ?? '').slice(0, 10);
  const reviewText = (o.review ?? '').trim();
  const tagItems = formAllTags()
    .map((tag) => `<button type="button" class="dm-pick-item${tag === o.typeTag ? ' is-on' : ''}" data-f-tag="${esc(tag)}"><span class="dot" style="background:${typeColor(getGroupForTag(tag) ?? '其他')}"></span>${esc(t(tag))}</button>`)
    .join('');
  const stItems = ['想看', '在看', '已看']
    .map((s) => `<button type="button" class="dm-pick-item${s === o.stText ? ' is-on' : ''}" data-f-st="${esc(s)}"><span class="dot" style="background:${ST_COLOR[s] ?? '#888'}"></span>${esc(t(s))}</button>`)
    .join('');
  // 海报：骨架垫在底下，img 加载完加 is-ready 淡入（onload 顺带给 .dm-poster 收掉骨架动画）
  return `
    <div class="dm-head">
      <div class="dm-poster">${d.posterUrl ? `<img src="${esc(d.posterUrl)}" alt="" onload="this.parentNode.classList.add('is-ready')" onerror="this.remove()">` : ''}</div>
      <div style="flex:1;min-width:0">
        <div class="dm-title">${esc(d.title)}</div>
        <div class="dm-badges">${formTagChipHtml(o.typeTag, !!o.classifying)}${formStChipHtml(o.stText)}</div>
        ${rc || dateText ? `<div class="dm-record">
          ${rc ? `<span class="dm-stars">${getStarString(rc)}</span><span class="dm-rating">${Number(rc).toFixed(1)}</span>` : ''}
          ${dateText ? `<span class="dm-date">${esc(dateText)}</span>` : ''}</div>` : ''}
        ${reviewText ? `<div class="dm-review">${esc(reviewText)}</div>` : ''}
      </div>
    </div>
    <div class="dm-pick-list" data-pick-list="tag">${tagItems}</div>
    <div class="dm-pick-list" data-pick-list="st">${stItems}</div>
    ${rows.length ? `<div class="dm-sec">${t('豆 瓣 信 息')}</div>` + rows.map(([k, v]) => `<div class="dm-kv"><span class="dm-kv-k">${t(k)}</span><span class="dm-kv-v">${esc(v)}</span></div>`).join('') : ''}
    ${d.doubanUrl ? `<div class="dm-kv"><span class="dm-kv-k">${t('豆瓣链接')}</span><span class="dm-kv-v"><a href="${esc(d.doubanUrl)}" target="_blank" rel="noopener">${esc(d.doubanUrl)}</a></span></div>` : ''}
    ${hot ? `<div class="dm-sec">${t('热 门 短 评')}</div><div class="dm-quote">${esc(hot)}</div>` : ''}
  `;
}

// 删除确认弹窗：行为层 openConfirm 走本域 confirmCinema（.cn-modal 那张纸，2026-11-01 换下
// core/flow-dialog——流程框挂 body，域皮套不进去）；confirmModalHtml 早已退役。

// ---------- AI 荐片页（共享页；画像/结果状态显式入参） ----------

/** AI 推荐结果条目（插件 smartcat 返回与壳演示池字段不同，取兼容回退） */
function aiRecName(r: any): string {
  return r?.title || r?.name || t('未命名');
}
function aiRecMeta(r: any): string {
  return r?.meta || [r?.type, r?.director].filter(Boolean).join(' · ');
}

/** AI 荐片页输入快照（running/waitMsg/error/results = M 同构；pref = 画像行；inLibrary = 查库回调） */
export interface AiPageInput {
  running: boolean;
  waitMsg: string;
  error: string | null;
  results: any[] | null;
  pref: string;
  inLibrary: (name: string) => boolean;
}

/** AI 荐片页 HTML（待机/等待/失败/结果四态；按钮钩子 data-cinema-ai-start / data-rec-add） */
export function aiPageHtml(inp: AiPageInput): string {
  if (inp.running) {
    return `<div class="ai-guide"><div class="ai-spin"></div>
      <span class="ai-ic">${iconSpan(ICON.ai)}</span><div class="ai-title">${esc(inp.waitMsg || t('AI 正在分析你的观影口味…'))}</div>
      <div class="ai-sub">${t('正在生成推荐，请稍候')}</div></div>`;
  }
  if (inp.error) {
    return `<div class="ai-guide"><span class="ai-ic ai-err-ic">${iconSpan(ICON.ai)}</span>
      <div class="ai-title">${t('AI 分析失败')}</div><div class="ai-sub">${esc(inp.error)}</div>
      <button class="ai-start j-ai-start" data-cinema-ai-start>${t('重试')}</button></div>`;
  }
  if (inp.results && inp.results.length > 0) {
    const cards = inp.results.map((rec: any, i: number) => {
      const name = aiRecName(rec);
      const inLib = inp.inLibrary(name);
      return `<div class="rec-card"><div class="rec-main"><div class="rec-name">${esc(name)}
        <a href="${esc(doubanSearchUrl(name))}" target="_blank" rel="noopener" title="${t('在豆瓣搜索')}">${iconSpan(ICON.globe)}</a></div>
        <div class="rec-meta">${esc(aiRecMeta(rec))}</div><div class="rec-reason">${esc(rec?.reason || '')}</div></div>
        <button class="rec-add" data-rec-add="${i}"${inLib ? ' disabled' : ''}>${inLib ? t('已在库中') : t('＋ 想看')}</button></div>`;
    }).join('');
    return `<div class="ai-pref">${t('偏好：')}<b>${esc(inp.pref)}</b></div>
      <div class="rec-list">${cards}</div>
      <div style="text-align:center;margin-top:14px"><button class="dm-btn j-ai-more" data-cinema-ai-start>${iconSpan(ICON.ai)}${t('换一批')}</button></div>`;
  }
  return `<div class="ai-pref">${t('偏好：')}<b>${esc(inp.pref)}</b></div>
    <div class="ai-guide">
      <div class="ai-title">${t('让 AI 读懂你的片库')}</div>
      <div class="ai-sub">${t('基于你的评分、影评与偏好标签生成荐片，<br>结果可直接加入想看清单')}</div>
      <button class="ai-start j-ai-start" data-cinema-ai-start>${iconSpan(ICON.ai)}${t('开始推荐')}</button></div>`;
}

// ---------- 长按抽屉头部（动作行由 core/item-actions 统一渲染：见 ui.ts openSheet） ----------

/** 抽屉头部（海报 + 名称 + meta 行；海报 URL 由调用方解析）。动作行不再自绘——
 *  移动端抽屉与桌面菜单统一走 core/item-actions（ADR：手势与浮层单源）。 */
export function sheetHeadHtml(it: CinemaItem, posterUrl: string | null): string {
  return `<div class="cn-sheet-head">${posterUrl ? `<img class="cn-sheet-poster" src="${esc(posterUrl)}" onerror="this.remove()">` : ''}
    <div><div class="cn-sheet-name">${esc(it.name)}</div><div class="cn-sheet-sub">${esc(it.year || '')} · ${esc(it.director || it.group)} · ${t(statusText(it.status))}</div></div></div>`;
}

/** 合并卡抽屉头部（同 class 同构，数据取卡片自身）：卡片没有「哪一个条目」可指——
 *  头部写归一剧名 + `共 N 季 · M 部电影` 计数（正脸季海报），与卡片详情弹窗头部同一套计数文案。 */
export function seriesSheetHeadHtml(card: SeriesCard, posterUrl: string | null): string {
  return `<div class="cn-sheet-head">${posterUrl ? `<img class="cn-sheet-poster" src="${esc(posterUrl)}" onerror="this.remove()">` : ''}
    <div><div class="cn-sheet-name">${esc(card.name)}</div><div class="cn-sheet-sub">${esc(seriesCountsText(card))}</div></div></div>`;
}

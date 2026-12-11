/**
 * 内容首页 river 布局（ADR-0105 布局差异层）：面板骨架/头行周历/全部域入口行/
 * 时间线河卡/明天预告卡/移动端瓦片。共享口径与规则纯函数见 ../../shared.ts；
 * 本文件只写「活动河三栏」这一布局的排布 markup。
 */
import {
  esc, iconSpan, DOMAIN_MAP, domainColor, visibleDomains,
  buildDots, buildNotes, buildPreviews, dotOf, riverCountText, entryCaption,
  DEFAULT_TIMELINE_FILTER, eventVisible,
  type RiverData, type RiverWeekDay, type TimelineFilter,
} from '../../shared';

/* ---------- 面板骨架 ---------- */

/** 面板框架（头行 + 三栏 grid；数据区留空由 renderAll 填充，与 ui.ts createOverlay 同构）。
 *  关闭钮挂 core 触控热区（ui P2-2，设计手册 §8.2）：36px + --sm 外扩 4px = 44px 命中
 *  （仅 pointer:coarse 生效，桌面零影响） */
export function panelFrameHtml(): string {
  return `
    <div class="bz-panel-frame bz-home-panel bz-panel-mtop bz-main-panel">
      <div class="bz-home-head">
        <div class="bz-home-week" data-home-week></div>
        <span class="bz-home-date" data-home-date></span>
        <div role="button" tabindex="0" class="bz-home-close bz-touch-target--sm" data-home-close title="关闭" aria-label="关闭">${iconSpan('x')}</div>
      </div>
      <div class="bz-home-body">
        <div class="bz-home-grid">
          <div class="bz-home-entries" data-home-entries></div>
          <div class="bz-home-flow" data-home-flow></div>
          <div class="bz-home-next" data-home-next></div>
          <div class="bz-home-tiles" data-home-tiles></div>
        </div>
      </div>
    </div>`;
}

/** 数据未到/采集失败的骨架占位：全部域列（不闪空内容）。
 *  H4（呈报#31）：骨架期不放「全 部 域」标题——数据到达后的 entriesHtml 并无此标题，
 *  骨架期先放会让标题闪现后消失；改骨架线条占位（宽度错落模拟行列表；常量串无注入面） */
export function loadingEntriesHtml(): string {
  return '<div class="bz-home-sk">'
    + '<span class="bz-home-sk-line" style="width:46%"></span>'
    + '<span class="bz-home-sk-line" style="width:88%"></span>'
    + '<span class="bz-home-sk-line" style="width:70%"></span>'
    + '<span class="bz-home-sk-line" style="width:82%"></span>'
    + '<span class="bz-home-sk-line" style="width:64%"></span>'
    + '<span class="bz-home-sk-line" style="width:58%"></span>'
    + '</div>';
}

/** 数据未到/采集失败的骨架占位：时间线列 */
export function loadingFlowHtml(): string {
  return '<div class="bz-home-flow-empty">正在汇入今天的痕迹…</div>';
}

/** 数据未到的骨架占位：明天预告列（只出标题 + 骨架线）。
 *  不复用 buildPreviews 的空数据分支——那会编出「剪藏库已清空」这类还没采到就已经下结论的假文案。 */
export function loadingNextHtml(): string {
  return '<div class="bz-home-sec-t bz-home-sec-t--ai">明 天 预 告</div>'
    + '<div class="bz-home-sk">'
    + '<span class="bz-home-sk-line" style="width:78%"></span>'
    + '<span class="bz-home-sk-line" style="width:56%"></span>'
    + '<span class="bz-home-sk-line" style="width:86%"></span>'
    + '<span class="bz-home-sk-line" style="width:62%"></span>'
    + '</div>';
}

/** 时间线列失败位（func P3-1 三态之「失败」）：行级警示文案，与「正在汇入…」（加载）、
 *  「还没有留下痕迹」（空）可区分——不用「正在」系时态词防与加载态混淆；
 *  重试入口不在此重复挂（entries 失败大卡上一颗重试钮，成功后两列一并恢复） */
export function flowFailedHtml(): string {
  return '<div class="bz-home-flow-empty bz-home-flow-empty--fail">时间线没能汇入今天的痕迹。</div>';
}

/* ---------- 周历（7 格动静历，hit=当天有动静，sel=当前查看日） ---------- */

/** 倒排：最新在前；每格只出星期中文（2026-09-23 用户拍板：保留星期中文，去掉日期数字行）。
 *  aria-pressed 表达选中态（ui P3-3）：读屏用户 Tab 进周历能听出「当前在看哪天」；
 *  点选切换走 ui.ts 局部更新（周历 DOM 不重建），aria 属性在那边同步 */
export function weekHtml(week: RiverWeekDay[], todayDateStr: string, selDate: string): string {
  // 2026-09-23 用户拍板：回退「色块」版——每格一条圆角色块 + 星期中文（三/二/一…），不带日期数字。
  // 今天不再靠「今」字（数字行已去），改红色星期字标（切到别的天也认得出哪天是今天）。
  // 类名契约不动（--hit/--sel/--today、data-home-weekday、bz-home-wk-n），样式见 styles.css 头排段
  return week.map((w) => {
    const isToday = w.dateStr === todayDateStr;
    const sel = w.dateStr === selDate;
    return '<div role="button" tabindex="0" class="bz-home-wk' + (w.hit ? ' bz-home-wk--hit' : '') + (isToday ? ' bz-home-wk--today' : '') + (sel ? ' bz-home-wk--sel' : '') + '"'
      + ' data-home-weekday="' + w.dateStr + '" aria-pressed="' + (sel ? 'true' : 'false') + '" aria-label="' + (isToday ? '今天' : w.label) + (w.hit ? '，有动静' : '') + '">'
      + '<i></i><span class="bz-home-wk-n">' + w.weekday + '</span></div>';
  }).join('');
}

/* ---------- 全部域入口行 ---------- */

/**
 * 全部域入口行。order = 该端持久化顺序、hidden = 隐藏域（两者都空 = 默认全量顺序，
 * 见 shared.visibleDomains）；本层只负责按序渲染可见域，顺序/显隐的编辑在设置弹窗里。
 *
 * 2026-09-11 用户要求：**去掉行尾 hover 出现的 `→`**（`bz-home-ego` 已退役）——
 * 它排在灰字之后，等于把灰字顶离了右缘；删掉后灰字（`bz-home-ect`，margin-left:auto）
 * 自然成为行内最后一项、贴右缘。
 *
 * `dimmed`（2026-12-01）：背后是外部插件、且本机没装好的域 id 集合——整行加灰化类，
 * 灰字换成该域自己的 `dimHint`（「未安装 · 点击安装」），别让灰行右侧还挂着副题让人猜。
 * 纯层只吃这个集合，装没装由 home/ui.ts 查盘后传进来（本层不碰 IO）。
 */
export function entriesHtml(
  data: RiverData,
  order?: readonly string[],
  hidden?: readonly string[],
  dimmed?: ReadonlySet<string>,
): string {
  const dotsMap = buildDots(data);
  return visibleDomains(order, hidden).map((d) => {
    // 首屏壳（pending）还没采到任何痕迹：彩点留「未定」不落色，别把「还没采」画成「今天没动静」。
    // 慢数据到位后 ui.patchRowEl 会用真彩点换掉（与 tilesHtml 同一条规则）。
    const dot = data.pending ? 'pending' : dotOf(dotsMap, d.id);
    const dim = dimmed?.has(d.id) === true;
    const ct = entryCaption(d, data, dim);
    return '<div role="button" tabindex="0" class="bz-home-erow' + (dim ? ' bz-home-erow--dim' : '') + '" data-home-go="' + d.id + '">'
      + '<span class="bz-home-dot bz-home-dot--' + dot + '"></span>'
      + '<span class="bz-home-eic" style="color:' + domainColor(d.id) + '">' + iconSpan(d.icon) + '</span>'
      + '<span class="bz-home-enm">' + esc(d.name) + '</span>'
      + '<span class="bz-home-ect">' + esc(ct) + '</span></div>';
  }).join('');
}

/* ---------- 时间线河卡 ---------- */

/** 时间线渲染选项（issue 287：内容过滤 / 时刻列 / 字号档 都从设置来）
 *  缺省 = 与改版前观感一致（全类 / 显时刻 / 标准字号）。 */
export interface FlowOpts {
  /** 内容过滤（产出/状态推进/点评）；缺省 DEFAULT_TIMELINE_FILTER */
  filter?: TimelineFilter;
  /** 显示时刻列（关掉整列隐藏，track 随之收窄）；缺省 true */
  showTime?: boolean;
  /** 字号档（compact/normal/loose → 数据属性，样式见 styles.css）；缺省 normal */
  size?: string;
}

/**
 * 时间线河卡。view = 要渲染哪一天（'YYYY-MM-DD'）。
 * 过滤在**渲染层**做（不是在采集层）：切开关要即时可见，重采一遍 vault 太贵，
 * 而痕迹本身已在 RiverData.days 里。代价是 summary/彩点仍按全量算——这是有意的，
 * 「今天有动静」不该因为我关了「已跳过」就变暗。
 * 判据 = shared.eventVisible（事件直带 kind 优先，见 issue 305 / ADR-0132）。
 * 过滤后当天为空 + 原本有痕迹 → 给「被过滤掉了」的专属空态，别让用户以为数据丢了。
 *
 * 排序：**新 → 旧**（2026-09-17 用户点名）——翻转只在渲染层做：
 * 数据层 days[].events 仍保持升序（buildNotes 的点评锚点 index 是升序下标，
 * firstTs / summary 派生也按升序写），在数据层 reverse 会把点评挂错行。
 */
export function flowHtml(data: RiverData, view: string, opts: FlowOpts = {}): string {
  const filter = opts.filter ?? DEFAULT_TIMELINE_FILTER;
  const showTime = opts.showTime !== false;
  const size = opts.size ?? 'normal';
  const day = data.days.find((d) => d.dateStr === view) ?? data.today;
  const isToday = day.dateStr === data.today.dateStr;
  const wrap = (inner: string): string =>
    '<div class="bz-home-timeline" data-tl-size="' + size + '" data-tl-time="' + (showTime ? '1' : '0') + '">' + inner + '</div>';
  // 点评开关：关掉就整条不生成（而不是生成后不渲染——省得下面 find 拿到空）
  const notes = isToday && filter.notes ? buildNotes(data) : [];
  // 点评的 index 指向**过滤前**的事件下标，故过滤前先把 index 带上；
  // 过滤后整列翻转 = 时间线新到旧（最新那笔在顶，往下才有「动手那一笔」）
  const kept = day.events
    .map((e, i) => ({ e, i }))
    .filter(({ e }) => eventVisible(e, filter))
    .reverse();
  const body = kept.map(({ e, i }) => {
    const note = notes.find((n) => n.index === i);
    // 挂着「日记还空着」提醒的那条染琥珀点：只认它带没带这条点评，不认它在列的哪一端
    // （排序以后可能再翻，写死「末条」会跟着走势走错）
    const warn = note && note.text.indexOf('日记') >= 0 ? ' bz-home-ev--warn' : '';
    const memoId = e.domain;
    const dmColor = domainColor(memoId);
    const dmName = DOMAIN_MAP.get(memoId)?.name ?? e.domain;
    const dmIcon = DOMAIN_MAP.get(memoId)?.icon ?? '';
    return '<div class="bz-home-ev' + warn + '">'
      + (showTime ? '<span class="bz-home-ev-tm">' + esc(e.timeLabel) + '</span>' : '')
      + '<div class="bz-home-ev-bd"><div class="bz-home-ev-tx">'
      + '<span class="bz-home-ev-dm" style="background:' + dmColor + '">' + iconSpan(dmIcon) + esc(dmName) + '</span>'
      + esc(e.text) + '</div>'
      + (note ? '<div class="bz-home-ev-note">' + esc(note.text) + '</div>' : '')
      + '</div></div>';
  }).join('');
  if (kept.length) return wrap(body);
  // 空态两种：本来就没痕迹 / 有痕迹但被过滤光了（后者要告诉用户「东西在，只是没显示」）
  if (day.events.length) {
    // 文案不写死 <br>：窄列里硬换行 + 自动折行会叠加成「破折号/半句单独甩一行」，
    // 交给容器自然折行（2026-12-10 用户反馈「第二行错位、断得很难看」）。
    return wrap('<div class="bz-home-flow-empty">这一天有痕迹，但都被「内容过滤」挡掉了。去 <b>设置 → 首页 → 内容过滤</b> 把想看的类别勾上。</div>');
  }
  return wrap('<div class="bz-home-flow-empty">这一天还没有留下痕迹。<b>写一篇日记</b>、点一轮番茄、读几页书——都会出现在这条河里。</div>');
}

/* ---------- 明天预告卡 ---------- */

/** 明天预告卡（第三栏；issue 287 起整块可由设置关掉 → 关时返回空串，ui 层据此连栏一起收敛） */
export function nextHtml(data: RiverData, enabled = true): string {
  if (!enabled) return '';
  return '<div class="bz-home-sec-t bz-home-sec-t--ai">明 天 预 告</div>'
    + buildPreviews(data).map((pr) =>
        '<div role="button" tabindex="0" class="bz-home-pr" data-home-go="' + pr.go + '">'
        + '<div class="bz-home-pr-h">' + esc(pr.h) + '</div><div>' + esc(pr.b) + '</div>'
        + '<span class="bz-home-pr-go">' + esc(pr.goLabel) + '</span></div>'
      ).join('');
}

/* ---------- 移动端全部域单列瓦片（桌面隐藏；单列顺序 时间线 → 预告 → 瓦片） ----------
 * order = 移动端持久化顺序、hidden = 隐藏域（与桌面各排各的） */

export function tilesHtml(
  data: RiverData,
  order?: readonly string[],
  hidden?: readonly string[],
  dimmed?: ReadonlySet<string>,
): string {
  const dotsMap = buildDots(data);
  return '<div class="bz-home-m-tiles">'
    + visibleDomains(order, hidden).map((d) => {
        // 首屏壳（pending）同 entriesHtml：彩点不落色，等慢数据到位再由 ui.patchRowEl 换真彩点
        const dot = data.pending ? 'pending' : dotOf(dotsMap, d.id);
        // 未装的外部插件（2026-12-01）：与桌面入口行同一口径——灰化 + 灰字换安装提示
        const dim = dimmed?.has(d.id) === true;
        const ct = entryCaption(d, data, dim);
        return '<div role="button" tabindex="0" class="bz-home-m-tile' + (dim ? ' bz-home-m-tile--dim' : '') + '" data-home-go="' + d.id + '">'
          + '<span class="bz-home-dot bz-home-dot--' + dot + '"></span>'
          + '<span class="bz-home-eic" style="color:' + domainColor(d.id) + '">' + iconSpan(d.icon) + '</span>'
          + '<span class="bz-home-enm">' + esc(d.name) + '</span>'
          + '<span class="bz-home-ect">' + esc(ct) + '</span></div>';
      }).join('')
    + '</div>';
}

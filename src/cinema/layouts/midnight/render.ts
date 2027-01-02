/**
 * 午夜场布局（ADR-0105 布局差异层）：desk/mob 双壳骨架、侧栏 rail、移动 chips、
 * 视图装配（列表/AI/分析页头）与渲染胶水。共享口径与共享弹窗/AI 页见 ../../shared.ts；
 * 本文件只写「午夜场」这一布局的排布差异（gazette/booth 风格延后，清单与设置键已备）。
 * 纯层契约同 shared：禁 obsidian/core 服务、禁模块级可变状态（数据与视图状态显式入参）、
 * 图标 `<i data-lucide>` 占位。jsdom 无布局值依赖（本层不读 offsetWidth 等布局口径）。
 */
import { esc, iconSpan } from '../../../core/ui/str';
import { t } from '../../../i18n/strings';
import { GROUP_ORDER } from '../../constants';
import {
  ICON, ST_COLOR, statusText, typeColor,
  cardHtml, cardStatus, cardInList, viewFiltered,
  type CinemaView,
} from '../../shared';
import { cardFace, cardGroup, type CardEntry } from '../../seasons';
import type { CinemaItem } from '../../state';

// ---------- 壳骨架 ----------

/** desk 壳（900×620：左侧栏 + 主视图；j-groups/j-status/j-view 为渲染挂点） */
export function midnightDeskHtml(): string {
  return `<section class="bz-cinema--midnight bz-main-panel" data-cinema-root="midnight">
    <div class="d-body">
      <aside class="d-rail">
        <div class="rail-brand"><h1>${t('影院')}</h1><div class="en">CINEMA CLUB</div></div>
        <div class="rail-sec">
          <div class="rail-label">${t('类 型')}</div>
          <div class="j-groups"></div>
          <div class="rail-label" style="padding-top:14px">${t('状 态')}</div>
          <div class="j-status"></div>
          <div class="j-lists"></div>
        </div>
        <div class="rail-foot">
          <button class="rail-item j-tool" data-tool="ai">${iconSpan(ICON.ai)}${t('AI 荐片')}</button>
          <button class="rail-item j-tool" data-film-open>${iconSpan(ICON.stat)}${t('观影分析')}</button>
        </div>
      </aside>
      <div class="d-main j-view"></div>
    </div>
  </section>`;
}

/** mob 壳（移动端独立自绘；j-mtitle/j-mcnt/j-chips/j-mq/j-mview 为渲染挂点） */
export function midnightMobHtml(): string {
  return `<section class="mob bz-cinema--midnight bz-panel-mtop bz-main-panel" data-cinema-root="midnight">
    <div class="m-head"><h2 class="j-mtitle">${t('全部')}</h2><span class="cnt j-mcnt"></span>
      <span class="m-acts">
        <button class="add j-madd bz-touch-target bz-touch-target--lg" data-cinema-add title="${t('添加影片')}">${iconSpan(ICON.add)}</button>
        <button class="m-tool j-import bz-touch-target bz-touch-target--lg" title="${t('导入片单')}">${iconSpan(ICON.import)}</button>
        <button class="m-tool j-import-mine bz-touch-target bz-touch-target--lg" title="${t('从豆瓣导入我的标记')}">${iconSpan(ICON.mine)}</button>
        <button class="m-tool j-mai bz-touch-target bz-touch-target--lg" title="${t('AI 荐片')}">${iconSpan(ICON.ai)}</button>
        <button class="m-tool j-mstat bz-touch-target bz-touch-target--lg" title="${t('观影分析')}" data-film-open>${iconSpan(ICON.stat)}</button>
        <button class="m-tool j-mclose bz-touch-target bz-touch-target--lg" title="${t('关闭')}">${iconSpan(ICON.close)}</button>
      </span>
    </div>
    <div class="m-chips j-chips"></div>
    <label class="m-search">${iconSpan(ICON.search)}<input class="j-mq" placeholder="${t('搜索片名、类型、导演、主演、影评…')}"><button type="button" class="q-clear" data-cinema-clear title="${t('清空搜索')}" aria-label="${t('清空搜索')}" hidden>${iconSpan(ICON.close)}</button></label>
    <div class="m-scroll j-mview"></div>
  </section>`;
}

// ---------- 侧栏 / chips ----------

const railRow = (on: boolean, attr: string, color: string, name: string, n: number) =>
  `<button class="rail-item${on ? ' is-on' : ''}" ${attr}><span class="dot" style="background:${color}"></span>${esc(t(name))}<span class="n">${n}</span></button>`;

/** 侧栏 rail（类型 + 状态 + 片单三组；计数 = **卡片**数——合并开后「剧集 9」与网格 9 张卡对得上，
 *  不是「库里 33 个季笔记」那种点了对不上的数）。
 *  **片单筛选生效时，类型组 / 状态组两组的基数收窄到该片单**（issue 535，见下方 scope 注）；
 *  「全部」与片单组各行不受影响。
 *  片单组（j-lists）：内置「重映厅」+ 自建片单，成员计数同卡片口径（合并卡任一成员命中算）；
 *  无任何片单时整组不出。金色圆点与「全部」同源（片单无类型色语义）。
 *  ai/stat 页 rail 整体熄灭（含「全部」）——它是列表视图的筛选控件，非列表页不表达选中 */
export function railHtml(cards: CardEntry[], view: CinemaView, lists: string[] = []): { groups: string; status: string; lists: string } {
  const listOn = view.view === 'list';
  // 选中片单时，类型组 / 状态组计数改以**该片单的卡片集**为基数（issue 535，2026-10-01 拍板）：
  // 侧栏数字得跟网格对得上——「片单·漫威」下点「电影 3」就该看到 3 张。
  // 「全部」保持库内总数（它是回主视图的出口）；片单组各行保持各自成员数（本就是清单级计数，
  // 若也收敛成本片单与各片单的交集，其余行会整排归零，看着像坏了）。
  const scope = view.listFilter ? cards.filter((e) => cardInList(e, view.listFilter as string)) : cards;
  const g: Record<string, number> = {};
  const c: Record<string, number> = { 想看: 0, 在看: 0, 已看: 0 };
  scope.forEach((e) => { const grp = cardGroup(e); g[grp] = (g[grp] || 0) + 1; c[statusText(cardStatus(e))]++; });
  let groups = railRow(listOn && !view.typeFilter && !view.statusFilter && !view.listFilter, 'data-g="全部"', 'var(--gold)', '全部', cards.length);
  for (const name of GROUP_ORDER) {
    groups += railRow(listOn && view.typeFilter === name && !view.statusFilter, `data-g="${name}"`, typeColor(name), name, g[name] || 0);
  }
  let status = '';
  for (const s of ['想看', '在看', '已看'] as const) {
    status += railRow(listOn && view.statusFilter === s, `data-s="${s}"`, ST_COLOR[s], s, c[s]);
  }
  let listsHtml = '';
  if (lists.length) {
    listsHtml = `<div class="rail-label" style="padding-top:14px">${t('片 单')}</div>`;
    for (const name of lists) {
      const n = cards.filter((e) => cardInList(e, name)).length;
      listsHtml += railRow(listOn && view.listFilter === name, `data-l="${esc(name)}"`, 'var(--gold)', name, n);
    }
  }
  return { groups, status, lists: listsHtml };
}

/** 移动端筛选 chips（全部/类型/状态/片单横滑条；ai/stat 页同 rail 口径整体熄灭）。
 *  片单组（2026-09-30 补）：桌面侧栏片单区的移动端等价物，书签图标区分类型/状态，
 *  `data-l` 由全端筛选委托（ui.ts railBtn 分支）接管，与桌面同一套切换语义。
 *  `bz-touch-target--lg`：触屏（pointer:coarse）::after 外扩热区（core 单源，视觉零改动，
 *  绝对定位外扩不触发横滑容器额外滚动宽度；desk 的 rail/seg 等鼠标惯用件不挂）。 */
export function chipsHtml(view: CinemaView, lists: string[] = []): string {
  const listOn = view.view === 'list';
  let html = `<button class="chip bz-touch-target--lg${listOn && !view.typeFilter && !view.statusFilter && !view.listFilter ? ' is-on' : ''}" data-c="all">${iconSpan(ICON.grid)}${t('全部')}</button>`;
  for (const name of GROUP_ORDER) {
    html += `<button class="chip bz-touch-target--lg${listOn && view.typeFilter === name && !view.statusFilter ? ' is-on' : ''}" data-c="${name}">${t(name)}</button>`;
  }
  for (const s of ['想看', '在看', '已看'] as const) {
    html += `<button class="chip bz-touch-target--lg${listOn && view.statusFilter === s ? ' is-on' : ''}" data-s="${s}">${t(s)}</button>`;
  }
  for (const name of lists) {
    html += `<button class="chip bz-touch-target--lg${listOn && view.listFilter === name ? ' is-on' : ''}" data-l="${esc(name)}">${iconSpan(ICON.shelf)}${esc(t(name))}</button>`;
  }
  return html;
}

// ---------- 视图装配 ----------

/** 空态页（筛选无命中 / 库空两态）。
 *  库空态附一条视频教程（剪藏本空册同语义）：没片子时最需要「这东西怎么用」，
 *  点击由 ui.ts 的 sec 级委托（data-cinema-tut）接住，URL 不落纯层。
 *  视觉全部落 styles.css（cn-empty-hint / cn-empty-clear），纯层不带内联样式。 */
export function emptyPageHtml(filtered: boolean): string {
  return `<div class="cn-empty-page"><div class="big">${filtered ? t('无匹配影片') : t('影片空空如也')}</div>
    ${filtered
      ? `<button class="dm-btn j-clear cn-empty-clear" data-cinema-clear>${t('清空筛选')}</button>`
      : `<span class="cn-empty-hint">${t('点右上「添加影片」开始记录')}</span><button class="cn-tut" type="button" data-cinema-tut>${t('看视频教程 →')}</button>`}</div>`;
}

/** ai/stat 页头（返回钮 + 标题 + 计数） */
export function spHeadHtml(title: string, cnt: string): string {
  return `<div class="sp-head"><button class="sp-back">${iconSpan(ICON.back)}</button><span class="sp-title">${esc(title)}</span><span class="sp-cnt j-spcnt">${cnt}</span></div>`;
}

/** 渲染输入快照（一次渲染的全部数据与回调，显式入参——纯层禁读模块态） */
export interface MidnightRenderInput {
  /** 全量卡片条目（rail/chips 计数口径；合并开启时剧集多季合一张） */
  allCards: CardEntry[];
  /** 当前展示卡片条目（筛选 + 排序 + 按季合并后，与网格逐张对应） */
  cards: CardEntry[];
  /** 视图状态快照 */
  view: CinemaView;
  /** 网格每行列数（插件读设置钳制，壳给演示值） */
  cols: number;
  /** 片单枚举（侧栏片单组；data.allLists 产物，重温架恒首位） */
  lists: string[];
  /** 列表标题（组 + 状态叠加口径，listTitle） */
  title: string;
  /** AI 荐片页 HTML（shared aiPageHtml 产物） */
  aiHtml: string;
  /** AI 结果部数（页头计数；null = 无结果） */
  aiCount: number | null;
  /** 海报资源解析（插件 vault resourcePath，壳给演示字段直读） */
  poster: (it: CinemaItem) => string | null;
  /** 后台抓取中（插件 douban-queue pending 集合，壳给演示 false） */
  fetching?: (it: CinemaItem) => boolean;
}

/** 卡片条目 → HTML（正脸解析留在渲染层：合并卡拿 face 季的海报与抓取态） */
function cardsHtml(cards: CardEntry[], inp: MidnightRenderInput): string {
  return cards.map((e) => {
    const face = cardFace(e);
    return cardHtml(e, inp.poster(face), inp.fetching?.(face) ?? false);
  }).join('');
}

/** 列表视图头 + 工具行（d-head/d-tools；添加钮钩子 data-cinema-add）。
 *  两个导入图标钮排在「添加影片」后面（2026-10-01 拍板：原来压在侧栏左下角落
 *  rail-foot 里与 AI/分析两个视图工具混排，不好看；挪到「添加」旁的图标动作位）：
 *  j-import = 贴链接导入豆瓣片单，j-import-mine = 从豆瓣导入我账号的标记（想看/在看/看过，走 cookie） */
export function listHeadHtml(inp: MidnightRenderInput): string {
  return `<div class="d-head"><h2 class="j-title">${esc(inp.title)}</h2><span class="cnt j-cnt">${t('· {n} 部', { n: inp.cards.length })}</span>
    <button class="add j-add" data-cinema-add>${iconSpan(ICON.add)}${t('添加影片')}</button><button class="imp j-import" title="${t('导入片单')}">${iconSpan(ICON.import)}</button><button class="imp j-import-mine" title="${t('从豆瓣导入我的标记')}">${iconSpan(ICON.mine)}</button></div>`;
}
export function listToolsHtml(view: CinemaView): string {
  return `<div class="d-tools"><label class="d-search">${iconSpan(ICON.search)}<input class="j-q" placeholder="${t('搜索片名、类型、导演、主演、影评…')}" value="${esc(view.searchKeyword)}"><button type="button" class="q-clear" data-cinema-clear title="${t('清空搜索')}" aria-label="${t('清空搜索')}"${view.searchKeyword ? '' : ' hidden'}>${iconSpan(ICON.close)}</button></label>
    <div class="seg j-sort">${([['date', '最近观看'], ['created', '加入先后'], ['rating', '按评分']] as const).map(([k, l]) => `<button data-k="${k}" class="${view.sortMode === k ? 'is-on' : ''}">${t(l)}</button>`).join('')}</div></div>`;
}

// ---------- 渲染胶水（desk/mob 各自回填挂点；两侧同构执行） ----------

/** desk 渲染：侧栏 rail + 主视图（list/ai 按视图状态装配；观影分析走覆盖面板的一层，ADR-0175） */
export function renderMidnightDesk(root: HTMLElement, inp: MidnightRenderInput): void {
  const rail = railHtml(inp.allCards, inp.view, inp.lists);
  const groupsEl = root.querySelector('.j-groups');
  const statusEl = root.querySelector('.j-status');
  const listsEl = root.querySelector('.j-lists');
  if (groupsEl) groupsEl.innerHTML = rail.groups;
  if (statusEl) statusEl.innerHTML = rail.status;
  if (listsEl) listsEl.innerHTML = rail.lists;
  const view = root.querySelector('.j-view');
  if (!view) return;
  const v = inp.view;
  // 底片（滑动高亮）的回落目标是 `.is-on` 项：AI 荐片页把入口点亮，底片就常驻在它身上
  // （原来这两页 rail 整体熄灭、底片没有目标而隐去；观影分析盖住面板，不需要停留点）
  root.querySelectorAll<HTMLElement>('.rail-foot .j-tool')
    .forEach((b) => b.classList.toggle('is-on', v.view === 'ai' && b.dataset.tool === 'ai'));
  if (v.view === 'ai') {
    view.innerHTML = spHeadHtml(t('AI 荐片'), inp.aiCount ? t('· {n} 部', { n: inp.aiCount }) : '') + `<div class="sp-body">${inp.aiHtml}</div>`;
  } else {
    const body = inp.cards.length
      ? `<div class="d-scroll"><div class="grid" style="grid-template-columns:repeat(${inp.cols},1fr)">${cardsHtml(inp.cards, inp)}</div></div>`
      : emptyPageHtml(viewFiltered(v));
    view.innerHTML = listHeadHtml(inp) + listToolsHtml(v) + body;
  }
}

/** mob 渲染：标题/计数 + 主视图（list=m-grid / ai=sp-body）+ chips */
export function renderMidnightMob(root: HTMLElement, inp: MidnightRenderInput): void {
  const v = inp.view;
  const titleText = v.view === 'list' ? inp.title : t('AI 荐片');
  const titleEl = root.querySelector('.j-mtitle');
  const cntEl = root.querySelector('.j-mcnt');
  if (titleEl) titleEl.textContent = titleText;
  if (cntEl) cntEl.textContent = v.view === 'list' ? `· ${inp.cards.length}` : '';
  // 深审批 B #2/#3：搜索框值回显（mob 壳是静态 input，重开面板按旧词过滤而框空白 = 隐形筛选；
  // 与 desk 的 value 绑定同源口径，保「会话内搜索词存续」语义）+ 尾 ✕ 显隐随词同步（有词才显示）
  const q = root.querySelector<HTMLInputElement>('.j-mq');
  if (q && q.value !== v.searchKeyword) q.value = v.searchKeyword;
  const qClear = root.querySelector<HTMLElement>('.m-search .q-clear');
  if (qClear) qClear.hidden = !v.searchKeyword;
  const mv = root.querySelector<HTMLElement>('.j-mview');
  if (mv) {
    if (v.view === 'list') {
      // 深审批 B #1：空态分支与 desk 同构（筛选无命中 / 空库两态）——此前 mob 恒渲染 m-grid，
      // 空库或无命中整片空白。清词/清筛按钮走 data-cinema-clear 委托（ui.ts 全端已生效）。
      // 空态时容器转 flex（.cn-mempty），空态页才能撑满垂直居中。
      mv.className = inp.cards.length ? 'm-scroll j-mview' : 'm-scroll j-mview cn-mempty';
      mv.innerHTML = inp.cards.length
        ? `<div class="m-grid">${cardsHtml(inp.cards, inp)}</div>`
        : emptyPageHtml(viewFiltered(v));
    } else {
      mv.className = 'sp-body j-mview';
      mv.innerHTML = inp.aiHtml;
    }
  }
  const chips = root.querySelector('.j-chips');
  if (chips) chips.innerHTML = chipsHtml(v, inp.lists);
}

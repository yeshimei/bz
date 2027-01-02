/**
 * 归物本「瑞士大字报」布局（ADR-0105 布局差异层，P20 拍板稿）：
 * 面板骨架/hero/chips/年份与排序下拉/KPI/网格卡/渲染胶水。
 * 共享口径与详情/表单见 ../../shared.ts；域入口 render.ts 聚合两方。
 */
import { emptyHtmlStr, esc, iconSpan } from '../../../core/ui/str';
import { t } from '../../../i18n/strings';
import {
  ICON, STATUS, STATUS_ORDER, SORT_OPTS,
  moneyShort, moneyWith, statusKeyOf, statusDisplay,
  isExited, daysUsed, dailyCostOf, stockCount, totalAssets, avgDailyCost, statusCount,
  yearsAvailable, resolveYear,
  itemEmHtml, catNameOf,
  filtered, heroTitleText, heroSubText,
  type BelViewState, type MoneyUnit,
} from '../../shared';
import { trimDailyNum } from '../../shared';
import type { BelongingsItem } from '../../types';

// ==================== markup 构建器 ====================

/** 面板骨架（hero/KPI/chips/工具行/横滑条/内容区/移动记一笔；data-bel-* 钩子契约根） */
export function panelHtml(): string {
  return `<div class="bz-bel-panel bz-panel-frame bz-panel-mtop bz-main-panel bz-bel--poster">
  <div class="bz-bel-body">
    <div class="bz-bel-hero">
      <div class="bz-bel-hero-text">
        <div class="bz-bel-hero-title" data-bel-herotitle>${t('全部')}</div>
        <div class="bz-bel-hero-sub" data-bel-herosub>${t('归物本 — NOTHING MORE, NOTHING LESS')}</div>
      </div>
      <div class="bz-bel-kpis" data-bel-kpis></div>
      <div class="bz-bel-mobhead">
        <div class="bz-bel-stamp"><b data-bel-stampn>0</b><span>${t('在库')}</span></div>
        <div class="bz-bel-mobhead-tx">
          <div class="bz-bel-mobhead-t">${t('归物本')}</div>
          <div class="bz-bel-mobhead-sub" data-bel-mobstats></div>
        </div>
        <button class="bz-icon-btn bz-icon-btn--lg bz-touch-target bz-bel-mob-only" data-bel-close title="${t('关闭')}">${iconSpan(ICON.close)}</button>
      </div>
    </div>
    <div class="bz-bel-chips" data-bel-chips></div>
    <div class="bz-toolrow bz-bel-toolrow">
      <div class="bz-search">${iconSpan(ICON.search)}<input class="bz-input" type="text" data-bel-search placeholder="${t('搜索名称 / 分类 / 备注…')}"><button type="button" class="bz-bel-search-clear" data-bel-search-clear title="${t('清除搜索')}" aria-label="${t('清除搜索')}" hidden style="position:absolute;right:6px;top:50%;transform:translateY(-50%);border:none;background:transparent;cursor:pointer;color:var(--bz-text-3);padding:2px;line-height:0"><svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg></button></div>
      <div class="bz-bel-yearsel">
        <div class="bz-bel-select bz-touch-target" data-bel-year role="button" tabindex="0" aria-haspopup="listbox"><span class="bz-bel-select-label">${t('全部年份')}</span>${iconSpan(ICON.chevD, 'bz-bel-select-chev')}</div>
        <div class="bz-bel-dropmenu" data-bel-yearmenu role="listbox"></div>
      </div>
      <div class="bz-bel-yearsel bz-bel-mobsortsel-wrap">
        <div class="bz-bel-select bz-touch-target" data-bel-mobsortsel role="button" tabindex="0" aria-haspopup="listbox"><span class="bz-bel-select-label">${t('最近购入')}</span>${iconSpan(ICON.chevD, 'bz-bel-select-chev')}</div>
        <div class="bz-bel-dropmenu" data-bel-mobsortmenu role="listbox"></div>
      </div>
      <div class="bz-bel-sort" data-bel-sort></div>
      <button class="bz-icon-btn bz-bel-reportbtn" data-bel-report title="${t('年度资产报告')}" aria-label="${t('年度资产报告')}">${iconSpan(ICON.report)}</button>
      <button class="bz-btn bz-btn--md bz-bel-addbtn" data-bel-add>${iconSpan(ICON.add, 'bz-ic--sm')} ${t('记一笔')}</button>
    </div>
    <div class="bz-mobstrip" data-bel-mobstatus></div>
    <div class="bz-bel-content" data-bel-content></div>
    <button class="bz-btn bz-btn--md bz-bel-mobadd" data-bel-add>${iconSpan(ICON.add, 'bz-ic--sm')} ${t('记一笔')}</button>
  </div>
</div>`;
}

/** 桌面筛选 chips（全部/资产/四态带计数；bz-chip 库皮；active 实底） */
export function chipsHtml(items: BelongingsItem[], view: BelViewState): string {
  const defs: { key: string; label: string; cnt: number }[] = [
    { key: '__all', label: t('全部'), cnt: items.length },
    { key: 'asset', label: t('资产'), cnt: stockCount(items) },
    ...STATUS_ORDER.map((s) => ({ key: s.key, label: statusDisplay(s.label), cnt: statusCount(items, s.label) })),
  ];
  return defs.map((d) => {
    const active = d.key === '__all' ? view.status === null : view.status === d.key;
    return `<button type="button" class="bz-chip${active ? ' bz-chip--on' : ''}" data-bel-st="${d.key}"><span>${esc(d.label)}</span><span class="bz-chip-cnt">${d.cnt}</span></button>`;
  }).join('');
}

/** 移动横滑 chips（p20 m-chips：纯文字+计数，无图标；用户拍板去资产+缩小，五枚放一行。
 *  资产筛选移动端走 KPI 两卡点按，不丢能力） */
export function mobChipsHtml(items: BelongingsItem[], view: BelViewState): string {
  const defs: { key: string; label: string; cnt: number }[] = [
    { key: '__all', label: t('全部'), cnt: items.length },
    ...STATUS_ORDER.map((s) => ({ key: s.key, label: statusDisplay(s.label), cnt: statusCount(items, s.label) })),
  ];
  return defs.map((d) => {
    const active = d.key === '__all' ? view.status === null : view.status === d.key;
    return `<button class="bz-mobstrip-chip${active ? ' is-on' : ''}" data-bel-st="${d.key}"><span>${esc(d.label)}</span><span class="bz-chip-cnt">${d.cnt}</span></button>`;
  }).join('');
}

/** 年份下拉选项行（自绘菜单；cur 项挂 is-cur，点击方取 data-v）。
 *  data-v 走 esc（批B 修复10）：y 来自 purchase_date.slice(0,4)，手改 json 可为任意串——域内转义链最后一个漏点 */
export function yearsOptionsHtml(items: BelongingsItem[], cur: string): string {
  return '<div class="bz-bel-dropopt' + (cur === '' ? ' is-cur' : '') + '" data-v="" role="option">' + t('全部年份') + '</div>'
    + yearsAvailable(items).map((y) => `<div class="bz-bel-dropopt${cur === y ? ' is-cur' : ''}" data-v="${esc(y)}" role="option">${y}</div>`).join('');
}

/** 移动排序下拉选项行（同年份下拉海报皮；与桌面 seg 双向同步，用户拍板） */
export function sortOptionsHtml(cur: string): string {
  return SORT_OPTS.map((o) => `<div class="bz-bel-dropopt${cur === o.v ? ' is-cur' : ''}" data-v="${o.v}" role="option">${t(o.label)}</div>`).join('');
}

/** 桌面排序三档 segmented（bz-segmented 库皮；data-k 挂 v） */
export function segmentedHtml(sort: string): string {
  return `<div class="bz-segmented" role="radiogroup" aria-label="${t('排序')}">${SORT_OPTS.map((o) =>
    `<button type="button" class="bz-segmented-btn${sort === o.v ? ' is-on' : ''}" data-k="${o.v}" role="radio" aria-checked="${sort === o.v}">${t(o.label)}</button>`).join('')}</div>`;
}

/** KPI 行（在库件数 hero 可点/在库投入可点/日均成本/已离场·回收；ticket 189 资产合成筛选） */
export function kpisHtml(items: BelongingsItem[], unit: MoneyUnit = 'cny'): string {
  const gone = items.filter(isExited);
  // 回收口径与统计层单源对齐（批B 修复12，cons ⑤）：仅「已转卖且售价>0」计入回本——
  // 与 shared.avgDailyCost 扣减、report-stats.recoveredAmount 同一条口径；修复前对全部出离件
  // 的 sold_price 求和，「已转卖→已丢弃」流转残留的售价也会计入，与年度报告「转卖回血」互相矛盾
  const recover = gone.reduce(
    (s, i) => s + (i.current_status === '已转卖' && Number(i.sold_price) > 0 ? Number(i.sold_price) : 0),
    0,
  );
  const kpi = (num: string, label: string, opts: { hero?: boolean; click?: boolean } = {}) =>
    `<div class="bz-bel-kpi${opts.hero ? ' bz-bel-kpi--hero' : ''}${opts.click ? ' bz-bel-kpi--click' : ''}"${opts.click ? ` data-bel-statclick="asset" title="${t('只看在库（使用中与闲置）')}"` : ''}><b>${num}</b><span>${esc(label)}</span></div>`;
  return (
    kpi(String(stockCount(items)), t('在库件数'), { hero: true, click: true }) +
    kpi(moneyShort(totalAssets(items), unit), t('在库投入'), { click: true }) +
    kpi(moneyWith(avgDailyCost(items).toFixed(2), unit), t('日均成本')) +
    kpi(t('{count} 件 · {recover}', { count: gone.length, recover: moneyShort(recover, unit) }), t('已离场 · 回收'))
  );
}

/** 移动印章数（H8：与桌面 KPI 在库同口径） */
export function stampCount(items: BelongingsItem[]): string {
  return String(stockCount(items));
}
/** 移动印章头小字（投入/日均，与桌面 KPI 同口径） */
export function mobStatsText(items: BelongingsItem[], unit: MoneyUnit = 'cny'): string {
  return t('投入 {total} · 日均 {daily}', { total: moneyShort(totalAssets(items), unit), daily: moneyWith(avgDailyCost(items).toFixed(2), unit) });
}

/** 空态（bz-empty 库皮；文案区分库空 vs 筛选无匹配） */
export function emptyHtml(noMatch: boolean): string {
  // issue 365 收编 core emptyHtmlStr（bz-empty 口径同构；常量文案 esc 幂等不变）
  return emptyHtmlStr(
    ICON.empty,
    noMatch ? t('没有符合条件的物品') : t('这里还没有物品'),
    noMatch ? t('换个筛选条件，或清除搜索') : t('点「记一笔」登记第一个物品'),
  );
}

/** 网格卡（P20 大字报）：NO.XX 编号 + 状态徽章 + 特大分类图标 + 名称 + 大字价格 + meta */
export function cellHtml(it: BelongingsItem, idx: number, unit: MoneyUnit = 'cny'): string {
  const gone = isExited(it);
  const idle = it.current_status === '闲置';
  const days = daysUsed(it);
  const daily = dailyCostOf(it);
  const key = statusKeyOf(it.current_status);
  // 出离尾注（ADR-0089）：封口日期 + 转卖售价
  const exitNote = gone
    ? `${it.exit_date ? t(' → ') + esc(String(it.exit_date).slice(0, 10)) : ''}${it.current_status === '已转卖' && Number(it.sold_price) > 0 ? t(' · 售出 ') + moneyShort(Number(it.sold_price), unit) : ''}`
    : '';
  const dailyStr = trimDailyNum(daily); // 批B 修复13：<0.01 保精度特判收口单源（原与 report.trimNum 双写分叉）
  const dateFallback = esc(String(it.purchase_date || '').slice(0, 10) || t('日期未知'));
  const mut = gone
    ? t('{date} 起 · 陪伴 {days} 天{note}', { date: dateFallback, days: days || '—', note: exitNote })
    : // 呈报#20（B4）：0 元日均 trimDailyNum 给「—」，不再套 moneyWith（否则出「￥—」）
      t('{date} 起 · {days} 天 · 日均 {daily}', { date: dateFallback, days: days || '—', daily: dailyStr === '—' ? dailyStr : moneyWith(dailyStr, unit) });
  // 键盘可达（批B 修复6，eff E2 / clipbook C-UI5 先例）：role=button + tabindex + aria-label，
  // Enter/Space 行为在 ui.ts content keydown 委托（与点击同路开详情/抽屉）
  return `<div class="bz-bel-cell${gone ? ' bz-bel-cell--gone' : ''}${idle ? ' bz-bel-cell--idle' : ''}" data-bel-id="${esc(it.id)}" role="button" tabindex="0" aria-label="${esc(it.name)}，${esc(statusDisplay(it.current_status))}，${moneyShort(Number(it.purchase_price) || 0, unit)}">
    <span class="bz-bel-cell-idx">NO.${String(idx + 1).padStart(2, '0')} — ${esc(catNameOf(it.category) || t('未分类'))}</span>
    <span class="bz-bel-tag bz-bel-tag--${key}">${iconSpan(STATUS[key]?.ic || 'box', 'bz-ic--sm')}${esc(statusDisplay(it.current_status))}</span>
    <span class="bz-bel-cell-em">${itemEmHtml(it)}</span>
    <span class="bz-bel-name">${esc(it.name)}</span>
    <span class="bz-bel-price">${moneyShort(Number(it.purchase_price) || 0, unit)}</span>
    <span class="bz-bel-mut">${mut}</span>
  </div>`;
}

/** 网格（含 data-bel-grid 钩子；末行 filler 由 renderPanelView 量列后补）。
 *  list 可选入参（批B 杂项 eff S2）：renderPanelView 已算好的筛选清单直传，免二遍 filtered */
export function gridHtml(items: BelongingsItem[], view: BelViewState, unit: MoneyUnit = 'cny', list?: BelongingsItem[]): string {
  return `<div class="bz-bel-grid" data-bel-grid>${(list ?? filtered(items, view)).map((it, idx) => cellHtml(it, idx, unit)).join('')}</div>`;
}

// ==================== 面板渲染胶水（六步全量重渲；对入参 root 写 innerHTML） ====================

export interface RenderHooks {
  /** 图标兑现（插件 = core mountIcons/setIcon；旧评审壳（已退役） = prototype-icons.js 内联 SVG） */
  mountIcons(root: HTMLElement): void;
}

/** 全量渲染面板视图：hero/chips/年份/KPI/排序/内容六步（与历史 renderAll 族逐语义等价）。
 *  view.year 悬空时回写归位（外部数据变化后选中年份消失 → 自动回全部年份）。
 *  量列补 filler：jsdom 无布局 → gridTemplateColumns 空串回退单列，rem 恒 0 不补。 */
export function renderPanelView(root: HTMLElement, items: BelongingsItem[], view: BelViewState, hooks: RenderHooks, unit: MoneyUnit = 'cny'): void {
  const q = <T extends Element = HTMLElement>(sel: string): T | null => root.querySelector(sel);
  const title = q('[data-bel-herotitle]');
  if (title) title.textContent = heroTitleText(view);
  const sub = q('[data-bel-herosub]');
  if (sub) sub.textContent = heroSubText(items, view);
  const chips = q('[data-bel-chips]');
  if (chips) chips.innerHTML = chipsHtml(items, view);
  const mob = q('[data-bel-mobstatus]');
  if (mob) mob.innerHTML = mobChipsHtml(items, view);
  view.year = resolveYear(items, view.year);
  const yearSel = q('[data-bel-year]');
  if (yearSel) {
    (yearSel.querySelector('.bz-bel-select-label') as HTMLElement | null)!.textContent = view.year || t('全部年份');
    const menu = q('[data-bel-yearmenu]');
    if (menu) menu.innerHTML = yearsOptionsHtml(items, view.year);
  }
  const wrap = q('[data-bel-kpis]');
  if (wrap) wrap.innerHTML = kpisHtml(items, unit);
  const stampN = q('[data-bel-stampn]');
  if (stampN) stampN.textContent = stampCount(items);
  const mobStats = q('[data-bel-mobstats]');
  if (mobStats) mobStats.textContent = mobStatsText(items, unit);
  const sortHost = q('[data-bel-sort]');
  if (sortHost) sortHost.innerHTML = segmentedHtml(view.sort);
  const mobSortSel = q('[data-bel-mobsortsel]');
  if (mobSortSel) {
    (mobSortSel.querySelector('.bz-bel-select-label') as HTMLElement | null)!.textContent =
      t((SORT_OPTS.find((o) => o.v === view.sort) ?? SORT_OPTS[0]).label);
    const menu = q('[data-bel-mobsortmenu]');
    if (menu) menu.innerHTML = sortOptionsHtml(view.sort);
  }

  const content = q('[data-bel-content]');
  if (!content) return;
  const list = filtered(items, view);
  if (!list.length) {
    // 空态文案区分：库空（这里还没有物品）vs 筛选/搜索无匹配（没有符合条件的物品）
    const noMatch = !!view.q || view.status !== null || view.year !== '';
    content.innerHTML = emptyHtml(noMatch);
  } else {
    // 批B 杂项（eff S2 口径卫生）：同一 list 三算三份收口——筛选结果单趟算好下传 gridHtml，
    // 不再在 gridHtml 内部二遍 filtered（heroSubText 的内部复算归 shared 签名，另行下沉）
    content.innerHTML = gridHtml(items, view, unit, list);
    // 末行空位补纸面 filler（P20：黑缝线只出现在卡与卡之间，空区保持纸面）
    const gridEl = content.querySelector('[data-bel-grid]') as HTMLElement;
    const cols = (((getComputedStyle(gridEl).gridTemplateColumns as string) || '').split(' ').filter(Boolean).length) || 1;
    const rem = list.length % cols;
    if (rem) gridEl.insertAdjacentHTML('beforeend', `<div class="bz-bel-filler" style="grid-column:span ${cols - rem}"></div>`);
  }
  hooks.mountIcons(content);
}

/**
 * 归物本渲染纯层（issue 237/ADR-0104：原型 × 插件 markup 单源）
 *
 * 归物本跨布局共享层（ADR-0105）：常量/格式化/计算口径/详情/表单/抽屉头/行操作集——
 * 任何布局不得私有一份口径。布局差异层见 layouts/poster/；域入口仍是 render.ts。
 * 原型 × 插件 markup 单源（ADR-0104）：
 *   - 插件侧：ui.ts 直接 import（面板/网格/详情/表单的 innerHTML 全部出自这里）；
 *   - （旧评审壳曾打成 prototype-render.js 消费同一批函数，已退役 ADR-0276。）
 *
 * 纯度契约（纯度现为约定，守卫已随旧评审壳（已退役）退役）：
 *   - import 白名单：`../core/ui/str`（零依赖字符串工具）、`../i18n/strings`（纯取词，不 import obsidian）、`./types`；
 *   - 禁 obsidian / moment / core 服务 / 组件库 barrel；
 *   - 禁模块级可变状态：数据与视图状态一律显式入参（items + BelViewState）；
 *   - 禁 DOM 副作用（唯一例外 renderPanelView 胶水：对入参 root 做 innerHTML 赋值与量列）。
 *
 * 图标 = `<i data-lucide>` 占位串（str.ts iconSpan），由两侧各自 mountIcons 兑现。
 * data-bel-* 钩子即两侧事件绑定与测试断言的共同契约，改钩子先改这里。
 * 计算口径（ADR-0089）：总资产/在库投入 = 在用+闲置原价合计；日均成本 =（总购入 - 转卖回本
 * Σ售价）/ 累计持有天数；单件日均 = 价格/已用天数（0 天 = 全价）；出离条目天数封口 exit_date。
 */
import { esc, iconSpan, localDayKey } from '../core/ui/str';
import { t } from '../i18n/strings';
import type { BelongingsItem } from './types';

/** esc/iconSpan 再导出：旧评审壳（已退役）演示层 markup（toast/确认框/菜单/抽屉动作串）与插件同源 */
export { esc, iconSpan } from '../core/ui/str';

// ==================== 常量 ====================

export const ICON = {
  add: 'plus',
  search: 'search',
  close: 'x',
  del: 'trash-2',
  empty: 'package',
  chevD: 'chevron-down',
  report: 'bar-chart-3', // 年度资产报告工具行入口（issue 356）
};

/** 价格可记录上限（func P3-6/深审批A）：超过即拒收——1e308 一类粘贴值会经
 *  Math.round(price*100) 变 Infinity、JSON.stringify 序列化为 null、读回 0 静默丢值；
 *  1e12（一万亿）远超个人物品合理价位，同时给落盘两位小数换算留足安全余量 */
export const MAX_PRICE = 1e12;

/** 状态（数据四态精确串；key = 稳定英文标识） */
export const STATUS: Record<string, { label: string; key: string; ic: string }> = {
  using: { label: '使用中', key: 'using', ic: 'check-circle' },
  idle: { label: '闲置', key: 'idle', ic: 'package' },
  sold: { label: '已转卖', key: 'sold', ic: 'banknote' },
  discard: { label: '已丢弃', key: 'discard', ic: 'archive' },
};
export const STATUS_ORDER: { key: string; label: string }[] = [
  { key: 'using', label: '使用中' },
  { key: 'idle', label: '闲置' },
  { key: 'sold', label: '已转卖' },
  { key: 'discard', label: '已丢弃' },
];
/** 展示顺序的标签清单（从 STATUS_ORDER 派生，禁再手抄一份） */
export const STATUS_LABELS = STATUS_ORDER.map((s) => s.label);

/** 排序三档（纯视图增强：最近购入默认 / 投入最高 / 日均最高；视图档不落盘） */
export const SORT_OPTS: { v: string; label: string }[] = [
  { v: 'recent', label: '最近购入' },
  { v: 'price', label: '投入最高' },
  { v: 'daily', label: '日均最高' },
];

/** 空分类兜底图标名。原经 445 条映射表的 `📦 → package` 表达，映射表退役后（issue 477/ADR-0201）
 *  由本常量单点承接——空分类的视觉不变，且不因此复活任何表。 */
const EMPTY_CATEGORY_ICON = 'package';

/** 视图状态切片（面板内会话态；ui.ts 的 BelState 与旧评审壳（已退役）的 M 均结构兼容于此） */
export interface BelViewState {
  /** 状态筛选 key（null = 全部；asset = 在库合成） */
  status: string | null;
  /** 年份筛选（'' = 全部） */
  year: string;
  /** 搜索词 */
  q: string;
  /** 排序档（SORT_OPTS.v） */
  sort: string;
}

// ==================== 展示格式化 ====================

/** 金额单位（belongingsCurrency 的语义值；纯层显式入参，禁在纯层读设置） */
export type MoneyUnit = 'cny' | 'yuan' | 'usd' | 'none';

/** 单位标签（表单字段名用）：cny=￥ / yuan=元 / usd=$ / none=空串 */
export function moneyUnitLabel(unit: MoneyUnit = 'cny'): string {
  return unit === 'yuan' ? t('元') : unit === 'usd' ? '$' : unit === 'none' ? '' : '￥';
}

/** 金额串按单位包裹：符号档前缀、元档后缀（空一格）、无符号档裸数字 */
export function moneyWith(mid: string, unit: MoneyUnit = 'cny'): string {
  if (unit === 'yuan') return `${mid} ${t('元')}`;
  if (unit === 'none') return mid;
  return moneyUnitLabel(unit) + mid;
}

export function money(n: number, unit: MoneyUnit = 'cny'): string {
  return moneyWith((Number(n) || 0).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }), unit);
}
export function moneyShort(n: number, unit: MoneyUnit = 'cny'): string {
  return moneyWith((Number(n) || 0).toLocaleString('zh-CN', { maximumFractionDigits: 0 }), unit);
}
/** 今天（本地时区 YYYY-MM-DD）——review-deep 一致 P3-6 收编 core 正典 localDayKey
 *  （全库最后一个域内复写点；导出名保留以稳 ui.ts/report.ts 消费面） */
export function todayStr(): string {
  return localDayKey();
}
/** 分类 emoji（取首段 emoji；无 emoji 显示首字。空串的 📦 兜底仅防御性保留——
 *  catEmHtml 已先行短路空分类走 EMPTY_CATEGORY_ICON，插件侧此分支不可达） */
export function catEmoji(cat: string): string {
  const m = String(cat || '').match(/^(\p{Extended_Pictographic})/u);
  return m ? m[1] : String(cat || '')[0] || '📦';
}
export function catNameOf(cat: string): string {
  return String(cat || '').replace(/^\p{Extended_Pictographic}\s*/u, '');
}
/** 分类视觉 HTML：空分类兜底 package 图标，其余回退 emoji/首字文本
 *  （issue 477/ADR-0201：映射表删除后遗留 emoji 分类不再转 lucide，原样显示 emoji） */
export function catEmHtml(cat: string): string {
  if (!cat) return iconSpan(EMPTY_CATEGORY_ICON);
  return esc(catEmoji(cat));
}
/** 物品图标名：只认 icon 字段（issue 231）——字段未设/非法 → null（文本兜底） */
export function itemIconOf(it: BelongingsItem): string | null {
  const raw = String(it.icon || '').trim();
  return raw && /^[a-z0-9-]+$/i.test(raw) ? raw : null;
}
/** 物品分类视觉 HTML：优先 icon 字段，未设回退分类 emoji/首字文本 */
export function itemEmHtml(it: BelongingsItem): string {
  const name = itemIconOf(it);
  return name ? iconSpan(name) : catEmHtml(it.category);
}
export function statusKeyOf(label: string): string {
  return STATUS_ORDER.find((s) => s.label === label)?.key ?? label;
}
export function statusOf(keyOrLabel: string): { key: string; label: string } {
  const byKey = STATUS_ORDER.find((s) => s.key === keyOrLabel);
  if (byKey) return byKey;
  const byLabel = STATUS_ORDER.find((s) => s.label === keyOrLabel);
  return byLabel || { key: 'using', label: '使用中' };
}

/** 状态标签展示：条目内部存中文状态串，渲染层按当前语言转写；未知值原样返回 */
export function statusDisplay(label: string): string {
  const known = STATUS_ORDER.find((s) => s.label === label || s.key === label);
  return known ? t(known.label) : label;
}

// ==================== 计算口径（items 显式入参；唯一实现，data.ts/ui.ts/旧评审壳（已退役）共用） ====================

/** 是否出离态串（转卖/丢弃）——B4：流转前旧状态也按此判定，出离内流转保留原封口 */
export function exitedStatus(st: string): boolean {
  return st === '已转卖' || st === '已丢弃';
}
/** 是否出离态（转卖/丢弃） */
export function isExited(it: BelongingsItem): boolean {
  return exitedStatus(it.current_status);
}
/** 出离日期（非出离态恒 null；ADR-0089 陪伴天数封口锚点） */
export function exitDateOf(it: BelongingsItem): string | null {
  return isExited(it) ? (it.exit_date || null) : null;
}
/** 出离封口时间戳（非出离态或 exit_date 无效 = null = 无封口锚点，截至查看时点计）。
 *  面板 daysUsed 与报告统计（原 report-stats.exitTsOf）消费的单源实现 */
export function exitDayTsOf(it: BelongingsItem): number | null {
  return isExited(it) ? (parseLocalDay(it.exit_date)?.getTime() ?? null) : null;
}
/** 转卖回血数值（仅已转卖且有正售价；与 avgDailyCost 扣减口径一致——
 *  cons P3-7 随出离态收编自 report-stats 下沉，供 KPI/报告两侧复用） */
export function recoveredOf(it: BelongingsItem): number {
  return it.current_status === STATUS.sold.label && Number(it.sold_price) > 0 ? Number(it.sold_price) : 0;
}
/** 日均数值文本（展示单源）：两位内去尾零；<0.01 保四位精度；0 元显示「—」。
 *  原面板卡片与报告柱顶双写且特判分叉（0.004 元/天卡片显示 0.0040、报告柱顶得 0），
 *  批B 修复13 暂落 report-stats 纯层，主线程随 recoveredOf 下沉同刀平移至此；
 *  面板 layouts/poster 与报告 report.ts 两侧同源消费。
 *  呈报#20（B4）拍板：0 元日均无「￥0.0000」语义（观感像 bug），单源特判显示「—」；
 *  消费侧对「—」不再套 moneyWith 货币符号（poster/render cellHtml 单点处理）。 */
export function trimDailyNum(n: number): string {
  const v = Number(n) || 0;
  if (v === 0) return '—';
  return v < 0.01 ? v.toFixed(4) : v.toFixed(2).replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '');
}
/**
 * 'YYYY-MM-DD…' → 当日零点本地 Date；无效 = null（单源日期归一，func P3-5 深审批A）。
 * 分量范围校验：月 1-12 + 年月日归一化回读比对——「2026-13-45」不再被 JS Date 静默
 * 归一成 2027-02-14、「2025-02-30」不再漂移成 3 月（修复前面板/报告两套解析各算各年）。
 * 无效语义（拍板：不封口）：调用方对无效出离日一律按「无封口锚点」处理——截至查看时点
 * 计天数，不替用户编造封口日期；面板 daysUsed 与报告 exitTsOf 消费同一实现，口径恒一致
 * （数值上「封口回落今天」与「不封口算到今天」在 daysUsed 恒等，统一取后者语义并注释）。
 */
export function parseLocalDay(raw: string | null | undefined): Date | null {
  const parts = String(raw || '').slice(0, 10).split('-').map(Number);
  const [y, m, d] = parts;
  if (!y || !m || !d) return null;
  if (m < 1 || m > 12) return null;
  const dt = new Date(y, m - 1, d);
  // 归一化回读：任一分量被 Date 进位（2 月 30 日 → 3 月等）即判无效
  if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) return null;
  return dt;
}
/** 已用天数：本地日历日口径（原 data.ts moment 版逐语义等价的零依赖实现，随单源迁入）。
 *  出离条目封口在 exit_date（消费 exitDayTsOf 单源：无效出离日 = 无封口锚点，截至今天）；
 *  其余截至今天；当天/无效/早于购买日 = 0 天（全价） */
export function daysUsed(it: BelongingsItem): number {
  const start = parseLocalDay(it.purchase_date);
  if (!start) return 0;
  const ex = exitDayTsOf(it);
  const end = ex ?? Date.now();
  return Math.max(0, Math.floor((end - start.getTime()) / 864e5));
}
export function dailyCostOf(it: BelongingsItem): number {
  const days = daysUsed(it);
  const price = Number(it.purchase_price) || 0;
  return days > 0 ? price / days : price;
}
/** 在库 = 使用中 + 闲置（状态串消费 STATUS 单源，cons P3-7 禁手抄） */
export function inStock(it: BelongingsItem): boolean {
  return it.current_status === STATUS.using.label || it.current_status === STATUS.idle.label;
}
export function stockCount(items: BelongingsItem[]): number {
  return items.filter(inStock).length;
}
/** 在库投入 = 在用 + 闲置原价合计 */
export function totalAssets(items: BelongingsItem[]): number {
  return items.filter(inStock).reduce((s, i) => s + (Number(i.purchase_price) || 0), 0);
}
/** 日均成本 =（总购入 - 转卖回本 Σ售价）/ 累计持有天数（ADR-0089：售价可选，未记 = 0 回本） */
export function avgDailyCost(items: BelongingsItem[]): number {
  let cost = 0;
  let days = 0;
  for (const it of items) {
    cost += Number(it.purchase_price) || 0;
    cost -= recoveredOf(it);
    days += daysUsed(it);
  }
  return days ? cost / days : 0;
}
export function statusCount(items: BelongingsItem[], label: string): number {
  return items.filter((i) => i.current_status === label).length;
}
/** 筛选 + 排序后的在列清单（状态/年份/搜索三重过滤；ticket 189 资产合成筛选） */
export function filtered(items: BelongingsItem[], view: BelViewState): BelongingsItem[] {
  return items
    .filter((i) => {
      if (!view.status) return true;
      // ticket 189：资产（在库）合成筛选（使用中+闲置）
      if (view.status === 'asset') return inStock(i);
      return i.current_status === statusOf(view.status).label;
    })
    .filter((i) => (view.year ? String(i.purchase_date || '').startsWith(view.year) : true))
    .filter((i) => {
      if (!view.q) return true;
      const q = view.q.toLowerCase();
      return [i.name, i.category, i.description].join(' ').toLowerCase().includes(q);
    })
    .sort((a, b) => {
      if (view.sort === 'price') return (Number(b.purchase_price) || 0) - (Number(a.purchase_price) || 0);
      if (view.sort === 'daily') return dailyCostOf(b) - dailyCostOf(a);
      return String(b.purchase_date || '').localeCompare(String(a.purchase_date || '')) || String(a.name || '').localeCompare(String(b.name || ''), 'zh');
    });
}
export function yearsAvailable(items: BelongingsItem[]): string[] {
  const set = new Set<string>();
  items.forEach((i) => {
    const y = String(i.purchase_date || '').slice(0, 4);
    if (y) set.add(y);
  });
  return [...set].sort().reverse();
}
/** 外部数据变化后选中年份可能悬空（列表恒空但 UI 显示「全部年份」）——重置回全部 */
export function resolveYear(items: BelongingsItem[], year: string): string {
  return year && yearsAvailable(items).includes(year) ? year : '';
}
/** 海报大字标题 = 筛选名（issue 208 头行标题语义） */
export function heroTitleText(view: BelViewState): string {
  if (!view.status) return t('全部');
  if (view.status === 'asset') return t('资产');
  return statusDisplay(statusOf(view.status).label);
}
export function heroSubText(items: BelongingsItem[], view: BelViewState): string {
  return view.status
    ? t('归物本 — {n} 件在列 · FILTERED VIEW', { n: filtered(items, view).length })
    : t('归物本 — NOTHING MORE, NOTHING LESS');
}

/** 详情弹窗（P20 桌面点卡）：字段全览 + 四态流转条挂点 + 编辑/删除 */
export function belDetailHtml(it: BelongingsItem, unit: MoneyUnit = 'cny'): string {
  const gone = isExited(it);
  const key = statusKeyOf(it.current_status);
  return `<div class="bz-bel-detail">
    <div class="bz-bel-detail-head">
      <div class="bz-bel-detail-title">${esc(it.name)}</div>
    </div>
    <div class="bz-bel-detail-idrow">
      <span class="bz-bel-cell-em">${itemEmHtml(it)}</span>
      <div class="bz-bel-detail-idinfo">
        <div class="bz-bel-detail-cat">${esc(catNameOf(it.category) || t('未分类'))}</div>
        <div class="bz-bel-detail-desc">${esc(it.description || t('无备注'))}</div>
      </div>
      <span class="bz-bel-tag bz-bel-tag--${key}">${iconSpan(STATUS[key]?.ic || 'box', 'bz-ic--sm')}${esc(statusDisplay(it.current_status))}</span>
    </div>
    <div class="bz-bel-detail-fields">
      <div class="bz-bel-dfield"><span>${t('购买价')}</span><b>${money(Number(it.purchase_price) || 0, unit)}</b></div>
      <div class="bz-bel-dfield"><span>${t('购买日期')}</span><b>${esc(String(it.purchase_date || '').slice(0, 10) || '—')} · ${t('{days} 天', { days: daysUsed(it) })}</b></div>
      <div class="bz-bel-dfield"><span>${t('日均成本')}</span><b>${moneyWith(dailyCostOf(it).toFixed(2), unit)}${gone ? t('（已封口）') : t('/天 · 越用越便宜')}</b></div>
      ${gone ? `<div class="bz-bel-dfield"><span>${t('出离日期')}</span><b>${esc(String(it.exit_date || '').slice(0, 10) || '—')}${it.current_status === '已转卖' && Number(it.sold_price) > 0 ? t(' · 售出 ') + money(Number(it.sold_price), unit) : ''}</b></div>` : ''}
      <div class="bz-bel-dfield"><span>${t('录入 / 更新')}</span><b>${esc(String(it.created_date || '').slice(0, 10))} / ${esc(String(it.last_updated || '').slice(0, 10))}</b></div>
    </div>
    <div class="bz-bel-detail-acts" data-bd-acts></div>
    <div class="bz-btn-row bz-bel-detail-btns">
      <div class="bz-bel-form-spacer"></div>
      <button type="button" class="bz-btn bz-btn--ghost" data-bd-edit>${iconSpan('pencil', 'bz-ic--sm')} ${t('编辑')}</button>
      <button type="button" class="bz-btn bz-btn--primary bz-bel-delbtn" data-bd-del>${iconSpan(ICON.del, 'bz-ic--sm')} ${t('删除')}</button>
    </div>
  </div>`;
}

/** 详情四态流转条（当前态高亮 is-cur；闲置走 c2） */
export function flowBtnsHtml(curStatus: string): string {
  return STATUS_LABELS.map((s) =>
    `<button type="button" class="bz-bel-flowbtn${s === curStatus ? ' is-cur' : ''}${s === '闲置' ? ' bz-bel-c2' : ''}" data-bd-flow="${esc(s)}">${esc(statusDisplay(s))}</button>`
  ).join('');
}

/** 表单字段初值（记一笔/编辑；与 belFormHtml 展示值同源——ui.ts 防丢基线 ticket 189 消费同一套） */
export interface BelFormInit {
  priceVal: string;
  dateVal: string;
  catVal: string;
  descVal: string;
  exitDateVal: string;
  soldPriceVal: string;
  exitedInit: boolean;
}
export function belFormInit(it: BelongingsItem | null): BelFormInit {
  return {
    priceVal: it ? String(it.purchase_price ?? '') : '',
    dateVal: it ? String(it.purchase_date || '').slice(0, 10) : todayStr(),
    catVal: it?.category ?? '', // 新记不回填默认分类（issue 202），留空待选
    descVal: it?.description ?? '',
    // 出离字段初值（ADR-0089）：编辑回填 exit_date；新记 = 今天
    exitDateVal: it?.exit_date ? String(it.exit_date).slice(0, 10) : todayStr(),
    soldPriceVal: it?.sold_price != null && Number.isFinite(Number(it.sold_price)) ? String(it.sold_price) : '',
    exitedInit: !!it && isExited(it),
  };
}

/** 表单（记一笔/编辑共用骨架；字段初值在构建时算好，id 契约 bm-* 由两侧绑定消费） */
export function belFormHtml(it: BelongingsItem | null, unit: MoneyUnit = 'cny'): string {
  const editing = !!it;
  const unitLabel = moneyUnitLabel(unit);
  const { priceVal, dateVal, catVal, descVal, exitDateVal, soldPriceVal, exitedInit } = belFormInit(it);
  return `
  <div class="bz-bel-form">
    <div class="bz-bel-form-title">${editing ? t('编辑物品') : t('记一笔')}</div>
    <div class="bz-bel-form-body">
      <div class="bz-field"><span class="bz-field-label">${t('名称')}</span><input class="bz-input" id="bm-name" value="${esc(it?.name ?? '')}" placeholder="${t('如：iPhone 15 Pro')}"></div>
      <div class="bz-field"><span class="bz-field-label">${t('分类')}</span><span class="bz-bel-catrow"><button type="button" class="bz-bel-form-icon" id="bm-icon" aria-label="${t('更换图标')}" title="${t('更换图标')}"></button><input class="bz-input" id="bm-cat" value="${esc(catVal)}" placeholder="${t('输入或从分类表选择')}" autocomplete="off"><button type="button" class="bz-icon-btn bz-bel-aibtn" id="bm-ai" title="${t('AI 归类：按名称建议分类与图标')}">${iconSpan('sparkles', 'bz-ic--sm')}</button></span></div>
      <div class="bz-bel-form-row">
        <div class="bz-field"><span class="bz-field-label">${t('购买价格')}${unitLabel ? `（${esc(unitLabel)}）` : ''}</span><input class="bz-input" id="bm-price" type="number" min="0" step="0.01" value="${esc(priceVal)}" placeholder="0.00"></div>
        <div class="bz-field"><span class="bz-field-label">${t('购买日期')}</span><input class="bz-input" id="bm-date" type="date" value="${esc(dateVal)}"></div>
      </div>
      <div class="bz-field"><span class="bz-field-label">${t('状态')}</span><span class="bz-bel-statuspick" id="bm-status"></span></div>
      <div class="bz-bel-form-row" id="bm-exit"${exitedInit ? '' : ' hidden'}>
        <div class="bz-field"><span class="bz-field-label">${t('出离日期')}</span><input class="bz-input" id="bm-exitdate" type="date" value="${esc(exitDateVal)}"></div>
        <div class="bz-field" id="bm-soldfield"${it?.current_status === '已转卖' ? '' : ' hidden'}><span class="bz-field-label">${t('转卖售价（可选）')}</span><input class="bz-input" id="bm-soldprice" type="number" min="0" step="0.01" value="${esc(soldPriceVal)}" placeholder="${t('留空不记售价')}"></div>
      </div>
      <div class="bz-field"><span class="bz-field-label">${t('描述（可选）')}</span><textarea class="bz-input" id="bm-desc" placeholder="${t('规格、颜色、购买原因等…')}">${esc(descVal)}</textarea></div>
      <div class="bz-bel-form-err" id="bm-err"></div>
      <div class="bz-btn-row bz-bel-form-actions">
        <div class="bz-bel-form-spacer"></div>
        <button type="button" class="bz-btn bz-btn--ghost" data-bm-cancel>${t('取消')}</button>
        <!-- 提交动词全域拍板（review-deep 一致#9）：编辑=保存、新建=添加（favorites 同款收敛） -->
        <button type="button" class="bz-btn bz-btn--primary" id="bm-save">${editing ? t('保存') : t('添加')}</button>
      </div>
    </div>
  </div>`;
}

/** 表单状态单选（p20 .choice 平铺四格 + 闲置 c2；data-status 契约） */
export function statusPickHtml(curStatus: string): string {
  return STATUS_LABELS.map((s) =>
    `<button type="button" class="bz-choice-btn${s === curStatus ? ' is-on' : ''}${s === '闲置' ? ' bz-bel-c2' : ''}" data-status="${esc(s)}">${iconSpan(STATUS[statusKeyOf(s)]?.ic || 'box', 'bz-ic--sm')}${esc(statusDisplay(s))}</button>`
  ).join('');
}

/** 底部抽屉头（海报皮：图标/名称/分类·价格·已用天数） */
export function sheetHeadHtml(it: BelongingsItem, unit: MoneyUnit = 'cny'): string {
  const catName = catNameOf(it.category);
  const days = daysUsed(it);
  return `<div class="bz-item-sheet-entry"><div class="bz-bel-sheet-head">
      <span class="bz-item-sheet-emoji">${itemEmHtml(it)}</span>
      <div class="bz-bel-sheet-info"><div class="bz-item-sheet-title">${esc(it.name)}</div>
      <div class="bz-item-sheet-sub">${esc(catName)} · ${money(Number(it.purchase_price) || 0, unit)} · ${t('已用 {days} 天', { days })}</div></div></div></div>`;
}

// ==================== 行操作集 ====================

export interface BelActionSpec {
  icon: string;
  label: string;
  /** 流转/编辑/删除（onClick 行为两侧各自实现——插件走 core 服务，旧评审壳（已退役）自绘演示） */
  act: 'flow' | 'edit' | 'del';
  /** 流转目标态（act=flow 专有） */
  status?: string;
  keepOpen?: boolean;
  danger?: boolean;
}

/** 行操作序列（旧动作契约：四态流转 keepOpen → 编辑 keepOpen → 删除 danger） */
export function actionSpecs(it: BelongingsItem): BelActionSpec[] {
  const specs: BelActionSpec[] = [];
  STATUS_LABELS.forEach((s) => {
    if (s === it.current_status) return;
    specs.push({ icon: STATUS[statusKeyOf(s)]?.ic || 'box', label: t('标记为{status}', { status: statusDisplay(s) }), act: 'flow', status: s, keepOpen: true });
  });
  specs.push({ icon: 'pencil', label: t('编辑'), act: 'edit', keepOpen: true });
  specs.push({ icon: 'trash-2', label: t('删除'), act: 'del', danger: true });
  return specs;
}

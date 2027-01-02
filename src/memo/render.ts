/**
 * 备忘录渲染纯层（ADR-0104 markup 单源）：面板壳/主头行计数/场景 nav/移动 chips/
 * 条目卡/meta 行/分区标签/完成折叠条的 markup 全部在此，ui.ts 消费同一份。
 * 纯度：禁 obsidian/moment/core 服务（纯度现为约定）——
 * 时间类（due 状态/文案、相对时间）由调用方计算后以参数注入，本层只拼字符串。
 */
import { escapeHtml as esc, iconSpan } from '../core/ui/str';
import { autoSceneColor, SCENE_FIXED_COLORS, type SceneStyle } from './scene-style';
import type { MemoItem } from './types';
import { t } from '../i18n/strings';

/** 域图标表（lucide 名；渲染后组件库 mountIcons 统一 setIcon） */
export const MEMO_ICONS = {
	brand: 'list-checks',
	close: 'x',
	search: 'search',
	add: 'plus',
	addScene: 'tag',
	settings: 'settings',
	empty: 'inbox',
	pos: 'pin',
	star: 'star',
	edit: 'pencil',
	del: 'trash-2',
	course: 'graduation-cap',
	script: 'terminal',
	url: 'arrow-up-right',
	overdue: 'circle-alert',
	clock: 'clock',
	calendar: 'calendar',
	doneFold: 'chevron-down',
	sceneAll: 'layers',
	sceneToday: 'sun',
	palette: 'palette',
};

// lucide 占位 HTML 收口 core/ui/str（渲染后组件库 mountIcons 统一 setIcon） 
export { iconSpan };

/** 内置六场景固定色（单源在 scene-style：色板前六枚与它同值同序） */
export const SCENE_DOTS = SCENE_FIXED_COLORS;

/** 场景最终色（票 575 / issue #3）：自定义色 > 内置六场景固定色 > 按名字哈希自动色。
 *  styles 由 data 层按当前场景列表剪枝后传入（改名/删除的孤儿键不会漏进渲染）。 */
export function sceneColor(scene: string, styles?: Record<string, SceneStyle>): string {
	return styles?.[scene]?.color || SCENE_DOTS[scene] || autoSceneColor(scene);
}

/** 到期状态 → 图标名（meta 标签前缀；状态由调用方 getDueStatus 算好注入） */
export function dueIconName(status: string): string {
	if (status === 'overdue') return MEMO_ICONS.overdue;
	if (status === 'today') return MEMO_ICONS.clock;
	return MEMO_ICONS.calendar;
}

/** 到期状态 → 标签类 */
export function dueTagClass(status: string): string {
	if (status === 'overdue') return 'bz-memo-tag-overdue';
	if (status === 'today') return 'bz-memo-tag-today';
	return 'bz-memo-tag-future';
}

/** 伪场景图标前缀（issue 197 拍板：全部/今日/重要 = 图标，用户场景 = 场景色点）。
 *  重要 star 警示色走组件库 .bz-ic--warning（状态第二佐证，§6.1 状态不只靠颜色） */
export const SCENE_PSEUDO_ICONS: Record<string, { icon: string; cls?: string }> = {
	全部: { icon: MEMO_ICONS.sceneAll },
	今日: { icon: MEMO_ICONS.sceneToday },
	重要: { icon: MEMO_ICONS.star, cls: 'bz-ic--warning' },
};

/** 场景名首 emoji（issue 200 拍板：行头三槽 = 图标/emoji/彩圆；带 emoji 的场景名以 emoji 作行头） */
const LEADING_EMOJI_RE = /^(\p{Extended_Pictographic}(?:\uFE0F|\u200D\p{Extended_Pictographic})*)\s*/u;

/** 场景显示名（剥掉作行头的首 emoji；「🏠 家」→「家」） */
export function sceneLabel(scene: string): string {
	return scene.replace(LEADING_EMOJI_RE, '');
}

/** 场景项前导元素 HTML（三槽统一 14px 宽对齐：伪场景图标 / 自定义图标 / 场景名首 emoji /
 *  场景色点；dotCls = .bz-rail-dot / .bz-mobstrip-dot 随宿主，彩圆本体尺寸不变居中成槽）。
 *  优先级（票 575 拍板 + 自审修复）：伪场景图标 > 自定义图标（按场景色染色）> 首 emoji
 *  （没显式配色时）> 色点；显式配了颜色的 emoji 场景让色点压过 emoji，否则颜色无处可见。 */
export function sceneLeadHtml(
	o: { scene: string; dot: string; icon?: string; custom?: boolean },
	dotCls: string,
): string {
	const pseudo = SCENE_PSEUDO_ICONS[o.scene];
	if (pseudo) return iconSpan(pseudo.icon, pseudo.cls ?? '');
	// 自定义图标：外层 span 承载染色变量（mountIcons 只替换内部占位，样式不丢）
	if (o.icon) return `<span class="bz-memo-scene-lead" style="--bz-memo-scene-tint:${esc(o.dot)}">${iconSpan(o.icon)}</span>`;
	const emo = o.scene.match(LEADING_EMOJI_RE)?.[1];
	if (emo && !o.custom) return `<span class="bz-rail-emoji">${esc(emo)}</span>`;
	if (!o.dot) return '';
	return `<span class="${dotCls}" style="--bz-rail-tint:${o.dot}"></span>`;
}

/** 主头行计数（当前场景 + 当前搜索下的总数/未完成，对齐原型 updateCount；
 *  数字包 .bz-memo-cnt-num 供皮肤染色——issue 210 纸感/编辑部计数数字着色） */
export function mainCountHtml(total: number, undone: number): string {
	return t('· <span class="bz-memo-cnt-num">{total}</span> 项 · <span class="bz-memo-cnt-num">{undone}</span> 未完成', { total, undone });
}

/** 桌面场景 nav 项（.bz-rail-item） */
export function navBtnHtml(o: { scene: string; dot: string; icon?: string; custom?: boolean }, active: boolean, count: number): string {
	return `<button class="bz-rail-item${active ? ' on' : ''}" data-memo-scene="${esc(o.scene)}">${sceneLeadHtml(o, 'bz-rail-dot')}<span class="bz-rail-name">${esc(t(sceneLabel(o.scene)))}</span><span class="bz-rail-count">${count}</span></button>`;
}

/** 移动场景 chip（.bz-mobstrip-chip） */
export function mobChipHtml(o: { scene: string; dot: string; icon?: string; custom?: boolean }, active: boolean): string {
	return `<button class="bz-mobstrip-chip${active ? ' is-on' : ''}" data-memo-scene="${esc(o.scene)}">${sceneLeadHtml(o, 'bz-mobstrip-dot')}${esc(t(sceneLabel(o.scene)))}</button>`;
}

/** 移动场景条尾部「添加场景」chip（issue 268）：虚线空底 + tag 图标，挂在最后一个场景之后
 *  （左栏 .bz-memo-side-add 同语义的另一形态；虚线磁贴范式同收藏本 .bz-fav-chip-add）。
 *  动作不是场景：无 is-on / 无计数，data-memo-addscene 复用 ui.ts 既有委托。 */
export function mobAddSceneChipHtml(): string {
	return `<button class="bz-mobstrip-chip bz-mobstrip-add" data-memo-addscene title="${esc(t('添加场景'))}">${iconSpan(MEMO_ICONS.addScene)}${esc(t('添加场景'))}</button>`;
}

/** 面板壳首帧模板（.bz-panel-frame.bz-memo-panel；各槽位的渲染与行为接线在 ui.ts）
 *
 * 头行钮组（issue 197 → 268 收敛）：品牌块 + 右侧「打开备忘录设置 / 关闭」图标钮。
 * 皮肤段（.bz-memo-skin-*）在桌面把整组收掉（原型无此二钮）；移动端真全屏只放回
 * **关闭**一枚（issue 268：设置与新建从移动端头行撤除——设置并入设置面板，
 * 新建归底部录入「添加」与场景条尾部「添加场景」），并在收口段定档 28px 贴纸形态。
 * 新建：移动端入口归底部录入「添加」（打开创建弹窗）与场景条尾部「添加场景」——
 * issue 266 曾为此在头行补过一枚移动端专属新建钮，issue 268 随本次收敛退役。 */
export function panelShellHtml(): string {
	return `
    <div class="bz-panel-frame bz-memo-panel bz-panel-mtop bz-main-panel">
      <div class="bz-panel-head">
        <div class="bz-panel-brand">${iconSpan(MEMO_ICONS.brand, 'bz-ic--sm')}</div>
        <div class="bz-panel-title">${t('备忘录')}</div>
        <div class="bz-panel-head-sp"></div>
        <div class="bz-panel-head-btns">
          <button class="bz-icon-btn bz-touch-target bz-touch-target--lg bz-memo-head-close" data-memo-head-close title="${esc(t('关闭'))}">${iconSpan(MEMO_ICONS.close)}</button>
        </div>
      </div>
      <div class="bz-memo-body">
        <div class="bz-rail">
          <div class="bz-rail-scroll">
            <div class="bz-rail-label">${t('场景')}</div>
            <div data-memo-nav></div>
            <button class="bz-memo-side-add" data-memo-addscene>${iconSpan(MEMO_ICONS.addScene)} ${t('添加场景')}</button>
          </div>
        </div>
        <div class="bz-memo-main">
          <div class="bz-main-head">
            <div class="bz-main-title" data-memo-main-title>${t('全部')}</div>
            <div class="bz-main-count" data-memo-main-count></div>
            <div class="bz-main-spacer"></div>
            <button class="bz-btn bz-btn--primary bz-btn--md" data-memo-newbtn>${iconSpan(MEMO_ICONS.add, 'bz-ic--sm')} ${t('新建备忘录')}</button>
          </div>
          <div class="bz-toolrow">
            <div class="bz-search bz-memo-search">${iconSpan(MEMO_ICONS.search)}<input class="bz-input" type="text" data-memo-search placeholder="${esc(t('搜索内容 / 场景…'))}"><button type="button" class="bz-memo-search-clear" data-memo-search-clear title="${esc(t('清除搜索'))}" aria-label="${esc(t('清除搜索'))}" hidden>${iconSpan(MEMO_ICONS.close)}</button></div>
            <div class="bz-memo-sort" data-memo-sort></div>
          </div>
          <div class="bz-mobstrip" data-memo-mob-scenes></div>
          <div class="bz-memo-content" data-memo-content></div>
          <div class="bz-memo-composer">
            <input class="bz-input" type="text" data-memo-composer-input placeholder="${esc(t('输入内容，Enter 保存…'))}">
            <button class="bz-btn bz-btn--primary" data-memo-composer-add>${iconSpan(MEMO_ICONS.add, 'bz-ic--sm')} ${t('添加')}</button>
          </div>
        </div>
      </div>
    </div>`;
}

/** meta 行 due 注入包（状态/文案由调用方按当下时刻算好） */
export type MetaDue = { status: 'overdue' | 'today' | 'future'; text: string } | null;

/** 搜索命中词高亮（呈报#6 6A；settings-panel SP2 `bz-sp-mark` 先例口径）：把 text 中
 *  全部命中片段包 `<mark class="bz-memo-hit">`。不做动态 regex——小写归一 indexOf
 *  切片重建（SP2 同款，无注入面），逐段 esc 后拼接；kw 空或未命中退化为纯 esc(text)。
 *  过滤口径（getVisibleItems 的 hay 小写子串 includes）同为归一切片，命中必高亮。 */
export function hitTextHtml(text: string, kw: string): string {
  const raw = text ?? '';
  const needle = kw.trim().toLowerCase();
  if (!raw || !needle) return esc(raw);
  const lower = raw.toLowerCase();
  let out = '';
  let cursor = 0;
  for (;;) {
    const at = lower.indexOf(needle, cursor);
    if (at < 0) break;
    out += esc(raw.slice(cursor, at));
    out += `<mark class="bz-memo-hit">${esc(raw.slice(at, at + needle.length))}</mark>`;
    cursor = at + needle.length;
  }
  return out + esc(raw.slice(cursor));
}

/** 卡片 meta 行（顺序对齐 memo buildMeta：课程→脚本→链接→位置→场景→截止→时间）。
 *  kw（呈报#6 6A，可选）：搜索命中词高亮只落在被搜索的可见文本上
 *  （课程/脚本/链接域名/位置名/场景），截止与相对时间不参与搜索不高亮 */
export function metaTagsHtml(it: MemoItem, due: MetaDue, relTime: string, kw: string = ''): string {
	const tags: string[] = [];
	// 1. 课程（公开课）
	if (it.scene === '公开课' && it.courseName) {
		tags.push(`<span class="bz-memo-tag bz-memo-tag-course">${iconSpan(MEMO_ICONS.course)} ${hitTextHtml(it.courseName.replace(/^《|》$/g, ''), kw)}</span>`);
	}
	// 2. 脚本（代码）
	if (it.scene === '代码' && it.scriptName) {
		tags.push(`<span class="bz-memo-tag bz-memo-tag-script">${iconSpan(MEMO_ICONS.script)} ${hitTextHtml(it.scriptName, kw)}</span>`);
	}
	// 3. 链接
	if (it.url) {
		let host = t('链接');
		try { host = new URL(it.url).hostname.replace(/^www\./, ''); } catch (e) { /* 保持默认 */ }
		tags.push(`<span class="bz-memo-tag bz-memo-tag-url" title="${esc(it.url)}">${iconSpan(MEMO_ICONS.url)} ${hitTextHtml(host, kw)}</span>`);
	}
	// 4. 位置（绑定笔记才显示；公开课课程同名文件不重复）
	if (it.notePath) {
		const name = it.notePath.split('/').pop()!.replace(/\.md$/i, '');
		const isCourseSame = it.scene === '公开课' && it.courseName && it.courseName.replace(/^《|》$/g, '') === name;
		if (!isCourseSame) {
			tags.push(`<span class="bz-memo-tag bz-memo-tag-pos" data-memo-pos="${esc(it.id)}">${iconSpan(MEMO_ICONS.pos)} ${hitTextHtml(name, kw)}</span>`);
		}
	}
	// 5. 场景（重要红底）
	const imp = it.priority === 'important' ? ' bz-memo-tag-important' : '';
	tags.push(`<span class="bz-memo-tag bz-memo-tag-scene${imp}">#${hitTextHtml(it.scene, kw)}</span>`);
	// 6. 截止（未完成；due 包由调用方注入）
	if (due) {
		tags.push(`<span class="bz-memo-tag ${dueTagClass(due.status)}">${iconSpan(dueIconName(due.status))} ${esc(due.text)}</span>`);
	}
	// 7. 相对时间（调用方注入）
	if (it.created && relTime) {
		tags.push(`<span class="bz-memo-time">${esc(relTime)}</span>`);
	}
	return tags.join('');
}

/** 勾选圈（列表卡与移动抽屉头共用，ADR-0104 markup 单源；完成态带 bz-memo-checked，
 *  title 随态换文案，data-memo-check 锚点两处同款——点击行为各自接线在 ui.ts）。
 *  role/tabindex 供键盘可达（memo2-ui M3-10：Enter/Space 切换，行为接线在 ui.ts 委托） */
export function checkHtml(it: MemoItem): string {
  return `<span class="bz-memo-check${it.completed ? ' bz-memo-checked' : ''}" data-memo-check role="checkbox" aria-checked="${it.completed ? 'true' : 'false'}" tabindex="0" title="${esc(it.completed ? t('恢复未完成') : t('标记完成'))}"></span>`;
}

/** 条目卡（勾选/标题/meta；标题带 linkedNote/url 时为可点链接，点击行为接线在 ui.ts）。
 *  tabindex 供键盘可达（memo2-ui M3-10：卡聚焦后 Enter/Space 开操作菜单）。
 *  kw（呈报#6 6A，可选）：命中词高亮——缺省 '' 保持原形态（原型/抽屉头零波及） */
export function cardHtml(it: MemoItem, due: MetaDue, relTime: string, kw: string = ''): string {
	const titleCls = it.completed ? ' bz-memo-done' : '';
	const clickable = !!(it.linkedNote || it.url);
	const titleHtml = clickable
		? `<a href="javascript:void(0)" data-memo-openitem="${esc(it.id)}">${hitTextHtml(it.title, kw)}</a>`
		: hitTextHtml(it.title, kw);
	return `<div class="bz-memo-card${titleCls}" data-memo-id="${esc(it.id)}" tabindex="0">
      ${checkHtml(it)}
      <div class="bz-memo-body-text">
        <div class="bz-memo-card-title">${titleHtml}</div>
        <div class="bz-memo-meta">${metaTagsHtml(it, due, relTime, kw)}</div>
      </div>
    </div>`;
}

/** 分区标签（到期优先 / 其他） */
export function sectionLabelHtml(label: string, count: number): string {
	return `<div class="bz-memo-section-label">${label} <span class="bz-memo-sec-cnt">${count}</span></div>`;
}

/** 已完成折叠条（open = 展开态；role/tabindex 供键盘可达——memo2-ui M3-10） */
export function doneBarHtml(open: boolean, count: number): string {
	return `<div class="bz-memo-donebar${open ? ' bz-memo-donebar-open' : ''}" data-memo-donebar role="button" tabindex="0">
      ${iconSpan(MEMO_ICONS.doneFold)} ${t('已完成')} <span class="bz-memo-donebar-cnt">${count}</span></div>`;
}

/** 「更早 N 条」放全钮 */
export function doneMoreHtml(n: number): string {
	return `<button class="bz-memo-done-more" data-memo-donemore>${t('更早 {n} 条', { n })}</button>`;
}

/**
 * 第二大脑渲染纯层（issue 251 / ADR-0110；ADR-0104 markup 单源）
 *
 * 三界面 markup 单源：主面板 / AI 对话 / 灵感参考（定稿原型
 * .zcode/ui-prototypes/secondbrain-final/，P1 布局 × P2 米白红棕主题）。
 * 零 obsidian 依赖：相对时间等环境串由行为层注入；图标出 data-lucide 占位
 * （行为层渲染后 mountIcons 统一物化）。统计纯函数（computeStats/buildSourceTree/
 * fmtCompact）自 panel.ts 收编，口径不变（statistics.test 同步改锚）。
 */
import { stripMdExt } from '../core/ui/str'; // 零依赖区（render 纯层白名单）：内联 .md 剥壳收口
import { t } from '../i18n/strings'; // 零 obsidian 依赖：node 安全模块取 strings 层

// ==================== 类型（口径与旧 panel.ts 一致） ====================

export interface SourceDistItem {
  name: string;
  notes: number;
  chunks: number;
}

export interface RecentNote {
  path: string;
  mtime: number;
  chunks: number;
}

export interface SecondBrainStats {
  chunkCount: number;
  noteCount: number;
  dim: number;
  lastIndexedAt: number | null;
  bySource: SourceDistItem[];
  recent: RecentNote[];
  trend12w: number[];
  totalChars: number;
  avgChunkLen: number;
  avgChunksPerNote: number;
  metaBytes: number;
  vecBytes: number;
}

export interface SourceTreeNode {
  name: string;
  path: string;
  notes: number;
  chunks: number;
  children: SourceTreeNode[];
  /**
   * 书籍节点（2026-11-08）：来源分布把阅读器的书并进来。
   * `group` = 「书籍」汇总行（可展开），`book` = 单本书行（点开跳书）。
   * 书籍不是目录：它的计数单位是「本 / 块」，不是「篇 / 段」。
   */
  book?: 'group' | 'book';
  /** 单本书的书号（点开走阅读器协议） */
  bookId?: string;
  /** 悬停提示（书的向量模型与当前嵌入模型不一致时用） */
  hint?: string;
}

// ==================== 统计纯函数（自 panel.ts 收编，口径不变） ====================

function topLevelDir(path: string): string {
  const i = path.indexOf('/');
  return i === -1 ? '（根目录）' : path.slice(0, i);
}

export function fmtCompact(n: number): string {
  const trim = (s: string) => s.replace(/\.0$/, '');
  if (n >= 1_000_000_000) return `${trim((n / 1_000_000_000).toFixed(1))}B`;
  if (n >= 1_000_000) return `${trim((n / 1_000_000).toFixed(1))}M`;
  if (n >= 10_000) return `${trim((n / 1000).toFixed(1))}K`;
  return n.toLocaleString();
}

/** 由 meta.notes 聚合全部统计（本地计算，秒开） */
export function computeStats(meta: SecondBrainMeta, now = Date.now()): Omit<SecondBrainStats, 'metaBytes' | 'vecBytes'> {
  const bySource = new Map<string, SourceDistItem>();
  let chunkCount = 0;
  let totalChars = 0;
  const recent: RecentNote[] = [];
  // 12 周桶：桶 0=最早，桶 11=本周
  const weekMs = 7 * 24 * 3600 * 1000;
  const thisWeekStart = Math.floor(now / weekMs) * weekMs;
  const trend12w = new Array<number>(12).fill(0);

  for (const [path, entry] of Object.entries(meta.notes)) {
    const chunks = entry.chunks.length;
    chunkCount += chunks;
    let chars = 0;
    for (const c of entry.chunks) chars += c.text.length;
    totalChars += chars;
    const dir = topLevelDir(path);
    const item = bySource.get(dir) || { name: dir, notes: 0, chunks: 0 };
    item.notes++;
    item.chunks += chunks;
    bySource.set(dir, item);
    recent.push({ path, mtime: entry.mtime, chunks });
    const bucket = 11 - Math.floor((thisWeekStart - entry.mtime) / weekMs);
    if (bucket >= 0 && bucket <= 11) trend12w[bucket]++;
  }

  recent.sort((a, b) => b.mtime - a.mtime);
  const bySourceArr = [...bySource.values()].sort((a, b) => b.chunks - a.chunks);
  const noteCount = Object.keys(meta.notes).length;
  return {
    chunkCount,
    noteCount,
    dim: meta._dim || 0,
    lastIndexedAt: recent[0]?.mtime ?? null,
    bySource: bySourceArr,
    recent: recent.slice(0, 10),
    trend12w,
    totalChars,
    avgChunkLen: chunkCount ? Math.round(totalChars / chunkCount) : 0,
    avgChunksPerNote: noteCount ? Math.round((chunkCount / noteCount) * 10) / 10 : 0,
  };
}

/** 由 meta.notes 构建来源目录树（纯函数）：每级节点聚合其下全部笔记/块数，子节点按 chunks 降序 */
export function buildSourceTree(meta: SecondBrainMeta): SourceTreeNode[] {
  const roots = new Map<string, SourceTreeNode>();
  const childOf = new Map<string, SourceTreeNode[]>(); // dirPath → children
  const nodeOf = new Map<string, SourceTreeNode>();

  const ensureDir = (dir: string): SourceTreeNode => {
    let node = nodeOf.get(dir);
    if (node) return node;
    const segs = dir.split('/').filter(Boolean);
    node = {
      name: segs[segs.length - 1] || dir,
      path: dir,
      notes: 0,
      chunks: 0,
      children: [],
    };
    nodeOf.set(dir, node);
    if (segs.length === 1) {
      roots.set(dir, node);
    } else {
      const parent = ensureDir(segs.slice(0, -1).join('/'));
      const siblings = childOf.get(parent.path) || [];
      siblings.push(node);
      childOf.set(parent.path, siblings);
    }
    return node;
  };

  for (const [path, entry] of Object.entries(meta.notes)) {
    // 根目录文件（无 '/'）归入「（根目录）」；注意 lastIndexOf=-1 时不能 slice(0,-1) 切掉末字符
    const idx = path.lastIndexOf('/');
    const dir = idx === -1 ? '（根目录）' : path.slice(0, idx);
    // 逐级向上聚合：每一级目录节点都计入其下全部笔记与块（树形口径，ticket 108）
    let cursor: SourceTreeNode | null = ensureDir(dir);
    while (cursor) {
      cursor.notes++;
      cursor.chunks += entry.chunks.length;
      const segs = cursor.path.split('/').filter(Boolean);
      if (segs.length <= 1) break; // 到达顶层（含「（根目录）」）即止
      cursor = nodeOf.get(segs.slice(0, -1).join('/')) ?? null;
    }
  }

  // 物化父子连接：ensureDir 期间子节点挂到 childOf[父 path]，此处回填到各节点 .children
  for (const node of nodeOf.values()) {
    node.children = childOf.get(node.path) || [];
  }

  const sortChildren = (arr: SourceTreeNode[]): void => {
    arr.sort((a, b) => b.chunks - a.chunks);
    for (const c of arr) sortChildren(c.children);
  };
  const rootsArr = [...roots.values()];
  sortChildren(rootsArr);
  return rootsArr;
}

// ==================== 来源色板（定稿原型四色 + 兜底） ====================

/** 来源四色（定稿原型）：按 bySource 排序位取色，超出调色板循环取中性色 */
export const SB_PALETTE = ['#0f766e', '#6366f1', '#d97706', '#db2777', '#0e7490', '#7c3aed', '#b45309', '#be185d'];
const SB_FALLBACK = '#a39b8c';
/** 书籍固定色（不参与笔记的来源色轮转，避免抢色；书卷暖棕，与八色板都拉得开） */
export const SB_BOOK_COLOR = '#a16207';

export function sbSourceColor(name: string, order: Map<string, number>): string {
  const i = order.get(name);
  if (i === undefined) return SB_FALLBACK;
  return SB_PALETTE[i % SB_PALETTE.length];
}

export function escapeHtml(s: string): string {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));
}

const ic = (name: string, size = 15) => `<i data-lucide="${name}" style="width:${size}px;height:${size}px"></i>`;

// ==================== 主面板 markup ====================

export interface PanelCardItem {
  v: string;
  k: string;
  tip?: string;
  acc?: boolean;
  warn?: boolean;
}

/** 主面板完整骨架：头行 + 内容态（统计带/趋势+最近｜来源树+摘要/底部操作）+ 引导态 */
export function panelShellHtml(): string {
  return `
  <div class="bz-sb-head">
    <div class="bz-sb-glyph">${ic('brain', 19)}</div>
    <div class="bz-sb-head-title">
      <h3>${t('第二大脑')}</h3>
      <div class="bz-sb-cnt" id="bz-sb-cnt"></div>
    </div>
    <div class="bz-sb-pill"><i class="bz-sb-pill-dot"></i><span id="bz-sb-pill-txt">${t('索引健康')}</span></div>
    <div class="bz-sb-head-sp"></div>
    <div class="bz-sb-panel-btns">
      <button class="bz-sb-panel-func bz-sb-fbtn bz-sb-fbtn--icon" id="bz-sb-weekly-open" aria-label="${t('本周知识动态')}" title="${t('本周知识动态')}">${ic('calendar-days', 14)}</button>
      <button class="bz-sb-panel-func bz-sb-fbtn bz-sb-fbtn--icon" id="bz-sb-open-chat" aria-label="${t('AI 对话')}" title="${t('AI 对话')}">${ic('message-square', 14)}</button>
      <button class="bz-sb-panel-func bz-sb-fbtn bz-sb-fbtn--icon" id="bz-sb-open-ref" aria-label="${t('灵感参考')}" title="${t('灵感参考')}">${ic('radar', 14)}</button>
      <button class="bz-sb-panel-func bz-sb-fbtn bz-sb-fbtn--icon" id="bz-sb-panel-close" aria-label="${t('关闭')}" title="${t('关闭')}">${ic('x', 14)}</button>
      <!-- 引导/进度态的移动端关闭出口：不进「头行功能钮」那一组（该组会被整组收起），
           初始带 bz-sb-btn-hidden，由 panel.ts 的三态切换决定放不放出来；只在 ≤768px 显示。 -->
      <button class="bz-sb-fbtn bz-sb-fbtn--icon bz-touch-target bz-touch-target--lg bz-sb-mb-close bz-sb-btn-hidden" id="bz-sb-mb-close" aria-label="${t('关闭')}" title="${t('关闭')}">${ic('x', 14)}</button>
    </div>
  </div>
  <div class="bz-sb-panel-body">
    <div class="bz-sb-panel-content" id="bz-sb-content" style="display:none">
      <div class="bz-sb-cards" id="bz-sb-cards"></div>
      <div class="bz-sb-grid">
        <div class="bz-sb-col">
          <div class="bz-sb-section bz-sb-section-trend">
            <div class="bz-sb-ct">${ic('activity', 13)}${t('近 12 周向量化')}<span class="bz-sb-ct-n" id="bz-sb-trend-sum"></span></div>
            <div id="bz-sb-trend" class="bz-sb-trend"></div>
          </div>
          <div class="bz-sb-section bz-sb-section-recent">
            <div class="bz-sb-ct">${ic('history', 13)}${t('最近向量化')}<span class="bz-sb-ct-n" id="bz-sb-recent-n"></span></div>
            <div id="bz-sb-recent" class="bz-sb-recent"></div>
          </div>
        </div>
        <div class="bz-sb-col">
          <div class="bz-sb-section bz-sb-section-dist">
            <div class="bz-sb-ct">${ic('layers', 13)}${t('来源分布')}<span class="bz-sb-ct-n" id="bz-sb-dist-n"></span></div>
            <div id="bz-sb-dist" class="bz-sb-dist"></div>
          </div>
          <div class="bz-sb-section bz-sb-ai" id="bz-sb-ai-card">
            <div class="bz-sb-ct bz-sb-ai-ct">${ic('sparkles', 13)}${t('库摘要')}<span class="bz-sb-ct-n" id="bz-sb-ai-when"></span></div>
            <div class="bz-sb-ai-txt" id="bz-sb-ai-txt"></div>
          </div>
          <div class="bz-sb-section bz-sb-weekly-card" id="bz-sb-weekly-card" style="display:none" role="button" tabindex="0" title="${t('本周知识动态')}">
            <div class="bz-sb-ct bz-sb-ai-ct">${ic('calendar-days', 13)}${t('近期动态')}<span class="bz-sb-ct-n" id="bz-sb-weekly-range"></span></div>
            <div class="bz-sb-weekly-card-txt" id="bz-sb-weekly-card-txt"></div>
          </div>
        </div>
      </div>
      <div class="bz-sb-foot">
        <button class="bz-sb-fbtn bz-sb-fbtn--primary" id="bz-sb-incr" aria-label="${t('增量更新')}">${ic('refresh-cw', 14)}<span class="bz-sb-fbtn-txt">${t('增量更新')}</span></button>
        <button class="bz-sb-fbtn" id="bz-sb-rebuild" aria-label="${t('全量重建')}">${ic('database', 14)}<span class="bz-sb-fbtn-txt">${t('全量重建')}</span></button>
        <div class="bz-sb-log" id="bz-sb-log"></div>
      </div>
    </div>
    <div class="bz-sb-onboard" id="bz-sb-onboard" style="display:none">
      <div class="bz-sb-onboard-icon">${ic('brain', 34)}</div>
      <div class="bz-sb-onboard-title" id="bz-sb-progress-title">${t('初始化向量数据库')}</div>
      <div class="bz-sb-onboard-desc" id="bz-sb-onboard-desc"></div>
      <button class="bz-sb-init-btn" id="bz-sb-init-btn">${t('开始向量化')}</button>
      <button class="bz-sb-tut" id="bz-sb-tut" type="button">${t('看视频教程 →')}</button>
      <div class="bz-sb-init-progress" id="bz-sb-init-progress">
        <div class="bz-sb-init-bar"><span class="bz-sb-init-fill" id="bz-sb-init-fill"></span></div>
        <div class="bz-sb-init-status" id="bz-sb-init-status">${t('准备中…')}</div>
      </div>
    </div>
  </div>`;
}

/** 统计带六卡（值/标签/hover 精确值） */
export function panelCardsHtml(items: PanelCardItem[]): string {
  return items
    .map(
      (it) =>
        `<div class="bz-sb-card${it.acc ? ' bz-sb-card--acc' : ''}"${it.tip ? ` title="${escapeHtml(it.tip)}"` : ''}>` +
        `<div class="bz-sb-card-value${it.warn ? ' bz-sb-card-value--warn' : ''}">${it.v}</div>` +
        `<div class="bz-sb-card-label">${escapeHtml(it.k)}</div></div>`
    )
    .join('');
}

/** 近 12 周趋势（红棕柱，本周墨色） */
export function panelTrendHtml(trend: number[]): string {
  const max = Math.max(...trend, 1);
  return trend
    .map((n, i) => {
      const label = i === 11 ? t('本周') : i === 5 || i === 0 ? `${11 - i}${t('周')}` : '';
      const weeksAgo = 11 - i;
      const title = weeksAgo === 0 ? t('本周') : t('{w} 周前', { w: weeksAgo });
      return `<div class="bz-sb-trend-col${i === 11 ? ' bz-sb-trend-col--last' : ''}" title="${title}：${t('{n} 篇笔记', { n })}" aria-label="${t('{n} 篇笔记', { n })}">` +
        `<div class="bz-sb-trend-bar" style="height:${Math.max(2, Math.round((n / max) * 62))}px"></div>` +
        `<span>${label}</span></div>`;
    })
    .join('');
}

/** 书籍节点输入：与 reader-books 的 ReaderBookItem 解耦，只取构造节点要用的字段 */
export interface BookDistSource {
  bookId: string;
  title: string;
  blocks: number;
}

/**
 * 来源分布的书籍节点（2026-11-08）。
 *
 * 三种形态：
 *   · 有清单 → 可展开的「书籍」+ 每本一行（只列最近更新的 limit 本，其余折成「等 N 本」）；
 *   · 老版阅读器只有汇总 → 一行不可展开的「书籍」；
 *   · 都没有 → 空数组（与「共享关着」同口径：面板完全不提书）。
 *
 * 计数单位是「本 / 块」，与笔记的「篇 / 段」区分开——书不是目录。
 */
export function bookDistNodes(
  books: readonly BookDistSource[],
  totals: { books: number; blocks: number } | null,
  limit: number,
  hint?: string
): SourceTreeNode[] {
  if (books.length) {
    const shown = books.slice(0, Math.max(1, Math.floor(limit) || 1));
    const children: SourceTreeNode[] = shown.map((b) => ({
      name: `《${b.title || t('未命名')}》`,
      path: `__book__:${b.bookId}`,
      notes: 1,
      chunks: b.blocks,
      children: [],
      book: 'book',
      bookId: b.bookId,
    }));
    if (books.length > shown.length) {
      children.push({
        name: t('等 {n} 本', { n: books.length - shown.length }),
        path: '__book_more__',
        notes: 0,
        chunks: 0,
        children: [],
        book: 'book',
      });
    }
    return [
      {
        name: t('书籍'),
        path: '__books__',
        notes: books.length,
        chunks: books.reduce((n, b) => n + b.blocks, 0),
        children,
        book: 'group',
        hint,
      },
    ];
  }
  if (!totals || totals.books <= 0) return [];
  return [
    {
      name: t('书籍'),
      path: '__books__',
      notes: totals.books,
      chunks: totals.blocks,
      children: [],
      book: 'group',
      hint,
    },
  ];
}

/** 来源分布树（递归；expanded 为会话内记忆的展开目录集）。
 *  2026-11-08：书籍节点按「本 / 块」出数、固定书色；单本书行带 data-book（点开走阅读器协议）。 */
export function panelDistHtml(nodes: SourceTreeNode[], expanded: Set<string>, colorOf: (name: string) => string, maxChunks: number, depth = 0): string {
  return nodes
    .map((node) => {
      const hasChildren = node.children.length > 0;
      const open = expanded.has(node.path);
      const attr = node.bookId ? ` data-book="${escapeHtml(node.bookId)}"` : ` data-path="${escapeHtml(node.path)}"`;
      const tip = node.hint ? ` title="${escapeHtml(node.hint)}"` : '';
      const num =
        node.book === 'group'
          ? t('{n} 本 / {c} 块', { n: node.notes, c: node.chunks })
          : node.book === 'book'
            ? t('{c} 块', { c: node.chunks })
            : t('{n} 篇 / {c} 段', { n: node.notes, c: node.chunks });
      const row = `<div class="bz-sb-dist-row${hasChildren ? ' bz-sb-dist-row--dir' : ''}${
        node.book ? ' bz-sb-dist-row--book' : ''
      }"${attr}${tip} style="padding-left:${10 + depth * 16}px">` +
        `<span class="bz-sb-dist-caret${hasChildren ? '' : ' bz-sb-dist-caret--leaf'}">${hasChildren ? ic('chevron-right', 12) : ''}</span>` +
        `<span class="bz-sb-dist-name">${escapeHtml(node.name)}</span>` +
        `<span class="bz-sb-dist-bar"><span class="bz-sb-dist-fill" style="width:${Math.round((node.chunks / Math.max(1, maxChunks)) * 100)}%;background:${node.book ? SB_BOOK_COLOR : colorOf(node.name)}"></span></span>` +
        `<span class="bz-sb-dist-num">${num}</span></div>`;
      const kids = hasChildren && open ? panelDistHtml(node.children, expanded, colorOf, maxChunks, depth + 1) : '';
      return row + kids;
    })
    .join('');
}

/** 最近列表的一行（笔记与书共用；书带 bookId、单位换成「块」） */
export interface RecentRowItem {
  path?: string;
  bookId?: string;
  name: string;
  chunks: number;
  /** 计数单位：「段」= 笔记块，「块」= 书块 */
  unit: string;
  when: string;
  color: string;
}

/** 最近向量化列表（相对时间由行为层注入） */
export function panelRecentHtml(rows: RecentRowItem[]): string {
  if (!rows.length) return `<div class="bz-sb-empty">${t('没有符合条件的文件')}</div>`;
  return rows
    .map((r) => {
      const attr = r.bookId ? ` data-book="${escapeHtml(r.bookId)}"` : ` data-path="${escapeHtml(r.path ?? '')}"`;
      return (
        `<div class="bz-sb-recent-row"${attr}>` +
        `<span class="bz-sb-dot" style="background:${r.color}"></span>` +
        `<span class="bz-sb-recent-name">${escapeHtml(r.name)}</span>` +
        `<span class="bz-sb-recent-time">${r.chunks} ${escapeHtml(r.unit)} · ${escapeHtml(r.when)}</span></div>`
      );
    })
    .join('');
}

/**
 * 最近向量化混排（2026-11-08）：笔记的修改时间与书的画像更新时间放同一把时间尺上，
 * 取最近的 N 条。笔记入口只带前 N 条（computeStats 已截），书也只给清单；
 * 这个函数只负责合并与排序，名字与相对时间由行为层填。
 */
export interface RecentBookSource {
  bookId: string;
  title: string;
  blocks: number;
  updatedAt: number;
}

export interface MergedRecentRow {
  path?: string;
  bookId?: string;
  name: string;
  chunks: number;
  unit: '段' | '块';
  at: number;
}

/** 老版阅读器只有汇总时，最近列表用这一行兜底（没有书号 → 点不开，只作告知） */
export interface RecentBookSummary {
  books: number;
  blocks: number;
  lastAt: number | null;
}

export function mergeRecent(
  notes: RecentNote[],
  books: RecentBookSource[],
  limit = 10,
  summary?: RecentBookSummary | null
): MergedRecentRow[] {
  const rows: MergedRecentRow[] = [
    ...notes.map((n) => ({
      path: n.path,
      name: n.path.split('/').pop() || n.path,
      chunks: n.chunks,
      unit: '段' as const,
      at: n.mtime,
    })),
    ...books.map((b) => ({
      bookId: b.bookId,
      name: `《${b.title || t('未命名')}》`,
      chunks: b.blocks,
      unit: '块' as const,
      at: b.updatedAt,
    })),
  ];
  /* 老版阅读器没有清单：补一行汇总，别让「最近向量化」里一本书都看不见 */
  if (!books.length && summary && summary.books > 0) {
    rows.push({
      name: t('书籍 {n} 本', { n: summary.books }),
      chunks: summary.blocks,
      unit: '块',
      at: summary.lastAt ?? 0,
    });
  }
  rows.sort((a, b) => b.at - a.at);
  return rows.slice(0, limit);
}

/** AI 库摘要卡（panel.summary 段；无文本返回空串，行为层整卡隐藏） */
export function panelSummaryHtml(text: string, when: string): string {
  if (!text) return '';
  return `<div class="bz-sb-ai-txt">${escapeHtml(text)}</div>` + (when ? `<div class="bz-sb-ai-when">${escapeHtml(when)}</div>` : '');
}

/** 底部状态行内容 */
export function panelLogHtml(parts: Array<{ text: string; warn?: boolean }>): string {
  return parts
    .map((p) => `<span class="bz-sb-log-item${p.warn ? ' bz-sb-log-item--warn' : ''}">${escapeHtml(p.text)}</span>`)
    .join('<span class="bz-sb-log-sep">·</span>');
}

// ==================== 每周知识动态 markup（issue 360） ====================

/** 摘要弹层骨架：头行（区间徽标 + 关闭）+ 三段列表容器（行为层按内容逐段注入） */
export function weeklyShellHtml(range: string): string {
  return `
  <div class="bz-sb-weekly-head">
    <div class="bz-sb-glyph">${ic('calendar-days', 17)}</div>
    <div class="bz-sb-head-title">
      <h3>${t('本周知识动态')}</h3>
      <div class="bz-sb-cnt" id="bz-sb-weekly-range-head">${escapeHtml(range)}</div>
    </div>
    <div class="bz-sb-head-sp"></div>
    <button class="bz-sb-panel-func bz-sb-fbtn bz-sb-fbtn--icon" id="bz-sb-weekly-close" aria-label="${t('关闭')}" title="${t('关闭')}">${ic('x', 14)}</button>
  </div>
  <div class="bz-sb-weekly-body bz-sb-scroll-y" id="bz-sb-weekly-body"></div>`;
}

/** 概要行（AI 文案或计数总览；文本由行为层 textContent 填充的容器壳） */
export function weeklySummaryHtml(withAI: boolean): string {
  return withAI
    ? `<div class="bz-sb-weekly-summary" id="bz-sb-weekly-summary"><div class="bz-sb-weekly-summary-text" id="bz-sb-weekly-summary-text"></div></div>`
    : `<div class="bz-sb-weekly-stats" id="bz-sb-weekly-stats"></div>`;
}

/** 计数总览（三枚计数 chip；无 AI 文案时的概要形态） */
export function weeklyStatsHtml(notes: number, links: number, collisions: number): string {
  const chip = (v: number, k: string, warn = false) =>
    `<span class="bz-sb-weekly-chip${warn && v > 0 ? ' bz-sb-weekly-chip--warn' : ''}"><b>${v}</b>${k}</span>`;
  return chip(notes, t(' 篇新增笔记')) + chip(links, t(' 条新增关联')) + chip(collisions, t(' 处主题撞车'), true);
}

/** 列表分节壳（节题 + 行容器；rows 为行 markup，空列表时整节不渲染） */
export function weeklySectionHtml(id: string, icon: string, title: string, count: number, rows: string, emptyText = ''): string {
  if (count <= 0) return emptyText ? `<div class="bz-sb-weekly-empty">${escapeHtml(emptyText)}</div>` : '';
  return `
  <div class="bz-sb-weekly-section" id="${id}">
    <div class="bz-sb-ct">${ic(icon, 13)}${escapeHtml(title)}<span class="bz-sb-ct-n">${count}</span></div>
    <div class="bz-sb-weekly-rows">${rows}</div>
  </div>`;
}

/** 新增笔记行 / 新增关联行（data-path 供行为层委托跳转；时间串由行为层注入） */
export function weeklyNoteRowHtml(path: string, name: string, when: string): string {
  return (
    `<div class="bz-sb-weekly-row" data-path="${escapeHtml(path)}" role="button" tabindex="0">` +
    `<span class="bz-sb-weekly-row-dot"></span>` +
    `<span class="bz-sb-weekly-row-name">${escapeHtml(name)}</span>` +
    `<span class="bz-sb-weekly-row-time">${escapeHtml(when)}</span></div>`
  );
}

/** 撞车提示卡行：新笔记 → 既有笔记 + 相似度。data-path 只落两段名字段（行容器不带——
 *  整行不跳转与委托行为一致，审查修复；点行其余处不动，键盘 Enter/Space 经名字段可达） */
export function weeklyCollisionRowHtml(path: string, name: string, targetPath: string, targetName: string, pct: number): string {
  return (
    `<div class="bz-sb-weekly-row bz-sb-weekly-row--hit">` +
    `<span class="bz-sb-weekly-row-dot bz-sb-weekly-row-dot--warn"></span>` +
    `<span class="bz-sb-weekly-row-name" data-path="${escapeHtml(path)}" role="button" tabindex="0">${escapeHtml(name)}</span>` +
    `<span class="bz-sb-weekly-row-hit-arrow">${ic('arrow-right', 12)}</span>` +
    `<span class="bz-sb-weekly-row-name bz-sb-weekly-row-name--target" data-path="${escapeHtml(targetPath)}" role="button" tabindex="0">${escapeHtml(targetName)}</span>` +
    `<span class="bz-sb-weekly-row-pct">${pct}%</span></div>`
  );
}

/** 弹层空态（本轮无新内容：静默零打扰的手动触发兜底文案） */
export function weeklyEmptyHtml(): string {
  return `<div class="bz-sb-weekly-empty bz-sb-weekly-empty--page">${t('最近一周没有新入脑的笔记与关联，一切安静。')}</div>`;
}

/** 弹层聚合中态（命令直开且正在重算时先垫一句） */
export function weeklyLoadingHtml(): string {
  return `<div class="bz-sb-weekly-empty bz-sb-weekly-empty--page">${t('正在聚合本周动态…')}</div>`;
}

// ==================== AI 对话 markup ====================

/** 推荐问法（静态引导集） */
export const CHAT_CHIPS = ['为什么会遗忘', '享乐适应', '怎么高效记笔记', '睡不好怎么补救', '闪电', '王阳明'];

/**
 * 对话弹窗骨架：顶栏 + 左问题栏 + 中对话 + 右依据栏，900×620 居中弹窗（不是全屏工作区）。
 *
 * 类名沿用 `bz-sb-chat-*` 行为锚点（输入/发送/清空/消息容器）——测试与行为层按这些锚点找节点；
 * 外层加 `bz-sb-ws` 表示三栏工作区形态，几何在 styles.css 里定义。
 */
export function chatShellHtml(): string {
  return `
  <header class="bz-sb-ws-top">
    <button class="bz-sb-ws-back" id="bz-sb-ws-back" aria-label="${t('返回第二大脑')}" title="${t('返回第二大脑')}">${ic('arrow-left', 15)}</button>
    <div class="bz-sb-ws-title">${t('问答')}</div>
    <div class="bz-sb-ws-acts">
      <span class="bz-sb-ws-model" id="bz-sb-ws-model"><i></i>${t('AI 设置')}</span>
      <button class="bz-sb-ws-ref" id="bz-sb-ws-ref">${ic('radar', 12)}${t('灵感参考')}</button>
      <button class="bz-sb-chat-clear" id="bz-sb-chat-clear">${t('清空对话')}</button>
    </div>
  </header>
  <div class="bz-sb-ws-cols">
    <aside class="bz-sb-ws-questions" id="bz-sb-ws-questions"></aside>
    <main class="bz-sb-ws-main">
      <div class="bz-sb-chat-messages bz-sb-scroll-y" id="bz-sb-chat-messages"></div>
      <div class="bz-sb-chat-input-area">
        <div class="bz-sb-chat-input-row">
          <span class="bz-sb-chat-lens">${ic('sparkles', 15)}</span>
          <textarea class="bz-sb-chat-input" id="bz-sb-chat-input" rows="1" placeholder="${t('继续追问，或指定只从某个盒子找…')}"></textarea>
          <button class="bz-sb-chat-send" id="bz-sb-chat-send" aria-label="${t('发送')}">${ic('send', 14)}</button>
        </div>
        <div class="bz-sb-chat-chips" id="bz-sb-chat-chips" hidden></div>
      </div>
    </main>
    <aside class="bz-sb-ws-cites" id="bz-sb-ws-cites"></aside>
  </div>`;
}

/** 用户气泡壳（内容由行为层 textContent 填充） */
export function chatUserMsgHtml(): string {
  return `<div class="bz-sb-chat-who">${ic('send', 10)}${t('刚问')}</div><div class="bz-sb-chat-bubble"></div>`;
}

/** assistant 气泡壳（正文节点由行为层渲染 markdown） */
export function chatAiMsgHtml(): string {
  return `<div class="bz-sb-chat-who">${ic('brain', 10)}${t('第二大脑')}</div><div class="bz-sb-chat-bubble"></div>`;
}

/** 检索中态（呼吸点；topK 注入文案） */
export function chatThinkingHtml(topK: number): string {
  return `<div class="bz-sb-chat-thinking"><span class="bz-sb-chat-thinking-dots"><i></i><i></i><i></i></span>${t('正在检索 {n} 条相关段落…', { n: topK })}</div>`;
}

/**
 * 书命中的来源色：按书号稳定取色。
 *
 * 笔记来源色走 bySource 位次（有统计表可查），书不在那张表里——拿 path 查会永远落到兜底色，
 * 而且书的 path 里带章节名，同一本书的每一章都会各算一次。按 bookId 哈希，一本书一个色。
 */
export function sbBookColor(seed: string): string {
  const s = String(seed ?? '');
  if (!s) return SB_FALLBACK;
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return SB_PALETTE[Math.abs(h) % SB_PALETTE.length];
}

/** 左问题栏（本次对话的提问索引；点击由行为层滚动到对应消息）。
 *  「下一步」只留一条与库内容无关的通用追问——具体追问由每轮回答的 chips 生成，
 *  不在这里写死任何示例问题（写死等于替用户问一句他库里没有的话）。 */
export function chatQuestionsHtml(items: Array<{ id: number; text: string; active?: boolean; meta?: string }>): string {
  if (!items.length) {
    return `<div class="bz-sb-ws-q-empty">${t('还没有提问。<br>在下面问第一句。')}</div>`;
  }
  return (
    `<div class="bz-sb-ws-q-head">${t('本次问题')}<span>${items.length}</span></div>` +
    items
      .map(
        (q, i) =>
          `<button class="bz-sb-ws-q${q.active ? ' is-on' : ''}" data-msg="${q.id}" title="${escapeHtml(q.text)}">` +
          `<span class="bz-sb-ws-q-text">${escapeHtml(q.text)}</span>` +
          (q.meta ? `<small>${escapeHtml(q.meta)}</small>` : '') +
          `</button>`
      )
      .join('') +
    `<div class="bz-sb-ws-q-head bz-sb-ws-q-head--next">${t('下一步')}</div>` +
    `<button class="bz-sb-ws-q bz-sb-ws-q--soft" data-follow="${t('再顺着这个思路追问下去')}">${ic('sparkles', 11)} ${t('顺着追问')}</button>`
  );
}

/** 右依据栏（最近一轮回答的命中；空态给一句说明） */
export function chatCitesPanelHtml(
  rows: Array<{
    path: string;
    pct: number;
    color: string;
    bookId?: string;
    label?: string;
    source?: string;
    snippet?: string;
  }>,
): string {
  if (!rows.length) {
    return `<div class="bz-sb-ws-cites-empty">${t('回答后，检索到的笔记会列到这里')}</div>`;
  }
  return (
    `<div class="bz-sb-ws-cites-head">${t('本次依据')}<span>${rows.length}</span></div>` +
    `<div class="bz-sb-chat-cites bz-sb-ws-cites-list">` +
    rows
      .map((h, i) => {
        const name = h.label || stripMdExt(h.path.replace(/^.*[\\/]/, ''));
        return (
          `<button class="bz-sb-chat-cite bz-sb-ws-src" data-n="${i + 1}" data-path="${escapeHtml(h.path)}"${
            h.bookId ? ` data-book="${escapeHtml(h.bookId)}"` : ''
          }>` +
          `<div class="bz-sb-ws-src-top"><span class="bz-sb-ws-src-n">${i + 1}</span>` +
          `<span class="bz-sb-ws-src-tag"><i style="background:${h.color}"></i>${escapeHtml(h.source || t('笔记'))}</span>` +
          `<span class="bz-sb-chat-cite-score">${h.pct}%</span></div>` +
          `<b class="bz-sb-ws-src-title">${escapeHtml(name)}</b>` +
          `<p class="bz-sb-ws-src-snippet">${escapeHtml(h.snippet || '')}</p>` +
          `</button>`
        );
      })
      .join('') +
    `</div>` +
    `<div class="bz-sb-ws-cites-note">${t('点条目打开原文；依据按最近一轮回答更新。')}</div>`
  );
}

// ==================== 灵感参考 markup ====================

/** 参考浮窗内部骨架：上下文卡 + 结果列表（共滚动）+ 底部状态（固定） */
export function refShellHtml(): string {
  return `
  <div class="bz-sb-ref-body">
    <div class="bz-sb-ref-scroll bz-sb-scroll-y">
      <div id="bz-sb-ref-context"></div>
      <div class="bz-sb-ref-list" id="bz-sb-ref-list"></div>
    </div>
    <div class="bz-sb-ref-foot" id="bz-sb-ref-foot"></div>
  </div>`;
}

/** 上下文卡：告诉用户“这次为什么是这些结果”，并提供锁定/换一批 */
export function refContextHtml(info: {
  noteName: string;
  path: string;
  sentence: string;
  locked: boolean;
  updated: string;
}): string {
  const has = !!info.sentence;
  return `<div class="bz-sb-ref-ctx-live"><i class="${info.locked ? 'is-locked' : ''}"></i>${
    info.locked ? t('已锁定当前上下文') : t('正在跟随光标')
  }${info.updated ? `<span>${escapeHtml(info.updated)}</span>` : ''}</div>
  <div class="bz-sb-ref-ctx${info.locked ? ' is-locked' : ''}">
    <div class="bz-sb-ref-ctx-top"><span>${t('当前笔记')}</span>
      <button class="bz-sb-ref-ctx-btn" data-ref-act="lock">${ic('pin', 10)}${info.locked ? t('已锁定') : t('锁定')}</button>
    </div>
    <div class="bz-sb-ref-ctx-title">${escapeHtml(info.noteName || t('未打开笔记'))}</div>
    <div class="bz-sb-ref-ctx-sentence">${
      has ? `“${escapeHtml(info.sentence)}”` : t('把光标放到正文里，这里会显示正在读的那句话。')
    }</div>
    <div class="bz-sb-ref-ctx-foot">
      <span>${escapeHtml(info.path || '—')}</span>
      <button class="bz-sb-ref-ctx-btn" data-ref-act="refresh">${ic('refresh', 10)}${t('换一批')}</button>
    </div>
  </div>`;
}

/** 结果分组标题（强相关 / 擦边线索） */
export function refGroupHeadHtml(label: string, count: number, hint: string): string {
  return `<div class="bz-sb-ref-group-head"><b>${escapeHtml(label)}</b><span>${count}</span><em>${escapeHtml(hint)}</em></div>`;
}

/** 参考卡：来源 + 标题 + 摘要 + 元信息 + 分数条（隐藏，测试锚点）+ 正文容器 + 动作 */
export function refCardHtml(
  name: string,
  pct: number,
  color: string,
  opts: {
    source?: string;
    meta?: string;
    snippet?: string;
    pinned?: boolean;
    book?: boolean;
  } = {},
): string {
  const source = opts.source || t('笔记');
  return (
    `<div class="bz-sb-ref-card-top">` +
    `<span class="bz-sb-ref-source"><i style="background:${color}"></i>${escapeHtml(source)}</span>` +
    `<span class="bz-sb-ref-card-score">${pct}%</span>` +
    `</div>` +
    `<h4 class="bz-sb-ref-card-path">${escapeHtml(name)}</h4>` +
    (opts.snippet ? `<div class="bz-sb-ref-card-snippet">${escapeHtml(opts.snippet)}</div>` : '') +
    (opts.meta ? `<div class="bz-sb-ref-card-meta">${escapeHtml(opts.meta)}</div>` : '') +
    `<div class="bz-sb-ref-card-bar"><span class="bz-sb-ref-card-bar-fill" style="width:${pct}%;background:${color}"></span></div>` +
    `<div class="bz-sb-ref-card-body"></div>` +
    `<div class="bz-sb-ref-card-acts">` +
    `<button class="bz-sb-ref-act" data-ref-act="open">${ic('arrow-up-right', 10)}${t('打开')}</button>` +
    (opts.book
      ? `<button class="bz-sb-ref-act" data-ref-act="open-book">${ic('book-open', 10)}${t('打开书')}</button>`
      : `<button class="bz-sb-ref-act" data-ref-act="insert">${ic('quote', 10)}${t('插入引用')}</button>`) +
    `<button class="bz-sb-ref-act${opts.pinned ? ' is-on' : ''}" data-ref-act="pin">${ic('pin', 10)}${
      opts.pinned ? t('已钉住') : t('钉住')
    }</button>` +
    `</div>`
  );
}

/** 擦边行：单行标题 + 来源 + 分数；展开后显示摘要与元信息 */
export function refRowHtml(
  name: string,
  pct: number,
  color: string,
  opts: { source?: string; meta?: string; snippet?: string } = {},
): string {
  return (
    `<div class="bz-sb-ref-row-head">` +
    `<span class="bz-sb-ref-row-dot" style="background:${color}"></span>` +
    `<span class="bz-sb-ref-card-path bz-sb-ref-row-title">${escapeHtml(name)}</span>` +
    `<span class="bz-sb-ref-row-src">${escapeHtml(opts.source || '')}</span>` +
    `<span class="bz-sb-ref-card-score">${pct}%</span>` +
    `</div>` +
    `<div class="bz-sb-ref-row-body"><p>${escapeHtml(opts.snippet || '')}</p>` +
    (opts.meta ? `<div class="bz-sb-ref-card-meta">${escapeHtml(opts.meta)}</div>` : '') +
    `</div>` +
    `<div class="bz-sb-ref-card-body"></div>`
  );
}

/** 底部状态（条数 / 来源数 / 降级说明） */
export function refFootHtml(count: number, sources: number, hint = ''): string {
  return (
    `<span class="bz-sb-ref-foot-live"><i></i>${t('跟随光标与文件变更')}</span>` +
    `<span>${t('{c} 条 · {s} 个来源', { c: count, s: sources })}</span>` +
    (hint ? `<span class="bz-sb-ref-foot-hint">${escapeHtml(hint)}</span>` : '')
  );
}

/** 列表占位态（检索中/空态/失败/降级脚注共用样式） */
export function refStateHtml(text: string): string {
  return `<div class="bz-sb-ref-empty">${escapeHtml(text)}</div>`;
}

// ==================== SecondBrainMeta 结构（type-only 引 vector-store 单源；type import 不进渲染包） ====================

import type { SecondBrainMeta } from './vector-store';
export type { SecondBrainMeta };

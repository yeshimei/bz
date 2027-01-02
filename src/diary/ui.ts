/**
 * 日记本（diary）域 UI · 「桌上那本」书页界面（ADR-0230）
 *
 * 一本书落在台灯下的桌面上：翻开就是最新那篇，往后翻是更旧的日子；功能全是桌上实物——
 * 书口抽册页索引 / 台历跳日 / 放大镜检索 / 铅笔写 / 贴纸册分类 / 保险库加密（加密分类册） /
 * 撕页删除 / 相纸显影灯箱 / 那年今天明信片 / 票根·信笺·藏书票。
 *
 * 分层（ADR-0106 / ADR-0230 决策 2）：
 * - **markup 纯层在 `./render`**（书桌 DOM 骨架 + seal/ticket/exlibris/para/entryBlocks/daystamp/photo），
 *   纯度现为约定；插件 ui.ts 消费同一份。
 * - **本文件只放行为**：分页测量与切页、StPageFlip 建书与翻页、文具五项动作、台历/贴纸册/检索/
 *   加密分类册/撕页/灯箱/便签菜单、域事件回刷、加密媒体按需解密。
 * - **数据层不动**（`data.ts`/`store.ts`/`encrypt.ts`/`config.ts`）：本域 content 只读聚合，
 *   写盘全走 `./store` 的守卫 + 串行队列。
 *
 * 与原型（`.scratch/diary-quill/`）的两处刻意不同（ADR-0230 决策 3 / 9）：
 * 1. **不带外链字体**（决策 3）：`font-family` 一律回归宿主，观感由「手写」转「印刷」。
 * 2. **没有「抹（抹掉全部本地涂改）」这件文具**（决策 9）：那是探索稿 localStorage 覆盖层专有的
 *    概念（added/deleted/tags/encrypted 四本账），单源里对应的是真文件，没有可抹的对象。
 *    同为原型的「拆信/取出」（旧称）在单源里走真保险箱；2026-11-06 起加密分类册直接摊明文，
 *    解锁仍走本域火漆密码框（主密码交给真保险箱校验）。
 *
 * **写日记走书内写作页**（ADR-0233，推翻 ADR-0230 决策 8）：点「写」在这本书上摊开一张素纸
 * （`.bz-diary-wsp`，见 `startWrite` 一族），落笔即进写层。旧写日记弹窗（`./ui/dialogs` 的
 * `openAddDialog`）与它那条链上的「选择类型」标签选择器都已无 UI 入口（ADR-0260：换贴纸改在书里的贴纸册盖）。
 *
 * 隔离口径：根元素即 `.bz-diary-scene`（全部样式挂它，见 `./styles.css` 头注）；根上只写
 * `position/inset/display/z-index` 这类**行为性内联值**，z-index 经 core 的 `allocZ()`（ADR-0067）。
 */
import { type App, type EventRef } from 'obsidian';
import { PageFlip } from './vendor/page-flip.browser.js';
import { guardIdleWrites } from './flip-idle-guard';
import { registerPanelEsc, unregisterPanelEsc } from '../core/esc-manager';
import { topifyZ } from '../core/dom';
import { uiSetupScreen } from '../core/ui/setup-screen';
import { notice } from '../core/notice';
import { getApp } from '../core/app';
import { vaultBasePathOf } from '../core/plugin-path';
import { readDiaryDraft, writeDiaryDraft, clearDiaryDraft } from './draft-store';
import { getSafeManager } from '../encrypt';
import { onDomainEvent } from '../core/domain-bus';
import { escapeHtml, stripMdExt } from '../core/utils';
import { openFlowDialog } from '../core/flow-dialog';
import { DIARY_DIRECTORY, inWallDirs, getTagEmoji, getSortedTagsForAddDialog } from './config';
import { maybeShowDiaryTutorial, openTutorialVideo, shouldShowFirstOpenTutorial } from './tutorial';
import {
  loadWallEntries,
  loadMoreWallEntries,
  fillWallEntries,
  wallHasMore,
  wallWindowSize,
  wallEntryOfDiary,
  invalidateWallCache,
  wallCacheFresh,
  onWallProgress,
  mediaSrc,
  extractMedia,
  extractSegments,
  stripMediaLinks,
  type WallEntry,
  type WallMedia,
} from './data';
import {
  splitVolumes,
  volumeOf,
  monthSpans,
  yearBands,
  firstVolumeClosedAt,
  type Volume,
} from './volume';
import {
  bookPanelHTML,
  daystampHTML,
  entryBlockHTMLs,
  inlineMd,
  mimeOfMediaName,
  splitTextBlocks,
  stripHashInto,
  tiltClassOf,
  cnNum,
  pad2,
  weekdayOf,
  writeDaystampHTML,
  type RenderCtx,
} from './render';
import { buildCalGridHtml, withinEntranceGuard } from './cal-grid';
import {
  addEntry,
  findDiaryEntry,
  removeDiaryEntries,
  updateDiaryTags,
  updateDiaryContent,
  isDiaryContentConflict,
  isUnparsedRefusal,
  isDiaryReadFailure,
  rekeyDiaryMapPath,
  dropDiaryMapPath,
} from './store';
import {
  isUnlocked,
  loadEncryptedEntries,
  encryptEntry,
  reclassifyEntry,
  deleteEncryptedEntry,
  ENCRYPT_TAG,
} from './encrypt';
import { copyDiaryLink, showConfirm, jumpToDiaryEntry } from './ui/entry-actions';
import { buildLocatorPredicateFor } from './ui/locator';
import { parseFlexibleDateTime } from './parser';
import { MEDIA_PICK_MAX_MB, PICK_MEDIA_ACCEPT, writePickedMedia } from './media-import';
/* 纯层只吐 data-lucide 占位（iconSpan），兑现统一在这里做一次：
   插件端走 setIcon（全 lucide 名）。 */
import { mountIcons, uiProgress, uiBtn } from '../core/ui';
import { needsFolderSetup, openFolderSettings, folderState } from '../core/folder-setup';
import { t } from '../i18n';

// ===== 常量 =====

/** 窄屏单页断点——**与 styles.css 的 `@media (max-width: 720px)` 必须一致**（两侧都改） */
const SINGLE_MAX_W = 720;
/** StPageFlip 翻页动画时长。用户拍板 2026-10-16「动画简单为主」：620 → 380 → 240，
 *  再配 `drawShadow: false`，转向就成了「快、平」的一下，不再有那道扫过纸面的深影 */
const FLIP_TIME_MS = 240;
/** 页尾能塞下一刀的最小剩余高度：比这更矮就不切，直接换页（切出来两行字没有意义） */
const PAGE_CUT_MIN_PX = 84;
/** 日戳不孤行：本页剩余空间装不下「日戳 + 一点点内容」就提前换页 */
const DAYSTAMP_KEEP_PX = 96;
/** 域事件/vault 变更后的整册回刷防抖 */
const REFRESH_DEBOUNCE_MS = 400;
/** 滚轮翻页节流。跟着翻页时长一起收（380+180 → 240+80）：节流窗该是「动画走完 + 一口气的余量」，
 *  否则滚轮连滚时每一下都卡在上一段的收尾上，读起来是顿的而不是连的 */
const WHEEL_LOCK_MS = 320;
/** 进度纸条的显示延时：读得快（预热缓存命中）就不摆这一下，免得闪一闪 */
const LOADING_SHOW_DELAY_MS = 120;
/**
 * 可缩媒体块（照片 / 视频）最多缩到多窄（占自然块宽的比例）。
 * 再窄就不缩了，宁可整块换到下一页——一枚邮票大小的照片还不如让它下页好好摊开。
 */
const MEDIA_FIT_MIN_RATIO = 0.6;
/** 触屏长按便签的时长；照片轻点判定同用这条线（按到开菜单就不该再开灯箱） */
const LONG_PRESS_MS = 500;
/** 触屏轻点允许的手指位移：超过就按滑动/拖拽算，不触发照片灯箱 */
const TOUCH_TAP_SLOP_PX = 12;
/** 轻点照片后压掉浏览器补发兼容 click 的窗口（iOS 最迟约 300ms 补发） */
const PHOTO_TAP_CLICK_GUARD_MS = 600;

// ===== 纯函数（可单测）=====

/** 灯箱条目：媒体文件 + 它属于哪一则 */
export interface PhotoRef {
  entry: WallEntry;
  media: WallMedia;
}

/**
 * 灯箱序列（纯函数，可单测）：按**条目顺序 × 段序**收集图片/视频，**同名媒体只登记一次**
 * （正文里同一张图引用两次不该在灯箱里数成两张）。
 * 加密条目的媒体也在其中（2026-11-06）：解锁后点开灯箱再按需解密那一条（不预先全解）。
 */
export function collectPhotoRefs(entries: WallEntry[]): PhotoRef[] {
  const out: PhotoRef[] = [];
  const seen = new Set<string>();
  for (const e of entries) {
    for (const seg of e.segments) {
      if (seg.kind !== 'media') continue;
      if (seg.media.kind === 'audio') continue;
      if (seen.has(seg.media.name)) continue;
      seen.add(seg.media.name);
      out.push({ entry: e, media: seg.media });
    }
  }
  return out;
}

/** 条目降序（日期、同日时）——续读往册尾追加旧条目后统一重排用，与数据层排序同口径 */
function cmpEntryDesc(a: WallEntry, b: WallEntry): number {
  const byDate = b.date.localeCompare(a.date);
  return byDate !== 0 ? byDate : b.time.localeCompare(a.time);
}

/** 分页结果：一页 = 一串块元素 */
export type Page = HTMLElement[];
/**
 * 重排的落点（ADR-0259）。`volume` 换卷，其余是**卷内**定位：
 * 页号 / 卷末 / 含某日·某月·某条的那一页；`keepRatio` 按上次页数比例保住阅读位置。
 */
export interface Land {
  /** 第几卷（1 起）；不给就留在当前卷 */
  volume?: number;
  /** 卷内页号（0 起） */
  page?: number;
  /** 落本卷最后一页（往前翻到上一卷时用，读起来是连续的） */
  toEnd?: boolean;
  /** 落含这一天的页（台历跳日） */
  date?: string;
  /** 落含这个月第一页的页（册页索引点月） */
  month?: string;
  /** 落含这一条的页（检索命中 / 刚落笔的那一篇） */
  eid?: string;
  /** 视口变化、回刷：按上次页数比例保住阅读位置 */
  keepRatio?: boolean;
}
/** 切页输入：块元素 + 已量好的占位高（`offsetHeight + 上下 margin`）+ 是否「不孤行」 */
export interface FlowItem {
  el: HTMLElement;
  h: number;
  keep?: boolean;
  /** 可缩块（照片 / 视频）：放不下时先让 `shrink` 等比缩到塞进剩余高度，别为差一点点就整块换页 */
  fit?: boolean;
}
/** 段落逐行续排的注入点：返回 `[上半, 下半, 下半高]`，放不下返回 null。测试可换成桩。 */
export type SplitFn = (el: HTMLElement, availPx: number) => [HTMLElement, HTMLElement, number] | null;
/** 可缩块的收缩口：就地缩到 `maxH` 以内并返回新的块高；缩不动（已到下限 / 模型有误差）返回 null。 */
export type ShrinkFn = (el: HTMLElement, maxH: number) => number | null;

/**
 * 块流 → 页（纯函数，可单测）。规则与原型一致，逐条对应：
 * 1. `keep` 块（日戳）= 新的一天 = 新的一张纸，且**对齐到跨页左位**（前一天纸的背面自然留白）；
 * 2. 空页上遇到「自己就超过一整页」的块：先按整页高度切一刀；
 * 3. 装不下时：3a 可缩块（`fit`，照片 / 视频）先等比缩到塞进剩余高度；3b 还装不下且页尾够高
 *    （≥ PAGE_CUT_MIN_PX）就在剩余空间里逐行切一刀，上半留页尾、下半顶格续下页；否则换页
 *    ——**换到空页后要重跑一次规则 2**，否则「一整段比一页还高、页尾又切不动」时整段压在页上，
 *    底部溢出被裁掉（真机症状：右页正文一直写到纸边、下面那截看不见，滚轮还翻不动）；
 * 4. `keep` 块还要求剩余高度容得下「它 + 一点内容」，否则提前换页（日戳不孤行）。
 *
 * 抽成纯函数是为了让这段最难的逻辑能脱开 DOM 单测（真实现里 `split` 走 Range 二分，
 * `shrink` 同理：真实现按块宽等比缩，桩里给个定值就能单独钉 3a 的分支）。
 *
 * 注：规则 4 目前**走不到**——规则 1 对 `keep` 块已经先换了页（`cur` 必为空），
 * 此处 `cur!.length` 恒假。移植期照原型逐行对齐（`.scratch/diary-quill/app.js` 同一形态），
 * 不擅自「修好」它：改了会动分页结果，而那要另起一次拍板。测试也不钉这条死分支，只钉可观察行为。
 */
export function paginateFlow(
  items: FlowItem[],
  availH: number,
  split: SplitFn,
  heightOf: (el: HTMLElement) => number,
  shrink?: ShrinkFn
): Page[] {
  const metas = items.map((it) => ({ el: it.el, h: it.h, keep: !!it.keep, fit: !!it.fit }));
  const pages: Page[] = [];
  let cur: Page | null = null;
  let used = 0;
  const newPage = () => {
    cur = [];
    pages.push(cur);
    used = 0;
  };
  newPage();

  /** 规则 2 的本体：空页上的超长块按整页高切一刀，下半插回流里（`it.h` 改成上半的真高）。 */
  const fitOnEmptyPage = (it: (typeof metas)[number], at: number): void => {
    if (it.h <= availH) return;
    const c2 = split(it.el, availH - 4);
    if (!c2) return;
    it.h = heightOf(c2[0]);
    metas.splice(at + 1, 0, { el: c2[1], h: c2[2], keep: false, fit: false });
  };

  for (let i = 0; i < metas.length; i++) {
    const it = metas[i];
    /* 1) 新的一天 = 新的一张纸 */
    if (it.keep && (cur!.length || pages.length > 1)) {
      if (pages.length % 2 === 1) pages.push([]); // 补一页空白背面，让日戳落在左页
      newPage();
      used = 0;
    }
    /* 2) 空页上遇到超长块：先按整页高度切一刀 */
    if (!cur!.length) fitOnEmptyPage(it, i);
    /* 3) 装不下 */
    if (used + it.h > availH && cur!.length) {
      const remain = availH - used;
      /* 3a) 可缩块（照片 / 视频）：先等比缩到塞进剩余高度。
         差几十像素就整块换页，会在页尾留一大片白（真机症状：左页下半页全空、照片独自在右页）。
         缩不动（已到下限）或缩了仍塞不下就照旧往下走，交给 3b。 */
      if (it.fit && shrink) {
        const nh = shrink(it.el, remain);
        if (nh !== null && nh <= remain) it.h = nh;
      }
      /* 3b) 还装不下：页尾够高就逐行续排，否则换页 */
      if (used + it.h > availH) {
        if (remain >= PAGE_CUT_MIN_PX) {
          const cut = split(it.el, remain - 4);
          if (cut) {
            cur!.push(cut[0]);
            metas.splice(i + 1, 0, { el: cut[1], h: cut[2], keep: false, fit: false });
            used = availH;
            continue;
          }
        }
        newPage();
        /* 换到空页之后补跑规则 2：一整段比一页还高、页尾又够不着切点时，上面那条 3b 只换了页，
           整段就那么压在新页上、底部被裁掉。空页上该按整页高再切一刀。 */
        fitOnEmptyPage(it, i);
      }
    }
    /* 4) 日戳不孤行 */
    if (it.keep && used + it.h + DAYSTAMP_KEEP_PX > availH && cur!.length) newPage();
    cur!.push(it.el);
    used += it.h;
  }
  return pages;
}

/**
 * 某页的日戳日期（跳日 / 搜索定位用；无日戳返回 null）。
 * 册页索引不再走「扫页算月份」（ADR-0259：页只剩一卷的了）——
 * 那份口径搬到 `volume.monthSpans`，按全量数据算。
 */
export function pageDateOf(page: Page): string | null {
  const el = page.find((n) => n.classList.contains('bz-diary-b-daystamp'));
  return el?.getAttribute('data-date') || null;
}

// ===== 小工具 =====

/** HTML 串 → 元素（render 层出串，行为层要 DOM 才量得动） */
function elOf(html: string): HTMLElement {
  const tmpl = document.createElement('template');
  tmpl.innerHTML = html;
  return tmpl.content.firstElementChild as HTMLElement;
}

/** `#标签` 收集（换贴纸后要就地重画类型签；口径与 render.entryBlockHTMLs 内部那份一致） */
function hashesOf(e: WallEntry): string[] {
  const out: string[] = [];
  if (e.kind !== 'diary' && e.kind !== 'letter') return out;
  for (const seg of e.segments) {
    if (seg.kind !== 'text') continue;
    for (const b of splitTextBlocks(seg.text)) {
      if (b.t === 'para' || b.t === 'quote') stripHashInto(b.text, out);
    }
  }
  return out;
}

/** 条目 → 誊录用纯文本 */
export function plainTextOf(e: WallEntry): string {
  const x = e.extra || {};
  if (e.kind === 'movie') return t('《{title}》观影于 {date}\n{review}', { title: x.title || '', date: e.date, review: x.review || '' });
  if (e.kind === 'book') return `《${x.title || ''}》${x.author || ''}\n${x.review || ''}`;
  if (e.kind === 'letter') return `${e.filename ? e.filename.split('/').pop()?.replace(/\.md$/, '') + '\n' : ''}${e.content || ''}`;
  return e.content || '';
}

/**
 * 归一化一个「簇」（基字符 + 紧跟的组合记号）：NFKC 折全角/合成 NFD、`\p{P}\p{S}` 去标点与
 * 符号、`\s` 去空白，再小写。单独抽出来是为了让命中判定（`searchNorm`）与荧光笔定位
 * （`searchNormMap`）走同一段口径，绝不会出现「判命中却划不上」。
 */
function normCluster(s: string): string {
  return s.normalize('NFKC').toLowerCase().replace(/[\s\p{P}\p{S}]/gu, '');
}

/**
 * 文本 → 归一化串 + 每个归一化字符对应的原文区间 `[start, end)`。
 *
 * 按「簇」遍历而非单个 code unit：组合记号（`\p{M}`，如 `cafe\u0301` 的重音）并进前一个基字符
 * 一起 NFKC，才能与 `café` 的归一化结果相同；代理对（emoji）是一个码点，被 `\p{S}` 整簇丢掉。
 * 一个簇 NFKC 后可能变多个字符（㍿→株式会社）——它们都映射到同一原文区间，高亮时整簇标出。
 * start/end 是 UTF-16 下标，可直接切原文。
 */
export function searchNormMap(text: string): { norm: string; starts: number[]; ends: number[] } {
  const starts: number[] = [];
  const ends: number[] = [];
  let off = 0;
  let cluster = '';
  let cStart = 0;
  let cEnd = 0;
  /* 用数组累积归一化串，避免循环里反复拼接 */
  const normOut: string[] = [];
  const pushCluster = (): void => {
    if (!cluster) return;
    const piece = normCluster(cluster);
    for (const ch of piece) {
      normOut.push(ch);
      starts.push(cStart);
      ends.push(cEnd);
    }
    cluster = '';
  };
  for (const cp of text || '') {
    const start = off;
    const end = off + cp.length; // 码点的原文半开区间（代理对 cp.length=2）
    off = end;
    if (/\p{M}/u.test(cp) && cluster) {
      cluster += cp; // 组合记号并入前一个簇， NFKC 时合成
      cEnd = end;
    } else {
      pushCluster();
      cluster = cp;
      cStart = start;
      cEnd = end;
    }
  }
  pushCluster();
  return { norm: normOut.join(''), starts, ends };
}

/** 检索归一化（放大镜放宽口径）：全角半角 / 大小写 / 标点空白 / NFD 组合都抹平 */
export function searchNorm(s: string): string {
  return searchNormMap(s).norm;
}

/** 归一化后 kw 是否为 text 的子串（空词不算命中） */
export function searchHit(text: string, kw: string): boolean {
  const n = searchNorm(kw);
  return !!n && searchNorm(text).includes(n);
}

/** 绝对定位浮层的工作区坐标 → 视口坐标（`.bz-diary-scene` 是 position:fixed，故直接用 clientX/Y） */
interface MenuPos {
  x: number;
  y: number;
}

/** 剪贴板（带 execCommand 兜底：非安全上下文里 navigator.clipboard 不存在） */
function writeClipboard(text: string, okMsg: string, failMsg: string): void {
  const fallback = () => {
    const ta = document.createElement('textarea');
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand('copy');
      notice(okMsg, 'success');
    } catch {
      notice(failMsg, 'error');
    }
    ta.remove();
  };
  if (navigator.clipboard && navigator.clipboard.writeText) {
    void navigator.clipboard.writeText(text).then(() => notice(okMsg, 'success'), fallback);
  } else fallback();
}

/**
 * 回忆墙视图状态（增强 #11）——**已随 ADR-0230 退役**：书页界面没有筛选 chips / 章节栏 / 滚动位置，
 * 跳原文回首时只需重新摊开在同一篇上（`cursor` 由 `keepRatio` 保比例即可）。
 * 类型保留是为了不惊动外部引用面的编译；新代码不要用它。
 * @deprecated 书页界面（ADR-0230）不再需要跨视图恢复筛选与滚动。
 */
export interface WallViewState {
  selTag: string | null;
  selSubTag: string | null;
  selDateFilter: { year: string; month?: string } | null;
  searchKeyword: string;
  lockedVisible: boolean;
  scrollTop: { desk: number; mob: number };
}

// ===== 控制器 =====

/**
 * 日记本 AppController（对齐 password-vault AppController 模式）：
 * 单例 `getInstance()` / `show()` / `hide()` / `cleanup()`。
 * 根容器 `.bz-diary-scene`（position:fixed;inset:0;display:none）挂 body，z-index 走 `topifyZ`。
 */
export class DiaryAppController {
  static instance: DiaryAppController | null = null;

  static getInstance(): DiaryAppController {
    if (!DiaryAppController.instance) DiaryAppController.instance = new DiaryAppController();
    return DiaryAppController.instance;
  }

  // ---------- DOM ----------
  root: HTMLDivElement | null = null;
  private bookEl!: HTMLElement;
  private blockEl!: HTMLElement;
  private flipHost!: HTMLElement;
  private edgeEl!: HTMLElement;
  private toolsEl!: HTMLElement;
  private filterTabEl!: HTMLElement;
  /* 明信片（那年今日）与引导便签已整件退役：开册就往桌上摆的非请求物件，
     与「只要日记本本身」冲突（postcardEl / hintEl 随之摘除） */
  private menuEl!: HTMLElement;
  private sheetEl!: HTMLElement;
  private sheetTitleEl!: HTMLElement;
  private sheetBodyEl!: HTMLElement;
  private slipEl!: HTMLElement;
  private slipTitleEl!: HTMLElement;
  private slipBodyEl!: HTMLElement;
  private slipRowEl!: HTMLElement;
  private albumEl!: HTMLElement;
  private albumSubEl!: HTMLElement;
  private albumGridEl!: HTMLElement;
  /** 贴纸册当前在给谁换贴纸（null = 按类翻模式） */
  private albumTarget: WallEntry | null = null;
  /** 「盖上去」在写盘（防连点；写层队列幂等，这里只是别让人以为没反应） */
  private albumBusy = false;
  /** 「全部解密」在批处理（防连点：已还原的 noteId 再还原会抛错，重复点会报「N 篇没解开」） */
  private decryptAllBusy = false;
  /** 批量解密进行中：`diary:entry-decrypted` 由本函数末尾统一整读重排，别再各发一次防抖回刷 */
  private batchDecrypting = false;
  /** 正在进加密册：解锁事件那一轮让位给 `enterEncryptedAlbum`，避免按旧 filterTag 先排一遍 */
  private enteringEncryptAlbum = false;
  private calEl!: HTMLElement;
  private calYmEl!: HTMLElement;
  private calGridEl!: HTMLElement;
  private calTimeRowEl!: HTMLElement;
  private calInputEl!: HTMLInputElement;
  private calErrEl!: HTMLElement;
  private calOkEl!: HTMLElement;
  private lightboxEl!: HTMLElement;
  private lbPhotoEl!: HTMLElement;
  private lbMediaEl!: HTMLElement;
  private toastEl!: HTMLElement;
  private fallbackEl!: HTMLElement;
  /** 开册进度（纸条 + 进度条 + 读数）：读盘期间摆在桌上，成册即收 */
  private loadingEl!: HTMLElement;
  private loadingTitleEl!: HTMLElement;
  private loadingBarEl!: HTMLElement;
  private loadingCountEl!: HTMLElement;
  /** 写作内页（ADR-0233）：一张素纸盖在书页上，正文写在这一页里 */
  private wspEl!: HTMLElement;
  private wspDayEl!: HTMLElement;
  private wspAreaEl!: HTMLTextAreaElement;
  private wspToolsEl!: HTMLElement;
  /** 右上角常驻的「收起」钮（整屏场景唯一可见出口） */
  private closeEl!: HTMLElement;
  /** 火漆密码框（域内自绘，主密码交给真保险箱校验） */
  private passEl!: HTMLElement;
  private passInputEl!: HTMLInputElement;
  private passErrEl!: HTMLElement;
  /** 密码框在途的结算器（同一时刻至多一个） */
  private passSettle: ((ok: boolean) => void) | null = null;

  // ---------- 状态 ----------
  /** 当前册子里的条目（只读聚合结果；加密条目在解锁时才并入） */
  entries: WallEntry[] = [];
  /**
   * 后面还有没读进来的旧条目（ADR-0259：开册只读到第 1 卷收卷，其余后台续读）。
   * 它只影响索引 / 检索 / 台历的覆盖面，不再有「翻到册尾就变厚」这回事。
   */
  private hasMore = false;
  /** 后台读盘在途（同一轮只跑一条） */
  private filling = false;
  /** 分卷结果与当前卷第几卷（ADR-0259）：`pages` 只装当前这一卷的页 */
  private volumes: Volume[] = [];
  private volIndex = 0;
  /** 分卷指纹（条目数 + 首末日期 + 容量）：条目只在尾部增长时前面的卷界不变，可复用上次结果 */
  private _volKey = '';
  private byEid = new Map<string, WallEntry>();
  private pages: Page[] = [];
  private cursor = 0;
  private single = false;
  /** 窄屏档的日卷：一天一卷，`daySections[dayIdx]` 是唯一显出来的那一卷。
   *  窄屏 **this.pages 也是一天一页**（见 groupByDay），所以页号 === 天号，
   *  书口索引 / 台历跳日 / 检索定位那几条按页号算的路不用另写一套。 */
  private daySections: HTMLElement[] = [];
  private dayIdx = 0;
  private filterTag: string | null = null;
  /**
   * 检索词（放大镜）：非空即把命中条目单独排成一本「搜索册」，形制与分类册同源。
   * 在**全量数据**上匹配（ADR-0259）——目录/检索都翻全书，不受一册一卷的可视范围限制。
   * 与 `filterTag` 互斥：进搜索册即退分类册（含加密册），反之亦然。
   */
  private searchKw: string | null = null;
  private photoRefs: PhotoRef[] = [];
  private photoIndex = new Map<string, number>();
  private lbIdx = 0;
  /** 触屏轻点照片的候选起点（touchstart 记、touchend 判） */
  private photoTap: { x: number; y: number; lb: number; at: number } | null = null;
  /** 上一次触屏轻点开灯箱的时刻：压掉浏览器随后补发的兼容 click */
  private lastPhotoTapAt = 0;
  private flip: PageFlip | null = null;
  private menuEid: string | null = null;
  private bookRect: DOMRect | null = null;
  private epoch = 0;
  private toastTimer: ReturnType<typeof setTimeout> | null = null;
  private modifyTimer: ReturnType<typeof setTimeout> | null = null;
  private wheelLock = 0;
  private toolsRaf = 0;
  private toolsShown = false;
  private lastSingle = false;
  /** 上一次重排时量的书盒（宽/高）——视口变化的判据，见 onResize */
  private lastBookW = 0;
  private lastBookH = 0;
  /** 写作内页摊着时被让路的那次视口变化（软键盘），纸收走再补排 */
  private resizePending = false;
  private resizeTimer: ReturnType<typeof setTimeout> | null = null;
  private encMediaCache = new Map<string, Promise<string | null>>();
  private lastSpreadCount = 0;
  /**
   * 「下一次重排落回册首（最新那一篇）」的待办旗。
   *
   * 完工（落笔）后那一次回刷是**防抖**来的：等它跑起来时，`cursor` 可能已被别处写脏
   * （库的翻页动画在重排前那一刻收尾、旧实例的 `flip` 回调迟到），于是 `keepRatio` 按比例
   * 把书停在半路——用户看到的是「回了最新那页，可我刚写的内容不在」。
   * 写完一篇就该落第 0 页，这条意图不该靠一个可被第三方改写的游标去推断，故显式记一笔。
   */
  private pendingHome = false;
  private cal = { year: 2026, month: 1 };
  /** 台历打开时刻（ms）：入场动画期内的「点弹层外」当误触，不关面板（反馈：尺寸跳动导致误触正文） */
  private calOpenedAt = 0;
  /** 台历当前模式：跳日（文具「跳」）或写作内页的改日子·时辰 */
  private calMode: 'jump' | 'write' = 'jump';
  /** 写作模式下台历里选中的那天（未选回落草稿当前那天） */
  private calDate: string | null = null;
  /**
   * 写作内页的草稿（ADR-0233）：点「写」时立，落笔/揉掉即销。
   * 只存日子、时辰与已选贴纸——正文以 textarea 的 value 为准（不进状态，免得两份真相）。
   * `edit` 有值 = 「改字」态（用户 2026-11-06）：这一页摊的是旧字，落盘原地替换那一条；
   * 日子与时辰锁死（改时辰等于搬家：entry 换文件名 / day 换块头甚至换文件，不在本条范围）。
   */
  private draft: {
    date: string;
    time: string;
    tags: string[];
    edit?: {
      filePath: string;
      lineNumber: number;
      /** 进编辑时册子上那份正文：落盘前重读比对，别处改过就拦下来问 */
      expectContent: string;
      /** 进编辑时的贴纸：落盘时据此判要不要先写标签 */
      originalTags: string[];
      /** 整篇无头行的原生日记：贴纸不可改（写层拒改它），只换正文 */
      whole: boolean;
    };
  } | null = null;
  /** 落笔进行中（防连点：写盘慢时双击「落笔」会在同刻落两篇） */
  private saving = false;
  /** 草稿落盘防抖：输入停 800ms 同步写一次 localStorage（强杀进程不等异步写盘） */
  private draftSaveTimer: ReturnType<typeof setTimeout> | null = null;
  /** 最早那笔「还没落盘的字」的时刻：连续敲字超过 4 秒强制落一次（maxWait） */
  private draftDirtySince = 0;
  /** visibilitychange 兜底是否已挂（移动端切后台定时器被挂起，等不到防抖） */
  private draftVisibilityBound = false;
  /** 开册进度条的 `uiProgress` 句柄（首次开册建一次就复用，不随层出入栈——基元没有状态） */
  private loadBar: { el: HTMLElement; setValue: (n: number) => void } | null = null;
  /** 进度条的显示延时器：读得快（缓存命中）就不闪这一下 */
  private loadShowTimer: ReturnType<typeof setTimeout> | null = null;
  /** 本次开册的读盘 + 成册任务（`bz-diary-write`：等它落地再摆写作内页） */
  private loadTask: Promise<void> | null = null;
  /** 本轮开册的身份牌：连点命令时旧那一轮在落地前对不上牌，自行让位（不重排第二遍） */
  private loadToken: object | null = null;
  /**
   * 书页是否就是「当前数据排出来的那一册」（`relayout` 落地即置真）。
   * 配合 `bookStillValid()` 构成 `show()` 的快路：重开册子不重读、不重排
   * （用户点名：「再次打开日记本，写的内容不会消失，也不会再重新渲染页面」）。
   */
  private bookFresh = false;
  /** 上次排版时的保险箱锁态：锁态一变，加密条目要重并 ⇒ 快路作废 */
  private layoutUnlocked = false;

  // ---------- 生命周期标记 ----------
  private _initialized = false;
  private _shownOnce = false;
  private _hideMotion = false;
  private _allowCacheNext = false;
  private _loadError: string | null = null;
  /** 本次 show 是「第一次打开日记本」——读盘完、确认册子非空才弹教程；show 开头即取走，
   *  本次没弹成（空册/读坏/中途被关）就作废，绝不跨次补弹 */
  private firstOpenTutorial = false;
  private _subs: (() => void)[] = [];
  private _vaultRefs: EventRef[] = [];

  // ============================================================
  //  DOM 构建
  // ============================================================

  /** 幂等建 DOM + 绑事件（show/init 均经此） */
  ensureElements(): void {
    if (this._initialized) return;
    this._initialized = true;

    const root = document.createElement('div');
    root.className = 'bz-diary-scene';
    // root 上只落行为性内联值：几何 + 层级 + 显示与否（视觉样式全在 styles.css）
    root.style.cssText = 'position:fixed;inset:0;display:none;';
    root.innerHTML = bookPanelHTML();
    document.body.appendChild(root);
    this.root = root;
    mountIcons(root); // 兑现「收起」钮与火漆印上的 lucide 占位（缺这步图标是空白）
    this.applyBookZoom(); // 首屏就把书缩放进遮罩（窗口比书窄时）

    const q = <T extends HTMLElement = HTMLElement>(sel: string) => root.querySelector<T>(sel)!;
    this.bookEl = q('.bz-diary-book');
    this.blockEl = q('.bz-diary-bk-block');
    this.flipHost = q('.bz-diary-flipbook');
    this.edgeEl = q('.bz-diary-bk-edge');
    this.toolsEl = q('.bz-diary-tools');
    this.filterTabEl = q('.bz-diary-filter-tab');
    this.menuEl = q('.bz-diary-menu');
    this.sheetEl = q('.bz-diary-sheet');
    this.sheetTitleEl = q('.bz-diary-sh-title');
    this.sheetBodyEl = q('.bz-diary-sheet-body');
    this.slipEl = q('.bz-diary-slip');
    this.slipTitleEl = q('.bz-diary-slip-title');
    this.slipBodyEl = q('.bz-diary-slip-body');
    this.slipRowEl = q('.bz-diary-slip-row');
    this.albumEl = q('.bz-diary-album-pop');
    this.albumSubEl = q('.bz-diary-ap-sub');
    this.albumGridEl = q('.bz-diary-ap-grid');
    this.calEl = q('.bz-diary-cal-pop');
    this.calYmEl = q('.bz-diary-cal-ym');
    this.calGridEl = q('.bz-diary-cal-grid');
    this.calTimeRowEl = q('.bz-diary-cal-time-row');
    this.calInputEl = q<HTMLInputElement>('.bz-diary-ct-input');
    this.calErrEl = q('.bz-diary-ct-err');
    this.calOkEl = q('.bz-diary-cal-ok');
    this.lightboxEl = q('.bz-diary-lightbox');
    this.lbPhotoEl = q('.bz-diary-lb-photo');
    this.lbMediaEl = q('.bz-diary-lb-media');
    this.toastEl = q('.bz-diary-toast');
    this.fallbackEl = q('.bz-diary-fallback');
    this.closeEl = q('.bz-diary-close');
    this.passEl = q('.bz-diary-pass');
    this.passInputEl = q<HTMLInputElement>('.bz-diary-pass-input');
    this.passErrEl = q('.bz-diary-pass-err');
    this.loadingEl = q('.bz-diary-loading');
    this.loadingTitleEl = q('.bz-diary-ld-title');
    this.loadingBarEl = q('.bz-diary-ld-bar');
    this.loadingCountEl = q('.bz-diary-ld-count');
    this.wspEl = q('.bz-diary-wsp');
    this.wspDayEl = q('.bz-diary-wsp-day');
    this.wspAreaEl = q<HTMLTextAreaElement>('.bz-diary-wsp-area');
    this.wspToolsEl = q('.bz-diary-wsp-tools');

    this.bindChrome();
    this.bindMenu();
    this.bindBlockEvents();
    this.bindLightbox();
    this.bindAlbum();
    this.bindCal();
    this.bindSlip();
    this.bindPass();
    this.bindTools();
    this.bindWrite();

    registerPanelEsc('diary', () => !!this.root && this.root.style.display === 'flex', () => this.escapeStack());

    // 评审便利：`window.__bzDiaryReplay()` 重放首屏（与旧墙同款钩子，插件内无害）
    (window as unknown as Record<string, unknown>).__bzDiaryReplay = () => this.show();
  }

  /** 渲染上下文：纯层要的两条回调——媒体地址 + 灯箱序号 */
  private ctx(): RenderCtx {
    const app = this.app();
    return {
      mediaSrc: (name: string) => this.mediaUrlOf(app, name),
      lbIndexOf: (name: string) => this.photoIndex.get(name) ?? -1,
    };
  }

  /** 媒体地址：data.ts 的解析（vault 相对/全局回退），解析不到返回空串（渲染层走占位） */
  private mediaUrlOf(app: App, name: string): string {
    return mediaSrc(app, name);
  }

  /**
   * 页宽——离屏测量盒与 StPageFlip 建书**共用这一个值**。
   *
   * **单一真理源 = CSS 排出来的书宽**：跨页档书宽 = `--bz-diary-pg-w × 2`，单页档被覆盖成 `--bz-diary-pg-w`，
   * 所以这里只按模式做一次除法，不再在 JS 里另存一份口径。
   * 原先单页档写死 `min(innerWidth * 0.92, 480)`：与 `.bz-diary-flipbook` 宿主宽度一旦不等
   * （移动端 CSS 曾改成 `100vw`），StPageFlip 那个按**宿主宽度**折算的 aspect 盒就算错——
   * 纸面被整体下推、正文按错宽度分页、滚轮/方向键翻页全废（见 styles.css 移动端段的注）。
   */
  private pageWidth(): number {
    const bw = this.bookEl?.clientWidth || 0;
    if (bw > 0) return this.single ? bw : bw / 2;
    // 建 DOM 之前、或环境量不出几何（jsdom）：退回域根上的变量，CSS 仍是源
    const w = parseFloat(this.cssVar('--bz-diary-pg-w'));
    return Number.isFinite(w) && w > 0 ? w : 520;
  }

  /** 读域根上的 CSS 变量（宽度/内边距/书高的唯一来源） */
  private cssVar(name: string): string {
    if (!this.root) return '';
    return getComputedStyle(this.root).getPropertyValue(name);
  }

  /** 块高 = offsetHeight + 上下 margin（原型那张家手写 GAP 表已被这一步取代） */
  private blockHeightOf(el: HTMLElement): number {
    const cs = getComputedStyle(el);
    return el.offsetHeight + (parseFloat(cs.marginTop) || 0) + (parseFloat(cs.marginBottom) || 0);
  }

  /**
   * 可缩媒体块（照片 / 视频）等比缩到 `maxH` 以内，返回新的块高；缩不动返回 null。
   *
   * 为什么缩**块宽**而不是高度：相框是 img 自己的 padding、媒体盒是 `aspect-ratio: 4/3`，
   * 宽度一缩两者按比例同步收，照片不会被压扁也不会有信封边（改高度只会把框拉成横条）。
   * 缩幅按「内容高 ∝ 块宽」一次算到位——那圈白框与 margin 是常数项，所以算完**再用真的量一遍**
   * 确认；量出来还超就撤回这次缩，交给换页（宁可留白也不要「缩过却仍换页」的怪尺寸）。
   *
   * 内联的是**几何值**（由页面剩余高度反推的块宽），与 `renderEdgeMarks` 的 top/height 同类：
   * 行为性内联值，不是视觉样式——颜色、框体、落影仍全在 `styles.css`。
   */
  private fitMedia(el: HTMLElement, maxH: number): number | null {
    const cs = getComputedStyle(el);
    const marg = (parseFloat(cs.marginTop) || 0) + (parseFloat(cs.marginBottom) || 0);
    const h0 = this.blockHeightOf(el);
    const w0 = el.offsetWidth;
    const body = h0 - marg;
    const room = maxH - marg;
    if (!w0 || body <= 0 || room <= 0) return null;
    const ratio = Math.min(1, room / body);
    const w = Math.floor(w0 * ratio);
    if (w < Math.ceil(w0 * MEDIA_FIT_MIN_RATIO)) return null; // 到下限了：宁可不缩，整块下页
    const prev = el.style.getPropertyValue('--bz-diary-ph-w');
    el.style.setProperty('--bz-diary-ph-w', w + 'px');
    const h = this.blockHeightOf(el);
    if (h > maxH) {
      if (prev) el.style.setProperty('--bz-diary-ph-w', prev);
      else el.style.removeProperty('--bz-diary-ph-w');
      return null;
    }
    return h;
  }

  // ============================================================
  //  排版：块流 → 测量 → 切页 → 建书
  // ============================================================

  /**
   * 这一册里能看到的条目。
   * - 全本 / 普通分类：加密条目一律不出现（解锁也不出现，2026-11-06 用户拍板「加密后从正文消失」）；
   * - 加密分类：只出现加密条目（「加密书签」= 这一本加密册）。
   */
  private visibleEntries(): WallEntry[] {
    if (this.filterTag === ENCRYPT_TAG) return this.entries.filter((e) => !!e.encrypted);
    const list = this.entries.filter((e) => !e.encrypted);
    /* 搜索册：搜的是正文/标题的纯文本（与「誊录」「索引」同源），命中词放宽口径 */
    if (this.searchKw) return list.filter((e) => searchHit(plainTextOf(e), this.searchKw || ''));
    if (!this.filterTag) return list;
    const tag = this.filterTag;
    return list.filter((e) => e.tags.includes(tag));
  }

  /**
   * 分卷（ADR-0259）：卷界落在月界，从最新往前整月累加，凑够容量收卷。
   * 指纹没变就复用上次结果——条目只在**尾部**增长时原有的卷界不变，
   * 后台读盘落地后调索引/检索不必重算，也不会顺手把书重排一遍。
   */
  private planVolumes(): Volume[] {
    const list = this.visibleEntries();
    /* 指纹要带筛选态：全本、分类册、搜索册、加密册可能条数/首末日期相同，卷界却不能混用 */
    const key = `${this.filterTag || ''}|${this.searchKw || ''}|${list.length}|${list[0]?.date || ''}|${list[list.length - 1]?.date || ''}|${wallWindowSize()}`;
    if (key !== this._volKey) {
      this.volumes = splitVolumes(
        list.map((e) => e.date),
        wallWindowSize()
      );
      this._volKey = key;
      if (this.volIndex > this.volumes.length - 1) this.volIndex = Math.max(0, this.volumes.length - 1);
    }
    return this.volumes;
  }

  /**
   * 重排**当前这一卷**（ADR-0259）。落点由 `land` 给：
   * - `volume`：换到第几卷（1 起）；不给就留在当前卷；
   * - `page` 卷内页号 / `toEnd` 本卷最后一页 / `date`·`month`·`eid` 落到含它的那一页；
   * - `keepRatio`（视口变化、回刷）：按上次页数比例保住阅读位置，跟手不跳回最新。
   *
   * 一条都不给 = 落本卷第 0 页（最新那一篇）。
   */
  private relayout(land: Land = {}): number {
    const root = this.root;
    /* 收起态不排（2026-12-24 QQ 群反馈）：书盒此刻是 0×0，翻页库按 `left = 0/2 − 页宽` /
       `top = 0/2 − 页高/2` 把整页挪到书外；末尾还会把 bookFresh 置真，喂给下一次 show 的快路。
       跟 onResize 那条守卫同源，这里再兜最后一道——异步回刷可能在 await 回来时册子已经收起。 */
    if (!root || root.style.display !== 'flex') return 0;
    const t0 = typeof performance !== 'undefined' ? performance.now() : 0;
    this.epoch++;

    // 现场清理：在飞的翻页回调/灯箱/检索命中，引用的旧块马上全部销毁
    this.closeLightbox();
    this.closeSheet();
    this.pauseAllAudio();
    this.clearMarks();

    // 清空书芯但保住 StPageFlip 容器（库实例随后 destroy/重建；库的 destroy 会摘掉容器）
    const fbHost = this.flipHost;
    this.blockEl.innerHTML = '';
    if (fbHost) this.blockEl.appendChild(fbHost);

    const single = typeof window !== 'undefined' && window.innerWidth <= SINGLE_MAX_W;
    this.single = single;
    root.classList.toggle('bz-diary-single', single);

    const list = this.visibleEntries();
    this.byEid = new Map(list.map((e) => [e.id || '', e]));
    this.photoRefs = collectPhotoRefs(list);
    this.photoIndex = new Map(this.photoRefs.map((p, i) => [p.media.name, i]));

    /* 写完一篇的回刷：无论落点参数给了什么、`cursor` 现在是多少，都落第 1 卷第 0 页 */
    if (this.pendingHome) {
      this.pendingHome = false;
      land = { volume: 1, page: 0 };
    }

    /* 这一册只装一卷：块流、测量、切页全只跑这一段（ADR-0259 的全部收益来源于此） */
    this.planVolumes();
    const vol = Math.max(0, Math.min(this.volumes.length - 1, (land.volume ?? this.volIndex + 1) - 1));
    const range = this.volumes[vol] || { start: 0, end: list.length };
    const slice = list.slice(range.start, range.end);

    // 离屏测量盒：宽度/内边距全读 CSS（.bz-diary-probe），不在 JS 里重复一份
    const probe = document.createElement('div');
    probe.className = 'bz-diary-probe';
    root.appendChild(probe);
    const padT = parseFloat(getComputedStyle(probe).paddingTop) || 88;
    const padB = parseFloat(getComputedStyle(probe).paddingBottom) || 66;
    const bookH = this.bookEl.clientHeight || parseFloat(this.cssVar('--bz-diary-pg-h')) || 700;
    const availH = bookH - padT - padB;

    // 1) 块流：日戳 + 条目块（票根/藏书票的归位由 render 层决定）
    const ctx = this.ctx();
    const flow: FlowItem[] = [];
    let lastDate: string | null = null;
    const dayCount = new Map<string, number>();
    for (const e of slice) dayCount.set(e.date, (dayCount.get(e.date) || 0) + 1);
    for (const e of slice) {
      if (e.date !== lastDate) {
        lastDate = e.date;
        flow.push({ el: elOf(daystampHTML(e.date, dayCount.get(e.date) || 1)), h: 0, keep: true });
      }
      this.pushEntryBlocks(flow, e, ctx);
    }

    /* 空册（已配置文件夹、一篇都没有）：往块流里塞一篇「默认日记」——它会排在第 0 页，
       也就是摊开书时左边那页。文字的形制跟真日记一致（日戳 + 正文 + 一句引导），
       不像浮在书上的卡片那样打断"这是本书"的感觉。 */
    if (!list.length && !this._loadError) {
      flow.push({ el: this.emptyEntryBlock(), h: 0, keep: true });
    }

    if (single) {
      /* 窄屏不切页（用户拍板 2026-10-16「一次展示一天的日记」）：一天一卷，块原样留着 ——
         不量高度、不切段、不拆页。反正窄屏不走 StPageFlip，一天的内容整体放进那一卷，
         放得下就放着、放不下就由卷自己滚（样式里 `.bz-diary-page-inner` 是可滚的）。
         顺带省掉整整一轮逐块 reflow：这一步是分页里最大的单笔开销，
         而且它读出来的高度在窄屏根本没人用。 */
      this.pages = this.groupByDay(flow);
    } else {
      // 2) 一次 reflow 全量测量（读完 offsetHeight 再读 margin，不会再触发一次布局）
      for (const f of flow) probe.appendChild(f.el);
      void probe.offsetHeight;
      for (const f of flow) f.h = this.blockHeightOf(f.el);

      // 3) 切页
      this.pages = paginateFlow(
        flow,
        availH,
        (el, avail) => this.splitParagraph(el, avail, probe),
        (el) => this.blockHeightOf(el),
        (el, maxH) => this.fitMedia(el, maxH)
      );
    }
    probe.innerHTML = '';
    probe.remove();

    this.renderEdgeMarks();

    // 4) 落点：命名落点 > 页号 > 卷末 > 按比例 > 第 0 页
    const last = Math.max(0, this.pages.length - 1);
    let target = 0;
    const named = this.pageOfNamed(land);
    if (named >= 0) target = named;
    else if (land.page !== undefined) target = land.page;
    else if (land.toEnd) target = last;
    else if (land.keepRatio && this.lastSpreadCount > 1) {
      target = Math.round((this.cursor / (this.lastSpreadCount - 1)) * last);
    }
    this.volIndex = vol;
    this.lastSpreadCount = this.pages.length;
    this.buildBook(Math.max(0, Math.min(last, target)));
    /* 搜索册：整本每一页的命中词都划荧光笔（不随翻页/换卷丢失——每次重排都重新打） */
    this.markAllHits();
    this.refreshBookRect();
    /* 记账：这一册就是按**这个**书盒排出来的（onResize 拿它判「要不要重排」，
       跟写作内页让路/补排那条路都能对上，见 onResize 的注） */
    this.lastBookW = this.bookEl?.clientWidth || 0;
    this.lastBookH = this.bookEl?.clientHeight || 0;
    /* 这一册现在与「已加载数据 + 当前锁态 + 当前筛选」严格对应 ⇒ 重开册子可以走快路 */
    this.bookFresh = true;
    this.layoutUnlocked = isUnlocked();
    return (typeof performance !== 'undefined' ? performance.now() : 0) - t0;
  }

  /**
   * 命名落点 → 当前卷里的页号（没有落点或找不到返回 -1）。
   * 优先级：条目 > 日期 > 月份——越具体的落点越优先。
   */
  private pageOfNamed(land: Land): number {
    if (land.eid) {
      const pi = this.pageOfEid(land.eid);
      if (pi >= 0) return pi;
    }
    if (land.date) {
      const pi = this.pageOfDate(land.date);
      if (pi >= 0) return pi;
    }
    if (land.month) return this.pageOfMonth(land.month);
    return -1;
  }

  /**
   * 含这一天的页。日戳只出现在**一天开头的那一页**，后面的续页没有日戳——
   * 落一个只有续页的日期时，回到它前一个日戳所在的那一页。
   */
  private pageOfDate(date: string): number {
    let prev = -1;
    for (let pi = 0; pi < this.pages.length; pi++) {
      const d = pageDateOf(this.pages[pi]);
      if (!d) continue;
      if (d === date) return pi;
      if (d < date) return prev >= 0 ? prev : pi; // 日期降序：第一个比它旧的页 ⇒ 它在上一页
      prev = pi;
    }
    return prev;
  }

  /** 含这个月（`YYYY-MM`）第一页的页号 */
  private pageOfMonth(month: string): number {
    for (let pi = 0; pi < this.pages.length; pi++) {
      const d = pageDateOf(this.pages[pi]);
      if (d && d.slice(0, 7) === month) return pi;
    }
    return -1;
  }

  /** 含这一条的页（块上带 `data-eid`；跨页续排的两半在相邻页，取前一页） */
  private pageOfEid(eid: string): number {
    if (!eid) return -1;
    for (let pi = 0; pi < this.pages.length; pi++) {
      for (const el of this.pages[pi]) if (el.dataset.eid === eid) return pi;
    }
    return -1;
  }

  /**
   * 条目 → 块元素。`bz-diary-b-photo`（照片 / 视频）标成**可缩块**：放不下时先等比缩到塞进
   * 剩余高度（见 `paginateFlow` 规则 3a），别为差几十像素就整块换页、在页尾留半页白。
   * 日戳与文字块不缩——文字走逐行续排，日戳必须整块起新纸。
   */
  private pushEntryBlocks(flow: FlowItem[], e: WallEntry, ctx: RenderCtx): void {
    for (const html of entryBlockHTMLs(e, ctx)) {
      const el = elOf(html);
      flow.push(el.classList.contains('bz-diary-b-photo') ? { el, h: 0, fit: true } : { el, h: 0 });
    }
  }

  /** 段落内第 idx 个字符落在哪个文本节点的哪个偏移 */
  private textPos(root: Node, idx: number): [Node, number] | null {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
    let acc = 0;
    let n: Node | null;
    while ((n = walker.nextNode())) {
      const len = n.nodeValue?.length || 0;
      if (idx <= acc + len) return [n, idx - acc];
      acc += len;
    }
    return null;
  }

  /**
   * 段落按目标高度用 Range 二分切两半（逐行续排）；返回 `[上半, 下半, 下半高]` 或 null。
   * 带行内格式（wikilink/加粗/高亮/删除线…）的段同样能切：下半是整段克隆后删掉前缀，
   * 两边的行内格式都保住。切点对齐句读，避免词中腰斩。
   */
  private splitParagraph(el: HTMLElement, availPx: number, probe: HTMLElement): [HTMLElement, HTMLElement, number] | null {
    const text = el.textContent || '';
    if (text.length < 40 || availPx < 70) return null;
    const range = document.createRange();
    let lo = 1;
    let hi = text.length;
    let best = 0;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      const pos = this.textPos(el, mid);
      if (pos) {
        range.setStart(el, 0);
        range.setEnd(pos[0], pos[1]);
        if (range.getBoundingClientRect().height <= availPx) {
          best = mid;
          lo = mid + 1;
          continue;
        }
      }
      hi = mid - 1;
    }
    if (best < 16) return null;
    let cut = best;
    const from = Math.max(0, best - 24);
    const stops = '。!?;,:、~…」』”" ';
    for (let k = best - 1; k >= from; k--) {
      if (stops.indexOf(text[k]) >= 0) {
        cut = k + 1;
        break;
      }
    }
    if (cut < 10 || cut > text.length - 6) return null;

    const down = el.cloneNode(true) as HTMLElement;
    const dp = this.textPos(down, cut);
    const up = this.textPos(el, cut);
    if (!dp || !up) return null;
    const rd = document.createRange();
    rd.setStart(down, 0);
    rd.setEnd(dp[0], dp[1]);
    rd.deleteContents();
    const ru = document.createRange();
    ru.setStart(up[0], up[1]);
    ru.setEnd(el, el.childNodes.length);
    ru.deleteContents();

    /* 上下两半同为 `.bz-diary-b-para`（首行缩进已退役，2026-10-16：续块不必再换类） */
    down.dataset.eid = el.dataset.eid || '';
    probe.insertBefore(down, el.nextSibling);
    return [el, down, this.blockHeightOf(down)];
  }

  /** 建 StPageFlip 书：页元素 → 库，翻页动画/拖拽/纸张弯曲全交库 */
  private buildBook(targetPage: number): void {
    /* 窄屏走「日卷」，与 StPageFlip 无关（用户拍板 2026-10-16）：
       不要翻页 —— 去掉翻页特效、一次给一天的日记、卷里正常滚动、滚到顶/底换上下一天。 */
    if (this.single) {
      this.buildDayStack(targetPage);
      return;
    }
    this.daySections = []; // 从窄屏宽回来：日卷已由 relayout 的 blockEl 清空带走，引用一并放掉
    const host = this.flipHost;
    if (this.flip) {
      try {
        this.flip.destroy();
      } catch {
        /* 重复销毁无害 */
      }
      this.flip = null;
    }
    /* 库的 destroy() 会把容器整个从 DOM 摘掉，必须放回去 */
    host.innerHTML = '';
    this.blockEl.appendChild(host);

    const items: HTMLElement[] = [];
    for (let pi = 0; pi < this.pages.length; pi++) {
      const d = document.createElement('div');
      d.className = 'bz-diary-page-item';
      const inner = document.createElement('div');
      inner.className = 'bz-diary-page-inner';
      for (const el of this.pages[pi]) inner.appendChild(el);
      d.appendChild(inner);
      /* 为「每天起于左页」补出来的空白背面不印页码（素纸上一个号最扎眼） */
      if (this.pages[pi].length) {
        const no = document.createElement('div');
        no.className = 'bz-diary-page-no';
        no.textContent = `— ${pi + 1} —`;
        d.appendChild(no);
      }
      items.push(d);
    }

    const pgW = this.pageWidth();
    const pgH = this.bookEl.clientHeight || parseFloat(this.cssVar('--bz-diary-pg-h')) || 700;
    this.flip = new PageFlip(host, {
      width: pgW,
      height: pgH,
      size: 'fixed',
      usePortrait: this.single,
      /* 翻页阴影整件关掉（用户拍板 2026-10-16「动画简单为主」）：那道扫过纸面的深影是
         拟物感的主要来源，也是每帧重算渐变的主要开销。关了之后只剩位置/角度在动，
         配 240ms 就是一记干净的转向。maxShadowOpacity 留着不读（库先看 drawShadow）。 */
      drawShadow: false,
      maxShadowOpacity: 0.12,
      showCover: false, // 没有封面页：直接按跨页排（0=左，1=右）
      mobileScrollSupport: false,
      flippingTime: FLIP_TIME_MS,
      useMouseEvents: true,
      disableFlipByClick: true, // 点击翻页由本域自管（且已按用户要求取消四角点击）
      showPageCorners: false,
    });
    this.flip.loadFromHTML(items);
    /* 装空转守卫（issue 549）：库的渲染器是无条件 rAF 死循环，每帧给所有非当前页重写
       `style.cssText = "display:none"` —— 215 页实测 36720 次 style 变更/秒。
       守卫只省「写同一个值」，观感逐像素不变；装不上（换库版本/替身）就原样不拦。 */
    guardIdleWrites(this.flip);
    this.flip.turnToPage(Math.max(0, targetPage));
    this.flip.on('flip', (e) => {
      this.cursor = e.data;
      /* 翻到新的一页：加密条目的图片/视频此刻才解密（只解可见页，见 mountEncryptedMediaVisible） */
      void this.mountEncryptedMediaVisible(this.flipHost);
    });
    this.cursor = Math.max(0, targetPage);
    this.afterPagesBuilt(host);
  }

  /**
   * 窄屏档把块流按天分组：**一天一页**（日戳那一块带 `data-date`，它是一天的头一块）。
   * 于是窄屏的 `this.pages` 就等于「天列表」、页号即天号，
   * 书口索引 / 台历跳日 / 检索定位那几条按页号算的路原样可用，不必另写一套。
   * 顺带一个好处：分页那条路会**逐行切开长段落**（`splitParagraph` 改的是原元素），
   * 而这里不切 —— 手机上一天就是完整的一天，不该被纸边切在句子中间。
   */
  private groupByDay(flow: FlowItem[]): Page[] {
    const out: Page[] = [];
    for (const f of flow) {
      if (f.el.getAttribute('data-date') || !out.length) out.push([]);
      out[out.length - 1].push(f.el);
    }
    return out.length ? out.filter((p) => p.length) : [[]];
  }

  /**
   * 窄屏建日卷：一天一卷，一次只在屏上放一卷（其余 `display:none`，切换是纯显隐，
   * 不重建、不重排）。卷里内容原样、可正常滚动；滚到顶 / 底再继续滚才换上下一天
   * （判在 `bindChrome` 的滚轮/触摸边判里，落在 `turnPage`）。
   */
  private buildDayStack(targetDay: number): void {
    const host = this.flipHost;
    if (this.flip) {
      try {
        this.flip.destroy();
      } catch {
        /* 重复销毁无害 */
      }
      this.flip = null;
    }
    /* 上一轮窄屏/桌面来回切时可能留下库的容器，一并清掉（库的 destroy 会摘走它） */
    this.blockEl.innerHTML = '';
    if (host) this.blockEl.appendChild(host);
    host.innerHTML = '';
    /* 跨页档的翻页库会把宿主钉成 `min-width/min-height/max-width` 的内联值，destroy 不还；
       日卷铺进这只宿主会被撑到上一次的书宽（1024 档 = 1040），而 ≤720 档整本不缩放
       （zoom 恒 1），纸面就整体溢出到屏幕外 —— QQ 群 2026-12-14 报的「整页被拉到屏幕外」
       除了收起态重排那条，从跨页拉窄到单页也会撞上同款版面。宿主样式还给 CSS。 */
    host.removeAttribute('style');

    const wrap = document.createElement('div');
    wrap.className = 'bz-diary-days';
    for (let di = 0; di < this.pages.length; di++) {
      const sec = document.createElement('section');
      sec.className = 'bz-diary-day';
      const inner = document.createElement('div');
      inner.className = 'bz-diary-page-inner';
      for (const el of this.pages[di]) inner.appendChild(el);
      sec.appendChild(inner);
      wrap.appendChild(sec);
    }
    host.appendChild(wrap);

    this.daySections = [...wrap.children] as HTMLElement[];
    this.dayIdx = -1; // 逼 setDay 走一次完整赋值
    this.setDay(Math.max(0, targetDay), 'top');
    this.cursor = this.dayIdx;
    this.afterPagesBuilt(wrap);
  }

  /**
   * 换到第 i 天。`place` 决定新卷停在哪儿：
   * - `'top'`（往下滚过来的）→ 落在这一天的开头；
   * - `'bottom'`（往上滚过来的）→ 落在这一天的末尾，
   *   于是「一直往下滚」就是一页连一页地读下去，不会每次都跳回开头。
   * 切换是纯显隐，不给任何过渡（用户拍板「去掉翻页特效」）。
   */
  private setDay(i: number, place: 'top' | 'bottom' | 'keep' = 'top'): void {
    const last = this.daySections.length - 1;
    if (last < 0) return;
    const next = Math.max(0, Math.min(last, i));
    const changed = next !== this.dayIdx;
    this.dayIdx = next;
    this.cursor = next;
    if (changed) {
      for (let k = 0; k < this.daySections.length; k++) {
        this.daySections[k].classList.toggle('bz-diary-day-on', k === next);
      }
      /* 换到新的一天：加密条目的图片/视频此刻才解密（与翻页档的 flip 事件同一语义） */
      void this.mountEncryptedMediaVisible(this.daySections[next]);
    }
    if (place === 'keep') return;
    const sc = this.daySections[next].firstElementChild as HTMLElement | null;
    if (sc) sc.scrollTop = place === 'bottom' ? sc.scrollHeight : 0;
  }

  /** 每次建书后要重挂的东西：显影 / 媒体失败态 / 录音卡 / 加密条目的媒体解密 */
  private afterPagesBuilt(scope: HTMLElement): void {
    this.developPhotos(scope);
    this.bindMediaErrors(scope);
    this.bindAudios(scope);
    void this.mountEncryptedMediaVisible(scope);
  }

  /** 往后 / 往前一条：跨页档翻一张纸（StPageFlip），窄屏档换一天（日卷，无过渡） */
  private turnPage(dir: 1 | -1): void {
    if (this.single) {
      if (!this.daySections.length) return;
      if (this.writeGuard()) return; // 草稿摊在纸上：这一天还没写完，不该换走
      const at = this.dayIdx + dir;
      if (at < 0) {
        this.stepVolume(-1); // 本卷第一天还往上滚：接上一卷（落在它的最后一天）
        return;
      }
      if (at > this.daySections.length - 1) {
        this.stepVolume(1); // 本卷最后一天还往下滚：接下一卷（落在它的第一天）
        return;
      }
      this.setDay(at, dir > 0 ? 'top' : 'bottom');
      return;
    }
    if (!this.flip) return;
    if (this.writeGuard()) return; // 草稿在纸上：这一页还没写完，不该翻过去
    /* 卷边界（ADR-0259）：这一卷翻到头了，往后接下一卷、往前回上一卷。
       拖拽在边界上不出事件（库分不清「翻不过去」和「手势取消」），故只认滚轮/键盘/竖向滑。 */
    if (dir > 0 && this.cursor >= this.lastSpreadStart()) {
      this.stepVolume(1);
      return;
    }
    if (dir < 0 && this.cursor <= 0) {
      this.stepVolume(-1);
      return;
    }
    if (dir > 0) this.flip.flipNext();
    else this.flip.flipPrev();
  }

  /**
   * 本卷**最后一跨页**的左页号。
   *
   * 库的 `flip` 事件给的是「当前跨页的左页号」（`showSpread()` 里 `currentPageIndex = spread[0]`），
   * 而 `createSpread()` 从 0 开始两两成对：偶数页数时最后一跨页是 `(n-2, n-1)`，**左页号止于 n-2**；
   * 只有奇数页数时最后一跨页才是单张 `(n-1)`。原先按 `n-1` 判卷尾，碰到偶数页数就永远够不着：
   * 翻到最后一跨页后 `flipNext()` 是空操作，书就「翻不动了」——用户 2026-10-26 真机
   * 卡在第 89/90 页（正是本卷末跨页），后面明明还有二十九卷。
   */
  private lastSpreadStart(): number {
    const n = this.pages.length;
    if (n <= 0) return 0;
    return n % 2 === 0 ? n - 2 : n - 1;
  }

  /**
   * 换卷（ADR-0259）：往后 = 落新卷第一页；往前 = 落新卷最后一页（一直往前读不断线）。
   * 到头了就只说一声，不把书推到别处去。
   */
  private stepVolume(dir: 1 | -1): boolean {
    const next = this.volIndex + dir;
    if (next < 0) {
      this.toast(t('这是最新的一卷了'));
      return false;
    }
    if (next > this.volumes.length - 1) {
      this.toast(this.hasMore ? t('再往前的日子还在读，稍等') : t('这是最旧的一卷了'));
      return false;
    }
    this.relayout(dir > 0 ? { volume: next + 1, page: 0 } : { volume: next + 1, toEnd: true });
    const first = this.volumes[next];
    const date = first ? this.visibleEntries()[first.start]?.date : '';
    this.toast(t('第 {n} 卷{tail}', { n: next + 1, tail: date ? t(' · {d} 起', { d: date.slice(0, 7) }) : '' }));
    return true;
  }

  private jumpToPage(pi: number): void {
    if (!this.pages.length) return;
    if (this.writeGuard()) return; // 写作内页摊着：索引/台历的跳转也先让路（落笔后自会回到最新那页）
    const at = Math.max(0, Math.min(this.pages.length - 1, pi));
    if (this.single) {
      /* 窄屏页号即天号，跳「页」就是跳「天」 */
      this.setDay(at, 'top');
      return;
    }
    if (!this.flip) return;
    this.flip.turnToPage(at);
  }

  // ============================================================
  //  书口：年份染色 + 册页索引
  // ============================================================

  /**
   * 书口年份染色带：**全册**每年几则的缩影（ADR-0259 决策 5；整条边缘才是那个大按钮——点开抽索引）。
   * 按则数占比而不是页数占比：册子里只有一卷的页，按页算只能画出最近几个月，
   * 那等于把十年的色带裁成一条四个月的。
   * 只有一年时不画：一条通高的色带等于没有信息，只是把整条书口刷成一块颜色。
   * `top`/`height` 是量出来的几何（行为性内联值）；颜色按年序轮转走 `.bz-diary-ey-N` 类。
   */
  private renderEdgeMarks(): void {
    const edge = this.edgeEl;
    edge.querySelectorAll('.bz-diary-edge-year').forEach((b) => b.remove());
    const bands = yearBands(this.visibleEntries().map((e) => e.date));
    if (bands.length < 2) return;
    const total = bands.reduce((s, b) => s + b.n, 0) || 1;
    let acc = 0;
    bands.forEach((b, i) => {
      const top = (acc / total) * 100;
      acc += b.n;
      /* 先按占比算高，再夹住 —— 不夹的话最旧那年只占 2% 时会被撑到 5%，
         色带就拖出书口、露出书底一截 */
      let h = Math.max(1.2, (b.n / total) * 100);
      h = Math.min(h, 100 - top);
      const box = document.createElement('div');
      box.className = `bz-diary-edge-year bz-diary-ey-${i % 8}`;
      box.style.top = `${top}%`;
      box.style.height = `${h}%`;
      edge.appendChild(box);
    });
  }

  /**
   * 点书口 → 抽出「册页索引」那张纸：一年一段、一月一行（ADR-0259：**全书目录**）。
   *
   * 每行右侧一律报**卷号**（单卷写「卷 N」，单月自己就跨卷才写「卷 a–b」）：一册只摊开一卷，
   * 页码只在当前卷里成立，混着报就成了两套坐标（用户 2026-10-26：「不显示页，只显示卷」）。
   * 点一行仍是「换到那一卷并落到那个月」。顶部两行报的是全册口径——目录报的必须是全书。
   */
  private openIndexSheet(): void {
    const list = this.visibleEntries();
    const vols = this.planVolumes();
    const spans = monthSpans(
      list.map((e) => e.date),
      vols
    );
    if (!list.length || !spans.length) {
      this.toast(t('册页还空着'));
      return;
    }
    const total = list.length;
    /* 条目最新在前：list[0] 是最新一篇，list[last] 是最旧一篇 */
    let html =
      '<div class="bz-diary-sheet-meta">' +
      t('自 {from} 至 {to} · 凡 {n} 则 · {months} 个月', { from: list[total - 1].date, to: list[0].date, n: cnNum(total), months: cnNum(spans.length) }) +
      '</div>';
    html +=
      '<div class="bz-diary-sheet-meta">' +
      t('共 {vols} 卷 · 现在第 {cur} 卷', { vols: cnNum(vols.length), cur: cnNum(this.volIndex + 1) }) +
      '</div>';
    let curY: string | null = null;
    let open = false;
    for (const m of spans) {
      const parts = m.key.split('-');
      if (parts[0] !== curY) {
        if (open) html += '</div></div>';
        html += `<div class="bz-diary-idx-year"><div class="bz-diary-iy-head">${t('{year} 年', { year: parts[0] })}</div><div class="bz-diary-iy-months">`;
        curY = parts[0];
        open = true;
      }
      /* 一律报卷、不报页（用户 2026-10-26：「不显示页，只显示卷」）。
         一册只摊开一卷：同一个月份落在本卷时给得出页码、落在别卷时只能给卷号，一列里混着两种
         口径，读起来就是两套坐标。卷号是全书都成立的那一套，点哪一行都跳到「那一卷的那个月」。 */
      const right =
        m.vols.length === 1
          ? t('卷 {v}', { v: m.vols[0] || 1 })
          : t('卷 {a}–{b}', { a: m.vols[0], b: m.vols[m.vols.length - 1] });
      html +=
        `<div class="bz-diary-idx-row" data-jump-vol="${m.vols[0] || 1}" data-jump-month="${m.key}">` +
        `<span class="bz-diary-ir-m">${t('{m} 月', { m: parseInt(parts[1], 10) })}</span><span class="bz-diary-ir-dots"></span>` +
        `<span class="bz-diary-ir-n">${t('{n} 则', { n: cnNum(m.n) })}</span><span class="bz-diary-ir-p">${right}</span></div>`;
    }
    if (open) html += '</div></div>';
    /* 后台还在读更旧的日子（ADR-0259 决策 3）：目录此刻报的是「已读齐的那一段」，
       得说清楚，否则「凡五十则 · 四个月」会像把十年日记记成了五十则 */
    if (this.hasMore) html += `<div class="bz-diary-sheet-meta">${t('目录还在读更旧的日子 · 读齐即全')}</div>`;
    this.openSheet(t('册 页 索 引'), html);
  }

  // ============================================================
  //  媒体：显影 / 失败态 / 录音卡 / 加密媒体
  // ============================================================

  /** 照片显影：加载完成即从药水里显出；冲不出来的给占位相纸 */
  private developPhotos(root: HTMLElement): void {
    root.querySelectorAll<HTMLImageElement>('.bz-diary-ph-media img').forEach((img) => {
      if (img.dataset.dev) return;
      img.dataset.dev = '1';
      const dev = () => img.classList.add('bz-diary-develop');
      if (img.complete && img.naturalWidth) {
        dev();
        return;
      }
      img.addEventListener('load', dev, { once: true });
      img.addEventListener(
        'error',
        () => {
          const m = img.parentElement;
          if (m && m.isConnected) {
            img.remove();
            const ph = document.createElement('div');
            ph.className = 'bz-diary-ph-empty';
            ph.textContent = t('相片未冲出');
            m.appendChild(ph);
          }
        },
        { once: true }
      );
    });
  }

  /**
   * 媒体失败 → 换占位类（**不写内联样式**：`data-media-err` 的值就是失败时要换上的类全名，
   * 这是 render 层与行为层的约定，见 render.ts 头注第 3 条）。
   */
  private bindMediaErrors(root: HTMLElement): void {
    root.querySelectorAll<HTMLElement>('img[data-media-err]').forEach((img) => {
      if (img.dataset.mediaErrWired) return;
      img.dataset.mediaErrWired = '1';
      img.addEventListener(
        'error',
        () => {
          const target = img.dataset.mediaErr;
          if (target) img.className = target;
          img.removeAttribute('src');
          delete img.dataset.mediaErr;
        },
        { once: true }
      );
    });
  }

  private fmtClock(s: number): string {
    const v = Math.max(0, Math.floor(s || 0));
    return `${Math.floor(v / 60)}:${pad2(v % 60)}`;
  }

  private pauseAllAudio(): void {
    if (!this.root) return;
    this.root.querySelectorAll('audio').forEach((a) => {
      try {
        a.pause();
      } catch {
        /* 已随重排销毁 */
      }
    });
  }

  private toggleAudio(card: HTMLElement): void {
    const wrap = card.closest('.bz-diary-b-audio');
    const a = wrap?.querySelector('audio');
    if (!a) return;
    if (a.paused) {
      // 一次只放一段：换了这张卡，前面那段自己停
      this.root?.querySelectorAll('audio').forEach((o) => {
        if (o !== a) {
          try {
            o.pause();
          } catch {
            /* 忽略 */
          }
        }
      });
      void a.play().catch(() => this.toast(t('这段录音放不出来')));
    } else a.pause();
  }

  /** 录音卡：自绘播放键驱动隐藏的 `<audio>` */
  private bindAudios(root: HTMLElement): void {
    root.querySelectorAll<HTMLElement>('.bz-diary-b-audio').forEach((wrap) => {
      if (wrap.dataset.wired) return;
      wrap.dataset.wired = '1';
      const a = wrap.querySelector('audio');
      const card = wrap.querySelector<HTMLElement>('.bz-diary-ba-card');
      if (!a || !card) return;
      const bar = card.querySelector<HTMLElement>('.bz-diary-ba-bar i');
      const tm = card.querySelector<HTMLElement>('.bz-diary-ba-time');
      const btn = card.querySelector<HTMLElement>('.bz-diary-ba-play');
      const idle = () => {
        if (btn) btn.textContent = '▷';
        wrap.classList.remove('bz-diary-playing');
        if (bar) bar.style.width = '0';
        if (tm) tm.textContent = isFinite(a.duration) && a.duration ? this.fmtClock(a.duration) : '--:--';
      };
      a.addEventListener('loadedmetadata', () => {
        if (a.paused) idle();
      });
      a.addEventListener('play', () => {
        if (btn) btn.textContent = '❚❚';
        wrap.classList.add('bz-diary-playing');
      });
      a.addEventListener('pause', idle);
      a.addEventListener('ended', idle);
      a.addEventListener('timeupdate', () => {
        if (!isFinite(a.duration) || !a.duration) {
          if (tm) tm.textContent = this.fmtClock(a.currentTime);
          return;
        }
        if (bar) bar.style.width = `${(a.currentTime / a.duration) * 100}%`;
        if (tm) tm.textContent = `-${this.fmtClock(a.duration - a.currentTime)}`;
      });
      a.addEventListener('error', () => {
        if (tm) tm.textContent = t('放不出');
      });
    });
  }

  /**
   * 加密条目的媒体按需解密（保险箱附件镜像 → 原始层 base64 → data URL）。
   * 带缓存（含失败结果，避免渲染风暴下反复解密）；未解锁/无附件/解密失败返回 null（保持占位）。
   */
  private encryptedMediaUrl(noteId: string, k: WallMedia): Promise<string | null> {
    if (!noteId) return Promise.resolve(null);
    const key = `${noteId}|${k.kind}|${k.name}`;
    let p = this.encMediaCache.get(key);
    if (!p) {
      p = this.decryptEncMedia(noteId, k);
      this.encMediaCache.set(key, p);
    }
    return p;
  }

  private async decryptEncMedia(noteId: string, k: WallMedia): Promise<string | null> {
    try {
      const { getSafeManager } = (await import('../encrypt')) as typeof import('../encrypt');
      const safe = getSafeManager();
      if (!safe.unlocked) return null;
      const note = safe.manifest?.notes.find((n) => n.id === noteId);
      if (!note) return null;
      const att = note.attachments.find((a) => a.path === k.name || a.path.endsWith(`/${k.name}`));
      if (!att) return null;
      const b64 = await safe.decryptAttachmentOriginal(att);
      if (!b64) return null;
      return `data:${mimeOfMediaName(k.name)};base64,${b64}`;
    } catch {
      return null; // 加密域未初始化/密码本未注入：保持占位不阻断
    }
  }

  /**
   * 加密条目摊明文的媒体：图片/视频的 `src` 还是空的（render 只发 `data-enc-name` 挂载点），
   * 按**当前可见页**解密补上。只解可见元素（翻页/切天再解下一批），结果带缓存（含失败）。
   * 未解锁/无附件/解密失败保持空占位，不阻断整册。
   */
  private async mountEncryptedMediaVisible(scope: HTMLElement): Promise<void> {
    const els = Array.from(scope.querySelectorAll<HTMLElement>('[data-enc-name]'));
    for (const el of els) {
      /* 只解「当前摊开的那一页/那一天」。判据不用 `page.style.display`：
         库的 `display:none` 是 rAF 里写的 inline（首屏同步建书时还没写），库 CSS 的
         `.stf__item{display:none}` 也不算 inline；窄屏一天的显隐是 `.bz-diary-day-on` 类。
         所以跨页档按 `cursor`/`cursor+1` 限定，窄屏看 `bz-diary-day-on`——都只看显式状态。 */
      const page = el.closest<HTMLElement>('.bz-diary-page-item, .bz-diary-day');
      if (page && !this.isEncMediaPageVisible(page)) continue;
      if (el.dataset.encLoaded === '1') continue;
      const host = el.closest<HTMLElement>('[data-eid]');
      const entry = this.byEid.get(host?.dataset.eid || '');
      if (!entry?.noteId) continue;
      el.dataset.encLoaded = '1';
      const name = el.dataset.encName || '';
      const kind = (el.dataset.encKind || 'img') as WallMedia['kind'];
      const url = await this.encryptedMediaUrl(entry.noteId, { name, kind });
      if (!url || !el.isConnected) continue;
      if (el instanceof HTMLImageElement) {
        el.addEventListener('load', () => el.classList.add('bz-diary-develop'), { once: true });
        el.src = url;
      } else if (el instanceof HTMLVideoElement) {
        el.src = url;
        el.preload = 'metadata';
      } else if (el instanceof HTMLAudioElement) {
        el.src = url;
        el.preload = 'metadata';
      }
    }
  }

  /**
   * 这个页容器此刻是不是摊在眼前（`mountEncryptedMediaVisible` 的唯一判据）。
   * - 跨页档：StPageFlip 的 `cursor` 是当前跨页的**左页号**，可见页 = cursor / cursor+1；
   * - 窄屏档：一天一卷，只有 `.bz-diary-day-on` 那一卷是显出来的；
   * - 不在书页容器里（灯箱、抽出的纸）：照常挂载，那里本来就是单独打开的。
   */
  private isEncMediaPageVisible(page: HTMLElement): boolean {
    if (page.classList.contains('bz-diary-day')) return page.classList.contains('bz-diary-day-on');
    if (!page.classList.contains('bz-diary-page-item')) return true;
    const items = this.flipHost
      ? Array.from(this.flipHost.querySelectorAll<HTMLElement>('.bz-diary-page-item'))
      : [];
    const idx = items.indexOf(page);
    if (idx < 0) return true; // 页不在当前书里（旧实例/临时副本）：不阻碍解密
    return idx === this.cursor || idx === this.cursor + 1;
  }

  // ============================================================
  //  交互：滚轮 / 键盘 / 缩放
  // ============================================================

  /**
   * 这一页真的能滚吗。
   *
   * 跨页档的 `.bz-diary-page-inner` 是 `overflow: hidden`（样式见 `./styles.css`，只有窄屏一天一卷
   * 才换成 `overflow-y: auto`）——内容真溢出了也滚不动，`scrollTop` 永远是 0，于是「到没到底」恒判
   * 「没到底」。溢出的页若照旧把滚轮扣下，就成了**既看不到溢出那段、也翻不了页**的死角
   * （用户 2026-10-26 真机：右页正文写到纸边被裁，鼠标放着滚轮翻不动）。
   */
  private innerScrollable(el: Element): boolean {
    const oy = getComputedStyle(el).overflowY;
    return oy === 'auto' || oy === 'scroll';
  }

  private bindChrome(): void {
    /* 四角点击翻页已按用户要求取消；窄屏更没有「翻页」这回事——那边滚到顶/底换一天 */
    this.bookEl.addEventListener(
      'wheel',
      (ev: WheelEvent) => {
        if (!this.flip && !this.single) return;
        /* 写作内页就摆在书里：纸上的滚轮该滚正文 / 贴纸行，不是翻页。
           这一条必须在 `preventDefault()` **之前**——反过来会把纸上的滚动一起吃掉，
           长正文就成了滚不动的一段（且每次还弹一句「先落笔」）。 */
        if ((ev.target as HTMLElement | null)?.closest?.('.bz-diary-wsp')) return;
        /* 「滚到当天日记的顶 / 底，再滚才换上下一天」（用户拍板 2026-10-16）：
           窄屏一天一卷、卷自己可滚；先把滚轮让给卷，滚到头这一滚才转成换天。
           一天本来就装得下（常见）时 scrollHeight === clientHeight，两侧都判成「到头」，
           于是「一滚就换天」。跨页档的页内是 `overflow: hidden`，判据里那道
           `innerScrollable` 会直接否掉——它滚不动，滚轮一律归翻页（见 innerScrollable 的注）。 */
        const sc = (ev.target as HTMLElement | null)?.closest?.('.bz-diary-page-inner');
        if (sc && this.innerScrollable(sc) && sc.scrollHeight > sc.clientHeight + 1) {
          const atTop = sc.scrollTop <= 0;
          const atBottom = sc.scrollTop + sc.clientHeight >= sc.scrollHeight - 1;
          if (ev.deltaY > 0 && !atBottom) return; // 这一天还有下文：这一滚先归它
          if (ev.deltaY < 0 && !atTop) return; // 这一天还有上文：这一滚先归它
        }
        ev.preventDefault();
        const now = Date.now();
        if (now - this.wheelLock < WHEEL_LOCK_MS) return;
        this.wheelLock = now;
        this.turnPage(ev.deltaY > 0 ? 1 : -1);
      },
      { passive: false }
    );

    /* 触屏同一条规矩：卷里滚到头之后**再竖向滑**才换天（要求竖向位移是横向的 1.6 倍以上，
       所以不会跟任何横向手势打架）。注意这里不要求「内容溢出」——窄屏没有别的换天手势，
       短的一天（装得下）也必须能靠这一滑换走。 */
    let ty = 0;
    let tx = 0;
    this.bookEl.addEventListener(
      'touchstart',
      (ev: TouchEvent) => {
        const t = ev.touches[0];
        if (!t) return;
        ty = t.clientY;
        tx = t.clientX;
      },
      { passive: true }
    );
    this.bookEl.addEventListener(
      'touchend',
      (ev: TouchEvent) => {
        if (!this.flip && !this.single) return;
        if ((ev.target as HTMLElement | null)?.closest?.('.bz-diary-wsp')) return;
        const t = ev.changedTouches[0];
        if (!t) return;
        const dy = ty - t.clientY;
        const dx = t.clientX - tx;
        if (Math.abs(dy) < 40 || Math.abs(dy) < Math.abs(dx) * 1.6) return;
        const sc = (ev.target as HTMLElement | null)?.closest?.('.bz-diary-page-inner');
        if (sc && this.innerScrollable(sc) && sc.scrollHeight > sc.clientHeight + 1) {
          const atTop = sc.scrollTop <= 0;
          const atBottom = sc.scrollTop + sc.clientHeight >= sc.scrollHeight - 1;
          if (dy > 0 && !atBottom) return; // 还有下文：这一滑先归这一天
          if (dy < 0 && !atTop) return; // 还有上文：这一滑先归这一天
        }
        this.turnPage(dy > 0 ? 1 : -1); // 往上滑到头 → 下一天；往下滑到头 → 上一天
      },
      { passive: true }
    );

    /* Esc 必须排在「输入框早退」之前：纸条一打开就自动聚焦输入框，
       早退先挡一道，Esc 就永远到不了 esc 栈。早退只该管方向键。 */
    document.addEventListener('keydown', this.onKeydown);

    /* 常驻出口：右上角「收起」钮 */
    this.closeEl.addEventListener('click', () => {
      void this.requestClose(); // 草稿在纸上：先问一句（接着写 / 先收着 / 落笔）
    });

    /* 点遮罩空白处 = 收起整本（与其他域「点遮罩关闭」同口径）。
       书 / 文具 / 各浮层都是 desk 的子节点，点它们不会命中这层；
       有浮层开着时交给浮层自己的 click-outside，此处不抢。

       兜底纸（`.bz-diary-fallback`）也要算命中：它是 `position: fixed; inset: 0` 铺满屏的
       一层，没设日记文件夹（引导纸）或读盘失败时桌面被它整块盖住，点哪儿 target 都是它自己——
       不认它，这一册就只剩右上角 X 能关（2026-10-31 用户报「测试库没设文件夹，点遮罩关不掉，
       有内容的库能关」）。纸上那几个节点照旧不认，点纸不会误收起。 */
    const root = this.root;
    root?.addEventListener('click', (ev) => {
      const t = ev.target as HTMLElement;
      if (t !== root && t !== this.fallbackEl && !t.classList.contains('bz-diary-desk')) return;
      if (
        !this.lightboxEl.hidden ||
        !this.sheetEl.hidden ||
        !this.slipEl.hidden ||
        !this.albumEl.hidden ||
        !this.calEl.hidden ||
        !this.menuEl.hidden ||
        !this.passEl.hidden
      ) {
        return;
      }
      void this.requestClose();
    });

    /* 窗口高矮会改书高（--pg-h 的短屏规则），书高变了必须重排，不能只盯宽度。
       判据用**书盒**而不是窗口尺寸：分页的输入只有「书宽 / 书高 / 页内边距 / 单页模式」，
       前三个都由书盒与媒体查询决定 —— 见 onResize */
    this.lastSingle = typeof window !== 'undefined' && window.innerWidth <= SINGLE_MAX_W;
    this.lastBookW = this.bookEl?.clientWidth || 0;
    this.lastBookH = this.bookEl?.clientHeight || 0;
    window.addEventListener('resize', this.onResize);
  }

  private onKeydown = (ev: KeyboardEvent): void => {
    if (ev.key === 'Escape') {
      this.escapeStack();
      return;
    }
    if (ev.target instanceof Element && ev.target.matches('input, textarea')) return;
    /* 写作内页摊着：方向键归纸面（与滚轮/触控同口径，见 bindChrome 那两条早退）。
       纸盖着书，翻了也看不见；点过纸边（日戳 / 贴纸 / 空白）焦点就掉了，
       这时按左右键会去翻背后那本书，真机反馈就是「左右键不能移动光标」。
       方向键先把笔还给正文，其余键照常交给当前控件（落笔按钮的 Enter 等）。
       必须再判整本可见：收起时只隐藏 root、草稿留在纸上（wsp 仍非 hidden），
       全局监听不摘；不判就会在收起后吞掉主编辑区的方向键（与 escapeStack 同口径）。 */
    if (this.root?.style.display === 'flex' && this.wspEl && !this.wspEl.hidden) {
      if (ev.key.startsWith('Arrow') && document.activeElement !== this.wspAreaEl) {
        this.wspAreaEl.focus();
      }
      return;
    }
    if (!this.lightboxEl.hidden) {
      if (ev.key === 'ArrowLeft') {
        this.lbStep(-1);
        return;
      }
      if (ev.key === 'ArrowRight') {
        this.lbStep(1);
        return;
      }
    }
    if (ev.key === 'ArrowLeft') this.turnPage(-1);
    if (ev.key === 'ArrowRight') this.turnPage(1);
  };

  private onResize = (): void => {
    if (this.resizeTimer !== null) clearTimeout(this.resizeTimer);
    this.resizeTimer = setTimeout(() => {
      this.resizeTimer = null;
      this.applyBookZoom();
      /* 册子收着（display:none）时窗口尺寸变化不该重排（2026-12-14 QQ 群反馈）：
         书盒此刻量到的宽高是 0，离屏量高把一天的正文全压成一页，翻页库再按 0×0 宿主
         算 `left = 0/2 − 页宽` / `top = 0/2 − 页高/2`，整页被挪到书外；而 relayout 末尾
         无条件置 bookFresh，下一次 show 走快路复用这本坏书 —— 就是「每次打开有概率整页
         错位，重开就好」。收起态只更新缩放变量，翻开时按当时的真实几何整本重排
         （lockOnHide 已把 bookFresh 清掉）。 */
      if (this.root?.style.display !== 'flex') return;
      const s = window.innerWidth <= SINGLE_MAX_W;
      /* 写作内页摊着（移动端软键盘开着）时，这一屏的几何抖动不该拿重排去接：
         纸是盖在书页上的一层浮层，底下那本册子这几十毫秒里没人看，而一卷重排（块重建 +
         离屏量高 + 切页）在真机上仍是几十毫秒的冻结。记一笔，纸收走时补排（见 dropWrite）。 */
      if (this.hasDraft()) {
        this.resizePending = true;
        return;
      }
      /* 判据用**书盒**（宽/高）而不是窗口尺寸：分页的输入只有「书宽 / 书高 / 页内边距 /
         单页模式」，前三个都由书盒与媒体查询决定，页宽更是直接 = 书宽（见 pageWidth）。
         按窗口高判会白跑：软键盘弹出只改 `window.innerHeight`，而书高是 CSS 的 `--pg-h`
         （移动端 100vh、桌面读短屏规则），根本没变。
         快照 `lastBookW/H` 由 `relayout()` 落定（**不是这里**）：写作内页会把这一屏的变化
         让路到收纸之后补排，若在这里记账，补排用的书高与账本就对不上了 ——
         「915 → 键盘 480（让路）→ 收纸补排 348 页 → 回到 915」这一串会漏掉最后那次。 */
      const bookW = this.bookEl?.clientWidth || 0;
      const bookH = this.bookEl?.clientHeight || 0;
      const geomChanged = Math.abs(bookW - this.lastBookW) > 1 || Math.abs(bookH - this.lastBookH) > 1;
      if (s !== this.lastSingle || geomChanged) {
        this.lastSingle = s;
        this.relayout({ keepRatio: true, volume: this.volIndex + 1 });
      } else this.refreshBookRect();
    }, 380);
  };

  /**
   * 书的整体缩放：窗口比书窄时把书缩进遮罩。
   * 原本想用 CSS `calc((100vw - 30px) / 1060)` 得纯数 —— 长度除以数**出来还是长度**，
   * `scale()` 吃不下，整条 `transform` 在 ≤1120px 直接失效变 none，书就偏到右半边
   * （左沿钉在视口中线上）。改由 JS 算成无单位数发号；≤720 单页档恒为 1。
   */
  private applyBookZoom(): void {
    if (!this.root) return;
    const w = window.innerWidth;
    // 书皮比纸宽（inset -16px 两侧），1072 = 1040 + 32；留 30px 呼吸边
    const zoom = w <= SINGLE_MAX_W ? 1 : Math.min(1, (w - 30) / 1072);
    this.root.style.setProperty('--bz-diary-book-zoom', zoom.toFixed(4));
  }

  /** Esc 分流：纸条 → 贴纸册 → 台历 → 抽出的一张纸 → 灯箱 → 便签 → 写作内页 → 翻回最新 */
  private escapeStack(): void {
    if (!this.root || this.root.style.display !== 'flex') return;
    if (!this.passEl.hidden) {
      this.closePass(false);
      return;
    }
    if (!this.slipEl.hidden) {
      this.closeSlip();
      return;
    }
    if (!this.albumEl.hidden) {
      this.closeAlbum();
      return;
    }
    if (!this.calEl.hidden) {
      this.closeCal();
      return;
    }
    if (!this.sheetEl.hidden) {
      this.closeSheet();
      return;
    }
    if (!this.lightboxEl.hidden) {
      this.closeLightbox();
      return;
    }
    if (!this.menuEl.hidden) {
      this.closeMenu();
      return;
    }
    /* 写作内页摊着：Esc 走「收起整本」同一道闸——有字先问一句（接着写 / 先收着 / 落笔），
       没字就直接收（纸上没东西可丢） */
    if (this.hasDraft()) {
      void this.requestClose();
      return;
    }
    /* 没有扉页可「合上」：ESC 分两步收尾——先翻回最新那一页，再关掉整本
       （此前只翻回第 0 页就停住，等于面板永远关不掉：整屏场景里再没有别的出口）。
       ADR-0259 起「最新」= 第 1 卷第 0 页，人在旧卷里按一下也得回得来。 */
    if ((this.flip || this.daySections.length) && (this.cursor > 0 || this.volIndex > 0)) {
      if (this.volIndex > 0) this.relayout({ volume: 1, page: 0 });
      else this.jumpToPage(0);
      this.toast(t('翻到最新'));
      return;
    }
    this.hide();
  }

  // ============================================================
  //  块级事件（一次委托）：录音 / wiki / 照片 / 票根·藏书票
  // ============================================================

  private bindBlockEvents(): void {
    this.blockEl.addEventListener('click', (ev) => {
      const t = ev.target as HTMLElement;
      const aud = t.closest<HTMLElement>('.bz-diary-ba-card');
      if (aud) {
        this.toggleAudio(aud);
        return;
      }
      const wl = t.closest<HTMLElement>('.bz-diary-wikilink');
      if (wl) {
        this.openWikilink(wl);
        return;
      }
      /* 正文里的外链：纸面上就点它开系统浏览器（宿主对 window.open 会转交给 OS）。
         拦掉冒泡——这层是整块书的委托，别让下面那些「点空白收册」之类的顺手接走。 */
      const al = t.closest<HTMLAnchorElement>('a.bz-diary-link');
      if (al) {
        ev.preventDefault();
        ev.stopPropagation();
        const href = al.getAttribute('href') || '';
        if (/^https?:\/\//i.test(href)) window.open(href, '_blank', 'noopener,noreferrer');
        return;
      }
      const ph = t.closest<HTMLElement>('.bz-diary-photo');
      if (ph && ph.dataset.lb != null) {
        if (Date.now() - this.lastPhotoTapAt < PHOTO_TAP_CLICK_GUARD_MS) return; // 触屏轻点已开过
        this.openLightbox(Number(ph.dataset.lb));
        return;
      }
      const more = t.closest<HTMLElement>('.bz-diary-tk-more');
      if (more) {
        this.openReviewSheet(this.byEid.get(more.closest<HTMLElement>('.bz-diary-ticket')?.dataset.eid || ''));
        return;
      }
      const ex = t.closest<HTMLElement>('.bz-diary-exlibris');
      if (ex) this.openReviewSheet(this.byEid.get(ex.dataset.eid || ''));
    });

    /* 触屏轻点照片：iPad/跨页档的翻页库在 `mobileScrollSupport:false` 时会对 `touchstart`
       调 `preventDefault`，合成 click 被吞，所以照片必须自己在 touchend 认轻点。
       超过长按时长（便签菜单已开）、位移超阈值（滑动/拖拽）、多指或 touchcancel 都不算轻点。 */
    this.blockEl.addEventListener(
      'touchstart',
      (ev: TouchEvent) => {
        this.photoTap = null;
        if (ev.touches.length !== 1) return;
        const f = ev.touches[0];
        if (!f) return;
        const photo = (ev.target as HTMLElement).closest<HTMLElement>('.bz-diary-photo');
        if (photo && photo.dataset.lb != null) {
          this.photoTap = { x: f.clientX, y: f.clientY, lb: Number(photo.dataset.lb), at: Date.now() };
        }
      },
      { passive: true }
    );
    this.blockEl.addEventListener(
      'touchmove',
      (ev: TouchEvent) => {
        const cand = this.photoTap;
        if (!cand) return;
        const f = ev.touches[0];
        if (!f || Math.abs(f.clientX - cand.x) > TOUCH_TAP_SLOP_PX || Math.abs(f.clientY - cand.y) > TOUCH_TAP_SLOP_PX) {
          this.photoTap = null;
        }
      },
      { passive: true }
    );
    this.blockEl.addEventListener(
      'touchend',
      (ev: TouchEvent) => {
        const cand = this.photoTap;
        this.photoTap = null;
        if (!cand || ev.touches.length > 0) return;
        const f = ev.changedTouches[0];
        if (!f) return;
        const moved =
          Math.abs(f.clientX - cand.x) > TOUCH_TAP_SLOP_PX || Math.abs(f.clientY - cand.y) > TOUCH_TAP_SLOP_PX;
        if (moved || Date.now() - cand.at >= LONG_PRESS_MS) return;
        if (ev.cancelable) ev.preventDefault(); // 压掉会补发的兼容 click（否则灯箱可能刚开就被关）
        this.lastPhotoTapAt = Date.now();
        this.openLightbox(cand.lb);
      },
      { passive: false }
    );
    this.blockEl.addEventListener('touchcancel', () => {
      this.photoTap = null;
    });
  }

  /** `[[双链]]`：书页里点它跳原文 */
  private openWikilink(el: HTMLElement): void {
    const target = el.dataset.target;
    if (!target) return;
    const app = this.app();
    const file = app.metadataCache.getFirstLinkpathDest(target, '');
    if (file) void app.workspace.getLeaf(false).openFile(file);
    else this.toast(t('找不到「{name}」', { name: el.textContent || target }));
  }

  // ============================================================
  //  抽出的一张纸（全文阅读：影评 / 书评 / 拆开的信 / 册页索引）
  // ============================================================

  private openSheet(title: string, src: string | HTMLElement): void {
    this.sheetTitleEl.textContent = title || '';
    this.sheetBodyEl.innerHTML = '';
    if (typeof src === 'string') this.sheetBodyEl.innerHTML = src;
    else this.sheetBodyEl.appendChild(src);
    this.sheetEl.hidden = false;
    this.developPhotos(this.sheetBodyEl);
    this.bindMediaErrors(this.sheetBodyEl);
    this.bindAudios(this.sheetBodyEl);
  }

  private closeSheet(): void {
    if (!this.sheetEl || this.sheetEl.hidden) return;
    this.sheetEl.hidden = true;
    this.pauseAllAudio();
    this.sheetBodyEl.innerHTML = '';
  }

  private bindSheet(): void {
    this.sheetEl.addEventListener('click', (ev) => {
      const t = ev.target as HTMLElement;
      const ph = t.closest<HTMLElement>('.bz-diary-photo');
      if (ph && ph.dataset.lb != null) {
        this.openLightbox(Number(ph.dataset.lb));
        return;
      }
      const aud = t.closest<HTMLElement>('.bz-diary-ba-card');
      if (aud) {
        this.toggleAudio(aud);
        return;
      }
      /* 册页索引：点一行跳到那个月，纸就收回去（ADR-0259：跨卷的行先换卷） */
      const row = t.closest<HTMLElement>('.bz-diary-idx-row');
      if (row) {
        this.closeSheet();
        const vol = Number(row.dataset.jumpVol || 0);
        const month = row.dataset.jumpMonth || '';
        if (vol && vol !== this.volIndex + 1) this.relayout({ volume: vol, month });
        else {
          const pi = this.pageOfMonth(month);
          if (pi >= 0) this.jumpToPage(pi);
        }
        return;
      }
      if (t.closest('.bz-diary-sheet-paper') && !t.closest('.bz-diary-sh-close')) return;
      this.closeSheet();
    });
  }

  /** 长文 → 纸上的段落 */
  private sheetParas(text: string): string {
    return String(text || '')
      .split(/\r?\n+/)
      .map((s) => s.trim())
      .filter(Boolean)
      .map((s) => `<div class="bz-diary-b-para">${inlineMd(s)}</div>`)
      .join('');
  }

  /** 影评 / 书评全文纸 */
  private openReviewSheet(e: WallEntry | undefined): void {
    if (!e) return;
    const x = e.extra || {};
    if (e.kind === 'movie') {
      this.openSheet(
        t('《{title}》影评', { title: x.title || '' }),
        `<div class="bz-diary-sheet-meta">${t('{date} 观影 · {tags}', { date: e.date, tags: e.tags
          .map((tag) => `${getTagEmoji(tag)}${tag}`)
          .join(' ') })}</div>${this.sheetParas(x.review || '')}`
      );
    } else if (e.kind === 'book') {
      this.openSheet(
        t('《{title}》书评', { title: x.title || '' }),
        `<div class="bz-diary-sheet-meta">${[x.author, x.category, e.date ? t('读毕 {date}', { date: e.date }) : '']
          .filter(Boolean)
          .join(' · ')}</div>${this.sheetParas(x.review || '')}`
      );
    }
  }

  // ============================================================
  //  灯箱（相纸显影）
  // ============================================================

  private openLightbox(i: number): void {
    if (i < 0 || !this.photoRefs[i]) return;
    this.lbIdx = i;
    /* 先揭开再画：加密条目的媒体是异步解密（paint 里会挡「已关窗」的迟到结果），
       顺序反过来第一帧永远是空卡 */
    this.lightboxEl.hidden = false;
    this.renderLightbox();
  }

  private lbStep(d: 1 | -1): void {
    if (this.lightboxEl.hidden || !this.photoRefs.length) return;
    this.lbIdx = (this.lbIdx + d + this.photoRefs.length) % this.photoRefs.length;
    this.renderLightbox();
  }

  private renderLightbox(): void {
    const idx = this.lbIdx;
    const p = this.photoRefs[idx];
    if (!p) return;
    const app = this.app();
    const paint = (src: string): void => {
      if (this.lightboxEl.hidden || this.lbIdx !== idx) return;
      this.lbMediaEl.innerHTML = '';
      if (p.media.kind === 'video') {
        const v = document.createElement('video');
        v.src = src;
        v.controls = true;
        v.autoplay = true;
        v.loop = true;
        v.playsInline = true;
        this.lbMediaEl.appendChild(v);
      } else {
        const img = document.createElement('img');
        img.src = src;
        img.alt = '';
        this.lbMediaEl.appendChild(img);
      }
      /* 确定性微旋角（类，非内联）：原型是 `style.setProperty('--lb-tilt', …)` */
      this.lbPhotoEl.className = `bz-diary-lb-photo ${tiltClassOf(idx + 3)}`;
    };
    /* 解密失败不写空 src（空 src 会被浏览器当成当前页再请求一次，且显出一个破图标）：
       给一句人话占位，照片卡照旧摆着。 */
    const paintFail = (): void => {
      if (this.lightboxEl.hidden || this.lbIdx !== idx) return;
      this.lbMediaEl.innerHTML = '';
      const fail = document.createElement('div');
      fail.className = 'bz-diary-lb-fail';
      fail.textContent = t('这张没能解密');
      this.lbMediaEl.appendChild(fail);
      this.lbPhotoEl.className = `bz-diary-lb-photo ${tiltClassOf(idx + 3)}`;
    };
    /* 加密条目：vault 里没有原文件，先留白再按需解密（同一份缓存与纸面共用） */
    if (p.entry.encrypted && p.entry.noteId) {
      this.lbMediaEl.innerHTML = '';
      this.lbPhotoEl.className = `bz-diary-lb-photo ${tiltClassOf(idx + 3)}`;
      void this.encryptedMediaUrl(p.entry.noteId, p.media).then((url) => (url ? paint(url) : paintFail()));
      return;
    }
    paint(this.mediaUrlOf(app, p.media.name));
    /* 大屏里**一个字都不出**（用户拍板 2026-10-16）：底部原来的「日期 时间 · 文件名」题注
       与「第 n / N 张」计数一并退役 —— 看照片时就只看照片。 */
  }

  private closeLightbox(): void {
    if (!this.lightboxEl) return;
    this.lightboxEl.hidden = true;
    this.lbMediaEl.innerHTML = '';
  }

  private bindLightbox(): void {
    this.lightboxEl.addEventListener('click', (ev) => {
      const t = ev.target as HTMLElement;
      if (t.closest('.bz-diary-lb-prev')) {
        this.lbStep(-1);
        return;
      }
      if (t.closest('.bz-diary-lb-next')) {
        this.lbStep(1);
        return;
      }
      if (t.closest('.bz-diary-lb-media') || t.closest('.bz-diary-lb-photo')) return;
      this.closeLightbox();
    });
  }

  // ============================================================
  //  便签菜单（右键 / 长按）
  // ============================================================

  private openMenu(pos: MenuPos, eid: string): void {
    const e = this.byEid.get(eid);
    if (!e) return;
    this.menuEid = eid;
    const show = (act: string, on: boolean) => {
      const el = this.menuEl.querySelector<HTMLElement>(`.bz-diary-mn-item[data-act="${act}"]`);
      if (el) el.hidden = !on;
    };
    const isDiary = e.kind === 'diary';
    const enc = !!e.encrypted;
    /* 打开笔记：日记有条目 md、影视/信/书有自己那份 md；加密条目没有明文文件，不给 */
    show('open', !enc && !!(e.filePath || e.filename));
    /* 改字：只有日记正文能在册子上改；加密条目（密文在保险库）、影视/信/书（各有自己的地方）不给 */
    show('edit', isDiary && !enc && !!(e.filePath || e.filename));
    /* 整篇无头行的原生日记：写层拒改标签（ADR-0286），别让人盖完贴纸才被拒 */
    show('retype', isDiary && !enc && !e.whole);
    show('envelope', isDiary && !enc);
    show('takeout', enc);
    show('copytext', true);
    /* 影视/信/书没有 filePath（只有完整 vault 路径的 filename），但 copyLink 正是按 filename 拼的
       文件级双链——不能用 filePath 一个字段把它们一起挡在门外。加密条目反倒没有「位置」可誊，
       只给誊录正文（copyLink 对它也是复制正文）。 */
    show('copylink', !enc && !!(e.filePath || e.filename));
    show('tear', isDiary);
    const tear = this.menuEl.querySelector<HTMLElement>('.bz-diary-mn-item[data-act="tear"]');
    if (tear) tear.textContent = enc ? t('撕掉（销毁密文）') : t('撕掉');
    this.menuEl.hidden = false;
    /* 夹在窗口内：上下都要夹（只有上界时，窗口比菜单窄 left 会是负数） */
    const mw = this.menuEl.offsetWidth;
    const mh = this.menuEl.offsetHeight;
    this.menuEl.style.left = `${Math.max(10, Math.min(pos.x, window.innerWidth - mw - 10))}px`;
    this.menuEl.style.top = `${Math.max(10, Math.min(pos.y, window.innerHeight - mh - 10))}px`;
  }

  private closeMenu(): void {
    if (!this.menuEl) return;
    this.menuEl.hidden = true;
    this.menuEid = null;
  }

  private bindMenu(): void {
    this.menuEl.addEventListener('click', (ev) => {
      const it = (ev.target as HTMLElement).closest<HTMLElement>('.bz-diary-mn-item');
      if (!it || !this.menuEid) return;
      const e = this.byEid.get(this.menuEid);
      this.closeMenu();
      if (!e) return;
      switch (it.dataset.act) {
        case 'open':
          void this.openEntryNote(e);
          break;
        case 'edit':
          this.startEdit(e);
          break;
        case 'retype':
          this.editTags(e);
          break;
        case 'envelope':
          void this.encryptEntryAction(e);
          break;
        case 'takeout':
          void this.decryptEntryAction(e);
          break;
        case 'copytext':
          writeClipboard(plainTextOf(e), t('誊好了，在剪贴板里'), t('誊不成……'));
          break;
        case 'copylink':
          void this.copyLink(e);
          break;
        case 'tear':
          void this.tearEntry(e);
          break;
      }
    });
    document.addEventListener('pointerdown', this.onDocPointerDown, true);

    this.blockEl.addEventListener('contextmenu', (ev) => {
      const t = (ev.target as HTMLElement).closest<HTMLElement>('[data-eid]');
      if (!t) return;
      ev.preventDefault();
      this.closeMenu();
      this.openMenu({ x: ev.clientX, y: ev.clientY }, t.dataset.eid || '');
    });

    /* 长按（触屏）：500ms 不动就开便签 */
    let lpTimer: ReturnType<typeof setTimeout> | null = null;
    let lpPos: MenuPos | null = null;
    this.blockEl.addEventListener(
      'touchstart',
      (ev: TouchEvent) => {
        const t = (ev.target as HTMLElement).closest<HTMLElement>('[data-eid]');
        if (!t) return;
        const f = ev.touches[0];
        if (!f) return;
        lpPos = { x: f.clientX, y: f.clientY };
        lpTimer = setTimeout(() => {
          this.photoTap = null; // 已按成长按菜单：抬手不再开灯箱
          if (lpPos) this.openMenu(lpPos, t.dataset.eid || '');
        }, LONG_PRESS_MS);
      },
      { passive: true }
    );
    this.blockEl.addEventListener(
      'touchmove',
      (ev: TouchEvent) => {
        if (!lpTimer || !lpPos) return;
        const f = ev.touches[0];
        if (f && (Math.abs(f.clientX - lpPos.x) > TOUCH_TAP_SLOP_PX || Math.abs(f.clientY - lpPos.y) > TOUCH_TAP_SLOP_PX)) {
          clearTimeout(lpTimer);
          lpTimer = null;
        }
      },
      { passive: true }
    );
    /* touchend / touchcancel 都要清计时——真机长按正文时系统选择浮标会发 touchcancel，
       不清的话计时器还会在抬手后补开一次菜单 */
    const cancelLp = () => {
      if (lpTimer) clearTimeout(lpTimer);
      lpTimer = null;
    };
    this.blockEl.addEventListener('touchend', cancelLp);
    this.blockEl.addEventListener('touchcancel', cancelLp);
  }

  private onDocPointerDown = (ev: PointerEvent): void => {
    if (!(ev.target as HTMLElement).closest?.('.bz-diary-menu')) this.closeMenu();
  };

  // ============================================================
  //  条目动作：复制 / 改标签 / 加密 / 解密 / 撕掉
  // ============================================================

  /** 双链：加密条目无 md 锚点 → 复制正文；影视/信/书 → 文件级双链；普通条目 → 本域 copyDiaryLink */
  private async copyLink(e: WallEntry): Promise<void> {
    try {
      if (e.encrypted) {
        await navigator.clipboard.writeText(e.content || e.text || '');
        notice(t('已复制加密日记正文'), 'success');
        return;
      }
      if (e.kind !== 'diary') {
        if (!e.filename) {
          notice(t('找不到原文，无法复制双链'), 'error');
          return;
        }
        const path = e.filename.replace(/\.md$/, '');
        await navigator.clipboard.writeText(`[[${path}]]`);
        notice(t('已复制双链引用'), 'success');
        return;
      }
      if (!e.filePath && !e.filename) {
        notice(t('找不到原文，无法复制双链'), 'error');
        return;
      }
      await copyDiaryLink({ filename: e.filename || '', filePath: e.filePath, emoji: e.emoji, time: e.time });
    } catch {
      notice(t('复制双链失败'), 'error');
    }
  }

  /**
   * 打开笔记：日记条目与自己那份 md 一一对应（ADR-0130），影视/信/书各有自己的笔记。
   * 书要先收起来——md 在书背后，不收等于「打开了但看不见」。
   */
  private async openEntryNote(e: WallEntry): Promise<void> {
    if (e.encrypted) return; // 加密条目没有明文文件（菜单里也不给这一项）
    this.hide();
    try {
      if (e.kind === 'diary') {
        await jumpToDiaryEntry({
          filename: e.filename || e.date,
          filePath: e.filePath,
          emoji: e.emoji,
          time: e.time,
          lineNumber: e.lineNumber,
        });
        return;
      }
      if (!e.filename) {
        notice(t('找不到原文'), 'error');
        return;
      }
      await this.app().workspace.openLinkText(stripMdExt(e.filename), '', false, { active: true });
    } catch (err) {
      notice(t('打开笔记失败：{msg}', { msg: err instanceof Error ? err.message : String(err) }), 'error');
    }
  }

  /**
   * 换贴纸：摊开书里的贴纸册，点几张盖到这一条上（写层守卫落盘，结果经 `diary:tags-changed` 回刷整册）。
   * 原先走写链路那个「选择类型」弹窗（书的浮层之外再加一层宿主弹窗，观感与这本册子不搭），已删。
   */
  private editTags(e: WallEntry): void {
    if (this.writeGuard()) return;
    this.openAlbum(e);
  }

  /**
   * 加密：本域 `encryptEntry`（需保险库解锁）+ 写层摘除原块；
   * 摘除失败必须回滚密文——密文已入库而原文未删时，解锁后同条出现两次且重试越积越多。
   * 与「撕掉」同为「条目当场从册上消失」，同样补二次确认；确认框穿日记本的纸面皮肤。
   */
  private async encryptEntryAction(e: WallEntry): Promise<void> {
    if (e.kind !== 'diary') return; // 影视/信/书无加密入口（入库语义错位）
    let enc: Awaited<ReturnType<typeof encryptEntry>> = null;
    try {
      // 解锁走本域火漆框（此前调 encrypt 域的通用锁屏，观感与这本册子不搭）
      const unlocked = await this.ensureUnlocked();
      if (!unlocked) return;
      const ok = await openFlowDialog({
        title: t('加密这篇日记'),
        // 与「撕掉」同一张纸：core 只给中性壳，日记本的皮在 styles.css 的 .bz-diary-flow-dialog
        className: 'bz-diary-flow-dialog',
        message: t('将把「{date} {time}」这条日记锁进保险库，原位置不再保留明文。想拿回来时，到「加密」分类里解密。', { date: e.date, time: e.time }),
        actions: [
          { label: t('取消'), value: 'cancel' },
          { label: t('加密'), value: 'ok', cta: true, danger: true },
        ],
      });
      if (ok !== 'ok') return;
      const entry = await findDiaryEntry(e.filePath || e.filename || e.date, e.time, e.lineNumber);
      if (!entry) {
        notice(t('找不到原文条目，无法加密'), 'error');
        return;
      }
      enc = await encryptEntry(entry);
      if (!enc) return;
      let removed = 0;
      try {
        removed = await removeDiaryEntries(
          entry.date,
          (x) => x.filePath === entry.filePath && x.time === entry.time && x.lineNumber === entry.lineNumber,
          { filePath: entry.filePath, purge: true } // 明文收进了保险库：摘除即销毁，不留回收站副本（ADR-0245 例外）
        );
      } catch (err) {
        await this.rollbackEncryptedNote(enc);
        throw err;
      }
      if (removed === 0) {
        await this.rollbackEncryptedNote(enc);
        notice(t('加密失败：原文块摘除未生效'), 'error');
        return;
      }
      /* 加密 = 原条目文件摘除，同级磁盘变更须发同通道域事件（对齐删除的发射形态） */
      const { emitDomainEvent } = await import('../core/domain-bus');
      emitDomainEvent('diary:entry-deleted', { date: entry.date, time: entry.time, wasEncrypted: false, encrypted: true });
      await this.loadAndRelayout();
    } catch (err) {
      if (err && (isUnparsedRefusal(err) || isDiaryReadFailure(err))) return; // 守卫拒处理/读失败：写层已发人话通知
      notice(t('加密失败'), 'error');
    }
  }

  /** 加密失败兜底：尽力销毁刚入库的密文（失败只留日志——原始失败原因更要紧） */
  private async rollbackEncryptedNote(enc: NonNullable<Awaited<ReturnType<typeof encryptEntry>>>): Promise<void> {
    if (!enc.noteId) return;
    try {
      await deleteEncryptedEntry(enc.noteId);
    } catch (err) {
      console.warn('[bz-diary] 加密回滚失败（保险箱可能残留密文，请手动删除）:', err);
    }
  }

  /**
   * 解密（还原）：确认后 `reclassifyEntry` 把密文解密、按**当前**日记格式与目录重建块写回 md。
   * 还原是恢复性操作，但它会把明文重新落到磁盘、并从保险库删掉密文，所以补一次确认；
   * 成功后它不再是加密条目——在加密册里当场消失（取下书签回全本就能看到）。
   */
  private async decryptEntryAction(e: WallEntry): Promise<void> {
    try {
      const noteId = e.noteId;
      if (!noteId) {
        notice(t('无法解密（缺少保险箱记录）'), 'error');
        return;
      }
      // 此前不问解锁直接取，锁着时只会报一句「主密码可能不正确」（其实是压根没问过密码）
      if (!(await this.ensureUnlocked())) return;
      const ok = await openFlowDialog({
        title: t('解密这篇日记'),
        className: 'bz-diary-flow-dialog',
        message:
          t('将把「{date} {time}」从保险库解密，按当前的日记格式与目录写回日记本；保险库里不再保留这份密文。', { date: e.date, time: e.time }),
        actions: [
          { label: t('取消'), value: 'cancel' },
          { label: t('解密'), value: 'ok', cta: true },
        ],
      });
      if (ok !== 'ok') return;
      const newTags = e.tags.filter((t) => t !== ENCRYPT_TAG);
      const done = await reclassifyEntry(noteId, newTags);
      if (!done) {
        notice(
          t('解密失败：主密码可能不正确，或目标那天是 Obsidian 原生日记（需先把日记格式切成「一篇一个文件」）；密文未受影响'),
          'error',
        );
        return;
      }
      const { emitDomainEvent } = await import('../core/domain-bus');
      emitDomainEvent('diary:entry-decrypted', { noteId, date: e.date, newTags });
      await this.loadAndRelayout();
      /* 它已不是加密条目：加密册里会当场消失，告诉人它回到哪一天 */
      this.toast(
        this.filterTag === ENCRYPT_TAG
          ? t('已解密，回到 {date} {time}——取下书签就能看到', { date: e.date, time: e.time })
          : t('已解密，写在 {date} {time}', { date: e.date, time: e.time })
      );
    } catch {
      notice(t('解密失败：主密码可能不正确，密文未受影响'), 'error');
    }
  }

  /** 加密册的书签条上「全部解密」：确认后逐篇解密还原（串行，失败计数如实报告；防连点） */
  private async decryptAll(): Promise<void> {
    if (this.decryptAllBusy) return;
    const list = this.visibleEntries().filter((x) => !!x.noteId);
    if (!list.length) {
      this.toast(t('加密册里还没有日记'));
      return;
    }
    this.decryptAllBusy = true;
    try {
      if (!(await this.ensureUnlocked())) return;
      const ok = await openFlowDialog({
        title: t('全部解密'),
        className: 'bz-diary-flow-dialog',
        message:
          t('将把这一册的 {n} 篇加密日记全部解密，按当前的日记格式与目录写回日记本；保险库里不再保留这些密文。', { n: list.length }),
        actions: [
          { label: t('取消'), value: 'cancel' },
          { label: t('全部解密（{n} 篇）', { n: list.length }), value: 'ok', cta: true, danger: true },
        ],
      });
      if (ok !== 'ok') return;
      let done = 0;
      let failed = 0;
      /** 成功的那些：循环里不逐篇发事件，末尾只发一次聚合事件 */
      const decrypted: { noteId: string; date: string; newTags: string[] }[] = [];
      /* 待办表逐篇变短：重复点进不来（busy），中途失败也不会把已还原的再算一遍 */
      const pending = list.slice();
      while (pending.length) {
        const x = pending.shift()!;
        if (!x.noteId) continue;
        try {
          const newTags = x.tags.filter((t) => t !== ENCRYPT_TAG);
          const r = await reclassifyEntry(x.noteId, newTags);
          if (r) {
            done += 1;
            decrypted.push({ noteId: x.noteId, date: x.date, newTags });
          } else failed += 1;
        } catch {
          failed += 1;
        }
      }
      if (decrypted.length) {
        const { emitDomainEvent } = await import('../core/domain-bus');
        /* 一次聚合事件，且这批解密自己会在末尾整读重排——别让本域订阅再排一次 */
        this.batchDecrypting = true;
        try {
          emitDomainEvent('diary:entry-decrypted', { decrypted, count: decrypted.length });
        } finally {
          this.batchDecrypting = false;
        }
      }
      await this.loadAndRelayout();
      this.toast(failed ? t('解密了 {done} 篇，{failed} 篇没解开', { done, failed }) : t('全部解密完成：{done} 篇', { done }));
    } finally {
      this.decryptAllBusy = false;
    }
  }

  /** 撕掉：接本域 `showConfirm`（加密条目走保险箱销毁分支）+ 碎纸动效 */
  private async tearEntry(e: WallEntry): Promise<void> {
    try {
      if (e.kind !== 'diary') {
        notice(t('影视、信、书条目请在对应面板中管理'), 'info');
        return;
      }
      const els = Array.from(this.blockEl.querySelectorAll<HTMLElement>('[data-eid]')).filter(
        (el) => el.dataset.eid === e.id && el.offsetParent
      );
      this.tearAnim(els);
      showConfirm({
        filename: e.filename || e.date,
        filePath: e.filePath,
        date: e.date,
        time: e.time,
        lineNumber: e.lineNumber || 0,
        tags: e.tags,
        encrypted: e.encrypted,
        noteId: e.noteId,
      });
    } catch {
      notice(t('删除暂不可用'), 'error');
    }
  }

  /**
   * 碎纸动效：按元素实测矩形把两片纸撕开抛下（几何是**量出来的**，故走内联；
   * 颜色/材质仍由 `.bz-diary-scrap` 的 CSS 给 —— 零内联视觉样式口径不破）。
   */
  private tearAnim(els: HTMLElement[]): void {
    if (!els.length) return;
    const r0 = els[0].getBoundingClientRect();
    const rN = els[els.length - 1].getBoundingClientRect();
    const box = {
      l: Math.min(r0.left, rN.left),
      t: r0.top,
      r: Math.max(r0.right, rN.right),
      b: Math.max(r0.bottom, rN.bottom),
    };
    const teeth = 7;
    const pts = ['0% 0%'];
    for (let i = 0; i <= teeth; i++) pts.push(`${(i / teeth) * 100}% ${28 + Math.random() * 18}%`);
    pts.push('100% 0%');
    const path = `polygon(${pts.join(',')})`;
    [0, 1].forEach((side) => {
      const frag = document.createElement('div');
      frag.className = 'bz-diary-scrap';
      frag.style.left = `${box.l}px`;
      frag.style.top = `${box.t}px`;
      frag.style.width = `${box.r - box.l}px`;
      frag.style.height = `${box.b - box.t}px`;
      frag.style.clipPath = path;
      frag.style.transformOrigin = side ? '100% 0' : '0 0';
      document.body.appendChild(frag);
      const dir = side ? 1 : -1;
      frag.animate(
        [
          { transform: 'rotate(0deg) translate(0,0)', opacity: 1 },
          { transform: `rotate(${dir * (9 + Math.random() * 13)}deg) translate(${dir * 60}px, 220px)`, opacity: 0 },
        ],
        { duration: 700, easing: 'cubic-bezier(.3,.4,.6,1)', fill: 'forwards' }
      );
      setTimeout(() => frag.remove(), 760);
    });
    for (let i = 0; i < 7; i++) {
      const s = document.createElement('div');
      s.className = 'bz-diary-scrap';
      const sz = 5 + Math.random() * 7;
      s.style.left = `${box.l + Math.random() * (box.r - box.l)}px`;
      s.style.top = `${box.t + Math.random() * (box.b - box.t)}px`;
      s.style.width = `${sz}px`;
      s.style.height = `${sz * (0.7 + Math.random() * 0.7)}px`;
      document.body.appendChild(s);
      s.animate(
        [
          { transform: 'translate(0,0) rotate(0)', opacity: 1 },
          {
            transform: `translate(${-90 + Math.random() * 180}px, ${160 + Math.random() * 140}px) rotate(${
              -260 + Math.random() * 520
            }deg)`,
            opacity: 0,
          },
        ],
        { duration: 650 + Math.random() * 300, easing: 'ease-in', fill: 'forwards' }
      );
      setTimeout(() => s.remove(), 1000);
    }
    els.forEach((el) => {
      el.style.visibility = 'hidden';
    });
  }

  // ============================================================
  //  贴纸册（按类翻）
  // ============================================================

  private tagCounts(): Map<string, number> {
    const m = new Map<string, number>();
    for (const e of this.entries) {
      if (e.encrypted) continue;
      for (const t of e.tags) m.set(t, (m.get(t) || 0) + 1);
    }
    return m;
  }

  /**
   * 贴纸册两种摊法（同一本册子）：
   * - 不传 target（点文具「贴纸册」）：按类重装订——只列用过的贴纸，点一张就筛那一类；
   * - 传 target（便签菜单「换张贴纸」）：换贴纸——列全部能贴的，点几张盖到这一条上。
   * 换贴纸原先走写链路那个宿主弹窗（「选择类型」，盖在书上面又是一层），已删。
   */
  private openAlbum(target?: WallEntry): void {
    this.albumTarget = target || null;
    this.albumGridEl.innerHTML = '';
    const ok = this.albumEl.querySelector<HTMLElement>('.bz-diary-ap-confirm');
    if (target) {
      this.albumSubEl.textContent = t('点几张，盖到 {date} 这一页上', { date: target.date });
      for (const t of getSortedTagsForAddDialog()) {
        const b = document.createElement('span');
        b.className = 'bz-diary-ap-sticker';
        b.dataset.tag = t;
        if (target.tags.includes(t)) b.classList.add('bz-diary-on');
        b.innerHTML = `<span class="bz-diary-as-emoji">${getTagEmoji(t)}</span>${escapeHtml(t)}`;
        b.addEventListener('click', () => b.classList.toggle('bz-diary-on'));
        this.albumGridEl.appendChild(b);
      }
      if (ok) ok.hidden = false;
      this.albumEl.hidden = false;
      return;
    }

    const counts = this.tagCounts();
    this.albumSubEl.textContent = t('点一张，就按它重装订一本分类册');
    const tags = Array.from(counts.keys())
      .filter((t) => t !== ENCRYPT_TAG)
      .sort((a, b) => (counts.get(b) || 0) - (counts.get(a) || 0));
    /* 「加密」是一本常驻的分类册（用户决策：固定排最后），不是按用量统计出来的贴纸：
       它不参与普通计数，锁着时也不泄露条数；点它先解锁，再把加密日记摊进册子。 */
    tags.push(ENCRYPT_TAG);
    const encCount = this.entries.filter((e) => !!e.encrypted).length;
    for (const t of tags) {
      const isEncrypt = t === ENCRYPT_TAG;
      const b = document.createElement('span');
      b.className = `bz-diary-ap-sticker${isEncrypt ? ' bz-diary-as-encrypt' : ''}`;
      b.dataset.tag = t;
      if (this.filterTag === t) b.classList.add('bz-diary-on');
      b.innerHTML =
        `<span class="bz-diary-as-emoji">${getTagEmoji(t)}</span>${escapeHtml(t)}` +
        (isEncrypt
          ? isUnlocked()
            ? `<i class="bz-diary-as-count"> ${encCount}</i>`
            : `<i class="bz-diary-as-count"> 🔒</i>`
          : `<i class="bz-diary-as-count"> ${counts.get(t) || 0}</i>`);
      b.addEventListener('click', () => {
        this.closeAlbum();
        if (isEncrypt) {
          void this.enterEncryptedAlbum();
          return;
        }
        this.filterTag = this.filterTag === t ? null : t;
        this.searchKw = null; // 分类册与搜索册互斥
        this.applyFilter();
      });
      this.albumGridEl.appendChild(b);
    }
    if (ok) ok.hidden = true; // 按类翻没有「盖上去」这一步
    this.albumEl.hidden = false;
  }

  /** 盖上去：把册上选中的贴纸写回那一条（写层守卫落盘，结果经 `diary:tags-changed` 回刷整册） */
  private async commitAlbumTags(): Promise<void> {
    const e = this.albumTarget;
    if (!e || this.albumBusy) return;
    const tags = Array.from(this.albumGridEl.querySelectorAll<HTMLElement>('.bz-diary-ap-sticker.bz-diary-on'))
      .map((el) => el.dataset.tag || '')
      .filter(Boolean);
    if (!tags.length) {
      this.toast(t('至少留一张贴纸'));
      return;
    }
    const btn = this.albumEl.querySelector<HTMLElement>('.bz-diary-ap-confirm');
    this.albumBusy = true;
    if (btn) btn.textContent = t('盖着…');
    try {
      const loc = {
        filename: e.filename || e.date,
        filePath: e.filePath,
        date: e.date,
        time: e.time,
        lineNumber: e.lineNumber || 0,
        tags: e.tags,
      };
      const updated = await updateDiaryTags(e.date, buildLocatorPredicateFor(e.date, loc), tags, {
        filePath: e.filePath,
      });
      if (!updated) {
        notice(t('未能在日记数据中定位该条目，贴纸没有换'), 'error');
        return;
      }
      this.closeAlbum();
      this.toast(t('贴纸换好了'));
    } catch (err) {
      if (isUnparsedRefusal(err) || isDiaryReadFailure(err)) return; // 人话通知已由写层发出
      console.error('换贴纸失败:', err);
      notice(t('换贴纸失败：{msg}', { msg: err instanceof Error ? err.message : String(err) }), 'error');
    } finally {
      this.albumBusy = false;
      if (btn) btn.textContent = t('盖上去');
    }
  }

  private closeAlbum(): void {
    if (!this.albumEl) return;
    this.albumEl.hidden = true;
    this.albumTarget = null;
  }

  /** 分类书签条复位（收起/上锁、以及「取下书签」）：三条显示状态一起清，别留着上一册的名字 */
  private resetFilterTab(): void {
    this.filterTabEl?.classList.remove('bz-diary-on');
    const allBtn = this.filterTabEl?.querySelector<HTMLElement>('.bz-diary-ft-all');
    if (allBtn) allBtn.hidden = true;
    const name = this.filterTabEl?.querySelector<HTMLElement>('.bz-diary-ft-name');
    if (name) name.textContent = '';
  }

  /** 挂书签（分类册 / 加密册 / 搜索册共用）：点亮书签条、写册名、按需露「全部解密」 */
  private setFilterTab(name: string, showAll = false): void {
    this.filterTabEl.classList.add('bz-diary-on');
    const allBtn = this.filterTabEl.querySelector<HTMLElement>('.bz-diary-ft-all');
    if (allBtn) allBtn.hidden = !showAll;
    const nameEl = this.filterTabEl.querySelector<HTMLElement>('.bz-diary-ft-name');
    if (nameEl) nameEl.textContent = name;
  }

  private applyFilter(): void {
    /* 落点已经在 relayout 里给了（volume 1 / page 0）；再 jumpToPage(0) 只会多一次翻页，
       纸上有草稿时还会被 writeGuard 多弹一句「先落笔」。 */
    this.relayout({ volume: 1, page: 0 });
    if (this.filterTag === ENCRYPT_TAG) {
      this.setFilterTab(`🔐 ${ENCRYPT_TAG}`, true);
      const n = this.visibleEntries().length;
      this.toast(n ? t('加密册打开了：{n} 篇', { n }) : t('加密册里还没有日记：先右键「加密」一篇'));
    } else if (this.filterTag) {
      this.setFilterTab(`${getTagEmoji(this.filterTag)} ${this.filterTag}`);
      this.toast(t('分类册装订好了：{tag}', { tag: this.filterTag }));
    } else {
      this.resetFilterTab();
      this.toast(t('整本册子回来了'));
    }
  }

  /**
   * 进入加密分类册（2026-11-06 用户拍板流程）：
   * 锁着先开本域火漆框 → 解锁后把保险库里的加密日记并进册子（只解密到内存，不写盘）→
   * 挂上「加密书签」，这一册只摊加密日记。已经是加密册时再点一次 = 取下书签回全本。
   */
  private async enterEncryptedAlbum(): Promise<void> {
    if (this.filterTag === ENCRYPT_TAG) {
      this.filterTag = null;
      this.searchKw = null; // 取书签回全本，搜索册也一并退
      this.applyFilter();
      return;
    }
    if (!isUnlocked()) {
      /* 解锁事件会先触发本域订阅的整读重排；那一刻 `filterTag` 还是旧值，
         照跑一轮会看到书先闪回全本/分类、再由本函数重排进加密册。置旗让位给本函数。 */
      this.enteringEncryptAlbum = true;
      let ok = false;
      try {
        ok = await this.ensureUnlocked();
      } finally {
        this.enteringEncryptAlbum = false;
      }
      /* 取消解锁：原搜索册必须原样留着——状态、书页、书签条都不能动 */
      if (!ok) return;
    }
    this.searchKw = null; // 确认进加密册了，才退搜索册（与分类册互斥）
    this.filterTag = ENCRYPT_TAG;
    await this.mergeEncryptedEntries();
    this.applyFilter();
  }

  private bindAlbum(): void {
    this.albumEl.addEventListener('click', (ev) => {
      const t = ev.target as HTMLElement;
      if (t.closest('.bz-diary-ap-cancel') || !t.closest('.bz-diary-ap-book')) this.closeAlbum();
    });
    this.albumEl.querySelector<HTMLElement>('.bz-diary-ap-confirm')?.addEventListener('click', () => {
      void this.commitAlbumTags();
    });
    this.filterTabEl.addEventListener('click', (ev) => {
      // 书签上的「全部解密」是动作，不是「取下」：先拦它，别把书签一起摘了
      if ((ev.target as HTMLElement).closest('.bz-diary-ft-all')) {
        void this.decryptAll();
        return;
      }
      this.filterTag = null;
      this.searchKw = null; // 搜索册的书签「取下」同样回全本
      this.applyFilter();
    });
  }

  // ============================================================
  //  台历（跳日子）
  // ============================================================

  /**
   * 台历两种模式（原型同款）：
   * - `jump`（默认，点「跳」文具）：点**落过笔**的日子 → 翻到那天；
   * - `write`（写作内页的「改日子 · 时辰」）：**所有日子都可点**（给空白日子补写是常事），
   *   底下多一行时辰输入——`parseFlexibleDateTime` 认 `21:30` / `1 分钟前` / `昨天 08:00`，
   *   「就这天」一次性回写草稿的日子与时辰。
   */
  private openCal(mode: 'jump' | 'write' = 'jump'): void {
    /* 改字态日子时辰锁死（用户 2026-11-06）：改时辰等于搬家，纸上的日戳也不给入口；
       这里再拦一道，任何别的调用路径都改不动它 */
    if (mode === 'write' && this.draft?.edit) return;
    this.calMode = mode;
    const d = this.draft;
    /* 基准月取**当前这本册子**最新一篇所在的月（`visibleEntries()`：筛选态下不是全量最新那篇）——
       否则一开台历停在早就翻不到的那个月，与本册对不上 */
    const base = mode === 'write' && d ? d.date : this.visibleEntries()[0]?.date || '2026-01-01';
    this.cal.year = Number(base.slice(0, 4));
    this.cal.month = Number(base.slice(5, 7));
    this.calTimeRowEl.hidden = mode !== 'write';
    this.calOkEl.hidden = mode !== 'write';
    this.calErrEl.textContent = '';
    if (mode === 'write' && d) {
      this.calInputEl.value = d.time;
      this.calDate = d.date;
    } else {
      this.calDate = null;
    }
    this.renderCal();
    this.calEl.hidden = false;
    this.calOpenedAt = Date.now();
  }

  private renderCal(): void {
    const { year, month } = this.cal;
    const writeMode = this.calMode === 'write';
    this.calYmEl.textContent = t('{year} 年 {month} 月', { year, month });
    const byDay = new Map<number, number>();
    /* 每日「当天几则」按**当前这本册子的可见集**算（筛选标一挂，册子里就只剩那个标的内容）。
       读未过滤的 `this.entries` 会让筛选态把筛掉的日子的标成「有」：角上那枚小字虚高，
       格子还留着 `bz-diary-has` 可点，点下去却落到 `jumpToDay` 的「那天没落笔」——标着有、说没有。 */
    for (const e of this.visibleEntries()) {
      if (e.date.slice(0, 7) === `${year}-${pad2(month)}`) {
        const d = Number(e.date.slice(8, 10));
        byDay.set(d, (byDay.get(d) || 0) + 1);
      }
    }
    // 网格生成抽到 ./cal-grid 纯函数：恒补满 6 行，切月高度不跳（QQ 群反馈第 3 条）
    this.calGridEl.innerHTML = buildCalGridHtml({
      year,
      month,
      byDay,
      writeMode,
      // 选中日两种模式都标：跳日模式虽然点完即关，切月/重开时仍要看得出上次停在哪天
      selectedDate: this.calDate,
    });
    /* 写作模式所有日子都能点（选中只是标出来，「就这天」才提交）；
       跳日模式只给落过笔的日子挂监听——点了空日子只会弹一句「那天没落笔」，白费一次点击 */
    const pickable = writeMode ? '.bz-diary-cal-cell[data-d]' : '.bz-diary-cal-cell.bz-diary-has';
    this.calGridEl.querySelectorAll<HTMLElement>(pickable).forEach((c) => {
      c.addEventListener('click', () => {
        const date = `${year}-${pad2(month)}-${pad2(Number(c.dataset.d))}`;
        if (writeMode) {
          this.calDate = date;
          this.calGridEl
            .querySelectorAll('.bz-diary-sel')
            .forEach((x) => x.classList.remove('bz-diary-sel'));
          c.classList.add('bz-diary-sel');
          return;
        }
        this.closeCal();
        this.jumpToDay(date);
      });
    });
  }

  private closeCal(): void {
    if (!this.calEl) return;
    this.calEl.hidden = true;
  }

  /** 台历跳日：在全量数据里找那天，不在当前卷就先换卷（ADR-0259） */
  private jumpToDay(date: string): void {
    const list = this.visibleEntries();
    const at = list.findIndex((e) => e.date === date);
    if (at < 0) {
      this.toast(t('这本册子里，那天没落笔'));
      return;
    }
    this.planVolumes();
    const vol = volumeOf(this.volumes, at);
    if (vol > 0 && vol !== this.volIndex + 1) {
      this.relayout({ volume: vol, date });
      return;
    }
    const pi = this.pageOfDate(date);
    if (pi >= 0) this.jumpToPage(pi);
  }

  /**
   * 「就这天」：写作模式才有的提交。
   *
   * 分工与原型一致：**日子从格子来**（选中那天，没选就是草稿原来那天），**时辰从这行字来**——
   * 所以这一行认的是「时辰」而不是完整时刻：`21:30` 直接认，`1 分钟前` / `昨天 21:30`
   * 走 `parseFlexibleDateTime` 取它的时分。认不出来就留在框里报错，不猜。
   */
  private commitCalWrite(): void {
    const d = this.draft;
    if (!d) {
      this.closeCal();
      return;
    }
    const raw = this.calInputEl.value.trim();
    const time = this.parseCalTime(raw);
    if (!time) {
      this.calErrEl.textContent = t('这行时辰没认出来');
      return;
    }
    d.date = this.calDate || d.date;
    d.time = time;
    this.renderWspDay();
    this.scheduleDraftSave();
    this.closeCal();
    this.toast(t('写成 {date} {time}', { date: d.date, time: d.time }));
  }

  /** 时辰输入 → `HH:mm`；`21:30` 这类直读，其余交自然语言解析取时分 */
  private parseCalTime(raw: string): string | null {
    const bare = raw.match(/^(\d{1,2})[:：](\d{1,2})$/);
    if (bare) {
      const hh = Number(bare[1]);
      const mm = Number(bare[2]);
      if (hh > 23 || mm > 59) return null;
      return `${pad2(hh)}:${pad2(mm)}`;
    }
    const m = parseFlexibleDateTime(raw);
    return m && m.isValid() ? m.format('HH:mm') : null;
  }

  private bindCal(): void {
    this.calEl.addEventListener('click', (ev) => {
      const t = ev.target as HTMLElement;
      if (t.closest('.bz-diary-cal-cancel')) {
        this.closeCal();
        return;
      }
      /* 入场动画 0.3s 内弹层还在旋转位移，手快点空落到遮罩上不算「点外面」——
         否则台历被关掉、下一击落到遮罩下的正文上（反馈：误触正文、日期选择中断）。
         动画结束后照常点外面就关，不让守卫变成关不掉。 */
      if (!t.closest('.bz-diary-cal')) {
        if (withinEntranceGuard(Date.now() - this.calOpenedAt)) return;
        this.closeCal();
        return;
      }
      if (t.closest('.bz-diary-cal-ok')) {
        this.commitCalWrite();
        return;
      }
      const nav = t.closest<HTMLElement>('.bz-diary-cal-nav');
      if (nav) {
        this.cal.month += Number(nav.dataset.nav || 0);
        if (this.cal.month > 12) {
          this.cal.month = 1;
          this.cal.year++;
        }
        if (this.cal.month < 1) {
          this.cal.month = 12;
          this.cal.year--;
        }
        this.renderCal();
      }
    });
    this.calInputEl.addEventListener('keydown', (ev) => {
      if (ev.key !== 'Enter') return;
      ev.preventDefault();
      this.commitCalWrite();
    });
  }

  // ============================================================
  //  放大镜（检索：荧光笔）
  // ============================================================

  /**
   * 检索 = 订一本「搜索册」（用户拍板，取代旧的「跳页 + 下一处」）：在全量数据上比正文/标题
   * 纯文本（`plainTextOf`，与誊录/索引同源），把命中条目单独重排成一本——形制与分类册一致，
   * 翻页就能看完全部命中，不必再逐处点「下一个」。命中处整本划荧光笔（见 `markAllHits`）。
   * 与分类册（含加密册）互斥：进搜索册即退分类册。
   */
  private runSearch(kw: string): void {
    const hits = this.entries.filter((e) => !e.encrypted && searchHit(plainTextOf(e), kw));
    if (!hits.length) {
      this.clearMarks(); // 新一次检索先拆上一本的旧笔
      /* 无命中：退出上一本搜索册回全本，别让旧册名与旧笔留在纸上（手写 ==高亮== 不动） */
      if (this.searchKw) {
        this.searchKw = null;
        this.relayout({ volume: 1, page: 0 });
        this.resetFilterTab();
      }
      this.openSlip({
        title: t('没 找 到'),
        body: t('整本册子都翻了，没有「{kw}」这个词。', { kw: escapeHtml(kw) }),
        ok: t('知道了'),
      });
      return;
    }
    this.clearMarks();
    this.filterTag = null; // 与分类册/加密册互斥（顺带收掉它们的书签）
    this.searchKw = kw;
    /* relayout 里 visibleEntries 按 searchKw 过滤 → 命中条目重排成一册；buildBook 后 markAllHits 打标 */
    this.relayout({ volume: 1, page: 0 });
    this.setFilterTab(`🔎 ${kw}`);
    this.toast(t('「{kw}」订成一册：{n} 则 · 命中处都划了荧光笔', { kw, n: hits.length }));
  }

  /** 整本每一页的命中处划荧光笔：每次重排（换卷/回刷）后都重打一遍，不随翻页丢失 */
  private markAllHits(): void {
    if (!this.searchKw || !this.root) return;
    const kw = this.searchKw;
    for (const page of this.pages) {
      for (const el of page) {
        if (searchHit(el.textContent || '', kw)) this.markHit(el, kw);
      }
    }
  }

  /**
   * 在一块里划荧光笔。命中判定放宽了（NFKC + 去标点 + 小写），DOM 文本却是原文，
   * 故这里建「归一化字符 → 原文下标」映射：归一化串上找词，再按映射切回原文，标原字形。
   * 一个原文字符 NFKC 后可能变多个（如 ㍿→株式会社），也可能被丢掉（标点），映射都记在 map 里。
   */
  private markHit(el: HTMLElement, kw: string): void {
    if (!el.isConnected || !kw) return;
    if (!el.dataset.orig) el.dataset.orig = el.innerHTML;
    const nk = searchNorm(kw);
    if (!nk) return;
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, {
      acceptNode: (n) =>
        n.parentElement && n.parentElement.closest('mark') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT,
    });
    const texts: Text[] = [];
    let n: Node | null;
    while ((n = walker.nextNode())) texts.push(n as Text);
    for (const node of texts) {
      const t = node.textContent || '';
      /* 与命中判定共用一个归一化源（searchNormMap）：归一化串 + 每字符对应的原文区间。
         组合记号合成、emoji 丢弃、全角折叠、多字符展开全由它统一处理，绝不会「判命中却不高亮」。 */
      const { norm, starts, ends } = searchNormMap(t);
      if (norm.indexOf(nk) < 0) continue;
      const frag = document.createDocumentFragment();
      let cursor = 0; // 原文下标游标
      let from = 0; // 归一化串查找游标
      for (;;) {
        const ni = norm.indexOf(nk, from);
        if (ni < 0) break;
        /* 放宽口径会丢掉 emoji / 标点 / 空白：命中词的归一化字符在原文里未必连续。
           逐字符按映射切回原文，只有原文紧邻（上一段终点 == 下一段起点）才并成一个 mark，
           否则断开、中间原文照常输出，绝不把被丢掉的字符吞进荧光笔（发版前置 review 第 2 条）。 */
        let j = ni;
        while (j < ni + nk.length) {
          const s = starts[j];
          let e = ends[j];
          j++;
          while (j < ni + nk.length && starts[j] === e) {
            e = ends[j];
            j++;
          }
          if (s > cursor) frag.appendChild(document.createTextNode(t.slice(cursor, s)));
          const mk = document.createElement('mark');
          mk.className = 'bz-diary-hl bz-diary-hl-on';
          mk.textContent = t.slice(s, e);
          frag.appendChild(mk);
          cursor = e;
        }
        from = ni + nk.length;
      }
      if (cursor < t.length) frag.appendChild(document.createTextNode(t.slice(cursor)));
      node.parentNode?.replaceChild(frag, node);
    }
  }

  /**
   * 拆荧光笔。只拆**检索打的那一笔**（`bz-diary-hl-on`）——原文里作者自己写的 `==高亮==`
   * 经 inlineMd 渲染出来也是 `mark`，无差别拆会把全册手写高亮无声拆光。
   */
  private clearMarks(): void {
    if (!this.root) return;
    this.root.querySelectorAll<HTMLElement>('[data-orig]').forEach((el) => {
      el.innerHTML = el.dataset.orig || '';
      delete el.dataset.orig;
    });
    this.root.querySelectorAll('.bz-diary-page-item mark.bz-diary-hl-on').forEach((m) => {
      const p = m.parentNode;
      if (p) {
        p.replaceChild(document.createTextNode(m.textContent || ''), m);
        p.normalize();
      }
    });
  }

  private askSearch(): void {
    this.openSlip({
      title: t('放 大 镜'),
      body: t('要找哪个词？命中的日记替你订成一册，翻着看就够。'),
      input: { placeholder: t('比如：雨、猫、游戏……') },
      ok: t('订成册'),
      onSubmit: (v) => {
        if (!v) return t('写一个词嘛');
        this.runSearch(v);
        return null;
      },
    });
  }

  // ============================================================
  //  纸条（通用输入 / 确认）
  // ============================================================

  private openSlip(opt: {
    title?: string;
    body?: string;
    input?: { placeholder?: string; type?: string };
    ok?: string;
    cancelText?: string;
    danger?: boolean;
    onSubmit?: (v: string | undefined) => string | null;
  }): void {
    this.slipTitleEl.textContent = opt.title || '';
    this.slipBodyEl.innerHTML = opt.body || '';
    this.slipRowEl.innerHTML = '';
    let input: HTMLInputElement | null = null;
    if (opt.input) {
      input = document.createElement('input');
      input.className = 'bz-diary-slip-input';
      input.type = opt.input.type || 'text';
      input.placeholder = opt.input.placeholder || '';
      this.slipBodyEl.appendChild(input);
    }
    const cancel = document.createElement('span');
    cancel.className = 'bz-diary-slip-btn';
    cancel.textContent = opt.cancelText || t('算了');
    cancel.addEventListener('click', () => this.closeSlip());
    this.slipRowEl.appendChild(cancel);

    const ok = document.createElement('span');
    ok.className = `bz-diary-slip-btn bz-diary-primary${opt.danger ? ' bz-diary-danger' : ''}`;
    ok.textContent = opt.ok || t('好');
    ok.addEventListener('click', () => {
      const v = input ? input.value.trim() : undefined;
      const err = opt.onSubmit ? opt.onSubmit(v) : null;
      if (err) {
        let line = this.slipBodyEl.querySelector<HTMLElement>('.bz-diary-slip-err-line');
        if (!line) {
          line = document.createElement('div');
          line.className = 'bz-diary-slip-err bz-diary-slip-err-line';
          this.slipBodyEl.appendChild(line);
        }
        line.textContent = err;
        return;
      }
      this.closeSlip();
    });
    this.slipRowEl.appendChild(ok);
    this.slipEl.hidden = false;
    if (input) setTimeout(() => input?.focus(), 60);
  }

  private closeSlip(): void {
    if (!this.slipEl) return;
    this.slipEl.hidden = true;
  }

  private bindSlip(): void {
    this.slipEl.addEventListener('click', (ev) => {
      if (!(ev.target as HTMLElement).closest('.bz-diary-slip-paper')) this.closeSlip();
    });
    this.slipEl.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter') this.slipRowEl.querySelector<HTMLElement>('.bz-diary-slip-btn.bz-diary-primary')?.click();
    });
  }

  // ============================================================
  //  文具五项（写 / 找 / 跳 / 类）
  // ============================================================

  private doTact(name: string): void {
    switch (name) {
      case 'pencil':
        this.startWrite();
        break;
      case 'lens':
        this.askSearch();
        break;
      case 'calendar':
        this.openCal();
        break;
      case 'stickers':
        this.openAlbum();
        break;
    }
  }

  // ============================================================
  //  写作内页（ADR-0233）：点「写」在书上摊开一张素纸，正文写在这一页上
  // ============================================================

  /**
   * 摊开写作内页（原型 `.scratch/diary-quill` 的「铅笔写」）。
   *
   * 新建一篇全在这一页上——日子/时辰、正文、贴纸、落笔，四件都在纸面上，落笔直接进写层
   * （`store.addEntry` 的守卫 / 串行队列 / 同刻唯一一条都不绕）。旧弹窗那条链（`openAddDialog`
   * 与「选择类型」标签选择器）已无 UI 入口，只剩 `./ui/dialogs` 里的实现与它的单元测试。
   */
  private startWrite(): void {
    if (this.draft) {
      this.toast(t('先把这张纸写完，或揉掉'));
      this.focusWrite();
      return;
    }
    const now = new Date();
    this.draft = {
      date: `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`,
      time: `${pad2(now.getHours())}:${pad2(now.getMinutes())}`,
      tags: [],
    };
    this.wspAreaEl.value = '';
    clearDiaryDraft(this.draftVault()); // 新开一张空纸：上一张残留的稿子别再冒出来
    this.renderWspDay();
    this.renderWspTools();
    this.wspEl.hidden = false;
    /* 等这一页摆稳再落焦点（原型同款）：摆的这一拍里元素还在被 CSS 定位，
       立刻 focus 会把整本书滚进视口 */
    setTimeout(() => this.focusWrite(), 60);
  }

  /**
   * 改字（用户 2026-11-06）：把这一篇的旧字摊回写作内页，改完原地替换，不新增一条。
   * 日子与时辰锁死——改时辰等于给这篇搬家（entry 换文件名 / day 换块头甚至换文件），
   * 撞名与顺序重排不在这一条里；纸上的日戳因此不给「改日子 · 时辰」那枚小签。
   * 加密条目（密文在保险库）与影视/信/书（各有各的地方）不进这里。
   */
  private startEdit(e: WallEntry): void {
    if (e.kind !== 'diary' || e.encrypted) return;
    const filePath = e.filePath || e.filename;
    if (!filePath) {
      notice(t('找不到原文，改不了'), 'error');
      return;
    }
    if (this.draft) {
      this.toast(this.draft.edit ? t('先把这篇改完，或作罢') : t('先把这张纸写完，或揉掉'));
      this.focusWrite();
      return;
    }
    this.draft = {
      date: e.date,
      time: e.time,
      tags: [...e.tags],
      edit: {
        filePath,
        lineNumber: Number(e.lineNumber ?? 0),
        expectContent: e.content,
        originalTags: [...e.tags],
        whole: !!e.whole,
      },
    };
    this.wspAreaEl.value = e.content;
    clearDiaryDraft(this.draftVault()); // 改的是这一篇旧字，上一张没写完的稿子先让位
    this.renderWspDay();
    this.renderWspTools();
    this.setWriteMode(true);
    this.wspEl.hidden = false;
    setTimeout(() => this.focusWrite(), 60);
  }

  /**
   * 写作内页的两种态：新写（落笔 / 揉掉）与改字（改好 / 作罢）。
   * 改字态纸脚与按钮换词、日戳上的「改日子 · 时辰」收起（CSS 按 `.bz-diary-wsp-editing` 藏）。
   */
  private setWriteMode(editing: boolean): void {
    this.wspEl.classList.toggle('bz-diary-wsp-editing', editing);
    const discard = this.wspEl.querySelector<HTMLElement>('[data-wact="discard"]');
    const save = this.wspEl.querySelector<HTMLElement>('[data-wact="save"]');
    const pageno = this.wspEl.querySelector<HTMLElement>('.bz-diary-wsp-pageno');
    if (discard) discard.textContent = editing ? t('作罢') : t('揉掉');
    if (save) save.textContent = editing ? t('改好') : t('落笔');
    if (pageno) pageno.textContent = editing ? t('— 旧字重写 —') : t('— 新的一页 —');
    this.wspAreaEl.placeholder = editing ? '' : t('笔递给你了，写吧……');
  }

  private focusWrite(): void {
    const ta = this.wspAreaEl;
    ta.focus();
    ta.setSelectionRange(ta.value.length, ta.value.length);
  }

  /** 日戳（与正文日戳同源）+ 「改日子 · 时辰」小签 */
  private renderWspDay(): void {
    const d = this.draft;
    if (!d) return;
    this.wspDayEl.innerHTML = writeDaystampHTML(d.date);
  }

  /**
   * 贴纸（标签）chips：口径与写日记弹窗同源（`getSortedTagsForAddDialog`，不含「加密」），
   * 展开过的二级标签在此已是叶子名。选中态走 `bz-diary-on`。
   */
  private renderWspTools(): void {
    const picked = new Set(this.draft?.tags || []);
    const chips = getSortedTagsForAddDialog()
      .map(
        (t) =>
          `<span class="bz-diary-wsp-chip${picked.has(t) ? ' bz-diary-on' : ''}" data-tag="${escapeHtml(
            t
          )}">${getTagEmoji(t)} ${escapeHtml(t)}</span>`
      )
      .join('');
    this.wspToolsEl.innerHTML =
      `<span class="bz-diary-wsp-media" title="${t('从本机选照片 / 录音 / 视频，放进 vault 里引用')}">${t('＋ 贴一件')}</span>` +
      chips;
  }

  private bindWrite(): void {
    this.wspAreaEl.addEventListener('input', () => this.scheduleDraftSave());
    this.wspEl.addEventListener('click', (ev) => {
      const t = ev.target as HTMLElement;
      if (t.closest('.bz-diary-wsp-datebtn')) {
        this.openCal('write');
        return;
      }
      if (t.closest('.bz-diary-wsp-media')) {
        this.pickMedia();
        return;
      }
      const chip = t.closest<HTMLElement>('.bz-diary-wsp-chip');
      if (chip) {
        this.toggleDraftTag(chip);
        return;
      }
      const act = t.closest<HTMLElement>('[data-wact]');
      if (!act) return;
      if (act.dataset.wact === 'discard') this.discardWrite();
      else if (act.dataset.wact === 'save') void this.saveWrite();
    });
  }

  private toggleDraftTag(chip: HTMLElement): void {
    const d = this.draft;
    const tag = chip.dataset.tag || '';
    if (!d || !tag) return;
    /* 整篇无头行的原生日记：写层拒改它的标签（ADR-0286），纸上也不让点 */
    if (d.edit?.whole) {
      this.toast(t('原生日记只改字，不换贴纸'));
      return;
    }
    const i = d.tags.indexOf(tag);
    if (i >= 0) d.tags.splice(i, 1);
    else d.tags.push(tag);
    chip.classList.toggle('bz-diary-on', i < 0);
    this.scheduleDraftSave();
  }

  /** 揉掉这张纸。写过的字不静默丢：有正文先问一句（纸条层，本域自己的确认件）。
   *  改字态是「作罢」：原文还在册上，作罢只是这次改动白费。 */
  private discardWrite(): void {
    if (!this.draft) return;
    const editing = !!this.draft.edit;
    if (this.saving) {
      this.toast(editing ? t('正在改，等一下') : t('正在落笔，等一下')); // 落笔在途时揉掉＝条目照样写进去，语义被否
      return;
    }
    if (this.wspAreaEl.value.trim()) {
      this.openSlip({
        title: editing ? t('这篇还没改好') : t('这张纸还没落笔'),
        body: editing ? t('作罢就白改了，原文还在册上。') : t('揉掉就没了。'),
        ok: editing ? t('作罢') : t('揉掉'),
        cancelText: editing ? t('接着改') : t('接着写'),
        danger: true,
        onSubmit: () => {
          this.closeSlip();
          this.dropWrite();
          return null;
        },
      });
      return;
    }
    this.dropWrite();
  }

  /* ==================== 草稿留存（2026-11-15）====================
   * 「先收着」原先只是不销毁 DOM，强制关闭 Obsidian 后字就随内存态没了。现在每个输入停顿、
   * 收起书、卸载都同步落一份 localStorage（按库分键），落笔 / 揉掉立刻删键。
   * 存的是明文临时稿，与日记条目的加密写层互不相干，也不进册子数据文件。 */
  private draftVault(): string {
    try {
      const base = vaultBasePathOf(getApp());
      if (base) return base;
    } catch {
      /* app 尚未注入（少见） */
    }
    // 移动端拿不到绝对路径时退回库名（2026-11-15 发版 review）：空串会让所有库共用一个
    // 裸键，A 库没写完的稿子跑到 B 库去。拿不到库名才退回裸键——总比不存强。
    try {
      const name = getApp().vault.getName();
      if (name) return `name:${name}`;
    } catch {
      /* 同上 */
    }
    return '';
  }

  private cancelDraftSave(): void {
    if (this.draftSaveTimer !== null) {
      clearTimeout(this.draftSaveTimer);
      this.draftSaveTimer = null;
    }
  }

  /** 切后台 / 页面被隐藏时立刻落一次（移动端定时器会被挂起，等不到 800ms 防抖） */
  private onDraftVisibility = (): void => {
    if (typeof document === 'undefined' || document.visibilityState === 'hidden') this.persistDraft();
  };

  private bindDraftVisibility(): void {
    if (this.draftVisibilityBound || typeof document === 'undefined') return;
    this.draftVisibilityBound = true;
    document.addEventListener('visibilitychange', this.onDraftVisibility);
  }

  private unbindDraftVisibility(): void {
    if (!this.draftVisibilityBound || typeof document === 'undefined') return;
    this.draftVisibilityBound = false;
    document.removeEventListener('visibilitychange', this.onDraftVisibility);
  }

  private scheduleDraftSave(): void {
    // 连续敲字一直不停顿的话，纯尾沿防抖会一次都不落盘（2026-11-15 发版 review）：
    // 距「最早那笔没落盘的字」超过 4 秒就先写一次，最坏丢字从「整段」回到「几秒」。
    const now = Date.now();
    if (!this.draftDirtySince) this.draftDirtySince = now;
    this.cancelDraftSave();
    if (now - this.draftDirtySince >= 4000) {
      this.draftDirtySince = 0;
      this.persistDraft();
      return;
    }
    this.draftSaveTimer = setTimeout(() => {
      this.draftSaveTimer = null;
      this.draftDirtySince = 0;
      this.persistDraft();
    }, 800);
  }

  private persistDraft(): void {
    const d = this.draft;
    if (!d) return; // 新控制器还没摊纸：不能拿空态把上一轮的稿子清掉
    const text = this.wspAreaEl?.value ?? '';
    const vault = this.draftVault();
    if (!text.trim()) {
      clearDiaryDraft(vault);
      return;
    }
    writeDiaryDraft(vault, {
      text,
      date: d.date,
      time: d.time,
      tags: [...d.tags],
      edit: d.edit ? { ...d.edit, originalTags: [...d.edit.originalTags] } : undefined,
      savedAt: Date.now(),
    });
  }

  /** 重开日记本：把上次没写完的那张纸连同日子、时辰、贴纸一起摊回来 */
  private restoreDraft(): void {
    if (this.draft) return; // 内存里这张更新，不让磁盘旧稿盖掉
    const saved = readDiaryDraft(this.draftVault());
    if (!saved) return;
    this.draft = {
      date: saved.date,
      time: saved.time,
      tags: [...saved.tags],
      edit: saved.edit ? { ...saved.edit, originalTags: [...saved.edit.originalTags] } : undefined,
    };
    this.wspAreaEl.value = saved.text;
    this.renderWspDay();
    this.renderWspTools();
    this.setWriteMode(!!saved.edit);
    this.wspEl.hidden = false;
  }

  /** 恢复出来的「改字」草稿，目标行可能已经漂了（同步 / 另一窗口在前面增删过条目）：
   *  按当前册子的同一条正文重取行号；连正文都找不到了就转成「新写」——字留着，
   *  别把用户锁死在「未能在日记数据中定位该条目」上（2026-11-15 发版 review）。 */
  private resyncDraftEdit(): void {
    const d = this.draft;
    if (!d?.edit) return;
    const ed = d.edit;
    const hit = this.entries.find((e) => e.filePath === ed.filePath && e.content === ed.expectContent);
    if (hit) {
      const n = Number(hit.lineNumber ?? 0);
      if (n > 0) ed.lineNumber = n;
      return;
    }
    d.edit = undefined;
    this.setWriteMode(false);
    notice(t('原来那篇找不到了，这张纸改成新写一篇'), 'warning');
  }

  private dropWrite(): void {
    this.cancelDraftSave();
    clearDiaryDraft(this.draftVault());
    this.draft = null;
    this.wspAreaEl.value = '';
    this.wspEl.hidden = true;
    this.setWriteMode(false); // 纸收走即回「新写」措辞：下一张纸不该带着上一张的「改好」
    /* 写作期间被让路的视口变化（软键盘）在这里补一次排：走同一条防抖回刷，
       与「落笔」那次 `diary:entry-added` 的刷新合并成一次，不各排一遍整册 */
    if (this.resizePending) {
      this.resizePending = false;
      this.scheduleRelayout();
    }
  }

  /**
   * 落笔：正文、日子时辰、贴纸一并进写层（`store.addEntry`）。返回是否真写进去了。
   *
   * 落完之后只翻回第 0 页——新条目就是最新那一篇，而 `diary:entry-added` 的域事件会安排
   * 一次防抖回刷把这一篇排进册子（此处不抢着重排，免得同一拍排两遍整册）。
   *
   * 写盘在途时把纸面锁住（`readOnly` + 「揉掉」让路）：`await` 期间用户接着敲的字，
   * 会在成功那一刻被 `dropWrite()` 连纸一起清掉——条目已经落盘，那段字却没人收，静默丢。
   */
  private async saveWrite(): Promise<boolean> {
    const d = this.draft;
    if (!d || this.saving) return false;
    const text = this.wspAreaEl.value.trim();
    if (!text) {
      this.toast(d.edit ? t('改成一个字都不剩，就先作罢吧') : t('一个字都没写呢'));
      this.focusWrite();
      return false;
    }
    this.saving = true;
    this.wspAreaEl.readOnly = true;
    try {
      /* 改字：原地替换那一条，不新增；日子时辰不动 */
      if (d.edit) {
        const saved = await this.saveEdit(text);
        if (!saved) return false;
        this.dropWrite();
        this.toast(t('改好了'));
        return true;
      }
      const created = await addEntry(d.date, d.time, d.tags.length ? d.tags : ['日记'], text);
      this.dropWrite();
      /* 立刻回册首、且新内容就在眼前（ADR-0259 决策 8）：这一篇已经落盘，
         就地转成墙条目插到内存首位、当场重排落第 0 页——不等那次 400ms 防抖回刷
         （等它跑起来时，人正对着一张旧页面发愣，「刚写的在哪儿」这一问就出来了）。
         回刷落地时 `loadEntries` 整体替换 `entries`，这一份影子不会留下第二份。 */
      const entry = wallEntryOfDiary(created);
      const at = this.entries.findIndex((e) => cmpEntryDesc(entry, e) < 0);
      if (at < 0) this.entries.push(entry);
      else this.entries.splice(at, 0, entry);
      if (this.entries[0] === entry) {
        this.pendingHome = true;
        this.relayout({ volume: 1, page: 0 });
      } else {
        /* 倒写旧日子：这一篇不在册首，回册首等于写完看不见自己刚写的。
           落它所在的那一卷那一页，并把事件回刷的「回首页」撤掉（那会把刚落的人带走）。 */
        this.pendingHome = false;
        const vols = this.planVolumes();
        const idx = this.visibleEntries().findIndex((e) => e.id === entry.id);
        const vol = volumeOf(vols, idx);
        this.relayout(vol > 0 ? { volume: vol, eid: entry.id } : { volume: 1, page: 0 });
      }
      this.toast(t('记下了，盖个章'));
      return true;
    } catch (e) {
      // 守卫拒写 / 读盘失败的人话通知已由写层发出，这里只兜底其余异常
      if (!isUnparsedRefusal(e) && !isDiaryReadFailure(e)) {
        console.error('落笔失败:', e);
        notice(this.draft?.edit ? t('没改成：{msg}', { msg: e instanceof Error ? e.message : String(e) }) : t('落笔没成：{msg}', { msg: e instanceof Error ? e.message : String(e) }), 'error');
      }
      return false;
    } finally {
      this.saving = false;
      this.wspAreaEl.readOnly = false;
    }
  }

  /**
   * 落「改好」：贴纸有变先写标签（它只换头行，不动正文与行号），再写正文。
   * 正文冲突（这篇在别处刚被改过、册子还没刷新）→ 弹一张纸问：
   * 「先不改」留在纸上，还是「以册子为准」盖掉那边。返回是否真的改成了。
   */
  private async saveEdit(text: string): Promise<boolean> {
    const d = this.draft;
    const ed = d?.edit;
    if (!d || !ed) return false;
    const loc = {
      filename: ed.filePath,
      filePath: ed.filePath,
      date: d.date,
      time: d.time,
      lineNumber: ed.lineNumber,
      tags: d.tags,
    };
    const match = buildLocatorPredicateFor(d.date, loc);
    /* 整篇无头行的原生日记：写层拒改标签（ADR-0286），纸上也不许点——这里再兜一道 */
    const tagsChanged = !ed.whole && d.tags.join('\u0000') !== ed.originalTags.join('\u0000');
    const write = (force: boolean) =>
      updateDiaryContent(d.date, match, text, {
        filePath: ed.filePath,
        expectContent: ed.expectContent,
        force,
      });
    let hit: Awaited<ReturnType<typeof updateDiaryContent>> = null;
    try {
      hit = await write(false);
    } catch (err) {
      if (!isDiaryContentConflict(err)) throw err;
      const choice = await openFlowDialog({
        title: t('这篇在别处刚改过'),
        className: 'bz-diary-flow-dialog',
        message: t('磁盘上的字和册子里看到的不一样了。要以册子里的这份为准，盖掉那边的改动吗？'),
        actions: [
          { label: t('先不改'), value: 'cancel' },
          { label: t('以册子为准'), value: 'overwrite', cta: true, danger: true },
        ],
      });
      if (choice !== 'overwrite') return false;
      hit = await write(true);
    }
    if (!hit) {
      notice(t('未能在日记数据中定位该条目，这次没改'), 'error');
      return false;
    }
    /* 贴纸放在正文之后：正文冲突时若先写贴纸，会出现「说了先不改、贴纸却换了」的假同步。
       正文行数变了块行号会重算，用返回条目的新行号定位（entry 恒 0）。 */
    if (tagsChanged) {
      const after = { ...loc, lineNumber: hit.lineNumber };
      const updated = await updateDiaryTags(d.date, buildLocatorPredicateFor(d.date, after), d.tags, {
        filePath: ed.filePath,
      });
      if (!updated) notice(t('字改好了，贴纸没换成'), 'error');
    }
    return true;
  }

  // ============================================================
  //  内页媒体：从本机挑一件，写进 vault，正文里留一条 `![[名字]]`
  // ============================================================

  /**
   * 唤起系统文件选择器。`<input type=file>` 挂在 body 上再点（仓内既有先例
   * `core/path-picker.ts`）：游离节点在部分 WebView 里不保证唤起；settle 后自己摘掉。
   */
  private pickMedia(): void {
    if (!this.draft) return;
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = PICK_MEDIA_ACCEPT;
    input.multiple = true;
    input.style.display = 'none'; // 只是容器，不参与布局（行为性隐藏，非视觉样式）
    const cleanup = (): void => input.remove();
    input.addEventListener('change', () => {
      const files = Array.from(input.files || []);
      cleanup();
      void this.importMedia(files);
    });
    // 用户取消选择时不会触发 change：挂一拍兜底把节点摘掉，免得每点一次多一个游离 input
    input.addEventListener('cancel', cleanup);
    document.body.appendChild(input);
    input.click();
  }

  private async importMedia(files: File[]): Promise<void> {
    if (!files.length) return;
    const app = this.app();
    const maxBytes = MEDIA_PICK_MAX_MB * 1024 * 1024;
    const done: string[] = [];
    const tooBig: string[] = [];
    const failed: string[] = [];
    for (const f of files) {
      if (f.size > maxBytes) {
        tooBig.push(f.name);
        continue;
      }
      try {
        this.insertMediaRef(await writePickedMedia(app, f));
        done.push(f.name);
      } catch (e) {
        console.warn('[diary] 媒体放进 vault 失败：', f.name, e);
        failed.push(f.name);
      }
    }
    /* 三类结果分开说：超限是「这件太大」，写失败是「盘上没写成」，两件事的下一步不一样 */
    if (tooBig.length) notice(t('超过 {mb}MB，没放进册子：{names}', { mb: MEDIA_PICK_MAX_MB, names: tooBig.join('、') }), 'warning');
    if (failed.length) notice(t('这些写盘没成：{names}', { names: failed.join('、') }), 'error');
    if (done.length) {
      notice(t('放进册子 {n} 件', { n: done.length }), tooBig.length || failed.length ? 'warning' : 'success');
    }
  }

  /** 在光标处插一条媒体引用（自占一行：省得排成「字![[图]]字」那种不成块的样子） */
  private insertMediaRef(name: string): void {
    const ta = this.wspAreaEl;
    const ref = `![[${name}]]`;
    const start = ta.selectionStart ?? ta.value.length;
    const end = ta.selectionEnd ?? start;
    const before = ta.value.slice(0, start);
    const after = ta.value.slice(end);
    const lead = before && !before.endsWith('\n') ? '\n' : '';
    const block = `${lead}${ref}\n`;
    ta.value = before + block + after;
    const caret = before.length + block.length;
    ta.setSelectionRange(caret, caret);
    ta.focus();
    // 程序化改正文不会触发 input：不补这一拍，插完图就强杀的话草稿里没有这行引用
    this.scheduleDraftSave();
  }

  // ============================================================
  //  火漆密码框（域内自绘）+ 解锁守卫
  // ============================================================

  private bindPass(): void {
    this.passEl.addEventListener('click', (ev) => {
      const t = ev.target as HTMLElement;
      const btn = t.closest<HTMLElement>('.bz-diary-pass-btn');
      if (!btn || !this.passSettle) return;
      if (btn.dataset.pact === 'cancel') {
        this.closePass(false);
        return;
      }
      void this.submitPass();
    });
    // 回车提交（与纸条层同口径：Enter = 主行动）
    this.passInputEl.addEventListener('keydown', (ev) => {
      if (ev.key !== 'Enter' || !this.passSettle) return;
      ev.preventDefault();
      void this.submitPass();
    });
  }

  private closePass(ok: boolean): void {
    const settle = this.passSettle;
    this.passSettle = null;
    this.passEl.hidden = true;
    this.passInputEl.value = '';
    this.passErrEl.textContent = '';
    if (settle) settle(ok);
  }

  private async submitPass(): Promise<void> {
    const pw = this.passInputEl.value;
    if (!pw) {
      this.passErrEl.textContent = t('先填主密码');
      return;
    }
    const { getSafeManager } = (await import('../encrypt')) as typeof import('../encrypt');
    const safe = getSafeManager();
    let ok = false;
    try {
      ok = await safe.unlock(pw);
    } catch {
      ok = false;
    }
    if (!ok) {
      // 不对就留在框里让人重输（密文没被动过，重输没有代价）
      this.passErrEl.textContent = t('主密码不对，再来一次');
      this.passInputEl.select();
      return;
    }
    this.closePass(true);
  }

  /**
   * 动保险箱前的解锁守卫：已解锁直接放行，否则弹本域的火漆密码框。
   * 原型那个演示用假密码框不搬（ui.ts 头部注记）；校验一律走真保险箱，
   * 本域只收字符串、不碰密码学、不存明文。
   */
  private async ensureUnlocked(): Promise<boolean> {
    let safe: Awaited<ReturnType<typeof import('../encrypt')['getSafeManager']>>;
    try {
      const mod = (await import('../encrypt')) as typeof import('../encrypt');
      safe = mod.getSafeManager();
    } catch (err) {
      // 保险箱没起来（旧评审壳（已退役）里常见）：说清原因，别静默吞掉动作
      notice(t('保险箱暂不可用：{msg}', { msg: err instanceof Error ? err.message : String(err) }), 'error');
      return false;
    }
    if (safe.unlocked) return true;
    if (this.passSettle) return false; // 已在等输入
    // 保险库还没有主密码：日记不能自己造一把。三域共用同一块首设面板——
    // 本域的火漆框只认 unlock()，清单不存在时输什么都解不开，不能当首设入口。
    let exists = true;
    try {
      exists = await safe.exists();
    } catch {
      exists = true; // 判断不了就照常走验证路径，别把已有密码的人挡在首设屏前
    }
    if (!exists) return this.ensureFirstSetup(safe);
    return new Promise<boolean>((resolve) => {
      this.passSettle = resolve;
      this.passErrEl.textContent = '';
      this.passInputEl.value = '';
      this.passEl.hidden = false;
      this.passInputEl.focus();
    });
  }

  /**
   * 首设：弹三域共用的那块面板（core/ui/setup-screen），与保险库、密码本一字不差。
   * 成功后清单已经建好且处于解锁态，调用方接着做它原本要做的事即可。
   */
  private ensureFirstSetup(
    safe: Awaited<ReturnType<typeof import('../encrypt')['getSafeManager']>>
  ): Promise<boolean> {
    return new Promise<boolean>((resolve) => {
      let su: ReturnType<typeof uiSetupScreen>;
      su = uiSetupScreen({
        title: t('设置主密码'),
        action: t('设置并解锁'),
        onSubmit: async (pw) => {
          const ok = await safe.unlock(pw);
          if (!ok) throw new Error(t('设置失败：无法写入清单，请检查磁盘空间后重试'));
          su.close();
          notice(t('密码已设置，数据已加密'), 'success');
          resolve(true);
        },
        onCancel: () => resolve(false),
      });
      topifyZ(su.el); // ADR-0067：一次性弹窗，创建即显示即发号
      document.body.appendChild(su.el);
      // 焦点：元素挂载后再聚焦才生效；移动端 WebView 需二次聚焦才弹键盘
      su.focus();
      setTimeout(() => su.focus(), 150);
    });
  }

  private bindTools(): void {
    this.bindSheet();
    /* 案头文具贴着书的下沿：桌面靠鼠标压到书底那一条浮出来；≤720px 由 CSS 直接常驻 */
    this.toolsEl.addEventListener('click', (ev) => {
      const tl = (ev.target as HTMLElement).closest<HTMLElement>('[data-tact]');
      if (tl) this.doTact(tl.dataset.tact || '');
    });
    this.refreshBookRect();
    document.addEventListener('mousemove', this.onMouseMove);
    document.addEventListener('mouseleave', this.onMouseLeave);
    /* 触屏没有 hover：「抽出册页索引」那句提示进来先亮 4 秒 */
    if (typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(hover: none)').matches) {
      const eh = this.root?.querySelector<HTMLElement>('.bz-diary-eb-hint');
      if (eh) {
        eh.classList.add('bz-diary-peek');
        setTimeout(() => eh.classList.remove('bz-diary-peek'), 4000);
      }
    }
    this.edgeEl.addEventListener('click', () => {
      /* 书口有 8px 露在书页之外（写作内页只盖书页那一块），草稿在纸上时这道口子也得堵上 */
      if (this.writeGuard()) return;
      this.openIndexSheet();
    });
  }

  private onMouseMove = (ev: MouseEvent): void => {
    if (this.toolsRaf) return;
    const x = ev.clientX;
    const y = ev.clientY;
    this.toolsRaf = requestAnimationFrame(() => {
      this.toolsRaf = 0;
      /* 弹层开着的时候不凑热闹 */
      if (!this.lightboxEl.hidden || !this.sheetEl.hidden || !this.slipEl.hidden) {
        this.setToolsShown(false);
        return;
      }
      if (!this.bookRect) this.refreshBookRect();
      const r = this.bookRect;
      if (!r) return;
      this.setToolsShown(y > r.bottom - 48 && y < r.bottom + 112 && x > r.left - 70 && x < r.right + 70);
    });
  };

  private onMouseLeave = (): void => this.setToolsShown(false);

  private setToolsShown(on: boolean): void {
    if (on === this.toolsShown) return;
    this.toolsShown = on;
    this.toolsEl.classList.toggle('bz-diary-show', on);
  }

  /** 书在屏幕上的位置：只在窗口尺寸变化时刷新，别每帧量（原来鼠标一动就强制一次整页布局） */
  private refreshBookRect(): void {
    if (!this.bookEl) return;
    this.bookRect = this.bookEl.getBoundingClientRect();
  }

  // ============================================================
  //  纸上的小提示
  // ============================================================
  /* 「那年今日」明信片已按用户要求整件退役（连同 checkOnThisDay 与其「展信」跳页）：
     它和引导便签一样是开册就往桌上摆的非请求物件，与「只要日记本本身」冲突。 */

  private toast(msg: string): void {
    if (!this.toastEl) return;
    this.toastEl.textContent = msg;
    this.toastEl.hidden = false;
    this.toastEl.classList.remove('bz-diary-out');
    if (this.toastTimer !== null) clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => {
      this.toastEl.classList.add('bz-diary-out');
      setTimeout(() => {
        if (!this.toastEl) return;
        this.toastEl.hidden = true;
        this.toastEl.classList.remove('bz-diary-out');
      }, 420);
    }, 2400);
  }

  // ============================================================
  //  数据：加载 / 回刷 / 订阅
  // ============================================================

  private app(): App {
    return getApp();
  }

  /** 让位首帧：rAF 后再落一拍 setTimeout，等面板画出来再读盘/整册排版 */
  private afterPaint(): Promise<void> {
    return new Promise((resolve) => {
      if (typeof requestAnimationFrame !== 'function' || document.hidden) {
        setTimeout(resolve, 0);
        return;
      }
      requestAnimationFrame(() => setTimeout(resolve, 0));
    });
  }

  /** 重新读盘 + 重排当前这一卷（事件回刷路径；保阅读位置） */
  private async loadAndRelayout(): Promise<void> {
    await this.loadEntries(false);
    /* 读盘在途时可能已经按 Esc 收起（2026-12-24 QQ 群反馈：收起后再排，整页会挪到书外，
       还被 bookFresh 记成好书喂给下次快路）。数据已经读进内存，留着给下次 show 的慢路用。 */
    if (this.root?.style.display !== 'flex') return;
    this.relayout({ keepRatio: true, volume: this.volIndex + 1 });
    this.startBackgroundFill();
  }

  /**
   * 读盘。`allowCache`：开册路径命中预热/上次刷新后的缓存秒开；
   * 刷新/写后回刷/重试一律先作废回源（保持「每次刷新即读盘」语义，不赌缓存失效是否触发）。
   *
   * ADR-0259：开册读到**第 1 卷收卷**为止（比容量略多的有界读，多读一两窗），
   * 这本书才算「整」——否则第一册会缺它自己那几个月后面的条目。剩下的一律后台续读。
   */
  private async loadEntries(allowCache: boolean): Promise<void> {
    try {
      if (allowCache) {
        this._allowCacheNext = false;
      } else {
        invalidateWallCache();
      }
      // 取副本：数据层那个数组是「这一轮已读的墙」，UI 会往里并加密条目/过滤，别写回缓存
      this.entries = [...(await loadWallEntries(this.app()))];
      this.hasMore = wallHasMore(this.app());
      /* 读到第 1 卷收卷（看到第 2 卷为止）：页面上这一卷必须是完整的一卷。
         加密册例外：那一刻加密条目还没 `mergeEncryptedEntries()`，`visibleEntries()` 是空集，
         `firstVolumeClosedAt` 恒 -1——照旧读下去会把整个日记库读完（大库进加密册直接卡住）。
         加密册的条目本来就由 `loadEncryptedEntries()` 全量并入内存，不需要这段有界续读。 */
      const cap = wallWindowSize();
      if (this.filterTag !== ENCRYPT_TAG) {
        for (let guard = 0; this.hasMore && guard < 64; guard++) {
          if (firstVolumeClosedAt(this.visibleEntries().map((e) => e.date), cap) >= 0) break;
          const added = await loadMoreWallEntries(this.app());
          if (!added.length) break;
          this.entries.push(...added);
          this.hasMore = wallHasMore(this.app());
        }
      }
      if (this.entries.length) this.entries.sort((a, b) => cmpEntryDesc(a, b));
      this._loadError = null;
    } catch (e) {
      this.entries = [];
      this.hasMore = false;
      this._loadError = e instanceof Error ? e.message : String(e);
      notice(t('加载日记失败：{msg}', { msg: this._loadError }), 'error');
    }
    // 保险箱已解锁：一并并入加密日记（幂等；上锁态不可见）
    await this.mergeEncryptedEntries();
    if (this._loadError) this.fallbackEl.hidden = false;
    else this.fallbackEl.hidden = true;
  }

  /**
   * 后台把剩下的日子读完（ADR-0259 决策 3）。读完只让索引 / 检索 / 台历的覆盖面变大，
   * **不重排书页**——用户当年否掉的就是「书自己变厚」。唯一的例外见 `syncEntriesFromStream`。
   */
  private startBackgroundFill(): void {
    if (!this.hasMore || this.filling) return;
    const app = this.app();
    const token = this.loadToken;
    this.filling = true;
    void fillWallEntries(app)
      .then(() => {
        /* 先复位再让位：token 换了（收起又重开）时这一轮的结果没人要，但重入闸必须松掉 */
        this.filling = false;
        if (this.loadToken !== token) {
          /* 那一轮新的开册来要续读时被这道闸挡掉了（它还开着门），这里替它补一次：
             否则本会话的索引永远停在卷一，人还以为目录就这么多 */
          if (this.root?.style.display === 'flex' && this.hasMore) this.startBackgroundFill();
          return;
        }
        void this.syncEntriesFromStream();
      })
      .catch(() => {
        this.filling = false;
      });
  }

  /**
   * 后台读完 → 把 `entries` 换成数据层的全量，重算分卷（此时只有最旧那一卷可能变），
   * 索引 / 检索 / 台历当场变完整。
   *
   * 例外：人正停在第 1 卷、且这一卷的**卷尾**因为读到了更旧的同月条目而变长时，
   * 这一卷本身先前是不完整的——它得把自己那几个月补齐。只在「还停在开头、纸上没草稿」时补排，
   * 人已经翻到别处就留到下次开册重排（不当着人的面把册子换掉）。
   */
  private async syncEntriesFromStream(): Promise<void> {
    if (this.root?.style.display !== 'flex' || this._loadError) return;
    try {
      const fresh = await loadWallEntries(this.app()); // 命中缓存，不再读盘
      if (this.root?.style.display !== 'flex') return; // 在途时已收起：不落地、不重排
      this.entries = [...fresh];
    } catch {
      return;
    }
    this.hasMore = wallHasMore(this.app());
    await this.mergeEncryptedEntries();
    if (this.root?.style.display !== 'flex') return; // 合并加密条目也在等：收起态不再往下排
    const before = this.volumes[this.volIndex];
    this.planVolumes();
    const after = this.volumes[this.volIndex];
    if (this.volIndex !== 0 || !before || !after || before.end === after.end) return;
    if (this.hasDraft()) {
      this.bookFresh = false; // 纸上有草稿：不动书，下次开册重排
      return;
    }
    if (this.cursor === 0) this.relayout({ volume: 1, page: 0 });
    else this.bookFresh = false;
  }

  /**
   * 并入加密日记（保险箱已解锁时）。内容随密文一起在内存里，媒体段照常切出来——
   * 纸面直接摊明文（render 层不再分红信封），媒体由 `mountEncryptedMediaVisible` 按需解密。
   */
  private async mergeEncryptedEntries(): Promise<void> {
    try {
      if (!isUnlocked()) return;
      const encrypted = await loadEncryptedEntries();
      if (!encrypted.length) return;
      const existingIds = new Set(this.entries.filter((e) => e.noteId).map((e) => e.noteId));
      const added: WallEntry[] = [];
      for (const e of encrypted) {
        if (!e.noteId || existingIds.has(e.noteId)) continue;
        existingIds.add(e.noteId);
        /* 系统标签「加密」不进食标签：它是分类册的入口记号，不是用户贴的分类；
           带进纸面就会在条目头上印一枚「加密」签（2026-11-06 用户拍板不当内容展示）。 */
        const shownTags = e.tags.filter((t) => t !== ENCRYPT_TAG);
        if (!shownTags.length) shownTags.push('日记');
        added.push({
          date: e.date,
          time: e.time,
          tags: shownTags,
          emoji: shownTags.map((t) => getTagEmoji(t)).join(''),
          content: e.content,
          text: stripMediaLinks(e.content),
          media: extractMedia(e.content, DIARY_DIRECTORY),
          segments: extractSegments(e.content),
          filename: e.filename,
          filePath: e.filePath,
          lineNumber: e.lineNumber,
          id: e.id,
          noteId: e.noteId,
          encrypted: true,
          extra: e.extra,
          kind: 'diary',
        });
      }
      if (!added.length) return;
      this.entries.push(...added);
      this.entries.sort((a, b) => {
        const dateCmp = b.date.localeCompare(a.date);
        return dateCmp !== 0 ? dateCmp : b.time.localeCompare(a.time);
      });
    } catch {
      /* 加密域未初始化/设置未注入：视为无加密条目（降级链，不阻断） */
    }
  }

  /** 写链路五通道 + 保险箱锁态 + 引用同步：域事件防抖回刷整册 */
  private subscribeEvents(): void {
    if (this._subs.length) return;
    const chs = [
      'diary:entry-added',
      'diary:tags-changed',
      'diary:content-changed',
      'diary:entry-deleted',
      'diary:entry-decrypted',
      'diary:encrypted-purged',
    ] as const;
    for (const ch of chs) {
      this._subs.push(
        onDomainEvent(ch, () => {
          if (this.root?.style.display !== 'flex') return;
          /* 批量解密自己会在循环末尾整读重排：这批聚合事件不再触发一轮防抖重读 */
          if (ch === 'diary:entry-decrypted' && this.batchDecrypting) return;
          /* 新落一篇 → 这一轮回刷落册首（最新那篇就在第 0 页）；其余通道（含改字）保阅读位置 */
          this.scheduleRelayout(ch === 'diary:entry-added');
        })
      );
    }
    this._subs.push(
      // 设置面板改了「收录影院/收录书库」：数据聚合变了，必须重读重排（不只是重排）
      onDomainEvent('diary:display-changed', () => {
        if (this.root?.style.display !== 'flex') return;
        void this.loadAndRelayout();
      })
    );
    this._subs.push(
      onDomainEvent<{ unlocked: boolean }>('encrypt:unlock-changed', (evt) => {
        if (this.root?.style.display !== 'flex') return;
        this.encMediaCache.clear();
        if (!evt || !evt.unlocked) {
          // 上锁：加密条目实时不可见，加密书签与明文一起收走
          if (this.filterTag === ENCRYPT_TAG) this.filterTag = null;
          /* 搜索册也一并退掉（发版前置 review 第 3 条）：否则 resetFilterTab 收走了书签「取下」入口，
             searchKw 却在、重排仍按搜索词——册子和高亮都在，用户却点不到入口退回全本。 */
          this.searchKw = null;
          this.resetFilterTab();
          this.entries = this.entries.filter((e) => !e.encrypted);
          void this.loadAndRelayout();
        } else if (this.enteringEncryptAlbum) {
          /* 正在进加密册：本函数解锁后会自己合并 + 重排，这一轮让位（否则先按旧 filterTag 排一遍） */
        } else {
          void this.loadAndRelayout();
        }
      })
    );
    /* 引用同步：册子开着时条目文件改名/删除 → 内存条目与 diaryDataMap 键同步（不落盘） */
    this._subs.push(
      onDomainEvent<{ oldPath: string; newPath: string }>('vault:md-renamed', (evt) => {
        const oldPath = evt?.oldPath || '';
        const newPath = evt?.newPath || '';
        if (!oldPath || !newPath || oldPath === newPath) return;
        if (this.root?.style.display !== 'flex' || !inWallDirs(oldPath)) return;
        const movedOut = !inWallDirs(newPath);
        if (movedOut) dropDiaryMapPath(oldPath);
        else rekeyDiaryMapPath(oldPath, newPath);
        let touched = false;
        for (const e of this.entries) {
          if (e.filePath !== oldPath) continue;
          touched = true;
          if (movedOut) continue;
          e.filePath = newPath;
          if (e.filename === oldPath) e.filename = newPath;
        }
        if (movedOut) this.entries = this.entries.filter((e) => e.filePath !== oldPath);
        if (movedOut || touched) this.relayout({ keepRatio: true, volume: this.volIndex + 1 });
      })
    );
    this._subs.push(
      onDomainEvent<{ path: string }>('vault:md-deleted', (evt) => {
        const path = evt?.path || '';
        if (!path) return;
        if (this.root?.style.display !== 'flex' || !inWallDirs(path)) return;
        const hadMap = dropDiaryMapPath(path);
        const before = this.entries.length;
        this.entries = this.entries.filter((e) => e.filePath !== path);
        if (hadMap || this.entries.length !== before) this.relayout({ keepRatio: true, volume: this.volIndex + 1 });
      })
    );
  }

  private unsubscribeEvents(): void {
    this._subs.forEach((off) => off());
    this._subs = [];
  }

  /** vault modify/create 回刷（纯外部变更：其他工具写入条目文件时册子也要跟上）。
   *  **只认 `.md`**：册子只由条目笔记排出来，而 `我的/日记/附件/` 这类媒体落点也在目录命中面内
   *  （写作内页退回落点时就会往那儿写真照片/录音）——不筛扩展名的话，贴一件媒体就换一次
   *  防抖整册重读 + 重排，用户正写着字被卡一下。 */
  private subscribeVault(): void {
    if (this._vaultRefs.length) return;
    const schedule = (p: string | undefined): void => {
      if (!p || !p.toLowerCase().endsWith('.md')) return;
      if (!inWallDirs(p)) return;
      if (this.root?.style.display !== 'flex') return;
      this.scheduleRelayout();
    };
    this._vaultRefs.push(
      this.app().vault.on('modify', (file: { path?: string }) => schedule(file?.path))
    );
    this._vaultRefs.push(
      this.app().vault.on('create', (file: { path?: string }) => schedule(file?.path))
    );
  }

  private unsubscribeVault(): void {
    for (const ref of this._vaultRefs) {
      try {
        this.app().vault.offref(ref);
      } catch {
        /* mock/异常环境：忽略 offref 失败 */
      }
    }
    this._vaultRefs = [];
  }

  /** 防抖整册回刷（域事件与 vault 变更共用；重入时后一次覆盖前一次）。
   *  `home=true`（写完一篇）：这一轮回刷必定落回册首，见 `pendingHome`。 */
  private scheduleRelayout(home = false): void {
    if (home) this.pendingHome = true;
    if (this.modifyTimer !== null) clearTimeout(this.modifyTimer);
    this.modifyTimer = setTimeout(() => {
      this.modifyTimer = null;
      if (this.root?.style.display !== 'flex') return;
      void this.loadAndRelayout();
    }, REFRESH_DEBOUNCE_MS);
  }

  // ============================================================
  //  显示 / 隐藏 / 卸载
  // ============================================================

  /**
   * 打开日记本（命令路径：ensure 后 show）。
   *
   * 两条路：
   * - **快路**（`bookFresh` + 墙缓存还新 + 保险箱锁态没变）：这一册就是上次排好的那一册
   *   （DOM 与 StPageFlip 实例都还在，`hide()` 只是 `display:none`），直接翻开——不重读、不重排、
   *   纸上没落笔的草稿原样还在。用户点名：「再次打开日记本的时候，写的内容也不会消失，
   *   也不会再重新渲染页面」。
   * - **慢路**：读到第 1 卷收卷 → 进度条 → 成册（其余后台续读）。上千篇正文走磁盘读 + 每批 10，
   *   但开册只需要读到第一册收卷为止（通常一两窗），不必等全册读完；这段时间书还是空的，
   *   桌上摆一张报进度的纸条（`showLoading`），读完换「正在装订」，成册即收。
   */
  /**
   * 未配置日记文件夹时的引导纸（复用兜底纸那张黄便签的容器，不另造浮层）：
   * 说清缺哪个文件夹 + 「设置日记文件夹」。与「配好了但册子是空的」区分开——
   * 那种情况照常开册，由册子自己的空态说话，不挂设置按钮。
   */
  private showFolderGate(): void {
    const paper = this.fallbackEl?.querySelector<HTMLElement>('.bz-diary-fb-paper');
    if (!paper) return;
    const st = folderState('diary');
    const plan = st.plan;
    // 文案只有一处真理（FOLDER_PLANS）：这里再另写一句「这本册子还没定文件夹」，改文案必漏一边
    const missing = st.missing.map((f) => f.field.label).join('、') || t('日记文件夹');
    const reco = st.missing.map((f) => f.field.reco).find((r) => !!r);
    paper.textContent = '';
    paper.classList.add('bz-diary-fb-lead');
    const title = document.createElement('div');
    title.className = 'bz-diary-fb-lead-title';
    title.textContent = plan.title;
    const desc = document.createElement('div');
    desc.className = 'bz-diary-fb-lead-desc';
    desc.textContent = t('{desc}要填{missing}{reco}。', { desc: plan.desc, missing, reco: reco ? t('（推荐 {reco}）', { reco }) : '' });
    const act = document.createElement('div');
    act.className = 'bz-diary-fb-lead-act';
    act.appendChild(
      uiBtn({
        label: t('设置日记文件夹'),
        icon: 'settings',
        tone: 'primary',
        // 配完再回来时本册还停在引导纸上（日记没有「设置变更后重渲」的入口），先合上
        onClick: () => openFolderSettings('diary', undefined, () => this.hide()),
      })
    );
    // 还没上手的人先看一遍演示，再回来配目录（影院/剪藏本未配置引导同款出口）
    const tut = document.createElement('button');
    tut.type = 'button';
    tut.className = 'bz-diary-fb-lead-tut';
    tut.textContent = t('看视频教程 →');
    tut.addEventListener('click', () => openTutorialVideo());
    act.appendChild(tut);
    paper.append(title, desc, act);
    this.fallbackEl.hidden = false;
    this.hideLoading();
  }

  /** 从引导纸切回正常册子（设好文件夹后再打开时清掉它，恢复兜底纸文案） */
  private clearFolderGate(): void {
    const paper = this.fallbackEl?.querySelector<HTMLElement>('.bz-diary-fb-paper');
    if (!paper || !paper.classList.contains('bz-diary-fb-lead')) return;
    paper.classList.remove('bz-diary-fb-lead');
    paper.textContent = t('册子的数据没读出来。\n可以把日记本关掉再开一次试试。');
    this.fallbackEl.hidden = true;
  }

  /**
   * 空册时写在书页上的那一段（不是浮层）：形制照着真日记来——标题一句、正文一句、
   * 末尾两枚行内入口：「写第一篇」与「看视频教程」（空态不弹窗，教程入口常驻在这里）。
   * 分类册/加密册的空态另说：那两本里没有「写第一篇」的道理，给的是回全本的出口。
   */
  private emptyEntryBlock(): HTMLElement {
    const wrap = document.createElement('div');
    wrap.className = 'bz-diary-void-entry';
    const title = document.createElement('p');
    title.className = 'bz-diary-void-title';
    title.textContent = this.filterTag
      ? this.filterTag === ENCRYPT_TAG
        ? t('加密册还是空的。')
        : t('「{tag}」这一册还是空的。', { tag: this.filterTag })
      : t('这本册子还是空的。');

    const acts = document.createElement('div');
    acts.className = 'bz-diary-void-acts';

    if (this.filterTag) {
      const desc = document.createElement('p');
      desc.className = 'bz-diary-void-desc';
      desc.textContent =
        this.filterTag === ENCRYPT_TAG
          ? t('在日记上右键点「加密」，它就会锁进这里；这里看到的已经是解开的样子。')
          : t('取下书签就回整本了，或者换一张分类贴纸。');
      const back = document.createElement('button');
      back.type = 'button';
      back.className = 'bz-diary-void-link';
      back.textContent = t('取下书签，回整本 →');
      back.addEventListener('click', () => {
        this.filterTag = null;
        this.applyFilter();
      });
      acts.appendChild(back);
      /* 顺序必须是标题 → 描述 → 入口（先 append 描述会把它压在标题上面） */
      wrap.append(title, desc, acts);
      return wrap;
    }

    const act = document.createElement('button');
    act.type = 'button';
    act.className = 'bz-diary-void-link';
    act.textContent = t('写第一篇 →');
    act.addEventListener('click', () => this.openWrite());

    const tut = document.createElement('button');
    tut.type = 'button';
    tut.className = 'bz-diary-void-link bz-diary-void-tut';
    tut.textContent = t('看视频教程 →');
    tut.addEventListener('click', () => openTutorialVideo());

    acts.append(act, tut);
    wrap.append(title, acts);
    return wrap;
  }

  /** index.openDiary 判完「第一次打开」后调用；show 开头取走，本次 show 用完即作废 */
  markFirstOpenTutorial(): void {
    this.firstOpenTutorial = true;
  }

  show(): void {
    if (!this._initialized) this.ensureElements();
    const reopen = this._shownOnce;
    this._shownOnce = true;
    /* 首次教程只跟这一次 show 走：空册/读坏/中途被关都算判过，下一次打开不再补弹 */
    const firstOpen = this.firstOpenTutorial;
    this.firstOpenTutorial = false;
    this._hideMotion = false;
    this.root!.style.display = 'flex';
    topifyZ(this.root!); // ADR-0067：域根层级动态发号
    /* 收起期间窗口换过尺寸（缩放变量那时没人跟着改，见 onResize 的闸门）：翻开先对一次，
       否则整本书还按上一次窗口的大小缩，窄窗口里会顶出遮罩 */
    this.applyBookZoom();
    this._allowCacheNext = true;
    /* 上次没写完的纸先摊回来（重启 / 强杀之后内存态已不在）：放在读册之前，
       不依赖成册快路，也不占用读盘那一拍。
       **必须排在文件夹引导之后**（2026-11-15 发版 review）：没配日记文件夹时桌上只有一张
       引导纸，草稿若先摊开会把写字页叠在引导纸上面，落笔还会失败。草稿留着不动，
       等配好目录下次打开再恢复。 */

    /* 未配置日记文件夹（2026-10-30）：不读盘、不排册，桌上贴一张引导纸——
       说明缺什么 + 「设置日记文件夹」+「看视频教程」（空态，不弹窗）。
       与「已配置但没内容」的空册严格分开：后者照常开册、由册子自己的空态说话。 */
    if (needsFolderSetup('diary')) {
      this.showFolderGate();
      return;
    }
    this.clearFolderGate();
    this.bindDraftVisibility();
    this.restoreDraft();

    this.subscribeEvents();
    this.subscribeVault();

    /* 快路：上次排好的这一册还能用（数据没被外部改动、锁态没变） */
    if (this.bookFresh && this.entries.length && !this._loadError && this.bookStillValid()) {
      this.resyncDraftEdit(); // 册子在手：先把「改字」草稿的行号对准（行可能漂了）
      this.promptFirstOpenTutorial(firstOpen);
      this.toast(reopen ? t('又翻开了') : t('翻开的是最新那篇'));
      return;
    }

    const token = {};
    this.loadToken = token;
    const task = (async () => {
      await this.afterPaint();
      this.showLoading();
      const off = onWallProgress((done, total) => this.updateLoading(done, total));
      try {
        await this.loadEntries(this._allowCacheNext);
      } finally {
        off();
      }
      /* 读盘期间被收起（点了遮罩 / Esc）：这一册不必再排，下一次 show 重来 */
      if (this.root?.style.display !== 'flex') {
        this.hideLoading();
        return;
      }
      /* 期间又 show 过一次（命令连点）：这一轮已经过期，让位给新的那一轮——
         否则两个任务会各排一遍这一卷，还把新一轮正在用的进度纸条收掉 */
      if (this.loadToken !== token) return;
      if (this._loadError) {
        // 兜底纸已经摆出来了：别再写「正在装订… 共 0 则」自相矛盾
        this.hideLoading();
        this.toast(t('这一册没读出来'));
        return;
      }
      this.setLoadingBinding();
      /* 让「正在装订」先画出来：量高 + 切页 + 建书是原子的 O(篇数)，会把这台机器占住一会儿 */
      await this.afterPaint();
      try {
        this.relayout({ volume: 1, page: 0 });
      } finally {
        this.hideLoading();
      }
      this.startBackgroundFill();
      this.resyncDraftEdit(); // 册子读完了：把「改字」草稿的行号对准（行可能漂了）
      this.promptFirstOpenTutorial(firstOpen);
      this.toast(reopen ? t('又翻开了') : t('翻开的是最新那篇'));
    })();
    this.loadTask = task;
  }

  /** 第一次打开且这一册不是空的才弹教程；空册不弹——入口常驻在册子空态页上，不挡着人写第一篇 */
  private promptFirstOpenTutorial(firstOpen: boolean): void {
    if (!shouldShowFirstOpenTutorial({ firstOpen, loadError: this._loadError, entries: this.visibleEntries().length })) return;
    maybeShowDiaryTutorial();
  }

  /**
   * 上一册还能用吗：书页排过 + 墙数据缓存没被外部改动作废 + 保险箱锁态与上次排版的相同
   * （锁态变了要重并加密条目，必须重排）。
   */
  private bookStillValid(): boolean {
    if (!this.pages.length) return false;
    if (!wallCacheFresh(this.app())) return false;
    return isUnlocked() === this.layoutUnlocked;
  }

  /**
   * 写一篇（命令面板 `bz-diary-write`）：先把册子摊开，等这一册排好再在书上摆出写作内页。
   * 原先这条命令不拉主窗口（直接开旧弹窗）；写作内页是书里的一张纸，得先有书。
   */
  openWrite(): void {
    const already = this.root?.style.display === 'flex';
    this.show();
    if (already) {
      this.startWrite();
      return;
    }
    /* 等**这一次** show 的读盘 + 成册落地（show() 刚把 loadTask 换成新任务）——
       写作内页是书里的一张纸，书还没排出来就摆上去，读者会看到一张浮在空书壳上的纸 */
    void Promise.resolve(this.loadTask)
      .then(() => {
        if (this.root?.style.display === 'flex') this.startWrite();
      })
      .catch((e) => {
        // 建书/重排抛错时 loadTask 会 reject：命令不能静默失联
        console.error('[diary] 写日记打开失败:', e);
        notice(t('写日记打开失败：{msg}', { msg: e instanceof Error ? e.message : String(e) }), 'error');
      });
  }

  // ============================================================
  //  开册进度（读到第 1 卷收卷 → 成册；其余后台续读）
  // ============================================================

  /** 摆出进度纸条。读得快（预热缓存命中）时不摆：先压一个 120ms 的延时，读完即撤。 */
  private showLoading(): void {
    this.loadingTitleEl.textContent = t('正在翻找…');
    this.loadingCountEl.textContent = '';
    if (!this.loadBar) {
      this.loadBar = uiProgress({ thin: true });
      this.loadingBarEl.appendChild(this.loadBar.el);
    }
    this.loadBar.setValue(0);
    if (this.loadShowTimer !== null) clearTimeout(this.loadShowTimer);
    this.loadShowTimer = setTimeout(() => {
      this.loadShowTimer = null;
      if (this.root?.style.display === 'flex') this.loadingEl.hidden = false;
    }, LOADING_SHOW_DELAY_MS);
  }

  /** 读盘进度（`done / total` = 日记正文篇数，一目一文件 ⇒ 读完就是全量到位） */
  private updateLoading(done: number, total: number): void {
    if (total > 0) this.loadBar?.setValue(Math.round((done / total) * 100));
    this.loadingCountEl.textContent = total > 0 ? t('{done} / {total} 篇', { done, total }) : '';
  }

  /** 读齐了，换到「装订」这一段：这一段是同步的，进度条停在 100% 不动 */
  private setLoadingBinding(): void {
    if (this.loadShowTimer !== null) {
      clearTimeout(this.loadShowTimer);
      this.loadShowTimer = null;
    }
    this.loadingEl.hidden = false;
    this.loadingTitleEl.textContent = t('正在装订…');
    this.loadBar?.setValue(100);
    this.loadingCountEl.textContent = t('共 {n} 则', { n: this.entries.length });
  }

  private hideLoading(): void {
    if (this.loadShowTimer !== null) {
      clearTimeout(this.loadShowTimer);
      this.loadShowTimer = null;
    }
    this.loadingEl.hidden = true;
    this.loadBar?.setValue(0);
  }

  /** 纸上摊着草稿吗（空纸也算摊着：那张纸还在书里） */
  private hasDraft(): boolean {
    return !!this.draft && !this.wspEl.hidden;
  }

  /** 纸上有字吗（「写了东西」的唯一判据：正文非空白） */
  private draftHasText(): boolean {
    return this.hasDraft() && !!this.wspAreaEl.value.trim();
  }

  /**
   * 「草稿在纸上」的**翻页门禁**：翻页 / 索引行 / 台历跳日都要先过这道。
   * 与原型同款——写作页摊开时它不是「一个可以顺便翻过去的浮层」，而是当前唯一该处理的东西。
   */
  private writeGuard(): boolean {
    if (!this.hasDraft()) return false;
    this.toast(this.draft?.edit ? t('先改好，或把这张纸作罢') : t('先落笔，或把这张纸揉掉'));
    return true;
  }

  /**
   * 收起整本的统一入口（点遮罩 / 点收起钮 / Esc 三条路都走它）。
   *
   * 纸上有字 → **先问一句**（用户点名要求）：接着写 / 先收着 / 落笔。
   * 「先收着」不是丢——草稿留在纸上，下次翻开还在（见 `hide()` 的注释）。
   * 空纸直接收：纸上没东西可丢，不值得拦一道。
   */
  private async requestClose(): Promise<void> {
    if (!this.root || this.root.style.display !== 'flex') return;
    if (!this.draftHasText()) {
      this.dropWrite();
      this.hide();
      return;
    }
    let choice: string | undefined;
    const editing = !!this.draft?.edit;
    try {
      choice = await openFlowDialog({
        // 域内其余五处确认框都穿日记本的纸面皮肤，这一处此前漏了，掉回 core 裸壳
        className: 'bz-diary-flow-dialog',
        title: editing ? t('这篇还没改好') : t('这张纸还没落笔'),
        message: t('先收着的话，下次翻开日记本还在这张纸上。'),
        actions: [
          { label: editing ? t('接着改') : t('接着写'), value: 'stay' },
          { label: t('先收着'), value: 'hold' },
          { label: editing ? t('改好') : t('落笔'), value: 'save', cta: true },
        ],
      });
    } catch {
      return; // 框没能开出来（宿主异常）：什么都不做比默默收起安全
    }
    if (choice === 'save') {
      const saved = await this.saveWrite();
      if (!saved) return; // 落笔没成（写层拒绝 / 空文）：留在纸上
      this.hide();
      return;
    }
    // 'stay' / undefined（Esc 关框）= 留在纸上
    if (choice !== 'hold') return;
    this.hide();
  }

  hide(): void {
    if (!this.root || this._hideMotion) return;
    this._hideMotion = true;
    this.closeLightbox();
    this.closeSheet();
    this.closeSlip();
    this.closeAlbum();
    this.closeCal();
    this.closeMenu();
    this.closePass(false);
    /* 写作内页的草稿**不随书一起丢**（用户点名）：空纸收掉，写了字的纸原样留在书里，
       下次翻开（`show()` 的快路不重排）还是这一张、字都在；同时同步落一份本地稿，
       万一下次是「重启 Obsidian 之后」才翻开，DOM 已经不在了也还能接着写。 */
    if (!this.draftHasText()) this.dropWrite();
    else this.persistDraft();
    this.hideLoading();
    this.pauseAllAudio();
    this.unsubscribeEvents();
    this.unsubscribeVault();
    if (this.modifyTimer !== null) {
      clearTimeout(this.modifyTimer);
      this.modifyTimer = null;
    }
    /* 收起后不该再有一拍 resize 重排（与正文改动防抖同款）：那一刻书盒已是 0×0，
       重排出来的书是坏的，还会把 bookFresh 置真喂给下一次 show 的快路 */
    if (this.resizeTimer !== null) {
      clearTimeout(this.resizeTimer);
      this.resizeTimer = null;
    }
    this.setToolsShown(false);
    this._hideMotion = false;
    this.root.style.display = 'none';
    this.lockOnHide();
  }

  /**
   * 收起整本就上锁（2026-11-06 用户拍板，ADR-0017 的「关闭面板即上锁」补上日记这一侧）：
   * 加密册摊的是明文，书合上就不该在共享的保险库解锁态里留着。共享 SafeManager，
   * 保险库/密码本会一起上锁——这是共锁同库的既定语义。
   *
   * 光清内存不够：`.bz-diary-b-*` 里的加密正文与 `img[data-enc-name]` 上已写好的 `data:`
   * 明文 URL 仍在文档里（`display:none` 只是看不见）。这里把书芯 DOM 一并拆掉。
   * **写作内页 `.bz-diary-wsp` 在 `.bz-diary-bk-block` 之外**（书壳内、书芯旁），
   * 草稿不在这棵子树里，不会跟着被清。
   */
  private lockOnHide(): void {
    this.encMediaCache.clear();
    this.layoutUnlocked = false;
    this.bookFresh = false;
    this.entries = this.entries.filter((e) => !e.encrypted);
    /* 加密书签随手收起：下次翻开是整本，不该停在「锁着的加密册」 */
    if (this.filterTag === ENCRYPT_TAG) this.filterTag = null;
    this.resetFilterTab();
    this.clearBookPagesDom();
    try {
      const safe = getSafeManager();
      if (safe.unlocked) safe.lock();
    } catch {
      /* 保险库未初始化：本来就没解锁态可清 */
    }
  }

  /** 拆书芯 DOM（含页元素、已解出的明文媒体），保住库容器与书壳；内存里的页/索引一并放掉 */
  private clearBookPagesDom(): void {
    if (!this.blockEl) return;
    if (this.flip) {
      try {
        this.flip.destroy();
      } catch {
        /* 重复销毁无害 */
      }
      this.flip = null;
    }
    /* 只清 blockEl 不够：库容器（flipHost）自己的子树还挂着页元素，重新 append 就又带回来了 */
    this.blockEl.innerHTML = '';
    if (this.flipHost) {
      this.flipHost.innerHTML = '';
      this.blockEl.appendChild(this.flipHost);
    }
    this.pages = [];
    this.daySections = [];
    this.dayIdx = 0;
    this.cursor = 0;
    this.photoRefs = [];
    this.photoIndex.clear();
    this.byEid.clear();
  }

  /** 当前数据的滚轮年份动态范围（无数据返回 null → 控件回落 1900～当前年+1） */
  getYearRange(): { min: number; max: number } | null {
    let earliest: number | null = null;
    /* 只按**当前这本册子**算：解锁后 `entries` 里有加密条目，但全本/普通分类看不到它们 */
    for (const entry of this.visibleEntries()) {
      const y = parseInt(String(entry.date).split('-')[0], 10);
      if (!Number.isNaN(y) && (earliest === null || y < earliest)) earliest = y;
    }
    if (earliest === null) return null;
    return { min: Math.max(1900, earliest), max: new Date().getFullYear() + 1 };
  }

  cleanup(): void {
    unregisterPanelEsc('diary');
    document.removeEventListener('keydown', this.onKeydown);
    document.removeEventListener('pointerdown', this.onDocPointerDown, true);
    document.removeEventListener('mousemove', this.onMouseMove);
    document.removeEventListener('mouseleave', this.onMouseLeave);
    window.removeEventListener('resize', this.onResize);
    if (this.resizeTimer !== null) {
      clearTimeout(this.resizeTimer);
      this.resizeTimer = null;
    }
    if (this.toastTimer !== null) {
      clearTimeout(this.toastTimer);
      this.toastTimer = null;
    }
    if (this.modifyTimer !== null) {
      clearTimeout(this.modifyTimer);
      this.modifyTimer = null;
    }
    if (this.loadShowTimer !== null) {
      clearTimeout(this.loadShowTimer);
      this.loadShowTimer = null;
    }
    if (this.toolsRaf) cancelAnimationFrame(this.toolsRaf);
    this.unsubscribeEvents();
    this.unsubscribeVault();
    if (this.flip) {
      try {
        this.flip.destroy();
      } catch {
        /* 忽略：销毁失败不阻断卸载 */
      }
      this.flip = null;
    }
    this.encMediaCache.clear();
    this.byEid.clear();
    this.photoRefs = [];
    this.photoIndex.clear();
    this.pages = [];
    this.daySections = [];
    this.dayIdx = 0;
    this.entries = [];
    this.hasMore = false;
    this.filling = false;
    this.volumes = [];
    this.volIndex = 0;
    this._volKey = '';
    this.bookFresh = false; // DOM 都要拆了，快路的凭据跟着作废
    this.cancelDraftSave();
    this.persistDraft(); // 卸载前的最后一拍：纸上有字就别让它随内存态消失
    this.unbindDraftVisibility();
    this.draft = null;
    if (this.root) {
      this.root.remove();
      this.root = null;
    }
    this._initialized = false;
    DiaryAppController.instance = null;
  }
}

/** CSS.escape 缺失时的兜底（jsdom 与本仓 mock 环境都得能选中 `data-eid`） */
function cssEscape(s: string): string {
  if (typeof CSS !== 'undefined' && typeof CSS.escape === 'function') return CSS.escape(s);
  return s.replace(/["\\]/g, '\\$&');
}

// 便捷导入（供 index.ts / 测试）
export type { WallEntry, WallMedia } from './data';



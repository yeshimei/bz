/**
 * 日记本书页界面（ADR-0230「桌上那本」）· 纯函数 + markup 守卫 + 控制器回归。
 *
 * 回忆墙 UI 已整域退役（ADR-0230 决策 7），本文件是换代后的第一条主线测试，覆盖三层：
 *
 * 1. **纯函数**（`collectPhotoRefs` / `paginateFlow` / `pageDateOf` / `plainTextOf`）——
 *    分页与索引是这次换代里唯一「算法」所在，抽成纯函数就是为了能脱开 DOM 量尺直接测；
 * 2. **markup 守卫**（render 纯层）——类名一律 `bz-diary-` 前缀（21 域共用一个 document）、
 *    零内联视觉样式（倾角走 `bz-diary-tilt-N` 类）、失败态走 `data-media-err` 换类；
 *    以及 ADR-0230 三条拍板：不带外链字体（决策 3）、无「抹」文具（决策 9）、书内无写作页（决策 8）；
 * 3. **控制器**（`DiaryAppController`）——StPageFlip 边界（建书参数 / 页数 / 页序 / 翻页）、
 *    窄屏单页翻档、文具四项接线、便签菜单的可用项分流。
 *
 * 内嵌翻页库用替身（`./page-flip-fake`）：要断言的是 `ui.ts → 库` 这条边界，不是库的动画。
 */
import { describe, expect, it, beforeEach, afterEach, vi, beforeAll } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { setApp, getApp } from '../../src/core/app';
import { applyDiaryTypes, applyDirectories, LEGACY_DIARY_TYPES } from '../../src/diary/config';
import { serializeDiaryEntryFile } from '../../src/core/diary-format';
import { MockVault, mockAppWithVault } from '../mock-vault';
import { resetObsidianMocks, clearNotices, getNoticeMessages, Platform } from '../mock-obsidian-entry';
import { DiaryAppController } from '../../src/diary/ui';
import {
  collectPhotoRefs,
  paginateFlow,
  pageDateOf,
  plainTextOf,
  searchNorm,
  searchNormMap,
  searchHit,
  type FlowItem,
  type Page,
} from '../../src/diary/ui';
import {
  bookPanelHTML,
  daystampHTML,
  entryBlockHTMLs,
  photoHTML,
  sealHTML,
  tiltClassOf,
  type RenderCtx,
} from '../../src/diary/render';
import type { WallEntry, WallMedia, WallSegment } from '../../src/diary/types';
import { lastFlip, flipRecords, resetFlips } from './page-flip-fake';
import { invalidateWallCache } from '../../src/diary/data';
import { emitDomainEvent, onDomainEvent } from '../../src/core/domain-bus';
import { setSettingsProvider } from '../../src/core/settings-provider';
import { vaultBasePathOf } from '../../src/core/plugin-path';
import { readDiaryDraft } from '../../src/diary/draft-store';

// ===== 翻页库替身 =====

vi.mock('../../src/diary/vendor/page-flip.browser.js', async () => {
  const mod = await import('./page-flip-fake');
  return { PageFlip: mod.FakePageFlip };
});

// ===== 外部依赖替身（本文件只测「控制器接线」，不重测各依赖自身） =====

const mocks = vi.hoisted(() => ({
  copyDiaryLink: vi.fn(async () => {}),
  jumpToDiaryEntry: vi.fn(async (_ref: unknown): Promise<void> => {}),
  showConfirm: vi.fn(),
  openFlowDialog: vi.fn(async (): Promise<string | undefined> => 'ok'),
  isUnlocked: vi.fn(() => false),
  loadEncryptedEntries: vi.fn(async (): Promise<any[]> => []),
  encryptEntry: vi.fn(async (_entry: unknown): Promise<any> => ({ encrypted: true, noteId: 'note-1' })),
  reclassifyEntry: vi.fn(async (_noteId: string, _newTags?: string[]): Promise<boolean> => true),
  deleteEncryptedEntry: vi.fn(async () => {}),
  loadWallEntries: vi.fn(async (app: any, real: (a: any) => Promise<any[]>) => real(app)),
  /* 开册的有界续读：加密册那条回归要断言「一次都没调」（大库不被整库读完） */
  loadMoreWallEntries: vi.fn(async (app: any, real: (a: any) => Promise<any[]>) => real(app)),
  /* 后台续读（ADR-0259）：默认转真实现；换轮竞态那条用例要能把它拖慢再放开 */
  fillWallEntries: vi.fn(async (_app: any, _onChunk?: (n: number) => void) => 0),
  realFillWallEntries: vi.fn(),
  getSafeManager: vi.fn(
    () =>
      ({
        unlocked: true, // 默认已解锁：动保险箱的动作不该在测里卡在密码框上
        manifest: null,
        unlock: mocks.safeUnlock,
      }) as unknown
  ),
  safeUnlock: vi.fn(async () => true),
}));

vi.mock('../../src/diary/ui/entry-actions', () => ({
  copyDiaryLink: mocks.copyDiaryLink,
  showConfirm: mocks.showConfirm,
  jumpToDiaryEntry: mocks.jumpToDiaryEntry,
}));
vi.mock('../../src/core/flow-dialog', () => ({ openFlowDialog: mocks.openFlowDialog }));
// 数据层只截 `loadWallEntries`（默认转真实现）：读盘失败态是 `loadEntries` 的兜底分支，
// 只靠假 vault 触不到（逐文件读错在 readBatch 里已被吞成 warn）。
vi.mock('../../src/diary/data', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/diary/data')>();
  mocks.realFillWallEntries = vi.fn((app: any, onChunk?: (n: number) => void) => actual.fillWallEntries(app, onChunk));
  return {
    ...actual,
    loadWallEntries: (app: any) => mocks.loadWallEntries(app, actual.loadWallEntries),
    loadMoreWallEntries: (app: any) => mocks.loadMoreWallEntries(app, actual.loadMoreWallEntries),
    fillWallEntries: (app: any, onChunk?: (n: number) => void) => mocks.fillWallEntries(app, onChunk),
  };
});
vi.mock('../../src/encrypt', () => ({
  openEncrypt: vi.fn(),
  getSafeManager: () => mocks.getSafeManager(),
}));
// store 不 mock：反查/摘除走真实写层，落盘断言才是真的（与旧 actions.test.ts 同口径）
vi.mock('../../src/diary/encrypt', () => ({
  ENCRYPT_TAG: '加密',
  isUnlocked: mocks.isUnlocked,
  loadEncryptedEntries: mocks.loadEncryptedEntries,
  encryptEntry: mocks.encryptEntry,
  reclassifyEntry: mocks.reclassifyEntry,
  deleteEncryptedEntry: mocks.deleteEncryptedEntry,
}));

// ===== 夹具 =====

/** 最小 WallEntry 夹具（纯函数测试用，不落盘） */
function mk(partial: Partial<WallEntry> & Pick<WallEntry, 'date' | 'kind'>): WallEntry {
  return {
    time: '00:00',
    tags: [],
    emoji: '',
    content: '',
    filename: '',
    lineNumber: 0,
    media: [],
    text: '',
    segments: [],
    ...partial,
  };
}

const CTX: RenderCtx = { mediaSrc: (n) => `app://vault/${n}`, lbIndexOf: () => 0 };

function mkSegMedia(name: string, kind: WallMedia['kind']): WallSegment {
  return { kind: 'media', media: { name, kind } };
}

const DIARY_PATH = '我的/日记/2608192302.md';
const YOUNGER_PATH = '我的/日记/2501010800.md';
const MOVIE_PATH = '我的/影视/film.md';
const BOOK_PATH = '书库/书.md';
const LETTER_PATH = '我的/信/信.md';

function fixtureFiles(): Record<string, string> {
  return {
    [DIARY_PATH]: serializeDiaryEntryFile({ date: '2026-08-19', time: '23:02' }, ['日记'], '被猫盯着\n\n![[photo.jpg]]\n\n今天 #随手记'),
    [YOUNGER_PATH]: serializeDiaryEntryFile({ date: '2025-01-01', time: '08:00' }, ['日记'], '元旦那天'),
    [MOVIE_PATH]: ['---', '影评: 好看', '观影日期: 2026-08-19', '导演: 某导演', '豆瓣评分: 8.5', 'tags: [电影]', '---', ''].join('\n'),
    [BOOK_PATH]: ['---', 'title: 某本书', 'bookReview: 值得一读', 'completionDate: 2026-08-19', 'author: 某人', 'category: 小说', '---', ''].join('\n'),
    [LETTER_PATH]: ['---', 'date: 2026-08-19 10:00', '---', '', '见字如面'].join('\n'),
  };
}

let vault: MockVault;

beforeAll(() => {
  // jsdom 不实现 Web Animations API，碎纸动效用它（`tearAnim`）。
  // 不给替身的话撕页会在动画抛错处中断，`showConfirm` 永远到不了——那是环境缺口，不是实现缺陷。
  if (typeof Element.prototype.animate !== 'function') {
    (Element.prototype as unknown as { animate: () => unknown }).animate = () => ({
      finished: Promise.resolve(),
      cancel: () => {},
    });
  }
});

beforeEach(() => {
  document.body.innerHTML = '';
  localStorage.clear(); // 草稿按库落 localStorage：用例之间不串上一张没写完的纸
  clearNotices();
  resetObsidianMocks();
  resetFlips();
  applyDirectories({ diaryEntryFormat: 'entry' });
  // 本文件的贴纸册/写作内页断言按旧 28 类夹具（>5 张贴纸）；默认 3 个示例另测
  applyDiaryTypes(LEGACY_DIARY_TYPES);
  // 未配置目录时走引导卡（ADR-0274）；本文件验的是「已配好四目录」的册子行为
  setSettingsProvider(() => ({ diaryDirectory: '我的/日记', letterDirectory: '我的/信', cinemaFolderPath: '我的/影视', bookshelfFolderPath: '书库' }) as never);
  for (const fn of Object.values(mocks)) fn.mockClear();
  mocks.isUnlocked.mockReturnValue(false);
  mocks.encryptEntry.mockResolvedValue({ encrypted: true, noteId: 'note-1' });
  mocks.openFlowDialog.mockResolvedValue('ok');
  // mockClear 不清 mockReturnValue：解锁态默认值每用例复位（「没解锁」那条会临时翻 false）
  mocks.getSafeManager.mockReturnValue({ unlocked: true, manifest: null, unlock: mocks.safeUnlock });
  mocks.loadEncryptedEntries.mockResolvedValue([]);
  mocks.loadWallEntries.mockImplementation(async (app: any, real: (a: any) => Promise<any[]>) => real(app));
  mocks.loadMoreWallEntries.mockImplementation(async (app: any, real: (a: any) => Promise<any[]>) => real(app));
  mocks.fillWallEntries.mockImplementation((app: any, onChunk?: (n: number) => void) =>
    mocks.realFillWallEntries(app, onChunk)
  );
  Object.defineProperty(navigator, 'clipboard', {
    value: { writeText: vi.fn(async () => {}) },
    configurable: true,
  });
  Platform.isMobile = false;
  vault = new MockVault();
  for (const [p, c] of Object.entries(fixtureFiles())) vault.files.set(p, c);
  setApp(mockAppWithVault(vault));
});

afterEach(() => {
  DiaryAppController.instance?.cleanup();
  DiaryAppController.instance = null;
  document.body.innerHTML = '';
});

/** 起册并等首屏落定（`show()` → afterPaint → 读盘 → relayout → 建书） */
async function openBook(): Promise<DiaryAppController> {
  const c = DiaryAppController.getInstance();
  c.show();
  await vi.waitFor(() => expect(document.querySelectorAll('.bz-diary-page-item').length).toBeGreaterThan(0));
  return c;
}

/** 同上，但让书盒跟着窗口量出真实宽高：jsdom 里 `clientWidth/Height` 恒为 0，
    不收口的几何快照认不出「窗口变窄」，收起态重排的路径就永远走不到。 */
async function openBookWithGeometry(): Promise<DiaryAppController> {
  const c = DiaryAppController.getInstance();
  c.show();
  const bookEl = document.querySelector<HTMLElement>('.bz-diary-book')!;
  Object.defineProperty(bookEl, 'clientWidth', { configurable: true, get: () => Math.max(0, window.innerWidth - 40) });
  Object.defineProperty(bookEl, 'clientHeight', { configurable: true, get: () => Math.max(0, window.innerHeight - 80) });
  await vi.waitFor(() => expect(document.querySelectorAll('.bz-diary-page-item').length).toBeGreaterThan(0));
  return c;
}

const q = <T extends HTMLElement = HTMLElement>(sel: string): T => document.querySelector<T>(sel)!;
const qa = (sel: string): HTMLElement[] => Array.from(document.querySelectorAll<HTMLElement>(sel));

// ============================================================
//  一、分页引擎（纯函数）
// ============================================================

describe('paginateFlow（块流 → 页）', () => {
  const el = () => document.createElement('div');
  const items = (...hs: [number, boolean?][]): FlowItem[] => hs.map(([h, keep]) => ({ el: el(), h, keep }));
  const heights = new Map<HTMLElement, number>();
  const noSplit = () => null;

  beforeEach(() => heights.clear());

  it('装得下就顺着排，装不下换页', () => {
    const pages = paginateFlow(items([40], [40], [40]), 100, noSplit, () => 0);
    expect(pages.map((p) => p.length)).toEqual([2, 1]);
  });

  it('日戳（keep）必开新纸，且补一张空白背面——每一天都起于跨页左位', () => {
    const pages = paginateFlow(items([10, true], [10], [10, true], [10], [10, true], [10]), 100, noSplit, () => 0);
    // [日戳+条] [空白背面] [日戳+条] [空白背面] [日戳+条]
    expect(pages.map((p) => p.length)).toEqual([2, 0, 2, 0, 2]);
  });

  it('空页上遇到超一整页的块：先按整页高切一刀，下半续到下页', () => {
    // 切页契约（与 `splitParagraph` 一致）：**上半是原元素就地改**（返回 [el, down, downH]），
    // 故这刀切完页上仍是那个原块；桩里若另给一个「上半」元素，实现照原型用的也是原块。
    const up = el();
    const down = el();
    heights.set(up, 100);
    const items_ = items([250]);
    items_[0].el = up; // 上半 = 原块
    const split = (target: HTMLElement, avail: number): [HTMLElement, HTMLElement, number] | null => {
      expect(target).toBe(up);
      expect(avail).toBe(96); // availH - 4
      return [up, down, 60];
    };
    const pages = paginateFlow(items_, 100, split, (e) => heights.get(e) ?? 60);
    expect(pages.map((p) => p.length)).toEqual([1, 1]);
    expect(pages[0][0]).toBe(up);
    expect(pages[1][0]).toBe(down);
  });

  it('页尾够高（≥84px）就在剩余空间里逐行续排，上半留页尾、下半顶格下页', () => {
    const up = el();
    const down = el();
    const seen: number[] = [];
    const items_ = items([110], [110]);
    const split = (_e: HTMLElement, avail: number): [HTMLElement, HTMLElement, number] | null => {
      seen.push(avail);
      return [up, down, 30];
    };
    const pages = paginateFlow(items_, 200, split, () => 30);
    // 第一块 110 占页；第二块 110 装不下，剩余 90 → 切一刀（可用高 86）
    expect(seen).toEqual([86]);
    expect(pages.map((p) => p.length)).toEqual([2, 1]);
    expect(pages[0][1]).toBe(up);
    expect(pages[1][0]).toBe(down);
  });

  it('页尾不够高就不切（切出来两行字没有意义），直接换页', () => {
    let called = 0;
    const split = (): null => {
      called++;
      return null;
    };
    const pages = paginateFlow(items([90], [90]), 100, split, () => 0);
    expect(called).toBe(0); // 剩余 10px < 84px → 连试都不试
    expect(pages.map((p) => p.length)).toEqual([1, 1]);
  });

  it('换页之后还要再切一刀：比一整页高的块不许整段压在页上（底部溢出被裁）', () => {
    const up = el();
    const down = el();
    const asks: number[] = [];
    const items_ = items([90], [250]); // 第一块占满页尾，第二块自己就比一页高
    items_[1].el = up;
    const split = (target: HTMLElement, avail: number): [HTMLElement, HTMLElement, number] | null => {
      expect(target).toBe(up);
      asks.push(avail);
      return [up, down, 30];
    };
    const pages = paginateFlow(items_, 100, split, () => 30);
    expect(asks).toEqual([96]); // 只剩 10px 那次连试都不试；这一刀是换到空页后按整页切的
    expect(pages[1][0]).toBe(up);
    expect(pages[1][1]).toBe(down); // 下半真的跟着进了流，不是被裁掉
  });

  it('没有日戳时全部落在一页（块高为 0 的退化场景，jsdom 量尺即如此）', () => {
    const pages = paginateFlow(items([0], [0], [0]), 100, noSplit, () => 0);
    expect(pages.length).toBe(1);
    expect(pages[0].length).toBe(3);
  });

  it('可缩块（照片 / 视频）放不下时先等比缩到塞进剩余高度，不在页尾留白', () => {
    // 症状（真机图一）：左页下半页整整一片白，照片独自挪到右页——
    // 只差一点点就整块换页。规则 3a 让可缩块先缩，塞得下就留在本页。
    const seen: number[] = [];
    const items_ = items([80], [40]);
    items_[1].fit = true;
    const shrink = (e: HTMLElement, maxH: number): number | null => {
      seen.push(maxH);
      expect(e).toBe(items_[1].el);
      return maxH - 5;
    };
    const pages = paginateFlow(items_, 100, noSplit, () => 0, shrink);
    expect(seen).toEqual([20]); // 剩余 = 100 - 80
    expect(pages.map((p) => p.length)).toEqual([2]); // 缩完仍同页
  });

  it('可缩块缩不动（到下限，shrink 返回 null）时照旧换页', () => {
    const items_ = items([80], [40]);
    items_[1].fit = true;
    const pages = paginateFlow(items_, 100, noSplit, () => 0, () => null);
    expect(pages.map((p) => p.length)).toEqual([1, 1]);
  });

  it('非可缩块不调 shrink——文字块走逐行续排，日戳必须整块起新纸', () => {
    let called = 0;
    const shrink = (): null => {
      called++;
      return null;
    };
    paginateFlow(items([80], [40]), 100, noSplit, () => 0, shrink);
    expect(called).toBe(0);
  });

  it('缩到「塞得下」后不再按剩余高度续切：3a 命中即跳过 3b', () => {
    // shrink 返回一个恰好 == 剩余高度的高，此时 3b 的 split 不该被触发——
    // 否则会把一张照片再横切一刀（图的内容被切成两页）。
    let splitCalled = 0;
    const split = (): null => {
      splitCalled++;
      return null;
    };
    const items_ = items([80], [40]);
    items_[1].fit = true;
    const pages = paginateFlow(items_, 100, split, () => 0, (e, maxH) => maxH);
    expect(splitCalled).toBe(0);
    expect(pages.map((p) => p.length)).toEqual([2]); // 缩到刚好：仍在本页
  });
});

describe('可缩媒体块（图一：照片放不下 → 页尾大片留白）· 接线守卫', () => {
  // jsdom 没有排版引擎（offsetHeight 恒 0），缩块的真实几何量不出来，
  // 但「接线有没有断」可以钉：照片块被标成 fit、分页吃到 shrink、样式消费收缩变量。
  // 三者缺一，规则 3a 就是死代码——照片又会整块跳到下页、页尾留白。
  const read = (p: string) => readFileSync(resolve(process.cwd(), p), 'utf8');

  it('照片块（.bz-diary-b-photo）标成可缩块 fit:true', () => {
    const src = read('src/diary/ui.ts');
    const m = src.match(/flow\.push\(el\.classList\.contains\('bz-diary-b-photo'\)([\s\S]{0,120}?)\);/);
    expect(m, 'pushEntryBlocks 里没找到照片块的分流').toBeTruthy();
    expect(m![1]).toContain('fit: true');
  });

  it('排版尾段把 fitMedia 作为 shrink 传给 paginateFlow（第 5 个实参）', () => {
    const src = read('src/diary/ui.ts');
    const call = src.match(/this\.pages = paginateFlow\(([\s\S]*?)\);/);
    expect(call, '没找到 paginateFlow 调用').toBeTruthy();
    expect(call![1]).toContain('this.fitMedia(el, maxH)');
  });

  it('.bz-diary-b-photo 消费 --bz-diary-ph-w（不然缩块改了变量也没人读）', () => {
    const css = read('src/diary/styles.css');
    const block = css.match(/\.bz-diary-b-photo\s*\{([^}]*)\}/);
    expect(block, '没找到 .bz-diary-b-photo 规则').toBeTruthy();
    expect(block![1]).toContain('var(--bz-diary-ph-w');
  });

  it('照片媒体盒高度只由 4/3 比例定：媒体移出文档流并受盒内 max-width/max-height 约束，竖图不能把它撑高', () => {
    // 真机（iPad 跨页档）：竖图在流内按容器宽等比长高，把 4/3 盒撑高，分页按旧高排好的后续照片被页底裁掉。
    const css = read('src/diary/styles.css');
    const box = css.match(/\.bz-diary-ph-media\s*\{([^}]*)\}/);
    expect(box, '没找到 .bz-diary-ph-media 规则').toBeTruthy();
    expect(box![1]).toContain('aspect-ratio: 4 / 3');
    const media = css.match(/\.bz-diary-ph-media img,\s*\.bz-diary-ph-media video\s*\{([^}]*)\}/);
    expect(media, '没找到 .bz-diary-ph-media img/video 规则').toBeTruthy();
    expect(media![1]).toContain('position: absolute');
    expect(media![1]).toContain('inset: 0');
    expect(media![1]).toContain('margin: auto');
    expect(media![1]).toContain('max-width: 100%');
    expect(media![1]).toContain('max-height: 100%');
  });
});

describe('pageDateOf（跳日/定位口径）', () => {
  const stamp = (date: string) => {
    const t = document.createElement('template');
    t.innerHTML = daystampHTML(date, 1);
    return t.content.firstElementChild as HTMLElement;
  };

  it('读出日戳上的日期；没有日戳的页面返回 null', () => {
    const pages: Page[] = [[stamp('2026-08-19')], []];
    expect(pageDateOf(pages[0])).toBe('2026-08-19');
    expect(pageDateOf(pages[1])).toBeNull();
  });
});

describe('collectPhotoRefs（灯箱序列）', () => {
  it('按条目序 × 段序收集；同名只登记一次；录音不进灯箱；加密条目也进（点开再解密）', () => {
    const viewer = mk({
      date: '2026-08-19',
      kind: 'diary',
      segments: [
        { kind: 'text', text: '前' },
        mkSegMedia('a.jpg', 'img'),
        mkSegMedia('voice.m4a', 'audio'),
        mkSegMedia('a.jpg', 'img'), // 同一张图引用两次
        mkSegMedia('clip.mp4', 'video'),
      ],
    });
    const sealed = mk({
      date: '2026-08-18',
      kind: 'diary',
      encrypted: true,
      segments: [mkSegMedia('secret.png', 'img')],
    });
    const older = mk({ date: '2026-08-17', kind: 'diary', segments: [mkSegMedia('b.png', 'img')] });
    expect(collectPhotoRefs([viewer, sealed, older]).map((r) => r.media.name)).toEqual([
      'a.jpg',
      'clip.mp4',
      'secret.png',
      'b.png',
    ]);
  });
});

describe('plainTextOf（誊录正文）', () => {
  it('影视：片名 + 观影日期 + 影评', () => {
    expect(plainTextOf(mk({ date: '2026-08-19', kind: 'movie', extra: { title: '某片', review: '好看' } }))).toBe(
      '《某片》观影于 2026-08-19\n好看'
    );
  });

  it('书：书名 + 作者 + 书评', () => {
    expect(
      plainTextOf(mk({ date: '2026-08-19', kind: 'book', extra: { title: '某书', author: '某人', review: '值得' } }))
    ).toBe('《某书》某人\n值得');
  });

  it('信：文件名（去扩展名）+ 正文', () => {
    expect(plainTextOf(mk({ date: '2026-08-19', kind: 'letter', filename: '我的/信/给某人.md', content: '见字如面' }))).toBe(
      '给某人\n见字如面'
    );
  });

  it('日记：正文原样', () => {
    expect(plainTextOf(mk({ date: '2026-08-19', kind: 'diary', content: '被猫盯着' }))).toBe('被猫盯着');
  });
});

describe('检索归一化（放大镜放宽口径）', () => {
  it('全角半角 / 大小写 / 空白标点都抹平', () => {
    expect(searchNorm('ＣＡＴ， 你好！')).toBe('cat你好');
    expect(searchNorm('  abc  ')).toBe('abc');
  });

  it('searchHit：空词不算命中，放宽口径后能命中', () => {
    expect(searchHit('今天下雨了', '')).toBe(false);
    expect(searchHit('今天下雨了', '下雨')).toBe(true);
    expect(searchHit('六月五日', '六月，五日')).toBe(true); // 标点
    expect(searchHit('Ｃat 在跑', 'cat')).toBe(true); // 全角 + 大小写 + 空白
    expect(searchHit('晴', '雨')).toBe(false);
  });

  it('emoji / NFD 组合记号：命中判定与荧光笔映射口径一致（判命中就划得上）', () => {
    /* emoji 是 \p{S}，整体归一化丢掉；逐 code unit 拆成 lone surrogate 会留下 → 曾经「判命中却不高亮」 */
    expect(searchNorm('a😀b')).toBe('ab');
    expect(searchHit('a😀b', 'ab')).toBe(true);
    const emojiMap = searchNormMap('a😀b');
    expect(emojiMap.norm).toBe('ab');
    /* 归一化串 'a'(0) 'b'(1) 分别映射回原文区间：a=[0,1)，b=[3,4)（😀 占 2 个 code unit） */
    expect([emojiMap.starts[0], emojiMap.ends[0]]).toEqual([0, 1]);
    expect([emojiMap.starts[1], emojiMap.ends[1]]).toEqual([3, 4]);

    /* NFD 组合记号：cafe\u0301 的 é 与 café 的 é 归一化后必须同为 é（合成），映射覆盖 e+记号 */
    const cafe = 'cafe\u0301 真好';
    expect(searchNorm(cafe)).toBe('café真好');
    expect(searchHit(cafe, 'café')).toBe(true);
    const cafeMap = searchNormMap(cafe);
    expect(cafeMap.norm.indexOf('café')).toBeGreaterThanOrEqual(0);
    const ei = cafeMap.norm.indexOf('é');
    /* 'é' 映射回 [3,5)：原文 'e' + 组合记号 '\u0301' 两个 code unit */
    expect([cafeMap.starts[ei], cafeMap.ends[ei]]).toEqual([3, 5]);
  });
});

// ============================================================
//  二、markup 守卫（render 纯层 + 域样式）
// ============================================================

describe('render 纯层：命名空间与零内联视觉样式', () => {
  const sampleHTML = (): string[] => {
    const diary = mk({
      date: '2026-08-19',
      time: '23:02',
      kind: 'diary',
      text: '被猫盯着',
      segments: [{ kind: 'text', text: '被猫盯着\n\n![[photo.jpg]]\n\n今天#随手记' }, mkSegMedia('photo.jpg', 'img')],
    });
    const movie = mk({
      date: '2026-08-19',
      kind: 'movie',
      extra: { title: '某片', review: '好看', poster: 'poster.png', meta: { 导演: '某人', 豆瓣评分: '8.5' } },
    });
    const book = mk({
      date: '2026-08-19',
      kind: 'book',
      extra: { title: '某书', review: '值得', cover: 'cover.jpg', author: '某人', category: '小说' },
    });
    const letter = mk({ date: '2026-08-19', kind: 'letter', filename: '我的/信/信.md', segments: [{ kind: 'text', text: '见字如面' }] });
    const sealed = mk({ date: '2026-08-18', kind: 'diary', encrypted: true });
    return [
      bookPanelHTML(),
      daystampHTML('2026-08-19', 3),
      ...entryBlockHTMLs(diary, CTX),
      ...entryBlockHTMLs(movie, CTX),
      ...entryBlockHTMLs(book, CTX),
      ...entryBlockHTMLs(letter, CTX),
      ...entryBlockHTMLs(sealed, CTX),
      photoHTML({ name: 'a.jpg', kind: 'img' }, diary, 0, CTX),
    ];
  };

  it('所有类名都带 bz-diary- 前缀（21 个域共用一个 document，裸类名会撞车）', () => {
    const joined = sampleHTML().join('\n');
    const classes = Array.from(joined.matchAll(/class="([^"]*)"/g))
      .flatMap((m) => m[1].split(/\s+/))
      .filter(Boolean);
    expect(classes.length).toBeGreaterThan(30);
    // core 自有的共享类不算「裸类名」（21 个域共用同一份 core 样式，本来就全局唯一）
    const CORE_SHARED = new Set(['bz-ic', 'bz-main-panel']);
    for (const c of classes) {
      expect(c.startsWith('bz-diary-') || CORE_SHARED.has(c), `类名未加域前缀：${c}`).toBe(true);
    }
  });

  it('零内联视觉样式：倾角走 bz-diary-tilt-N 类，图片失败态走 data-media-err', () => {
    const joined = sampleHTML().join('\n');
    expect(joined).not.toContain('style="');
    expect(joined).toMatch(/class="bz-diary-photo bz-diary-tilt-\d"/);
    // 失败时要换上的类名以完整类名写出（ui 侧按值换 className）
    expect(joined).toContain('data-media-err="bz-diary-ph-empty"');
    expect(joined).toContain('data-media-err="bz-diary-ex-nothing"');
  });

  it('正文里的 markdown 外链渲染成一行可点的字，不是那串语法', () => {
    const e = mk({
      date: '2026-08-19',
      kind: 'diary',
      segments: [
        {
          kind: 'text',
          text: '[在政治上持人性约束观](https://www.bilibili.com/video/BV1Ka411w7qd?t=2429.1&p=4)从政治角度来看',
        },
      ],
    });
    const html = entryBlockHTMLs(e, CTX).join('\n');
    expect(html).toContain('class="bz-diary-link"');
    /* `esc` 先跑，所以属性里是 `&amp;` 形态——正是 HTML 属性该有的样子 */
    expect(html).toContain('href="https://www.bilibili.com/video/BV1Ka411w7qd?t=2429.1&amp;p=4"');
    expect(html).toContain('>在政治上持人性约束观</a>');
    expect(html).not.toContain('](https'); // 语法碎片一个都不许留在纸面上
  });

  it('中文全角括号包的外链照样认；标号里的尖括号被转义，不会长出真标签', () => {
    const e = mk({
      date: '2026-08-19',
      kind: 'diary',
      segments: [{ kind: 'text', text: '[甲<乙>丙]（https://example.com/x?a=1&b=2）后面的字' }],
      /* 中文输入法下 `]（…）` 是常态：括号半/全角都得认，否则又是一行原样语法 */
    });
    const html = entryBlockHTMLs(e, CTX).join('\n');
    expect(html).toContain('class="bz-diary-link"');
    expect(html).toContain('href="https://example.com/x?a=1&amp;b=2"');
    expect(html).toContain('>甲&lt;乙&gt;丙</a>'); // 标号按文本走，不按 HTML
    expect(html).toContain('后面的字');
    expect(html).not.toContain('（https');
  });

  it('信只印一遍题目：解析期拼的那行 `**题目**` 不再重复成第二行', () => {
    const title = '第11封信：幸福是内在意义的外化';
    const letter = mk({
      date: '2026-08-19',
      kind: 'letter',
      filename: `我的/信/${title}.md`,
      segments: [{ kind: 'text', text: `**${title}**\n\n人在与他人的关系中成就自我。` }],
    });
    const htmls = entryBlockHTMLs(letter, CTX);
    expect(htmls.filter((h) => h.includes('bz-diary-b-head'))).toHaveLength(1);
    expect(htmls.join('\n')).not.toContain(`<b>${title}</b>`);
    expect(htmls.join('\n')).toContain('人在与他人的关系中成就自我');
  });

  it('tiltClassOf 恒落在 0..5 六档（确定性倾角，同一序号每次一样）', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 60; i++) {
      const cls = tiltClassOf(i);
      expect(cls).toMatch(/^bz-diary-tilt-[0-5]$/);
      seen.add(cls);
    }
    expect(tiltClassOf(7)).toBe(tiltClassOf(7));
    expect(seen.size).toBe(6);
  });

  it('ADR-0230 决策 9：案头只有四件文具，没有「抹」', () => {
    const panel = bookPanelHTML();
    expect(panel.match(/data-tact="/g)?.length).toBe(4);
    for (const t of ['pencil', 'lens', 'calendar', 'stickers']) expect(panel).toContain(`data-tact="${t}"`);
    expect(panel).not.toContain('data-tact="eraser"');
  });

  it('ADR-0233：书桌上摆着写作内页的空壳（正文区 / 贴纸槽 / 揉掉·落笔）', () => {
    const panel = bookPanelHTML();
    expect(panel).toContain('bz-diary-wsp-area');
    expect(panel).toContain('bz-diary-wsp-tools');
    expect(panel).toContain('data-wact="discard"');
    expect(panel).toContain('data-wact="save"');
    // 旧写日记弹窗的挂点不再出现在书桌上（那条路已由内页接手）
    expect(panel).not.toContain('add-diary-popup');
  });

  it('ADR-0233：开册进度纸条与进度条挂点在位（读全量之前书是空的）', () => {
    const panel = bookPanelHTML();
    expect(panel).toContain('bz-diary-loading');
    expect(panel).toContain('bz-diary-ld-title');
    expect(panel).toContain('bz-diary-ld-bar');
  });

  it('条目头不印系统「加密」签：纯层常量单源（不再硬编码字面量）', () => {
    const html = sealHTML(
      mk({ date: '2026-08-18', kind: 'diary', tags: ['日记', '加密'] }),
      []
    );
    expect(html).toContain('日记');
    expect(html).not.toContain('加密');
  });

  it('灯箱序号 -1 的照片不发 data-lb（取不到索引时不摆一个点了没反应的相框）', () => {
    const e = mk({ date: '2026-08-18', kind: 'diary', segments: [mkSegMedia('x.png', 'img')] });
    const html = photoHTML({ name: 'x.png', kind: 'img' }, e, -1, CTX);
    expect(html).not.toContain('data-lb');
    expect(photoHTML({ name: 'x.png', kind: 'img' }, e, 0, CTX)).toContain('data-lb="0"');
  });

  it('加密条目直接摊明文（火漆信封已退役，2026-11-06）', () => {    const sealed = mk({
      date: '2026-08-18',
      kind: 'diary',
      encrypted: true,
      segments: [{ kind: 'text', text: '解锁后看得见的话' }],
    });
    const htmls = entryBlockHTMLs(sealed, CTX);
    expect(htmls.join('\n')).not.toContain('bz-diary-envelope');
    expect(htmls.join('\n')).toContain('解锁后看得见的话');
  });

  it('加密条目以加密身份渲全文：媒体只留 data-enc-name 挂载点，不发 src；灯箱号照发', () => {
    const sealed = mk({
      date: '2026-08-18',
      kind: 'diary',
      encrypted: true,
      segments: [{ kind: 'text', text: '藏在保险库里的话' }, mkSegMedia('secret.png', 'img'), mkSegMedia('v.m4a', 'audio')],
    });
    const joined = entryBlockHTMLs(sealed, CTX).join('\n');
    expect(joined).not.toContain('bz-diary-envelope');
    expect(joined).toContain('藏在保险库里的话');
    expect(joined).toContain('data-enc-name="secret.png"');
    expect(joined).toContain('data-enc-kind="img"');
    expect(joined).toContain('data-enc-name="v.m4a"');
    expect(joined).not.toMatch(/<img[^>]* src=/);
    // 图片仍进灯箱（点开时按需解密原层）
    expect(joined).toContain('data-lb="0"');
    // 明文条目的同一段照常解析 src
    const plain = mk({ date: '2026-08-18', kind: 'diary', segments: [mkSegMedia('secret.png', 'img')] });
    const plainHtml = entryBlockHTMLs(plain, CTX).join('\n');
    expect(plainHtml).toContain(' src="app://vault/secret.png"');
    expect(plainHtml).toContain('data-lb="0"');
    expect(plainHtml).not.toContain('data-enc-name');
  });
});

describe('域样式：换代留下的痕迹', () => {
  const css = () => readFileSync(resolve(process.cwd(), 'src/diary/styles.css'), 'utf8');

  it('回忆墙选择器整族退役（桌面卡 / 移动全屏 / 条目卡 / 日期筛选 / 墙区）', () => {
    const text = css();
    for (const gone of ['.bz-diary-item', '.bz-diary-mob', '.bz-diary-datefilter', '.bz-diary-wall', '.bz-diary-day-head']) {
      expect(text, `${gone} 应随回忆墙退役`).not.toContain(gone);
    }
  });

  it('ADR-0230 决策 3：不引外链字体、不 @font-face、不 @import', () => {
    const text = css();
    expect(text).not.toMatch(/@import\s/);
    expect(text).not.toMatch(/@font-face/);
    expect(text).not.toMatch(/fonts\.(googleapis|gstatic)/);
    expect(text).not.toContain('cdn.');
  });

  it('书页版的域根与书口在位（.bz-diary-scene / .bz-diary-book / 年份色阶 8 档）', () => {
    const text = css();
    expect(text).toContain('.bz-diary-scene');
    expect(text).toContain('.bz-diary-book');
    for (const cls of ['.bz-diary-ey-0', '.bz-diary-ey-7']) expect(text).toContain(cls);
  });
});

// ============================================================
//  三、控制器（书桌搭起来 + 文具接线 + 便签分流）
// ============================================================

describe('DiaryAppController · 首屏与建书', () => {
  it('show() 搭出唯一域根并翻开：3 页（2 天 + 1 张空白背面），日戳按天各一枚', async () => {
    const c = await openBook();
    const root = q('.bz-diary-scene');
    expect(document.querySelectorAll('.bz-diary-scene').length).toBe(1);
    expect(root.style.display).toBe('flex');
    expect(c.root).toBe(root);

    // 夹具里 2026-08-19（日记/信/影视/书四则同日）与 2025-01-01（一则）→ 两天
    expect(qa('.bz-diary-b-daystamp').map((el) => el.dataset.date)).toEqual(['2026-08-19', '2025-01-01']);
    // 每则一枚类型签：4 + 1 = 5 则
    expect(qa('.bz-diary-b-seal').length).toBe(5);
    // 票根 / 藏书票 / 信笺标题 / 信笺正文
    expect(qa('.bz-diary-ticket').length).toBe(1);
    expect(qa('.bz-diary-exlibris').length).toBe(1);
    expect(qa('.bz-diary-b-head').length).toBe(1);
    // 段落里的 `#随手记` 被提到类型签，正文里不再出现
    expect(q('.bz-diary-seal-hashes').textContent).toContain('#随手记');
    expect(q('.bz-diary-b-para').textContent).not.toContain('#随手记');
  });

  it('StPageFlip 建书契约：页数与页序、无扉页、禁四角点击、翻页时长', async () => {
    await openBook();
    const rec = lastFlip();
    expect(rec.items.length).toBe(3);
    expect(rec.opts.showCover).toBe(false);
    expect(rec.opts.disableFlipByClick).toBe(true);
    expect(rec.opts.showPageCorners).toBe(false);
    // 620 太拖（原型里翻一页像等半拍），按手感收到 380 → 240（用户拍板「动画简单为主」）
    expect(rec.opts.flippingTime).toBe(240);
    // 翻页阴影整件关掉：那道扫过纸面的深影是每帧重算渐变的主要开销
    expect(rec.opts.drawShadow).toBe(false);
    expect(rec.opts.size).toBe('fixed');
    // 页内元素真的装进了页容器
    expect(rec.items[0].querySelector('.bz-diary-b-daystamp')).toBeTruthy();
    // 补出来的空白背面（第 1 页）不印页码：有内容的两页才有页码
    expect(rec.items[0].querySelector('.bz-diary-page-no')).toBeTruthy();
    expect(rec.items[1].querySelector('.bz-diary-page-no')).toBeNull();
    expect(rec.items[2].querySelector('.bz-diary-page-no')).toBeTruthy();
  });

  it('窄屏建日卷：一天一卷、页号即天号、不走 StPageFlip、无页码无翻页钮', async () => {
    const c = await openBook();
    const before = flipRecords.length;
    window.innerWidth = 412;
    window.dispatchEvent(new Event('resize'));
    await vi.waitFor(() => expect(qa('.bz-diary-day').length).toBeGreaterThan(0));

    expect(flipRecords.length).toBe(before); // 一只 StPageFlip 都没建：窄屏没有翻页这回事
    expect(qa('.bz-diary-page-item').length).toBe(0);
    const secs = qa('.bz-diary-day');
    expect(secs.length).toBeGreaterThan(1);
    expect(qa('.bz-diary-day.bz-diary-day-on').length).toBe(1); // 一次只在屏上摆一卷
    for (const s of secs) {
      // 一天一卷：每卷只有一枚日戳（分页那条路会一天铺成好几页，这里不会）
      expect(s.querySelectorAll('.bz-diary-b-daystamp').length).toBe(1);
    }
    // this.pages 在窄屏 = 天列表（页号即天号），书口索引 / 台历跳日那几条按页号算的路照旧可用
    expect((c as unknown as { pages: unknown[] }).pages.length).toBe(secs.length);
    // 页码与翻页钮都去掉（用户拍板：移动端不要）
    expect(q('.bz-diary-page-no')).toBeNull();
    expect(q('[data-pf]')).toBeNull();

    window.innerWidth = 1024;
    window.dispatchEvent(new Event('resize'));
    await vi.waitFor(() => expect(flipRecords.length).toBeGreaterThan(before));
    expect(qa('.bz-diary-day').length).toBe(0); // 日卷已拆，回到跨页书
  });

  it('书口年份染色：跨年才画，色阶类按年序轮转（几何走内联，颜色走类）', async () => {
    await openBook();
    const years = qa('.bz-diary-edge-year');
    expect(years.length).toBe(2);
    expect(years[0].className).toContain('bz-diary-ey-0');
    expect(years[1].className).toContain('bz-diary-ey-1');
    expect(years[0].style.top).not.toBe('');
  });

  it('重排会先销毁旧书再建新书（库的 destroy 摘掉容器，必须放回去）', async () => {
    const c = await openBook();
    const first = lastFlip();
    const host = first.host;
    (c as unknown as { relayout: (land: Record<string, unknown>) => void }).relayout({});
    expect(first.destroyed).toBe(true);
    expect(flipRecords.length).toBe(2);
    const second = lastFlip();
    expect(second.host).toBe(host); // 同一个容器被放回书芯
    expect(second.host.isConnected).toBe(true);
    expect(qa('.bz-diary-page-item').length).toBe(3);
  });

  it('收起态窗口改了不重排：书盒此时是 0×0，建出来的书整页会挪到书外', async () => {
    const c = await openBookWithGeometry();
    const built = flipRecords.length;
    c.hide();
    expect(q('.bz-diary-scene').style.display).toBe('none');
    expect(qa('.bz-diary-page-item').length).toBe(0); // 收起即拆书芯（上锁语义）
    window.innerWidth = 900; // 拖动窗口：书盒跟着变窄，几何真的变了
    window.dispatchEvent(new Event('resize'));
    await new Promise((r) => setTimeout(r, 600)); // 让 380ms 防抖真的走完
    expect(flipRecords.length).toBe(built); // 收起后一次都不许建书
    expect(qa('.bz-diary-page-item').length).toBe(0); // 书芯也不许被重新填回来
    window.innerWidth = 1024;
  });

  it('收起态改过尺寸，再翻开按新几何整本重排（不吃快路复用那本坏书）', async () => {
    const c = await openBookWithGeometry();
    c.hide();
    window.innerWidth = 900;
    window.dispatchEvent(new Event('resize'));
    await new Promise((r) => setTimeout(r, 600));
    const beforeShow = flipRecords.length;
    c.show();
    await vi.waitFor(() => expect(flipRecords.length).toBeGreaterThan(beforeShow)); // 翻开必须重建，不许吃快路
    expect(qa('.bz-diary-page-item').length).toBeGreaterThan(0);
    expect(lastFlip().opts.usePortrait).toBe(false); // 900 仍是跨页档
    window.innerWidth = 1024;
  });

  it('收起态换了窗口尺寸，翻开时整本书的缩放要对到当前窗口', async () => {
    const c = await openBook(); // 1024：书要缩一点才进得去
    const zoomBefore = q('.bz-diary-scene').style.getPropertyValue('--bz-diary-book-zoom');
    expect(zoomBefore).not.toBe('');
    expect(zoomBefore).not.toBe('1.0000');
    c.hide();
    window.innerWidth = 700; // 收起后换到窄屏（重开在 380ms 防抖走完之前）
    window.dispatchEvent(new Event('resize'));
    c.show();
    await vi.waitFor(() => expect(q('.bz-diary-scene').style.display).toBe('flex'));
    // 单页档恒为 1：缩放变量必须已经跟上，不能停在上一次的 0.9 几
    expect(q('.bz-diary-scene').style.getPropertyValue('--bz-diary-book-zoom')).toBe('1.0000');
    window.innerWidth = 1024;
  });

  it('回刷读盘在途时收起：读完不许在隐藏态重排，也不许把 bookFresh 置真', async () => {
    const c = await openBookWithGeometry();
    const built = flipRecords.length;
    // 整册回刷的读盘卡在闸上：等按 Esc 收起之后再放行，复现「回刷在途时收起」
    let release!: () => void;
    const gate = new Promise<void>((r) => {
      release = r;
    });
    mocks.loadWallEntries.mockImplementationOnce(async (app: any, real: (a: any) => Promise<any[]>) => {
      await gate;
      return real(app);
    });
    const p = (c as unknown as { loadAndRelayout: () => Promise<void> }).loadAndRelayout();
    c.hide();
    expect(q('.bz-diary-scene').style.display).toBe('none');
    release();
    await p;

    // 隐藏态书盒是 0×0：这一刻排出来的书整页会被挪到书外，不许排、也不许记成「书是新的」
    expect(flipRecords.length).toBe(built);
    expect(qa('.bz-diary-page-item').length).toBe(0);
    expect((c as unknown as { bookFresh: boolean }).bookFresh).toBe(false);

    // 再翻开按当前真实几何整本重排，不吃快路复用那本坏书
    c.show();
    await vi.waitFor(() => expect(flipRecords.length).toBeGreaterThan(built));
    expect(qa('.bz-diary-page-item').length).toBeGreaterThan(0);
  });

  it('后台续读落地时已经收起：不许在隐藏态重排，也不许把 bookFresh 置真', async () => {
    const c = await openBookWithGeometry();
    const built = flipRecords.length;
    const late = mk({
      date: '2024-01-01',
      time: '08:00',
      kind: 'diary',
      tags: ['日记'],
      content: '更早的一篇',
      text: '更早的一篇',
      filename: '我的/日记/2401010800.md',
      lineNumber: 1,
      id: 'late-old',
    });
    let release!: () => void;
    const gate = new Promise<void>((r) => {
      release = r;
    });
    mocks.loadWallEntries.mockImplementationOnce(async (app: any, real: (a: any) => Promise<any[]>) => {
      const base = await real(app);
      await gate;
      return [...base, late]; // 续读补到更旧的一天：第 1 卷卷尾变长
    });
    const p = (c as unknown as { syncEntriesFromStream: () => Promise<void> }).syncEntriesFromStream();
    c.hide();
    release();
    await p;

    expect(flipRecords.length).toBe(built);
    expect(qa('.bz-diary-page-item').length).toBe(0);
    expect((c as unknown as { bookFresh: boolean }).bookFresh).toBe(false);
  });

  it('从跨页拉窄到单页：日卷不许继承翻页库钉在宿主上的宽度', async () => {
    await openBook();
    const host = q('.bz-diary-flipbook');
    // 真库建跨页书时会给宿主写这组内联值（jsdom 替身不写，这里手造）
    host.style.minWidth = '1040px';
    host.style.maxWidth = '1040px';
    host.style.minHeight = '700px';
    window.innerWidth = 600;
    window.dispatchEvent(new Event('resize'));
    await vi.waitFor(() => expect(qa('.bz-diary-day').length).toBeGreaterThan(0));
    expect(host.style.minWidth).toBe(''); // 宿主必须还回 CSS，日卷才按 100vw 铺
    expect(host.style.maxWidth).toBe('');
    window.innerWidth = 1024;
  });

  it('窄屏（≤720px）改走日卷、不再建 StPageFlip；宽回来再建跨页书', async () => {
    await openBook();
    expect(lastFlip().opts.usePortrait).toBe(false);
    expect(q('.bz-diary-scene').classList.contains('bz-diary-single')).toBe(false);

    const before = flipRecords.length;
    window.innerWidth = 600;
    window.dispatchEvent(new Event('resize'));
    await vi.waitFor(() => expect(qa('.bz-diary-day').length).toBeGreaterThan(0));
    // 窄屏不建库（用户拍板 2026-10-16：不要翻页特效，一天一卷自己滚）
    expect(flipRecords.length).toBe(before);
    expect(q('.bz-diary-scene').classList.contains('bz-diary-single')).toBe(true);
    expect(qa('.bz-diary-page-item').length).toBe(0);
    expect(qa('.bz-diary-day.bz-diary-day-on').length).toBe(1);

    window.innerWidth = 1024;
    window.dispatchEvent(new Event('resize'));
    await vi.waitFor(() => expect(flipRecords.length).toBeGreaterThan(before));
    expect(lastFlip().opts.usePortrait).toBe(false);
    expect(qa('.bz-diary-day').length).toBe(0);
  });

  it('跨页档页内滚不动（overflow:hidden）：滚轮一律归翻页，不扣在一个滚不动的页上', async () => {
    await openBook();
    const rec = lastFlip();
    const inner = q('.bz-diary-page-inner');
    // jsdom 没有排版：手造「内容比页高」，可滚性则取样式（跨页档就是 hidden）
    Object.defineProperty(inner, 'scrollHeight', { value: 900, configurable: true });
    Object.defineProperty(inner, 'clientHeight', { value: 400, configurable: true });
    inner.style.overflowY = 'hidden';

    const before = rec.page;
    inner.dispatchEvent(new WheelEvent('wheel', { deltaY: 120, bubbles: true, cancelable: true }));
    expect(rec.page).toBe(before + 1); // 溢出也照样翻得动
  });

  it('窄屏一天一卷真能滚时，滚轮先归卷（滚到头才换天）', async () => {
    const c = await openBook();
    window.innerWidth = 412;
    window.dispatchEvent(new Event('resize'));
    await vi.waitFor(() => expect(qa('.bz-diary-day').length).toBeGreaterThan(0));

    const day = q('.bz-diary-day.bz-diary-day-on');
    const inner = day.querySelector<HTMLElement>('.bz-diary-page-inner') || day;
    Object.defineProperty(inner, 'scrollHeight', { value: 900, configurable: true });
    Object.defineProperty(inner, 'clientHeight', { value: 400, configurable: true });
    inner.style.overflowY = 'auto';

    const dayBefore = q('.bz-diary-day.bz-diary-day-on').dataset.date;
    inner.dispatchEvent(new WheelEvent('wheel', { deltaY: 120, bubbles: true, cancelable: true }));
    // 这一卷还没滚到底 → 滚轮归它，不换天
    expect(q('.bz-diary-day.bz-diary-day-on').dataset.date).toBe(dayBefore);
    expect((c as unknown as { single: boolean }).single).toBe(true);

    window.innerWidth = 1024; // 复位：别把后面的跨页用例带进窄屏档
    window.dispatchEvent(new Event('resize'));
  });

  it('滚轮翻页节流；键盘 ← → 翻页；Esc 无浮层时翻回最新', async () => {
    await openBook();
    const rec = lastFlip();
    const book = q('.bz-diary-book');
    const wheel = (d: number) =>
      book.dispatchEvent(new WheelEvent('wheel', { deltaY: d, bubbles: true, cancelable: true }));

    expect(rec.page).toBe(0); // 翻开就是最新那一篇
    wheel(120); // 向下滚 = 往后翻
    expect(rec.page).toBe(1);
    wheel(120); // 节流窗（560ms）内：这一下不翻
    expect(rec.page).toBe(1);

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    expect(rec.page).toBe(2); // 3 页（0/1/2），到顶
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    expect(rec.page).toBe(1);

    // Esc：无任何浮层 → 回到最新那一页（第 0 页）
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(rec.page).toBe(0);
    expect(q('.bz-diary-toast').textContent).toContain('翻到最新');
  });
});

describe('DiaryAppController · 文具四项接线', () => {
  it('写 → 书内写作内页；找 → 放大镜纸条；跳 → 台历；类 → 贴纸册', async () => {
    const c = await openBook();
    const tact = (n: string) => q(`.bz-diary-tools [data-tact="${n}"]`);
    expect(qa('.bz-diary-tools [data-tact]').length).toBe(4);

    tact('pencil').click();
    expect(q('.bz-diary-wsp').hidden).toBe(false); // ADR-0233：写作在书里的纸上，不开宿主弹窗
    q('[data-wact="discard"]').click(); // 空纸：直接揉掉，不留草稿
    expect(q('.bz-diary-wsp').hidden).toBe(true);

    tact('lens').click();
    expect(q('.bz-diary-slip').hidden).toBe(false);
    // 纸条标题按书页版式带字距（书页正字排印，不是回忆墙的密排标题）
    expect(q('.bz-diary-slip-title').textContent).toContain('放 大 镜');
    (c as unknown as { closeSlip: () => void }).closeSlip();

    tact('calendar').click();
    expect(q('.bz-diary-cal-pop').hidden).toBe(false);
    expect(q('.bz-diary-cal-ym').textContent).toBe('2026 年 8 月'); // 落最新一则所在的年月
    // 有日记的那天可点，点它就跳过去
    expect(qa('.bz-diary-cal-cell.bz-diary-has').length).toBe(1);
    (c as unknown as { closeCal: () => void }).closeCal();

    tact('stickers').click();
    expect(q('.bz-diary-album-pop').hidden).toBe(false);
    const stickers = qa('.bz-diary-ap-sticker').map((el) => el.textContent || '');
    expect(stickers.some((t) => t.includes('日记'))).toBe(true);
    expect(q('.bz-diary-ap-confirm').hidden).toBe(true); // 只留「按类翻」一种模式
  });

  it('贴纸册按类重装订：点一张只留带该类标签的条目，书口按新页重建', async () => {
    const c = await openBook();
    q('.bz-diary-tools [data-tact="stickers"]').click();
    const sticker = qa('.bz-diary-ap-sticker').find((el) => (el.textContent || '').includes('日记'))!;
    sticker.click();
    await vi.waitFor(() => expect(q('.bz-diary-filter-tab').classList.contains('bz-diary-on')).toBe(true));
    expect((c as unknown as { filterTag: string | null }).filterTag).toBe('日记');
    expect(qa('.bz-diary-b-seal').length).toBe(2); // 只剩两则日记
    expect(lastFlip().items.length).toBe(3); // 两天 → 3 页（含一张空白背面）

    // 取下书签 → 整本册子回来
    q('.bz-diary-filter-tab').click();
    await vi.waitFor(() => expect(qa('.bz-diary-b-seal').length).toBe(5));
    expect(q('.bz-diary-filter-tab').classList.contains('bz-diary-on')).toBe(false);
  });

  it('书口点一下抽出「册页索引」：一年一段、一月一行，行上带卷号与月份（ADR-0259）', async () => {
    await openBook();
    q('.bz-diary-bk-edge').click();
    expect(q('.bz-diary-sheet').hidden).toBe(false);
    expect(q('.bz-diary-sh-title').textContent).toContain('索');
    expect(qa('.bz-diary-idx-year').length).toBe(2); // 2026 / 2025
    const rows = qa('.bz-diary-idx-row');
    expect(rows.length).toBe(2); // 2026-08 / 2025-01
    /* 一册只装一卷之后，行上记的是「哪一卷 + 哪个月」，右侧一律报卷号（不混页码） */
    expect(rows[0].dataset.jumpVol).toBe('1');
    expect(rows[0].dataset.jumpMonth).toBe('2026-08');
    expect(rows[0].textContent).toContain('卷 1');
  });

  it('放大镜命中整本划荧光笔，且新一次检索先拆旧笔（手写 ==高亮== 不动）', async () => {
    await openBook();
    q('.bz-diary-tools [data-tact="lens"]').click();
    const input = q<HTMLInputElement>('.bz-diary-slip-input');
    input.value = '猫';
    q('.bz-diary-slip-row .bz-diary-slip-btn.bz-diary-primary').click();
    expect(q('.bz-diary-slip').hidden).toBe(true);
    await vi.waitFor(() => expect(qa('.bz-diary-page-item mark.bz-diary-hl-on').length).toBe(1));
    expect(q('.bz-diary-toast').textContent).toContain('荧光笔');

    // 没命中 → 弹「没找到」纸条，退出搜索册、拆掉旧笔
    await vi.waitFor(() => expect(qa('mark.bz-diary-hl-on').length).toBe(1));
    q('.bz-diary-tools [data-tact="lens"]').click();
    const input2 = q<HTMLInputElement>('.bz-diary-slip-input');
    input2.value = '绝无此词';
    q('.bz-diary-slip-row .bz-diary-slip-btn.bz-diary-primary').click();
    await vi.waitFor(() => expect(q('.bz-diary-slip-title').textContent).toContain('没'));
    expect(qa('mark.bz-diary-hl-on').length).toBe(0); // 新一次检索先拆旧笔
    expect((DiaryAppController.getInstance() as unknown as { searchKw: string | null }).searchKw).toBeNull();
  });

  it('台历点有日记的那天 → 翻到那天；没落笔的那天只提示', async () => {
    const c = await openBook();
    q('.bz-diary-tools [data-tact="calendar"]').click();
    const day = q('.bz-diary-cal-cell.bz-diary-has');
    const dayDate = `2026-08-${day.dataset.d!.padStart(2, '0')}`;
    day.click();
    expect(q('.bz-diary-cal-pop').hidden).toBe(true);
    expect(lastFlip().page).toBe(0); // 2026-08-19 就是第 0 页
    (c as unknown as { jumpToDay: (d: string) => void }).jumpToDay('2026-08-15');
    expect(q('.bz-diary-toast').textContent).toContain('没落笔');
  });

  it('台历跳到书尾那天：真翻过去了（不是停在第 0 页的假绿）', async () => {
    await openBook();
    // 夹具里 2025-01-01 那则排在第 1 页（2026-08-19 的一页 + 它自己那页）
    q('.bz-diary-tools [data-tact="calendar"]').click();
    q('.bz-diary-cal-nav[data-nav="-1"]').click(); // 2025-01 在 2026-08 之前
    // 一直往回翻到有落笔的月份（夹具最旧是 2025-01）
    for (let i = 0; i < 24 && !qa('.bz-diary-cal-cell.bz-diary-has').length; i++) {
      q('.bz-diary-cal-nav[data-nav="-1"]').click();
    }
    expect(qa('.bz-diary-cal-cell.bz-diary-has').length).toBeGreaterThan(0);
    q('.bz-diary-cal-cell.bz-diary-has').click();
    expect(lastFlip().page).toBeGreaterThan(0); // 真的翻到后面那一页去了
  });

  it('筛选态下台历「当天几则」只数这本册子里有的（标着有，就得点得动）', async () => {
    const c = await openBook();
    q('.bz-diary-tools [data-tact="stickers"]').click();
    qa('.bz-diary-ap-sticker')
      .find((el) => (el.textContent || '').includes('日记'))!
      .click();
    await vi.waitFor(() => expect((c as unknown as { filterTag: string | null }).filterTag).toBe('日记'));

    q('.bz-diary-tools [data-tact="calendar"]').click();
    const day = qa('.bz-diary-cal-cell.bz-diary-has').find((el) => el.dataset.d === '19')!;
    // 2026-08-19 那天总共有 4 则（日记/信/影视/书），挂「日记」标后册子里只剩 1 则
    expect(day.dataset.n).toBe('1');
    day.click();
    expect(lastFlip().page).toBe(0);
    expect(q('.bz-diary-toast').textContent).not.toContain('没落笔');
  });

  it('检索命中书尾那一则：单独订成搜索册，落第 0 页并划荧光笔（不再跳页）', async () => {
    const c = await openBook();
    q('.bz-diary-tools [data-tact="lens"]').click();
    q<HTMLInputElement>('.bz-diary-slip-input').value = '元旦';
    q('.bz-diary-slip-row .bz-diary-slip-btn.bz-diary-primary').click();
    /* 「元旦那天」在 2025-01-01，是原本的第 1 页；订成搜索册后册里只剩这一则，落第 0 页 */
    const visible = (c as unknown as { visibleEntries: () => WallEntry[] }).visibleEntries.bind(c);
    expect(visible().length).toBe(1);
    expect(visible()[0].content).toContain('元旦');
    expect(lastFlip().page).toBe(0);
    await vi.waitFor(() => expect(qa('mark.bz-diary-hl-on').length).toBeGreaterThan(0));
  });
});

describe('DiaryAppController · 便签菜单（右键 / 长按）', () => {
  /** 取某则条目的可点元素（`data-eid` 落在块根上） */
  function blockOf(kind: string): HTMLElement {
    const sel =
      kind === 'movie'
        ? '.bz-diary-ticket'
        : kind === 'book'
          ? '.bz-diary-exlibris'
          : '.bz-diary-b-para';
    const el = q(sel);
    return el.closest<HTMLElement>('[data-eid]')!;
  }

  function openMenuOn(el: HTMLElement): HTMLElement[] {
    el.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: 40, clientY: 50 }));
    const menu = q('.bz-diary-menu');
    expect(menu.hidden).toBe(false);
    return qa('.bz-diary-menu .bz-diary-mn-item').filter((i) => !i.hidden);
  }

  it('普通日记条目：改字 / 换贴纸 / 收进信封 / 誊录正文 / 誊录位置 / 撕掉；无「拆信/取出」', async () => {
    await openBook();
    const acts = openMenuOn(blockOf('diary')).map((i) => i.dataset.act);
    expect(acts).toEqual(['open', 'edit', 'retype', 'envelope', 'copytext', 'copylink', 'tear']);
  });

  it('影视/书条目：只能誊录（无加密/删除入口，写层语义错位）', async () => {
    await openBook();
    const acts = openMenuOn(blockOf('movie')).map((i) => i.dataset.act);
    // 影视有自己的 md（filename 是完整 vault 路径）→ 打开笔记可用；誊录位置同样可用
    expect(acts).toEqual(['open', 'copytext', 'copylink']);
  });

  it('加密条目：解密 / 撕掉（文案改成销毁密文），无「加密」与「打开笔记」', async () => {
    const c = await openBook();
    // 直接把一枚加密条目并入册子并挂上加密书签（解锁态由 mergeEncryptedEntries 真跑，这里只验菜单分流）
    mocks.isUnlocked.mockReturnValue(true);
    mocks.loadEncryptedEntries.mockResolvedValue([
      { date: '2026-08-10', time: '21:00', tags: ['日记', '加密'], emoji: '🔐', content: '密文', filename: 'vault/x', id: 'enc-1', noteId: 'note-9' },
    ]);
    (c as unknown as { filterTag: string | null }).filterTag = '加密';
    await (c as unknown as { loadAndRelayout: () => Promise<void> }).loadAndRelayout();
    const block = q('.bz-diary-b-para').closest<HTMLElement>('[data-eid]')!;
    const acts = openMenuOn(block);
    expect(acts.map((i) => i.dataset.act)).toEqual(['takeout', 'copytext', 'tear']);
    expect(acts.find((i) => i.dataset.act === 'takeout')!.textContent).toContain('解密');
    expect(acts.find((i) => i.dataset.act === 'tear')!.textContent).toContain('销毁密文');
  });

  it('「打开笔记」：收起这本册子再打开条目原文（日记走本域跳原文）', async () => {
    await openBook();
    openMenuOn(blockOf('diary'));
    q('.bz-diary-menu .bz-diary-mn-item[data-act="open"]').click();
    await vi.waitFor(() => expect(mocks.jumpToDiaryEntry).toHaveBeenCalledTimes(1));
    expect(mocks.jumpToDiaryEntry.mock.calls[0][0]).toMatchObject({
      filePath: DIARY_PATH,
      time: '23:02',
    });
    // 书不收起来 = 笔记被盖在书背后（「打开了但看不见」）
    expect(q('.bz-diary-scene').style.display).toBe('none');
  });

  it('「打开笔记」：影视/书打开自己那份 md（没有 filePath，走 filename）', async () => {
    await openBook();
    const linkSpy = vi.spyOn((getApp() as any).workspace, 'openLinkText');
    openMenuOn(blockOf('movie'));
    q('.bz-diary-menu .bz-diary-mn-item[data-act="open"]').click();
    await vi.waitFor(() => expect(linkSpy).toHaveBeenCalled());
    expect(linkSpy.mock.calls[0][0]).toBe('我的/影视/film');
  });

  it('「换张贴纸」：在书里摊开贴纸册盖（不再开宿主弹窗），盖上去即落盘', async () => {
    await openBook();
    openMenuOn(blockOf('diary'));
    q('.bz-diary-menu .bz-diary-mn-item[data-act="retype"]').click();

    expect(q('.bz-diary-album-pop').hidden).toBe(false); // 书里的贴纸册
    expect(document.getElementById('diary-tag-selector-mask')).toBeNull(); // 旧「选择类型」弹窗已退役

    /* 换贴纸模式：列全部能贴的（不只列用过的），当前这一条的贴纸先盖上 */
    const on = () => qa('.bz-diary-ap-sticker').filter((el) => el.classList.contains('bz-diary-on')).map((el) => el.dataset.tag);
    expect(on()).toEqual(['日记']);
    expect(qa('.bz-diary-ap-sticker').length).toBeGreaterThan(5);
    expect(q('.bz-diary-ap-confirm').hidden).toBe(false);

    const ride = qa('.bz-diary-ap-sticker').find((el) => el.dataset.tag === '骑行')!;
    ride.click();
    expect(on()).toEqual(['日记', '骑行']);
    q('.bz-diary-ap-confirm').click();
    await vi.waitFor(() => expect(vault.files.get(DIARY_PATH)).toContain('骑行'));
    expect(q('.bz-diary-album-pop').hidden).toBe(true);
  });

  it('「换张贴纸」定位不到那一条：不写盘、册子不关、报一条错误', async () => {
    const c = await openBook();
    openMenuOn(blockOf('diary'));
    q('.bz-diary-menu .bz-diary-mn-item[data-act="retype"]').click();
    const before = vault.files.get(DIARY_PATH);
    const ride = qa('.bz-diary-ap-sticker').find((el) => el.dataset.tag === '骑行')!;
    ride.click();

    // 落点对不上：换成文件里没有的时辰（写层按 filePath + time 定位，就匹配不到条目）
    const box = c as unknown as { albumTarget: Record<string, unknown> | null };
    box.albumTarget = { ...box.albumTarget!, time: '01:23' };

    q('.bz-diary-ap-confirm').click();
    await vi.waitFor(() => expect(getNoticeMessages().join('\n')).toContain('贴纸没有换'));
    expect(vault.files.get(DIARY_PATH)).toBe(before); // 一个字都没改
    expect(q('.bz-diary-album-pop').hidden).toBe(false); // 册子留着，能再试
  });

  it('「盖上去」防连点：上一笔还没落完，再点一下不排队', async () => {
    const c = await openBook();
    openMenuOn(blockOf('diary'));
    q('.bz-diary-menu .bz-diary-mn-item[data-act="retype"]').click();
    qa('.bz-diary-ap-sticker').find((el) => el.dataset.tag === '骑行')!.click();

    // 真连点时第一下在 await 之前就把 busy 立住了；这里直接把位立起来验「第二下被丢掉」
    const box = c as unknown as { albumBusy: boolean };
    box.albumBusy = true;
    q('.bz-diary-ap-confirm').click();
    await new Promise((r) => setTimeout(r, 50)); // 足够一笔真写得完：没写就是真没写
    expect(vault.files.get(DIARY_PATH)).not.toContain('骑行'); // 这一下没排进写层

    box.albumBusy = false;
    q('.bz-diary-ap-confirm').click();
    await vi.waitFor(() => expect(vault.files.get(DIARY_PATH)).toContain('骑行'));
  });

  it('「誊录正文」把纯文本写进剪贴板', async () => {
    await openBook();
    openMenuOn(blockOf('diary'));
    q('.bz-diary-menu .bz-diary-mn-item[data-act="copytext"]').click();
    await vi.waitFor(() => expect((navigator.clipboard.writeText as any).mock.calls.length).toBe(1));
    expect((navigator.clipboard.writeText as any).mock.calls[0][0]).toContain('被猫盯着');
  });

  it('「誊录位置」：普通条目交 entry-actions 拼锚点双链；影视条目本地拼文件级双链', async () => {
    const c = await openBook();
    await (c as unknown as { copyLink: (e: WallEntry) => Promise<void> }).copyLink(
      mk({ date: '2026-08-19', kind: 'diary', filename: DIARY_PATH, filePath: DIARY_PATH, emoji: '📖', time: '23:02' })
    );
    expect(mocks.copyDiaryLink).toHaveBeenCalledWith({
      filename: DIARY_PATH,
      filePath: DIARY_PATH,
      emoji: '📖',
      time: '23:02',
    });

    await (c as unknown as { copyLink: (e: WallEntry) => Promise<void> }).copyLink(
      mk({ date: '2026-08-19', kind: 'movie', filename: MOVIE_PATH })
    );
    expect((navigator.clipboard.writeText as any).mock.calls.at(-1)[0]).toBe('[[我的/影视/film]]');
    expect(mocks.copyDiaryLink).toHaveBeenCalledTimes(1); // 影视不走 entry-actions
  });

  it('右键菜单夹在窗口内（上下都夹，窗口比菜单窄时 left 不为负）', async () => {
    await openBook();
    const el = blockOf('diary');
    el.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: -50, clientY: 99999 }));
    expect(Number.parseFloat(q('.bz-diary-menu').style.left)).toBeGreaterThanOrEqual(10);
    expect(Number.parseFloat(q('.bz-diary-menu').style.top)).toBeGreaterThanOrEqual(10);
  });

  it('点菜单外面关掉它；Esc 也关', async () => {
    await openBook();
    openMenuOn(blockOf('diary'));
    document.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    expect(q('.bz-diary-menu').hidden).toBe(true);

    openMenuOn(blockOf('diary'));
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(q('.bz-diary-menu').hidden).toBe(true);
  });

  it('长按 500ms 开便签，移动超阈值就取消（触屏唯一入口）', async () => {
    Platform.isMobile = true;
    await openBook();
    const el = blockOf('diary');
    const touch = (type: string, x: number, y: number): TouchEvent => {
      const ev = new TouchEvent(type, { bubbles: true, cancelable: true });
      Object.defineProperty(ev, 'touches', { value: [{ clientX: x, clientY: y }] });
      return ev;
    };
    el.dispatchEvent(touch('touchstart', 10, 10));
    await new Promise((r) => setTimeout(r, 560));
    expect(q('.bz-diary-menu').hidden).toBe(false);
    (q('.bz-diary-menu') as HTMLElement).hidden = true;

    el.dispatchEvent(touch('touchstart', 10, 10));
    el.dispatchEvent(touch('touchmove', 60, 60)); // 超过 12px → 取消
    await new Promise((r) => setTimeout(r, 560));
    expect(q('.bz-diary-menu').hidden).toBe(true);
    Platform.isMobile = false;
  });
});

describe('DiaryAppController · 正文里的外链', () => {
  it('点纸面上的外链 → 走 window.open 交给系统浏览器，且不冒泡给别的点击逻辑', async () => {
    vault.files.set(
      '我的/日记/2608200900.md',
      serializeDiaryEntryFile(
        { date: '2026-08-20', time: '09:00' },
        ['日记'],
        '[原话](https://example.com/a?b=1&c=2) 后面还有话'
      )
    );
    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null);
    try {
      await openBook();
      const a = q('a.bz-diary-link');
      a.click();
      expect(openSpy).toHaveBeenCalledTimes(1);
      expect(openSpy.mock.calls[0][0]).toBe('https://example.com/a?b=1&c=2');
      expect(q('.bz-diary-menu').hidden).toBe(true); // 没顺带开出便签菜单
    } finally {
      openSpy.mockRestore();
    }
  });
});

/** 造一条带坐标的触摸事件（jsdom 的 TouchEvent 不接构造参数，坐标得自己挂） */
function diaryTouch(type: string, x: number, y: number): TouchEvent {
  const ev = new TouchEvent(type, { bubbles: true, cancelable: true });
  const pt = [{ clientX: x, clientY: y }];
  Object.defineProperty(ev, 'touches', { value: type === 'touchend' || type === 'touchcancel' ? [] : pt });
  Object.defineProperty(ev, 'changedTouches', { value: pt });
  return ev;
}

describe('DiaryAppController · 条目动作走真写层', () => {
  it('「收进信封」：二次确认 → 反查真实条目入库 → 摘除原文件（磁盘实变），并广播域事件', async () => {
    await openBook();
    q('.bz-diary-b-para').closest<HTMLElement>('[data-eid]')!.dispatchEvent(
      new MouseEvent('contextmenu', { bubbles: true, clientX: 30, clientY: 30 })
    );
    q('.bz-diary-menu .bz-diary-mn-item[data-act="envelope"]').click();
    await vi.waitFor(() => expect(vault.files.has(DIARY_PATH)).toBe(false));
    // 解锁门禁问的是真保险箱状态（`getSafeManager().unlocked`），不再借通用解锁屏
    expect(mocks.getSafeManager).toHaveBeenCalled();
    expect(mocks.openFlowDialog).toHaveBeenCalledTimes(1);
    // 二次确认穿的是日记本的纸面皮肤（与「撕掉」同一个类），不是 core 的中性灰壳
    expect(mocks.openFlowDialog).toHaveBeenCalledWith(
      expect.objectContaining({
        className: 'bz-diary-flow-dialog',
        title: '加密这篇日记',
      })
    );
    // 入库的是写层反查出的真实条目（filename=条目文件路径、时刻与磁盘一致）
    expect(mocks.encryptEntry.mock.calls[0][0]).toMatchObject({ filename: DIARY_PATH, time: '23:02', lineNumber: 0 });
  });

  it('二次确认取消就不加密（关掉这个出口不该留下半个密文）', async () => {
    await openBook();
    mocks.openFlowDialog.mockResolvedValue('cancel');
    q('.bz-diary-b-para').closest<HTMLElement>('[data-eid]')!.dispatchEvent(
      new MouseEvent('contextmenu', { bubbles: true, clientX: 30, clientY: 30 })
    );
    q('.bz-diary-menu .bz-diary-mn-item[data-act="envelope"]').click();
    await vi.waitFor(() => expect(mocks.openFlowDialog).toHaveBeenCalled());
    expect(mocks.encryptEntry).not.toHaveBeenCalled();
    expect(vault.files.has(DIARY_PATH)).toBe(true);
  });

  it('摘除失败要回滚密文（否则解锁后同一条出现两次、重试越积越多）', async () => {
    await openBook();
    mocks.encryptEntry.mockImplementation(async () => {
      vault.files.delete(DIARY_PATH); // 密文已入库、原文却在摘除前没了
      return { encrypted: true, noteId: 'note-d5' };
    });
    q('.bz-diary-b-para').closest<HTMLElement>('[data-eid]')!.dispatchEvent(
      new MouseEvent('contextmenu', { bubbles: true, clientX: 30, clientY: 30 })
    );
    q('.bz-diary-menu .bz-diary-mn-item[data-act="envelope"]').click();
    await vi.waitFor(() => expect(getNoticeMessages().join('\n')).toContain('摘除未生效'));
    expect(mocks.deleteEncryptedEntry).toHaveBeenCalledWith('note-d5');
  });

  it('摘除原文时抛错 → 同样回滚密文并报「加密失败」（磁盘异常不留双份）', async () => {
    await openBook();
    mocks.encryptEntry.mockResolvedValue({ encrypted: true, noteId: 'note-throw' });
    const del = vi.spyOn(vault, 'delete').mockRejectedValue(new Error('盘坏了'));
    try {
      q('.bz-diary-b-para').closest<HTMLElement>('[data-eid]')!.dispatchEvent(
        new MouseEvent('contextmenu', { bubbles: true, clientX: 30, clientY: 30 })
      );
      q('.bz-diary-menu .bz-diary-mn-item[data-act="envelope"]').click();
      await vi.waitFor(() => expect(mocks.deleteEncryptedEntry).toHaveBeenCalledWith('note-throw'));
      expect(getNoticeMessages().join('\n')).toContain('加密失败');
    } finally {
      del.mockRestore();
    }
  });

  it('「撕掉」：影视条目不着手（提示去对应面板），普通条目交 entry-actions 确认框', async () => {
    const c = await openBook();
    const movie = mk({ date: '2026-08-19', kind: 'movie', filename: MOVIE_PATH });
    await (c as unknown as { tearEntry: (e: WallEntry) => Promise<void> }).tearEntry(movie);
    expect(mocks.showConfirm).not.toHaveBeenCalled();
    expect(getNoticeMessages().join('\n')).toContain('对应面板');

    const diary = mk({
      date: '2026-08-19',
      time: '23:02',
      kind: 'diary',
      filename: DIARY_PATH,
      filePath: DIARY_PATH,
      id: 'e-diary',
      tags: ['日记'],
    });
    await (c as unknown as { tearEntry: (e: WallEntry) => Promise<void> }).tearEntry(diary);
    expect(mocks.showConfirm).toHaveBeenCalledTimes(1);
    expect(mocks.showConfirm.mock.calls[0][0]).toMatchObject({
      filename: DIARY_PATH,
      filePath: DIARY_PATH,
      date: '2026-08-19',
      time: '23:02',
    });
  });

  it('「解密」：reclassifyEntry 成功才广播解密事件，失败保持密文', async () => {
    const c = await openBook();
    const enc = mk({ date: '2026-08-10', time: '21:00', kind: 'diary', tags: ['日记', '加密'], noteId: 'note-9' });
    await (c as unknown as { decryptEntryAction: (e: WallEntry) => Promise<void> }).decryptEntryAction(enc);
    expect(mocks.reclassifyEntry).toHaveBeenCalledWith('note-9', ['日记']);

    mocks.reclassifyEntry.mockResolvedValue(false);
    await (c as unknown as { decryptEntryAction: (e: WallEntry) => Promise<void> }).decryptEntryAction(enc);
    expect(getNoticeMessages().join('\n')).toContain('解密失败');

    // 没有保险箱记录 → 直接拒绝
    await (c as unknown as { decryptEntryAction: (e: WallEntry) => Promise<void> }).decryptEntryAction(
      mk({ date: '2026-08-10', kind: 'diary' })
    );
    expect(getNoticeMessages().join('\n')).toContain('缺少保险箱记录');
  });

  it('加密分类册：点「加密」贴纸先解锁，解锁后摊明文（不再有信封）', async () => {
    const c = await openBook();
    mocks.isUnlocked.mockReturnValue(true);
    mocks.loadEncryptedEntries.mockResolvedValue([
      { date: '2026-08-10', time: '21:00', tags: ['日记', '加密'], emoji: '🔐', content: '摊开的话', filename: 'vault/x', id: 'enc-1', noteId: 'note-9' },
    ]);
    // 贴纸册按类翻：加密贴纸常驻最后一张
    q('.bz-diary-tools [data-tact="stickers"]').click();
    const enc = qa('.bz-diary-ap-sticker').find((el) => el.dataset.tag === '加密')!;
    expect(enc).toBeTruthy();
    enc.click();
    await vi.waitFor(() => expect(q('.bz-diary-filter-tab').classList.contains('bz-diary-on')).toBe(true));
    await vi.waitFor(() => expect(q('.bz-diary-b-para')?.textContent).toContain('摊开的话'));
    expect(q('.bz-diary-envelope')).toBeNull();
  });

  it('锁着点「加密」分类 → 先弹本域火漆密码框，不进入册子', async () => {
    await openBook();
    mocks.isUnlocked.mockReturnValue(false);
    mocks.getSafeManager.mockReturnValue({ unlocked: false, manifest: null });
    q('.bz-diary-tools [data-tact="stickers"]').click();
    const enc = qa('.bz-diary-ap-sticker').find((el) => el.dataset.tag === '加密')!;
    enc.click();
    await vi.waitFor(() => expect(q('.bz-diary-pass').hidden).toBe(false));
    expect(q('.bz-diary-filter-tab').classList.contains('bz-diary-on')).toBe(false);
  });

  it('加密册「全部解密」：确认后逐条解密，事件与提示如实', async () => {
    const c = await openBook();
    mocks.isUnlocked.mockReturnValue(true);
    mocks.reclassifyEntry.mockResolvedValue(true);
    mocks.loadEncryptedEntries.mockResolvedValue([
      { date: '2026-08-10', time: '21:00', tags: ['日记', '加密'], emoji: '🔐', content: '甲', filename: 'vault/a', id: 'enc-1', noteId: 'note-1' },
      { date: '2026-08-11', time: '08:00', tags: ['日记', '加密'], emoji: '🔐', content: '乙', filename: 'vault/b', id: 'enc-2', noteId: 'note-2' },
    ]);
    (c as unknown as { filterTag: string | null }).filterTag = '加密';
    await (c as unknown as { loadAndRelayout: () => Promise<void> }).loadAndRelayout();
    await (c as unknown as { decryptAll: () => Promise<void> }).decryptAll();
    expect(mocks.reclassifyEntry).toHaveBeenCalledTimes(2);
    expect(mocks.reclassifyEntry).toHaveBeenCalledWith('note-1', ['日记']);
    expect(q('.bz-diary-toast').textContent).toContain('全部解密完成');
  });

  it('加密条目摊明文：媒体是挂载点，按需解密补 src，并且能进灯箱', async () => {
    const c = await openBook();
    mocks.isUnlocked.mockReturnValue(true);
    mocks.loadEncryptedEntries.mockResolvedValue([
      {
        date: '2026-08-10',
        time: '21:00',
        tags: ['日记', '加密'],
        emoji: '🔐',
        content: '藏在保险库里的话\n\n![[secret.png]]',
        filename: 'vault/x',
        id: 'enc-1',
        noteId: 'note-9',
      },
    ]);
    mocks.getSafeManager.mockReturnValue({
      unlocked: true,
      manifest: { notes: [{ id: 'note-9', attachments: [{ path: 'secret.png' }] }] },
      decryptAttachmentOriginal: async () => 'QUJD',
    });
    (c as unknown as { filterTag: string | null }).filterTag = '加密';
    await (c as unknown as { loadAndRelayout: () => Promise<void> }).loadAndRelayout();

    const img = q<HTMLImageElement>('img[data-enc-name="secret.png"]');
    expect(img.dataset.encName).toBe('secret.png');
    await vi.waitFor(() => expect(img.getAttribute('src')).toBe('data:image/png;base64,QUJD'));
    // 加密媒体的图片也能进灯箱（点开时按需解密）
    expect(img.closest('.bz-diary-photo')!.getAttribute('data-lb')).toBe('0');
  });

  it('影视票根点「影评全文」/藏书票整张点 → 抽出那张纸', async () => {
    await openBook();
    q('.bz-diary-tk-more').click();
    expect(q('.bz-diary-sheet').hidden).toBe(false);
    expect(q('.bz-diary-sh-title').textContent).toContain('影评');
    q('.bz-diary-sh-close').click();
    expect(q('.bz-diary-sheet').hidden).toBe(true);

    q('.bz-diary-exlibris').click();
    expect(q('.bz-diary-sheet').hidden).toBe(false);
    // 书名在**纸的标题行**（`《某本书》书评`），正文纸只有作者/分类/读毕与书评
    expect(q('.bz-diary-sh-title').textContent).toContain('某本书');
    expect(q('.bz-diary-sheet-body').textContent).toContain('值得一读');
  });

  it('照片点开进灯箱：只有图，一个字都不出（题注与计数已退役）', async () => {
    await openBook();
    const photo = q('.bz-diary-photo');
    expect(photo.dataset.lb).toBe('0');
    photo.click();
    expect(q('.bz-diary-lightbox').hidden).toBe(false);
    expect(q('.bz-diary-lb-media img')).toBeTruthy();
    // 大屏里不带任何文字：白卡上零字，整层除左右两枚翻页箭头外零字（标记里的缩进空白不算）
    expect(q('.bz-diary-lb-photo').textContent?.trim()).toBe('');
    expect(q('.bz-diary-lightbox').textContent?.replace(/[◂▸]/g, '').trim()).toBe('');
    expect(document.querySelector('.bz-diary-lb-cap')).toBeNull();
    expect(document.querySelector('.bz-diary-lb-count')).toBeNull();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(q('.bz-diary-lightbox').hidden).toBe(true);
  });

  it('触屏轻点照片：合成 click 被吞也能开灯箱，轻点后的补发 click 不重复渲染', async () => {
    Platform.isMobile = true;
    try {
      const c = await openBook();
      const photo = q('.bz-diary-photo');
      const target = photo.querySelector<HTMLElement>('img') || photo;
      target.dispatchEvent(diaryTouch('touchstart', 100, 100));
      const end = diaryTouch('touchend', 103, 101);
      target.dispatchEvent(end);
      expect(end.defaultPrevented).toBe(true); // 取消默认，压掉补发的兼容 click
      expect(q('.bz-diary-lightbox').hidden).toBe(false);
      const renderSpy = vi.spyOn(c as unknown as { renderLightbox: () => void }, 'renderLightbox');
      target.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, clientX: 103, clientY: 101 }));
      expect(renderSpy).not.toHaveBeenCalled();
    } finally {
      Platform.isMobile = false;
    }
  });

  it('触屏滑走 / 取消 / 长按照片：不开灯箱；长按仍开便签菜单', async () => {
    Platform.isMobile = true;
    try {
      await openBook();
      const photo = q('.bz-diary-photo');
      const target = photo.querySelector<HTMLElement>('img') || photo;
      // 滑走（纵向拖动浏览）不算轻点
      target.dispatchEvent(diaryTouch('touchstart', 100, 100));
      target.dispatchEvent(diaryTouch('touchmove', 100, 160));
      target.dispatchEvent(diaryTouch('touchend', 100, 160));
      expect(q('.bz-diary-lightbox').hidden).toBe(true);
      // 触摸被系统取消不算轻点
      target.dispatchEvent(diaryTouch('touchstart', 100, 100));
      target.dispatchEvent(diaryTouch('touchcancel', 100, 100));
      target.dispatchEvent(diaryTouch('touchend', 100, 100));
      expect(q('.bz-diary-lightbox').hidden).toBe(true);
      // 长按到开菜单：只开便签，不顺手开灯箱
      vi.useFakeTimers();
      try {
        target.dispatchEvent(diaryTouch('touchstart', 100, 100));
        vi.advanceTimersByTime(560);
        target.dispatchEvent(diaryTouch('touchend', 100, 100));
        expect(q('.bz-diary-menu').hidden).toBe(false);
        expect(q('.bz-diary-lightbox').hidden).toBe(true);
      } finally {
        vi.useRealTimers();
      }
    } finally {
      Platform.isMobile = false;
    }
  });

  it('hide() 关掉所有浮层但保住域根，cleanup() 才拆 DOM', async () => {
    const c = await openBook();
    q('.bz-diary-tools [data-tact="calendar"]').click();
    expect(q('.bz-diary-cal-pop').hidden).toBe(false);
    c.hide();
    expect(q('.bz-diary-cal-pop').hidden).toBe(true);
    expect(q('.bz-diary-scene').style.display).toBe('none');
    expect(DiaryAppController.instance).toBe(c); // 单例还在：下次 show() 复用

    c.cleanup();
    expect(document.querySelector('.bz-diary-scene')).toBeNull();
    expect(DiaryAppController.instance).toBeNull();
  });

  it('收起册子即上锁：加密书签收起、共享保险箱上锁（2026-11-06）', async () => {
    const c = await openBook();
    const lock = vi.fn();
    mocks.getSafeManager.mockReturnValue({ unlocked: true, manifest: null, lock });
    (c as unknown as { filterTag: string | null }).filterTag = '加密';
    c.hide();
    await vi.waitFor(() => expect(lock).toHaveBeenCalled());
    expect((c as unknown as { filterTag: string | null }).filterTag).toBeNull();
    expect(q('.bz-diary-filter-tab').classList.contains('bz-diary-on')).toBe(false);
  });

  it('读盘失败 → 出兜底纸并提示，不让面板卡在空壳上', async () => {
    mocks.loadWallEntries.mockImplementation(async () => {
      throw new Error('盘读不动');
    });
    const c = DiaryAppController.getInstance();
    c.show();
    await vi.waitFor(() => expect(q('.bz-diary-fallback').hidden).toBe(false));
    expect(q('.bz-diary-fallback').textContent).toContain('没读出来');
    expect(getNoticeMessages().join('\n')).toContain('加载日记失败');
  });
});

// ============================================================
//  六、加密册：可见集 / 有界读 / 全部解密 / 上锁清场
// ============================================================

/** 加密条目夹具：`loadEncryptedEntries` 只给内容，media/segments 由 UI 合并时切 */
function encEntry(over: Partial<WallEntry> & { noteId: string }): WallEntry {
  const { date, kind, ...rest } = over;
  return mk({
    date: date || '2026-08-10',
    kind: kind || 'diary',
    time: '21:00',
    tags: ['日记', '加密'],
    emoji: '🔐',
    content: '保险库里的正文',
    filename: 'vault/x',
    id: `enc-${over.noteId}`,
    encrypted: true,
    ...rest,
  });
}

/** 进加密册：解锁态 + 加密条目并入 + 挂书签（与 `enterEncryptedAlbum` 的终态一致，不绕密码框） */
async function openEncryptedAlbum(c: DiaryAppController, entries: WallEntry[]): Promise<void> {
  mocks.isUnlocked.mockReturnValue(true);
  mocks.loadEncryptedEntries.mockResolvedValue(entries);
  (c as unknown as { filterTag: string | null }).filterTag = '加密';
  await (c as unknown as { loadAndRelayout: () => Promise<void> }).loadAndRelayout();
}

describe('DiaryAppController · 加密册的可见集与读盘', () => {
  it('visibleEntries：全本与普通分类都看不到加密条目，加密册只见加密条目', () => {
    const c = new DiaryAppController();
    c.entries = [
      mk({ date: '2026-08-10', kind: 'diary', id: 'plain', tags: ['日记'] }),
      mk({ date: '2026-08-11', kind: 'diary', id: 'secret', tags: ['日记', '加密'], encrypted: true }),
    ];
    const visible = (c as unknown as { visibleEntries: () => WallEntry[] }).visibleEntries.bind(c);
    const tag = (v: string | null): void => {
      (c as unknown as { filterTag: string | null }).filterTag = v;
    };

    tag(null);
    expect(visible().map((e) => e.id)).toEqual(['plain']);
    tag('日记');
    expect(visible().map((e) => e.id)).toEqual(['plain']);
    tag('加密');
    expect(visible().map((e) => e.id)).toEqual(['secret']);
  });

  it('加密册 loadEntries 不调 loadMoreWallEntries（大库不再被整库读完卡住）；全本照旧有界续读', async () => {
    // 不走 show()：它会在成册后启动后台续读，把「读整库」这件事挪到别的调用里，量不准
    const c = DiaryAppController.getInstance();
    (c as unknown as { ensureElements: () => void }).ensureElements();
    mocks.isUnlocked.mockReturnValue(true);
    mocks.loadEncryptedEntries.mockResolvedValue([
      encEntry({ noteId: 'note-1', date: '2026-08-20', content: '加密的一篇' }),
    ]);
    // 容量压到 1：只要还会走「读到第一卷收卷」的循环，就一定有下一窗可读
    setSettingsProvider(
      () =>
        ({
          diaryPageSize: 1,
          diaryDirectory: '我的/日记',
          letterDirectory: '我的/信',
          cinemaFolderPath: '我的/影视',
          bookshelfFolderPath: '书库',
        }) as never
    );
    try {
      mocks.loadMoreWallEntries.mockClear();
      (c as unknown as { filterTag: string | null }).filterTag = '加密';
      await (c as unknown as { loadEntries: (allowCache: boolean) => Promise<void> }).loadEntries(false);
      expect(mocks.loadMoreWallEntries).not.toHaveBeenCalled();
      expect((c as unknown as { hasMore: boolean }).hasMore).toBe(true); // 墙还没读完，但这一册不等它
      expect((c as unknown as { visibleEntries: () => WallEntry[] }).visibleEntries().map((e) => e.noteId)).toEqual([
        'note-1',
      ]);

      // 全本行为不变：容量 1 时仍会续读到第一卷收卷
      mocks.loadMoreWallEntries.mockClear();
      (c as unknown as { filterTag: string | null }).filterTag = null;
      await (c as unknown as { loadEntries: (allowCache: boolean) => Promise<void> }).loadEntries(false);
      expect(mocks.loadMoreWallEntries).toHaveBeenCalled();
    } finally {
      setSettingsProvider(
        () =>
          ({
            diaryDirectory: '我的/日记',
            letterDirectory: '我的/信',
            cinemaFolderPath: '我的/影视',
            bookshelfFolderPath: '书库',
          }) as never
      );
    }
  });

  it('加密媒体只解当前跨页：翻到那一页才补 src（首屏不再把整卷解成 data URL）', async () => {
    const c = await openBook();
    const entries = [
      encEntry({ noteId: 'note-3', date: '2026-08-12', time: '09:00', content: '第三天\n\n![[day3.png]]' }),
      encEntry({ noteId: 'note-2', date: '2026-08-11', time: '09:00', content: '第二天\n\n![[day2.png]]' }),
      encEntry({ noteId: 'note-1', date: '2026-08-10', time: '09:00', content: '第一天\n\n![[day1.png]]' }),
    ];
    mocks.getSafeManager.mockReturnValue({
      unlocked: true,
      manifest: {
        notes: [
          { id: 'note-3', attachments: [{ path: 'day3.png' }] },
          { id: 'note-2', attachments: [{ path: 'day2.png' }] },
          { id: 'note-1', attachments: [{ path: 'day1.png' }] },
        ],
      },
      decryptAttachmentOriginal: async () => 'QUJD',
    });
    await openEncryptedAlbum(c, entries);

    const first = q<HTMLImageElement>('img[data-enc-name="day3.png"]');
    const second = q<HTMLImageElement>('img[data-enc-name="day2.png"]');
    const third = q<HTMLImageElement>('img[data-enc-name="day1.png"]');
    await vi.waitFor(() => expect(first.getAttribute('src')).toMatch(/^data:image\/png;base64,/));
    // 第 2、3 天在后面的跨页：此刻还没解密（首屏只解第 0/1 页）
    expect(second.getAttribute('src')).toBeNull();
    expect(third.getAttribute('src')).toBeNull();
    expect(second.dataset.encLoaded).toBeUndefined();

    (c as unknown as { jumpToPage: (pi: number) => void }).jumpToPage(2);
    await vi.waitFor(() => expect(second.getAttribute('src')).toMatch(/^data:image\/png;base64,/));
    expect(third.getAttribute('src')).toBeNull(); // 再下一页仍没解
  });

  it('窄屏：换天（setDay）才解那一天的加密媒体', async () => {
    window.innerWidth = 1024;
    try {
      const c = await openBook();
      window.innerWidth = 600;
      window.dispatchEvent(new Event('resize'));
      await vi.waitFor(() => expect(qa('.bz-diary-day').length).toBeGreaterThan(0), { timeout: 3000 });

      const entries = [
        encEntry({ noteId: 'note-2', date: '2026-08-12', time: '09:00', content: '后一天\n\n![[n2.png]]' }),
        encEntry({ noteId: 'note-1', date: '2026-08-11', time: '09:00', content: '前一天\n\n![[n1.png]]' }),
      ];
      mocks.getSafeManager.mockReturnValue({
        unlocked: true,
        manifest: {
          notes: [
            { id: 'note-2', attachments: [{ path: 'n2.png' }] },
            { id: 'note-1', attachments: [{ path: 'n1.png' }] },
          ],
        },
        decryptAttachmentOriginal: async () => 'QUJD',
      });
      await openEncryptedAlbum(c, entries);
      await vi.waitFor(() =>
        expect(q<HTMLImageElement>('img[data-enc-name="n2.png"]').getAttribute('src')).toMatch(/^data:/)
      );
      expect(q<HTMLImageElement>('img[data-enc-name="n1.png"]').getAttribute('src')).toBeNull();

      (c as unknown as { turnPage: (d: 1 | -1) => void }).turnPage(1);
      await vi.waitFor(() =>
        expect(q<HTMLImageElement>('img[data-enc-name="n1.png"]').getAttribute('src')).toMatch(/^data:/)
      );
    } finally {
      window.innerWidth = 1024;
    }
  });

  it('全部解密：部分失败如实计数；事件只发一次、只重排一次', async () => {
    const c = await openBook();
    const entries = [
      encEntry({ noteId: 'note-1', date: '2026-08-10', content: '甲' }),
      encEntry({ noteId: 'note-2', date: '2026-08-11', content: '乙' }),
      encEntry({ noteId: 'note-3', date: '2026-08-12', content: '丙' }),
    ];
    await openEncryptedAlbum(c, entries);
    mocks.reclassifyEntry.mockImplementation(async (noteId: string) => {
      if (noteId === 'note-2') return false; // 还原失败
      if (noteId === 'note-3') throw new Error('密文坏了');
      return true;
    });
    const seen: { count?: number }[] = [];
    const off = onDomainEvent('diary:entry-decrypted', (e) => seen.push(e as { count?: number }));
    const relayout = vi.spyOn(c as unknown as { relayout: () => number }, 'relayout');
    try {
      await (c as unknown as { decryptAll: () => Promise<void> }).decryptAll();
      expect(mocks.reclassifyEntry).toHaveBeenCalledTimes(3);
      expect(q('.bz-diary-toast').textContent).toContain('解密了 1 篇，2 篇没解开');
      expect(seen).toHaveLength(1); // 循环内不 emit，结束只发一次聚合事件
      expect(seen[0].count).toBe(1);
      expect(relayout).toHaveBeenCalledTimes(1); // 末尾统一 loadAndRelayout，不再被自身事件多排一轮
      await new Promise((r) => setTimeout(r, 500)); // 走过防抖窗：确认没有迟到的第二次重排
      expect(relayout).toHaveBeenCalledTimes(1);
    } finally {
      off();
      relayout.mockRestore();
    }
  });

  it('全部解密：确认框还开着时再点一次不重复跑（busy 守卫）', async () => {
    const c = await openBook();
    await openEncryptedAlbum(c, [
      encEntry({ noteId: 'note-1', date: '2026-08-10', content: '甲' }),
      encEntry({ noteId: 'note-2', date: '2026-08-11', content: '乙' }),
    ]);
    mocks.reclassifyEntry.mockResolvedValue(true);
    let settleDialog: ((v?: string) => void) | null = null;
    mocks.openFlowDialog.mockImplementation(
      () =>
        new Promise<string | undefined>((resolve) => {
          settleDialog = resolve;
        })
    );
    const firstRun = (c as unknown as { decryptAll: () => Promise<void> }).decryptAll();
    const secondRun = (c as unknown as { decryptAll: () => Promise<void> }).decryptAll();
    await vi.waitFor(() => expect(mocks.openFlowDialog).toHaveBeenCalledTimes(1));
    settleDialog!('ok');
    await firstRun;
    await secondRun;
    expect(mocks.reclassifyEntry).toHaveBeenCalledTimes(2); // 只跑了一轮
    expect(mocks.openFlowDialog).toHaveBeenCalledTimes(1);
  });

  it('首次进加密册：解锁事件那一轮让位，只重排一次（不先闪回旧分类）', async () => {
    const c = await openBook();
    mocks.isUnlocked.mockReturnValue(false);
    mocks.loadEncryptedEntries.mockResolvedValue([encEntry({ noteId: 'note-1', content: '解锁后才看见' })]);
    mocks.getSafeManager.mockReturnValue({
      unlocked: false,
      manifest: null,
      exists: async () => true,
      unlock: async () => {
        mocks.isUnlocked.mockReturnValue(true);
        // 真保险箱解锁成功会广播这个事件；这里模拟它，验「正在进加密册」的让位
        emitDomainEvent('encrypt:unlock-changed', { unlocked: true });
        return true;
      },
    });
    const relayout = vi.spyOn(c as unknown as { relayout: () => number }, 'relayout');
    try {
      const entering = (c as unknown as { enterEncryptedAlbum: () => Promise<void> }).enterEncryptedAlbum();
      await vi.waitFor(() => expect(q('.bz-diary-pass').hidden).toBe(false));
      q<HTMLInputElement>('.bz-diary-pass-input').value = 'pw';
      q<HTMLElement>('.bz-diary-pass-btn[data-pact="ok"]').click();
      await entering;
      expect(relayout).toHaveBeenCalledTimes(1);
      expect((c as unknown as { filterTag: string | null }).filterTag).toBe('加密');
      expect(q('.bz-diary-b-para')?.textContent).toContain('解锁后才看见');
    } finally {
      relayout.mockRestore();
    }
  });

  it('搜索册中点加密册再取消解锁：搜索册原样留着（状态/书页/书签都不动）', async () => {
    const c = await openBook();
    inner(c).runSearch('猫');
    expect((c as unknown as { searchKw: string | null }).searchKw).toBe('猫');
    const beforeVisible = (c as unknown as { visibleEntries: () => WallEntry[] }).visibleEntries().length;

    mocks.isUnlocked.mockReturnValue(false);
    mocks.getSafeManager.mockReturnValue({ unlocked: false, manifest: null } as never);
    q('.bz-diary-tools [data-tact="stickers"]').click();
    qa('.bz-diary-ap-sticker').find((el) => el.dataset.tag === '加密')!.click();
    await vi.waitFor(() => expect(q('.bz-diary-pass').hidden).toBe(false));
    q<HTMLElement>('.bz-diary-pass-btn[data-pact="cancel"]').click();

    /* 取消解锁后：仍在搜索册，书签还挂「猫」，可见集没变 */
    expect((c as unknown as { searchKw: string | null }).searchKw).toBe('猫');
    expect((c as unknown as { filterTag: string | null }).filterTag).toBeNull();
    expect(q('.bz-diary-ft-name').textContent).toContain('猫');
    expect((c as unknown as { visibleEntries: () => WallEntry[] }).visibleEntries().length).toBe(beforeVisible);
  });

  it('applyFilter 不再多调一次 jumpToPage（落点已由 relayout 给）', async () => {
    const c = await openBook();
    await openEncryptedAlbum(c, [encEntry({ noteId: 'note-1', content: '甲' })]);
    const jump = vi.spyOn(c as unknown as { jumpToPage: (pi: number) => void }, 'jumpToPage');
    try {
      (c as unknown as { filterTag: string | null }).filterTag = '加密';
      (c as unknown as { applyFilter: () => void }).applyFilter();
      expect(jump).not.toHaveBeenCalled();
    } finally {
      jump.mockRestore();
    }
  });

  it('加密册空态：标题 → 描述 → 入口（描述不再压在标题上面）', async () => {
    const c = await openBook();
    mocks.isUnlocked.mockReturnValue(true);
    mocks.loadEncryptedEntries.mockResolvedValue([]);
    (c as unknown as { filterTag: string | null }).filterTag = '加密';
    (c as unknown as { applyFilter: () => void }).applyFilter();
    const kids = Array.from(q('.bz-diary-void-entry').children).map((el) => el.className);
    expect(kids).toEqual(['bz-diary-void-title', 'bz-diary-void-desc', 'bz-diary-void-acts']);
  });
});

describe('DiaryAppController · 加密媒体灯箱', () => {
  it('加密图片/视频点开时解密并渲染对应元素', async () => {
    const c = await openBook();
    await openEncryptedAlbum(c, [
      encEntry({
        noteId: 'note-9',
        content: '看图\n\n![[secret.png]]\n\n看片\n\n![[clip.mp4]]',
      }),
    ]);
    mocks.getSafeManager.mockReturnValue({
      unlocked: true,
      manifest: {
        notes: [
          {
            id: 'note-9',
            attachments: [{ path: 'secret.png' }, { path: 'clip.mp4' }],
          },
        ],
      },
      decryptAttachmentOriginal: async () => 'QUJD',
    });
    // 灯箱按 photoRefs 序号开：0 = 图片，1 = 视频
    (c as unknown as { openLightbox: (i: number) => void }).openLightbox(0);
    await vi.waitFor(() =>
      expect(q<HTMLImageElement>('.bz-diary-lb-media img')?.getAttribute('src')).toBe('data:image/png;base64,QUJD')
    );
    (c as unknown as { openLightbox: (i: number) => void }).openLightbox(1);
    await vi.waitFor(() =>
      expect(q<HTMLVideoElement>('.bz-diary-lb-media video')?.getAttribute('src')).toBe('data:video/mp4;base64,QUJD')
    );
  });

  it('解密失败给失败占位，不往 img.src 写空串', async () => {
    const c = await openBook();
    await openEncryptedAlbum(c, [encEntry({ noteId: 'note-9', content: '看一张解不开的\n\n![[lost.png]]' })]);
    // 清单里没有这个附件 → encryptedMediaUrl 返回 null
    mocks.getSafeManager.mockReturnValue({
      unlocked: true,
      manifest: { notes: [] },
      decryptAttachmentOriginal: async () => 'QUJD',
    });
    (c as unknown as { openLightbox: (i: number) => void }).openLightbox(0);
    await vi.waitFor(() => expect(q('.bz-diary-lb-fail')?.textContent).toContain('没能解密'));
    expect(q('.bz-diary-lb-media img')).toBeNull();
    expect(q('.bz-diary-lb-media video')).toBeNull();
    expect(document.querySelector('.bz-diary-lb-media [src=""]')).toBeNull();
  });
});

describe('DiaryAppController · 收起上锁清场（P0）', () => {
  it('收起后书芯里不再有加密正文/媒体 DOM；书壳内的草稿纸原样保留', async () => {
    const c = await openBook();
    mocks.isUnlocked.mockReturnValue(true);
    mocks.loadEncryptedEntries.mockResolvedValue([
      encEntry({ noteId: 'note-9', content: '机密正文\n\n![[hidden.png]]' }),
    ]);
    mocks.getSafeManager.mockReturnValue({
      unlocked: true,
      manifest: { notes: [{ id: 'note-9', attachments: [{ path: 'hidden.png' }] }] },
      decryptAttachmentOriginal: async () => 'QUJD',
      lock: vi.fn(),
    });
    (c as unknown as { filterTag: string | null }).filterTag = '加密';
    await (c as unknown as { loadAndRelayout: () => Promise<void> }).loadAndRelayout();
    const blockEl = q('.bz-diary-bk-block');
    expect(blockEl.textContent).toContain('机密正文');
    await vi.waitFor(() =>
      expect(q<HTMLImageElement>('img[data-enc-name="hidden.png"]')?.getAttribute('src')).toMatch(/^data:/)
    );

    // 草稿纸写在书壳内、书芯（.bz-diary-bk-block）之外
    q('.bz-diary-tools [data-tact="pencil"]').click();
    await vi.waitFor(() => expect(q('.bz-diary-wsp').hidden).toBe(false));
    q<HTMLTextAreaElement>('.bz-diary-wsp-area').value = '还没落笔的草稿';

    c.hide();
    expect(q('.bz-diary-bk-block').textContent).not.toContain('机密正文');
    expect(q('.bz-diary-bk-block').querySelector('[data-enc-name]')).toBeNull();
    expect(q('.bz-diary-bk-block').querySelector('img[src^="data:"]')).toBeNull();
    expect(q<HTMLTextAreaElement>('.bz-diary-wsp-area').value).toBe('还没落笔的草稿'); // 草稿没被连坐
  });
});

// ============================================================
//  七、写作内页（ADR-0233）与开册进度
// ============================================================

/** 内页里的私有件（本文件按「控制器接线」口径直取，不另造公开面） */
type WriteInternals = {
  draft: { date: string; time: string; tags: string[] } | null;
  showLoading(): void;
  updateLoading(done: number, total: number): void;
  setLoadingBinding(): void;
  hideLoading(): void;
  importMedia(files: File[]): Promise<void>;
  /** ADR-0259：分卷之后这几条私有路要能直接点到（翻到卷界 / 抽索引 / 全量检索） */
  jumpToPage(pi: number): void;
  turnPage(dir: 1 | -1): void;
  openIndexSheet(): void;
  runSearch(kw: string): void;
};

const inner = (c: DiaryAppController): WriteInternals => c as unknown as WriteInternals;

/** 假 App 的 fileManager（mock-vault 只给了 processFrontMatter / renameFile；
 *  「附件默认位置」这条 API 由用例按需补上，用来钉 mediaPathFor 的优先路） */
function getAppMockFileManager(): { getAvailablePathForAttachment?: (n: string, src?: string) => Promise<string> } {
  return (getApp() as unknown as { fileManager: Record<string, unknown> })
    .fileManager as unknown as { getAvailablePathForAttachment?: (n: string, src?: string) => Promise<string> };
}

/** 摊开写作内页（点「写」文具），返回正文区 */
async function openWritePage(c: DiaryAppController): Promise<HTMLTextAreaElement> {
  q('.bz-diary-tools [data-tact="pencil"]').click();
  await vi.waitFor(() => expect(q('.bz-diary-wsp').hidden).toBe(false));
  return q<HTMLTextAreaElement>('.bz-diary-wsp-area');
}

/** 撒 n 篇连续日期的日记（读盘批次 / 进度条那几条用例要跨批） */
function seedManyEntries(n: number): void {
  for (let i = 0; i < n; i++) {
    const d = new Date(2026, 7, 19 - i);
    const date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const stamp = `${String(d.getFullYear()).slice(2)}${String(d.getMonth() + 1).padStart(2, '0')}${String(
      d.getDate()
    ).padStart(2, '0')}0800`;
    vault.files.set(`我的/日记/${stamp}.md`, serializeDiaryEntryFile({ date, time: '08:00' }, ['日记'], `第 ${i} 则`));
  }
}

describe('DiaryAppController · 写作内页（ADR-0233）', () => {
  it('bz-diary-write 同链路：openWrite() 先摊开册子，书排好之后才摆出写作内页', async () => {
    const c = DiaryAppController.getInstance();
    c.openWrite();
    await vi.waitFor(() => expect(q('.bz-diary-wsp').hidden).toBe(false));
    expect(qa('.bz-diary-page-item').length).toBeGreaterThan(0); // 纸是摆在书上，不是浮在空书壳上
    expect(q('.bz-diary-scene').style.display).toBe('flex');
  });

  it('点「写」摊开一张素纸：日戳落在今天、贴纸列出来、不预选任何一类', async () => {
    const c = await openBook();
    const area = await openWritePage(c);

    const today = new Date();
    expect(q('.bz-diary-wsp-day .bz-diary-ds-day').textContent).toBe(String(today.getDate()));
    expect(q('.bz-diary-wsp-day .bz-diary-ds-year').textContent).toBe(String(today.getFullYear()));
    expect(q('.bz-diary-wsp-datebtn').textContent).toContain('改日子');
    expect(qa('.bz-diary-wsp-chip').length).toBeGreaterThan(3);
    expect(qa('.bz-diary-wsp-chip.bz-diary-on').length).toBe(0); // 与旧弹窗同口径：默认不选
    // 这张纸不是 StPageFlip 的页：书里的页数一点没变
    expect(lastFlip().items.length).toBe(3);
    await vi.waitFor(() => expect(document.activeElement).toBe(area));
  });

  it('落笔：正文与贴纸进写层（落盘 + 域事件），内页收起、书翻回最新那页', async () => {
    const c = await openBook();
    const area = await openWritePage(c);
    area.value = '今天猫又把杯子推下去了';
    const chip = qa('.bz-diary-wsp-chip').find((el) => (el.textContent || '').includes('日记'))!;
    chip.click();
    expect(chip.classList.contains('bz-diary-on')).toBe(true);

    const before = new Set(Object.keys(fixtureFiles()));
    q('[data-wact="save"]').click();
    await vi.waitFor(() => expect(q('.bz-diary-wsp').hidden).toBe(true));

    const created = [...vault.files.entries()].filter(([p]) => p.startsWith('我的/日记/') && !before.has(p));
    expect(created.length).toBe(1);
    expect(created[0][1]).toContain('今天猫又把杯子推下去了');
    expect(created[0][1]).toContain('日记');
    expect(lastFlip().page).toBe(0); // 新条目是最新那篇：落回第 0 页
    /* ADR-0259 决策 8：当场重排，新写的那篇已经在第 0 页上（不等 400ms 防抖回刷） */
    expect(q('.bz-diary-page-inner').textContent).toContain('今天猫又把杯子推下去了');
  });

  it('倒写旧日子落笔：落在自己那一页，不回册首（写完得看见自己刚写的那篇）', async () => {
    const c = await openBook();
    const area = await openWritePage(c);
    area.value = '补记去年冬天那场雨';
    /* 纸上的日子改到夹具最旧那篇（2025-01-01）之前：这一篇一定不是最新那篇 */
    inner(c).draft = { ...inner(c).draft!, date: '2024-12-31', time: '09:00' };
    q('[data-wact="save"]').click();
    await vi.waitFor(() => expect(q('.bz-diary-wsp').hidden).toBe(true));

    /* 回册首 = 写完眼前是最新一篇，自己刚写的在另一卷另一页——等于没看见 */
    expect(lastFlip().page).toBeGreaterThan(0);
    expect(q('.bz-diary-book').textContent).toContain('补记去年冬天那场雨');
  });

  it('空纸落笔 → 「一个字都没写呢」，不落盘、内页不关（字还在纸上等着）', async () => {
    const c = await openBook();
    await openWritePage(c);
    const before = vault.files.size;
    q('[data-wact="save"]').click();
    await vi.waitFor(() => expect(q('.bz-diary-toast').textContent).toContain('一个字都没写呢'));
    expect(vault.files.size).toBe(before);
    expect(q('.bz-diary-wsp').hidden).toBe(false);
  });

  it('写了一半点「揉掉」：先在纸条层问一句，确认了才收纸', async () => {
    const c = await openBook();
    const area = await openWritePage(c);
    area.value = '写了半句';
    q('[data-wact="discard"]').click();
    expect(q('.bz-diary-slip').hidden).toBe(false);
    expect(q('.bz-diary-slip-title').textContent).toContain('还没落笔');
    expect(q('.bz-diary-wsp').hidden).toBe(false); // 还没收：选择权在人手上

    qa('.bz-diary-slip-btn')
      .find((b) => b.textContent === '揉掉')!
      .click();
    expect(q('.bz-diary-wsp').hidden).toBe(true);
    expect(q('.bz-diary-slip').hidden).toBe(true);
    expect(inner(c).draft).toBeNull();
  });

  it('草稿在纸上：滚轮 / 书口 / 台历跳日都让路（翻页要等落笔）', async () => {
    const c = await openBook();
    await openWritePage(c);
    const rec = lastFlip();

    q('.bz-diary-book').dispatchEvent(new WheelEvent('wheel', { deltaY: 120, bubbles: true, cancelable: true }));
    expect(rec.page).toBe(0); // 没翻过去

    q('.bz-diary-bk-edge').click(); // 书口有 8px 露在写作页之外：这道口子同样堵上
    expect(q('.bz-diary-sheet').hidden).toBe(true);

    q('.bz-diary-tools [data-tact="calendar"]').click();
    const hasDay = qa('.bz-diary-cal-cell.bz-diary-has')[0];
    hasDay?.click();
    expect(rec.page).toBe(0); // 跳日也过同一道闸
    expect(q('.bz-diary-cal-pop').hidden).toBe(true);
  });

  it('无草稿时书口照常抽索引（闸只在纸上有字/有草稿时落下）', async () => {
    await openBook();
    q('.bz-diary-bk-edge').click();
    expect(q('.bz-diary-sheet').hidden).toBe(false);
    expect(qa('.bz-diary-idx-row').length).toBeGreaterThan(0);
  });

  it('写作页上的滚轮不被翻页吃掉（长正文要能滚；这条必须在 preventDefault 之前）', async () => {
    const c = await openBook();
    await openWritePage(c);
    const onPaper = new WheelEvent('wheel', { deltaY: 120, bubbles: true, cancelable: true });
    q('.bz-diary-wsp-area').dispatchEvent(onPaper);
    expect(onPaper.defaultPrevented).toBe(false); // 纸上的滚轮归纸（默认滚动），不归翻页
    const onBook = new WheelEvent('wheel', { deltaY: 120, bubbles: true, cancelable: true });
    q('.bz-diary-book').dispatchEvent(onBook);
    expect(onBook.defaultPrevented).toBe(true); // 书上仍是翻页
  });

  it('草稿在纸上：方向键归纸面，不翻背后的书；点过纸边后先把笔还给正文', async () => {
    const c = await openBook();
    const area = await openWritePage(c);
    const rec = lastFlip();
    expect(rec.page).toBe(0);

    /* 点日戳 / 贴纸 / 纸边：焦点离开正文——此时按左右键，老实现会去翻背面的书，
       纸盖着书看不见，用户只觉得「方向键坏了」（2026-11-16 真机反馈的排查结论）。 */
    area.blur();
    expect(document.activeElement).not.toBe(area);

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    expect(rec.page).toBe(0); // 没翻底下的书
    expect(document.activeElement).toBe(area); // 方向键把笔还给正文

    /* 焦点在正文里：按键归录入，册子不接管 */
    const inside = new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true, cancelable: true });
    area.dispatchEvent(inside);
    expect(rec.page).toBe(0);
    expect(inside.defaultPrevented).toBe(false);
  });

  it('写了字要收起整本：Esc / 收起钮 / 点遮罩都走二次确认（接着写 · 先收着 · 落笔）', async () => {
    const c = await openBook();
    const area = await openWritePage(c);
    area.value = '写了一半';

    // ① Esc：框弹出来；取消（mock 默认返回 'ok'，不是三支里的任何一支）= 接着写
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await vi.waitFor(() => expect(mocks.openFlowDialog).toHaveBeenCalledTimes(1));
    const asked = (mocks.openFlowDialog.mock.calls[0] as unknown as [{ title: string; className?: string }])[0];
    expect(asked.title).toContain('还没落笔');
    // 2026-11-15：这一处此前漏了皮肤类，确认框掉回 core 裸壳，跟日记本的纸面不搭
    expect(asked.className).toBe('bz-diary-flow-dialog');
    await Promise.resolve();
    expect(q('.bz-diary-scene').style.display).toBe('flex'); // 册子还开着
    expect(q('.bz-diary-wsp').hidden).toBe(false);
    expect(area.value).toBe('写了一半');

    // ② 收起钮 → 「先收着」：册子收起来，草稿留在纸上
    mocks.openFlowDialog.mockResolvedValueOnce('hold');
    q('.bz-diary-close').click();
    await vi.waitFor(() => expect(q('.bz-diary-scene').style.display).toBe('none'));
    expect(q('.bz-diary-wsp').hidden).toBe(false);
    expect(area.value).toBe('写了一半');

    // ③ 点遮罩 → 「落笔」：条目落盘，纸才收
    mocks.openFlowDialog.mockResolvedValueOnce('save');
    c.show();
    q('.bz-diary-desk').click();
    await vi.waitFor(() => expect(q('.bz-diary-wsp').hidden).toBe(true));
    expect([...vault.files.values()].join('\n')).toContain('写了一半');
  });

  it('空纸收起不拦一道（纸上没东西可丢）', async () => {
    const c = await openBook();
    await openWritePage(c);
    q('.bz-diary-close').click();
    expect(q('.bz-diary-scene').style.display).toBe('none');
    expect(mocks.openFlowDialog).not.toHaveBeenCalled();
  });

  /* 2026-11-19 发版前置 review P1：收起整本（草稿留在纸上、写作页仍非 hidden）后，
     全局 keydown 监听没摘，方向键早退分支只看 wsp 可见、不看整本可见，
     会把主笔记编辑区（contenteditable，非 input/textarea）的方向键吞掉、光标不动。 */
  it('收起整本后按方向键，不再抢焦点回写作页（主编辑区照常挪光标）', async () => {
    const c = await openBook();
    const area = await openWritePage(c);
    area.value = '写了一半';
    mocks.openFlowDialog.mockResolvedValueOnce('hold');
    q('.bz-diary-close').click();
    await vi.waitFor(() => expect(q('.bz-diary-scene').style.display).toBe('none'));
    expect(q('.bz-diary-wsp').hidden).toBe(false); // 草稿还在纸上，写作页没隐藏——正是残留态

    // 焦点在正文之外（模拟回到 Obsidian 主编辑区：contenteditable 不是 input/textarea）
    const outside = document.createElement('div');
    outside.tabIndex = 0;
    document.body.appendChild(outside);
    outside.focus();
    expect(document.activeElement).not.toBe(area);

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    expect(document.activeElement).toBe(outside); // 没被写作页分支抢回去、也没吞键
  });

  /* 2026-11-15 用户报障：强制关闭 Obsidian 时，写在纸上的字连 DOM 一起没了。
     「先收着」原先只保住同一个进程里的 DOM，不是真的留了草稿。 */
  it('写到一半强杀进程：重开日记本，字连同日子时辰贴纸都还在纸上', async () => {
    const c = await openBook();
    const area = await openWritePage(c);
    inner(c).draft!.tags.push('随笔');
    area.value = '写了一半的日记\n第二行';
    area.dispatchEvent(new Event('input', { bubbles: true }));

    const key = vaultBasePathOf(getApp());
    await vi.waitFor(() => expect(readDiaryDraft(key)?.text).toBe('写了一半的日记\n第二行'), { timeout: 2500 });

    // 强制关闭：控制器直接销毁，不走 hide（模拟进程被杀，内存态与 DOM 全没）
    c.cleanup();
    DiaryAppController.instance = null;
    document.body.innerHTML = '';

    const c2 = await openBook();
    expect(q('.bz-diary-wsp').hidden).toBe(false);
    expect(q<HTMLTextAreaElement>('.bz-diary-wsp-area').value).toBe('写了一半的日记\n第二行');
    expect(inner(c2).draft).toMatchObject({ date: inner(c).draft?.date ?? expect.any(String), tags: ['随笔'] });
  });

  it('落笔之后草稿键清掉，重开是一张空纸', async () => {
    const c = await openBook();
    const area = await openWritePage(c);
    area.value = '记下来的字';
    area.dispatchEvent(new Event('input', { bubbles: true }));
    await vi.waitFor(() => expect(readDiaryDraft(vaultBasePathOf(getApp()))?.text).toBe('记下来的字'), { timeout: 2500 });

    q('.bz-diary-wsp [data-wact="save"]').click();
    await vi.waitFor(() => expect(q('.bz-diary-wsp').hidden).toBe(true));
    expect([...vault.files.values()].join('\n')).toContain('记下来的字');
    expect(readDiaryDraft(vaultBasePathOf(getApp()))).toBeNull();

    c.cleanup();
    DiaryAppController.instance = null;
    document.body.innerHTML = '';
    await openBook();
    expect(q('.bz-diary-wsp').hidden).toBe(true);
  });

  /* 2026-10-31 用户报障：测试库没设日记文件夹时，桌上那张「这本册子还没定文件夹」是
     `.bz-diary-fallback`（fixed; inset:0 铺满整屏），点哪儿 target 都落在它自己身上；
     收起判据只认根与 `.bz-diary-desk`，于是只剩右上角 X 能关（有内容的库正常）。
     判据把 fallbackEl 也算命中后，点纸外空白就该收起。 */
  it('未设日记文件夹：引导纸铺满整屏，点纸外空白也能收起', () => {
    setSettingsProvider(() => ({}) as never); // 目录空着 → needsFolderSetup 真
    // 2026-11-05：bz 留空时跟随 Obsidian 日记的新日记存放位置——连它也没有才算未配置
    const app = mockAppWithVault(vault);
    (app as any).internalPlugins.getPluginById = () => null;
    setApp(app as never);
    const c = DiaryAppController.getInstance();
    c.show();
    const fb = q('.bz-diary-fallback');
    expect(fb.hidden).toBe(false);
    expect(q('.bz-diary-fb-lead-title').textContent).toContain('还没定文件夹');
    fb.click(); // 点在铺满屏的容器本体上 = 用户眼里的「纸外空白」
    expect(q('.bz-diary-scene').style.display).toBe('none');
  });

  /* 2026-11-15 发版 review：草稿恢复排在文件夹引导之前时，没配目录的库也会把写字页
     叠在引导纸上面（两页叠着，点落笔还会失败）。草稿该留着，但别摊出来。 */
  it('未设日记文件夹：上次的草稿不摊写作页，稿子留着等配好目录', async () => {
    const c = await openBook();
    const area = await openWritePage(c);
    area.value = '没配目录时不该冒出来的字';
    area.dispatchEvent(new Event('input', { bubbles: true }));
    const key = vaultBasePathOf(getApp());
    await vi.waitFor(() => expect(readDiaryDraft(key)?.text).toBe('没配目录时不该冒出来的字'), { timeout: 2500 });

    // 强杀重开：先清掉内存态与页面
    c.cleanup();
    DiaryAppController.instance = null;
    document.body.innerHTML = '';

    setSettingsProvider(() => ({}) as never); // 目录空着 → needsFolderSetup 真
    const app = mockAppWithVault(vault);
    (app as any).internalPlugins.getPluginById = () => null;
    setApp(app as never);
    expect(vaultBasePathOf(getApp())).toBe(key); // 同一个库：草稿该被这份引导态看见

    const c2 = DiaryAppController.getInstance();
    c2.show();
    expect(q('.bz-diary-fallback').hidden).toBe(false);
    expect(q('.bz-diary-wsp').hidden).toBe(true); // 引导纸上不叠写字页
    expect(readDiaryDraft(key)?.text).toBe('没配目录时不该冒出来的字'); // 稿子没被清
  });

  it('重开册子：草稿还在，且不重新渲染（书页与实例都复用）', async () => {
    const c = await openBook();
    const area = await openWritePage(c);
    area.value = '收起来下次接着写';
    const booksBefore = flipRecords.length;

    c.hide();
    expect(q('.bz-diary-scene').style.display).toBe('none');
    c.show();
    await vi.waitFor(() => expect(q('.bz-diary-scene').style.display).toBe('flex'));

    expect(flipRecords.length).toBe(booksBefore); // 没重建书：重开不重排
    expect(q('.bz-diary-wsp').hidden).toBe(false); // 纸还摊着
    expect(q<HTMLTextAreaElement>('.bz-diary-wsp-area').value).toBe('收起来下次接着写'); // 字还在
  });

  it('数据被外部改动过（墙缓存作废）→ 重开照旧重读重排', async () => {
    const c = await openBook();
    const booksBefore = flipRecords.length;
    c.hide();
    invalidateWallCache(); // 等价于外部改了条目：缓存作废，快路不成立
    c.show();
    await vi.waitFor(() => expect(flipRecords.length).toBeGreaterThan(booksBefore));
  });

  it('改日子 · 时辰：台历进写作模式（空白日子也能点），「就这天」回写日戳', async () => {
    const c = await openBook();
    await openWritePage(c);
    q('.bz-diary-wsp-datebtn').click();
    expect(q('.bz-diary-cal-pop').hidden).toBe(false);
    expect(q('.bz-diary-cal-time-row').hidden).toBe(false); // 写作模式才有时辰行
    expect(q('.bz-diary-cal-ok').hidden).toBe(false);

    const cells = qa('.bz-diary-cal-cell[data-d]');
    expect(cells.length).toBeGreaterThanOrEqual(28);
    // 写作模式：整月的格子都可点（补写空白日子是常事），跳日模式只给有落笔的那天挂监听
    expect(qa('.bz-diary-cal-cell.bz-diary-pickable').length).toBe(cells.length);
    const blank = cells.find((x) => !x.classList.contains('bz-diary-has'))!;
    blank.click();
    expect(blank.classList.contains('bz-diary-sel')).toBe(true);

    q<HTMLInputElement>('.bz-diary-ct-input').value = '07:05';
    q('.bz-diary-cal-ok').click();
    expect(q('.bz-diary-cal-pop').hidden).toBe(true);
    expect(q('.bz-diary-wsp-day .bz-diary-ds-day').textContent).toBe(String(Number(blank.dataset.d)));
    expect(inner(c).draft?.time).toBe('07:05');
  });

  it('时辰那一行认不出就留在框里报错，日子与时辰都不动（不猜）', async () => {
    const c = await openBook();
    await openWritePage(c);
    const before = inner(c).draft!.time;
    q('.bz-diary-wsp-datebtn').click();
    q<HTMLInputElement>('.bz-diary-ct-input').value = '晌午前后';
    q('.bz-diary-cal-ok').click();
    expect(q('.bz-diary-cal-pop').hidden).toBe(false);
    expect(q('.bz-diary-ct-err').textContent).toContain('没认出来');
    expect(inner(c).draft?.time).toBe(before);
  });

  it('台历跳日模式仍是「只有落过笔的日子可点」，且不显时辰行', async () => {
    await openBook();
    q('.bz-diary-tools [data-tact="calendar"]').click();
    expect(q('.bz-diary-cal-time-row').hidden).toBe(true);
    expect(q('.bz-diary-cal-ok').hidden).toBe(true);
    expect(qa('.bz-diary-cal-cell.bz-diary-pickable').length).toBe(0);
  });

  it('添一件本机媒体：写进 vault 的附件位置，正文里留一条 ![[名字]]（自占一行）', async () => {
    const c = await openBook();
    const app = getAppMockFileManager();
    app.getAvailablePathForAttachment = vi.fn(async (n: string) => `CONFIG/APPENDIX/${n}`);

    const area = await openWritePage(c);
    area.value = '先写一句';
    area.setSelectionRange(area.value.length, area.value.length);

    const file = {
      name: '相纸.png',
      size: 3,
      arrayBuffer: async () => new Uint8Array([1, 2, 3]).buffer,
    } as unknown as File;
    await inner(c).importMedia([file]);

    expect(app.getAvailablePathForAttachment).toHaveBeenCalledWith('相纸.png', '我的/日记/');
    expect(vault.binaryFiles.has('CONFIG/APPENDIX/相纸.png')).toBe(true);
    expect(area.value).toBe('先写一句\n![[相纸.png]]\n');
    expect(getNoticeMessages().join('\n')).toContain('放进册子 1 件');
  });

  it('宿主没有 getAvailablePathForAttachment 时退到日记目录下的「附件/」，并自己避重名', async () => {
    const c = await openBook();
    const area = await openWritePage(c);
    const file = (name: string) =>
      ({ name, size: 1, arrayBuffer: async () => new Uint8Array([1]).buffer }) as unknown as File;

    await inner(c).importMedia([file('相纸.png')]);
    await inner(c).importMedia([file('相纸.png')]);
    expect(vault.binaryFiles.has('我的/日记/附件/相纸.png')).toBe(true);
    expect(vault.binaryFiles.has('我的/日记/附件/相纸_2.png')).toBe(true); // 不覆盖前一件
    expect(area.value).toBe('![[相纸.png]]\n![[相纸_2.png]]\n');
  });

  it('超上限（>64MB）的那件不进 vault，通知单独说「太大」而不是混在失败里', async () => {
    const c = await openBook();
    const area = await openWritePage(c);
    const huge = { name: '大片.mp4', size: 65 * 1024 * 1024, arrayBuffer: async () => new ArrayBuffer(0) } as unknown as File;
    await inner(c).importMedia([huge]);
    expect(vault.binaryFiles.size).toBe(0);
    expect(area.value).toBe('');
    const msg = getNoticeMessages().join('\n');
    expect(msg).toContain('64MB');
    expect(msg).toContain('大片.mp4');
  });

  it('写盘失败：通知说「写盘没成」，纸面不动（不插半条死链）', async () => {
    const c = await openBook();
    const area = await openWritePage(c);
    area.value = '先写一句';
    vi.spyOn(vault, 'createBinary').mockRejectedValueOnce(new Error('盘满了'));
    const file = { name: '相纸.png', size: 3, arrayBuffer: async () => new Uint8Array([1]).buffer } as unknown as File;
    await inner(c).importMedia([file]);
    expect(area.value).toBe('先写一句'); // 没插引用
    const msg = getNoticeMessages().join('\n');
    expect(msg).toContain('写盘没成');
  });

  it('落笔在途：再点落笔只落一篇，点「揉掉」让路（不写进去、也不清纸）', async () => {
    const c = await openBook();
    const area = await openWritePage(c);
    area.value = '只该落一篇';
    const realCreate = vault.create.bind(vault);
    vi.spyOn(vault, 'create').mockImplementation(async (p: string, content: string) => {
      await new Promise((r) => setTimeout(r, 60));
      return realCreate(p, content);
    });
    const before = new Set(Object.keys(fixtureFiles()));
    q('[data-wact="save"]').click();
    q('[data-wact="save"]').click(); // 第二下：saving 挡掉
    q('[data-wact="discard"]').click(); // 在途揉掉：让路（toast 提醒），不清纸
    await vi.waitFor(() => expect(q('.bz-diary-wsp').hidden).toBe(true));
    const created = [...vault.files.keys()].filter((p) => p.startsWith('我的/日记/') && !before.has(p));
    expect(created.length).toBe(1);
  });
});

describe('两个真机 bug 的守卫（书页层的 hidden / 宿主表单皮）', () => {
  const css = () => readFileSync(resolve(process.cwd(), 'src/diary/styles.css'), 'utf8');

  it('凡自己设了 display 的浮层都必须自带 [hidden] 规则（否则 hidden=true 关不掉它）', () => {
    // 真机 bug：`.bz-diary-wsp { display: flex }` 是作者样式，压得过浏览器默认的
    // `[hidden] { display: none }` —— 那张纸于是**一直**摊在书上，揉掉/落笔都关不掉。
    const text = css();
    const layers = [
      'bz-diary-wsp',
      'bz-diary-slip',
      'bz-diary-sheet',
      'bz-diary-lightbox',
      'bz-diary-menu',
      'bz-diary-cal-pop',
      'bz-diary-album-pop',
      'bz-diary-pass',
      'bz-diary-fallback',
      'bz-diary-toast',
      'bz-diary-loading',
    ];
    for (const cls of layers) {
      const rule = new RegExp(`\\.${cls}\\s*\\{([^}]*)\\}`).exec(text)?.[1] ?? '';
      if (!/display\s*:/.test(rule)) continue; // 没设 display 的层，[hidden] 本来就生效
      expect(text, `.${cls} 设了 display 却没有 .${cls}[hidden] 兜底`).toContain(`.${cls}[hidden]`);
    }
  });

  it('加密册样式：空态描述有专属小字规则；书签「全部解密」的 [hidden] 有显式兜底', () => {
    const text = css();
    const ruleOf = (sel: string): string =>
      new RegExp(`${sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\{([^}]*)\\}`).exec(text)?.[1] ?? '';
    expect(ruleOf('.bz-diary-void-entry p.bz-diary-void-desc'), '空态描述缺专属规则').toContain('font-size');
    expect(ruleOf('.bz-diary-filter-tab .bz-diary-ft-all[hidden]'), '「全部解密」[hidden] 缺 display 兜底').toContain(
      'display: none'
    );
  });

  it('写作页的输入面把宿主表单皮归零（带场景前缀 + 逐态覆盖 hover / focus）', () => {
    // 真机 bug：那块框是白的，鼠标一悬停还更白——Obsidian 的 `textarea` / `textarea:hover`
    // 带主题类选择器，单类规则压不住；归零规则必须够具体，且不能只写默认态。
    const text = css();
    const ruleOf = (sel: string): string =>
      new RegExp(`${sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\{([^}]*)\\}`).exec(text)?.[1] ?? '';
    const base = ruleOf('.bz-diary-scene .bz-diary-wsp-area');
    expect(base, '没找到带场景前缀的输入面归零规则').toContain('background: transparent');
    expect(base).toContain('border: 0');
    expect(base).toContain('box-shadow: none');
    expect(ruleOf('.bz-diary-scene .bz-diary-wsp-area:hover')).toContain('background: transparent');
    expect(ruleOf('.bz-diary-scene .bz-diary-wsp-area:focus')).toContain('background: transparent');
  });
});

describe('DiaryAppController · 分卷（ADR-0259：一册只摊开一卷）', () => {
  const withCap = (n: number) => setSettingsProvider(() => ({ diaryPageSize: n, ...{ diaryDirectory: '我的/日记', letterDirectory: '我的/信', cinemaFolderPath: '我的/影视', bookshelfFolderPath: '书库' } }) as never);

  /** 三个月各两则、容量 3 ⇒ 卷一 = 8 月 + 7 月（4 则），卷二 = 6 月（2 则） */
  const threeMonths = (): void => {
    vault.files.clear();
    const seed = (date: string, text: string): void => {
      const stamp = `${date.slice(2, 4)}${date.slice(5, 7)}${date.slice(8, 10)}0800`;
      vault.files.set(`我的/日记/${stamp}.md`, serializeDiaryEntryFile({ date, time: '08:00' }, ['日记'], text));
    };
    seed('2026-08-19', '八月十九');
    seed('2026-08-01', '八月一日');
    seed('2026-07-02', '七月二日');
    seed('2026-07-01', '七月一日');
    seed('2026-06-30', '六月三十');
    seed('2026-06-05', '六月五日');
  };

  it('卷一翻到册尾再往后：换到卷二第一页，DOM 里只剩这一卷（数据仍是全量）', async () => {
    threeMonths();
    withCap(3);
    try {
      const c = await openBook();
      const vol1Pages = qa('.bz-diary-page-item').length;
      /* 八月两天 + 七月两天都在纸上，六月不在——这就是「DOM 只装一卷」 */
      expect(qa('.bz-diary-b-daystamp').map((el) => el.getAttribute('data-date'))).toEqual([
        '2026-08-19',
        '2026-08-01',
        '2026-07-02',
        '2026-07-01',
      ]);
      inner(c).jumpToPage(vol1Pages - 1);
      inner(c).turnPage(1);

      expect(flipRecords).toHaveLength(2); // 换卷 = 重排出一本新书
      expect(lastFlip().page).toBe(0); // 落在新卷第一页
      expect(lastFlip().items.length).toBeLessThan(vol1Pages);
      expect(qa('.bz-diary-b-daystamp').map((el) => el.getAttribute('data-date'))).toEqual([
        '2026-06-30',
        '2026-06-05',
      ]);
      expect(c.entries).toHaveLength(6); // 六则都在内存里：索引与检索要用，只是没全排进书
    } finally {
      setSettingsProvider(() => ({ diaryDirectory: '我的/日记', letterDirectory: '我的/信', cinemaFolderPath: '我的/影视', bookshelfFolderPath: '书库' }) as never);
    }
  });

  it('卷一第 0 页再往前翻：只说一句，不换卷也不重排', async () => {
    threeMonths();
    withCap(3);
    try {
      const c = await openBook();
      inner(c).turnPage(-1);
      expect(flipRecords).toHaveLength(1);
      expect(lastFlip().page).toBe(0);
      expect(q('.bz-diary-toast').textContent).toContain('最新的一卷');
    } finally {
      setSettingsProvider(() => ({ diaryDirectory: '我的/日记', letterDirectory: '我的/信', cinemaFolderPath: '我的/影视', bookshelfFolderPath: '书库' }) as never);
    }
  });

  it('窄屏也在卷界换卷：本卷最后一天再往下滚 = 下一卷第一天', async () => {
    threeMonths();
    withCap(3);
    try {
      const c = await openBook();
      window.innerWidth = 600;
      window.dispatchEvent(new Event('resize'));
      await vi.waitFor(() => expect(qa('.bz-diary-day').length).toBe(4), { timeout: 3000 }); // 卷一四天

      for (let i = 0; i < 4; i++) inner(c).turnPage(1); // 依次走过那四天，最后一下换卷
      expect(qa('.bz-diary-day').length).toBe(2); // 换成卷二那两天
      expect(document.querySelector('.bz-diary-day-on')?.textContent).toContain('六月三十');
    } finally {
      window.innerWidth = 1024;
      setSettingsProvider(() => ({ diaryDirectory: '我的/日记', letterDirectory: '我的/信', cinemaFolderPath: '我的/影视', bookshelfFolderPath: '书库' }) as never);
    }
  });

  it('册页索引是全书的目录：右侧一律报卷（不混页码），点了换卷落到那个月', async () => {
    threeMonths();
    withCap(3);
    try {
      const c = await openBook();
      inner(c).openIndexSheet();
      const text = q('.bz-diary-sheet-paper').textContent || '';
      expect(text).toContain('凡 六 则'); // 全册口径，不是「凡四则」（那一卷的条数）
      expect(text).toContain('共 二 卷');
      expect(text).toContain('6 月'); // 窗外的月份照样列出来

      const rows = qa('.bz-diary-idx-row');
      expect(rows).toHaveLength(3);
      /* 用户 2026-10-26：「不显示页，只显示卷」——本卷那一行也不许给页码 */
      expect(rows[0].textContent).toContain('卷 1');
      expect(rows[0].textContent).not.toContain('页');
      expect(rows[2].textContent).toContain('卷 2'); // 六月在卷二：给卷号

      rows[2].click();
      expect(flipRecords).toHaveLength(2);
      expect(qa('.bz-diary-b-daystamp').map((el) => el.getAttribute('data-date'))).toEqual([
        '2026-06-30',
        '2026-06-05',
      ]);
    } finally {
      setSettingsProvider(() => ({ diaryDirectory: '我的/日记', letterDirectory: '我的/信', cinemaFolderPath: '我的/影视', bookshelfFolderPath: '书库' }) as never);
    }
  });

  it('卷尾判据按跨页左页号取：偶数页数（末跨页止于 n-2）也翻得过去', async () => {
    threeMonths();
    withCap(3);
    try {
      const c = await openBook();
      const box = c as unknown as { pages: unknown[]; cursor: number; lastSpreadStart: () => number };
      if (box.pages.length % 2 !== 0) box.pages.push([]); // 凑成偶数页数
      /* 库的 flip 事件给的是「当前跨页的左页号」：偶数页数时最后一跨页是 (n-2, n-1)，
         左页号止于 n-2 —— 原先按 n-1 判卷尾，这里就再也翻不动了 */
      expect(box.lastSpreadStart()).toBe(box.pages.length - 2);
      box.cursor = box.lastSpreadStart();
      inner(c).turnPage(1);
      expect(flipRecords).toHaveLength(2); // 换卷 = 重排
      expect(lastFlip().page).toBe(0); // 落在新卷第一页
    } finally {
      setSettingsProvider(() => ({ diaryDirectory: '我的/日记', letterDirectory: '我的/信', cinemaFolderPath: '我的/影视', bookshelfFolderPath: '书库' }) as never);
    }
  });

  it('奇数页数的卷：末跨页只有一张，左页号才到 n-1', async () => {
    threeMonths();
    withCap(3);
    try {
      const c = await openBook();
      const box = c as unknown as { pages: unknown[]; lastSpreadStart: () => number };
      if (box.pages.length % 2 === 0) box.pages.pop(); // 凑成奇数页数
      expect(box.lastSpreadStart()).toBe(box.pages.length - 1);
    } finally {
      setSettingsProvider(() => ({ diaryDirectory: '我的/日记', letterDirectory: '我的/信', cinemaFolderPath: '我的/影视', bookshelfFolderPath: '书库' }) as never);
    }
  });

  it('检索订成搜索册：命中条目单独重排成一本，整本划荧光笔（取代旧的逐处跳页）', async () => {
    threeMonths();
    withCap(3);
    try {
      const c = await openBook();
      expect(c.entries.length).toBe(6);
      inner(c).runSearch('六月五日');
      /* 搜索册只留命中那 1 则：visibleEntries 从 6 缩到 1，整本重排落第 1 卷 */
      const visible = (c as unknown as { visibleEntries: () => WallEntry[] }).visibleEntries.bind(c);
      expect(visible().length).toBe(1);
      expect(visible()[0].content).toContain('六月五日');
      expect((c as unknown as { searchKw: string | null }).searchKw).toBe('六月五日');
      /* 书签条挂上搜索词，取下即回全本 */
      expect(q('.bz-diary-filter-tab').classList.contains('bz-diary-on')).toBe(true);
      expect(q('.bz-diary-ft-name').textContent).toContain('六月五日');
      /* 整本高亮：命中块被划上荧光笔 */
      await vi.waitFor(() => expect(qa('.bz-diary-page-item mark.bz-diary-hl-on').length).toBeGreaterThan(0), { timeout: 2000 });
      expect(q('.bz-diary-page-item mark.bz-diary-hl-on').textContent).toContain('六月五日');
      /* 点书签取下：搜索册退掉、回全本 6 则 */
      q('.bz-diary-filter-tab').click();
      expect((c as unknown as { searchKw: string | null }).searchKw).toBeNull();
      expect(visible().length).toBe(6);
    } finally {
      setSettingsProvider(() => ({ diaryDirectory: '我的/日记', letterDirectory: '我的/信', cinemaFolderPath: '我的/影视', bookshelfFolderPath: '书库' }) as never);
    }
  });

  it('搜索册与分类册互斥：进一个退另一个，书签条只挂当前册名', async () => {
    const c = await openBook();
    /* 先在分类册：点「日记」贴纸 */
    q('.bz-diary-tools [data-tact="stickers"]').click();
    qa('.bz-diary-ap-sticker').find((el) => (el.textContent || '').includes('日记'))!.click();
    await vi.waitFor(() => expect((c as unknown as { filterTag: string | null }).filterTag).toBe('日记'));
    expect(q('.bz-diary-ft-name').textContent).toContain('日记');

    /* 转进搜索册：分类册被退掉，书签条改挂搜索词 */
    inner(c).runSearch('猫');
    expect((c as unknown as { filterTag: string | null }).filterTag).toBeNull();
    expect((c as unknown as { searchKw: string | null }).searchKw).toBe('猫');
    expect(q('.bz-diary-ft-name').textContent).toContain('猫');
    expect(q('.bz-diary-ft-name').textContent).not.toContain('日记');

    /* 再点分类贴纸：搜索册退掉，回分类册 */
    q('.bz-diary-tools [data-tact="stickers"]').click();
    qa('.bz-diary-ap-sticker').find((el) => (el.textContent || '').includes('日记'))!.click();
    expect((c as unknown as { searchKw: string | null }).searchKw).toBeNull();
    expect((c as unknown as { filterTag: string | null }).filterTag).toBe('日记');
  });

  it('检索高亮与命中口径一致：emoji 夹在词中间只划词、不吞 emoji', async () => {
    withCap(50);
    try {
      const c = await openBook();
      /* 夹具里别的「今天」会满足 marks 断言造成假阳性：整个换成单条，确保 mark 只来自本条 */
      (c.entries as WallEntry[]).splice(0, (c.entries as WallEntry[]).length,
        mk({ id: 'emoji-e1', date: '2026-08-18', kind: 'diary', content: '今😀天 下雨了',
          segments: [{ kind: 'text', text: '今😀天 下雨了' }], tags: ['日记'] })
      );
      inner(c).runSearch('今天');
      const visible = (c as unknown as { visibleEntries: () => WallEntry[] }).visibleEntries.bind(c);
      expect(visible().some((e) => e.id === 'emoji-e1')).toBe(true);
      await vi.waitFor(() => expect(qa('mark.bz-diary-hl-on').length).toBe(2), { timeout: 2000 });
      /* 归一化丢掉的 emoji 必须留在外面的文本节点，不能切进 mark */
      expect(qa('mark.bz-diary-hl-on').map((el) => el.textContent)).toEqual(['今', '天']);
      expect(q('.bz-diary-page-item').textContent).toContain('今😀天');
    } finally {
      setSettingsProvider(() => ({ diaryDirectory: '我的/日记', letterDirectory: '我的/信', cinemaFolderPath: '我的/影视', bookshelfFolderPath: '书库' }) as never);
    }
  });

  it('检索高亮不吞被放宽口径丢掉的标点', async () => {
    withCap(50);
    try {
      const c = await openBook();
      (c.entries as WallEntry[]).splice(0, (c.entries as WallEntry[]).length,
        mk({ id: 'punct-e1', date: '2026-08-18', kind: 'diary', content: '六月，五日 出门',
          segments: [{ kind: 'text', text: '六月，五日 出门' }], tags: ['日记'] })
      );
      inner(c).runSearch('六月五日');
      await vi.waitFor(() => expect(qa('mark.bz-diary-hl-on').length).toBe(2), { timeout: 2000 });
      expect(qa('mark.bz-diary-hl-on').map((el) => el.textContent)).toEqual(['六月', '五日']);
      expect(q('.bz-diary-page-item').textContent).toContain('六月，五日');
    } finally {
      setSettingsProvider(() => ({ diaryDirectory: '我的/日记', letterDirectory: '我的/信', cinemaFolderPath: '我的/影视', bookshelfFolderPath: '书库' }) as never);
    }
  });

  it('上锁时一并退出搜索册，书签取下入口与册子状态一致', async () => {
    withCap(50);
    try {
      const c = await openBook();
      inner(c).runSearch('猫');
      expect((c as unknown as { searchKw: string | null }).searchKw).toBe('猫');
      expect(q('.bz-diary-filter-tab').classList.contains('bz-diary-on')).toBe(true);
      expect(q('.bz-diary-ft-name').textContent).toContain('猫');

      emitDomainEvent('encrypt:unlock-changed', { unlocked: false });

      expect((c as unknown as { searchKw: string | null }).searchKw).toBeNull();
      const visible = (c as unknown as { visibleEntries: () => WallEntry[] }).visibleEntries.bind(c);
      expect(visible().length).toBeGreaterThan(1); // 回全本，不再停在搜索册那几则
      expect(q('.bz-diary-filter-tab').classList.contains('bz-diary-on')).toBe(false);
      expect(q('.bz-diary-ft-name').textContent).not.toContain('猫');
    } finally {
      setSettingsProvider(() => ({ diaryDirectory: '我的/日记', letterDirectory: '我的/信', cinemaFolderPath: '我的/影视', bookshelfFolderPath: '书库' }) as never);
    }
  });

  it('检索口径放宽：全角 / 大小写 / 标点都能命中并订成搜索册', async () => {
    threeMonths();
    withCap(3);
    try {
      const c = await openBook();
      /* 正文「六月五日」，用带全角数字 + 标点的词去搜，仍应命中那一则 */
      inner(c).runSearch('六月，五日');
      const visible = (c as unknown as { visibleEntries: () => WallEntry[] }).visibleEntries.bind(c);
      expect(visible().length).toBe(1);
      expect(visible()[0].content).toContain('六月五日');
    } finally {
      setSettingsProvider(() => ({ diaryDirectory: '我的/日记', letterDirectory: '我的/信', cinemaFolderPath: '我的/影视', bookshelfFolderPath: '书库' }) as never);
    }
  });

  it('后台续读换轮不卡死：收起又重开时上一轮还在跑，剩下的日子照样读齐', async () => {
    vault.files.clear();
    seedManyEntries(200);
    const total = 200; // 夹具清空过，只剩这 200 篇日记
    /* 第一轮续读故意拖慢：让「收起又重开」落在它还没落地的时候——那一轮的 token 随即作废 */
    mocks.fillWallEntries.mockImplementationOnce(async (app: unknown, onChunk?: (n: number) => void) => {
      await new Promise((r) => setTimeout(r, 120));
      return mocks.realFillWallEntries(app, onChunk);
    });
    const c = await openBook();
    expect(c.entries.length).toBeLessThan(total); // 开册只读到第 1 卷收卷
    expect(c.entries.length).toBeGreaterThan(0);
    /* 等这一轮续读**真的跑起来**再收起：它还在飞，下一个 token 才谈得上「换轮」 */
    await vi.waitFor(() => expect(mocks.fillWallEntries).toHaveBeenCalled(), { timeout: 2000 });

    /* 保险箱锁态变了 ⇒ 重开必然走慢路（快路会直接复用上一册、连 token 都不换） */
    mocks.isUnlocked.mockReturnValue(true);
    c.hide();
    c.show(); // 新一轮开册：它要的续读会被上一轮的 `filling` 闸挡掉
    /* 旧一轮落地后必须替新一轮补上，否则本会话的索引永远停在「第 1 卷收卷」 */
    await vi.waitFor(() => expect(c.entries.length).toBe(total), { timeout: 5000 });
  });
});

describe('DiaryAppController · 开册进度（读盘 → 成册）', () => {
  it('读盘进度一路报到 UI：读数与填充跟着 (已读, 总数) 走，装订那一段是 100%', async () => {
    const c = await openBook();
    const priv = inner(c);
    priv.showLoading();
    priv.updateLoading(30, 120);
    expect(q('.bz-diary-ld-count').textContent).toBe('30 / 120 篇');
    expect(q<HTMLElement>('.bz-diary-ld-bar .bz-progress i').style.width).toBe('25%');

    priv.setLoadingBinding();
    expect(q('.bz-diary-ld-title').textContent).toBe('正在装订…');
    expect(q<HTMLElement>('.bz-diary-ld-bar .bz-progress i').style.width).toBe('100%');
    expect(q('.bz-diary-ld-count').textContent).toContain('则');

    priv.hideLoading();
    expect(q('.bz-diary-loading').hidden).toBe(true);
  });

  it('读盘每批都向订阅者报一次进度，末次 = 读到的全量（进度条的唯一数据源）', async () => {
    seedManyEntries(25); // 一批 10 篇 ⇒ 至少 3 批；只有 2 篇的话「每批都报」证不出来
    const { onWallProgress } = await import('../../src/diary/data');
    const seen: [number, number][] = [];
    const off = onWallProgress((done, total) => seen.push([done, total]));
    try {
      await openBook();
    } finally {
      off();
    }
    expect(seen.length).toBeGreaterThanOrEqual(3);
    for (let i = 1; i < seen.length; i++) expect(seen[i][0]).toBeGreaterThan(seen[i - 1][0]); // 单调递增
    const [done, total] = seen[seen.length - 1];
    expect(total).toBeGreaterThan(0);
    expect(done).toBe(total); // 末尾那一批读完 = 全量到位
  });

  it('进度条读数真的接在 UI 上：读盘途中纸条现身并报 N / M 篇，成册即收', async () => {
    seedManyEntries(25);
    // 每篇读慢一点（一批 10 篇 ≈ 300ms）：纸条 120ms 才现身，读太快这一拍抓不到；
    // 用 MutationObserver 收下这块文本**变过的所有值**——断言「UI 真被喂过数」，
    // 而不是「最后一刻恰好是某个值」（后者在成册后会被「共 N 则」覆盖，测不出接线）。
    const realRead = vault.read.bind(vault);
    vi.spyOn(vault, 'read').mockImplementation(async (f: any) => {
      await new Promise((r) => setTimeout(r, 30));
      return realRead(f);
    });
    const c = DiaryAppController.getInstance();
    c.show(); // 同步建 DOM，异步任务先让一拍（afterPaint）——观察者接在这中间来得及
    const countEl = q('.bz-diary-ld-count');
    const seen: string[] = [];
    const obs = new MutationObserver(() => seen.push(countEl.textContent || ''));
    obs.observe(countEl, { childList: true, characterData: true, subtree: true });

    await vi.waitFor(() => expect(qa('.bz-diary-page-item').length).toBeGreaterThan(0), { timeout: 8000 });
    obs.disconnect();

    const readings = seen.filter((t) => /^\d+ \/ \d+ 篇$/.test(t));
    expect(readings.length, `读数没被喂过：${seen.join(' | ')}`).toBeGreaterThanOrEqual(3); // 一批一发
    // 一窗之内四类（日记 + 影视/信/书）一起读：末次读数 = 这一册装进来的条数，
    // 与紧接着「正在装订… 共 N 则」的 N 同一口径（旧断言按「日记篇数」算，分窗后不再成立）
    const loaded = c.entries.length;
    expect(loaded).toBeGreaterThan(0);
    expect(readings[readings.length - 1]).toBe(`${loaded} / ${loaded} 篇`); // 末次 = 这一窗读完
    expect(countEl.textContent).toContain('则'); // 末尾停在「装订」那一段
    expect(q('.bz-diary-loading').hidden).toBe(true); // 成册即收
  });

  it('读盘失败：不出「正在装订… 共 0 则」这种自相矛盾的纸条，兜底纸说话', async () => {
    mocks.loadWallEntries.mockImplementation(async () => {
      throw new Error('盘读不动');
    });
    const c = DiaryAppController.getInstance();
    c.show();
    await vi.waitFor(() => expect(q('.bz-diary-fallback').hidden).toBe(false));
    expect(q('.bz-diary-loading').hidden).toBe(true);
    expect(q('.bz-diary-ld-title').textContent).not.toContain('装订');
  });

  it('成册之后进度纸条收起（不挡着书）', async () => {
    await openBook();
    expect(q('.bz-diary-loading').hidden).toBe(true);
  });
});


// ============================================================
//  八、改字（用户 2026-11-06：日记正文在册子上原地改）
// ============================================================

describe('DiaryAppController · 改字', () => {
  function blockByText(text: string): HTMLElement {
    const para = qa('.bz-diary-b-para').find((p) => (p.textContent || '').includes(text))!;
    return para.closest<HTMLElement>('[data-eid]')!;
  }

  function openMenuOn(el: HTMLElement): HTMLElement[] {
    el.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: 40, clientY: 50 }));
    return qa('.bz-diary-menu .bz-diary-mn-item').filter((i) => !i.hidden);
  }

  function clickEdit(text = '被猫盯着'): void {
    openMenuOn(blockByText(text));
    q('.bz-diary-menu .bz-diary-mn-item[data-act="edit"]').click();
  }

  it('右键「改字」：旧字摊回写作纸，按钮换「改好 / 作罢」，纸脚标「旧字重写」', async () => {
    await openBook();
    clickEdit();
    const area = q<HTMLTextAreaElement>('.bz-diary-wsp-area');
    expect(q('.bz-diary-wsp').hidden).toBe(false);
    expect(area.value).toBe('被猫盯着\n\n![[photo.jpg]]\n\n今天 #随手记');
    expect(q('.bz-diary-wsp').classList.contains('bz-diary-wsp-editing')).toBe(true);
    expect(q('.bz-diary-wsp-day .bz-diary-ds-day').textContent).toBe('19'); // 那一天的日戳
    expect(q('.bz-diary-wsp-pageno').textContent).toContain('旧字重写');
    expect(q('[data-wact="save"]').textContent).toBe('改好');
    expect(q('[data-wact="discard"]').textContent).toBe('作罢');
  });

  it('改好：原地替换那一条（不新增文件），贴纸一并写回', async () => {
    await openBook();
    const before = new Set(vault.files.keys());
    clickEdit();
    q<HTMLTextAreaElement>('.bz-diary-wsp-area').value = '改好的字';
    const ride = qa('.bz-diary-wsp-chip').find((el) => el.dataset.tag === '骑行')!;
    ride.click();

    q('[data-wact="save"]').click();
    await vi.waitFor(() => expect(q('.bz-diary-wsp').hidden).toBe(true));

    expect([...vault.files.keys()].filter((p) => !before.has(p))).toEqual([]); // 没有多出一篇
    const disk = vault.files.get(DIARY_PATH)!;
    expect(disk).toContain('改好的字');
    expect(disk).not.toContain('被猫盯着');
    expect(disk).toContain('  - 骑行'); // 贴纸写回
    expect(disk).toContain('date: 2026-08-19 23:02'); // 日子时辰不动
  });

  it('改字那一轮回刷保阅读位置（不当成「新落一篇」甩回册首）', async () => {
    const c = await openBook();
    const spy = vi.spyOn(c as unknown as { scheduleRelayout: (home?: boolean) => void }, 'scheduleRelayout');
    clickEdit();
    q<HTMLTextAreaElement>('.bz-diary-wsp-area').value = '改好的字';
    q('[data-wact="save"]').click();
    await vi.waitFor(() => expect(spy).toHaveBeenCalled());
    expect(spy.mock.calls.every((call) => call[0] !== true)).toBe(true);
  });

  it('改字态日子时辰锁死：点日戳不弹台历（改时辰＝搬家，不在这一条里）', async () => {
    await openBook();
    clickEdit();
    q('.bz-diary-wsp-datebtn').click();
    expect(q('.bz-diary-cal-pop').hidden).toBe(true);
  });

  it('别处刚改过 → 先拦下来问；选「先不改」留在纸上，盘上不被盖', async () => {
    await openBook();
    clickEdit();
    q<HTMLTextAreaElement>('.bz-diary-wsp-area').value = '我改的';
    const externally = serializeDiaryEntryFile({ date: '2026-08-19', time: '23:02' }, ['日记'], '别处改的新字');
    vault.files.set(DIARY_PATH, externally); // 模拟 Obsidian 编辑器那边的改动

    q('[data-wact="save"]').click();
    await vi.waitFor(() => expect(mocks.openFlowDialog).toHaveBeenCalled());
    const asked = (mocks.openFlowDialog.mock.calls.at(-1) as unknown as [{ title: string }])[0];
    expect(asked.title).toContain('别处刚改过');
    await Promise.resolve();
    expect(q('.bz-diary-wsp').hidden).toBe(false); // 留在纸上，字还在
    expect(q<HTMLTextAreaElement>('.bz-diary-wsp-area').value).toBe('我改的');
    expect(vault.files.get(DIARY_PATH)).toBe(externally);
  });

  it('别处刚改过 → 选「以册子为准」才覆盖写盘', async () => {
    await openBook();
    clickEdit();
    q<HTMLTextAreaElement>('.bz-diary-wsp-area').value = '我改的';
    vault.files.set(DIARY_PATH, serializeDiaryEntryFile({ date: '2026-08-19', time: '23:02' }, ['日记'], '别处改的新字'));

    mocks.openFlowDialog.mockResolvedValueOnce('overwrite');
    q('[data-wact="save"]').click();
    await vi.waitFor(() => expect(q('.bz-diary-wsp').hidden).toBe(true));
    expect(vault.files.get(DIARY_PATH)).toContain('我改的');
    expect(vault.files.get(DIARY_PATH)).not.toContain('别处改的新字');
  });

  it('整篇无头行的原生日记：有「改字」，没有「换张贴纸」（写层拒改它的标签）', async () => {
    applyDirectories({ diaryEntryFormat: 'day' });
    try {
      vault.files.set('我的/日记/2026-08-18.md', '一整篇原生日记。\n\n没有时间头。\n');
      invalidateWallCache();
      const c = DiaryAppController.getInstance();
      c.show();
      await vi.waitFor(() => expect(qa('.bz-diary-page-item').length).toBeGreaterThan(0));

      const acts = openMenuOn(blockByText('一整篇原生日记'));
      const names = acts.map((i) => i.dataset.act);
      expect(names).toContain('edit');
      expect(names).not.toContain('retype');
    } finally {
      applyDirectories({ diaryEntryFormat: 'entry' });
    }
  });
});

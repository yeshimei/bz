/**
 * 知识盒（knowledge 域）UI 测试 · ADR-0112 三部重构（原型为唯一真理）：
 * - 主壳：词典头（知识盒 + 三部切换）/ 部壹录入入口与文献词典行 / 预览（全文段落+related+提炼成卡）/
 *   提炼成卡（源链+领域自动带、连一张旧卡、为什么相关、落卡写卡片盒+源文献互链）/ 部贰卡片列表 /
 *   部叁主题展示（列表 + 只读渲染）。
 * - 视频录入面板：按钮组、单钮态机、添加弹窗校验/入库、行内时间线（STEP_DONE_MAP + 百分比仅下载）、历史分组与清空。
 * - 术语面板（ticket 142/155 契约 + issue 309 同壳双态）：简洁版结构、预填自动生成、确认写入
 *   （落盘 + 域事件 + 关联行）、无预览提示；段落录入（多行 → AI 自动标题 → type: passage）。
 * - 关联行（issue 309）：**生成出内容即**经 core/link-now 通道起跑关联预演（只算不写），
 *   loading → 完成后就地显示；确认写入只把预演结果落库（不重跑检索与裁判）；
 *   通道未注入（自动双链关闭）时显式呈现「自动双链未开启」。
 * - ESC 分层、设置 schema 五组（含卡片/主题目录新键 + ADR-0141 的「自动关联」组）。
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { Platform, requestUrl } from 'obsidian';
import { UIManager, knowledgeSettingsSchema } from '../../src/knowledge/ui';
import { KnowledgeData } from '../../src/knowledge/data';
import { parseBvid } from '../../src/knowledge/video-meta';
import { BatchRunner } from '../../src/knowledge/processor';
import { openFlowDialog } from '../../src/core/flow-dialog'; // issue 291 断言用（本文件已 vi.mock 为 spy）
import { setLinkBridge } from '../../src/core/link-now';
import { setApp } from '../../src/core/app';
import { setSettingsProvider, setSettingsSaver } from '../../src/core/settings-provider';
import { onDomainEvent } from '../../src/core/domain-bus';
import { MockVault, mockAppWithVault } from '../mock-vault';
import { clearNotices, getNoticeMessages, mockMarkdownRenderer, resetObsidianMocks } from '../mock-obsidian-entry';

const noteGen = vi.hoisted(() => ({
  generateTermNote: vi.fn(),
  generateTermDraft: vi.fn(),
  generatePassageNote: vi.fn(),
  generatePassageDraft: vi.fn(),
  generateImageNote: vi.fn(),
  generateImageDraft: vi.fn(),
  resolveImageDir: vi.fn(() => '文献盒/assets'),
  resolveVideoDir: vi.fn(() => '文献盒/media'),
  summarizeTermSummary: vi.fn(),
  backfillNotes: vi.fn(),
  findDuplicateTermNote: vi.fn(), // ADR-0143：mockReset 后默认 undefined = 无重复，既有用例直行
  // 纯函数（领域词表解析，与 note-gen 实现同口径）：ui 的 domainCandidates 直接用，
  // 整模块 mock 后必须给真身，否则任何走到领域候选的路径都会报「no export」
  parseDomainList: (raw: string | undefined | null) =>
    [...new Set(String(raw ?? '').split(/[,，、]/).map((s) => s.trim()).filter(Boolean))],
}));
vi.mock('../../src/knowledge/note-gen', () => noteGen);

// ADR-0296：本机导入的选文件走 core/path-picker（Electron 原生链）；测试替换成一个可编排的桩
const picker = vi.hoisted(() => ({ pickSystemFiles: vi.fn(async (): Promise<string[]> => []) }));
vi.mock('../../src/core/path-picker', () => ({ pickSystemFiles: picker.pickSystemFiles }));

// issue 326：ui.ts 新 import confirmDiscard（关闭二次确认）。openFlowDialog 换成 spy（issue 291 断言用），
// confirmDiscard 打**行为等价桩**——真实实现内部引用的是模块原 openFlowDialog，替换导出够不着它；
// 桩记录 message/className（断言用）并经 spy 的 'ok' 解析走 proceed（与真实「确认放弃」同路径）。
const flowDialog = vi.hoisted(() => ({
  openFlowDialog: vi.fn().mockResolvedValue('ok'),
  discarded: [] as Array<{ message?: string; className?: string }>,
}));
vi.mock('../../src/core/flow-dialog', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/core/flow-dialog')>();
  return {
    ...actual,
    openFlowDialog: flowDialog.openFlowDialog,
    confirmDiscard: (proceed: () => void, message?: string, className?: string) => {
      flowDialog.discarded.push({ message, className });
      return flowDialog.openFlowDialog({ title: '', message, className, actions: [] })
        .then((v: unknown) => { if (v === 'ok') proceed(); });
    },
  };
});

function makeApp(vault: MockVault) {
  const openFile = vi.fn();
  const base = mockAppWithVault(vault) as any;
  base.workspace = { ...base.workspace, getLeaf: () => ({ openFile }) };
  base.openUrl = vi.fn();
  setApp(base);
  return { app: base, openFile };
}

const BASE_SETTINGS: Record<string, any> = {
  knowledgeDirectory: '文献盒',
  knowledgeCardboxDirectory: '卡片盒',
  knowledgeTopicDirectory: '主题盒',
  knowledgeDomainList: '',
  knowledgeProgressDetail: true,
  knowledgeKeepVideo: true,
  knowledgeQuality: 'highest',
  knowledgeStopOnFailure: false,
  knowledgeOutputDir: '',
  knowledgeCompress: true,
  knowledgeCrf: 23,
  // 外部工具三键（issue 462 升格共享，自 knowledge* 旧键迁移而来）
  ffmpegPath: 'ffmpeg',
  ffprobePath: 'ffprobe',
  pythonPath: '',
  asrEngine: 'sensevoice',
  asrWhisperModel: 'small',
  knowledgeCacheDir: '',
  knowledgeCacheRetentionDays: 7,
};

/** 带 frontmatter 的文献笔记 markdown */
function noteMd(opts: { title: string; type?: string; domain?: string; date?: string; summary?: string; source?: string; sourceTitle?: string; body?: string; related?: string[] }) {
  const lines = ['---', `title: "${opts.title}"`];
  if (opts.type) lines.push(`type: ${opts.type}`);
  if (opts.domain) lines.push(`domain: "${opts.domain}"`);
  lines.push(`summary: "${opts.summary ?? '一段简介'}"`);
  lines.push(`date: "${opts.date ?? '2026-08-01 10:00:00'}"`);
  // 四类文献统一「来源」两键（2026-09-16）：视频的 url / videoTitle 已并入 source / sourceTitle
  if (opts.source) lines.push(`source: "${opts.source}"`);
  if (opts.sourceTitle) lines.push(`sourceTitle: "${opts.sourceTitle}"`);
  if (opts.related?.length) {
    lines.push('related:');
    for (const r of opts.related) lines.push(`  - "[[${r}]]"`);
  }
  lines.push('---');
  const body = opts.body ?? '正文段落一。\n\n正文段落二。';
  return lines.join('\n') + '\n\n' + body;
}

/** 带 frontmatter 的卡片笔记 markdown */
function cardMd(opts: { title?: string; category?: string; domain?: string; review?: boolean }) {
  const lines = ['---'];
  lines.push(`title: "${opts.title ?? ''}"`);
  if (opts.domain) lines.push(`domain: "${opts.domain}"`);
  if (opts.category) lines.push(`category: "${opts.category}"`);
  if (opts.review) lines.push('reviewStart: "2026-08-01T00:00:00"');
  lines.push('---');
  return lines.join('\n') + '\n卡片正文';
}

/** requestUrl 罐头（issue 278 测试）：补齐 RequestUrlResponse 形状，测试只消费 status/text */
function httpResp(status: number, text: string): any {
  return {
    status,
    text,
    headers: {},
    arrayBuffer: async () => new TextEncoder().encode(text).buffer as ArrayBuffer,
    json: async () => JSON.parse(text),
  };
}

/** ADR-0134 落地页罐头：og:url + `__INITIAL_STATE__`（桌面 videoData 形态，字段同 view API data） */
const LANDING_HTML = '<html><head><title>落地页标题 _哔哩哔哩_bilibili</title>'
  + '<meta property="og:url" content="https://www.bilibili.com/video/BV1shortlink/"></head><body><script>'
  + 'window.__INITIAL_STATE__=' + JSON.stringify({
    videoData: {
      bvid: 'BV1shortlink', title: '失语者的声音', owner: { name: '央视频' }, duration: 300,
      pages: [
        { cid: 11, page: 1, part: '上集', duration: 120 },
        { cid: 12, page: 2, part: '下集', duration: 180 },
      ],
    },
  }) + ';(function(){})();</script></body></html>';

describe('知识盒 UI（ADR-0112 三部）', () => {
  let vault: MockVault;
  let openFile: ReturnType<typeof vi.fn>;
  let app: any;
  let ui: UIManager;
  let settings: Record<string, any>;

  beforeEach(() => {
    resetObsidianMocks();
    document.body.innerHTML = '';
    vault = new MockVault();
    ({ app, openFile } = makeApp(vault));
    KnowledgeData.init({ storagePath: 'CONFIG/STORAGE' });
    clearNotices();
    settings = { ...BASE_SETTINGS };
    setSettingsProvider(() => settings as any);
    setSettingsSaver(async () => {});
    noteGen.generateTermNote.mockReset();
    noteGen.generateTermDraft.mockReset();
    noteGen.generatePassageNote.mockReset();
    noteGen.generatePassageDraft.mockReset();
    noteGen.generateImageNote.mockReset();
    noteGen.generateImageDraft.mockReset();
    noteGen.backfillNotes.mockReset();
    noteGen.findDuplicateTermNote.mockReset();
    noteGen.generateTermDraft.mockResolvedValue({ summary: 'AI 简介', domain: '心理' });
    noteGen.generateTermNote.mockResolvedValue('文献盒/松果体.md');
    noteGen.generatePassageDraft.mockResolvedValue({ title: '自动标题', summary: '整理正文', domain: '社会' });
    noteGen.generatePassageNote.mockResolvedValue('文献盒/自动标题.md');
    noteGen.generateImageDraft.mockResolvedValue({ title: '自动图题', summary: '读图解读', domain: '艺术' });
    noteGen.generateImageNote.mockResolvedValue('文献盒/自动图题.md');
    noteGen.backfillNotes.mockResolvedValue({ scanned: 0, filled: 0, aiSkipped: false });
    (BatchRunner as any).running = false;
    ui = new UIManager(app);
  });

  afterEach(() => {
    setLinkBridge(null); // 关联行通道是模块级单例：用例间不串
    ui.destroy();
    (Platform as any).isMobile = false;
    document.body.innerHTML = '';
  });

  // ==================== 主壳 ====================

  it('showMain 渲染三部壳：词典头「知识盒」+ 三部按钮 + 部壹四种录入入口（名词 / 段落 / 图版 / 影像）', async () => {
    ui.showMain();
    await vi.waitFor(() => expect(document.getElementById('knowledge-popup')!.style.display).toBe('flex'));
    const popup = document.getElementById('knowledge-popup')!;
    expect(popup.querySelector('.bz-kb-title')!.textContent).toBe('知 识 盒');
    const parts = Array.from(popup.querySelectorAll<HTMLElement>('.bz-kb-part')).map((b) => b.textContent);
    expect(parts).toEqual(['部壹 · 文献', '部贰 · 卡片', '部叁 · 主题']);
    // issue 309/312/313：入口名收成简单名词（名词 / 段落 / 图版 / 影像——图版排在影像之前，2026-09-14 复核改序），
    // 入口下不再带灰色说明小字
    const entries = Array.from(popup.querySelectorAll<HTMLElement>('.bz-kb-entrybtn b')).map((b) => b.textContent);
    expect(entries).toEqual(['名词', '段落', '图版', '影像']);
    expect(popup.querySelectorAll('.bz-kb-entrybtn span').length).toBe(0);
    const acts = Array.from(popup.querySelectorAll<HTMLElement>('.bz-kb-entrybtn')).map((b) => b.getAttribute('data-kb-act'));
    expect(acts).toEqual(['term-entry', 'passage-entry', 'image-entry', 'video-entry']);
    await vi.waitFor(() => expect(popup.querySelector('.bz-kb-sc')!.textContent).toContain('还没有文献笔记'));
    // 空态里的视频教程入口（2026-11：常驻，点击走 data-kb-act 委托）
    expect(popup.querySelector('[data-kb-act="kb-tutorial"]')?.textContent).toContain('看视频教程');
  });

  it('主窗尺寸记忆：有记忆值时打开即套用内联宽高，重复 showMain 不叠挂（ADR-0084/0094）', async () => {
    settings.knowledgePanelWidth = 880;
    settings.knowledgePanelHeight = 600;
    ui.showMain();
    const popup = document.getElementById('knowledge-popup') as HTMLElement;
    expect(popup.style.width).toBe('880px');
    expect(popup.style.height).toBe('600px');
    // 常驻 DOM 面板：未 hide 直接再 showMain（幂等路径）不得叠挂监听——重挂会双倍落盘
    ui.showMain();
    expect(popup.style.width).toBe('880px');
    // hide 摘句柄后改记忆值，再开套新值（hideMain detach 生效的间接验证）
    ui.hideMain();
    await vi.waitFor(() => expect(popup.style.display).toBe('none'));
    settings.knowledgePanelWidth = 900;
    settings.knowledgePanelHeight = 620;
    ui.showMain();
    expect(popup.style.width).toBe('900px');
    expect(popup.style.height).toBe('620px');
  });

  it('主窗尺寸记忆：0 = 未拖过 → 主窗不写内联尺寸（走 CSS 默认，persist 语义）', () => {
    ui.showMain();
    const popup = document.getElementById('knowledge-popup') as HTMLElement;
    expect(popup.style.width).toBe('');
    expect(popup.style.height).toBe('');
  });

  it('部壹文献列表：词条/影像 + 领域 + 日期，最近创建降序；行点击开预览（全文段落 + 关联；无操作按钮；无行内编号）', async () => {
    vault.files.set('文献盒/视频C.md', noteMd({
      title: '视频C', type: 'video', domain: '物理', date: '2026-09-01 10:00:00',
      body: '段落一。\n\n段落二。', related: ['卡片盒/旧卡A'],
    }));
    vault.files.set('文献盒/术语B.md', noteMd({ title: '术语B', type: 'term', domain: '数学', date: '2026-08-28 10:00:00' }));
    ui.showMain();
    await vi.waitFor(() => expect(document.querySelectorAll('.bz-kb-lexrow').length).toBe(2));
    const ws = Array.from(document.querySelectorAll<HTMLElement>('.bz-kb-lexrow .bz-kb-w')).map((x) => x.textContent);
    expect(ws).toEqual(['视频C', '术语B']);
    (document.querySelector('.bz-kb-lexrow[data-kb-act=lit-peek]') as HTMLElement).click();
    await vi.waitFor(() => expect(document.querySelector('.bz-kb-ovl')!).toBeTruthy());
    const sheet = document.querySelector('.bz-kb-sheet')!;
    expect(sheet.textContent).toContain('段落一');
    expect(sheet.textContent).toContain('段落二');
    expect(sheet.textContent).toContain('旧卡A');
    // 预览只读（2026-09-16：提炼成卡入口整体移除，知识盒不再产卡）；壳头 ✕ 已退役（issue 271：点遮罩/ESC 关闭）
    expect(sheet.querySelector('[data-kb-act=card-new]')).toBeNull();
    expect(sheet.querySelector('.bz-kb-sheet-close')).toBeNull();
  });

  it('影像文献预览：正文经 MarkdownRenderer 渲染（含 ![[mp4]] 内嵌）；来源链接可点外开', async () => {
    vault.files.set('文献盒/带片C.md', noteMd({
      title: '带片C', type: 'video', domain: '物理', date: '2026-09-02 10:00:00',
      source: 'https://www.bilibili.com/video/BV1demo/',
      body: '段落零。\n\n![[CONFIG/APPENDIX/带片C.mp4]]',
    }));
    ui.showMain();
    await vi.waitFor(() => expect(document.querySelectorAll('.bz-kb-lexrow').length).toBe(1));
    mockMarkdownRenderer.render.mockClear();
    (document.querySelector('.bz-kb-lexrow[data-kb-act=lit-peek]') as HTMLElement).click();
    await vi.waitFor(() => expect(document.getElementById('bz-kb-preview-body')).toBeTruthy());
    // 整个正文交给 MarkdownRenderer（内嵌 mp4 语法随正文进入渲染管线），带源路径
    expect(mockMarkdownRenderer.render).toHaveBeenCalledWith(
      expect.anything(),
      expect.stringContaining('![[CONFIG/APPENDIX/带片C.mp4]]'),
      expect.anything(),
      '文献盒/带片C.md',
      expect.anything(),
    );
    // mock 追加语义（ADR-0122，与真机一致）渲染进空容器：标记串恰好一份——
    // 骨架不再预填 parasHtml（预填 + 追加 = 双份，issue 275）
    const bodyEl = document.getElementById('bz-kb-preview-body')!;
    expect(bodyEl.textContent!.split('段落零').length - 1).toBe(1);
    // ![[…mp4]] 只出现一次：整段正文只经渲染器产出一份
    expect(bodyEl.textContent!.split('![[CONFIG/APPENDIX/带片C.mp4]]').length - 1).toBe(1);
    // 视频 source（统一来源键）→ 可点链接（openUrl 外开）
    const link = document.querySelector('[data-lit-src-url]') as HTMLElement;
    expect(link?.getAttribute('data-lit-src-url')).toBe('https://www.bilibili.com/video/BV1demo/');
    link.click();
    await vi.waitFor(() => expect(app.openUrl).toHaveBeenCalledWith('https://www.bilibili.com/video/BV1demo/'));
  });

  it('纯嵌入正文（只有 ![[…mp4]]）渲染成功 → 不误触发纯文本兜底（review 275：成败判据=是否产出元素）', async () => {
    vault.files.set('文献盒/纯嵌入C.md', noteMd({
      title: '纯嵌入C', type: 'video', domain: '物理', date: '2026-09-04 10:00:00',
      body: '![[CONFIG/APPENDIX/带片C.mp4]]',
    }));
    ui.showMain();
    await vi.waitFor(() => expect(document.querySelectorAll('.bz-kb-lexrow').length).toBe(1));
    (document.querySelector('.bz-kb-lexrow[data-kb-act=lit-peek]') as HTMLElement).click();
    await vi.waitFor(() => expect(document.getElementById('bz-kb-preview-body')).toBeTruthy());
    const bodyEl = document.getElementById('bz-kb-preview-body')!;
    // 渲染产出元素（mock 为包裹 div）→ 兜底不落地：嵌入字面恰好一份、无「（无正文）」兜底段
    expect(bodyEl.querySelector('*')).toBeTruthy();
    expect(bodyEl.textContent!.split('![[CONFIG/APPENDIX/带片C.mp4]]').length - 1).toBe(1);
    expect(bodyEl.textContent).not.toContain('（无正文）');
  });

  it('渲染抛错 → 纯文本兜底且不叠加：兜底只写一份；再开（渲染恢复）仍恰好一份（issue 275）', async () => {
    vault.files.set('文献盒/抛错C.md', noteMd({
      title: '抛错C', type: 'video', domain: '物理', date: '2026-09-03 10:00:00',
      body: '兜底段落一。\n\n兜底段落二。',
    }));
    ui.showMain();
    await vi.waitFor(() => expect(document.querySelectorAll('.bz-kb-lexrow').length).toBe(1));
    mockMarkdownRenderer.render.mockRejectedValueOnce(new Error('渲染管线失败'));
    (document.querySelector('.bz-kb-lexrow[data-kb-act=lit-peek]') as HTMLElement).click();
    await vi.waitFor(() => expect(document.getElementById('bz-kb-preview-body')!.textContent).toContain('兜底段落一'));
    const bodyEl = document.getElementById('bz-kb-preview-body')!;
    expect(bodyEl.querySelector('p')).toBeTruthy(); // 纯文本段落兜底在位
    expect(bodyEl.textContent!.split('兜底段落一').length - 1).toBe(1); // 兜底只写一份
    // 点遮罩关 → 再开（渲染恢复）：渲染前清空语义保证仍恰好一份
    (document.querySelector('.bz-kb-ovl') as HTMLElement).click();
    await vi.waitFor(() => expect(document.querySelector('.bz-kb-ovl')).toBeNull());
    (document.querySelector('.bz-kb-lexrow[data-kb-act=lit-peek]') as HTMLElement).click();
    await vi.waitFor(() => expect(document.getElementById('bz-kb-preview-body')!.textContent).toContain('兜底段落一'));
    expect(document.getElementById('bz-kb-preview-body')!.textContent!.split('兜底段落一').length - 1).toBe(1);
  });

  it('空正文笔记：预览显式「（无正文）」空态，不留全白（issue 275）', async () => {
    vault.files.set('文献盒/无正文.md', noteMd({ title: '无正文', type: 'term', domain: '数学', date: '2026-09-03 10:00:00', body: '' }));
    ui.showMain();
    await vi.waitFor(() => expect(document.querySelectorAll('.bz-kb-lexrow').length).toBe(1));
    (document.querySelector('.bz-kb-lexrow[data-kb-act=lit-peek]') as HTMLElement).click();
    await vi.waitFor(() => expect(document.getElementById('bz-kb-preview-body')!.textContent).toContain('（无正文）'));
  });

  it('部贰：卡片领域只认 domain（category 历史别名不再兜底）；复习状态不再展示', async () => {
    vault.files.set('卡片盒/A.md', cardMd({ title: 'A', domain: '生物', review: true }));
    vault.files.set('卡片盒/B.md', cardMd({ title: 'B', domain: '历史' }));
    vault.files.set('卡片盒/C.md', cardMd({ title: 'C', category: '旧别名' }));
    ui.showMain();
    (document.querySelector('[data-part=z2]') as HTMLElement).click();
    await vi.waitFor(() => expect(document.querySelector('[data-kb-act=card-peek]')).toBeTruthy());
    expect(document.querySelectorAll('[data-kb-act=card-peek]').length).toBe(3);
    // 2026-12-11 复习域由独立插件 bz review 接管：卡片尾部不再显示「复习中 / 未入复习」
    expect(document.querySelector('.bz-kb-sc')!.textContent).not.toContain('复习中');
    expect(document.querySelector('.bz-kb-sc')!.textContent).not.toContain('未入复习');
    // domain 正常出字；只带 category 的卡落「未分类」（旧别名不再冒充领域）
    const sc = document.querySelector('.bz-kb-sc')!.textContent!;
    expect(sc).toContain('生物');
    expect(sc).toContain('历史');
    expect(sc).toContain('未分类');
    expect(sc).not.toContain('旧别名');
  });

  it('部叁：主题笔记展示（列表 + 三部统一预览弹层），文案标明关联机制探索中', async () => {
    vault.files.set('主题盒/认知觉醒.md', '# 本能脑\n\n[[书库/认知觉醒]] 块引用正文');
    ui.showMain();
    (document.querySelector('[data-part=z3]') as HTMLElement).click();
    await vi.waitFor(() => expect(document.querySelector('.bz-kb-sc')!.textContent).toContain('认知觉醒'));
    (document.querySelector('[data-kb-act=topic-open]') as HTMLElement).click();
    await vi.waitFor(() => expect(document.getElementById('bz-kb-preview-body')).toBeTruthy());
    // 预览头「××预览」标题退役（2026-09-24）：部签仍在、文献/主题无挂载树入口
    const sheet = document.querySelector('.bz-kb-sheet')!;
    expect(sheet.textContent).not.toContain('主题预览');
    expect(sheet.textContent).toContain('主 题');
    expect(sheet.querySelector('[data-kb-act=mount-tree]')).toBeNull();
    expect(document.getElementById('bz-kb-preview-body')!.textContent).toContain('本能脑');
    // 同一 openPreview 的清空语义：主题正文也恰好一份（issue 275）
    expect(document.getElementById('bz-kb-preview-body')!.textContent!.split('本能脑').length - 1).toBe(1);
  });

  it('三部统一预览：卡片行点击开同款弹层（卡片预览）', async () => {
    vault.files.set('卡片盒/A.md', cardMd({ title: 'A', domain: '历史' }));
    ui.showMain();
    (document.querySelector('[data-part=z2]') as HTMLElement).click();
    await vi.waitFor(() => expect(document.querySelector('[data-kb-act=card-peek]')).toBeTruthy());
    (document.querySelector('[data-kb-act=card-peek]') as HTMLElement).click();
    await vi.waitFor(() => expect(document.getElementById('bz-kb-preview-body')).toBeTruthy());
    // 卡片预览：头行标题退役但部签在；卡片保留挂载树入口（挂载数是卡片概念）
    const sheet = document.querySelector('.bz-kb-sheet')!;
    expect(sheet.textContent).not.toContain('卡片预览');
    expect(sheet.textContent).toContain('卡 片');
    expect(sheet.querySelector('[data-kb-act=mount-tree]')).toBeTruthy();
    expect(document.querySelector('.bz-kb-sheet')!.querySelector('[data-lit-src-url]')).toBeNull();
  });

  it('录入入口：名词面板 / 影像直达录入界面（处理面板垫底可见，2026-09-24 拍板）', async () => {
    ui.showMain();
    await vi.waitFor(() => expect(document.querySelector('[data-kb-act=term-entry]')).toBeTruthy());
    (document.querySelector('[data-kb-act=term-entry]') as HTMLElement).click();
    await vi.waitFor(() => expect(document.getElementById('knowledge-term-popup')!.style.display).toBe('flex'));
    ui.hideTermEntry();
    (document.querySelector('[data-kb-act=video-entry]') as HTMLElement).click();
    await vi.waitFor(() => expect(document.getElementById('knowledge-add-popup')!.style.display).toBe('flex'));
    // 处理面板直接垫在录入弹窗下面（不出右上角出口图标）
    expect(document.getElementById('knowledge-video-popup')!.style.display).toBe('flex');
    expect(document.getElementById('knowledge-add-popup')!.querySelector('#lit-add-tasks')).toBeNull();
  });

  // ==================== 视频录入 ====================

  it('影像处理面板：词典头（题字「影 像」）+ 新增/批量/历史 图标钮（✕ 退役 issue 271；emoji 退役 issue 310）；单钮态机（空队列禁用；运行换停止图标）；行内时间线（STEP_DONE_MAP + 百分比仅下载）', async () => {
    ui.showVideoTasks();
    await vi.waitFor(() => expect(document.getElementById('knowledge-video-popup')!.style.display).toBe('flex'));
    const popup = document.getElementById('knowledge-video-popup')!;
    expect(popup.querySelector('.bz-kb-title')!.textContent!.replace(/\s/g, '')).toBe('影像');
    expect(popup.querySelector('.bz-kb-head')).toBeTruthy(); // 与主窗同一套词典头（issue 310）
    expect(popup.querySelector('#lit-btn-video-add')).toBeTruthy();
    expect(popup.querySelector('#lit-btn-video-run')).toBeTruthy();
    expect(popup.querySelector('#lit-btn-video-history')).toBeTruthy();
    expect(popup.querySelector('#lit-btn-video-close')).toBeNull(); // issue 271：✕ 退役
    // 头部左右分工（2026-09-14 复核）：左列状态计数、右列图标组（两者原先相反）
    const head = popup.querySelector('.bz-kb-head')!;
    expect(head.children[0].id).toBe('lit-video-counts');
    expect(head.children[head.children.length - 1].className).toBe('bz-lit-head-btns');
    expect((document.getElementById('lit-btn-video-back') as HTMLElement).style.display).toBe('none'); // 处理视图无返回钮
    // 图标化（issue 310）：三个钮里是 lucide 图标 span（mock 记 data-icon），正文不再有 emoji 字形
    expect(popup.querySelector('#lit-btn-video-add .bz-ic')!.getAttribute('data-icon')).toBe('plus');
    expect(popup.querySelector('#lit-btn-video-history .bz-ic')!.getAttribute('data-icon')).toBe('history');
    expect(popup.querySelector('#lit-btn-video-run .bz-ic')!.getAttribute('data-icon')).toBe('play');
    expect(/[➕▶⏹🕘⌛⏳📄⏱]/.test(popup.textContent || '')).toBe(false);
    await vi.waitFor(() => expect((popup.querySelector('#lit-btn-video-run') as HTMLButtonElement).disabled).toBe(true));
    const t = await KnowledgeData.addTask({ url: 'https://www.bilibili.com/video/BV1abc', start: '00:00:10', end: '00:00:30' });
    await KnowledgeData.updateTask(t.id, { status: 'processing' });
    (ui as any).runState.set(t.id, { steps: ['解析视频信息', '下载视频', 'AI 生成文献笔记中', '笔记落盘中'], phase: 'download', pct: 42, startAt: Date.now() });
    await ui.refreshVideoPanel();
    expect(popup.querySelector('#lit-video-counts')!.textContent).toBe('1 处理中'); // 左列状态计数（2026-09-14 复核换到左侧）
    (ui as any).updateRowProgress(t.id);
    const card = popup.querySelector('.bz-kb-taskcard')!;
    expect(card.querySelector('.bz-kb-status')!.textContent).toBe('处理中');
    expect(card.querySelector('.bz-kb-step-done')!.textContent).toBe('✓ 已解析视频信息');
    expect(card.querySelector('.bz-kb-step-cur')!.textContent).toBe('笔记落盘中');
    expect(card.textContent).toContain('✓ 已生成文献笔记');
    expect(card.querySelector('.bz-kb-step-pct')!.textContent).toBe('42%');
    expect(card.querySelector('.bz-kb-progress-track')!.innerHTML).toContain('width:42%');
    expect(card.querySelector('.bz-kb-elapsed .bz-ic')!.getAttribute('data-icon')).toBe('timer');
    (BatchRunner as any).running = true;
    await ui.refreshVideoPanel();
    const run = popup.querySelector('#lit-btn-video-run') as HTMLButtonElement;
    expect(popup.querySelector('#lit-btn-video-run .bz-ic')!.getAttribute('data-icon')).toBe('square'); // 运行中 = 停止图标
    expect(run.disabled).toBe(false);
    (BatchRunner as any).running = false;
    await ui.refreshVideoPanel();
    expect(popup.querySelector('#lit-btn-video-run .bz-ic')!.getAttribute('data-icon')).toBe('play');
  });

  it('影像录入界面（ADR-0133 + issue 310）：未解析只出链接行 → 解析后展开下半表单 → 整片保存入库（净化 URL）', async () => {
    const reqMock = requestUrl as ReturnType<typeof vi.fn>;
    reqMock.mockImplementation(async (opts: any) => {
      const url = String(opts?.url ?? '');
      if (url.includes('web-interface/view')) {
        return httpResp(200, JSON.stringify({ code: 0, data: {
          title: '解析出的标题', owner: { mid: 1, name: '解析UP' }, duration: 300,
          pages: [
            { cid: 11, page: 1, part: '第一集', duration: 120 },
            { cid: 12, page: 2, part: '第二集', duration: 180 },
          ],
        } }));
      }
      return httpResp(404, '');
    });
    ui.showVideoEntry(); // 影像入口直达录入界面（issue 310）
    await vi.waitFor(() => expect(document.getElementById('knowledge-add-popup')!.style.display).toBe('flex'));
    const popup = document.getElementById('knowledge-add-popup')!;
    expect(popup.querySelector('.bz-lit-sheet-title')!.textContent!.replace(/\s/g, '')).toBe('影像');
    expect(popup.querySelector('.bz-lit-term-row .bz-lit-term-meta-k')!.textContent).toBe('链接');
    // 未解析：下半表单（信息 / 分P / 剪辑 / 清晰度 / 保存）整体收起
    const more = document.getElementById('lit-add-more')!;
    expect(more.style.display).toBe('none');
    expect(more.querySelector('#lit-add-save')).toBeTruthy(); // 保存钮在下半表单内 → 未解析不可达
    const urlInput = document.getElementById('lit-add-url') as HTMLInputElement;
    urlInput.value = 'https://www.bilibili.com/video/BV1testaaaaa/?spm_id_from=333.0';
    expect(more.style.display).toBe('none');
    (document.getElementById('lit-add-resolve') as HTMLElement).click();
    await vi.waitFor(() => expect(document.getElementById('lit-add-ititle')!.textContent).toBe('解析出的标题'));
    expect(more.style.display).not.toBe('none'); // 解析跑完 → 展开
    expect(urlInput.value).toBe('https://www.bilibili.com/video/BV1testaaaaa/'); // 解析时净化写回
    expect(document.getElementById('lit-add-iuploader')!.textContent).toBe('解析UP');
    // 多 P → 下拉可见（P{n} · part · 时长），默认 P1
    const pageSel = document.getElementById('lit-add-page') as HTMLSelectElement;
    expect(document.getElementById('lit-add-page-row')!.style.display).not.toBe('none');
    expect(pageSel.options.length).toBe(2);
    expect(pageSel.options[0].textContent).toBe('P1 · 第一集 · 2:00');
    // 范围默认全选（P1 量程 120s）
    expect((document.getElementById('lit-add-start') as HTMLInputElement).value).toBe('0:00');
    expect((document.getElementById('lit-add-end') as HTMLInputElement).value).toBe('2:00');
    // 保存（整片）→ 关弹窗并落到处理队列
    (document.getElementById('lit-add-save') as HTMLElement).click();
    await vi.waitFor(() => expect(document.getElementById('knowledge-video-popup')!.style.display).toBe('flex'));
    await vi.waitFor(() => expect(document.querySelectorAll('#knowledge-video-list .bz-kb-taskcard').length).toBe(1));
    expect(document.getElementById('knowledge-add-popup')!.style.display).toBe('none');
    const tasks = await KnowledgeData.loadTasks();
    expect(tasks).toHaveLength(1);
    expect(tasks[0].url).toBe('https://www.bilibili.com/video/BV1testaaaaa/');
    expect(tasks[0].start).toBeNull();
    expect(tasks[0].end).toBeNull();
    expect(tasks[0].title).toBe('解析出的标题');
    expect(tasks[0].uploader).toBe('解析UP');
    expect(tasks[0].duration).toBe(120);
    expect(tasks[0].page).toBeNull();
    expect(document.querySelector('#knowledge-video-list .bz-kb-taskcard')!.textContent).toContain('整片');
  });

  it('本机导入（ADR-0296）：选文件 → 链接行让位 / UP主与分P隐藏 → 保存落本地任务（url 空、音声按扩展名）', async () => {
    picker.pickSystemFiles.mockResolvedValueOnce(['D:/音频/播客 第 3 期.m4a']);
    ui.showVideoEntry();
    await vi.waitFor(() => expect(document.getElementById('knowledge-add-popup')!.style.display).toBe('flex'));
    // 未导入前：链接行在、本机行不在
    expect((document.getElementById('lit-add-localrow') as HTMLElement).style.display).toBe('none');
    (document.getElementById('lit-add-local') as HTMLElement).click();
    await vi.waitFor(() => expect(document.getElementById('lit-add-localrow')!.style.display).not.toBe('none'));
    // 链接行整行让位，文件名 + 类型章 + 标题取文件名
    expect((document.getElementById('lit-add-urlrow') as HTMLElement).style.display).toBe('none');
    expect(document.getElementById('lit-add-localname')!.textContent).toBe('播客 第 3 期.m4a');
    expect(document.getElementById('lit-add-localkind')!.textContent).toBe('音声');
    expect(document.getElementById('lit-add-ititle')!.textContent).toBe('播客 第 3 期');
    // 本机没有的项藏起来：UP 主 / 分P / 清晰度
    expect((document.getElementById('lit-add-uploader-row') as HTMLElement).style.display).toBe('none');
    expect((document.getElementById('lit-add-page-row') as HTMLElement).style.display).toBe('none');
    expect((document.getElementById('lit-add-pagenum-row') as HTMLElement).style.display).toBe('none');
    expect((document.getElementById('lit-add-quality-row') as HTMLElement).style.display).toBe('none');
    expect(document.getElementById('lit-add-more')!.style.display).not.toBe('none'); // 选中即展开
    // 剪辑手填（时长未知：两端都填才算切片）
    const sEl = document.getElementById('lit-add-start') as HTMLInputElement;
    const eEl = document.getElementById('lit-add-end') as HTMLInputElement;
    sEl.value = '1:00';
    eEl.value = '2:00';
    sEl.dispatchEvent(new Event('change'));
    eEl.dispatchEvent(new Event('change'));
    (document.getElementById('lit-add-save') as HTMLElement).click();
    await vi.waitFor(async () => {
      expect(await KnowledgeData.loadTasks()).toHaveLength(1);
    });
    const t = (await KnowledgeData.loadTasks())[0];
    expect(t.sourceKind).toBe('local');
    expect(t.url).toBe('');
    expect(t.localPath).toBe('D:/音频/播客 第 3 期.m4a');
    expect(t.mediaKind).toBe('audio');
    expect(t.title).toBe('播客 第 3 期');
    expect(t.uploader).toBeNull();
    expect(t.start).toBe('1:00');
    expect(t.end).toBe('2:00');
    expect(t.page).toBeNull();
    expect(t.quality).toBeNull();
    // 任务卡：文件名 + 「本机 · 音声」，不是可点链接
    const card = document.querySelector('#knowledge-video-list .bz-kb-taskcard')!;
    expect(card.textContent).toContain('播客 第 3 期');
    expect(card.textContent).toContain('本机 · 音声');
    expect(card.querySelector('.bz-kb-tlink')).toBeNull();
  });

  it('本机导入：不认识的文件类型 → 拒绝并提示，不进入本机态', async () => {
    picker.pickSystemFiles.mockResolvedValueOnce(['D:/文档/笔记.md']);
    ui.showVideoEntry();
    await vi.waitFor(() => expect(document.getElementById('knowledge-add-popup')!.style.display).toBe('flex'));
    clearNotices();
    (document.getElementById('lit-add-local') as HTMLElement).click();
    await vi.waitFor(() => expect(getNoticeMessages().join('\n')).toContain('不认识的文件类型'));
    expect((document.getElementById('lit-add-localrow') as HTMLElement).style.display).toBe('none');
    expect((document.getElementById('lit-add-urlrow') as HTMLElement).style.display).not.toBe('none');
    (document.getElementById('knowledge-add-mask') as HTMLElement).click(); // 收窗，避免脏态流到后续用例
  });

  it('录入打开时影像处理面板垫底（2026-09-24 拍板）：不出口图标、不触发自动重抓，保存进队列路径不变', async () => {
    const reqMock = requestUrl as ReturnType<typeof vi.fn>;
    reqMock.mockImplementation(async (opts: any) => {
      const url = String(opts?.url ?? '');
      if (url.includes('web-interface/view')) return httpResp(200, JSON.stringify({ code: 0, data: { title: 'T', owner: { name: 'U' }, duration: 60, pages: [{ cid: 1, page: 1, part: '', duration: 60 }] } }));
      return httpResp(404, '');
    });
    try {
      ui.showVideoEntry();
      await vi.waitFor(() => expect(document.getElementById('knowledge-add-popup')!.style.display).toBe('flex'));
      // 垫底：处理面板同步在下面，且只是展示（零请求 = 不带 backfill 自动重抓）
      expect(document.getElementById('knowledge-video-popup')!.style.display).toBe('flex');
      // z 序：录入弹窗与遮罩都要压过垫底面板（topify 后开者在上）
      const addZ = Number((document.getElementById('knowledge-add-popup') as HTMLElement).style.zIndex || 0);
      const videoZ = Number((document.getElementById('knowledge-video-popup') as HTMLElement).style.zIndex || 0);
      expect(addZ).toBeGreaterThan(videoZ);
      expect(document.getElementById('knowledge-add-popup')!.querySelector('#lit-add-tasks')).toBeNull();
      // 保存 → 落队列（面板已在场，路径不变）
      (document.getElementById('lit-add-url') as HTMLInputElement).value = 'https://www.bilibili.com/video/BV1underlay';
      (document.getElementById('lit-add-resolve') as HTMLElement).click();
      await vi.waitFor(() => expect(document.getElementById('lit-add-more')!.style.display).not.toBe('none'));
      (document.getElementById('lit-add-save') as HTMLElement).click();
      await vi.waitFor(async () => {
        const tasks = await KnowledgeData.loadTasks();
        expect(tasks).toHaveLength(1);
      });
    } finally {
      reqMock.mockImplementation(async () => httpResp(200, ''));
    }
  });

  it('b23.tv 短链（ADR-0134）：落地页 state 补全信息、输入框写回规范链接、切 P 查档、落库规范 URL', async () => {
    settings.bilibiliCookie = 'SESSDATA=x';
    const reqMock = requestUrl as ReturnType<typeof vi.fn>;
    // 落地页罐头：og:url + __INITIAL_STATE__（桌面 videoData 形态，字段同 view API data）
    const landing = LANDING_HTML;
    reqMock.mockImplementation(async (opts: any) => {
      const url = String(opts?.url ?? '');
      if (url.startsWith('https://b23.tv/')) return httpResp(200, landing);
      if (url.includes('web-interface/view')) return httpResp(200, JSON.stringify({ code: -412, message: '风控', data: null })); // API 不可用 → 落地页 state 顶上
      if (url.includes('web-interface/nav')) return httpResp(200, JSON.stringify({ code: 0, data: { isLogin: true } }));
      if (url.includes('player/playurl')) return httpResp(200, JSON.stringify({ code: 0, data: { dash: { video: [{ height: 720 }, { height: 360 }] } } }));
      return httpResp(404, '');
    });
    ui.showVideoEntry();
    (document.getElementById('lit-btn-video-add') as HTMLElement).click();
    const urlInput = document.getElementById('lit-add-url') as HTMLInputElement;
    urlInput.value = 'https://b23.tv/AtDgBVH';
    (document.getElementById('lit-add-resolve') as HTMLElement).click();
    // 短链 → 标题/UP主/分P/时长全给（不靠 view API）
    await vi.waitFor(() => expect(document.getElementById('lit-add-ititle')!.textContent).toBe('失语者的声音'));
    expect(document.getElementById('lit-add-iuploader')!.textContent).toBe('央视频');
    expect(urlInput.value).toBe('https://www.bilibili.com/video/BV1shortlink/'); // 写回规范链接
    const pageSel = document.getElementById('lit-add-page') as HTMLSelectElement;
    expect([...pageSel.options].map((o) => o.textContent)).toEqual(['P1 · 上集 · 2:00', 'P2 · 下集 · 3:00']);
    // 档位：bvid 由 meta 补出 → nav 门禁后查到实测档位
    const qSel = document.getElementById('lit-add-quality') as HTMLSelectElement;
    await vi.waitFor(() => expect([...qSel.options].map((o) => o.value)).toEqual(['highest', '720', '360']));
    // 切 P2：链接里没有 BV 字样，仍靠 meta.bvid 查（cid=12）
    pageSel.value = '2';
    pageSel.dispatchEvent(new Event('change', { bubbles: true }));
    expect((document.getElementById('lit-add-end') as HTMLInputElement).value).toBe('3:00');
    await vi.waitFor(() => {
      const last = reqMock.mock.calls[reqMock.mock.calls.length - 1][0] as any;
      expect(String(last.url)).toContain('playurl?bvid=BV1shortlink&cid=12');
    });
    // 保存 → 落库规范链接（下载器只认链接里的 BV 号）
    (document.getElementById('lit-add-save') as HTMLElement).click();
    await vi.waitFor(async () => expect((await KnowledgeData.loadTasks()).length).toBe(1));
    const tasks = await KnowledgeData.loadTasks();
    expect(tasks[0].url).toBe('https://www.bilibili.com/video/BV1shortlink/');
    expect(tasks[0].title).toBe('失语者的声音');
    expect(tasks[0].uploader).toBe('央视频');
    expect(tasks[0].page).toBe(2);
  });

  it('短链 bvid 兜底隔离（ADR-0134）：URL 里没有 BV 字样时，切 P 靠 meta.bvid 查档', async () => {
    settings.bilibiliCookie = 'SESSDATA=x';
    const reqMock = requestUrl as ReturnType<typeof vi.fn>;
    reqMock.mockImplementation(async (opts: any) => {
      const url = String(opts?.url ?? '');
      if (url.startsWith('https://b23.tv/')) return httpResp(200, LANDING_HTML);
      if (url.includes('web-interface/view')) return httpResp(200, JSON.stringify({ code: -412, message: '风控', data: null }));
      if (url.includes('web-interface/nav')) return httpResp(200, JSON.stringify({ code: 0, data: { isLogin: true } }));
      if (url.includes('player/playurl')) return httpResp(200, JSON.stringify({ code: 0, data: { dash: { video: [{ height: 720 }] } } }));
      return httpResp(404, '');
    });
    ui.showVideoEntry();
    (document.getElementById('lit-btn-video-add') as HTMLElement).click();
    const urlInput = document.getElementById('lit-add-url') as HTMLInputElement;
    urlInput.value = 'https://b23.tv/AtDgBVH';
    (document.getElementById('lit-add-resolve') as HTMLElement).click();
    await vi.waitFor(() => expect(document.getElementById('lit-add-ititle')!.textContent).toBe('失语者的声音'));
    // 换回短链形态（不派发 input：addMeta 保留，模拟「写回未落 / 存量短链任务」）
    urlInput.value = 'https://b23.tv/AtDgBVH';
    expect(parseBvid(urlInput.value)).toBeNull();
    reqMock.mockClear();
    const pageSel = document.getElementById('lit-add-page') as HTMLSelectElement;
    pageSel.value = '2';
    pageSel.dispatchEvent(new Event('change', { bubbles: true }));
    await vi.waitFor(() => expect(reqMock.mock.calls.some((c) => String(c[0]?.url).includes('playurl'))).toBe(true));
    const playurl = reqMock.mock.calls.map((c) => String(c[0]?.url)).find((u) => u.includes('playurl'))!;
    expect(playurl).toContain('bvid=BV1shortlink&cid=12'); // bvid 来自 meta.bvid，不是 URL
  });

  it('在途解析遇用户改输入（ADR-0134 写回保护）：迟到响应不改写输入框、不渲染信息区', async () => {
    const reqMock = requestUrl as ReturnType<typeof vi.fn>;
    let release: (() => void) | null = null;
    reqMock.mockImplementation(async (opts: any) => {
      const url = String(opts?.url ?? '');
      if (url.startsWith('https://b23.tv/')) {
        await new Promise<void>((r) => { release = r; });
        return httpResp(200, LANDING_HTML);
      }
      return httpResp(404, '');
    });
    ui.showVideoEntry(); // issue 310：入口直达录入界面（不再点 ➕ 叠开）
    await vi.waitFor(() => expect(document.getElementById('knowledge-add-popup')!.style.display).toBe('flex'));
    const urlInput = document.getElementById('lit-add-url') as HTMLInputElement;
    urlInput.value = 'https://b23.tv/AtDgBVH';
    (document.getElementById('lit-add-resolve') as HTMLElement).click();
    await vi.waitFor(() => expect(release).not.toBeNull());
    urlInput.value = 'https://b23.tv/OtherLink1';
    urlInput.dispatchEvent(new Event('input', { bubbles: true }));
    release!();
    await new Promise((r) => setTimeout(r, 60));
    expect(urlInput.value).toBe('https://b23.tv/OtherLink1'); // 迟到响应不写回
    // issue 310 重构：只读信息区挪进「解析后才展开」的 #lit-add-more 容器 ——
    // 迟到响应既不能渲染信息，也不能把下半表单展开
    expect(document.getElementById('lit-add-more')!.style.display).toBe('none');
    expect(document.getElementById('lit-add-ititle')!.textContent).not.toBe('失语者的声音');
  });

  it('切 P 档位查询带序列号判据（ADR-0134 收口）：查询期间改输入 → 迟到档位不渲染', async () => {
    settings.bilibiliCookie = 'SESSDATA=x';
    const reqMock = requestUrl as ReturnType<typeof vi.fn>;
    let playCalls = 0;
    let releasePlay: (() => void) | null = null;
    reqMock.mockImplementation(async (opts: any) => {
      const url = String(opts?.url ?? '');
      if (url.includes('web-interface/view')) return httpResp(200, JSON.stringify({ code: 0, data: {
        title: 'T', owner: { name: 'U' }, duration: 300,
        pages: [{ cid: 11, page: 1, part: 'A', duration: 120 }, { cid: 12, page: 2, part: 'B', duration: 180 }],
      } }));
      if (url.includes('web-interface/nav')) return httpResp(200, JSON.stringify({ code: 0, data: { isLogin: true } }));
      if (url.includes('player/playurl')) {
        playCalls += 1;
        if (playCalls === 3) await new Promise<void>((r) => { releasePlay = r; }); // 第三次（切回 P1）挂起
        const heights = playCalls === 1 ? [{ height: 1080 }] : [{ height: 480 }];
        return httpResp(200, JSON.stringify({ code: 0, data: { dash: { video: heights } } }));
      }
      return httpResp(404, '');
    });
    ui.showVideoEntry();
    (document.getElementById('lit-btn-video-add') as HTMLElement).click();
    const urlInput = document.getElementById('lit-add-url') as HTMLInputElement;
    urlInput.value = 'https://www.bilibili.com/video/BV1switchpaa';
    (document.getElementById('lit-add-resolve') as HTMLElement).click();
    const sel = document.getElementById('lit-add-quality') as HTMLSelectElement;
    await vi.waitFor(() => expect([...sel.options].map((o) => o.value)).toEqual(['highest', '1080']));
    const pageSel = document.getElementById('lit-add-page') as HTMLSelectElement;
    pageSel.value = '2';
    pageSel.dispatchEvent(new Event('change', { bubbles: true }));
    await vi.waitFor(() => expect([...sel.options].map((o) => o.value)).toEqual(['highest', '480']));
    // 切回 P1（查询挂起中）→ 改输入：addPage 被重置为 1，单靠 addPage 判据拦不住这次迟到响应
    pageSel.value = '1';
    pageSel.dispatchEvent(new Event('change', { bubbles: true }));
    await vi.waitFor(() => expect(releasePlay).not.toBeNull());
    urlInput.value = 'https://www.bilibili.com/video/BV1otherlink';
    urlInput.dispatchEvent(new Event('input', { bubbles: true }));
    releasePlay!();
    await new Promise((r) => setTimeout(r, 60));
    expect([...sel.options].map((o) => o.value)).toEqual(['highest', '1080', '720']); // 迟到档位（480）被丢弃，回落固定列表
  });

  it('自动重抓收口（ADR-0134）：非 B 站任务与已成功的任务不纳入（不改 URL、零请求）', async () => {
    await KnowledgeData.addTask({ url: 'https://www.youtube.com/watch?v=abc', title: 'YouTube 任务' });
    await KnowledgeData.addTask({ url: 'https://b23.tv/DoneTask1', title: '已完成短链任务' });
    const seeded = await KnowledgeData.loadTasks();
    await KnowledgeData.updateTask(seeded[1].id, { status: 'success' });
    const reqMock = requestUrl as ReturnType<typeof vi.fn>;
    reqMock.mockImplementation(async () => httpResp(404, ''));
    reqMock.mockClear(); // 只数本用例的请求（前序用例的调用史会留着）
    ui.showVideoEntry();
    await new Promise((r) => setTimeout(r, 500));
    expect(reqMock.mock.calls.map((c) => String(c[0]?.url))).toEqual([]);
    const after = await KnowledgeData.loadTasks();
    expect(after[0].url).toBe('https://www.youtube.com/watch?v=abc');
    expect(after[1].url).toBe('https://b23.tv/DoneTask1');
  });

  it('范围选择（ADR-0133）：时间框提交钳制 + ↑/↓ 微调 + 剪辑范围落库与整片重置', async () => {
    const reqMock = requestUrl as ReturnType<typeof vi.fn>;
    reqMock.mockImplementation(async (opts: any) => {
      const url = String(opts?.url ?? '');
      if (url.includes('web-interface/view')) {
        return httpResp(200, JSON.stringify({ code: 0, data: {
          title: '单P视频', owner: { mid: 1, name: 'UP' }, duration: 300,
          pages: [{ cid: 9, page: 1, part: '', duration: 300 }],
        } }));
      }
      return httpResp(404, '');
    });
    ui.showVideoEntry();
    await vi.waitFor(() => expect(document.getElementById('knowledge-add-popup')!.style.display).toBe('flex'));
    const urlInput = document.getElementById('lit-add-url') as HTMLInputElement;
    urlInput.value = 'https://www.bilibili.com/video/BV1rangeaaaa';
    (document.getElementById('lit-add-resolve') as HTMLElement).click();
    await vi.waitFor(() => expect(document.getElementById('lit-add-ititle')!.textContent).toBe('单P视频'));
    // 单 P：分P 字段隐藏（下拉与数字框都不可见）
    expect(document.getElementById('lit-add-page-row')!.style.display).toBe('none');
    expect(document.getElementById('lit-add-pagenum-row')!.style.display).toBe('none');
    const startInput = document.getElementById('lit-add-start') as HTMLInputElement;
    const endInput = document.getElementById('lit-add-end') as HTMLInputElement;
    // 时间框提交：宽松输入归一 + 钳制
    startInput.value = '1:00';
    startInput.dispatchEvent(new Event('change', { bubbles: true }));
    expect(startInput.value).toBe('1:00');
    // ↑ 键 ±1 秒
    startInput.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }));
    expect(startInput.value).toBe('1:01');
    startInput.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', shiftKey: true, bubbles: true }));
    expect(startInput.value).toBe('0:51');
    // 非法输入 → 回填旧值（不改变状态）
    startInput.value = '乱码';
    startInput.dispatchEvent(new Event('change', { bubbles: true }));
    expect(startInput.value).toBe('0:51');
    // 剪辑范围保存（非全选）→ start/end 落库
    (document.getElementById('lit-add-save') as HTMLElement).click();
    await vi.waitFor(() => expect(document.querySelectorAll('.bz-kb-taskcard').length).toBe(1));
    let tasks = await KnowledgeData.loadTasks();
    expect(tasks[0].start).toBe('0:51');
    expect(tasks[0].end).toBe('5:00');
    // 编辑态回显 + 「整片」重置 → 保存落 null
    ui.showAddDialog(tasks[0]);
    await vi.waitFor(() => expect(document.getElementById('knowledge-add-popup')!.style.display).toBe('flex'));
    expect((document.getElementById('lit-add-start') as HTMLInputElement).value).toBe('0:51');
    (document.getElementById('lit-add-whole') as HTMLElement).click();
    expect((document.getElementById('lit-add-start') as HTMLInputElement).value).toBe('0:00');
    expect((document.getElementById('lit-add-end') as HTMLInputElement).value).toBe('5:00');
    (document.getElementById('lit-add-save') as HTMLElement).click();
    await vi.waitFor(async () => {
      tasks = await KnowledgeData.loadTasks();
      expect(tasks[0].start).toBeNull();
    });
    expect(tasks[0].end).toBeNull();
  });

  it('从零截段（0 秒开始是合法值）：0:00 ~ 0:53 保存不再误报「成对填写」，start 落库 0:00', async () => {
    const reqMock = requestUrl as ReturnType<typeof vi.fn>;
    reqMock.mockImplementation(async (opts: any) => {
      const url = String(opts?.url ?? '');
      if (url.includes('web-interface/view')) {
        return httpResp(200, JSON.stringify({ code: 0, data: {
          title: '长视频', owner: { mid: 1, name: 'UP' }, duration: 601,
          pages: [{ cid: 9, page: 1, part: '', duration: 601 }],
        } }));
      }
      return httpResp(404, '');
    });
    ui.showVideoEntry();
    await vi.waitFor(() => expect(document.getElementById('knowledge-add-popup')!.style.display).toBe('flex'));
    const urlInput = document.getElementById('lit-add-url') as HTMLInputElement;
    urlInput.value = 'https://www.bilibili.com/video/BV1zerostart';
    (document.getElementById('lit-add-resolve') as HTMLElement).click();
    await vi.waitFor(() => expect(document.getElementById('lit-add-ititle')!.textContent).toBe('长视频'));
    // 全选默认 start=0:00；把结束改小 = 从零截段（非整片）
    const endInput = document.getElementById('lit-add-end') as HTMLInputElement;
    endInput.value = '0:53';
    endInput.dispatchEvent(new Event('change', { bubbles: true }));
    expect((document.getElementById('lit-add-start') as HTMLInputElement).value).toBe('0:00');
    (document.getElementById('lit-add-save') as HTMLElement).click();
    await vi.waitFor(() => expect(document.querySelectorAll('.bz-kb-taskcard').length).toBe(1));
    const tasks = await KnowledgeData.loadTasks();
    expect(tasks[0].start).toBe('0:00');
    expect(tasks[0].end).toBe('0:53');
    expect(getNoticeMessages().join('\n')).not.toContain('成对填写');
  });

  it('无时长手填从零截段：失败态 start 输 0:00 不被清空、成对落库；编辑回填显式落框', async () => {
    const reqMock = requestUrl as ReturnType<typeof vi.fn>;
    reqMock.mockImplementation(async () => httpResp(500, ''));
    ui.showVideoEntry();
    await vi.waitFor(() => expect(document.getElementById('knowledge-add-popup')!.style.display).toBe('flex'));
    (document.getElementById('lit-add-url') as HTMLInputElement).value = 'https://www.bilibili.com/video/BV1handfill0';
    (document.getElementById('lit-add-resolve') as HTMLElement).click();
    await vi.waitFor(() => expect(document.getElementById('lit-add-rstate')!.textContent).toContain('解析失败'));
    const startInput = document.getElementById('lit-add-start') as HTMLInputElement;
    startInput.value = '0:00';
    startInput.dispatchEvent(new Event('change', { bubbles: true }));
    expect(startInput.value).toBe('0:00'); // 手填 0:00 不被 paint 写空（数值 0 分不清「没填」→ 不碰框）
    const endInput = document.getElementById('lit-add-end') as HTMLInputElement;
    endInput.value = '1:30';
    endInput.dispatchEvent(new Event('change', { bubbles: true }));
    (document.getElementById('lit-add-save') as HTMLElement).click();
    await vi.waitFor(() => expect(document.querySelectorAll('.bz-kb-taskcard').length).toBe(1));
    const tasks = await KnowledgeData.loadTasks();
    expect(tasks[0].start).toBe('0:00');
    expect(tasks[0].end).toBe('1:30');
    expect(getNoticeMessages().join('\n')).not.toContain('成对填写');
    // 编辑回填：无时长任务带 start=0:00 打开时框里要看得见（paint 不碰框 → 补刀显式落框）。
    // 先清掉上一步手填残留（hideAddDialog 不清框），否则断言近似恒真、测不到补刀
    (document.getElementById('lit-add-start') as HTMLInputElement).value = '';
    (document.getElementById('lit-add-end') as HTMLInputElement).value = '';
    ui.showAddDialog(tasks[0]);
    await vi.waitFor(() => expect(document.getElementById('knowledge-add-popup')!.style.display).toBe('flex'));
    expect((document.getElementById('lit-add-start') as HTMLInputElement).value).toBe('0:00');
  });

  it('解析式录入（ADR-0133）：净化写回 + 只读信息区；改动输入作废旧信息；失败进失败态可手填', async () => {
    const reqMock = requestUrl as ReturnType<typeof vi.fn>;
    let failMode = false;
    reqMock.mockImplementation(async (opts: any) => {
      const url = String(opts?.url ?? '');
      if (failMode) return httpResp(500, '');
      if (url.includes('web-interface/view')) {
        return httpResp(200, JSON.stringify({ code: 0, data: {
          title: '解析出的标题', owner: { mid: 1, name: '解析UP' }, duration: 300,
          pages: [{ cid: 9, page: 1, part: '', duration: 300 }],
        } }));
      }
      return httpResp(404, '');
    });
    try {
      ui.showVideoEntry();
      await vi.waitFor(() => expect(document.getElementById('knowledge-add-popup')!.style.display).toBe('flex'));
      const urlInput = document.getElementById('lit-add-url') as HTMLInputElement;
      urlInput.value = 'https://www.bilibili.com/video/BV1awbg6XELn/?spm_id_from=333.0&vd_source=abc';
      (document.getElementById('lit-add-resolve') as HTMLElement).click();
      await vi.waitFor(() => expect(document.getElementById('lit-add-ititle')!.textContent).toBe('解析出的标题'));
      expect(urlInput.value).toBe('https://www.bilibili.com/video/BV1awbg6XELn/'); // 追踪参数已剥
      expect(document.getElementById('lit-add-iuploader')!.textContent).toBe('解析UP');
      // 改动输入 → 作废已解析信息（需重新解析）：下半表单整体收起（issue 310）
      urlInput.value = 'https://www.bilibili.com/video/BV1otheraaaa';
      urlInput.dispatchEvent(new Event('input', { bubbles: true }));
      expect(document.getElementById('lit-add-more')!.style.display).toBe('none');
      expect(document.getElementById('lit-add-rstate')!.style.display).toBe('none');
      // 解析失败 → 失败态（原因 + 可手填分P 数字框）
      failMode = true;
      (document.getElementById('lit-add-resolve') as HTMLElement).click();
      await vi.waitFor(() => expect(document.getElementById('lit-add-rstate')!.textContent).toContain('解析失败'));
      expect(document.getElementById('lit-add-pagenum-row')!.style.display).not.toBe('none');
      expect(document.getElementById('lit-add-page-row')!.style.display).toBe('none');
      // 失败态可保存（标题/UP 留空，卡片回落显示链接）
      (document.getElementById('lit-add-save') as HTMLElement).click();
      await vi.waitFor(() => expect(document.querySelectorAll('.bz-kb-taskcard').length).toBe(1));
      const tasks = await KnowledgeData.loadTasks();
      expect(tasks).toHaveLength(1);
      expect(tasks[0].title).toBeNull();
      expect(tasks[0].url).toBe('https://www.bilibili.com/video/BV1otheraaaa');
    } finally {
      reqMock.mockImplementation(async () => httpResp(200, ''));
    }
  });

  it('解析序列号（ADR-0133）：过期响应不回填/不渲染，新解析照常；关弹窗后迟到响应丢弃', async () => {
    const reqMock = requestUrl as ReturnType<typeof vi.fn>;
    const pending: Array<(v: any) => void> = [];
    reqMock.mockImplementation((opts: any) => {
      const url = String(opts?.url ?? '');
      if (url.includes('web-interface/view')) return new Promise<any>((res) => { pending.push(res); });
      return Promise.resolve(httpResp(404, ''));
    });
    try {
      ui.showVideoEntry();
      await vi.waitFor(() => expect(document.getElementById('knowledge-add-popup')!.style.display).toBe('flex'));
      const urlInput = document.getElementById('lit-add-url') as HTMLInputElement;
      urlInput.value = 'https://www.bilibili.com/video/BV1aaaaaaaaa/';
      (document.getElementById('lit-add-resolve') as HTMLElement).click();
      await vi.waitFor(() => expect(pending.length).toBe(1));
      // 改输入（input：在途解析作废、按钮恢复可用）→ 重新解析
      urlInput.value = 'https://www.bilibili.com/video/BV1bbbbbbbbb/';
      urlInput.dispatchEvent(new Event('input', { bubbles: true }));
      (document.getElementById('lit-add-resolve') as HTMLElement).click();
      await vi.waitFor(() => expect(pending.length).toBe(2));
      pending[0](httpResp(200, JSON.stringify({ code: 0, data: { title: '过期标题', owner: { name: '过期UP' }, duration: 10 } })));
      await new Promise((r) => setTimeout(r, 0));
      expect(document.getElementById('lit-add-ititle')!.textContent).not.toBe('过期标题'); // 旧响应被丢弃
      pending[1](httpResp(200, JSON.stringify({ code: 0, data: { title: '新鲜标题', owner: { name: '新鲜UP' }, duration: 10 } })));
      await vi.waitFor(() => expect(document.getElementById('lit-add-ititle')!.textContent).toBe('新鲜标题'));
      // 再起在途解析后关弹窗：序列失效——迟到响应不得写进已隐藏弹层
      urlInput.value = 'https://www.bilibili.com/video/BV1ccccccccc/';
      urlInput.dispatchEvent(new Event('input', { bubbles: true }));
      (document.getElementById('lit-add-resolve') as HTMLElement).click();
      await vi.waitFor(() => expect(pending.length).toBe(3));
      ui.hideAddDialog();
      pending[2](httpResp(200, JSON.stringify({ code: 0, data: { title: '迟到标题', owner: { name: '迟到UP' }, duration: 10 } })));
      await new Promise((r) => setTimeout(r, 0));
      expect(document.getElementById('lit-add-ititle')!.textContent).not.toBe('迟到标题');
    } finally {
      reqMock.mockImplementation(async () => httpResp(200, ''));
    }
  });

  it('未解析不可保存（issue 310 改口径）：保存钮在收起的下半表单内；解析后展开且写净化 URL', async () => {
    const reqMock = requestUrl as ReturnType<typeof vi.fn>;
    reqMock.mockImplementation(async (opts: any) => {
      const url = String(opts?.url ?? '');
      if (url.includes('web-interface/view')) return httpResp(200, JSON.stringify({ code: 0, data: { title: 'T', owner: { name: 'U' }, duration: 100, pages: [{ cid: 1, page: 1, part: '', duration: 100 }] } }));
      return httpResp(404, '');
    });
    try {
      ui.showVideoEntry();
      await vi.waitFor(() => expect(document.getElementById('knowledge-add-popup')!.style.display).toBe('flex'));
      const urlInput = document.getElementById('lit-add-url') as HTMLInputElement;
      urlInput.value = 'https://www.bilibili.com/video/BV1saveaaaaa/?spm_id_from=7&vd_source=x';
      // 未解析：保存钮被收起的容器包住（界面上不可达——可见性由 #lit-add-more 统一控制）
      const more = document.getElementById('lit-add-more')!;
      expect(more.style.display).toBe('none');
      expect(more.contains(document.getElementById('lit-add-save'))).toBe(true);
      expect(more.contains(document.getElementById('lit-add-quality'))).toBe(true);
      // 解析 → 表单展开 + URL 净化写回；落库取净化值
      (document.getElementById('lit-add-resolve') as HTMLElement).click();
      await vi.waitFor(() => expect(document.getElementById('lit-add-more')!.style.display).not.toBe('none'));
      expect(urlInput.value).toBe('https://www.bilibili.com/video/BV1saveaaaaa/');
      (document.getElementById('lit-add-save') as HTMLElement).click();
      await vi.waitFor(async () => {
        const tasks = await KnowledgeData.loadTasks();
        expect(tasks).toHaveLength(1);
      });
      const tasks = await KnowledgeData.loadTasks();
      expect(tasks[0].url).toBe('https://www.bilibili.com/video/BV1saveaaaaa/'); // 落库即净化值
    } finally {
      reqMock.mockImplementation(async () => httpResp(200, ''));
    }
  });

  it('清晰度下拉（ADR-0133）：无实测档位 → 固定三项默认全局档；有实测档位 → 档位列表 + 全局档不可用回落最高可用 + 提示', async () => {
    settings.knowledgeQuality = '1080';
    const reqMock = requestUrl as ReturnType<typeof vi.fn>;
    reqMock.mockImplementation(async (opts: any) => {
      const url = String(opts?.url ?? '');
      if (url.includes('web-interface/view')) return httpResp(200, JSON.stringify({ code: 0, data: { title: 'T', owner: { name: 'U' }, duration: 100, pages: [{ cid: 1, page: 1, part: '', duration: 100 }] } }));
      if (url.includes('web-interface/nav')) return httpResp(200, JSON.stringify({ code: 0, data: { isLogin: true } }));
      if (url.includes('player/playurl')) return httpResp(200, JSON.stringify({ code: 0, data: { dash: { video: [{ height: 720 }, { height: 480 }] } } }));
      return httpResp(404, '');
    });
    ui.showVideoEntry();
    await vi.waitFor(() => expect(document.getElementById('knowledge-add-popup')!.style.display).toBe('flex'));
    const sel = document.getElementById('lit-add-quality') as HTMLSelectElement;
    // 未解析（无实测档位）→ 固定三项 + 默认全局档
    expect([...sel.options].map((o) => o.value)).toEqual(['highest', '1080', '720']);
    expect(sel.value).toBe('1080');
    // 配 cookie + 解析 → 实测档位替换列表；全局 1080 不可用 → 回落最高可用 720 + 提示
    settings.bilibiliCookie = 'SESSDATA=x';
    (document.getElementById('lit-add-url') as HTMLInputElement).value = 'https://www.bilibili.com/video/BV1qualityaa';
    (document.getElementById('lit-add-resolve') as HTMLElement).click();
    await vi.waitFor(() => expect([...sel.options].map((o) => o.value)).toEqual(['highest', '720', '480']));
    expect(sel.value).toBe('720');
    const hint = document.getElementById('lit-add-rhint')!;
    expect(hint.style.display).not.toBe('none');
    expect(hint.textContent).toContain('720P');
  });

  it('打开面板自动重抓（ADR-0133）：缺标题任务补信息落库、不自动处理；已尝试的 id 会话内不重复请求', async () => {
    await KnowledgeData.addTask({ url: 'https://www.bilibili.com/video/BV1backfilla' });
    const reqMock = requestUrl as ReturnType<typeof vi.fn>;
    reqMock.mockImplementation(async (opts: any) => {
      const url = String(opts?.url ?? '');
      if (url.includes('web-interface/view')) return httpResp(200, JSON.stringify({ code: 0, data: { title: '补回的标题', owner: { name: '补回的UP' }, duration: 88, pages: [{ cid: 5, page: 1, part: '', duration: 88 }] } }));
      return httpResp(404, '');
    });
    ui.showVideoTasks(); // 自动重抓挂在「处理」面板打开时（issue 310）
    await vi.waitFor(async () => {
      const tasks = await KnowledgeData.loadTasks();
      expect(tasks[0].title).toBe('补回的标题');
    });
    const tasks = await KnowledgeData.loadTasks();
    expect(tasks[0].uploader).toBe('补回的UP');
    expect(tasks[0].duration).toBe(88);
    expect(tasks[0].status).toBe('pending'); // 不自动处理（ADR-0133 拍板：保存与打开面板均不触发处理）
    // 再次打开面板：已尝试过的 id 不再请求（backfillTried 会话级）
    const calls = reqMock.mock.calls.length;
    ui.hideVideo();
    ui.showVideoTasks();
    await new Promise((r) => setTimeout(r, 400));
    expect(reqMock.mock.calls.length).toBe(calls);
  });

  it('存量短链任务（ADR-0134）：已带标题但 url 里没有 BV → 打开面板自动重抓时修成规范链接', async () => {
    await KnowledgeData.addTask({ url: 'https://b23.tv/AtDgBVH', title: '已有标题' });
    const reqMock = requestUrl as ReturnType<typeof vi.fn>;
    reqMock.mockImplementation(async (opts: any) => {
      const url = String(opts?.url ?? '');
      if (url.startsWith('https://b23.tv/')) return httpResp(200, LANDING_HTML);
      if (url.includes('web-interface/view')) return httpResp(200, JSON.stringify({ code: 0, data: {
        bvid: 'BV1shortlink', title: '落地页标题', owner: { name: '央视频' }, duration: 100,
        pages: [{ cid: 11, page: 1, part: '', duration: 100 }],
      } }));
      return httpResp(404, '');
    });
    ui.showVideoTasks(); // issue 310：缺标题任务的自动重抓挂「处理」面板打开时
    await vi.waitFor(async () => {
      const t = (await KnowledgeData.loadTasks())[0];
      expect(t.url).toBe('https://www.bilibili.com/video/BV1shortlink/');
    });
    const t = (await KnowledgeData.loadTasks())[0];
    expect(t.title).toBe('已有标题'); // 只补缺失：已有标题不被覆盖
    expect(t.uploader).toBe('央视频');
    expect(t.status).toBe('pending'); // 修链接不触发处理
  });

  it('切 P（ADR-0133）：量程随该 P 重置为全选；档位重查过 nav 门禁；未登录清档回落固定列表', async () => {
    settings.bilibiliCookie = 'SESSDATA=x';
    settings.knowledgeQuality = 'highest';
    const reqMock = requestUrl as ReturnType<typeof vi.fn>;
    let loggedIn = true;
    reqMock.mockImplementation(async (opts: any) => {
      const url = String(opts?.url ?? '');
      if (url.includes('web-interface/view')) return httpResp(200, JSON.stringify({ code: 0, data: { title: 'T', owner: { name: 'U' }, duration: 300, pages: [
        { cid: 11, page: 1, part: 'A', duration: 120 },
        { cid: 12, page: 2, part: 'B', duration: 180 },
      ] } }));
      if (url.includes('web-interface/nav')) return httpResp(200, JSON.stringify({ code: 0, data: { isLogin: loggedIn } }));
      if (url.includes('player/playurl')) return httpResp(200, JSON.stringify({ code: 0, data: { dash: { video: [{ height: 1080 }, { height: 480 }] } } }));
      return httpResp(404, '');
    });
    ui.showVideoEntry();
    await vi.waitFor(() => expect(document.getElementById('knowledge-add-popup')!.style.display).toBe('flex'));
    (document.getElementById('lit-add-url') as HTMLInputElement).value = 'https://www.bilibili.com/video/BV1switchpaa';
    (document.getElementById('lit-add-resolve') as HTMLElement).click();
    const sel = document.getElementById('lit-add-quality') as HTMLSelectElement;
    await vi.waitFor(() => expect([...sel.options].map((o) => o.value)).toEqual(['highest', '1080', '480']));
    // 切 P2：量程随该 P 重置为全选（180s = 3:00）
    const pageSel = document.getElementById('lit-add-page') as HTMLSelectElement;
    pageSel.value = '2';
    pageSel.dispatchEvent(new Event('change', { bubbles: true }));
    expect((document.getElementById('lit-add-end') as HTMLInputElement).value).toBe('3:00');
    expect((document.getElementById('lit-add-start') as HTMLInputElement).value).toBe('0:00');
    // 登录态失效后切回 P1：清档回落固定列表（不留 P2 的实测档位当真）
    loggedIn = false;
    pageSel.value = '1';
    pageSel.dispatchEvent(new Event('change', { bubbles: true }));
    await vi.waitFor(() => expect([...sel.options].map((o) => o.value)).toEqual(['highest', '1080', '720']));
  });

  it('编辑态自动重抓（ADR-0133）：打开弹窗即抓取并落库（只补缺失、范围不动）', async () => {
    const t = await KnowledgeData.addTask({ url: 'https://www.bilibili.com/video/BV1editaaaaa' });
    const reqMock = requestUrl as ReturnType<typeof vi.fn>;
    reqMock.mockImplementation(async (opts: any) => {
      const url = String(opts?.url ?? '');
      if (url.includes('web-interface/view')) return httpResp(200, JSON.stringify({ code: 0, data: { title: '编辑补回标题', owner: { name: '编辑补回UP' }, duration: 90, pages: [{ cid: 3, page: 1, part: '', duration: 90 }] } }));
      return httpResp(404, '');
    });
    ui.showAddDialog(t);
    await vi.waitFor(async () => {
      const tasks = await KnowledgeData.loadTasks();
      expect(tasks[0].title).toBe('编辑补回标题');
    });
    const tasks = await KnowledgeData.loadTasks();
    expect(tasks[0].uploader).toBe('编辑补回UP');
    expect(tasks[0].duration).toBe(90);
    expect(tasks[0].start).toBeNull(); // 结果落库不写范围（保留任务原值/用户编辑）
  });

  it('历史：面板内切换（不另开弹窗）+ 归档分组 + 计数；返回箭头回队列；清空历史（确认后清空）', async () => {
    const a = await KnowledgeData.addTask({ url: 'https://www.bilibili.com/video/BV1aaa', start: '00:00:10', end: '00:00:20', title: '视频甲', uploader: 'UP甲' });
    const a2 = await KnowledgeData.addTask({ url: 'https://www.bilibili.com/video/BV1aaa', start: '00:01:00', end: '00:01:30', title: '视频甲' });
    await KnowledgeData.updateTask(a2.id, { archived: true, processedAt: '2026-09-01 11:00:00', notePath: '文献盒/视频甲2.md' });
    await KnowledgeData.updateTask(a.id, { archived: true, processedAt: '2026-09-01 10:00:00', notePath: '文献盒/视频甲.md' });
    const b = await KnowledgeData.addTask({ url: 'https://www.bilibili.com/video/BV1bbb', title: '视频乙' });
    await KnowledgeData.updateTask(b.id, { archived: true, processedAt: '2026-09-02 10:00:00', notePath: '文献盒/视频乙.md' });
    ui.showVideoTasks();
    await vi.waitFor(() => expect(document.getElementById('knowledge-video-popup')!.style.display).toBe('flex'));
    const popup = document.getElementById('knowledge-video-popup')!;
    (document.getElementById('lit-btn-video-history') as HTMLElement).click();
    await vi.waitFor(() => expect(document.getElementById('lit-video-counts')!.textContent).toContain('共 3 条'));
    // 2026-09-14 复核：历史进同一面板（无独立历史窗），题字换「历 史」、图标组只留返回箭头
    expect(document.getElementById('knowledge-history-popup')).toBeNull();
    expect(popup.querySelector('.bz-kb-title')!.textContent!.replace(/\s/g, '')).toBe('历史');
    expect((document.getElementById('lit-btn-video-add') as HTMLElement).style.display).toBe('none');
    expect((document.getElementById('lit-btn-video-run') as HTMLElement).style.display).toBe('none');
    expect((document.getElementById('lit-btn-video-history') as HTMLElement).style.display).toBe('none');
    expect((document.getElementById('lit-btn-video-back') as HTMLElement).style.display).not.toBe('none');
    expect(document.querySelectorAll('#knowledge-video-list .bz-kb-hgroup').length).toBe(2);
    expect(document.querySelectorAll('#knowledge-video-list .bz-kb-hnote').length).toBe(3);
    expect(document.getElementById('knowledge-video-list')!.textContent).toContain('视频甲');
    // 返回箭头 → 回到任务队列视图（题字与图标组复位，计数换回状态口径）
    (document.getElementById('lit-btn-video-back') as HTMLElement).click();
    await vi.waitFor(() => expect(popup.querySelector('.bz-kb-title')!.textContent!.replace(/\s/g, '')).toBe('影像'));
    expect((document.getElementById('lit-btn-video-back') as HTMLElement).style.display).toBe('none');
    expect((document.getElementById('lit-btn-video-history') as HTMLElement).style.display).not.toBe('none');
    // 清空历史后视图内计数归零
    (document.getElementById('lit-btn-video-history') as HTMLElement).click();
    await vi.waitFor(() => expect(document.getElementById('lit-video-counts')!.textContent).toContain('共 3 条'));
    const schema = knowledgeSettingsSchema({ onClearHistory: async () => { await KnowledgeData.clearHistory(); await ui.refreshVideoPanel(); } });
    const row = schema.groups.flatMap((g) => g.rows).find((r) => (r as any).name === '清空历史') as any;
    await row.onClick();
    await vi.waitFor(() => expect(document.getElementById('lit-video-counts')!.textContent).toContain('共 0 条'));
  });

  // ==================== 术语面板（142/155 契约 + 258 完整词典皮） ====================

  it('术语面板完整版契约：词典皮标题栏（✕ 退役 issue 271）/ 术语来源同款行内标签（无说明行无试试）；预填自动生成 + 属性卡内容卡', async () => {
    ui.showTermEntry('松果体');
    await vi.waitFor(() => expect(document.getElementById('knowledge-term-popup')!.style.display).toBe('flex'));
    await vi.waitFor(() => expect(noteGen.generateTermDraft).toHaveBeenCalledWith('松果体', expect.anything()));
    await vi.waitFor(() => expect(document.getElementById('lit-term-preview')!.style.display).toBe('flex'));
    const popup = document.getElementById('knowledge-term-popup')!;
    // 词典皮：衬线标题栏（✕ 已退役 issue 271）；术语/来源同款行内标签（快改批：统一排版，试试示例与说明行已删）
    expect(popup.querySelector('.bz-lit-sheet-title')!.textContent).toBe('名词');
    expect(popup.getAttribute('data-lit-entry')).toBe('term'); // 同壳双态（issue 309）
    expect(popup.querySelector('[data-term-close]')).toBeNull();
    // 同壳双态：两条录入行同壳共存（名词态由 .bz-lit-passage-only 隐藏）——DOM 上三行标签齐备
    const labels = Array.from(popup.querySelectorAll<HTMLElement>('.bz-lit-term-row .bz-lit-term-meta-k')).map((x) => x.textContent);
    expect(labels).toEqual(['名词', '段落', '图版', '来源']); // 三类录入行同壳共存（非当前态由 data-lit-entry 隐藏）
    expect(popup.querySelector('label')).toBeNull();
    expect((document.getElementById('lit-term-input') as HTMLInputElement).placeholder).toBe('');
    expect(popup.querySelector('.bz-lit-term-note')).toBeNull();
    // issue 309 复核：取消按钮与「打开笔记」按钮均退役（退出走点遮罩 / ESC，写入即关窗）
    expect(popup.querySelector('#lit-term-cancel')).toBeNull();
    expect(popup.querySelector('#lit-term-open')).toBeNull();
    expect(popup.querySelector('#lit-term-try')).toBeNull();
    // 预览属性卡 + 内容卡
    expect(popup.querySelector('#lit-term-meta-term')!.textContent).toBe('松果体');
    expect(popup.querySelector('#lit-term-meta-domain')!.textContent).toBe('心理');
    expect(popup.querySelector('#lit-term-content')!.textContent).toBe('AI 简介');
    // 退出只剩两条道：点遮罩、ESC（✕ / 取消按钮都退役）；issue 326 起预览态关闭先过二次确认（stub 默认「放弃」）
    (document.getElementById('knowledge-term-mask') as HTMLElement).click();
    await vi.waitFor(() => expect(popup.style.display).toBe('none'));
    ui.showTermEntry();
    await vi.waitFor(() => expect(popup.style.display).toBe('flex'));
    ui.hideTermEntry();
    expect(popup.style.display).toBe('none');
  });

  // ==================== 录入草稿流式成形（ADR-0152 / issue 343） ====================

  it('点下即开界面：预览区立刻展开，属性行「分析中…」、正文区「正在生成…」，写入禁用（ADR-0152 决策 4）', async () => {
    let release: (v: any) => void = () => {};
    noteGen.generateTermDraft.mockReturnValueOnce(new Promise<any>((res) => { release = res; }));
    ui.showTermEntry();
    await vi.waitFor(() => expect(document.getElementById('knowledge-term-popup')!.style.display).toBe('flex'));
    (document.getElementById('lit-term-input') as HTMLInputElement).value = '量子纠缠';
    // 预览收起时：生成入口在输入行下方（属性/底部按钮都还不在）
    expect((document.getElementById('lit-term-gen-row') as HTMLElement).style.display).not.toBe('none');
    (document.getElementById('lit-term-generate') as HTMLElement).click();
    // 不等 AI 返回：界面已在位
    expect(document.getElementById('lit-term-preview')!.style.display).toBe('flex');
    expect(document.getElementById('lit-term-meta-term')!.textContent).toBe('量子纠缠'); // 用户输入侧先给值
    expect(document.getElementById('lit-term-meta-date')!.textContent).not.toBe(''); // 日期同理
    expect(document.getElementById('lit-term-meta-domain')!.textContent).toBe('分析中…'); // AI 产出侧挂占位
    // 领域占位与关联行同一套信号（滑动墨条 + 同一句文案）
    expect(document.getElementById('lit-term-meta-domain')!.querySelector('.bz-lit-rel-bar')).not.toBeNull();
    expect(document.getElementById('lit-term-content')!.textContent).toBe('正在生成…');
    expect(document.getElementById('lit-term-content')!.classList.contains('bz-lit-term-pending')).toBe(true);
    // 生成入口让位给底部「重新生成」（ADR-0152 决策 12）：其一在途可点 = 中止重开（决策 7）；写入锁住
    expect((document.getElementById('lit-term-gen-row') as HTMLElement).style.display).toBe('none');
    const regen = document.getElementById('lit-term-regenerate') as HTMLButtonElement;
    expect(regen.disabled).toBe(false);
    expect(regen.textContent).toBe('生成中…');
    expect((document.getElementById('lit-term-save') as HTMLButtonElement).disabled).toBe(true);
    release({ summary: '量子纠缠是物理现象', domain: '物理' });
    await vi.waitFor(() => expect(document.getElementById('lit-term-content')!.textContent).toBe('量子纠缠是物理现象'));
    expect(document.getElementById('lit-term-meta-domain')!.textContent).toBe('物理');
    expect(document.getElementById('lit-term-meta-domain')!.querySelector('.bz-lit-rel-bar')).toBeNull(); // 落值即撤占位
    expect(document.getElementById('lit-term-content')!.classList.contains('bz-lit-term-pending')).toBe(false);
    expect(regen.textContent).toBe('重新生成');
    expect((document.getElementById('lit-term-save') as HTMLButtonElement).disabled).toBe(false);
  });

  it('逐字追加：字段到达即刷新（领域先落、正文一位位长出），收尾与草稿一致（ADR-0152 决策 3）', async () => {
    const summary = '量子纠缠是一种物理现象';
    const onScreen: string[] = [];
    noteGen.generateTermDraft.mockImplementationOnce(async (_term: string, hooks: any) => {
      hooks?.onProgress?.({ title: null, domain: null, summary: null }); // 什么都没到
      hooks?.onProgress?.({ title: null, domain: '物理', summary: null }); // 领域先落地
      expect(document.getElementById('lit-term-meta-domain')!.textContent).toBe('物理');
      for (let i = 1; i <= summary.length; i++) {
        hooks?.onProgress?.({ title: null, domain: '物理', summary: summary.slice(0, i) });
        onScreen.push(document.getElementById('lit-term-content')!.textContent ?? '');
      }
      return { summary, domain: '物理' };
    });
    ui.showTermEntry();
    await vi.waitFor(() => expect(document.getElementById('knowledge-term-popup')!.style.display).toBe('flex'));
    (document.getElementById('lit-term-input') as HTMLInputElement).value = '量子纠缠';
    (document.getElementById('lit-term-generate') as HTMLElement).click();
    await vi.waitFor(() => expect(document.getElementById('lit-term-content')!.textContent).toBe(summary));
    // 每一帧都是终值的前缀（只可能少字），且第一个字符到达即上屏
    expect(onScreen[0]).toBe(summary.slice(0, 1));
    for (const s of onScreen) expect(summary.startsWith(s)).toBe(true);
    expect(onScreen[onScreen.length - 1]).toBe(summary);
  });

  it('再点生成：abort 在途流 + 正文立刻回到「正在生成…」（ADR-0152 决策 7 / 决策 4）', async () => {
    const signals: AbortSignal[] = [];
    noteGen.generateTermDraft.mockImplementation((_term: string, hooks: any) => {
      signals.push(hooks.signal);
      return new Promise((_res, rej) => {
        hooks.signal.addEventListener('abort', () => {
          const e: any = new Error('请求已取消');
          e.name = 'AbortError';
          rej(e);
        });
      });
    });
    ui.showTermEntry();
    await vi.waitFor(() => expect(document.getElementById('knowledge-term-popup')!.style.display).toBe('flex'));
    (document.getElementById('lit-term-input') as HTMLInputElement).value = '量子纠缠';
    const gen = document.getElementById('lit-term-generate') as HTMLElement;
    gen.click(); // 预览收起时：入口在输入行下方
    expect(signals).toHaveLength(1);
    expect(signals[0].aborted).toBe(false);
    const regen = document.getElementById('lit-term-regenerate') as HTMLButtonElement;
    expect((document.getElementById('lit-term-gen-row') as HTMLElement).style.display).toBe('none'); // 入口已移交底部
    regen.click(); // 再点（底部「重新生成」）：中止并重开
    expect(signals).toHaveLength(2);
    expect(signals[0].aborted).toBe(true); // 旧流被中止
    expect(signals[1].aborted).toBe(false);
    expect(document.getElementById('lit-term-content')!.textContent).toBe('正在生成…'); // 旧正文不留在屏上
    expect(document.getElementById('lit-term-content')!.classList.contains('bz-lit-term-pending')).toBe(true);
    expect(regen.textContent).toBe('生成中…'); // 新一轮仍在跑
    await vi.waitFor(() => expect(getNoticeMessages().join('\n')).not.toContain('生成中断')); // 主动中止不报中断
  });

  it('中断收场：已流入的正文保留 + 报「生成中断」+ 确认写入保持禁用（ADR-0152 决策 6）', async () => {
    noteGen.generateTermDraft.mockImplementationOnce(async (_term: string, hooks: any) => {
      hooks?.onProgress?.({ title: null, domain: '物理', summary: '量子纠缠是一种' }); // 半篇已上屏
      throw new Error('网络中断');
    });
    ui.showTermEntry();
    await vi.waitFor(() => expect(document.getElementById('knowledge-term-popup')!.style.display).toBe('flex'));
    (document.getElementById('lit-term-input') as HTMLInputElement).value = '量子纠缠';
    (document.getElementById('lit-term-generate') as HTMLElement).click();
    await vi.waitFor(() => expect(getNoticeMessages().join('\n')).toContain('生成中断'));
    expect(document.getElementById('lit-term-content')!.textContent).toBe('量子纠缠是一种'); // 文字不白丢
    expect((document.getElementById('lit-term-save') as HTMLButtonElement).disabled).toBe(true);
    // 中断态下「重新生成」是回到可写状态的唯一出路 → 必须可点（半篇只锁写入，不锁重来）
    expect((document.getElementById('lit-term-regenerate') as HTMLButtonElement).disabled).toBe(false);
    // 按钮之外还有一道守卫：绕过界面直接写也被拦
    await (ui as any).onTermConfirm();
    expect(noteGen.generateTermNote).not.toHaveBeenCalled();
    // 重新生成成功 → 放行写入
    noteGen.generateTermDraft.mockResolvedValueOnce({ summary: '完整正文', domain: '物理' });
    await (ui as any).onTermGenerate();
    await vi.waitFor(() => expect(document.getElementById('lit-term-content')!.textContent).toBe('完整正文'));
    expect((document.getElementById('lit-term-save') as HTMLButtonElement).disabled).toBe(false);
  });

  it('非流式降级：不喂增量时界面契约不变（照旧立即展开，正文整段填入）（ADR-0152 决策 5）', async () => {
    noteGen.generateTermDraft.mockResolvedValueOnce({ summary: '整段正文', domain: '心理' });
    ui.showTermEntry();
    await vi.waitFor(() => expect(document.getElementById('knowledge-term-popup')!.style.display).toBe('flex'));
    (document.getElementById('lit-term-input') as HTMLInputElement).value = '松果体';
    (document.getElementById('lit-term-generate') as HTMLElement).click();
    // 降级路径没有增量可喂：界面照旧立即展开，正文区挂占位到整段回来
    expect(document.getElementById('lit-term-preview')!.style.display).toBe('flex');
    expect(document.getElementById('lit-term-content')!.textContent).toBe('正在生成…');
    await vi.waitFor(() => expect(document.getElementById('lit-term-content')!.textContent).toBe('整段正文'));
    expect(document.getElementById('lit-term-meta-domain')!.textContent).toBe('心理');
  });

  it('关窗二次确认：取消关闭时在途生成不被中止，确认后才中止（ADR-0152 决策 7）', async () => {
    const signals: AbortSignal[] = [];
    noteGen.generateTermDraft.mockImplementation((_term: string, hooks: any) => {
      signals.push(hooks.signal);
      return new Promise(() => {}); // 一直挂着
    });
    ui.showTermEntry();
    await vi.waitFor(() => expect(document.getElementById('knowledge-term-popup')!.style.display).toBe('flex'));
    (document.getElementById('lit-term-input') as HTMLInputElement).value = '量子纠缠';
    (document.getElementById('lit-term-generate') as HTMLElement).click();
    expect(signals[0].aborted).toBe(false);
    // 用户取消关闭 → 请求继续跑下去
    flowDialog.openFlowDialog.mockResolvedValueOnce('cancel');
    (document.getElementById('knowledge-term-mask') as HTMLElement).click();
    await Promise.resolve();
    expect(signals[0].aborted).toBe(false);
    expect(document.getElementById('knowledge-term-popup')!.style.display).toBe('flex');
    // 确认关闭（默认 ok）→ 才中止
    (document.getElementById('knowledge-term-mask') as HTMLElement).click();
    await vi.waitFor(() => expect(document.getElementById('knowledge-term-popup')!.style.display).toBe('none'));
    expect(signals[0].aborted).toBe(true);
  });

  it('标题行只读（ADR-0152 决策 9）：属性首行是展示行不是输入框，落盘取 AI 标题', async () => {
    ui.showPassageEntry('一段关于城市化的文字。');
    await vi.waitFor(() => expect(document.getElementById('knowledge-term-popup')!.style.display).toBe('flex'));
    await (ui as any).onTermGenerate();
    const titleEl = document.getElementById('lit-entry-meta-title')!;
    expect(titleEl.tagName).toBe('SPAN');
    expect(titleEl.textContent).toBe('自动标题');
    (document.getElementById('lit-term-save') as HTMLElement).click();
    await vi.waitFor(() => expect(noteGen.generatePassageNote).toHaveBeenCalled());
    expect(noteGen.generatePassageNote).toHaveBeenCalledWith({ title: '自动标题', summary: '整理正文', domain: '社会', source: null });
  });

  it('确认写入：按预览值落盘一次 + term-generated 事件 + 关联落库后直接关窗', async () => {
    const seen: string[] = [];
    const applies: Array<[string, string[]]> = [];
    setLinkBridge({
      backfill: async () => ({ status: 'done' as const, processed: 0, created: 0 }),
      preview: async () => ({ status: 'done' as const, picks: [{ path: '卡片盒/睡眠卫生.md', title: '睡眠卫生' }] }),
      apply: async (path: string, picks: string[]) => { applies.push([path, picks]); return { status: 'done' as const, created: picks.length }; },
      now: async () => ({ status: 'done' as const, created: 0 }),
    });
    noteGen.generateTermNote.mockResolvedValueOnce('文献盒/松果体.md');
    onDomainEvent('knowledge:tasks', (evt: any) => { if (evt.kind === 'term-generated') seen.push(evt.term); });
    ui.showTermEntry();
    await vi.waitFor(() => expect(document.getElementById('knowledge-term-popup')!.style.display).toBe('flex'));
    (document.getElementById('lit-term-input') as HTMLInputElement).value = '褪黑素';
    (document.getElementById('lit-term-save') as HTMLElement).click();
    expect(getNoticeMessages().join('\\n')).toContain('请先点击「生成」');
    await (ui as any).onTermGenerate();
    (document.getElementById('lit-term-save') as HTMLElement).click();
    await vi.waitFor(() => expect(noteGen.generateTermNote).toHaveBeenCalled());
    // ADR-0116：未填来源 → source 显式 null（数据契约），键不落盘由 note-gen 层保证
    expect(noteGen.generateTermNote).toHaveBeenCalledWith({ term: '褪黑素', summary: 'AI 简介', domain: '心理', source: null });
    await vi.waitFor(() => expect(seen).toEqual(['褪黑素']));
    // issue 309 复核：预演结果随写入落库（apply 而非重算），写完直接关窗、也不自动打开笔记
    await vi.waitFor(() => expect(applies).toEqual([['文献盒/松果体.md', ['卡片盒/睡眠卫生.md']]]));
    await vi.waitFor(() => expect(document.getElementById('knowledge-term-popup')!.style.display).toBe('none'));
    expect(openFile).not.toHaveBeenCalled();
  });

  it('通道未注入（自动双链关闭）：关联行显式「自动双链未开启」，确认写入照常落盘并关窗', async () => {
    ui.showTermEntry();
    await vi.waitFor(() => expect(document.getElementById('knowledge-term-popup')!.style.display).toBe('flex'));
    (document.getElementById('lit-term-input') as HTMLInputElement).value = '褪黑素';
    await (ui as any).onTermGenerate();
    expect(document.getElementById('lit-term-meta-rel')!.textContent).toBe('自动双链未开启');
    (document.getElementById('lit-term-save') as HTMLElement).click();
    await vi.waitFor(() => expect(noteGen.generateTermNote).toHaveBeenCalled());
    await vi.waitFor(() => expect(document.getElementById('knowledge-term-popup')!.style.display).toBe('none'));
  });

  // ==================== 名词重名防护（ADR-0143/issue 328） ====================

  it('名词重名实时提醒：输入命中内联提示、改名即消，仅提醒不阻断', async () => {
    ui.showTermEntry();
    await vi.waitFor(() => expect(document.getElementById('knowledge-term-popup')!.style.display).toBe('flex'));
    const input = document.getElementById('lit-term-input') as HTMLInputElement;
    const hint = document.getElementById('lit-term-dup') as HTMLElement;
    expect(hint).not.toBeNull();
    expect(hint.style.display).toBe('none'); // 全新态无提示
    noteGen.findDuplicateTermNote.mockReturnValue('文献盒/褪黑素.md');
    input.value = '褪黑素';
    input.dispatchEvent(new Event('input'));
    expect(noteGen.findDuplicateTermNote).toHaveBeenCalledWith('褪黑素');
    expect(hint.style.display).not.toBe('none');
    expect(hint.textContent).toContain('已存在同名文献笔记');
    expect(hint.textContent).toContain('褪黑素');
    noteGen.findDuplicateTermNote.mockReturnValue(undefined);
    input.value = '换个名词';
    input.dispatchEvent(new Event('input'));
    expect(hint.style.display).toBe('none'); // 改名即消
    // 重开面板即全新态：提示不残留
    noteGen.findDuplicateTermNote.mockReturnValue('文献盒/褪黑素.md');
    input.value = '褪黑素';
    input.dispatchEvent(new Event('input'));
    expect(hint.style.display).not.toBe('none');
    ui.hideTermEntry();
    ui.showTermEntry();
    await vi.waitFor(() => expect(document.getElementById('knowledge-term-popup')!.style.display).toBe('flex'));
    expect((document.getElementById('lit-term-dup') as HTMLElement).style.display).toBe('none');
  });

  it('名词重名确认硬拦截：命中即拒写——error 通知、不落盘、面板与预览保留可改名重试', async () => {
    ui.showTermEntry();
    await vi.waitFor(() => expect(document.getElementById('knowledge-term-popup')!.style.display).toBe('flex'));
    (document.getElementById('lit-term-input') as HTMLInputElement).value = '褪黑素';
    await (ui as any).onTermGenerate();
    expect(document.getElementById('lit-term-preview')!.style.display).not.toBe('none');
    noteGen.findDuplicateTermNote.mockReturnValue('文献盒/褪黑素.md');
    (document.getElementById('lit-term-save') as HTMLElement).click();
    await vi.waitFor(() => expect(getNoticeMessages().join('\n')).toContain('已存在同名文献笔记'));
    expect(noteGen.generateTermNote).not.toHaveBeenCalled();
    expect(document.getElementById('knowledge-term-popup')!.style.display).toBe('flex'); // 面板保留
    expect(document.getElementById('lit-term-preview')!.style.display).not.toBe('none'); // 预览保留
    expect((document.getElementById('lit-term-save') as HTMLElement).textContent).toBe('确认写入'); // 未进入写入态
  });

  it('段落确认不查重（ADR-0143 只做名词）：AI 标题与既有笔记同名也照常落盘关窗', async () => {
    noteGen.findDuplicateTermNote.mockReturnValue('文献盒/自动标题.md');
    ui.showPassageEntry('一段文字');
    await vi.waitFor(() => expect(document.getElementById('knowledge-term-popup')!.style.display).toBe('flex'));
    await (ui as any).onTermGenerate();
    (document.getElementById('lit-term-save') as HTMLElement).click();
    await vi.waitFor(() => expect(noteGen.generatePassageNote).toHaveBeenCalled());
    expect(noteGen.findDuplicateTermNote).not.toHaveBeenCalled(); // 段落链路不碰查重
    await vi.waitFor(() => expect(document.getElementById('knowledge-term-popup')!.style.display).toBe('none'));
  });

  it('关联分析中不锁按钮（issue 327）：重新生成随点随断在途裁判，新内容回来再分析', async () => {
    const previews: string[] = [];
    const signals: Array<AbortSignal | undefined> = [];
    setLinkBridge({
      backfill: async () => ({ status: 'done' as const, processed: 0, created: 0 }),
      preview: (content: string, _title: string | undefined, opts?: { signal?: AbortSignal }) => {
        previews.push(content); signals.push(opts?.signal); return new Promise(() => {});
      },
      apply: async () => ({ status: 'done' as const, created: 0 }),
      now: async () => ({ status: 'done' as const, created: 0 }),
    });
    ui.showTermEntry();
    await vi.waitFor(() => expect(document.getElementById('knowledge-term-popup')!.style.display).toBe('flex'));
    (document.getElementById('lit-term-input') as HTMLInputElement).value = '心流';
    await (ui as any).onTermGenerate(); // 生成完即起预演（挂在 loading 上，未落地）
    const regen = document.getElementById('lit-term-regenerate') as HTMLButtonElement;
    const save = document.getElementById('lit-term-save') as HTMLButtonElement;
    expect(previews).toEqual(['AI 简介']);
    // issue 327：分析中不锁按钮（setEntryRelBusy 退役）——重新生成与确认写入都可用
    expect([regen.disabled, save.disabled]).toEqual([false, false]);
    // 重新生成 → 点下即断在途裁判（signal aborted），新内容回来再起新一轮预演
    await (ui as any).onTermGenerate();
    expect(previews).toEqual(['AI 简介', 'AI 简介']);
    expect(signals).toHaveLength(2);
    expect(signals[0]?.aborted).toBe(true); // 上一轮被真中断
    expect(signals[1]?.aborted).toBe(false);
    // 同款再来一次：又断一轮、又起一轮
    await (ui as any).onTermGenerate();
    expect(previews).toEqual(['AI 简介', 'AI 简介', 'AI 简介']);
    expect(signals[1]?.aborted).toBe(true);
  });

  it('段落录入（issue 309）：同壳切到 passage + 多行输入 → AI 自动标题 → 按标题落 type: passage', async () => {
    const seen: Array<Record<string, unknown>> = [];
    onDomainEvent('knowledge:tasks', (evt: any) => { if (evt.kind === 'passage-generated') seen.push(evt); });
    ui.showPassageEntry();
    const popup = document.getElementById('knowledge-term-popup')!;
    await vi.waitFor(() => expect(popup.style.display).toBe('flex'));
    expect(popup.getAttribute('data-lit-entry')).toBe('passage');
    expect(popup.querySelector('.bz-lit-sheet-title')!.textContent).toBe('段落');
    // 空段落拒收
    (document.getElementById('lit-term-generate') as HTMLElement).click();
    expect(getNoticeMessages().join('\n')).toContain('请粘贴要整理的段落');
    (document.getElementById('lit-passage-input') as HTMLTextAreaElement).value = '  一段关于城市化的文字。  ';
    await (ui as any).onTermGenerate();
    expect(noteGen.generatePassageDraft).toHaveBeenCalledWith('一段关于城市化的文字。', expect.anything()); // 首尾空白已裁
    // 标题自动填入属性卡（只读展示行，ADR-0152 决策 9：AI 产出不给编辑出口）
    expect(document.getElementById('lit-entry-meta-title')!.textContent).toBe('自动标题');
    // 确认写入：标题直接取草稿里的 AI 标题（属性行无编辑出口 → 不存在「用户改 vs AI 回填」的覆盖冲突）
    (document.getElementById('lit-term-save') as HTMLElement).click();
    await vi.waitFor(() => expect(noteGen.generatePassageNote).toHaveBeenCalled());
    expect(noteGen.generatePassageNote).toHaveBeenCalledWith({
      title: '自动标题',
      summary: '整理正文',
      domain: '社会',
      source: null,
    });
    await vi.waitFor(() => expect(seen.map((e) => e.title)).toEqual(['自动标题']));
  });

  // ==================== 图版录入（issue 312；多图 issue 313） ====================

  /** 造一张可被收图链路收下的图片 File（字节内容不参与断言，只要非空 + MIME 合法） */
  function pngFile(name = 'plate.png', type = 'image/png') {
    return new File([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])], name, { type });
  }

  /** 造带 clipboardData 的 paste 事件（jsdom 无 DataTransfer，手挂 items/files —— 同 favorites 域做法） */
  function pasteImageEvent(files: File[]): ClipboardEvent {
    const ev = new Event('paste', { bubbles: true, cancelable: true }) as any;
    ev.clipboardData = {
      items: files.map((f) => ({ kind: 'file', type: f.type, getAsFile: () => f })),
      files,
    };
    return ev as ClipboardEvent;
  }

  const thumbs = () => Array.from(document.querySelectorAll<HTMLImageElement>('#lit-image-grid .bz-lit-drop-item img'));

  it('图版录入（issue 313）：多张图同壳进面板 → 一次投给 AI → 按标题落 type: image + 图片本体全落盘', async () => {
    const seen: Array<Record<string, unknown>> = [];
    onDomainEvent('knowledge:tasks', (evt: any) => { if (evt.kind === 'image-generated') seen.push(evt); });
    ui.showImageEntry();
    const popup = document.getElementById('knowledge-term-popup')!;
    await vi.waitFor(() => expect(popup.style.display).toBe('flex'));
    expect(popup.getAttribute('data-lit-entry')).toBe('image');
    expect(popup.querySelector('.bz-lit-sheet-title')!.textContent).toBe('图版');
    // 没图点生成 → 拒收（不发 AI）
    (document.getElementById('lit-term-generate') as HTMLElement).click();
    expect(getNoticeMessages().join('\n')).toContain('请先拖入或粘贴图片');
    expect(noteGen.generateImageDraft).not.toHaveBeenCalled();
    // 收图（拖入 / 点选 / 粘贴三路共用同一处理器；一次可进多张，也支持分次追加）
    await (ui as any).acceptImageFiles([pngFile('a.png'), pngFile('b.jpg', 'image/jpeg')]);
    expect(document.getElementById('lit-image-grid')!.style.display).not.toBe('none');
    expect(thumbs()).toHaveLength(2);
    expect(thumbs()[0].src.startsWith('data:image/png;base64,')).toBe(true);
    expect(thumbs()[1].src.startsWith('data:image/jpeg;base64,')).toBe(true);
    expect(document.getElementById('lit-image-hint')!.textContent).toContain('已放 2 张');
    await (ui as any).acceptImageFiles([pngFile('c.webp', 'image/webp')]); // 追加第三张
    expect(thumbs()).toHaveLength(3);
    // 读图：AI 拿到的是**全部** data URL（issue 329 起 descs 随行，无描述 = 空串数组，prompt 无图注节）；此刻一个文件都没落盘（图只在内存）
    await (ui as any).onTermGenerate();
    expect(noteGen.generateImageDraft).toHaveBeenCalledWith(thumbs().map((t) => t.src), ['', '', ''], expect.anything());
    expect(noteGen.generateImageNote).not.toHaveBeenCalled();
    expect(document.getElementById('lit-entry-meta-title')!.textContent).toBe('自动图题');
    expect(document.getElementById('lit-term-content')!.textContent).toBe('读图解读');
    expect(document.getElementById('lit-term-meta-domain')!.textContent).toBe('艺术');
    // 确认写入：三张图的本体 + 笔记一并落盘（bytes 与扩展名交给 note-gen，顺序 = 放入顺序）
    (document.getElementById('lit-term-save') as HTMLElement).click();
    await vi.waitFor(() => expect(noteGen.generateImageNote).toHaveBeenCalled());
    const arg = noteGen.generateImageNote.mock.calls[0][0];
    expect(arg.title).toBe('自动图题');
    expect(arg.summary).toBe('读图解读');
    expect(arg.domain).toBe('艺术');
    expect(arg.source).toBeNull();
    expect(arg.images.map((im: any) => im.ext)).toEqual(['png', 'jpg', 'webp']);
    expect(arg.images[0].bytes.byteLength).toBe(8);
    await vi.waitFor(() => expect(seen.map((e) => e.title)).toEqual(['自动图题']));
    // 写完直接关窗 + 内存里的图字节清掉（不留悬挂副本）
    await vi.waitFor(() => expect(popup.style.display).toBe('none'));
    expect((ui as any).entryImages).toEqual([]);
    expect(document.getElementById('lit-image-grid')!.style.display).toBe('none');
  });

  it('图版：非 PNG/JPEG/GIF/WebP 那张被跳过，其余照收；加图 / 删图都作废旧草稿', async () => {
    ui.showImageEntry();
    const popup = document.getElementById('knowledge-term-popup')!;
    await vi.waitFor(() => expect(popup.style.display).toBe('flex'));
    // 一批里混一张 svg：只跳它，合法那张照样进
    await (ui as any).acceptImageFiles([new File([new Uint8Array([1, 2])], 'a.svg', { type: 'image/svg+xml' }), pngFile('ok.png')]);
    expect(getNoticeMessages().join('\n')).toContain('只支持 PNG / JPEG / GIF / WebP 图片');
    expect(thumbs()).toHaveLength(1);
    // 生成 → 预览可见；再追加一张 → 旧草稿失效（预览收起 + 关联行归位）
    await (ui as any).onTermGenerate();
    expect(document.getElementById('lit-term-preview')!.style.display).toBe('flex');
    expect(document.getElementById('lit-term-meta-rel')!.textContent).toBe('自动双链未开启'); // 通道未注入
    await (ui as any).acceptImageFiles([pngFile('b.jpg', 'image/jpeg')]);
    expect(document.getElementById('lit-term-preview')!.style.display).toBe('none');
    expect(document.getElementById('lit-term-meta-rel')!.textContent).toBe('—');
    expect(thumbs()).toHaveLength(2);
    // 缩略图上的 ✕：删掉第 1 张（同样作废草稿），剩下的自动补位
    await (ui as any).onTermGenerate();
    expect(document.getElementById('lit-term-preview')!.style.display).toBe('flex');
    (document.querySelector('[data-lit-image-remove="0"]') as HTMLElement).click();
    expect(thumbs()).toHaveLength(1);
    expect(thumbs()[0].src.startsWith('data:image/jpeg;base64,')).toBe(true); // 留下的是后加的 jpg
    expect(document.getElementById('lit-term-preview')!.style.display).toBe('none');
    // 全部删光 → 回到提示态；点生成被拒
    (document.querySelector('[data-lit-image-remove="0"]') as HTMLElement).click();
    expect(thumbs()).toHaveLength(0);
    expect(document.getElementById('lit-image-hint')!.textContent).toContain('拖入图片');
    (document.getElementById('lit-term-generate') as HTMLElement).click();
    expect(getNoticeMessages().join('\n')).toContain('请先拖入或粘贴图片');
    // 标题为空 → 拒写（图版必须有标题；属性卡标题是它落盘的文件名）。
    // ADR-0152 决策 9 后标题行只读、用户清不掉它——空标题只可能来自 AI，故让 AI 返回空标题来构造。
    await (ui as any).acceptImageFiles([pngFile('c.png')]);
    noteGen.generateImageDraft.mockResolvedValueOnce({ title: '', summary: '读图解读', domain: '艺术' });
    await (ui as any).onTermGenerate();
    (document.getElementById('lit-term-save') as HTMLElement).click();
    expect(getNoticeMessages().join('\n')).toContain('标题不能为空');
    expect(noteGen.generateImageNote).not.toHaveBeenCalled();
  });

  it('图版：单次最多 9 张（多余不发、不走 AI），且只读提示一次', async () => {
    ui.showImageEntry();
    await vi.waitFor(() => expect(document.getElementById('knowledge-term-popup')!.style.display).toBe('flex'));
    await (ui as any).acceptImageFiles(Array.from({ length: 12 }, (_v, i) => pngFile(`p${i}.png`)));
    expect(thumbs()).toHaveLength(9);
    expect(getNoticeMessages().join('\n')).toContain('一次最多放 9 张图');
  });

  it('图版：分析中加图 / 删图 → 作废在途预演（真中断）且行不被晚到结果污染', async () => {
    const signals: Array<AbortSignal | undefined> = [];
    let release!: (v: any) => void;
    setLinkBridge({
      backfill: async () => ({ status: 'done' as const, processed: 0, created: 0 }),
      preview: (_c: string, _t: string | undefined, opts?: { signal?: AbortSignal }) => {
        signals.push(opts?.signal);
        return new Promise((r) => { release = r; });
      },
      apply: async () => ({ status: 'done' as const, created: 0 }),
      now: async () => ({ status: 'done' as const, created: 0 }),
    });
    ui.showImageEntry();
    await vi.waitFor(() => expect(document.getElementById('knowledge-term-popup')!.style.display).toBe('flex'));
    await (ui as any).acceptImageFiles([pngFile('a.png'), pngFile('b.png')]);
    await (ui as any).onTermGenerate();
    const gen = document.getElementById('lit-term-generate') as HTMLButtonElement;
    const save = document.getElementById('lit-term-save') as HTMLButtonElement;
    expect([gen.disabled, save.disabled]).toEqual([false, false]); // issue 327：分析中不锁按钮
    await (ui as any).acceptImageFiles([pngFile('c.png')]); // 加图 = 作废在途预演（draftInvalidate → resetEntryRel）
    expect(signals[0]?.aborted).toBe(true); // 在途裁判被真中断
    expect(document.getElementById('lit-term-meta-rel')!.textContent).toBe('—'); // 行归位，不逗留在「分析中」
    release({ status: 'done', picks: [{ path: '卡片盒/旧.md', title: '旧' }] }); // 晚到响应不得回改状态
    await new Promise((r) => setTimeout(r, 10));
    expect([gen.disabled, save.disabled]).toEqual([false, false]);
    expect(document.getElementById('lit-term-meta-rel')!.textContent).toBe('—'); // 关联行也不被晚到结果污染
    // 复跑一轮：新预演在途（signals[1]）
    await (ui as any).onTermGenerate();
    expect(signals).toHaveLength(2);
    expect(signals[1]?.aborted).toBe(false);
    // 删一张：removeEntryImage → draftInvalidate → 在途预演被真中断
    (document.querySelector('[data-lit-image-remove="0"]') as HTMLElement).click();
    expect(signals[1]?.aborted).toBe(true);
    expect([gen.disabled, save.disabled]).toEqual([false, false]);
    release({ status: 'done', picks: [] });
  });

  it('图版：Ctrl+V 粘贴截图只在图版态接管（名词 / 段落态不抢粘贴），多图一次进', async () => {
    ui.showTermEntry();
    await vi.waitFor(() => expect(document.getElementById('knowledge-term-popup')!.style.display).toBe('flex'));
    document.dispatchEvent(pasteImageEvent([pngFile()]));
    await new Promise((r) => setTimeout(r, 10));
    expect((ui as any).entryImages).toEqual([]); // 名词态：粘贴不被接管
    ui.showImageEntry();
    await vi.waitFor(() => expect(document.getElementById('knowledge-term-popup')!.style.display).toBe('flex'));
    document.dispatchEvent(pasteImageEvent([pngFile('shot1.png'), pngFile('shot2.png')]));
    await vi.waitFor(() => expect(thumbs()).toHaveLength(2));
    // 关面板：内存图随关窗清空
    ui.hideTermEntry();
    expect((ui as any).entryImages).toEqual([]);
  });

  it('关联行（issue 309）：生成出内容即起跑预演 → 分析中… → 完成后就地显示；确认写入只落库不重算', async () => {
    const previews: Array<[string, string | undefined]> = [];
    const applies: Array<[string, string[]]> = [];
    let release!: (v: any) => void;
    setLinkBridge({
      backfill: async () => ({ status: 'done' as const, processed: 0, created: 0 }),
      preview: (content: string, title?: string) => {
        previews.push([content, title]);
        return new Promise((r) => { release = r; });
      },
      apply: async (path: string, picks: string[]) => { applies.push([path, picks]); return { status: 'done', created: picks.length }; },
      now: async () => ({ status: 'done', created: 0 }),
    });
    noteGen.generateTermNote.mockResolvedValueOnce('文献盒/松果体.md');
    ui.showTermEntry();
    await vi.waitFor(() => expect(document.getElementById('knowledge-term-popup')!.style.display).toBe('flex'));
    (document.getElementById('lit-term-input') as HTMLInputElement).value = '松果体';
    await (ui as any).onTermGenerate();
    // 生成出内容的那一刻就进预演（此时草稿还没落盘、也没写任何文件）
    expect(previews).toEqual([['AI 简介', '松果体']]);
    expect(noteGen.generateTermNote).not.toHaveBeenCalled();
    expect(document.getElementById('lit-term-meta-rel')!.textContent).toBe('分析中…');
    release({ status: 'done', picks: [{ path: '卡片盒/睡眠卫生.md', title: '睡眠卫生' }] });
    await vi.waitFor(() => expect(document.getElementById('lit-term-meta-rel')!.textContent).toContain('睡眠卫生'));
    // 确认写入：落盘 + 只写预演结果（apply 而非 now —— 不重跑检索与裁判）
    vault.files.set('文献盒/松果体.md', '---\ntitle: 松果体\nrelated:\n  - "[[卡片盒/睡眠卫生|睡眠卫生]]"\n---\n\n简介');
    (document.getElementById('lit-term-save') as HTMLElement).click();
    await vi.waitFor(() => expect(applies.length).toBe(1));
    expect(applies[0]).toEqual(['文献盒/松果体.md', ['卡片盒/睡眠卫生.md']]);
  });

  it('关联行：零命中 → 「暂无关联」；检索不可达 → 「检索服务不可用，延后至桌面端处理」（均由预演直接给出）', async () => {
    const bridgeOf = (preview: () => Promise<any>) => ({
      preview,
      apply: async () => ({ status: 'done' as const, created: 0 }),
      now: async () => ({ status: 'done' as const, created: 0 }),
      backfill: async () => ({ status: 'done' as const, processed: 0, created: 0 }),
    });
    setLinkBridge(bridgeOf(async () => ({ status: 'done', picks: [] })));
    ui.showTermEntry();
    await vi.waitFor(() => expect(document.getElementById('knowledge-term-popup')!.style.display).toBe('flex'));
    (document.getElementById('lit-term-input') as HTMLInputElement).value = '空命中';
    await (ui as any).onTermGenerate();
    await vi.waitFor(() => expect(document.getElementById('lit-term-meta-rel')!.textContent).toBe('暂无关联'));
    setLinkBridge(bridgeOf(async () => ({ status: 'queued' })));
    ui.showTermEntry();
    (document.getElementById('lit-term-input') as HTMLInputElement).value = '不可达';
    await (ui as any).onTermGenerate();
    await vi.waitFor(() => expect(document.getElementById('lit-term-meta-rel')!.textContent).toBe('检索服务不可用，延后至桌面端处理'));
  });

  // ==================== 术语来源（ADR-0116） ====================

  it('来源行 UI + kb 作用域：术语/添加弹层挂 .kb（纸墨皮背景修复）；URL 回车 → 外部 chip + meta 第 4 行 + 落 source', async () => {
    const termPopup = document.getElementById('knowledge-term-popup')!;
    const addPopup = document.getElementById('knowledge-add-popup')!;
    // issue 257：术语/添加弹层缺 .kb（纸墨皮变量作用域）→ var(--panel) 失效背景透明；视频窗（含历史视图）本就有 kb
    expect(termPopup.classList.contains('kb')).toBe(true);
    expect(addPopup.classList.contains('kb')).toBe(true);
    expect(document.getElementById('knowledge-video-popup')!.classList.contains('kb')).toBe(true);
    ui.showTermEntry();
    await vi.waitFor(() => expect(termPopup.style.display).toBe('flex'));
    (document.getElementById('lit-term-input') as HTMLInputElement).value = '心流';
    const srcInput = document.getElementById('lit-term-src') as HTMLInputElement;
    srcInput.value = 'https://b23.tv/abcDEF，'; // 粘贴常带中文标点——净化在落库前
    srcInput.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    const chip = document.getElementById('lit-term-src-chip')!;
    expect(chip.style.display).toBe('inline-flex');
    expect(chip.textContent).toContain('外 部');
    expect(chip.textContent).toContain('b23.tv/abcDEF');
    expect(srcInput.style.display).toBe('none'); // 输入框让位给 chip
    await (ui as any).onTermGenerate();
    await vi.waitFor(() => expect(document.getElementById('lit-term-preview')!.style.display).toBe('flex'));
    // 属性卡第 4 行「来源」：URL 已净化尾标点
    expect(document.getElementById('lit-term-meta-srcrow')!.style.display).not.toBe('none');
    expect(document.getElementById('lit-term-meta-src')!.textContent).toBe('https://b23.tv/abcDEF');
    (document.getElementById('lit-term-save') as HTMLElement).click();
    await vi.waitFor(() => expect(noteGen.generateTermNote).toHaveBeenCalled());
    expect(noteGen.generateTermNote).toHaveBeenCalledWith({
      term: '心流', summary: 'AI 简介', domain: '心理',
      source: { kind: 'external', url: 'https://b23.tv/abcDEF' },
    });
  });

  it('来源链接净化：B 站追踪参数剥除（spm_id_from/vd_source），chip/属性卡/落库均为干净 URL（issue 257 补记）', async () => {
    ui.showTermEntry();
    await vi.waitFor(() => expect(document.getElementById('knowledge-term-popup')!.style.display).toBe('flex'));
    (document.getElementById('lit-term-input') as HTMLInputElement).value = '心流';
    const srcInput = document.getElementById('lit-term-src') as HTMLInputElement;
    srcInput.value = 'https://www.bilibili.com/video/BV1awbg6XELn/?spm_id_from=333.1391.0.0&vd_source=15205b8944be621a94fb0bf0efdb81f3';
    srcInput.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    const chip = document.getElementById('lit-term-src-chip')!;
    expect(chip.style.display).toBe('inline-flex');
    expect(chip.title).toBe('https://www.bilibili.com/video/BV1awbg6XELn/');
    expect(chip.textContent).toContain('BV1awbg6XELn');
    await (ui as any).onTermGenerate();
    await vi.waitFor(() => expect(document.getElementById('lit-term-preview')!.style.display).toBe('flex'));
    expect(document.getElementById('lit-term-meta-src')!.textContent).toBe('https://www.bilibili.com/video/BV1awbg6XELn/');
    (document.getElementById('lit-term-save') as HTMLElement).click();
    await vi.waitFor(() => expect(noteGen.generateTermNote).toHaveBeenCalled());
    expect(noteGen.generateTermNote).toHaveBeenCalledWith({
      term: '心流', summary: 'AI 简介', domain: '心理',
      source: { kind: 'external', url: 'https://www.bilibili.com/video/BV1awbg6XELn/' },
    });
  });

  it('来源=内部笔记：搜索联想点选 → 「内 部」chip（title 存全路径）；✕ 清除还原输入框', async () => {
    vault.files.set('我的/心流体验.md', '正文');
    ui.showTermEntry();
    await vi.waitFor(() => expect(document.getElementById('knowledge-term-popup')!.style.display).toBe('flex'));
    const srcInput = document.getElementById('lit-term-src') as HTMLInputElement;
    srcInput.value = '心流';
    srcInput.dispatchEvent(new Event('input', { bubbles: true }));
    await vi.waitFor(() => expect(document.querySelector('.bz-popover-item')).toBeTruthy());
    const hit = Array.from(document.querySelectorAll<HTMLElement>('.bz-popover-item')).find((b) => b.textContent!.includes('心流体验'));
    expect(hit).toBeTruthy();
    hit!.click();
    const chip = document.getElementById('lit-term-src-chip')!;
    expect(chip.style.display).toBe('inline-flex');
    expect(chip.textContent).toContain('内 部');
    expect(chip.textContent).toContain('心流体验');
    expect(chip.title).toBe('我的/心流体验.md');
    (chip.querySelector('[data-term-src-clear]') as HTMLElement).click();
    expect(document.getElementById('lit-term-src-chip')!.style.display).toBe('none');
    expect(srcInput.style.display).not.toBe('none');
    expect(srcInput.value).toBe('');
  });

  it('命令入口预填：showTermEntry 带内部来源 → chip 即现 + 自动生成后 meta 行展示 + 落 source note', async () => {
    ui.showTermEntry('松果体', { kind: 'note', path: '我的/心流体验.md' });
    await vi.waitFor(() => expect(document.getElementById('knowledge-term-popup')!.style.display).toBe('flex'));
    const chip = document.getElementById('lit-term-src-chip')!;
    expect(chip.style.display).toBe('inline-flex');
    expect(chip.textContent).toContain('内 部');
    await vi.waitFor(() => expect(document.getElementById('lit-term-preview')!.style.display).toBe('flex'));
    expect(document.getElementById('lit-term-meta-src')!.textContent).toBe('心流体验');
    (document.getElementById('lit-term-save') as HTMLElement).click();
    await vi.waitFor(() => expect(noteGen.generateTermNote).toHaveBeenCalled());
    expect(noteGen.generateTermNote).toHaveBeenCalledWith({
      term: '松果体', summary: 'AI 简介', domain: '心理',
      source: { kind: 'note', path: '我的/心流体验.md' },
    });
    // 关闭后再开（按钮入口无来源）→ 来源清空，不复带上次
    ui.hideTermEntry();
    ui.showTermEntry();
    await vi.waitFor(() => expect(document.getElementById('knowledge-term-popup')!.style.display).toBe('flex'));
    expect(document.getElementById('lit-term-src-chip')!.style.display).toBe('none');
  });

  it('部壹预览：术语外部来源出可点「来源」（标题优先、openUrl 打开）；内部来源不在部壹预览展示', async () => {
    vault.files.set('文献盒/心流B.md', '---\ntitle: "心流B"\ntype: term\ndomain: "心理"\ndate: "2026-08-30 10:00:00"\nsource: "https://zhuanlan.zhihu.com/p/123"\nsourceTitle: "什么是心流"\n---\n\n正文一段。');
    vault.files.set('文献盒/术语C.md', '---\ntitle: "术语C"\ntype: term\ndomain: "数学"\ndate: "2026-08-30 10:00:00"\nsource: "[[我的/心流体验.md|心流体验]]"\n---\n\n正文。');
    ui.showMain();
    await vi.waitFor(() => expect(document.querySelectorAll('.bz-kb-lexrow').length).toBe(2));
    // 内部来源笔记：预览不展示来源块
    const rowC = Array.from(document.querySelectorAll<HTMLElement>('.bz-kb-lexrow')).find((r) => r.textContent!.includes('术语C'))!;
    rowC.click();
    await vi.waitFor(() => expect(document.querySelector('.bz-kb-ovl')!).toBeTruthy());
    expect(document.querySelector('.bz-kb-sheet')!.querySelector('[data-lit-src-url]')).toBeNull();
    (document.querySelector('.bz-kb-ovl') as HTMLElement).click(); // issue 271：点遮罩关
    // 外部来源：可点链接（标题优先显示）
    const rowB = Array.from(document.querySelectorAll<HTMLElement>('.bz-kb-lexrow')).find((r) => r.textContent!.includes('心流B'))!;
    rowB.click();
    await vi.waitFor(() => expect(document.querySelector('.bz-kb-sheet')!.querySelector('[data-lit-src-url]')).toBeTruthy());
    const link = document.querySelector('[data-lit-src-url]') as HTMLAnchorElement;
    expect(link.dataset.litSrcUrl).toBe('https://zhuanlan.zhihu.com/p/123');
    expect(link.textContent).toBe('什么是心流'); // 标题优先于 URL
    link.click();
    await vi.waitFor(() => expect(app.openUrl).toHaveBeenCalledWith('https://zhuanlan.zhihu.com/p/123'));
  });

  // ==================== 移动端主窗全屏（ADR-0116） ====================

  it('移动端：主窗挂 bz-panel-mtop 真全屏 + 头栏 ✕ 关闭出口（点 ✕ → hideMain）；桌面不渲染 ✕', async () => {
    const deskPopup = document.getElementById('knowledge-popup')!;
    expect(deskPopup.classList.contains('bz-panel-mtop')).toBe(false);
    expect(deskPopup.querySelector('.bz-kb-mclose')).toBeNull(); // 桌面态无 ✕
    ui.destroy();
    (Platform as any).isMobile = true;
    ui = new UIManager(app);
    const popup = document.getElementById('knowledge-popup')!;
    expect(popup.classList.contains('bz-panel-mtop')).toBe(true);
    ui.showMain();
    await vi.waitFor(() => expect(popup.style.display).toBe('flex'));
    const close = popup.querySelector<HTMLElement>('.bz-kb-mclose')!;
    expect(close).toBeTruthy();
    close.click();
    expect(popup.style.display).toBe('none');
    (Platform as any).isMobile = false;
  });

  // ==================== 设置 schema / ESC ====================

  it('knowledgeSettingsSchema：五组（目录与分类含文献/图版/视频/卡片/领域词表、自动关联、视频处理、维护）+ 清空历史回调', async () => {
    const schema = knowledgeSettingsSchema();
    // 「外部工具」组 issue 462 回归（Python/ffmpeg/ffprobe 三行升格域无关键位，脸谱共用）；
    // 原「工具」组 2026-09-16 移除的其余行（Whisper 档位走 AI 面板、缓存两键）仍不暴露
    expect(schema.groups.map((g) => g.name)).toEqual(['外观', '目录与分类', '自动关联', '视频处理', '维护']);
    const dirRows = schema.groups[1].rows.map((r) => (r as any).binding?.key);
    // issue 571：视频目录行归入目录组并露出卡片文件夹（图版与视频空值都跟随它）；主题盒仍隐藏
    expect(dirRows).toEqual([
      'knowledgeDirectory', 'knowledgeImageFolder', 'knowledgeOutputDir',
      'knowledgeCardboxDirectory', 'knowledgeDomainList',
    ]);
    expect(dirRows).not.toContain('knowledgeTopicDirectory');
    expect((schema.groups[1].rows[0] as any).binding.key).toBe('knowledgeDirectory');
    // issue 313：图版图片目录可配，空值时 chips 区显示实际生效目录（同书库 fallbackValue 先例）
    const imgRow = schema.groups[1].rows.find((r) => (r as any).binding?.key === 'knowledgeImageFolder') as any;
    expect(imgRow.type).toBe('path');
    expect(typeof imgRow.fallbackValue).toBe('function');
    expect(imgRow.fallbackValue()).toBe('文献盒/assets'); // note-gen 在本文件被 mock：这里验的是接线
    // issue 571：视频目录行也在同一组，空值时显示按卡片盒算出的落点，视频处理组不再重复这一行
    const videoRow = schema.groups[1].rows.find((r) => (r as any).binding?.key === 'knowledgeOutputDir') as any;
    expect(videoRow.type).toBe('path');
    expect(videoRow.fallbackValue()).toBe('文献盒/media');
    const videoGroupRows = schema.groups.find((g) => g.name === '视频处理')!.rows.map((r) => (r as any).binding?.key);
    expect(videoGroupRows).not.toContain('knowledgeOutputDir');
  });

  it('「自动关联」组（ADR-0141 §1/§2）：七行绑定 linkAgent* 键，且没有「关联范围」行', () => {
    const schema = knowledgeSettingsSchema();
    const group = schema.groups.find((g) => g.name === '自动关联')!;
    expect(group).toBeTruthy();
    const rows = group.rows as any[];
    // 总开关 + 六条明细（顺序即面板顺序）
    expect(rows[0].type).toBe('toggle');
    expect(rows[0].name).toBe('自动关联');
    expect(rows[0].binding.get()).toBe(true); // 缺省开语义（键缺失视为开）
    const names = rows.map((r) => r.name);
    expect(names).toEqual(['自动关联', '单篇候选数量 TopK', '每篇关联上限', '候选相似度下限', '完成通知', '失效关联自动清理', '已有关联不再建链']);
    // 明细绑定的是第二大脑那七个键里的七个（键名不改，ADR-0141 §7；下限键为 issue 330/ADR-0146 新增）
    const boundKeys = rows.slice(1).map((r) => r.binding?.key ?? r.binding?.get?.toString() ?? '');
    expect(boundKeys.length).toBe(6);
    for (const r of rows.slice(1)) expect(r.isChild).toBe(true);
    // 范围恒为三个盒子，不再有范围行（ADR-0141 §2）
    expect(names).not.toContain('关联范围');
  });

  it('ESC 分层：术语 → 视频 → 主面板 逐层关；历史视图先退回队列', async () => {
    ui.showMain();
    await vi.waitFor(() => expect(document.getElementById('knowledge-popup')!.style.display).toBe('flex'));
    ui.showVideoTasks();
    await vi.waitFor(() => expect(document.getElementById('knowledge-video-popup')!.style.display).toBe('flex'));
    ui.showTermEntry();
    await vi.waitFor(() => expect(document.getElementById('knowledge-term-popup')!.style.display).toBe('flex'));
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(document.getElementById('knowledge-term-popup')!.style.display).toBe('none');
    expect(document.getElementById('knowledge-video-popup')!.style.display).toBe('flex');
    // 面板内历史视图：一次 ESC 退回处理队列，面板不关
    ui.showHistory();
    await vi.waitFor(() => expect((document.getElementById('lit-btn-video-back') as HTMLElement).style.display).not.toBe('none'));
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(document.getElementById('knowledge-video-popup')!.style.display).toBe('flex');
    await vi.waitFor(() => expect((document.getElementById('lit-btn-video-back') as HTMLElement).style.display).toBe('none'));
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(document.getElementById('knowledge-video-popup')!.style.display).toBe('none');
    expect(document.getElementById('knowledge-popup')!.style.display).toBe('flex');
  });

  // ==================== issue 291：确认框随纸墨皮 ====================

  it('三处确认框都传 className: kb bz-kb-flow-dialog（中止批量 / 删除任务 / 清空历史）', async () => {
    // 本文件把 src/core/flow-dialog mock 掉了（无真实 popup DOM），故这里断言调用通道的
    // className 实参（漏传即回归）；popup.classList 与样式规则由 tests/knowledge/skin.test.ts
    // 的源文本断言覆盖。
    const flow = openFlowDialog as unknown as ReturnType<typeof vi.fn>;
    flow.mockClear();

    (BatchRunner as any).running = true;
    await (ui as any).onAbortBatch();
    (BatchRunner as any).running = false;
    await (ui as any).confirmDelete({ id: 'task-x' });
    await (ui as any).confirmClearHistory();

    expect(flow).toHaveBeenCalledTimes(3);
    for (const call of flow.mock.calls) {
      // 'kb' = 纸墨变量作用域（弹窗挂 body 后 var(--panel) 失效即透明底，issue 257 事故）
      expect(call[0]).toMatchObject({ className: 'kb bz-kb-flow-dialog' });
      // 主干契约不破：双动作结构（含 danger 标记）不因皮肤类改动
      expect(call[0].actions).toHaveLength(2);
    }
  });

// ==================== 录入面板关闭二次确认 + 生成后开笔记（issue 326） ====================

describe('录入面板关闭二次确认 + 生成后开笔记（issue 326）', () => {
  /** 造一张可被收图链路收下的图片 File（同图版录入段口径：字节不参与断言，MIME 合法即可） */
  function pngFile(name = 'plate.png', type = 'image/png') {
    return new File([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])], name, { type });
  }
  function pressEsc(): void {
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  }

  it('段落态有文字 → ESC 触发风格化确认（统一壳 + 知识盒域皮 className），确认后面板收起', async () => {
    (openFlowDialog as any).mockClear();
    ui.showPassageEntry();
    await vi.waitFor(() => expect(document.getElementById('knowledge-term-popup')!.style.display).toBe('flex'));
    (document.getElementById('lit-passage-input') as HTMLTextAreaElement).value = '一段没写入的文字';
    pressEsc();
    expect(openFlowDialog).toHaveBeenCalledWith(expect.objectContaining({
      message: '段落还没生成写入，关闭后将丢失',
      className: 'kb bz-kb-flow-dialog', // ADR-0125 域皮：'kb' token 作用域 + 域弹窗类
    }));
    await vi.waitFor(() => expect(document.getElementById('knowledge-term-popup')!.style.display).toBe('none'));
  });

  it('干净态（没动输入）ESC 直关，不打扰', async () => {
    (openFlowDialog as any).mockClear();
    ui.showPassageEntry();
    await vi.waitFor(() => expect(document.getElementById('knowledge-term-popup')!.style.display).toBe('flex'));
    pressEsc();
    expect(openFlowDialog).not.toHaveBeenCalled();
    expect(document.getElementById('knowledge-term-popup')!.style.display).toBe('none');
  });

  it('图版有内存图片 → 关闭确认，文案按态给「图片」；清图后直关', async () => {
    (openFlowDialog as any).mockClear();
    ui.showImageEntry();
    await vi.waitFor(() => expect(document.getElementById('knowledge-term-popup')!.style.display).toBe('flex'));
    await (ui as any).acceptImageFiles([pngFile()]);
    pressEsc();
    expect(openFlowDialog).toHaveBeenCalledWith(expect.objectContaining({
      message: '图片还没生成写入，关闭后将丢失',
    }));
    await vi.waitFor(() => expect(document.getElementById('knowledge-term-popup')!.style.display).toBe('none'));
    // 重开清掉图 → 干净态直关
    (openFlowDialog as any).mockClear();
    ui.showImageEntry();
    await vi.waitFor(() => expect(document.getElementById('knowledge-term-popup')!.style.display).toBe('flex'));
    pressEsc();
    expect(openFlowDialog).not.toHaveBeenCalled();
    expect(document.getElementById('knowledge-term-popup')!.style.display).toBe('none');
  });

  it('生成中关面板也算脏（termGenerating）→ 确认后才丢', async () => {
    (openFlowDialog as any).mockClear();
    noteGen.generatePassageDraft.mockReturnValue(new Promise(() => {})); // 挂起的生成
    ui.showPassageEntry();
    await vi.waitFor(() => expect(document.getElementById('knowledge-term-popup')!.style.display).toBe('flex'));
    (document.getElementById('lit-passage-input') as HTMLTextAreaElement).value = '生成中的段落';
    (document.getElementById('lit-term-generate') as HTMLElement).click();
    await vi.waitFor(() => expect((ui as any).termGenerating).toBe(true));
    pressEsc();
    expect(openFlowDialog).toHaveBeenCalled();
    await vi.waitFor(() => expect(document.getElementById('knowledge-term-popup')!.style.display).toBe('none'));
  });

  it('确认写入成功 → 面板关 + 直接打开生成的笔记（openFile 收到生成路径）', async () => {
    vault.files.set('文献盒/自动标题.md', noteMd({ title: '自动标题', type: 'passage' }));
    ui.showPassageEntry();
    await vi.waitFor(() => expect(document.getElementById('knowledge-term-popup')!.style.display).toBe('flex'));
    (document.getElementById('lit-passage-input') as HTMLTextAreaElement).value = '一段关于城市化的文字。';
    await (ui as any).onTermGenerate();
    (document.getElementById('lit-term-save') as HTMLElement).click();
    await vi.waitFor(() => expect(openFile).toHaveBeenCalledWith(expect.objectContaining({ path: '文献盒/自动标题.md' })));
    expect(document.getElementById('knowledge-term-popup')!.style.display).toBe('none');
  });

  // ==================== issue 329：逐图描述 / 录入预填 / onCreated / 预览直达 ====================

  it('图版逐图描述（ADR-0145）：每图一框 → 输入进内存 → 读图 prompt 带图注 → 落盘带 desc；删图连描述一起没', async () => {
    ui.showImageEntry();
    const popup = document.getElementById('knowledge-term-popup')!;
    await vi.waitFor(() => expect(popup.style.display).toBe('flex'));
    await (ui as any).acceptImageFiles([pngFile('a.png'), pngFile('b.png')]);
    // 每张图一个描述框（≤9 张逐张对应，单图即一框）
    let inputs = Array.from(document.querySelectorAll<HTMLInputElement>('[data-lit-image-desc]'));
    expect(inputs).toHaveLength(2);
    inputs[0].value = '窗外的树';
    inputs[0].dispatchEvent(new Event('input', { bubbles: true }));
    expect((ui as any).entryImages[0].desc).toBe('窗外的树');
    expect((ui as any).entryImages[1].desc).toBe('');
    // 读图：描述列表按位随 data URL 一起投给 AI
    await (ui as any).onTermGenerate();
    expect(noteGen.generateImageDraft).toHaveBeenCalledWith(expect.any(Array), ['窗外的树', ''], expect.anything());
    // 确认写入：desc 原样交给 note-gen（语法分叉由 note-gen 负责）
    (document.getElementById('lit-term-save') as HTMLElement).click();
    await vi.waitFor(() => expect(noteGen.generateImageNote).toHaveBeenCalled());
    expect(noteGen.generateImageNote.mock.calls[0][0].images.map((im: any) => im.desc)).toEqual(['窗外的树', '']);
    // 重开面板即全新态：描述一并清空
    ui.showImageEntry();
    await vi.waitFor(() => expect(popup.style.display).toBe('flex'));
    expect((ui as any).entryImages).toEqual([]);
    // 删图连描述一起没；加图作废旧草稿时其余描述跨重绘保留
    await (ui as any).acceptImageFiles([pngFile('c.png'), pngFile('d.png')]);
    inputs = Array.from(document.querySelectorAll<HTMLInputElement>('[data-lit-image-desc]'));
    inputs[0].value = '第一张图注';
    inputs[0].dispatchEvent(new Event('input', { bubbles: true }));
    inputs[1].value = '第二张图注';
    inputs[1].dispatchEvent(new Event('input', { bubbles: true }));
    (document.querySelector('[data-lit-image-remove="0"]') as HTMLElement).click();
    expect((ui as any).entryImages).toHaveLength(1);
    expect((ui as any).entryImages[0].desc).toBe('第二张图注'); // 第 0 张连描述一起没，第 1 张补位保留
    expect(document.querySelector<HTMLInputElement>('[data-lit-image-desc]')!.value).toBe('第二张图注');
    // 描述框点击不冒泡到拖入区（点框写字不会顺手弹文件选择器）
    const fileInput = document.getElementById('lit-image-file') as HTMLInputElement;
    const clickSpy = vi.spyOn(fileInput, 'click');
    document.querySelector<HTMLInputElement>('[data-lit-image-desc]')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(clickSpy).not.toHaveBeenCalled();
  });

  it('图版预填（issue 329）：showImageEntry opts.images data URL 进内存（同构校验跳过非法 + 9 张上限）', async () => {
    const bytes = [137, 80, 78, 71, 13, 10, 26, 10];
    let bin = '';
    for (const b of bytes) bin += String.fromCharCode(b);
    const pngDataUrl = 'data:image/png;base64,' + btoa(bin);
    ui.showImageEntry(undefined, { images: [pngDataUrl, 'data:image/svg+xml;base64,AAAA', '不是 data URL'] });
    const popup = document.getElementById('knowledge-term-popup')!;
    await vi.waitFor(() => expect(popup.style.display).toBe('flex'));
    await vi.waitFor(() => expect(thumbs()).toHaveLength(1)); // svg / 非 data URL 静默跳过
    expect(thumbs()[0].src).toBe(pngDataUrl);
    expect(getNoticeMessages().join('\n')).toContain('只支持 PNG / JPEG / GIF / WebP 图片');
    // 上限同构：一次喂 12 张 → 收 9 张 + 一次提示
    clearNotices();
    ui.showImageEntry(undefined, { images: Array.from({ length: 12 }, () => pngDataUrl) });
    await vi.waitFor(() => expect(thumbs()).toHaveLength(9));
    expect(getNoticeMessages().join('\n')).toContain('一次最多放 9 张图');
  });

  it('onCreated（issue 329）：写入成功回调 notePath 且**不自动打开笔记**；写入失败不回调', async () => {
    const onCreated = vi.fn();
    ui.showImageEntry(undefined, { onCreated });
    await vi.waitFor(() => expect(document.getElementById('knowledge-term-popup')!.style.display).toBe('flex'));
    await (ui as any).acceptImageFiles([pngFile('a.png')]);
    await (ui as any).onTermGenerate();
    (document.getElementById('lit-term-save') as HTMLElement).click();
    await vi.waitFor(() => expect(onCreated).toHaveBeenCalledWith('文献盒/自动图题.md'));
    expect(openFile).not.toHaveBeenCalled(); // ADR-0144 工具框流程：不自动打开
    expect(document.getElementById('knowledge-term-popup')!.style.display).toBe('none');
    // 失败路径：note-gen 抛错 → 通知生成失败、面板保留、onCreated 不触发
    const onCreated2 = vi.fn();
    noteGen.generateImageNote.mockRejectedValueOnce(new Error('磁盘已满'));
    ui.showImageEntry(undefined, { onCreated: onCreated2 });
    await vi.waitFor(() => expect(document.getElementById('knowledge-term-popup')!.style.display).toBe('flex'));
    await (ui as any).acceptImageFiles([pngFile('b.png')]);
    await (ui as any).onTermGenerate();
    (document.getElementById('lit-term-save') as HTMLElement).click();
    await vi.waitFor(() => expect(getNoticeMessages().join('\n')).toContain('生成失败'));
    expect(onCreated2).not.toHaveBeenCalled();
  });

  it('预填 term 命中重名（ADR-0143 继承，issue 329）：确认写入拒写、onCreated 不触发（剪藏本预填同样生效）', async () => {
    noteGen.findDuplicateTermNote.mockReturnValueOnce('文献盒/黑洞.md');
    const onCreated = vi.fn();
    ui.showTermEntry('黑洞', { kind: 'external', url: 'https://x.com/a' }, { onCreated });
    const popup = document.getElementById('knowledge-term-popup')!;
    await vi.waitFor(() => expect(popup.style.display).toBe('flex'));
    await vi.waitFor(() => expect(document.getElementById('lit-term-preview')!.style.display).toBe('flex')); // 预填自动生成完成
    (document.getElementById('lit-term-save') as HTMLElement).click();
    await new Promise((r) => setTimeout(r, 10));
    expect(noteGen.generateTermNote).not.toHaveBeenCalled();
    expect(onCreated).not.toHaveBeenCalled();
    expect(getNoticeMessages().join('\n')).toContain('已存在同名文献笔记');
    expect(popup.style.display).toBe('flex'); // 面板保留，改名即可重试
  });

  it('来源预填带 title（issue 329）：不重复抓页面标题；无 title 才走抓取', async () => {
    (requestUrl as any).mockClear();
    ui.showTermEntry('词', { kind: 'external', url: 'https://x.com/a', title: '已有标题' });
    await vi.waitFor(() => expect(document.getElementById('knowledge-term-popup')!.style.display).toBe('flex'));
    await new Promise((r) => setTimeout(r, 20));
    expect(requestUrl).not.toHaveBeenCalled();
    expect(document.getElementById('lit-term-src-chip')!.textContent).toContain('已有标题');
    // 无 title：照旧异步抓（requestUrl 发出）
    ui.showTermEntry('词二', { kind: 'external', url: 'https://x.com/b' });
    await vi.waitFor(() => expect(requestUrl).toHaveBeenCalled());
  });

  it('openPreviewByPath（issue 329）：按 path 直达文献预览——主面板不出场落独立宿主，ADR-0122 渲染入口照走', async () => {
    vault.files.set('文献盒/手稿.md', noteMd({ title: '手稿', type: 'image', domain: '自然', body: '解读正文与图片。' }));
    const ok = await ui.openPreviewByPath('文献盒/手稿.md');
    expect(ok).toBe(true);
    const ovl = document.querySelector('.bz-kb-ovl') as HTMLElement;
    expect(ovl).toBeTruthy();
    expect(ovl.parentElement!.className).toContain('bz-kb-sheet-host'); // 主窗未显示 → 独立宿主
    expect(document.getElementById('knowledge-popup')!.style.display).not.toBe('flex'); // 主面板不出场
    expect(ovl.textContent).toContain('手稿');
    await vi.waitFor(() => expect(ovl.textContent).toContain('解读正文与图片。')); // 正文经 MarkdownRenderer 渲染
    expect(mockMarkdownRenderer.render).toHaveBeenCalledWith(expect.anything(), '解读正文与图片。', expect.anything(), '文献盒/手稿.md', expect.anything());
    // 点外关闭：弹层与独立宿主一并撤除
    ovl.click();
    expect(document.querySelector('.bz-kb-ovl')).toBeNull();
    expect(document.querySelector('.bz-kb-sheet-host')).toBeNull();
  });

  it('openPreviewByPath：不在文献目录 / 缺文件 / 非 md → false（不落弹层）', async () => {
    vault.files.set('别的目录/笔记.md', noteMd({ title: '别家笔记' }));
    expect(await ui.openPreviewByPath('别的目录/笔记.md')).toBe(false);
    expect(await ui.openPreviewByPath('文献盒/不存在.md')).toBe(false);
    expect(await ui.openPreviewByPath('')).toBe(false);
    expect(document.querySelector('.bz-kb-ovl')).toBeNull();
  });

  it('影像录入：输入过链接 → ESC 确认（文案「影像信息还没保存」）；纯打开未动 → ESC 直关', async () => {
    (openFlowDialog as any).mockClear();
    ui.showAddDialog();
    await vi.waitFor(() => expect(document.getElementById('knowledge-add-popup')!.style.display).toBe('flex'));
    const url = document.getElementById('lit-add-url') as HTMLInputElement;
    url.value = 'https://www.bilibili.com/video/BV1xx411c7mD';
    url.dispatchEvent(new Event('input', { bubbles: true }));
    pressEsc();
    expect(openFlowDialog).toHaveBeenCalledWith(expect.objectContaining({
      message: '影像信息还没保存，关闭后将丢失',
      className: 'kb bz-kb-flow-dialog',
    }));
    await vi.waitFor(() => expect(document.getElementById('knowledge-add-popup')!.style.display).toBe('none'));
    // 编辑态打开（带任务回填）但用户没动 → 直关：自动重抓程序化改值不打脏标（issue 326 事件打标口径）
    (openFlowDialog as any).mockClear();
    ui.showAddDialog({ id: 't1', url: 'https://www.bilibili.com/video/BV1xx411c7mD' });
    await vi.waitFor(() => expect(document.getElementById('knowledge-add-popup')!.style.display).toBe('flex'));
    pressEsc();
    expect(openFlowDialog).not.toHaveBeenCalled();
    expect(document.getElementById('knowledge-add-popup')!.style.display).toBe('none');
  });

  // ==================== 关联行三改：确认不动行 / 分析不锁按钮 / 中断与后台（issue 327） ====================

  it('确认写入不动关联行（issue 327）：预演落地后行显示关联名，写入全程不回退 loading', async () => {
    const applies: Array<[string, string[]]> = [];
    setLinkBridge({
      backfill: async () => ({ status: 'done' as const, processed: 0, created: 0 }),
      preview: async () => ({ status: 'done' as const, picks: [{ path: '卡片盒/睡眠卫生.md', title: '睡眠卫生' }] }),
      apply: async (p: string, picks: string[]) => { applies.push([p, picks]); return { status: 'done' as const, created: picks.length }; },
      now: async () => ({ status: 'done' as const, created: 0 }),
    });
    noteGen.generateTermNote.mockResolvedValueOnce('文献盒/松果体.md');
    ui.showTermEntry();
    await vi.waitFor(() => expect(document.getElementById('knowledge-term-popup')!.style.display).toBe('flex'));
    (document.getElementById('lit-term-input') as HTMLInputElement).value = '褪黑素';
    await (ui as any).onTermGenerate();
    await vi.waitFor(() => expect(document.getElementById('lit-term-meta-rel')!.textContent).toContain('睡眠卫生'));
    (document.getElementById('lit-term-save') as HTMLElement).click();
    // 同步断言：行文本立刻原样——不被打回「分析中…」（326 之前的误导性回退已退役）
    expect(document.getElementById('lit-term-meta-rel')!.textContent).toContain('睡眠卫生');
    await vi.waitFor(() => expect(applies).toEqual([['文献盒/松果体.md', ['卡片盒/睡眠卫生.md']]]));
  });

  it('分析中确认写入（issue 541）：面板立关 + 笔记照开 + 在途那一轮被接住（不重跑）', async () => {
    vault.files.set('文献盒/松果体.md', noteMd({ title: '松果体' }));
    const applies: Array<[string, string[]]> = [];
    const signals: Array<AbortSignal | undefined> = [];
    let releasePreview!: (v: any) => void;
    setLinkBridge({
      backfill: async () => ({ status: 'done' as const, processed: 0, created: 0 }),
      preview: (_c: string, _t: string | undefined, opts?: { signal?: AbortSignal }) => {
        signals.push(opts?.signal);
        return new Promise((r) => { releasePreview = r; });
      },
      apply: async (p: string, picks: string[]) => { applies.push([p, picks]); return { status: 'done' as const, created: picks.length }; },
      now: async () => ({ status: 'done' as const, created: 0 }),
    });
    noteGen.generateTermNote.mockResolvedValueOnce('文献盒/松果体.md');
    ui.showTermEntry();
    await vi.waitFor(() => expect(document.getElementById('knowledge-term-popup')!.style.display).toBe('flex'));
    (document.getElementById('lit-term-input') as HTMLInputElement).value = '褪黑素';
    await (ui as any).onTermGenerate(); // 预演挂起 = 分析中；按钮不锁 → 确认写入可点
    (document.getElementById('lit-term-save') as HTMLElement).click();
    // 面板不等分析：立关 + 笔记照开
    await vi.waitFor(() => expect(document.getElementById('knowledge-term-popup')!.style.display).toBe('none'));
    expect(openFile).toHaveBeenCalledWith(expect.objectContaining({ path: '文献盒/松果体.md' }));
    // issue 541：在途那一轮**不再作废、也不再重起**——它被接住，出结果直接落进刚落盘的笔记
    expect(signals[0]?.aborted).toBe(false);
    expect(signals.length).toBe(1);
    releasePreview({ status: 'done', picks: [{ path: '卡片盒/睡眠卫生.md', title: '睡眠卫生' }] });
    await vi.waitFor(() => expect(applies).toEqual([['文献盒/松果体.md', ['卡片盒/睡眠卫生.md']]]));
    await vi.waitFor(() => expect(getNoticeMessages().join('\n')).toContain('知识盒关联：已写入 1 条关联'));
    expect(getNoticeMessages().join('\n')).not.toContain('后台分析中'); // 没有第二条命，也就没有"重起"这一步
  });

  it('issue 541：没点确认就关面板 → 在途预演照旧作废（abort 只让给「内容变了」与「明确放弃」）', async () => {
    const signals: Array<AbortSignal | undefined> = [];
    setLinkBridge({
      backfill: async () => ({ status: 'done' as const, processed: 0, created: 0 }),
      preview: (_c: string, _t: string | undefined, opts?: { signal?: AbortSignal }) => {
        signals.push(opts?.signal);
        return new Promise(() => {});
      },
      apply: async (_p: string, picks: string[]) => ({ status: 'done' as const, created: picks.length }),
      now: async () => ({ status: 'done' as const, created: 0 }),
    });
    ui.showTermEntry();
    await vi.waitFor(() => expect(document.getElementById('knowledge-term-popup')!.style.display).toBe('flex'));
    (document.getElementById('lit-term-input') as HTMLInputElement).value = '褪黑素';
    await (ui as any).onTermGenerate();
    expect(signals.length).toBe(1);
    ui.hideTermEntry(); // 关窗但没点确认 = 明确放弃
    expect(signals[0]?.aborted).toBe(true);
  });

  it('issue 541：被接住的那一轮抛错 → 由通知收口（面板已关，不回写关联行）', async () => {
    let rejectPreview!: (e: unknown) => void;
    setLinkBridge({
      backfill: async () => ({ status: 'done' as const, processed: 0, created: 0 }),
      preview: () => new Promise((_r, rej) => { rejectPreview = rej; }),
      apply: async (_p: string, picks: string[]) => ({ status: 'done' as const, created: picks.length }),
      now: async () => ({ status: 'done' as const, created: 0 }),
    });
    noteGen.generateTermNote.mockResolvedValueOnce('文献盒/松果体.md');
    ui.showTermEntry();
    await vi.waitFor(() => expect(document.getElementById('knowledge-term-popup')!.style.display).toBe('flex'));
    (document.getElementById('lit-term-input') as HTMLInputElement).value = '褪黑素';
    await (ui as any).onTermGenerate();
    (document.getElementById('lit-term-save') as HTMLElement).click();
    await vi.waitFor(() => expect(document.getElementById('knowledge-term-popup')!.style.display).toBe('none'));
    rejectPreview(new Error('网络断了'));
    await vi.waitFor(() => expect(getNoticeMessages().join('\n')).toContain('知识盒关联失败：网络断了'));
    expect(document.getElementById('lit-term-meta-rel')!.textContent).toBe('—'); // 面板已关：关联行不被回写成「关联失败」
  });

  it('建议 5：属性行点一下才变可编辑（回车提交 / ESC 放弃）；关联行 idle 不显示、chip 可点掉且不可恢复', async () => {
    const applies: Array<[string, string[]]> = [];
    setLinkBridge({
      backfill: async () => ({ status: 'done' as const, processed: 0, created: 0 }),
      preview: async () => ({
        status: 'done' as const,
        picks: [
          { path: '卡片盒/睡眠卫生.md', title: '睡眠卫生' },
          { path: '卡片盒/昼夜节律.md', title: '昼夜节律' },
        ],
      }),
      apply: async (p: string, picks: string[]) => { applies.push([p, picks]); return { status: 'done' as const, created: picks.length }; },
      now: async () => ({ status: 'done' as const, created: 0 }),
    });
    // 草稿**挂起**（不 resolve）：这样才观察得到「关联还没开跑」那一瞬的界面
    let releaseDraft!: (v: any) => void;
    noteGen.generatePassageDraft.mockImplementationOnce(() => new Promise((r) => { releaseDraft = r; }));
    ui.showPassageEntry('一段关于睡眠的文字');
    await vi.waitFor(() => expect(document.getElementById('knowledge-term-popup')!.style.display).toBe('flex'));

    // 关联行 idle：草稿未到、关联尚未开跑 → 整行不显示（不再挂一行假的「—」）
    expect((document.getElementById('lit-term-meta-relrow') as HTMLElement).style.display).toBe('none');

    // 放行草稿（段落预填即自动生成，三态统一）→ 标题落值、关联开跑后行出现且候选变 chip
    releaseDraft({ title: 'AI 给的标题', summary: '整理后的正文。', domain: '生理' });
    await vi.waitFor(() => expect(document.getElementById('lit-entry-meta-title')!.textContent).toBe('AI 给的标题'));
    expect((ui as any).termPreview?.title).toBe('AI 给的标题');
    await vi.waitFor(() => expect(document.querySelectorAll('.bz-lit-rel-chip').length).toBe(2));
    expect((document.getElementById('lit-term-meta-relrow') as HTMLElement).style.display).not.toBe('none');

    // 点掉第一条：只剩一条，且面板不给恢复入口
    (document.querySelector('[data-rel-drop="0"]') as HTMLElement).click();
    expect(document.querySelectorAll('.bz-lit-rel-chip').length).toBe(1);
    expect(document.getElementById('lit-term-meta-rel')!.textContent).toContain('昼夜节律');
    expect(document.getElementById('lit-term-meta-rel')!.textContent).not.toContain('睡眠卫生');

    // 标题：点一下才变输入框；ESC = 放弃（恢复 AI 值）
    (document.getElementById('lit-entry-meta-title') as HTMLElement).click();
    const escInput = document.querySelector('.bz-lit-term-meta-edit') as HTMLInputElement;
    expect(escInput).toBeTruthy();
    expect(escInput.value).toBe('AI 给的标题');
    escInput.value = '放弃掉的值';
    escInput.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await vi.waitFor(() => expect(document.getElementById('lit-entry-meta-title')!.textContent).toBe('AI 给的标题'));

    // 再改一次并回车提交
    (document.getElementById('lit-entry-meta-title') as HTMLElement).click();
    const okInput = document.querySelector('.bz-lit-term-meta-edit') as HTMLInputElement;
    expect(okInput).toBeTruthy();
    expect(okInput.value).toBe('AI 给的标题'); // 二次进入拿到的是新输入框（ESC 那次已撤）
    okInput.value = '我改的标题';
    okInput.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect((ui as any).termPreview?.title).toBe('我改的标题');
    await vi.waitFor(() => expect(document.getElementById('lit-entry-meta-title')!.textContent).toBe('我改的标题'));

    // 领域同样可就地编辑
    (document.getElementById('lit-term-meta-domain') as HTMLElement).click();
    const dInput = document.querySelector('.bz-lit-term-meta-edit') as HTMLInputElement;
    dInput.value = '睡眠医学';
    dInput.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await vi.waitFor(() => expect(document.getElementById('lit-term-meta-domain')!.textContent).toBe('睡眠医学'));

    // 落盘 = 所见即所得：用户改过的标题与领域进笔记；关联只带没被点掉的那条
    noteGen.generatePassageNote.mockResolvedValueOnce('文献盒/我改的标题.md');
    (document.getElementById('lit-term-save') as HTMLElement).click();
    await vi.waitFor(() => expect(noteGen.generatePassageNote).toHaveBeenCalled());
    expect(noteGen.generatePassageNote.mock.calls.at(-1)![0]).toMatchObject({ title: '我改的标题', domain: '睡眠医学' });
    await vi.waitFor(() => expect(applies).toEqual([['文献盒/我改的标题.md', ['卡片盒/昼夜节律.md']]]));
  });

  // ============ 列表行右键菜单（桌面）/ 长按抽屉（移动）（2026-10-26） ============

  /** 对某行触发右键（桌面路径） */
  const rightClick = (row: HTMLElement): MouseEvent => {
    const ev = new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 20, clientY: 30 });
    row.dispatchEvent(ev);
    return ev;
  };
  const menuLabels = (): Array<string | null> =>
    Array.from(document.querySelectorAll('.bz-item-menu .bz-item-menu-label')).map((x) => x.textContent);
  const sheetLabels = (): Array<string | null> =>
    Array.from(document.querySelectorAll('.bz-item-sheet .bz-item-sheet-label')).map((x) => x.textContent);
  /** 点菜单里的某一项（按文案找） */
  const clickMenuItem = (text: string): void => {
    const btn = Array.from(document.querySelectorAll<HTMLElement>('.bz-item-menu-item'))
      .find((b) => (b.textContent || '').includes(text));
    expect(btn, `菜单里应有「${text}」`).toBeTruthy();
    btn!.click();
  };

  it('列表右键菜单（桌面）：打开笔记 / 添加来源 / 改领域 / 重跑关联 / 删除；并拦掉原生右键菜单', async () => {
    vault.files.set('文献盒/术语B.md', noteMd({ title: '术语B', type: 'term', domain: '数学' }));
    ui.showMain();
    await vi.waitFor(() => expect(document.querySelectorAll('.bz-kb-lexrow').length).toBe(1));
    const row = document.querySelector('.bz-kb-lexrow[data-kb-act=lit-peek]') as HTMLElement;
    const ev = rightClick(row);
    await vi.waitFor(() => expect(document.querySelector('.bz-item-menu')).toBeTruthy());
    expect(ev.defaultPrevented).toBe(true); // 原生右键菜单被拦掉，出的是域内跟手菜单
    // 皮肤类必须带上：core 基线是 Obsidian 主题白底，只有 .bz-kb-menu 才换纸墨材质
    expect(document.querySelector('.bz-item-menu')!.classList.contains('bz-kb-menu')).toBe(true);
    expect(document.querySelector('.bz-item-menu')!.classList.contains('kb')).toBe(true);
    // 无来源 → 只出「添加来源」，绝不与「删除来源」并列
    expect(menuLabels()).toEqual(['打开笔记', '添加来源', '改领域', '重跑关联', '删除']);
    expect(menuLabels()).not.toContain('删除来源');
  });

  it('有来源的行：菜单只出「删除来源」（与添加互斥）；确认框亮出来源并连带摘掉 sourceTitle', async () => {
    vault.files.set('文献盒/带源.md', noteMd({
      title: '带源', type: 'term', domain: '物理',
      source: 'https://example.com/x', sourceTitle: '外链标题',
    }));
    ui.showMain();
    await vi.waitFor(() => expect(document.querySelectorAll('.bz-kb-lexrow').length).toBe(1));
    rightClick(document.querySelector('.bz-kb-lexrow[data-kb-act=lit-peek]') as HTMLElement);
    await vi.waitFor(() => expect(document.querySelector('.bz-item-menu')).toBeTruthy());
    expect(menuLabels()).toEqual(['打开笔记', '删除来源', '改领域', '重跑关联', '删除']);
    expect(menuLabels()).not.toContain('添加来源');

    clickMenuItem('删除来源');
    await vi.waitFor(() => expect(flowDialog.openFlowDialog).toHaveBeenCalled());
    const opts = flowDialog.openFlowDialog.mock.calls.at(-1)![0];
    expect(opts.title).toBe('删除来源');
    expect(opts.message).toContain('外链标题'); // 桌面菜单里看不到来源，确认框负责亮出来
    await vi.waitFor(() => {
      const text = vault.files.get('文献盒/带源.md')!;
      expect(text).not.toContain('source:');
      expect(text).not.toContain('sourceTitle:');
    });
    expect(vault.files.get('文献盒/带源.md')).toContain('domain: "物理"'); // 其余属性零扰动
  });

  it('添加来源（外链）：不转签直接保存也认——URL 净化落 source、页面标题清洗落 sourceTitle', async () => {
    const reqMock = requestUrl as ReturnType<typeof vi.fn>;
    reqMock.mockResolvedValue(httpResp(200, '<html><head><title>一篇文章 - 知乎</title></head><body></body></html>'));
    vault.files.set('文献盒/术语B.md', noteMd({ title: '术语B', type: 'term', domain: '数学' }));
    ui.showMain();
    await vi.waitFor(() => expect(document.querySelectorAll('.bz-kb-lexrow').length).toBe(1));
    rightClick(document.querySelector('.bz-kb-lexrow[data-kb-act=lit-peek]') as HTMLElement);
    await vi.waitFor(() => expect(document.querySelector('.bz-item-menu')).toBeTruthy());
    clickMenuItem('添加来源');
    await vi.waitFor(() => expect(document.getElementById('kb-src-input')).toBeTruthy());
    (document.getElementById('kb-src-input') as HTMLInputElement).value = 'https://example.com/a?utm_source=x&id=7';
    (document.querySelector('[data-edit="ok"]') as HTMLElement).click();
    await vi.waitFor(() => {
      const text = vault.files.get('文献盒/术语B.md')!;
      expect(text).toContain('source: "https://example.com/a?id=7"'); // utm_* 剥掉、内容参数保留
      expect(text).toContain('sourceTitle: "一篇文章"'); // 「 - 知乎」尾巴剥掉
    });
    expect(getNoticeMessages().join()).toContain('已添加来源');
  });

  it('添加来源（外链）：贴链接停手即转成「外 部 · 页面标题」的签，不再留着那串裸 URL', async () => {
    const reqMock = requestUrl as ReturnType<typeof vi.fn>;
    reqMock.mockResolvedValue(httpResp(200, '<html><head><title>标题党文章 - 知乎</title></head></html>'));
    vault.files.set('文献盒/术语B.md', noteMd({ title: '术语B', type: 'term', domain: '数学' }));
    ui.showMain();
    await vi.waitFor(() => expect(document.querySelectorAll('.bz-kb-lexrow').length).toBe(1));
    rightClick(document.querySelector('.bz-kb-lexrow[data-kb-act=lit-peek]') as HTMLElement);
    await vi.waitFor(() => expect(document.querySelector('.bz-item-menu')).toBeTruthy());
    clickMenuItem('添加来源');
    await vi.waitFor(() => expect(document.getElementById('kb-src-input')).toBeTruthy());
    const input = document.getElementById('kb-src-input') as HTMLInputElement;
    input.value = 'https://www.bilibili.com/video/BV1demo/?trackid=v';
    input.dispatchEvent(new Event('input', { bubbles: true })); // 真机由输入事件起 450ms 防抖
    const chip = document.getElementById('kb-src-chip')!;
    await vi.waitFor(() => {
      expect(chip.style.display).not.toBe('none');
      expect(chip.textContent).toContain('标题党文章'); // 标题抓回来即换掉链接
      expect(chip.textContent).not.toContain('bilibili.com');
    }, { timeout: 3000 });
    expect(chip.textContent).toContain('外 部');
    expect(input.style.display).toBe('none'); // 输入框让位给签（与录入面板同一交互）
    (document.querySelector('[data-edit="ok"]') as HTMLElement).click();
    await vi.waitFor(() => {
      const text = vault.files.get('文献盒/术语B.md')!;
      expect(text).toContain('source: "https://www.bilibili.com/video/BV1demo/"'); // trackid 剥掉
      expect(text).toContain('sourceTitle: "标题党文章"');
    });
  });

  it('改领域：候选胶囊来自已用过的领域，点选填入 → 保存写 domain 并就地换行内标签', async () => {
    vault.files.set('文献盒/术语B.md', noteMd({ title: '术语B', type: 'term', domain: '数学' }));
    vault.files.set('文献盒/术语C.md', noteMd({ title: '术语C', type: 'term', domain: '物理' }));
    ui.showMain();
    await vi.waitFor(() => expect(document.querySelectorAll('.bz-kb-lexrow').length).toBe(2));
    const rowC = Array.from(document.querySelectorAll<HTMLElement>('.bz-kb-lexrow'))
      .find((r) => r.getAttribute('data-path') === '文献盒/术语C.md')!;
    rightClick(rowC);
    await vi.waitFor(() => expect(document.querySelector('.bz-item-menu')).toBeTruthy());
    clickMenuItem('改领域');
    await vi.waitFor(() => expect(document.getElementById('kb-row-input')).toBeTruthy());
    const chips = Array.from(document.querySelectorAll<HTMLElement>('.bz-kb-edit-chip')).map((x) => x.textContent);
    expect(chips).toContain('数学'); // 库里已用过的领域
    (document.querySelector('.bz-kb-edit-chip[data-chip="数学"]') as HTMLElement).click();
    expect((document.getElementById('kb-row-input') as HTMLInputElement).value).toBe('数学');
    (document.querySelector('[data-edit="ok"]') as HTMLElement).click();
    await vi.waitFor(() => expect(vault.files.get('文献盒/术语C.md')).toContain('domain: "数学"'));
    // 行上立即换标签（不靠 300ms 后的落盘刷新整表重扫）
    expect(rowC.querySelector('.bz-kb-dom')!.textContent).toBe('数学');
    expect((ui as any).allNotes.find((n: any) => n.path === '文献盒/术语C.md')?.domain).toBe('数学');
  });

  it('删除笔记：二次确认带被引数 → 移入**库内**回收站（不是系统回收站）→ 行从列表消失', async () => {
    vault.files.set('文献盒/术语B.md', noteMd({ title: '术语B', type: 'term', domain: '数学' }));
    vault.files.set('文献盒/引用者.md', noteMd({
      title: '引用者', type: 'term', domain: '数学', body: '见 [[文献盒/术语B]]',
    }));
    ui.showMain();
    await vi.waitFor(() => expect(document.querySelectorAll('.bz-kb-lexrow').length).toBe(2));
    await vi.waitFor(() => expect((ui as any).mountIndex).toBeTruthy()); // 被引索引落地后才有数
    const rowB = Array.from(document.querySelectorAll<HTMLElement>('.bz-kb-lexrow'))
      .find((r) => r.getAttribute('data-path') === '文献盒/术语B.md')!;
    rightClick(rowB);
    await vi.waitFor(() => expect(document.querySelector('.bz-item-menu')).toBeTruthy());
    clickMenuItem('删除');
    await vi.waitFor(() => expect(flowDialog.openFlowDialog).toHaveBeenCalled());
    const opts = flowDialog.openFlowDialog.mock.calls.at(-1)![0];
    expect(opts.title).toBe('删除文献笔记');
    expect(opts.message).toContain('《术语B》');
    expect(opts.message).toContain('1 处引用'); // 删之前得知道会断几条链
    await vi.waitFor(() => expect(vault.trashed.length).toBe(1));
    expect(vault.trashed[0]).toEqual({ path: '文献盒/术语B.md', system: false });
    await vi.waitFor(() => expect(document.querySelectorAll('.bz-kb-lexrow').length).toBe(1));
  });

  it('挂到笔记：影像行多出一项，术语行没有——只有素材型文献才有可搬的嵌入', async () => {
    vault.files.set('文献盒/视频C.md', noteMd({
      title: '视频C', type: 'video', domain: '数学',
      body: `一根针转出的面积。![[CONFIG/APPENDIX/c.mp4]]`,
    }));
    vault.files.set('文献盒/术语B.md', noteMd({ title: '术语B', type: 'term', domain: '数学' }));
    ui.showMain();
    await vi.waitFor(() => expect(document.querySelectorAll('.bz-kb-lexrow').length).toBe(2));
    const rowOf = (p: string): HTMLElement =>
      Array.from(document.querySelectorAll<HTMLElement>('.bz-kb-lexrow')).find((r) => r.getAttribute('data-path') === p)!;
    rightClick(rowOf('文献盒/视频C.md'));
    await vi.waitFor(() => expect(document.querySelector('.bz-item-menu')).toBeTruthy());
    expect(menuLabels()).toEqual(['打开笔记', '挂到笔记…', '添加来源', '改领域', '重跑关联', '删除']);
    document.body.click(); // 点外部关掉菜单
    await vi.waitFor(() => expect(document.querySelector('.bz-item-menu')).toBeNull());
    rightClick(rowOf('文献盒/术语B.md'));
    await vi.waitFor(() => expect(document.querySelector('.bz-item-menu')).toBeTruthy());
    expect(menuLabels()).toEqual(['打开笔记', '添加来源', '改领域', '重跑关联', '删除']);
  });

  /** 进「挂到笔记」页：右键那一行 → 菜单项（多条用例共用） */
  const openTack = async (path = '文献盒/视频C.md'): Promise<void> => {
    const row = Array.from(document.querySelectorAll<HTMLElement>('.bz-kb-lexrow'))
      .find((r) => r.getAttribute('data-path') === path)!;
    rightClick(row);
    await vi.waitFor(() => expect(document.querySelector('.bz-item-menu')).toBeTruthy());
    clickMenuItem('挂到笔记');
    await vi.waitFor(() => expect(document.querySelector('.bz-kb-tack')).toBeTruthy());
  };

  it('挂到笔记（独立页）：整页替换内容区，候选排除自身与素材型文献，按同领域分组', async () => {
    vault.files.set('文献盒/视频C.md', noteMd({
      title: '视频C', type: 'video', domain: '数学', body: '![[CONFIG/APPENDIX/c.mp4]]',
    }));
    vault.files.set('文献盒/术语B.md', noteMd({ title: '术语B', type: 'term', domain: '数学' }));
    vault.files.set('文献盒/物理术语.md', noteMd({ title: '物理术语', type: 'term', domain: '物理' }));
    ui.showMain();
    await vi.waitFor(() => expect(document.querySelectorAll('.bz-kb-lexrow').length).toBe(3));
    await openTack();
    // 整页视图：题字 / 搜索 / 底部确认条都在（不是弹层里的单行输入）
    expect(document.querySelector('.bz-kb-tack-title')!.textContent).toContain('挂 到 笔 记');
    expect(document.getElementById('kb-tack-q')).toBeTruthy();
    expect(document.querySelector('.bz-kb-tack-foot')).toBeTruthy();
    // 候选：不含自己，也不含图版 / 影像；剩下的两篇都在
    const titles = Array.from(document.querySelectorAll('.bz-kb-tackrow-t')).map((x) => x.textContent);
    expect(titles).toEqual(['术语B', '物理术语']);
    // 同领域（数学）在前、其他在后
    const secs = Array.from(document.querySelectorAll('.bz-kb-sec')).map((x) => x.textContent || '');
    expect(secs[0]).toContain('同 领 域');
    expect(secs[1]).toContain('其 他');
    // 副标交代在挂什么：标题 + 媒体数（异步读源笔记补上）
    expect(document.querySelector('.bz-kb-tack-src')!.textContent).toContain('视频C');
    await vi.waitFor(() => expect(document.querySelector('.bz-kb-tack-media')!.textContent).toBe('1 个视频'));
  });

  it('挂到笔记（独立页）：搜索收窄 → 回车挂到选中那篇，页内标「已挂」并留在这页', async () => {
    vault.files.set('文献盒/视频C.md', noteMd({
      title: '视频C', type: 'video', domain: '数学',
      body: '一根针转出的面积。![[CONFIG/APPENDIX/c.mp4]]',
    }));
    const target = noteMd({ title: '术语B', type: 'term', domain: '数学', body: '挂谷集是包含每个方向单位线段的集合。' });
    vault.files.set('文献盒/术语B.md', target);
    ui.showMain();
    await vi.waitFor(() => expect(document.querySelectorAll('.bz-kb-lexrow').length).toBe(2));
    await openTack();
    const q = document.getElementById('kb-tack-q') as HTMLInputElement;
    q.value = '术语';
    q.dispatchEvent(new Event('input'));
    await vi.waitFor(() => expect(document.querySelectorAll('.bz-kb-tackrow').length).toBe(1));
    expect(document.querySelector('.bz-kb-hit')!.textContent).toBe('术语'); // 命中词高亮
    (document.getElementById('kb-tack-q') as HTMLInputElement)
      .dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    await vi.waitFor(() => {
      const text = vault.files.get('文献盒/术语B.md')!;
      expect(text).toContain('> [!quote] [[视频C]]');
      expect(text).toContain('> ![[CONFIG/APPENDIX/c.mp4]]');
    });
    const after = vault.files.get('文献盒/术语B.md')!;
    expect(after.startsWith(target)).toBe(true); // 原有 frontmatter + 正文逐字不动
    expect(after).toContain('\n\n> [!quote]');
    expect(getNoticeMessages().join()).toContain('已挂到「术语B」');
    // 不停在结果页：还在这页，行上标「已挂」
    expect(document.querySelector('.bz-kb-tack')).toBeTruthy();
    await vi.waitFor(() => expect(document.querySelector('.bz-kb-tackrow-flag')!.textContent).toBe('已挂'));
  });

  it('挂到笔记（独立页）：再挂一次就地更新，块数不叠加', async () => {
    vault.files.set('文献盒/视频C.md', noteMd({
      title: '视频C', type: 'video', domain: '数学', body: '![[CONFIG/APPENDIX/c.mp4]]',
    }));
    vault.files.set('文献盒/术语B.md', noteMd({ title: '术语B', type: 'term', domain: '数学' }));
    ui.showMain();
    await vi.waitFor(() => expect(document.querySelectorAll('.bz-kb-lexrow').length).toBe(2));
    await openTack();
    (document.querySelector('[data-kb-act="tack-ok"]') as HTMLElement).click();
    await vi.waitFor(() => expect(vault.files.get('文献盒/术语B.md')).toContain('> [!quote]'));
    (document.querySelector('[data-kb-act="tack-ok"]') as HTMLElement).click();
    await vi.waitFor(() => expect(getNoticeMessages().join()).toContain('已更新'));
    expect((vault.files.get('文献盒/术语B.md')!.match(/\[!quote\]/g) || [])).toHaveLength(1);
  });

  it('挂到笔记（独立页）：ESC 退回文献列表，不关整个知识盒', async () => {
    vault.files.set('文献盒/视频C.md', noteMd({
      title: '视频C', type: 'video', domain: '数学', body: '![[CONFIG/APPENDIX/c.mp4]]',
    }));
    vault.files.set('文献盒/术语B.md', noteMd({ title: '术语B', type: 'term', domain: '数学' }));
    ui.showMain();
    await vi.waitFor(() => expect(document.querySelectorAll('.bz-kb-lexrow').length).toBe(2));
    await openTack();
    (document.getElementById('kb-tack-q') as HTMLInputElement)
      .dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    await vi.waitFor(() => expect(document.querySelector('.bz-kb-tack')).toBeNull());
    expect(document.querySelectorAll('.bz-kb-lexrow').length).toBe(2); // 回到文献列表
    expect(document.querySelector('#knowledge-popup')).toBeTruthy();   // 面板没被一起关掉
  });

  it('移动端长按：弹**底部抽屉**（不是跟手菜单），动作与桌面同源；抽屉顶部不带自造信息条', async () => {
    (Platform as any).isMobile = true;
    vault.files.set('文献盒/术语B.md', noteMd({ title: '术语B', type: 'term', domain: '数学' }));
    ui.showMain();
    await vi.waitFor(() => expect(document.querySelectorAll('.bz-kb-lexrow').length).toBe(1));
    const row = document.querySelector('.bz-kb-lexrow[data-kb-act=lit-peek]') as HTMLElement;
    const ev: any = new Event('touchstart', { bubbles: true });
    ev.touches = [{ clientX: 10, clientY: 10 }];
    row.dispatchEvent(ev);
    await vi.waitFor(() => expect(document.querySelector('.bz-item-sheet')).toBeTruthy(), { timeout: 3000 });
    expect(sheetLabels()).toEqual(['打开笔记', '添加来源', '改领域', '重跑关联', '删除']);
    expect(document.querySelector('.bz-item-menu')).toBeNull(); // 移动端不走桌面跟手菜单
    expect(document.querySelector('.bz-item-sheet')!.classList.contains('bz-kb-menu')).toBe(true); // 抽屉同皮
    // 内容被长按选走 → 与抽屉抢位（行上的 user-select 豁免由 CSS 负责，这里钉住结构前提）
    expect(document.querySelector('.bz-item-sheet .bz-item-sheet-head')).toBeNull();
  });

  it('部贰卡片行：走同一套菜单（改领域写卡片笔记的 domain，行内标签就地更新）', async () => {
    vault.files.set('卡片盒/某张卡.md', cardMd({ title: '某张卡', domain: '心理' }));
    ui.showMain();
    await vi.waitFor(() => expect(document.querySelector('.bz-kb-sc')!.textContent).toContain('还没有文献笔记'));
    (document.querySelector('[data-kb-act=part][data-part=z2]') as HTMLElement).click();
    await vi.waitFor(() => expect(document.querySelector('.bz-kb-lexrow[data-kb-act=card-peek]')).toBeTruthy());
    const row = document.querySelector('.bz-kb-lexrow[data-kb-act=card-peek]') as HTMLElement;
    rightClick(row);
    await vi.waitFor(() => expect(document.querySelector('.bz-item-menu')).toBeTruthy());
    expect(menuLabels()).toEqual(['打开笔记', '添加来源', '改领域', '重跑关联', '删除']);
    clickMenuItem('改领域');
    await vi.waitFor(() => expect(document.getElementById('kb-row-input')).toBeTruthy());
    expect((document.getElementById('kb-row-input') as HTMLInputElement).value).toBe('心理');
    (document.getElementById('kb-row-input') as HTMLInputElement).value = '社会';
    (document.querySelector('[data-edit="ok"]') as HTMLElement).click();
    await vi.waitFor(() => expect(vault.files.get('卡片盒/某张卡.md')).toContain('domain: "社会"'));
    expect(row.querySelector('.bz-kb-dom')!.textContent).toBe('社会');
  });

  it('部叁主题行：不出「改领域」（主题的领域来自所在文件夹，写 domain 键没人读）', async () => {
    vault.files.set('主题盒/某个主题.md', '---\ntitle: "某主题"\n---\n\n正文。');
    ui.showMain();
    await vi.waitFor(() => expect(document.querySelector('.bz-kb-sc')!.textContent).toContain('还没有文献笔记'));
    (document.querySelector('[data-kb-act=part][data-part=z3]') as HTMLElement).click();
    await vi.waitFor(() => expect(document.querySelector('.bz-kb-lexrow[data-kb-act=topic-open]')).toBeTruthy());
    rightClick(document.querySelector('.bz-kb-lexrow[data-kb-act=topic-open]') as HTMLElement);
    await vi.waitFor(() => expect(document.querySelector('.bz-item-menu')).toBeTruthy());
    expect(menuLabels()).toEqual(['打开笔记', '添加来源', '重跑关联', '删除']);
  });

  it('重跑关联：对**选中的那一行**走 LinkBridge.now(force)，不动「当前打开的笔记」', async () => {
    const now = vi.fn(async () => ({ status: 'done' as const, created: 2 }));
    setLinkBridge({
      backfill: async () => ({ status: 'done' as const, processed: 0, created: 0 }),
      preview: async () => ({ status: 'done' as const, picks: [] }),
      apply: async () => ({ status: 'done' as const, created: 0 }),
      now,
    });
    vault.files.set('文献盒/术语B.md', noteMd({ title: '术语B', type: 'term', domain: '数学' }));
    ui.showMain();
    await vi.waitFor(() => expect(document.querySelectorAll('.bz-kb-lexrow').length).toBe(1));
    rightClick(document.querySelector('.bz-kb-lexrow[data-kb-act=lit-peek]') as HTMLElement);
    await vi.waitFor(() => expect(document.querySelector('.bz-item-menu')).toBeTruthy());
    clickMenuItem('重跑关联');
    await vi.waitFor(() => expect(now).toHaveBeenCalledWith('文献盒/术语B.md', { force: true }));
    expect(getNoticeMessages().join()).toContain('已新建关联 2 条');
  });
});
});

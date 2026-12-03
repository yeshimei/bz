import { makeApp } from '../helpers/app';
/**
 * 影院（cinema）UI 层测试：风格化面板（issue 236 / ADR-0103）
 * DOM 同构（旧评审壳已退役，ADR-0276）：午夜场 desk（d-rail/d-head/d-tools/grid）
 * / mob（m-head/chips/m-grid）、共享弹窗（cn-modal 详情/表单/确认/设置、cn-menu、cn-sheet）、
 * AI 页（ai-guide/rec-list）、分析页（stat-cards/sec）、gazette/booth 风格分支。
 * 业务回归保留：落盘/改名/tags 落盘/回收站删除/域事件/CM2 重名拦截/CM3 稳定键。
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { YB_TITLE } from '../../src/cinema/yearbook/data';
import { MockVault, mockAppWithVault, parseFrontmatter } from '../mock-vault';
import { resetObsidianMocks, hasNotice, Platform, TFile } from '../mock-obsidian-entry';
import { M, resetCinemaState, noteSelfWrite, isRecentSelfWrite, SELF_WRITE_GUARD_MS } from '../../src/cinema/state';
import { rebuildItems } from '../../src/cinema/data';
import { runAIRecommend, runSimilarRecommend, quickAddWant, parseRecommendJson } from '../../src/cinema/recommend';
import { createOverlay, closeOverlay, openAddModalDirect, openRandomMovie, renderAll, renderSoft, openYearbookOverlay, closeYearbookOverlay } from '../../src/cinema/ui';
import { configureFetchQueue, configureDoubanListFetch, isFetching, shutdownDoubanQueue, type DoubanQueryOutcome } from '../../src/cinema/douban-queue';
import { ensureCinema, unloadCinema, openCinemaAnalysis, pickRandomCinema } from '../../src/cinema';
import { setAISettingsProvider, resetAIProviderCache } from '../../src/core/ai';
import { setApp } from '../../src/core/app';
import { resetDoubanNameIndexCache } from '../../src/core/douban-name-index';
import { setSettingsProvider } from '../../src/core/settings-provider';
import { emitDomainEvent, clearDomainEvents, onDomainEvent } from '../../src/core/domain-bus';


function md(content: string): string {
  return content;
}

/** 表单「解析」罐头（issue 395）：新增态要先解析再翻面，单测不打真网络。
 *  回一份完整豆瓣字段，让背面渲染出分类 / 状态 / 评分 / 影评全套。 */
function cannedPreview(_app: unknown, name: string): Promise<DoubanQueryOutcome> {
  return Promise.resolve({
    ok: true,
    data: {
      title: name,
      detailUrl: 'https://movie.douban.com/subject/1291561/',
      sid: '1291561',
      posterUrl: '',
      subject: {
        name, year: '2001', score: '9.4', director: '宫崎骏', actor: '柊瑠美',
        genre: '剧情, 动画, 奇幻', area: '日本', duration: '125分钟', episodes: '',
        isTv: false, doubanUrl: 'https://movie.douban.com/subject/1291561/',
        posterUrl: '', shortComment: '', commentAuthor: '',
      },
      celebrities: null,
    },
  });
}

// 文件级注入：本文件所有新增流程用例都走解析罐头（翻面 → 背面才有保存按钮与影评框）
beforeEach(() => {
  // 未配置目录时各域走引导卡（ADR-0274）；本文件验的是「已配好影院」的业务行为
  setSettingsProvider(() => ({ cinemaFolderPath: '我的/影视' }) as any);
  configureFetchQueue({ preview: cannedPreview });
});
afterEach(() => { configureFetchQueue({ preview: null }); });

function seedVault(): { vault: MockVault; app: ReturnType<typeof mockAppWithVault> } {
  const vault = new MockVault();
  vault.files.set('我的/影视/《星际穿越》.md', md(`---
tags: [电影]
评分: 9.6
观影日期: 2026-08-01
影评: 爱是穿越维度的唯一力量
导演: 诺兰
---`));
  vault.files.set('我的/影视/《绝命毒师 第一季》.md', md(`---
tags: [美剧]
评分: 9.4
观影日期: 2026-07-01
---`));
  vault.files.set('我的/影视/《瑞克和莫蒂》.md', md(`---
tags: [美漫]
状态: 在看
观影日期: 2026-06-01
---`));
  vault.files.set('我的/影视/《想看片》.md', md(`---
tags: [电影]
状态: 想看
观影日期: 2026-05-01
---`));
  const app = makeApp(vault);
  ensureCinema(app);
  rebuildItems(app);
  return { vault, app };
}

function seedMobile(): { app: ReturnType<typeof mockAppWithVault> } {
  Platform.isMobile = true;
  const { app } = seedVault();
  return { app };
}

/** 点面板内元素（原生 click 冒泡到 sec 委托） */
function clickEl(el: Element | null | undefined): void {
  expect(el, '目标元素应存在').toBeTruthy();
  (el as HTMLElement).click();
}

function pcardByName(root: HTMLElement, name: string): HTMLElement {
  const card = Array.from(root.querySelectorAll('.pcard')).find((c) => c.querySelector('.pname')?.textContent === name);
  expect(card, `卡片 ${name} 应存在`).toBeTruthy();
  return card as HTMLElement;
}

/** 按 query 分发的 matchMedia stub：只认悬浮口径，其他查询一律 false（不误伤其他消费方）。
 *  右键菜单分流与季圆点悬浮同一 hoverCapable 出口后，桌面用例须显式开（jsdom 无真 hover 能力） */
function stubHover(on: boolean): void {
  (window as any).matchMedia = (q: string) => ({
    matches: on && q === '(hover: hover) and (pointer: fine)',
    media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {},
  });
}

describe('cinema 风格化面板（issue 236）', () => {
  beforeEach(() => {
    resetObsidianMocks();
    resetCinemaState();
    clearDomainEvents();
    M.folderPath = '我的/影视';
    document.body.innerHTML = '';
  });
  afterEach(() => {
    Platform.isMobile = false;
    unloadCinema();
    document.body.innerHTML = '';
    setSettingsProvider(() => ({ cinemaFolderPath: '我的/影视' }) as any);
    delete (window as any).matchMedia; // 悬浮能力 stub 清理（右键菜单改能力判定后防串用例）
  });

  it('打开主面板（桌面午夜场）：d-rail 品牌/类型/状态/工具 + d-head 标题计数 + 排序 seg + 海报网格', () => {
    const { app } = seedVault();
    createOverlay(app);
    const overlay = document.querySelector('.bz-panel-overlay') as HTMLElement;
    expect(overlay).toBeTruthy();
    const root = overlay.querySelector('section.bz-cinema--midnight') as HTMLElement;
    expect(root).toBeTruthy();
    expect(root.dataset.cinemaRoot).toBe('midnight');
    // 左栏：品牌 + 类型行（全部 + 6 组）+ 状态行（3）+ foot 工具 2
    expect(root.querySelector('.rail-brand h1')?.textContent).toBe('影院');
    expect(root.querySelectorAll('.j-groups [data-g]').length).toBe(7);
    expect(root.querySelectorAll('.j-status [data-s]').length).toBe(3);
    expect(root.querySelectorAll('.rail-foot .j-tool').length).toBe(2);
    // 「全部」行默认选中，计数 4
    const allRow = root.querySelector('.j-groups [data-g="全部"]');
    expect(allRow?.classList.contains('is-on')).toBe(true);
    expect(allRow?.querySelector('.n')?.textContent).toBe('4');
    // d-head：标题=全部 + · 4 部 + 添加影片
    expect(root.querySelector('.d-head .j-title')?.textContent).toBe('全部');
    expect(root.querySelector('.d-head .j-cnt')?.textContent).toBe('· 4 部');
    expect(root.querySelector('[data-cinema-add]')?.textContent).toContain('添加影片');
    // d-tools：搜索框 + 排序 seg 三档默认「最近观看」
    expect(root.querySelector('.d-search .j-q')).toBeTruthy();
    expect(root.querySelectorAll('.j-sort button').length).toBe(3);
    expect(root.querySelector('.j-sort button.is-on')?.textContent).toBe('最近观看');
    // 网格：4 卡，列数 CSS 变量来自设置（默认 5）
    expect(root.querySelectorAll('.d-scroll .pcard').length).toBe(4);
    expect((root.querySelector('.grid') as HTMLElement).style.gridTemplateColumns).toContain('5');
  });

  it('组筛选/状态筛选 + 标题跟随；再点状态取消；「全部」回全', () => {
    const { app } = seedVault();
    createOverlay(app);
    const root = document.querySelector('[data-cinema-root]') as HTMLElement;
    clickEl(root.querySelector('[data-g="电影"]'));
    expect(M.typeFilter).toBe('电影');
    expect(root.querySelector('.d-head .j-title')?.textContent).toBe('电影');
    expect(root.querySelectorAll('.d-scroll .pcard').length).toBe(2); // 星际穿越 + 想看片
    // 状态叠加：标题「电影 · 想看」
    clickEl(root.querySelector('[data-s="想看"]'));
    expect(root.querySelector('.d-head .j-title')?.textContent).toBe('电影 · 想看');
    expect(root.querySelectorAll('.d-scroll .pcard').length).toBe(1);
    // 再点同状态取消（回电影组全部）
    clickEl(root.querySelector('[data-s="想看"]'));
    expect(M.statusFilter).toBeNull();
    expect(root.querySelectorAll('.d-scroll .pcard').length).toBe(2);
    // 「全部」行回全
    clickEl(root.querySelector('[data-g="全部"]'));
    expect(M.typeFilter).toBeNull();
    expect(root.querySelectorAll('.d-scroll .pcard').length).toBe(4);
  });

  it('海报卡：已看无徽章 + 星轨/评分；想看/在看有徽章 + 未评分灰字；稳定键 = 笔记路径（CM3）', () => {
    const { app } = seedVault();
    createOverlay(app);
    const root = document.querySelector('[data-cinema-root]') as HTMLElement;
    const star = pcardByName(root, '星际穿越');
    expect(star.querySelector('.badge')).toBeNull(); // 已看不显示徽章
    expect(star.querySelector('.pstars')?.textContent).toContain('★');
    expect(star.querySelector('.pstars .num')?.textContent).toBe('9.6');
    expect(star.dataset.cinemaKey).toBe('我的/影视/《星际穿越》.md');
    const want = pcardByName(root, '想看片');
    expect(want.querySelector('.badge')?.textContent).toBe('想看');
    expect(want.querySelector('.pstars')?.textContent).toContain('未评分');
    expect(pcardByName(root, '瑞克和莫蒂').querySelector('.badge')?.textContent).toBe('在看');
  });

  it('点海报卡 → 详情弹窗（cn-modal：标题/影评/kv + 找同类/编辑/删除）；✕ 退役，点遮罩可关（issue 271）', () => {
    const { app } = seedVault();
    createOverlay(app);
    const root = document.querySelector('[data-cinema-root]') as HTMLElement;
    clickEl(pcardByName(root, '星际穿越'));
    const modal = root.querySelector('.cn-ovl .cn-modal') as HTMLElement;
    expect(modal).toBeTruthy();
    expect(modal.querySelector('.dm-title')?.textContent).toBe('星际穿越');
    expect(modal.querySelector('.dm-review')?.textContent).toContain('爱是穿越维度');
    expect(modal.textContent).toContain('豆 瓣 信 息');
    expect(modal.querySelector('.dm-kv-k')?.textContent).toBe('导演');
    expect(modal.querySelector('.j-close')).toBeNull(); // issue 271：弹窗右上角关闭钮退役
    expect(modal.querySelector('.j-similar')?.textContent).toContain('找同类');
    expect(modal.querySelector('.j-edit')?.textContent).toContain('编辑');
    expect(modal.querySelector('.j-del')?.textContent).toContain('删除');
    clickEl(root.querySelector('.cn-ovl') as HTMLElement);
    expect(root.querySelector('.cn-ovl')).toBeNull();
  });

  // 确认框改本域皮（2026-11-01）：.cn-modal 那张纸，不再走挂 body 的 core 流程框
  it('详情删除 → 本域确认框（.cn-modal--confirm，危险主钮只有文字色）→ 移入回收站（列表减少）', async () => {
    const { app } = seedVault();
    createOverlay(app);
    const root = document.querySelector('[data-cinema-root]') as HTMLElement;
    clickEl(pcardByName(root, '想看片'));
    clickEl((root.querySelector('.cn-modal') as HTMLElement).querySelector('.j-del'));
    // 确认框挂面板树内（ovl → .cn-ovl），不在 document.body 的 core 流程框里
    expect(document.getElementById('__shared_confirm_popup__')).toBeNull();
    const popup = root.querySelector('.cn-modal--confirm') as HTMLElement;
    expect(popup).toBeTruthy();
    expect(popup.querySelector('.cf-kicker')?.textContent).toBe('删除影视');
    expect(popup.querySelector('.cf-name')?.textContent).toBe('「想看片」');
    expect(popup.textContent).toContain('回收站');
    expect(popup.querySelector('.cf-btn--danger')).toBeTruthy();
    // 效率审查#1：危险主动作不落焦点（焦点反落取消钮，回车不再直通删除）
    expect(document.activeElement).toBe(popup.querySelector('.j-cf-cancel'));
    const trashSpy = vi.spyOn(app.vault, 'trash').mockResolvedValue(undefined);
    clickEl(popup.querySelector('.j-cf-ok'));
    await vi.waitFor(() => expect(trashSpy).toHaveBeenCalled());
    await vi.waitFor(() => expect(hasNotice(/已删除「想看片」/)).toBe(true));
    expect(root.querySelectorAll('.d-scroll .pcard').length).toBe(3);
    expect(M.items.some((i) => i.name === '想看片')).toBe(false);
  });

  it('删除确认取消路径：点取消不删（回收站不动、条目保留、无删除通知）', async () => {
    const { app, vault } = seedVault();
    const trashSpy = vi.spyOn(app.vault, 'trash');
    createOverlay(app);
    const root = document.querySelector('[data-cinema-root]') as HTMLElement;
    clickEl(pcardByName(root, '想看片'));
    clickEl((root.querySelector('.cn-modal') as HTMLElement).querySelector('.j-del'));
    const popup = root.querySelector('.cn-modal--confirm') as HTMLElement;
    clickEl(popup.querySelector('.j-cf-cancel'));
    await vi.waitFor(() => expect(root.querySelector('.cn-modal--confirm')).toBeNull());
    expect(trashSpy).not.toHaveBeenCalled();
    expect(root.querySelectorAll('.d-scroll .pcard').length).toBe(4);
    expect(M.items.some((i) => i.name === '想看片')).toBe(true);
    expect(hasNotice(/已删除/)).toBe(false);
  });

  // 桌面菜单已统一到 core/item-actions（.bz-item-menu，挂 document.body，皮肤 cn-menu-skin）
  it('右键菜单：动作集按状态显隐；「标记已看」改走编辑窗（预选已看不落盘，保存才写 frontmatter + 域事件）', async () => {
    stubHover(true); // 右键分流走 hoverCapable：桌面用例显式开
    const { app, vault } = seedVault();
    createOverlay(app);
    const root = document.querySelector('[data-cinema-root]') as HTMLElement;
    const menuSel = '.bz-item-menu.cn-menu-skin';
    const ctx = (name: string) =>
      pcardByName(root, name).dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 30, clientY: 30 }));
    ctx('想看片');
    const menu = document.querySelector(menuSel) as HTMLElement;
    expect(menu).toBeTruthy();
    expect(menu.classList.contains('cn-skin')).toBe(true); // 取色锚（浮层挂 body，需自带午夜场调色板）
    const labels = Array.from(menu.querySelectorAll('.bz-item-menu-item')).map((b) => b.textContent);
    expect(labels[0]).toContain('打开详情');
    expect(labels.some((l) => l?.includes('标记在看'))).toBe(true);
    expect(labels.some((l) => l?.includes('标记已看'))).toBe(true);
    expect(labels.some((l) => l?.includes('找同类'))).toBe(true);
    expect(labels.some((l) => l?.includes('在豆瓣打开'))).toBe(true);
    expect(labels.some((l) => l?.includes('删除'))).toBe(true);
    // 已看卡：无标记动作项
    ctx('星际穿越');
    const labels2 = Array.from((document.querySelector(menuSel) as HTMLElement).querySelectorAll('.bz-item-menu-item')).map((b) => b.textContent);
    expect(labels2.some((l) => l?.includes('标记在看'))).toBe(false);
    expect(labels2.some((l) => l?.includes('标记已看'))).toBe(false);
    // 想看卡点「标记已看」→ 弹编辑表单（.cn-modal）：状态预选已看 + 评分滑杆预填默认分 + 影评框展开，不直接落盘
    const evts: any[] = [];
    const offMovie = onDomainEvent('movie', (e: any) => evts.push(e));
    const fmBefore = vault.files.get('我的/影视/《想看片》.md');
    ctx('想看片');
    clickEl(Array.from((document.querySelector(menuSel) as HTMLElement).querySelectorAll('.bz-item-menu-item')).find((b) => b.textContent?.includes('标记已看')));
    const form = root.querySelector('.cn-ovl .cn-modal') as HTMLElement;
    expect(form, '标记已看应弹出编辑表单而非直接落盘').toBeTruthy();
    expect(form.querySelector('.cn-modal-title')?.textContent).toBe('编辑影视');
    expect(form.querySelector('[data-f-st="已看"]')?.classList.contains('is-on')).toBe(true);
    expect((form.querySelector('.j-rating') as HTMLElement).style.display).not.toBe('none');
    expect((form.querySelector('.j-review') as HTMLElement).style.display).not.toBe('none');
    expect((form.querySelector('.j-range') as HTMLInputElement).value).toBe('5'); // 想看条目无评分 → 预填默认分
    expect(vault.files.get('我的/影视/《想看片》.md')).toBe(fmBefore);
    expect(evts.length).toBe(0);
    // 用户调整评分、写影评后点保存 → frontmatter 正确 + 域事件（status/rated，小橘行为流承接）
    const range = form.querySelector('.j-range') as HTMLInputElement;
    range.value = '8.8';
    range.dispatchEvent(new Event('input', { bubbles: true }));
    (form.querySelector('.j-review-t') as HTMLTextAreaElement).value = '值得重看';
    clickEl(form.querySelector('.j-save'));
    await vi.waitFor(() => expect(hasNotice(/已保存「/)).toBe(true)); // toast 收编 core notice（一致审查#2）
    const item = M.items.find((i) => i.name === '想看片')!;
    expect(item.status).toBe(2); // STATUS_WATCHED
    expect(item.rating).toBe(8.8);
    expect(item.review).toBe('值得重看');
    const fm = vault.files.get('我的/影视/《想看片》.md')!;
    expect(fm).toContain('评分: 8.8');
    expect(fm).toContain('影评: 值得重看');
    expect(fm).not.toContain('观影日期: 2026-05-01'); // 状态流转刷新观影日期
    expect(evts).toContainEqual(expect.objectContaining({ kind: 'status', name: '想看片', from: 'want', to: 'watched' }));
    expect(evts).toContainEqual(expect.objectContaining({ kind: 'rated', name: '想看片', fromRating: null, toRating: 8.8 }));
    offMovie();
  });

  it('详情 → 编辑弹窗：字段预选当前值，评分滑杆联动读数，保存写回 frontmatter', async () => {
    const { app } = seedVault();
    createOverlay(app);
    const root = document.querySelector('[data-cinema-root]') as HTMLElement;
    clickEl(pcardByName(root, '星际穿越'));
    clickEl((root.querySelector('.cn-modal') as HTMLElement).querySelector('.j-edit'));
    const form = root.querySelector('.cn-modal') as HTMLElement;
    expect((form.querySelector('.j-name') as HTMLInputElement).value).toBe('星际穿越');
    expect(form.querySelector('[data-f-tag="电影"]')?.classList.contains('is-on')).toBe(true);
    expect(form.querySelector('[data-f-st="已看"]')?.classList.contains('is-on')).toBe(true);
    const range = form.querySelector('.j-range') as HTMLInputElement;
    range.value = '7.7';
    range.dispatchEvent(new Event('input', { bubbles: true }));
    expect(form.querySelector('.j-rval')?.textContent).toBe('7.7');
    clickEl(form.querySelector('.j-save'));
    await vi.waitFor(() => expect(hasNotice(/已保存「/)).toBe(true)); // toast 收编 core notice（一致审查#2）
    expect(M.items.find((i) => i.name === '星际穿越')!.rating).toBe(7.7);
  });

  // 2026-10-03 用户点名：**未评分**的条目打开编辑面板，评分滑杆直接拿「豆瓣评分」当默认值
  it('编辑弹窗评分预填：未评分回落豆瓣分、已评分保我的原值、豆瓣分不可用才落默认分', async () => {
    const { app, vault } = seedVault();
    vault.files.set('我的/影视/《未评文艺片》.md', md(`---
tags: [电影]
状态: 已看
豆瓣评分: 8.7
---`));
    vault.files.set('我的/影视/《已评片》.md', md(`---
tags: [电影]
评分: 6.5
豆瓣评分: 9.1
---`));
    vault.files.set('我的/影视/《豆瓣无分》.md', md(`---
tags: [电影]
状态: 已看
豆瓣评分: 0
---`));
    rebuildItems(app);
    createOverlay(app);
    const root = document.querySelector('[data-cinema-root]') as HTMLElement;
    /** 走真实入口：点卡片开详情 → 点编辑 → 拿编辑面板（预填口径的唯一出口） */
    const openEdit = (name: string): HTMLElement => {
      clickEl(pcardByName(root, name));
      clickEl((root.querySelector('.cn-modal') as HTMLElement).querySelector('.j-edit'));
      return root.querySelector('.cn-modal') as HTMLElement;
    };
    const rangeOf = (name: string): HTMLInputElement => openEdit(name).querySelector('.j-range') as HTMLInputElement;
    expect(rangeOf('已评片').value, '已评分条目 → 我的原值优先，不被豆瓣分顶掉').toBe('6.5');
    closeOverlay();
    expect(rangeOf('豆瓣无分').value, '豆瓣分不可用（0）→ 回落默认分').toBe('5');
    closeOverlay();
    // 未评分：滑杆预填豆瓣分，且**不动滑杆直接保存**就落成我的评分（预填默认值的既定口径）
    const form = openEdit('未评文艺片');
    expect((form.querySelector('.j-range') as HTMLInputElement).value, '未评分 → 预填豆瓣分').toBe('8.7');
    expect(form.querySelector('.j-rval')?.textContent).toBe('8.7'); // 读数与星级同步同一初值
    clickEl(form.querySelector('.j-save'));
    await vi.waitFor(() => expect(hasNotice(/已保存「/)).toBe(true));
    expect(M.items.find((i) => i.name === '未评文艺片')!.rating).toBe(8.7);
  });

  // 回归（memo item-1789722741019）：编辑改「想看」保存后弹回在看——想看曾被收集成 null，
  // persistItem `?? 0` 兜底写 0（=在看），落盘自动刷新重解析当场翻回
  it('编辑已看条目改「想看」→ 落盘状态键想看（评分编码退役，摘评分键）；重建解析仍想看 + status 域事件', async () => {
    const { app, vault } = seedVault();
    createOverlay(app);
    const root = document.querySelector('[data-cinema-root]') as HTMLElement;
    const evts: any[] = [];
    const offMovie = onDomainEvent('movie', (e: any) => evts.push(e));
    clickEl(pcardByName(root, '星际穿越'));
    clickEl((root.querySelector('.cn-modal') as HTMLElement).querySelector('.j-edit'));
    const form = root.querySelector('.cn-modal') as HTMLElement;
    clickEl(form.querySelector('[data-f-st="想看"]'));
    clickEl(form.querySelector('.j-save'));
    await vi.waitFor(() => expect(hasNotice(/已保存「/)).toBe(true)); // toast 收编 core notice（一致审查#2）
    const item = M.items.find((i) => i.name === '星际穿越')!;
    expect(item.status).toBe(0); // STATUS_WANT
    expect(item.rating).toBe(null); // 评分编码退役：想看不占 -1，评分归 null
    expect(vault.files.get('我的/影视/《星际穿越》.md')).toContain('状态: 想看');
    expect(vault.files.get('我的/影视/《星际穿越》.md')).not.toContain('评分:');
    // 落盘触发自动刷新重解析（同链路 rebuildItems）：状态键想看，不再弹回在看
    rebuildItems(app);
    expect(M.items.find((i) => i.name === '星际穿越')!.status).toBe(0);
    // 状态流转域事件语义保留（saveEdit 补发，小橘行为流承接）
    expect(evts).toContainEqual(expect.objectContaining({ kind: 'status', name: '星际穿越', from: 'watched', to: 'want' }));
    offMovie();
  });

  it('新增「想看」条目 → 落盘状态键想看（评分编码退役）；重建解析仍想看', async () => {
    const { app, vault } = seedVault();
    createOverlay(app);
    const root = document.querySelector('[data-cinema-root]') as HTMLElement;
    clickEl(root.querySelector('[data-cinema-add]'));
    const form = root.querySelector('.cn-modal') as HTMLElement;
    expect(form.querySelector('[data-f-st="想看"]')?.classList.contains('is-on')).toBe(true); // 默认想看
    (form.querySelector('.j-name') as HTMLInputElement).value = '想看新片';
    clickEl(form.querySelector('.j-save'));
    await vi.waitFor(() => expect(vault.files.has('我的/影视/《想看新片》.md')).toBe(true));
    expect(vault.files.get('我的/影视/《想看新片》.md')).toContain('状态: 想看');
    expect(M.items.find((i) => i.name === '想看新片')!.status).toBe(0); // STATUS_WANT
    rebuildItems(app);
    expect(M.items.find((i) => i.name === '想看新片')!.status).toBe(0); // 重解析仍是想看
  });

  it('编辑改名 → 文件真实重命名落盘（旧路径消失、内存指向新文件）', async () => {
    const { app, vault } = seedVault();
    createOverlay(app);
    const root = document.querySelector('[data-cinema-root]') as HTMLElement;
    clickEl(pcardByName(root, '瑞克和莫蒂'));
    clickEl((root.querySelector('.cn-modal') as HTMLElement).querySelector('.j-edit'));
    const form = root.querySelector('.cn-modal') as HTMLElement;
    (form.querySelector('.j-name') as HTMLInputElement).value = '瑞克和莫蒂 第一季';
    clickEl(form.querySelector('.j-save'));
    await vi.waitFor(() => expect(vault.files.has('我的/影视/《瑞克和莫蒂 第一季》.md')).toBe(true));
    expect(vault.files.has('我的/影视/《瑞克和莫蒂》.md')).toBe(false);
  });

  it('自写窗口语义：窗口内跳过、过期即失效、别家文件不受影响（issue 555）', () => {
    const T = 1_000_000;
    noteSelfWrite('我的/影视/《甲》.md', T);
    expect(isRecentSelfWrite('我的/影视/《甲》.md', T + SELF_WRITE_GUARD_MS)).toBe(true);
    expect(isRecentSelfWrite('我的/影视/《甲》.md', T + SELF_WRITE_GUARD_MS + 1)).toBe(false);
    expect(isRecentSelfWrite('我的/影视/《乙》.md', T)).toBe(false);
  });

  // issue 555：面板保存后 300ms 的后台刷新会按 metadataCache 重建，而缓存解析是异步的——
  // 真机上这一拍读到的常是写前那份，把刚保存的新值盖回旧值（表现：改完不生效，重开才生效）。
  it('自写回灌守卫：保存后后台刷新读到写前缓存，不把新状态盖回去（issue 555）', async () => {
    const { app, vault } = seedVault();
    createOverlay(app);
    const root = document.querySelector('[data-cinema-root]') as HTMLElement;
    const PATH = '我的/影视/《瑞克和莫蒂》.md'; // 种子状态 = 在看
    const staleCache = app.metadataCache.getFileCache(vault.file(PATH) as any);
    clickEl(pcardByName(root, '瑞克和莫蒂'));
    clickEl((root.querySelector('.cn-modal') as HTMLElement).querySelector('.j-edit'));
    const form = root.querySelector('.cn-modal') as HTMLElement;
    clickEl(form.querySelector('[data-f-st="已看"]'));
    clickEl(form.querySelector('.j-save'));
    await vi.waitFor(() => expect(hasNotice(/已保存「/)).toBe(true));
    expect(M.items.find((i) => i.name === '瑞克和莫蒂')!.status).toBe(2);
    // 真机时序：modify 事件已到、metadataCache 还停在写前那份
    const mc = app.metadataCache as any;
    const orig = mc.getFileCache;
    mc.getFileCache = (f: any) => (f && f.path === PATH ? staleCache : orig.call(mc, f));
    emitDomainEvent('vault:md-modified', { path: PATH });
    await new Promise((r) => setTimeout(r, 400)); // 过掉 300ms 防抖窗口
    mc.getFileCache = orig;
    expect(M.items.find((i) => i.name === '瑞克和莫蒂')!.status, '自写后的后台重建不许用旧缓存盖回').toBe(2);
    expect(document.querySelector('[data-cinema-root]')!.textContent).toContain('已看');
  });

  // issue 555 顺手补：适配层对 rename 只发 renamed 一条，原先影院三个通道都不含它——
  // 在文件管理器里给影片改名，面板会一直顶着旧名直到重开
  it('外部改名不重开也刷新：vault:md-renamed 后按新名重建（issue 555）', async () => {
    const { app, vault } = seedVault();
    createOverlay(app);
    const OLD = '我的/影视/《瑞克和莫蒂》.md';
    const NEW = '我的/影视/《瑞克和莫蒂 第一季》.md';
    const content = vault.files.get(OLD)!;
    vault.files.delete(OLD);
    vault.files.set(NEW, content);
    emitDomainEvent('vault:md-renamed', { oldPath: OLD, newPath: NEW });
    await vi.waitFor(() => expect(M.items.some((i) => i.name === '瑞克和莫蒂 第一季')).toBe(true), { timeout: 1500 });
    expect(M.items.some((i) => i.name === '瑞克和莫蒂')).toBe(false);
  });

  // 2026-10-23 真机复发：新增和更新后，面板都要关掉重开才同步。
  // 根因同 555——重建挂在 vault 的 create/modify 上，那一拍 metadataCache 还没解析完；
  // 现在改认 metadataCache 'changed'（'vault:md-indexed'），重建读到的必是新内容。
  it('外部更新：缓存就绪信号后重扫，卡片显示新状态（2026-10-23 真机复发）', async () => {
    const { app, vault } = seedVault();
    createOverlay(app);
    const root = () => document.querySelector('[data-cinema-root]') as HTMLElement;
    const PATH = '我的/影视/《瑞克和莫蒂》.md'; // 种子状态 = 在看
    expect(root().textContent).toContain('在看');
    // 外部把状态改成已看（磁盘先变，Obsidian 解析完成后才发 changed）
    vault.files.set(PATH, md(`---\ntags: [美漫]\n状态: 已看\n观影日期: 2026-10-23\n---`));
    emitDomainEvent('vault:md-indexed', { path: PATH });
    await vi.waitFor(() => expect(M.items.find((i) => i.name === '瑞克和莫蒂')!.status).toBe(2), { timeout: 1500 });
    expect(root().textContent).toContain('已看');
  });

  it('外部新增：文件落地 + 缓存就绪后新片进面板（不用重开）', async () => {
    const { app, vault } = seedVault();
    createOverlay(app);
    expect(document.querySelector('[data-cinema-root]')!.textContent).not.toContain('新来的');
    vault.files.set('我的/影视/《新来的》.md', md(`---\ntags: [电影]\n状态: 想看\n观影日期: 2026-10-23\n---`));
    emitDomainEvent('vault:md-indexed', { path: '我的/影视/《新来的》.md' });
    await vi.waitFor(
      () => expect(document.querySelector('[data-cinema-root]')!.textContent).toContain('新来的'),
      { timeout: 1500 }
    );
  });

  it('刚保存的片紧跟着被删 / 移走，面板立刻移除（自写守卫只挡增改，不挡删除）', async () => {
    const { app, vault } = seedVault();
    createOverlay(app);
    const PATH = '我的/影视/《瑞克和莫蒂》.md';
    expect(M.items.some((i) => i.name === '瑞克和莫蒂')).toBe(true);
    noteSelfWrite(PATH); // 复刻「面板 1.5s 内刚写过它」
    vault.files.delete(PATH);
    emitDomainEvent('vault:md-deleted', { path: PATH });
    await vi.waitFor(() => expect(M.items.some((i) => i.name === '瑞克和莫蒂')).toBe(false), { timeout: 1500 });
  });

  it('保存时事件抢先到（写盘未返回）也不回灌：写前登记自写，防抖那一拍直接让给内存', async () => {
    const { app, vault } = seedVault();
    createOverlay(app);
    const root = document.querySelector('[data-cinema-root]') as HTMLElement;
    const PATH = '我的/影视/《瑞克和莫蒂》.md';
    // 真机时序：processFrontMatter 内部就发 modify，await 返回前防抖计时已经起跑——
    // 把桩改成「先发事件再落盘」，复刻这段竞态
    const fm = app.fileManager.processFrontMatter;
    const spy = vi.spyOn(app.fileManager, 'processFrontMatter').mockImplementation(async (file: any, cb: any) => {
      emitDomainEvent('vault:md-indexed', { path: file.path });
      await fm(file, cb);
    });
    clickEl(pcardByName(root, '瑞克和莫蒂'));
    clickEl((root.querySelector('.cn-modal') as HTMLElement).querySelector('.j-edit'));
    const form = root.querySelector('.cn-modal') as HTMLElement;
    clickEl(form.querySelector('[data-f-st="已看"]'));
    clickEl(form.querySelector('.j-save'));
    await vi.waitFor(() => expect(hasNotice(/已保存「/)).toBe(true));
    await new Promise((r) => setTimeout(r, 500)); // 过掉 300ms 防抖窗口
    spy.mockRestore();
    expect(vault.files.get(PATH)).toContain('状态: 已看');
    expect(M.items.find((i) => i.name === '瑞克和莫蒂')!.status, '写盘途中到的重建不许把新值盖回').toBe(2);
  });

  it('编辑改名 → 已存在同名被拦（锁保存按钮 + 写明原因，点不动、不落盘）', async () => {    const { app, vault } = seedVault();
    createOverlay(app);
    const root = document.querySelector('[data-cinema-root]') as HTMLElement;
    clickEl(pcardByName(root, '瑞克和莫蒂'));
    clickEl((root.querySelector('.cn-modal') as HTMLElement).querySelector('.j-edit'));
    const form = root.querySelector('.cn-modal') as HTMLElement;
    const nameInput = form.querySelector('.j-name') as HTMLInputElement;
    nameInput.value = '星际穿越';
    nameInput.dispatchEvent(new Event('input', { bubbles: true }));
    const saveBtn = form.querySelector('.j-save') as HTMLButtonElement;
    expect(saveBtn.disabled).toBe(true); // issue 394：重名即锁按钮，不再只靠点击后弹 toast
    expect(saveBtn.textContent).toBe('已存在同名影视');
    clickEl(saveBtn); // 禁用态点击不派发 → 无声拦截，弹窗留在原地
    expect(vault.files.has('我的/影视/《瑞克和莫蒂》.md')).toBe(true);
    expect(form.querySelector('.j-name')).toBeTruthy();
  });

  it('编辑改名 → 名字改回不冲突即解锁按钮、文案复位（issue 394）', async () => {
    const { app } = seedVault();
    createOverlay(app);
    const root = document.querySelector('[data-cinema-root]') as HTMLElement;
    clickEl(pcardByName(root, '瑞克和莫蒂'));
    clickEl((root.querySelector('.cn-modal') as HTMLElement).querySelector('.j-edit'));
    const form = root.querySelector('.cn-modal') as HTMLElement;
    const nameInput = form.querySelector('.j-name') as HTMLInputElement;
    const saveBtn = form.querySelector('.j-save') as HTMLButtonElement;
    nameInput.value = '星际穿越';
    nameInput.dispatchEvent(new Event('input', { bubbles: true }));
    expect(saveBtn.disabled).toBe(true);
    nameInput.value = '瑞克和莫蒂';
    nameInput.dispatchEvent(new Event('input', { bubbles: true }));
    expect(saveBtn.disabled).toBe(false);
    expect(saveBtn.textContent).toBe('保存');
  });

  it('编辑改名 → 非法字符拦截（notice 报错，不重命名）', async () => {
    const { app, vault } = seedVault();
    createOverlay(app);
    const root = document.querySelector('[data-cinema-root]') as HTMLElement;
    clickEl(pcardByName(root, '瑞克和莫蒂'));
    clickEl((root.querySelector('.cn-modal') as HTMLElement).querySelector('.j-edit'));
    const form = root.querySelector('.cn-modal') as HTMLElement;
    (form.querySelector('.j-name') as HTMLInputElement).value = 'a/b';
    clickEl(form.querySelector('.j-save'));
    await vi.waitFor(() => expect(hasNotice(/非法字符/)).toBe(true));
    expect(vault.files.has('我的/影视/《瑞克和莫蒂》.md')).toBe(true);
  });

  it('添加表单：正面只有名称+状态；解析翻面后背面是详情形制、分类可下拉改（issue 395）', async () => {
    const { app, vault } = seedVault();
    createOverlay(app);
    const root = document.querySelector('[data-cinema-root]') as HTMLElement;
    clickEl(root.querySelector('[data-cinema-add]'));
    const form = root.querySelector('.cn-modal') as HTMLElement;
    expect(form.querySelector('.cn-modal-title')?.textContent).toBe('添加影视');
    expect((form.querySelector('.j-name') as HTMLInputElement).value).toBe('');
    expect(form.querySelector('[data-f-st="想看"]')?.classList.contains('is-on')).toBe(true);
    // 正面只有名称 + 状态 + 解析（2026-09-21 拍板）；分类不在正面，
    // 评分/影评在正面状态下方但默认（想看）隐藏
    expect(form.querySelector('.form-face--front .j-tags')).toBeNull();
    expect(form.querySelector('.form-face--front .j-rating')).toBeTruthy();
    expect((form.querySelector('.form-face--front .j-rating') as HTMLElement).style.display).toBe('none');
    expect((form.querySelector('.form-face--front .j-review') as HTMLElement).style.display).toBe('none');
    expect(form.querySelector('.j-parse')).toBeTruthy();
    // 解析 → 翻到背面（断言翻转类而非视觉过渡）
    (form.querySelector('.j-name') as HTMLInputElement).value = '新片A';
    clickEl(form.querySelector('.j-parse'));
    await vi.waitFor(() => expect(form.querySelector('.form-flip')?.classList.contains('is-flipped')).toBe(true));
    // 背面 = 详情弹窗形制（dm-head + 豆瓣信息 + 热门短评）；评分/影评不在背面（在正面状态下方）
    expect(form.querySelector('.form-face--back .dm-title')).toBeTruthy();
    expect(form.querySelector('.form-face--back .j-rating')).toBeNull();
    expect(form.querySelector('.form-face--back .j-review')).toBeNull();
    // 分类徽标 → 点开下拉 → 选中即回填（同时收起）。
    // 展开态走 .is-open 类而非 hidden 属性：hidden 是瞬切、没有中间态（styles.css 全域动效段）
    const pickTag = form.querySelector('.form-face--back [data-pick="tag"]') as HTMLElement;
    expect(pickTag).toBeTruthy();
    expect((form.querySelector('[data-pick-list="tag"]') as HTMLElement).classList.contains('is-open')).toBe(false);
    clickEl(pickTag);
    expect((form.querySelector('[data-pick-list="tag"]') as HTMLElement).classList.contains('is-open')).toBe(true);
    clickEl(form.querySelector('[data-pick-list="tag"] [data-f-tag="美剧"]'));
    expect((form.querySelector('.form-face--back [data-pick="tag"]') as HTMLElement).textContent).toContain('美剧');
    expect((form.querySelector('[data-pick-list="tag"]') as HTMLElement).classList.contains('is-open')).toBe(false);
    clickEl(form.querySelector('.j-save'));
    await vi.waitFor(() => expect(vault.files.has('我的/影视/《新片A》.md')).toBe(true));
    expect(M.items[0].name).toBe('新片A'); // 新增置首
    expect(M.items[0].typeTag).toBe('美剧'); // 下拉选的分类落盘
    await vi.waitFor(() => expect(root.querySelectorAll('.d-scroll .pcard').length).toBe(5)); // renderAll 落地
  });


  // issue 498 / ADR-0210：名称索引联想——候选带年份·评分·类别小注；选中携带 sid 解析直取。
  // 同名条目取最优评分一行作为 sid 载体（onPick 只有名称串，重名不二选一，其余走手输检索）。
  it('名称索引下拉：小注参考值 + 选中携带 sid 解析（索引未下载则静默缺席）', async () => {
    const { app, vault } = seedVault();
    vault.files.set('.obsidian/plugins/bz/downloads/cinema-douban-index.json', JSON.stringify({
      version: 1,
      updatedAt: '2026-09-27',
      stats: { total: 3, kinds: [['电视剧', 2], ['电影', 1]] },
      rows: [
        ['星际穿越', '2014', '9.4', '电影', '1889243'],
        ['三体', '2023', '8.7', '电视剧', '26647087'],
        ['三体', '2011', '8.9', '电视剧', '5351484'],
      ],
    }));
    resetDoubanNameIndexCache();
    const seenSids: Array<string | undefined> = [];
    configureFetchQueue({
      preview: (a, name, sid) => {
        seenSids.push(sid);
        return cannedPreview(a, name);
      },
    });
    createOverlay(app);
    const root = document.querySelector('[data-cinema-root]') as HTMLElement;
    clickEl(root.querySelector('[data-cinema-add]'));
    const form = root.querySelector('.cn-modal') as HTMLElement;
    const input = form.querySelector('.j-name') as HTMLInputElement;
    // 输入触发联想（索引异步加载 → waitFor 轮询到候选出现为止）；同名去重取最优一行
    await vi.waitFor(() => {
      input.value = '三体';
      input.dispatchEvent(new Event('input', { bubbles: true }));
      expect(form.querySelectorAll('.bz-popover-item').length).toBe(1);
    });
    // 小注 = 年份 · 评分 · 类别（用户点名的三件参考值）
    const popover = form.querySelector('.bz-popover') as HTMLElement;
    expect(popover.textContent).toContain('2011');
    expect(popover.textContent).toContain('评分 8.9');
    expect(popover.textContent).toContain('电视剧');
    // 选中 → 名称回填 + 收下拉
    clickEl(form.querySelector('.bz-popover-item'));
    expect(input.value).toBe('三体');
    expect(form.querySelector('.bz-popover')).toBeNull();
    // 解析：罐头收到索引携带的 sid（生产侧据此跳过按名搜索直取 ApiZero）
    clickEl(form.querySelector('.j-parse'));
    await vi.waitFor(() => expect(form.querySelector('.form-flip')?.classList.contains('is-flipped')).toBe(true));
    expect(seenSids[0]).toBe('5351484');
  });

  it('名称索引未下载：联想静默缺席，手输+解析照常（回落既有三路检索）', async () => {
    const { app } = seedVault(); // 不预置索引产物
    resetDoubanNameIndexCache();
    const seen: Array<string | undefined> = [];
    configureFetchQueue({
      preview: (a, name, sid) => {
        seen.push(sid);
        return cannedPreview(a, name);
      },
    });
    createOverlay(app);
    const root = document.querySelector('[data-cinema-root]') as HTMLElement;
    clickEl(root.querySelector('[data-cinema-add]'));
    const form = root.querySelector('.cn-modal') as HTMLElement;
    const input = form.querySelector('.j-name') as HTMLInputElement;
    input.value = '新片B';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    await new Promise((r) => setTimeout(r, 20)); // 给异步挂载/读盘留一拍
    expect(form.querySelector('.bz-popover')).toBeNull(); // 静默：无下拉、无报错
    clickEl(form.querySelector('.j-parse'));
    await vi.waitFor(() => expect(form.querySelector('.form-flip')?.classList.contains('is-flipped')).toBe(true));
    expect(seen[0]).toBeUndefined(); // 无 sid → 走按名检索（现状语义）
  });

  // 2026-09-21 用户点名：点「已看」就要能当场填评分影评——字段在正面状态下方（不等解析翻面）
  it('添加流点已看：正面状态下方展开评分/影评，可填并随建档落盘', async () => {
    const { app, vault } = seedVault();
    createOverlay(app);
    const root = document.querySelector('[data-cinema-root]') as HTMLElement;
    clickEl(root.querySelector('[data-cinema-add]'));
    const form = root.querySelector('.cn-modal') as HTMLElement;
    // 正面点「已看」：字段就地展开（还没解析、还没翻面）
    clickEl(form.querySelector('.form-face--front [data-f-st="已看"]'));
    expect((form.querySelector('.form-face--front .j-rating') as HTMLElement).style.display).toBe('');
    expect((form.querySelector('.form-face--front .j-review') as HTMLElement).style.display).toBe('');
    (form.querySelector('.form-face--front .j-range') as HTMLInputElement).value = '8.8';
    (form.querySelector('.form-face--front .j-review-t') as HTMLTextAreaElement).value = '年度最佳';
    (form.querySelector('.j-name') as HTMLInputElement).value = '已看新片';
    clickEl(form.querySelector('.j-parse'));
    await vi.waitFor(() => expect(form.querySelector('.form-flip')?.classList.contains('is-flipped')).toBe(true));
    // 背面把「我的记录」显示出来（issue 409 追加拍板）：只读、与详情弹窗同形制
    const back = form.querySelector('.form-face--back') as HTMLElement;
    expect(back.querySelector('.dm-rating')?.textContent, '评分显示').toBe('8.8');
    expect(back.querySelector('.dm-stars'), '星级与分数齐出').toBeTruthy();
    expect(back.querySelector('.dm-review')?.textContent).toBe('年度最佳');
    expect(back.querySelector('.dm-date')?.textContent, '观影日期显示').toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(back.querySelector('.j-range'), '背面只读展示，不带控件').toBeNull();
    expect(back.querySelector('.j-review-t')).toBeNull();
    // 分类回填会整行重写徽标行（updateBadges）——记录件必须独立成行、在这之后仍活着
    // （2026-09-21 用户实测：塞进徽标行的评分/日期在分类到手后被冲掉）
    await vi.waitFor(() => expect(back.querySelector('[data-pick="tag"]'), '分类已回填（骨架换成真徽标）').toBeTruthy());
    expect(back.querySelector('.dm-rating')?.textContent, '分类回填后评分还在').toBe('8.8');
    expect(back.querySelector('.dm-date')?.textContent, '分类回填后观影日期还在').toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(back.querySelector('.dm-review')?.textContent, '影评还在').toBe('年度最佳');
    clickEl(form.querySelector('.j-save'));
    await vi.waitFor(() => expect(vault.files.has('我的/影视/《已看新片》.md')).toBe(true));
    expect(M.items[0].rating).toBe(8.8);
    expect(M.items[0].review).toBe('年度最佳');
    expect(vault.files.get('我的/影视/《已看新片》.md')).toContain('影评: 年度最佳');
    // 背面显示的日子 = 真存下去的那一天（watchDateOf 单源）
    expect(vault.files.get('我的/影视/《已看新片》.md'))
      .toContain(`观影日期: "${(back.querySelector('.dm-date')?.textContent ?? '').slice(0, 10)}`);
  });

  it('CM2：新增重名 → 锁保存按钮且不落盘不留幽灵条目（issue 394）', async () => {
    const { app, vault } = seedVault();
    createOverlay(app);
    const root = document.querySelector('[data-cinema-root]') as HTMLElement;
    clickEl(root.querySelector('[data-cinema-add]'));
    const form = root.querySelector('.cn-modal') as HTMLElement;
    const nameInput = form.querySelector('.j-name') as HTMLInputElement;
    nameInput.value = '星际穿越';
    nameInput.dispatchEvent(new Event('input', { bubbles: true }));
    clickEl(form.querySelector('[data-f-st="已看"]'));
    const saveBtn = form.querySelector('.j-save') as HTMLButtonElement;
    expect(saveBtn.disabled).toBe(true);
    expect(saveBtn.textContent).toBe('已存在同名影视');
    clickEl(saveBtn); // 禁用态点击无效 → 不落盘、不留幽灵条目
    expect(M.items.filter((i) => i.name === '星际穿越').length).toBe(1);
    void vault;
  });

  it('重名实时反馈：新增时输入已有名称 → 输入框标危险色，改正即消（issue 394）', async () => {
    const { app } = seedVault();
    createOverlay(app);
    const root = document.querySelector('[data-cinema-root]') as HTMLElement;
    clickEl(root.querySelector('[data-cinema-add]'));
    const form = root.querySelector('.cn-modal') as HTMLElement;
    const nameInput = form.querySelector('.j-name') as HTMLInputElement;
    expect(nameInput.classList.contains('is-dup')).toBe(false);
    nameInput.value = '星际穿越';
    nameInput.dispatchEvent(new Event('input', { bubbles: true }));
    expect(nameInput.classList.contains('is-dup')).toBe(true);
    nameInput.value = '星际穿越 2';
    nameInput.dispatchEvent(new Event('input', { bubbles: true }));
    expect(nameInput.classList.contains('is-dup')).toBe(false);
  });

  it('重名实时反馈：编辑时输入自身原名不标红，改名撞他片才标红（issue 394）', async () => {
    const { app } = seedVault();
    createOverlay(app);
    const root = document.querySelector('[data-cinema-root]') as HTMLElement;
    clickEl(pcardByName(root, '瑞克和莫蒂'));
    clickEl((root.querySelector('.cn-modal') as HTMLElement).querySelector('.j-edit'));
    const form = root.querySelector('.cn-modal') as HTMLElement;
    const nameInput = form.querySelector('.j-name') as HTMLInputElement;
    expect(nameInput.value).toBe('瑞克和莫蒂');
    expect(nameInput.classList.contains('is-dup')).toBe(false); // 自身原名不算重名
    nameInput.value = '星际穿越';
    nameInput.dispatchEvent(new Event('input', { bubbles: true }));
    expect(nameInput.classList.contains('is-dup')).toBe(true);
  });

  it('搜索过滤：防抖后局部刷新计数与网格', async () => {
    const { app } = seedVault();
    createOverlay(app);
    const root = document.querySelector('[data-cinema-root]') as HTMLElement;
    const input = root.querySelector('.j-q') as HTMLInputElement;
    input.value = '瑞克';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    await vi.waitFor(() => expect(root.querySelectorAll('.d-scroll .pcard').length).toBe(1), { timeout: 2000 });
    expect(root.querySelector('.d-head .j-cnt')?.textContent).toBe('· 1 部');
  });

  it('排序 seg 切换：按评分 → 高分在前', () => {
    const { app } = seedVault();
    createOverlay(app);
    const root = document.querySelector('[data-cinema-root]') as HTMLElement;
    clickEl(Array.from(root.querySelectorAll('.j-sort button')).find((b) => b.textContent === '按评分'));
    expect(M.sortMode).toBe('rating');
    expect(root.querySelector('.d-scroll .pcard .pname')?.textContent).toBe('星际穿越');
    expect(root.querySelector('.j-sort button.is-on')?.textContent).toBe('按评分');
  });

  it('AI 页按需触发：切页不自动发请求；sp-back 回列表；工具再点回列表（toggle）', () => {
    const { app } = seedVault();
    createOverlay(app);
    const root = document.querySelector('[data-cinema-root]') as HTMLElement;
    clickEl(root.querySelector('[data-tool="ai"]'));
    expect(M.view).toBe('ai');
    expect(M.aiRunning).toBe(false);
    expect(root.querySelector('.sp-head .sp-title')?.textContent).toBe('AI 荐片');
    expect(root.querySelector('[data-cinema-ai-start]')?.textContent).toContain('开始推荐');
    clickEl(root.querySelector('.sp-back'));
    expect(M.view).toBe('list');
    expect(root.querySelector('.d-head')).toBeTruthy();
    clickEl(root.querySelector('[data-tool="ai"]'));
    expect(M.view).toBe('ai');
    clickEl(root.querySelector('[data-tool="ai"]'));
    expect(M.view).toBe('list');
  });

  it('AI 返回钮委托收窄到 .sp-back（复审 P2②：不再误撞换面表单的背面容器 .j-back）', () => {
    // 源码文本守卫：委托目标必须是钮本体 .sp-back——换面表单的背面容器也叫 .j-back，
    // 按它委托时点背面任何内容都会静默切视图（M.view='list' + renderAll）。
    const src = readFileSync(join(process.cwd(), 'src/cinema/ui.ts'), 'utf8');
    expect(src, '委托认钮本体').toMatch(/closest\('\.sp-back'\)/);
    expect(src, '不再按 .j-back 委托（与换面背面容器同名）').not.toMatch(/closest\('\.j-back'\)/);
  });

  it('进 AI 页筛选段熄灭、底片固定到入口；返回恢复先前选中高亮（桌面）', () => {
    const { app } = seedVault();
    createOverlay(app);
    const root = document.querySelector('[data-cinema-root]') as HTMLElement;
    // 先选中类型 + 状态（剧集 + 已看 → 状态行高亮）
    clickEl(root.querySelector('[data-g="剧集"]'));
    clickEl(root.querySelector('[data-s="已看"]'));
    expect(root.querySelector('.rail-item.is-on')?.textContent).toContain('已看');
    // 进 AI 页：筛选状态保留，筛选段整组熄灭——但 tool 入口点亮（底片的回落目标，issue 409）
    clickEl(root.querySelector('[data-tool="ai"]'));
    expect(M.view).toBe('ai');
    expect(M.typeFilter).toBe('剧集');
    expect(M.statusFilter).toBe('已看');
    expect(root.querySelector('.rail-sec .rail-item.is-on'), '筛选段熄灭').toBeNull();
    expect(root.querySelector('.rail-foot .rail-item.is-on')?.textContent, '底片固定到 AI 荐片入口').toContain('AI 荐片');
    // 返回：先前选中的高亮原样恢复，入口熄灭
    clickEl(root.querySelector('.sp-back'));
    expect(M.view).toBe('list');
    expect(root.querySelector('.rail-item.is-on')?.textContent).toContain('已看');
    expect(root.querySelector('.rail-foot .rail-item.is-on'), '离开 AI 页入口不再点亮').toBeNull();
    // 观影分析：覆盖面板的一层（ADR-0175）——面板视图与 rail 高亮都不动，层挂在面板之上
    clickEl(root.querySelector('[data-film-open]'));
    expect(document.querySelector('.bz-yb')).toBeTruthy();
    expect(M.view).toBe('list');
    expect(root.querySelector('.rail-item.is-on')?.textContent).toContain('已看');
    closeYearbookOverlay();
  });

  it('AI 结果页：已在库中禁用 + 豆瓣外链 + 换一批；等待页文案', () => {
    const { app } = seedVault();
    createOverlay(app);
    const root = document.querySelector('[data-cinema-root]') as HTMLElement;
    clickEl(root.querySelector('[data-tool="ai"]'));
    M.aiResult = [
      { title: '星际穿越', type: '电影', director: '诺兰', reason: '同偏好' },
      { title: '新片X', type: '电影', director: '', reason: '' },
    ];
    M.renderFn?.();
    expect(root.querySelectorAll('.rec-list .rec-card').length).toBe(2);
    const inlib = Array.from(root.querySelectorAll('.rec-add')).find((b) => b.textContent === '已在库中') as HTMLButtonElement;
    expect(inlib.disabled).toBe(true);
    const addBtn = Array.from(root.querySelectorAll('.rec-add')).find((b) => b.textContent === '＋ 想看') as HTMLButtonElement;
    expect(addBtn.disabled).toBe(false);
    const link = root.querySelector('.rec-name a') as HTMLAnchorElement;
    expect(link.getAttribute('href')).toBe('https://movie.douban.com/search?q=' + encodeURIComponent('星际穿越'));
    expect(root.querySelector('.j-ai-more')?.textContent).toContain('换一批');
    M.aiRunning = true;
    M.aiWaitMsg = 'AI 正在分析你的观影口味…';
    M.renderFn?.();
    expect(root.querySelector('.ai-guide .ai-title')?.textContent).toContain('正在分析');
    M.aiRunning = false;
    M.aiResult = null;
    M.renderFn?.();
  });

  it('错误页「重试」按基准分流：找同类失败重试仍找同类；荐片失败重试仍是荐片', async () => {
    const { app } = seedVault();
    createOverlay(app);
    const root = document.querySelector('[data-cinema-root]') as HTMLElement;
    setAISettingsProvider(() => ({ aiProvider: 'deepseek', deepseekApiKey: 'test-key' }));
    resetAIProviderCache();
    setApp(app);
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('no net')));
    const { requestUrl } = await import('obsidian');
    (requestUrl as any).mockResolvedValue({ status: 200, text: 'nope' });

    const base = M.items.find((i) => i.name === '星际穿越')!;
    await runSimilarRecommend(base, app);
    expect(M.aiError).toContain('AI 分析失败');
    expect(root.querySelector('[data-cinema-ai-start]')?.textContent).toContain('重试');
    clickEl(root.querySelector('[data-cinema-ai-start]'));
    expect(M.aiBase?.name).toBe('星际穿越');
    await vi.waitFor(() => expect(M.aiRunning).toBe(false));

    await runAIRecommend(app);
    expect(M.aiError).toContain('AI 分析失败');
    clickEl(root.querySelector('[data-cinema-ai-start]'));
    expect(M.aiBase).toBeNull();
    await vi.waitFor(() => expect(M.aiRunning).toBe(false));
  });

  it('AI 结果「＋想看」：经 quickAddWant 落盘想看笔记（vault 自动刷新链回列表）', async () => {
    const { app, vault } = seedVault();
    createOverlay(app);
    const root = document.querySelector('[data-cinema-root]') as HTMLElement;
    clickEl(root.querySelector('[data-tool="ai"]'));
    M.aiResult = [{ title: '推荐新片', type: '电影', reason: '' }];
    M.renderFn?.();
    clickEl(root.querySelector('.rec-add'));
    await vi.waitFor(() => expect(vault.files.has('我的/影视/《推荐新片》.md')).toBe(true));
    emitDomainEvent('vault:md-created', { path: '我的/影视/《推荐新片》.md' });
    await vi.waitFor(() => {
      const btn = Array.from(root.querySelectorAll('.rec-add')).find((b) => b.textContent === '已在库中') as HTMLButtonElement | undefined;
      expect(btn?.disabled).toBe(true); // 自动刷新后同名推荐置已在库中（闭环）
    });
  });

  it('观影分析：覆盖影院面板的一层 25 幕 + 点框外关闭；空库给空态且添加可直达（ADR-0175）', () => {
    const { app } = seedVault();
    createOverlay(app);
    const root = document.querySelector('[data-cinema-root]') as HTMLElement;
    clickEl(root.querySelector('[data-film-open]'));
    const ovl = document.querySelector('.bz-yb') as HTMLElement;
    expect(ovl).toBeTruthy();
    expect(ovl.querySelectorAll('.bz-yb-scn').length).toBe(25);
    // 影片里没有 DOM 文案（页眉/页脚已去，片名只在开卷那团粒子的画布里）
    const film = ovl.querySelector('.bz-yb-film') as HTMLElement;
    expect(ovl.dataset.cur).toBe('01'); // data-cur 由引擎写在层根（固定层已挪到滚动容器外）
    expect(film.textContent).not.toContain('观影分析');
    expect(M.view).toBe('list'); // 面板视图不动（层不是视图切换）
    // 覆盖层形态：纸面在 .bz-yb-box 里、桌面不给关闭按钮（jsdom 非移动环境）、层根即遮罩
    expect(ovl.querySelector('.bz-yb-box'), '层框在').toBeTruthy();
    expect(ovl.querySelector('[data-yb-close]'), '桌面无关闭钮').toBeNull();
    expect(M.currentOverlay, '面板在层下原样待命').toBeTruthy();
    clickEl(ovl); // 点层根 = 点框外
    expect(document.querySelector('.bz-yb'), '点框外即关').toBeNull();
    expect(M.currentOverlay, '关掉的只有层').toBeTruthy();
    // 空库：一条影视都没有 → 空态（带添加动作）；命令入口面板没开时先开面板再盖层
    closeOverlay();
    const app2 = makeApp(new MockVault());
    ensureCinema(app2);
    rebuildItems(app2);
    openCinemaAnalysis(app2);
    expect(document.querySelector('[data-cinema-root]'), '命令入口先把面板开起来').toBeTruthy();
    const ovl2 = document.querySelector('.bz-yb') as HTMLElement;
    expect(ovl2.querySelector('.bz-yb-blank')?.textContent).toContain('影院还是空的');
    clickEl(ovl2.querySelector('[data-cinema-analysis-add]'));
    expect(document.querySelector('.bz-yb')).toBeNull(); // 先收层
    expect(document.querySelector('.cn-modal .j-name')).toBeTruthy(); // 再开表单
    closeOverlay();
  });

  it('openCinemaAnalysis 直达：独立全屏观影志（面板没开也能看）；重复调用不叠层', () => {
    const { app } = seedVault();
    openCinemaAnalysis(app);
    const ovl = document.querySelector('.bz-yb') as HTMLElement;
    expect(ovl).toBeTruthy();
    expect(ovl.querySelectorAll('.bz-yb-scn').length).toBe(25);
    openCinemaAnalysis(app); // 已开：不叠第二层
    expect(document.querySelectorAll('.bz-yb').length).toBe(1);
    expect(document.querySelector('.bz-yb')).toBe(ovl); // 还是同一层（只晃一下）
    closeYearbookOverlay();
    expect(document.querySelector('.bz-yb')).toBeNull();
  });

  it('openAddModalDirect 命令直达：未开面板先建面板再开表单', () => {
    const { app } = seedVault();
    openAddModalDirect(app);
    expect(document.querySelector('.bz-panel-overlay')).toBeTruthy();
    expect(document.querySelector('.cn-modal .j-name')).toBeTruthy();
    closeOverlay();
  });

  it('topifyZ 动态发号；ESC 先关弹窗后关面板；点遮罩关面板', () => {
    const { app } = seedVault();
    createOverlay(app);
    const overlay = document.querySelector('.bz-panel-overlay') as HTMLElement;
    const root = overlay.querySelector('[data-cinema-root]') as HTMLElement;
    expect(Number(overlay.style.zIndex)).toBeGreaterThan(0);
    clickEl(root.querySelector('[data-cinema-add]'));
    expect(root.querySelector('.cn-modal')).toBeTruthy();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(root.querySelector('.cn-modal')).toBeNull();
    expect(M.currentOverlay).not.toBeNull();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(M.currentOverlay).toBeNull();
    createOverlay(app);
    const overlay2 = document.querySelector('.bz-panel-overlay') as HTMLElement;
    overlay2.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(M.currentOverlay).toBeNull();
  });

  it('关闭面板复位视图：AI 页不跨开合残留', () => {
    const { app } = seedVault();
    createOverlay(app);
    const root = document.querySelector('[data-cinema-root]') as HTMLElement;
    clickEl(root.querySelector('[data-tool="ai"]'));
    expect(M.view).toBe('ai');
    closeOverlay();
    createOverlay(app);
    expect(M.view).toBe('list');
    expect(document.querySelector('[data-cinema-root] .d-head')).toBeTruthy();
    closeOverlay();
  });

  it('放映期间 vault 变更不打断：不重绑引擎/不叠层（观影志是打开时的快照）', async () => {
    const { vault, app } = seedVault();
    openCinemaAnalysis(app);
    const ovl = document.querySelector('.bz-yb') as HTMLElement;
    expect(ovl.querySelectorAll('.bz-yb-scn').length).toBe(25);
    vault.files.set('我的/影视/《新片》.md', md(`---
tags: [电影]
评分: 8
观影日期: 2026-08-02
---`));
    emitDomainEvent('vault:md-created', { path: '我的/影视/《新片》.md' });
    await new Promise((r) => setTimeout(r, 400)); // 等过面板自动刷新的防抖窗口
    // 层还是那一层、还在原地（放映不因后台刷新跳回片头）
    expect(document.querySelectorAll('.bz-yb').length).toBe(1);
    expect(document.querySelector('.bz-yb')).toBe(ovl);
    closeYearbookOverlay();
  });

  // ======================= 移动端（mob 壳） ================
  it('移动端：mob 壳渲染（m-head 添加/导入/AI/分析/关闭 + chips 10 + m-grid）', () => {
    setSettingsProvider(() => ({ cinemaFolderPath: '我的/影视' }) as any);
    const { app } = seedMobile();
    createOverlay(app);
    const root = document.querySelector('section.mob.bz-cinema--midnight') as HTMLElement;
    expect(root).toBeTruthy();
    expect(root.querySelectorAll('.m-acts .m-tool').length).toBe(5); // 导入/我账号的/AI/分析/关闭（设置钮退役，添加钮为 .add）
    expect(root.querySelector('.j-mclose')).toBeTruthy(); // 落域适配：移动关闭钮
    expect(root.querySelectorAll('.m-chips .chip').length).toBe(10);
    expect(root.querySelectorAll('.m-grid .pcard').length).toBe(4);
    expect(root.querySelector('.j-mtitle')?.textContent).toBe('全部');
    expect(root.querySelector('.j-mcnt')?.textContent).toBe('· 4');
    expect(document.querySelector('.d-rail')).toBeNull(); // 按端渲染其一
  });

  it('移动端 chip 切换 + ✦ 再点回列表（落域适配）+ ✕ 关闭', () => {
    const { app } = seedMobile();
    createOverlay(app);
    const root = document.querySelector('section.mob.bz-cinema--midnight') as HTMLElement;
    clickEl(root.querySelector('.chip[data-c="剧集"]'));
    expect(root.querySelectorAll('.m-grid .pcard').length).toBe(1);
    expect(root.querySelector('.j-mtitle')?.textContent).toBe('剧集');
    clickEl(root.querySelector('.j-mai'));
    expect(root.querySelector('.j-mview')?.classList.contains('sp-body')).toBe(true);
    clickEl(root.querySelector('.j-mai'));
    expect(root.querySelector('.j-mview')?.classList.contains('m-scroll')).toBe(true);
    clickEl(root.querySelector('.j-mclose'));
    expect(M.currentOverlay).toBeNull();
  });

  it('移动端进 AI 页 chips 整体熄灭（含「全部」）；再点回列表恢复先前高亮（与桌面同口径）', () => {
    const { app } = seedMobile();
    createOverlay(app);
    const root = document.querySelector('section.mob.bz-cinema--midnight') as HTMLElement;
    clickEl(root.querySelector('.chip[data-c="剧集"]'));
    expect(root.querySelector('.chip.is-on')?.textContent).toContain('剧集');
    // 观影分析（mob 同走独立全屏放映室）：面板视图与 chips 高亮都不动
    clickEl(root.querySelector('.j-mstat'));
    expect(document.querySelector('.bz-yb')).toBeTruthy();
    expect(M.view).toBe('list');
    expect(root.querySelector('.chip.is-on')?.textContent).toContain('剧集');
    closeYearbookOverlay();
    // AI 页：筛选状态保留，chips 整条熄灭
    clickEl(root.querySelector('.j-mai'));
    expect(M.view).toBe('ai');
    expect(M.typeFilter).toBe('剧集');
    expect(root.querySelector('.chip.is-on')).toBeNull();
    // 再点回列表：先前选中的高亮原样恢复
    clickEl(root.querySelector('.j-mai'));
    expect(M.view).toBe('list');
    expect(root.querySelector('.chip.is-on')?.textContent).toContain('剧集');
  });

  // 回归（2026-09-10 真机反馈）：AI 荐片页点 chips 无反应——chips 行在移动壳里常驻，
  // 但 chip 分支唯独没复位 M.view，筛选改了而页面仍停在 AI 页。
  it('移动端：AI 页点 chips 回落海报列表（类型与状态两条路径）', () => {
    const { app } = seedMobile();
    createOverlay(app);
    const root = document.querySelector('section.mob.bz-cinema--midnight') as HTMLElement;
    // AI 页 → 点类型 chip
    clickEl(root.querySelector('.j-mai'));
    expect(M.view).toBe('ai');
    clickEl(root.querySelector('.chip[data-c="剧集"]'));
    expect(M.view).toBe('list');
    expect(root.querySelector('.j-mview')?.classList.contains('m-scroll')).toBe(true);
    expect(root.querySelectorAll('.m-grid .pcard').length).toBe(1);
    // 观影分析是独立全屏放映室（不再有停在分析页的状态）：chips 语义只跟 AI 页 + 列表联动
    clickEl(root.querySelector('.j-mstat'));
    expect(document.querySelector('.bz-yb')).toBeTruthy();
    closeYearbookOverlay();
    // AI 页 → 点状态 chip（进 ai 不清筛选；chip 点击回落列表并叠加所选状态）
    clickEl(root.querySelector('.j-mai'));
    expect(M.view).toBe('ai');
    clickEl(root.querySelector('.chip[data-s="已看"]'));
    expect(M.view).toBe('list');
    expect(root.querySelectorAll('.m-grid .pcard').length).toBe(1); // 剧集 ∩ 已看 = 绝命毒师（类型筛选被保留）
  });

  it('移动端搜索：防抖全刷 + 标题/计数联动', async () => {
    const { app } = seedMobile();
    createOverlay(app);
    const root = document.querySelector('section.mob.bz-cinema--midnight') as HTMLElement;
    const input = root.querySelector('.j-mq') as HTMLInputElement;
    input.value = '绝命';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    await vi.waitFor(() => expect(root.querySelectorAll('.m-grid .pcard').length).toBe(1), { timeout: 2000 });
    expect(root.querySelector('.j-mcnt')?.textContent).toBe('· 1');
  });

  it('搜索清除钮三路同步（效率#12 全域口径）：输入即显、ESC/✕ 即隐 + 框值同清', async () => {
    const { app } = seedMobile();
    createOverlay(app);
    const root = document.querySelector('section.mob.bz-cinema--midnight') as HTMLElement;
    const input = root.querySelector('.j-mq') as HTMLInputElement;
    const btn = root.querySelector('[data-cinema-clear]') as HTMLElement;
    expect(btn).toBeTruthy();
    expect(btn.hidden).toBe(true); // 无词初始态
    // input：有词即显
    input.value = '绝命';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    expect(btn.hidden).toBe(false);
    // ESC 清词：框值同清 + 钮即隐（mob 框随壳常驻，不随 renderAll 重建）；
    // 有词分支要求 M.searchKeyword 已落地（300ms 防抖），先等尾触
    await vi.waitFor(() => expect(M.searchKeyword).toBe('绝命'), { timeout: 2000 });
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    expect(input.value).toBe('');
    expect(btn.hidden).toBe(true);
    // ✕ 点击：框值同清 + 钮即隐 + 状态词清空
    input.value = '瑞克';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    expect(btn.hidden).toBe(false);
    btn.click();
    expect(input.value).toBe('');
    expect(btn.hidden).toBe(true);
    expect(M.searchKeyword).toBe('');
  });

  // 抽屉已统一到 core/item-actions（.bz-item-sheet，挂 document.body，皮肤 cn-sheet-skin）；
  // 手势 = core/dom.longPress（touchstart 被动监听，500ms）。
  it('移动端长按 → core 底部抽屉（头=名称+meta，动作项按状态）；越过静置窗口后遮罩点击关闭', () => {
    vi.useFakeTimers();
    try {
      const { app } = seedMobile();
      createOverlay(app);
      const root = document.querySelector('section.mob.bz-cinema--midnight') as HTMLElement;
      const card = root.querySelector('.m-grid .pcard') as HTMLElement;
      card.dispatchEvent(new Event('touchstart', { bubbles: true }));
      vi.advanceTimersByTime(600); // core longPress 500ms 阈值
      const sheet = document.querySelector('.bz-item-sheet.cn-sheet-skin') as HTMLElement;
      expect(sheet).toBeTruthy();
      expect(sheet.classList.contains('cn-skin')).toBe(true); // 取色锚（浮层挂 body，需自带午夜场调色板）
      expect(sheet.querySelector('.cn-sheet-name')).toBeTruthy();
      expect(sheet.querySelectorAll('.bz-item-sheet-item').length).toBeGreaterThanOrEqual(4);
      // 长按松手会补发一次合成 click：core 的静置窗口（400ms）内吞掉，防「抽屉刚开就被自己关掉」。
      // 窗口内点遮罩不生效 → 正是真机「长按没反应」的根因守卫。
      (document.querySelector('.bz-item-sheet-mask') as HTMLElement).click();
      expect(document.querySelector('.bz-item-sheet'), '静置窗口内遮罩点击应被吞').toBeTruthy();
      vi.advanceTimersByTime(500); // 越过静置窗口
      (document.querySelector('.bz-item-sheet-mask') as HTMLElement).click();
      expect(document.querySelector('.bz-item-sheet')).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  // 「标记已看」改走编辑窗（memo item-1789105594322）：抽屉与右键菜单同源动作集，移动端同语义
  it('移动端长按抽屉点「标记已看」→ 编辑表单预选已看不落盘；保存后状态流转', async () => {
    vi.useFakeTimers();
    try {
      const { app } = seedMobile();
      createOverlay(app);
      const root = document.querySelector('section.mob.bz-cinema--midnight') as HTMLElement;
      const card = Array.from(root.querySelectorAll('.m-grid .pcard')).find((c) => c.querySelector('.pname')?.textContent === '想看片') as HTMLElement;
      card.dispatchEvent(new Event('touchstart', { bubbles: true }));
      vi.advanceTimersByTime(600); // core longPress 500ms 阈值 → 抽屉打开
      const sheet = document.querySelector('.bz-item-sheet.cn-sheet-skin') as HTMLElement;
      expect(sheet).toBeTruthy();
      const markBtn = Array.from(sheet.querySelectorAll('.bz-item-sheet-item')).find((b) => b.textContent?.includes('标记已看')) as HTMLElement;
      expect(markBtn).toBeTruthy();
      vi.advanceTimersByTime(500); // 越过合成 click 静置窗口（窗口内点击会被吞）
      clickEl(markBtn);
      const form = root.querySelector('.cn-ovl .cn-modal') as HTMLElement;
      expect(form, '抽屉标记已看应弹出编辑表单而非直接落盘').toBeTruthy();
      expect(form.querySelector('[data-f-st="已看"]')?.classList.contains('is-on')).toBe(true);
      expect((form.querySelector('.j-range') as HTMLInputElement).value).toBe('5');
      expect(M.items.find((i) => i.name === '想看片')!.status).toBe(0); // 想看未变：不直接改状态
      // 保存 → 状态流转落盘
      (form.querySelector('.j-review-t') as HTMLTextAreaElement).value = '抽屉路径影评';
      clickEl(form.querySelector('.j-save'));
      await vi.waitFor(() => {
        const it = M.items.find((i) => i.name === '想看片')!;
        expect(it.status).toBe(2);
        expect(it.review).toBe('抽屉路径影评');
      });
    } finally {
      vi.useRealTimers();
    }
  });

  // 回归（2026-09-10 真机反馈）：触屏长按会同时发 touchstart 与 contextmenu，桌面右键菜单
  // 不分流就会多弹一个鼠标菜单；移动端长按只应出抽屉。
  it('移动端：长按 + contextmenu 同发时只出抽屉，不出桌面跟手菜单', () => {
    vi.useFakeTimers();
    try {
      const { app } = seedMobile();
      createOverlay(app);
      const root = document.querySelector('section.mob.bz-cinema--midnight') as HTMLElement;
      const card = root.querySelector('.m-grid .pcard') as HTMLElement;
      const r = card.getBoundingClientRect();
      // 真机触屏长按的真实事件序列：touchstart →(500ms)→ contextmenu
      card.dispatchEvent(new Event('touchstart', { bubbles: true }));
      vi.advanceTimersByTime(600);
      card.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.left + 20, clientY: r.top + 20 }));
      expect(document.querySelector('.bz-item-sheet'), '抽屉应在').toBeTruthy();
      expect(document.querySelector('.bz-item-menu'), '移动端不应出桌面跟手菜单').toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it('移动端头行钮序：添加最前、导入随后、关闭最后，设置钮退役（影院设置并入插件设置页）', () => {
    const { app } = seedMobile();
    createOverlay(app);
    const root = document.querySelector('section.mob.bz-cinema--midnight') as HTMLElement;
    const acts = [...root.querySelectorAll('.m-acts button')];
    expect(acts.map((b) => b.className)).toEqual([
      'add j-madd bz-touch-target bz-touch-target--lg',
      'm-tool j-import bz-touch-target bz-touch-target--lg',
      'm-tool j-import-mine bz-touch-target bz-touch-target--lg',
      'm-tool j-mai bz-touch-target bz-touch-target--lg',
      'm-tool j-mstat bz-touch-target bz-touch-target--lg',
      'm-tool j-mclose bz-touch-target bz-touch-target--lg',
    ]);
    expect(root.querySelector('.j-mgear')).toBeNull();
  });

  it('非法 cinemaStyle 回默认午夜场（风格键扩展口，本批仅午夜场上岸）', () => {
    setSettingsProvider(() => ({ cinemaFolderPath: '我的/影视', cinemaStyle: 'nope' } as any));
    const { app } = seedVault();
    createOverlay(app);
    expect(document.querySelector('section.bz-cinema--midnight')).toBeTruthy();
  });
});

describe('G7：快速标记落盘失败回滚', () => {
  beforeEach(() => {
    resetObsidianMocks();
    resetCinemaState();
    clearDomainEvents();
  });
  afterEach(() => {
    unloadCinema();
    vi.restoreAllMocks();
    delete (window as any).matchMedia; // 悬浮能力 stub 清理（右键菜单改能力判定后防串用例）
  });

  it('标记「在看」persistItem 失败 → 内存状态回滚（面板与磁盘一致）', async () => {
    stubHover(true); // 右键分流走 hoverCapable：桌面用例显式开
    const { app } = seedVault();
    createOverlay(app);
    const root = document.querySelector('[data-cinema-root]') as HTMLElement;
    const want = M.items.find((i) => i.name === '想看片')!;
    const prevStatus = want.status;
    const prevRating = want.rating;
    const prevDate = want.watchDate;
    const spy = vi.spyOn(app.fileManager, 'processFrontMatter').mockRejectedValue(new Error('磁盘占用'));
    const menuSel = '.bz-item-menu.cn-menu-skin';
    pcardByName(root, '想看片').dispatchEvent(
      new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 30, clientY: 30 })
    );
    clickEl(
      Array.from((document.querySelector(menuSel) as HTMLElement).querySelectorAll('.bz-item-menu-item')).find(
        (b) => b.textContent?.includes('标记在看')
      )
    );
    // 快速标记先弹日期确认层（2026-12-04 起不再直接盖当下）：默认值合法，直接保存
    const dateOk = document.querySelector('.cn-ovl .j-date-ok') as HTMLElement;
    expect(dateOk, '标记在看应先弹日期确认').toBeTruthy();
    clickEl(dateOk);
    await vi.waitFor(() => expect(spy).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 0));
    // 旧缺陷：先改内存再落盘、失败不回滚（saveEdit 有回滚此处没有）→ 面板显示与磁盘相反
    expect(want.status).toBe(prevStatus);
    expect(want.rating).toBe(prevRating);
    expect(want.watchDate).toBe(prevDate);
  });
});

/**
 * 补扫 C 回归：「随机抽一部」面板已开时只 createOverlay 不 renderAll——
 * pickRandomCinema 把 M.view 回落 list 后画面还停在旧 ai/stat 页，详情弹窗叠在
 * 旧页上、状态与画面错位。修法对齐 openCinemaAnalysis 样板：已开先 renderAll 再 openDetail。
 */
describe('补扫 C：随机抽一部（已开面板先整刷再叠详情）', () => {
  beforeEach(() => {
    resetObsidianMocks();
    resetCinemaState();
    clearDomainEvents();
    M.folderPath = '我的/影视';
    document.body.innerHTML = '';
  });
  afterEach(() => {
    Platform.isMobile = false;
    unloadCinema();
    document.body.innerHTML = '';
  });

  it('面板已开且停在 AI 页：先整刷回落列表页再叠详情（不叠旧 AI 页）', () => {
    const { app } = seedVault();
    createOverlay(app);
    // 模拟用户停在 AI 页
    M.view = 'ai';
    renderAll(app);
    const root0 = document.querySelector('[data-cinema-root]') as HTMLElement;
    expect(root0.querySelector('.sp-body')).toBeTruthy(); // AI 页在
    expect(root0.querySelector('.d-scroll')).toBeNull();

    // 想看池只有《想看片》→ 抽取确定
    pickRandomCinema(app);

    expect(M.view).toBe('list');
    const root = document.querySelector('[data-cinema-root]') as HTMLElement;
    expect(root.querySelector('.d-scroll .pcard')).toBeTruthy(); // 列表页已渲染
    expect(root.querySelector('.sp-body')).toBeNull(); // 旧 AI 页已被整刷掉
    expect(root.querySelector('.cn-modal')).toBeTruthy(); // 详情弹窗叠在列表页上
    expect(hasNotice(/抽到「想看片」/)).toBe(true);
  });

  it('面板未开：冷开面板落列表页再叠详情（原有口径不变）', () => {
    const { app } = seedVault();
    openRandomMovie(app);
    expect(M.view).toBe('list');
    const root = document.querySelector('[data-cinema-root]') as HTMLElement;
    expect(root.querySelector('.d-scroll .pcard')).toBeTruthy();
    expect(root.querySelector('.cn-modal')).toBeTruthy();
  });
});

/**
 * 剧集按季合并（issue 376 / ADR-0168）：设置开 → 渲染层分组出一张合集卡 + 季进度条（D1），
 * 点合集卡开各季明细、点某一季钻进单季详情；关 → 逐季一卡（现状不动）。
 * 计数口径随卡片走（rail「全部/剧集」= 卡片数，不是笔记数）——否则「点了对不上」。
 */
describe('cinema 剧集按季合并（issue 376）', () => {
  beforeEach(() => {
    resetObsidianMocks();
    resetCinemaState();
    clearDomainEvents();
    M.folderPath = '我的/影视';
    document.body.innerHTML = '';
  });
  afterEach(() => {
    Platform.isMobile = false;
    unloadCinema();
    document.body.innerHTML = '';
    setSettingsProvider(() => ({ cinemaFolderPath: '我的/影视' }) as any);
    delete (window as any).matchMedia; // 悬浮能力 stub 清理（季圆点通道改能力判定后防串用例）
  });

  /** 老友记三季（已看/在看/想看）+ 一部电影 = 4 篇笔记 */
  function seedSeasons(): { app: ReturnType<typeof mockAppWithVault> } {
    const vault = new MockVault();
    vault.files.set('我的/影视/《老友记 第一季》.md', md(`---
tags: [美剧]
评分: 9.2
观影日期: 2026-06-18
主演: 詹妮弗·安妮斯顿
导演: 大卫·克拉尼
---`));
    vault.files.set('我的/影视/《老友记 第二季》.md', md(`---
tags: [美剧]
状态: 在看
观影日期: 2026-08-18
---`));
    vault.files.set('我的/影视/《老友记 第三季》.md', md(`---
tags: [美剧]
状态: 想看
观影日期:
---`));
    vault.files.set('我的/影视/《奥本海默》.md', md(`---
tags: [电影]
评分: 9
观影日期: 2026-09-01
---`));
    const app = makeApp(vault);
    ensureCinema(app);
    rebuildItems(app);
    return { app };
  }

  it('关掉开关：逐季一卡（现状不变）', () => {
    setSettingsProvider(() => ({ cinemaFolderPath: '我的/影视' }) as any);
    const { app } = seedSeasons();
    createOverlay(app);
    const root = document.querySelector('[data-cinema-root]') as HTMLElement;
    expect(root.querySelectorAll('.d-scroll .pcard').length).toBe(4);
    expect(root.querySelectorAll('.pcard-series').length).toBe(0);
    expect(root.querySelectorAll('.season-dots').length).toBe(0);
  });

  it('开启：三季合成一张合集卡（进度条 3 段 + 在看注释），计数随卡片走', () => {
    setSettingsProvider(() => ({ cinemaFolderPath: '我的/影视', cinemaMergeSeasons: true } as any));
    const { app } = seedSeasons();
    createOverlay(app);
    const root = document.querySelector('[data-cinema-root]') as HTMLElement;
    expect(root.querySelectorAll('.d-scroll .pcard').length).toBe(2); // 老友记合集 + 奥本海默
    const series = root.querySelector('.pcard-series') as HTMLElement;
    expect(series).toBeTruthy();
    expect(series.dataset.cinemaKey).toBe('series:剧集:老友记');
    expect(series.querySelector('.pname')?.textContent).toBe('老友记'); // 标题 = 归一名称
    // 季圆点：贴在**海报区内**（左下角 CSS 定位），一个圆点 = 一季，金/橙/空三态
    const dots = Array.from(series.querySelectorAll('.pw .season-dots i'));
    expect(dots.map((s) => s.className)).toEqual(['watched', 'watching', 'empty']);
    expect(series.querySelector('.bar-note')).toBeNull(); // 注释行已按用户要求去掉
    expect(series.querySelectorAll('.pw').length).toBe(1);
    expect(series.querySelector('.badge')?.textContent).toBe('在看'); // 聚合角标：任一看在 → 在看
    // 计数口径：rail 与头行都按卡片数（不是 4 篇笔记）
    expect(root.querySelector('.d-head .j-cnt')?.textContent).toBe('· 2 部');
    expect(root.querySelector('[data-g="全部"] .n')?.textContent).toBe('2');
    expect(root.querySelector('[data-g="剧集"] .n')?.textContent).toBe('1');
    expect(root.querySelector('[data-g="电影"] .n')?.textContent).toBe('1');
  });

  it('点合集卡开各季明细；点某一季钻进单季详情（合集弹窗留着，详情叠在它之上）', () => {
    setSettingsProvider(() => ({ cinemaFolderPath: '我的/影视', cinemaMergeSeasons: true } as any));
    const { app } = seedSeasons();
    createOverlay(app);
    const root = document.querySelector('[data-cinema-root]') as HTMLElement;
    clickEl(root.querySelector('.pcard-series'));
    let modal = root.querySelector('.cn-modal') as HTMLElement;
    expect(modal).toBeTruthy();
    expect(modal.querySelector('.dm-title')?.textContent).toContain('老友记');
    expect(modal.querySelector('.dm-n')?.textContent).toBe('共 3 季');
    const rows = Array.from(modal.querySelectorAll('.s-row'));
    expect(rows).toHaveLength(3);
    expect(rows.map((r) => r.querySelector('.s-name')?.textContent)).toEqual(['老友记 第一季', '老友记 第二季', '老友记 第三季']);
    expect(rows[0].querySelector('.s-rate')?.textContent).toBe('9.2');
    expect(rows[2].querySelector('.s-rate')?.textContent).toBe('—'); // 想看季无评分
    expect(modal.querySelector('.dm-actions')).toBeNull(); // 合集上不落单季动作

    clickEl(rows[1]);
    // issue 397（2026-09-21 用户拍板）：合集面板**不关**——「列表页面不会消失」，单季详情叠在它之上
    const modals = Array.from(root.querySelectorAll<HTMLElement>('.cn-modal'));
    expect(modals).toHaveLength(2);
    expect(modals[0].querySelector('.dm-n')?.textContent).toBe('共 3 季'); // 底层 = 合集弹窗原样留着
    expect(modals[0].querySelectorAll('.s-row')).toHaveLength(3);
    modal = modals[1]; // 顶层 = 单季详情
    expect(modal.querySelector('.dm-title')?.textContent).toBe('老友记 第二季');
    expect(modal.querySelectorAll('.s-row')).toHaveLength(0); // 单季详情不再有季明细行
    expect(modal.querySelector('.dm-actions')).toBeTruthy(); // 单季详情才有 找同类/编辑/删除
  });

  it('合集卡右键 → 「查看全部」+ 片级动作（查看全部开合集弹窗），不放笔记级动作', () => {
    setSettingsProvider(() => ({ cinemaFolderPath: '我的/影视', cinemaMergeSeasons: true } as any));
    stubHover(true); // 右键分流走 hoverCapable：桌面用例显式开
    const { app } = seedSeasons();
    createOverlay(app);
    const root = document.querySelector('[data-cinema-root]') as HTMLElement;
    const series = root.querySelector('.pcard-series') as HTMLElement;
    series.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 30, clientY: 30 }));
    const menu = document.querySelector('.bz-item-menu') as HTMLElement;
    expect(menu).toBeTruthy();
    // 合集上不放标记/编辑/删除（都是笔记级动作，卡片没有具体条目可指）；
    // issue 535 补的是**片级**动作：片单归属天然以「一部剧」为单位。
    // 本夹具无片单、且聚合状态 = 在看（第二季在看）→ 不出重映厅行（沿用已看门控）。
    expect(menuLabels(menu)).toEqual(['查看全部', '归入片单…']);
    expect(root.querySelectorAll('.s-row')).toHaveLength(0); // 右键不再直接开合集弹窗
    clickEl(menuBtn(menu, '查看全部'));
    expect(document.querySelector('.bz-item-menu')).toBeNull();
    expect(root.querySelectorAll('.s-row')).toHaveLength(3);
  });

  /** 老友记两季（已看 9.2 / 在看）+ 电影版特别篇 = 3 篇笔记 → 合并后 1 张合集卡 */
  function seedSpecial(): { app: ReturnType<typeof mockAppWithVault> } {
    const vault = new MockVault();
    vault.files.set('我的/影视/《老友记 第一季》.md', md('---\ntags: [美剧]\n评分: 9.2\n观影日期: 2026-06-18\n---'));
    vault.files.set('我的/影视/《老友记 第二季》.md', md('---\ntags: [美剧]\n状态: 在看\n观影日期: 2026-08-18\n---'));
    vault.files.set('我的/影视/《老友记：重聚特辑》.md', md('---\ntags: [电影]\n评分: 8.6\n观影日期: 2026-09-19\n---'));
    const app = makeApp(vault);
    ensureCinema(app);
    rebuildItems(app);
    return { app };
  }

  const menuLabels = (menu: HTMLElement): (string | null)[] =>
    [...menu.querySelectorAll('.bz-item-menu-label')].map((x) => x.textContent);
  const menuBtn = (menu: HTMLElement, label: string): HTMLElement =>
    [...menu.querySelectorAll<HTMLElement>('.bz-item-menu-item')].find((b) => b.textContent?.includes(label)) as HTMLElement;

  it('合并卡弹窗：特别篇单列一段（不进季圆点、不单独出卡），点特别篇行钻该条详情', () => {
    setSettingsProvider(() => ({ cinemaFolderPath: '我的/影视', cinemaMergeSeasons: true } as any));
    const { app } = seedSpecial();
    createOverlay(app);
    const root = document.querySelector('[data-cinema-root]') as HTMLElement;
    // 特别篇被并入合集：网格只有 1 张卡，季圆点仍只算季（2 个）
    expect(root.querySelectorAll('.d-scroll .pcard')).toHaveLength(1);
    expect(root.querySelectorAll('.season-dots i')).toHaveLength(2);
    clickEl(root.querySelector('.pcard-series'));
    const modal = () => root.querySelector('.cn-modal') as HTMLElement;
    expect(modal().querySelector('.dm-n')?.textContent).toBe('共 2 季 · 1 部电影');
    const spRow = modal().querySelector('.s-row-special') as HTMLElement;
    expect(spRow).toBeTruthy();
    expect(spRow.querySelector('.s-name')?.textContent).toBe('老友记：重聚特辑');
    expect(spRow.querySelector('.s-sub')?.textContent).toContain('电影'); // 标出组：看着不像「某一季」
    expect(spRow.querySelector('.s-rate')?.textContent).toBe('8.6');
    expect(modal().querySelectorAll('.s-row')).toHaveLength(3); // 季行与特别篇行同构
    clickEl(spRow);
    // issue 397：合集弹窗留着，特别篇详情叠在它之上
    const modals = Array.from(root.querySelectorAll<HTMLElement>('.cn-modal'));
    expect(modals).toHaveLength(2);
    const detail = modals[1];
    expect(detail.querySelector('.dm-title')?.textContent).toBe('老友记：重聚特辑');
    expect(detail.querySelector('.dm-actions')).toBeTruthy(); // 单条详情才有 找同类/编辑/删除
    expect(modal().querySelectorAll('.s-row')).toHaveLength(3); // 底层合集弹窗原样留着
  });

  it('弹窗季行右键 → 该季跟手菜单（弹窗留着）；点动作先收弹窗再执行', () => {
    setSettingsProvider(() => ({ cinemaFolderPath: '我的/影视', cinemaMergeSeasons: true } as any));
    stubHover(true); // 右键分流走 hoverCapable：桌面用例显式开
    const { app } = seedSpecial();
    createOverlay(app);
    const root = document.querySelector('[data-cinema-root]') as HTMLElement;
    clickEl(root.querySelector('.pcard-series'));
    const rows = Array.from(root.querySelectorAll<HTMLElement>('.s-row'));
    expect(rows.map((r) => r.querySelector('.s-name')?.textContent))
      .toEqual(['老友记 第一季', '老友记 第二季', '老友记：重聚特辑']);
    rows[1].dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 40, clientY: 40 }));
    const menu = document.querySelector('.bz-item-menu') as HTMLElement;
    expect(menu).toBeTruthy();
    // 动作集 = **第二季** 的（在看 → 无「标记在看」，有「标记已看」）
    // 归入片单为全状态通用动作（在看 → 无「标记在看」，有「标记已看」）
    // 无「归入合集…」：行已在合并卡内（2026-10-05 用户拍板，见 itemActions opts.inSeries）
    expect(menuLabels(menu)).toEqual(['打开详情', '标记已看', '归入片单…', '找同类', '打开笔记', '在豆瓣打开', '编辑', '删除']);
    // 菜单是独立浮层：弹窗留着（ESC / 点外部关掉菜单后还能接着操作别的季）
    expect(root.querySelectorAll('.s-row')).toHaveLength(3);
    clickEl(menuBtn(menu, '编辑'));
    expect(document.querySelector('.bz-item-menu')).toBeNull();
    expect(root.querySelectorAll('.s-row')).toHaveLength(0); // 动作前先收弹窗
    expect((root.querySelector('.j-name') as HTMLInputElement).value).toBe('老友记 第二季');
  });

  it('弹窗特别篇行右键 → 出的是该特别篇的动作（行级落点按行取条目，不是某一季）', () => {
    setSettingsProvider(() => ({ cinemaFolderPath: '我的/影视', cinemaMergeSeasons: true } as any));
    stubHover(true); // 右键分流走 hoverCapable：桌面用例显式开
    const { app } = seedSpecial();
    createOverlay(app);
    const root = document.querySelector('[data-cinema-root]') as HTMLElement;
    clickEl(root.querySelector('.pcard-series'));
    const spRow = root.querySelector('.s-row-special') as HTMLElement;
    spRow.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 60, clientY: 60 }));
    const menu = document.querySelector('.bz-item-menu') as HTMLElement;
    // 已看 + 有评分：无「标记在看 / 标记已看」
    // 已看：重温 +1 / 放入重映厅 / 归入片单…（无「标记在看 / 标记已看」）；行在合并卡内 → 无「归入合集…」
    expect(menuLabels(menu)).toEqual(['打开详情', '重温 +1', '放入重映厅', '归入片单…', '找同类', '打开笔记', '在豆瓣打开', '编辑', '删除']);
    clickEl(menuBtn(menu, '编辑'));
    expect((root.querySelector('.j-name') as HTMLInputElement).value).toBe('老友记：重聚特辑');
  });

  it('合并卡内不给「归入合集…」：季行没有合集动作；靠「合集」声明并入的行才给「移出合集」出口', () => {
    setSettingsProvider(() => ({ cinemaFolderPath: '我的/影视', cinemaMergeSeasons: true } as any));
    stubHover(true); // 右键分流走 hoverCapable：桌面用例显式开
    const vault = new MockVault();
    vault.files.set('我的/影视/《老友记 第一季》.md', md('---\ntags: [美剧]\n评分: 9.2\n观影日期: 2026-06-18\n---'));
    vault.files.set('我的/影视/《老友记 第二季》.md', md('---\ntags: [美剧]\n状态: 在看\n观影日期: 2026-08-18\n---'));
    // 前缀对不上的外传：只能靠 frontmatter「合集」声明挂进合并卡（ADR-0241）
    vault.files.set('我的/影视/《重聚：十年之后》.md', md('---\ntags: [电影]\n评分: 8.6\n合集: 老友记\n观影日期: 2026-09-19\n---'));
    const app = makeApp(vault);
    ensureCinema(app);
    rebuildItems(app);
    createOverlay(app);
    const root = document.querySelector('[data-cinema-root]') as HTMLElement;
    clickEl(root.querySelector('.pcard-series'));
    const rows = Array.from(root.querySelectorAll<HTMLElement>('.s-row'));
    expect(rows.map((r) => r.querySelector('.s-name')?.textContent))
      .toEqual(['老友记 第一季', '老友记 第二季', '重聚：十年之后']);
    const menuOfRow = (row: HTMLElement): HTMLElement => {
      row.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 40, clientY: 40 }));
      return document.querySelector('.bz-item-menu') as HTMLElement;
    };
    // 季行：已在合并卡里 → 菜单里一条合集动作都没有（不给「归入」，也没声明可「移出」）
    expect(menuLabels(menuOfRow(rows[0])).filter((l) => l?.includes('合集'))).toEqual([]);
    // 声明过的行：「移出合集「老友记」」——条目并入后网格里已没有它自己的卡，这一行是唯一出口
    const spMenu = menuOfRow(rows[2]);
    expect(menuLabels(spMenu)).toContain('移出合集「老友记」');
    expect(menuLabels(spMenu).some((l) => l?.includes('归入合集'))).toBe(false);
  });

  it('移动端：季行右键只拦原生菜单（不出桌面菜单）；长按出抽屉且弹窗不关，点动作才收', () => {
    vi.useFakeTimers();
    try {
      setSettingsProvider(() => ({ cinemaFolderPath: '我的/影视', cinemaMergeSeasons: true } as any));
      Platform.isMobile = true;
      const { app } = seedSpecial();
      createOverlay(app);
      const root = document.querySelector('section.mob[data-cinema-root]') as HTMLElement;
      clickEl(root.querySelector('.m-grid .pcard-series'));
      const row = root.querySelector('.s-row') as HTMLElement;
      expect(row).toBeTruthy();
      // 真机触屏长按会同时发 contextmenu：只应拦住原生菜单
      const ctx = new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 30, clientY: 30 });
      row.dispatchEvent(ctx);
      expect(ctx.defaultPrevented).toBe(true);
      expect(document.querySelector('.bz-item-menu'), '移动端不出桌面跟手菜单').toBeNull();

      row.dispatchEvent(new Event('touchstart', { bubbles: true }));
      vi.advanceTimersByTime(600); // core longPress 500ms 阈值 → 抽屉
      const sheet = document.querySelector('.bz-item-sheet.cn-sheet-skin') as HTMLElement;
      expect(sheet).toBeTruthy();
      expect(sheet.querySelector('.cn-sheet-name')?.textContent).toBe('老友记 第一季');
      // 弹窗必须留着：longPress 靠元素级捕获吞长按后的合成 click，元素一被移除，合成 click 落到
      // document 层就被当成「外部点击」→ 抽屉开出即关（真机「长按没反应」根因守卫）
      expect(root.querySelectorAll('.s-row'), '长按开抽屉时弹窗不能关').toHaveLength(3);
      (document.querySelector('.bz-item-sheet-mask') as HTMLElement).click();
      expect(document.querySelector('.bz-item-sheet'), '静置窗口内合成 click 应被吞，抽屉留住').toBeTruthy();
      vi.advanceTimersByTime(500); // 越过静置窗口
      const edit = [...sheet.querySelectorAll<HTMLElement>('.bz-item-sheet-item')]
        .find((b) => b.textContent?.includes('编辑')) as HTMLElement;
      clickEl(edit);
      expect(document.querySelector('.bz-item-sheet')).toBeNull();
      expect(root.querySelectorAll('.s-row')).toHaveLength(0); // 动作前先收弹窗
      expect((root.querySelector('.j-name') as HTMLInputElement).value).toBe('老友记 第一季');
    } finally {
      vi.useRealTimers();
    }
  });

  it('移动端长按合集卡 → 抽屉 = 查看全部 + 片级动作（头 = 剧名 + 共 N 季 · M 部电影）', () => {
    vi.useFakeTimers();
    try {
      setSettingsProvider(() => ({ cinemaFolderPath: '我的/影视', cinemaMergeSeasons: true } as any));
      Platform.isMobile = true;
      const { app } = seedSpecial();
      createOverlay(app);
      const root = document.querySelector('section.mob[data-cinema-root]') as HTMLElement;
      const card = root.querySelector('.m-grid .pcard-series') as HTMLElement;
      card.dispatchEvent(new Event('touchstart', { bubbles: true }));
      vi.advanceTimersByTime(600); // core longPress 500ms 阈值 → 抽屉
      const sheet = document.querySelector('.bz-item-sheet.cn-sheet-skin') as HTMLElement;
      expect(sheet).toBeTruthy();
      // 头部指卡片自身（归一剧名 + 计数），不是某一季；动作为片级两条（issue 535）
      expect(sheet.querySelector('.cn-sheet-name')?.textContent).toBe('老友记');
      expect(sheet.querySelector('.cn-sheet-sub')?.textContent).toBe('共 2 季 · 1 部电影');
      expect([...sheet.querySelectorAll('.bz-item-sheet-label')].map((x) => x.textContent)).toEqual(['查看全部', '归入片单…']);
      expect(root.querySelectorAll('.s-row')).toHaveLength(0); // 长按不再直接开合集弹窗
      vi.advanceTimersByTime(500); // 越过合成 click 静置窗口
      clickEl(sheet.querySelector('.bz-item-sheet-item'));
      expect(document.querySelector('.bz-item-sheet')).toBeNull();
      expect(root.querySelectorAll('.s-row')).toHaveLength(3);
    } finally {
      vi.useRealTimers();
    }
  });

  it('鼠标落在季圆点上：卡片正脸换成该季（海报 + 名字/meta/星级），离开复原', () => {
    setSettingsProvider(() => ({ cinemaFolderPath: '我的/影视', cinemaMergeSeasons: true } as any));
    // 悬浮通道改能力判定（gameshelf hoverCapable 同口径）：jsdom 无真 hover 能力，桌面用例显式开
    (window as any).matchMedia = (q: string) => ({
      matches: q === '(hover: hover) and (pointer: fine)',
      media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {},
    });
    const { app } = seedSeasons();
    createOverlay(app);
    const root = document.querySelector('[data-cinema-root]') as HTMLElement;
    const series = root.querySelector('.pcard-series') as HTMLElement;
    const dots = Array.from(series.querySelectorAll<HTMLElement>('.pw .season-dots i'));
    expect(dots).toHaveLength(3);
    // 静息态：正脸 = 最近看的那季（第二季 08-18），名字是归一名称、评分取最新已评季（9.2）
    expect(series.querySelector('.pname')?.textContent).toBe('老友记');
    expect(series.querySelector('.pstars')?.textContent).toContain('9.2');
    expect(series.querySelector('.pw .pw-face')).toBeTruthy(); // 海报内芯独立包裹层
    expect(series.querySelector('.pw-face .season-dots')).toBeNull(); // 圆点是它的兄弟，换脸不会碰掉

    // 悬浮第 3 枚（想看季，无评分）→ 换脸
    dots[2].dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
    expect(series.querySelector('.pname')?.textContent).toBe('老友记 第三季');
    expect(series.querySelector('.pstars')?.textContent).toContain('未评分');
    expect(series.classList.contains('is-peek')).toBe(true);
    expect(series.querySelectorAll('.pw .season-dots i')).toHaveLength(3); // 圆点原地不动

    // 离开 → 回快照（不是重算：合并卡正脸口径与单季不同）
    dots[2].dispatchEvent(new MouseEvent('mouseout', { bubbles: true }));
    expect(series.querySelector('.pname')?.textContent).toBe('老友记');
    expect(series.querySelector('.pstars')?.textContent).toContain('9.2');
    expect(series.classList.contains('is-peek')).toBe(false);
  });

  it('涟漪揭示：来片层从被悬浮的那枚圆点扩散，打断冻结底盘、离开折回并清层', () => {
    setSettingsProvider(() => ({ cinemaFolderPath: '我的/影视', cinemaMergeSeasons: true } as any));
    (window as any).matchMedia = (q: string) => ({
      matches: q === '(hover: hover) and (pointer: fine)',
      media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {},
    });
    const { app } = seedSeasons();
    createOverlay(app);
    const root = document.querySelector('[data-cinema-root]') as HTMLElement;
    const series = root.querySelector('.pcard-series') as HTMLElement;
    const dots = Array.from(series.querySelectorAll<HTMLElement>('.pw .season-dots i'));
    const pw = series.querySelector('.pw') as HTMLElement;
    const face = series.querySelector('.pw-face') as HTMLElement;
    const faceRest = face.innerHTML;
    // 钉死几何（jsdom 里 getBoundingClientRect 恒全零，不钉就成空断言）：
    // .pw 在 (100,200) 150×225；三枚圆点横排在左下角底衬里，中心 (115|124|133, 407)
    const rect = (left: number, top: number, width: number, height: number): DOMRect =>
      ({ left, top, width, height, right: left + width, bottom: top + height, x: left, y: top, toJSON: () => ({}) }) as DOMRect;
    pw.getBoundingClientRect = () => rect(100, 200, 150, 225);
    dots.forEach((d, i) => { d.getBoundingClientRect = () => rect(112 + i * 9, 404, 6, 6); });

    // 悬浮第 3 枚（圆心相对 .pw = 33,207，半径取到最远角 117/207）
    dots[2].dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
    const layer = series.querySelector<HTMLElement>('.pw .pw-in');
    expect(layer).toBeTruthy();
    expect(face.nextElementSibling).toBe(layer); // DOM 序：正脸 → 来片 → 角标/季圆点（圆点仍压在图上）
    expect(layer!.style.clipPath).toBe(`circle(${Math.hypot(117, 207).toFixed(1)}px at 33.0px 207.0px)`);
    expect(series.querySelector('.pname')?.textContent).toBe('老友记 第三季'); // 文案仍换（与硬切同口径）

    // 打断：滑到第 1 枚 → 来片换成第 1 季（涟漪圆心随之移到那枚圆点），正脸冻结成「刚才那一季」
    // （夹具无海报 → 两块都是 `.ph` 首字占位、字符串相同，故冻结只能断言成「等于打断前的来片内容」；
    //   真正证明打断生效的是圆心位移——没打断的话圆心会停在上一枚圆点）
    const layer3 = layer!.innerHTML;
    dots[0].dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
    expect(face.innerHTML).toBe(layer3);
    expect(layer!.style.clipPath).toBe(`circle(${Math.hypot(135, 207).toFixed(1)}px at 15.0px 207.0px)`);

    // 离开 → 折回后清层 + 正脸/文案按快照回填（jsdom 无 WAAPI：折回走「立即收尾」分支）
    dots[0].dispatchEvent(new MouseEvent('mouseout', { bubbles: true }));
    expect(series.querySelector('.pw-in')).toBeNull();
    expect(face.innerHTML).toBe(faceRest);
    expect(series.querySelector('.pname')?.textContent).toBe('老友记');
    expect(series.classList.contains('is-peek')).toBe(false);
  });

  it('悬停正脸那一季的圆点不换脸；从别的季折回时层下已是静息态（issue 404）', async () => {
    setSettingsProvider(() => ({ cinemaFolderPath: '我的/影视', cinemaMergeSeasons: true } as any));
    (window as any).matchMedia = (q: string) => ({
      matches: q === '(hover: hover) and (pointer: fine)',
      media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {},
    });
    // 两季各有**可解析的海报**（posterUrl 要 TFile 实例）：否则两块都是 .ph 首字占位、字符串相同，
    // 「层下是不是静息态那一季」就成了空断言——这正是本次要钉的那个 bug。
    const vault = new MockVault();
    const P = 'CONFIG/MOVIE POSTER';
    vault.files.set('我的/影视/《老友记 第一季》.md', md(`---\ntags: [美剧]\n评分: 9.0\n观影日期: 2026-01-01\n海报: ${P}/s1.jpg\n---`));
    vault.files.set('我的/影视/《老友记 第二季》.md', md(`---\ntags: [美剧]\n评分: 9.2\n观影日期: 2026-02-01\n海报: ${P}/s2.jpg\n---`));
    vault.files.set('我的/影视/《老友记 第三季》.md', md(`---\ntags: [美剧]\n评分: 9.5\n观影日期: 2026-03-01\n海报: ${P}/s3.jpg\n---`));
    for (const f of ['s1', 's2', 's3']) vault.files.set(`${P}/${f}.jpg`, '<binary>');
    const orig = vault.getAbstractFileByPath.bind(vault);
    (vault as any).getAbstractFileByPath = (p: string) => (p.startsWith(P + '/')
      ? Object.assign(Object.create(TFile.prototype), { path: p, name: p.split('/').pop(), extension: 'jpg', basename: 'x' })
      : orig(p));
    const app = makeApp(vault);
    ensureCinema(app);
    rebuildItems(app);
    createOverlay(app);
    const root = document.querySelector('[data-cinema-root]') as HTMLElement;
    const series = root.querySelector('.pcard-series') as HTMLElement;
    const dots = Array.from(series.querySelectorAll<HTMLElement>('.pw .season-dots i'));
    const pw = series.querySelector('.pw') as HTMLElement;
    const face = series.querySelector('.pw-face') as HTMLElement;
    const faceRest = face.innerHTML;
    expect(dots.length, '三季合并卡').toBe(3);
    expect(faceRest, '正脸是最近观看的第三季（海报已解析）').toContain('s3.jpg');

    // WAAPI 替身：finished 由测试自己放行 → 既能停在折回途中看「层下此刻是什么」，
    // 又能在放行后看到收尾（文案回填）。不替身的话 jsdom 无 animate，折回直接走立即收尾分支，
    // 中间态根本不存在 —— 这个 bug 也就测不出来。
    const realAnimate = (Element.prototype as any).animate;
    const pending: { finish: () => void }[] = [];
    let release: (() => void) | null = null;
    (Element.prototype as any).animate = function () {
      const finished = new Promise<void>((r) => { release = () => r(); });
      const anim = { finished, cancel() {}, play() {}, pause() {}, finish() { release?.(); }, addEventListener() {}, removeEventListener() {} };
      pending.push(anim);
      return anim;
    };
    const settle = async (): Promise<void> => { pending.forEach((a) => a.finish()); await Promise.resolve(); };
    try {
      // ① 悬浮正脸那一季（第三季 = dots[2]）：不建来片层、不演涟漪（海报本就是它），
      //    但文案与其余圆点同口径——换成这一季的完整标题（2026-09-21 用户拍板）
      dots[2].dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
      expect(series.querySelector('.pw-in'), '正脸那一季不建来片层').toBeNull();
      expect(series.querySelector('.pname')?.textContent, '文案换完整标题').toBe('老友记 第三季');
      expect(series.classList.contains('is-peek'), '记账为在途换脸（离开要回填）').toBe(true);
      dots[2].dispatchEvent(new MouseEvent('mouseout', { bubbles: true }));
      expect(series.querySelector('.pname')?.textContent, '离开文案回静息态').toBe('老友记');
      expect(series.classList.contains('is-peek')).toBe(false);

      // 非空转守卫：同一套接线悬浮别的季确实会换脸
      dots[0].dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
      const layer = series.querySelector<HTMLElement>('.pw-in');
      expect(layer, '别的季照常换脸').toBeTruthy();
      expect(series.querySelector('.pname')?.textContent).toBe('老友记 第一季');
      expect(layer!.innerHTML).toContain('s1.jpg');
      expect(face.innerHTML, '首次换脸正脸不动（层盖着它）').toBe(faceRest);

      // 打断（滑到第二季）：正脸冻结成「刚才那一季」——这是旧版折回会露出的那块
      dots[1].dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
      expect(face.innerHTML, '打断：正脸冻结成刚才那一季').toContain('s1.jpg');

      // ② 滑到正脸那一季：层当场清掉（层里层下将同一张海报，折回无信息量）、正脸回静息态、
      //    文案**直接写**这一季完整标题——不经过「露出冻结的那一季」，也不慢半拍
      dots[2].dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
      expect(series.querySelector('.pw-in'), '来片层当场清掉（不演折回）').toBeNull();
      expect(face.innerHTML, '正脸回到静息态第三季').toBe(faceRest);
      expect(series.querySelector('.pname')?.textContent, '文案换完整标题（不慢半拍）').toBe('老友记 第三季');

      // ③ 离开：文案淡回静息态
      dots[2].dispatchEvent(new MouseEvent('mouseout', { bubbles: true }));
      await settle();
      expect(series.querySelector('.pname')?.textContent).toBe('老友记');
      expect(face.innerHTML).toBe(faceRest);

      // ④ 对照：从**别的季**离开仍走折回——文案在折回收尾才淡回（涟漪收势的节奏不变）
      dots[1].dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
      expect(series.querySelector('.pw-in'), '换到第二季').toBeTruthy();
      dots[1].dispatchEvent(new MouseEvent('mouseout', { bubbles: true }));
      expect(series.querySelector('.pname')?.textContent, '折回途中文案还是刚才那一季').toBe('老友记 第二季');
      await settle();
      expect(series.querySelector('.pw-in'), '折回收尾清层').toBeNull();
      expect(series.querySelector('.pname')?.textContent, '收尾文案回到静息态').toBe('老友记');
      expect(face.innerHTML).toBe(faceRest);
    } finally {
      (Element.prototype as any).animate = realAnimate;
    }
  });

  it('折回收尾只收一次：动画 finished 与兜底定时器都到期，文案淡入不重播（issue 409）', async () => {
    setSettingsProvider(() => ({ cinemaFolderPath: '我的/影视', cinemaMergeSeasons: true } as any));
    stubHover(true);
    const { app } = seedSeasons();
    createOverlay(app);
    const root = document.querySelector('[data-cinema-root]') as HTMLElement;
    const series = pcardByName(root, '老友记');
    const dots = series.querySelectorAll('.season-dots i');

    // WAAPI 替身：记下每次调用（要数「文案淡入」播了几轮）；finished 立即 resolve（收尾走 then 分支）
    const realAnimate = (Element.prototype as any).animate;
    const calls: { opts: any }[] = [];
    (Element.prototype as any).animate = function (_frames: any, opts: any) {
      calls.push({ opts });
      return { finished: Promise.resolve(), cancel() {}, play() {}, pause() {}, finish() {}, addEventListener() {}, removeEventListener() {} };
    };
    // 文案淡入带接力阶梯步进（delay），涟漪与折回都不带——据此认「淡入播了几轮」
    const fades = (): number => calls.filter((c) => c.opts && c.opts.delay !== undefined).length;
    vi.useFakeTimers();
    try {
      dots[0].dispatchEvent(new MouseEvent('mouseover', { bubbles: true })); // 换脸到第一季
      const afterPeek = fades(); // 换脸本身也淡入一轮（三件）——基线取在它之后
      expect(afterPeek, '换脸淡入一轮').toBe(3);
      dots[0].dispatchEvent(new MouseEvent('mouseout', { bubbles: true })); // 离开 → 折回
      await Promise.resolve();
      await Promise.resolve();
      expect(fades() - afterPeek, '折回收尾再播一轮文案淡入（三件）').toBe(3);
      const afterFold = fades();
      vi.advanceTimersByTime(1200); // 兜底定时器（PEEK_BACK_MS + 400）到期：修前这里会再播一轮
      expect(fades(), '同轮收尾只收一次（修前会多三件 = 闪两次）').toBe(afterFold);
      expect(series.querySelector('.pname')?.textContent).toBe('老友记');
    } finally {
      vi.useRealTimers();
      (Element.prototype as any).animate = realAnimate;
    }
  });

  it('开合集/详情前先收掉换脸（否则「看到 A、飞的是 B」：飞行取的是静息态那一季的海报）', () => {
    setSettingsProvider(() => ({ cinemaFolderPath: '我的/影视', cinemaMergeSeasons: true } as any));
    (window as any).matchMedia = (q: string) => ({
      matches: q === '(hover: hover) and (pointer: fine)',
      media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {},
    });
    const { app } = seedSeasons();
    createOverlay(app);
    const root = document.querySelector('[data-cinema-root]') as HTMLElement;
    const series = root.querySelector('.pcard-series') as HTMLElement;
    const face = series.querySelector('.pw-face') as HTMLElement;
    const faceRest = face.innerHTML;
    // 第 1 枚（非正脸季；issue 404 起正脸那一季只换文案不建层，悬浮它不再有来片层可收）
    series.querySelectorAll<HTMLElement>('.pw .season-dots i')[0].dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
    expect(series.querySelector('.pw-in')).toBeTruthy();
    clickEl(series);
    expect(series.querySelector('.pw-in')).toBeNull();
    expect(face.innerHTML).toBe(faceRest);
    expect(root.querySelectorAll('.cn-ovl')).toHaveLength(1); // 合集面板照常打开
  });

  it('移动端不挂悬浮换脸（触屏 tap 只发 mouseover 不发 mouseout，换脸会滞留）', () => {
    setSettingsProvider(() => ({ cinemaFolderPath: '我的/影视', cinemaMergeSeasons: true } as any));
    Platform.isMobile = true;
    const vault = new MockVault();
    vault.files.set('我的/影视/《老友记 第一季》.md', md('---\ntags: [美剧]\n评分: 9.2\n观影日期: 2026-06-18\n---'));
    vault.files.set('我的/影视/《老友记 第二季》.md', md('---\ntags: [美剧]\n状态: 在看\n观影日期: 2026-08-18\n---'));
    const app = makeApp(vault);
    ensureCinema(app);
    rebuildItems(app);
    createOverlay(app);
    const root = document.querySelector('section.mob[data-cinema-root]') as HTMLElement;
    const dot = root.querySelector<HTMLElement>('.m-grid .season-dots i');
    expect(dot).toBeTruthy();
    dot!.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
    expect(root.querySelector('.pcard-series')?.classList.contains('is-peek')).toBe(false);
  });
});

/**
 * 深审修复批 A（写路径与 ui 行为）回归：
 * P2-1 建档影评经 processFrontMatter 写入 / P2-2 非已看态影评保留 / P2-3 review 域事件 /
 * P2-4 桌面搜索空态回焦 / P2-5 搜索 ESC 二段清词 / P2-6 renderAll 滚位记忆 /
 * P3-7 三入口非法字符校验 / P3-8 建档日期引号 / P3-9 openDouban 走 openExternalUrl /
 * P3-10 closeOverlay 收口弹窗层 / P3-11 改名半失败回滚 / P3-13 表单 Enter 提交 /
 * P3-14 list 页惰性构建 / P3-15 parseRecommendJson 围栏放宽
 */
describe('深审批A：写路径与 ui 行为回归', () => {
  beforeEach(() => {
    resetObsidianMocks();
    resetCinemaState();
    clearDomainEvents();
    M.folderPath = '我的/影视';
    document.body.innerHTML = '';
  });
  afterEach(() => {
    Platform.isMobile = false;
    unloadCinema();
    vi.restoreAllMocks();
    document.body.innerHTML = '';
    setSettingsProvider(() => ({ cinemaFolderPath: '我的/影视' }) as any);
    delete (window as any).matchMedia; // 悬浮能力 stub 清理（右键菜单改能力判定后防串用例）
  });

  // P2-1：建档模板只写最小安全集，影评走 processFrontMatter 同通道——多行/含「: 」的影评
  // 裸拼模板会写破 YAML → 影片从面板黏性消失、豆瓣 sweep 永不补抓（mock fail-closed 后旧实现必红）
  it('P2-1：建档最小安全集 + 编辑态写多行影评 → frontmatter 可解析、重开面板影片可见且影评完整', async () => {
    const { app, vault } = seedVault();
    createOverlay(app);
    const root = document.querySelector('[data-cinema-root]') as HTMLElement;
    // ① 建档：默认想看（评分/影评框在背面隐藏、值为空）→ 模板仍是最小安全集，无影评键
    clickEl(root.querySelector('[data-cinema-add]'));
    let form = root.querySelector('.cn-modal') as HTMLElement;
    (form.querySelector('.j-name') as HTMLInputElement).value = '多行影评片';
    clickEl(form.querySelector('.j-parse'));
    await vi.waitFor(() => expect(form.querySelector('.form-flip')?.classList.contains('is-flipped')).toBe(true));
    clickEl(form.querySelector('.j-save'));
    await vi.waitFor(() => expect(vault.files.has('我的/影视/《多行影评片》.md')).toBe(true));
    const content0 = vault.files.get('我的/影视/《多行影评片》.md')!;
    // P3-8：建档日期双引号（裸日期真机被 YAML 解析成 timestamp → Moment → 英文星期）
    expect(content0).toContain('观影日期: "');
    expect(parseFrontmatter(content0), '建档 frontmatter 应可解析').toBeTruthy();
    // ② 编辑态写多行/含「: 」影评：裸拼模板会写破 YAML → 影片从面板黏性消失、sweep 永不补抓
    await vi.waitFor(() => expect(root.querySelectorAll('.cn-modal').length).toBe(0));
    // 弹窗关 ≠ 网格已重画：建档后的列表刷新是异步收尾，等卡片真出现（原写法紧跟弹窗断言，负载下抢跑）
    await vi.waitFor(() => expect(pcardByName(root, '多行影评片')).toBeTruthy());
    clickEl(pcardByName(root, '多行影评片'));
    clickEl((root.querySelector('.cn-modal') as HTMLElement).querySelector('.j-edit'));
    form = root.querySelector('.cn-modal') as HTMLElement;
    clickEl(form.querySelector('[data-f-st="已看"]'));
    (form.querySelector('.j-review-t') as HTMLTextAreaElement).value = '第一幕: 开场\n第二幕: 高潮 #好';
    clickEl(form.querySelector('.j-save'));
    await vi.waitFor(() => expect(vault.files.get('我的/影视/《多行影评片》.md')!.includes('第一幕')).toBe(true));
    const content = vault.files.get('我的/影视/《多行影评片》.md')!;
    const fm = parseFrontmatter(content);
    expect(fm, 'frontmatter 应可解析（多行/含「: 」影评不再写破 YAML）').toBeTruthy();
    expect(fm!['影评']).toBe('第一幕: 开场\n第二幕: 高潮 #好');
    // 模拟重开面板（清内存从盘解析）：破 FM 下真机影片黏性消失、sweep 永不补抓
    resetCinemaState();
    M.folderPath = '我的/影视';
    rebuildItems(app);
    const it = M.items.find((i) => i.name === '多行影评片');
    expect(it, '重建后影片应可见').toBeTruthy();
    expect(it!.review).toBe('第一幕: 开场\n第二幕: 高潮 #好');
  });

  // P2-2：非「已看」态保留原影评不写空（空影评在已看态显式清空保存 = 显式删除，语义不变）
  it('P2-2：编辑已看影片改回想看/在看保存 → 影评保留不静默清空；已看态清空影评仍可显式删除', async () => {
    const { app, vault } = seedVault();
    createOverlay(app);
    const root = document.querySelector('[data-cinema-root]') as HTMLElement;
    clickEl(pcardByName(root, '星际穿越'));
    clickEl((root.querySelector('.cn-modal') as HTMLElement).querySelector('.j-edit'));
    let form = root.querySelector('.cn-modal') as HTMLElement;
    clickEl(form.querySelector('[data-f-st="在看"]'));
    clickEl(form.querySelector('.j-save'));
    await vi.waitFor(() => expect(hasNotice(/已保存「/)).toBe(true));
    const item = M.items.find((i) => i.name === '星际穿越')!;
    expect(item.status).toBe(1); // STATUS_WATCHING
    // 旧缺陷：表单强置 review='' + persistItem delete fm['影评'] → 影评静默清空
    expect(item.review).toBe('爱是穿越维度的唯一力量');
    expect(vault.files.get('我的/影视/《星际穿越》.md')).toContain('影评: 爱是穿越维度的唯一力量');
    // 已看态影评框清空 → 保存 = 显式删除（FM 影评键移除）
    clickEl(pcardByName(root, '星际穿越'));
    clickEl((root.querySelector('.cn-modal') as HTMLElement).querySelector('.j-edit'));
    form = root.querySelector('.cn-modal') as HTMLElement;
    clickEl(form.querySelector('[data-f-st="已看"]'));
    (form.querySelector('.j-review-t') as HTMLTextAreaElement).value = '';
    clickEl(form.querySelector('.j-save'));
    await vi.waitFor(() => expect(M.items.find((i) => i.name === '星际穿越')!.review).toBe(''));
    expect(vault.files.get('我的/影视/《星际穿越》.md')).not.toContain('影评');
  });

  // P2-3：影评写/改/删补发 review 域事件（契约与文案层俱在唯缺 emitter）；无变化不发
  it('P2-3：编辑写/改影评 → movie 域 review 事件（fromReview/toReview）；影评不变时零噪音', async () => {
    const { app } = seedVault();
    createOverlay(app);
    const root = document.querySelector('[data-cinema-root]') as HTMLElement;
    const evts: any[] = [];
    const offMovie = onDomainEvent('movie', (e: any) => evts.push(e));
    clickEl(pcardByName(root, '星际穿越'));
    clickEl((root.querySelector('.cn-modal') as HTMLElement).querySelector('.j-edit'));
    const form = root.querySelector('.cn-modal') as HTMLElement;
    (form.querySelector('.j-review-t') as HTMLTextAreaElement).value = '新影评文本';
    clickEl(form.querySelector('.j-save'));
    await vi.waitFor(() => expect(hasNotice(/已保存「/)).toBe(true));
    expect(evts).toContainEqual(
      expect.objectContaining({ kind: 'review', name: '星际穿越', fromReview: '爱是穿越维度的唯一力量', toReview: '新影评文本' })
    );
    // 再保存一次（影评不变）：不补发 review 事件
    const reviewCount = evts.filter((e) => e.kind === 'review').length;
    clickEl(pcardByName(root, '星际穿越'));
    clickEl((root.querySelector('.cn-modal') as HTMLElement).querySelector('.j-edit'));
    clickEl((root.querySelector('.cn-modal') as HTMLElement).querySelector('.j-save'));
    await vi.waitFor(() => expect(hasNotice(/已保存「星际穿越」/)).toBe(true));
    expect(evts.filter((e) => e.kind === 'review').length).toBe(reviewCount);
    offMovie();
  });

  // P2-4：桌面搜索空态整刷重建工具行，焦点跨过空态落 body → 后续输入无效
  it('P2-4：桌面搜索整刷出空态后焦点回到搜索框且光标在尾', async () => {
    const { app } = seedVault();
    createOverlay(app);
    const root = document.querySelector('[data-cinema-root]') as HTMLElement;
    const input = root.querySelector('.j-q') as HTMLInputElement;
    input.focus();
    input.value = '库里有也搜不到的片名xyz';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    await vi.waitFor(() => expect(root.querySelector('.cn-empty-page')).toBeTruthy(), { timeout: 2000 });
    const q = root.querySelector('.j-q') as HTMLInputElement;
    expect(document.activeElement, '空态整刷后焦点应回到搜索框').toBe(q);
    expect(q.selectionStart).toBe(q.value.length);
    expect(q.selectionEnd).toBe(q.value.length);
  });

  // 输入法组字（2026-11-01 用户报）：拼音阶段不搜、整刷不换掉搜索框节点，定字后才按汉字搜
  it('中文输入法组字期间不搜也不整刷：定字后才拿汉字搜，输入框节点不被换掉', async () => {
    const { app } = seedVault();
    createOverlay(app);
    const root = document.querySelector('[data-cinema-root]') as HTMLElement;
    const input = root.querySelector('.j-q') as HTMLInputElement;
    input.focus();
    input.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
    input.value = 'chenxiang';
    input.dispatchEvent(new InputEvent('input', { bubbles: true, isComposing: true, data: 'chenxiang' }));
    await new Promise((r) => setTimeout(r, 380)); // 越过 300ms 搜索防抖 + 400ms 打字静默期
    expect(M.searchKeyword, '组字中的拼音不许进搜索词').toBe('');
    // 后台刷新（补抓完成那种）在组字期必须押住：节点还是同一个，组字会话才不被掐断
    renderSoft(app);
    renderAll(app);
    await new Promise((r) => setTimeout(r, 20));
    expect(root.querySelector('.j-q'), '组字期间整刷不许换掉输入框').toBe(input);
    // 定字：compositionend 带汉字 → 按汉字搜
    input.value = '陈翔';
    input.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true, data: '陈翔' }));
    await vi.waitFor(() => expect(M.searchKeyword).toBe('陈翔'), { timeout: 2000 });
  });

  // P2-5：搜索框 ESC 二段清词——有词先清词（回焦不断打字），无词放行关面板语义不变
  it('P2-5：搜索框有词 ESC → 只清词不关面板且焦点回框；无词 ESC → 放行关面板', async () => {
    const { app } = seedVault();
    createOverlay(app);
    const root = document.querySelector('[data-cinema-root]') as HTMLElement;
    const input = root.querySelector('.j-q') as HTMLInputElement;
    input.value = '瑞克';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    await vi.waitFor(() => expect(root.querySelectorAll('.d-scroll .pcard').length).toBe(1), { timeout: 2000 });
    (root.querySelector('.j-q') as HTMLInputElement).dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
    );
    expect(M.searchKeyword).toBe('');
    expect(M.currentOverlay, '有词 ESC 不应关面板').not.toBeNull();
    await vi.waitFor(() => expect(root.querySelectorAll('.d-scroll .pcard').length).toBe(4));
    expect(document.activeElement).toBe(root.querySelector('.j-q'));
    // 无词放行：keydown 不被消费，冒泡到 escManager 关面板
    (root.querySelector('.j-q') as HTMLInputElement).dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
    );
    expect(M.currentOverlay).toBeNull();
  });

  // P2-6：renderAll 整写 innerHTML 销毁滚动容器——渲染前存 scrollTop、渲染后恢复
  it('P2-6：renderAll 前后 d-scroll/m-scroll 滚位保持（标记/保存/筛选不再跳顶）', () => {
    const { app } = seedVault();
    createOverlay(app);
    const root = document.querySelector('[data-cinema-root]') as HTMLElement;
    (root.querySelector('.d-scroll') as HTMLElement).scrollTop = 240;
    renderAll(app);
    expect((root.querySelector('.d-scroll') as HTMLElement).scrollTop).toBe(240);
    // mob 壳同口径
    Platform.isMobile = true;
    closeOverlay();
    createOverlay(app);
    const mobRoot = document.querySelector('section.mob[data-cinema-root]') as HTMLElement;
    (mobRoot.querySelector('.m-scroll') as HTMLElement).scrollTop = 120;
    renderAll(app);
    expect((mobRoot.querySelector('.m-scroll') as HTMLElement).scrollTop).toBe(120);
  });

  // P3-7：非法字符三入口统一校验（原只有编辑改名把关）
  it('P3-7：新增建档名称含非法字符 → 拦截不落盘；AI ＋想看同名拦截', async () => {
    const { app, vault } = seedVault();
    createOverlay(app);
    const root = document.querySelector('[data-cinema-root]') as HTMLElement;
    clickEl(root.querySelector('[data-cinema-add]'));
    const form = root.querySelector('.cn-modal') as HTMLElement;
    (form.querySelector('.j-name') as HTMLInputElement).value = '非法/片名';
    clickEl(form.querySelector('.j-save'));
    await vi.waitFor(() => expect(hasNotice(/非法字符/)).toBe(true));
    expect(vault.files.has('我的/影视/《非法/片名》.md')).toBe(false);
    expect(root.querySelector('.cn-modal .j-name'), '弹窗留在原地').toBeTruthy();
    // quickAddWant 入口（AI title 不受控）
    await quickAddWant(app, '坏:名字', '电影');
    expect(hasNotice(/非法字符/)).toBe(true);
    expect(vault.files.has('我的/影视/《坏:名字》.md')).toBe(false);
  });

  // P3-9：openDouban 走 core openExternalUrl 单源（私有裸 window.open + try/catch 退役）
  it('P3-9：菜单「在豆瓣打开」→ openExternalUrl 链路（window.open 收到豆瓣搜索地址）', async () => {
    stubHover(true); // 右键分流走 hoverCapable：桌面用例显式开
    const { app } = seedVault();
    createOverlay(app);
    const root = document.querySelector('[data-cinema-root]') as HTMLElement;
    const openSpy = vi.spyOn(window, 'open').mockReturnValue({} as any);
    pcardByName(root, '想看片').dispatchEvent(
      new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 30, clientY: 30 })
    );
    const menu = document.querySelector('.bz-item-menu.cn-menu-skin') as HTMLElement;
    clickEl(Array.from(menu.querySelectorAll('.bz-item-menu-item')).find((b) => b.textContent?.includes('在豆瓣打开')));
    expect(openSpy).toHaveBeenCalledTimes(1);
    expect(String(openSpy.mock.calls[0][0])).toContain('movie.douban.com');
    expect(String(openSpy.mock.calls[0][0])).toContain(encodeURIComponent('想看片'));
  });

  // P3-10：关面板统一结算活跃弹窗层（ESC 层固定 id + closeOverlay 遍历句柄）
  it('P3-10：closeOverlay 收口面板内弹窗（cn-ovl 无残留），重开面板行为正常', () => {
    const { app } = seedVault();
    createOverlay(app);
    const root = document.querySelector('[data-cinema-root]') as HTMLElement;
    clickEl(root.querySelector('[data-cinema-add]'));
    expect(root.querySelector('.cn-ovl .cn-modal')).toBeTruthy();
    closeOverlay();
    expect(document.querySelectorAll('.cn-ovl').length).toBe(0);
    createOverlay(app);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(M.currentOverlay).toBeNull();
  });

  // P3-11：改名半失败（renameFile 成功、processFrontMatter 失败）→ renameFile 回旧路径
  it('P3-11：改名半失败 → 文件回滚到旧路径、内存条目与文件一致', async () => {
    const { app, vault } = seedVault();
    createOverlay(app);
    const root = document.querySelector('[data-cinema-root]') as HTMLElement;
    const spy = vi.spyOn(app.fileManager, 'processFrontMatter').mockRejectedValue(new Error('磁盘占用'));
    clickEl(pcardByName(root, '瑞克和莫蒂'));
    clickEl((root.querySelector('.cn-modal') as HTMLElement).querySelector('.j-edit'));
    const form = root.querySelector('.cn-modal') as HTMLElement;
    (form.querySelector('.j-name') as HTMLInputElement).value = '瑞克和莫蒂 第二季';
    clickEl(form.querySelector('.j-save'));
    await vi.waitFor(() => expect(spy).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 0));
    expect(vault.files.has('我的/影视/《瑞克和莫蒂》.md'), '改名应回滚到旧路径').toBe(true);
    expect(vault.files.has('我的/影视/《瑞克和莫蒂 第二季》.md')).toBe(false);
    const it = M.items.find((i) => i.name === '瑞克和莫蒂');
    expect(it, '内存条目应回滚旧名').toBeTruthy();
    expect(it!.file?.path).toBe('我的/影视/《瑞克和莫蒂》.md');
    expect(hasNotice(/保存失败/)).toBe(true);
  });

  // P3-13：表单 Enter 提交（core bindFormSubmit）——双面卡片后按阶段分流（issue 395）：
  // 正面 Enter = 解析翻面、背面 Enter = 提交建档；影评框 Ctrl+Enter 恒提交（走编辑态样板；
  // 新增态背面影评框 2026-09-21 加回后同语义，core 豁免逻辑一致）
  it('P3-13：正面 Enter = 解析翻面、背面 Enter 提交建档；影评框 Ctrl+Enter 恒提交', async () => {
    const { app, vault } = seedVault();
    createOverlay(app);
    const root = document.querySelector('[data-cinema-root]') as HTMLElement;
    clickEl(root.querySelector('[data-cinema-add]'));
    let form = root.querySelector('.cn-modal') as HTMLElement;
    const nameInput = form.querySelector('.j-name') as HTMLInputElement;
    nameInput.value = '回车新片';
    nameInput.dispatchEvent(new KeyboardEvent('keypress', { key: 'Enter', bubbles: true, cancelable: true }));
    // 第一次 Enter 只解析翻面、不落盘
    await vi.waitFor(() => expect(form.querySelector('.form-flip')?.classList.contains('is-flipped')).toBe(true));
    expect(vault.files.has('我的/影视/《回车新片》.md')).toBe(false);
    // 翻面后 Enter = 保存
    nameInput.dispatchEvent(new KeyboardEvent('keypress', { key: 'Enter', bubbles: true, cancelable: true }));
    await vi.waitFor(() => expect(vault.files.has('我的/影视/《回车新片》.md')).toBe(true));
    // 影评 textarea 聚焦时 Ctrl+Enter 恒提交（纯 Enter 换行不拦由 core 契约保证）。
    // 等上一个弹窗真正关闭再开新的：saveNew 落盘后还有 close/renderAll 若干微任务，
    // 抢在这之前开新表单会 querySelector 到旧弹窗（本用例是唯一连续两次打开表单的）
    await vi.waitFor(() => expect(root.querySelectorAll('.cn-modal').length).toBe(0));
    clickEl(pcardByName(root, '瑞克和莫蒂'));
    clickEl((root.querySelector('.cn-modal') as HTMLElement).querySelector('.j-edit'));
    form = root.querySelector('.cn-modal') as HTMLElement;
    clickEl(form.querySelector('[data-f-st="已看"]'));
    const review = form.querySelector('.j-review-t') as HTMLTextAreaElement;
    review.value = '组合键写的影评';
    review.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', ctrlKey: true, bubbles: true, cancelable: true }));
    await vi.waitFor(() => expect(M.items.find((i) => i.name === '瑞克和莫蒂')!.review).toBe('组合键写的影评'));
  });

  // P3-14：list 页不预算 AI 页大字符串，进页才构建；观影志（独立全屏长片）同样是
  // 打开时才拼 25 幕的 DOM——面板渲染期间不该出现任何 .bz-yb 节点
  it('P3-14：list 页惰性构建——观影志 25 幕不在面板里预建', async () => {
    const { app } = seedVault();
    createOverlay(app);
    expect(document.querySelector('.bz-yb')).toBeNull();
    expect(document.querySelectorAll('.bz-yb-scn').length).toBe(0);
    openCinemaAnalysis(app);
    expect(document.querySelector('.bz-yb .bz-yb-film')).toBeTruthy();
    closeYearbookOverlay();
  });

  // P3-15：parseRecommendJson 围栏放宽——裸 ``` 与任意语言标注均可解析
  it('P3-15：parseRecommendJson 兼容裸 ``` 围栏与任意语言标注', () => {
    const data = [{ title: 'A', type: '电影' }];
    expect(parseRecommendJson('```json\n' + JSON.stringify(data) + '\n```')).toEqual(data); // 既有口径
    expect(parseRecommendJson('```\n' + JSON.stringify(data) + '\n```')).toEqual(data); // 裸围栏（AI 实测会出）
    expect(parseRecommendJson('```JSON\n' + JSON.stringify(data) + '\n```')).toEqual(data); // 大写标注
    expect(parseRecommendJson('```text\n' + JSON.stringify(data) + '\n```')).toEqual(data); // 其他标注
  });
});
describe('cinema 详情弹窗字段（片长 / 季集 / 完整上映日期 / 热门短评）', () => {
  beforeEach(() => {
    resetObsidianMocks();
    resetCinemaState();
    clearDomainEvents();
    M.folderPath = '我的/影视';
    document.body.innerHTML = '';
  });
  afterEach(() => {
    Platform.isMobile = false;
    unloadCinema();
    document.body.innerHTML = '';
    setSettingsProvider(() => ({ cinemaFolderPath: '我的/影视' }) as any);
  });

  /** 造一部带全套豆瓣字段的剧集并开详情弹窗 */
  function openDetailOf(hot: string): HTMLElement {
    const vault = new MockVault();
    vault.files.set('我的/影视/《24小时 第一季》.md', md(`---
tags: [美剧]
评分: 9.2
观影日期: 2026-04-25
导演: 乔恩·卡萨
上映日期: 2001-11-06
片长: 42分钟
季集: "24"
热门短评: ${hot}
---`));
    const app = makeApp(vault);
    ensureCinema(app);
    rebuildItems(app);
    createOverlay(app);
    const root = document.querySelector('[data-cinema-root]') as HTMLElement;
    clickEl(pcardByName(root, '24小时 第一季'));
    return root.querySelector('.cn-ovl .cn-modal') as HTMLElement;
  }

  function kvOf(modal: HTMLElement, key: string): string | undefined {
    const row = Array.from(modal.querySelectorAll('.dm-kv')).find((r) => r.querySelector('.dm-kv-k')?.textContent === key);
    return row?.querySelector('.dm-kv-v')?.textContent ?? undefined;
  }

  it('豆瓣信息补齐片长与季集；上映日期给完整年月日（不再只到年）', () => {
    const modal = openDetailOf('第一季的剧情比较单纯');
    expect(kvOf(modal, '上映日期')).toBe('2001-11-06');
    expect(kvOf(modal, '片长')).toBe('42分钟');
    expect(kvOf(modal, '季集')).toBe('24 集');
    expect(kvOf(modal, '导演')).toBe('乔恩·卡萨');
  });

  it('热门短评成区：短评直接铺开（无折叠钮）', () => {
    const short = openDetailOf('第一季的剧情比较单纯');
    expect(short.textContent).toContain('热 门 短 评');
    expect(short.querySelector('[data-dm-quote]')?.textContent).toBe('第一季的剧情比较单纯');
    expect(short.querySelector('[data-dm-fold]')).toBeNull();
  });

  it('热门短评超阈值（>120 字）收起，点按钮展开 / 再点收起', () => {
    const long = openDetailOf('第一季的剧情比较单纯。'.repeat(12)); // 132 字
    const quote = long.querySelector('[data-dm-quote]') as HTMLElement;
    const btn = long.querySelector('[data-dm-fold]') as HTMLElement;
    expect(quote.classList.contains('is-fold')).toBe(true);
    expect(btn.textContent).toContain('展开全文');
    clickEl(btn);
    expect(quote.classList.contains('is-fold')).toBe(false);
    expect(btn.textContent).toBe('收起');
    clickEl(btn);
    expect(quote.classList.contains('is-fold')).toBe(true);
    expect(btn.textContent).toContain('展开全文');
  });
});

describe('cinema 搜索框输入守护（后台整刷不打断打字）', () => {
  beforeEach(() => {
    resetObsidianMocks();
    resetCinemaState();
    clearDomainEvents();
    M.folderPath = '我的/影视';
    document.body.innerHTML = '';
  });
  afterEach(() => {
    Platform.isMobile = false;
    unloadCinema();
    document.body.innerHTML = '';
    setSettingsProvider(() => ({ cinemaFolderPath: '我的/影视' }) as any);
  });

  /** 桌面面板 + 搜索框已聚焦且键入了一个字（模拟打字中，不派发 input 以免触发搜索防抖） */
  function openTyping(): { app: any; root: HTMLElement; input: HTMLInputElement } {
    const { app } = seedVault();
    createOverlay(app);
    const root = document.querySelector('[data-cinema-root]') as HTMLElement;
    const input = root.querySelector('.j-q') as HTMLInputElement;
    input.focus();
    input.value = '星';
    input.setSelectionRange(1, 1);
    M.lastInputAt = Date.now(); // 真实路径由 input 事件写入，这里直接置心跳
    return { app, root, input };
  }

  it('整刷保焦点：renderAll 重写 .j-view 后，搜索框的焦点 / 已键入值 / 光标位置原样落回', () => {
    const { app, root, input } = openTyping();
    renderAll(app); // desk：.j-view 整块重写，搜索框随之换血
    const after = root.querySelector('.j-q') as HTMLInputElement;
    expect(after).toBeTruthy();
    expect(after).not.toBe(input); // 确实换了元素，守护才有意义
    expect(document.activeElement).toBe(after);
    expect(after.value).toBe('星'); // 未过防抖（300ms）的键入不被渲染回退
    expect(after.selectionStart).toBe(1);
  });

  it('打字期间后台刷新顺延：手停后补刷，列表更新且焦点与值不丢', async () => {
    const { app, root, input } = openTyping();
    M.statusFilter = '已看'; // 后台（补抓落盘 / vault 事件）要刷出的新画面：4 → 2 张
    renderSoft(app);
    expect(root.querySelectorAll('.d-scroll .pcard').length).toBe(4); // 打字中：先不动画面
    await vi.waitFor(() => expect(root.querySelectorAll('.d-scroll .pcard').length).toBe(2), { timeout: 3000 });
    const after = root.querySelector('.j-q') as HTMLInputElement;
    expect(document.activeElement).toBe(after);
    expect(after.value).toBe('星');
    expect(input.isConnected).toBe(false); // 旧输入框确已随整刷退场
  });

  it('未打字时后台刷新即时生效（顺延只在输入静默期内让路）', () => {
    const { app } = seedVault();
    createOverlay(app);
    const root = document.querySelector('[data-cinema-root]') as HTMLElement;
    M.statusFilter = '已看';
    renderSoft(app); // lastInputAt = 0 → 不判定打字
    expect(root.querySelectorAll('.d-scroll .pcard').length).toBe(2);
  });
});
describe('cinema 详情弹窗字段（片长 / 季集 / 完整上映日期 / 热门短评）', () => {
  beforeEach(() => {
    resetObsidianMocks();
    resetCinemaState();
    clearDomainEvents();
    M.folderPath = '我的/影视';
    document.body.innerHTML = '';
  });
  afterEach(() => {
    Platform.isMobile = false;
    unloadCinema();
    document.body.innerHTML = '';
    setSettingsProvider(() => ({ cinemaFolderPath: '我的/影视' }) as any);
  });

  /** 造一部带全套豆瓣字段的剧集并开详情弹窗 */
  function openDetailOf(hot: string): HTMLElement {
    const vault = new MockVault();
    vault.files.set('我的/影视/《24小时 第一季》.md', md(`---
tags: [美剧]
评分: 9.2
观影日期: 2026-04-25
导演: 乔恩·卡萨
上映日期: 2001-11-06
片长: 42分钟
季集: "24"
热门短评: ${hot}
---`));
    const app = makeApp(vault);
    ensureCinema(app);
    rebuildItems(app);
    createOverlay(app);
    const root = document.querySelector('[data-cinema-root]') as HTMLElement;
    clickEl(pcardByName(root, '24小时 第一季'));
    return root.querySelector('.cn-ovl .cn-modal') as HTMLElement;
  }

  function kvOf(modal: HTMLElement, key: string): string | undefined {
    const row = Array.from(modal.querySelectorAll('.dm-kv')).find((r) => r.querySelector('.dm-kv-k')?.textContent === key);
    return row?.querySelector('.dm-kv-v')?.textContent ?? undefined;
  }

  it('豆瓣信息补齐片长与季集；上映日期给完整年月日（不再只到年）', () => {
    const modal = openDetailOf('第一季的剧情比较单纯');
    expect(kvOf(modal, '上映日期')).toBe('2001-11-06');
    expect(kvOf(modal, '片长')).toBe('42分钟');
    expect(kvOf(modal, '季集')).toBe('24 集');
    expect(kvOf(modal, '导演')).toBe('乔恩·卡萨');
  });

  it('热门短评成区：短评直接铺开（无折叠钮）', () => {
    const short = openDetailOf('第一季的剧情比较单纯');
    expect(short.textContent).toContain('热 门 短 评');
    expect(short.querySelector('[data-dm-quote]')?.textContent).toBe('第一季的剧情比较单纯');
    expect(short.querySelector('[data-dm-fold]')).toBeNull();
  });

  it('热门短评超阈值（>120 字）收起，点按钮展开 / 再点收起', () => {
    const long = openDetailOf('第一季的剧情比较单纯。'.repeat(12)); // 132 字
    const quote = long.querySelector('[data-dm-quote]') as HTMLElement;
    const btn = long.querySelector('[data-dm-fold]') as HTMLElement;
    expect(quote.classList.contains('is-fold')).toBe(true);
    expect(btn.textContent).toContain('展开全文');
    clickEl(btn);
    expect(quote.classList.contains('is-fold')).toBe(false);
    expect(btn.textContent).toBe('收起');
    clickEl(btn);
    expect(quote.classList.contains('is-fold')).toBe(true);
    expect(btn.textContent).toContain('展开全文');
  });
});

describe('cinema 合并卡行序（各季 + 特别篇统一按上映日期升序）', () => {
  beforeEach(() => {
    resetObsidianMocks();
    resetCinemaState();
    clearDomainEvents();
    M.folderPath = '我的/影视';
    document.body.innerHTML = '';
  });
  afterEach(() => {
    Platform.isMobile = false;
    unloadCinema();
    document.body.innerHTML = '';
    setSettingsProvider(() => ({ cinemaFolderPath: '我的/影视' }) as any);
  });

  it('季与特别篇同一口径：按上映日期升序，最早的在前（不再先排季后排特别篇）', () => {
    setSettingsProvider(() => ({ cinemaFolderPath: '我的/影视', cinemaMergeSeasons: true } as any));
    const vault = new MockVault();
    vault.files.set('我的/影视/《老友记 第一季》.md', md(`---
tags: [美剧]
评分: 9.2
观影日期: 2026-06-18
上映日期: 1995-09-21
---`));
    vault.files.set('我的/影视/《老友记 第二季》.md', md(`---
tags: [美剧]
状态: 在看
观影日期: 2026-08-18
上映日期: 1996-09-19
---`));
    vault.files.set('我的/影视/《老友记 幕后1994》.md', md(`---
tags: [电影]
评分: 7
观影日期: 2026-09-20
上映日期: 1994-05-01
---`));
    vault.files.set('我的/影视/《老友记 重聚特辑》.md', md(`---
tags: [电影]
评分: 8.6
观影日期: 2026-09-19
上映日期: 2021-05-27
---`));
    const app = makeApp(vault);
    ensureCinema(app);
    rebuildItems(app);
    createOverlay(app);
    const root = document.querySelector('[data-cinema-root]') as HTMLElement;
    clickEl(root.querySelector('.pcard-series'));
    const rows = Array.from(root.querySelectorAll('.cn-modal .s-row'));
    expect(rows.map((r) => r.querySelector('.s-name')?.textContent)).toEqual([
      '老友记 幕后1994', '老友记 第一季', '老友记 第二季', '老友记 重聚特辑',
    ]);
  });
});

/**
 * 添加影视「解析即落盘」（issue 397）：解析阶段已拿到海报与豆瓣字段，保存时一并写进笔记属性
 * （海报下载进库 + 正文 embed 与抓取路径同款）→ 建档即齐，**不再入队后台抓取、也没有抓取通知
 * 与卡片 loading**。真没落成海报（没解析 / 没网 / 写盘失败）才回退老路径交队列补齐。
 */
describe('cinema 添加影视：解析即落盘，不再后台抓取（issue 397）', () => {
  beforeEach(() => {
    resetObsidianMocks();
    resetCinemaState();
    clearDomainEvents();
    M.folderPath = '我的/影视';
    document.body.innerHTML = '';
    shutdownDoubanQueue(); // 队列状态（pending/attempted）跨用例复位，命中判定才确定
  });
  afterEach(() => {
    unloadCinema();
    configureFetchQueue({ poster: null, fetch: undefined });
    shutdownDoubanQueue();
    document.body.innerHTML = '';
    setSettingsProvider(() => ({ cinemaFolderPath: '我的/影视' }) as any);
  });

  /** 解析罐头带海报 URL（文件级罐头 posterUrl 为空串，这里单开一份能落海报的） */
  const posterPreview = (): Promise<DoubanQueryOutcome> => Promise.resolve({
    ok: true,
    data: {
      title: '海报片',
      detailUrl: 'https://movie.douban.com/subject/1291561/',
      sid: '1291561',
      posterUrl: 'https://img9.doubanio.com/view/photo/s_ratio_poster/public/p1.jpg',
      subject: {
        name: '海报片', year: '2001', score: '9.4', director: '宫崎骏', actor: '柊瑠美',
        genre: '剧情, 动画, 奇幻', area: '日本', duration: '125分钟', episodes: '',
        isTv: false, doubanUrl: 'https://movie.douban.com/subject/1291561/',
        posterUrl: '', shortComment: '', commentAuthor: '',
      },
      celebrities: null,
    },
  });

  it('海报落库成功：属性写齐 + 正文 embed，且不入队抓取', async () => {
    // 抓取执行器换成记录器：断言「一次都没被抓」，比看 pending 表更实（队列首条不排队间隔，跑得飞快）
    const fetched: string[] = [];
    configureFetchQueue({
      preview: posterPreview,
      poster: async () => '海报/海报片_1.jpg',
      fetch: async (file) => { fetched.push(file.path); return { ok: true }; },
    });
    const { app, vault } = seedVault();
    createOverlay(app);
    const root = document.querySelector('[data-cinema-root]') as HTMLElement;
    clickEl(root.querySelector('[data-cinema-add]'));
    const form = root.querySelector('.cn-modal') as HTMLElement;
    (form.querySelector('.j-name') as HTMLInputElement).value = '海报片';
    clickEl(form.querySelector('.j-parse'));
    await vi.waitFor(() => expect(form.querySelector('.form-flip')?.classList.contains('is-flipped')).toBe(true));
    clickEl(form.querySelector('.j-save'));
    await vi.waitFor(() => expect(vault.files.has('我的/影视/《海报片》.md')).toBe(true));
    const content = vault.files.get('我的/影视/《海报片》.md')!;
    const fm = parseFrontmatter(content);
    expect(fm?.['海报']).toBe('海报/海报片_1.jpg'); // 海报进属性（不再等后台抓）
    expect(content).toContain('![[海报/海报片_1.jpg]]'); // 正文 embed 与抓取路径同款
    expect(fm?.['豆瓣链接']).toBe('https://movie.douban.com/subject/1291561/');
    expect(fm?.['导演']).toBe('宫崎骏');
    // 等保存流程走完（入队/通知都在建档之后）再断言，否则「没入队」是提前量的空断言
    await vi.waitFor(() => expect(hasNotice(/已添加「海报片」/)).toBe(true));
    expect(fetched, '建档即齐 → 不交后台抓').toHaveLength(0);
  });

  it('海报没落成（写盘失败/没网）：回退老路径，交队列补齐', async () => {
    const fetched: string[] = [];
    configureFetchQueue({
      preview: posterPreview,
      poster: async () => null,
      fetch: async (file) => { fetched.push(file.path); return { ok: true }; },
    });
    const { app, vault } = seedVault();
    createOverlay(app);
    const root = document.querySelector('[data-cinema-root]') as HTMLElement;
    clickEl(root.querySelector('[data-cinema-add]'));
    const form = root.querySelector('.cn-modal') as HTMLElement;
    (form.querySelector('.j-name') as HTMLInputElement).value = '海报片';
    clickEl(form.querySelector('.j-parse'));
    await vi.waitFor(() => expect(form.querySelector('.form-flip')?.classList.contains('is-flipped')).toBe(true));
    clickEl(form.querySelector('.j-save'));
    await vi.waitFor(() => expect(vault.files.has('我的/影视/《海报片》.md')).toBe(true));
    expect(parseFrontmatter(vault.files.get('我的/影视/《海报片》.md')!)?.['海报']).toBeFalsy();
    await vi.waitFor(() => expect(fetched).toContain('我的/影视/《海报片》.md')); // 回退：仍交后台抓
  });

  /** 预览海报的索引滞后（真机回归）：`downloadPosterToVault` 走 `adapter.writeBinary` 裸写——
   *  只落磁盘、不动 vault 内存索引，索引要等文件监听回调。解析回来后的同一个微任务链里查
   *  `getAbstractFileByPath` 必是 null；一次 null 就放弃 = 预览卡永远停在骨架（卡片路径正常）。 */
  it('预览海报：落盘后 vault 索引还没追上 → 等索引到了再贴图', async () => {
    const POSTER = '海报/海报片_1.jpg';
    // TFile 实例：真机 getAbstractFileByPath 给的是 TFile，MockVault.file() 是裸对象（类型不匹配）
    const posterFile = Object.assign(Object.create(TFile.prototype), {
      path: POSTER, name: '海报片_1.jpg', extension: 'jpg', basename: '海报片_1',
    });
    let indexed = false;
    configureFetchQueue({ preview: posterPreview, poster: async () => POSTER });
    const { app, vault } = seedVault();
    const orig = vault.getAbstractFileByPath.bind(vault);
    (vault as any).getAbstractFileByPath = (p: string) => (p === POSTER ? (indexed ? posterFile : null) : orig(p));
    createOverlay(app);
    const root = document.querySelector('[data-cinema-root]') as HTMLElement;
    clickEl(root.querySelector('[data-cinema-add]'));
    const form = root.querySelector('.cn-modal') as HTMLElement;
    (form.querySelector('.j-name') as HTMLInputElement).value = '海报片';
    clickEl(form.querySelector('.j-parse'));
    await vi.waitFor(() => expect(form.querySelector('.form-flip')?.classList.contains('is-flipped')).toBe(true));
    const box = form.querySelector('.form-face--back .dm-poster') as HTMLElement;
    expect(box, '背面海报槽应已渲染').toBeTruthy();
    expect(box.querySelector('img'), '索引未到 → 不贴图（也不建坏 src 的 img）').toBeNull();
    indexed = true; // watcher 追上：索引里有了这张海报
    await vi.waitFor(() => expect(box.querySelector('img'), '索引追上后应补上 img').toBeTruthy());
    expect(box.querySelector('img')!.getAttribute('src')).toContain(POSTER);
  });
});

/**
 * 滑动高亮（issue 397，2026-09-21 用户拍板）：侧栏「类型 / 状态 / 底部工具」三段共一片底片，
 * 悬停跟随、移开回落选中项、点击后固定在选中项；排序钮（最近观看三项）同款。
 * jsdom 无布局引擎 → 用例给相关元素钉死矩形，位移断言才有真坐标。
 */
describe('cinema 滑动高亮：侧栏与排序钮（issue 397）', () => {
  beforeEach(() => {
    resetObsidianMocks();
    resetCinemaState();
    clearDomainEvents();
    M.folderPath = '我的/影视';
    document.body.innerHTML = '';
    shutdownDoubanQueue();
  });
  afterEach(() => {
    unloadCinema();
    document.body.innerHTML = '';
    setSettingsProvider(() => ({ cinemaFolderPath: '我的/影视' }) as any);
    delete (window as any).matchMedia;
  });

  /** 钉死矩形（jsdom 里 getBoundingClientRect 恒为全零，位移断言会退化成空断言） */
  function pinRect(el: HTMLElement, top: number, left = 0, w = 156, h = 30): void {
    el.getBoundingClientRect = () => ({
      left, top, width: w, height: h, right: left + w, bottom: top + h, x: left, y: top,
      toJSON: () => ({}),
    }) as DOMRect;
  }
  /** 依次给容器与其下全部项钉矩形：容器在 (0,0)，项从 top0 起每条 step 高。
   *  侧栏的 .rail-sec 一并钉（底片有「滚出可视区不画」的守卫，不钉会被零矩形判成滚没了） */
  function pinList(box: HTMLElement, itemSel: string, top0: number, step = 30): HTMLElement[] {
    pinRect(box, 0, 0, 176, 620);
    const sec = box.querySelector<HTMLElement>('.rail-sec');
    if (sec) pinRect(sec, 0, 0, 176, 600);
    const items = Array.from(box.querySelectorAll<HTMLElement>(itemSel));
    items.forEach((el, i) => pinRect(el, top0 + i * step));
    return items;
  }
  const pillTransform = (box: HTMLElement): string =>
    (box.querySelector(':scope > .bz-slide-pill') as HTMLElement).style.transform;
  /** 钉完矩形后强制重定位：真实路径是渲染 / 滚动 / 悬停触发，单测里没有真滚动。
   *  （渲染会重写 rail 内部，钉过的元素当场作废 —— 所以先钉、再派发滚动、再断言） */
  const resync = (box: HTMLElement): void => { box.dispatchEvent(new Event('scroll')); };

  it('悬停滑到鼠标那项、移开回落选中项；点击后固定在新选中项', () => {
    stubHover(true); // 悬浮跟随只在有悬浮能力的设备上接
    const { app } = seedVault();
    createOverlay(app);
    const root = document.querySelector('[data-cinema-root]') as HTMLElement;
    const rail = root.querySelector('.d-rail') as HTMLElement;
    const items = pinList(rail, '.rail-item', 90); // 类型 7 + 状态 3 + 底部工具 2（AI 荐片/观影分析）
    expect(items.length).toBe(12);
    resync(rail);
    const at = (el: HTMLElement): string => `translate(0px, ${90 + items.indexOf(el) * 30}px)`;
    const pill = rail.querySelector(':scope > .bz-slide-pill') as HTMLElement;
    expect(pill, '侧栏应有一片底片').toBeTruthy();
    expect(pill.classList.contains('is-visible')).toBe(true); // 有选中项（全部）→ 可见
    expect(pillTransform(rail)).toBe('translate(0px, 90px)'); // 坐在「全部」上

    // 悬停「已看」（状态组）→ 底片横跨类型组滑到状态组；再滑到底部工具（AI 荐片）
    const watched = items.find((el) => el.textContent?.includes('已看')) as HTMLElement;
    watched.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
    expect(rail.dataset.pillHover).toBe('已看');
    expect(pillTransform(rail)).toBe(at(watched));
    const aiTool = rail.querySelector('[data-tool="ai"]') as HTMLElement;
    aiTool.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
    expect(rail.dataset.pillHover).toBe('ai');
    expect(pillTransform(rail)).toBe(at(aiTool)); // 跨到最下面的工具行

    // 鼠标离开侧栏 → 回落选中项（未点击过 → 仍是「全部」）
    rail.dispatchEvent(new MouseEvent('mouseleave'));
    expect(rail.dataset.pillHover).toBeUndefined();
    expect(pillTransform(rail)).toBe('translate(0px, 90px)');

    // 点击「电影」→ 渲染重写 rail 内部（底片挂在 .d-rail 上，不被冲掉）→ 按键续锁新选中项
    clickEl(rail.querySelector('[data-g="电影"]'));
    expect(rail.querySelector(':scope > .bz-slide-pill'), '渲染后底片仍在').toBe(pill);
    const items2 = pinList(rail, '.rail-item', 90);
    resync(rail);
    const movie = rail.querySelector('.rail-item.is-on') as HTMLElement;
    expect(movie.textContent).toContain('电影');
    expect(pillTransform(rail)).toBe(`translate(0px, ${90 + items2.indexOf(movie) * 30}px)`);

    // 片单行也吃悬停跟随（2026-10-01 补齐 l 键：片单组比底片晚出生，keys 漏了 data-l，
    // 鼠标滑到片单那一段底片就断）——归个片单重渲染，悬停该行底片应滑过去
    M.items[0].lists = ['测试片单'];
    clickEl(rail.querySelector('[data-g="全部"]')); // 重渲染带出片单组
    const items3 = pinList(rail, '.rail-item', 90);
    const listRow = rail.querySelector('[data-l="测试片单"]') as HTMLElement;
    expect(listRow, '片单行应出现').toBeTruthy();
    listRow.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
    expect(rail.dataset.pillHover).toBe('测试片单');
    expect(pillTransform(rail)).toBe(`translate(0px, ${90 + items3.indexOf(listRow) * 30}px)`);
  });

  it('排序钮（最近观看三项）：同款底片', () => {
    stubHover(true);
    const { app } = seedVault();
    createOverlay(app);
    const root = document.querySelector('[data-cinema-root]') as HTMLElement;
    const seg = root.querySelector('.j-sort') as HTMLElement;
    const btns = pinList(seg, 'button', 10);
    expect(btns.map((b) => b.textContent)).toEqual(['最近观看', '加入先后', '按评分']);
    resync(seg);
    const pill = seg.querySelector(':scope > .bz-slide-pill') as HTMLElement;
    expect(pill).toBeTruthy();
    expect(pillTransform(seg)).toBe('translate(0px, 10px)'); // 坐在「最近观看」上

    btns[2].dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
    expect(pillTransform(seg)).toBe('translate(0px, 70px)'); // 悬停「按评分」→ 滑过去
    seg.dispatchEvent(new MouseEvent('mouseleave'));
    expect(pillTransform(seg)).toBe('translate(0px, 10px)'); // 移开回落「最近观看」
  });
});

/**
 * 影院动效整合（issue 400-403）：打断折返 / 短评展开中间态 / 网格三件套 / 星级点亮 /
 * 落位闪 / 保存折回 / 键盘导航。
 *
 * jsdom 既没有 WAAPI 也没有布局，两件替身缺一不可，否则用例会**空转**（断言「没有动画」
 * 恒真——本仓在 .scratch/cinema-peek-lab 里吃过这个亏，故这里显式立桩）：
 *   installAnimate() —— 记录 element.animate 调用（否则飞行 / FLIP / 闪光路径根本走不到）；
 *   installLayout()  —— 按卡片在网格里的序号给出确定矩形（否则 getBoundingClientRect 全零，
 *                       位移差恒为 0，「补位动画」的断言退化成空断言）。
 */
describe('影院动效整合（issue 400-403）', () => {
  let calls: { el: Element; frames: any[]; opts: any }[] = [];
  let realAnimate: unknown;

  const rect = (left: number, top: number, w: number, h: number): DOMRect => ({
    left, top, width: w, height: h, right: left + w, bottom: top + h, x: left, y: top,
    toJSON: () => ({}),
  }) as DOMRect;

  /** WAAPI 替身：记下每次调用；finished 立即 resolve，收尾回调在下一次 await 时跑 */
  function installAnimate(): void {
    calls = [];
    realAnimate = (Element.prototype as any).animate;
    (Element.prototype as any).animate = function (this: Element, frames: any, opts: any) {
      calls.push({ el: this, frames, opts });
      return {
        finished: Promise.resolve(), cancel() {}, play() {}, pause() {}, finish() {},
        addEventListener() {}, removeEventListener() {},
      };
    };
  }
  function restoreAnimate(): void {
    if (realAnimate) (Element.prototype as any).animate = realAnimate as any;
    else delete (Element.prototype as any).animate;
  }

  const COL = 5, CW = 150, CH = 230, GX = 14, GY = 15;
  let realGBCR: unknown;
  /** 布局替身：卡片按在网格里的序号排成 5 列；容器给一块可见视口；其余元素零矩形 */
  function installLayout(): void {
    realGBCR = Element.prototype.getBoundingClientRect;
    (Element.prototype as any).getBoundingClientRect = function (this: HTMLElement): DOMRect {
      if (this.classList?.contains('grid') || this.classList?.contains('m-grid')
        || this.classList?.contains('d-scroll') || this.classList?.contains('m-scroll')) return rect(0, 0, 900, 620);
      // 弹窗与详情海报也要有几何：共享元素飞行的目标位（tr）量出零矩形会直接 bail
      if (this.closest?.('.cn-modal')) {
        return this.classList.contains('dm-poster') ? rect(320, 120, 120, 180) : rect(300, 100, 420, 560);
      }
      const card = this.closest?.('.pcard') as HTMLElement | null;
      if (!card) return rect(0, 0, 0, 0);
      const grid = card.parentElement as HTMLElement;
      const i = [...grid.children].filter((c) => (c as HTMLElement).classList.contains('pcard')).indexOf(card);
      const x = (i % COL) * (CW + GX);
      const y = Math.floor(i / COL) * (CH + GY);
      return this === card ? rect(x, y, CW, CH) : rect(x, y, CW, CH * 0.66);
    };
  }
  function restoreLayout(): void {
    if (realGBCR) (Element.prototype as any).getBoundingClientRect = realGBCR as any;
  }

  const flush = async (): Promise<void> => { for (let i = 0; i < 4; i++) await Promise.resolve(); };

  /** 网格 / 键盘用例的种子：9 部（两类各若干）——够铺两行，筛选后能看出「消失的卡」 */
  function seedGrid(): { app: ReturnType<typeof mockAppWithVault> } {
    const vault = new MockVault();
    const rows: [string, string, number][] = [
      ['片甲', '电影', 9.6], ['片乙', '电影', 8.2], ['片丙', '电影', 7.4],
      ['片丁', '电影', 6.1], ['片戊', '电影', 5.0],
      ['剧甲', '美剧', 9.1], ['剧乙', '美剧', 8.3], ['剧丙', '美剧', 7.7], ['剧丁', '美剧', 6.6],
    ];
    rows.forEach(([name, tag, r], i) => {
      vault.files.set(`我的/影视/《${name}》.md`,
        md(`---\ntags: [${tag}]\n评分: ${r}\n观影日期: 2026-0${i + 1}-01\n---`));
    });
    const app = makeApp(vault);
    ensureCinema(app);
    rebuildItems(app);
    return { app };
  }

  /** 带海报的种子：posterUrl 要 TFile 实例 + 图片扩展名；只在本用例内改 vault 查表，
   *  不动 MockVault 全局形状（那会牵动既有几千个用例的断言面） */
  function seedWithPoster(): { app: ReturnType<typeof mockAppWithVault> } {
    const vault = new MockVault();
    const posterPath = 'CONFIG/MOVIE POSTER/a.jpg';
    vault.files.set('我的/影视/《星际穿越》.md', md('---\ntags: [电影]\n评分: 9.6\n观影日期: 2026-08-01\n海报: ' + posterPath + '\n---'));
    vault.files.set(posterPath, '<binary>');
    const orig = vault.getAbstractFileByPath.bind(vault);
    (vault as any).getAbstractFileByPath = (p: string) => (p === posterPath
      ? Object.assign(Object.create(TFile.prototype), { path: p, name: 'a.jpg', extension: 'jpg', basename: 'a' })
      : orig(p));
    const app = makeApp(vault);
    ensureCinema(app);
    rebuildItems(app);
    return { app };
  }

  beforeEach(() => {
    resetObsidianMocks();
    resetCinemaState();
    clearDomainEvents();
    M.folderPath = '我的/影视';
    document.body.innerHTML = '';
    shutdownDoubanQueue();
  });
  afterEach(() => {
    restoreAnimate();
    restoreLayout();
    unloadCinema();
    document.body.innerHTML = '';
    setSettingsProvider(() => ({ cinemaFolderPath: '我的/影视' }) as any);
  });

  it('飞行途中关闭：面板撤、海报折返、卡归位（issue 401）', async () => {
    installAnimate();
    installLayout();
    const { app } = seedWithPoster();
    createOverlay(app);
    const root = document.querySelector('[data-cinema-root]') as HTMLElement;
    const card = pcardByName(root, '星际穿越');
    // 守卫非空转：海报解析不出来就会走 bail 分支，下面整套断言都不成立——先钉住它
    expect(card.querySelector('.pw img')?.getAttribute('src'), '海报须可解析').toBeTruthy();

    clickEl(card);
    expect(root.querySelector('.cn-modal--fly'), '起飞中（fly 通道）').toBeTruthy();
    expect(card.style.display, '整卡抽离').toBe('none');
    const flyCalls = calls.filter((c) => c.el.classList.contains('cn-fly'));
    expect(flyCalls.length, '去程飞行件已起飞').toBe(1);

    root.querySelector('.cn-ovl')!.dispatchEvent(new MouseEvent('click', { bubbles: true })); // 起飞途中关
    await flush();
    expect(root.querySelector('.cn-ovl'), '弹窗层已撤').toBeFalsy();
    expect(root.querySelector('.cn-fly'), '飞行件不留').toBeFalsy();
    expect(card.style.display, '卡已归位').toBe('');
    // 折返 = 飞行件上的第二段动画（去程一段 + 折返一段）
    expect(calls.filter((c) => c.el.classList.contains('cn-fly')).length, '折返动画落在飞行件上').toBe(2);
  });

  it('开面板：海报落地那一帧才起撑、撑开时长 .3s；落地不重复起撑（issue 409）', async () => {
    installLayout();
    const { app } = seedWithPoster();
    createOverlay(app);
    const root = document.querySelector('[data-cinema-root]') as HTMLElement;
    const card = pcardByName(root, '星际穿越');
    expect(card.querySelector('.pw img')?.getAttribute('src'), '海报须可解析').toBeTruthy();

    // WAAPI 替身：撑开动画（clipPath 关键帧）记账；飞行的 finished 由测试放行——才能验「落地才起撑」
    const realAnimate = (Element.prototype as any).animate;
    const grows: any[] = [];
    let landFlight: () => void = () => undefined;
    (Element.prototype as any).animate = function (frames: any, opts: any) {
      const isGrow = Array.isArray(frames) && frames.some((f: any) => f && f.clipPath !== undefined);
      if (isGrow) grows.push(opts);
      const finished = isGrow ? Promise.resolve() : new Promise<void>((r) => { landFlight = () => r(); });
      return { finished, cancel() {}, play() {}, pause() {}, finish() {}, addEventListener() {}, removeEventListener() {} };
    };
    vi.useFakeTimers();
    try {
      clickEl(card);
      expect(grows.length, '刚开始飞：不抢跑').toBe(0);
      vi.advanceTimersByTime(1000); // 飞行还没落地（finished 由测试放行）：面板不许自己开撑
      expect(grows.length, '海报没落地就不起撑（2026-09-21 拍板：不提前）').toBe(0);
      landFlight();
      await Promise.resolve();
      expect(grows.length, '落地那一帧起撑').toBe(1);
      expect(grows[0].duration, '撑开时长 .3s（2026-09-21 拍板）').toBe(300);
      expect((root.querySelector('.cn-modal--detail') as HTMLElement).style.visibility, '撑开时面板即显形').toBe('');
    } finally {
      vi.useRealTimers();
      (Element.prototype as any).animate = realAnimate;
    }
  });

  it('短评展开走高度中间态；无几何回落即时切换（issue 401）', async () => {
    installAnimate();
    const hot = '一'.repeat(200);
    const vault = new MockVault();
    vault.files.set('我的/影视/《长评片》.md', md(`---
tags: [电影]
评分: 8.1
观影日期: 2026-03-01
热门短评: ${hot}
---`));
    const app = makeApp(vault);
    ensureCinema(app);
    rebuildItems(app);
    createOverlay(app);
    const root = document.querySelector('[data-cinema-root]') as HTMLElement;
    clickEl(pcardByName(root, '长评片'));
    const btn = root.querySelector('[data-dm-fold]') as HTMLElement;
    const quote = root.querySelector('[data-dm-quote]') as HTMLElement;
    expect(btn).toBeTruthy();

    // ① 无几何（jsdom 的 line-height = normal）→ 即时切换，行为与旧版一致
    clickEl(btn);
    expect(quote.classList.contains('is-fold'), '无几何时即时展开').toBe(false);
    expect(btn.textContent).toBe('收起');
    expect(calls.some((c) => c.el === quote && JSON.stringify(c.frames).includes('maxHeight')), '无几何不演动画').toBe(false);

    // ② 有几何 → 走 max-height 中间态（3 行 = 60px → 实测 140px）
    const realGCS = window.getComputedStyle;
    (window as any).getComputedStyle = ((el: Element) => (el === quote
      ? ({ lineHeight: '20px' } as any) : realGCS(el))) as any;
    quote.getBoundingClientRect = () => rect(0, 0, 300, 140);
    clickEl(btn); // 收起 → 展开
    const anim = calls.find((c) => c.el === quote && JSON.stringify(c.frames).includes('maxHeight'));
    expect(anim, '收起/展开应有高度动画').toBeTruthy();
    expect(anim!.frames.map((f: any) => f.maxHeight)).toEqual(['140px', '60px']); // 当前全高 → 3 行高
    await flush();
    expect(quote.classList.contains('is-fold'), '收尾回到收起态').toBe(true);
    expect((quote as HTMLElement).style.maxHeight, '收尾清掉内联高度').toBe('');
    (window as any).getComputedStyle = realGCS;
  });

  it('网格重排：留下来的补位、消失的留幽灵、幽灵自清（issue 402）', async () => {
    installAnimate();
    installLayout();
    const { app } = seedGrid();
    createOverlay(app);
    const root = document.querySelector('[data-cinema-root]') as HTMLElement;
    const grid = root.querySelector('.grid') as HTMLElement;
    expect(grid.querySelectorAll('.pcard').length, '网格铺了两行').toBe(9);

    // 切排序：位置重排 → 留下来的卡按位移差补位（走台账 move 档）
    calls = [];
    clickEl(root.querySelector('.j-sort button[data-k="rating"]'));
    const flip = calls.filter((c) => (c.el as HTMLElement).classList.contains('pcard')
      && JSON.stringify(c.frames).includes('translate('));
    expect(flip.length, '重排后应有补位动画').toBeGreaterThan(0);
    expect(flip[0].opts.duration, '补位走台账 move 档').toBe(200);
    // 补位 = 从旧位置出发（首帧位移非零，终帧归位）——不是空动画
    expect(flip[0].frames[0].transform, '首帧带位移').toMatch(/translate\(-?\d/);
    expect(flip[0].frames[1].transform, '终帧归位').toBe('none');

    // 筛到某一类：消失的卡按旧矩形留幽灵（数量对得上），动画收尾自清。
    // 组名不硬编码——取 rail 上「全部」之后的第一项，测的是机制不是某个标签
    const n1 = root.querySelectorAll('.grid .pcard').length;
    const railItem = [...root.querySelectorAll<HTMLElement>('.rail-item[data-g]')].find((el) => el.dataset.g !== '全部');
    calls = [];
    clickEl(railItem);
    const n2 = root.querySelectorAll('.grid .pcard').length;
    expect(n2, '筛选后卡变少').toBeLessThan(n1);
    expect(root.querySelectorAll('.grid .cn-exit').length, '消失的卡各留一枚幽灵').toBe(n1 - n2);
    await flush();
    expect(root.querySelectorAll('.grid .cn-exit').length, '幽灵收尾自清').toBe(0);
  });

  it('表单滑杆：星预览逐颗点亮（issue 403）', async () => {
    installAnimate();
    const { app } = seedVault();
    createOverlay(app);
    const root = document.querySelector('[data-cinema-root]') as HTMLElement;
    clickEl(pcardByName(root, '星际穿越'));
    clickEl((root.querySelector('.cn-modal') as HTMLElement).querySelector('.j-edit'));
    const range = root.querySelector<HTMLInputElement>('.j-range') as HTMLInputElement;
    const stars = root.querySelector('.j-stars') as HTMLElement;
    expect(range && stars, '评分滑杆与星预览都在').toBeTruthy();
    expect(stars.querySelectorAll('i.is-on').length, '初始按 9.6 亮 5 颗').toBe(5);
    expect(stars.querySelectorAll('i').length, '恒五颗').toBe(5);

    range.value = '4';
    calls = [];
    range.dispatchEvent(new Event('input', { bubbles: true }));
    expect(stars.querySelectorAll('i.is-on').length, '拖到 4 分 → 亮 2 颗').toBe(2);
    expect(stars.dataset.lit).toBe('2');
    // 星数减少不弹（往回拖是「减少」，弹一下反而吵）
    expect(calls.filter((c) => (c.el as HTMLElement).tagName === 'I').length, '减少不补微弹').toBe(0);

    range.value = '9';
    range.dispatchEvent(new Event('input', { bubbles: true }));
    expect(stars.querySelectorAll('i.is-on').length, '拖到 9 分 → 亮 4 颗（9/2 取整同 getStarString）').toBe(4);
    expect(calls.filter((c) => (c.el as HTMLElement).tagName === 'I').length, '新点亮的颗补微弹').toBeGreaterThan(0);
  });

  it('保存：卡片落位闪 + 星级点亮 + 面板折回卡片（issue 403）', async () => {
    installAnimate();
    installLayout();
    const { app } = seedVault();
    createOverlay(app);
    const root = document.querySelector('[data-cinema-root]') as HTMLElement;
    clickEl(pcardByName(root, '星际穿越'));
    clickEl((root.querySelector('.cn-modal') as HTMLElement).querySelector('.j-edit'));
    const range = root.querySelector<HTMLInputElement>('.j-range') as HTMLInputElement;
    range.value = '6';
    range.dispatchEvent(new Event('input', { bubbles: true }));
    calls = [];
    clickEl(root.querySelector('.j-save'));
    await flush();
    await flush();

    const box = calls.filter((c) => JSON.stringify(c.frames).includes('boxShadow') && JSON.stringify(c.frames).includes('224,170,75'));
    expect(box.length, '落位闪（金边脉冲）').toBeGreaterThan(0);
    const star = calls.filter((c) => (c.el as HTMLElement).tagName === 'I' && (c.el as HTMLElement).classList.contains('is-on'));
    expect(star.length, '星级逐颗点亮').toBeGreaterThan(0);
    const fold = calls.filter((c) => (c.el as HTMLElement).classList.contains('cn-ovl')
      && JSON.stringify(c.frames).includes('clipPath'));
    expect(fold.length, '面板按目标卡矩形折回').toBeGreaterThan(0);
    expect(fold[0].opts.duration, '折回走台账 base 档').toBe(280);
    expect(root.querySelector('.cn-ovl'), '折回结束层已收').toBeFalsy();
  });

  it('方向键在网格里按几何移动焦点；边界不吞键（issue 403）', () => {
    installLayout(); // 卡片按序号排成 5 列（首行 0-4、次行 5-8），几何导航才有得算
    const { app } = seedGrid();
    createOverlay(app);
    const root = document.querySelector('[data-cinema-root]') as HTMLElement;
    const cards = [...root.querySelectorAll<HTMLElement>('.grid .pcard')];
    expect(cards.length, '铺了两行').toBe(9);
    const press = (el: HTMLElement, key: string): KeyboardEvent => {
      const e = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
      el.dispatchEvent(e);
      return e;
    };
    cards[0].focus();
    expect(document.activeElement).toBe(cards[0]);
    expect(press(cards[0], 'ArrowRight').defaultPrevented, '有线可走就吞键').toBe(true);
    expect(document.activeElement, '右 → 同行右边那张').toBe(cards[1]);
    press(cards[1], 'ArrowDown');
    expect(document.activeElement, '下 → 下一行同列').toBe(cards[6]);
    press(cards[6], 'ArrowLeft');
    expect(document.activeElement, '左 → 同行左边那张').toBe(cards[5]);
    // 首张往左没有卡 → 不吞键、焦点不动（落回浏览器默认行为，别把方向键吃掉）
    cards[0].focus();
    expect(press(cards[0], 'ArrowLeft').defaultPrevented, '边界不吞键').toBe(false);
    expect(document.activeElement, '边界焦点不动').toBe(cards[0]);
  });
});

/**
 * 影院覆盖层与跟手（issue 409）：层框几何、海报跟手倾斜、样式契约、上屏片名。
 * 覆盖层形态（ADR-0175）的断言分三处落：结构 / 关闭语义在「风格化面板」，撑开节奏在「动效整合」，
 * 这里放需要几何替身与文本读取的两件（层框跟随、跟手倾斜），外加两条样式契约。
 */
describe('影院覆盖层与跟手（issue 409）', () => {
  beforeEach(() => {
    resetObsidianMocks();
    resetCinemaState();
    clearDomainEvents();
    M.folderPath = '我的/影视';
    document.body.innerHTML = '';
    setSettingsProvider(() => ({ cinemaFolderPath: '我的/影视' }) as any);
  });
  afterEach(() => {
    Platform.isMobile = false;
    unloadCinema();
    document.body.innerHTML = '';
    delete (window as any).matchMedia;
  });

  const rect = (l: number, t: number, w: number, h: number): DOMRect => ({
    left: l, top: t, width: w, height: h, right: l + w, bottom: t + h, x: l, y: t,
    toJSON: () => ({}),
  }) as DOMRect;

  it('层框跟着面板走：矩形写内联、基字号随框派生、面板尺寸变了再跟一次', () => {
    const { app } = seedVault();
    createOverlay(app);
    const root = document.querySelector('[data-cinema-root]') as HTMLElement;
    const real = Element.prototype.getBoundingClientRect;
    let panelRect = rect(40, 30, 900, 620);
    (Element.prototype as any).getBoundingClientRect = function (this: HTMLElement) {
      return this === root ? panelRect : rect(0, 0, 0, 0);
    };
    try {
      clickEl(root.querySelector('[data-film-open]'));
      const box = document.querySelector('.bz-yb-box') as HTMLElement;
      expect(box.style.left).toBe('40px');
      expect(box.style.top).toBe('30px');
      expect(box.style.width).toBe('900px');
      expect(box.style.height).toBe('620px');
      // 基字号 = clamp(12, 12 × min(w/900, h/620), 19)：900×620 面板上就取基准 12px
      expect(box.style.fontSize, '面板固定尺寸，基字号不跟窗口跑').toBe('12px');
      // 面板挪了 / 改尺寸（窗口缩放、移动端旋屏）→ 层框跟一次
      panelRect = rect(0, 0, 1200, 800);
      window.dispatchEvent(new Event('resize'));
      expect(box.style.left).toBe('0px');
      expect(box.style.width).toBe('1200px');
      expect(box.style.fontSize, '框更大 → 基字号按比例涨').toBe('15.48px');
    } finally {
      (Element.prototype as any).getBoundingClientRect = real;
      closeYearbookOverlay();
    }
  });

  it('海报跟手倾斜：写 --tlt-* 变量 + is-tilt；离开归零（issue 409）', () => {
    stubHover(true);
    const { app } = seedVault();
    createOverlay(app);
    const root = document.querySelector('[data-cinema-root]') as HTMLElement;
    const card = pcardByName(root, '星际穿越');
    const pw = card.querySelector('.pw') as HTMLElement;
    const real = Element.prototype.getBoundingClientRect;
    (Element.prototype as any).getBoundingClientRect = function (this: HTMLElement) {
      return this === pw ? rect(100, 200, 200, 300) : rect(0, 0, 0, 0);
    };
    try {
      // 指针落在海报右上角：绕 Y 正转（右侧远）、绕 X 正转（上侧远）
      pw.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientX: 300, clientY: 200 }));
      expect(card.classList.contains('is-tilt'), '进海报即接倾斜').toBe(true);
      const rx = parseFloat(card.style.getPropertyValue('--tlt-x'));
      const ry = parseFloat(card.style.getPropertyValue('--tlt-y'));
      expect(ry, '靠右 → 绕 Y 正转').toBeGreaterThan(0);
      expect(rx, '靠上 → 绕 X 正转').toBeGreaterThan(0);
      expect(Math.abs(ry), '幅度留小（跟手不是晃卡）').toBeLessThanOrEqual(5.5);
      // 写的是变量不是 transform：抬升与按下回弹那条 transform（issue 401）不能被顶掉
      expect(card.style.transform, '不直接写 transform').toBe('');
      // 移到面板别处（不在海报上）→ 归零并摘类
      root.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientX: 5, clientY: 5 }));
      expect(card.classList.contains('is-tilt')).toBe(false);
      expect(card.style.getPropertyValue('--tlt-y')).toBe('0deg');
    } finally {
      (Element.prototype as any).getBoundingClientRect = real;
    }
  });

  it('样式契约：层框纸面、vmin 基字号退役、列表 10px 内上边距（issue 409）', () => {
    const css = readFileSync(join(process.cwd(), 'src/cinema/styles.css'), 'utf8');
    expect(css, '层框 = 面板矩形（纸面落在这儿）').toMatch(/\.bz-yb-box\{position:absolute; overflow:hidden; background:var\(--yb-paper\)/);
    expect(css, '层根不再铺纸面（框外要透出面板底色当遮罩）').not.toMatch(/\.bz-yb\{[^}]*background:var\(--yb-paper\)/);
    expect(css, '基字号不再跟窗口跑').not.toMatch(/\.bz-yb\{[^}]*vmin/);
    expect(css, '主界面列表 10px 内上边距').toMatch(/\.bz-cinema--midnight \.d-scroll\{[^}]*padding:10px 20px 20px/);
    expect(css, '倾斜量走变量，抬升/回弹不被顶掉').toMatch(/\.pcard\{--tlt-x:0deg/);
  });

  it('换面指针门控两态成对：背面基础态 none / is-flipped 必须给 auto（复审 P0 教训）', () => {
    const css = readFileSync(join(process.cwd(), 'src/cinema/styles.css'), 'utf8');
    expect(css, '基础态收针').toMatch(/\.form-face--back\{[^}]*pointer-events:none/);
    expect(css, 'is-flipped 放行').toMatch(/\.form-flip\.is-flipped \.form-face--back\{[^}]*pointer-events:auto/);
  });

  it('上屏片名 = 观影分析（四字）；落款副题同步（2026-09-21 拍板）', () => {
    expect(YB_TITLE).toBe('观影分析');
    const { app } = seedVault();
    createOverlay(app);
    const root = document.querySelector('[data-cinema-root]') as HTMLElement;
    clickEl(root.querySelector('[data-film-open]'));
    const scns = document.querySelectorAll('.bz-yb-scn');
    expect(scns.length).toBe(25);
    expect(scns[24].getAttribute('data-foot'), '落款副题跟着改名').toContain('观影分析');
    closeYearbookOverlay();
  });
});


describe('一键导入豆瓣片单', () => {
  function seedOne(): { app: ReturnType<typeof mockAppWithVault>; vault: MockVault } {
    const vault = new MockVault();
    vault.files.set('我的/影视/《奥德赛》.md', md('---\ntags: [电影]\n评分: 8\n观影日期: 2026-09-01\n---'));
    const app = makeApp(vault);
    ensureCinema(app);
    rebuildItems(app);
    return { app, vault };
  }

  it('列表头「导入片单」→ 弹层输入态；非豆瓣链接提示且不切结果区', () => {
    const { app } = seedOne();
    createOverlay(app);
    const root = document.querySelector('[data-cinema-root]') as HTMLElement;
    clickEl(root.querySelector('.j-import'));
    const modal = document.querySelector('.cn-modal--dimp') as HTMLElement;
    expect(modal).toBeTruthy();
    expect(modal.querySelector('.j-dimp-url')).toBeTruthy();
    (modal.querySelector('.j-dimp-url') as HTMLInputElement).value = 'https://example.com/x';
    clickEl(modal.querySelector('.j-dimp-fetch'));
    expect(hasNotice(/豆瓣片单链接/)).toBe(true);
    expect((modal.querySelector('[data-dimp-result]') as HTMLElement).hidden).toBe(true);
    closeOverlay();
  });

  it('抓取结果两段式：在库标记 + 静默批量建档（统一刷新一次）', async () => {
    const seeded = seedOne();
    const { app } = seeded;
    const vault = seeded.vault;
    configureDoubanListFetch(() => Promise.resolve({
      entries: [
        { sid: '4151650', name: '银翼杀手 2049' },
        { sid: '1292001', name: '一一' },
        { sid: '1', name: '奥德赛' },
      ],
      firstPageEmpty: false,
      listTitle: '测试豆列',
    }));
    createOverlay(app);
    const root = document.querySelector('[data-cinema-root]') as HTMLElement;
    clickEl(root.querySelector('.j-import'));
    const modal = document.querySelector('.cn-modal--dimp') as HTMLElement;
    (modal.querySelector('.j-dimp-url') as HTMLInputElement).value = 'https://movie.douban.com/people/x/wish';
    clickEl(modal.querySelector('.j-dimp-fetch'));
    await vi.waitFor(() => expect((modal.querySelector('[data-dimp-result]') as HTMLElement).hidden).toBe(false));
    // 流式抓取：结果区立即出现（「抓取中…」），等完成态 stat 才算抓完
    expect(modal.querySelector('.j-dimp-stat')?.textContent).toContain('抓取中');
    // 在库不过滤（2026-09-30 拍板）：全量进确认清单，在库仅标记、导入时由重名保护保持现状
    await vi.waitFor(() => expect(modal.querySelector('.j-dimp-stat')?.textContent).toContain('抓到 3 部（其中 1 部已在库）'));
    expect(modal.querySelectorAll('.dimp-row')).toHaveLength(3);
    expect(modal.querySelectorAll('.dimp-row.is-inlib')).toHaveLength(1);
    // 片单名从豆列 title 提取并回填输入（用户可改，留空不归入）
    expect((modal.querySelector('.j-dimp-listname') as HTMLInputElement).value).toBe('测试豆列');
    // run 段（点击 → 静默批量建档 → 汇总 toast）的建档语义由 recommend.test 的
    // quickAddWant 单测覆盖（silent 路径同函数同分支）；此处断 UI 管线终点：全量导入钮就绪。
    const runBtn = modal.querySelector('.j-dimp-run') as HTMLButtonElement;
    expect(runBtn.textContent).toContain('导入 3 部');
    expect(runBtn.disabled).toBe(false);
    closeOverlay();
  });

  it('全部已在库：清单照常列出（不过滤不隐藏），导入钮仍就绪', async () => {
    const { app } = seedOne();
    configureDoubanListFetch(() => Promise.resolve({
      entries: [{ sid: '1', name: '奥德赛' }],
      firstPageEmpty: false,
      listTitle: '测试豆列',
    }));
    createOverlay(app);
    const root = document.querySelector('[data-cinema-root]') as HTMLElement;
    clickEl(root.querySelector('.j-import'));
    const modal = document.querySelector('.cn-modal--dimp') as HTMLElement;
    (modal.querySelector('.j-dimp-url') as HTMLInputElement).value = 'https://movie.douban.com/people/x/wish';
    clickEl(modal.querySelector('.j-dimp-fetch'));
    await vi.waitFor(() => expect((modal.querySelector('[data-dimp-result]') as HTMLElement).hidden).toBe(false));
    await vi.waitFor(() => expect(modal.querySelector('.j-dimp-stat')?.textContent).toContain('抓到 1 部（其中 1 部已在库）'));
    expect(modal.querySelectorAll('.dimp-row.is-inlib')).toHaveLength(1);
    expect((modal.querySelector('.j-dimp-run') as HTMLButtonElement).disabled).toBe(false);
    closeOverlay();
  });
});
describe('面板拖拽缩放 + 尺寸记忆（ADR-0084/0094）', () => {
  beforeEach(() => {
    resetObsidianMocks();
    resetCinemaState();
    clearDomainEvents();
    M.folderPath = '我的/影视';
    document.body.innerHTML = '';
  });
  afterEach(() => {
    // 先走 closeOverlay 单口摘缩放句柄（面板开关重建型，句柄在模块级——unloadCinema
    // 直 remove 不经 closeOverlay，同模块上下文内残留会挡住下一用例的幂等重挂）
    closeOverlay();
    Platform.isMobile = false;
    unloadCinema();
    document.body.innerHTML = '';
    setSettingsProvider(() => ({ cinemaFolderPath: '我的/影视' }) as any);
    delete (window as any).matchMedia; // 悬浮能力 stub 清理（同上方 describe 口径）
  });

  it('有记忆值时打开即套用内联宽高（挂载 load 恢复口径，同 clipbook）', () => {
    setSettingsProvider(() => ({ cinemaPanelWidth: 900, cinemaPanelHeight: 600 }) as any);
    const { app } = seedVault();
    createOverlay(app);
    const root = document.querySelector('[data-cinema-root]') as HTMLElement;
    expect(root.style.width).toBe('900px');
    expect(root.style.height).toBe('600px');
  });

  it('0 = 未拖过 → 不写内联尺寸（走 CSS 默认，persist 语义）', () => {
    setSettingsProvider(() => ({ cinemaFolderPath: '我的/影视' }) as any);
    const { app } = seedVault();
    createOverlay(app);
    const root = document.querySelector('[data-cinema-root]') as HTMLElement;
    expect(root.style.width).toBe('');
    expect(root.style.height).toBe('');
  });

  it('移动壳真全屏不挂缩放（isMobileEnv 守卫）：记忆值不落内联', () => {
    setSettingsProvider(() => ({ cinemaPanelWidth: 900, cinemaPanelHeight: 600 }) as any);
    const { app } = seedMobile();
    createOverlay(app);
    const root = document.querySelector('[data-cinema-root]') as HTMLElement;
    expect(root.classList.contains('mob')).toBe(true);
    expect(root.style.width).toBe('');
    expect(root.style.height).toBe('');
  });
});

/** 重温 +1（2026-09-30：时刻粒度 + 重映厅自动移出） */
describe('重温 +1：时刻粒度 + 重映厅自动移出', () => {
  beforeEach(() => { resetObsidianMocks(); resetCinemaState(); document.body.innerHTML = ''; });
  afterEach(() => { closeOverlay(); });

  /** 备好一部挂在重映厅的已看片（星际穿越 fixture：评分 9.6 已看、无「重看」键） */
  async function seedOnShelf() {
    const { app, vault } = seedVault();
    const file = vault.getAbstractFileByPath('我的/影视/《星际穿越》.md');
    await app.fileManager.processFrontMatter(file, (fm: Record<string, unknown>) => { fm['片单'] = ['重映厅']; });
    rebuildItems(app);
    createOverlay(app);
    const root = document.querySelector('[data-cinema-root]') as HTMLElement;
    return { app, vault, item: M.items.find((i) => i.name === '星际穿越')!, root };
  }

  it('「重看」记时刻+当刷评分，观影日期刷成此刻（置顶），重映厅自动移出（唯一片单 → 删键）', async () => {
    const { vault, item, root } = await seedOnShelf();
    expect(item.lists).toEqual(['重映厅']); // 前置就位
    clickEl(pcardByName(root, '星际穿越'));
    clickEl((root.querySelector('.cn-modal') as HTMLElement).querySelector('.j-rewatch'));
    // 二次打分框（ADR-0240）：确认才落盘；预填首评分 9.6
    const ok = root.querySelector('.j-rr-ok');
    expect(ok).toBeTruthy();
    expect((root.querySelector('.j-rr-val') as HTMLElement).textContent).toBe('9.6');
    clickEl(ok);
    await vi.waitFor(() => expect(hasNotice(/记下第 2 刷/)).toBe(true)); // rewatchCount 口径 = 首看 + 重温数
    const fm = vault.files.get('我的/影视/《星际穿越》.md') as string;
    expect(fm).not.toContain('片单');
    // 块式 YAML：一刷一条，时刻 + 当刷评分（真机 js-yaml 同形）
    expect(fm).toMatch(/重看:\n {2}- at: "\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}"\n {4}rating: 9\.6/);
    // 观影日期（排序戳）同步刷新 —— 重温即最近一次活动，按日期排序时顶到最前
    expect(fm).toMatch(/观影日期: "\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}"/);
    expect(item.lists).toEqual([]);
    expect(item.rewatches).toHaveLength(1);
    expect(item.rewatches[0].rating).toBe(9.6);
    // 已看日期（真看过日）不动 —— 年书按它归档，跟着刷会把一部片算进两年
    expect(item.watchedDate).toBeNull();
  });

  it('不打分即取消：ESC / 取消钮 / 点遮罩 三条出路都不落盘（+1 完全不生效）', async () => {
    const { app, vault, item, root } = await seedOnShelf();
    const spy = vi.spyOn(app.fileManager, 'processFrontMatter');
    clickEl(pcardByName(root, '星际穿越'));
    clickEl((root.querySelector('.cn-modal') as HTMLElement).querySelector('.j-rewatch'));
    clickEl(root.querySelector('.j-rr-cancel'));
    await new Promise((r) => setTimeout(r, 0));
    expect(spy).not.toHaveBeenCalled(); // 一个字都没写
    expect(item.rewatches).toHaveLength(0);
    expect(item.lists).toEqual(['重映厅']); // 重映厅也没动
    expect(hasNotice(/记下第/)).toBe(false);
    expect(vault.files.get('我的/影视/《星际穿越》.md')).not.toContain('重看');
  });

  it('落盘失败 → 刷次 / 观影日期 / 片单一起回滚（面板与磁盘一致）', async () => {
    const { app, item, root } = await seedOnShelf();
    const spy = vi.spyOn(app.fileManager, 'processFrontMatter').mockRejectedValue(new Error('磁盘占用'));
    const before = item.watchDate;
    clickEl(pcardByName(root, '星际穿越'));
    clickEl((root.querySelector('.cn-modal') as HTMLElement).querySelector('.j-rewatch'));
    clickEl(root.querySelector('.j-rr-ok'));
    await vi.waitFor(() => expect(spy).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 0));
    expect(item.rewatches).toHaveLength(0);
    expect(item.lists).toEqual(['重映厅']);
    expect(item.watchDate).toBe(before); // 排序戳也回滚，不留半截状态
  });
});

/**
 * 片单归属动作与计数（issue 535）
 * ① 条目抽屉补「移出<片单名>」直出行（标签带真实片单名，不用点进弹层）；
 * ② 合并卡补**片级**动作：归入片单…（一次归入全部季 + 特别篇）/ 重映厅行（沿用单条目「已看」门控，
 *    但已在架一律给出口）/ 移出<片单名>（任一成员命中即出，动作作用于全部成员）；
 * ③ 选中片单后，侧栏类型组与状态组计数以该片单为准；「全部」与片单组各行不受影响。
 */
describe('片单动作与计数（issue 535）', () => {
  beforeEach(() => { resetObsidianMocks(); resetCinemaState(); document.body.innerHTML = ''; });
  afterEach(() => { closeOverlay(); });

  const menuLabelsOf = (menu: HTMLElement): (string | null)[] =>
    [...menu.querySelectorAll('.bz-item-menu-label')].map((x) => x.textContent);
  const menuButton = (menu: HTMLElement, label: string): HTMLElement =>
    [...menu.querySelectorAll<HTMLElement>('.bz-item-menu-item')].find((b) => b.textContent?.includes(label)) as HTMLElement;
  /** 在卡片上开桌面跟手菜单（右键分流走 hoverCapable，jsdom 无真 hover 能力 → 用例显式开） */
  const openMenu = (root: HTMLElement, name: string): HTMLElement => {
    stubHover(true);
    pcardByName(root, name).dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 30, clientY: 30 }));
    return document.querySelector('.bz-item-menu') as HTMLElement;
  };
  /** 侧栏某组某个按钮上的计数（容器 = .j-groups / .j-status / .j-lists） */
  const railN = (root: HTMLElement, group: string, attr: string): string =>
    (root.querySelector(`${group} [${attr}] .n`) as HTMLElement).textContent ?? '';
  const listsOf = (name: string): string[] => M.items.find((i) => i.name === name)!.lists;

  /** 老友记三季（全已看 → 聚合态已看，重映厅行出得来）+ 一部独立电影。
   *  extra 按季追加 frontmatter 行（要在进面板之前就有片单归属时用） */
  function seedSeries(extra: Record<string, string> = {}): { vault: MockVault; app: ReturnType<typeof mockAppWithVault> } {
    const vault = new MockVault();
    const put = (file: string, body: string): void => { vault.files.set(`我的/影视/${file}`, md(body)); };
    put('《老友记 第一季》.md', `---\ntags: [美剧]\n评分: 9.0\n观影日期: 2026-01-18\n${extra.s1 ?? ''}---`);
    put('《老友记 第二季》.md', `---\ntags: [美剧]\n评分: 9.2\n观影日期: 2026-02-18\n${extra.s2 ?? ''}---`);
    put('《老友记 第三季》.md', `---\ntags: [美剧]\n评分: 9.4\n观影日期: 2026-03-18\n${extra.s3 ?? ''}---`);
    put('《奥本海默》.md', '---\ntags: [电影]\n评分: 9\n观影日期: 2026-09-01\n---');
    const app = makeApp(vault);
    ensureCinema(app);
    rebuildItems(app);
    return { vault, app };
  }

  it('条目在片单里 → 抽屉多出「移出<片单名>」；重映厅不重复出（它已有专用 toggle 行）', () => {
    const { app, vault } = seedVault();
    vault.files.set('我的/影视/《星际穿越》.md', md(`---
tags: [电影]
评分: 9.6
观影日期: 2026-08-01
片单:
- 诺兰补完计划
- 重映厅
---`));
    rebuildItems(app);
    createOverlay(app);
    const root = document.querySelector('[data-cinema-root]') as HTMLElement;
    const labels = menuLabelsOf(openMenu(root, '星际穿越'));
    // 顺序：… 重温 +1 / 移出重映厅（专用 toggle 行）/ 归入片单… / 移出诺兰补完计划（直出行）…
    expect(labels).toEqual([
      '打开详情', '重温 +1', '移出重映厅', '归入片单…', '移出诺兰补完计划', '归入合集…',
      '找同类', '打开笔记', '在豆瓣打开', '编辑', '删除',
    ]);
    // 重映厅只出现一次：listExitActs 把它排除了（专用行已经是一条完整入口）
    expect(labels.filter((l) => l === '移出重映厅')).toHaveLength(1);
  });

  it('点「移出<片单名>」→ 该片单从 frontmatter 摘掉（唯一片单 → 删键）', async () => {
    const { app, vault } = seedVault();
    vault.files.set('我的/影视/《星际穿越》.md', md(`---
tags: [电影]
评分: 9.6
观影日期: 2026-08-01
片单:
- 诺兰补完计划
---`));
    rebuildItems(app);
    createOverlay(app);
    const root = document.querySelector('[data-cinema-root]') as HTMLElement;
    clickEl(menuButton(openMenu(root, '星际穿越'), '移出诺兰补完计划'));
    await vi.waitFor(() => expect(hasNotice(/已把「星际穿越」移出「诺兰补完计划」/)).toBe(true));
    expect(vault.files.get('我的/影视/《星际穿越》.md')).not.toContain('片单');
    expect(listsOf('星际穿越')).toEqual([]);
  });

  it('无片单归属的条目：不出任何「移出…」行（不占位、不空转）', () => {
    const { app } = seedVault();
    createOverlay(app);
    const root = document.querySelector('[data-cinema-root]') as HTMLElement;
    expect(menuLabelsOf(openMenu(root, '星际穿越')).some((l) => l?.startsWith('移出'))).toBe(false);
  });

  it('点「打开笔记」→ 跳笔记（openLinkText 去 .md 后缀）并收起影院面板', async () => {
    const { app } = seedVault();
    const open = vi.fn(async () => {});
    (app.workspace as any).openLinkText = open;
    createOverlay(app);
    const root = document.querySelector('[data-cinema-root]') as HTMLElement;
    clickEl(menuButton(openMenu(root, '星际穿越'), '打开笔记'));
    await vi.waitFor(() =>
      expect(open).toHaveBeenCalledWith('我的/影视/《星际穿越》', '', false, { active: true }));
    // 面板是浮在 workspace 之上的 body 层：跳转成功后必须收掉，否则压着刚打开的笔记
    await vi.waitFor(() => expect(document.querySelector('[data-cinema-root]')).toBeNull());
    expect(document.querySelector('.bz-item-menu')).toBeNull();
  });

  it('合并卡（已看）：出「放入重映厅」与「归入片单…」；点放入 → 全部季一起入架', async () => {
    setSettingsProvider(() => ({ cinemaFolderPath: '我的/影视', cinemaMergeSeasons: true } as any));
    const { app } = seedSeries();
    createOverlay(app);
    const root = document.querySelector('[data-cinema-root]') as HTMLElement;
    const menu = openMenu(root, '老友记');
    expect(menuLabelsOf(menu)).toEqual(['查看全部', '放入重映厅', '归入片单…']);
    clickEl(menuButton(menu, '放入重映厅'));
    await vi.waitFor(() => expect(hasNotice(/已把「老友记」全部 3 部归入「重映厅」/)).toBe(true));
    expect(listsOf('老友记 第一季')).toContain('重映厅');
    expect(listsOf('老友记 第二季')).toContain('重映厅');
    expect(listsOf('老友记 第三季')).toContain('重映厅');
  });

  it('合并卡：任一季在片单里就出「移出<片单名>」，点了全部季一起移出', async () => {
    setSettingsProvider(() => ({ cinemaFolderPath: '我的/影视', cinemaMergeSeasons: true } as any));
    const { app } = seedSeries({ s1: '片单:\n- 诺兰补完计划\n', s3: '片单:\n- 诺兰补完计划\n' });
    createOverlay(app);
    const root = document.querySelector('[data-cinema-root]') as HTMLElement;
    const menu = openMenu(root, '老友记');
    // 第二季并不在这个片单里，但「任一成员命中」即出出口（卡片能在片单视图里被看见靠的就是这条）
    expect(menuLabelsOf(menu)).toEqual(['查看全部', '放入重映厅', '归入片单…', '移出诺兰补完计划']);
    clickEl(menuButton(menu, '移出诺兰补完计划'));
    await vi.waitFor(() => expect(hasNotice(/已把「老友记」全部 3 部移出「诺兰补完计划」/)).toBe(true));
    expect(listsOf('老友记 第一季')).toEqual([]);
    expect(listsOf('老友记 第二季')).toEqual([]); // 顺带清掉半吊子（动作作用于全部成员）
    expect(listsOf('老友记 第三季')).toEqual([]);
  });

  it('合并卡未看、成员也不在架 → 无重映厅行（沿用单条目已看门控）', () => {
    setSettingsProvider(() => ({ cinemaFolderPath: '我的/影视', cinemaMergeSeasons: true } as any));
    const vault = new MockVault();
    vault.files.set('我的/影视/《老友记 第一季》.md', md('---\ntags: [美剧]\n状态: 在看\n观影日期: 2026-01-18\n---'));
    vault.files.set('我的/影视/《老友记 第二季》.md', md('---\ntags: [美剧]\n状态: 在看\n观影日期: 2026-02-18\n---'));
    const app = makeApp(vault);
    ensureCinema(app);
    rebuildItems(app);
    createOverlay(app);
    const root = document.querySelector('[data-cinema-root]') as HTMLElement;
    expect(menuLabelsOf(openMenu(root, '老友记'))).toEqual(['查看全部', '归入片单…']);
  });

  it('合并卡未看但成员已在重映厅 → 仍出「移出重映厅」（门控挡入口，不困住已归入的成员）', () => {
    setSettingsProvider(() => ({ cinemaFolderPath: '我的/影视', cinemaMergeSeasons: true } as any));
    const { app } = (() => {
      const vault = new MockVault();
      vault.files.set('我的/影视/《老友记 第一季》.md', md('---\ntags: [美剧]\n状态: 在看\n观影日期: 2026-01-18\n片单:\n- 重映厅\n---'));
      vault.files.set('我的/影视/《老友记 第二季》.md', md('---\ntags: [美剧]\n状态: 在看\n观影日期: 2026-02-18\n---'));
      const app = makeApp(vault);
      ensureCinema(app);
      rebuildItems(app);
      return { app };
    })();
    createOverlay(app);
    const root = document.querySelector('[data-cinema-root]') as HTMLElement;
    expect(menuLabelsOf(openMenu(root, '老友记'))).toEqual(['查看全部', '移出重映厅', '归入片单…']);
  });

  it('归入片单弹层（合并卡）：勾选态 = 任一季命中；点一下把全部季一起归入', async () => {
    setSettingsProvider(() => ({ cinemaFolderPath: '我的/影视', cinemaMergeSeasons: true } as any));
    const { app } = seedSeries({ s1: '片单:\n- 诺兰补完计划\n' });
    createOverlay(app);
    const root = document.querySelector('[data-cinema-root]') as HTMLElement;
    clickEl(menuButton(openMenu(root, '老友记'), '归入片单…'));
    const pick = root.querySelector('.cn-modal--listpick') as HTMLElement;
    expect(pick).toBeTruthy();
    // 头部指卡片本身（剧名），不是某一季
    expect(pick.querySelector('.lp-name')?.textContent).toBe('老友记');
    const row = pick.querySelector('[data-lp="诺兰补完计划"]') as HTMLElement;
    expect(row.classList.contains('is-on'), '只有第一季在，但勾选态按「任一成员命中」').toBe(true);
    // 勾着的行点一下 = 整组移出（半吊子状态一并清掉）
    clickEl(row);
    await vi.waitFor(() => expect(listsOf('老友记 第一季')).toEqual([]));
    expect(listsOf('老友记 第二季')).toEqual([]);
    expect(listsOf('老友记 第三季')).toEqual([]);
    expect(row.classList.contains('is-on'), '就地翻转勾选态').toBe(false);
    // 再点一下 = 整组归入（全部季都进，不再有半吊子）
    clickEl(row);
    await vi.waitFor(() => expect(listsOf('老友记 第二季')).toContain('诺兰补完计划'));
    expect(listsOf('老友记 第一季')).toContain('诺兰补完计划');
    expect(listsOf('老友记 第三季')).toContain('诺兰补完计划');
    expect(listsOf('奥本海默'), '不误伤别的条目').toEqual([]);
  });

  it('选中片单 → 类型组与状态组计数以该片单为准；「全部」与片单行不受影响；点「全部」回主视图', () => {
    const vault = new MockVault();
    const put = (file: string, tags: string, rating: string, lists = ''): void => {
      vault.files.set(`我的/影视/${file}`, md(`---\ntags: [${tags}]\n评分: ${rating}\n观影日期: 2026-08-01\n${lists}---`));
    };
    const inList = '片单:\n- 诺兰补完计划\n';
    put('《星际穿越》.md', '电影', '9.6', inList);
    put('《盗梦空间》.md', '电影', '9.2', inList);
    put('《绝命毒师》.md', '美剧', '9.4');
    vault.files.set('我的/影视/《想看片》.md', md(`---\ntags: [电影]\n状态: 想看\n观影日期: 2026-08-01\n---`));
    const app = makeApp(vault);
    ensureCinema(app);
    rebuildItems(app);
    createOverlay(app);
    const root = document.querySelector('[data-cinema-root]') as HTMLElement;

    // 主视图：全部 4 / 电影 3 / 剧集 1；想看 1、已看 3；片单「诺兰补完计划」2
    expect(railN(root, '.j-groups', 'data-g="全部"')).toBe('4');
    expect(railN(root, '.j-groups', 'data-g="电影"')).toBe('3');
    expect(railN(root, '.j-groups', 'data-g="剧集"')).toBe('1');
    expect(railN(root, '.j-status', 'data-s="想看"')).toBe('1');
    expect(railN(root, '.j-status', 'data-s="已看"')).toBe('3');
    expect(railN(root, '.j-lists', 'data-l="诺兰补完计划"')).toBe('2');

    // 选中片单 → 类型组 / 状态组基数收窄到该片单（2 张卡：两部诺兰电影，都已看）
    clickEl(root.querySelector('.j-lists [data-l="诺兰补完计划"]'));
    expect(railN(root, '.j-groups', 'data-g="电影"')).toBe('2');
    expect(railN(root, '.j-groups', 'data-g="剧集"')).toBe('0');
    expect(railN(root, '.j-status', 'data-s="已看"')).toBe('2');
    expect(railN(root, '.j-status', 'data-s="想看"')).toBe('0');
    // 「全部」保持库内总数（它是回主视图的出口）；片单组各行保持各自成员数（清单级计数）
    expect(railN(root, '.j-groups', 'data-g="全部"')).toBe('4');
    expect(railN(root, '.j-lists', 'data-l="诺兰补完计划"')).toBe('2');

    // 点「全部」→ 回主视图计数
    clickEl(root.querySelector('.j-groups [data-g="全部"]'));
    expect(railN(root, '.j-groups', 'data-g="电影"')).toBe('3');
    expect(railN(root, '.j-status', 'data-s="想看"')).toBe('1');
  });
});

/**
 * 已看日期（issue 536，2026-10-01 用户报「影视还是在看，时间线已经有已看了」）
 *
 * 根因：frontmatter「观影日期」兼着**排序时间戳**（建档/导入/标记在看都会刷），渲染层却拿它当
 * 「哪天看的」——一条刚导入的在看条目于是凭空多出一行「已看」。修法 = 拆分：观影日期继续当排序戳，
 * 真看过的日子记在独立的「已看日期」键上（只增不删，同另两个状态日期）。这一段钉三条链路：
 * 写盘不误落 / 解析只认显式键（回落观影日期已随兼容层移除）/ 手动建档带上。
 */
describe('已看日期（issue 536）', () => {
  beforeEach(() => { resetObsidianMocks(); resetCinemaState(); document.body.innerHTML = ''; });
  afterEach(() => { closeOverlay(); });

  const fmOf = (vault: MockVault, name: string): string => vault.files.get(`我的/影视/《${name}》.md`) ?? '';

  it('标记在看 → 只写观影日期与在看日期，绝不落已看日期（幽灵已看行的源头）', async () => {
    const { app, vault } = seedVault();
    createOverlay(app);
    const root = document.querySelector('[data-cinema-root]') as HTMLElement;
    clickEl(pcardByName(root, '想看片'));
    clickEl((root.querySelector('.cn-modal') as HTMLElement).querySelector('.j-edit'));
    const form = root.querySelector('.cn-modal') as HTMLElement;
    clickEl(form.querySelector('[data-f-st="在看"]'));
    clickEl(form.querySelector('.j-save'));
    await vi.waitFor(() => expect(hasNotice(/已保存「/)).toBe(true));
    const fm = fmOf(vault, '想看片');
    expect(fm).toContain('状态: 在看');
    expect(fm).toMatch(/在看日期: "\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}"/); // 状态日期写到秒：首页时间线按分钟落位
    expect(fm).not.toContain('已看日期');
    expect(M.items.find((i) => i.name === '想看片')!.watchedDate).toBeNull();
  });

  it('编辑切「已看」→ 盖上已看日期；退回想看后该键保留（只增不删的操作痕迹）', async () => {
    const { app, vault } = seedVault();
    createOverlay(app);
    const root = document.querySelector('[data-cinema-root]') as HTMLElement;
    clickEl(pcardByName(root, '瑞克和莫蒂')); // 在看态：无已看日期
    clickEl((root.querySelector('.cn-modal') as HTMLElement).querySelector('.j-edit'));
    let form = root.querySelector('.cn-modal') as HTMLElement;
    clickEl(form.querySelector('[data-f-st="已看"]'));
    clickEl((root.querySelector('.cn-modal') as HTMLElement).querySelector('.j-save'));
    // 等结果而不是等 toast：同一段里前面用例的「已保存」通知可能还挂在容器上
    await vi.waitFor(() => expect(fmOf(vault, '瑞克和莫蒂')).toMatch(/已看日期: "\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}"/));
    const stamped = M.items.find((i) => i.name === '瑞克和莫蒂')!.watchedDate;

    // 再退回想看：状态与在看日期变，已看日期留着（那是真看过的凭据，不是排序戳）
    // 等弹窗真收干净再开——保存后还有收层/重画若干微任务，抢在前面会 querySelector 到旧弹窗
    await vi.waitFor(() => expect(root.querySelectorAll('.cn-modal').length).toBe(0));
    clickEl(pcardByName(root, '瑞克和莫蒂'));
    clickEl((root.querySelector('.cn-modal') as HTMLElement).querySelector('.j-edit'));
    form = root.querySelector('.cn-modal') as HTMLElement;
    clickEl(form.querySelector('[data-f-st="想看"]'));
    clickEl((root.querySelector('.cn-modal') as HTMLElement).querySelector('.j-save'));
    await vi.waitFor(() => expect(fmOf(vault, '瑞克和莫蒂')).toContain('状态: 想看'));
    expect(fmOf(vault, '瑞克和莫蒂')).toMatch(/已看日期: "\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}"/);
    expect(M.items.find((i) => i.name === '瑞克和莫蒂')!.watchedDate).toBe(stamped);
  });

  it('解析：已看日期只认显式键（回落观影日期已随兼容层移除），非已看态即便带日期也不算看过', () => {
    const { app, vault } = seedVault();
    const byName = (n: string): string | null => M.items.find((i) => i.name === n)!.watchedDate;
    expect(byName('星际穿越')).toBeNull();         // 已看（无状态键默认）无已看日期键 → null：回落已移除
    expect(byName('瑞克和莫蒂')).toBeNull();       // 在看：观影日期只是排序戳
    expect(byName('想看片')).toBeNull();

    // 显式键优先：看过又退回想看的条目，历史照样在
    vault.files.set('我的/影视/《退回想看的老片》.md', md(`---
tags: [电影]
状态: 在看
观影日期: 2026-10-01 20:00:00
在看日期: 2026-10-01
已看日期: 2026-09-16
---`));
    rebuildItems(app);
    expect(byName('退回想看的老片')).toBe('2026-09-16');
  });

  it('手动建档为「已看」→ 模板写进已看日期（三状态各记各的到达日）', async () => {
    const { app, vault } = seedVault();
    createOverlay(app);
    const root = document.querySelector('[data-cinema-root]') as HTMLElement;
    clickEl(root.querySelector('[data-cinema-add]'));
    // 切到已看会重画表单（评价区随之出现）——名称后填，免得填好的输入框被换血清空
    clickEl((root.querySelector('.cn-modal') as HTMLElement).querySelector('[data-f-st="已看"]'));
    const form = root.querySelector('.cn-modal') as HTMLElement;
    (form.querySelector('.j-name') as HTMLInputElement).value = '手动已看片';
    clickEl(form.querySelector('.j-save'));
    await vi.waitFor(() => expect(vault.files.has('我的/影视/《手动已看片》.md')).toBe(true));
    const fm = fmOf(vault, '手动已看片');
    expect(fm).toContain('状态: 已看');
    expect(fm).toMatch(/已看日期: "\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}"/);
    expect(fm).not.toContain('在看日期');
    rebuildItems(app);
    expect(M.items.find((i) => i.name === '手动已看片')!.watchedDate).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/); // 到秒
  });
});

// 2026-12-04：影院「想看 / 在看 / 已看」三态都可自选日期 + 时刻（QQ 群反馈）。
// 只改选中状态自己的到达日；观影日期仍是排序戳，状态没变就不跟着动。
describe('状态日期与时刻（影院自选）', () => {
  beforeEach(() => { resetObsidianMocks(); resetCinemaState(); document.body.innerHTML = ''; });
  afterEach(() => { closeOverlay(); });

  const fmOf = (vault: MockVault, name: string): string => vault.files.get(`我的/影视/《${name}》.md`) ?? '';

  const openEdit = (root: HTMLElement, name: string): HTMLElement => {
    clickEl(pcardByName(root, name));
    clickEl((root.querySelector('.cn-modal') as HTMLElement).querySelector('.j-edit'));
    return root.querySelector('.cn-modal') as HTMLElement;
  };

  const setVal = (input: HTMLInputElement, value: string): void => {
    input.value = value;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  };

  const labelOf = (form: HTMLElement): string =>
    (form.querySelector('.j-st-date-label')?.textContent ?? '').replace(/\s+/g, '');

  it('三态各记各的日期与时刻，来回切换取值跟着状态走', () => {
    const { app } = seedVault();
    createOverlay(app);
    const item = M.items.find((i) => i.name === '星际穿越')!;
    item.wantDate = '2024-05-10 09:30:00';
    item.watchingDate = '2024-05-18 20:00:00';
    item.watchedDate = '2024-05-20 21:40:00';
    const root = document.querySelector('[data-cinema-root]') as HTMLElement;
    const form = openEdit(root, '星际穿越');

    expect(labelOf(form)).toBe('已看时间');
    expect((form.querySelector('.j-st-date-date') as HTMLInputElement).value).toBe('2024-05-20');
    expect((form.querySelector('.j-st-date-time') as HTMLInputElement).value).toBe('21:40');

    clickEl(form.querySelector('[data-f-st="想看"]'));
    expect(labelOf(form)).toBe('想看时间');
    expect((form.querySelector('.j-st-date-date') as HTMLInputElement).value).toBe('2024-05-10');
    expect((form.querySelector('.j-st-date-time') as HTMLInputElement).value).toBe('09:30');

    clickEl(form.querySelector('[data-f-st="在看"]'));
    expect(labelOf(form)).toBe('在看时间');
    expect((form.querySelector('.j-st-date-date') as HTMLInputElement).value).toBe('2024-05-18');
    expect((form.querySelector('.j-st-date-time') as HTMLInputElement).value).toBe('20:00');

    clickEl(form.querySelector('[data-f-st="已看"]'));
    expect(labelOf(form)).toBe('已看时间');
    expect((form.querySelector('.j-st-date-date') as HTMLInputElement).value).toBe('2024-05-20');
    expect((form.querySelector('.j-st-date-time') as HTMLInputElement).value).toBe('21:40');
  });

  it('改已看日期与时刻：写选中状态到秒，观影日期保持原值不动', async () => {
    const { app, vault } = seedVault();
    createOverlay(app);
    const item = M.items.find((i) => i.name === '星际穿越')!;
    item.watchedDate = '2024-05-20 21:40:00';
    item.watchDate = '2026-08-01';
    const root = document.querySelector('[data-cinema-root]') as HTMLElement;
    const form = openEdit(root, '星际穿越');

    setVal(form.querySelector('.j-st-date-date') as HTMLInputElement, '2024-05-21');
    setVal(form.querySelector('.j-st-date-time') as HTMLInputElement, '22:05');
    clickEl(form.querySelector('.j-save'));

    await vi.waitFor(() => expect(fmOf(vault, '星际穿越')).toContain('已看日期: "2024-05-21 22:05:00"'));
    expect(M.items.find((i) => i.name === '星际穿越')!.watchedDate).toBe('2024-05-21 22:05:00');
    expect(M.items.find((i) => i.name === '星际穿越')!.watchDate).toBe('2026-08-01');
    expect(fmOf(vault, '星际穿越')).toMatch(/观影日期: "?2026-08-01"?/);
  });

  it('老条目只有日期：时刻显示 00:00，改完写成整串', async () => {
    const { app, vault } = seedVault();
    createOverlay(app);
    const item = M.items.find((i) => i.name === '星际穿越')!;
    item.watchedDate = '2024-05-20';
    const root = document.querySelector('[data-cinema-root]') as HTMLElement;
    const form = openEdit(root, '星际穿越');

    expect((form.querySelector('.j-st-date-date') as HTMLInputElement).value).toBe('2024-05-20');
    expect((form.querySelector('.j-st-date-time') as HTMLInputElement).value).toBe('00:00');
    setVal(form.querySelector('.j-st-date-time') as HTMLInputElement, '00:01');
    clickEl(form.querySelector('.j-save'));

    await vi.waitFor(() => expect(fmOf(vault, '星际穿越')).toContain('已看日期: "2024-05-20 00:01:00"'));
  });

  it('老条目只有日期、没动日期：保存原样保留，不硬补 00:00:00', async () => {
    const { app, vault } = seedVault();
    createOverlay(app);
    const item = M.items.find((i) => i.name === '星际穿越')!;
    item.watchedDate = '2024-05-20';
    const root = document.querySelector('[data-cinema-root]') as HTMLElement;
    const form = openEdit(root, '星际穿越');

    clickEl(form.querySelector('.j-save'));
    await vi.waitFor(() => expect(fmOf(vault, '星际穿越')).toContain('已看日期: "2024-05-20"'));
    expect(fmOf(vault, '星际穿越')).not.toContain('2024-05-20 00:00:00');
  });

  it('未来日期：红字提示并禁用保存，切走状态也不能带着坏值保存', () => {
    const { app } = seedVault();
    createOverlay(app);
    const root = document.querySelector('[data-cinema-root]') as HTMLElement;
    const form = openEdit(root, '星际穿越');

    setVal(form.querySelector('.j-st-date-date') as HTMLInputElement, '2999-01-01');
    expect(form.querySelector('.j-st-date-err')?.hasAttribute('hidden')).toBe(false);
    expect(form.querySelector('.j-st-date-err')?.textContent).toContain('不能晚于今天');
    expect((form.querySelector('.j-save') as HTMLButtonElement).disabled).toBe(true);

    // 切到想看：当前态合法，保存钮恢复；但已看草稿仍是未来日期，保存必须再拦
    clickEl(form.querySelector('[data-f-st="想看"]'));
    expect((form.querySelector('.j-save') as HTMLButtonElement).disabled).toBe(false);
    clickEl(form.querySelector('.j-save'));
    expect(hasNotice(/不能晚于今天/)).toBe(true);
  });

  it('新增表单按当前状态显示日期行，选「已看」后保存按所选日期落已看日期', async () => {
    const { app, vault } = seedVault();
    createOverlay(app);
    const root = document.querySelector('[data-cinema-root]') as HTMLElement;
    clickEl(root.querySelector('[data-cinema-add]'));
    let form = root.querySelector('.cn-modal') as HTMLElement;
    // 默认想看：日期行也在，标签跟着状态走（三态都能改日期/时刻）
    expect(labelOf(form)).toBe('想看时间');
    expect(form.querySelector('.j-st-date-date')).toBeTruthy();

    clickEl(form.querySelector('[data-f-st="已看"]'));
    form = root.querySelector('.cn-modal') as HTMLElement;
    expect(labelOf(form)).toBe('已看时间');
    setVal(form.querySelector('.j-st-date-date') as HTMLInputElement, '2026-01-02');
    (form.querySelector('.j-name') as HTMLInputElement).value = '自选日期新片';
    clickEl(form.querySelector('.j-save'));

    await vi.waitFor(() => expect(vault.files.has('我的/影视/《自选日期新片》.md')).toBe(true));
    expect(M.items.find((i) => i.name === '自选日期新片')!.watchedDate).toMatch(/^2026-01-02 \d{2}:\d{2}:\d{2}$/);
  });
});

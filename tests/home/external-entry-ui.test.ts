// @vitest-environment jsdom
/**
 * 首页外部插件入口的界面契约（2026-12-01，2026-12-03 改直装）：
 *  - 没装 → 入口行整体灰化、灰字直接写「未安装 · 点击安装」；
 *  - 点灰行 → **直接安装**（不再弹说明小窗），行上出现安装中动效；
 *  - 装好 → 不灰，点击直接执行对方主面板命令。
 *
 * 同一套断言对三条入口各跑一遍（读书 = bz reader，复习 = bz review，记账本 = bz bill）：
 * 它们共用 home/external-entry 与 core/reader-install.ensurePluginFromLatest，
 * 任何一条接线错了都应该红。安装链路（三件套下载/启用）的契约在
 * tests/core/reader-install.test.ts 与 tests/settings-panel/plugin-resources.test.ts。
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { requestUrl } from 'obsidian';
import { MockVault, mockAppWithVault } from '../mock-vault';
import { resetObsidianMocks } from '../mock-obsidian-entry';
import { setApp } from '../../src/core/app';
import { setSettingsProvider } from '../../src/core/settings-provider';
import { DEFAULT_SETTINGS } from '../../src/settings';
import { openHome, unloadHome } from '../../src/home';
import { resetExternalEntryCache } from '../../src/home/external-entry';
import { clearUpdateCache } from '../../src/core/update-cache';

interface EntryCase {
  /** 首页域 id */
  id: string;
  /** 对方插件 id（= 插件目录名） */
  plugin: string;
  /** 对方主面板命令 */
  cmd: string;
  /** 装好之后入口行右侧的常驻文案（域副题） */
  sub: string;
}

const CASES: EntryCase[] = [
  { id: 'bill', plugin: 'bz-bill', cmd: 'bz-bill:open-home', sub: '收支 · 分类 · 分析' },
  { id: 'review', plugin: 'bz-review', cmd: 'bz-review:review-open', sub: '到期卡片队列' },
  // 读书（2026-12-01）：首屏壳阶段还没有书库计数，入口行右侧回落域副题
  { id: 'reader', plugin: 'bz-reader', cmd: 'bz-reader:open', sub: 'EPUB / PDF · 划线 · 听书' },
];

/** 超过 assertAsset 的 1000 字节下限 */
const MAIN_JS = 'console.log("companion");\n' + 'x'.repeat(2000);
const STYLES = '.bz-x{color:red}\n' + 'x'.repeat(200);

function ok(text: string): { status: number; text: string } {
  return { status: 200, text };
}

/** 把安装通道的远端请求都接住：manifest / main.js / styles.css */
function mockRelease(plugin: string, version = '1.0.5', mainDelayMs = 0): void {
  vi.mocked(requestUrl).mockImplementation((async (opts: { url: string }) => {
    if (opts.url.includes('/main.js')) {
      if (mainDelayMs > 0) await new Promise((r) => setTimeout(r, mainDelayMs));
      return ok(MAIN_JS);
    }
    if (opts.url.includes('/styles.css')) return ok(STYLES);
    if (opts.url.includes('manifest.json')) {
      return ok(JSON.stringify({ id: plugin, name: plugin, version, minAppVersion: '1.8.7' }));
    }
    throw new Error(`unmocked url: ${opts.url}`);
  }) as never);
}

interface FakeApp extends Record<string, unknown> {
  __executed: string[];
}

function makeApp(vault: MockVault, installed: boolean, c: EntryCase): FakeApp {
  const app = mockAppWithVault(vault) as unknown as FakeApp;
  app.__executed = [];
  app.commands = {
    commands: { [c.cmd]: { id: c.cmd } },
    executeCommandById: (id: string) => {
      app.__executed.push(id);
      return true;
    },
  };
  const enabled = new Set<string>();
  if (installed) {
    vault.files.set(
      `.obsidian/plugins/${c.plugin}/manifest.json`,
      JSON.stringify({ id: c.plugin, version: '1.0.4' }),
    );
    enabled.add(c.plugin);
  }
  app.plugins = {
    manifests: {},
    enabledPlugins: enabled,
    plugins: {},
    loadManifests: vi.fn(async () => {}),
    enablePluginAndSave: vi.fn(async (id: string) => {
      enabled.add(id);
      (app.plugins as any).plugins[id] = {};
    }),
  };
  return app;
}

async function entryRow(id: string): Promise<HTMLElement> {
  for (let i = 0; i < 100; i++) {
    const el = document.querySelector<HTMLElement>(`[data-home-go="${id}"]`);
    if (el) return el;
    await new Promise((r) => setTimeout(r, 20));
  }
  throw new Error(`首页入口 ${id} 没渲染出来`);
}

beforeEach(() => {
  resetObsidianMocks();
  resetExternalEntryCache();
  clearUpdateCache();
  setSettingsProvider(() => ({ ...DEFAULT_SETTINGS, storagePath: 'CONFIG/STORAGE' }) as any);
});

afterEach(() => {
  unloadHome();
  document.body.innerHTML = '';
});

describe.each(CASES)('$id 入口', (c) => {
  it('没装 → 整行灰化，灰字写「未安装 · 点击安装」', async () => {
    const app = makeApp(new MockVault(), false, c);
    setApp(app as any);
    openHome(app as any);
    const row = await entryRow(c.id);
    // 四条外部入口各读一次 manifest，负载高时最后一条会超过 waitFor 的默认 1s
    await vi.waitFor(() => expect(row.classList.contains('bz-home-erow--dim')).toBe(true), { timeout: 4000 });
    expect(row.querySelector('.bz-home-ect')?.textContent).toBe('未安装 · 点击安装');
  });

  it('点灰行 → 直接安装，行上出现安装动效，不弹小窗', async () => {
    const app = makeApp(new MockVault(), false, c);
    setApp(app as any);
    mockRelease(c.plugin, '1.0.5', 120);
    openHome(app as any);
    const row = await entryRow(c.id);
    // 四条外部入口各读一次 manifest，负载高时最后一条会超过 waitFor 的默认 1s
    await vi.waitFor(() => expect(row.classList.contains('bz-home-erow--dim')).toBe(true), { timeout: 4000 });
    row.click();
    // 不再弹说明/安装小窗
    expect(document.querySelector('.bz-home-ext-modal')).toBeNull();
    // 安装中：行上挂动效类，灰字换成阶段文案。
    // 这里每次重新取行：装的过程中时间线数据回来会整屏重铺一次，早先拿到的节点会变成脱离
    // DOM 的旧引用（产品没坏，是断言抓错了节点，负载高时必现）。
    await vi.waitFor(async () => {
      const live = await entryRow(c.id);
      expect(live.classList.contains('bz-home-entry--installing')).toBe(true);
    });
    const live = await entryRow(c.id);
    expect(live.getAttribute('aria-busy')).toBe('true');
    expect(live.querySelector('.bz-home-ect')?.textContent).not.toBe('未安装 · 点击安装');
    // 装完自动启用并打开对方主面板
    await vi.waitFor(() => expect(app.__executed).toEqual([c.cmd]), { timeout: 4000 });
    expect(document.querySelector('.bz-home-ext-modal')).toBeNull();
  });

  it('装了 → 不灰，点击直接执行对方主面板命令', async () => {
    const app = makeApp(new MockVault(), true, c);
    setApp(app as any);
    openHome(app as any);
    const row = await entryRow(c.id);
    await vi.waitFor(() => expect(row.classList.contains('bz-home-erow--dim')).toBe(false));
    expect(row.querySelector('.bz-home-ect')?.textContent).toBe(c.sub);
    row.click();
    await vi.waitFor(() => expect(app.__executed).toEqual([c.cmd]));
    expect(document.querySelector('.bz-home-ext-modal')).toBeNull();
  });

  it('装失败 → 行上抖动并改「安装失败 · 点击重试」，不打开对方面板', async () => {
    const app = makeApp(new MockVault(), false, c);
    setApp(app as any);
    vi.mocked(requestUrl).mockRejectedValue(new Error('offline'));
    openHome(app as any);
    const row = await entryRow(c.id);
    // 四条外部入口各读一次 manifest，负载高时最后一条会超过 waitFor 的默认 1s
    await vi.waitFor(() => expect(row.classList.contains('bz-home-erow--dim')).toBe(true), { timeout: 4000 });
    row.click();
    await vi.waitFor(() => expect(row.classList.contains('bz-home-entry--fail')).toBe(true), { timeout: 4000 });
    expect(row.querySelector('.bz-home-ect')?.textContent).toBe('安装失败 · 点击重试');
    expect(app.__executed).toEqual([]);
  });
});

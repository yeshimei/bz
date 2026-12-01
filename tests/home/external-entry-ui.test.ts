// @vitest-environment jsdom
/**
 * 首页外部插件入口的界面契约（2026-12-01 用户要求）：
 *  - 没装 → 入口行整体灰化、灰字直接写「未安装 · 点击安装」；
 *  - 点灰行 → 弹说明/安装小窗，**不执行任何命令**；
 *  - 装好 → 不灰，点击直接执行对方主面板命令。
 *
 * 同一套断言对两条入口各跑一遍（记账本 = bz bill，复习 = bz review）：
 * 它们共用 home/external-entry 与 external-modal，任何一条接线错了都应该红。
 * 安装链路（三件套下载/启用）的契约在 tests/core/reader-install.test.ts
 * 与 tests/settings-panel/plugin-resources.test.ts。
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { MockVault, mockAppWithVault } from '../mock-vault';
import { resetObsidianMocks } from '../mock-obsidian-entry';
import { setApp } from '../../src/core/app';
import { setSettingsProvider } from '../../src/core/settings-provider';
import { DEFAULT_SETTINGS } from '../../src/settings';
import { openHome, unloadHome } from '../../src/home';
import { resetExternalEntryCache } from '../../src/home/external-entry';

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
    await vi.waitFor(() => expect(row.classList.contains('bz-home-erow--dim')).toBe(true));
    expect(row.querySelector('.bz-home-ect')?.textContent).toBe('未安装 · 点击安装');
  });

  it('点灰行 → 弹说明/安装小窗，不执行对方命令', async () => {
    const app = makeApp(new MockVault(), false, c);
    setApp(app as any);
    openHome(app as any);
    const row = await entryRow(c.id);
    await vi.waitFor(() => expect(row.classList.contains('bz-home-erow--dim')).toBe(true));
    row.click();
    await vi.waitFor(() => expect(document.querySelector('.bz-home-ext-modal')).toBeTruthy());
    expect(app.__executed).toEqual([]);
    // 小窗里给的是安装入口，不是「打开」
    const btn = document.querySelector<HTMLButtonElement>('.bz-home-ext-install');
    expect(btn?.textContent).toBe('安装并打开');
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
});

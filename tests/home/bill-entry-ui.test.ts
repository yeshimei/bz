// @vitest-environment jsdom
/**
 * 首页「记账本」入口的界面契约（2026-12-01 用户要求）：
 *  - 没装 bz bill → 入口行整体灰化、灰字直接写「未安装 · 点击安装」；
 *  - 点灰行 → 弹说明/安装小窗，**不执行任何命令**；
 *  - 装好 → 不灰，点击直接执行对方主面板命令。
 *
 * 这里只验 home 侧的分流与灰化；安装链路（三件套下载/启用）的契约在
 * tests/core/reader-install.test.ts 与 tests/settings-panel/plugin-resources.test.ts。
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { MockVault, mockAppWithVault } from '../mock-vault';
import { resetObsidianMocks } from '../mock-obsidian-entry';
import { setApp } from '../../src/core/app';
import { setSettingsProvider } from '../../src/core/settings-provider';
import { DEFAULT_SETTINGS } from '../../src/settings';
import { openHome, unloadHome } from '../../src/home';
import { resetBillEntryCache } from '../../src/home/bill-entry';

const BILL_DIR = '.obsidian/plugins/bz-bill';
const BILL_CMD = 'bz-bill:open-home';

interface FakeApp extends Record<string, unknown> {
  __executed: string[];
}

function makeApp(vault: MockVault, installed: boolean): FakeApp {
  const app = mockAppWithVault(vault) as unknown as FakeApp;
  app.__executed = [];
  app.commands = {
    commands: { [BILL_CMD]: { id: BILL_CMD } },
    executeCommandById: (id: string) => {
      app.__executed.push(id);
      return true;
    },
  };
  const enabled = new Set<string>();
  if (installed) {
    vault.files.set(`${BILL_DIR}/manifest.json`, JSON.stringify({ id: 'bz-bill', version: '1.0.1' }));
    enabled.add('bz-bill');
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

async function entryRow(): Promise<HTMLElement> {
  for (let i = 0; i < 100; i++) {
    const el = document.querySelector<HTMLElement>('[data-home-go="bill"]');
    if (el) return el;
    await new Promise((r) => setTimeout(r, 20));
  }
  throw new Error('首页「记账本」入口没渲染出来');
}

beforeEach(() => {
  resetObsidianMocks();
  resetBillEntryCache();
  setSettingsProvider(() => ({ ...DEFAULT_SETTINGS, storagePath: 'CONFIG/STORAGE' }) as any);
});

afterEach(() => {
  unloadHome();
  document.body.innerHTML = '';
});

describe('记账本入口', () => {
  it('没装 → 整行灰化，灰字写「未安装 · 点击安装」', async () => {
    const app = makeApp(new MockVault(), false);
    setApp(app as any);
    openHome(app as any);
    const row = await entryRow();
    await vi.waitFor(() => expect(row.classList.contains('bz-home-erow--dim')).toBe(true));
    expect(row.querySelector('.bz-home-ect')?.textContent).toBe('未安装 · 点击安装');
  });

  it('点灰行 → 弹说明/安装小窗，不执行对方命令', async () => {
    const app = makeApp(new MockVault(), false);
    setApp(app as any);
    openHome(app as any);
    const row = await entryRow();
    await vi.waitFor(() => expect(row.classList.contains('bz-home-erow--dim')).toBe(true));
    row.click();
    await vi.waitFor(() => expect(document.querySelector('.bz-home-bill-modal')).toBeTruthy());
    expect(app.__executed).toEqual([]);
    // 小窗里给的是安装入口，不是「打开」
    const btn = document.querySelector<HTMLButtonElement>('.bz-home-bill-install');
    expect(btn?.textContent).toBe('安装并打开');
  });

  it('装了 → 不灰，点击直接执行对方主面板命令', async () => {
    const app = makeApp(new MockVault(), true);
    setApp(app as any);
    openHome(app as any);
    const row = await entryRow();
    await vi.waitFor(() => expect(row.classList.contains('bz-home-erow--dim')).toBe(false));
    expect(row.querySelector('.bz-home-ect')?.textContent).toBe('收支 · 分类 · 分析');
    row.click();
    await vi.waitFor(() => expect(app.__executed).toEqual([BILL_CMD]));
    expect(document.querySelector('.bz-home-bill-modal')).toBeNull();
  });
});

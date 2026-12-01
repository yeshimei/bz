// @vitest-environment jsdom
/**
 * 首页「记账本」入口（home/bill-entry.ts，2026-12-01）：
 *  - 灰化判据：只有「没装好」（未装 / 半装）才灰；装了但禁用着不灰；
 *  - 状态缓存：同一次渲染里多次问只读一次盘，点击路径 fresh 强制回源；
 *  - 打开：装了但禁用着先启用再执行对方命令；没装不执行任何命令。
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { MockVault } from '../mock-vault';
import { resetObsidianMocks } from '../mock-obsidian-entry';
import {
  BILL_DOMAIN_ID,
  BILL_OPEN_COMMAND,
  billDimmedIds,
  cachedBillEntryState,
  isBillEntryDim,
  launchBill,
  readBillEntryState,
  resetBillEntryCache,
} from '../../src/home/bill-entry';
import { COMPANION_SPECS, type PluginInstallState } from '../../src/core/reader-install';

const DIR = '.obsidian/plugins/bz-bill';

function stateOf(over: Partial<PluginInstallState> = {}): PluginInstallState {
  return {
    id: 'bz-bill',
    dir: DIR,
    installed: false,
    version: '',
    enabled: false,
    broken: false,
    ...over,
  };
}

interface FakeAppOptions {
  /** 已注册的命令 id（不传 = 命令表为空） */
  commands?: string[];
  /** Obsidian 内存清单（改名目录时才有） */
  manifests?: Record<string, { dir?: string; version?: string }>;
}

function appOf(vault: MockVault, opts: FakeAppOptions = {}): {
  app: any;
  enabled: Set<string>;
  executed: string[];
} {
  const enabled = new Set<string>();
  const executed: string[] = [];
  const commands: Record<string, unknown> = {};
  for (const id of opts.commands ?? []) commands[id] = { id };
  const app: any = {
    vault: { adapter: vault.adapter, configDir: '.obsidian' },
    plugins: {
      manifests: opts.manifests ?? {},
      enabledPlugins: enabled,
      plugins: {},
      loadManifests: vi.fn(async () => {}),
      enablePluginAndSave: vi.fn(async (id: string) => {
        enabled.add(id);
      }),
    },
    commands: {
      commands,
      executeCommandById: vi.fn((id: string) => {
        executed.push(id);
        return true;
      }),
    },
  };
  return { app, enabled, executed };
}

/** 装好（磁盘 manifest 在、Obsidian 里启用） */
function installedApp(extra: FakeAppOptions = {}): ReturnType<typeof appOf> & { vault: MockVault } {
  const vault = new MockVault();
  vault.files.set(`${DIR}/manifest.json`, JSON.stringify({ id: 'bz-bill', version: '1.0.1' }));
  const made = appOf(vault, { commands: [BILL_OPEN_COMMAND], ...extra });
  made.enabled.add('bz-bill');
  return { ...made, vault };
}

beforeEach(() => {
  resetObsidianMocks();
  resetBillEntryCache();
});

describe('配套插件清单', () => {
  it('bill 排在 reader / review 之后（它与前两个没有依赖）', () => {
    expect(COMPANION_SPECS.map((s) => s.id)).toEqual(['bz-reader', 'bz-review', 'bz-bill']);
  });
});

describe('灰化判据', () => {
  it('未装 / 半装 = 灰；装好（含禁用着）= 不灰；还没读过 = 不灰', () => {
    expect(isBillEntryDim(null)).toBe(false);
    expect(isBillEntryDim(stateOf({ installed: false }))).toBe(true);
    expect(isBillEntryDim(stateOf({ installed: true, broken: true }))).toBe(true);
    expect(isBillEntryDim(stateOf({ installed: true, enabled: true }))).toBe(false);
    // 「装了但被禁用」不灰（2026-12-01 拍板）：装过就是装过，点一下会先启用
    expect(isBillEntryDim(stateOf({ installed: true, enabled: false }))).toBe(false);
  });

  it('billDimmedIds：只有没装时才把 bill 放进灰化集合', async () => {
    const miss = appOf(new MockVault());
    expect([...(await billDimmedIds(miss.app))]).toEqual([BILL_DOMAIN_ID]);

    resetBillEntryCache();
    const hit = installedApp();
    expect([...(await billDimmedIds(hit.app))]).toEqual([]);
  });
});

describe('状态缓存', () => {
  it('5 秒内复用缓存；fresh 强制回源', async () => {
    const vault = new MockVault();
    const { app } = appOf(vault);
    const spy = vi.spyOn(vault.adapter, 'read');
    await readBillEntryState(app);
    const afterFirst = spy.mock.calls.length;
    expect(afterFirst).toBeGreaterThan(0);
    await readBillEntryState(app);
    expect(spy.mock.calls.length).toBe(afterFirst);
    await readBillEntryState(app, { fresh: true });
    expect(spy.mock.calls.length).toBeGreaterThan(afterFirst);
    expect(cachedBillEntryState()?.installed).toBe(false);
  });
});

describe('打开记账本', () => {
  it('没装：不执行任何命令，返回 false', async () => {
    const { app, executed } = appOf(new MockVault());
    expect(await launchBill(app)).toBe(false);
    expect(executed).toEqual([]);
  });

  it('装了且启用：直接执行对方主面板命令', async () => {
    const { app, executed } = installedApp();
    expect(await launchBill(app)).toBe(true);
    expect(executed).toEqual([BILL_OPEN_COMMAND]);
  });

  it('装了但禁用着：先启用再打开', async () => {
    const vault = new MockVault();
    vault.files.set(`${DIR}/manifest.json`, JSON.stringify({ id: 'bz-bill', version: '1.0.1' }));
    const made = appOf(vault, { commands: [BILL_OPEN_COMMAND] });
    expect(made.enabled.has('bz-bill')).toBe(false);
    expect(await launchBill(made.app)).toBe(true);
    expect(made.app.plugins.enablePluginAndSave).toHaveBeenCalledWith('bz-bill');
    expect(made.executed).toEqual([BILL_OPEN_COMMAND]);
  });
});

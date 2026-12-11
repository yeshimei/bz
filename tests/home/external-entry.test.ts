// @vitest-environment jsdom
/**
 * 首页外部插件入口（home/external-entry.ts，2026-12-01）：
 *  - 灰化判据：只有「没装好」（未装 / 半装）才灰；装了但禁用着不灰；
 *  - 状态缓存：同一次渲染里多次问只读一次盘，点击路径 fresh 强制回源；
 *  - 打开：装了但禁用着先启用再执行对方命令；没装不执行任何命令；
 *  - 两条入口（记账本 / 复习）各读各的插件、各走各的缓存，互不影响。
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { MockVault } from '../mock-vault';
import { resetObsidianMocks } from '../mock-obsidian-entry';
import {
  externalDimmedIds,
  externalSpecOf,
  cachedExternalState,
  isExternalEntryDim,
  launchExternal,
  readExternalState,
  resetExternalEntryCache,
  dimmedFromCache,
} from '../../src/home/external-entry';
import { COMPANION_SPECS, type PluginInstallState } from '../../src/core/reader-install';

const BILL_DIR = '.obsidian/plugins/bz-bill';
const REVIEW_DIR = '.obsidian/plugins/bz-review';
const READER_DIR = '.obsidian/plugins/bz-reader';
const BZ_HOME_DIR = '.obsidian/plugins/bz-home';
const BILL_CMD = 'bz-bill:open-home';
const REVIEW_CMD = 'bz-review:review-open';
const READER_CMD = 'bz-reader:open';
const BZ_HOME_CMD = 'bz-home:open';

function stateOf(id: string, over: Partial<PluginInstallState> = {}): PluginInstallState {
  return {
    id,
    dir: `.obsidian/plugins/${id}`,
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
  const loaded: Record<string, unknown> = {};
  const commands: Record<string, unknown> = {};
  for (const id of opts.commands ?? []) commands[id] = { id };
  const app: any = {
    vault: { adapter: vault.adapter, configDir: '.obsidian' },
    plugins: {
      manifests: opts.manifests ?? {},
      enabledPlugins: enabled,
      plugins: loaded,
      loadManifests: vi.fn(async () => {}),
      enablePluginAndSave: vi.fn(async (id: string) => {
        enabled.add(id);
        loaded[id] = {};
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

/** 装好（磁盘 manifest 在、Obsidian 里启用）某一套插件 */
function installedApp(
  plugin: 'bz-bill' | 'bz-review' | 'bz-reader',
  commandId: string,
  extra: FakeAppOptions = {},
): ReturnType<typeof appOf> & { vault: MockVault } {
  const vault = new MockVault();
  const dir = plugin === 'bz-bill' ? BILL_DIR : plugin === 'bz-reader' ? READER_DIR : REVIEW_DIR;
  vault.files.set(`${dir}/manifest.json`, JSON.stringify({ id: plugin, version: '1.0.4' }));
  const made = appOf(vault, { commands: [commandId], ...extra });
  made.enabled.add(plugin);
  return { ...made, vault };
}

beforeEach(() => {
  resetObsidianMocks();
  resetExternalEntryCache();
});

describe('配套插件清单', () => {
  it('bill 排在 reader / review 之后，bz home 排最后（谁都不等，装不上不挡别人）', () => {
    expect(COMPANION_SPECS.map((s) => s.id)).toEqual(['bz-reader', 'bz-review', 'bz-bill', 'bz-home']);
  });
});

describe('外部入口登记', () => {
  it('只认 shared.DOMAINS 里声明了 external 的四个域；未登记的返回 null', () => {
    // bz home（2026-12-11）：首页第一条入口，背后是独立插件 bz home
    expect(externalSpecOf('bzhome')?.id).toBe('bz-home');
    expect(externalSpecOf('bill')?.id).toBe('bz-bill');
    expect(externalSpecOf('review')?.id).toBe('bz-review');
    // 读书（2026-12-01）：首页「读书」入口背后是 bz reader
    expect(externalSpecOf('reader')?.id).toBe('bz-reader');
    expect(externalSpecOf('diary')).toBeNull();
    expect(externalSpecOf('nope')).toBeNull();
  });
});

describe('灰化判据', () => {
  it('未装 / 半装 = 灰；装好（含禁用着）= 不灰；还没读过 = 不灰', () => {
    expect(isExternalEntryDim(null)).toBe(false);
    expect(isExternalEntryDim(undefined)).toBe(false);
    expect(isExternalEntryDim(stateOf('bz-bill', { installed: false }))).toBe(true);
    expect(isExternalEntryDim(stateOf('bz-bill', { installed: true, broken: true }))).toBe(true);
    expect(isExternalEntryDim(stateOf('bz-bill', { installed: true, enabled: true }))).toBe(false);
    // 「装了但被禁用」不灰（2026-12-01 拍板）：装过就是装过，点一下会先启用
    expect(isExternalEntryDim(stateOf('bz-bill', { installed: true, enabled: false }))).toBe(false);
  });

  it('externalDimmedIds：四条入口各算各的，一个装好不影响别的灰', async () => {
    const none = appOf(new MockVault());
    expect([...(await externalDimmedIds(none.app))].sort()).toEqual(['bill', 'bzhome', 'reader', 'review']);

    resetExternalEntryCache();
    const billOnly = installedApp('bz-bill', BILL_CMD);
    expect([...(await externalDimmedIds(billOnly.app))].sort()).toEqual(['bzhome', 'reader', 'review']);

    resetExternalEntryCache();
    const billAndReview = installedApp('bz-bill', BILL_CMD);
    billAndReview.vault.files.set(`${REVIEW_DIR}/manifest.json`, JSON.stringify({ id: 'bz-review', version: '1.0.4' }));
    billAndReview.enabled.add('bz-review');
    expect([...(await externalDimmedIds(billAndReview.app))]).toEqual(['bzhome', 'reader']);

    resetExternalEntryCache();
    const all = installedApp('bz-bill', BILL_CMD);
    all.vault.files.set(`${REVIEW_DIR}/manifest.json`, JSON.stringify({ id: 'bz-review', version: '1.0.4' }));
    all.vault.files.set(`${READER_DIR}/manifest.json`, JSON.stringify({ id: 'bz-reader', version: '1.7.3' }));
    all.vault.files.set(`${BZ_HOME_DIR}/manifest.json`, JSON.stringify({ id: 'bz-home', version: '0.1.0' }));
    all.enabled.add('bz-review');
    all.enabled.add('bz-reader');
    all.enabled.add('bz-home');
    expect([...(await externalDimmedIds(all.app))]).toEqual([]);
  });

  it('dimmedFromCache：没读过时不灰，读过之后按缓存直接出集合（首屏同步用）', async () => {
    expect([...dimmedFromCache()]).toEqual([]);
    const { app } = appOf(new MockVault());
    await readExternalState(app, 'bill');
    expect([...dimmedFromCache()]).toEqual(['bill']);
    // review 还没读过 → 不灰
    expect(cachedExternalState('review')).toBeUndefined();
  });
});

describe('状态缓存', () => {
  it('5 秒内复用缓存；fresh 强制回源；两条入口各一份缓存', async () => {
    const vault = new MockVault();
    const { app } = appOf(vault);
    const spy = vi.spyOn(vault.adapter, 'read');
    await readExternalState(app, 'bill');
    const afterBill = spy.mock.calls.length;
    expect(afterBill).toBeGreaterThan(0);
    await readExternalState(app, 'bill');
    expect(spy.mock.calls.length).toBe(afterBill);
    await readExternalState(app, 'bill', { fresh: true });
    expect(spy.mock.calls.length).toBeGreaterThan(afterBill);

    // review 是另一份缓存：第一次读仍要回源
    const beforeReview = spy.mock.calls.length;
    await readExternalState(app, 'review');
    expect(spy.mock.calls.length).toBeGreaterThan(beforeReview);
    expect(cachedExternalState('bill')?.id).toBe('bz-bill');
    expect(cachedExternalState('review')?.id).toBe('bz-review');
  });

  it('未登记的 id 直接报错（防调用方把 bz 自己的域当外部入口）', async () => {
    const { app } = appOf(new MockVault());
    await expect(readExternalState(app, 'diary')).rejects.toThrow(/不是外部插件入口/);
  });
});

describe('打开外部插件', () => {
  it('没装：不执行任何命令，返回 false', async () => {
    const { app, executed } = appOf(new MockVault());
    expect(await launchExternal(app, 'bill', { commandId: BILL_CMD })).toBe(false);
    expect(executed).toEqual([]);
  });

  it('记账本装了且启用：直接执行对方主面板命令', async () => {
    const { app, executed } = installedApp('bz-bill', BILL_CMD);
    expect(await launchExternal(app, 'bill', { commandId: BILL_CMD })).toBe(true);
    expect(executed).toEqual([BILL_CMD]);
  });

  it('复习装了且启用：执行 bz review 的主面板命令（不是 bz 自己的 bz-review-open）', async () => {
    const { app, executed } = installedApp('bz-review', REVIEW_CMD);
    expect(await launchExternal(app, 'review', { commandId: REVIEW_CMD })).toBe(true);
    expect(executed).toEqual([REVIEW_CMD]);
  });

  it('装了但禁用着：先启用再打开', async () => {
    const vault = new MockVault();
    vault.files.set(`${BILL_DIR}/manifest.json`, JSON.stringify({ id: 'bz-bill', version: '1.0.1' }));
    const made = appOf(vault, { commands: [BILL_CMD] });
    expect(made.enabled.has('bz-bill')).toBe(false);
    expect(await launchExternal(made.app, 'bill', { commandId: BILL_CMD })).toBe(true);
    expect(made.app.plugins.enablePluginAndSave).toHaveBeenCalledWith('bz-bill');
    expect(made.executed).toEqual([BILL_CMD]);
  });

  it('没给 commandId 时回落 DOMAINS 里那条（两条入口各自指向对方插件）', async () => {
    const bill = installedApp('bz-bill', BILL_CMD);
    expect(await launchExternal(bill.app, 'bill')).toBe(true);
    expect(bill.executed).toEqual([BILL_CMD]);

    resetExternalEntryCache();
    const review = installedApp('bz-review', REVIEW_CMD);
    expect(await launchExternal(review.app, 'review')).toBe(true);
    expect(review.executed).toEqual([REVIEW_CMD]);
  });
});

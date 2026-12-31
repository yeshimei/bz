// @vitest-environment jsdom
/**
 * 首页接管（core/bz-home-handoff.ts，2026-12-31 重写）
 *
 * bz 自带内容首页已删除，首页入口（bz-home-open / 功能区图标）全权打开 bz home 面板：
 *  1. 桥在：没开 → reveal，已开 → close（点第二下收起）；
 *  2. 桥不在：命令已注册 → 执行 `bz-home:open`；没注册 → 返回 false（不谎报成功）；
 *  3. openHomeEntry：没装好 → 先装；禁用着 → 先启用；装不上 → 只通知不抛错。
 */
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';

const ri = vi.hoisted(() => ({
  readPluginInstall: vi.fn(),
  isPluginHealthy: vi.fn(),
  isPluginEnabled: vi.fn(),
  enableCompanionPlugin: vi.fn(),
  ensurePluginFromLatest: vi.fn(),
}));

vi.mock('../../src/core/reader-install', () => ({
  BZ_HOME_SPEC: { id: 'bz-home', name: 'bz home' },
  ...ri,
}));

import {
  BZ_HOME_GUARD_INITIAL_DELAY_MS,
  BZ_HOME_GUARD_INTERVAL_MS,
  ensureBzHomeReady,
  openBzHome,
  openHomeEntry,
  startBzHomeGuard,
} from '../../src/core/bz-home-handoff';

interface FakeOptions {
  commands?: string[];
}

function appOf(opts: FakeOptions = {}): { app: any; run: ReturnType<typeof vi.fn> } {
  const run = vi.fn();
  const commands: Record<string, unknown> = {};
  for (const id of opts.commands ?? []) commands[id] = {};
  return {
    run,
    app: {
      plugins: { enabledPlugins: new Set(['bz', 'bz-home']), plugins: {} },
      commands: { commands, executeCommandById: run },
    },
  };
}

describe('openBzHome（命令通道 / 桥）', () => {
  afterEach(() => {
    delete (window as unknown as Record<string, unknown>).bzHome;
  });

  it('命令已注册 → 执行 bz-home:open 并返回 true', () => {
    const { app, run } = appOf({ commands: ['bz-home:open'] });
    expect(openBzHome(app)).toBe(true);
    expect(run).toHaveBeenCalledWith('bz-home:open');
  });

  it('命令还没注册上 → 返回 false（不当成打开成功）', () => {
    const { app, run } = appOf({ commands: [] });
    expect(openBzHome(app)).toBe(false);
    expect(run).not.toHaveBeenCalled();
  });

  it('桥在且没开 → reveal（不碰命令表）', () => {
    const reveal = vi.fn();
    const { app, run } = appOf({ commands: ['bz-home:open'] });
    (window as unknown as Record<string, unknown>).bzHome = { isOpen: () => false, reveal, close: vi.fn() };
    expect(openBzHome(app)).toBe(true);
    expect(reveal).toHaveBeenCalledTimes(1);
    expect(run).not.toHaveBeenCalled();
  });

  it('桥在且已开 → close（点第二下收起）', () => {
    const close = vi.fn();
    const reveal = vi.fn();
    const { app } = appOf();
    (window as unknown as Record<string, unknown>).bzHome = { isOpen: () => true, reveal, close };
    expect(openBzHome(app)).toBe(true);
    expect(close).toHaveBeenCalledTimes(1);
    expect(reveal).not.toHaveBeenCalled();
  });

  it('旧版桥（只有 open）→ 退回命令通道', () => {
    const { app, run } = appOf({ commands: ['bz-home:open'] });
    (window as unknown as Record<string, unknown>).bzHome = { open: vi.fn() };
    expect(openBzHome(app)).toBe(true);
    expect(run).toHaveBeenCalledWith('bz-home:open');
  });
});

describe('openHomeEntry（首页入口：没装就装、禁用就启、最后打开）', () => {
  beforeEach(() => {
    for (const fn of Object.values(ri)) fn.mockReset();
  });

  it('装好且启用 → 直接打开，不再安装/启用', async () => {
    const { app, run } = appOf({ commands: ['bz-home:open'] });
    ri.readPluginInstall.mockResolvedValue({ installed: true, broken: false, enabled: true, version: '0.3.1' });
    ri.isPluginHealthy.mockReturnValue(true);
    ri.isPluginEnabled.mockReturnValue(true);
    await openHomeEntry(app);
    expect(ri.ensurePluginFromLatest).not.toHaveBeenCalled();
    expect(ri.enableCompanionPlugin).not.toHaveBeenCalled();
    expect(run).toHaveBeenCalledWith('bz-home:open');
  });

  it('没装好 → 先 ensurePluginFromLatest 安装，再打开', async () => {
    const { app, run } = appOf({ commands: ['bz-home:open'] });
    ri.readPluginInstall
      .mockResolvedValueOnce({ installed: false, broken: false, enabled: false, version: '' })
      .mockResolvedValueOnce({ installed: true, broken: false, enabled: true, version: '0.3.1' });
    ri.isPluginHealthy.mockReturnValueOnce(false).mockReturnValueOnce(true);
    ri.isPluginEnabled.mockReturnValue(true);
    ri.ensurePluginFromLatest.mockResolvedValue({ version: '0.3.1', alreadyLatest: false });
    await openHomeEntry(app);
    expect(ri.ensurePluginFromLatest).toHaveBeenCalledTimes(1);
    expect(run).toHaveBeenCalledWith('bz-home:open');
  });

  it('装了但禁用着 → enableCompanionPlugin 启用后打开', async () => {
    const { app, run } = appOf({ commands: ['bz-home:open'] });
    ri.readPluginInstall.mockResolvedValue({ installed: true, broken: false, enabled: false, version: '0.3.1' });
    ri.isPluginHealthy.mockReturnValue(true);
    ri.isPluginEnabled.mockReturnValueOnce(false).mockReturnValueOnce(true);
    ri.enableCompanionPlugin.mockResolvedValue(true);
    await openHomeEntry(app);
    expect(ri.enableCompanionPlugin).toHaveBeenCalledTimes(1);
    expect(run).toHaveBeenCalledWith('bz-home:open');
  });

  it('启用调用说成功、实际仍是禁用 → 不发打开命令（按启用失败处理）', async () => {
    const { app, run } = appOf({ commands: ['bz-home:open'] });
    ri.readPluginInstall.mockResolvedValue({ installed: true, broken: false, enabled: false, version: '0.3.1' });
    ri.isPluginHealthy.mockReturnValue(true);
    ri.isPluginEnabled.mockReturnValue(false);
    ri.enableCompanionPlugin.mockResolvedValue(true);
    await openHomeEntry(app);
    expect(ri.enableCompanionPlugin).toHaveBeenCalledTimes(1);
    expect(run).not.toHaveBeenCalled();
  });

  it('安装失败 → 只通知不抛错', async () => {
    const { app, run } = appOf({ commands: ['bz-home:open'] });
    ri.readPluginInstall.mockResolvedValue({ installed: false, broken: false, enabled: false, version: '' });
    ri.isPluginHealthy.mockReturnValue(false);
    ri.ensurePluginFromLatest.mockRejectedValue(new Error('网络错误'));
    await expect(openHomeEntry(app)).resolves.toBeUndefined();
    expect(run).not.toHaveBeenCalled();
  });
});

describe('ensureBzHomeReady / startBzHomeGuard（强制守护：缺失装回、禁用启回）', () => {
  beforeEach(() => {
    for (const fn of Object.values(ri)) fn.mockReset();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('已装且启用 → 返回 true，不安装不启用', async () => {
    ri.readPluginInstall.mockResolvedValue({ installed: true, broken: false, enabled: true, version: '0.3.1' });
    ri.isPluginHealthy.mockReturnValue(true);
    ri.isPluginEnabled.mockReturnValue(true);
    await expect(ensureBzHomeReady({} as any)).resolves.toBe(true);
    expect(ri.ensurePluginFromLatest).not.toHaveBeenCalled();
    expect(ri.enableCompanionPlugin).not.toHaveBeenCalled();
  });

  it('被卸载（未装/半装）→ 静默装回并启用', async () => {
    ri.readPluginInstall
      .mockResolvedValueOnce({ installed: false, broken: false, enabled: false, version: '' })
      .mockResolvedValueOnce({ installed: true, broken: false, enabled: true, version: '0.3.1' });
    ri.isPluginHealthy.mockReturnValueOnce(false).mockReturnValue(true);
    ri.isPluginEnabled.mockReturnValue(true);
    ri.ensurePluginFromLatest.mockResolvedValue({ version: '0.3.1', alreadyLatest: false });
    await expect(ensureBzHomeReady({} as any)).resolves.toBe(true);
    expect(ri.ensurePluginFromLatest).toHaveBeenCalledTimes(1);
  });

  it('被禁用 → 静默重新启用（不重复安装）', async () => {
    ri.readPluginInstall.mockResolvedValue({ installed: true, broken: false, enabled: false, version: '0.3.1' });
    ri.isPluginHealthy.mockReturnValue(true);
    ri.isPluginEnabled.mockReturnValueOnce(false).mockReturnValueOnce(true);
    ri.enableCompanionPlugin.mockResolvedValue(true);
    await expect(ensureBzHomeReady({} as any)).resolves.toBe(true);
    expect(ri.enableCompanionPlugin).toHaveBeenCalledTimes(1);
    expect(ri.ensurePluginFromLatest).not.toHaveBeenCalled();
  });

  it('安装/启用失败 → 返回 false 且不抛错（留给下一轮静默重试）', async () => {
    ri.readPluginInstall.mockResolvedValue({ installed: false, broken: false, enabled: false, version: '' });
    ri.isPluginHealthy.mockReturnValue(false);
    ri.ensurePluginFromLatest.mockRejectedValue(new Error('离线'));
    await expect(ensureBzHomeReady({} as any)).resolves.toBe(false);

    ri.readPluginInstall.mockResolvedValue({ installed: true, broken: false, enabled: false, version: '0.3.1' });
    ri.isPluginHealthy.mockReturnValue(true);
    ri.isPluginEnabled.mockReturnValue(false);
    ri.enableCompanionPlugin.mockResolvedValue(false);
    await expect(ensureBzHomeReady({} as any)).resolves.toBe(false);
  });

  it('守护定时巡检：到点检查、被禁用后下一轮自动启回；stop 后不再跑', async () => {
    vi.useFakeTimers();
    ri.readPluginInstall.mockResolvedValue({ installed: true, broken: false, enabled: true, version: '0.3.1' });
    ri.isPluginHealthy.mockReturnValue(true);
    ri.isPluginEnabled.mockReturnValue(true);
    ri.enableCompanionPlugin.mockResolvedValue(true);

    const stop = startBzHomeGuard({} as any);
    await vi.advanceTimersByTimeAsync(BZ_HOME_GUARD_INITIAL_DELAY_MS);
    expect(ri.readPluginInstall).toHaveBeenCalledTimes(1);

    // 用户把 bz home 禁用：下一轮巡检自动启回
    ri.isPluginEnabled.mockReturnValue(false);
    await vi.advanceTimersByTimeAsync(BZ_HOME_GUARD_INTERVAL_MS);
    expect(ri.enableCompanionPlugin).toHaveBeenCalledTimes(1);

    stop();
    const callsBefore = ri.readPluginInstall.mock.calls.length;
    await vi.advanceTimersByTimeAsync(BZ_HOME_GUARD_INTERVAL_MS * 3);
    expect(ri.readPluginInstall).toHaveBeenCalledTimes(callsBefore);
  });

  it('卸载旗标为真时巡检短路', async () => {
    vi.useFakeTimers();
    const stop = startBzHomeGuard({} as any, () => true);
    await vi.advanceTimersByTimeAsync(BZ_HOME_GUARD_INITIAL_DELAY_MS + BZ_HOME_GUARD_INTERVAL_MS * 2);
    expect(ri.readPluginInstall).not.toHaveBeenCalled();
    stop();
  });
});

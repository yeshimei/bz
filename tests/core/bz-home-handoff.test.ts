// @vitest-environment jsdom
/**
 * 首页接替（core/bz-home-handoff.ts，2026-12-11）
 *
 * 只锁三件事，全部从对方插件现读：
 *  1. bz home 没启用 / 没激活 / 开关关着 → 不接替，bz 自己开首页（**不弹**它的激活卡）；
 *  2. 启用 + 已激活 + 开关没关 → 接替；
 *  3. 接替时执行的是 `bz-home:open`，命令没注册上给一句提示、不谎报成功。
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { bzHomeEnabled, bzHomeTakesOver, openBzHome, revealBzHome } from '../../src/core/bz-home-handoff';

interface FakeOptions {
  enabled?: boolean;
  data?: { activation?: unknown; takeover?: unknown } | null;
  commands?: string[];
  getDataThrows?: boolean;
}

function appOf(opts: FakeOptions = {}): { app: any; run: ReturnType<typeof vi.fn> } {
  const run = vi.fn();
  const commands: Record<string, unknown> = {};
  for (const id of opts.commands ?? []) commands[id] = {};
  const plugin = {
    getData: () => {
      if (opts.getDataThrows) throw new Error('boom');
      return opts.data ?? null;
    },
  };
  return {
    run,
    app: {
      plugins: {
        enabledPlugins: new Set(opts.enabled === false ? [] : ['bz', 'bz-home']),
        plugins: { 'bz-home': plugin },
      },
      commands: { commands, executeCommandById: run },
    },
  };
}

const ACTIVATED = { activation: { kind: 'beta', code: 'x' }, takeover: true };

describe('bz home 首页接替', () => {
  it('bz home 没启用 → 不接替', () => {
    const { app } = appOf({ enabled: false, data: ACTIVATED });
    expect(bzHomeEnabled(app)).toBe(false);
    expect(bzHomeTakesOver(app)).toBe(false);
  });

  it('启用但没激活（刚装好的默认态）→ 不接替，bz 照常开自己的首页', () => {
    const { app } = appOf({ data: null });
    expect(bzHomeEnabled(app)).toBe(true);
    expect(bzHomeTakesOver(app)).toBe(false);
  });

  it('启用 + 已激活 → 接替', () => {
    const { app } = appOf({ data: ACTIVATED });
    expect(bzHomeTakesOver(app)).toBe(true);
  });

  it('激活但把开关关掉 → 不接替（随时能关回去）', () => {
    const { app } = appOf({ data: { activation: ACTIVATED.activation, takeover: false } });
    expect(bzHomeTakesOver(app)).toBe(false);
  });

  it('读不到对方数据 / getData 抛错 → 按不接替处理，不把用户卡在打不开的路由上', () => {
    expect(bzHomeTakesOver(appOf({ data: undefined }).app)).toBe(false);
    expect(bzHomeTakesOver(appOf({ getDataThrows: true }).app)).toBe(false);
    expect(bzHomeTakesOver({} as never)).toBe(false);
  });

  it('打开：执行 bz-home:open 并返回 true', () => {
    const { app, run } = appOf({ commands: ['bz-home:open'] });
    expect(openBzHome(app)).toBe(true);
    expect(run).toHaveBeenCalledWith('bz-home:open');
  });

  it('命令还没注册上 → 返回 false（不当成打开成功）', () => {
    const { app, run } = appOf({ commands: [] });
    expect(openBzHome(app)).toBe(false);
    expect(run).not.toHaveBeenCalled();
  });
});

describe('bz home 首页接替 · 新版桥（isOpen / reveal / close）', () => {
  afterEach(() => {
    delete (window as unknown as Record<string, unknown>).bzHome;
  });

  it('没开 → reveal（不 toggle，不碰命令表）', () => {
    const reveal = vi.fn();
    const { app, run } = appOf({ commands: ['bz-home:open'] });
    (window as unknown as Record<string, unknown>).bzHome = { isOpen: () => false, reveal, close: vi.fn() };
    expect(openBzHome(app)).toBe(true);
    expect(reveal).toHaveBeenCalledTimes(1);
    expect(run).not.toHaveBeenCalled();
  });

  it('已开 → close（图标第二下是收起）', () => {
    const close = vi.fn();
    const reveal = vi.fn();
    const { app } = appOf();
    (window as unknown as Record<string, unknown>).bzHome = { isOpen: () => true, reveal, close };
    expect(openBzHome(app)).toBe(true);
    expect(close).toHaveBeenCalledTimes(1);
    expect(reveal).not.toHaveBeenCalled();
  });

  it('revealBzHome 只确保可见，不收面板', () => {
    const reveal = vi.fn();
    const close = vi.fn();
    const { app } = appOf();
    (window as unknown as Record<string, unknown>).bzHome = { isOpen: () => true, reveal, close };
    expect(revealBzHome(app)).toBe(true);
    expect(reveal).toHaveBeenCalledTimes(1);
    expect(close).not.toHaveBeenCalled();
  });

  it('旧版桥（只有 open）→ 退回命令通道', () => {
    const { app, run } = appOf({ commands: ['bz-home:open'] });
    (window as unknown as Record<string, unknown>).bzHome = { open: vi.fn() };
    expect(openBzHome(app)).toBe(true);
    expect(run).toHaveBeenCalledWith('bz-home:open');
  });
});

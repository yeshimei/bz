// @vitest-environment jsdom
/**
 * 启动编排测试（ADR-0199 决策 5 + ADR-0305）：
 *
 *  - `scheduleUpdatePass` 的 `after` 回调**必须**在自更新巡检跑完之后执行——
 *    皮肤包的版本区间校验吃的是 `manifest.json` 的版本号，而自更新会覆写它；
 *    两件事并发 = 「按旧版本校验通过 → 插件随即更新 → 皮肤当场变不兼容」。
 *  - 24 小时缓存（2026-12-03）：整趟成功才盖时间戳；缓存命中时只跑资源维护，
 *    不再请求版本；失败 / 断网不盖时间戳，下次启动还能重试。
 *
 * 这里只钉顺序、静默、缓存三条不变式，不测自更新本身。
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { requestUrl } from 'obsidian';
import { resetObsidianMocks } from '../mock-obsidian-entry';
import { MockVault } from '../mock-vault';
import { scheduleUpdatePass, runUpdatePass } from '../../src/core/update-pass';
import { clearUpdateCache, isAutoUpdateDue } from '../../src/core/update-cache';
import { setSettingsProvider } from '../../src/core/settings-provider';

/** 自更新巡检的启动延迟（= self-update.ts::CHECK_DELAY_MS） */
const DELAY_MS = 15 * 1000;

/** 装了插件（有 manifest.json 版本号）的 app——否则 checkSelfUpdate 在读版本前就早退 */
function appWithPlugin(): { vault: MockVault } {
  const vault = new MockVault();
  vault.files.set('.obsidian/plugins/bz/manifest.json', JSON.stringify({ id: 'bz', version: '1.0.0' }));
  return { vault };
}

/** 指针返回同版本：检查成功但不下载 */
function mockCurrentPointer(): void {
  vi.mocked(requestUrl).mockImplementation((async ({ url }: { url: string }) => {
    if (url.includes('/releases/latest/download/downloads-manifest.json')) {
      return { status: 200, text: JSON.stringify({ version: 1, release: { version: '1.0.0', tag: 'v1.0.0' } }) };
    }
    throw new Error(`unmocked url: ${url}`);
  }) as never);
}

beforeEach(() => {
  resetObsidianMocks();
  vi.mocked(requestUrl).mockReset();
  clearUpdateCache();
  setSettingsProvider(() => ({ autoUpdate: false }) as any);
  vi.useFakeTimers();
  try {
    localStorage.clear();
  } catch {
    /* jsdom 里有 */
  }
});

afterEach(() => {
  vi.useRealTimers();
});

describe('scheduleUpdatePass 的 after 编排', () => {
  it('延迟未到不触发；到点后先自更新、后 after（严格串行）', async () => {
    const order: string[] = [];
    vi.mocked(requestUrl).mockImplementation((async () => {
      // fetchViaBases 会依次试两个源，同一阶段只记一次
      if (!order.includes('self-update')) order.push('self-update');
      throw new Error('offline'); // 巡检失败也算「跑完」
    }) as never);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

    scheduleUpdatePass(
      () => appWithPlugin(),
      () => false,
      () => {
        order.push('after');
      },
    );

    await vi.advanceTimersByTimeAsync(DELAY_MS - 1);
    expect(order, '15 秒前不该有任何动作').toEqual([]);

    await vi.advanceTimersByTimeAsync(2);
    expect(order, 'after 必须排在自更新之后').toEqual(['self-update', 'after']);
    warn.mockRestore();
  });

  it('after 自身抛错也静默（启动维护不该弹脸）', async () => {
    vi.mocked(requestUrl).mockImplementation((async () => {
      throw new Error('offline');
    }) as never);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    let ran = false;

    scheduleUpdatePass(
      () => appWithPlugin(),
      () => false,
      () => {
        ran = true;
        throw new Error('boom');
      },
    );

    await vi.advanceTimersByTimeAsync(DELAY_MS + 1);
    expect(ran).toBe(true);
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });

  it('插件已卸载 → 自更新与 after 都不跑', async () => {
    const order: string[] = [];
    vi.mocked(requestUrl).mockImplementation((async () => {
      if (!order.includes('self-update')) order.push('self-update');
      return { status: 200, text: '{}' } as never;
    }) as never);

    scheduleUpdatePass(
      () => appWithPlugin(),
      () => true, // 已卸载
      () => {
        order.push('after');
      },
    );

    await vi.advanceTimersByTimeAsync(DELAY_MS + 1);
    expect(order).toEqual([]);
  });
});

describe('24 小时缓存（ADR-0305）', () => {
  it('整趟成功 → 盖时间戳；24 小时内再跑直接跳过，只跑资源维护', async () => {
    mockCurrentPointer();
    const app = appWithPlugin();
    const first = await runUpdatePass(app);
    expect(first.skipped).toBe(false);
    expect(first.self).toBe('current');
    expect(isAutoUpdateDue()).toBe(false);
    expect(requestUrl).toHaveBeenCalledTimes(1);

    let maintained = 0;
    const second = await runUpdatePass(app, {
      betweenSelfAndPlugins: () => {
        maintained += 1;
      },
    });
    expect(second.skipped).toBe(true);
    expect(second.self).toBe('skipped');
    expect(maintained, '缓存命中也要跑资源维护').toBe(1);
    expect(requestUrl, '24 小时内不再请求版本').toHaveBeenCalledTimes(1);
  });

  it('检查失败不盖时间戳 → 下次启动还会重试', async () => {
    vi.mocked(requestUrl).mockImplementation((async () => {
      throw new Error('offline');
    }) as never);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const r = await runUpdatePass(appWithPlugin());
    expect(r.self).toBe('failed');
    expect(r.ok).toBe(false);
    expect(isAutoUpdateDue(), '失败不记账').toBe(true);
    warn.mockRestore();
  });

  it('force（手动入口）绕过缓存，现查', async () => {
    mockCurrentPointer();
    const app = appWithPlugin();
    await runUpdatePass(app);
    expect(isAutoUpdateDue()).toBe(false);

    const pointerCalls = () =>
      vi.mocked(requestUrl).mock.calls.filter(([arg]) => String((arg as { url?: string }).url).includes('downloads-manifest')).length;
    expect(pointerCalls()).toBe(1);

    // 手动再点一次：即使 24 小时内也要真查（配套插件只更新已安装的，没装的不再发请求）
    const r = await runUpdatePass(app, { force: true });
    expect(r.skipped).toBe(false);
    expect(pointerCalls(), '本体又查了一次').toBe(2);
  });

  it('整趟与手动 force 都不把没装的配套插件装回来', async () => {
    mockCurrentPointer();
    const app = appWithPlugin();
    const r = await runUpdatePass(app, { force: true });
    expect(r.plugins).toEqual({ updated: [], failed: [] });
    expect(r.ok, '没装的插件跳过，不算失败').toBe(true);
  });
});

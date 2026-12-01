// @vitest-environment node
/**
 * 「复习」数据来源解析（src/core/review-source.ts，2026-12-01）。
 *
 * 要钉住的四件事：
 *   1. bz review 插件的存储目录从它自己的 data.json 读，坏值（上跳 / 点目录）回落
 *      库根 `bz-review/storage`——不能因为一个手改的 storagePath 读到库外去；
 *   2. 装了 bz review → 读它那份；没装 → 回落 bz 自己的工作副本（老用户的复习域）；
 *   3. 「装了但一张卡都没有」返回空数组而不是 null —— 显示它那边的 0 张才诚实；
 *   4. 三个人数（在册 / 逾期 / 明天到期）的口径与 bz 的 loadItems 一致。
 */
import { describe, expect, it, beforeEach } from 'vitest';
import { MockVault, mockAppWithVault } from '../mock-vault';
import { setSettingsProvider } from '../../src/core/settings-provider';
import { DEFAULT_SETTINGS } from '../../src/settings';
import {
  BZ_REVIEW_DEFAULT_DIR,
  bzReviewStorageDirOf,
  readBzReviewItems,
  readOwnReviewItems,
  readReviewItems,
  reviewStatsOf,
} from '../../src/core/review-source';

const PLUGIN_DIR = '.obsidian/plugins/bz-review';
const DAY = 86_400_000;

function appWith(opts: { installed?: boolean; data?: unknown; files?: Record<string, string> } = {}) {
  const vault = new MockVault();
  if (opts.installed !== false) {
    vault.files.set(`${PLUGIN_DIR}/manifest.json`, JSON.stringify({ id: 'bz-review', version: '1.0.4' }));
    if (opts.data !== undefined) vault.files.set(`${PLUGIN_DIR}/data.json`, JSON.stringify(opts.data));
  }
  for (const [path, body] of Object.entries(opts.files ?? {})) vault.files.set(path, body);
  const app = mockAppWithVault(vault) as any;
  app.plugins = {
    manifests: opts.installed === false ? {} : { 'bz-review': { dir: PLUGIN_DIR, version: '1.0.4' } },
    enabledPlugins: new Set(opts.installed === false ? [] : ['bz-review']),
  };
  return app;
}

beforeEach(() => {
  setSettingsProvider(() => ({ ...DEFAULT_SETTINGS, storagePath: 'CONFIG/STORAGE' }) as any);
});

describe('bzReviewStorageDirOf', () => {
  it('正常值原样用；反斜杠与首尾斜杠归一', () => {
    expect(bzReviewStorageDirOf({ storagePath: '我的/复习' })).toBe('我的/复习');
    expect(bzReviewStorageDirOf({ storagePath: '\\我的\\复习\\' })).toBe('我的/复习');
  });

  it('上跳 / 点目录 / 空 → 一律回落库根 bz-review/storage（不读到库外、不读到 .obsidian）', () => {
    expect(bzReviewStorageDirOf({ storagePath: '../外面' })).toBe(BZ_REVIEW_DEFAULT_DIR);
    expect(bzReviewStorageDirOf({ storagePath: '.obsidian/plugins' })).toBe(BZ_REVIEW_DEFAULT_DIR);
    expect(bzReviewStorageDirOf({ storagePath: '' })).toBe(BZ_REVIEW_DEFAULT_DIR);
    expect(bzReviewStorageDirOf(null)).toBe(BZ_REVIEW_DEFAULT_DIR);
  });
});

describe('readBzReviewItems', () => {
  it('没装 → null（调用方据此回落 bz 自己的工作副本）', async () => {
    expect(await readBzReviewItems(appWith({ installed: false }))).toBeNull();
  });

  it('装了但还没有 review.json → 空数组（不是 null：那是它真实的 0 张）', async () => {
    expect(await readBzReviewItems(appWith({ data: {} }))).toEqual([]);
  });

  it('装了有数据 → 读它 storagePath 下的 review.json', async () => {
    const app = appWith({
      data: { storagePath: '我的/复习' },
      files: { '我的/复习/review.json': JSON.stringify([{ id: 'a' }, { id: 'b' }]) },
    });
    expect(await readBzReviewItems(app)).toHaveLength(2);
  });

  it('旧版包了一层 { items: [...] } 也认；顺手滤掉非对象条目', async () => {
    const app = appWith({
      data: {},
      files: { [`${BZ_REVIEW_DEFAULT_DIR}/review.json`]: JSON.stringify({ items: [{ id: 'a' }, 'oops', 3] }) },
    });
    expect(await readBzReviewItems(app)).toEqual([{ id: 'a' }]);
  });

  it('data.json 坏了 / 没有 storagePath → 落到缺省目录', async () => {
    const app = appWith({
      data: undefined,
      files: { [`${BZ_REVIEW_DEFAULT_DIR}/review.json`]: JSON.stringify([{ id: 'a' }]) },
    });
    expect(await readBzReviewItems(app)).toHaveLength(1);
  });
});

describe('readOwnReviewItems / readReviewItems', () => {
  it('bz 自己的工作副本在 CONFIG/STORAGE 下', async () => {
    const app = appWith({ installed: false, files: { 'CONFIG/STORAGE/review.json': JSON.stringify([{ id: 'x' }]) } });
    expect(await readOwnReviewItems(app)).toHaveLength(1);
    expect(await readReviewItems(app)).toHaveLength(1);
  });

  it('装了 bz review 就优先读它的（两份都有时不吃 bz 的旧数据）', async () => {
    const app = appWith({
      data: {},
      files: {
        [`${BZ_REVIEW_DEFAULT_DIR}/review.json`]: JSON.stringify([{ id: 'new' }]),
        'CONFIG/STORAGE/review.json': JSON.stringify([{ id: 'old1' }, { id: 'old2' }]),
      },
    });
    expect(await readReviewItems(app)).toEqual([{ id: 'new' }]);
  });
});

describe('reviewStatsOf', () => {
  const now = new Date(2026, 11, 1, 12, 0, 0).getTime();
  const dayStart = new Date(2026, 11, 1, 0, 0, 0).getTime();

  it('在册 / 逾期 / 明天到期三个人数', () => {
    const items = [
      { nextReviewDate: new Date(now - DAY).toISOString() }, // 逾期
      { nextReviewDate: new Date(now + 3600_000).toISOString() }, // 今天晚点到期，不算逾期
      { nextReviewDate: new Date(dayStart + DAY + 3600_000).toISOString() }, // 明天
      { nextReviewDate: new Date(dayStart + 3 * DAY).toISOString() }, // 后天
    ];
    expect(reviewStatsOf(items, now)).toEqual({ total: 4, overdue: 1, dueTomorrow: 1 });
  });

  it('已完成的卡不算逾期、也不算明天到期', () => {
    const items = [
      { completed: true, nextReviewDate: new Date(now - DAY).toISOString() },
      { completed: true, nextReviewDate: new Date(dayStart + DAY + 3600_000).toISOString() },
    ];
    expect(reviewStatsOf(items, now)).toEqual({ total: 2, overdue: 0, dueTomorrow: 0 });
  });

  it('没有 nextReviewDate / 日期非法：只在册，不逾期不预告', () => {
    const items = [{}, { nextReviewDate: 'not-a-date' }, { nextReviewDate: null }];
    expect(reviewStatsOf(items, now)).toEqual({ total: 3, overdue: 0, dueTomorrow: 0 });
  });
});

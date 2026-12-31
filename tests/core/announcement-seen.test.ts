// @vitest-environment node
/* ============================================================
 * 公告共用已读（<configDir>/bz-announcement-seen.json）
 * 纯逻辑 + 假 adapter：不碰真磁盘、不依赖 obsidian。
 * ============================================================ */
import { describe, expect, it } from 'vitest';
import {
  ANNOUNCEMENT_SEEN_MAX,
  addAnnouncementSeenId,
  announcementSeenPath,
  markAnnouncementSeen,
  parseAnnouncementSeenIds,
  readAnnouncementSeen,
} from '../../src/core/announcement-seen';

function fakeApp(files = new Map<string, string>(), opts: { failWrite?: boolean; failRead?: boolean } = {}) {
  const adapter = {
    exists: async (p: string) => files.has(p),
    read: async (p: string) => {
      if (opts.failRead) throw new Error('read boom');
      const v = files.get(p);
      if (v === undefined) throw new Error('ENOENT');
      return v;
    },
    write: async (p: string, data: string) => {
      if (opts.failWrite) throw new Error('write boom');
      files.set(p, data);
    },
  };
  const app = { vault: { configDir: '.obsidian', adapter } } as unknown as Parameters<
    typeof readAnnouncementSeen
  >[0];
  return { app, files };
}

const PATH = '.obsidian/bz-announcement-seen.json';

describe('公告共用已读', () => {
  it('路径拼在 vault.configDir 下；拿不到 configDir → 空串', () => {
    const { app } = fakeApp();
    expect(announcementSeenPath(app)).toBe(PATH);
    expect(announcementSeenPath(null)).toBe('');
    expect(announcementSeenPath({ vault: {} } as unknown as typeof app)).toBe('');
  });

  it('解析：正常 / 坏 JSON / 非数组 / 非字符串条目 / 去重 / 只留最近 50 条', () => {
    expect(parseAnnouncementSeenIds('{"ids":["a","b","a",3,""]}')).toEqual(['a', 'b']);
    expect(parseAnnouncementSeenIds('not json')).toEqual([]);
    expect(parseAnnouncementSeenIds('{"ids":"a"}')).toEqual([]);
    expect(parseAnnouncementSeenIds(null)).toEqual([]);
    const many = Array.from({ length: 60 }, (_, i) => `id-${i}`);
    const kept = parseAnnouncementSeenIds({ ids: many });
    expect(kept).toHaveLength(ANNOUNCEMENT_SEEN_MAX);
    expect(kept[0]).toBe('id-10');
    expect(kept[kept.length - 1]).toBe('id-59');
  });

  it('追加：已存在不重复、新 id 放末尾、超过 50 丢最旧', () => {
    expect(addAnnouncementSeenId(['a', 'b'], 'a')).toEqual(['b', 'a']);
    const fifty = Array.from({ length: 50 }, (_, i) => `id-${i}`);
    const next = addAnnouncementSeenId(fifty, 'new');
    expect(next).toHaveLength(50);
    expect(next[0]).toBe('id-1');
    expect(next[49]).toBe('new');
  });

  it('读写：不存在 → 空；写一次后读得到；再写追加', async () => {
    const { app, files } = fakeApp();
    expect(await readAnnouncementSeen(app)).toEqual([]);
    await markAnnouncementSeen(app, 'ann-1');
    expect(JSON.parse(files.get(PATH) || '{}')).toEqual({ ids: ['ann-1'] });
    await markAnnouncementSeen(app, 'ann-2');
    expect(await readAnnouncementSeen(app)).toEqual(['ann-1', 'ann-2']);
    await markAnnouncementSeen(app, 'ann-1');
    expect(await readAnnouncementSeen(app)).toEqual(['ann-2', 'ann-1']);
  });

  it('读失败当空；写失败静默不抛', async () => {
    const badRead = fakeApp(new Map([[PATH, '{"ids":["a"]}']]), { failRead: true });
    expect(await readAnnouncementSeen(badRead.app)).toEqual([]);
    const badWrite = fakeApp(new Map(), { failWrite: true });
    await expect(markAnnouncementSeen(badWrite.app, 'ann-1')).resolves.toBeUndefined();
  });
});

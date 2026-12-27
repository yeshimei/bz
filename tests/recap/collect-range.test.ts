// @vitest-environment node
/**
 * 多天回顾一次采集（collectRecapRange）回归锁。
 *
 * 活动河预热一次要采 2~7 天；逐天调 collectRecap 会把「全库 md 遍历 ×2 / 每个日记文件名 5 种格式的日期解析 /
 * memo.json・pomodoro.json 读取 / 书架 md + EPUB 扫描」原样重复 N 遍。这里锁三件事：
 *  1. 多天一次采集与逐天 collectRecap 的结果完全一致；
 *  2. 共享数据源只读一轮（memo.json / pomodoro.json 各 1 次，逐天是 N 次）；
 *  3. 坏数据：每天都记 failed，其余域不受牵连（同逐天口径）。
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { todayStr } from '../helpers/date';
import { MockVault, mockAppWithVault } from '../mock-vault';
import { setApp } from '../../src/core/app';
import { setSettingsProvider } from '../../src/core/settings-provider';
import { DEFAULT_SETTINGS } from '../../src/settings';
import { collectRecap, collectRecapRange } from '../../src/recap/aggregate';
import { diaryEntryPath, serializeDiaryEntryFile } from '../../src/core/diary-format';

const DAY = 86400000;
const TODAY0 = new Date().setHours(0, 0, 0, 0);
const AT = (offset: number, h: number, m: number) => TODAY0 + offset * DAY + h * 3600000 + m * 60000;

/** 带数字 stat 的 vault（MockVault 默认 stat 是 Promise，测 mtime/ctime 痕迹时刻用） */
class StatVault extends MockVault {
  stats = new Map<string, { ctime: number; mtime: number }>();
  file(path: string): any {
    const f = super.file(path);
    const s = this.stats.get(path);
    if (s) f.stat = s;
    return f;
  }
}

function entryFile(date: string, time: string, body: string, tags: string[] = ['日记']): string {
  return serializeDiaryEntryFile({ date, time }, tags, body);
}

describe('collectRecapRange（多天一次采集）', () => {
  let vault: StatVault;

  beforeEach(() => {
    vault = new StatVault();
    setApp(mockAppWithVault(vault) as any);
    setSettingsProvider(() => ({
      ...DEFAULT_SETTINGS,
      storagePath: 'CONFIG/STORAGE',
      diaryDirectory: '我的/日记',
      cinemaFolderPath: '我的/影视',
      bookshelfFolderPath: '书库',
    }));
  });

  /** 三天（今天 / 昨天 / 前天）都有痕迹的夹具 */
  function seedThreeDays(): void {
    const t0 = todayStr();
    const t1 = todayStr(-1);
    const t2 = todayStr(-2);
    // 日记：今天 2 条、昨天 1 条、前天没有
    vault.files.set(diaryEntryPath('我的/日记', t0, '09:00'), entryFile(t0, '09:00', '早读'));
    vault.files.set(diaryEntryPath('我的/日记', t0, '23:10'), entryFile(t0, '23:10', '睡前'));
    vault.files.set(diaryEntryPath('我的/日记', t1, '08:00'), entryFile(t1, '08:00', '昨天的'));
    // 影视：今天标记已看 1、昨天已看 1、昨天创建想看 1、前天创建想看 1
    vault.files.set('我的/影视/《夜片》.md', '---\ntags:\n- 电影\n观影日期: ' + t0 + '\n评分: 9\n---\n');
    vault.stats.set('我的/影视/《夜片》.md', { ctime: AT(0, 10, 0), mtime: AT(0, 23, 14) });
    vault.files.set('我的/影视/《旧片》.md', '---\ntags:\n- 电影\n观影日期: ' + t1 + '\n评分: 7\n---\n');
    vault.stats.set('我的/影视/《旧片》.md', { ctime: AT(-1, 10, 0), mtime: AT(-1, 22, 0) });
    vault.files.set('我的/影视/《新片单》.md', '---\ntags:\n- 电影\n状态: 想看\n---\n');
    vault.stats.set('我的/影视/《新片单》.md', { ctime: AT(-1, 11, 0), mtime: AT(-1, 11, 0) });
    vault.files.set('我的/影视/《前天的单》.md', '---\ntags:\n- 电影\n状态: 想看\n---\n');
    vault.stats.set('我的/影视/《前天的单》.md', { ctime: AT(-2, 9, 0), mtime: AT(-2, 9, 0) });
    // 书：今天读完 1、昨天读完 1、在读昨天有进度 1
    vault.files.set('书库/读完的书.md', '---\ntags:\n- book\nreadingDate: 2026-08-01\ncompletionDate: ' + t0 + '\n---\n');
    vault.stats.set('书库/读完的书.md', { ctime: AT(0, 9, 0), mtime: AT(0, 21, 0) });
    vault.files.set('书库/昨天读完.md', '---\ntags:\n- book\nreadingDate: 2026-08-01\ncompletionDate: ' + t1 + '\n---\n');
    vault.stats.set('书库/昨天读完.md', { ctime: AT(-1, 9, 0), mtime: AT(-1, 21, 0) });
    vault.files.set('书库/在读的书.md', '---\ntags:\n- book\nreadingDate: 2026-08-01\nreadingProgress: 45\n---\n');
    vault.stats.set('书库/在读的书.md', { ctime: AT(-1, 9, 0), mtime: AT(-1, 19, 30) });
    // 备忘录：昨天创建今天完成；今天新增；昨天完成一条
    vault.files.set('CONFIG/STORAGE/memo.json', JSON.stringify([
      { title: '晨跑', created: `${t1} 08:00:00`, completed: `${t0} 09:02:00` },
      { title: '写周报', created: `${t0} 08:00:00`, completed: null },
      { title: '昨天的事', created: `${t2} 10:00:00`, completed: `${t1} 12:00:00` },
    ]));
    // 番茄：今天 1 个 25 分钟，昨天 1 个 10 分钟
    vault.files.set('CONFIG/STORAGE/pomodoro.json', JSON.stringify({
      version: 1,
      state: {},
      history: [
        { ts: AT(0, 21, 25), duration: 1500, task: '写周报' },
        { ts: AT(-1, 21, 25), duration: 600 },
      ],
    }));
  }

  it('三天一次采集与逐天 collectRecap 的结果完全一致', async () => {
    seedThreeDays();
    const anchors = [AT(0, 12, 0), AT(-1, 12, 0), AT(-2, 12, 0)];
    const app = mockAppWithVault(vault) as any;
    const range = await collectRecapRange(app, anchors);
    const perDay = await Promise.all(anchors.map((a) => collectRecap(app, a)));
    expect(range).toEqual(perDay);
    // 结果非空：确认这组夹具真的采到了三天各自的痕迹（不是空对空）
    expect(range.map((r) => r.items.length)).toEqual([6, 8, 2]);
  });

  it('共享源只读一轮：memo.json / pomodoro.json 各读 1 次（逐天会是 3 次）', async () => {
    seedThreeDays();
    const anchors = [AT(0, 12, 0), AT(-1, 12, 0), AT(-2, 12, 0)];
    const app = mockAppWithVault(vault) as any;
    const readSpy = vi.spyOn(vault.adapter, 'read');
    await collectRecapRange(app, anchors);
    const paths = readSpy.mock.calls.map((c) => String(c[0]));
    expect(paths.filter((p) => p.endsWith('memo.json'))).toHaveLength(1);
    expect(paths.filter((p) => p.endsWith('pomodoro.json'))).toHaveLength(1);
  });

  it('坏 json：每一天都记 failed，其余域照常', async () => {
    vault.files.set('CONFIG/STORAGE/memo.json', '{{{bad');
    vault.files.set('CONFIG/STORAGE/pomodoro.json', 'oops');
    vault.files.set(diaryEntryPath('我的/日记', todayStr(), '09:00'), entryFile(todayStr(), '09:00', '还活着'));
    const anchors = [AT(0, 12, 0), AT(-1, 12, 0)];
    const range = await collectRecapRange(mockAppWithVault(vault) as any, anchors);
    for (const r of range) {
      expect([...r.failed].sort()).toEqual(['memo', 'pomodoro']);
    }
    expect(range[0].summary.diary).toBe(1);
    expect(range[1].summary.diary).toBe(0);
  });
});
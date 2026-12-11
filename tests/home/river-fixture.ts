/**
 * 首页 river 数据的测试夹具（`timeline-settings.test.ts` 与 `narrow-column.test.ts` 共用）。
 *
 * 只造渲染层真正读的字段：today / days / week / streak / counts / pomodoroFocusing。
 * `days` 含今天起往回 7 天（flowHtml 按 view 在 days 里找当天，找不到回落 today）。
 */
import type { RiverData, RiverEvent } from '../../src/home/shared';
import { EMPTY_COUNTS } from '../../src/home/shared';

/** 一条痕迹的最小形状（timeLabel + text 是渲染真吃的两个字段；kind 缺省 = 旧形态回落判类） */
export const ev = (text: string, timeLabel = '11:03', kind?: RiverEvent['kind']): RiverEvent =>
  ({ domain: 'memo', ts: 0, timeLabel, text, ...(kind ? { kind } : {}) });

const shiftDay = (dateStr: string, offset: number): string => {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d - offset);
  const p = (n: number): string => String(n).padStart(2, '0');
  return `${dt.getFullYear()}-${p(dt.getMonth() + 1)}-${p(dt.getDate())}`;
};

export function river(events: RiverEvent[], dateStr = '2026-09-11'): RiverData {
  const day = {
    dateStr,
    events,
    summary: { diary: 0, movies: 0, books: 0, memoDone: 0, memoCreated: 0, pomodoros: 0, pomodoroMinutes: 0 },
    firstTs: null,
  };
  return {
    today: day,
    yesterday: { ...day, dateStr: shiftDay(dateStr, 1) },
    days: Array.from({ length: 7 }, (_, i) => ({ ...day, dateStr: shiftDay(dateStr, i) })),
    week: Array.from({ length: 7 }, (_, i) => ({
      dateStr: shiftDay(dateStr, i), label: '', dayOfMonth: 0, weekday: '', hit: false,
    })),
    streak: { diaryStreak: 0, diaryWrittenToday: false },
    counts: { ...EMPTY_COUNTS },
    pomodoroFocusing: false,
  };
}

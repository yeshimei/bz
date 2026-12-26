import { beforeEach, describe, expect, it } from 'vitest';
import { unloadPomodoro } from '../../src/pomodoro';
import { pomodoroLiveSnapshot } from '../../src/pomodoro/ui';
import { setSettingsProvider } from '../../src/core/settings-provider';

beforeEach(() => {
  setSettingsProvider(() => ({}) as never);
  unloadPomodoro();
});

describe('pomodoroLiveSnapshot（工作台联动实时快照）', () => {
  it('初始空闲态给整段专注时长与今日零计数', () => {
    const s = pomodoroLiveSnapshot();
    expect(s).toMatchObject({
      phase: 'idle',
      paused: false,
      endTime: null,
      leftSec: 1500,
      totalSec: 1500,
      cycleFocusCount: 0,
      task: '',
      workMin: 25,
      todayCount: 0,
      todayMinutes: 0,
      loaded: false,
    });
  });
});

/**
 * 番茄钟域入口（ticket 26-32）：命令回调与生命周期清理。
 * 命令 bz-pomodoro-open 在 main.ts COMMANDS 表注册（域内不重复 addCommand）。
 * ticket 63：移除读书番茄钟与专注目标（导出面同步清理）。
 * 增强包：startFocusForTask——备忘录「专注这个」联动入口（memo 域动态 import，ADR-0002 延迟解析）。
 */
export {
  openPomodoro, unloadPomodoro, ensurePomodoro, startFocusForTask, toggleFocus,
  isFocusing, menuPhase, skipBreak, togglePause, pomodoroLiveSnapshot,
} from './ui';
export type { PomodoroLiveState } from './ui';

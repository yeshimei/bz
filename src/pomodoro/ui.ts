/**
 * 番茄钟弹窗 UI（ticket 28-31）：中央单例弹窗 + 1s tick 驱动 + 状态栏同步 + 完成通知。
 * 关闭弹窗计时后台继续（tick 常驻，状态栏持续刷新，重开从内存状态渲染）；
 * 阶段自然完成（tick 驱动）→ toast + 提示音 + 落盘；skip 静默；打开时超时恢复（initData 路径不通知）。
 * 设置：预设/自定义时长/N/开关均读 BzSettings（tryGetSettings 缺省回退）；设置入口在设置面板
 * （面板右上角 ⚙ 按钮已移除，2026-09-11 用户拍板）。
 * ticket 63：移除读书番茄钟与专注目标选择（用户决策），保留不补算（ticket 62）。
 * 2026-09-23（用户拍板）：退役「后台自动暂停」——窗口 hidden 不再暂停计时（见 CONTEXT.md/ADR-0179）。
 * 增强包：完成通知挂「开始休息/开始专注」动作（autoCycle 关，文案按实况生成）；
 * 今日行总分钟数 + 近 7 天柱 title 扩分钟 + 今日 12 槽时段分布小方柱；
 * 循环位置 6px 方点行（替代「专注 2/4」文字）；lucide timer 图标替代 🍅；mask 遮罩走
 * --background-modifier-cover token；面板聚焦 Space 切换开始/暂停；
 * startFocusForTask：备忘录「专注这个」联动（归属记入 state/history，弹窗/状态栏展示任务名）。
 * issue 357：统计两档切换（近 7 天明细 / 近 6 月趋势）+ 周归档落盘——save/initData 走
 * trimWithArchive，离开 7 天保留窗的明细按自然周归档进 pomodoro.json 可选段 archived（幂等合并），
 * 「history 只留 7 天明细」拍板不变；月趋势 = stats.lastNMonths（归档行 + 明细合成，不重复累计）。
 * 深审修复批（bz-fix-pomo-core）：PF1 关弹窗清统计键防重开柱区空白 / PC1 月档 minutes 归一 +
 * 柱顶小时签接线（hoursLabel 零消费收尾）/ PF2 togglePause 被 forceFocus 拦下不再静默 /
 * PC3 forceFocus 提示三出口收敛 forceFocusHint 单源 / PF3 暂停 toast 按阶段取文案 /
 * PF4 暂停会话「专注这个」不再续跑改归属 / PF5 load·save 失败兜底（notifyActionError 带重试）/
 * PF6 环形进度钳制 / PE1 tick 同值微写收敛 / PE2 点内容区焦点收回面板（Space 动线）/
 * PE3 空闲态跳过禁用 / disposed 旗标统一卸载竞态护栏 / recoveryNotified 恢复通知单发（PA-2）/
 * issues/144 拍板执行项：专注中重置需确认——2026-09-24 改为**按钮内二次确认**（原走 core
 * flow-dialog，那层通用壳不吃番茄钟皮肤，风格化不一致）。
 */
import type { App } from 'obsidian';
import { setIcon } from 'obsidian';
import { escManager } from '../core/esc-manager';
import { bindMaskDismiss } from '../core/mask-dismiss';
import { trapPanelFocus } from '../core/ui/focus-trap';
import { allocZ } from '../core/z-order';
import { tryGetSettings, getSettings, saveSettings } from '../core/settings-provider';
import { notice, notify, notifyActionError } from '../core/notice';
import { numStrBinding } from '../core/settings-common';
import type { SettingsSchema } from '../core/settings-schema';
import { isRemoteSkinReady, skinPackOptions } from '../core/skin-pack';
import { PomodoroDataManager, trimWithArchive } from './data';
// 面板主题清单 / 弹窗骨架：单源在 ./render
import {
  DEFAULT_POMODORO_SKIN_THEME,
  POMODORO_SKIN_THEMES,
  skinClassOf,
  popupShellHtml,
} from './render';
export { POMODORO_SKIN_THEMES } from './render';
export type { PomodoroSkinTheme } from './render';
import { playSound } from './sound';
import type { SoundKind } from './sound';
// 动效层（表现层）：只在生命周期挂点调用，render.ts markup 与几何一律不动
import {
  motionBindButtons,
  motionCeremony,
  motionProgressFx,
  motionCycleDots,
  motionIgnite,
  motionPanelClose,
  motionPanelOpen,
  motionPhaseLabelSwap,
  motionPhaseSync,
  motionRingHead,
  motionRewind,
  motionSkipWhoosh,
  motionStatsIn,
  motionTaskLine,
  motionTeardown,
  motionTimeTick,
  motionTodayBlip,
} from './motion';
import { syncPomodoroStatusBar } from './statusbar';
import { todayCount, todayMinutes, last7Days, lastNMonths, TREND_MONTHS } from './stats';
import { PRESETS, CUSTOM_PRESET_ID } from './config';
import type { PomodoroState, HistoryEntry, ArchivedWeek, Durations, PomodoroOptions, Phase, PomodoroAction, PomodoroEvent } from './state';
import { transition, recover, createInitialState, phaseDurationSec } from './state';
import type { PomodoroPhase } from '../core/pomodoro-phase';
import { isFocusingPhase } from '../core/pomodoro-phase';
import { pad2 } from '../core/utils';
import { emitDomainEvent } from '../core/domain-bus';
import { broadcastExternalChange } from '../core/external-change';
import { t } from '../i18n/strings';

let dataManager: PomodoroDataManager | null = null;
let state: PomodoroState = createInitialState();
let history: HistoryEntry[] = [];
/** 周归档行（issue 357）：离开 7 天保留窗的明细按周聚合落账，随 save/initData 与 history 同步落盘 */
let archived: ArchivedWeek[] = [];
let loaded = false;
/** 统计档位（issue 357）：近 7 天明细 / 近 6 月趋势（归档行 + 明细合成），默认近 7 天；
 * 呈报#49-PM3：档位偏好落插件设置键 pomodoroStatMode（initData 装载、setStatMode 回写），
 * 重启后仍记住上次档位（unloadPomodoro 只回内存默认，重开按设置键装回） */
let statMode: 'week' | 'month' = 'week';
/** 读档位偏好（设置键非法/缺省回 'week'） */
function statModePref(): 'week' | 'month' {
  return (tryGetSettings() as any)?.pomodoroStatMode === 'month' ? 'month' : 'week';
}
let maskEl: HTMLElement | null = null;
let escHandle: { unregister: () => void } | null = null;
let timerId: number | null = null;
let appRef: App | null = null;
/**
 * 卸载旗标（深审 UI P3-2 + PA-3 同根统一护栏）：unloadPomodoro 置位，openPomodoro/ensurePomodoro
 * 入口清位（卸载后再开 = 新会话）。unload 的「丢弃引用」式清理拦不住在途 promise 链的剩余步骤，
 * 所有 async 链在此旗标上设统一取消检查点——「卸载后弹窗复活 + interval 泄漏」与「在途 save 后半段
 * 把已清空的内存态写回脏值」同根症状一并掐断。
 */
let disposed = true;
/** 恢复通知已弹标记（深审 PA-2）：并发重入共享同一 initData in-flight，`loaded` 置位挡不住
 *  已在块内的第二个调用者——恢复通知须「每会话一次」，unloadPomodoro 复位 */
let recoveryNotified = false;

/**
 * 面板主题 → 弹窗皮肤类（未知/空值回落默认，**远端皮肤未就绪也回落默认**）。
 * 清单与取值类型单源 = ./render（POMODORO_SKIN_THEMES / skinClassOf）；
 * 就绪判定单源 = core/skin-pack（ADR-0199：本地有文件 + sha256 + 版本区间才算可用）；
 * 色值单源 = 各皮肤包自带的 `:root` 变量表（内置首套在 src/pomodoro/styles.css）。
 */
function applySkinClass(): void {
  const popup = document.getElementById('pomodoro-popup');
  if (!popup) return;
  const setting = tryGetSettings().pomodoroSkinTheme;
  // 设置值不动（用户的选择留在盘上），只在**挂类**这一步回落——远端同步到位后自动恢复
  const usable = setting === DEFAULT_POMODORO_SKIN_THEME || isRemoteSkinReady('pomodoro', setting);
  const want = skinClassOf(usable ? setting : DEFAULT_POMODORO_SKIN_THEME);
  // 深审 PE1：render 每秒跑，皮肤未变（已挂 want 类）即早退——免 remove + add 的空转；
  // 皮肤类唯一变更入口是本函数（设置 onChange → render），不变式「至多挂一套皮」使早退安全
  if (popup.classList.contains(want)) return;
  // 按实际挂上的类摘（远端皮肤数量动态，静态列举不成立）
  for (const cls of Array.from(popup.classList)) {
    if (cls.startsWith('pomodoro-skin-')) popup.classList.remove(cls);
  }
  popup.classList.add(want);
}

/** 时长：按设置预设解析（T31）；自定义/非法值回退默认（经典 25/5/15、N=4） */
function durations(): Durations {
  const s = tryGetSettings();
  const num = (v: string | undefined, def: number): number => {
    const n = parseInt(v ?? '', 10);
    return Number.isFinite(n) && n > 0 ? n : def;
  };
  const preset = s.pomodoroPreset && s.pomodoroPreset !== CUSTOM_PRESET_ID ? PRESETS[s.pomodoroPreset] : null;
  return {
    workMin: preset ? preset.workMin : num(s.pomodoroWorkMin, 25),
    shortBreakMin: preset ? preset.shortBreakMin : num(s.pomodoroShortBreakMin, 5),
    longBreakMin: preset ? preset.longBreakMin : num(s.pomodoroLongBreakMin, 15),
    longBreakInterval: num(s.pomodoroLongBreakInterval, 4),
  };
}

/** 选项：读设置（四开关，缺省全关） */
function options(): PomodoroOptions {
  const s = tryGetSettings();
  return {
    forceFocus: !!s.pomodoroForceFocus,
    autoCycle: !!s.pomodoroAutoCycle,
    autoSkipBreak: !!s.pomodoroAutoSkipBreak,
  };
}

/** 弹窗阶段短文案（专注不带 N/M——循环位置由圆点行表达；空闲配 lucide timer 图标，不用 emoji） */
function phaseLabel(phase: Phase): string {
  if (phase === 'focus') return t('专注');
  if (phase === 'short-break') return t('短休息');
  if (phase === 'long-break') return t('长休息');
  return t('番茄钟');
}

/** 通知/恢复用阶段文案（带循环位置，如「专注 2/4」） */
function phaseText(phase: Phase, count: number, d: Durations): string {
  if (phase === 'focus') return t('专注 {n}/{total}', { n: count + 1, total: d.longBreakInterval });
  return phaseLabel(phase);
}

/** 阶段开始提示声（专注/短休/长休各一种，听声即知状态；声音开关关闭时静默）。
 *  2026-09-23 特效批：先垫一记低频下扫（transition，用户拍板采纳 12）再落定音——原来的单音起落太硬。 */
function playPhaseSound(phase: Phase): void {
  const s = tryGetSettings();
  if (s.pomodoroSound !== false) {
    const kind: SoundKind =
      phase === 'focus' ? 'focus-start' : phase === 'long-break' ? 'long-break-start' : 'short-break-start';
    playSound('transition', pomodoroVolume());
    playSound(kind, pomodoroVolume());
  }
}

/** 收工钟声（用户拍板采纳 10）：只在专注自然完成时敲——休息结束是「苏醒」，轻的，不敲
 *  （与 motionCeremony 的视觉分层同口径）。带泛音的长衰减，是这套音里唯一一记「重」的。 */
function playCeremonySound(): void {
  if (tryGetSettings().pomodoroSound === false) return;
  playSound('ceremony', pomodoroVolume());
}

/** 阶段开始（手动开始/继续）：toast + 提示音 */
function notifyPhaseStarted(phase: Phase): void {
  const d = durations();
  if (phase === 'focus') {
    notice(t('专注开始'), 'success');
  } else if (phase === 'long-break') {
    notice(t('长休息开始：{minutes} 分钟', { minutes: d.longBreakMin }), 'success');
  } else {
    notice(t('休息开始：{minutes} 分钟', { minutes: d.shortBreakMin }), 'success');
  }
  playPhaseSound(phase);
}

/** 暂停（手动）：toast + 提示音（深审 PF3：按阶段取文案——暂停的是休息就说休息，不停留「专注」错相；
 *  状态栏保持通用「已暂停」口径不动，见 statusbar.ts） */
function notifyPaused(): void {
  notice(state.phase === 'focus' ? t('已暂停专注') : t('已暂停休息'), 'pause');
  const s = tryGetSettings();
  if (s.pomodoroSound !== false) playSound('pause', pomodoroVolume());
}

/** 休息阶段标签（专注完成通知里预告下一阶段） */
function breakLabel(phase: Phase, d: Durations): string {
  return phase === 'long-break' ? t('长休息 {minutes} 分钟', { minutes: d.longBreakMin }) : t('休息 {minutes} 分钟', { minutes: d.shortBreakMin });
}

/**
 * forceFocus 拦截提示单源模板（深审 PC3）：同域三出口（toggleFocus 停止 / togglePause / 
 * startFocusForTask 手动暂停）措辞对齐，出口统一指向「番茄钟面板」；paused 变体保留「暂停中」前缀。
 */
function forceFocusHint(paused = false): string {
  return paused ? t('强制专注模式暂停中，请先在番茄钟面板操作') : t('强制专注模式中，请先在番茄钟面板操作');
}

/**
 * 阶段自然完成（tick 驱动）→ toast（完成语义）+ 新阶段开始提示声；skip 无 historyEntry 不通知。
 * 增强包：文案按下一阶段实际是否计时生成（不说「开始专注」却不计时）；
 * 手动流转（autoCycle 关）时挂「开始休息/开始专注」直达动作按钮（core notify action 范式）。
 */
function notifyPhaseComplete(e: Extract<PomodoroEvent, { type: 'phase-completed' }>): void {
  const d = durations();
  // 收工钟：专注完成才敲（休息结束不敲，见 playCeremonySound 注）
  if (e.completedPhase === 'focus') playCeremonySound();
  // 声音 = 新阶段开始提示（听声即知状态，无需打开弹窗）
  playPhaseSound(e.nextPhase);
  // 自动流转（autoCycle/autoSkipBreak）：下一阶段已在计时，toast 只报完成事实
  if (e.autoStarted) {
    if (e.completedPhase === 'focus') {
      notice(e.nextPhase === 'focus' ? t('专注完成：开始下一轮专注') : t('专注完成：{breakLabel}', { breakLabel: breakLabel(e.nextPhase, d) }), 'success');
    } else {
      notice(t('休息结束：开始专注'), 'success');
    }
    return;
  }
  // 手动流转：动作按钮直达开始（6s 停留给足反应窗口；错过也可在弹窗/状态栏手动开始）
  if (e.completedPhase === 'focus') {
    notify(t('专注完成：{breakLabel}', { breakLabel: breakLabel(e.nextPhase, d) }), {
      type: 'success',
      duration: 6000,
      action: { label: t('开始休息'), onClick: () => applyAction('start') },
    });
  } else {
    notify(t('休息结束'), {
      type: 'success',
      duration: 6000,
      action: { label: t('开始专注'), onClick: () => applyAction('start') },
    });
  }
}

/** 提示音音量（0-100，默认最大；旧设置无字段 → 100） */
function pomodoroVolume(): number {
  const v = tryGetSettings().pomodoroVolume;
  return typeof v === 'number' && v >= 0 ? v : 100;
}

/** 剩余秒（运行中按 endTime 实时算；暂停/停止取 remaining；idle 显示满时长） */
function remainingSec(): number {
  if (state.endTime !== null) return Math.max(0, Math.ceil((state.endTime - Date.now()) / 1000));
  if (state.phase === 'idle' && state.remaining === 0) return phaseDurationSec('focus', durations());
  return state.remaining;
}

function fmt(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${pad2(m)}:${pad2(s)}`;
}

/** 柱顶小时数（审查修复批 issue 357：月档按分钟说话——<1h 也以小时计，一位内有效，0 不出柱顶签） */
function hoursLabel(minutes: number): string | null {
  if (!(minutes > 0)) return null;
  const h = minutes / 60;
  return `${h >= 100 ? Math.round(h) : Math.round(h * 10) / 10}h`;
}

/**
 * 统计柱条公共搭建：柱高按 metric 指标归一（max 40px），label 短签 + title 全量；
 * 可选 valueLabel = 柱顶数值文本（审查修复批 issue 357：月档改 minutes 归一 + 柱顶小时数，
 * 旧按 count 归一在「次数少、单次长」的月份柱高失真看不出时长对比）。
 */
function buildStatBars(
  container: HTMLElement,
  rows: Array<{ label: string; title: string; count: number; minutes?: number }>,
  opts: { metric?: 'count' | 'minutes'; valueLabel?: (r: { count: number; minutes?: number }) => string | null } = {}
): void {
  const metric = opts.metric ?? 'count';
  const values = rows.map((r) => (metric === 'minutes' ? (r.minutes ?? 0) : r.count));
  const max = Math.max(1, ...values);
  container.innerHTML = '';
  rows.forEach((r, i) => {
    const bar = document.createElement('div');
    bar.className = 'pomodoro-stat-day';
    bar.title = r.title;
    const col = document.createElement('div');
    col.className = 'pomodoro-stat-col';
    const numText = opts.valueLabel?.(r);
    if (numText) {
      const num = document.createElement('span');
      num.className = 'pomodoro-stat-num';
      num.textContent = numText;
      col.appendChild(num);
    }
    const h = document.createElement('div');
    h.className = 'pomodoro-stat-bar';
    h.style.height = `${Math.max(2, Math.round((values[i] / max) * 40))}px`;
    col.appendChild(h);
    const label = document.createElement('span');
    label.className = 'pomodoro-stat-label';
    label.textContent = r.label;
    col.appendChild(label);
    bar.appendChild(col);
    container.appendChild(bar);
  });
}

/**
 * 历史统计区：今日计数+总分钟 + 统计两档（issue 357）——「近 7 天」明细柱 / 「近 6 月」趋势柱
 * （stats.lastNMonths：归档行 + 当前 7 天明细合成，两源按日不交不重复累计）；
 * 同档同数据跳过重建（防 tick 每秒 DOM churn），档位切换经 setStatMode 清键强制重建，
 * 关弹窗也清键（深审 PF1：重开是全新空骨架，同键早退会留白柱区）。
 * 档位可视态（tab 高亮/hidden/aria-pressed）随重建一并落——mode 变化必清键，早退分支不会漏更新。
 */
let lastStatsKey = '';
function renderStats(): void {
  const now = Date.now();
  const todayEl = document.getElementById('pomodoro-today');
  if (todayEl) {
    const todayText = t('今日 {count} 个 · {minutes} 分钟', { count: todayCount(history, now), minutes: todayMinutes(history, now) });
    if (todayEl.textContent !== todayText) {
      todayEl.textContent = todayText; // 深审 PE1：同值不重写
      motionTodayBlip(todayEl, todayText); // 动效层：计数变化落墨一记
    }
  }
  const weekEl = document.getElementById('pomodoro-week');
  const monthsEl = document.getElementById('pomodoro-months');
  if (!weekEl || !monthsEl) return;
  if (statMode === 'month') {
    const months = lastNMonths(archived, history, now, TREND_MONTHS);
    const key = 'm:' + months.map((m) => `${m.month}:${m.count}:${m.minutes}`).join(',') + `#${archived.length}`;
    if (key === lastStatsKey) return;
    lastStatsKey = key;
    syncStatTabs(false);
    weekEl.hidden = true;
    monthsEl.hidden = false;
    // 深审 PC1（issue 357 接线收尾）：月档按 minutes 归一 + 柱顶小时数签（hoursLabel 此前零消费）——
    // 「次数少、单次长」的月份柱高不再失真；周档维持 count 归一不动（日粒度看次数，title 已含分钟）
    buildStatBars(
      monthsEl,
      months.map((m) => ({
        label: t('{m}月', { m: parseInt(m.month.slice(5, 7), 10) }),
        title: t('{month}：{count} 个 · {minutes} 分钟', { month: m.month, count: m.count, minutes: m.minutes }),
        count: m.count,
        minutes: m.minutes,
      })),
      { metric: 'minutes', valueLabel: (r) => hoursLabel(r.minutes ?? 0) }
    );
    motionStatsIn(monthsEl); // 动效层：柱区接力起立
    return;
  }
  const days = last7Days(history, now);
  const key = 'w:' + days.map((d) => `${d.date}:${d.count}:${d.minutes}`).join(',');
  if (key === lastStatsKey) return;
  lastStatsKey = key;
  syncStatTabs(true);
  weekEl.hidden = false;
  monthsEl.hidden = true;
  buildStatBars(
    weekEl,
    days.map((d) => ({
      label: d.date.slice(8), // DD（完整日期在 title；窄面板不折行）
      title: t('{date}：{count} 个 · {minutes} 分钟', { date: d.date, count: d.count, minutes: d.minutes }),
      count: d.count,
    }))
  );
  motionStatsIn(weekEl); // 动效层：柱区接力起立
}

/** 统计两档 tab 的可视态（高亮类 + aria-pressed，深审 ui P2-2：激活档给读屏非视觉指示） */
function syncStatTabs(weekOn: boolean): void {
  const tabWeek = document.getElementById('pomodoro-stat-tab-week');
  const tabMonth = document.getElementById('pomodoro-stat-tab-month');
  tabWeek?.classList.toggle('pomodoro-stat-tab-on', weekOn);
  tabMonth?.classList.toggle('pomodoro-stat-tab-on', !weekOn);
  tabWeek?.setAttribute('aria-pressed', String(weekOn));
  tabMonth?.setAttribute('aria-pressed', String(!weekOn));
}

/** 统计档位切换（issue 357）：换档即强制重建柱区（lastStatsKey 清空防同键早退）；
 * 呈报#49-PM3：偏好回写插件设置键 pomodoroStatMode——跨重启记住上次档位 */
function setStatMode(mode: 'week' | 'month'): void {
  if (statMode === mode) return;
  statMode = mode;
  lastStatsKey = '';
  (getSettings() as any).pomodoroStatMode = mode;
  void saveSettings();
  render();
}

/* ================= 翻牌机 / 倒数滴答（2026-09-23 特效批，用户拍板采纳 6、11） ================= */

/** 滚动位句柄（惰性一次）与滴答去重位 */
let timeReels: HTMLElement[] | null = null;
let lastBeepRemain = -1;

/**
 * 时间翻牌：可见文本层照旧写 textContent（读屏与既有断言都以它为锚点，不动），
 * 滚动层只把每一位平移到目标数字——只有变化的那位会滚（整分＝分钟位单独滚一格）。
 * 结构惰性建一次（40 个数字 span），此后每帧只写 4 次 transform。
 * 行高走 CSS 变量，不在 TS 里写死像素。
 */
function syncTimeReels(remain: number): void {
  const box = document.getElementById('pomodoro-time-box');
  if (!box) { timeReels = null; return; }
  const layer = box.querySelector<HTMLElement>('.pomodoro-time-reel');
  if (!layer) return;
  box.classList.add('reel-on');
  // 缓存的滚动位必须还在**本次**这个 layer 里：关窗后 DOM 被移除，缓存仍指着旧节点，
  // 重开时新人家的 layer 是空的、而文本层被 .reel-on 隐藏 → 倒计时整个消失（2026-10-30 报障）。
  if (timeReels && timeReels.length && !layer.contains(timeReels[0])) timeReels = null;
  if (!timeReels || timeReels.length === 0) {
    const col = `<span class="pomodoro-rcol"><span class="pomodoro-rinn">${
      Array.from({ length: 10 }, (_, d) => `<span>${d}</span>`).join('')
    }</span></span>`;
    layer.innerHTML = col + col + '<span class="pomodoro-rdot">:</span>' + col + col;
    timeReels = Array.from(layer.querySelectorAll<HTMLElement>('.pomodoro-rinn'));
  }
  const text = `${pad2(Math.floor(remain / 60))}${pad2(remain % 60)}`;
  timeReels.forEach((el, i) => {
    el.style.transform = `translateY(calc(var(--pomodoro-reel-cell) * -${Number(text[i])}))`;
  });
}

/**
 * 倒数滴答：最后十秒每秒一记，随提示音总开关；同一秒不重播（render 可能被别处多调），
 * 离开窗口即复位。暂停/停止不出声。
 */
function tickBeep(remain: number, running: boolean): void {
  if (!running || remain <= 0 || remain > 10) { lastBeepRemain = -1; return; }
  if (remain === lastBeepRemain) return;
  lastBeepRemain = remain;
  const s = tryGetSettings();
  if (s.pomodoroSound === false || s.pomodoroTickSound === false) return;
  playSound('tick', pomodoroVolume());
}

function render(): void {
  const d = durations();
  const remain = remainingSec();
  // 状态栏不依赖弹窗存在（关闭后继续每秒刷新）
  syncPomodoroStatusBar(state, remain);
  if (!maskEl) return;
  const total = phaseDurationSec(state.phase === 'idle' ? 'focus' : state.phase, d);
  // 环形进度：剩余比例 → dashoffset（dasharray 恒为周长，offset=C*remain/total）；
  // 深审 PF6：会话进行中改小时长会让 total < remain（progress 参负）——钳制到 [0,1]，
  // 防 dashoffset 超出周长出 1s 可见卷绕错位弧段（本阶段结束自愈的视觉毛刺）
  const C = 2 * Math.PI * 52;
  const progress = total > 0 ? Math.min(1, Math.max(0, 1 - remain / total)) : 1;
  const circle = document.getElementById('pomodoro-ring-progress') as SVGElement | null;
  if (circle) {
    circle.setAttribute('stroke-dasharray', String(C));
    circle.setAttribute('stroke-dashoffset', String(C * (1 - progress)));
  }
  // 动效层：环头光点骑环随行（进行中且环已有进度才显）
  motionRingHead(document.getElementById('pomodoro-ring-svg'), progress, state.endTime !== null && progress > 0.002);
  const phaseEl = document.getElementById('pomodoro-phase');
  if (phaseEl) {
    const label = phaseLabel(state.phase);
    // 同文案跳过重建（render 每秒跑；idle 需重建 icon span，纯文本直接换）
    if (phaseEl.dataset.label !== label) {
      phaseEl.dataset.label = label;
      phaseEl.innerHTML = '';
      if (state.phase === 'idle') {
        const ic = document.createElement('span');
        ic.className = 'pomodoro-phase-icon';
        setIcon(ic, 'timer'); // lucide timer（替代旧 🍅 emoji，UI 手册禁 emoji 图标）
        phaseEl.appendChild(ic);
        phaseEl.appendChild(document.createTextNode(label));
      } else {
        phaseEl.textContent = label;
      }
      motionPhaseLabelSwap(phaseEl); // 动效层：阶段文案换字
    }
  }
  renderCycleDots(d);
  renderTaskLine();
  const timeEl = document.getElementById('pomodoro-time');
  if (timeEl) {
    timeEl.textContent = fmt(remain);
    motionTimeTick(timeEl, remain, state.endTime !== null); // 动效层：大跳揭新 / 整分脉冲
  }
  syncTimeReels(remain); // 翻牌机：滚动位跟随（文本层不动，仍是读屏与断言的锚点）
  tickBeep(remain, state.endTime !== null); // 倒数滴答：最后十秒每秒一记（随声音总开关）
  renderStats();
  updateButtons();
  applySkinClass(); // 面板主题随设置走（设置面板改主题后下一次 render 即生效）
  // 动效层：相位氛围单点（专注呼吸 / 休息渐暗 / 暂停凝滞 / 待发亮息；签名变更才动）
  motionPhaseSync(document.getElementById('pomodoro-popup'), state.phase, state.endTime !== null, state.paused);
  // 动效层：进度四味（紧迫色移 / 渐变流光 / 倒数放大 / 色温漂移；每帧写终值，不设签名）
  // running 传「在走且没 paused」——暂停＝凝滞，渐变不再空转（setFlowPlay）
  motionProgressFx(
    document.getElementById('pomodoro-popup'),
    remain,
    total,
    state.phase,
    state.endTime !== null && !state.paused,
  );
}

/** 本轮循环位置：N 个 6px 方点，已完成填 accent 色（替代旧「专注 2/4」文字小字） */
function renderCycleDots(d: Durations): void {
  const cycleEl = document.getElementById('pomodoro-cycle');
  if (!cycleEl) return;
  const total = Math.max(1, d.longBreakInterval);
  if (cycleEl.childElementCount !== total) {
    cycleEl.innerHTML = '';
    for (let i = 0; i < total; i++) {
      const dot = document.createElement('span');
      dot.className = 'pomodoro-cycle-dot';
      cycleEl.appendChild(dot);
    }
  }
  Array.from(cycleEl.children).forEach((dot, i) => {
    const want = 'pomodoro-cycle-dot' + (i < state.cycleFocusCount ? ' pomodoro-cycle-dot-on' : '');
    if ((dot as HTMLElement).className !== want) (dot as HTMLElement).className = want; // 深审 PE1：同值不重写
  });
  motionCycleDots(cycleEl, state.cycleFocusCount); // 动效层：点亮 / 级联释放
}

/** 当前专注任务行（备忘录「专注这个」联动）：有归属显示标题（超长省略 + title 全文），无归属收起 */
function renderTaskLine(): void {
  const taskEl = document.getElementById('pomodoro-task');
  if (!taskEl) return;
  if (state.task) {
    if (taskEl.textContent !== state.task) taskEl.textContent = state.task;
    if (taskEl.title !== state.task) taskEl.title = state.task; // 深审 PE1：title 同值不重写
  } else {
    // 深审 PE1：负分支（无归属居多）同值短路，免每秒 textContent=''+removeAttribute 空转
    if (taskEl.textContent !== '') taskEl.textContent = '';
    if (taskEl.hasAttribute('title')) taskEl.removeAttribute('title');
  }
  motionTaskLine(taskEl, !!state.task); // 动效层：任务名落名轻揭
}

/** 按钮态渲染（render 内部抽取） */
function updateButtons(): void {
  const startBtn = document.getElementById('pomodoro-btn-start') as HTMLButtonElement | null;
  if (!startBtn) return;
  const running = state.endTime !== null;
  const wantStart = running ? t('暂停') : state.paused ? t('继续') : t('开始');
  if (startBtn.textContent !== wantStart) startBtn.textContent = wantStart; // 深审 PE1：运行中恒「暂停」，同值不重写
  const locked = options().forceFocus && state.phase === 'focus' && (running || state.paused);
  // 遗留数据兼容：pausedBy='autopause' 是旧版「后台自动暂停」（2026-09-23 退役）写入的冻结来源标记。
  // 本版不再写入，但旧 vault 里可能仍留着这种冻结态——不放行会让 forceFocus 下三个按钮全禁用（P1-4 死锁）；
  // 手动暂停（无此标记，含旧数据）维持锁定。
  const startLocked = locked && !(state.paused && state.pausedBy === 'autopause');
  startBtn.disabled = startLocked;
  const resetBtn = document.getElementById('pomodoro-btn-reset') as HTMLButtonElement | null;
  const skipBtn = document.getElementById('pomodoro-btn-skip') as HTMLButtonElement | null;
  if (resetBtn) {
    resetBtn.disabled = locked;
    // 二次确认态：按钮自己变成确认条（警示色 + 「再点一次·重置」），三秒不点自动退回
    const armed = armedBtn === 'reset';
    const want = armed ? t('确认') : t('重置');
    if (resetBtn.textContent !== want) resetBtn.textContent = want;
    resetBtn.classList.toggle('pomodoro-btn-armed', armed);
    resetBtn.title = armed ? t('再点一次即重置本阶段（进度作废）') : t('重置本阶段');
  }
  // 深审 PE3：空闲态没有可跳过的阶段（跳的是当前阶段）——禁用，防一键落「短休息待开始」
  // 意外态且 phase-completed 事件静默落盘（重启后仍是意外态）；命令链 skipBreak 的 warning 口径不变
  if (skipBtn) {
    skipBtn.disabled = locked || state.phase === 'idle';
    const armed = armedBtn === 'skip';
    const want = armed ? t('确认') : t('跳过');
    if (skipBtn.textContent !== want) skipBtn.textContent = want;
    skipBtn.classList.toggle('pomodoro-btn-armed', armed);
    skipBtn.title = armed ? t('再点一次即跳过本阶段（不计入历史）') : t('跳过本阶段');
  }
}

/** 状态变更统一入口：transition → 落盘（完成事件）→ 通知/声音 → tick 生命周期 → 渲染 */
function applyAction(action: PomodoroAction): void {
  const prev = state;
  const r = transition(state, action, Date.now(), durations(), options());
  state = r.state;
  if (r.event.type === 'started') notifyPhaseStarted(r.event.phase);
  if (r.event.type === 'phase-completed') {
    if (r.event.historyEntry) history = history.concat(r.event.historyEntry);
    // 仅自然完成（tick 驱动）通知+响；skip（手动）静默
    if (action === 'tick') notifyPhaseComplete(r.event);
    // 番茄钟观察（ticket 080 改域事件派发）：专注自然完成（写 history 路径）才发事件给 smartcat。
    // historyEntry 仅 focus 自然完成产生（skip/休息完成天然排除），start/pause/reset 无本事件；
    // 不随 action === 'tick' 条件写死——以 historyEntry 存在判断（兼容冻结：只加通知挂点）。
    if (r.event.completedPhase === 'focus' && r.event.historyEntry) {
      emitDomainEvent('pomodoro', { kind: 'focus-done', minutes: durations().workMin });
    }
  }
  // 暂停生效（含手动；forceFocus 下 transition 返回 none 不触发）才通知+响
  if (action === 'pause' && state.paused) notifyPaused();
  // 落盘：事件非 none（阶段完成/开始），或手动暂停生效（暂停态应持久化；手动暂停不带来源标记，
  // forceFocus 下重启后 locked 判定维持锁定），或重置/停止生效（F11：reset 恒返回
  // none 事件，不落盘会旧计时复活重启后弹「番茄钟继续」；forceFocus 拦下的 reset 同引用不写）
  if (r.event.type !== 'none' || (action === 'pause' && state.paused) || (action === 'reset' && r.state !== prev)) void save();
  // 动效层一次性挂点（表现层，不影响状态语义；氛围差异由 render 尾的 motionPhaseSync 管）：
  const popupEl = document.getElementById('pomodoro-popup');
  const ringSvg = document.getElementById('pomodoro-ring-svg');
  if (r.event.type === 'started') {
    motionIgnite(popupEl, prev.endTime === null && !prev.paused); // 全新开始＝点火全套，继续＝轻落
  }
  // 收工仪式仅自然完成（tick 驱动）出演；skip 是作废，翻页过场即可，不配仪式
  if (r.event.type === 'phase-completed' && action === 'tick') {
    motionCeremony(popupEl, ringSvg, r.event.completedPhase);
  }
  if (action === 'skip') motionSkipWhoosh(popupEl);
  if (action === 'reset' && r.state !== prev) motionRewind(popupEl);
  ensureTick();
  render();
  /* 跨插件联动：只在外在可见状态变化时广播（每秒 tick 不滥发），工作台据此即时刷新 */
  if (r.event.type !== 'none' || prev.phase !== state.phase || prev.paused !== state.paused) {
    broadcastExternalChange('bz', 'pomodoro');
  }
}

function onTick(): void {
  applyAction('tick');
}

/** tick 生命周期：主计时进行中才轮询（节省资源） */
function ensureTick(): void {
  const needsTick = state.endTime !== null;
  if (needsTick && timerId === null) {
    timerId = window.setInterval(onTick, 1000);
  } else if (!needsTick && timerId !== null) {
    window.clearInterval(timerId);
    timerId = null;
  }
}

async function save(): Promise<void> {
  // F13 保留窗裁剪 + issue 357 周归档：离开窗口的明细先按自然周归档（幂等合并）再落盘，
  // 「history 只留 7 天明细」拍板不变；归档随同一次 save 原子落账（空数组不落键）。
  // 审查修复批（issue 357）：先落盘成功再改内存态——失败不裁不归档（内存保留全量明细，
  // 下次 save 自动重试归档），消除「内存已裁盘上未裁 → 重载重复入账」窗口；catch 消化
  // 落盘失败，void save() 调用链不再挂 unhandled rejection。
  const trimmed = trimWithArchive(history, archived, Date.now());
  try {
    if (dataManager) await dataManager.save({ version: 1, state, history: trimmed.history, ...(trimmed.archived.length ? { archived: trimmed.archived } : {}) });
  } catch (e: unknown) {
    console.error('番茄钟数据保存失败:', e);
    // 保存失败提示收编 core 单源（review-deep 一致#3）；深审 PF5 顺带（效率线）：挂「重试」出口
    // （notifyActionError onRetry 范式）——「下次保存会自动补写」承诺由先落盘后改内存态的顺序兑现，
    // 失败不裁不归档，重试/下次 save 自动重试归档
    notifyActionError(e, t('保存番茄钟数据'), { onRetry: () => void save() });
    return;
  }
  // 深审 PA-3：unload 落在写盘 await 期间（disposed 已置位）→ 后半段不再写回内存态
  //（此时 history/archived 已被 unload 重置，写回即脏值；出口本封闭，这里掐断源头）
  if (disposed) return;
  history = trimmed.history;
  archived = trimmed.archived;
}

/** 首次打开：load + 主倒计时超时恢复（静默；ticket 62 不补算——超时即回空闲） */
async function initData(): Promise<void> {
  const data = await dataManager!.load();
  statMode = statModePref(); // 呈报#49-PM3：装载档位偏好（重启后仍进上次的统计档）
  const r = recover(data.state, data.history, Date.now(), durations(), options());
  state = r.state;
  // F13：装载即裁剪；issue 357 被裁明细按周归档进内存（旧文件无 archived 段照常工作，首周起算）
  const trimmed = trimWithArchive(r.history, data.archived, Date.now());
  history = trimmed.history;
  archived = trimmed.archived;
  // 主番茄钟超时回空闲（endTime 从有到无）→ 落盘
  const mainChanged = data.state.endTime !== null && r.state.endTime === null;
  // issue 357：归档有增量也立即固化——防「内存已裁剪归档、盘上未裁」的窗口期里二次装载重复入账
  const archivedChanged = JSON.stringify(data.archived ?? []) !== JSON.stringify(archived);
  if (mainChanged || archivedChanged) await dataManager!.save({ version: 1, state, history, ...(archived.length ? { archived } : {}) });
  loaded = true;
}

/** 外观组主题行 options（issue 246 / ADR-0199）：内置首套 + 已就绪远端皮肤（清单顺序）。
 *  **必须是函数**——就绪表在启动同步后才填充，模块级常量会冻在「只有番茄」那一刻。 */
function skinThemeOptions() {
  return skinPackOptions(
    'pomodoro',
    POMODORO_SKIN_THEMES.filter((th) => th.value === DEFAULT_POMODORO_SKIN_THEME).map((th) => ({
      value: th.value,
      label: t(th.label),
      layout: 'default',
      prevClass: `bz-sp-prev-pomo-${th.value}`,
    })),
  );
}

/** 番茄钟设置 schema（ticket 131；ADR-0064）：时间方案/行为/移动端三组，置于模块顶层供文案 lint 直接引用。
 *  消费方 = 设置面板全域 schema（src/settings-panel/ui.ts）——面板右上角 ⚙ 设置钮已移除
 *  （2026-09-11 用户拍板，设置入口归设置面板），其 onChange 回调仍驱动域内 render() 重绘主面板；
 *  声音提醒沿用缺省开语义（键缺失视为开，非键直绑的 === true 口径）。 */
export function pomodoroSettingsSchema(): SettingsSchema {
  // 缺省开语义（旧数据无键视为开）：原 toggleSetting get 口径，键直绑 === true 会翻转初始显示
  const soundToggle = {
    get: () => (tryGetSettings() as any).pomodoroSound !== false,
    set: (v: boolean) => {
      (getSettings() as any).pomodoroSound = v;
    },
    save: () => saveSettings(),
  } as const;
  // 倒数滴答独立成键（2026-09-23 特效批）：它是「每秒一记」，与每阶段一次的提示音不同——
  // 想留钟声但嫌滴答烦时，得能单独关掉。缺省开语义同 soundToggle（旧数据无键视为开）。
  const tickToggle = {
    get: () => (tryGetSettings() as any).pomodoroTickSound !== false,
    set: (v: boolean) => {
      (getSettings() as any).pomodoroTickSound = v;
    },
    save: () => saveSettings(),
  } as const;
  return {
    groups: [
      {
        // 外观组（issue 246 占位单卡）：布局/主题各一档，域 UI 消费待皮肤设计时接入
        icon: 'palette',
        name: t('外观'),
        rows: [
          {
            type: 'choiceCards', name: t('面板布局'), binding: { key: 'pomodoroSkin' },
            options: [{ value: 'default', label: t('计时盘'), prevClass: 'bz-sp-prev-panel' }],
            // 配套回落（issue 246 a2 口径：不建 layoutPairMap）：换布局后若当前主题不属于
            // 新布局的配套（layout 不符）→ 回落第一个适配主题（无适配主题则兜底第一项），
            // 防「布局换了主题还挂旧皮」
            onChange: () => {
              const s = tryGetSettings() as any;
              const cur = String(s.pomodoroSkinTheme ?? '');
              const opts = skinThemeOptions();
              const fit = opts.filter((o) => o.layout === s.pomodoroSkin);
              if (!fit.some((o) => o.value === cur)) {
                s.pomodoroSkinTheme = (fit[0] ?? opts[0]).value;
                saveSettings();
              }
              render();
            },
          },
          // 面板主题：内置首套「番茄」+ 远端九套（就绪表见 core/skin-pack，ADR-0199；
          // 每套亮/暗两版，CSS 侧同名落皮）；onChange 驱动 render() 重挂皮肤类——
          // 设置面板关着弹窗换肤也要即时生效（评审 c1）
          { type: 'choiceCards', name: t('面板主题'), binding: { key: 'pomodoroSkinTheme' }, layoutKey: 'pomodoroSkin', options: skinThemeOptions(), onChange: () => render() },
        ],
      },
      {
        icon: 'timer',
        name: t('时间方案'),
        rows: [
          {
            type: 'select',
            name: t('预设方案'),
            desc: t('选择现成的工作与休息时长组合'),
            binding: { key: 'pomodoroPreset' },
            options: [
              ...Object.entries(PRESETS).map(([id, p]) => ({
                value: id,
                label: t('{label}（{work}/{short}/{long}）', { label: t(p.label), work: p.workMin, short: p.shortBreakMin, long: p.longBreakMin }),
              })),
              { value: CUSTOM_PRESET_ID, label: t('自定义') },
            ],
            onChange: () => render(),
          },
          {
            type: 'number',
            name: t('工作时长'),
            desc: t('自定义方案的工作阶段分钟数'),
            binding: numStrBinding('pomodoroWorkMin', 25),
            min: 1,
            max: 120,
            step: 1,
            visibleWhen: (s) => s.pomodoroPreset === CUSTOM_PRESET_ID,
            onChange: () => render(),
          },
          {
            type: 'number',
            name: t('短休息时长'),
            desc: t('自定义方案的短休息分钟数'),
            binding: numStrBinding('pomodoroShortBreakMin', 5),
            min: 1,
            max: 60,
            step: 1,
            visibleWhen: (s) => s.pomodoroPreset === CUSTOM_PRESET_ID,
            onChange: () => render(),
          },
          {
            type: 'number',
            name: t('长休息时长'),
            desc: t('自定义方案的长休息分钟数'),
            binding: numStrBinding('pomodoroLongBreakMin', 15),
            min: 1,
            max: 60,
            step: 1,
            visibleWhen: (s) => s.pomodoroPreset === CUSTOM_PRESET_ID,
            onChange: () => render(),
          },
          { type: 'number', name: t('长休息间隔'), desc: t('每隔几个专注进入一次长休息'), binding: numStrBinding('pomodoroLongBreakInterval', 4), min: 1, max: 20, step: 1, onChange: () => render() },
        ],
      },
      {
        icon: 'sliders-horizontal',
        name: t('行为'),
        rows: [
          { type: 'toggle', name: t('强制专注模式'), desc: t('专注进行中无法暂停跳过或重置'),
            help:
              t('专注进行中 pause、重置、跳过三个动作被状态机直接拦下，按钮与命令面板里的同名操作同挡；未开始时可正常启动，不阻止开始。') +
              '',
            binding: { key: 'pomodoroForceFocus' }, onChange: () => render() },
          { type: 'toggle', name: t('自动循环'), desc: t('阶段结束后自动开始下一阶段'), binding: { key: 'pomodoroAutoCycle' }, onChange: () => render() },
          { type: 'toggle', name: t('自动跳过休息'), desc: t('专注结束后直接进入下一个专注'), binding: { key: 'pomodoroAutoSkipBreak' }, onChange: () => render() },
          { type: 'toggle', name: t('声音提醒'), desc: t('阶段切换时播放提示音'), binding: soundToggle, onChange: () => render() },
          { type: 'toggle', name: t('倒数滴答'), desc: t('倒计时最后十秒的轻响'), binding: tickToggle, onChange: () => render() },
          // 提示音音量 + 「试听」：行内附加按钮（actions，渲染器统一实现——custom 插槽已退役）
          { type: 'slider', name: t('提示音音量'), desc: t('提示音的音量大小'),
            binding: { get: () => (tryGetSettings() as any).pomodoroVolume ?? 100, set: (v) => { (getSettings() as any).pomodoroVolume = v; }, save: () => saveSettings() },
            min: 0, max: 100, step: 5,
            actions: [{ text: t('试听'), onClick: () => playSound('focus-start', (tryGetSettings() as any).pomodoroVolume ?? 100) }] },
          {
            type: 'select',
            name: t('打开时恢复方式'),
            desc: t('启动遇倒计时的处理方式'),
            help:
              t('插件启动时遇到未走完的倒计时：background＝后台继续（默认），静默接着走；popup＝自动弹出计时盘。') +
              '',
            binding: { key: 'pomodoroRestoreMode' },
            options: [
              { value: 'background', label: t('后台继续') },
              { value: 'popup', label: t('自动弹窗') },
            ],
          },
        ],
      },
    ],
  };
}

function bindEvents(): void {
  const startBtn = document.getElementById('pomodoro-btn-start')!;
  startBtn.addEventListener('click', () => {
    if (armedBtn !== null) disarmConfirm(); // 点了主按钮即撤销待确认（避免误触连击）
    applyAction(state.paused ? 'resume' : state.endTime !== null ? 'pause' : 'start');
  });
  // 2026-09-24 拍板：重置 / 跳过 都不再弹确认框，改按钮内二次确认（见 confirmOrRun 块注）
  document.getElementById('pomodoro-btn-reset')!.addEventListener('click', () => resetWithConfirm());
  // 深审 PE3：updateButtons 已对 idle 禁用跳过；此处守卫双保险（防程序化触发绕过 disabled）
  document.getElementById('pomodoro-btn-skip')!.addEventListener('click', () => {
    if (state.phase === 'idle') return;
    skipWithConfirm();
  });
  // 统计两档切换（issue 357）：近 7 天明细 / 近 6 月趋势
  document.getElementById('pomodoro-stat-tab-week')?.addEventListener('click', () => setStatMode('week'));
  document.getElementById('pomodoro-stat-tab-month')?.addEventListener('click', () => setStatMode('month'));
  const popup = document.getElementById('pomodoro-popup')!;
  // 深审 PE2：点内容区（环形图/时间等无 tabindex 子元素）焦点落 body → Space 静默失效；
  // 点击即把焦点收回面板。按钮自身点击不抢焦点（保留按钮聚焦的原生键盘激活语义，防 Space 双触发口径被绕开）
  popup.addEventListener('click', (e) => {
    const tg = e.target as HTMLElement;
    if (tg.closest('button, input, textarea, select, [contenteditable]')) return;
    popup.focus();
  });
  // Space 键切换开始/暂停（面板聚焦时；按钮聚焦走原生 Space 激活避免双触发，输入类控件跳过）
  popup.addEventListener('keydown', (e) => {
    if (e.key !== ' ') return;
    const tg = e.target as HTMLElement;
    const tag = tg.tagName;
    if (tag === 'BUTTON' || tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tg.isContentEditable) return;
    e.preventDefault(); // 防页面滚动（Space 默认行为）
    applyAction(state.paused ? 'resume' : state.endTime !== null ? 'pause' : 'start');
  });
}

/**
 * ==================== 按钮内二次确认（2026-09-24 拍板：替代确认弹窗） ====================
 *
 * 「重置 / 跳过」都是作废当前进度的危险动作，原先弹 core flow-dialog 确认——但那层弹窗不吃
 * 番茄钟皮肤（通用壳配色，风格化不一致），且打断感重。改为**按钮自身变成二次确认态**：
 * 第一次点 → 按钮染警示色、文案改「再点一次·重置」；三秒内再点才真正执行；超时 / 点了别的
 * 按钮 / 关面板即自动解除。焦点与回车不再被弹窗劫持。
 */

/** 已 armed 的按钮（null = 无）；一次只可能有一个在等确认 */
let armedBtn: 'reset' | 'skip' | null = null;
/** armed 期间的「点别处即解除」监听（捕获阶段；句柄留存便于精确摘除） */
let armedOutside: ((e: MouseEvent) => void) | null = null;

function disarmConfirm(): void {
  if (armedOutside) { document.removeEventListener('click', armedOutside, true); armedOutside = null; }
  armedBtn = null;
  updateButtons();
}

/** 第一次点 → 按钮变「确认？」；再点 → 执行；点别处 → 解除。一律先问，不看有无进度 */
function confirmOrRun(kind: 'reset' | 'skip', run: () => void): void {
  if (armedBtn === kind) { disarmConfirm(); run(); return; }
  if (armedBtn !== null) disarmConfirm(); // 改点另一个按钮：前一个确认态作废
  armedBtn = kind;
  updateButtons();
  const btn = document.getElementById(kind === 'reset' ? 'pomodoro-btn-reset' : 'pomodoro-btn-skip');
  armedOutside = (e: MouseEvent) => {
    const tg = e.target as Node | null;
    if (btn && tg && btn.contains(tg)) return; // 点自己 = 执行（由按钮自身的 click 处理）
    disarmConfirm(); // 点别处 = 撤销待确认
  };
  document.addEventListener('click', armedOutside, true);
}

function resetWithConfirm(): void {
  confirmOrRun('reset', () => applyAction('reset'));
}

function skipWithConfirm(): void {
  confirmOrRun('skip', () => applyAction('skip'));
}

function buildDOM(): void {
  const mask = document.createElement('div');
  mask.id = 'pomodoro-mask';
  mask.className = 'bz-overlay-mask'; // issue 365：遮罩底/blur 收编 core 单源（域 CSS 仅覆写 padding 归零）
  // 层级 = ADR-0067 JS allocZ 动态发号（见下方 mask.style.zIndex，创建即显示即发号）；
  // 样式源禁持静态 z-index 档（守卫：ui.test「遮罩 z 动态发号（JS），样式源不再持有静态档」）
  mask.innerHTML = popupShellHtml();
  mask.style.zIndex = String(allocZ());
  document.body.appendChild(mask);
  maskEl = mask;
  // 点击遮罩本身关闭（弹窗内部点击不关闭）——计时后台继续；判据走 bindMaskDismiss 防跨元素松手误关
  bindMaskDismiss(mask, closePomodoro);
  // 层 id 随 core 样板带域前缀（深审 PC4：'bz-<域>' 约定，仅判重用）
  escHandle = escManager.register('bz-pomodoro', {
    isVisible: () => maskEl !== null,
    close: closePomodoro,
  });
  bindEvents();
  // 动效层：按钮按压反馈 + 入席编排（先于 render——编排目标在骨架里已就位，内容随后即落；
  // 相位氛围由 render 尾的 motionPhaseSync 在全新 DOM 上首轮应用）
  motionBindButtons(mask);
  motionPanelOpen(mask, state.endTime === null && !state.paused);
  render();
  // 面板聚焦（tabindex=-1）：打开即可用 Space 切换开始/暂停。
  // 呈报#13 F3+H3 升级为全域范式单源：trapPanelFocus = 容器入焦 + Tab 圈闭（焦点管理收编 core）
  const panel = document.getElementById('pomodoro-popup');
  if (panel) trapPanelFocus(panel);
}

/** 共享初始化 in-flight（P3）：ensurePomodoro 与 openPomodoro 并发调用只跑一次 initData */
let initInflight: Promise<void> | null = null;
function initDataOnce(): Promise<void> {
  if (loaded) return Promise.resolve();
  initInflight ??= initData().finally(() => {
    initInflight = null;
  });
  return initInflight;
}

/** 打开弹窗（幂等：已存在则仅确保显示；未加载先 load+recover）。
 *  初始化窗口内并发调用复用同一 in-flight Promise，杜绝双遮罩（P2）与双读盘（P3）。 */
let openInflight: Promise<void> | null = null;
export async function openPomodoro(app: App): Promise<void> {
  appRef = app;
  disposed = false; // 深审 UI P3-2：入口清位（卸载后再打开 = 新会话）
  if (!dataManager) dataManager = new PomodoroDataManager(app);
  if (!maskEl) {
    openInflight ??= (async () => {
      await initDataOnce(); // 与 ensurePomodoro 共享 in-flight（并发只跑一次 load+recover）
      if (disposed) return; // 深审 UI P3-2：打开在途时卸载 → 不再 buildDOM/ensureTick（防弹窗复活 + interval 泄漏）
      buildDOM();
      ensureTick(); // 恢复/首次打开时若在倒计时，启动轮询继续走（修复：恢复后不 tick 的 bug）
    })();
    try {
      await openInflight;
    } catch (e: unknown) {
      // 深审 PF5：load 失败不再裸抛（main.ts 命令回调 / statusbar .then 均无 catch——原样挂
      // unhandled rejection 且零提示）；错误 toast 挂「重试」出口，弹窗保持未建（maskEl 为 null）
      console.error('番茄钟打开失败:', e);
      notifyActionError(e, t('打开番茄钟'), { onRetry: () => void openPomodoro(app) });
      return;
    } finally {
      openInflight = null;
    }
  }
  // 顶距工具类无条件挂载：移动端统一避让 Obsidian 头部安全区（components.css 统一档）
  const popupEl = maskEl ? (maskEl.querySelector('#pomodoro-popup') as HTMLElement) : null;
  popupEl?.classList.add('bz-panel-mtop');
}

/** 插件启动恢复（main.ts onLayoutReady 调用）：load+recover+落盘；正在倒计时 → 后台 tick 继续 + 弹恢复通知；popup 模式自动弹窗 */
export async function ensurePomodoro(app: App): Promise<void> {
  appRef = app;
  disposed = false; // 深审 UI P3-2：入口清位（卸载后再初始化 = 新会话）
  if (!dataManager) dataManager = new PomodoroDataManager(app);
  if (!loaded) {
    try {
      await initDataOnce(); // 与 openPomodoro 共享 in-flight（并发只跑一次 load+recover）
    } catch (e: unknown) {
      // 深审 PF5：load 失败吞错记日志（不再挂 unhandled rejection）；命令链调用方经下方
      // `if (!loaded)` 守卫早退——不在空内存态上继续（防误开新会话 save 覆盖盘上数据）
      console.error('番茄钟数据加载失败:', e);
      notifyActionError(e, t('加载番茄钟数据'), { onRetry: () => void ensurePomodoro(app) });
      return;
    }
    if (disposed) return; // 深审 UI P3-2：卸载竞态——在途链不再做恢复副作用
    // 深审 PA-2：并发重入共享同一 in-flight，`loaded` 置位挡不住已在块内的第二个调用者——
    // 恢复通知等派生副作用收进「每会话一次」护栏（recoveryNotified，unloadPomodoro 复位）
    if (state.endTime !== null && !recoveryNotified) {
      recoveryNotified = true;
      ensureTick(); // 后台继续（无弹窗时 render 只同步状态栏）
      render();
      // 恢复继续 → 弹通知（阶段 + 剩余）；暂停态（endTime 为 null）不弹
      const remainSec = Math.max(0, Math.ceil((state.endTime - Date.now()) / 1000));
      notice(t('番茄钟继续：{phase}，还剩 {remain}', { phase: phaseText(state.phase, state.cycleFocusCount, durations()), remain: fmt(remainSec) }));
      const s = tryGetSettings();
      if (s.pomodoroRestoreMode === 'popup') void openPomodoro(app);
    }
  }
}

/**
 * 关闭弹窗：移除 DOM，计时后台继续（tick 常驻）。
 * 动效层：默认先演 200ms 离席尾奏再移除（immediate=true 卸载路径同步移除，绝不让 DOM 晚走）；
 * 无动画宿主（jsdom）/ 评审 RM 同步收口——行为与今天完全一致。
 */
export function closePomodoro(immediate = false): void {
  if (armedBtn !== null) disarmConfirm(); // 关面板即解除待确认（摘掉全局监听）
  if (maskEl) {
    const el = maskEl;
    maskEl = null;
    motionPanelClose(el, () => el.remove(), immediate);
  }
  if (escHandle) {
    escHandle.unregister();
    escHandle = null;
  }
  // 深审 PF1：重开时 render.ts 骨架是全新空容器，不清键则 renderStats 同键早退 → 柱区空白
  //（与 setStatMode/unloadPomodoro 的清键点对齐）
  lastStatsKey = '';
  // 同 PF1 口径：翻牌机的滚动位缓存的是**上一个** DOM 的节点，重开时必须在新建骨架里重建，
  // 否则 .reel-on 把文本层藏了、滚动层却是空的（倒计时数字整个不见了）
  timeReels = null;
}

/**
 * 备忘录「专注这个」联动入口：直接开始一个专注番茄并把归属记到该备忘录（最小实现：只传任务标题）。
 * - 休息中（计时/暂停）→ 先跳过休息（skip 不记历史）再开始专注；
 * - 已有专注（计时中或暂停中）→ 不重启，提示后返回（深审 PF4 定稿口径 a：暂停态也是「已有会话」，
 *   不再静默续跑旧会话并改归属——与「已有专注计时中不重启」语义连续，兑现头注「直接开始一个专注」承诺；
 *   期间自然完成的旧会话仍归属旧任务，颗粒不旁落）；
 * - forceFocus 手动暂停维持与开始按钮同一锁定口径（P1-4：旧版后台冻结的遗留态可由面板继续按钮解冻，无死锁出口）；
 * - 归属随状态持久化，专注自然完成写入 history.task 后清除（skip 作废归属）。
 */
export async function startFocusForTask(app: App, taskTitle: string): Promise<void> {
  await ensurePomodoro(app);
  if (!loaded) return; // 深审 PF5：加载失败（ensurePomodoro 已报错带重试）→ 不在空内存态上开新会话
  const o = options();
  const d = durations();
  // 休息阶段（运行/暂停/停止）：跳过休息直接进专注（skip 静默；状态变化即落盘——后续可能提前 return）
  if (state.phase === 'short-break' || state.phase === 'long-break') {
    state = transition(state, 'skip', Date.now(), d, o).state;
    void save();
    render();
  }
  if (state.endTime !== null) {
    notice(t('已有专注计时中，本次不重复开始'), 'warning');
    return;
  }
  // 深审 PF4：暂停中的专注同样视为「已有会话」，提示后返回；forceFocus 手动暂停沿用同域拦截文案
  // （forceFocusHint 单源，出口指向番茄钟面板）。pausedBy 判据同 updateButtons：旧版后台冻结的遗留态
  // 不算「手动暂停」，不套 forceFocus 拦截文案（否则它指向的「去面板继续」在旧数据下被锁死）。
  if (state.paused) {
    notice(o.forceFocus && state.pausedBy !== 'autopause' ? forceFocusHint(true) : t('已有专注暂停中，本次不重复开始'), 'warning');
    return;
  }
  state = { ...state, task: taskTitle };
  applyAction('start'); // 内含通知/落盘/tick 生命周期/渲染（弹窗与状态栏的任务名同步刷新）
}

/**
 * 是否处于「专注进行中」（计时中或暂停中）——只读内存态，**无副作用**（不加载数据、不触发恢复/通知）。
 * 消费方：toggleFocus 等番茄钟内部调用。
 * 布尔口径**从相位单源推导**（core/pomodoro-phase.isFocusingPhase，与相位唯一产出方同源）；
 * 原始 state → 相位的唯一翻译点是 menuPhase（插件启动即 ensurePomodoro，
 * 调用前也会先 ensurePomodoro 兜底，原型/竞态时也拿得到真实相位）。
 */
export function isFocusing(): boolean {
  return isFocusingPhase(menuPhase());
}

/** 跨插件联动（bz home 工作台）：番茄钟内存实时快照，不读盘、无副作用 */
export interface PomodoroLiveState {
  phase: Phase;
  paused: boolean;
  endTime: number | null;
  /** 当前阶段剩余秒（计时中按 endTime 现算；暂停取冻结值；空闲给整段专注时长） */
  leftSec: number;
  /** 当前阶段整段时长（秒） */
  totalSec: number;
  cycleFocusCount: number;
  task: string;
  workMin: number;
  shortBreakMin: number;
  longBreakMin: number;
  longBreakInterval: number;
  todayCount: number;
  todayMinutes: number;
  loaded: boolean;
}

export function pomodoroLiveSnapshot(now = Date.now()): PomodoroLiveState {
  const d = durations();
  /* reset 后 state.phase 仍留着 focus / 休息名，但 endTime 为 null 且未暂停 = 空闲
     （与 menuPhase 同口径）；对外统一报 idle，否则工作台会显示「专注中/暂停」 */
  const rawPhase = state.phase;
  const phase = rawPhase === 'focus' && state.endTime === null && !state.paused ? 'idle' : rawPhase;
  const totalSec = phaseDurationSec(phase === 'idle' ? 'focus' : phase, d);
  const leftSec = state.endTime !== null
    ? Math.max(0, Math.ceil((state.endTime - now) / 1000))
    : (phase === 'idle' ? d.workMin * 60 : Math.max(0, Math.round(state.remaining)));
  return {
    phase,
    paused: state.paused,
    endTime: state.endTime,
    leftSec,
    totalSec,
    cycleFocusCount: state.cycleFocusCount,
    task: state.task ?? '',
    workMin: d.workMin,
    shortBreakMin: d.shortBreakMin,
    longBreakMin: d.longBreakMin,
    longBreakInterval: d.longBreakInterval,
    todayCount: todayCount(history, now),
    todayMinutes: todayMinutes(history, now),
    loaded,
  };
}

/**
 * 开始 / 重置专注切换（命令 bz-pomodoro-focus-toggle，首页入口菜单命令用，2026-09-10；
 * 呈报#63-PM2：命令面板文案改「开始/重置专注」——本命令的「停」是重置回空闲（会话作废），
 * 与面板「暂停」钮（可继续）用词分开，不再共占「停止」一词）。
 * 语义 = 面板「开始」与「重置」两颗钮的合并：
 *  - 专注中（计时或暂停）→ 停止（reset 回 idle，不写 history）；
 *  - 休息阶段（计时或暂停）→ 先跳过休息，再开专注；
 *  - idle → 直接开专注。
 * 强制专注（forceFocus）下 transition 会拦下 reset（返回同一 state 引用），此时只提示不改状态。
 */
export async function toggleFocus(app: App): Promise<void> {
  await ensurePomodoro(app);
  if (!loaded) return; // 深审 PF5：加载失败（ensurePomodoro 已报错）→ 不在空内存态上继续
  if (isFocusing()) {
    const before = state;
    applyAction('reset');
    if (state === before) notice(forceFocusHint(), 'warning'); // 深审 PC3：文案收敛 forceFocusHint 单源
    else notice(t('专注已停止'));
    return;
  }
  if (state.phase === 'short-break' || state.phase === 'long-break') {
    state = transition(state, 'skip', Date.now(), durations(), options()).state;
    void save();
    render();
  }
  applyAction('start');
}

/**
 * 番茄钟**界面相位**（只读内存态，无副作用）：四值互斥，供菜单按相位呈现那**唯一**的
 * 番茄钟项。类型单源 = core/pomodoro-phase。
 *  - 休息阶段（短/长休，计时或暂停）→ 'break'（暂停的休息照样能跳过）
 *  - 专注暂停中 → 'paused'；专注计时中 → 'focusing'
 *  - 其余 → 'idle'
 * 注意：reset/停止后 phase 仍是 'focus'（state.ts::activePhase 语义），
 * 所以 idle 不能按 phase 判，要看 endTime / paused。
 */
export function menuPhase(): PomodoroPhase {
  if (state.phase === 'short-break' || state.phase === 'long-break') return 'break';
  if (state.phase !== 'focus') return 'idle';
  if (state.paused) return 'paused';
  return state.endTime !== null ? 'focusing' : 'idle';
}

/**
 * 跳过休息（命令 bz-pomodoro-skip，2026-09-11 首页入口菜单）：
 * 休息阶段（计时或暂停）→ 跳过休息并直接开始下一轮专注；不在休息阶段 → 只提示不改状态。
 * skip 不记历史（面板同款语义）、归属随之作废，故与 toggleFocus 的休息分支同一路径。
 */
export async function skipBreak(app: App): Promise<void> {
  await ensurePomodoro(app);
  if (!loaded) return; // 深审 PF5：加载失败（ensurePomodoro 已报错）→ 不在空内存态上继续
  if (state.phase !== 'short-break' && state.phase !== 'long-break') {
    notice(t('当前不在休息阶段'), 'warning');
    return;
  }
  state = transition(state, 'skip', Date.now(), durations(), options()).state;
  void save();
  render();
  applyAction('start'); // 内含通知/落盘/tick 生命周期/渲染
}

/**
 * 暂停 / 继续（命令 bz-pomodoro-pause，2026-09-11 首页入口菜单）：
 * 面板「暂停/继续」钮的命令版——有计时在跑则暂停，暂停中则继续；
 * 空闲态（既没在跑也没暂停）只提示，不代开专注（那是「开始专注」的事）。
 */
export async function togglePause(app: App): Promise<void> {
  await ensurePomodoro(app);
  if (!loaded) return; // 深审 PF5：加载失败（ensurePomodoro 已报错）→ 不在空内存态上继续
  if (state.endTime === null && !state.paused) {
    notice(t('当前没有进行中的计时'), 'warning');
    return;
  }
  // 深审 PF2：forceFocus 拦下 pause 时 transition 返回同一引用 + none 事件——不再静默哑动作
  //（与 toggleFocus 同款守卫；resume 恒生效，state === before 当且仅当 forceFocus 拦下暂停）
  const before = state;
  applyAction(state.paused ? 'resume' : 'pause');
  if (state === before) notice(forceFocusHint(), 'warning');
}

/** 卸载清理（T32 接入 onunload；测试重置） */
export function unloadPomodoro(): void {
  disposed = true; // 深审 UI P3-2/PA-3：置位后所有在途 async 链在检查点早退（save 后半段/openInflight 链/恢复块）
  if (timerId !== null) {
    window.clearInterval(timerId);
    timerId = null;
  }
  recoveryNotified = false; // 深审 PA-2：新会话恢复通知可再弹
  openInflight = null; // 丢弃未完成的初始化（下次 openPomodoro 重新走 init）
  initInflight = null; // P3：共享初始化 in-flight 一并丢弃
  closePomodoro(true); // 卸载路径同步移除，不等离席尾奏
  motionTeardown(); // 动效层统一清场：循环 / 持有 / 延时 / 差异记忆全收，不留永动孤儿
  state = createInitialState();
  history = [];
  archived = []; // issue 357：归档行随历史一并重置
  statMode = 'week'; // 统计档位回内存默认（偏好已落设置键，重开按 initData 装回——呈报#49-PM3）
  lastStatsKey = '';
  dataManager = null;
  appRef = null;
  loaded = false;
}
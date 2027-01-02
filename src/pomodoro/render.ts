/**
 * 番茄钟渲染纯层（ADR-0104 markup 单源）：弹窗结构 + 面板主题清单。
 *
 * 与插件侧 ui.ts 共用同一份（旧评审壳已退役，ADR-0276）：
 *   - `panelShellHtml()` / `popupShellHtml()` = 弹窗骨架（含控件 id，行为接线仍在 ui.ts）；
 *   - `POMODORO_SKIN_THEMES` = 面板主题清单（设置面板「外观 → 面板主题」选项、皮肤类名、
 *     skins.html 的皮肤列表三处同表）；色值本身在 styles.css 的 :root 变量表（见文件内注释）。
 * 纯度（纯度现为约定）：禁 obsidian/moment/core 服务，本文件零依赖。
 */
import { t } from '../i18n/strings';

/** 面板主题（皮肤）取值——与 CSS 的 `pomodoro-skin-<value>` 一一对应，改名须留兼容 */
export type PomodoroSkinTheme =
  | 'tomato'
  | 'ink'
  | 'grid'
  | 'moss'
  | 'mist'
  | 'sand'
  | 'citrus'
  | 'sakura'
  | 'latte'
  | 'night';

/**
 * 面板主题清单（**皮肤清单单源**）：设置面板选项与弹窗皮肤类同表。
 * 顺序 = 默认项（番茄）在前；value 改动牵动 CSS 类名与旧设置值。
 *
 * ⚠️ 本清单是「**已知取值全集**」而非「可用集合」——ADR-0199 起除首套「番茄」外的九套
 * 都是**远端皮肤**（源在 `src/pomodoro/skins/<id>.css`，不进构建聚合）：能不能挂类看
 * `core/skin-pack` 的就绪表（本地有文件 + sha256 + 版本区间）。本文件是**零依赖纯层**
 * （纯度约定禁 obsidian/core 依赖），故就绪判定落在 `ui.ts::applySkinClass`。
 * 色值不在公共 CSS 里：各皮自带的 `:root` 变量表随皮肤包下发（`--pz-<id>-*`）。
 */
export const POMODORO_SKIN_THEMES: ReadonlyArray<{ value: PomodoroSkinTheme; label: string }> = [
  { value: 'tomato', label: '番茄' },
  { value: 'ink', label: '墨白' },
  { value: 'grid', label: '方格纸' },
  { value: 'moss', label: '苔原' },
  { value: 'mist', label: '海雾' },
  { value: 'sand', label: '暖沙' },
  { value: 'citrus', label: '蜜柑' },
  { value: 'sakura', label: '樱粉' },
  { value: 'latte', label: '咖啡' },
  { value: 'night', label: '夜航' },
];

/** 默认皮肤（与 src/settings.ts 的 pomodoroSkinTheme 默认值一致；**内置首套**——离线性靠它） */
export const DEFAULT_POMODORO_SKIN_THEME: PomodoroSkinTheme = 'tomato';

/** 任意设置值 → 合法主题（未知/空值回落默认）。**只做已知取值校验**——
 *  远端皮肤是否已同步到本地由调用方（ui.ts）叠加判定，本文件不引 core 依赖。 */
export function normalizeSkinTheme(v: unknown): PomodoroSkinTheme {
  const cur = String(v ?? '');
  return POMODORO_SKIN_THEMES.some((tg) => tg.value === cur) ? (cur as PomodoroSkinTheme) : DEFAULT_POMODORO_SKIN_THEME;
}

/** 主题 → 皮肤类名（挂在 #pomodoro-popup 上） */
export function skinClassOf(v: unknown): string {
  return `pomodoro-skin-${normalizeSkinTheme(v)}`;
}

/**
 * 弹窗骨架（#pomodoro-popup 内部；控件 id 由 ui.ts 接线）
 * ——环形进度 / 循环圆点 / 阶段 / 任务 / 时间 / 三按钮 / 今日统计 + 统计两档（近 7 天 / 近 6 月，issue 357）。
 *
 * 时间字双层（2026-09-23 翻牌机）：`#pomodoro-time` 是可见文本层（读屏与测试锚点，语义不变），
 * `.pomodoro-time-reel` 是同尺寸的视觉层（aria-hidden，四位滚动位由 ui.ts 填充）——翻牌机开着时
 * 前者 opacity 归零让位、后者顶上（类 .reel-on，见 styles.css）。拆两层的理由：旧断言与读屏都吃
 * `#pomodoro-time` 的 textContent，把 40 个数字 span 塞进同一个元素会一次毁掉二十多处断言。
 */
export function panelShellHtml(): string {
  return `
      <svg id="pomodoro-ring-svg" viewBox="0 0 120 120">
        <circle class="pomodoro-ring-track" cx="60" cy="60" r="52"></circle>
        <circle id="pomodoro-ring-progress" class="pomodoro-ring-progress" cx="60" cy="60" r="52"></circle>
      </svg>
      <div id="pomodoro-cycle" class="pomodoro-cycle"></div>
      <div id="pomodoro-phase"></div>
      <div id="pomodoro-task" class="pomodoro-task"></div>
      <div class="pomodoro-time-box" id="pomodoro-time-box">
        <div id="pomodoro-time"></div>
        <div class="pomodoro-time-reel" aria-hidden="true"></div>
      </div>
      <div class="pomodoro-controls">
        <button id="pomodoro-btn-start" class="pomodoro-btn pomodoro-btn-primary bz-touch-target--sm">${t('开始')}</button>
        <button id="pomodoro-btn-reset" class="pomodoro-btn bz-touch-target--sm">${t('重置')}</button>
        <button id="pomodoro-btn-skip" class="pomodoro-btn bz-touch-target--sm">${t('跳过')}</button>
      </div>
      <div class="pomodoro-stats">
        <div id="pomodoro-today"></div>
        <div class="pomodoro-stat-tabs">
          <button id="pomodoro-stat-tab-week" class="pomodoro-stat-tab" type="button">${t('近 7 天')}</button>
          <button id="pomodoro-stat-tab-month" class="pomodoro-stat-tab" type="button">${t('近 6 月')}</button>
        </div>
        <div id="pomodoro-week" class="pomodoro-week"></div>
        <div id="pomodoro-months" class="pomodoro-week" hidden></div>
      </div>`;
}

/** 弹窗根（tabindex 承载 Space 焦点）+ 骨架（与插件同 markup）。
 *  bz-main-panel：它是首页磁贴之一，关闭后要能被「关闭后回到首页」识别（2026-11-10）；
 *  bz-no-fullscreen：番茄钟不参与通用全屏（用户拍板），全屏命令见到直接提示。 */
export function popupShellHtml(): string {
  return `<div id="pomodoro-popup" class="bz-main-panel bz-no-fullscreen" tabindex="-1">${panelShellHtml()}</div>`;
}

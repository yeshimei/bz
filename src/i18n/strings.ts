/**
 * bz i18n 纯核心（src/i18n/strings.ts）
 *
 * 只做「当前语言 + 取词 + 切换通知」，**不 import obsidian**——node 环境可安全加载
 * （设置 schema 等纯数据模块可直接引用）。宿主探测在 `./index.ts`。
 *
 * 语言包是编译进包体的 TS 对象，不做运行时读盘 / fetch：插件必须离线可用。
 * 基准包是中文：`t('中文原文')` 以中文为键，英文包按同一串映射；
 * 漏翻时退回中文（界面不会空掉），`scripts/check-i18n.mjs` 在构建前扫一遍。
 *
 * 语言偏好三档：auto（跟随 Obsidian）/ zh / en；默认 auto。
 */
import { EN } from './en';

export type Locale = 'zh' | 'en';
export type LangPref = 'auto' | 'zh' | 'en';
export type MsgParams = Record<string, string | number>;

/** 语言偏好顺序：设置页按这个顺序铺按钮 */
export const LANG_PREFS: readonly LangPref[] = ['auto', 'zh', 'en'];

/** 每种语言用自己的语言标注自己，不随界面语言变化 */
export const LANG_NAMES: Record<LangPref, string> = {
  auto: '跟随 Obsidian',
  zh: '中文',
  en: 'English',
};

export function isLangPref(v: unknown): v is LangPref {
  return v === 'auto' || v === 'zh' || v === 'en';
}

/** 语言选项显示名：auto 跟界面语言翻译，zh/en 用各自语言标注自己（同一行不混两种取法） */
export function langName(p: LangPref): string {
  return p === 'auto' ? t(LANG_NAMES.auto) : LANG_NAMES[p];
}

/** 宿主语言代码 → 我们支持的语言。zh-* 都算中文，其余非空都算英文；空值退回中文 */
export function normalizeLocale(code: string | null | undefined): Locale {
  const raw = String(code ?? '').trim().toLowerCase().replace(/_/g, '-');
  if (!raw) return 'zh';
  return raw.split('-')[0] === 'zh' ? 'zh' : 'en';
}

/** 偏好 + 宿主语言 → 实际界面语言（手动选择永远优先；读不到宿主语言退回中文） */
export function resolveLocale(pref: LangPref, hostCode?: string | null): Locale {
  if (pref === 'zh' || pref === 'en') return pref;
  return normalizeLocale(hostCode ?? '');
}

let current: Locale = 'zh';

/** 当前界面语言 */
export function locale(): Locale {
  return current;
}

/** 是否简中界面（中文 = true，英文 = false） */
export function isChineseUI(): boolean {
  return current === 'zh';
}

/** 切换界面语言（下一次 t() 起按新语言取词；已渲染的面板重开或重启后生效） */
export function setLocale(next: Locale): void {
  current = normalizeLocale(next);
}

/** 仅供测试复位当前语言 */
export function __resetLocaleForTests(): void {
  current = 'zh';
}

/**
 * 翻译：中文原文进，当前语言的文案出。
 * 占位符写成 `{name}`，参数按名替换；缺参数时原样保留占位符（便于发现）。
 */
export function t(zh: string, vars?: MsgParams): string {
  const raw = current === 'en' ? (Object.prototype.hasOwnProperty.call(EN, zh) ? EN[zh] : zh) : zh;
  if (!vars) return raw;
  return raw.replace(/\{(\w+)\}/g, (all, key: string) =>
    Object.prototype.hasOwnProperty.call(vars, key) ? String(vars[key]) : all,
  );
}

/**
 * 带单复数的计数文案：英文按 n === 1 选单数，中文始终用 zh 模板。
 * 英文模板本身是完整句子，不必进词典（t 找不到键会原样返回）。
 */
export function tn(n: number, zh: string, enOne: string, enMany: string): string {
  return t(current === 'en' ? (n === 1 ? enOne : enMany) : zh, { n });
}

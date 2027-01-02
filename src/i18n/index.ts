/**
 * bz i18n 入口（src/i18n/index.ts）
 *
 * 纯核心在 `./strings`（不 import obsidian）；这里补宿主语言探测与初始化：
 * - `getLanguage()` 要 Obsidian 1.8.7+，用 requireApiVersion 兜底；
 * - 读不到时依次尝试 localStorage 的 language、navigator.language；
 * - 仍读不到退回中文。
 */
import { getLanguage, requireApiVersion } from 'obsidian';
import { isLangPref, normalizeLocale, setLocale, type LangPref, type Locale } from './strings';

export * from './strings';

/** 宿主当前的界面语言代码，读不到给空串 */
export function hostLanguageCode(): string {
  try {
    if (requireApiVersion('1.8.7')) {
      const v = String(getLanguage() ?? '').trim();
      if (v) return v;
    }
  } catch {
    /* 旧宿主 / 测试环境没有这个接口 */
  }
  try {
    const ls = typeof window !== 'undefined' ? window.localStorage?.getItem('language') : '';
    if (ls && String(ls).trim()) return String(ls).trim();
  } catch {
    /* localStorage 不可用 */
  }
  try {
    if (typeof navigator !== 'undefined' && navigator.language) return String(navigator.language);
  } catch {
    /* navigator 不可用 */
  }
  return '';
}

/** 偏好 + 宿主语言 → 实际界面语言（插件 onload 调一次；手动选择优先） */
export function initLocale(pref: LangPref, hostCode?: string | null): Locale {
  const p: LangPref = isLangPref(pref) ? pref : 'auto';
  const code = String(hostCode ?? hostLanguageCode());
  const next: Locale = p === 'zh' || p === 'en' ? p : normalizeLocale(code);
  setLocale(next);
  return next;
}

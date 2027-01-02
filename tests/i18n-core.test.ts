import { describe, it, expect, afterEach } from 'vitest';
import {
  initLocale,
  isLangPref,
  normalizeLocale,
  resolveLocale,
  setLocale,
  locale,
  t,
  tn,
  isChineseUI,
  onLocaleChange,
  __resetLocaleForTests,
} from '../src/i18n';

afterEach(() => {
  __resetLocaleForTests();
  setLocale('zh');
  __resetLocaleForTests();
});

describe('bz i18n core', () => {
  it('normalizes host language codes', () => {
    expect(normalizeLocale('zh')).toBe('zh');
    expect(normalizeLocale('zh-CN')).toBe('zh');
    expect(normalizeLocale('zh_TW')).toBe('zh');
    expect(normalizeLocale('en')).toBe('en');
    expect(normalizeLocale('en-US')).toBe('en');
    expect(normalizeLocale('ja')).toBe('en');
    expect(normalizeLocale('')).toBe('zh');
    expect(normalizeLocale(null)).toBe('zh');
  });

  it('resolves preference over host language (auto follows host)', () => {
    expect(resolveLocale('auto', 'en-US')).toBe('en');
    expect(resolveLocale('auto', 'zh-CN')).toBe('zh');
    expect(resolveLocale('auto', '')).toBe('zh');
    expect(resolveLocale('zh', 'en-US')).toBe('zh');
    expect(resolveLocale('en', 'zh-CN')).toBe('en');
    expect(isLangPref('auto')).toBe(true);
    expect(isLangPref('en')).toBe(true);
    expect(isLangPref('fr')).toBe(false);
  });

  it('initLocale follows Obsidian language when auto, and manual choice wins', () => {
    expect(initLocale('auto', 'en-GB')).toBe('en');
    expect(isChineseUI()).toBe(false);
    expect(initLocale('zh', 'en-GB')).toBe('zh');
    expect(isChineseUI()).toBe(true);
    expect(initLocale('en', 'zh-CN')).toBe('en');
    expect(locale()).toBe('en');
  });

  it('t returns original Chinese in zh mode and English dictionary text in en mode', () => {
    setLocale('zh');
    expect(t('取消')).toBe('取消');
    expect(t('界面语言')).toBe('界面语言');
    setLocale('en');
    expect(t('取消')).toBe('Cancel');
    expect(t('界面语言')).toBe('Interface language');
    // 占位符替换；未知键原样回退
    expect(t('界面语言')).not.toBe('界面语言');
    expect(t('不存在的键')).toBe('不存在的键');
  });

  it('substitutes named placeholders and keeps unknown ones intact', () => {
    setLocale('en');
    expect(t('共 {n} 项', { n: 3 })).toBe('共 3 项'); // 中文键不在英文包时回退
    expect(t('界面', { x: 1 })).toBe('Interface');
    setLocale('zh');
    expect(t('共 {n} 项', { n: 3 })).toBe('共 3 项');
  });

  it('tn picks singular/plural English templates', () => {
    setLocale('en');
    expect(tn(1, '{n} 项', '{n} item', '{n} items')).toBe('1 item');
    expect(tn(2, '{n} 项', '{n} item', '{n} items')).toBe('2 items');
    setLocale('zh');
    expect(tn(2, '{n} 项', '{n} item', '{n} items')).toBe('2 项');
  });

  it('notifies listeners only when locale actually changes', () => {
    let calls = 0;
    const off = onLocaleChange(() => {
      calls += 1;
    });
    setLocale('zh');
    expect(calls).toBe(0);
    setLocale('en');
    expect(calls).toBe(1);
    setLocale('en');
    expect(calls).toBe(1);
    off();
    setLocale('zh');
    expect(calls).toBe(1);
  });
});

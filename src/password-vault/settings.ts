/**
 * 保险库（password-vault）设置 schema（ADR-0078）
 * 保险库 UI 无 ⚙️ 弹窗（用户拍板），设置入口并入设置面板（settings-panel）。
 * 生成器设置复用全局键（passwordCharset/passwordLength）与安全模式（securityMode），
 * 与旧密码本同源；移动端恒真全屏（无开关，ADR-0078 Q16）。
 * 2026-09-12：补「外观」组（passwordVaultSkin/passwordVaultSkinTheme，布局 + 主题各一档占位），
 * 与保险库 / 影院 / 第二大脑 / 文献盒同范式。
 */
import { makeReloadWarnOnce, numStrBinding } from '../core/settings-common';
import { t } from '../i18n/strings';
import { tryGetSettings, getSettings, saveSettings } from '../core/settings-provider';
import type { SettingsSchema } from '../core/settings-schema';

/** 保险库设置 schema（外观 + 生成 + 安全；不含移动端全屏开关——恒真全屏） */
export function passwordVaultSettingsSchema(): SettingsSchema {
  const warnReload = makeReloadWarnOnce();
  return {
    groups: [
      {
        // 外观组（2026-09-12 补，与保险库 · 影院 · 第二大脑同范式）：布局单卡占位 + 主题单档，
        // 域 UI 消费（皮肤类接线）待皮肤设计时接入——本域 styles.css 已 token 化（--pwv-*），
        // 真出皮肤时只需在域内加皮肤段，本 schema 不动
        icon: 'palette',
        name: t('外观'),
        rows: [
          { type: 'choiceCards', name: t('面板布局'), binding: { key: 'passwordVaultSkin' }, options: [{ value: 'default', label: t('三栏'), prevClass: 'bz-sp-prev-panel' }] },
          { type: 'choiceCards', name: t('面板主题'), binding: { key: 'passwordVaultSkinTheme' }, layoutKey: 'passwordVaultSkin', options: [{ value: 'gold', label: t('金印'), layout: 'default', prevClass: 'bz-sp-prev-gold' }] },
        ],
      },
      { icon: 'key-round', name: t('生成'), rows: [
        { type: 'text', name: t('密码生成字符集'), desc: t('随机生成密码时使用的字符集'), binding: { key: 'passwordCharset' }, onCommit: warnReload },
        { type: 'number', name: t('密码生成长度'), desc: t('随机生成密码的字符个数'), binding: numStrBinding('passwordLength', 16), min: 4, max: 128, step: 1, onCommit: warnReload },
      ]},
      { icon: 'shield', name: t('安全'), rows: [
        // 统一「安全模式」（cons 新-1 对齐 encrypt 双键 binding）：securityMode 与
        // encryptSecurityMode 历史双键 OR 读取、同步双写（ADR-0085 键位冻结兼容老用户）——
        // 单键直写会让「pv 关安全模式」在 encrypt 侧旧键仍生效（关不掉）
        { type: 'toggle', name: t('安全模式'), desc: t('关闭密码本窗口立即自动上锁'), binding: {
          get: () => !!(tryGetSettings() as any).securityMode || !!(tryGetSettings() as any).encryptSecurityMode,
          set: (v: boolean) => {
            const s = getSettings() as any;
            s.securityMode = v;
            s.encryptSecurityMode = v;
          },
          save: () => saveSettings(),
        }, onChange: warnReload },
      ]},
    ],
  };
}

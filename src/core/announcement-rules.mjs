/**
 * bz · 公告字段白名单与校验规则（core/announcement-rules.mjs）
 *
 * 运行时解析（src/core/bzr-data.ts）与发布前校验（scripts/check-announcement.mjs）
 * 共用这一份，避免同名枚举 / 正则各写各的。规格见 docs/announcement-spec.md。
 * 用 .mjs 是为了让 node 直接跑的校验脚本与 TS 源码都能 import（tsconfig allowJs）。
 */
export const ANN_PLUGIN_IDS = ['bz', 'bz-reader', 'bz-review', 'bz-bill', 'bz-home', 'bz-sync'];
export const ANN_TIERS = ['basic', 'pro', 'sponsor'];
export const ANN_LANGS = ['zh', 'non-zh'];
export const ANN_ACTIONS = ['settings', 'changelog'];
export const ANN_MAX_BLOCKS = 8;
export const ANN_ID_RE = /^[a-z0-9._-]{1,60}$/;
export const QQ_GROUP_HREF_RE = /^qq-group:\d{5,12}$/;

/** 真实存在的日历日（2027-02-30 / 2027-13-01 不算） */
export function isRealAnnouncementDay(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return false;
  const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
  if (y < 2000 || y > 2100 || mo < 1 || mo > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, mo - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d;
}

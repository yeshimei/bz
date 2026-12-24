/** 四个配套插件（bz 阅读器 / bz review / bz bill / bz home）的「装机 + 授权」快照。
 *
 * 2026-12-17 新增：以前只有 reader / review 两家的最小快照（状态 / 档位 / 版本 / 用量），
 * 只够算「阅读器漏斗」。这一份把四家凑齐，并把激活码的详细事实（码号 / 计划 / 到期 /
 * 激活时刻 / 验签与封禁结论）一起带上，供看板做「配套插件装机与卸载」「激活码明细 /
 * 可疑码」两块统计。
 *
 * 只读，不写任何配套插件的数据；也不验签——验签结论由各插件自己写在自己的数据里，
 * 这边照抄它们记下的分类即可。
 *
 * 三条底线：
 *   1. **只带码号，绝不带码原文**。`parseLicenseFacts` 只取 payload 里的 id / plan /
 *      exp / patron，签名段与 base64 原文一律丢在本地。
 *   2. 没装 / 装坏 / 没启用 → 只报状态，不去读它的授权文件（读出来也会误导成「基础版」）。
 *   3. 读不到 / 形状不认识 → 不带这个键，不拿默认值冒充。
 */
import type { App } from 'obsidian';
import {
  BILL_SPEC,
  BZ_HOME_SPEC,
  REVIEW_SPEC,
  readPluginInstall,
  pluginDirOf,
  type PluginInstallState,
} from '../core/reader-install';
import { diskReadText } from '../core/storage';
import type {
  ActivateFail,
  CompanionMap,
  CompanionSnapshot,
  LicenseDetail,
  PluginRuntimeState,
  TierReason,
} from '../core/usage/types';
import { probeReaderUsage } from './reader-usage';
import { probeReviewUsage } from './review-usage';
import { readReaderPluginConfig } from './reader-source';
import { BILL_PREFIXES, parseLicenseFacts, READER_PREFIXES, REVIEW_PREFIXES, stampOf } from './reader-tier';

const TIER_REASONS: readonly TierReason[] = ['ok', 'none', 'expired', 'revoked', 'invalid', 'unknown'];
const ACTIVATE_FAILS: readonly ActivateFail[] = ['format', 'invalid', 'offline', 'revoked', 'expired'];

function oneOf<T extends string>(v: unknown, pool: readonly T[]): T | undefined {
  const s = typeof v === 'string' ? v.trim() : '';
  return (pool as readonly string[]).includes(s) ? (s as T) : undefined;
}

function asBool(v: unknown): boolean | undefined {
  return typeof v === 'boolean' ? v : undefined;
}

function stateOf(install: PluginInstallState): PluginRuntimeState {
  if (!install.installed) return 'none';
  if (install.broken) return 'broken';
  if (!install.enabled) return 'disabled';
  return 'idle';
}

async function readJson(app: App, path: string): Promise<Record<string, unknown> | null> {
  try {
    const raw = await diskReadText(app, path);
    if (typeof raw !== 'string' || !raw.trim()) return null;
    const parsed: unknown = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

/** 从激活码里只取「标量事实」，原文留本地 */
function licenseOf(
  code: string,
  prefixes: readonly string[],
  extra: Partial<LicenseDetail> = {},
): LicenseDetail | undefined {
  const facts = parseLicenseFacts(code, prefixes);
  if (!facts) return undefined;
  const out: LicenseDetail = {};
  if (facts.id) out.id = facts.id;
  if (facts.plan) out.plan = facts.plan;
  if (facts.exp > 0) out.exp = facts.exp;
  if (facts.patron) out.patron = true;
  if (extra.activatedAt) out.activatedAt = extra.activatedAt;
  if (extra.checkedAt) out.checkedAt = extra.checkedAt;
  if (extra.revoked !== undefined) out.revoked = extra.revoked;
  if (extra.revokedAt) out.revokedAt = extra.revokedAt;
  if (extra.tierReason) out.tierReason = extra.tierReason;
  if (extra.activateFail) out.activateFail = extra.activateFail;
  if (extra.activateFailAt) out.activateFailAt = extra.activateFailAt;
  return out;
}

/** bz review / bz bill 的 data.json 都是「设置摊在顶层」，授权事实也摊在顶层 */
function flatFlags(cfg: Record<string, unknown> | null, prefix: string) {
  if (!cfg) return {};
  return {
    activatedAt: stampOf(cfg[`${prefix}ActivatedAt`]),
    checkedAt: stampOf(cfg[`${prefix}SeenAt`]),
    revoked: asBool(cfg[`${prefix}Revoked`]),
    revokedAt: stampOf(cfg[`${prefix}RevokedAt`]),
    tierReason: oneOf(cfg[`${prefix}TierReason`], TIER_REASONS),
    activateFail: oneOf(cfg[`${prefix}ActivateFail`], ACTIVATE_FAILS),
    activateFailAt: stampOf(cfg[`${prefix}ActivateFailAt`]),
  };
}

/** bz 阅读器的授权记录挂在 data.json 的 `entitlement` 里 */
function entitlementFlags(cfg: Record<string, unknown> | null) {
  const ent = (cfg?.entitlement ?? null) as Record<string, unknown> | null;
  if (!ent) return {};
  return {
    activatedAt: stampOf(ent.activatedAt),
    checkedAt: stampOf(ent.checkedTs),
    revoked: asBool(ent.revoked),
    revokedAt: stampOf(ent.revokedAt),
    tierReason: oneOf(ent.tierReason, TIER_REASONS),
    activateFail: oneOf(ent.activateFail, ACTIVATE_FAILS),
    activateFailAt: stampOf(ent.activateFailAt),
  };
}

async function billSnapshot(app: App): Promise<CompanionSnapshot> {
  const install = await readPluginInstall(app, BILL_SPEC);
  const state = stateOf(install);
  const version = String(install.version || '').slice(0, 24);
  const snap: CompanionSnapshot = { state, version, tier: 'unknown' };
  if (state !== 'idle') return snap;
  const cfg = await readJson(app, `${pluginDirOf(app, BILL_SPEC)}/data.json`);
  const code = typeof cfg?.licenseKey === 'string' ? cfg.licenseKey : '';
  const lic = licenseOf(code, BILL_PREFIXES, flatFlags(cfg, 'license'));
  if (lic) {
    snap.license = lic;
    const expired = lic.exp !== undefined && lic.exp > 0 && lic.exp <= Date.now();
    snap.tier = expired ? 'basic' : lic.patron ? 'patron' : 'paid';
  } else {
    snap.tier = 'basic';
  }
  return snap;
}

async function homeSnapshot(app: App): Promise<CompanionSnapshot> {
  const install = await readPluginInstall(app, BZ_HOME_SPEC);
  const state = stateOf(install);
  const version = String(install.version || '').slice(0, 24);
  const snap: CompanionSnapshot = { state, version, tier: 'unknown' };
  if (state !== 'idle') return snap;
  const cfg = await readJson(app, `${pluginDirOf(app, BZ_HOME_SPEC)}/data.json`);
  const act = (cfg?.activation ?? null) as Record<string, unknown> | null;
  if (!act || typeof act !== 'object') {
    snap.tier = 'basic';
    return snap;
  }
  const kind = typeof act.kind === 'string' ? act.kind.slice(0, 16) : '';
  const lic: LicenseDetail = {};
  if (typeof act.id === 'string' && act.id.trim()) lic.id = act.id.trim().slice(0, 40);
  if (kind) lic.plan = kind;
  const exp = stampOf(act.exp);
  if (exp) lic.exp = exp;
  const at = stampOf(act.at);
  if (at) lic.activatedAt = at;
  snap.license = lic;
  snap.tier = kind === 'patron' ? 'patron' : 'paid';
  return snap;
}

/** 四个配套插件一次全探。任何一家读失败只影响它自己那一格，不拖累其它三家。 */
export async function probeCompanions(app: App): Promise<CompanionMap> {
  const out: CompanionMap = {};
  try {
    const r = await probeReaderUsage(app);
    const snap: CompanionSnapshot = { state: r.state, version: r.version, tier: r.tier, minutes: r.minutes, daysSince: r.daysSince };
    if (r.state === 'idle' || r.state === 'active') {
      const cfg = (await readReaderPluginConfig(app)) as Record<string, unknown> | null;
      const ent = cfg?.entitlement;
      const rawLic = ent && typeof ent === 'object' ? (ent as Record<string, unknown>).license : undefined;
      const code = typeof rawLic === 'string' ? rawLic : '';
      const lic = licenseOf(code, READER_PREFIXES, entitlementFlags(cfg));
      if (lic) snap.license = lic;
    }
    out.reader = snap;
  } catch {
    /* 这一家读不到就不带 */
  }
  try {
    const r = await probeReviewUsage(app);
    const snap: CompanionSnapshot = { state: r.state, version: r.version, tier: r.tier, items: r.items, daysSince: r.daysSince };
    if (r.state === 'idle' || r.state === 'active') {
      const cfg = await readJson(app, `${pluginDirOf(app, REVIEW_SPEC)}/data.json`);
      const code = typeof cfg?.licenseKey === 'string' ? cfg.licenseKey : '';
      const lic = licenseOf(code, REVIEW_PREFIXES, flatFlags(cfg, 'license'));
      if (lic) snap.license = lic;
    }
    out.review = snap;
  } catch {
    /* 同上 */
  }
  try {
    out.bill = await billSnapshot(app);
  } catch {
    /* 这一家读不到就不带 */
  }
  try {
    out.home = await homeSnapshot(app);
  } catch {
    /* 同上 */
  }
  return out;
}

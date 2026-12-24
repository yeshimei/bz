import { Platform, requestUrl } from 'obsidian';
import { getApp } from '../app';
import { enqueueFileTask, jsonFileStore, storageFile } from '../storage';
import { createUsage, type UsageHandle } from './collect';
import { USAGE_BASE_URL, USAGE_DB, USAGE_PROJECT, usageConfigured } from './config';
import { earlierDay, probeSince, readSinceLocal, writeSinceLocal } from './since';
import {
  usageFileName,
  emptyLedger,
  type CompanionMap,
  type DailyPayload,
  type Ledger,
  type ReaderSnapshot,
  type ReviewSnapshot,
  type UsageMeta,
} from './types';

const INSTALL_KEY = 'bz.usage.installId';
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const READER_FIRST_DELAY_MS = 45_000;
/** 配套插件的首查要赶在第一次上报（20 秒）之前完成，否则第一份快照要等 24 小时 */
const COMPANION_FIRST_DELAY_MS = 8_000;
const READER_REFRESH_MS = 6 * 60 * 60_000;

let handle: UsageHandle | null = null;
let cachedInstallId = '';
let cachedMeta: UsageMeta | null = null;
let readerSnapshot: ReaderSnapshot | null = null;
let reviewSnapshot: ReviewSnapshot | null = null;
let companionSnapshot: CompanionMap | null = null;
let flagsGetter: (() => { guideDone: boolean; updateAuto: boolean }) | null = null;
let readerFirstTimer = 0;
let readerTimer = 0;
let reviewFirstTimer = 0;
let reviewTimer = 0;
let companionFirstTimer = 0;
let companionTimer = 0;
let ledgerPath = '';

interface RandomUuidCrypto {
  randomUUID?: () => string;
}

/** Obsidian 的 App 上有版本号，但公开类型里没有这两个字段（只有运行时存在）。 */
interface AppRuntimeInfo {
  appVersion?: string;
  version?: string;
}

function newInstallId(): string {
  const c = (typeof crypto !== 'undefined' ? crypto : null) as RandomUuidCrypto | null;
  if (c && typeof c.randomUUID === 'function') return c.randomUUID();
  const hex = (n: number): string => Math.floor(Math.random() * 16 ** n).toString(16).padStart(n, '0');
  return `${hex(8)}-${hex(4)}-4${hex(3)}-a${hex(3)}-${hex(12)}`;
}

function installId(): string {
  if (cachedInstallId) return cachedInstallId;
  try {
    const cur = localStorage.getItem(INSTALL_KEY);
    if (cur && UUID_RE.test(cur)) {
      cachedInstallId = cur;
      return cur;
    }
  } catch {
    /* 无 localStorage 的宿主：本次会话用临时号 */
  }
  const id = newInstallId();
  try {
    localStorage.setItem(INSTALL_KEY, id);
  } catch {
    /* 同上 */
  }
  cachedInstallId = id;
  return id;
}

function platformName(): string {
  // 移动端先判：安卓底层就是 Linux，Platform.isLinux 在手机上也是 true，
  // 反过来写会把所有安卓机记成 linux。
  if (Platform.isIosApp) return 'ios';
  if (Platform.isAndroidApp) return 'android';
  if (Platform.isWin) return 'win32';
  if (Platform.isMacOS) return 'darwin';
  if (Platform.isLinux) return 'linux';
  return 'unknown';
}

function timeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || '';
  } catch {
    return '';
  }
}

function localeName(): string {
  try {
    const loc = Intl.DateTimeFormat().resolvedOptions().locale;
    if (loc) return loc.slice(0, 24);
  } catch {
    /* 继续往下退 */
  }
  try {
    return typeof navigator !== 'undefined' ? String(navigator.language || '').slice(0, 24) : '';
  } catch {
    return '';
  }
}

/** Obsidian 版本挂在哪儿没有公开契约，几个已知的挂法都试一遍，取第一个像样的。 */
function obsidianVersionOf(app: AppRuntimeInfo): string {
  let ua = '';
  try {
    ua = typeof navigator !== 'undefined' ? String(navigator.userAgent || '') : '';
  } catch {
    ua = '';
  }
  const fromUa = /obsidian\/(\d+(?:\.\d+)+)/i.exec(ua)?.[1] || '';
  const winApp = typeof window !== 'undefined' ? (window as unknown as { app?: AppRuntimeInfo }).app : undefined;
  const candidates = [app.appVersion, app.version, winApp?.appVersion, winApp?.version, fromUa];
  for (const c of candidates) {
    if (typeof c === 'string' && c.trim()) return c.trim().slice(0, 32);
  }
  return '';
}

function metaOf(pluginVersion: string): UsageMeta {
  if (!cachedMeta) {
    const app = getApp() as unknown as AppRuntimeInfo;
    cachedMeta = {
      installId: installId(),
      pluginVersion: String(pluginVersion || '').slice(0, 32),
      obsidianVersion: obsidianVersionOf(app),
      platform: platformName(),
      isMobile: !!Platform.isMobile,
      tz: timeZone(),
      locale: localeName(),
    };
  }
  const out: UsageMeta = { ...cachedMeta };
  if (readerSnapshot) out.reader = readerSnapshot;
  if (reviewSnapshot) out.review = reviewSnapshot;
  if (companionSnapshot) out.companions = companionSnapshot;
  // 每次刷新快照前现读：用户中途改了自动更新开关，不用等下次重启才反映
  if (flagsGetter) {
    try {
      const flags = flagsGetter();
      out.guideDone = flags.guideDone;
      out.updateAuto = flags.updateAuto;
    } catch {
      /* 读不到就不带这两项 */
    }
  }
  return out;
}

function ledgerStore() {
  return jsonFileStore<Ledger>(ledgerPath, { defaultValue: () => emptyLedger(Date.now()) });
}

function isoOf(ms: number): string {
  return new Date(Number.isFinite(ms) && ms > 0 ? ms : Date.now()).toISOString();
}

/** Appwrite 的 documentId 上限 36 字符：设备号去横线取前 12 位 + 库标识 + 日期 */
function dayDocId(installId: string, vaultId: string, date: string): string {
  return `${installId.replace(/-/g, '').slice(0, 12)}-${vaultId}-${date}`;
}

let cachedVaultId = '';

/** 同库稳定、跨库不同、不可逆：库名 + 库路径做个 FNV 哈希，只留这 8 位 */
function vaultIdOf(app: unknown): string {
  if (cachedVaultId) return cachedVaultId;
  const a = app as {
    vault?: { getName?: () => string; adapter?: { getBasePath?: () => string } };
  };
  let name = '';
  let base = '';
  try {
    name = String(a?.vault?.getName?.() || '');
  } catch {
    name = '';
  }
  try {
    base = String(a?.vault?.adapter?.getBasePath?.() || '');
  } catch {
    base = '';
  }
  const src = `${name}|${base}`;
  let h = 2166136261;
  for (let i = 0; i < src.length; i += 1) {
    h ^= src.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  cachedVaultId = (h >>> 0).toString(16).padStart(8, '0');
  return cachedVaultId;
}

async function api(method: string, path: string, body?: unknown): Promise<number> {
  if (!usageConfigured()) {
    console.warn('[bz] usage: 端点未配置');
    return 0;
  }
  try {
    const base = USAGE_BASE_URL.trim().replace(/\/+$/, '');
    const resp = await requestUrl({
      url: `${base}${path}`,
      method,
      headers: {
        'X-Appwrite-Project': USAGE_PROJECT.trim(),
        'Content-Type': 'application/json',
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      throw: false,
    });
    if (resp.status < 200 || resp.status >= 300) {
      console.warn('[bz] usage api', method, path, resp.status, String(resp.text || '').slice(0, 300));
    }
    return resp.status;
  } catch (e) {
    console.warn('[bz] usage api failed', method, path, (e as Error)?.message || e);
    return 0;
  }
}

/**
 * 已经确认存在的文档（`集合:文档号`）。
 *
 * 2026-11-22：以前每次心跳都先 POST 撞 409 再 PATCH，一次更新白花两个请求。
 * 记住之后直接 PATCH——插件重载会重置这一份，所以每轮启动最多只撞一次 409。
 * 文档被人在服务端删掉的极端情况：PATCH 失败（404）就把记录摘掉，下一轮退回 POST。
 */
const knownDocs = new Set<string>();

/**
 * 先建，已存在（409）再改：两条路各自一次请求，避开「改不存在文档」在某些环境下不返回 404 的情况。
 * 已知存在时跳过 POST（见 knownDocs）。
 */
async function upsert(
  collection: string,
  docId: string,
  data: Record<string, unknown>,
  createExtra?: Record<string, unknown>,
): Promise<boolean> {
  const base = `/databases/${USAGE_DB}/collections/${collection}/documents`;
  const key = `${collection}:${docId}`;
  if (knownDocs.has(key)) {
    const patched = await api('PATCH', `${base}/${docId}`, { data });
    if (patched >= 200 && patched < 300) return true;
    // 404 = 文档在服务端没了：摘掉记录，本轮退回 POST 重建
    if (patched !== 404) return false;
    knownDocs.delete(key);
  }
  const created = await api('POST', base, {
    documentId: docId,
    data: { ...data, ...(createExtra || {}) },
  });
  if (created >= 200 && created < 300) {
    knownDocs.add(key);
    return true;
  }
  if (created !== 409) return false;
  knownDocs.add(key);
  const patched = await api('PATCH', `${base}/${docId}`, { data });
  return patched >= 200 && patched < 300;
}

/**
 * 读 installs 里这台设备的现值（只为了 `since` 那个「只往早里走」的比较）。
 * 把状态码一起带出来：404 表示「还没有这条，可以放心写」，其它非 200 表示读不动。
 */
async function readInstall(installId: string): Promise<{ status: number; doc: Record<string, unknown> | null }> {
  if (!usageConfigured()) return { status: 0, doc: null };
  try {
    const base = USAGE_BASE_URL.trim().replace(/\/+$/, '');
    const resp = await requestUrl({
      url: `${base}/databases/${USAGE_DB}/collections/installs/documents/${installId}`,
      method: 'GET',
      headers: { 'X-Appwrite-Project': USAGE_PROJECT.trim() },
      throw: false,
    });
    if (resp.status !== 200) return { status: resp.status, doc: null };
    return { status: 200, doc: JSON.parse(String(resp.text || '{}')) as Record<string, unknown> };
  } catch {
    return { status: 0, doc: null };
  }
}

function readerFields(reader?: ReaderSnapshot): Record<string, unknown> {
  if (!reader) return {};
  return {
    readerState: reader.state,
    readerTier: reader.tier,
    readerVersion: reader.version,
    readerMinutes: reader.minutes,
    readerDaysSince: reader.daysSince,
    // 码号：空串当没读到，不写这个键（PATCH 里不传的字段保持服务端旧值）
    ...(reader.licenseId ? { readerLicenseId: reader.licenseId } : {}),
    /* 2026-11-22：封码状态与「为什么是这个档位」。
       revoked 显式区分 true/false：false = 核对过、没被封；没有这个键 = 没探测到。
       混在一起的话，「封了但设备还没联网核对」会被算成「核对过没问题」。 */
    ...(reader.revoked !== undefined ? { readerRevoked: reader.revoked } : {}),
    ...(reader.revokedAt ? { readerRevokedAt: isoOf(reader.revokedAt) } : {}),
    ...(reader.tierReason ? { readerTierReason: reader.tierReason } : {}),
    ...(reader.activateFail ? { readerActivateFail: reader.activateFail } : {}),
    ...(reader.activateFailAt ? { readerActivateFailAt: isoOf(reader.activateFailAt) } : {}),
  };
}

/** bz review 的那几个字段（与 readerFields 同构；没装 review 的设备整个不带） */
function reviewFields(review?: ReviewSnapshot): Record<string, unknown> {
  if (!review) return {};
  return {
    reviewState: review.state,
    reviewTier: review.tier,
    reviewVersion: review.version,
    reviewItems: review.items,
    reviewDaysSince: review.daysSince,
    ...(review.licenseId ? { reviewLicenseId: review.licenseId } : {}),
    ...(review.revoked !== undefined ? { reviewRevoked: review.revoked } : {}),
    ...(review.revokedAt ? { reviewRevokedAt: isoOf(review.revokedAt) } : {}),
    ...(review.tierReason ? { reviewTierReason: review.tierReason } : {}),
    ...(review.activateFail ? { reviewActivateFail: review.activateFail } : {}),
    ...(review.activateFailAt ? { reviewActivateFailAt: isoOf(review.activateFailAt) } : {}),
  };
}

function flagFields(payload: DailyPayload): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (payload.guideDone !== undefined) out.guideDone = payload.guideDone;
  if (payload.updateAuto !== undefined) out.updateAuto = payload.updateAuto;
  return out;
}

function installFields(payload: DailyPayload, at: string): Record<string, unknown> {
  const out: Record<string, unknown> = {
    lastSeen: at,
    pluginVersion: payload.pluginVersion,
    obsidianVersion: payload.obsidianVersion,
    platform: payload.platform,
    isMobile: payload.isMobile,
    tz: payload.tz,
    locale: payload.locale,
    ...readerFields(payload.reader),
    ...reviewFields(payload.review),
    ...flagFields(payload),
  };
  // 四个配套插件的完整快照：JSON 字符串，Appwrite 一个属性就装得下。
  // 不拆成几十个平铺属性，省得每加一项就得改一次集合结构。
  if (payload.companions) out.companions = JSON.stringify(payload.companions);
  // 「最早使用日」只写不删：考古没查到时整个键不发，服务端的旧值也就不会被空值冲掉
  if (payload.since) out.since = payload.since;
  // 同理：第一次见到的版本只写一次，别拿后来的新版本去覆盖它
  if (payload.firstVersion) out.firstVersion = payload.firstVersion;
  return out;
}

/** 服务端那条 since 只往早里走：远端已经是更早的日子就不写，免得后启动的库把起点改晚 */
async function earlierSince(installId: string, since: string): Promise<string> {
  if (!since) return '';
  const remote = await readInstall(installId);
  if (remote.status === 200) {
    const prev = String(remote.doc?.since || '').trim();
    // 远端更早（或一样）：这次什么都不写，别把起点顶成更晚的日子
    if (prev && prev <= since) return '';
    return since;
  }
  // 404 = 这条还没建过，可以写。其它（没权限 / 网络不通 / 401）：宁可不写也别乱覆盖，
  // 下个六小时再来——历史折算晚一轮不影响正确性，写错方向就永远错了。
  return remote.status === 404 ? since : '';
}

async function sendDaily(payload: DailyPayload): Promise<boolean> {
  const at = isoOf(Date.now());
  const vault = vaultIdOf(getApp());
  const since = await earlierSince(payload.installId, payload.since || '');
  let ok = await upsert('installs', payload.installId, installFields({ ...payload, since }, at), {
    installId: payload.installId,
    firstSeen: at,
  });
  for (const day of payload.days) {
    const saved = await upsert('dailies', dayDocId(payload.installId, vault, day.date), {
      installId: payload.installId,
      vaultId: vault,
      day: day.date,
      sessions: day.sessions,
      activeMinutes: day.activeMinutes,
      hourMinutes: JSON.stringify(day.hourMinutes || []),
      commands: JSON.stringify(day.commands || {}),
      domains: JSON.stringify(day.domains || {}),
      firstAt: day.firstAt ?? 0,
      lastAt: day.lastAt ?? 0,
      pluginVersion: payload.pluginVersion,
      platform: payload.platform,
      updatedAt: at,
      // 当天这台设备上四个配套插件的状态（紧凑 JSON）。之后按天对比就能看出
      // 「哪天还在用 → 哪天没了」＝卸载事件，以及版本有没有跟上。
      ...(payload.companions ? { companions: JSON.stringify(payload.companions) } : {}),
    });
    if (!saved) ok = false;
  }
  return ok;
}

/**
 * 一个配套插件快照的刷新节奏：首查 45 秒后，之后每 6 小时。
 * 两个插件共用这套（2026-11-22 起 reader 和 review 各占一份）。
 *
 * 探测要读整份插件数据（同步解析大 JSON），挑浏览器空闲时做，别卡用户手头的操作。
 * 失败不沿用旧值：宁可这一版显示「未知」，也不拿旧数字冒充当前状态。
 */
function scheduleProbe<T>(
  probe: () => Promise<T>,
  apply: (snap: T) => void,
  fallback: T,
  firstDelayMs = READER_FIRST_DELAY_MS,
): { first: number; repeat: number } {
  const idle = (fn: () => void): void => {
    const w = window as unknown as {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
    };
    if (typeof w.requestIdleCallback === 'function') w.requestIdleCallback(fn, { timeout: 5_000 });
    else window.setTimeout(fn, 0);
  };
  const refresh = async (): Promise<void> => {
    try {
      const snap = await probe();
      if (snap) apply(snap);
    } catch {
      apply(fallback);
    }
  };
  const first = window.setTimeout(() => idle(() => void refresh()), firstDelayMs);
  const repeat = window.setInterval(() => idle(() => void refresh()), READER_REFRESH_MS);
  return { first, repeat };
}

export interface UsageInitOptions {
  /** bz 阅读的使用快照；取不到就别传（那头没装或不归这次记录） */
  reader?: () => Promise<ReaderSnapshot>;
  /** bz review 的使用快照；取不到就别传 */
  review?: () => Promise<ReviewSnapshot>;
  /** 四个配套插件（阅读器 / 复习 / 记账 / 首页）的装机与授权快照 */
  companions?: () => Promise<CompanionMap>;
  /** 首用引导完成与自动更新开关（首启读一次，之后不追） */
  flags?: () => { guideDone: boolean; updateAuto: boolean };
}

export function initUsage(manifestVersion: string, opts?: UsageInitOptions): void {
  if (handle) return;
  ledgerPath = storageFile(usageFileName(installId()));
  const store = ledgerStore();

  if (opts?.flags) flagsGetter = opts.flags;

  if (opts?.reader) {
    const slots = scheduleProbe(
      opts.reader,
      (snap) => {
        readerSnapshot = snap;
      },
      { state: 'unknown', tier: 'unknown', version: '', minutes: 0, daysSince: -1 },
    );
    readerFirstTimer = slots.first;
    readerTimer = slots.repeat;
  }

  if (opts?.review) {
    const slots = scheduleProbe(
      opts.review,
      (snap) => {
        reviewSnapshot = snap;
      },
      { state: 'unknown', tier: 'unknown', version: '', items: 0, daysSince: -1 },
    );
    reviewFirstTimer = slots.first;
    reviewTimer = slots.repeat;
  }

  if (opts?.companions) {
    const slots = scheduleProbe(
      opts.companions,
      (snap) => {
        companionSnapshot = snap;
      },
      {},
      COMPANION_FIRST_DELAY_MS,
    );
    companionFirstTimer = slots.first;
    companionTimer = slots.repeat;
  }

  handle = createUsage({
    now: () => Date.now(),
    visible: () => {
      try {
        return typeof document !== 'undefined' ? document.visibilityState !== 'hidden' : true;
      } catch {
        return true;
      }
    },
    enabled: () => usageConfigured(),
    load: async () => {
      try {
        return await store.read();
      } catch {
        return null;
      }
    },
    save: (ledger: Ledger) => enqueueFileTask(ledgerPath, () => store.write(ledger)),
    sendDaily: (payload: DailyPayload) => sendDaily(payload),
    meta: () => metaOf(manifestVersion),
    // 设备级起点：localStorage 那份跨库共享，扫到的只往早里合并，写完立刻回存
    probeSince: async () => {
      const known = readSinceLocal();
      let found = '';
      try {
        found = (await probeSince(getApp())).day;
      } catch {
        found = '';
      }
      const best = earlierDay(known, found);
      if (best) writeSinceLocal(best);
      return best;
    },
    warn: (msg: string, err?: unknown) => console.warn(`[bz] ${msg}`, err ?? ''),
    setInterval: (fn: () => void, ms: number) => window.setInterval(fn, ms),
    clearInterval: (id: number) => window.clearInterval(id),
    setTimeout: (fn: () => void, ms: number) => window.setTimeout(fn, ms),
    clearTimeout: (id: number) => window.clearTimeout(id),
  });
}

export function trackCommand(commandId: string): void {
  handle?.trackCommand(commandId);
}

export async function disposeUsage(): Promise<void> {
  const cur = handle;
  handle = null;
  if (readerFirstTimer) window.clearTimeout(readerFirstTimer);
  if (readerTimer) window.clearInterval(readerTimer);
  if (reviewFirstTimer) window.clearTimeout(reviewFirstTimer);
  if (reviewTimer) window.clearInterval(reviewTimer);
  if (companionFirstTimer) window.clearTimeout(companionFirstTimer);
  if (companionTimer) window.clearInterval(companionTimer);
  readerFirstTimer = 0;
  readerTimer = 0;
  reviewFirstTimer = 0;
  reviewTimer = 0;
  companionFirstTimer = 0;
  companionTimer = 0;
  if (cur) await cur.stop();
}

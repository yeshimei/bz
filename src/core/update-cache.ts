/* ============================================================
 * bz · 自动更新本地缓存（core/update-cache.ts）——ADR-0305
 *
 * 2026-12-03 用户拍板：启动链的「查版本 + 更新」整趟最多 24 小时跑一次，
 * 桌面端与移动端同一口径；用户手动点「检查并更新 / 更新 / 全部更新」
 * 一律绕过缓存、现查现装。缓存只存在本机，不跨设备同步。
 *
 * 为什么只缓存「版本检查」：在线资源（工具包 / 皮肤 / 资源库）仍按原来的
 * 启动链补齐（core/auto-assets）。那边按 sha256 判断缺什么补什么，成本低；
 * 真坏了要等一天才修，比多一次清单请求难受得多。
 *
 * 失败不记账：只有整趟（bz 本体 + 三个配套插件）都查成功才盖时间戳。
 * 断网那一次不算，下次启动还能重试；否则一次网络抖动就要等满 24 小时。
 *
 * 另外记一份「每个插件最后一次确认到的最新版」，给设置面板打开时显示用——
 * 面板不再每次打开都打三次网络，手动按钮仍然现查。
 * ============================================================ */
import { t } from '../i18n/strings';

/** 启动链自动更新的最短间隔：24 小时 */
export const AUTO_UPDATE_TTL_MS = 24 * 60 * 60 * 1000;

const CACHE_KEY = 'bz-update-cache';

/** 某个插件最后一次确认到的最新版 */
export interface CachedPluginLatest {
  version: string;
  tag: string;
  /** 这条记录自己的确认时间（面板按它判断新不新鲜） */
  at: number;
}

interface CacheShape {
  /** 上一次「整趟自动更新」全部成功的时刻；0 = 从没跑成过 */
  at: number;
  latest: Record<string, CachedPluginLatest>;
}

function storage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

function isFiniteTime(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

function readCache(): CacheShape {
  const s = storage();
  if (!s) return { at: 0, latest: {} };
  try {
    const raw = s.getItem(CACHE_KEY);
    if (!raw) return { at: 0, latest: {} };
    const parsed = JSON.parse(raw) as Partial<CacheShape> | null;
    const latest: Record<string, CachedPluginLatest> = {};
    if (parsed && typeof parsed.latest === 'object' && parsed.latest) {
      for (const [id, item] of Object.entries(parsed.latest)) {
        const e = item as Partial<CachedPluginLatest> | null;
        if (!e || typeof e.version !== 'string' || !e.version) continue;
        if (typeof e.tag !== 'string' || !e.tag) continue;
        if (!isFiniteTime(e.at)) continue;
        latest[id] = { version: e.version, tag: e.tag, at: e.at };
      }
    }
    return { at: isFiniteTime(parsed?.at) ? parsed.at : 0, latest };
  } catch {
    return { at: 0, latest: {} };
  }
}

function writeCache(cache: CacheShape): void {
  const s = storage();
  if (!s) return;
  try {
    s.setItem(CACHE_KEY, JSON.stringify(cache));
  } catch {
    /* 存储满了 / 隐私模式禁用：缓存失效下一次重查，不影响更新本身 */
  }
}

/** 上一次整趟自动更新全部成功的时刻；0 = 从没成功过 */
export function autoUpdateCheckedAt(): number {
  return readCache().at;
}

/**
 * 这一拍启动要不要跑自动更新。
 * 时钟被调回（at 在未来）也按「该跑」处理，不让缓存把人锁死。
 */
export function isAutoUpdateDue(now = Date.now()): boolean {
  const at = autoUpdateCheckedAt();
  if (!at) return true;
  if (at > now) return true;
  return now - at >= AUTO_UPDATE_TTL_MS;
}

/** 整趟自动更新全部成功：盖时间戳；各插件的最新版记录原样保留 */
export function markAutoUpdateChecked(at = Date.now()): void {
  const cache = readCache();
  cache.at = at;
  writeCache(cache);
}

/** 记下某个插件最后一次确认到的最新版（自动 / 手动 / 面板现查都走这里） */
export function rememberPluginLatest(id: string, version: string, tag: string, at = Date.now()): void {
  const cache = readCache();
  cache.latest[id] = { version, tag, at };
  writeCache(cache);
}

/** 读某个插件缓存的最新版（不判断新鲜度；面板自己按 at 判断） */
export function cachedPluginLatest(id: string): CachedPluginLatest | null {
  return readCache().latest[id] ?? null;
}

/** 这条最新版记录是否还在 24 小时有效期内 */
export function isCachedLatestFresh(entry: CachedPluginLatest | null, now = Date.now()): boolean {
  if (!entry) return false;
  if (entry.at > now) return false;
  return now - entry.at < AUTO_UPDATE_TTL_MS;
}

/** 「上次自动检查」的人话：尚未自动检查 / 刚刚 / N 分钟前 / N 小时前 / N 天前 */
export function autoUpdateAgoText(now = Date.now()): string {
  const at = autoUpdateCheckedAt();
  if (!at) return t('尚未自动检查');
  if (at > now) return t('刚刚');
  const diff = now - at;
  if (diff < 60 * 1000) return t('刚刚');
  if (diff < 60 * 60 * 1000) return t('{n} 分钟前', { n: Math.floor(diff / (60 * 1000)) });
  if (diff < 24 * 60 * 60 * 1000) return t('{n} 小时前', { n: Math.floor(diff / (60 * 60 * 1000)) });
  return t('{n} 天前', { n: Math.floor(diff / (24 * 60 * 60 * 1000)) });
}

/** 测试 / 重置用 */
export function clearUpdateCache(): void {
  const s = storage();
  if (!s) return;
  try {
    s.removeItem(CACHE_KEY);
  } catch {
    /* 幂等 */
  }
}

/**
 * 「复习」数据的来源解析（core/review-source.ts，2026-12-01）
 *
 * 首页「复习」入口 2026-12-01 起指向独立插件 bz review，而它的数据**不在** bz 的
 * 存储目录下：bz-review 的缺省存储目录是库根 `bz-review/storage`（它自己 settings.ts
 * 的注释写明「与 bz 的默认值故意不同……不会抢同一个 review.json」）。
 * 所以首页的复习计数、逾期彩点、时间线痕迹必须按「插件在不在」分两条来源：
 *
 *   1. 装了 bz review（且没坏）→ 读它的 `<插件目录>/data.json` 拿 `storagePath`，
 *      再读那个目录下的 `review.json`；
 *   2. 没装 / 读不到 → 回落 bz 自己的工作副本（`storageFile('review.json')`）。
 *
 * 2026-12-11 复习域退役（core/retired-domains）：首页计数与时间线默认只认第 1 条来源，
 * 第 2 条回落由开关控制（默认关）；`readReviewItems` / `readOwnReviewItems` 原样保留，
 * 开关恢复时照旧可用。
 *
 * 两条来源的条目结构同源（bz-review 从 bz 的复习域 fork，`reviewStart` /
 * `lastReviewed` / `nextReviewDate` / `completed` 字段逐字一致），消费方只按字段读，
 * 不关心是哪条来源。差别只在 `isMissing`（文件还在不在库里）：那是 bz 的 loadItems
 * 顺手算的派生字段，bz-review 的卡未必对应 vault 笔记（Anki 导入的就没有），所以
 * 外部来源不做这一层过滤。
 */
import { REVIEW_SPEC, isPluginHealthy, pluginDirOf, readReviewInstall } from './reader-install';
import { diskReadText, storageFile } from './storage';

/** bz-review 缺省存储目录（见其 core/storage-dir.ts 的 DEFAULT_REVIEW_DIR） */
export const BZ_REVIEW_DEFAULT_DIR = 'bz-review/storage';

/** 读一个 vault 相对路径的 JSON；读不到 / 解析失败一律 null（探测不该抛） */
async function readJson(app: unknown, path: string): Promise<unknown> {
  const raw = await diskReadText(app, path);
  if (typeof raw !== 'string' || !raw.trim()) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

/**
 * bz review 的存储目录：取它 data.json 里的 `storagePath`，拒上跳与点目录，坏值回落缺省。
 * 与 bz 的 `storageFile` 同一套安全口径（用户可手改，不能让一个 `../` 读到库外去）。
 */
export function bzReviewStorageDirOf(cfg: unknown): string {
  const raw = String((cfg as { storagePath?: unknown } | null)?.storagePath || '')
    .replace(/\\/g, '/')
    .replace(/^\/+|\/+$/g, '')
    .trim();
  const segs = raw.split('/').filter(Boolean);
  if (!segs.length || segs.some((x) => x === '..' || x.startsWith('.'))) return BZ_REVIEW_DEFAULT_DIR;
  return segs.join('/');
}

/** 顶层是数组（旧版可能包一层 `{ items: [...] }`），两种都认 */
function itemsOf(data: unknown): unknown[] {
  if (Array.isArray(data)) return data;
  const list = (data as { items?: unknown } | null)?.items;
  return Array.isArray(list) ? list : [];
}

/** 只留对象条目：数据文件里混进字符串 / 数字不该让每个消费方各写一遍类型判据 */
function objectsOf(items: readonly unknown[]): Record<string, unknown>[] {
  return items.filter(
    (x): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x),
  );
}

/**
 * bz review 插件里的复习条目；插件没装好 / 读不到一律 null（调用方据此回落）。
 *
 * 「装了但还没数据」返回空数组而不是 null：入口指向的是它，显示它那边的 0 张
 * 才是诚实的（拿 bz 自己的旧数据冒充会让人以为新插件已经接管了老卡片）。
 */
export async function readBzReviewItems(app: unknown): Promise<Record<string, unknown>[] | null> {
  const state = await readReviewInstall(app);
  if (!isPluginHealthy(state)) return null;
  const cfg = await readJson(app, `${pluginDirOf(app, REVIEW_SPEC)}/data.json`);
  const path = `${bzReviewStorageDirOf(cfg)}/review.json`;
  // 目录里没有 review.json：插件刚装、一张卡都还没有 → 空数组（不是 null）
  return objectsOf(itemsOf(await readJson(app, path)));
}

/** bz 自己的工作副本（老用户的复习域还在用它） */
export async function readOwnReviewItems(app: unknown): Promise<Record<string, unknown>[]> {
  return objectsOf(itemsOf(await readJson(app, storageFile('review.json'))));
}

/** 当前该读哪份：装了 bz review 就读它的，否则回落 bz 自己的（时间线 / 计数共用这一处） */
export async function readReviewItems(app: unknown): Promise<Record<string, unknown>[]> {
  const remote = await readBzReviewItems(app);
  return remote ?? readOwnReviewItems(app);
}

/** 复习入口右侧要的三个人数 */
export interface ReviewStats {
  /** 在册卡片数 */
  total: number;
  /** 已逾期且未完成 */
  overdue: number;
  /** 明天到期（按本地日界算） */
  dueTomorrow: number;
}

const DAY_MS = 86_400_000;

/**
 * 从条目数组算三个人数（纯函数，node 可测）。
 * 口径与 bz 自己的 `reviewApp.loadItems()` 一致：只认 `completed` / `nextReviewDate`，
 * 不判 `isMissing`（那是 vault 侧派生字段，外部来源没有）。
 */
export function reviewStatsOf(
  items: readonly Record<string, unknown>[],
  now: number,
): ReviewStats {
  const d = new Date(now);
  const dayStart = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  let total = 0;
  let overdue = 0;
  let dueTomorrow = 0;
  for (const it of items) {
    const completed = it.completed === true;
    const nextRaw = typeof it.nextReviewDate === 'string' ? it.nextReviewDate : '';
    const next = nextRaw ? Date.parse(nextRaw) : NaN;
    total += 1;
    if (completed || !Number.isFinite(next)) continue;
    if (next < now) overdue += 1;
    if (next >= dayStart + DAY_MS && next < dayStart + 2 * DAY_MS) dueTomorrow += 1;
  }
  return { total, overdue, dueTomorrow };
}

/* ============================================================
 * bz · 公告已读（core/announcement-seen.ts）
 *
 * 2026-12-31 六插件统一规格（docs/announcement-spec.md 第 8.3 节）：
 * 同一个库里六个插件共用一份已读记录，同一条公告只弹一次。
 *   - 文件：<vault.configDir>/bz-announcement-seen.json
 *   - 结构：{ "ids": ["newyear-2027-sale", …] }，最多 50 条，先进先出裁剪
 *   - 读失败 / 不存在 / JSON 坏 → 当空；写失败不拦弹窗（本插件自己的
 *     announcementSeenId 照旧兜底）
 * ============================================================ */
import type { App } from 'obsidian';

export const ANNOUNCEMENT_SEEN_FILE = 'bz-announcement-seen.json';
export const ANNOUNCEMENT_SEEN_MAX = 50;

/** 共用已读文件的路径（拿不到 configDir 返回空串） */
export function announcementSeenPath(app: App | null | undefined): string {
  const dir = String((app as { vault?: { configDir?: unknown } } | null)?.vault?.configDir ?? '').trim();
  return dir ? `${dir.replace(/\/+$/, '')}/${ANNOUNCEMENT_SEEN_FILE}` : '';
}

/** 文件内容 → 已读 id 列表（坏内容一律当空，去重，最多留最近 50 条） */
export function parseAnnouncementSeenIds(raw: unknown): string[] {
  let doc: unknown = raw;
  if (typeof raw === 'string') {
    try {
      doc = JSON.parse(raw);
    } catch {
      return [];
    }
  }
  const ids = (doc as { ids?: unknown } | null)?.ids;
  if (!Array.isArray(ids)) return [];
  const out: string[] = [];
  for (const x of ids) {
    if (typeof x !== 'string') continue;
    const id = x.trim();
    if (!id || out.includes(id)) continue;
    out.push(id);
  }
  return out.length > ANNOUNCEMENT_SEEN_MAX ? out.slice(out.length - ANNOUNCEMENT_SEEN_MAX) : out;
}

/** 追加一条已读（去重后放末尾，超出 50 条丢最前面的） */
export function addAnnouncementSeenId(ids: readonly string[], id: string): string[] {
  const next = ids.filter((x) => x !== id);
  next.push(id);
  return next.length > ANNOUNCEMENT_SEEN_MAX ? next.slice(next.length - ANNOUNCEMENT_SEEN_MAX) : next;
}

/** 读共用已读列表；任何失败 → 空数组。
 *  路径在 <configDir>（点前缀、不在 vault 文件树里），按公告规格第 8.3 节六插件统一走
 *  vault.adapter.read / write / exists，不走 core/storage 的问盘助手。 */
export async function readAnnouncementSeen(app: App | null | undefined): Promise<string[]> {
  const path = announcementSeenPath(app);
  if (!path) return [];
  try {
    const adapter = app!.vault.adapter;
    if (!(await adapter.exists(path))) return [];
    return parseAnnouncementSeenIds(await adapter.read(path));
  } catch {
    return [];
  }
}

/** 记一条已读；写失败静默（调用方自己的兜底记录照旧写） */
export async function markAnnouncementSeen(app: App | null | undefined, id: string): Promise<void> {
  const path = announcementSeenPath(app);
  if (!path || !id) return;
  try {
    const cur = await readAnnouncementSeen(app);
    await app!.vault.adapter.write(path, JSON.stringify({ ids: addAnnouncementSeenId(cur, id) }));
  } catch {
    /* 写不进去不拦弹窗 */
  }
}

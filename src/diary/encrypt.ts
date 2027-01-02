/**
 * 日记加密编排层（diary 域，ADR-0017；issue 256 随写链路迁入新 diary 域）
 * 复用保险箱 SafeManager：加密日记 = 保险箱里一篇 kind='diary-entry' 的 SafeNote。
 * - 加密：构建 `# emoji HH:mm\n正文` 块 + 收集正文引用的图片/视频附件 → lockNote 入库 →
 *         原块由 diary 域写层（store.removeDiaryEntries）摘除（lockNote 不删整 md）。
 * - 加载：从解锁的 SafeManager 读全部 diary-entry → 解密 → 解析成 DiaryEntry（带 encrypted/noteId 标记）。
 * - 解密/改分类：restoreDiaryEntry 还原附件 + 块 merge 回原 md + 解密即删（旧称「取出即删」）。
 * 依赖方向（ADR-0002）：store(数据层) ← 本层 ← ui；不挂 window；import 保险箱域（显式跨域 import）。
 */
import { getApp } from '../core/app';
import { notify } from '../core/notice';
import { getSafeManager } from '../encrypt';
import { collectNoteAttachmentPaths, collectSharedAttachmentPaths, kindOf, mimeOf } from '../encrypt/ui';
import { compressImage, videoFrame } from '../encrypt/preview';
import { bytesToBase64, type LockAttachmentInput } from '../encrypt/data';
import { tryGetSettings } from '../core/settings-provider';
import {
  diaryDateFromLegacyPath,
  diaryDayDateFromOwnPath,
  diaryEntryPath,
  diaryMetaFromEntryPath,
  parseDiaryBlockHeader,
  serializeDiaryBlockHeader,
} from '../core/diary-format';
import { DIARY_DIRECTORY, ENCRYPT_TAG, diaryDayPath, getTagEmoji, isDayFormat } from './config';
import { serializeLegacyBlock } from './legacy';
import type { DiaryEntry } from './types';
import { t } from '../i18n/strings';

// 加密分类标签名（ADR-0017；写入块标题、参与筛选/计数）——单一来源在 config，此处转出给 UI 层
export { ENCRYPT_TAG };

// ===== 解锁态（与保险箱同一 SafeManager 单例，共享解锁态；上锁通知由 ui 层订阅 encrypt:unlock-changed） =====

export function isUnlocked(): boolean {
  // 降级链：保险箱未初始化/设置未注入时视为未解锁，不阻断列表渲染（与 store 加密合并同策略）
  try {
    return getSafeManager().unlocked;
  } catch (e) {
    return false;
  }
}

// ===== 附件收集（正文里的 ![[...]] 图片/视频） =====

interface AttachmentInput extends LockAttachmentInput {}

/** 单附件体积上限（N9）：base64 放大 ~1.37 倍且与密文同驻内存，超限附件跳过不读——
 *  原文件仍留在盘上， vault 单条视频可达数百 MB（对照 thumb-cache 48MB 预览上限口径）。 */
const ATTACHMENT_MAX_BYTES = 64 * 1024 * 1024;

/** 附件收集结果：list = 收集成功的附件；oversized = 超限被跳过的路径（通知用） */
interface CollectedAttachments {
  list: AttachmentInput[];
  oversized: string[];
}

/**
 * 压缩预览层（与保险库「生成压缩预览」设置同源，2026-11-06）：
 * 保险库设置里 `encryptPreviewEnabled` 开（默认开）才生成；图片 canvas 缩放、视频抽首帧。
 * 这是可选增强，任何失败都返回 undefined，绝不阻塞加密主流程。
 */
async function buildPreviewData(path: string, b64: string): Promise<string | undefined> {
  try {
    const s = tryGetSettings() as
      | { encryptPreviewEnabled?: boolean; encryptPreviewSize?: string; encryptPreviewQuality?: string }
      | undefined;
    if (s?.encryptPreviewEnabled === false) return undefined;
    const size = parseInt(String(s?.encryptPreviewSize ?? ''), 10) || 384;
    const quality = parseFloat(String(s?.encryptPreviewQuality ?? '')) || 0.5;
    const src = `data:${mimeOf(path)};base64,${b64}`;
    const kind = kindOf(path);
    const res = kind === 'video' ? await videoFrame(src, size, quality) : await compressImage(src, size, quality);
    return res?.dataUrl;
  } catch {
    return undefined;
  }
}

async function collectAttachmentsForContent(content: string, datePath: string): Promise<CollectedAttachments> {
  const app = getApp();
  // 附件引用：metadataCache.embeds（Obsidian 自带链接信息）为主 + 正则兜底（collectNoteAttachmentPaths）
  const paths = collectNoteAttachmentPaths(app, datePath, content);
  /* 他引保护（issue 338）：被其他笔记同时引用的附件，原件保留在原路径、只加密一份镜像；
     还原时跳过写回。日记加密此前漏了这层检查，加密一篇会把别处还在用的图连带删掉。 */
  const shared = new Set<string>();
  try {
    for (const p of collectSharedAttachmentPaths(app, datePath, paths)) shared.add(p);
  } catch {
    /* 他引检查失败按「无他引」处理（与保险库同口径：功能不阻断） */
  }
  const list: AttachmentInput[] = [];
  const oversized: string[] = [];
  for (const p of paths) {
    try {
      const f = app.vault.getAbstractFileByPath(p);
      if (!f) continue;
      // N9 体积守卫：读取前按 stat.size 拦截，超大附件不读入内存（避免 base64 同驻 OOM）
      const stat = (f as { stat?: { size?: number } }).stat;
      if (stat && typeof stat.size === 'number' && stat.size > ATTACHMENT_MAX_BYTES) {
        oversized.push(p);
        continue;
      }
      const buf = await app.vault.readBinary(f as any);
      // 原始 base64（还原以原质量为准）+ 可选压缩预览层（保险库图文预览用）
      const data = bytesToBase64(new Uint8Array(buf));
      const previewData = await buildPreviewData(p, data);
      list.push({
        path: p,
        kind: kindOf(p),
        data,
        previewData,
        keptShared: shared.has(p) || undefined,
      });
    } catch (e) {
      /* 附件读取失败跳过该附件 */
    }
  }
  return { list, oversized };
}

// ===== 加密单个条目 =====

/**
 * 把一条普通日记加密移入保险箱。
 * @param entry 要加密的条目（其 tags 会追加 加密 写入块标题）
 * @returns 加密后的 DiaryEntry（encrypted=true）或 null
 */
export async function encryptEntry(entry: DiaryEntry): Promise<DiaryEntry | null> {
  const safe = getSafeManager();
  if (!safe.unlocked) throw new Error(t('未解锁，无法加密日记'));

  const tags = [...new Set([...entry.tags, ENCRYPT_TAG])];
  // 块格式 v2（ADR-0130）：头行 `# 标签名/标签名 HH:mm`——emoji 表不再参与加密链路
  const block = `${serializeDiaryBlockHeader(tags, entry.time)}\n${entry.content.trim()}`;
  // 来源条目文件路径：加密时来自条目（filename=完整路径），缺省按目录+日期时间拼
  const datePath = entry.filePath || diaryEntryPath(DIARY_DIRECTORY, entry.date, entry.time);
  const { list: attachments, oversized } = await collectAttachmentsForContent(entry.content || '', datePath);

  // N9：全部附件超限 → 整条拒绝（密文缺媒体已不完整，硬加密徒增一份大密文）
  if (attachments.length === 0 && oversized.length > 0) {
    notify(
      t('加密取消：条目引用的 {n} 个附件都超过 64MB，未加密（原文件仍留在盘上）。请先移出大媒体再加密。', { n: oversized.length }),
      { type: 'error' }
    );
    return null;
  }
  // N9：部分附件超限 → 继续加密其余附件，通知缺失面（原文件不动）
  if (oversized.length > 0) {
    notify(t('有 {n} 个附件过大（超过 64MB）未加密（原文件仍留在盘上）。', { n: oversized.length }), { type: 'warning' });
  }

  // D9：lockNote 本就返回入库的 SafeNote——不再取 notes[length-1]（耦合「追加在末尾」实现，
  // 并发/插序变化即错链 noteId）
  const note = await safe.lockNote(
    {
      path: datePath,
      title: t('{date} · {time} 日记', { date: entry.date, time: entry.time }),
      kind: 'diary-entry',
      content: block,
      attachments,
    }
  );

  return {
    ...entry,
    tags,
    emoji: tags.map((t) => getTagEmoji(t)).join(''),
    encrypted: true,
    noteId: note.id,
  };
}

// ===== 读取全部加密日记 =====

/**
 * 从解锁的保险箱读全部 diary-entry 加密日记 → 解密并解析成 DiaryEntry 列表。
 * 未解锁返回 []（Q21-a 完全不可见）。
 */
export async function loadEncryptedEntries(): Promise<DiaryEntry[]> {
  const safe = getSafeManager();
  if (!safe.unlocked || !safe.manifest) return [];
  const out: DiaryEntry[] = [];
  for (const note of safe.manifest.notes) {
    if (note.kind !== 'diary-entry') continue;
    try {
      const plain = await safe.getDiaryEntryPlain(note.id);
      if (plain === null || plain === undefined) continue;
      // 日期从来源条目文件路径还原（ADR-0131：note.path = `我的/日记/YYMMDDHHmm(-N).md`）。
      // N7：ADR-0131 之前加密的历史清单，note.path 是旧日期文件名（`2024-05-01.md` 形态）——
      // 补 diaryDateFromLegacyPath 兜底换算（与 encrypt/data.ts mergeDiaryBlock 同套兜底），
      // 否则解锁后这些条目不上墙、无解密入口（还原路径有兜底而加载路径没有，口径不一致）。
      const meta = diaryMetaFromEntryPath(note.path);
      const date =
        meta?.date ?? diaryDayDateFromOwnPath(note.path) ?? diaryDateFromLegacyPath(note.path);
      if (!date) continue;
      const entry = parseDiaryBlock(plain, date, note.id, note.path);
      if (entry) out.push(entry);
    } catch (e) {
      /* 单篇解密失败跳过，不阻断其余 */
    }
  }
  return out;
}

/** 把一个 `# 标签名/标签名 HH:mm\n正文` 块（v2）解析成 DiaryEntry（带 encrypted/noteId） */
function parseDiaryBlock(block: string, date: string, noteId: string, notePath?: string): DiaryEntry | null {
  const lines = block.replace(/\r\n/g, '\n').split('\n');
  const head = parseDiaryBlockHeader(lines[0] ?? '');
  if (!head) return null;
  const time = head.time;
  const [h, min] = time.split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(min)) return null;
  // 头行标签名由契约解析（`/` 分隔，去重保序）；空缺回退「日记」
  const tags: string[] = head.tags.length ? [...head.tags] : ['日记'];
  const content = lines.slice(1).join('\n').trim();
  return {
    date,
    time,
    timeValue: h * 100 + min,
    tags,
    emoji: tags.map((t) => getTagEmoji(t)).join(''),
    content,
    filename: notePath || date,
    filePath: notePath,
    lineNumber: 0,
    encrypted: true,
    noteId,
    id: `enc-diary-${noteId}`,
  };
}

// ===== 删除加密条目（永久销毁密文） =====

export async function deleteEncryptedEntry(noteId: string): Promise<void> {
  const safe = getSafeManager();
  if (!safe.unlocked) throw new Error(t('未解锁'));
  await safe.removeNote(noteId);
}

// ===== 降级/改分类（恢复 merge 回原 md，解密即删；旧称「取出即删」） =====

/**
 * 还原落点按当前日记目录重算（D9 后半）：加密时固化的是「当时」的文件路径，
 * 用户改过日记目录后直接还原会 merge 进旧目录（墙读新目录 → 条目凭空消失）。
 * 规则（ADR-0130 / 2026-11-05 补 day 格式）：
 * - 条目文件形状 → 只换目录段指向当前日记目录（同刻冲突由 mergeDiaryBlock 的后缀让位处理）；
 * - day 日期文件形状（当前格式 / 内置四种）→ 按**当前日期格式**重算当天文件路径；
 * - 其余形状保持原路径不动。
 */
async function realignRestorePath(noteId: string): Promise<void> {
  const safe = getSafeManager();
  const note = safe.manifest?.notes?.find((n) => n.id === noteId);
  if (!note || note.kind !== 'diary-entry') return;
  const base = note.path.split('/').pop() || '';
  const dayDate = diaryMetaFromEntryPath(base) ? null : diaryDayDateFromOwnPath(note.path);
  const target = diaryMetaFromEntryPath(base)
    ? DIARY_DIRECTORY
      ? `${DIARY_DIRECTORY}/${base}`
      : base
    : dayDate
      ? diaryDayPath(DIARY_DIRECTORY, dayDate)
      : note.path;
  if (target === note.path) return;
  note.path = target;
  try {
    await safe.saveManifest();
  } catch (e) {
    /* 清单落盘失败不阻断还原：内存路径已更新，本次还原落新目录 */
  }
}

/** 构造还原块：以 newTags 重建头行（丢弃加密，保留 HH:mm 与正文）。
 *  - entry 格式：v2 标签名制 `# 标签/标签 HH:mm`；
 *  - day 格式：旧格式 `# emoji HH:mm`（写回当天日期文件，由 encrypt 域 merge 落位）。
 *  D10：newTags 滤掉「加密」后为空时兜底「日记」——原样保留会把「加密」写回头行。 */
async function buildRestoreBlock(noteId: string, newTags?: string[]): Promise<string | null> {
  const plain = await getSafeManager().getDiaryEntryPlain(noteId);
  if (plain === null || plain === undefined) return null;
  const lines = plain.replace(/\r\n/g, '\n').split('\n');
  const head = parseDiaryBlockHeader(lines[0] ?? '');
  if (!head) return null;
  const kept = (newTags ?? []).filter((t) => t !== ENCRYPT_TAG);
  const seqTags = kept.length > 0 ? kept : ['日记'];
  if (isDayFormat()) {
    return serializeLegacyBlock(seqTags, head.time, lines.slice(1).join('\n'));
  }
  return `${serializeDiaryBlockHeader(seqTags, head.time)}${lines.length > 1 ? '\n' + lines.slice(1).join('\n') : ''}`;
}

/**
 * 改分类降级（Q20-a）：加密日记改类型 = 还原 + 以新标签重建标题行。
 * 解密 = 传入去「加密」后的原标签（reclassifyEntry），标题 emoji 不残留 🔐。
 * 调用方负责刷新。
 */
export async function reclassifyEntry(noteId: string, newTags: string[]): Promise<boolean> {
  await realignRestorePath(noteId); // D9：还原目录按当前设置重算
  const block = await buildRestoreBlock(noteId, newTags);
  if (block === null) return false;
  return getSafeManager().restoreDiaryEntry(noteId, block, DIARY_DIRECTORY);
}
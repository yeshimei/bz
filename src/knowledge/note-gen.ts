/**
 * 文献笔记生成（literature 域，ADR-0071：AI 回迁 bz 插件侧）
 * - 视频文献（type: video，frontmatter 九键：title/tags/summary/source/date/author/sourceTitle/type/domain，
 *   正文 = 转写原文或 LLM 校对稿（开关口径，ADR-0222——旧「润色转录」已退役）+ 视频双链——ticket 151 补回：videoPath 非空时正文尾部嵌 `![[路径]]`，
 *   ADR-0066「保留视频原件」关（keepVideo=false）时 videoPath 为 null，无视频段）
 * - 视频文献·切片任务（task.start/end 有值）多一个 `clip` 键记「这笔记只覆盖哪一段」，ADR-0261
 * - 术语文献（type: term，frontmatter 四键：title/type/domain/date + 可选 source/sourceTitle（术语来源，ADR-0116），
 *   正文=一段百科式简介；term 与 title 同值的历史冗余键已退役，ADR-0169——存量由 backfillNotes 清理）
 * - 段落文献（type: passage，issue 309：用户粘一段文字 → AI 自动出标题 + 领域 + 整理正文；
 *   frontmatter 四键同术语结构，正文=原文事实的整理，不得添加原文没有的信息）
 * - 图版文献（type: image，issue 312：拖入/粘贴一张图 → AI 读图出标题 + 领域 + 解读正文；
 *   图片本体落 `<文献目录>/assets/`，正文 = 图片嵌入 + 解读，嵌入写 vault 相对全路径）
 * - 旧笔记自动补全（type 启发式 + domain AI，补过落库不重复）
 */
import { createAI } from '../core/ai';
import { proofreadPieces } from '../core/asr-proofread';
import { notice } from '../core/notice';
import { localNow } from '../core/ui/str';
import { withTimeout } from '../core/http';
import { getApp } from '../core/app';
import { resolveAssetDir, domainAssetsDir, cleanDir } from '../core/attachment-dir';
import { DEFAULT_CARDBOX_DIR, normalizeBoxDir } from '../core/knowledge-boxes';
import { tryGetSettings } from '../core/settings-provider';
import { t } from '../i18n/strings';

/**
 * 文献目录（设置值；未配置 = 空串）。
 *
 * 刻意不再回落 `文献盒` 字面量（2026-10-31 发版 review #1）：回落让「未配置」只在界面上成立，
 * 命令入口一旦绕过引导态，笔记就写进一个用户没选过的目录——面板仍显示「未配置」，
 * 他之后再配成别的文件夹，这批笔记在界面里永远不出现。空串交给写盘侧明确拒绝。
 */
function litDir(): string {
  return cleanDir(tryGetSettings()?.knowledgeDirectory);
}

import type { App } from 'obsidian';
import { partialStringField } from './partial-json';
import { quoteYaml, serializeTermSource, upgradeSourceLine, type TermSource } from './source';

/** 领域词表解析（逗号/顿号分隔、去空、去重）；空 → [] = AI 自由写 */
export function parseDomainList(raw: string | undefined | null): string[] {
  return [...new Set(String(raw ?? '').split(/[,，、]/).map((s) => s.trim()).filter(Boolean))];
}

/** 文件命名清洗：Windows 非法字符 + 空白折叠 + 截断 50 + 空兜底 */
function sanitizeMdTitle(s: unknown): string {
  const t = String(s ?? '').replace(/[\\/:*?"<>|#^[\]]/g, '_').replace(/\s+/g, ' ').trim().slice(0, 50);
  return t || '文献笔记';
}

/** 转录分块：优先句边界（。！？；）切，单块不超 maxLen；超长单句硬切 */
export function chunkTranscript(text: string, maxLen = 4000): string[] {
  const src = String(text || '').trim();
  if (!src) return [];
  const segs = src.split(/(?<=[。！？!?；;])/).map((s) => s.trim()).filter(Boolean);
  const chunks: string[] = [];
  let cur = '';
  for (const seg of segs) {
    if (cur && (cur + seg).length > maxLen) { chunks.push(cur); cur = ''; }
    if (seg.length <= maxLen) { cur += seg; continue; }
    if (cur) { chunks.push(cur); cur = ''; }
    let rest = seg;
    while (rest.length > maxLen) { chunks.push(rest.slice(0, maxLen)); rest = rest.slice(maxLen); }
    cur = rest;
  }
  if (cur) chunks.push(cur);
  return chunks;
}

/** 自动分段的每段目标长度（字符）。中文阅读舒适区约 3-5 句，150 字上下是转写稿的经验值 */
const PARAGRAPH_TARGET = 150;
/** 单句超过「目标段长 × 本倍数」才允许硬切——否则宁可这一段略长，也不把一句话劈成两段 */
const PARAGRAPH_SENTENCE_MAX = 2;
/** 句末标点（与 chunkTranscript 同集合：中文全角 + 英文感叹/问号/分号） */
const SENTENCE_END = '。！？!?；;';
/** 闭合标点：切句后跟在句号后面的右引号/右括号，要收回上一句，不能落到下一句开头 */
const CLOSERS = '”’」』】》）)]';

/** 切句：句末标点留句尾，紧跟的闭合标点收回上一句（“走吧。”不能把右引号甩到下一句） */
function splitSentences(text: string): string[] {
  const raw: string[] = [];
  let cur = '';
  for (const ch of text) {
    cur += ch;
    if (SENTENCE_END.includes(ch)) { raw.push(cur); cur = ''; }
  }
  if (cur.trim()) raw.push(cur);
  const out: string[] = [];
  for (const s of raw) {
    let head = s;
    let front = '';
    while (head && CLOSERS.includes(head[0])) { front += head[0]; head = head.slice(1); }
    if (front && out.length) out[out.length - 1] += front;
    else head = front + head;
    if (head.trim()) out.push(head.trim());
  }
  return out;
}

/** 超长假句硬切：优先在逗号/顿号/冒号后断，断不出来再按长度等分 */
function hardSplitSentence(text: string, max: number): string[] {
  const parts = text.split(/(?<=[，、：,;])/).map((p) => p.trim()).filter(Boolean);
  const out: string[] = [];
  let cur = '';
  for (const p of parts) {
    if (cur && cur.length + p.length > max) { out.push(cur); cur = ''; }
    if (p.length > max) {
      if (cur) { out.push(cur); cur = ''; }
      for (let i = 0; i < p.length; i += max) out.push(p.slice(i, i + max));
      continue;
    }
    cur += p;
  }
  if (cur) out.push(cur);
  return out;
}

/**
 * 影像笔记正文自动分段（ADR-0295）：只改排版，一个字不改——
 * 按句末标点切句，累积到目标段长即断段，段间空行；超长句优先在逗号处断，断不出来按长度等分。
 * 原文若已有空行分段（转写稿由校对通道分段、或用户手改过），按原有段落逐段重排，不并段。
 * 空白归一：中文之间换行/空格直接去掉，英文单词间保留一个空格（避免把英文粘连）。
 */
export function paragraphizeTranscript(text: string, targetLen = PARAGRAPH_TARGET): string {
  const target = Number.isFinite(targetLen) && targetLen > 0 ? Math.floor(targetLen) : PARAGRAPH_TARGET;
  const blocks = String(text ?? '').split(/\n{2,}/).map((b) => b.trim()).filter(Boolean);
  if (!blocks.length) return '';
  const one = (block: string): string => {
    const flat = block
      .split(/\n+/).map((s) => s.trim()).filter(Boolean).join(' ')
      // 中文之间不该有空格（转写稿按行折行时会产生），英文单词间保留
      .replace(/([\u4e00-\u9fa5，。！？；：、（）《》“”‘’])[ \t]+(?=[\u4e00-\u9fa5，。！？；：、（）《》“”‘’])/g, '$1')
      .replace(/[ \t]{2,}/g, ' ')
      .trim();
    if (!flat) return '';
    const sentences = splitSentences(flat)
      .flatMap((s) => (s.length <= target * PARAGRAPH_SENTENCE_MAX ? [s] : hardSplitSentence(s, target)));
    const paras: string[] = [];
    let cur = '';
    for (const s of sentences) {
      if (cur && cur.length + s.length > target) { paras.push(cur); cur = ''; }
      cur += s;
    }
    if (cur) paras.push(cur);
    return paras.join('\n\n');
  };
  return blocks.map(one).filter(Boolean).join('\n\n');
}

/** AI 返回 JSON 容错解析：剥 markdown 围栏 + 残留文本提取；失败抛错带片段 */
export function parseAiJson(raw: string): any {
  const cleaned = String(raw || '').replace(/```(?:json)?\s*/gi, '').replace(/```/g, '').trim();
  try { return JSON.parse(cleaned); } catch { /* 走提取 */ }
  const m = cleaned.match(/\{[\s\S]*\}/);
  if (m) { try { return JSON.parse(m[0]); } catch { /* 抛错 */ } }
  throw new Error(t('AI 返回的不是 JSON：{raw}', { raw: cleaned.slice(0, 120) }));
}

/** 流式进度快照（ADR-0152）：每次 delta 到达后回调一次，值 = 当前已能解出的字段，未到达 = null */
export interface DraftFields {
  title: string | null;
  domain: string | null;
  summary: string | null;
}

/** 草稿生成的调用方钩子（ADR-0152）：onProgress 逐字刷新预览；signal 中止在途请求（关窗 / 再点生成） */
export interface DraftHooks {
  onProgress?: (fields: DraftFields) => void;
  signal?: AbortSignal;
}

/**
 * 组装 `ai.json()` 的流式选项（ADR-0152）：core/ai 的 `onDelta` 只给「增量片段」，
 * 这里自己累积全文，每帧拿累积前缀重算三个字段——累积文本在任意时刻都是最终 JSON 的前缀，
 * 故抽取器无需状态机（见 partial-json.ts）。
 * 不传 onProgress 时不接 `onDelta`：请求退回纯非流式形态，连每帧扫描的开销都不付
 * （非流式降级路径同样没有 `onDelta` 可喂，界面契约由 UI 侧统一收口）。
 */
function draftAiOptions(hooks?: DraftHooks): { onDelta?: (delta: string) => void; signal?: AbortSignal } {
  const onProgress = hooks?.onProgress;
  let onDelta: ((delta: string) => void) | undefined;
  if (onProgress) {
    let acc = '';
    onDelta = (delta: string) => {
      acc += delta;
      onProgress({
        title: partialStringField(acc, 'title'),
        domain: partialStringField(acc, 'domain'),
        summary: partialStringField(acc, 'summary'),
      });
    };
  }
  return { onDelta, signal: hooks?.signal };
}

/**
 * 正文空值守卫（ADR-0152 决策 6）：空正文不得成为草稿——否则「半篇 / 空篇」能一路走到确认写入。
 * 与「截断」互补：JSON 被截断时 parseAiJson 先抛错，JSON 完整但正文空时由这里拦下。
 */
function requireSummary(v: unknown): string {
  const s = String(v ?? '').trim();
  if (!s) throw new Error(t('AI 未返回正文'));
  return s;
}

/** 领域判定指令：有词表从词表选（可自定义），空词表自由写 */
function domainInstruction(list: string[]): string {
  if (!list.length) return '"domain": "领域，用一个中文词"';
  return `"domain": "从以下领域选一个最贴近的：${list.join('、')}；都不贴切可写一个新的中文领域词"`;
}

function nowStamp(): string {
  return localNow(); // issue 365 收编：原手写与 core/ui/str localNow 逐字等价
}

/**
 * 单次 AI 调用超时上限（withTimeout，core/http 单源收编；ticket 138 §1.3）。
 * 底层 ai.json 无法中途取消，超时只是让调用方得以跳过该条继续整批，
 * 挂起的 AI Promise 的 settle 结果被丢弃（本条已按超时处理，不算 AI 未配置）。
 */
const BACKFILL_AI_TIMEOUT_MS = 25000;

/** 写唯一路径笔记（永不覆盖；目录不存在自动建） */
export async function writeUniqueNote(dir: string, baseName: string, content: string): Promise<string> {
  const app = getApp();
  const folder = String(dir || '').replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
  // 目录没定就不写：落进库根或某个用户没选过的目录，那篇笔记他根本找不到
  if (!folder) throw new Error(t('知识盒还没定文献文件夹：先在设置里选一个'));
  let path = `${folder}/${baseName}.md`;
  for (let i = 2; app.vault.getAbstractFileByPath(path); i++) path = `${folder}/${baseName}_${i}.md`;
  try {
    const exists = await app.vault.adapter.exists(folder);
    if (!exists) await app.vault.createFolder(folder);
  } catch { /* 目录已存在等 */ }
  await app.vault.create(path, content);
  return path;
}

/**
 * 名词重名查重（ADR-0143/issue 328，只做名词入口）：输入经 sanitizeMdTitle 清洗后与文献目录
 * 既有 md 比对——path 构造与撞名判定同 writeUniqueNote，命中的正是「不拦就会变 _2」的情况。
 * 段落 / 图版 / 影像标题由 AI 生成，刻意不查（重名由 writeUniqueNote 兜底 _2 并列）。
 * 命中返回既有路径，无重复返回 null。
 */
export function findDuplicateTermNote(term: string): string | null {
  const app = getApp();
  const dir = litDir();
  if (!dir) return null; // 未配置：没有可比对的目录，交给入口的引导态
  const path = `${dir}/${sanitizeMdTitle(term)}.md`;
  return app.vault.getAbstractFileByPath(path) ? path : null;
}

/**
 * 元数据取样上限（字符，ADR-0261）：一次调用只喂这么多，约等于两三分钟口播——
 * 够判主题与领域，又不至于把单次请求撑大。
 */
const META_EXCERPT_MAX = 4000;

/**
 * 元数据取样（ADR-0261）：正文是全篇拼起来的，元数据却只喂一次调用。早先固定喂 chunks[0]，
 * 长转写的标题因此只反映开头，而结论和落点常在结尾。规则：单块直出；
 * 多块取「开头 3/4 + 省略号 + 结尾 1/4」，两头都看得到。
 */
export function metaExcerpt(chunks: string[], maxLen = META_EXCERPT_MAX): string {
  const all = (Array.isArray(chunks) ? chunks : []).map((c) => String(c ?? '')).filter((c) => c.trim());
  if (!all.length) return '';
  if (all.length === 1) return all[0].slice(0, maxLen);
  const tail = Math.floor(maxLen / 4);
  const head = all[0].slice(0, Math.max(0, maxLen - tail - 2)); // 2 = 「……」自身占位
  return `${head}……${all[all.length - 1].slice(-tail)}`;
}

/**
 * 切片范围标签（ADR-0261）：任务 start/end → "1:49-3:56"；两端都空 = 整片 → null。
 * 只拼接不重排格式：用户怎么填就怎么记，与任务记录同一口径（没填的那头不补默认值）。
 */
export function clipRangeLabel(clip?: { start?: string | null; end?: string | null } | null): string | null {
  const parts = [String(clip?.start ?? '').trim(), String(clip?.end ?? '').trim()].filter(Boolean);
  return parts.length ? parts.join('-') : null;
}

/**
 * 生成影像文献笔记：元数据（title/tags/summary/domain，一次 JSON 调用，非文本润色，保留）→
 * 正文文本档（ADR-0222 / issue 518）：LLM 校对开 = 分块「只修错不创作」校对后拼接；关 = 转写
 * 原文直出——旧「分块润色」已退役（用户 2026-09-29 拍板），本链路对文本的 LLM 处理只剩校对一档。
 * videoPath 非空时正文尾部附媒体双链（ADR-0066/0073，ticket 151 补回）。返回 vault 相对笔记路径。
 * ADR-0261：标题/简介以文稿为唯一依据——整片任务把视频标题当「仅背景」附上，切片任务**不喂**
 * 整条视频的标题（片段之外的结论会被模型当成片段内容写进标题），并把覆盖范围落成 `clip` 键。
 * ADR-0296：mediaKind='audio'（本机音声）时 type 写 audio、标签与文案改口径；url 为空
 * （本机文件没有出处链接）时不落 source 键——sourceTitle 记原文件名，正文尾部嵌库内那份。
 */
export async function generateVideoNote(opts: {
  transcript: string;
  videoTitle: string;
  url: string;
  uploader: string;
  videoPath?: string | null;
  /** 媒体类型（ADR-0296；缺省 video = 旧行为） */
  mediaKind?: 'video' | 'audio';
  /** 剪辑范围（task.start/end；两端都空 = 整片）：决定元数据依据什么写、笔记落不落 clip 键（ADR-0261） */
  clip?: { start?: string | null; end?: string | null } | null;
}): Promise<string> {
  const ai = createAI();
  const s = tryGetSettings();
  const list = parseDomainList(s.knowledgeDomainList);
  const chunks = chunkTranscript(opts.transcript);
  const clip = clipRangeLabel(opts.clip);
  const audio = opts.mediaKind === 'audio';
  const kindWord = audio ? '音声' : '视频';
  // 元数据（一次 JSON 调用：标题/标签/简介/领域）
  const metaPrompt = [
    '你是文献整理助手。根据下方转写文稿生成文献笔记元数据。只输出 JSON，不要任何解释：',
    `{"title":"15-30字的中文完整陈述句，不得使用疑问句或疑问语气（为何/为什么/怎么/如何/吗/呢），禁止冒号、破折号、句中句号问号，需要连接时用逗号","tags":["3-6个中文标签，每个不超过5个字，涵盖主题领域、关键概念、应用场景"],"summary":"一句话简介，不超过60字",${domainInstruction(list)}}`,
    `硬约束：标题与简介只能写转写文稿里确实讲到的东西——文稿没有提到的人物、事件、结论、数字，一律不得写进标题或简介；不得拿${kindWord}标题里的说法代替文稿内容。所有字段一律使用简体中文。`,
    `【转写文稿】\n${metaExcerpt(chunks)}`,
    clip
      ? `【本笔记只覆盖${kindWord} ${clip} 这段片段】标题与简介只描述这段片段本身，不要替整条${kindWord}下结论。`
      : `【${kindWord}标题·仅背景参考，不是文稿内容】${opts.videoTitle || '未命名'}`,
  ].join('\n\n');
  const metaRaw = await ai.json(metaPrompt);
  const meta = parseAiJson(metaRaw);
  // 兜底命名：整片可以退回视频标题；切片不行——那是整条视频的题目，不是这段片段的（ADR-0261）
  const fallbackTitle = clip ? '未命名' : (opts.videoTitle || '未命名');
  const title = String(meta?.title || '').trim() || fallbackTitle;
  const tags = Array.isArray(meta?.tags) ? meta.tags.map(String).filter(Boolean).slice(0, 6) : [];
  const summary = String(meta?.summary || '').trim();
  const domain = String(meta?.domain || '').trim();
  // 正文文本档：LLM 校对开 = 分块只修错（失败原文直出，任务不炸）；关 = 原文直出（ADR-0222）
  let bodies = chunks;
  if (s.asrLlmProofread === true && chunks.length) {
    const r = await proofreadPieces(chunks, { contextNote: `${audio ? '音声' : '视频'}语音转写文稿（讲解/独白，按原顺序切块）` });
    if (r.failed) notice(t('LLM 校对失败——按转写原文生成文献正文'), 'warning');
    else bodies = r.texts;
  }
  const whole = bodies.join('');
  // 自动分段（ADR-0295）：只改排版、不动一个字；开关关 = 整段直出（旧行为）
  const bodyText = s.knowledgeAutoParagraph === false ? whole : paragraphizeTranscript(whole);
  // 视频双链（ticket 151 补回，ADR-0066）：CLI 交付的 mp4 vault 相对路径 → 正文尾部嵌 `![[…]]`；
  // keepVideo=false（未交付）时 videoPath 为 null → 无视频段
  const videoSection = opts.videoPath
    ? `![[${String(opts.videoPath).replace(/\\/g, '/')}]]`
    : null;
  const fm = [
    '---',
    `title: ${quoteYaml(title)}`,
    'tags:',
    tags.map((t) => `  - ${quoteYaml(t)}`).join('\n'),
    `summary: ${quoteYaml(summary)}`,
    // 本机文件没有出处链接（ADR-0296）：不落 source 键，别写成空串让回读方以为「有来源但为空」
    ...(opts.url ? [`source: ${quoteYaml(opts.url)}`] : []),
    `date: ${quoteYaml(nowStamp())}`,
    `author: ${quoteYaml(opts.uploader)}`,
    `sourceTitle: ${quoteYaml(opts.videoTitle)}`,
    ...(clip ? [`clip: ${quoteYaml(clip)}`] : []),
    `type: ${audio ? 'audio' : 'video'}`,
    `domain: ${quoteYaml(domain)}`,
    '---',
  ].join('\n');
  const body = [fm, bodyText, videoSection].filter(Boolean).join('\n\n');
  return writeUniqueNote(litDir(), sanitizeMdTitle(title), body);
}

/** 术语 AI 简介提示词（预览/落盘共用同一指令，领域词表一致）。
 *  字段顺序（ADR-0152 决策 10）：domain 在前、summary 在后——领域是短字段、正文是长字段，
 *  让属性区的领域行早早落值、正文随后逐字长出，与「界面立刻在位、内容依次到位」一致。 */
function termPrompt(term: string, list: string[]): string {
  return `你是百科知识整理助手。为术语「${term}」生成一篇文献笔记。只输出 JSON，不要任何解释：
{${domainInstruction(list)},"summary":"一段关于该术语的简明介绍（百科总结式，150-300字简体中文，连贯成文，涵盖定义、核心要点与必要背景）"}`;
}

/**
 * 术语 AI 预览（纯生成、不落盘，ticket 138 §2.1 契约变更）：
 * 只调 AI 返回 {summary, domain}，供术语面板预览（领域/正文纯内存可编辑）；
 * 确认写入才调 generateTermNote 落盘——预览阶段文献目录不出现任何文件。
 * hooks（ADR-0152）：onProgress 逐字刷新预览、signal 中止在途请求；不传 = 行为与旧版一致。
 */
export async function generateTermDraft(term: string, hooks?: DraftHooks): Promise<{ summary: string; domain: string }> {
  const ai = createAI();
  const s = tryGetSettings();
  const list = parseDomainList(s.knowledgeDomainList);
  const text = String(term || '').trim();
  if (!text) throw new Error(t('术语为空'));
  const raw = await ai.json(termPrompt(text, list), draftAiOptions(hooks));
  const meta = parseAiJson(raw);
  return {
    summary: requireSummary(meta?.summary),
    domain: String(meta?.domain || '').trim(),
  };
}

/** 术语简介总结（ticket 155）：对已生成的简介做一次 AI 精简（保留定义与关键事实、压缩篇幅），返回纯文本 */
export async function summarizeTermSummary(text: string): Promise<string> {
  const ai = createAI();
  const trimmed = String(text || '').trim();
  if (!trimmed) throw new Error(t('内容为空'));
  const out = await ai.chat(
    `你是文字编辑。把下面的术语介绍压缩成更精简的一段话：保留术语定义与关键事实，删除冗余表述与重复内容，长度约为原文的一半。输出必须是简体中文。直接输出结果，不要解释、不要加标题、不要列表。

【原文】
${trimmed}`,
  );
  const s = String(out || '').trim();
  if (!s) throw new Error(t('AI 返回为空'));
  return s;
}

/**
 * 生成术语文献笔记：frontmatter（title/type/domain/date + 可选 source/sourceTitle）+ 简介正文落盘。
 * 返回 vault 相对笔记路径。
 * 可选 summary/domain：传入即**跳过 AI、所见即所得**（终审 P1-4——术语面板确认写入传面板当前值，
 * 不再重跑一次 AI 造成与预览不一致、也不浪费一次调用）；不传则走 generateTermDraft（AI 生成）。
 * 可选 source：术语来源（ADR-0116）——内部笔记写原生双链 `[[路径|名]]`（Obsidian 反向链接原生可溯），
 * 外部链接写 url 原文 + 抓到的页面标题落 sourceTitle；仅记录不参与生成、不回写任何笔记。
 */
export async function generateTermNote(opts: {
  term: string;
  summary?: string;
  domain?: string;
  source?: TermSource | null;
}): Promise<string> {
  const s = tryGetSettings();
  const term = String(opts.term || '').trim();
  if (!term) throw new Error(t('术语为空'));
  // summary 显式传入（含空串）→ 跳过 AI、所见即所得；不传 → 走 generateTermDraft 恰好一次
  let summary: string;
  let domain: string;
  if (opts.summary === undefined) {
    const draft = await generateTermDraft(term);
    summary = draft.summary;
    domain = draft.domain;
  } else {
    summary = String(opts.summary).trim();
    domain = String(opts.domain ?? '').trim();
  }
  const fm = [
    '---',
    `title: ${quoteYaml(term)}`,
    'type: term',
    `domain: ${quoteYaml(domain)}`,
    `date: ${quoteYaml(nowStamp())}`,
  ];
  const src = serializeTermSource(opts.source);
  if (src) {
    fm.push(`source: ${quoteYaml(src.source)}`);
    if (src.sourceTitle) fm.push(`sourceTitle: ${quoteYaml(src.sourceTitle)}`);
  }
  fm.push('---');
  const body = [fm.join('\n'), summary].filter(Boolean).join('\n\n');
  return writeUniqueNote(litDir(), sanitizeMdTitle(term), body);
}

/** 段落 AI 整理提示词（预览/落盘共用；issue 309）。
 *  字段顺序（ADR-0152 决策 10）：domain → title → summary，短字段在前，正文最后流出。 */
function passagePrompt(text: string, list: string[]): string {
  return `你是文献整理助手。把下方这段文字整理成一篇文献笔记。只输出 JSON，不要任何解释：
{${domainInstruction(list)},"title":"15-30字的中文完整陈述句，概括这段文字在讲什么；不得使用疑问句或疑问语气（为何/为什么/怎么/如何/吗/呢），禁止冒号、破折号、句中句号问号，需要连接时用逗号","summary":"整理后的正文（保留原文的全部事实与要点，删去口水话、重复表述，可分自然段）"}
硬约束：正文只能来自原文，不得添加原文没有的事实、数字或结论，不得写成读后感。所有字段一律使用简体中文。

【原文】
${text}`;
}

/**
 * 段落 AI 草稿（issue 309，纯生成不落盘）：一段文字 → 自动标题 + 领域 + 整理正文，
 * 供段落面板预览（三项纯内存可改）；确认写入才调 generatePassageNote 落盘。
 * 上限 30 万字拒收由面板负责，此处只做空值校验。
 * hooks（ADR-0152）：onProgress 逐字刷新预览（领域 / 标题 / 正文依次到位）、signal 中止在途请求。
 */
export async function generatePassageDraft(text: string, hooks?: DraftHooks): Promise<{ title: string; summary: string; domain: string }> {
  const ai = createAI();
  const s = tryGetSettings();
  const list = parseDomainList(s.knowledgeDomainList);
  const trimmed = String(text || '').trim();
  if (!trimmed) throw new Error(t('段落为空'));
  const raw = await ai.json(passagePrompt(trimmed, list), draftAiOptions(hooks));
  const meta = parseAiJson(raw);
  return {
    title: String(meta?.title || '').trim(),
    summary: requireSummary(meta?.summary),
    domain: String(meta?.domain || '').trim(),
  };
}

/**
 * 生成段落文献笔记（issue 309）：frontmatter（title/type: passage/domain/date + 可选 source/sourceTitle）
 * + 整理正文落盘，返回 vault 相对笔记路径。
 * 可选 summary/domain 传入即**跳过 AI、所见即所得**（同术语口径：确认写入不重跑 AI）；
 * 标题缺失时回退目录内的首句兜底命名（不阻断落盘）。
 */
export async function generatePassageNote(opts: {
  title: string;
  summary?: string;
  domain?: string;
  source?: TermSource | null;
}): Promise<string> {
  const s = tryGetSettings();
  const title = String(opts.title || '').trim();
  const summary = String(opts.summary ?? '').trim();
  if (!title && !summary) throw new Error(t('段落为空'));
  const domain = String(opts.domain ?? '').trim();
  const fm = [
    '---',
    `title: ${quoteYaml(title || summary.slice(0, 30))}`,
    'type: passage',
    `domain: ${quoteYaml(domain)}`,
    `date: ${quoteYaml(nowStamp())}`,
  ];
  const src = serializeTermSource(opts.source);
  if (src) {
    fm.push(`source: ${quoteYaml(src.source)}`);
    if (src.sourceTitle) fm.push(`sourceTitle: ${quoteYaml(src.sourceTitle)}`);
  }
  fm.push('---');
  const body = [fm.join('\n'), summary].filter(Boolean).join('\n\n');
  return writeUniqueNote(litDir(), sanitizeMdTitle(title || summary), body);
}

// ---------- 图版（issue 312：图片 → 读图成文；图片本体与笔记同域落盘） ----------

/** 写唯一路径二进制（永不覆盖；目录不存在自动建）——writeUniqueNote 的二进制版（issue 312） */
export async function writeUniqueBinary(dir: string, baseName: string, ext: string, bytes: ArrayBuffer): Promise<string> {
  const app = getApp();
  const folder = String(dir || '').replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
  // 三跳全空（图片文件夹没设、Obsidian 没固定附件目录、卡片文件夹没配）：不写盘，绝不落库根
  if (!folder) throw new Error(t('还没定图片存哪：先在设置里配好卡片文件夹'));
  let path = `${folder}/${baseName}.${ext}`;
  for (let i = 2; app.vault.getAbstractFileByPath(path); i++) path = `${folder}/${baseName}_${i}.${ext}`;
  try {
    const exists = await app.vault.adapter.exists(folder);
    if (!exists) await app.vault.createFolder(folder);
  } catch { /* 目录已存在等 */ }
  await app.vault.createBinary(path, bytes);
  return path;
}

/** 图版读图提示词（issue 312；多图 issue 313：一组图合成一篇；JSON 契约与名词/段落一致）。
 *  descs（ADR-0145）：已填的逐图描述作为「用户图注」节喂给模型，标题/领域/解读更贴合；
 *  按图片序号对应列出，空白描述不列，全空则不加节（既有调用不传 descs 同样无节）。 */
function imagePrompt(list: string[], count: number, descs?: string[]): string {
  const multi = count > 1;
  const scope = multi
    ? `看下面这 ${count} 张图片，把它们**作为一组**生成一篇文献笔记`
    : '看这张图片，为它生成一篇文献笔记';
  const bodyAsk = multi
    ? '对这组图的整理说明（150-300字简体中文，连贯成文）：先说这组图共同在讲什么，再按图交代各自可见的内容与信息，图中含文字则整理其要点'
    : '对这张图的整理说明（150-300字简体中文，连贯成文）：图中含文字则整理其要点，是照片、示意图或图表则客观描述其可见内容与信息';
  let prompt = `你是文献整理助手。${scope}。只输出 JSON，不要任何解释：
{${domainInstruction(list)},"title":"15-30字的中文完整陈述句，概括${multi ? '这组图' : '这张图'}在讲什么；不得使用疑问句或疑问语气（为何/为什么/怎么/如何/吗/呢），禁止冒号、破折号、句中句号问号，需要连接时用逗号","summary":"${bodyAsk}"}
硬约束：只能写图中确实能看到的内容，不得臆测、不得补充图中没有的事实与数字、不得写成观后感。所有字段一律使用简体中文。`;
  const notes = (Array.isArray(descs) ? descs : [])
    .map((d, i) => ({ n: i + 1, d: String(d ?? '').trim() }))
    .filter((x) => x.d);
  if (notes.length) {
    prompt += `\n\n【用户图注】用户为其中部分图片写的描述，解读请贴合这些关注点：\n${notes.map((x) => `第 ${x.n} 张：${x.d}`).join('\n')}`;
  }
  return prompt;
}

/**
 * 图版 AI 草稿（issue 312，纯生成不落盘）：图片 data URL 列表（多图 issue 313）→ 自动标题 +
 * 领域 + 解读正文，供图版面板预览（三项纯内存可改）；确认写入才调 generateImageNote 落盘。
 * 可选 descs（issue 329 / ADR-0145）：与 imageUrls 按位对应的用户图注，进入「用户图注」节
 * 作为读图上下文（全空无节）。走 core/ai 的多模态通道（issue 311：content 数组 + image_url）。
 * hooks（ADR-0152）：onProgress 逐字刷新预览、signal 中止在途请求；不传 = 行为与旧版一致。
 */
export async function generateImageDraft(imageUrls: string[], descs?: string[], hooks?: DraftHooks): Promise<{ title: string; summary: string; domain: string }> {
  const ai = createAI();
  const s = tryGetSettings();
  const list = parseDomainList(s.knowledgeDomainList);
  // url 与图注成对过滤：无效 url 剔除时其图注一并剔除，保住逐位对应关系
  const pairs = (Array.isArray(imageUrls) ? imageUrls : []).map((u, i) => ({
    url: String(u || '').trim(),
    desc: String((Array.isArray(descs) ? descs[i] : '') ?? '').trim(),
  }));
  const valid = pairs.filter((p) => p.url);
  if (!valid.length) throw new Error(t('图片为空'));
  const raw = await ai.json(
    { text: imagePrompt(list, valid.length, valid.map((p) => p.desc)), images: valid.map((p) => p.url) },
    draftAiOptions(hooks),
  );
  const meta = parseAiJson(raw);
  return {
    title: String(meta?.title || '').trim(),
    summary: requireSummary(meta?.summary),
    domain: String(meta?.domain || '').trim(),
  };
}

/**
 * 图版图片落地目录：设置优先 → **跟随 Obsidian「默认新附件位置」**（core/attachment-dir 单源）
 * → 回落 **卡片文件夹下的 assets/**（2026-10-31 用户拍板：图版配图跟卡片盒走，不再落文献盒，
 * 也不再自带 `文献盒` 字面量缺省）。
 *
 * 卡片目录缺省按三盒口径归一（2026-11-07，ADR-0293 补）：那一行已从设置面板收起，
 * 空值必须回落到「卡片盒」，否则默认落点会退成 Obsidian 附件目录。归一之后本函数不会再
 * 产出空串（「三跳全空就拒写、绝不落库根」那条安全口径仍适用于别的域）。
 */
export function resolveImageDir(settings: { knowledgeImageFolder?: string; knowledgeCardboxDirectory?: string }): string {
  const cardbox = normalizeBoxDir(settings?.knowledgeCardboxDirectory, DEFAULT_CARDBOX_DIR);
  return resolveAssetDir(settings?.knowledgeImageFolder, domainAssetsDir(cardbox)).dir;
}

/**
 * 视频交付目录：与图版同一套三跳（显式设置 → Obsidian 固定附件位置 → <卡片文件夹>/media）。
 *
 * 为什么不再「留空交给外部工具默认」（issue 571）：工具包 rc 曾写死一台机器的绝对路径，
 * 换机器后视频落库外，CLI 只能把绝对路径回传，笔记里的 `![[…]]` 就成了别人打不开的死链。
 * 这里让空值也算出**库内**目录（末跳单独给媒体一个 media/，不与配图的 assets/ 混），
 * 由 processor 拼成绝对路径恒下发；卡片目录归一到「卡片盒」，本函数不会产出空串。
 */
export function resolveVideoDir(settings: { knowledgeOutputDir?: string; knowledgeCardboxDirectory?: string }): string {
  const cardbox = normalizeBoxDir(settings?.knowledgeCardboxDirectory, DEFAULT_CARDBOX_DIR);
  return resolveAssetDir(settings?.knowledgeOutputDir, cardbox ? `${cardbox}/media` : '').dir;
}

/**
 * 生成图版文献笔记（issue 312；多图与目录可配见 issue 313）：**先把图片本体逐张写进
 * 图片目录**（默认 `<卡片文件夹>/assets/`，可用设置 `knowledgeImageFolder` 改；文件名取最终标题、
 * 永不覆盖），再写笔记（frontmatter title/type: image/domain/date + 可选 source/sourceTitle；
 * 正文 = **先文字后图片**——读图解读在上、图片嵌入在下）。
 * 图片行语法分叉（ADR-0145）：该张有描述 → `![[路径|描述]]`，无描述 → `![[路径]]`，多图逐张
 * 对应；描述唯一载体是正文图片语法，**不设 frontmatter 键**。
 * 嵌入用全路径而非裸文件名：库里同名图很常见，裸名会指错。返回笔记路径。
 */
export async function generateImageNote(opts: {
  title: string;
  summary?: string;
  domain?: string;
  /** 图片本体列表（确认写入时才落盘；面板内的 data URL 只用于预览与投喂 AI）；desc = 该张用户图注（可选，ADR-0145） */
  images: Array<{ bytes: ArrayBuffer; ext: string; desc?: string }>;
  source?: TermSource | null;
}): Promise<string> {
  const s = tryGetSettings();
  const title = String(opts.title || '').trim();
  const summary = String(opts.summary ?? '').trim();
  if (!title && !summary) throw new Error(t('图版为空'));
  const images = (Array.isArray(opts.images) ? opts.images : []).filter((im) => im && im.bytes);
  if (!images.length) throw new Error(t('图版没有图片'));
  const dir = litDir();
  const name = sanitizeMdTitle(title || summary.slice(0, 30));
  const imageRoot = resolveImageDir(s);
  const imagePaths: string[] = [];
  for (const im of images) imagePaths.push(await writeUniqueBinary(imageRoot, name, im.ext || 'png', im.bytes));
  const domain = String(opts.domain ?? '').trim();
  const fm = [
    '---',
    `title: ${quoteYaml(title || name)}`,
    'type: image',
    `domain: ${quoteYaml(domain)}`,
    `date: ${quoteYaml(nowStamp())}`,
  ];
  const src = serializeTermSource(opts.source);
  if (src) {
    fm.push(`source: ${quoteYaml(src.source)}`);
    if (src.sourceTitle) fm.push(`sourceTitle: ${quoteYaml(src.sourceTitle)}`);
  }
  fm.push('---');
  // 文字在上、图片在下（issue 313 用户拍板）；图片行按有无描述分叉（ADR-0145）
  const imageLines = imagePaths.map((p, i) => {
    const desc = String(images[i]?.desc ?? '').trim();
    // 描述含 `]]` 会把嵌入语法提前闭合（别名截断、残文落正文）——插空格降级（issue 329 评审）
    return desc ? `![[${p}|${String(desc).replace(/\]\]/g, '] ]')}]]` : `![[${p}]]`;
  });
  const body = [fm.join('\n'), summary, ...imageLines].filter(Boolean).join('\n\n');
  return writeUniqueNote(dir, name, body);
}

/**
 * source 升级 · 文件半边（issue 329 / ADR-0144 §5「保存物化回写」；index.ts 跨域门面转发至此）：
 * 读目标笔记 → source.ts 的 upgradeSourceLine 做行级改写 → 写回。落位 note-gen 的口径：
 * 与 generate* 落盘同属「文献/笔记类用户文档写」（一次性读写，无竞态面）。
 * 返回 true = 已是内部形态（幂等，零写盘）或改写写盘成功；文件缺失 / 读失败 / 无可升级的
 * source（无 frontmatter、无 source 行、既非内部也非外链）返回 false 静默。
 */
export async function upgradeNoteSourceInFile(app: App, notePath: string, internalLink: string): Promise<boolean> {
  const path = String(notePath || '').trim();
  const link = String(internalLink || '').trim();
  if (!path || !link) return false;
  const file = app.vault.getAbstractFileByPath(path);
  if (!file || (file as any).isFolder) return false; // 缺文件：静默
  let content: string;
  try {
    content = await app.vault.read(file as any);
  } catch {
    return false;
  }
  const upgraded = upgradeSourceLine(content, link);
  if (upgraded === null) return false; // 无 frontmatter / 无 source / 既非内部也非外链
  if (upgraded !== content) await app.vault.modify(file as any, upgraded);
  return true;
}

// ---------- 旧笔记自动补全（type 启发式 + domain AI） ----------
/** 轻量解析 frontmatter（仅取键值字符串；P3-3：value 剥一层引号，避免 `type: "video"` 判定为缺 type 重复注入） */
export function parseFrontmatter(content: string): Record<string, string> {
  const out: Record<string, string> = {};
  const m = String(content || '').match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!m) return out;
  for (const line of m[1].split(/\r?\n/)) {
    const kv = line.match(/^([A-Za-z\u4e00-\u9fa5_]+):\s*(.*)$/);
    if (kv) {
      const raw = String(kv[2] ?? '').trim();
      const quoted = (raw.startsWith('"') && raw.endsWith('"')) || (raw.startsWith("'") && raw.endsWith("'"));
      out[kv[1].trim()] = quoted ? raw.slice(1, -1) : raw;
    }
  }
  return out;
}

/** 向 frontmatter 追加键值（保持引号包裹风格；无 frontmatter 则前置创建） */
export function injectFrontmatter(content: string, entries: string[]): string {
  const head = entries.map((kv) => {
    const [k, ...rest] = kv.split(':');
    const v = rest.join(':').trim();
    return `${k}: ${quoteYaml(v.replace(/^"(.*)"$/, '$1'))}`;
  }).join('\n');
  const m = String(content || '').match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (m) return content.replace(/^---\r?\n[\s\S]*?\r?\n---/, `---\n${m[1]}\n${head}\n---`);
  return `---\n${head}\n---\n\n${content || ''}`;
}

/**
 * 存量键迁移（2026-09-16 统一来源，用户拍板）：视频文献的 `url` → `source`、
 * `videoTitle` → `sourceTitle`——四类文献的「出处」从此只有一个名字。
 * 手术边界：只动 frontmatter 里这两行，其余键与正文零扰动；换行符保真；幂等。
 * 已有同名目标键时不改名，**绝不造出重复键**。
 * 无 frontmatter / 两个键都没有 → 原样返回（调用方据此跳过写盘）。导出供单测直接断言。
 */
export function migrateVideoSourceKeys(content: string): string {
  const src = String(content ?? '');
  const lines = src.split(/\r?\n/);
  if (lines[0]?.trim() !== '---') return src;
  let close = -1;
  for (let i = 1; i < lines.length; i++) { if (lines[i].trim() === '---') { close = i; break; } }
  if (close === -1) return src;
  let sourceAt = -1, sourceTitleAt = -1, urlAt = -1, videoTitleAt = -1;
  for (let i = 1; i < close; i++) {
    if (/^source:/.test(lines[i])) sourceAt = i;
    else if (/^sourceTitle:/.test(lines[i])) sourceTitleAt = i;
    else if (/^url:/.test(lines[i])) urlAt = i;
    else if (/^videoTitle:/.test(lines[i])) videoTitleAt = i;
  }
  let hit = false;
  // 保留原行的空格与引号包裹风格：只换键名，值原样搬过去
  if (urlAt >= 0 && sourceAt < 0) { lines[urlAt] = 'source:' + lines[urlAt].slice('url:'.length); hit = true; }
  if (videoTitleAt >= 0 && sourceTitleAt < 0) {
    lines[videoTitleAt] = 'sourceTitle:' + lines[videoTitleAt].slice('videoTitle:'.length);
    hit = true;
  }
  if (!hit) return src;
  return lines.join(src.includes('\r\n') ? '\r\n' : '\n');
}

/**
 * 存量键清理（ADR-0169）：术语文献的 `term` 与 `title` 恒同值（历史冗余），退役删除。
 * 手术边界：仅当 frontmatter 里 `type` 的值确为 term（含引号包裹）且存在 `term:` 行时删该行；
 * 缺 type 的存量**不动**（type 补全还要靠 term 判型，见 ADR-0073）——由调用方在 type 落地后同趟清。
 * 其余键与正文零扰动；换行符保真；幂等。导出供单测直接断言。
 */
export function dropTermKeyIfTyped(content: string): string {
  const src = String(content ?? '');
  const lines = src.split(/\r?\n/);
  if (lines[0]?.trim() !== '---') return src;
  let close = -1;
  for (let i = 1; i < lines.length; i++) { if (lines[i].trim() === '---') { close = i; break; } }
  if (close === -1) return src;
  let termAt = -1;
  let isTermType = false;
  for (let i = 1; i < close; i++) {
    if (/^term:/.test(lines[i])) termAt = i;
    else if (/^type:/.test(lines[i])) {
      const v = lines[i].slice('type:'.length).trim();
      const quoted = (v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"));
      isTermType = (quoted ? v.slice(1, -1) : v) === 'term';
    }
  }
  if (termAt < 0 || !isTermType) return src;
  lines.splice(termAt, 1);
  return lines.join(src.includes('\r\n') ? '\r\n' : '\n');
}

/**
 * 旧笔记自动补全：type 用启发式（有 author → video；有 term → term），
 * domain 用 AI 分类；补过落库不再重复；AI 未配置跳过。返回 {scanned, filled, aiSkipped}。
 * ticket 138 §1.3：单次 AI 调用带超时（默认 25s），超时/失败即跳过该条继续，不卡死整批；
 * aiTimeoutMs 供测试注入短超时。
 * P1-2：domain 写回前对每条现读最新内容（type 启发式补丁可能已写盘），
 * 避免用读入时的旧 content 整体覆盖回滚 type 补丁；P3-3 由 parseFrontmatter 剥引号兜底。
 * 2026-09-16：入口先跑一次存量键迁移（见 migrateVideoSourceKeys）——必须排在
 * 「已补全即跳过」之前，否则已有 type+domain 的存量笔记永远轮不到迁移。
 * 2026-09-19（ADR-0169）：term 冗余键清理（dropTermKeyIfTyped）同排在此位；
 * type 缺失但 term 在的存量（判型靠 term）在补 type 落盘时同趟清——两处都不留残余。
 */
export async function backfillNotes(opts: { aiTimeoutMs?: number } = {}): Promise<{ scanned: number; filled: number; aiSkipped: boolean }> {
  const app = getApp();
  const aiTimeoutMs = opts.aiTimeoutMs ?? BACKFILL_AI_TIMEOUT_MS;
  const dir = litDir();
  // 未配置 = 没有要补的目录：直接空跑，别拿空串去 startsWith('/')
  if (!dir) return { scanned: 0, filled: 0, aiSkipped: false };
  const files = (app.vault.getFiles() || []).filter((f) => f.path.startsWith(dir + '/') && f.path.endsWith('.md'));
  const needDomain: { file: any }[] = [];
  let filled = 0;
  for (const f of files) {
    let content = await app.vault.read(f);
    // 存量键迁移先做（排在「已补全即跳过」之前）：否则已有 type+domain 的存量笔记永远轮不到迁移
    const migrated = migrateVideoSourceKeys(content);
    if (migrated !== content) {
      await app.vault.modify(f, migrated);
      content = migrated;
      filled++;
    }
    // term 冗余键清理（ADR-0169）：type 已定的存量直接清；缺 type 的留到下方补 type 后同趟清
    const pruned = dropTermKeyIfTyped(content);
    if (pruned !== content) {
      await app.vault.modify(f, pruned);
      content = pruned;
      filled++;
    }
    const fm = parseFrontmatter(content);
    const hasType = fm.type === 'video' || fm.type === 'term';
    const hasDomain = !!fm.domain;
    if (hasType && hasDomain) continue; // 已补全（含引号包裹值，parse 已剥引号）
    const patch: string[] = [];
    if (!hasType) {
      // video 判据改用 author（UP 主，四类里只有视频文献有）：url / videoTitle 已并入
      // source / sourceTitle（统一来源），而 source 是术语/段落/图版共用的键，不能当判据。
      const type = fm.author ? 'video' : fm.term ? 'term' : '';
      if (type) patch.push(`type:${type}`);
    }
    // domain 补全队列入列时只记 file——domain 写回时现读补丁后的最新内容
    if (!hasDomain) needDomain.push({ file: f });
    if (patch.length) {
      // type 落地即同趟清 term（缺 type 存量判型后场景，ADR-0169）
      const updated = dropTermKeyIfTyped(injectFrontmatter(content, patch));
      if (updated !== content) { await app.vault.modify(f, updated); filled++; }
    }
  }
  // AI 补 domain（逐个带超时；AI 未配置 → 跳过并标记）
  let aiSkipped = false;
  if (needDomain.length) {
    // createAI 不因缺 key 抛错；未配置在 ai.json() 时才抛（getAIProvider），由内层 catch 的
    // /API Key|AI 配置/ 识别为整体跳过（aiSkipped），单条失败/超时静默不阻塞。
    const ai = createAI();
    const list = parseDomainList(tryGetSettings()?.knowledgeDomainList);
    for (const { file } of needDomain) {
      try {
        // P1-2：现读最新内容（type 启发式补丁已写盘），domain 注入不会回滚 type
        const latest = await app.vault.read(file);
        const sample = latest.replace(/^---[\s\S]*?---/, '').slice(0, 2000);
        const raw = await withTimeout(
          ai.json(
            `请判断下面这段文字所属的领域（${domainInstruction(list)}）。只输出 JSON：{"domain":"<领域词>"}\n\n【文本】\n${sample}`,
          ),
          aiTimeoutMs,
          t('领域判定'),
        );
        const domain = String(parseAiJson(raw)?.domain || '').trim();
        if (domain) {
          await app.vault.modify(file, injectFrontmatter(latest, [`domain:${domain}`]));
          filled++;
        }
      } catch (e: any) {
        // 单条失败（含 AI 未配置/超时）静默跳过，继续下一条；未配置整体标记
        if (/API Key|AI 配置/.test(String(e?.message || ''))) aiSkipped = true;
      }
    }
  }
  return { scanned: files.length, filled, aiSkipped };
}

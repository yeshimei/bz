/**
 * 影院（cinema）AI 荐片：复刻 movie/recommend.ts（真实 AI 调用 + 页内等待/结果 + 加入想看）
 * - 口味画像 buildTasteProfile（加权统计类型/题材/导演/主演/地区 + 最近观影）
 * - 提示词（2026-09-11 方案 A，用户拍板）：prompt 只发画像 + 最近已看，不发全量片名；
 *   要 20 部按匹配度排序 → 结果层去重（在库/重复/空名）取前 5 → 不足补问一轮（排除已见名单）
 * - AI 页内化（用户拍板）：点入口切 AI 页 → 等待消息就地在页内显示 → 完成后结果列表就地渲染（不弹窗）
 * - ADR-0087：自旧 movie 迁入 runSimilarRecommend/buildSimilarPrompt（找同类）
 */
import type { App } from 'obsidian';
import { notice, notifySaveError } from '../core/notice';
import { localNow } from '../core/ui/str';
import { createAI } from '../core/ai';
import { emitDomainEvent } from '../core/domain-bus';
import { STATUS_WATCHED, hasIllegalNameChar, ILLEGAL_NAME_HINT, avgRating } from './constants';
import type { CinemaItem } from './state';
import { M, noteSelfWrite } from './state';
import { refreshDataAndView } from './data';
import { enqueueDoubanFetch, IMPORT_GAP_MS } from './douban-queue';
import { t } from '../i18n/strings';

/** 类型 → 默认 tag（加入想看用） */
const GROUP_DEFAULT_TAG: Record<string, string> = {
  电影: '电影',
  剧集: '国产剧',
  动漫: '日漫',
  纪录片: '纪录片',
  公开课: '公开课',
};

/** 构建口味画像（加权：评分即权重；最近 10 部带影评摘要）。
 *  评分口径 ADR-0240 决策 3：推荐是「平均评分」下游，权重与提示词一律走平均，与界面显示一致 */
export function buildTasteProfile(): any {
  const watched = M.items.filter((i) => i.status === STATUS_WATCHED && avgRating(i) !== null);
  const weight = (i: CinemaItem) => avgRating(i) ?? 0;

  const topBy = (key: (i: CinemaItem) => string | null) => {
    const acc: Record<string, number> = {};
    watched.forEach((i) => {
      const val = key(i);
      if (!val) return;
      String(val).split('/').map((s) => s.trim()).filter(Boolean).forEach((part) => {
        acc[part] = (acc[part] || 0) + weight(i);
      });
    });
    return Object.entries(acc).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([k, v]) => `${k}×${v.toFixed(1)}`);
  };

  const recent = [...watched]
    .sort((a, b) => {
      const da = a.watchDate ? new Date(a.watchDate).getTime() : 0;
      const db = b.watchDate ? new Date(b.watchDate).getTime() : 0;
      return db - da;
    })
    .slice(0, 10)
    .map((i) => `${i.name}(${i.group},评分${avgRating(i) ?? '未评'}${i.review ? '，影评：' + i.review.slice(0, 60) : ''})`);

  return {
    total: watched.length,
    groups: topBy((i) => i.group),
    genres: topBy((i) => i.genre),
    directors: topBy((i) => i.director),
    actors: topBy((i) => i.actors),
    regions: topBy((i) => i.region),
    recent,
  };
}

/** 荐片配额（方案 A，用户拍板 2026-09-11）：首轮要 20 → 本地去重 → 取匹配度前 5；不足 5 部补问一轮 */
const RECOMMEND_ASK = 20;
const RECOMMEND_TAKE = 5;
const FOLLOWUP_ASK = 10;

/** 两个提示词共用的画像头（推荐/补问同一段字节；改文案两边同步变） */
const profileSection = (profile: any, recent: string[]): string =>
  `你是资深影视推荐官。用户已看 ${profile.total} 部影视，以下是其口味画像（个人评分1~10加权统计，数值为加权分）：
品类分布：${profile.groups.join('、') || '无'}
类型偏好：${profile.genres.join('、') || '无'}
导演偏好：${profile.directors.join('、') || '无'}
主演偏好：${profile.actors.join('、') || '无'}
地区偏好：${profile.regions.join('、') || '无'}
最近看的10部：${recent.join('；')}`;

/** 构建推荐提示词（2026-09-11 方案 A：不再打包全量片名做排除清单——
 *  prompt 只发正向信号（画像 + 最近已看），要求多给（20 部按匹配度排序），
 *  「不荐库内已有」职责移到结果层去重；token 从库规模线性降为常量级） */
export function buildRecommendPrompt(profile: any, recent: string[]): string {
  return `${profileSection(profile, recent)}

请基于画像推荐 ${RECOMMEND_ASK} 部用户可能喜欢的影视（电影/剧集/动漫/纪录片/公开课均可），按与口味的匹配度从高到低排序。推荐理由必须具体引用画像中的偏好信号（如"你偏爱X导演的Y风格"）。只推荐真实存在的影视，避免编造。

严格输出 JSON（不要输出其他内容）：{"recommendations":[{"title":"片名","year":"年份","director":"导演","type":"电影|剧集|动漫|纪录片|公开课","reason":"推荐理由"}]}`;
}

/** 补问提示词（方案 A 第二轮）：只排除「已经推荐过的名字」（≤20 个，常量级），
 *  在库去重仍由结果层承担；凑不满 5 部就按实际所得展示 */
export function buildFollowupPrompt(profile: any, recent: string[], excludeNames: string[]): string {
  return `${profileSection(profile, recent)}

刚才已经向你推荐过以下影片（不要重复推荐）：${excludeNames.join('、')}

请再推荐 ${FOLLOWUP_ASK} 部用户可能喜欢的影视（电影/剧集/动漫/纪录片/公开课均可），按与口味的匹配度从高到低排序，避开上面已出现过的。推荐理由必须具体引用画像中的偏好信号（如"你偏爱X导演的Y风格"）。只推荐真实存在的影视，避免编造。

严格输出 JSON（不要输出其他内容）：{"recommendations":[{"title":"片名","year":"年份","director":"导演","type":"电影|剧集|动漫|纪录片|公开课","reason":"推荐理由"}]}`;
}

/** 候选条目名（title 兜底 name） */
function recTitle(r: any): string {
  return String(r?.title || r?.name || '').trim();
}

/**
 * 结果层去重：跳过空名 / 已拾取或已见过的名字 / 在库已有（it.name 精确匹配）；
 * 每个见过的名字都记入 taken——补问轮的排除清单据此构造（在库的也不再返回）
 */
function dedupeRecommendations(cands: any[], taken: Set<string>): any[] {
  const out: any[] = [];
  for (const r of cands ?? []) {
    const name = recTitle(r);
    if (!name || taken.has(name)) continue;
    taken.add(name);
    if (M.items.some((it) => it.name === name)) continue;
    out.push(r);
  }
  return out;
}

/**
 * 荐片结果精修（refine）：首轮候选去重后取前 5（AI 排序即相关性序）；
 * 不足 5 部 → 带已见名单补问一轮（FOLLOWUP_ASK），再去重补足；补问失败保留首轮所得。
 * 全程不抛错（内部兜底），空列表由 runAIPage 落错误文案。
 */
async function refineRecommend(first: any[]): Promise<any[]> {
  const taken = new Set<string>();
  const picked = dedupeRecommendations(first, taken).slice(0, RECOMMEND_TAKE);
  if (picked.length >= RECOMMEND_TAKE) return picked;
  M.aiWaitMsg = t('首轮候选在库较多，正在补充推荐…');
  M.renderFn?.();
  try {
    const profile = buildTasteProfile();
    const ai = createAI();
    const raw = await ai.json(buildFollowupPrompt(profile, profile.recent, [...taken]), {});
    const more = parseRecommendJson(raw);
    if (more) picked.push(...dedupeRecommendations(more, taken));
  } catch {
    /* 补问失败：保留首轮所得 */
  }
  return picked.slice(0, RECOMMEND_TAKE);
}

/** 解析 AI 返回 JSON（兼容裸数组 / recommendations / similar / suggestions / items / movies 键） */
export function parseRecommendJson(raw: string): any[] | null {
  try {
    let cleaned = raw.trim();
    // 围栏放宽（深审批A P3-15，AI#17 旧账）：语言标注任意（```JSON/```text/裸 ```）——
    // 模型实测会输出无 json 标注的围栏，原 /```json\s*/ 只认小写 json 一种，其余整段解析失败
    const codeBlockMatch = cleaned.match(/```[a-zA-Z]*\s*([\s\S]*?)```/);
    if (codeBlockMatch) cleaned = codeBlockMatch[1].trim();
    const data = JSON.parse(cleaned);
    if (Array.isArray(data)) return data;
    if (data && typeof data === 'object') {
      for (const key of ['recommendations', 'similar', 'similar_movies', 'suggestions', 'items', 'movies']) {
        if (Array.isArray(data[key]) && data[key].length > 0) return data[key];
      }
    }
    return null;
  } catch {
    return null;
  }
}

/** 建档选项（quickAddWant / quickAddWatched 共用内核 addMovieNote） */
export interface AddMovieOpts {
  /** 批量导入用：不出逐条 toast、不逐条刷新——调用方统一统计 + 最后一次刷 */
  silent?: boolean;
  /** 豆瓣片单/收藏导入携带的 sid：队列直取 queryDoubanBySid（省一次名称检索） */
  sid?: string;
  /** 状态（缺省想看）；doing = 豆瓣「在看」导入 */
  status?: 'want' | 'doing' | 'watched';
  /** 我的评分 1~10（已看建档；豆瓣 5 星由调用方 ×2 映射过来） */
  rating?: number | null;
  /** 观影日期 YYYY-MM-DD（已看建档；缺省今天） */
  date?: string | null;
  /** 我在豆瓣写的那句短评（个人收藏页「备注」）→ 直接落成笔记的「影评」 */
  review?: string | null;
  /** 入队后的补抓间隔（缺省走队列全局 15s；批量导入给 IMPORT_GAP_MS） */
  gapMs?: number;
}

/** 加入想看（AI 推荐条目 → 建笔记，状态键想看） */
export async function quickAddWant(app: App, name: string, type: string, opts?: { silent?: boolean; sid?: string }): Promise<boolean> {
  return addMovieNote(app, name, type, { ...opts, status: 'want' });
}

/**
 * 加入已看（**豆瓣收藏导入专用**）：状态键已看 + 评分 + 观影日期/已看日期。
 * 与 quickAddWant 同一内核（建档 / 队列 / 域事件单源，不各写一份）。
 * 返回「是否实际建档」——批量导入按它汇总（跳过/失败为 false，调用方区分口径）
 */
export async function quickAddWatched(
  app: App,
  name: string,
  type: string,
  opts?: { silent?: boolean; sid?: string; rating?: number | null; date?: string | null },
): Promise<boolean> {
  return addMovieNote(app, name, type, { ...opts, status: 'watched' });
}

/**
 * 豆瓣「想看 / 在看 / 已看」三状态导入共用入口（详见 openDoubanMineSync）：
 * 与 quickAddWant 同一内核，状态由调用方按豆瓣页面给；已看带评分与标记日期，
 * review = 我在豆瓣写的那句短评（收藏页「备注」），落成笔记的「影评」。
 */
export async function quickAddFromDouban(
  app: App,
  name: string,
  type: string,
  status: 'want' | 'doing' | 'watched',
  opts?: { silent?: boolean; sid?: string; rating?: number | null; date?: string | null; review?: string | null },
): Promise<boolean> {
  return addMovieNote(app, name, type, { ...opts, status, gapMs: IMPORT_GAP_MS });
}

/**
 * 建档内核（**单源**）：建《X》.md → 入抓取队列 → 补发 movie 域事件。
 * 已看建档多写「评分 / 已看日期」，观影日期取传入的标记日（没有就用今天）。
 */
async function addMovieNote(app: App, name: string, type: string, opts: AddMovieOpts = {}): Promise<boolean> {
  const quiet = !!opts.silent;
  const statusKey = opts.status ?? 'want';
  const watched = statusKey === 'watched';
  const doing = statusKey === 'doing';
  const statusLabel = watched ? '已看' : doing ? '在看' : '想看';
  const trimmedName = typeof name === 'string' ? name.trim() : '';
  if (!trimmedName) {
    if (!quiet) notice(watched ? t('条目缺少片名，已跳过') : t('推荐条目缺少片名，已跳过加入想看'));
    return false;
  }
  // 非法字符校验（深审批A P3-7）：名称进文件名《X》.md，AI 返回的 title 不受控
  if (hasIllegalNameChar(trimmedName)) {
    if (!quiet) notice(t('{hint}，已跳过{tail}', { hint: t(ILLEGAL_NAME_HINT), tail: watched ? '' : t('加入想看') }), 'error');
    return false;
  }
  const tag = GROUP_DEFAULT_TAG[type] || '电影';
  // 影视目录没定（空串）→ 不落盘：createFolder('') 会落到库根
  if (!M.folderPath) return false;
  let folderObj = app.vault.getAbstractFileByPath(M.folderPath);
  if (!folderObj) await app.vault.createFolder(M.folderPath);
  const filePath = `${M.folderPath}/《${trimmedName}》.md`;
  const dup = app.vault.getAbstractFileByPath(filePath);
  if (dup) {
    if (!quiet) notice(t('影视「{name}」已在库中', { name: trimmedName }));
    return false;
  }
  const now = localNow();
  const day = String(opts.date || now).slice(0, 10);
  const rating = typeof opts.rating === 'number' && opts.rating > 0 ? Math.round(opts.rating * 10) / 10 : null;
  /** 我在豆瓣写的那句短评（可能多行/带「:」「#」）——落成笔记的「影评」 */
  const review = typeof opts.review === 'string' ? opts.review.trim() : '';
  // 观影日期加双引号（深审批A P3-8）：裸日期被真机 YAML 解析成 timestamp（Moment 对象）→ 英文星期；
  // 状态单源键「状态」（评分编码 -1 已退役）。已看建档的「观影日期」= 豆瓣标记日（排序戳）；
  // 在看同样是「何时标进来看」，观影日期取标记日，另落「在看日期」供状态日期展示。
  const fm = ['---', 'tags:', `- ${tag}`, `状态: ${statusLabel}`, `观影日期: "${watched || doing ? day : now}"`];
  if (watched) {
    fm.push(`已看日期: "${day}"`);
    if (rating !== null) fm.push(`评分: ${rating}`);
  } else if (doing) {
    fm.push(`在看日期: "${day}"`);
  } else {
    fm.push(`想看日期: "${now.slice(0, 10)}"`);
  }
  fm.push('海报: ', '---', '');
  try {
    const f = await app.vault.create(filePath, fm.join('\n'));
    // 影评单独写（深审批A P2-1：影评值可多行/含「:」「#」，建档模板只写最小安全集，
    // 多行交给 Obsidian 的 YAML 序列化）。写失败不影响建档——影评只是附赠字段。
    if (review) {
      try {
        noteSelfWrite(f.path); // 与面板写盘同一条自写登记，防后台刷新把新值盖回去
        await app.fileManager.processFrontMatter(f, (d: Record<string, unknown>) => { d['影评'] = review; });
        noteSelfWrite(f.path);
      } catch (e) {
        console.error('bz 影院：豆瓣短评写入影评失败（不影响建档）', e);
      }
    }
    if (!quiet) notice(t('已加入{status}：「{name}」', { status: t(statusLabel), name: trimmedName }), 'success'); // 引号形制与全域一致（深审批A P3-16）
    // 事件补发（smartcat 行为流观察；ADR-0087 cinema 接管）
    emitDomainEvent('movie', {
      kind: 'created',
      name: trimmedName,
      status: statusKey,
      rating,
      review: review || null,
    });
    // 入抓取队列（ADR-0113）：卡片 loading 反馈，无通知
    enqueueDoubanFetch(f, trimmedName, opts.sid, opts.gapMs ? { gapMs: opts.gapMs } : undefined);
    if (!quiet) refreshDataAndView(app); // silent：调用方批量收尾统一刷
    return true;
  } catch (e) {
    notifySaveError(e, t('加入{status}', { status: t(statusLabel) }));
    console.error(e);
    return false;
  }
}

/** AI 页请求参数：初始等待消息 + prompt/waitMsg 构造器（荐片与找同类仅此不同） */
interface AIPageOpts {
  /** 荐片传 null；找同类传基准影片（「换一批」按基准重跑） */
  base: CinemaItem | null;
  initWaitMsg: string;
  prepare: () => { prompt: string; waitMsg: string };
  /** 可选结果精修（荐片专用）：首轮结果 → 去重 + 不足补问 → 最终列表；找同类不传 */
  refine?: (first: any[]) => Promise<any[]>;
}

/**
 * AI 页状态机 runner（荐片/找同类共用骨架）：
 * 重入防护 → 置等待态切 AI 页 → 构造 prompt 发请求 → 解析回填结果 / 错误。
 * 结果与等待消息都就地渲染在 AI 页内，不弹窗。
 */
async function runAIPage(app: App, opts: AIPageOpts): Promise<void> {
  // 重入防护：AI 运行中再点入口/开始按钮直接忽略（防双倍 token 消耗与并发写 M.aiResult 互相覆盖）
  if (M.aiRunning) return;
  M.aiRunning = true;
  M.aiWaitMsg = opts.initWaitMsg;
  M.aiResult = null;
  M.aiError = null;
  M.aiBase = opts.base;
  M.view = 'ai';
  M.renderFn?.();

  try {
    const { prompt, waitMsg } = opts.prepare();
    M.aiWaitMsg = waitMsg;
    M.renderFn?.();
    const ai = createAI();
    const raw = await ai.json(prompt, {});
    const parsed = parseRecommendJson(raw);
    if (!parsed || parsed.length === 0) {
      M.aiRunning = false;
      M.aiError = t('AI 分析失败：返回格式无法解析');
      M.renderFn?.();
      return;
    }
    // B（补扫 cinema P2）：refine（荐片补问轮，含第二次 AI 往返）期间保持 aiRunning=true——
    // 提前翻 false 会落在「aiRunning=false/aiResult=null/aiError=null」的三空态上：AI 页整页
    // 回落待机 guide、「开始推荐」重新可点、重入守卫失效（可触发第二次并发 AI 双倍 token、
    // 两轮结果互相覆盖）。翻 false 推迟到 refine 结束、结果/错误落定之后
    const final = opts.refine ? await opts.refine(parsed) : parsed;
    M.aiRunning = false;
    if (!final.length) {
      M.aiError = t('没有凑齐可推荐的库外新片，换一批再试');
      M.renderFn?.();
      return;
    }
    M.aiResult = final;
    M.renderFn?.();
  } catch (e: any) {
    M.aiRunning = false;
    M.aiError = t('AI 分析失败：{msg}', { msg: e.message || String(e) });
    M.renderFn?.();
  }
}

/**
 * AI 荐片（页内化）。
 * 触发方确保 M.view 已切到 'ai' 且 renderAll 已渲染（页内「开始/重试/换一批」按钮统一走 runAIRecommend；
 * 左栏工具钮只切页不发请求——增强包需求 4 按需触发）。
 */
export function runAIRecommend(app: App): Promise<void> {
  return runAIPage(app, {
    base: null, // 荐片模式（「换一批」重跑荐片而非找同类）
    initWaitMsg: t('AI 正在分析你的观影口味…'),
    prepare: () => {
      const profile = buildTasteProfile();
      return {
        prompt: buildRecommendPrompt(profile, profile.recent),
        waitMsg: t('已分析 {n} 部观影历史，正在生成推荐…', { n: profile.total }),
      };
    },
    refine: refineRecommend,
  });
}

/**
 * 找同类（ADR-0087 自旧 movie/recommend.ts runSimilarRecommend 迁入）：
 * 以基准影片 + 已看库为输入，推荐同类佳作。
 * @param item 当前详情/基准影片
 */
export function runSimilarRecommend(item: CinemaItem, app: App): Promise<void> {
  return runAIPage(app, {
    base: item, // 记录基准影片供「换一批」重跑
    initWaitMsg: t('AI 正在分析同类影片…'),
    prepare: () => ({
      prompt: buildSimilarPrompt(item, M.items.filter((i) => i.status === STATUS_WATCHED && i.name !== item.name)),
      waitMsg: t('已分析 {n} 部影视，正在生成同类推荐…', { n: M.items.length }),
    }),
  });
}

/** 找同类提示词：以基准影片 + 已看库为输入，要求推荐未看过的同类佳作（输出结构与其他 AI 保持一致） */
export function buildSimilarPrompt(item: CinemaItem, watched: CinemaItem[]): string {
  const self = `片名《${item.name}》（${item.typeTag || '未知类型'}${avgRating(item) !== null ? `，我的评分 ${avgRating(item)?.toFixed(1)}` : ''}${item.review ? `，我的影评「${item.review.slice(0, 80)}」` : ''}${item.director ? `，导演 ${item.director}` : ''}）`;
  const list = watched
    .map((i) => `${i.name}（${i.typeTag || ''}${avgRating(i) !== null ? `，评分${avgRating(i)?.toFixed(1)}` : ''}）`)
    .join('、');
  return `你是资深影视推荐官。以下是我的影视库里的「基准影片」和我「已看过的影片清单」。
基准影片：${self}
我已看过：${list || '（暂无）'}
请推荐 3~5 部与基准影片气质相近、但我还没看过的同类佳作（可从真实世界影视中挑选），结合我的观影口味说明理由。
严格输出 JSON（不要输出其他内容）：{"recommendations":[{"title":"片名","year":"年份","type":"类型","director":"导演","reason":"为何与基准影片同类、为何适合我"}]}`;
}

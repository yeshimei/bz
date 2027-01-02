/**
 * 影院豆瓣抓取队列（ADR-0113 / issue 255 / 256 修订；ADR-0129 执行层迁入插件）：
 * 插件内存队列 → 串行执行插件内 fetchNoteDouban（**不再 spawn CLI**——进程边界整类缺陷
 * 消灭：Node 探测/runAsNode fuse/绝对路径契约/退出信号丢失；完成信号 = 函数返回值，
 * 字段落盘轮询兜底退役）。15s 间隔防限流，单条 3 分钟硬超时（Promise.race）。
 * 卡片 loading / 失败聚合通知 / 队列口径（缺海报或缺豆瓣链接）/ 会话去重 / 会话首轮
 * 补抓 / 删除取消（G8）全部保留。**移动端启用**（requestUrl + writeBinary 全平台可用）。
 */
import type { App, TFile } from 'obsidian';
import { requestUrl } from 'obsidian';
import { notice, notify } from '../core/notice';
import { sleep } from '../core/utils';
import { tryGetSettings } from '../core/settings-provider';
import { resolveAssetDir, domainAssetsDir } from '../core/attachment-dir';
import { M } from './state';
import { t } from '../i18n/strings';
import { rebuildItems } from './data';
import { fetchNoteDouban, queryDoubanByName, queryDoubanBySid, downloadPosterToVault, fetchDoubanList, type DoubanListEntry, type DoubanListPageCb, type DoubanFetchDeps, type DoubanFetchOutcome, type DoubanQueryOutcome } from './douban-fetcher';

/** 查询结果类型再导出：测试注入 `configureFetchQueue({ preview })` 时要用 */
export type { DoubanQueryOutcome };

/** 条目间隔 ms（防豆瓣限流，对齐原守护 FETCH_INTERVAL） */
const FETCH_GAP_MS = 15000;
/** 批量导入批次的条目间隔 ms：15s 是为零星补抓留的余量，几百条一口气导要跑上百分钟。
 *  实测（2026-10-31，带登录 cookie + Chrome UA）2~4 秒随机间隔连续几十次不触发风控，
 *  5 req/s 以上才 403——取安全区上沿 4s，105 部约 7 分钟。 */
export const IMPORT_GAP_MS = 4000;
/** 被风控拦截后的退避时长：豆瓣的软拒绝窗口实测「以分钟计」（ADR-0178），
 *  立刻重试只会继续撞墙；停一拍再试，批量导入时能救回大半 — 仍失败才算真没抓到。 */
export const BLOCK_BACKOFF_MS = 45000;
/** 运行时退避值（configureFetchQueue 可覆盖；测试置 0） */
let blockBackoffMs = BLOCK_BACKOFF_MS;
/** 单条硬超时 ms（Promise.race 兜底，防单条网络悬挂拖死队列） */
export const FETCH_TIMEOUT_MS = 3 * 60 * 1000;
/** 单请求超时 ms（requestUrl 不支持中止 → Promise.race） */
const HTTP_TIMEOUT_MS = 15000;

interface QueueEntry {
  file: TFile;
  name: string;
  /** 已为「风控拦截」退避重试过一次（只退一次，避免被拦时无限重试把账号拖进黑名单） */
  retried?: boolean;
  /** 本条与上一条之间的间隔（缺省 = 全局 gapMs）。导入批次自带更短的 4s 档：
   *  15s 是为「一条一条零星补抓」留的余量，一口气几百条的批量导入用 15s 要跑上百分钟
   *  （实测豆瓣 2~4 秒间隔不触发风控，见 ADR-0113 补记与 2026-10-31 实测） */
  gapMs?: number;
  /** 豆瓣片单导入携带的条目 sid：执行时直取 queryDoubanBySid（与表单解析 sid 直取同口径，
   *  省一次名称三路检索）。sweep/重试等路径没有 sid，留空走按名检索 */
  sid?: string;
}

/** 执行器抽象（测试注入点）：抓单条笔记，返回抓取结果 */
export type FetchNote = (file: TFile, name: string, sid?: string) => Promise<DoubanFetchOutcome>;

const queue: QueueEntry[] = [];
/** 卡片 loading 驱动：抓取中的笔记路径 → 入队时刻（时限兜底用，见 isFetching） */
const pending = new Map<string, number>();
/** C7：路径 → 入队时刻队列中的前方条目数（快照）——仍在队列未开抓的条目按
 *  「入队时刻 + 快照 × 间隔 + 单条超时 + 余量」放宽 loading 时限；开抓（出队）即清除，
 *  此后回归单条时限。快照不随中途出队收缩（偏保守，loading 至多多挂片刻，无害） */
const waitAhead = new Map<string, number>();
/** 会话内去重：已入队/已处理过的路径，同会话不重复补抓 */
const attempted = new Set<string>();
/** G8：已删除影片的取消集合——正在抓取时影片被删，完成后不再记失败 */
const cancelled = new Set<string>();
const failedNames: string[] = [];
/** 本轮失败条目（呈报#23 / C4「重试」动作的重入队数据源，随 failedNames 同步清） */
let failedEntries: QueueEntry[] = [];
/** 风控失败单独聚合（文案区分：重启 Obsidian 重载插件后随 sweep 自动重试，非数据缺失） */
let blockedNames: string[] = [];
let blockedEntries: QueueEntry[] = [];
let pumping = false;
/** 当前正在抓的那条（导入弹层的「补全中」行要认人；队列串行，恒最多一条） */
let currentPath: string | null = null;
/** 暂停闸：暂停题只在导入弹层里出现，关层即恢复（见 ui.ts openDoubanMineSync） */
let paused = false;
let resumeWaiters: (() => void)[] = [];
/** 测试注入 */
let fetchFn: FetchNote | null = null;
let gapMs = FETCH_GAP_MS;
/** 抓取完成后延迟重建渲染的间隔（等 metadataCache 消化磁盘变化；测试注 0） */
let refreshDelayMs = 1500;

// ---------- requestUrl 适配（生产默认 HTTP 通道） ----------

/** 带 15s 超时的 requestUrl GET；非 2xx / 超时 → null（由调用方判形态）；
 *  网络异常向上抛（审查 C6：吞成 null 会被 suggestLooksBlocked 误判为风控拦截） */
async function httpGet(url: string, headers?: Record<string, string>): Promise<string | null> {
  const timer = new Promise<null>((resolve) => setTimeout(() => resolve(null), HTTP_TIMEOUT_MS));
  const req = requestUrl({ url, method: 'GET', headers, throw: false }).then((resp) => {
    return resp.status >= 200 && resp.status < 300 ? resp.text : null;
  });
  req.catch(() => {}); // race 选中 timer 时消化 rejection，防 unhandled
  return await Promise.race([req, timer]);
}

async function downloadBinary(url: string, headers?: Record<string, string>): Promise<ArrayBuffer | null> {
  const timer = new Promise<null>((resolve) => setTimeout(() => resolve(null), HTTP_TIMEOUT_MS * 2));
  const req = requestUrl({ url, method: 'GET', headers, throw: false }).then((resp) => {
    return resp.status >= 200 && resp.status < 300 ? resp.arrayBuffer : null;
  });
  req.catch(() => {}); // 同上
  return await Promise.race([req, timer]);
}

/** 从插件设置读抓取配置（ApiZero Key / 豆瓣 Cookie，随库同步移动端） */
function fetchDepsFromSettings(app: App): DoubanFetchDeps {
  const s = (tryGetSettings() ?? {}) as Record<string, unknown>;
  const adapter = (app.vault as unknown as { adapter?: { writeBinary?: (p: string, d: ArrayBuffer) => Promise<void>; mkdir?: (p: string) => Promise<void> } }).adapter;
  const uaHeaders = { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36' };
  return {
    httpGet: (url, headers) => httpGet(url, { ...uaHeaders, ...(headers || {}) }),
    downloadBinary: (url, headers) => downloadBinary(url, { ...uaHeaders, ...(headers || {}) }),
    writeBinary: async (path, data) => {
      if (!adapter?.writeBinary) throw new Error('adapter.writeBinary 不可用');
      await adapter.writeBinary(path, data);
    },
    mkdir: async (path) => {
      await adapter?.mkdir?.(path);
    },
    apizeroKey: typeof s.cinemaApizeroKey === 'string' ? s.cinemaApizeroKey.trim() : '',
    doubanCookie: typeof s.cinemaDoubanCookie === 'string' ? s.cinemaDoubanCookie.trim() : '',
    posterFolder: resolveAssetDir(s.cinemaPosterFolder, domainAssetsDir(s.cinemaFolderPath)).dir,
  };
}

/** 表单「解析」查询器类型（测试注入面）。sid 可选：本地名称索引命中时携带（issue 498） */
type PreviewQuery = (app: App, name: string, sid?: string) => Promise<DoubanQueryOutcome>;
/** 测试注入：解析查询器（默认走真 queryDoubanByName） */
let previewFn: PreviewQuery | null = null;

/** 表单「解析」入口（issue 395）：按片名查询豆瓣字段。
 *  复用队列的 deps 组装（ApiZero Key / 豆瓣 Cookie / requestUrl 通道）——单一来源，
 *  表单不自己拼一份 HTTP 层。
 *  sid 直取（issue 498 / ADR-0210）：名称索引命中时携带 sid，跳过三路检索直接
 *  ApiZero 按 ID 取；**失败回落按名全链**（key 缺失/额度尽/网络抖动都不该让
 *  索引命中反而比手输多绕一步），回落语义与无 sid 完全一致。 */
export async function queryDoubanForPreview(app: App, name: string, sid?: string): Promise<DoubanQueryOutcome> {
  if (!previewFn && sid) {
    const bySid = await queryDoubanBySid(sid, name, fetchDepsFromSettings(app));
    if (bySid.ok) return bySid;
  }
  return previewFn ? previewFn(app, name, sid) : queryDoubanByName(name, fetchDepsFromSettings(app));
}

/** 保存海报的注入面（测试用；默认走真下载） */
type PreviewPosterSave = (app: App, name: string, posterUrl: string) => Promise<string | null>;
/** 测试注入：保存海报落库（默认走真 downloadPosterToVault） */
let posterFn: PreviewPosterSave | null = null;

/** 「添加影视」保存时把解析到的海报落库（issue 397）：与队列抓取共用 downloadPosterToVault
 *  与同一套 deps（requestUrl 下载 + adapter 写盘）。返回 vault 相对路径；null = 没落成
 *  （没网 / 写盘失败 / 未配置），由调用方决定是否回退后台抓取补齐。 */
export async function downloadPreviewPoster(app: App, name: string, posterUrl: string): Promise<string | null> {
  if (posterFn) return posterFn(app, name, posterUrl);
  const r = await downloadPosterToVault(name, posterUrl, fetchDepsFromSettings(app));
  return r.ok ? r.path : null;
}

/** 测试注入：替换执行器 / 条目间隔 / 完成后刷新延迟 */
export function configureFetchQueue(hooks: {
  fetch?: FetchNote;
  gapMs?: number;
  refreshDelayMs?: number;
  /** 解析查询器；传 null 复位（测试 afterEach 用） */
  preview?: PreviewQuery | null;
  /** 保存海报落库；传 null 复位（测试 afterEach 用） */
  poster?: PreviewPosterSave | null;
  /** 风控退避时长（测试置 0；不传用 BLOCK_BACKOFF_MS） */
  backoffMs?: number;
}): void {
  if (hooks.fetch) fetchFn = hooks.fetch;
  if (hooks.preview !== undefined) previewFn = hooks.preview;
  if (hooks.poster !== undefined) posterFn = hooks.poster;
  if (hooks.gapMs !== undefined) gapMs = hooks.gapMs;
  if (hooks.refreshDelayMs !== undefined) refreshDelayMs = hooks.refreshDelayMs;
  if (hooks.backoffMs !== undefined) blockBackoffMs = hooks.backoffMs;
}

/** 卡片 loading 查询：该笔记是否在抓取中。
 *  时限兜底：开抓后超过「单条超时 + 余量」的 pending 记过期——执行器挂死时 loading 也不永转。
 *  仍在队列未开抓的条目放宽为「入队时刻 + 入队时前方条目数 × 间隔 + 单条超时 + 余量」
 *  （审查 C7：长队尾条目按入队时刻的单条时限会在开抓前就过期、spinner 提前消失） */
export function isFetching(path: string | null | undefined): boolean {
  if (!path) return false;
  const at = pending.get(path);
  if (!at) return false;
  const ahead = waitAhead.get(path) ?? 0;
  return Date.now() - at < ahead * gapMs + FETCH_TIMEOUT_MS + 30_000;
}

/** 正在抓的笔记路径（没有则 null）。导入弹层据此区分「补全中」与「等待」 */
export function currentFetchPath(): string | null {
  return currentPath;
}

/** 该笔记在队列里的位置（导入弹层的**终态判据**，2026-11-01）：
 *  `current` 正在抓 / `queued` 还排着 / `done` 已处理完（成功、无海报、失败、被删都算）。
 *
 *  为什么不让界面拿「frontmatter 有没有海报」当完成判据：豆瓣本身没图的条目、被拦两次
 *  仍失败、条目在豆瓣被删——这三类抓完也没有海报，界面就会永远停在「等待/补全中」，
 *  进度条不收尾、轮询定时器也不停。pending 在每条出队完成时 delete，正好是「处理过」的
 *  事实来源；有没有海报只是**结果好坏**，由界面另标一档。 */
export function queueStateOf(path: string): 'current' | 'queued' | 'done' {
  if (currentPath === path) return 'current';
  return pending.has(path) ? 'queued' : 'done';
}

/** 暂停 / 继续队列（暂停只影响「下一条开抓」，在抓的那条会跑完） */
export function pauseDoubanQueue(): void {
  paused = true;
}

export function resumeDoubanQueue(): void {
  if (!paused) return;
  paused = false;
  const waiters = resumeWaiters;
  resumeWaiters = [];
  waiters.forEach((fn) => fn());
}

/** 入队（会话内去重）；全平台启用（ADR-0129：requestUrl 移动端可用）。返回是否真入队 */
export function enqueueDoubanFetch(file: TFile | null, name: string, sid?: string, opts?: { gapMs?: number }): boolean {
  if (!file) return false;
  const key = file.path;
  // G8 豁免只在「在抓被删」那一次：dequeue（删除）会无条件记 cancelled，删过**未入队**的
  // 影片会留残留标记——同名重建后首次真失败会被 pump 当取消静默吞掉。入队即视为新会话条目，
  // 先清残留（attempted 已由 dequeue 清除，此处兜对齐）。
  cancelled.delete(key);
  if (attempted.has(key)) return false;
  attempted.add(key);
  pending.set(key, Date.now());
  waitAhead.set(key, queue.length); // push 前长度 = 前方条目数（快照，见 isFetching C7）
  queue.push({ file, name, sid, gapMs: opts?.gapMs });
  void pump();
  return true;
}

/** G8：删除影片时出队——未开始的条目移出队列、loading 撤销；正在抓取的条目记入取消集合，
 *  完成后不再聚合计入失败通知（文件已删，「重启后会自动重试」的文案对它不成立）。
 *  同时清除会话去重标记（审查 C10）：删除后同名重建的影片允许重新入队补抓 */
export function dequeueDoubanFetch(path: string | null | undefined): void {
  if (!path) return;
  const at = queue.findIndex((e) => e.file.path === path);
  if (at >= 0) queue.splice(at, 1);
  pending.delete(path);
  waitAhead.delete(path);
  cancelled.add(path);
  attempted.delete(path);
}

/** 面板打开扫描：未齐条目（缺海报或缺豆瓣链接）入队补抓；有新增即触发一次渲染（loading 首帧可见） */
export function sweepDoubanFetch(_app: App): void {
  let added = 0;
  for (const it of M.items) {
    if (!it.file) continue;
    if (!it.poster || !it.doubanUrl) {
      if (enqueueDoubanFetch(it.file, it.name)) added++;
    }
  }
  if (added > 0 && M.currentOverlay) M.renderFn?.();
}

/** 执行单条：注入执行器优先；默认 = 插件内 fetchNoteDouban + 3 分钟硬超时 */
async function runOne(entry: QueueEntry): Promise<DoubanFetchOutcome> {
  const fn = fetchFn ?? defaultFetchNote;
  try {
    return await Promise.race([
      fn(entry.file, entry.name, entry.sid),
      new Promise<DoubanFetchOutcome>((resolve) => setTimeout(() => resolve({ ok: false, reason: 'network' }), FETCH_TIMEOUT_MS)),
    ]);
  } catch {
    return { ok: false, reason: 'network' };
  }
}

/** 默认执行器：组装设置依赖跑插件内抓取 */
async function defaultFetchNote(file: TFile, _name: string, sid?: string): Promise<DoubanFetchOutcome> {
  const app = M.appRef;
  if (!app) return { ok: false, reason: 'network' };
  return fetchNoteDouban(app, file, fetchDepsFromSettings(app), sid);
}

async function pump(): Promise<void> {
  if (pumping) return;
  pumping = true;
  try {
    let first = true;
    while (queue.length > 0) {
      while (paused) await new Promise<void>((resolve) => resumeWaiters.push(resolve));
      const entry = queue.shift()!;
      // C7：出队即刷新打点并清除队列等待预算——loading 时限从「真正开抓」起算，
      // 长队尾条目不再按入队时刻提前过期
      pending.set(entry.file.path, Date.now());
      waitAhead.delete(entry.file.path);
      if (!first) await sleep(entry.gapMs ?? gapMs);
      first = false;
      currentPath = entry.file.path;
      const r = await runOne(entry);
      currentPath = null;
      pending.delete(entry.file.path);
      waitAhead.delete(entry.file.path);
      // G8：已删除影片的条目完成后不记失败（取消集合消费后即清，防集合增长）
      if (cancelled.delete(entry.file.path)) {
        refreshAfterFetch();
        continue;
      }
      // 审计#12（issue 337）：写回前存在性守卫——目标笔记已被删（含插件外删除，不经 G8
      // dequeueDoubanFetch）→ 静默出队：清会话去重标记（对齐 G8/C10，同名重建可重新入队），
      // 不记失败不发错误通知（外部删除是用户意图，「重启后会自动重试」的文案对它不成立）
      if (M.appRef && !M.appRef.vault.getAbstractFileByPath(entry.file.path)) {
        console.info(`bz 影院：豆瓣抓取目标笔记已删除，静默出队：${entry.file.path}`);
        attempted.delete(entry.file.path);
        refreshAfterFetch();
        continue;
      }
      if (!r.ok) {
        if (r.reason === 'blocked' && !entry.retried) {
          // 拦一次不等于拦一天：退避一拍插回队首重试（顺序不变），还失败才计入本轮失败
          entry.retried = true;
          queue.unshift(entry);
          pending.set(entry.file.path, Date.now());
          waitAhead.set(entry.file.path, 0);
          await sleep(blockBackoffMs);
          first = true; // 退避后不再叠条目间隔
          continue;
        }
        if (r.reason === 'blocked') {
          blockedNames.push(entry.name);
          blockedEntries.push(entry);
        } else {
          failedNames.push(entry.name);
          failedEntries.push(entry);
        }
      }
      refreshAfterFetch();
    }
  } finally {
    pumping = false;
  }
  // 失败聚合通知：风控与一般失败分开文案。
  //  会话去重只在插件卸载时重置，重开面板 sweep 会被拦下、不会重试（C5：文案如实）。
  //  呈报#23（C4）：两份通知都挂「重试」动作——清会话去重标记重新入队（一键替代重启重载）。
  //  C5 文案保留不冲突：不重试它仍会在重启重载后自动补抓。
  if (blockedNames.length > 0) {
    const entries = blockedEntries; // 先捕获本轮数组：模块变量随通知清零，onClick 以捕获值为准
    notify(t('豆瓣风控拦截，以下影片本轮未抓到：{names}（重启 Obsidian（重载插件）后会自动重试）', { names: blockedNames.join('、') }), {
      type: 'error',
      action: { label: t('重试'), onClick: () => requeueFailed(entries) },
    });
    blockedNames = [];
    blockedEntries = [];
  }
  if (failedNames.length > 0) {
    const entries = failedEntries;
    notify(t('以下影片豆瓣信息获取失败：{names}（重启 Obsidian（重载插件）后会自动重试）', { names: failedNames.join('、') }), {
      type: 'error',
      action: { label: t('重试'), onClick: () => requeueFailed(entries) },
    });
    failedNames.length = 0;
    failedEntries = [];
  }
}

/**
 * 失败通知「重试」（呈报#23 / C4）：清会话去重标记后重新入队（enqueueDoubanFetch 内会
 * 重置 loading 打点与队列快照）。笔记已删除的条目跳过并对齐审计#12 口径清去重标记；
 * 全部不可重试时如实说明。条目**消费即出列**——重复点击不重复入队（防重复请求踩限流）。
 */
function requeueFailed(entries: QueueEntry[]): void {
  const app = M.appRef;
  if (!app) return;
  let added = 0;
  let gone = 0;
  for (let i = entries.length - 1; i >= 0; i--) {
    const e = entries[i];
    entries.splice(i, 1);
    attempted.delete(e.file.path);
    const file = app.vault.getAbstractFileByPath(e.file.path) as TFile | null;
    if (!file) {
      gone++;
      continue;
    }
    if (enqueueDoubanFetch(file, e.name)) added++;
  }
  if (added > 0) notice(t('已重新入队 {n} 部影片的豆瓣抓取', { n: added }));
  else if (gone > 0) notice(t('没有可重试的影片'), 'warning');
}

/** 抓取落盘后刷新：立即一次（loading 退场）+ 延迟一次（等 metadataCache 消化磁盘变化，
 *  海报/豆瓣链接字段才会上卡）。 */
function refreshAfterFetch(): void {
  if (!M.currentOverlay || !M.appRef) return;
  rebuildItems(M.appRef);
  M.renderFn?.();
  setTimeout(() => {
    if (!M.currentOverlay || !M.appRef) return;
    rebuildItems(M.appRef);
    M.renderFn?.();
  }, refreshDelayMs);
}

/** 插件卸载：清队列与状态（会话语义重置） */
export function shutdownDoubanQueue(): void {
  queue.length = 0;
  pending.clear();
  waitAhead.clear();
  attempted.clear();
  cancelled.clear();
  failedNames.length = 0;
  failedEntries = [];
  blockedNames = [];
  blockedEntries = [];
  pumping = false;
}

/** 片单/收藏页翻页间隔 ms（防风控：个人收藏页动辄几十页，零间隔连发会被豆瓣拦——
 *  实测 5 req/s 以上几十个请求就出 403/验证码）。首页不等，故 400 部约 30 页 ≈ 35 秒。 */
const LIST_GAP_MS = 1200;

/** 豆瓣片单导入（一键批量建档的抓取端）：复用队列 HTTP 通道与设置里的豆瓣 Cookie
 *  （fetchDepsFromSettings 单源——导入不自己拼第二份 HTTP 层，同 queryDoubanForPreview 口径）。
 *  firstPageEmpty = 首页就没解析出条目（个人收藏页缺登录态 / 风控拦截 / 链接不对），
 *  调用方据此分流提示。 */
let listFetchFn: ((app: App, base: string, onPage?: DoubanListPageCb) => Promise<{ entries: DoubanListEntry[]; firstPageEmpty: boolean; listTitle: string }>) | null = null;
/** 测试注入：片单抓取（默认走真 fetchDoubanList + 队列 HTTP 通道，同 previewFn 模式） */
export function configureDoubanListFetch(fn: NonNullable<typeof listFetchFn> | null): void { listFetchFn = fn; }

export async function fetchDoubanListForImport(
  app: App,
  base: string,
  onPage?: DoubanListPageCb,
  shouldStop?: () => boolean,
): Promise<{ entries: DoubanListEntry[]; firstPageEmpty: boolean; listTitle: string }> {
  if (listFetchFn) return listFetchFn(app, base);
  const deps = fetchDepsFromSettings(app);
  return fetchDoubanList(base, deps.httpGet, deps.doubanCookie || undefined, onPage, LIST_GAP_MS, shouldStop);
}

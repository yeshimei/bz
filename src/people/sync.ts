/**
 * 脸谱数据源同步（issue 465 / ADR-0195 / ADR-0196 决策 1、5、6、10）：
 * 数据源弹窗「同步」按钮的驱动层——调 `bz-face sync` 从微信重新取数
 * （取密钥 → 解密 → 逐联系人导出 chat.json + 头像源）。
 *
 * 职责：
 *   - 命令定位走 core/tool-runtime（只认插件目录里的本地包，2026-10-28 起没有 PATH 回落）、
 *     不带路径设置键；未下载由 external-tool 拦住给「去在线资源下载」的指引。
 *   - 参数下发：--data-root ← peopleDataDir（必填，未配置直接给中文引导不起进程）；
 *     --src ← peopleWxAccountDir、--python ← pythonPath（462 域无关键，非空才传）。
 *   - 进度协议走 core/external-tool 四行协议：[bz-p]{phase,pct} 驱动主进度行
 *     （phase ∈ key/decrypt/contacts，工具侧头像随 contacts 逐人进行），
 *     [bz-step] 更新副文案，[bz-info]{phase:"contact"} 逐人事件实时累计，
 *     [bz-result] 为结果权威（exit 0 但 failed>0 属正常完成——单联系人失败不中断整体）。
 *   - 运行状态模块级单例（独立于面板 / 弹窗生命周期，关弹窗同步照跑、重开即恢复）；
 *     `isSyncing()` 即「同步与画脸谱互斥」的判定源（ADR-0196 决策 10，469 阶段机同读此标志）。
 *   - 停止 = runExternalTool 的 stop（杀进程）。sync 无控制文件协作暂停，但工具产物
 *     原子写 + 字节比对幂等 + 解密增量跳过，杀掉安全——停止面给「可重跑续传」文案。
 *
 * 错误面全部收敛成中文人话 + 下一步动作（不抛栈）：微信未开 / 版本封堵 / 数据根问题
 * 由工具预检以 [bz-result]{ok:false,error} 给出，原样透传；工具未装（ENOENT）给安装
 * 指引；Python 依赖缺失（stderr ModuleNotFoundError）给 bz-face doctor 引导。
 */
import { t } from '../i18n/strings';
import { runExternalTool, type ExternalToolCallbacks, type ExternalToolHandle, type ExternalToolSpec, type ExternalToolOutcome } from '../core/external-tool';
import { safeToolBase } from '../core/tool-runtime';
import { notice } from '../core/notice';
import { tryGetSettings } from '../core/settings-provider';
import { plainNameOf } from './datasource';

/** 同步进行到哪了（idle = 从未跑过；终态保留在弹窗进度行里直到下次开跑） */
export type SyncOutcome = 'idle' | 'running' | 'ok' | 'stopped' | 'error';

/** 同步成果统计（联系人数口径；failures 为失败名单明细） */
export interface SyncStats {
  /** 导出的联系人总数（= 写入 + 未变） */
  contacts: number;
  /** 本轮有产物更新（新增或内容变了）的联系人数——「更新数」 */
  written: number;
  /** 产物没变的联系人数（字节比对幂等，未重写） */
  unchanged: number;
  /** 跳过（无消息记录 / 少于下限） */
  skipped: number;
  /** 单联系人导出失败数 */
  failed: number;
  /** 导出的消息总条数 */
  msgTotal: number;
  /** 表情命名条数 */
  named: number;
  /** 失败名单（名 + 中文原因） */
  failures: Array<{ name: string; error: string }>;
}

/** 同步状态快照（模块级单例；订阅推送） */
export interface PeopleSyncState {
  outcome: SyncOutcome;
  /** 当前阶段（[bz-p].phase 原词：key/decrypt/contacts） */
  phase: string | null;
  /** 阶段百分比（null = 该阶段不可估，绝不假报） */
  pct: number | null;
  /** [bz-step] 副文案 */
  step: string;
  /** 终态主消息：完成摘要 / 错误原因（中文人话） */
  message: string;
  /** 下一步动作（错误 / 停止面；空 = 不需要） */
  hint: string;
  /** 成果统计（running 期间为逐人事件实时累计；终态以 [bz-result] 为权威） */
  stats: SyncStats;
  /** 本轮开跑时刻（Date.now()；null = 不在 running——484 已耗时的计时源） */
  startedAt: number | null;
  /** contacts 段总人数（[bz-info]{phase:"contacts",total} 输出；null = 工具未报） */
  contactsTotal: number | null;
  /** contacts 段已处理人数（ok + skipped + failed 逐人事件实时累计） */
  contactsDone: number;
  /** 最近一位联系人的副文案（「大琳 · 20,773 条」/「大琳 · 失败」；跳过者不上屏） */
  lastContact: string;
}

/**
 * 工具未装时的指引（2026-10-28 对外分发改口径）：**指向设置面板的在线资源组**，
 * 不再教人 `npm link` / `npm install -g <仓库路径>`（那条路对外等于没有指引）。
 */
export const BZ_FACE_INSTALL_HINT =
  '未找到脸谱工具包：到「设置 → 通用 → 在线资源」里下载「脸谱工具包」，下载完即可用（Python 依赖另见该组提示）';

const DOCTOR_HINT = '到终端运行 bz-face doctor 可自检环境';

/** [bz-p].phase → 中文阶段标签（与 tools/obsidian-face sync-core SYNC_PHASES 同词汇） */
const PHASE_LABELS: Record<string, string> = {
  key: '取密钥',
  decrypt: '解密数据库',
  contacts: '统计联系人',
  avatar: '头像源',
};

/** 阶段词 → 中文标签（未知词回落空串——主行用「正在同步」兜底） */
export function syncPhaseLabel(phase: string | null): string {
  return phase && PHASE_LABELS[phase] ? t(PHASE_LABELS[phase]) : '';
}

export function emptySyncStats(): SyncStats {
  return { contacts: 0, written: 0, unchanged: 0, skipped: 0, failed: 0, msgTotal: 0, named: 0, failures: [] };
}

/** 状态机干净起点（startSync / 测试注入缝共用；484 补新字段） */
function freshState(): PeopleSyncState {
  return {
    outcome: 'idle',
    phase: null,
    pct: null,
    step: '',
    message: '',
    hint: '',
    stats: emptySyncStats(),
    startedAt: null,
    contactsTotal: null,
    contactsDone: 0,
    lastContact: '',
  };
}

/**
 * 已耗时格式（484 心跳）：≥1 时 `X 分 Y 秒`，不足 1 分 `Y 秒`——任何阶段都显示，慢不再像死。
 */
export function formatSyncElapsed(ms: number): string {
  const sec = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return m > 0 ? t('{m} 分 {s} 秒', { m, s }) : t('{s} 秒', { s });
}

/**
 * [bz-info]{phase:"contact"} → 当前联系人副文案（484）。ok 出「名 · N 条」（千分位），
 * failed 出「名 · 失败」，**skipped 返回 ''**（跳过的空联系人不上屏，不顶掉上一位）。
 */
export function contactLineOf(data: Record<string, unknown>): string {
  if (data.phase !== 'contact' || typeof data.name !== 'string' || !data.name) return '';
  const who = plainNameOf(data.name); // 501：目录唯一键后缀不上屏
  if (data.status === 'ok') {
    return Number.isFinite(data.msgs) ? t('{who} · {n} 条', { who, n: Number(data.msgs).toLocaleString('en-US') }) : who;
  }
  if (data.status === 'failed') return t('{who} · 失败', { who });
  return '';
}

/** ---------- 纯函数（组装 / 归类 / 摘要，独立可测） ---------- */

export interface BuildSyncSpecOpts {
  dataRoot: string;
  /** 微信账号目录覆盖（非空才传） */
  src?: string;
  /** Python 命令覆盖（非空才传；留空 = 跟随工具默认 python） */
  python?: string;
  /**
   * 命令解析结果（core/tool-runtime）。缺省 = 当场问 `safeToolBase`（只认插件目录里的
   * 本地包，没有 PATH 回落；未下载时 cmd 为空串，起跑由 external-tool 拦住并给人话提示）。
   * 走本地包时 shell=false，此时**不能**给路径包引号——引号会成为路径的一部分。
   */
  command?: { cmd: string; shell: boolean };
}

/**
 * shell 路径参数引号（buildSyncSpec / buildExportSpec / recording 共用；485 提出复用）：
 * shell 会把参数按空格拆散（external-tool 头注的坑）——Windows 下路径类参数一律包双引号
 * （Win32 路径本身不允许含双引号，无损）；非 Windows 用单引号包裹并转义内嵌单引号
 * （POSIX shell 单引号内空格不拆词、不展开；内嵌 ' 按 '\'' 三连闭合再开），
 * 否则含空格的数据根 / 联系人名在 POSIX 下照样被拆散。
 *
 * 含 `%` 的路径在 Windows 直接拒绝：cmd 在双引号内**仍做** `%VAR%` 展开（batch 的 `%%`
 * 转义在命令行上下文不生效），路径会被改写后进工具——报「找不到目录」且看不出原因。
 * 宁可起跑前明说，不做静默坏参。
 */
export function quotePathArg(v: string): string {
  if (process.platform === 'win32') {
    if (v.includes('%')) {
      throw new Error(t('路径含 % 字符，Windows 命令行会误解析：{v}——请把这个目录挪到不含 % 的路径再试', { v }));
    }
    return `"${v}"`;
  }
  return `'${v.replace(/'/g, "'\\''")}'`;
}

/**
 * `--python` 参数引号口径：命令词形态（`py -3` / `python3`）不包引号——shell 要把它拆成
 * 两个词；带路径分隔符或 .exe 后缀的是可执行文件**路径**（可能含空格，如
 * `C:\Program Files\python.exe`），包引号当一个词传（否则被拆碎成碎参，报错对不上原因）。
 */
export function quotePythonArg(v: string): string {
  const t = v.trim(); // 设置值可能带尾随空白：包进引号前剥掉，否则路径连空格一起失效
  const isPath = /[\\/]/.test(t) || /\.exe$/i.test(t);
  if (!isPath) return t;
  return quotePathArg(t);
}

/**
 * 路径参数引号（口径分叉的唯一一处）：
 *  - 走 shell（PATH 回落 / 老的 .cmd shim）→ `quotePathArg`（含 % 的那条保护也生效）；
 *  - 走数组参数（本地包 + node，shell:false）→ **原样**，包了引号反而会把引号当路径。
 */
export function pathArg(v: string, shell: boolean): string {
  return shell ? quotePathArg(v) : v;
}

/**
 * 组装 `bz-face sync` 启动参数。
 * 命令与 shell 口径由 `opts.command` 决定（缺省 = PATH 上的 `bz-face` + shell:true，
 * 与 2026-10-28 之前完全一致）；`--python` 是命令词不包引号（'py -3' 需拆成两个词）。
 */
export function buildSyncSpec(opts: BuildSyncSpecOpts): ExternalToolSpec {
  const src = opts.src?.trim() || undefined;
  const python = opts.python?.trim() || undefined;
  const base = opts.command ?? safeToolBase('obsidian-face');
  const shell = base.shell;
  return {
    cmd: base.cmd,
    args: [
      'sync',
      '--data-root',
      pathArg(opts.dataRoot, shell),
      ...(src ? ['--src', pathArg(src, shell)] : []),
      ...(python ? ['--python', shell ? quotePythonArg(python) : python] : []),
    ],
    shell,
  };
}

/** [bz-info]{phase:"contact"} 逐人事件 → 实时累计（识别到才动 stats，返回是否识别） */
export function collectContactInfo(stats: SyncStats, data: Record<string, unknown>): boolean {
  if (data.phase !== 'contact' || typeof data.name !== 'string' || !data.name) return false;
  if (data.status === 'ok') {
    stats.contacts++;
    if (data.chat === 'unchanged') stats.unchanged++;
    else stats.written++;
    if (Number.isFinite(data.msgs)) stats.msgTotal += Number(data.msgs);
    if (Number.isFinite(data.named)) stats.named += Number(data.named);
    return true;
  }
  if (data.status === 'skipped') {
    stats.skipped++;
    return true;
  }
  if (data.status === 'failed') {
    stats.failed++;
    stats.failures.push({ name: data.name, error: typeof data.error === 'string' ? data.error : t('导出失败') });
    return true;
  }
  return false;
}

/** [bz-result] 体 → 权威统计（缺失字段回落实时累计值） */
export function statsFromResult(result: Record<string, unknown>, live: SyncStats): SyncStats {
  const num = (v: unknown, fallback: number): number => (Number.isFinite(v) ? Number(v) : fallback);
  const failures = Array.isArray(result.failures)
    ? result.failures
        .map((f): { name: string; error: string } | null => {
          const o = f as Record<string, unknown> | null;
          if (!o || typeof o.name !== 'string') return null;
          return { name: o.name, error: typeof o.error === 'string' ? o.error : t('导出失败') };
        })
        .filter((f): f is { name: string; error: string } => f !== null)
    : live.failures;
  const written = num(result.written, live.written);
  const unchanged = num(result.unchanged, live.unchanged);
  return {
    contacts: num(result.contacts, written + unchanged),
    written,
    unchanged,
    skipped: num(result.skipped, live.skipped),
    failed: num(result.failed, live.failed),
    msgTotal: num(result.msgTotal, live.msgTotal),
    named: num(result.named, live.named),
    failures,
  };
}

/** 完成摘要一行（「更新数」= written） */
export function describeSyncStats(st: SyncStats): string {
  const parts = [t('更新 {n} 位', { n: st.written }), t('未变 {n} 位', { n: st.unchanged }), t('跳过 {n} 位', { n: st.skipped })];
  if (st.failed > 0) parts.push(t('{n} 位失败', { n: st.failed }));
  return t('同步完成：{parts}，消息 {n} 条', { parts: parts.join(' · '), n: st.msgTotal });
}

/** 错误消息取首行并限长（stderr 尾可能带多行细节，弹窗一行放不下也不抛栈；export 驱动同用） */
export function firstLine(text: string, max = 200): string {
  const line = String(text || '').split('\n').map((s) => s.trim()).filter(Boolean)[0] || '';
  return line.length > max ? line.slice(0, max) + '…' : line;
}

/** 非 0 退出 / 无结果行时的错误面归类（人话 + 下一步动作，不抛栈） */
export function classifySyncFailure(outcome: ExternalToolOutcome): { message: string; hint: string } {
  const msg = outcome.error?.message ?? '';
  if (/ENOENT/.test(msg)) return { message: t('未找到 bz-face 命令'), hint: t(BZ_FACE_INSTALL_HINT) };
  if (/EACCES|权限/.test(msg)) return { message: t('bz-face 命令没有执行权限'), hint: t('检查命令权限，或重新 link 后重试') };
  const stderr = outcome.stderr || '';
  if (/ModuleNotFoundError|ImportError/.test(stderr) || /ModuleNotFoundError|ImportError/.test(msg)) {
    return { message: t('Python 缺少同步依赖'), hint: t('到终端运行 bz-face doctor 可自检环境，按提示安装缺的依赖后重试') };
  }
  if (/微信/.test(msg)) return { message: firstLine(msg), hint: '' }; // 工具给的中文引导已含下一步动作
  return {
    message: firstLine(msg || t('同步进程异常退出，没有给出原因')),
    hint: /bz-face|doctor|pip|npm/.test(msg) ? '' : t(DOCTOR_HINT),
  };
}

/** ---------- 模块级状态机（单例，独立于面板生命周期） ---------- */

let state: PeopleSyncState = freshState();

let handle: ExternalToolHandle | null = null;
const listeners = new Set<(s: PeopleSyncState) => void>();

function setState(patch: Partial<PeopleSyncState>): void {
  state = { ...state, ...patch };
  for (const fn of [...listeners]) fn(state);
}

/** 当前同步状态快照（数据源弹窗渲染 / 互斥判定同源） */
export function syncState(): PeopleSyncState {
  return state;
}

/** 同步是否进行中（ADR-0196 决策 10：画脸谱互斥的判定源） */
export function isSyncing(): boolean {
  return state.outcome === 'running';
}

/** 订阅同步状态（返回退订函数） */
export function subscribeSync(fn: (s: PeopleSyncState) => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/** 进程壳注入缝（测试打桩；生产 = core/external-tool 的 runExternalTool）。
 *  注入 / 还原同时把状态机重置回 idle——给每个用例干净起点（跨用例不残留运行态）。 */
export type SyncRunner = typeof runExternalTool;
let runner: SyncRunner = runExternalTool;

export function setSyncRunnerForTests(fn: SyncRunner | null): void {
  runner = fn ?? runExternalTool;
  handle = null;
  state = freshState();
}

function nonEmpty(v: unknown): string | undefined {
  const t = typeof v === 'string' ? v.trim() : '';
  return t || undefined;
}

/** 面板侧弹错（终态通知一次性发，运行中不发——进度在弹窗进度行里） */
function emitNotice(s: PeopleSyncState): void {
  if (s.outcome === 'ok') {
    if (s.stats.failed > 0) {
      const names = s.stats.failures.slice(0, 3).map((f) => plainNameOf(f.name)).join('、');
      const suffix = names
        ? t('（{names}{more}）', { names, more: s.stats.failures.length > 3 ? t('等') : '' })
        : '';
      notice(t('同步完成，{n} 位联系人失败{names}——重跑同步只补失败项', { n: s.stats.failed, names: suffix }), 'warning');
    } else {
      notice(t('同步完成：更新 {w} 位、未变 {u} 位联系人', { w: s.stats.written, u: s.stats.unchanged }), 'success');
    }
    return;
  }
  if (s.outcome === 'error') notice(t('同步失败：{msg}', { msg: firstLine(s.message) }), 'error');
  if (s.outcome === 'stopped') notice(t('同步已停止——已导出的部分保留，重跑可续传'), 'info');
}

/**
 * 开跑同步（数据源弹窗「同步」按钮）。幂等：运行中重复调用直接忽略。
 * 数据根未配置不开进程，直接落错误面（中文引导去设置页配置）。
 */
export function startSync(): void {
  if (state.outcome === 'running') return;
  const s = tryGetSettings();
  const dataRoot = String(s?.peopleDataDir ?? '').trim();
  if (!dataRoot) {
    setState({
      ...freshState(),
      outcome: 'error',
      message: t('先在下方配置数据根目录——同步会把微信数据解密导出到那里'),
      hint: t('到「设置 → 脸谱 → 数据源」粘贴数据根目录路径，再点同步'),
    });
    return;
  }
  let spec: ExternalToolSpec;
  try {
    spec = buildSyncSpec({
      dataRoot,
      src: nonEmpty(s?.peopleWxAccountDir),
      python: nonEmpty(s?.pythonPath),
      // 命令解析收在 core/tool-runtime（只认插件目录里的本地包）：缺省已走它，这里不再重复传
    });
  } catch (e) {
    // 参数面问题起跑前明说（quotePathArg 拒绝含 % 的路径等）：落错误面，不静默不出半截状态
    setState({
      ...freshState(),
      outcome: 'error',
      message: e instanceof Error ? e.message : String(e),
      hint: t('改好路径后重新点「同步」'),
    });
    return;
  }
  const live = emptySyncStats();
  let result: Record<string, unknown> | null = null;
  const cbs: ExternalToolCallbacks = {
    onStep: (text) => setState({ step: text }),
    onProgress: (phase, pct) => setState({ phase, pct }),
    onInfo: (data) => {
      // 484：contacts 段总人数（工具输出）→ 主文案「统计 N/M」；逐人事件进当前联系人副文案
      if (data.phase === 'contacts' && Number.isFinite(data.total)) {
        setState({ contactsTotal: Math.max(1, Number(data.total)) });
        return;
      }
      if (collectContactInfo(live, data)) {
        const line = contactLineOf(data); // skipped 为空串不上屏（不顶掉上一位）
        setState({
          contactsDone: live.contacts + live.skipped + live.failed,
          ...(line ? { lastContact: line } : {}),
        });
      }
    },
    onResult: (data) => {
      result = data;
    },
  };
  handle = runner(spec, cbs);
  setState({
    ...freshState(),
    outcome: 'running',
    stats: live,
    startedAt: Date.now(), // 484：已耗时心跳的计时源
  });
  void handle.done.then((outcome) => {
    handle = null;
    finishSync(outcome, result);
  });
}

/** 终态分流（stopped 优先——与 core/external-tool 同口径；[bz-result] 是成果权威） */
function finishSync(outcome: ExternalToolOutcome, result: Record<string, unknown> | null): void {
  if (outcome.stopped) {
    setState({
      outcome: 'stopped',
      pct: null,
      step: '',
      message: t('已停止'),
      hint: t('点「同步」重跑续传——已导出的部分不会重复搬'),
    });
    emitNotice(state);
    return;
  }
  if (result && (result as Record<string, unknown>).ok === false) {
    const msg = typeof (result as Record<string, unknown>).error === 'string' && String((result as Record<string, unknown>).error).trim()
      ? String((result as Record<string, unknown>).error).trim()
      : t('同步失败：工具报错，没有给出原因');
    setState({ outcome: 'error', phase: null, pct: null, step: '', message: firstLine(msg), hint: /微信|数据根/.test(msg) ? '' : t(DOCTOR_HINT) });
    emitNotice(state);
    return;
  }
  if (outcome.ok && result && (result as Record<string, unknown>).ok === true) {
    const st = statsFromResult(result as Record<string, unknown>, state.stats);
    setState({ outcome: 'ok', phase: null, pct: 100, step: '', message: describeSyncStats(st), hint: '', stats: st });
    emitNotice(state);
    return;
  }
  const classified = classifySyncFailure(outcome);
  setState({ outcome: 'error', phase: null, pct: null, step: '', message: classified.message, hint: classified.hint });
  emitNotice(state);
}

/** 停止在跑的同步（杀进程；产物幂等，重跑续传） */
export function stopSync(): void {
  handle?.stop();
}

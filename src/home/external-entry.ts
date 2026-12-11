/**
 * 内容首页「外部插件入口」的状态层（home/external-entry.ts，2026-12-01）
 *
 * 首页左边栏有几条入口背后不是 bz 自己的域，是**另一个独立插件**（都已上架 Obsidian
 * 社区市场）：读书 = bz reader，复习 = bz review，记账本 = bz bill。它们有三条与普通域不同的路径：
 *
 *  1. **没装 / 半装**：入口在首页里整体灰掉（渲染层见 layouts/river/render 的
 *     `dimmed` 参数），点击**直接安装**（2026-12-03 用户拍板，不再弹说明小窗），
 *     行 / 瓦片就地演安装动效，装好自动启用再打开；
 *  2. **装了但禁用着**：不灰（用户装过就是装过），点击先把它启用，再打开主面板；
 *  3. **装了且启用**：直接执行对方插件的命令，与普通域一致。
 *
 * 哪些域算外部入口由 shared.ts 的 `HomeDomain.external` 声明；域 id → PluginSpec 的
 * 对应关系在下面 EXTERNAL_SPECS —— 加第三个外部插件只需这两处各加一行，本文件的
 * 判断/缓存/打开链路一行都不用改。
 *
 * 状态从磁盘读（core/reader-install 的 readPluginInstall，与设置面板「插件」组同源），
 * 按域各带 5 秒缓存：首页一次渲染会问它们两三次（入口行 + 移动瓦片 + 点击前核对），
 * 不缓存就是同一秒里反复读 manifest.json。点击路径一律 `fresh: true`。
 *
 * 安装链路不在这里 —— 走 core/reader-install 的 ensurePluginFromLatest（最新版查询 +
 * 三件套 + 启用），与设置面板「插件」组、引导页是同一套通道；失败原因走通知，
 * 入口行回「安装失败 · 点击重试」，下次点击再走同一条通道。
 */
import { notice } from '../core/notice';
import { disarmHomeReturn } from '../core/home-return';
import {
  BILL_SPEC,
  BZ_HOME_SPEC,
  READER_SPEC,
  REVIEW_SPEC,
  enableCompanionPlugin,
  isPluginHealthy,
  readPluginInstall,
  type PluginInstallState,
  type PluginSpec,
} from '../core/reader-install';
import { H } from './state';
import { DOMAINS, DOMAIN_MAP, entryCaption } from './shared';

/** 外部入口的域 id → 它的配套插件（与 shared.ts DOMAINS 里 `external` 那几条一一对应） */
export const EXTERNAL_SPECS: Readonly<Record<string, PluginSpec>> = {
  bzhome: BZ_HOME_SPEC,
  bill: BILL_SPEC,
  review: REVIEW_SPEC,
  reader: READER_SPEC,
};

/** 首页入口等待对方命令注册的上限：刚启用时 commands 表要等 onload 跑完 */
const COMMAND_WAIT_MS = 12000;
/** 状态缓存时长 */
const STATE_TTL_MS = 5000;

interface CacheEntry {
  at: number;
  state: PluginInstallState;
}

/** 按域各存一份（两个入口互不影响；键 = 首页域 id） */
const cache = new Map<string, CacheEntry>();

/** 该域登记成外部入口了吗（有 spec 才算，光有 `external` 标记是半配） */
export function externalSpecOf(id: string): PluginSpec | null {
  // hasOwnProperty：别让 `constructor` / `toString` 这类原型键被当成一条 spec
  return Object.prototype.hasOwnProperty.call(EXTERNAL_SPECS, id) ? EXTERNAL_SPECS[id] : null;
}

/** 读某个外部入口背后的本机状态（带 5 秒缓存；点击路径传 fresh 强制回源） */
export async function readExternalState(
  app: unknown,
  id: string,
  opts: { fresh?: boolean } = {},
): Promise<PluginInstallState> {
  const spec = externalSpecOf(id);
  if (!spec) throw new Error(`不是外部插件入口：${id}`);
  const now = Date.now();
  const hit = cache.get(id);
  if (!opts.fresh && hit && now - hit.at < STATE_TTL_MS) return hit.state;
  const state = await readPluginInstall(app, spec);
  cache.set(id, { at: Date.now(), state });
  return state;
}

/** 本会话最后一次读到的状态（首屏同步渲染用；undefined = 还没读过该域） */
export function cachedExternalState(id: string): PluginInstallState | undefined {
  return cache.get(id)?.state;
}

/** 装 / 启用 / 状态变化后作废缓存（整表清，安装链路一次只动一个，没必要留半份） */
export function resetExternalEntryCache(): void {
  cache.clear();
}

/** 入口现在该不该灰：只有「没装好」才灰（装了但禁用着不灰） */
export function isExternalEntryDim(state: PluginInstallState | null | undefined): boolean {
  if (!state) return false;
  return !isPluginHealthy(state);
}

/** 首页上登记成外部入口的域 id（按 DOMAINS 声明序） */
function externalDomainIds(): string[] {
  return DOMAINS.filter((d) => d.external).map((d) => d.id);
}

/** 从磁盘现状算首页要灰的域 id 集合（纯数据，渲染层直接吃） */
export async function externalDimmedIds(
  app: unknown,
  opts: { fresh?: boolean } = {},
): Promise<Set<string>> {
  const dimmed = new Set<string>();
  // 并行问：两个入口各读一次 manifest，串行会白白多等一个来回
  await Promise.all(externalDomainIds().map(async (id) => {
    if (!externalSpecOf(id)) return; // 只标了 external 没配 spec：按「不灰」处理，别把入口画死
    try {
      const state = await readExternalState(app, id, opts);
      if (isExternalEntryDim(state)) dimmed.add(id);
    } catch {
      /* 单个入口读盘失败不连累另一个；点它时会 fresh 重查 */
    }
  }));
  return dimmed;
}

/* ---------- 灰化：首屏同步集合 + 异步补丁 ---------- */

/** 首屏同步渲染用的灰化集合：只吃上一次读盘的缓存（没读过 = 不灰） */
export function dimmedFromCache(): Set<string> {
  const dimmed = new Set<string>();
  for (const id of externalDomainIds()) {
    if (isExternalEntryDim(cachedExternalState(id))) dimmed.add(id);
  }
  return dimmed;
}

/** 灰化核对的代次（晚回来的旧结果不覆盖新的） */
let dimToken = 0;

/**
 * 异步核对装没装，回来后就地改入口行 / 瓦片的类与灰字（不重建整屏）。
 *
 * 首帧不等磁盘（见 dimmedFromCache）：读完再补，避免为了「灰一下」把首屏卡在 IO 上。
 * 读盘失败保持现状——点入口时会用 fresh 重新查，别把一次失败画成「已安装」或「没装」。
 */
export async function refreshExternalDim(app: unknown, overlay: HTMLElement | null): Promise<void> {
  const token = ++dimToken;
  try {
    const dimmed = await externalDimmedIds(app);
    if (token !== dimToken || !overlay) return;
    patchExternalRows(overlay, dimmed);
  } catch {
    /* 读不到就保持现状 */
  }
}

/** 外部入口行 / 瓦片的灰化补丁：类 + 灰字（未装显示安装提示，装了还原副题） */
function patchExternalRows(overlay: HTMLElement, dimmed: ReadonlySet<string>): void {
  const riverData = H.river ?? H.riverShell;
  for (const d of DOMAINS) {
    if (!d.external) continue;
    const dim = dimmed.has(d.id);
    for (const node of overlay.findAll(`[data-home-go="${d.id}"]`)) {
      // 正在演安装动效的行不归这里管：灰化核对晚回来一步会把「准备安装… / 下载中…」
      // 打回「未安装 · 点击安装」，用户看到的就是安装按钮闪回去（entry 一多就容易撞上）
      if (node.classList.contains('bz-home-entry--installing')) continue;
      node.classList.toggle('bz-home-erow--dim', dim && node.classList.contains('bz-home-erow'));
      node.classList.toggle('bz-home-m-tile--dim', dim && node.classList.contains('bz-home-m-tile'));
      const caption = node.querySelector<HTMLElement>('.bz-home-ect');
      if (caption) {
        const text = entryCaption(d, riverData, dim);
        if (caption.textContent !== text) caption.textContent = text;
      }
    }
  }
}

/* ---------- 执行对方命令 ---------- */

interface CommandsLike {
  commands?: Record<string, unknown>;
  executeCommandById?: (id: string) => unknown;
}

function commandsOf(app: unknown): CommandsLike | null {
  return (app as { commands?: CommandsLike })?.commands ?? null;
}

/** 对方命令注册了没有（Obsidian 的 commands.commands 是 id → Command 的表） */
function commandReady(app: unknown, id: string): boolean {
  const commands = commandsOf(app)?.commands;
  return !!commands && Object.prototype.hasOwnProperty.call(commands, id);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** 刚启用的插件，命令表可能还没填上：轮询等一会儿，别让「装完没反应」成默认结果 */
async function waitForCommand(app: unknown, id: string, timeoutMs: number): Promise<boolean> {
  const deadline = Date.now() + timeoutMs;
  do {
    if (commandReady(app, id)) return true;
    await sleep(200);
  } while (Date.now() < deadline);
  return commandReady(app, id);
}

/** 打开时的可选入参：调用方已有状态 / 命令就不重复读盘 */
export interface LaunchExternalOptions {
  /** 调用方刚读到的状态（首页入口已经 fresh 查过一次，不必再查） */
  state?: PluginInstallState;
  /** 对方主面板命令（缺省取 DOMAINS 里那条 commandId） */
  commandId?: string;
}

/**
 * 打开外部插件的主面板（已装且能启用的前提）。
 *
 * 先关掉首页再执行：对方会新开/切换一个标签页，首页盖在上面等于没打开。
 * `armReturnIfEnabled` 不在这里上膛——对方是独立插件的面板，不是 bz 的功能窗，
 * 关掉它不该把 bz 首页拉回来（与「关闭后回到首页」开关的适用范围一致）。
 */
export async function launchExternal(
  app: unknown,
  id: string,
  opts: LaunchExternalOptions = {},
): Promise<boolean> {
  const spec = externalSpecOf(id);
  const domain = DOMAIN_MAP.get(id);
  const name = domain?.name ?? spec?.name ?? '这个入口';
  if (!spec) {
    notice(`${name}不是可安装的配套插件入口`, 'warning');
    return false;
  }
  const commandId = opts.commandId ?? domain?.commandId;
  if (!commandId) {
    notice(`${name}没有可执行的命令，打开失败`, 'warning');
    return false;
  }
  const state = opts.state ?? await readExternalState(app, id, { fresh: true });
  if (!isPluginHealthy(state)) {
    // 调用方只在「已装」时进来；走到这里说明这一秒里被删了——把灰化事实同步回去
    notice(`${name}没有装好，点它的入口可以重新安装`, 'warning');
    return false;
  }
  if (!state.enabled) {
    const enabled = await enableCompanionPlugin(app, spec);
    if (!enabled) {
      notice(`${name}已安装，但没能自动启用：到「设置 → 第三方插件」里启用`, 'warning');
      return false;
    }
    resetExternalEntryCache();
  }
  disarmHomeReturn();
  const ready = await waitForCommand(app, commandId, COMMAND_WAIT_MS);
  if (!ready) {
    notice(`${name}已就绪，但主面板没能自动打开：从它自己的侧边栏图标或命令面板进入`, 'warning');
    return false;
  }
  const commands = commandsOf(app);
  if (!commands || typeof commands.executeCommandById !== 'function') {
    notice(`当前环境无法执行${name}命令：从它自己的侧边栏图标或命令面板进入`, 'warning');
    return false;
  }
  try {
    await commands.executeCommandById(commandId);
    return true;
  } catch (e) {
    notice(`打开${name}失败：${String((e as Error)?.message || e)}`, 'error');
    return false;
  }
}

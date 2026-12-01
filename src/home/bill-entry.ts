/**
 * 内容首页「记账本」入口（home/bill-entry.ts，2026-12-01 用户要求）
 *
 * 这个入口背后不是 bz 自己的域，是**另一个独立插件** bz bill（已上架 Obsidian
 * 社区市场）。所以它有三条与普通域不同的路径：
 *
 *  1. **没装 / 半装**：入口在首页里整体灰掉（渲染层见 layouts/river/render 的
 *     `dimmed` 参数），点击弹一扇说明 + 安装的小窗（./bill-modal），不执行任何命令；
 *  2. **装了但禁用着**：不灰（用户装过就是装过），点击先把它启用，再打开主面板；
 *  3. **装了且启用**：直接执行对方插件的 `open-home` 命令，与普通域一致。
 *
 * 状态从磁盘读（core/reader-install 的 readPluginInstall，与设置面板「插件」组同源），
 * 带 5 秒缓存：首页一次渲染会问它两三次（入口行 + 移动瓦片 + 点击前核对），
 * 不缓存就是同一秒里反复读 manifest.json。点击路径一律 `fresh: true`。
 *
 * 安装链路不在这里 —— 走 core/reader-install 的 installBillPlugin（三件套 + 启用），
 * 与设置面板、引导页是同一套，失败原因原样往弹窗里放。
 */
import { notice } from '../core/notice';
import { disarmHomeReturn } from '../core/home-return';
import {
  BILL_SPEC,
  enableCompanionPlugin,
  isPluginHealthy,
  readBillInstall,
  type PluginInstallState,
} from '../core/reader-install';
import { H } from './state';
import { DOMAINS, entryCaption } from './shared';

/** 首页入口的域 id（shared.DOMAINS 里那一条） */
export const BILL_DOMAIN_ID = 'bill';
/** bz bill 的主面板命令（对方 manifest.id + 命令 id） */
export const BILL_OPEN_COMMAND = 'bz-bill:open-home';
/** 首页入口等待对方命令注册的上限：刚启用时 commands 表要等 onload 跑完 */
const COMMAND_WAIT_MS = 12000;
/** 状态缓存时长 */
const STATE_TTL_MS = 5000;

interface CacheShape {
  at: number;
  state: PluginInstallState;
}

let cache: CacheShape | null = null;

/** 读 bz bill 的本机状态（带 5 秒缓存；点击路径传 fresh 强制回源） */
export async function readBillEntryState(
  app: unknown,
  opts: { fresh?: boolean } = {},
): Promise<PluginInstallState> {
  const now = Date.now();
  if (!opts.fresh && cache && now - cache.at < STATE_TTL_MS) return cache.state;
  const state = await readBillInstall(app);
  cache = { at: Date.now(), state };
  return state;
}

/** 本会话最后一次读到的状态（首屏同步渲染用；null = 还没读过） */
export function cachedBillEntryState(): PluginInstallState | null {
  return cache?.state ?? null;
}

/** 装 / 启用 / 状态变化后作废缓存 */
export function resetBillEntryCache(): void {
  cache = null;
}

/** 入口现在该不该灰：只有「没装好」才灰（装了但禁用着不灰） */
export function isBillEntryDim(state: PluginInstallState | null): boolean {
  if (!state) return false;
  return !isPluginHealthy(state);
}

/** 从磁盘现状算首页要灰的域 id 集合（纯数据，渲染层直接吃） */
export async function billDimmedIds(app: unknown, opts: { fresh?: boolean } = {}): Promise<Set<string>> {
  const state = await readBillEntryState(app, opts);
  return isBillEntryDim(state) ? new Set([BILL_DOMAIN_ID]) : new Set<string>();
}

/* ---------- 灰化：首屏同步集合 + 异步补丁 ---------- */

/** 首屏同步渲染用的灰化集合：只吃上一次读盘的缓存（null = 还没读过 → 不灰） */
export function dimmedFromCache(): Set<string> {
  const dimmed = new Set<string>();
  if (!isBillEntryDim(cachedBillEntryState())) return dimmed;
  for (const d of DOMAINS) if (d.external) dimmed.add(d.id);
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
export async function refreshBillDim(app: unknown, overlay: HTMLElement | null): Promise<void> {
  const token = ++dimToken;
  try {
    const dimmed = await billDimmedIds(app);
    if (token !== dimToken || !overlay) return;
    patchExternalRows(overlay, dimmed);
  } catch {
    /* 读不到就保持现状 */
  }
}

/** 外部入口行 / 瓦片的灰化补丁：类 + 灰字（未装显示安装提示，装了还原副题） */
function patchExternalRows(overlay: HTMLElement, dimmed: ReadonlySet<string>): void {
  const data = H.river ?? H.riverShell;
  for (const d of DOMAINS) {
    if (!d.external) continue;
    const dim = dimmed.has(d.id);
    for (const node of overlay.findAll(`[data-home-go="${d.id}"]`)) {
      node.classList.toggle('bz-home-erow--dim', dim && node.classList.contains('bz-home-erow'));
      node.classList.toggle('bz-home-m-tile--dim', dim && node.classList.contains('bz-home-m-tile'));
      const ct = node.querySelector<HTMLElement>('.bz-home-ect');
      if (ct) {
        const text = entryCaption(d, data, dim);
        if (ct.textContent !== text) ct.textContent = text;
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
export interface LaunchBillOptions {
  /** 调用方刚读到的状态（首页入口已经 fresh 查过一次，不必再查） */
  state?: PluginInstallState;
  /** 对方主面板命令（缺省 BILL_OPEN_COMMAND；首页入口传 DOMAINS 里那条 commandId） */
  commandId?: string;
}

/**
 * 打开记账本主面板（已装且能启用的前提）。
 *
 * 先关掉首页再执行：对方会新开/切换一个标签页，首页盖在上面等于没打开。
 * `armReturnIfEnabled` 不在这里上膛——记账本是独立插件的面板，不是 bz 的功能窗，
 * 关掉它不该把 bz 首页拉回来（与「关闭后回到首页」开关的适用范围一致）。
 */
export async function launchBill(app: unknown, opts: LaunchBillOptions = {}): Promise<boolean> {
  const state = opts.state ?? await readBillEntryState(app, { fresh: true });
  const commandId = opts.commandId ?? BILL_OPEN_COMMAND;
  if (!isPluginHealthy(state)) {
    // 调用方只在「已装」时进来；走到这里说明这一秒里被删了——把灰化事实同步回去
    notice('记账本没有装好，点它的入口可以重新安装', 'warning');
    return false;
  }
  if (!state.enabled) {
    const enabled = await enableCompanionPlugin(app, BILL_SPEC);
    if (!enabled) {
      notice('记账本已安装，但没能自动启用：到「设置 → 第三方插件」里启用', 'warning');
      return false;
    }
    resetBillEntryCache();
  }
  disarmHomeReturn();
  const ready = await waitForCommand(app, commandId, COMMAND_WAIT_MS);
  if (!ready) {
    notice('记账本已就绪，但主面板没能自动打开：从侧边栏点 bz 图标进入', 'warning');
    return false;
  }
  const commands = commandsOf(app);
  if (!commands || typeof commands.executeCommandById !== 'function') {
    notice('当前环境无法执行记账本命令：从侧边栏点 bz 图标进入', 'warning');
    return false;
  }
  try {
    await commands.executeCommandById(commandId);
    return true;
  } catch (e) {
    notice(`打开记账本失败：${String((e as Error)?.message || e)}`, 'error');
    return false;
  }
}

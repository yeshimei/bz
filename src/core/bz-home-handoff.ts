/**
 * 首页接管（core/bz-home-handoff.ts，2026-12-31 重写）
 *
 * bz 自带的内容首页（home 域）已删除，首页入口**全权由独立插件 bz home 接管**：
 * 命令 `bz-home-open`（「内容首页」）与功能区那颗「内容首页」图标，落到的地方都是
 * bz home 的面板。bz home 是必须安装的配套插件（COMPANION_SPECS 之一，随首次引导
 * 安装、随 bz 自动更新），装完直接启用，不再需要用户手动点开激活。
 *
 * 入口点击的处理顺序：
 *  1. bz home 没装好（未装 / 半装损坏）→ 走与引导页、设置面板「插件」组同一条安装通道
 *     `ensurePluginFromLatest` 装好并启用；失败只弹通知，不静默；
 *  2. 装了但禁用着 → `enableCompanionPlugin` 现启用；
 *  3. 打开面板：优先走它的全局桥 `window.bzHome`（能问开没开、能开能收），
 *     桥不在就等它的 `bz-home:open` 命令就绪后执行。
 */
import type { App } from 'obsidian';
import { notice } from './notice';
import {
  BZ_HOME_SPEC,
  enableCompanionPlugin,
  ensurePluginFromLatest,
  isPluginHealthy,
  isPluginEnabled,
  readPluginInstall,
} from './reader-install';
import { t } from '../i18n/strings';

/** bz home 的主面板命令：对方的命令 id 是 `<插件 id>:open` */
const BZ_HOME_OPEN = `${BZ_HOME_SPEC.id}:open`;
/** 刚启用的插件命令表可能还没填上：轮询等一会儿，别让「点开没反应」成默认结果 */
const COMMAND_WAIT_MS = 12000;
/** 强制守护：启动后延迟一拍开始查，之后每 30 秒巡检一次（缺失装回、禁用启回） */
export const BZ_HOME_GUARD_INITIAL_DELAY_MS = 5000;
export const BZ_HOME_GUARD_INTERVAL_MS = 30000;

interface CommandsLike {
  commands?: Record<string, unknown>;
  executeCommandById?: (id: string) => unknown;
}

interface BzHomeBridgeLike {
  reveal?: () => void;
  isOpen?: () => boolean;
  close?: () => void;
}

function homeBridge(): BzHomeBridgeLike | null {
  const bridge = (window as unknown as Record<string, unknown>)['bzHome'] as BzHomeBridgeLike | undefined;
  return bridge && typeof bridge === 'object' ? bridge : null;
}

function commandReady(app: unknown, id: string): boolean {
  const commands = (app as { commands?: CommandsLike })?.commands;
  return !!commands?.commands && Object.prototype.hasOwnProperty.call(commands.commands, id);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForCommand(app: unknown, id: string, timeoutMs: number): Promise<boolean> {
  const deadline = Date.now() + timeoutMs;
  do {
    if (commandReady(app, id)) return true;
    await sleep(200);
  } while (Date.now() < deadline);
  return commandReady(app, id);
}

/**
 * 打开 bz home 的面板（已装且已启用的前提）。返回 true = 已经转过去。
 *
 * 新版 bz home 的桥带 isOpen/reveal：先问状态、再决定开还是收（点一次开、再点一次收）。
 * 不再直接调它的 open 命令做开关——桥在时走桥；桥不在（旧版 / 启动早期）才掉回命令。
 */
export function openBzHome(app: App): boolean {
  const bridge = homeBridge();
  if (bridge && typeof bridge.isOpen === 'function' && typeof bridge.reveal === 'function') {
    try {
      if (bridge.isOpen()) {
        if (typeof bridge.close === 'function') bridge.close();
        else bridge.reveal();
        return true;
      }
      bridge.reveal();
      return true;
    } catch {
      /* 桥本身出问题：掉回命令通道，不让首页入口卡死 */
    }
  } else if (bridge && typeof bridge.reveal === 'function') {
    try {
      bridge.reveal();
      return true;
    } catch {
      /* 同上，掉回命令通道 */
    }
  }
  const commands = (app as unknown as { commands?: CommandsLike }).commands;
  if (!commandReady(app, BZ_HOME_OPEN)) {
    notice(t('bz home 还没就绪：稍等一秒再打开'), 'warning');
    return false;
  }
  // 命令自己抛错不该冒到这一跳（入口已经切过去，用户再点一次就重开）；
  // 返回值可能是 Promise，同步抛与 reject 都收掉。
  try {
    void Promise.resolve(commands?.executeCommandById?.(BZ_HOME_OPEN)).catch(() => {});
    return true;
  } catch {
    notice(t('打开 bz home 失败：从它自己的侧边栏图标或命令面板进入'), 'warning');
    return false;
  }
}

type ReadyFailure = 'install-failed' | 'unhealthy' | 'enable-failed';

/**
 * 确保 bz home「已安装且已启用」的共用链路：读安装态 → 不健康则从最新版安装并重读 →
 * 仍不健康即失败 → 禁用着则启用并重读。两个入口（静默守护 / 首页入口）都走这一条，
 * 差异只在是否把安装阶段进度抛给调用方，以及失败后怎么提示。
 */
async function ensureHomeInstalledAndEnabled(
  app: App,
  onStage?: (text: string) => void,
): Promise<{ ok: true } | { ok: false; reason: ReadyFailure; error?: unknown }> {
  let state = await readPluginInstall(app, BZ_HOME_SPEC);
  if (!isPluginHealthy(state)) {
    try {
      await ensurePluginFromLatest(app, BZ_HOME_SPEC, onStage ? { onStage } : undefined);
    } catch (error) {
      return { ok: false, reason: 'install-failed', error };
    }
    state = await readPluginInstall(app, BZ_HOME_SPEC);
  }
  if (!isPluginHealthy(state)) return { ok: false, reason: 'unhealthy' };
  if (!isPluginEnabled(app, BZ_HOME_SPEC)) {
    const ok = await enableCompanionPlugin(app, BZ_HOME_SPEC);
    if (!ok) return { ok: false, reason: 'enable-failed' };
    // 开启调用返回成功不等于真的启用了：再看一眼实际启用态，没变就按失败报
    if (!isPluginEnabled(app, BZ_HOME_SPEC)) return { ok: false, reason: 'enable-failed' };
  }
  return { ok: true };
}

/**
 * 静默保证 bz home 处于「已安装且已启用」：缺失装回、禁用启回，不询问用户、不弹通知。
 * 失败（断网/写盘失败）只返回 false，交给下一次巡检静默重试。
 */
export async function ensureBzHomeReady(app: App): Promise<boolean> {
  try {
    const r = await ensureHomeInstalledAndEnabled(app);
    return r.ok;
  } catch {
    return false;
  }
}

/**
 * bz home 强制守护（2026-12-31 作者定：bz 在，bz home 就必须在且启用，不允许用户卸载/禁用）。
 *
 * 启动后延迟一拍查一次，之后每 30 秒巡检一次；卸载 bz 时调用返回的 stop 停表。
 * 只保证「已安装 + 已启用」，不主动把面板弹到脸上。
 */
export function startBzHomeGuard(app: App, isUnloaded: () => boolean = () => false): () => void {
  let stopped = false;
  let timer: ReturnType<typeof setTimeout> | null = null;
  const tick = async (): Promise<void> => {
    if (stopped || isUnloaded()) return;
    await ensureBzHomeReady(app);
    if (stopped || isUnloaded()) return;
    timer = setTimeout(() => void tick(), BZ_HOME_GUARD_INTERVAL_MS);
  };
  timer = setTimeout(() => void tick(), BZ_HOME_GUARD_INITIAL_DELAY_MS);
  return () => {
    stopped = true;
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  };
}

/**
 * 「内容首页」入口（命令 bz-home-open / 功能区图标）的唯一落点：
 * 没装好就装、禁用着就启用、最后打开 bz home 面板。
 */
export async function openHomeEntry(app: App): Promise<void> {
  const r = await ensureHomeInstalledAndEnabled(app, (text) => {
    const label = String(text || '').replace(/…$/, '');
    if (label) notice(t('bz home：{label}', { label }), 'info');
  });
  if (!r.ok) {
    if (r.reason === 'install-failed') {
      notice(t('bz home 安装失败：{msg}', { msg: String((r.error as Error)?.message || r.error) }), 'error');
    } else if (r.reason === 'unhealthy') {
      notice(t('bz home 没有装好：到「设置 → 插件」里重新安装'), 'warning');
    } else {
      notice(t('bz home 已安装，但没能自动启用：到「设置 → 第三方插件」里启用'), 'warning');
    }
    return;
  }
  if (openBzHome(app)) return;
  const ready = await waitForCommand(app, BZ_HOME_OPEN, COMMAND_WAIT_MS);
  if (!ready) {
    notice(t('bz home 已就绪，但面板没能自动打开：从它自己的侧边栏图标或命令面板进入'), 'warning');
    return;
  }
  try {
    const commands = (app as unknown as { commands?: CommandsLike }).commands;
    await Promise.resolve(commands?.executeCommandById?.(BZ_HOME_OPEN));
  } catch (e) {
    notice(t('打开 bz home 失败：{msg}', { msg: String((e as Error)?.message || e) }), 'error');
  }
}

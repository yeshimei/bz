/**
 * 首页接替（core/bz-home-handoff.ts，2026-12-11）
 *
 * 2026-12-31 起 bz home 作为公开插件直接可用，不再有内测激活记录。
 *
 * bz home 是自己的插件，面板本身就是「超级首页」。用户启用它、并且开关开着时，
 * bz 的首页路由**直接指向 bz home**：命令 `bz-home-open`、侧栏图标、命令面板里那条
 * 「内容首页」，落到的地方都是 bz home 的面板。
 *
 * 判断只看两件事，全部从对方插件现读（不缓存、不落盘）：
 *  1. bz-home 已启用；
 *  2. `takeover !== false`（缺省为真；在 bz home 里可用命令「切换：bz 首页是否交给 bz home」关掉）。
 *
 * 读不到对方数据 / getData 抛错一律按「不接替」处理——宁可留在 bz 首页，
 * 也不要因为对方版本不同把用户卡在一条打不开的路由上。
 */
import type { App } from 'obsidian';
import { notice } from './notice';
import { BZ_HOME_SPEC, isPluginEnabled } from './reader-install';

interface HandoffData {
  takeover?: unknown;
}

interface PluginLike {
  getData?: () => HandoffData | null | undefined;
}

/** 只取 `plugins.plugins`（读对方 getData 用）；启用判定走 reader-install 的同一份判据 */
interface PluginsLike {
  plugins?: Record<string, PluginLike | undefined>;
}

/** bz home 的主面板命令：对方的命令 id 是 `<插件 id>:open`。
 *  home/shared.ts 的域清单里也有一份同值字面量——那个文件是纯层（import 白名单只许
 *  `core/ui/str` 与 `core/domain-icons`），不能反过来引这里，改对方 id 时两处一起改。 */
const BZ_HOME_OPEN = `${BZ_HOME_SPEC.id}:open`;

function pluginsOf(app: App): PluginsLike | null {
  return (app as unknown as { plugins?: PluginsLike })?.plugins ?? null;
}

/** 这个库里有 bz-home 且启用着（判据与其余配套插件同一份，见 reader-install 的 isPluginEnabled） */
export function bzHomeEnabled(app: App): boolean {
  return isPluginEnabled(app, BZ_HOME_SPEC);
}

/** 首页该不该交给 bz home：启用 + 开关开着（缺省开） */
export function bzHomeTakesOver(app: App): boolean {
  if (!bzHomeEnabled(app)) return false;
  let data: HandoffData | null | undefined;
  try {
    data = pluginsOf(app)?.plugins?.[BZ_HOME_SPEC.id]?.getData?.();
  } catch {
    // 对方 getData 抛错（data.json 坏了 / 版本不认识）：按「不接替」处理。
    // 这条路由是首页第一跳，不能因为别人的落盘问题把「打开首页」变成什么都不发生。
    return false;
  }
  if (!data || typeof data !== 'object') return false;
  return data.takeover !== false;
}

/** bz home 的全局桥（它自己装在 window.bzHome）。旧版只有 open（toggle）。 */
interface BzHomeBridgeLike {
  reveal?: () => void;
  isOpen?: () => boolean;
  close?: () => void;
}

function homeBridge(): BzHomeBridgeLike | null {
  const bridge = (window as unknown as Record<string, unknown>)['bzHome'] as BzHomeBridgeLike | undefined;
  return bridge && typeof bridge === 'object' ? bridge : null;
}

/**
 * 确保 bz home 可见（不 toggle）：回首页 / 首次引导结束时用。
 * 旧版桥没有 reveal 时退回 open 命令（它虽然是 toggle，至少能打开）。
 */
export function revealBzHome(app: App): boolean {
  const bridge = homeBridge();
  if (bridge && typeof bridge.reveal === 'function') {
    try {
      bridge.reveal();
      return true;
    } catch {
      /* 掉回命令通道 */
    }
  }
  return openBzHome(app);
}

/**
 * 打开 bz home 的面板。返回 true = 已经转过去（调用方不要再去开自己的首页）。
 * 命令还没注册上（插件刚启用）时给一句提示，不当成打开成功。
 *
 * 新版 bz home 的桥带 isOpen/reveal：先问状态、再决定开还是收。
 * 不再直接调它的 open 命令——那条命令是 toggle，而「离场动画中 / 收在寄存抽屉里」
 * 都还会被它当成已显示，点第二次就等于再收一次，用户看到的是「打开一次后打不开」。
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
  }
  const commands = (app as unknown as {
    commands?: { commands?: Record<string, unknown>; executeCommandById?: (id: string) => unknown };
  }).commands;
  if (!commands?.commands || !Object.prototype.hasOwnProperty.call(commands.commands, BZ_HOME_OPEN)) {
    notice('bz home 已经接管首页，但它的命令还没就绪：稍等一秒再打开', 'warning');
    return false;
  }
  // 命令自己抛错不该冒到这一跳（入口已经切过去，用户再点一次就重开）；
  // 返回值可能是 Promise，同步抛与 reject 都收掉。
  void Promise.resolve(commands.executeCommandById?.(BZ_HOME_OPEN)).catch(() => {});
  return true;
}

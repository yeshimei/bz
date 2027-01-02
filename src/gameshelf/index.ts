/**
 * 游戏库（gameshelf）域入口：懒加载初始化 + 打开/关闭 + 卸载（影院同范式）。
 * 打开时自动同步：已配置才拉，间隔判定在 runSync 内（无笔记 syncedAt=0 必过期 → 首次必拉）。
 *
 * 2026-09-17 补两条命令入口（首页右键菜单 / 长按抽屉）：syncGameshelf（立即同步，不开面板）
 * 与 openGameshelfStats（直开数据统计页）——命令 id 两段式仍守 `bz-<域>-<动作>` 铁律 2。
 */
import type { App } from 'obsidian';
import { notice } from '../core/notice';
import { t } from '../i18n';
import { tryGetSettings } from '../core/settings-provider';
import { M, resetGameshelfState, resolveGameshelfFolderPath, readSteamConfig } from './state';
import { rebuildItems } from './notes';
import { ensurePosters, mediaItemsOf, unloadPosters } from './posters';
import { ensureBackfill, unloadBackfill } from './backfill';
import { ensureZhNames, unloadZhNames } from './names';
import { closePanel, openPanel, renderAll, resetScrollMemo } from './ui';
import { needsFolderSetup } from '../core/folder-setup';

let initialized = false;

/** 幂等初始化：目录每次读设置（域内改目录立即生效），ESC 随面板开关注册注销 */
export function ensureGameshelf(app: App): void {
  M.folderPath = resolveGameshelfFolderPath();
  if (initialized) return;
  initialized = true;
  M.appRef = app;
}

/** 打开面板后的后台收尾（自动同步 → 重渲 → 补媒体与中文名）；两条打开类命令共用 */
function afterOpen(app: App): void {
  // 未配置游戏目录 → 不同步、不落海报、不补成就：这些全是写盘动作，
  // 落到老的「我的/游戏」里比什么都不做更糟
  if (needsFolderSetup('gameshelf')) return;
  void import('./sync').then(async (m) => {
    await m.autoSyncOnOpen(app);
    renderAll(app);
    ensurePosters(app, mediaItemsOf(M.items));
    ensureZhNames(app, M.items);
    // 后台全量回填商店资料 + 成就三键（2026-09-18 用户拍板：数据全在笔记属性，
    // 不等逐款点开；只补缺「详情时间」的，幂等）
    ensureBackfill(app, M.items);
  });
}

/** 打开游戏库（命令 bz-gameshelf-open，toggle 语义） */
export function openGameshelf(app: App): void {
  ensureGameshelf(app);
  if (M.currentOverlay) {
    closePanel();
    return;
  }
  rebuildItems(app);
  // 面板先出（本地数据立即可见），自动同步后台补新鲜度
  openPanel(app);
  afterOpen(app);
}

/** 打开游戏库并落到数据统计页（命令 bz-gameshelf-stats；面板已开就地切页，影院分析报告同范式） */
export function openGameshelfStats(app: App): void {
  ensureGameshelf(app);
  if (M.currentOverlay) {
    M.view = 'stats';
    renderAll(app);
    return;
  }
  rebuildItems(app);
  openPanel(app, 'stats');
  afterOpen(app);
}

/**
 * 立即同步（命令 bz-gameshelf-sync，首页菜单「立即同步」）：不开面板也能拉，忽略间隔。
 * 通知口径同剪藏本手动抓取（core/notice，2026-09-17）：有变化 runSync 内已弹成功条，
 * 无变化这里补一句「已同步，暂无变化」——命令是显式意图，静默会让人以为没反应；
 * 未配置给明话指引。其余失败原因（网络/密钥/接口）runSync 内部已弹错误条，不重复弹。
 */
export async function syncGameshelf(app: App): Promise<void> {
  ensureGameshelf(app);
  const { runSync } = await import('./sync');
  const r = await runSync(app, { force: true });
  if (r.ok) {
    // 新入库的游戏要补本地封面/图标与中文名——「拉到的都存本地」不依赖打开面板
    // （两条队列都幂等：已齐的项 needsWork=false 直接跳过，不会重复下载）
    ensurePosters(app, mediaItemsOf(M.items));
    ensureZhNames(app, M.items);
    ensureBackfill(app, M.items);
    if (r.added + r.updated + r.offShelf === 0) notice(t('已同步，暂无变化'), 'success');
    return;
  }
  if (r.reason === 'config') notice(t('游戏库尚未配置：先在设置面板填写 SteamID64 与 Web API 密钥'), 'warning');
  else if (r.reason === 'busy') notice(t('同步已在进行中'), 'info');
}

/**
 * 启动静默同步（2026-11-02 用户点版）：插件加载就拉一次，**不等打开游戏库面板**。
 * 目的单一——首页时间线里那条「玩了 X」读的是游戏笔记的 `最后游玩`，不开游戏库就永远是旧的。
 *
 * 静默：不弹通知、不写状态行、不叫重绘（面板本来没开），失败也只进 console——
 * 用户没主动点任何东西，启动期不该有弹窗。
 * **只跑同步**：封面 / 中文名 / 回填三条队列仍留在开面板时做（那是几百个文件的写盘活）。
 * 30 分钟间隔门照旧（重启再频繁也不会连拉）；用户明确不要定时轮询（同日点版）。
 */
export function startupSyncGameshelf(app: App): void {
  ensureGameshelf(app);
  if (needsFolderSetup('gameshelf')) return; // 目录没定 → 不拉：落盘动作没有去处
  const s = tryGetSettings() as Record<string, unknown>;
  if (s.gameshelfAutoSync === false) return; // 关了自动同步 = 纯手动，启动也不动
  const { steamId, apiKey } = readSteamConfig();
  if (!steamId.trim() || !apiKey.trim()) return;
  void import('./sync')
    .then((m) => m.runSync(app, { silent: true }))
    .catch((e) => console.warn('bz 游戏库：启动静默同步失败:', e));
}

/** 卸载清理（main.ts onunload 调用） */
export function unloadGameshelf(): void {
  initialized = false;
  closePanel();
  resetScrollMemo(); // GS4：滚位记忆是会话内的——插件卸载即作废，重装/重载后从顶部开始
  unloadPosters();
  unloadZhNames();
  unloadBackfill();
  resetGameshelfState();
}

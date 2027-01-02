/* ============================================================
 * bz · 自动更新整趟编排（core/update-pass.ts）——ADR-0305
 *
 * 一趟 = bz 本体自更新 + 已安装的配套插件（reader → review → bill → bz home）。
 * 2026-12-03 用户拍板：
 *  - 启动时这趟最多 24 小时跑一次（本地缓存，core/update-cache）；
 *  - bz 本体发现新版就装，配套插件旧了就更新；
 *  - 手动入口（关于组「检查并更新」、设置「插件」组）一律 force，
 *    不受 24 小时缓存限制，成功后刷新时间戳；
 *  - 只有整趟零失败才盖时间戳——断网那一次不算，下次启动还能重试。
 *
 * 2026-12-17 修正（QQ 反馈，作者定）：配套插件自动更新**只更新当下已安装且健康的插件**。
 * 用户卸载后不再自动装回、不查最新版、不发请求、不计失败；设置「全部更新」与关于页
 * 「检查并更新」（force）同一口径。手动安装入口（单行「安装」、首页入口、引导/环境自检）
 * 仍走 ensurePluginFromLatest / installPlugin，未装时照样能装。
 *
 * 为什么把「在线资源维护」放在本体检查之后、配套插件之前：
 * 皮肤包的版本区间校验吃 manifest.json 的版本号，本体刚覆写过它，资源链必须串在
 * 后面；配套插件不依赖那份清单，放最后不抢时序。缓存命中（整趟跳过）时资源链
 * 仍然每启动跑一次——24 小时缓存只管版本检查，不管资源补齐（用户 2026-12-03 拍板）。
 * ============================================================ */
import { CHECK_DELAY_MS, checkSelfUpdate, type SelfUpdateResult } from './self-update';
import { autoUpdateCompanionPlugins, type CompanionUpdateResult } from './reader-install';
import { isAutoUpdateDue, markAutoUpdateChecked } from './update-cache';
import { t } from '../i18n/strings';

export interface UpdatePassOptions {
  /** true = 手动入口：绕过 24 小时缓存，配套插件也不看 autoUpdate 开关（未安装的仍跳过） */
  force?: boolean;
  /** 本体发现新版时是否直接装；缺省跟随设置（面板手动入口传 true） */
  applySelf?: boolean;
  /** 本体装完不自己弹通知（手动入口已用一条常驻通知全程接管） */
  silentSelf?: boolean;
  /** 阶段文案（手动入口挂在常驻通知上；启动链不传，保持静默） */
  onStage?: (text: string) => void;
  /**
   * 本体检查之后、配套插件之前执行。启动链把「在线资源链」插在这里；
   * 缓存跳过整趟时也会执行（资源补齐不受 24 小时缓存影响）。
   */
  betweenSelfAndPlugins?: (app: unknown) => unknown;
}

export interface UpdatePassResult {
  /** true = 24 小时内已经成功跑过，本次只跑了资源维护 */
  skipped: boolean;
  self: SelfUpdateResult | 'skipped';
  selfError: string | null;
  plugins: CompanionUpdateResult;
  /** 整趟是否零失败；只有 true 才盖 24 小时时间戳 */
  ok: boolean;
}

/**
 * 跑一趟自动更新（启动链与手动入口共用）。
 *
 * 本体失败不阻断配套插件：两边网络条件可能不同，一个挂了不该把另一个也停掉；
 * 但整趟 `ok` 会变 false，时间戳不盖，下次启动重试。
 */
export async function runUpdatePass(
  app: unknown,
  opts: UpdatePassOptions = {},
): Promise<UpdatePassResult> {
  if (!opts.force && !isAutoUpdateDue()) {
    await opts.betweenSelfAndPlugins?.(app);
    return {
      skipped: true,
      self: 'skipped',
      selfError: null,
      plugins: { updated: [], failed: [] },
      ok: true,
    };
  }

  let self: SelfUpdateResult = 'current';
  let selfError: string | null = null;
  opts.onStage?.(t('检查 bz 本体…'));
  try {
    self = await checkSelfUpdate(app, { apply: opts.applySelf, silent: opts.silentSelf });
  } catch (e) {
    self = 'failed';
    selfError = (e as Error)?.message || String(e);
  }

  await opts.betweenSelfAndPlugins?.(app);

  opts.onStage?.(t('更新配套插件…'));
  const plugins = await autoUpdateCompanionPlugins(app, { force: opts.force });
  const ok = self !== 'failed' && plugins.failed.length === 0;
  if (ok) markAutoUpdateChecked();
  return { skipped: false, self, selfError, plugins, ok };
}

/**
 * 启动入口：布局就绪后延迟 15 秒跑一趟；缓存命中就只跑资源维护。
 *
 * `after` 里的错误自己吞掉（与旧 scheduleSelfUpdateCheck 口径一致）——启动维护
 * 失败不该变成 unhandled rejection，也不该挡后面的动作。
 */
export function scheduleUpdatePass(
  getAppFn: () => unknown,
  isUnloaded: () => boolean,
  after?: (app: unknown) => unknown,
): void {
  const runAfter = after
    ? async (app: unknown): Promise<void> => {
        if (isUnloaded()) return;
        try {
          await after(app);
        } catch (e) {
          console.warn('[bz] 启动维护任务失败（已静默）:', (e as Error)?.message || e);
        }
      }
    : undefined;

  window.setTimeout(() => {
    if (isUnloaded()) return;
    void (async () => {
      const app = getAppFn();
      try {
        await runUpdatePass(app, { betweenSelfAndPlugins: runAfter });
      } catch (e) {
        console.warn('[bz] 自动更新巡检失败（已静默）:', (e as Error)?.message || e);
      }
    })();
  }, CHECK_DELAY_MS);
}

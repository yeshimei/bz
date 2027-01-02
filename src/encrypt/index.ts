/**
 * 保险库域入口（encrypt）
 * 命令 bz-encrypt-open / bz-encrypt-lock 由 main.ts 裸注册。
 * 懒加载：ensureEncrypt 幂等初始化（ADR-0003）。
 */
import type { App } from 'obsidian';
import { getSettings } from '../core/settings-provider';
import { encryptDir } from '../core/storage';
import { getApp } from '../core/app';
import { notice } from '../core/notice';
import { t } from '../i18n';
import { EncryptAppController } from './ui';
import { statusbarHtml } from './vault-assets-view';
import { mountIcons } from '../core/ui';
import type { LockScreenKind } from '../core/ui/lock-screen';
import { trackCommand } from '../core/usage';

let initialized = false;
let controller: EncryptAppController | null = null;

function getController(): EncryptAppController {
  if (!controller) {
    const s = getSettings() as any;
    const config = {
      // 密文根目录固定跟随数据存储路径（core/storage 的 encryptDir 单源；encryptRoot 键已退役）
      root: encryptDir(),
      previewEnabled: s.encryptPreviewEnabled !== false,
      previewSize: parseInt(s.encryptPreviewSize) || 384,
      previewQuality: parseFloat(s.encryptPreviewQuality) || 0.5,
      autoLoadOriginal: !!s.encryptAutoLoadOriginal,
      securityMode: !!s.encryptSecurityMode,
    };
    controller = EncryptAppController.getInstance(config);
  }
  return controller;
}

export async function ensureEncrypt(app: App): Promise<void> {
  if (initialized) return;
  await getController().init();
  // init 成功后再置旗标（架构整改：先置会让 init 抛错后的后续调用全部短路，无法重试）
  initialized = true;
}

// ---------- 状态栏（补丁2：状态栏锁状态提示） ----------
let statusBarEl: HTMLElement | null = null;

// statusbarHtml 单源居 vault-assets-view.ts（一致性整改：与 ui.ts attachStatusBar 消费同一份）

/**
 * 统一保险库状态栏（main.ts onload 调用，与番茄钟同范式）：
 * 初始显示锁定态，点击打开保险库面板；ensureEncrypt 后由 Controller 接管解锁态刷新。
 */
export function mountEncryptStatusBar(container: HTMLElement): void {
  if (statusBarEl) return;
  const el = document.createElement('span');
  el.className = 'bz-encrypt-statusbar';
  el.title = t('保险库：点击打开');
  el.innerHTML = statusbarHtml(false);
  // 呈报#59/E5：状态栏锁图标占位兑现（core mountIcons 单源）
  mountIcons(el);
  el.addEventListener('click', () => {
    trackCommand('bz-encrypt-open');
    openEncrypt(getApp());
  });
  container.appendChild(el);
  statusBarEl = el;
  void ensureEncrypt(getApp())
    .then(() => getController().attachStatusBar(el))
    .catch(() => {}); // 状态栏异步接管失败静默：点击入口仍可走 openEncrypt 懒加载重试
}

/** 卸载状态栏（main.ts onunload 调用） */
export function unmountEncryptStatusBar(): void {
  if (statusBarEl) {
    statusBarEl.remove();
    statusBarEl = null;
  }
}

export function openEncrypt(app: App): void {
  void ensureEncrypt(app)
    .then(() => getController().openManager())
    .catch(() => notice(t('保险库初始化失败，请重试'), 'error'));
}

export function encryptCurrentNote(app: App): void {
  void ensureEncrypt(app)
    .then(() => getController().lockCurrentNote())
    .catch(() => notice(t('保险库初始化失败，请重试'), 'error'));
}

/**
 * 获取保险库 SafeManager 单例（与保险库面板同一实例，共享同一主密码与解锁态）。
 * 供日记域复用（ADR-0017：加密日记=保险库 SafeNote）。惰性读取设置。
 */
export function getSafeManager(): import('./data').SafeManager {
  return getController().dataManager;
}

/**
 * 静默上锁（2026-09-11）：已锁定返回 false；否则清内存态并返回 true，**不弹通知**。
 * 复用面板「立即上锁」同一条路径（uiManager.lockNow：SafeManager + 密码本包装层 + 明文缓存
 * + 解锁态 UI 同步，安全模式下顺带落锁屏）——命令侧只负责通知文案，故与加密域拆开。
 * 保险库与密码本共用一个 SafeManager（一把主密码），两个域的「锁定」命令都落到这里。
 */
export async function lockSafe(app: App): Promise<boolean> {
  try {
    await ensureEncrypt(app);
  } catch (e) {
    return false; // 初始化失败按「未上锁」口径返回 false（调用方各走既有提示），不向外抛
  }
  if (!getSafeManager().unlocked) return false;
  getController().uiManager.lockNow(true); // E11：安静上锁——通知由命令侧发一次，hide 不再补发
  return true;
}

/**
 * 锁定保险库（命令 bz-encrypt-lock，2026-09-11 首页入口菜单）：
 * 一步上锁、全程不打开面板。此前只能进面板点顶栏「立即上锁」。
 */
export async function lockEncrypt(app: App): Promise<void> {
  const ok = await lockSafe(app);
  if (ok) notice(t('保险库已锁定'), 'success');
  else notice(t('保险库本来就是锁着的'), 'warning');
}

/**
 * 修改保险库主密码（命令 bz-encrypt-change-password，ADR-0211 / issue 508）：
 * 未解锁先走解锁屏（同一把主密码，各共锁域同源）；就绪后弹改密两屏
 * （验证当前密码 → 设置新密码）。信封结构下只重加密清单，数据镜像零接触。
 */
export async function changeSafePassword(app: App): Promise<void> {
  try {
    await ensureEncrypt(app);
  } catch (e) {
    notice(t('保险库初始化失败，请重试'), 'error');
    return;
  }
  const controller = getController();
  if (!controller.dataManager.unlocked) {
    const ok = await controller.uiManager.showPasswordDialog('vault');
    if (!ok) return; // 取消解锁 = 放弃改密
  }
  controller.uiManager.openChangePassword();
}

/**
 * 确保保险库已解锁（供日记 / 脸谱等共锁域复用）：未解锁则弹主密码（首设两次确认+警告；与保险库同一把密码）。
 * @param kind 调用域口径：'vault'（默认）| 'password-vault' | 'diary' | 'people' —— 同一套解锁屏骨架，
 *             文案/统计/风格按域注入（日记域传 'diary' 即显示加密日记自己的口径与配色；脸谱传 'people'
 *             即显示联系人口径与朱砂配色，issue 482）。
 * @returns 解锁成功返回 true
 */
export async function ensureSafeUnlocked(kind: LockScreenKind = 'vault'): Promise<boolean> {
  const controller = getController();
  if (controller.dataManager.unlocked) return true;
  const ok = await controller.uiManager.showPasswordDialog(kind);
  return ok;
}

/** 保险库数据层类型再导出（diary 复用 SafeNote 时用） */
export type { SafeNote, SafeAttachment, SafeManager } from './data';

/** 卸载清理 */
export function unloadEncrypt(): void {
  if (controller) controller.cleanup();
  controller = null;
  initialized = false;
}
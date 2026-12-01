/**
 * 内容首页「记账本」未安装时的说明 / 安装小窗（home/bill-modal.ts，2026-12-01）
 *
 * 只在 bz bill **没装好**时出现（home/bill-entry 的 isBillEntryDim 判据）：
 * 说明它是什么、已在社区市场上架、点一下就能装，装好自动启用并打开。
 *
 * 描述文案取 **GitHub 仓库 About 的中文原文**（用户 2026-12-01 指定「用 GitHub 上面的」）；
 * 仓库地址同 core/reader-install 的 BILL_SPEC，两处不各写一份 slug。
 *
 * 弹窗壳走 core/ui 的 uiModal（与全仓弹窗同一个遮罩/ESC/焦点竞技场），
 * 皮肤类 `bz-home-bill-modal` 由本域 styles.css 穿皮。
 * 安装链路一行都不在这里：core/reader-install 的 installBillPlugin，与设置面板、
 * 引导页同源；本文件只负责「按钮状态 + 阶段文案 + 装完去打开」。
 */
import { openExternalUrl } from '../core/utils';
import { uiModal } from '../core/ui';
import { mountIcons } from '../core/ui';
import { iconSpan } from '../core/ui/str';
import { BILL_SPEC, installBillPlugin } from '../core/reader-install';
import type { PluginInstallState } from '../core/reader-install';
import { launchBill, readBillEntryState, resetBillEntryCache } from './bill-entry';

/**
 * GitHub About 的描述原文（中文版）。
 * 改这句要去 https://github.com/yeshimei/bz-bill 对一下 About，别照英文 manifest 翻。
 */
const BILL_DESCRIPTION =
  'AI 记账本，更快、更准，更懂你。认商户、标注分歧、给建议、截图速记，收支、分类、订阅与异常全掌握。';

const BILL_REPO_URL = `https://github.com/${BILL_SPEC.repoSlug}`;

/** 弹窗打开前的状态：只用来决定按钮文案（半装 = 重新安装） */
export interface BillModalOpenOptions {
  /** 已读到的本机状态；不给就自己读一次 */
  state?: PluginInstallState | null;
  /**
   * 装好、关掉小窗前调用（2026-12-01 自审补）：首页要在这里让位 + 复位入口灰化。
   * 小窗是叠在首页上的；不让位就直接执行对方命令，整页面板会被首页遮罩压在后面，
   * 用户看到的还是那扇灰首页——「装好了自动打开」等于没发生。
   */
  onInstalled?: () => void;
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/**
 * 打开说明 / 安装小窗。
 *
 * `installedButBroken`（目录在、manifest 读不出）按「重新安装」算：按钮文案换掉，
 * 用户看到的是「这东西坏了，重装一下」，不是「你还没装」。
 */
export function openBillInstallModal(app: unknown, opts: BillModalOpenOptions = {}): void {
  const root = el('div', 'bz-home-bill');

  /* ---------- 头部：图标 + 名字 ---------- */
  const hero = el('div', 'bz-home-bill-hero');
  const iconBox = el('span', 'bz-home-bill-ic');
  iconBox.innerHTML = iconSpan('wallet');
  const meta = el('div', 'bz-home-bill-meta');
  const title = el('div', 'bz-home-bill-title', '记账本');
  const subtitle = el('div', 'bz-home-bill-sub', 'bz bill · AI 记账本 · 独立插件');
  meta.append(title, subtitle);
  hero.append(iconBox, meta);

  /* ---------- 描述与说明 ---------- */
  const desc = el('p', 'bz-home-bill-desc', BILL_DESCRIPTION);
  const note = el('p', 'bz-home-bill-note');
  note.append(
    '已在 Obsidian 社区插件市场上架。不用跳出去找：点下面的按钮就会装好、自动启用并打开。',
  );

  /* ---------- 阶段提示（安装时才出现） ---------- */
  const stage = el('div', 'bz-home-bill-stage');
  stage.hidden = true;

  /* ---------- 动作 ---------- */
  const actions = el('div', 'bz-home-bill-actions');
  const repoBtn = el('button', 'bz-home-bill-repo', 'GitHub');
  repoBtn.type = 'button';
  const spacer = el('span', 'bz-home-bill-spacer');
  const laterBtn = el('button', 'bz-home-bill-later', '稍后');
  laterBtn.type = 'button';
  const installBtn = el('button', 'bz-home-bill-install', '安装并打开');
  installBtn.type = 'button';
  actions.append(repoBtn, spacer, laterBtn, installBtn);

  root.append(hero, desc, note, stage, actions);

  const modal = uiModal({
    content: root,
    maxWidth: 460,
    className: 'bz-home-bill-modal',
    title: '记账本',
  });
  mountIcons(root);

  let busy = false;
  const setStage = (text: string, tone: 'info' | 'warn' | 'bad' = 'info'): void => {
    stage.hidden = false;
    stage.textContent = text;
    stage.classList.toggle('is-warn', tone === 'warn');
    stage.classList.toggle('is-bad', tone === 'bad');
  };

  const doInstall = async (): Promise<void> => {
    if (busy) return;
    busy = true;
    installBtn.disabled = true;
    laterBtn.disabled = true;
    repoBtn.disabled = true;
    installBtn.textContent = '安装中…';
    setStage('获取最新版…');
    try {
      const result = await installBillPlugin(app, { onStage: (text) => setStage(text) });
      resetBillEntryCache();
      if (!result.enabled) {
        // 三件套已经落盘，只是没能自动启用：说清去哪开，别把「装好了」说成「装失败」。
        setStage(`已装好 ${result.version}，但没能自动启用：到「设置 → 第三方插件」里启用`, 'warn');
        installBtn.textContent = '完成';
        installBtn.disabled = false;
        installBtn.onclick = () => modal.close();
        laterBtn.disabled = false;
        busy = false;
        return;
      }
      setStage('已装好，正在打开…');
      modal.close();
      // 首页让位 + 入口灰化复位；再执行对方命令，主面板才不会落在首页遮罩后面
      opts.onInstalled?.();
      await launchBill(app);
    } catch (e) {
      const message = String((e as Error)?.message || e);
      setStage(`安装失败：${message}`, 'bad');
      installBtn.textContent = '重试';
      installBtn.disabled = false;
      laterBtn.disabled = false;
      repoBtn.disabled = false;
      busy = false;
    }
  };

  installBtn.onclick = () => void doInstall();
  laterBtn.onclick = () => modal.close();
  repoBtn.onclick = () => openExternalUrl(app, BILL_REPO_URL);

  // 半装（目录在、manifest 读不出）按「重新安装」：打开时先定一次文案；
  // 调用方给了状态就同步定，没给就后台核对一次（文案变了只是换个词，不用重开窗）。
  const applyState = (state: PluginInstallState | null): void => {
    if (state?.broken) {
      installBtn.textContent = '重新安装并打开';
      subtitle.textContent = 'bz bill · 安装不完整，重装一下';
    }
  };
  applyState(opts.state ?? null);
  if (!opts.state) {
    void readBillEntryState(app).then((state) => {
      if (!busy) applyState(state);
    }).catch(() => {
      /* 读不到就按「安装」走：点下去现查 */
    });
  }
}

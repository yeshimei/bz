/**
 * 内容首页「外部插件入口」未安装时的说明 / 安装小窗（home/external-modal.ts，2026-12-01）
 *
 * 只在入口**没装好**时出现（home/external-entry 的 isExternalEntryDim 判据）：
 * 说明它是什么、已在社区市场上架、点一下就能装，装好自动启用并打开。
 *
 * 描述文案取 **GitHub 仓库 About 的中文原文**（用户 2026-12-01 指定「用 GitHub 上面的」）；
 * 三句话（灰字 / 副题 / 正文）跟入口一起声明在 shared.ts 的 `DOMAINS.external` 里，
 * 仓库地址从 core/reader-install 的 spec 取 —— 两处都不各写一份。
 * 入口名 / 图标也取自 DOMAINS：首页上叫什么，小窗里就叫什么。
 *
 * 弹窗壳走 core/ui 的 uiModal（与全仓弹窗同一个遮罩/ESC/焦点竞技场），
 * 皮肤类 `bz-home-ext-modal` 由本域 styles.css 穿皮。
 * 安装链路一行都不在这里：core/reader-install 的 installPlugin，与设置面板、
 * 引导页同源；本文件只负责「按钮状态 + 阶段文案 + 装完去打开」。
 */
import { openExternalUrl } from '../core/utils';
import { uiModal } from '../core/ui';
import { mountIcons } from '../core/ui';
import { iconSpan } from '../core/ui/str';
import { installPlugin, type PluginInstallState, type PluginSpec } from '../core/reader-install';
import { DOMAIN_MAP, domainColor } from './shared';
import {
  launchExternal, readExternalState, resetExternalEntryCache, externalSpecOf,
} from './external-entry';

/** 弹窗打开前的状态：只用来决定按钮文案（半装 = 重新安装） */
export interface ExternalModalOpenOptions {
  /** 首页域 id（shared.ts DOMAINS 里那一条） */
  id: string;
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
export function openExternalInstallModal(app: unknown, opts: ExternalModalOpenOptions): void {
  const domain = DOMAIN_MAP.get(opts.id);
  const spec: PluginSpec | null = externalSpecOf(opts.id);
  if (!domain?.external || !spec) return; // 没登记成外部入口：调用方不该走到这里
  const copy = domain.external;
  const name = domain.name;

  const root = el('div', 'bz-home-ext');
  // 强调色只给域色（DOMAIN_DOT 单源）；暗色主题下怎么提亮是 CSS 的事，别在 JS 里算颜色
  root.style.setProperty('--hx-accent-base', domainColor(opts.id));

  /* ---------- 头部：图标 + 名字 ---------- */
  const hero = el('div', 'bz-home-ext-hero');
  const iconBox = el('span', 'bz-home-ext-ic');
  iconBox.innerHTML = iconSpan(domain.icon);
  const meta = el('div', 'bz-home-ext-meta');
  const title = el('div', 'bz-home-ext-title', name);
  const subtitle = el('div', 'bz-home-ext-sub', copy.sub);
  meta.append(title, subtitle);
  hero.append(iconBox, meta);

  /* ---------- 描述与说明 ---------- */
  const desc = el('p', 'bz-home-ext-desc', copy.desc);
  const note = el('p', 'bz-home-ext-note');
  note.append(
    '已在 Obsidian 社区插件市场上架。不用跳出去找：点下面的按钮就会装好、自动启用并打开。',
  );

  /* ---------- 阶段提示（安装时才出现） ---------- */
  const stage = el('div', 'bz-home-ext-stage');
  stage.hidden = true;

  /* ---------- 动作 ---------- */
  const actions = el('div', 'bz-home-ext-actions');
  const repoBtn = el('button', 'bz-home-ext-repo', 'GitHub');
  repoBtn.type = 'button';
  const spacer = el('span', 'bz-home-ext-spacer');
  const laterBtn = el('button', 'bz-home-ext-later', '稍后');
  laterBtn.type = 'button';
  const installBtn = el('button', 'bz-home-ext-install', '安装并打开');
  installBtn.type = 'button';
  actions.append(repoBtn, spacer, laterBtn, installBtn);

  root.append(hero, desc, note, stage, actions);

  const modal = uiModal({
    content: root,
    maxWidth: 460,
    className: 'bz-home-ext-modal',
    title: name,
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
      const result = await installPlugin(app, spec, { onStage: (text) => setStage(text) });
      resetExternalEntryCache();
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
      await launchExternal(app, opts.id);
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
  repoBtn.onclick = () => openExternalUrl(app, `https://github.com/${spec.repoSlug}`);

  // 半装（目录在、manifest 读不出）按「重新安装」：打开时先定一次文案；
  // 调用方给了状态就同步定，没给就后台核对一次（文案变了只是换个词，不用重开窗）。
  const applyState = (state: PluginInstallState | null): void => {
    if (state?.broken) {
      installBtn.textContent = '重新安装并打开';
      subtitle.textContent = `${spec.name} · 安装不完整，重装一下`;
    }
  };
  applyState(opts.state ?? null);
  if (!opts.state) {
    void readExternalState(app, opts.id).then((state) => {
      if (!busy) applyState(state);
    }).catch(() => {
      /* 读不到就按「安装」走：点下去现查 */
    });
  }
}

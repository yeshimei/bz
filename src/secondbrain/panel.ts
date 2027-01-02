/**
 * 第二大脑主面板 · 行为层（issue 251 / ADR-0110）
 *
 * UI 按定稿原型（.zcode/ui-prototypes/secondbrain-final/，P1 布局 × P2 米白红棕主题）
 * 抛弃式重写：全部 markup 出自 render.ts 纯层（ADR-0104），本文件只留生命周期、
 * 形态分派、事件绑定与 core 服务接线。行为逻辑逐行保留：open 形态分派（重建意图/
 * 空库引导/进度恢复/待处理增量/统计态）、onboard 三形态、进度回调解析、自动增量
 * 刷新、来源树展开会话记忆、最近向量化点击打开。
 *
 * 落域适配（原型不出，ADR-0110 §4）：真身运维维度并入——统计带第六卡=存储占用、
 * 底部状态行=上次索引 · 索引一致性（向量行数 vs 块数） · 自动建链数；AI 库摘要卡
 * 读 secondbrain.json panel 段（生成入口已随 ticket 141 移除，有值渲染无值隐藏）。
 *
 * 设置 schema（secondBrainSettingsSchema/openSecondBrainSettings）逐字保留于本文件
 * 模块顶层：settings-panel 域动态 import 本路径（tests/settings-panel.test.ts /
 * copy-lint 同锚），文案与键零变化。统计纯函数收编 render.ts，此处 re-export 兼容旧引用。
 */
import type { App, TFile } from 'obsidian';
import { notice } from '../core/notice';
import { t } from '../i18n';
import { bindMaskDismiss } from '../core/mask-dismiss';
import { topifyZ } from '../core/z-order';
import { mountIcons, uiResizable } from '../core/ui';
import { openFlowDialog } from '../core/flow-dialog';
import { openDepsGuide, probeOllamaService } from '../core/deps-guide';
import { escManager } from '../core/esc-manager';
import { formatRelativeTime } from '../core/utils';
import { openReaderJump } from '../core/reader-link';
import { isMobileEnv } from '../core/mobile';
import { tryGetSettings, getSettings, saveSettings, panelSizePersist } from '../core/settings-provider';
import { openSettingsModal } from '../core/settings-modal';
import { numStrBinding } from '../core/settings-common';
import type { SettingsSchema } from '../core/settings-schema';
import { buildConfig, IS_MOBILE } from './config';
import type { VectorStore } from './vector-store';
import { parsePathList, formatPathList } from './whitelist';
import { sharedBookList, sharedBookStats, type ReaderBookItem, type ReaderBookStats } from './reader-books';
import { loadStore } from './store-file';
import { openWeeklyDigest, renderPanelWeeklyCard } from './weekly-ui';
import { openSecondBrainTutorial } from './tutorial';
import {
  panelShellHtml,
  panelCardsHtml,
  panelTrendHtml,
  panelDistHtml,
  panelRecentHtml,
  panelSummaryHtml,
  panelLogHtml,
  sbSourceColor,
  computeStats,
  buildSourceTree,
  mergeRecent,
  sbBookColor,
  bookDistNodes,
  fmtCompact,
} from './render';
import {
  motionPanelIn,
  motionPanelOut,
  motionStatsIn,
  motionDistIn,
  motionGuideIn,
  motionProgressIn,
  motionPhaseToContent,
  motionSummaryIn,
  motionTeardown,
} from './motion';

export { computeStats, buildSourceTree, fmtCompact } from './render';
export type { SecondBrainStats, SourceDistItem, RecentNote, SourceTreeNode } from './render';

/** 主面板桌面缩放边界（ADR-0084）：拖拽下限 / 硬上限，视口 92% 由 uiResizable 逐帧钳 */
const PANEL = { MIN_W: 640, MIN_H: 440, MAX_W: 1280, MAX_H: 880 };

/** 「Ollama/模型不可用」时自动弹一次依赖引导的会话级标记（每次启动只打扰一次） */
let depsGuideOffered = false;

// ==================== 主面板弹窗 ====================

export interface PanelOptions {
  onOpenReference: () => void;
  onOpenChat: () => void;
}

/**
 * 「重新索引」确认框（flow 弹窗**单源**，2026-09-11）：2026-09-12 起两处共用同一段文案与动作 ——
 * ① 本面板底部「全量重建」钮 ② 首页入口菜单（bz-secondbrain-rebuild-index，用户要求右键也要先确认）。
 * （原第三处「设置页重新索引行」随设置 schema 的「面板」组一并删除。）
 * 改文案/按钮只改这里，别再各处内联一份。
 */
export function confirmFullRebuild(): Promise<boolean> {
  return openFlowDialog({
    title: t('重新索引'),
    message: t('将清空现有向量索引，按当前索引范围（三个盒子与额外检索目录）全部重嵌入（约等于首次初始化全量跑一遍）。期间参考侧边栏与对话的向量检索会降级为文本匹配。确定继续吗？'),
    // 皮肤类（issue 291）：确认框挂 body，脱离主面板根，须显式带 .bz-sb-flow-dialog
    // 才拿到 --sb-* token（否则掉回 core 裸样式）；单源生效于三处入口
    className: 'bz-sb-flow-dialog',
    actions: [
      { label: t('取消'), value: 'cancel' },
      // 刻意不标 danger（issue 291 评审）：清空的是**可重建的派生数据**（向量索引按索引范围重嵌入即恢复），
      // 用户笔记与配置一字不动 —— 非不可逆数据破坏，故保留普通高亮主动作。
      { label: t('开始重建'), value: 'ok', cta: true },
    ],
  }).then((v) => v === 'ok');
}

/** 来源分布里书籍子行的上限（书多时只列最近更新的 N 本，其余折成「等 N 本」） */
const BOOK_DIST_LIMIT = 8;

export class SecondBrainPanel {
  app: App;
  store: VectorStore;
  private opts: PanelOptions;
  private mask: HTMLElement | null = null;
  private popup: HTMLElement | null = null;
  /** ESC 层级句柄（ticket 141 迁移：原私挂 document keydown 废弃） */
  private escHandle: ReturnType<typeof escManager.register> | null = null;
  private refreshing = false;
  /** 初始向量化视图进行中标记（ticket 114：runInitialIndexView 持有；进行中重复点击接回进度视图而非静默失效） */
  private initializing = false;
  /** 来源分布树已展开的目录（ticket 108，会话内记忆） */
  private expandedDirs = new Set<string>();
  /** 设置页「重新索引」意图标记（ticket 108：确认后打开面板即自动全量重建） */
  private rebuildRequested = false;
  /** 动效层：是否曾开过（重开走快档唤醒） */
  private motionOpened = false;
  /** 动效层：开/关代次——退场期间被重开时，迟到的退场收口不得把新显示位收回 none（首页同款教训） */
  private motionSeq = 0;
  /** 桌面拖动缩放句柄（ADR-0084/0094）：open 挂、close 摘，与面板显隐成对 */
  private panelResizeDetach: { flush: () => void; detach: () => void } | null = null;
  /**
   * 阅读器书籍统计（2026-11-08）：异步取，来源分布与最近向量化共用。
   * null = 还没取到 / 共享没开 / 没装阅读器——三种情况界面都不显示书，
   * 但保留上一轮的值，重开面板时不会先短一截再跳回来。
   */
  private booksInfo: { stats: ReaderBookStats | null; list: ReaderBookItem[] | null } | null = null;

  constructor(app: App, store: VectorStore, opts: PanelOptions) {
    this.app = app;
    this.store = store;
    this.opts = opts;
  }

  /** 设置页「重新索引」调用（index.ts 入口转发）：标记意图后打开面板自动跑 */
  requestRebuild(): void {
    this.rebuildRequested = true;
  }

  async open(): Promise<void> {
    this.createUI();
    // 桌面拖动缩放（ADR-0084）：常驻 DOM 面板，open 幂等挂（重入不重复挂）、close 摘；
    // persist 记忆键 secondbrainPanelWidth/Height（ADR-0094，core 工厂读写）
    if (!isMobileEnv() && !this.panelResizeDetach && this.popup) {
      this.panelResizeDetach = uiResizable(this.popup, {
        minW: PANEL.MIN_W, minH: PANEL.MIN_H,
        maxW: PANEL.MAX_W, maxH: PANEL.MAX_H,
        persist: panelSizePersist('secondbrainPanelWidth', 'secondbrainPanelHeight', PANEL.MIN_W, PANEL.MIN_H),
      });
    }
    // [l2-sb] ESC 层级与 open/close 成对：open 注册、close 注销（幂等），反复开关不累积
    this.attachEscapeListener();
    topifyZ(this.mask!, this.popup!); // ADR-0067：显示即发号，谁后显示谁在上
    this.mask!.style.display = 'block';
    this.popup!.style.display = 'flex';
    this.motionSeq++; // 新代次：在途退场收口作废
    // 动效层：面板壳唤醒（boot 消费标志置位；统计编排由 renderStats 末的 motionStatsIn 接力）
    motionPanelIn(this.popup!, this.motionOpened);
    this.motionOpened = true;
    // 评审便利：#replay 重播编排（motion.ts hashchange 钩子消费；插件内无害）
    (window as unknown as Record<string, unknown>).__bzSbReplay = () => {
      motionPanelIn(this.popup, true);
      motionStatsIn(this.popup, true);
    };
    // 先等初始 load 完成再定形态（防启动竞态把已有索引误判为空库）
    await this.render();
  }

  close(): void {
    this.removeEscapeListener(); // [l2-sb] 面板关闭即注销 ESC 层级（与 open 成对）
    // 桌面缩放随面板隐藏摘除（与 open 成对；detach 内含 flush，防抖尾值不丢）
    this.panelResizeDetach?.detach();
    this.panelResizeDetach = null;
    // 动效层：先演退场再收 display（常驻节点退场钉死由 motionPanelOut 收口时 cancel——
    // 无 WAAPI 宿主同步收口，display:none 绝不晚到）；退场期间被重开由 motionSeq 守卫
    const seq = this.motionSeq;
    motionPanelOut(this.popup, () => {
      if (seq !== this.motionSeq) return; // 退场途中已重开：不抢显示位
      if (this.mask) this.mask.style.display = 'none';
      if (this.popup) this.popup.style.display = 'none';
    });
  }

  /** [l2-sb] ESC 关闭走 escManager 层级（ticket 141 迁移）：open 注册、close 注销成对（幂等）——
   *  ⚙️ 设置弹窗叠开时其 'bz-settings-modal' 层后注册在上，ESC 先关设置、再 ESC 才关面板 */
  private attachEscapeListener(): void {
    if (this.escHandle) return;
    this.escHandle = escManager.register('bz-sb-panel', {
      isVisible: () => !!this.popup && this.popup.isConnected && this.popup.style.display === 'flex',
      close: () => this.close(),
    });
  }

  private removeEscapeListener(): void {
    this.escHandle?.unregister();
    this.escHandle = null;
  }

  destroy(): void {
    this.removeEscapeListener();
    this.panelResizeDetach?.detach(); // 缩放监听随宿主销毁一并清（面板未 close 直接销毁的兜底）
    this.panelResizeDetach = null;
    motionTeardown(); // 动效层：循环/延时总清场（防永动孤儿）
    this.mask?.remove();
    this.popup?.remove();
    this.mask = null;
    this.popup = null;
  }

  /** 打开形态分派：重建意图 → 全量重建进度；空库+初始索引进行中 → 恢复进度（fire-and-forget，不阻塞 panel.open）；空库 → 引导态；
   *  就绪 + 待处理 → 增量进度；就绪无变更 → 统计（ticket 114 补「空库但 refresh 在途」分支） */
  private async render(): Promise<void> {
    if (this.store.initialLoad) {
      try {
        await this.store.initialLoad;
      } catch {
        /* load 失败按空库处理，走引导态 */
      }
    }
    const rebuild = this.rebuildRequested;
    this.rebuildRequested = false;
    if (rebuild && this.store.isIndexReady()) {
      await this.runRebuild();
      return;
    }
    // 换 Embedding 模型（issue 422/ADR-0182）：旧向量按旧维度存，不可混用 → 打开面板即自动全量重建
    // （无需用户再点按钮），并提示原因；重建期间进度视图与「全量重建」同一形态
    if (this.store.needsModelRebuild()) {
      await this.runModelRebuild();
      return;
    }
    if (!this.store.isIndexReady()) {
      if (this.store.isRefreshing()) {
        // 初始向量化仍在后台跑（关页重开场景）：先展示进度视图，不 await——
        // 背景 runInitialIndexView 完成后自行切内容态或重试按钮，panel.open() 不阻塞。
        this.enterProgressView(t('正在初始化向量数据库'));
        void this.runInitialIndexView();
        return;
      }
      this.showInitGuidance();
      return;
    }
    if (this.store.hasPendingChanges()) {
      // ticket 108：有待处理增量 → 全屏进度视图接管，完成后自动进统计
      await this.runIncremental();
      return;
    }
    this.showContent();
  }

  private showContent(skipRefresh = false): void {
    motionPhaseToContent(); // 动效层：引导/进度相位切回内容，收突触呼吸循环
    const onboard = document.getElementById('bz-sb-onboard');
    const content = document.getElementById('bz-sb-content');
    if (onboard) onboard.style.display = 'none';
    if (content) content.style.display = 'flex';
    for (const b of this.popup?.querySelectorAll('.bz-sb-panel-func') ?? []) b.classList.remove('bz-sb-btn-hidden');
    this.syncMobileClose(false);
    if (!skipRefresh && !this.refreshing) void this.autoRefreshThenRender();
  }

  /** 引导 / 进度态把头行功能钮整组收起（含常规 ✕）；移动端真全屏既点不到遮罩也按不了 ESC，
   *  这时把专属关闭钮放出来，切回内容态再收起，避免头行同时出现两枚关闭钮。 */
  private syncMobileClose(show: boolean): void {
    const btn = this.popup?.querySelector('#bz-sb-mb-close');
    if (btn) btn.classList.toggle('bz-sb-btn-hidden', !show);
  }

  /** 空库首次引导：说明 + 开始按钮（进度视图的 init 形态） */
  private showInitGuidance(): void {
    const onboard = document.getElementById('bz-sb-onboard');
    const content = document.getElementById('bz-sb-content');
    const title = document.getElementById('bz-sb-progress-title');
    const desc = document.getElementById('bz-sb-onboard-desc');
    const btn = document.getElementById('bz-sb-init-btn') as HTMLButtonElement | null;
    const box = document.getElementById('bz-sb-init-progress');
    if (title) title.textContent = t('初始化向量数据库');
    if (desc) desc.style.display = 'block';
    if (btn) {
      btn.style.display = 'block';
      btn.disabled = false;
      btn.textContent = t('开始向量化');
    }
    if (box) box.style.display = 'none';
    if (onboard) onboard.style.display = 'flex';
    if (content) content.style.display = 'none';
    for (const b of this.popup?.querySelectorAll('.bz-sb-panel-func') ?? []) b.classList.add('bz-sb-btn-hidden');
    this.syncMobileClose(true);
    motionGuideIn(onboard); // 动效层：星核呼吸 + 文案接力浮现
  }

  /** 进入纯进度形态（自动运行，无按钮；title 由调用方给定） */
  private enterProgressView(titleText: string, resetStatus = true): void {
    const onboard = document.getElementById('bz-sb-onboard');
    const content = document.getElementById('bz-sb-content');
    const title = document.getElementById('bz-sb-progress-title');
    const desc = document.getElementById('bz-sb-onboard-desc');
    const btn = document.getElementById('bz-sb-init-btn') as HTMLButtonElement | null;
    const box = document.getElementById('bz-sb-init-progress');
    const fill = document.getElementById('bz-sb-init-fill');
    const status = document.getElementById('bz-sb-init-status');
    if (title) title.textContent = titleText;
    if (desc) desc.style.display = 'none';
    if (btn) btn.style.display = 'none';
    if (box) box.style.display = 'flex';
    if (fill) fill.style.width = '0%';
    if (resetStatus && status) status.textContent = t('准备中…');
    if (onboard) onboard.style.display = 'flex';
    if (content) content.style.display = 'none';
    for (const b of this.popup?.querySelectorAll('.bz-sb-panel-func') ?? []) b.classList.add('bz-sb-btn-hidden');
    this.syncMobileClose(true);
    motionProgressIn(onboard); // 动效层：脑核突触呼吸 + 进度槽微光
  }

  /** 进度回调解析：把 store.updateProgress 文案换算成进度条（面板销毁后不再写 DOM） */
  private progressObserver(): (msg: string) => void {
    const status = document.getElementById('bz-sb-init-status');
    const fill = document.getElementById('bz-sb-init-fill');
    return (msg: string) => {
      if (!status?.isConnected) return;
      const m = msg.match(/(\d+)\/(\d+)\s*chunks/);
      if (m && Number(m[2]) > 0) {
        fill!.style.width = Math.min(100, Math.round((Number(m[1]) / Number(m[2])) * 100)) + '%';
      }
      status.textContent = msg;
    };
  }

  /** 自动增量索引（ticket 108）：有待处理块 → 进度视图 → 完成后统计；
   *  ticket 3 假成功修复：有失败段 → toast 明示失败数（进度视图随即被内容态替代，仅靠状态行不可见） */
  private async runIncremental(): Promise<void> {
    this.enterProgressView(t('正在同步索引'));
    let lastMsg = '';
    try {
      await this.store.refresh((msg) => {
        lastMsg = msg;
        this.progressObserver()(msg);
      });
    } catch (e) {
      console.warn('[secondbrain] 面板增量索引失败', e);
    }
    if (!this.store.isIndexReady()) {
      // 极端：增量后索引反而不可用（如全部被清空）→ 回引导态兜底
      this.showInitGuidance();
      return;
    }
    this.showContent(true);
    await this.renderStats();
    // 增量索引失败段数提示（与 vector-store 完成态文案同口径；成功不发——完成态已展示）
    const fail = lastMsg.match(/^⚠️\s*(\d+)\s/);
    if (fail) {
      notice(t('第二大脑：{n} 段向量化失败，请检查 Ollama 服务', { n: fail[1] }), 'warning');
    }
  }

  /** 全量重建（ticket 108「重新索引」）：清空 → 整库重嵌 → 统计；失败给原因可重试 */
  private async runRebuild(): Promise<void> {
    this.enterProgressView(t('正在重建向量数据库'));
    const status = document.getElementById('bz-sb-init-status');
    this.initializing = true;
    try {
      await this.store.rebuildAll(this.progressObserver());
      if (this.store.isIndexReady()) {
        this.showContent(true);
        await this.renderStats();
      } else {
        const box = document.getElementById('bz-sb-init-progress');
        if (box) box.style.display = 'flex';
        if (status) {
          status.textContent = t('重建未完成：正在检测本机 Ollama…');
          // 与初始化失败同一套诊断（服务没起 / 没模型 / 都在却跑不通）——重建失败的根因
          // 九成也是这两样，给一样的出路口径，别让两处文案各说一套。
          void this.diagnoseIndexFailure(status, '重建');
        }
        this.revealInitBtn(t('重试重建'));
      }
    } catch (e: any) {
      console.warn('[secondbrain] 全量重建失败', e);
      if (status?.isConnected) {
        status.textContent = t('重建失败：') + (e?.message || e);
        this.revealInitBtn(t('重试重建'));
      }
    } finally {
      this.initializing = false;
    }
  }

  /** 换 Embedding 模型后的自动全量重建（issue 422/ADR-0182）：库内记录模型与当前配置不一致
   *  （含重启后 load 期已清库的两态）时由 render 分派到此——先提示原因再走重建全流程。 */
  private async runModelRebuild(): Promise<void> {
    notice(t('Embedding 模型已更换，正在重建向量索引'), 'info');
    await this.runRebuild();
  }

  /** 组装弹窗 DOM（markup 全部出自 render.ts；本方法只绑定事件） */
  private createUI(): void {
    if (this.mask && document.body.contains(this.mask)) return;

    const mask = document.createElement('div');
    mask.className = 'bz-sb-panel-mask';
    // 点遮罩关闭：手势配对判据（core/mask-dismiss）
    bindMaskDismiss(mask, () => this.close());

    const popup = document.createElement('div');
    popup.className = 'bz-sb-panel bz-panel-mtop bz-main-panel'; // 移动端全屏 + 44px 顶部避让（issue 272；桌面不生效）
    popup.innerHTML = panelShellHtml();
    // 骨架图标一次挂齐（2026-11-15）：引导 / 进度态在 render() 里提前 return，走不到
    // renderStats / renderDist 那两处物化，头行 glyph、引导页大图标与两枚关闭钮的 ×
    // 会停在空占位上（桌面 / 移动共用本方法，两端同症状）。内容态的动态重渲仍各自物化。
    mountIcons(popup);

    // 头行：AI 对话 / 灵感参考 / 关闭（图标钮；⚙️ 已摘——设置走设置面板；引导期 func 钮整体收起，ticket 107）
    // 「关闭」复位优先（clipbook 同款语义）：来源分布树有展开目录先全部收起并重绘，无展开才关面板
    popup.querySelector('#bz-sb-panel-close')?.addEventListener('click', () => {
      if (this.expandedDirs.size) {
        this.expandedDirs.clear();
        this.renderDist();
        motionDistIn(popup.querySelector<HTMLElement>('#bz-sb-dist')); // 动效层：复位重绘微编排
      } else {
        this.close();
      }
    });
    // 移动端引导/进度态专属关闭钮：直接关面板（不复用常规 ✕ 的「复位优先」语义——
    // 引导期没有来源树可复位，第一击就应该关掉）
    popup.querySelector('#bz-sb-mb-close')?.addEventListener('click', () => this.close());
    popup.querySelector('#bz-sb-open-chat')?.addEventListener('click', () => {
      this.close();
      this.opts.onOpenChat();
    });
    popup.querySelector('#bz-sb-open-ref')?.addEventListener('click', () => {
      this.close();
      this.opts.onOpenReference();
    });
    // 本周知识动态（issue 360 真机回归）：只读挂入口——点开详情弹层叠在面板上，
    // 主面板不关不动（区别于对话/参考的跳转语义）
    popup.querySelector('#bz-sb-weekly-open')?.addEventListener('click', () => openWeeklyDigest(this.app));

    // 底部操作：手动增量 / 全量重建（flow 确认，同设置页「重新索引」语义）
    popup.querySelector('#bz-sb-incr')?.addEventListener('click', () => {
      if (this.refreshing || this.initializing) return;
      void this.runIncremental();
    });
    popup.querySelector('#bz-sb-rebuild')?.addEventListener('click', () => {
      void confirmFullRebuild().then((ok) => {
        if (ok) void this.runRebuild();
      });
    });

    // 引导态按钮
    const initBtn = popup.querySelector('#bz-sb-init-btn') as HTMLButtonElement | null;
    if (initBtn) initBtn.onclick = () => void this.startInitialIndex();
    // 空库引导页的视频教程入口（常驻；与首次打开的教程弹窗同一份弹窗）
    popup.querySelector('#bz-sb-tut')?.addEventListener('click', () => openSecondBrainTutorial());

    // 来源树：书行点开阅读器；目录行展开/收起（父容器一次性委托，重渲 innerHTML 不丢监听）
    popup.querySelector('#bz-sb-dist')?.addEventListener('click', (e) => {
      const bookRow = (e.target as HTMLElement).closest('.bz-sb-dist-row[data-book]') as HTMLElement | null;
      const bookId = bookRow?.dataset.book;
      if (bookId) {
        // 协议单源（core/reader-link）：移动端兜底与失败提示都在那一层，别在这里裸 window.open
        openReaderJump(this.app, bookId);
        return;
      }
      const row = (e.target as HTMLElement).closest('.bz-sb-dist-row--dir') as HTMLElement | null;
      if (!row) return;
      const path = row.dataset.path;
      if (!path) return;
      if (this.expandedDirs.has(path)) this.expandedDirs.delete(path);
      else this.expandedDirs.add(path);
      this.renderDist();
      motionDistIn(popup.querySelector<HTMLElement>('#bz-sb-dist')); // 动效层：枝突伸展微编排
    });

    // 最近向量化：笔记点开文件、书点开阅读器（2026-11-08 补上这条委托；原先注释说能点、实际没绑）
    popup.querySelector('#bz-sb-recent')?.addEventListener('click', (e) => {
      const row = (e.target as HTMLElement).closest('.bz-sb-recent-row') as HTMLElement | null;
      if (!row) return;
      const bookId = row.dataset.book;
      if (bookId) {
        openReaderJump(this.app, bookId);
        return;
      }
      const path = row.dataset.path;
      if (!path) return;
      const f = this.app.vault.getAbstractFileByPath(path);
      if (f) void this.app.workspace.getLeaf(false).openFile(f as TFile);
      else notice(t('文件不存在或已被移动'), 'warning');
    });

    document.body.appendChild(mask);
    document.body.appendChild(popup);
    // ESC 层级在 open()/close() 成对注册注销（[l2-sb]/ticket 141：escManager 统一管理，不私挂 document keydown）

    this.mask = mask;
    this.popup = popup;
  }

  /** 内容态打开时自动增量刷新，完成后重渲统计（修复：原先渲染不等 refresh，展示的总是上一轮旧数据） */
  private async autoRefreshThenRender(): Promise<void> {
    if (this.refreshing) return;
    this.refreshing = true;
    try {
      await this.store.refresh((msg) => {
        if (msg.startsWith('✅') || msg.startsWith('⚠️')) console.log(`[secondbrain] ${msg}`);
      });
    } catch (e) {
      console.warn('[secondbrain] 面板自动刷新失败', e);
    } finally {
      this.refreshing = false;
    }
    await this.renderStats();
  }

  /**
   * 初始向量化运行器（ticket 114 自按钮处理器抽出共用）：进入进度视图并接住 refresh 实时进度，
   * 完成切内容态渲染统计；失败给出原因并可重试。
   * 按钮点击与「关页重开恢复」（render 分派）两条路都走这里——store.refresh 并发去重保证
   * 重复调用只是把进度回调重新接到同一个进行中的 promise 上，不会二次跑库。
   * 注意：refresh 全部嵌入失败时不抛错也不登记任何条目（QA 同语义），故以 isIndexReady 判定成败。
   */
  private async runInitialIndexView(): Promise<void> {
    const status = document.getElementById('bz-sb-init-status');
    if (!status || !status.isConnected) return;
    this.enterProgressView(t('正在初始化向量数据库'));
    this.initializing = true;
    let sawCountedDone = false; // ✅ 向量化完成：N 篇…（ticket 3 起仅全部成功才发）
    let sawWarning = false; // ⚠️ 索引范围内没有文件
    let sawFail = false; // [3] 「N 段向量化失败」提示（Ollama 服务异常或部分失败）
    try {
      await this.store.refresh((msg) => {
        if (!status.isConnected) return; // 面板已销毁：不再写 DOM
        if (msg.startsWith('⚠️')) sawWarning = true;
        if (/^⚠️\s*\d/.test(msg)) sawFail = true;
        if (msg.startsWith('✅')) sawCountedDone = true;
        this.progressObserver()(msg);
      });
      if (!status.isConnected) return;
      if (this.store.isIndexReady()) {
        this.showContent(true); // 刚完成全量索引，跳过重复自动刷新
        await this.renderStats(); // 但统计必须立即渲染（skipRefresh 不带渲染）
      } else if (sawFail || sawCountedDone) {
        // [3]：失败段提示（缺 ✅ 完整完成）或全跑完仍未登记 → 判为 Ollama/数据不可用，先于「范围为空」提示
        status.textContent = t('没有成功向量化任何内容：正在检测本机 Ollama…');
        this.revealInitBtn(t('重试初始化'));
        // 一句话「请确认 Ollama 可用」等于没说：它没告诉用户是**服务没起**、**模型没拉**，
        // 还是**两者都在但这一段没跑通**——三种情况下一步完全不同。这里探一次服务，
        // 把结论写成能照做的动作；详细清单跟着「怎么装」弹窗一起给（每次会话一次）。
        void this.diagnoseIndexFailure(status, '初始化');
      } else if (sawWarning) {
        status.textContent = t('三个盒子与额外检索目录内都没有可索引的笔记：请检查 ⚙️ 设置中的「目录与分类」');
        this.revealInitBtn(t('重试初始化'));
      } else {
        // 有点文件、却没有一段可嵌文字（空文件 / 只有 frontmatter / 没有文字的空白板）：
        // 不是服务或配置问题，按用户口径停在引导态，文案说准是「没有正文」而非「未发现内容」
        status.textContent = t('没有可索引的正文：索引范围内的笔记都是空文件、只有 frontmatter，或是没有文字的空白板');
        this.revealInitBtn(t('重试初始化'));
      }
    } catch (e: any) {
      console.warn('[secondbrain] 初始向量化失败', e);
      if (status.isConnected) {
        status.textContent = t('初始化失败：') + (e?.message || e);
        this.revealInitBtn(t('重试初始化'));
      }
    } finally {
      this.initializing = false;
    }
  }

  /**
   * 引导按钮（ticket 107/108；ticket 114 修「点了没反应」）：首次全量向量化。
   * 已在进行中（关页重开后的引导态残留 / 双击）时不再静默吞掉——只要后台确有 refresh 在跑，
   * 就切回进度视图接回实时进度；否则维持原守卫语义不动。
   */
  private startInitialIndex(): void {
    if (!document.getElementById('bz-sb-init-progress')) return;
    if (this.initializing || this.refreshing) {
      if (this.store.isRefreshing()) void this.runInitialIndexView();
      return;
    }
    void this.runInitialIndexView();
  }

  /**
   * 把「没有成功向量化任何内容」拆成三种能照做的结论（探测是异步的，文案随后补上）。
   *
   * 三种情况的下一步完全不同：
   *   - 服务没起 → 去把 Ollama 打开（这是唯一「重启一下就好」的情况，值得单独说）
   *   - 服务在、没模型 → 跑 `ollama pull bge-m3`
   *   - 都在还失败 → 换更准的模型，或去环境自检看详细
   *
   * 前两种再自动弹一次「怎么装」：这两种靠点重试永远解决不了，重试是空转。
   */
  private async diagnoseIndexFailure(status: HTMLElement, what: '初始化' | '重建'): Promise<void> {
    const svc = await probeOllamaService();
    if (!status.isConnected) return;
    const tail = IS_MOBILE ? t('（移动端需在 AI 面板配置「移动端远程地址」）') : '';
    const head = what === '初始化' ? t('没有成功向量化任何内容') : t('重建未完成');
    if (!svc.up) {
      status.textContent =
        t('{head}：Ollama 没在运行。', { head }) +
        t('Windows 从开始菜单打开它（或命令行跑 ollama serve），macOS 打开 Ollama.app，任务栏出现羊驼图标后重试') +
        tail;
      this.offerDepsGuide(); // 服务都没起，重试多少次都一样——直接给「怎么装、怎么拉起来」
    } else if (!svc.models.length) {
      status.textContent =
        t('{head}：Ollama 在跑，但本机一个模型都还没拉。跑 ollama pull bge-m3（约 1.2 GB）后重试', { head }) + tail;
      this.offerDepsGuide(); // 同上：缺的是模型，不是重试能补的
    } else {
      // 两样都在还失败 = 这一段自己的问题（模型不兼容 / 文本太长 / 服务异常），
      // 不弹「怎么装」——那张表在这里帮不上忙，弹了只是打扰。
      status.textContent =
        t('{head}：Ollama 与模型都在，这一段却没跑通。可换 qwen3-embedding:8b 试试，', { head }) +
        t('或到「设置 → 关于 → 环境自检」看详细') + tail;
    }
  }

  /**
   * 依赖没装好时，把「怎么装」直接摆出来（每次会话一次）。
   *
   * 为什么不是只加一个按钮：这一屏上的「重试初始化」在 Ollama 没装 / 没启动 / 模型没拉时
   * 是纯空转——点几次都一样。用户真正需要的是「装什么、多大、怎么把 Ollama 拉起来」，
   * 那正是 core/deps-guide 那张表。自动弹只做一次；另一个入口是首次引导完成屏的
   * 「安装外部工具」（设置页里那一行 2026-11-01 已撤掉，这一屏的自动弹就是设置侧的唯一入口）。
   */
  private offerDepsGuide(): void {
    if (depsGuideOffered) return;
    depsGuideOffered = true;
    openDepsGuide(this.app);
  }

  /** 失败路径恢复「开始按钮」可见并复位文案（进度形态时按钮被隐藏） */
  private revealInitBtn(label: string): void {
    const btn = document.getElementById('bz-sb-init-btn') as HTMLButtonElement | null;
    if (!btn) return;
    btn.style.display = 'block';
    btn.disabled = false;
    btn.textContent = label;
    btn.onclick = () => void this.startInitialIndex();
  }

  /** 内容态统计渲染：markup 出 render.ts，本方法只算数与注入 */
  private async renderStats(): Promise<void> {
    const popup = this.popup;
    if (!popup || !popup.isConnected) return;
    const CONFIG = buildConfig();
    let metaBytes = 0;
    let vecBytes = 0;
    try {
      metaBytes = (await this.app.vault.adapter.stat(CONFIG.STORE_PATH))?.size ?? 0;
    } catch {}
    try {
      vecBytes = (await this.app.vault.adapter.stat(CONFIG.VEC_PATH))?.size ?? 0;
    } catch {}
    const stats = { ...computeStats(this.store.meta), metaBytes, vecBytes };

    // 索引健康：向量行数 vs 块总数（dim>0 才有行数概念）
    const vecRows = stats.dim && vecBytes > 0 ? this.store.vectors.length / stats.dim : 0;
    const healthy = vecRows === 0 || vecRows === stats.chunkCount;
    const fmtBytes = (n: number) => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.round(n / 1024)} KB`);

    // 头行：计数 + 健康 pill
    const cnt = popup.querySelector('#bz-sb-cnt');
    if (cnt) cnt.textContent = t('{n} 篇 · {c} 段已入脑', { n: fmtCompact(stats.noteCount), c: fmtCompact(stats.chunkCount) });
    /* 书籍统计一次取齐：头行 / 来源分布 / 最近向量化三处共用——那是读阅读器索引的异步 IO，
       同一轮渲染里问三遍没有意义。共享关着或没装时两个值都是 null，面板完全不提书。 */
    const booksPromise = Promise.all([sharedBookStats(this.app), sharedBookList(this.app)]).then(
      ([bookStats, bookList]) => ({ stats: bookStats, list: bookList })
    );
    if (cnt) {
      const base = cnt.textContent ?? '';
      void booksPromise.then(({ stats: bs }) => {
        if (!bs || !cnt.isConnected) return;
        cnt.textContent = t('{base} · {b} 本书', { base, b: fmtCompact(bs.books) });
      });
    }
    const pill = popup.querySelector('#bz-sb-pill-txt');
    if (pill) pill.textContent = healthy ? t('索引健康') : t('索引偏差 {n} 行', { n: Math.abs(vecRows - stats.chunkCount) });
    popup.querySelector('.bz-sb-pill-dot')?.classList.toggle('bz-sb-pill-dot--warn', !healthy);

    // 统计带六卡（原型口径 + 真身存储卡；hover 精确值）
    const cards = popup.querySelector('#bz-sb-cards');
    if (cards) {
      cards.innerHTML = panelCardsHtml([
        { v: fmtCompact(stats.noteCount), k: t('笔记'), tip: t('共 {n} 篇笔记', { n: stats.noteCount.toLocaleString() }), acc: true },
        { v: fmtCompact(stats.chunkCount), k: t('段落'), tip: t('共 {n} 个向量块', { n: stats.chunkCount.toLocaleString() }), acc: true },
        { v: fmtCompact(stats.totalChars), k: t('字符'), tip: t('共 {n} 字', { n: stats.totalChars.toLocaleString() }) },
        { v: stats.dim > 0 ? t('{n} 维', { n: stats.dim }) : '—', k: t('向量维度'), tip: t('嵌入模型 {m} · 维度变更需重建索引', { m: CONFIG.EMBEDDING_MODEL }) },
        { v: t('{n} 字', { n: stats.avgChunkLen }), k: t('平均段长'), tip: t('平均每篇 {n} 段', { n: stats.avgChunksPerNote }) },
        { v: vecBytes ? fmtBytes(metaBytes + vecBytes) : '—', k: t('存储占用'), tip: t('meta {m} + 向量 {v}', { m: fmtBytes(metaBytes), v: fmtBytes(vecBytes) }) },
      ]);
    }

    // 近 12 周趋势
    const trend = popup.querySelector('#bz-sb-trend');
    if (trend) {
      trend.innerHTML = panelTrendHtml(stats.trend12w);
      const sum = popup.querySelector('#bz-sb-trend-sum');
      if (sum) sum.textContent = t('{n} 篇', { n: stats.trend12w.reduce((a, b) => a + b, 0) });
    }

    // 来源分布树（展开集会话内记忆）——书的数据到了会再重渲一次，带上书籍节点
    this.renderDist();

    // 最近向量化（笔记与书按时间混排；点击打开——真身行为保留）
    this.renderRecent();

    /* 书的数据是异步的（阅读器读画像文件，最长 3 秒）：先按笔记渲染，到了再补进两块。
       this.booksInfo 留上一轮的值，重开面板/重渲时不会先短一截再跳回来。 */
    void booksPromise.then((info) => {
      if (!popup.isConnected) return;
      this.booksInfo = info;
      this.renderDist();
      this.renderRecent();
    });

    // 底部状态行：上次索引 · 索引一致性 · 存储明细（书籍另起卡片，这里不再重复）
    const log = popup.querySelector('#bz-sb-log');
    if (log) {
      log.innerHTML = panelLogHtml([
        { text: t('上次索引 {when}', { when: stats.lastIndexedAt ? formatRelativeTime(stats.lastIndexedAt) : '—' }) },
        { text: healthy ? t('索引一致') : t('向量 {a} 行 / 块 {b} 个', { a: Math.round(vecRows), b: stats.chunkCount }), warn: !healthy },
        { text: vecBytes ? t('占用 {size}', { size: fmtBytes(metaBytes + vecBytes) }) : t('暂无向量文件') },
      ]);
    }

    mountIcons(popup);
    void this.loadSummaryAndLinks();
    motionStatsIn(popup); // 动效层：记忆星图编排（boot 首渲才演，刷新静默）
  }

  /** 来源树渲染（renderStats 与展开点击共用；展开集会话内记忆）。
   *  2026-11-08：书籍节点挂在树尾（每本书一行 / 老版阅读器只有一行汇总），来源数随之 +1。 */
  private renderDist(): void {
    const popup = this.popup;
    const dist = popup?.querySelector('#bz-sb-dist') as HTMLElement | null;
    if (!popup || !dist) return;
    const tree = buildSourceTree(this.store.meta);
    const order = new Map(computeStats(this.store.meta).bySource.map((s, i) => [s.name, i]));
    const colorOf = (name: string) => sbSourceColor(name, order);
    const info = this.booksInfo;
    const nodes = [
      ...tree,
      ...bookDistNodes(info?.list ?? [], info?.stats ?? null, BOOK_DIST_LIMIT, this.bookModelHint(info?.stats ?? null)),
    ];
    const rootMax = Math.max(1, ...nodes.map((n) => n.chunks));
    dist.innerHTML = panelDistHtml(nodes, this.expandedDirs, colorOf, rootMax);
    const distN = popup.querySelector('#bz-sb-dist-n');
    if (distN) distN.textContent = t('{n} 个来源', { n: nodes.length });
    mountIcons(dist);
  }

  /** 书的向量模型与当前嵌入模型不一致时，悬停给一句话（否则用户只会觉得书永远搜不到） */
  private bookModelHint(stats: ReaderBookStats | null): string | undefined {
    const models = (stats?.models ?? []).filter(Boolean);
    if (!models.length) return undefined;
    const current = buildConfig().EMBEDDING_MODEL;
    if (models.includes(current)) return undefined;
    return t('书的向量模型：{models}（当前嵌入模型 {current}）——不一致时书只能看统计，问答里可能搜不到', { models: models.join('、'), current });
  }

  /** 最近向量化：笔记与书按时间混排取最近 10 条（2026-11-08）；
   *  笔记点开文件、书点开阅读器（原来这条点击委托缺失，本次一并补上）。 */
  private renderRecent(): void {
    const popup = this.popup;
    const recentEl = popup?.querySelector('#bz-sb-recent') as HTMLElement | null;
    if (!popup || !recentEl) return;
    const stats = computeStats(this.store.meta);
    const order = new Map(stats.bySource.map((s, i) => [s.name, i]));
    const rows = mergeRecent(stats.recent, this.booksInfo?.list ?? [], 10, this.booksInfo?.stats ?? null).map((r) => ({
      ...r,
      when: formatRelativeTime(r.at),
      // 书按书号取色（与问答引用卡同一口径：一本书一个色），笔记按一级目录查来源位次
      color: r.bookId ? sbBookColor(r.bookId) : sbSourceColor(topLevelName(r.path ?? ''), order),
    }));
    recentEl.innerHTML = panelRecentHtml(rows);
    const recentN = popup.querySelector('#bz-sb-recent-n');
    if (recentN) recentN.textContent = t('最新 {n} 条', { n: rows.length });
  }

  /** AI 库摘要 + 自动建链数 + 每周动态入口卡（secondbrain.json panel/link/weekly 段，异步回填；
   *  摘要生成入口已移除，旧值仍可展示） */
  private async loadSummaryAndLinks(): Promise<void> {
    try {
      const store = await loadStore(this.app);
      const popup = this.popup;
      if (!popup || !popup.isConnected) return;
      const summary = store.panel?.summary || '';
      const aiCard = popup.querySelector('#bz-sb-ai-card') as HTMLElement | null;
      const aiTxt = popup.querySelector('#bz-sb-ai-txt');
      if (aiCard) aiCard.style.display = summary ? '' : 'none';
      if (aiTxt && summary) {
        aiTxt.innerHTML = panelSummaryHtml(summary, store.panel?.generatedAt ? formatRelativeTime(store.panel.generatedAt) : '');
        motionSummaryIn(aiCard); // 动效层：摘要卡异步回填浮现
      }
      const linkedTotal = Object.keys(store.link?.state || {}).length;
      const log = popup.querySelector('#bz-sb-log');
      if (log && linkedTotal) {
        log.insertAdjacentHTML(
          'beforeend',
          `<span class="bz-sb-log-sep">·</span>${panelLogHtml([{ text: t('自动建链 {n} 条', { n: linkedTotal }) }])}`
        );
      }
      // issue 360：近期动态入口卡（有非空摘要才显示；点击开详情弹层）
      renderPanelWeeklyCard(popup, this.app, store.weekly?.digest ?? null);
    } catch {
      /* 读库失败不阻断统计展示 */
    }
  }
}

/** 最近向量化行的来源名（顶层目录，色板键） */
function topLevelName(path: string): string {
  const i = path.indexOf('/');
  return i === -1 ? '（根目录）' : path.slice(0, i);
}

// ==================== ⚙️ 域设置弹窗（主面板 / 窄窗共用） ====================

/**
 * 第二大脑设置 schema（ticket 131；ADR-0064）：外观/服务/检索/对话 四组卡片。
 * - ticket 100 文案修正：含符号标题（（本地）/（ms）/（电脑）/…）改写自然句，键名/行为/通知文案零变化；
 * - 省略 desc 的行保持省略（lint 只查有 name/desc 的行，不为过 lint 加文案）；
 * - issue 422/ADR-0182：「Embedding 模型」行迁出（AI 面板 Embedding 组）；
 * - issue 423/ADR-0183：「Ollama 本地 URL」「移动端远程地址」两行迁 AI 面板「Embedding」组；
 * - issue 424/ADR-0184（用户拍板）：「本机局域网 IP」行与「局域网 IP 提示」行删除——IP 探测
 *   与远程地址写入改为**全自动**（桌面端启动自动跟随，见 local-ip.ensureRemoteOllamaUrl），
 *   本页不再展示 IP、也不放「填入远程 URL」按钮（原按钮与提示均失去存在理由）；「服务」组
 *   只留「额外检索目录」。同批删除「检索」组四行（段落最小长度 / 上下文限制 / 防抖延迟 /
 *   光标轮询）——前两者不再限制，防抖与轮询固化为常量（config.ts）。
 * 置于模块顶层供文案 lint 直接引用。 */

export function secondBrainSettingsSchema(): SettingsSchema {
  /** 逗号分隔串 ↔ 多选路径数组（存储格式冻结——英文逗号分隔字符串） */
  const pathsOf = (key: string) => ({
    get: () => parsePathList(String((tryGetSettings() as any)[key] ?? '')),
    set: (v: string[]) => {
      (getSettings() as any)[key] = formatPathList(v);
    },
    save: () => saveSettings(),
  });
  return {
    groups: [
      {
        // 外观组（issue 246 占位单卡）：布局/主题各一档，域 UI 消费待皮肤设计时接入
        icon: 'palette',
        name: t('外观'),
        rows: [
          { type: 'choiceCards', name: t('面板布局'), binding: { key: 'secondbrainSkin' }, options: [{ value: 'default', label: t('对话'), prevClass: 'bz-sp-prev-panel' }] },
          { type: 'choiceCards', name: t('面板主题'), binding: { key: 'secondbrainSkinTheme' }, layoutKey: 'secondbrainSkin', options: [{ value: 'graphite', label: t('石墨'), layout: 'default', prevClass: 'bz-sp-prev-graphite' }] },
        ],
      },
      {
        icon: 'folder-open',
        // 2026-09-12：组名「基础」→「服务」（内容全是 Ollama 连接与模型，原名字不达意）
        name: t('服务'),
        rows: [
          // 「Embedding 模型」行迁 AI 面板（issue 422/ADR-0182）；「Ollama 本地 URL」「移动端远程地址」
          // 两行同迁该组（issue 423/ADR-0183）；「本机局域网 IP」自查行与「局域网 IP 提示」行删除
          // （issue 424/ADR-0184：IP 探测与远程地址写入全自动，不再需要人工核对）。
          // 额外检索目录（ticket 128 统一选择器：chips + 选择按钮；存储格式冻结——英文逗号分隔字符串）
          // ADR-0141 §3：三个盒子恒含索引，本行语义降级为「三盒之外还要纳入检索的目录」
          {
            type: 'path',
            mode: 'multi',
            name: t('额外检索目录'),
            desc: t('额外纳入检索的笔记文件夹'),
            help:
              t('三个盒子（文献、卡片、主题）之外的额外检索范围，可填多个，用英文逗号分隔，按 vault 内相对路径解析。留空就是只额外检索三个盒子（bz-reader 的划线想法镜像目录始终在检索范围里，不用填）。') +
              t('加进来的目录在下一轮增量索引时进库，不需要重建整个索引；把目录摘掉也不会立刻清掉它已经建好的向量。'),
            binding: pathsOf('secondBrainAllowPaths'),
            pickerTitle: t('选择额外检索目录'),
            pickerDesc: t('目录前缀语义：勾选祖先目录即覆盖其下全部子目录'),
            buttonText: t('选择'),
            emptyText: t('暂未选择（三个盒子已自动纳入）'),
          },
          // 「启用」开关已删（2026-09-12 用户拍板：去掉启动开关，启动即无条件自动加载）
        ],
      },
      {
        icon: 'search',
        name: t('检索'),
        rows: [
          // 2026-09-23：检索组原为 text 行（每键自己 Number() + 钳制），改标准 number 行——
          // 键仍存字符串（消费侧 Number(x) || 默认，见 config.ts），故走 numStrBinding 适配器
          // （cinema/encrypt/password-vault 同款），min/max 由输入框兜住手滑值。
          // issue 424/ADR-0184：后四行（段落最小长度 / 上下文限制 / 防抖延迟毫秒 / 光标轮询毫秒）
          // 删除——前两者不再限制（分块全留），防抖 300ms 与轮询 500ms 固化为常量（config.ts）。
          {
            type: 'number', name: t('参考结果数 TopK'), desc: t('参考侧返回的近邻条数'),
            help:
              t('参考检索每次从向量库召回的近邻条数，1 到 50。它是重排之前的召回量：先按这个数把候选捞出来，再交给 rerank 重新排序，所以调大之后重排有更多可选，代价是每次检索的计算量更高。') +
              t('它只作用于参考面板，跟对话侧那一行各算各的，也不钳制对话的条数。'),
            binding: numStrBinding('secondBrainTopK', 20), min: 1, max: 50, step: 1,
          },
          {
            type: 'number', name: t('对话参考结果数'), desc: t('对话时注入上下文的参考条数'),
            help:
              t('和小橘对话时，往上下文里注入多少条检索结果，1 到 50。它与上面的参考结果数各自独立召回、互不钳制，也不共用候选池。') +
              t('调大模型能看到更多材料，每次提问消耗的 token 也更高；对话保留多少轮历史是另一个键，不受这里影响。'),
            binding: numStrBinding('secondBrainChatTopK', 20), min: 1, max: 50, step: 1,
          },
        ],
      },
      {
        icon: 'message-square',
        name: t('对话'),
        rows: [
          { type: 'number', name: t('最大历史记录'), desc: t('对话保留的历史轮数上限'), binding: numStrBinding('secondBrainMaxHistory', 10), min: 1, max: 200, step: 1 },
          // 「AI 通道」跳转按钮已删（2026-09-12 用户拍板）：设置面板不放跳转移交类按钮
        ],
      },
      // 「面板」组（重新索引按钮行）已删（2026-09-12 用户拍板）：重建入口仍在主面板底部
      // 「全量重建」与首页入口菜单（confirmFullRebuild 单源三处，此处不再重复暴露）
    ],
  };
}

/** 第二大脑域设置：外观/基础/自动双链/检索/对话 五组卡片（主面板 ⚙️ 入口）。
 *  2026-09-12 用户拍板三处删除：对话组「AI 通道」跳转行、整组「面板」（重新索引按钮行）、
 *  基础组「启用」开关（启动常驻，键 secondBrainEnabled 一并退役）。 */
export function openSecondBrainSettings(_app?: App): void {
  openSettingsModal({ title: t('第二大脑设置'), maxWidth: 520, schema: secondBrainSettingsSchema() });
}

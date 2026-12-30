/**
 * bz 插件入口：装配、命令注册（ADR-0004 裸注册）、设置页、懒加载（ADR-0003）。
 *
 * 命令 id 统一 `bz-` 前缀（ADR-0004 修订：2025 用户决策统一品牌前缀），不设置默认快捷键，
 * 卸载时 removeCommand 清理——取代原脚本的 window.__*CommandRegistered 防重标志。
 */
import { Plugin, PluginSettingTab, Setting, Platform } from 'obsidian';
import { notice, cleanupNotices } from './core/notice';
import { escManager } from './core/esc-manager';
import { closeItemMenu } from './core/item-actions';
import { cancelActiveFlowDialog } from './core/flow-dialog';
import { closeSettingsModal } from './core/settings-modal';
import { closeModelPicker } from './core/settings-model-picker';
import { closePathPicker } from './core/path-picker';
import { closeLightbox } from './core/ui/lightbox';
import { closeAllModals } from './core/ui/modal';
import { toggleGlobalFullscreen, unloadGlobalFullscreen } from './core/ui/global-fullscreen';
import { closeAllOverlays } from './core/dom';
import { setApp, getApp } from './core/app';
import { needsFolderKey } from './core/folder-setup';
import { getReaderAi, type ReaderAiApi } from './core/reader-ai';
import { setPluginRelDir, vaultBasePathOf } from './core/plugin-path';
import { compareVersions } from './core/version';
import { CHANGELOG_RELEASES, pickReleaseFor, releaseEntryCount } from './core/changelog-data';
import { refreshBzrData } from './core/bzr-data';
import { maybeShowAnnouncement } from './core/announcement';
import { scheduleUpdatePass } from './core/update-pass';
import { applySkinManifest, loadLocalSkinPack } from './core/skin-pack';
import { refreshManifest } from './core/download-manifest';
import { autoUpdateAssets } from './core/auto-assets';
import { setAISettingsProvider, resetAIProviderCache } from './core/ai';
import { setSettingsProvider, setSettingsSaver, setSettingsPanelOpener } from './core/settings-provider';
import { bindMobileViewport, unbindMobileViewport } from './core/viewport';
import { DOMAIN_ICONS } from './core/domain-icons';
import { clearDomainEvents } from './core/domain-bus';
import { attachObsidianAdapter, detachObsidianAdapter } from './core/obsidian-adapter';

import { bootstrapStorageDir, storageDir } from './core/storage';
import { devAutoOpen } from './core/dev-auto-open';
import { setupAlreadyDone } from './core/setup-state';
import { isMobileEnv } from './core/mobile';
import BzSettings, { DEFAULT_SETTINGS, migrateAutoUpdateDefault, migrateMemoSettingKeys, migrateAutoLinkSettings, migrateRetiredAIKeys, migrateRetiredFavoritesSortKey, migrateLinkMinScoreScale, migrateRetiredSecondBrainKeys, migrateRetiredJevKeys, migrateAsrKeys, migrateExternalToolKeys, migrateDiaryEntryFormatDefault } from './settings';

// 备忘录（memo 域，ADR-0092 旧备忘录域退役后 memo.json 唯一属主，ADR-0117 正名：UI/交互/写盘/引用同步归本域；
// 被动捕获入口——启动自动弹出/file-open 提醒/侧栏图标——落点=备忘录面板）
import { openMemoPanel, addMemoItem, addMemoForActiveNote, unloadMemo, ensureMemoReminders, ensureFileSync, unloadFileSync } from './memo';
import { memoApiList, memoApiAdd, memoApiToggle, memoApiRemove } from './memo/external-api';
// 15 域（懒加载：首次命令/事件触发时 ensureXxx 幂等初始化）
import { addBelongingsItem, openBelongings, openBelongingsReport, unloadBelongings } from './belongings';
// 剪藏本融合域（clipbook，ADR-0082/issue 177）：聚合讯+剪藏本合一
import { openClipbook, markAllUnreadRead, openReadingPress, unloadClipbook, ensureClipbookFileSync, unloadClipbookFileSync } from './clipbook';
import { maybeFetchNews, fetchNowNews, notifyManualFetchResult } from './clipbook/news-fetcher';
import { createClipbookFacadeHost } from './clipbook/facade-host';
import type { ClipbookFacade } from './clipbook/facade';
// 统一保险库（encrypt 域，ADR-0085）：密码管理已并入 encrypt，旧 password-vault 域已删除
// 日记本（diary 域，ADR-0115：原回忆墙升格正名，旧编辑域退役；媒体墙 + 写链路单一 UI）
import { openDiary, openDiaryWrite, prewarmDiary, unloadDiary } from './diary';
import { applyDirectories, migrateDiaryTypes } from './diary/config';
import { openFavoritesPanel, addFavoriteItem, unloadFavorites } from './favorites';
// 脸谱（people 域，issue 435/ADR-0191：留痕导出的微信聊天 → AI 提炼脸谱；原文不落盘）
import { openPeople, importWechat, unloadPeople } from './people';
// 阅读数据分析报告（读书报告内嵌化：独立弹窗退役，unloadReadingReport 只作废在途渲染/toast）
import { unloadReadingReport } from './reading-report';
// 影院（cinema 域，ADR-0087 起接管影视；旧 movie 域已退役。ADR-0090：openCinemaAnalysis
// 直达影院面板分析页，独立报告窗退役）
import { openCinema, addCinemaItem, openCinemaAnalysis, pickRandomCinema, unloadCinema } from './cinema';
// 游戏库（gameshelf 域，issue 368：Steam 直连自动拉库，我的/游戏/*.md 一作一笔记）
import { openGameshelf, openGameshelfStats, syncGameshelf, startupSyncGameshelf, unloadGameshelf } from './gameshelf';
// 书架墙（bookshelf 域，新域与书库并存；不修改旧书库代码；读书报告内嵌为面板内视图）
import { openBookshelf, openBookshelfReport, continueReading, unloadBookshelf } from './bookshelf';
// 影视分析报告独立域已退役（ADR-0090：报告窗并入影院内嵌分析页，命令直达 bz-cinema-analysis）
import { openReviewPanel, openReviewReport, openReviewAnalysis, openQuizPractice, reviewAddCurrent, reviewRemoveCurrent, reviewJumpOverdue, reviewMarkDialog, reviewMarkRating, reviewStart, ensureReview, unloadReview } from './review';
import {
  openSecondBrainPanel,
  openSecondBrainReference,
  openSecondBrainChat,
  openSecondBrainWeekly,
  rebuildSecondBrainIndex,
  unloadSecondBrain,
  ensureSecondBrain,
  ensureRemoteOllamaUrl,
} from './secondbrain';
import { openPomodoro, unloadPomodoro, ensurePomodoro, toggleFocus, skipBreak, togglePause, pomodoroLiveSnapshot } from './pomodoro';
import { mountPomodoroStatusBar, unmountPomodoroStatusBar } from './pomodoro/statusbar';
// 知识盒（knowledge 域，ADR-0072 自 bili-downloader 迁出、ADR-0112 三部重构；网页版已移除，见 tools/bili-downloader）
import { openKnowledgePanel, openTermNote, openPassageNote, openImageNote, openKnowledgeAddTask, openKnowledgePreview, unloadKnowledge, relinkActiveNote, linkAllInBoxes, ensureKnowledgeFileSync, unloadKnowledgeFileSync } from './knowledge';
// 挂载树白板（knowledge 域，issues 317/319）：两个命令直达 + 卸载清理（自绘遮罩挂 body，卸载必须摘）
import { destroyMountTree, openMountTree, refreshMountTree } from './knowledge/mount-canvas';
// 附件搬移（ticket 65 新域：移动当前笔记附件，fileManager 自动更新内部链接 + 右键菜单）
import { openAttachMove, ensureAttachFileMenu, ATTACH_COMMAND_ID } from './attach';
// 统一保险库（encrypt 域，ADR-0085：密码/加密笔记/加密日记三资产单一面板）
import { openEncrypt, encryptCurrentNote, lockEncrypt, changeSafePassword, unloadEncrypt, mountEncryptStatusBar, unmountEncryptStatusBar } from './encrypt';
// 密码本（password-vault 域，ADR-0109 自统一保险库拆回独立域；ADR-0078 成型版，共享保险箱锁与数据）
import { openPasswordVault, unloadPasswordVault, copyGeneratedPassword, lockPasswordVault, quickGeneratePassword } from './password-vault';
// 内容首页（home 域，ticket 177；旧入口页 launcher 已退役删除，ADR-0093）
import { openHome, unloadHome, prewarmHome } from './home';
// recap 域面板已退役（ADR-0157）：总结链路一度迁 home 时间线卡动作行，
// 该入口 2026-09-17 也已去掉（用户点名：首页不留「生成今日总结」）。
// 纯函数库留 src/recap：collectRecap 仍供 home/river 摘要数字，summarize（AI 总结写日记）
// 有全套单测、暂无 UI 出口，main 不再接线
import { ensureAutoSummary, unloadAutoSummary, redoSummaryForActiveFile } from './auto-summary';
// ai-agent 域解散：引用同步拆入 memo/favorites 域无条件常驻（原 ensureAIAgent/unloadAIAgent 换线）
// 小橘陪伴猫（smartcat 域：桌面宠物 + AI 陪伴；AI 走 bz core/ai，数据单 json smartcat.json）
import { ensureSmartCat, unloadSmartCat, openSmartCat, openSmartCatChat, hideSmartCat, openSmartcatDashboard } from './smartcat';
// 设置面板（settings-panel 域，ADR-0080：全域设置聚合入口，桌面侧栏工作台 / 移动命令面板）
import { openSettingsPanel, unloadSettingsPanel } from './settings-panel';
// 宿主设置 Modal 的交接（从 Obsidian 设置页点进面板时先收宿主，否则移动端焦点被它攥着）
import { afterHostSettingsClosed } from './settings-panel/host-close';
// 数据体检（checkup 域，D4：全插件数据可靠层只读巡检面板）
import { openDataCheckup, unloadDataCheckup } from './checkup';
// 工具坞（dock 域，ADR-0235 + ADR-0236：外部工具的标准接口 + 集中观测台 + **bz 调度**；
// 不关心工具是什么。调度只在桌面端、且在 Obsidian 开着的期间生效）
import {
  openDock,
  unloadDock,
  startDockScheduler,
  stopDockScheduler,
  runToolDirect,
  dockToolLabel,
  readToolEntries,
  initDock,
  mountDockStatusBar,
  unmountDockStatusBar,
  installVaultFs,
  primeVaultFs,
  markDockExit,
} from './dock';
import { initUsage, trackCommand, disposeUsage } from './core/usage';
import { probeReaderUsage } from './bookshelf/reader-usage';
import { probeReviewUsage } from './bookshelf/review-usage';
import { probeCompanions } from './bookshelf/companion-usage';
import { isRetiredReviewCommand, REVIEW_DOMAIN_RETIRED } from './core/retired-domains';

/** 命令名统一前缀（2026-11-10 用户拍板，承接 GitHub issue #2）：
 *  所有 bz 命令的**显示名**以「bz · 」开头——命令面板搜「bz」一次列出全部 bz 命令；
 *  id 一律不动（ADR-0004：外部裸 id 调用契约），中文关键词照样能子串命中。
 *  表内 name 保持裸名：它是命令语义的单一事实源，前缀只加在注册出口这一处。 */
const BZ_CMD_PREFIX = 'bz · ';
const cmdName = (name: string): string => BZ_CMD_PREFIX + name;

/** 命令表：id/name 统一命名（spec「命令 id 全清单」第 9 轮：bz-<域>-<动作>）。
 *  域入口命令 icon 一律从 core/domain-icons（DOMAIN_ICONS）取——与设置面板导航单一事实源（enh-sweep-a）；
 *  动作类命令（加/评级/补链等）保持字面量图标。 */
const COMMANDS: { id: string; name: string; icon: string; callback: () => void }[] = [
  // 通用全屏（2026-11-10 用户拍板，承接 GitHub issue #1）：把当前最上层的主面板铺满整个
  // Obsidian 窗口；再执行一次或 ESC 还原。快捷键由用户在 Obsidian 里自行绑定。
  // 取代原「剪藏本全屏」（bz-clipbook-fullscreen）——不再绑死某一个域。
  { id: 'bz-core-fullscreen', name: '全屏', icon: 'maximize', callback: () => toggleGlobalFullscreen() },
  // 内容首页（home 域，ticket 177）
  { id: 'bz-home-open', name: '内容首页', icon: DOMAIN_ICONS.home, callback: () => openHome(getApp()) },
  // 备忘录（memo 域，ADR-0092 起为 memo.json 唯一属主）
  { id: 'bz-memo-open', name: '备忘录', icon: DOMAIN_ICONS.memo, callback: () => openMemoPanel(getApp()) },
  { id: 'bz-memo-add', name: '加备忘录', icon: 'clipboard-list', callback: () => addMemoItem(getApp()) },
  // 给当前笔记记一笔（2026-09-11 首页入口菜单）：同一个创建弹窗 + 预置「定位」字段到当前笔记
  { id: 'bz-memo-note-binding', name: '给当前笔记记一笔', icon: 'notebook-pen', callback: () => addMemoForActiveNote(getApp()) },
  // 归物本
  { id: 'bz-belongings-add', name: '加物品', icon: 'archive', callback: () => addBelongingsItem(getApp()) },
  { id: 'bz-belongings-open', name: '归物本', icon: DOMAIN_ICONS.belongings, callback: () => openBelongings(getApp()) },
  // 年度资产报告（issue 356：报告页直开，面板未开也从盘载库；icon 与三份既有分析报告错开）
  { id: 'bz-belongings-report', name: '归物本年度报告', icon: 'trending-up', callback: () => openBelongingsReport(getApp()) },
  // 剪藏本（clipbook 融合域，ADR-0082：聚合讯未读流 + 剪藏笔记一体化工作台）
  { id: 'bz-clipbook-open', name: '剪藏本', icon: DOMAIN_ICONS.clipping, callback: () => openClipbook(getApp()) },
  // 自动摘要（enh-autosum 包 1）：当前剪藏笔记手动重跑 AI 摘要（只重建摘要/标签，不动用户标题）
  { id: 'bz-auto-summary-redo', name: '重新生成当前剪藏摘要', icon: DOMAIN_ICONS['auto-summary'], callback: () => void redoSummaryForActiveFile(getApp()) },
  // 未读全部标为已读（2026-09-11 首页入口菜单）：跨全库批量已读，确认框写明篇数
  { id: 'bz-clipbook-mark-all-read', name: '未读全部标为已读', icon: 'check-check', callback: () => markAllUnreadRead() },
  // 立即抓取（issue 302 / ADR-0128）：插件内抓取的手动入口，忽略间隔
  { id: 'bz-clipbook-fetch-now', name: '剪藏本抓取新文章', icon: 'rss', callback: () => {
    // 命令触发无就地可见结果（面板可能没开）：完成态给反馈；面板开着由 reloadIfOpen 同步
    void fetchNowNews().then(notifyManualFetchResult);
  } },
  // 剪藏阅读报告（issue 358「我读了什么」）：剪藏本自有阅读流水报告弹层（数据 = clipbook.json
  // 侧写 readLog），与书库「阅读分析报告」并列；图标弃 bar-chart-3（阅读分析报告独占）改
  // newspaper（剪藏本语义），与 pie-chart/calendar-check 继续错开
  { id: 'bz-clipbook-report', name: '剪藏阅读报告', icon: 'newspaper', callback: () => openReadingPress(getApp()) },

  // 日记本（diary 域，ADR-0115：原回忆墙升格正名；媒体墙即日记本唯一 UI）
  { id: 'bz-diary-open', name: '日记本', icon: DOMAIN_ICONS.diary, callback: () => openDiary(getApp()) },
  { id: 'bz-diary-write', name: '写日记', icon: DOMAIN_ICONS.diary, callback: () => openDiaryWrite(getApp()) },
  // 收藏本
  { id: 'bz-favorites-open', name: '收藏本', icon: DOMAIN_ICONS.favorites, callback: () => openFavoritesPanel(getApp()) },
  { id: 'bz-favorites-add', name: '加收藏', icon: 'bookmark', callback: () => addFavoriteItem(getApp()) },
  // 脸谱（people 域，issue 435/ADR-0191；issue 449 D 命名收敛：去「本」字、导入动作以数据源立题）
  { id: 'bz-people-open', name: '脸谱', icon: DOMAIN_ICONS.people, callback: () => openPeople(getApp()) },
  { id: 'bz-people-import', name: '脸谱数据源', icon: DOMAIN_ICONS.people, callback: () => importWechat(getApp()) },
  // 阅读数据分析报告（读书报告内嵌化：打开书架墙面板并切到报告视图；home 报告磁贴/剪藏本深链自动受益）
  { id: 'bz-reading-report-open', name: '阅读分析报告', icon: DOMAIN_ICONS['reading-report'], callback: () => openBookshelfReport(getApp()) },
  // 影视分析报告（ADR-0090 内嵌化：独立报告窗退役，命令直达影院面板分析页；
  // id 随域换 bz-cinema-analysis，名称「影视分析报告」保持用户习惯；pie-chart 与阅读 bar-chart-3、
  // 复习 calendar-check 三份报告图标各异——enh-sweep-a 错开）
  { id: 'bz-cinema-analysis', name: '影视分析报告', icon: 'pie-chart', callback: () => openCinemaAnalysis(getApp()) },
  // 影院（cinema 域，ADR-0087）
  { id: 'bz-cinema-open', name: '影院', icon: DOMAIN_ICONS.cinema, callback: () => openCinema(getApp()) },
  { id: 'bz-cinema-add', name: '加影视', icon: 'plus-circle', callback: () => addCinemaItem(getApp()) },
  // 随机抽一部（2026-09-11 首页入口菜单）：想看池随机 → 直开详情
  { id: 'bz-cinema-random-pick', name: '随机抽一部', icon: 'shuffle', callback: () => pickRandomCinema(getApp()) },
  // 游戏库（gameshelf 域，issue 368）
  { id: 'bz-gameshelf-open', name: '游戏库', icon: DOMAIN_ICONS.gameshelf, callback: () => openGameshelf(getApp()) },
  // 立即同步（2026-09-17 首页入口菜单）：不开面板直接拉库（即时类，首页菜单里 keepHome）
  { id: 'bz-gameshelf-sync', name: '同步游戏库', icon: 'refresh-cw', callback: () => void syncGameshelf(getApp()) },
  // 数据统计（2026-09-17 首页入口菜单）：直开游戏库面板并落统计页（影院分析报告同范式；
  // chart-bar 与「阅读分析报告」的 bar-chart-3 错开）
  { id: 'bz-gameshelf-stats', name: '游戏库数据统计', icon: 'chart-bar', callback: () => openGameshelfStats(getApp()) },
  // 书架墙（bookshelf 新域）
  { id: 'bz-bookshelf-open', name: '书库', icon: DOMAIN_ICONS.bookshelf, callback: () => openBookshelf(getApp()) },
  // 继续在读（2026-09-11 首页入口菜单）：开书架墙并落到「在读」分栏
  { id: 'bz-bookshelf-continue', name: '继续在读', icon: 'book-open', callback: () => void continueReading(getApp()) },
  // 复习计划（10 命令；评级四命令原拟裁撤，issue 362 做题家面板起依赖评级动作——保留）

  { id: 'bz-review-open', name: '复习计划', icon: DOMAIN_ICONS.review, callback: () => openReviewPanel(getApp()) },
  // ticket 174：独立「复习计划分析报告」命令（直开统计弹窗）；图标弃 bar-chart-3（阅读分析报告独占，
  // enh-sweep-a 错开）改 calendar-check（呼应复习日程语义）
  { id: 'bz-review-report', name: '复习计划分析报告', icon: 'calendar-check', callback: () => openReviewReport(getApp()) },
  // 记忆分析特刊（analysis/）：全屏逐幕分析层——滚轮/方向键一滚一幕；空库回落经典统计弹层
  { id: 'bz-review-analysis', name: '记忆分析', icon: 'flame', callback: () => openReviewAnalysis(getApp()) },
  { id: 'bz-review-start', name: '开始复习', icon: 'play', callback: () => reviewStart(getApp()) },
  // 做题练习（issue 362）：做题家独立面板——不排期复习，选题范围 + 本轮题量直接开刷；
  // icon 与复习域设置分组「做题家」同款 graduation-cap（域语言一致，命令表内无重复）
  { id: 'bz-review-quiz-open', name: '做题练习', icon: 'graduation-cap', callback: () => openQuizPractice(getApp()) },
  { id: 'bz-review-add', name: '加入复习计划', icon: 'plus', callback: () => reviewAddCurrent(getApp()) },
  { id: 'bz-review-remove', name: '移出复习计划', icon: 'minus', callback: () => reviewRemoveCurrent(getApp()) },
  // 呈报#56（R12）：六条复习命令 name 括号式 → 动宾式（命令面板顺读；id 一律不动）
  { id: 'bz-review-overdue', name: '跳转逾期复习', icon: 'alarm-clock', callback: () => reviewJumpOverdue(getApp()) },
  { id: 'bz-review-rate', name: '选择复习难度', icon: 'gauge', callback: () => reviewMarkDialog(getApp()) },
  // f3：评级四命令去英文后缀（issue 362 起做题家面板依赖评级动作——保留）；R12 动宾式更名
  { id: 'bz-review-again', name: '复习评级：忘了', icon: 'rotate-ccw', callback: () => reviewMarkRating(getApp(), 'again') },
  { id: 'bz-review-hard', name: '复习评级：困难', icon: 'trending-up', callback: () => reviewMarkRating(getApp(), 'hard') },
  { id: 'bz-review-good', name: '复习评级：一般', icon: 'check', callback: () => reviewMarkRating(getApp(), 'good') },
  { id: 'bz-review-easy', name: '复习评级：简单', icon: 'sparkles', callback: () => reviewMarkRating(getApp(), 'easy') },
  // 第二大脑（ticket 103：原闪念正名接管，主面板为统一入口）
  { id: 'bz-secondbrain-panel', name: '第二大脑面板', icon: DOMAIN_ICONS.secondbrain, callback: () => openSecondBrainPanel(getApp()) },
  // f7：与「第二大脑面板」区分——本命令打开参考侧边栏（右侧窄窗/移动端抽屉参考 tab）
  { id: 'bz-secondbrain-open', name: '第二大脑参考', icon: 'zap', callback: () => openSecondBrainReference(getApp()) },
  { id: 'bz-secondbrain-chat', name: '第二大脑对话', icon: 'message-circle', callback: () => openSecondBrainChat(getApp()) },
  // 重建索引（2026-09-11 首页入口菜单）：全库重建向量索引（函数早已存在，此前无命令入口）
  // 留第二大脑——它是检索本体，不是关联（ADR-0141 §1）
  { id: 'bz-secondbrain-rebuild-index', name: '重建索引', icon: 'refresh-cw', callback: () => rebuildSecondBrainIndex(getApp()) },
  // 本周知识动态（issue 360）：每周知识摘要手动入口——打开详情弹层并强制重聚一轮；
  // 自动路径为启动后延迟静默聚合（无新内容零打扰）。calendar-days 与 review 的 calendar-check 错开
  { id: 'bz-secondbrain-weekly', name: '本周知识动态', icon: 'calendar-days', callback: () => openSecondBrainWeekly(getApp()) },
  // 番茄钟（ticket 26-32 新域）
  { id: 'bz-pomodoro-open', name: '番茄钟', icon: DOMAIN_ICONS.pomodoro, callback: () => openPomodoro(getApp()) },
  // 开始/重置专注（2026-09-10 首页入口菜单联动，一把切换；呈报#63-PM2 命令侧文案改「重置」：
  // 本命令的「停」是重置回空闲、会话作废，与首页菜单「停止专注」= 暂停（可继续）是两件事，
  // 一词两义就此拆开。等价面板「开始 / 重置」两颗钮）
  { id: 'bz-pomodoro-focus-toggle', name: '开始/重置专注', icon: 'play', callback: () => void toggleFocus(getApp()) },
  // 跳过休息 / 暂停·继续（2026-09-11 首页入口菜单）：休息中直接进下一轮专注；有无计时决定暂停还是继续
  { id: 'bz-pomodoro-skip', name: '跳过休息', icon: 'skip-forward', callback: () => skipBreak(getApp()) },
  { id: 'bz-pomodoro-pause', name: '暂停/继续专注', icon: 'pause', callback: () => togglePause(getApp()) },
  // 知识盒（knowledge 域，ADR-0112 三部：部壹文献录入与提炼 · 部贰卡片 · 部叁主题展示）
  { id: 'bz-knowledge-open', name: '知识盒', icon: DOMAIN_ICONS.knowledge, callback: () => openKnowledgePanel(getApp()) },
  { id: 'bz-knowledge-note-term', name: '名词生成文献笔记', icon: 'book-type', callback: () => openTermNote(getApp()) },
  // 影像生成文献笔记（2026-09-10 首页入口菜单联动；issue 310 起直达影像录入界面——链接由面板内填或预填）
  { id: 'bz-knowledge-note-video', name: '影像生成文献笔记', icon: 'list-video', callback: () => openKnowledgeAddTask(getApp()) },
  // 段落/图版生成文献笔记（issue 326）：与名词命令同款快捷入口——段落选区自动进输入框、当前笔记自动作来源（ADR-0116）
  { id: 'bz-knowledge-note-passage', name: '段落生成文献笔记', icon: 'align-left', callback: () => openPassageNote(getApp()) },
  { id: 'bz-knowledge-note-image', name: '图版生成文献笔记', icon: 'image', callback: () => openImageNote(getApp()) },
  // 自动关联（ADR-0141 §1：功能归属迁入知识盒，引擎留第二大脑；命令身份改 bz-knowledge-*）
  // 重跑当前笔记关联：正文大改后的手动兜底；范围恒为三个盒子，盒外笔记直接拒绝
  { id: 'bz-knowledge-relink', name: '重跑当前笔记关联', icon: 'link', callback: () => {
    ensureSecondBrain(getApp()); // 通道由第二大脑域注入（幂等）；未就绪时命令内会明确提示
    void relinkActiveNote(getApp());
  } },
  // 为未关联笔记批量补链：启动自动补链的显式兜底入口（三个盒子内缺关联的笔记）
  { id: 'bz-knowledge-link-all', name: '为未关联笔记批量补链', icon: 'link-2', callback: () => {
    ensureSecondBrain(getApp());
    // 命令回调里的 promise 没人 await：补链失败已经由 linkAllInBoxes 自己 notice 过，
    // 这里只兜底吞掉 rejection，别让它在没有 DOM 的宿主/卸载后变成 unhandled
    void linkAllInBoxes().catch(() => undefined);
  } },
  // 看挂载树（issue 319）：主卡 = 当前打开的笔记；没有打开的笔记就只提示（不猜主卡）
  { id: 'bz-knowledge-mount-tree', name: '看挂载树', icon: 'network', callback: () => {
    const file: any = getApp()?.workspace?.getActiveFile?.();
    if (!file || file.extension !== 'md') {
      notice('看挂载树：先打开一张笔记，它会作为主卡', 'info');
      return;
    }
    void openMountTree(String(file.path));
  } },
  // 重跑挂载建议（issue 319）：当前白板主卡的建议重跑；没开白板就提示
  { id: 'bz-knowledge-mount-refresh', name: '重跑挂载建议', icon: 'refresh-cw', callback: () => void refreshMountTree() },
  // 附件搬移（ticket 65 新域：搬移当前笔记附件到指定文件夹，fileManager 自动更新内部链接；
  // 呈报#64/AT1：命令/弹窗「移动附件」与右键「搬移此笔记附件」双动词统一为「搬移」）
  { id: ATTACH_COMMAND_ID, name: '搬移附件', icon: DOMAIN_ICONS.attach, callback: () => openAttachMove(getApp()) },
  // 保险箱（encrypt 域：移出式清单容器加密；原名「加密保险箱」，ticket 68 更名仅文案）
  { id: 'bz-encrypt-open', name: '保险库', icon: DOMAIN_ICONS.encrypt, callback: () => openEncrypt(getApp()) },
  { id: 'bz-encrypt-lock', name: '加密当前笔记', icon: 'lock-keyhole', callback: () => encryptCurrentNote(getApp()) },
  // 锁定保险库（2026-09-11 首页入口菜单）：一步上锁、不开面板（此前只能进面板点「立即上锁」）。
  // id 不能用 bz-encrypt-lock —— 那条早被「加密当前笔记」占用（历史遗留的语义错位），改用 lock-vault
  { id: 'bz-encrypt-lock-vault', name: '锁定保险库', icon: 'lock', callback: () => lockEncrypt(getApp()) },
  // 修改主密码（ADR-0211 / issue 508）：信封结构下只重加密清单，数据文件零接触，亚秒级完成
  { id: 'bz-encrypt-change-password', name: '修改保险库密码', icon: 'key-round', callback: () => void changeSafePassword(getApp()) },
  // 密码本（password-vault 域，ADR-0109 拆回独立域：ADR-0078 成型版 UI，与保险库共享锁与数据）
  { id: 'bz-password-vault-open', name: '密码本', icon: DOMAIN_ICONS['password-vault'], callback: () => openPasswordVault(getApp()) },
  // 快速取密（ADR-0158 统一流：fuzzy 列现有密码 + 顶部「生成新」，搜到即复制、无命中生成；
  // 60s 后清空剪贴板、不弹明文、不开面板。原 bz-encrypt-copy-password 退役，同语义由本条承接）
  { id: 'bz-password-vault-gen', name: '快速取密', icon: 'key-round', callback: () => void copyGeneratedPassword(getApp()) },
  // 快速生成密码（2026-09-24 首页右键菜单）：不解锁不开面板，生成即复制剪贴板 + 记待存
  // 状态；下次解锁密码本自动弹录入窗预填该密码（与「快速取密」差异：跳过选择器直接出新密码）
  { id: 'bz-password-vault-quick-gen', name: '快速生成密码', icon: 'wand-sparkles', callback: () => void quickGeneratePassword(getApp()) },
  // 锁定密码本（2026-09-11 首页入口菜单）：与保险库同库同锁（一把主密码）
  { id: 'bz-password-vault-lock', name: '锁定密码本', icon: 'lock', callback: () => lockPasswordVault(getApp()) },
  // 小橘陪伴猫（smartcat 域）。ADR-0254：整组受域开关 smartcatEnabled 管——关掉时这四条
  // 从命令面板撤下（注册处过滤 + 运行中拨开关即时增删，见 applySmartcatDomain）
  { id: 'bz-smartcat-open', name: '小橘', icon: DOMAIN_ICONS.smartcat, callback: () => openSmartCat(getApp()) },
  // f7：去 message-circle 重复（第二大脑对话保留）→ messages-square
  { id: 'bz-smartcat-chat', name: '小橘聊天', icon: 'messages-square', callback: () => openSmartCatChat(getApp()) },
  { id: 'bz-smartcat-hide', name: '隐藏小橘', icon: 'eye-off', callback: () => hideSmartCat() },
  { id: 'bz-smartcat-dashboard', name: '小橘数据面板', icon: 'activity', callback: () => openSmartcatDashboard(getApp()) },
  // 设置面板（ADR-0080：全域设置聚合入口）
  { id: 'bz-settings-panel-open', name: '设置面板', icon: DOMAIN_ICONS['settings-panel'], callback: () => openSettingsPanel(getApp()) },
  // 数据体检（checkup 域，D4：全插件数据可靠层只读巡检；icon 与保险库体检同为 stethoscope，语义一致）
  { id: 'bz-data-checkup-open', name: '数据体检', icon: 'stethoscope', callback: () => void openDataCheckup(getApp()) },
  // 工具坞（dock 域，ADR-0235 + ADR-0236：外部工具的登记 / 启动 / 回显 / 留痕 / **调度**；
  // 面板是唯一入口，自动化工具由调度器在启动就绪后按节奏触发）
  { id: 'bz-dock-open', name: '工具坞', icon: DOMAIN_ICONS.dock, callback: () => openDock(getApp()) },
];

/** 小橘域命令判定（ADR-0254）：域开关关掉时整组撤下——id 前缀就是域标识，不另立登记表，
 *  免得命令表加一条忘了同步第二处。 */
const isSmartcatCommand = (id: string): boolean => id.startsWith('bz-smartcat-');

/** 应用日记本设置到运行时常量（目录唯一真理跨域化：影视/书库由 diary/config 内部跨域解析） */
export function applyDiarySettingsToRuntime(s: BzSettings) {
  applyDirectories(s);
}

export default class BzPlugin extends Plugin {
  settings: BzSettings = { ...DEFAULT_SETTINGS };
  private registeredCommandIds: string[] = [];
  /** 设置落盘串行队列（C15）：并发 saveSettings 排队写入 */
  private saveQueue: Promise<void> = Promise.resolve();

  /** 「本次更新」小窗还等着第一次打开 bz 界面才弹（2026-11-02 用户拍板）。
   *  null = 没有待弹的（未升级 / 已弹过 / 已经记过账）。存版本号而不是布尔：
   *  弹之前还要拿它去日志里严格对版本，对不上就既不弹也不记账。 */
  private pendingNoteVersion: string | null = null;

  /** 「本次更新」弹窗正在处理中（单飞闸）：同一 tick 多个入口各调一次时，
   *  它们都会在 `await loadData()` 处读到同一个旧 seen，于是各弹一个窗。
   *  真环境探针实测会叠出两层遮罩，这里只放一个进去。 */
  private changelogNoteBusy = false;
  /** onload 时 data.json 是否已存在（`loadData()` 返回非 null）。
   *  真新装 = 没有 data.json → 更新提示只记账不弹；老库 = 有 → 有更新就弹。
   *  用它而不是「首次引导要不要弹」：手机端不弹引导，那个判据在手机上恒为假，
   *  会把新装的手机用户当成老用户。 */
  private settingsFileExisted = false;

  /** 卸载旗标（C13）：onLayoutReady 回调 / 延迟初始化定时器不随插件卸载摘除，
   *  启动窗口期内禁用插件后布局就绪（或 setTimeout 到点）须短路，防幽灵初始化且无卸载路径 */
  private unloaded = false;
  /** 知识盒对外最小门面（ADR-0215，fork-weave / bz-reader 阅读器经 app.plugins.getPlugin('bz') 跨插件调用）：
   *  只挂既有导出的函数引用——签名与 KnowledgeEntryPrefill 契约不变，不发明新入口。
   *  同步函数引用（非 getter / 非 Promise，外部 typeof 探测
   *  `plugin.knowledge?.openTermNote === 'function'` 语义成立）；懒初始化仍在函数内部
   *  ensureKnowledge（与命令入口同款），挂载本身零初始化成本。
   *  openPreview（2026-11-08）：按路径打开文献预览弹层——阅读器把「存过的名词 / 段落」
   *  显示成可点链接，点开要的是知识盒那张预览卡，而不是一个原始笔记文件。 */
  knowledge: {
    openTermNote: typeof openTermNote;
    openPassageNote: typeof openPassageNote;
    /** 文献文件夹配好了没（ADR-0294）：门面调用方据此在**调用前**说清「还差一步」，
     *  而不是等 bz 自己把设置页弹出来、用户对着跳走的界面猜发生了什么 */
    isFolderReady: () => boolean;
    /** 按 vault 路径打开知识盒的文献预览（不在文献目录 / 文件缺失时回退原生打开） */
    openPreview: (path: string) => Promise<void>;
    /** 把图片（data URL）送进图版录入（bz-reader 放大的图 → AI 读图生成文献笔记）。
     *  门面按外部口径不带 app，由赋值处包一层注入；懒初始化仍在 openImageNote 内。 */
    openImageNote: (opts: { images: string[]; onCreated?: (notePath: string) => void }) => void;
  } | null = null;
  /** 剪藏本门面（剪藏成书）：bz-reader 经 getPlugin('bz') 取实例后列订阅 / 取正文 /
   *  标已读 / 存剪藏。挂的是常驻对象，内部每次调用才读盘——阅读器可能在剪藏本面板
   *  没开的时候调用。卸载时置空，外部 typeof 守卫随即探测失败（老版本 bz 同款）。 */
  clipbook: ClipbookFacade | null = null;
  /** 阅读器 AI 门面（ADR-0294，bz-reader 同样经 app.plugins.getPlugin('bz') 调用）：
   *  笔记库检索 + 嵌入。**常驻转发对象**而不是一次性引用——第二大脑是布局就绪后懒初始化，
   *  onload 那一刻还没有实现可挂；写成转发后调用方永远拿到一个稳定的面：
   *  探测「这台 bz 有没有这个能力」看函数在不在，探测「现在能不能用」看 isIndexReady()。 */
  readerAi: ReaderAiApi = {
    isIndexReady: () => getReaderAi()?.isIndexReady() ?? false,
    embeddingModel: () => getReaderAi()?.embeddingModel() ?? '',
    searchNotes: (query: string, topK?: number) => getReaderAi()?.searchNotes(query, topK) ?? Promise.resolve([]),
    embedDocuments: (texts: string[], signal?: AbortSignal) => {
      const api = getReaderAi();
      return api ? api.embedDocuments(texts, signal) : Promise.reject(new Error('第二大脑还没就绪，稍后再试'));
    },
    embedQuery: (text: string, signal?: AbortSignal) => {
      const api = getReaderAi();
      return api ? api.embedQuery(text, signal) : Promise.reject(new Error('第二大脑还没就绪，稍后再试'));
    },
  };
  /**
   * 跨插件联动门面（2026-12-26，bz home 工作台等）：番茄钟实时状态与控制、备忘录快捷读写。
   * 与 knowledge / clipbook 同一跨插件约定：挂在插件实例上（app.plugins.plugins.bz.bzApi），
   * 不设 window 全局；老版本没有此字段时调用方按「未启用」诚实降级。
   */
  readonly bzApi = {
    version: 2,
    /** 本插件全部已注册命令（bz-*）；工作台新组件可直接 command 触发，不必再改 bz */
    commands: (): Array<{ id: string; name: string }> => {
      const app = getApp() as unknown as {
        commands?: {
          commands?: Record<string, { id?: string; name?: string }>;
          listCommands?: () => Array<{ id: string; name: string }>;
        };
      };
      const reg = app.commands?.commands;
      const list = reg && typeof reg === 'object'
        ? Object.values(reg).map((c) => ({ id: String(c?.id ?? ''), name: String(c?.name ?? '') }))
        : (app.commands?.listCommands?.() ?? []);
      // 其他 bz 系列插件的命令形如 bz-reader:xxx（带冒号），只保留 bz 自己的 bz-xxx
      const owned = (id: string): boolean => id.startsWith('bz-') && !id.includes(':');
      return list
        .filter((c) => owned(c.id))
        .map((c) => ({ id: c.id, name: c.name }));
    },
    /** 执行一条本插件命令；接受完整 id（bz-xxx）或短 id（memo-open） */
    command: (id: string): boolean => {
      const raw = String(id ?? '').trim();
      if (!raw) return false;
      const app = getApp() as unknown as { commands?: { executeCommandById?: (id: string) => boolean } };
      if (!app.commands?.executeCommandById) return false;
      const owned = (full: string): boolean => full.startsWith('bz-') && !full.includes(':');
      const candidates = raw.startsWith('bz-') || raw.startsWith('bz:')
        ? [raw]
        : [`bz-${raw}`];
      for (const full of candidates) {
        if (!owned(full)) continue;
        if (app.commands.executeCommandById(full) === true) return true;
      }
      return false;
    },
    pomodoro: {
      snapshot: () => pomodoroLiveSnapshot(),
      toggleFocus: () => toggleFocus(getApp()),
      togglePause: () => togglePause(getApp()),
      skipBreak: () => skipBreak(getApp()),
      open: () => openPomodoro(getApp()),
    },
    memo: {
      list: () => memoApiList(getApp()),
      add: (text: string, scene?: string, due?: string) => memoApiAdd(getApp(), text, scene, due),
      toggle: (id: string, done: boolean) => memoApiToggle(getApp(), id, done),
      remove: (id: string) => memoApiRemove(getApp(), id),
      open: () => openMemoPanel(getApp()),
    },
    /** 通用动作入口：支持命名空间路径（memo.add / pomodoro.toggleFocus）或单层方法名；
     * 参数用 payload.args 传数组，常用动作支持命名参数。 */
    invoke: async (action: string, payload: Record<string, unknown> = {}) => {
      const p = payload && typeof payload === 'object' ? payload : {};
      const raw = String(action ?? '').trim();
      const path = raw.replace(/-([a-z])/g, (_m, c: string) => c.toUpperCase()).split('.').filter(Boolean);
      let target: unknown = this.bzApi;
      for (const part of path) {
        if (!target || typeof target !== 'object' || !(part in (target as Record<string, unknown>))) {
          return { ok: false, message: `不支持的动作：${raw}` };
        }
        target = (target as Record<string, unknown>)[part];
      }
      if (typeof target !== 'function' || path[0] === 'invoke') {
        return { ok: false, message: `不支持的动作：${raw}` };
      }
      let args: unknown[];
      switch (raw) {
        case 'command': args = [String(p.id ?? p.shortId ?? '')]; break;
        case 'memo.add':
        case 'memo-add': args = [String(p.text ?? ''), p.scene, p.due]; break;
        case 'memo.toggle':
        case 'memo-toggle': args = [String(p.id ?? ''), p.done !== false]; break;
        case 'memo.remove':
        case 'memo-remove': args = [String(p.id ?? '')]; break;
        case 'call': {
          const method = String(p.method ?? '').trim();
          const parts = method.split('.').filter(Boolean);
          let obj: unknown = this.bzApi;
          for (const part of parts) {
            if (!obj || typeof obj !== 'object') return { ok: false, message: `不支持的动作：${raw}` };
            obj = (obj as Record<string, unknown>)[part];
          }
          if (typeof obj !== 'function' || method === 'invoke') return { ok: false, message: `不支持的动作：${raw}` };
          args = Array.isArray(p.args) ? p.args : [];
          try {
            const value = await Promise.resolve((obj as (...a: unknown[]) => unknown)(...args));
            return value === undefined ? { ok: true } : { ok: true, data: value };
          } catch (e: unknown) {
            return { ok: false, message: e instanceof Error && e.message ? e.message : '操作失败' };
          }
        }
        default:
          if (Array.isArray(p.args)) args = p.args;
          else if ('arg' in p) args = [p.arg];
          else args = Object.keys(p).length ? [p] : [];
      }
      try {
        const value = await Promise.resolve((target as (...a: unknown[]) => unknown).apply(this.bzApi, args));
        if (value && typeof value === 'object' && typeof (value as { ok?: unknown }).ok === 'boolean') {
          const r = value as { ok: boolean; message?: string; data?: unknown };
          return { ok: r.ok, ...(r.message ? { message: r.message } : {}), ...(r.data !== undefined ? { data: r.data } : {}) };
        }
        if (typeof value === 'boolean') return { ok: value, data: value };
        return value === undefined ? { ok: true } : { ok: true, data: value };
      } catch (e: unknown) {
        return { ok: false, message: e instanceof Error && e.message ? e.message : '操作失败' };
      }
    },
    manifest: (): string[] => [
      'commands', 'command', 'pomodoro.snapshot', 'pomodoro.toggleFocus', 'pomodoro.togglePause',
      'pomodoro.skipBreak', 'pomodoro.open', 'memo.list', 'memo.add', 'memo.toggle', 'memo.remove',
      'memo.open', 'call',
    ],
  };

  /** 小橘域开关上次落到运行时的值（ADR-0254）：saveSettings 里比对，拨动即挂/卸，
   *  不靠面板 onChange 钩子——命令面板外部调用 saveSettings 的路径也一样生效 */
  private smartcatDomainOn = true;

  async onload() {
    const loaded = await this.loadData();
    // data.json 是否存在：存在 = 设置写得进去，引导判据只信设置（里面写没写 setupDone 都一样）；
    // 不存在 = 只读库/从未写过设置，才轮到 localStorage 兜底（判据细节见 core/setup-wizard）
    const setupDoneSaved = !!loaded && typeof loaded === 'object';
    // 同一事实的第二用途：更新提示靠它区分「真新装」与「老库升级」（见 armChangelogNote）
    this.settingsFileExisted = setupDoneSaved;
    // issue 260 正名迁移：旧 todo* 面板设置键就地改名（读旧写新删旧）；
    // C16：发生迁移即调度落盘——原先只改内存，data.json 旧键长期残留、每次启动重复迁移
    const memoKeysMigrated = migrateMemoSettingKeys(loaded);
    // 2026-10-30 用户拍板：「自动更新」缺省改开；老库 data.json 里躺着的显式 false 一次性翻过来
    const autoUpdateMigrated = migrateAutoUpdateDefault(loaded);
    // ADR-0141 迁移：自动关联范围键退役（恒为三盒）+ 索引白名单里的三盒条目剔除
    const autoLinkMigrated = migrateAutoLinkSettings(loaded);
    // issue 342 后续：「上下文窗口」设置行删除（模型固有属性、零消费点），aiContextOverrides 键退役
    const retiredAIKeysMigrated = migrateRetiredAIKeys(loaded);
    // issue 364：收藏本排序循环钮键退役（ADR-0083 后零消费点，残留清除）
    const retiredSortKeyMigrated = migrateRetiredFavoritesSortKey(loaded);
    // issue 425：候选相似度下限从「score^0.35 锐化尺」换算到「原始余弦尺」（分数不再锐化）
    const minScoreScaleMigrated = migrateLinkMinScoreScale(loaded);
    // issue 424/ADR-0184 + 433：第二大脑四参数键退役 + Jev 旧键退役迁移、旧缺省模型名改写
    const retiredSecondBrainKeysMigrated = migrateRetiredSecondBrainKeys(loaded);
    const retiredJevKeysMigrated = migrateRetiredJevKeys(loaded);
    // issue 444：knowledgeWhisperModel → asrWhisperModel（语音转写组升格到 AI 面板）
    const asrKeysMigrated = migrateAsrKeys(loaded);
    // issue 462/ADR-0195：knowledge 三路径键 → 外部工具组（pythonPath/ffmpegPath/ffprobePath）
    const externalToolKeysMigrated = migrateExternalToolKeys(loaded);
    // 日记类型从「代码默认 28 类」搬到用户设置：老库（有 data.json）一次性写入旧表，
    // 新装保持空串 → diary/config 的 3 个示例。之后类型完全归用户编辑。
    const diaryTypesMigrated = migrateDiaryTypes(loaded);
    // 日记存储格式缺省翻牌（2026-11-05：缺省 day）：老库没显式选过就补写 'entry'，保住原写法；
    // 真新装不写，走新缺省。必须排在 Object.assign 之前（就地改 loadData 原始对象）。
    const diaryFormatMigrated = migrateDiaryEntryFormatDefault(loaded);
    this.settings = Object.assign({}, DEFAULT_SETTINGS, loaded);
    // 自动更新固定为开（2026-11-09 用户拍板）：设置面板已整行隐藏这个开关（core/about-group），
    // 这里兜住老库 data.json 里残留的显式 false 与手改的 false —— 启动链默认读到的永远是开。
    // 上面的 migrateAutoUpdateDefault 照旧保留（一次性翻牌 + 哨兵），本行只是最后一道强制。
    this.settings.autoUpdate = true;
    // 插件安装目录的唯一来源（core/plugin-path）：目录名由用户决定（`bz` / `包仔` / `bz-test`
    // 都可能），写死 `plugins/bz` 会让下载落位与读取位置双双错到不存在的目录。
    // manifest.dir 是 Obsidian 记录的、当前真正加载的那份插件的相对路径。
    setPluginRelDir(this.manifest?.dir || null);
    // 小橘域开关的运行时基线（ADR-0254）：启动这一刻以盘上值为准，之后每次 saveSettings 比对
    this.smartcatDomainOn = this.settings.smartcatEnabled !== false;
    setApp(this.app);
    // 移动端没有 Node：工具坞默认那条 `window.require('fs')` 读链整条是断的，
    // 声明 / 参数值 / 运行记录 / 展示板一个都读不到（面板只剩登记项的 id 与路径）。
    // 工具目录就在 vault 里，挂上 adapter 读桥（只读、预取到内存）就能看 —— 不能跑，
    // 但「看」是移动端的全部用途（2026-10-20 用户点名：手机上无法查看静态数据）。
    if (Platform.isMobile) installVaultFs(this.app);
    // AI 设置注入（Q3 的 _q3Settings 语义 → 插件设置）
    setAISettingsProvider(() => this.settings);
    resetAIProviderCache();
    // 通用设置访问器（各域经 getSettings 读取）
    setSettingsProvider(() => this.settings);
    // 设置面板打开通道：各域「打开设置」按钮（core/folder-setup 等）经此进来，
    // core 不必 import 面板本体——保持 onload 轻量。
    setSettingsPanelOpener((domainId, anchorKey) => openSettingsPanel(this.app, domainId, anchorKey));
    // 数据目录初值（2026-10-29：缺省从 vault 根的 CONFIG/STORAGE 搬到 <插件目录>/storage）：
    // 只在 data.json 里还没有 storagePath 时写一次（新库）；已有值的库一律不动，不复制不搬运。
    // 必须排在 initDock 之前 —— 登记表路径就是从数据目录推出来的。
    const storageDirBootstrapped = await bootstrapStorageDir(this.app, this.settings);
    // 设置保存通道（域设置弹窗写回后持久化）
    setSettingsSaver(() => this.saveSettings());
    // 工具坞（契约 v2）：登记表住数据目录的 `dock.json`，一切都是现读，没有缓存要预热。
    await initDock();
    // 迁移落盘（读旧写新删旧的「删旧」一步）刻意排在 loadDockStore 之后：种子先落进
    // dock.json、再删旧键落盘设置 —— 反过来的话（saveSettings 与种子写入并发竞速），
    // 「设置已存下去（旧键没了）但种子没写成」之间崩溃一次，登记表与台账就静默丢失
    if (
      memoKeysMigrated ||
      autoLinkMigrated ||
      retiredAIKeysMigrated ||
      retiredSortKeyMigrated ||
      minScoreScaleMigrated ||
      retiredSecondBrainKeysMigrated ||
      retiredJevKeysMigrated ||
      asrKeysMigrated ||
      externalToolKeysMigrated ||
      diaryTypesMigrated ||
      diaryFormatMigrated ||
      autoUpdateMigrated ||
      storageDirBootstrapped
    ) {
      void this.saveSettings().catch((e) => console.error('[bz] 设置键迁移落盘失败:', e));
    }
    // 移动端远程地址自动跟随本机 IP（issue 424/ADR-0184；原 issue 423 只补空值）：桌面端启动时
    // 探测本机局域网 IP，插件自己写下的旧值随 IP 漂移刷新（手机端读同步值，自身探测不到电脑 IP）；
    // 人填值（指向他机的地址）与探测不到两种情况一律不动，静默无提示。
    ensureRemoteOllamaUrl();
    // 日记本目录常量（diary/config 内部跨域解析影视/书库目录）
    applyDiarySettingsToRuntime(this.settings);
    // 域事件总线地基：全插件唯一 vault 订阅点挂载（registerEvent 保证插件卸载时 Obsidian 自动清理引用）
    attachObsidianAdapter(this.app, (ref) => this.registerEvent(ref as any));
    initUsage(String(this.manifest?.version || ''), {
      reader: () => probeReaderUsage(this.app),
      review: () => probeReviewUsage(this.app),
      companions: () => probeCompanions(this.app),
      flags: () => ({
        guideDone: this.settings?.setupDone === true,
        updateAuto: this.settings?.autoUpdate === true,
      }),
    });

    // 知识盒对外最小门面（ADR-0215）：外部插件（fork-weave / bz-reader）经 getPlugin('bz') 取实例后
    // 调名词/段落录入与文献预览；不挂 window 全局、不新增命令与设置。同步赋值既有导出的函数引用即可
    // （knowledge 域懒初始化在两函数内部 ensureKnowledge，与命令入口完全同款）。
    this.knowledge = {
      openTermNote,
      openPassageNote,
      isFolderReady: () => !needsFolderKey('knowledge', 'knowledgeDirectory'),
      /* 包一层而不是直接挂引用：openKnowledgePreview 的首参是 app（域内签名），
         门面按外部口径只收 path，别让调用方去猜 bz 的内部形状。 */
      openPreview: (path: string) => openKnowledgePreview(this.app, path),
      /* 图版录入：包一层注入 app（域内签名首参是 app），外部只传图片与回调。
         onCreated 有回调时 bz 不自动打开新笔记，正好不打断阅读。 */
      openImageNote: (opts) => openImageNote(this.app, opts),
    };

    // 剪藏本门面（剪藏成书）：与知识盒/AI 门面同一套跨插件约定。只新增一层窄口，
    // 剪藏本自己的 UI、写队列、数据结构都不动。
    this.clipbook = createClipbookFacadeHost();

    // ESC 全局管理器重挂入口（N1）：escManager 是模块 IIFE 单例，禁用→再启用不重新求值，
    // destroy 只软关不清层——onload 每次恢复 ESC 处理（首次调用复位缺省旗标，幂等）
    escManager.arm();

    // 移动端可视视口高度（issue 266）：把 visualViewport.height 写进 --bz-vvh，
    // 让移动端真全屏面板（.bz-panel-mtop）随软键盘收缩，底部输入条不再被键盘压住。
    // 桌面端无害（媒体查询不命中）；卸载时 onunload 解绑。
    bindMobileViewport();

    // 移动端：先把登记表与工具那几份文件预取进内存 —— 面板与设置页的读链都是同步的，
    // 没有这一遍它们只能看到「读不到」。
    // 注意它**自己**去读登记表：手机上那一刻内存里还什么都没有，指望调用方先 readToolEntries()
    // 是个死循环（要读登记表才知道预取谁，而登记表本身还没预取）。
    if (Platform.isMobile) await primeVaultFs(this.app);

    // 命令裸注册（ADR-0004：app.commands.addCommand 原样 id 注册——plugin.addCommand 会被 Obsidian 自动加插件前缀，主页.js 等外部裸 id 调用会失效）
    // 「用过 bz」的信号就在这里打（2026-11-02）：升级提示只等第一次打开任意 bz 界面，
    // 命令是绝大多数入口，ribbon 另行包装。
    for (const c of COMMANDS) {
      // 域开关（ADR-0254）：小橘关着时整组不注册——命令面板里连名字都不出现
      if (!this.smartcatDomainOn && isSmartcatCommand(c.id)) continue;
      // 复习域已由独立插件 bz review 接管：整组不注册（命令表本身不动，开关见 core/retired-domains）
      if (isRetiredReviewCommand(c.id)) continue;
      (this.app as any).commands.addCommand({
        id: c.id,
        name: cmdName(c.name),
        icon: c.icon,
        callback: this.withNoteHook(c.callback, c.id),
      });
      this.registeredCommandIds.push(c.id);
    }

    // 已登记工具的直达运行命令（bz-dock-run-<工具id>；ADR-0235 原列「缓做」，后拍板补上）：
    // 每个启用的工具注册一条、可挂快捷键，不打开面板直接跑（门槛与面板同口径，见 dock 域
    // runToolDirect；未信任时命令里弹既有信任确认，D7 语义不变）。登记在这里读的是启动
    // 快照 —— 之后导入 / 移除 / 停用的工具**重启后生效**：Obsidian 命令表没有安全的运行时
    // 增删口子，为「改完立刻生效」开动态注册的复杂度不值得。
    for (const entry of readToolEntries()) {
      if (entry.enabled === false) continue; // 停用的不注册（命令面板里也不出现）
      const cmdId = `bz-dock-run-${entry.id}`;
      (this.app as any).commands.addCommand({
        id: cmdId,
        name: cmdName(`运行工具：${dockToolLabel(entry)}`),
        icon: DOMAIN_ICONS.dock,
        callback: this.withNoteHook(() => void runToolDirect(getApp(), entry.id), cmdId),
      });
      this.registeredCommandIds.push(cmdId); // 卸载随 registeredCommandIds 一并摘除
    }

    // 附件搬移：文件右键菜单入口（md 笔记 →「搬移此笔记附件」，与命令同链路）
    ensureAttachFileMenu(this);

    // ribbon 主入口：备忘录 + 日记本 + 内容首页（diary = ADR-0115 回忆墙升格，命令直挂不启动即 init）
    // 不走命令表，所以「用过 bz」的信号在这几处单独打（工具坞那颗在下面的状态栏回调里）
    // 2026-12-10：用户点名在功能区补一颗内容首页——排在原有两颗之后，不动既有主入口顺序
    this.addRibbonIcon('check-square', '备忘录', this.withNoteHook(() => openMemoPanel(this.app), 'bz-memo-open'));
    this.addRibbonIcon('notebook-pen', '日记本', this.withNoteHook(() => openDiary(getApp()), 'bz-diary-open'));
    const homeRibbon = this.addRibbonIcon(DOMAIN_ICONS.home, '内容首页', this.withNoteHook(() => openHome(getApp()), 'bz-home-open'));
    // 接管后这颗图标就是 bz home 面板的开关：先点后关的 pointerdown 不能让 bz home
    // 先把自己的 pop 收掉，否则它再判断「开没开」时永远是没开，面板就被钉在打开状态。
    homeRibbon?.setAttribute('data-bz-home-trigger', '1');

    // 番茄钟状态栏（ticket 29：常驻倒计时，点击打开弹窗）
    mountPomodoroStatusBar(this.addStatusBarItem(), this.app);

    // 保险库状态栏（补丁2：锁状态提示，点击打开面板；解锁态由 encrypt Controller 接管刷新）
    mountEncryptStatusBar(this.addStatusBarItem());

    // 工具坞状态栏：面板没开也看得见「有工具在跑」，点击打开面板
    mountDockStatusBar(this.addStatusBarItem(), this.withNoteHook(() => openDock(getApp()), 'bz-dock-open'));

    // 设置页
    this.addSettingTab(new BzSettingTab(this.app, this));

    // 测试合集（开发工作流，ADR-0276）：仅测试库构建（__BZ_DEV__ define）注册；
    // false 时动态 import 分支被摇树，发布版零残留。typeof 守卫兼容无 define 的测试环境。
    if (typeof __BZ_DEV__ !== 'undefined' && __BZ_DEV__) {
      void import('./core/dev-flows').then((m) => {
        m.registerDevFlows(this);
        // 数据目录放了 debug-flow.json 就开机自动把那条流程跑一遍（演示用，不用点）
        this.app.workspace.onLayoutReady(() => m.autoStartDevFlow(this, storageDir()));
      });
    }

    // 事件常驻域按设置开关注册（懒加载架构）
    this.app.workspace.onLayoutReady(() => {
      // C13：布局就绪回调不随插件卸载摘除——启动窗口期内禁用插件时此处必须短路，
      // 否则备忘录自动弹出/剪藏摘要/复习监听/小橘等全部幽灵初始化且无卸载路径
      if (this.unloaded) return;
      // 首次引导是这次启动的第一个界面（2026-10-29 用户要求：先引导，不先开别的页面）。
      // 判据同步算（core/setup-state，零依赖），所以下面每个「启动就自动开面板」的动作
      // 这一拍都能被压住；引导走完点「开始使用」再由 onFinish 打开首页。
      // 移动端不弹引导（openSetupWizard 直接劝退）→ 也就不存在「先弹它」这回事，别误压备忘录。
      const needSetup =
        !isMobileEnv() && !setupAlreadyDone(this.settings, vaultBasePathOf(this.app), setupDoneSaved);
      // 升级提示只「上膛」不弹（2026-11-02 用户拍板：第一次打开 bz 任意界面才弹）。
      // 真正的判定与记录在 armChangelogNote / noteBzUsed / showChangelogNote 里。
      this.armChangelogNote();
      // 在线数据（群号 / 公告）开机拉一次；失败保留缓存，不打扰用户
      void refreshBzrData();
      // 备忘录提醒后台：启动自动弹出 + 打开笔记提醒（落点=备忘录面板；设置键 autoPopupOnStart/openNoteReminder）。
      // 要弹引导时只跳过「启动自动弹出」——事件监听照挂，引导背后不该先蹦出一个备忘录面板。
      ensureMemoReminders(this.app, { skipStartPopup: needSetup });
      // 开发辅助（ADR-0276）：测试库数据目录放了 debug-open.json 就开机直达该命令；
      // 首次引导在场时先让它说话，不抢（正常库没有这个文件，零行为差）。
      if (!needSetup) devAutoOpen(getApp(), storageDir());
      if (this.settings.autoSummaryEnabled) ensureAutoSummary(this.app);
      // 引用同步无条件常驻（issue 187：原 aiAgentEnabled 开关随旧 AIAgent 退役——
      // 备忘录/收藏本笔记 rename/delete 引用同步是数据完整性功能，不设开关）
      ensureFileSync(this.app);
      // 皮肤包本地缓存（ADR-0199）：**不等**下面那 15 秒——先用已下载的皮肤起效，
      // 否则用户上次选的远端皮肤会在每次重启的头十几秒里回落首套（像「皮肤被重置」）
      void loadLocalSkinPack(getApp());
      // 自动更新整趟（2026-12-03，ADR-0305）：bz 本体 + bz reader / review / bill
      // 最多 24 小时跑一次（本地缓存），桌面端与移动端同口径；手动入口一律现查。
      // 启动 15s 后静默跑；有新版才弹通知，失败不吵。
      // after = 插件本体之后的在线资源链（ADR-0203）：必须**串在自更新之后**——皮肤版本区间
      // 校验吃 manifest 版本号。顺序：拉清单 → 皮肤下架清理与就绪注入 → 自动更新
      //（日志 → 工具包 → 手册与索引 → 皮肤，见 core/auto-assets）；失败静默等下次启动。
      // 缓存跳过整趟时，这段资源维护仍每启动跑一次（24 小时只管版本检查）。
      scheduleUpdatePass(getApp, () => this.unloaded, async () => {
        let manifest: Parameters<typeof applySkinManifest>[1] | null = null;
        try {
          const fetched = await refreshManifest(getApp());
          manifest = fetched.manifest;
          await applySkinManifest(getApp(), manifest, fetched.previous);
        } catch (e) {
          console.warn('[bz] 下载清单拉取失败（已静默，等下次启动/手动重试）:', (e as Error)?.message || e);
        }
        // 自动更新开着时，插件本体之外的东西也一起跟上（2026-11-01 用户拍板：全部在线资源都要，
        // 顺序为 更新日志 → 工具包 → 手册与索引 → 皮肤）。清单复用上一段已拉的那份——
        // 上一段没拉到时（离线）本轮就不做：同一趟启动再撞一次同样的墙只是白等。
        if (manifest) {
          try {
            await autoUpdateAssets(getApp(), manifest);
          } catch (e) {
            console.warn('[bz] 自动更新在线资源失败（已静默）:', (e as Error)?.message || e);
          }
        }
      });
      // 知识盒/剪藏本引用同步无条件常驻（issue 336 / ADR-0149：knowledge.json、clipbook.json
      // 路径 file-sync + 卡片 source 断链摘除——同属数据完整性功能，不设开关）
      ensureKnowledgeFileSync(this.app);
      ensureClipbookFileSync(this.app);
      // 第二大脑（2026-09-12 拍板）：启用开关退役 → 启动即无条件自动加载（原懒加载分支已删）
      ensureSecondBrainOnReady(this.app, () => this.unloaded);
      // 复习计划：已由独立插件 bz review 接管（2026-12-11）——退役开关关着时不常驻启动，
      // 文件树不染色、不轮询到期、不弹提醒。开关恢复后原逻辑照旧生效。
      if (!REVIEW_DOMAIN_RETIRED && this.settings.enableAutoNotify !== false) void ensureReview(this.app);
      // 番茄钟：启动即恢复（load+recover，正在倒计时则后台继续/按设置自动弹窗）
      void ensurePomodoro(this.app);
      // 聚合讯自动抓取（issue 302 / ADR-0128）：启动延迟一拍后台抓一轮（间隔判定在 fetcher 内）
      setTimeout(() => { if (!this.unloaded) void maybeFetchNews(); }, 0);
      // 游戏库启动静默同步（2026-11-02 用户点版）：首页时间线里那条「玩了 X」读的是游戏笔记的
      // `最后游玩`，不开游戏库就永远是旧的。
      // 时机 = 首屏空闲（`requestIdleCallback`，拿不到就 8 秒兜底）：这趟要先读一遍全库笔记的
      // 属性（走 metadataCache，不读盘，成本不高），但启动头几秒正是 Obsidian 自己建索引的时候，
      // 没必要插队；也顺便避开皮肤包 / 自更新 / 新闻那口气。
      // 全套闸门在 startupSyncGameshelf 内（目录未配 / 自动同步关 / 未填密钥一律不动），
      // 30 分钟间隔门照旧；卸载旗标照传（C13），启动窗口内被禁用就不再发请求。
      const kickGameshelfSync = (): void => { if (!this.unloaded) startupSyncGameshelf(getApp()); };
      const idleHost = window as unknown as {
        requestIdleCallback?: (cb: () => void, opts?: { timeout?: number }) => number;
      };
      if (typeof idleHost.requestIdleCallback === 'function') {
        idleHost.requestIdleCallback(kickGameshelfSync, { timeout: 8000 });
      } else {
        setTimeout(kickGameshelfSync, 8000);
      }
      // 小橘：启动即挂载（ADR-0254 域总闸；桌面宠物常驻）
      if (this.smartcatDomainOn) void ensureSmartCat(this.app);
      // 日记本后台预热（②）：延迟一拍到空闲只读数据填缓存、不建 DOM（ADR-0003 兼容），
      // 首开日记本命中缓存秒开；四目录任一 md 变更经 domain-bus 事件自动失效。禁用插件时不预热（C13）。
      prewarmDiary(this.app, () => this.unloaded);
      // 内容首页后台预热（2026-11-15）：同样只填数据缓存、不建面板；首开省掉一遍全库采集，
      // 重开则靠域事件 / 跨天 / 5 分钟兜底判断要不要回源。禁用插件时不预热（C13）。
      prewarmHome(this.app, () => this.unloaded);
      // 工具坞调度（ADR-0236）：就绪后延迟首跑、之后轮询兜到点触发；只在桌面端起。
      // 传卸载旗标进去 —— 插件禁用后到点的定时器必须短路，不能幽灵运行（同 C13）。
      startDockScheduler(this.app, () => this.unloaded);
      // 首次引导（core/setup-wizard）：干净机器上「插件能打开」和「插件能用」是两件事——
      // 缺 Node、缺工具包时功能会静默失效，与其让人自己去报错里猜，不如开局一次补齐。
      // **不延迟、就是这次启动的第一个界面**（2026-10-29 用户要求）：原先那 3 秒是怕抢焦点，
      // 代价是用户先看到别的页面再被引导盖住——顺序反了。判据已在上面同步算好（needSetup），
      // 走完（点「开始使用」或「以后再说」）就打开首页，不留空窗。
      if (needSetup) {
        void import('./core/setup-wizard').then((m) => {
          if (this.unloaded) return;
          m.openSetupWizard(getApp(), {
            firstRun: true,
            onFinish: () => {
              if (this.unloaded) return;
              openHome(getApp());
            },
          });
        });
      }
    });
  }

  async onunload() {
    // C13：先置卸载旗标，短路尚未触发的 onLayoutReady 回调 / 延迟初始化定时器
    this.unloaded = true;
    // 工具坞「关闭 Obsidian 时」这条触发的前半截：只留一枚脉冲（同步写），
    // 真正跑由下一拍（Obsidian 关着时是值守进程）兑现 —— 这里起进程活不过宿主退出。
    markDockExit();
    // 移动端视口监听解绑 + --bz-vvh 清理（issue 266；连带卸掉 document 级监听）
    unbindMobileViewport();
    // 统一右键菜单/长按抽屉浮层先收口（fix(main)：卸载接线补全）
    closeItemMenu();
    // 全局浮层收口（N2）：设置弹窗/模型选择器/路径选择器/灯箱均导出幂等 close——
    // 禁用时若开着，遮罩残留且灯箱滚动锁留在 body（未打开时调用为安全 no-op）
    closeSettingsModal();
    closeModelPicker();
    closePathPicker();
    closeLightbox();
    // uiModal 存活收口（M13/A1）：编辑器/添加场景等组件库弹窗的登记表统一关——
    // 禁用插件后遮罩残留且 ESC 已被下方 escManager.destroy 短路（未打开时 no-op）
    closeAllModals();
    // 自建 overlay 存活收口（CB10/A1）：UP/RSS 管理等 createOverlay 弹窗的登记表统一关——
    // closeAllModals 只管 uiModal 面，自建遮罩在此兜底（未打开时 no-op）
    closeAllOverlays();
    // 通用全屏（2026-11-10）：摘类 + 清 ESC 层状态，避免卸载后残留全屏几何
    unloadGlobalFullscreen();
    // toast 卸载清理（UX 整改 l2-toast）：清空通知容器 DOM + 存活/去重状态
    cleanupNotices();
    // 清理裸注册命令（统一 bz- 前缀，必须显式 removeCommand）
    for (const id of this.registeredCommandIds) {
      try {
        (this.app as any).commands.removeCommand(id);
      } catch (e) {
        /* 命令可能已被移除 */
      }
    }
    escManager.destroy();
    unmountPomodoroStatusBar();
    unmountEncryptStatusBar();
    unmountDockStatusBar();
    unloadPomodoro();
    unloadMemo();
    unloadFileSync();
    // 知识盒/剪藏本引用同步收口（issue 336：退订域事件 + 清去抖定时器）
    unloadKnowledgeFileSync();
    unloadClipbookFileSync();
    unloadHome();
    unloadEncrypt();
    unloadPasswordVault();
    unloadSmartCat();
    // 设置面板（ADR-0080：DOM 清理 + esc 注销）
    unloadSettingsPanel();
    // 数据体检（checkup 域，D4：作废在途体检 + 面板 DOM 清理 + esc 注销）
    unloadDataCheckup();
    // 工具坞（dock 域，ADR-0235 + ADR-0236：调度器先停机（清定时器 + 复位会话态）——
    // 先于 unloadDock，免得停表前又 tick 一轮去碰已拆的面板；再清面板 DOM + esc 注销 + 会话态复位）
    stopDockScheduler();
    unloadDock();
    // 第二大脑：窄窗/抽屉 DOM、5s 防抖定时器、DeepSeek 服务、模块单例复位（ticket 107 补接线——
    // 原先 unloadSecondBrain 导出但从未被调用，禁用插件后残留窗体且防抖 refresh 仍会触发）
    unloadSecondBrain();
    // 各域卸载清理补全（fix(main)：unload 函数均不内部触发 ensure，可无条件调用；
    // 未初始化域调用为幂等空清理，不引起无谓装载）
    // 日记本（diary 域，ADR-0115）：面板 DOM 清理 + 模块单例复位
    unloadDiary();
    unloadBelongings();
    unloadFavorites();
    // 脸谱本（people 域，issue 435）：面板 overlay 摘除 + ESC 层注销
    unloadPeople();
    unloadReview();
    unloadCinema();
    // 游戏库（gameshelf 域：面板 DOM + 模块单例复位）
    unloadGameshelf();
    // 书架墙（bookshelf 域：面板 DOM + 模块单例复位）
    unloadBookshelf();
    unloadReadingReport();
    // 剪藏本融合域（ADR-0082）：卸载统一面板；旧 news/clipping 已无独立挂载
    unloadClipbook();
    unloadAutoSummary();
    // 文献盒（ADR-0072 迁出：面板 DOM + 模块单例复位）
    unloadKnowledge();
    // 对外门面摘除（ADR-0215）：实例属性置空，外部 typeof 守卫随即探测失败
    this.knowledge = null;
    this.clipbook = null;
    // 挂载树白板（issues 317/319）：自绘遮罩/大窗直接挂 body，禁用插件时必须摘干净
    destroyMountTree();
    // 域事件总线收口：摘除 vault 订阅点 + 清空全部域事件订阅（总线为进程内单例，随插件卸载全量清空）
    detachObsidianAdapter();
    clearDomainEvents();
    // C14：在途确认框（flow-dialog）先按取消语义结算再清 DOM——原先硬删遮罩不走 settle，
    // 未决 Promise 永久悬挂，等确认结果的后续操作静默终止
    cancelActiveFlowDialog();
    // 日记本写链路弹窗 DOM 清理（写日记弹窗 / 滚轮时间选择器挂 body 的浮层）
    const diaryIds = [
      'add-diary-mask',
      'add-diary-popup',
      'unified-datetime-picker-mask',
      '__shared_confirm_mask__',
    ];
    for (const id of diaryIds) {
      const el = document.getElementById(id);
      if (el) el.remove();
    }
    // 卸载兜底（UX 整改 l2）：异步尾任务禁用前若 notify 重建过通知容器，此处再次清理
    cleanupNotices();
    await disposeUsage();
  }

  async saveSettings() {
    // 小橘域开关（ADR-0254）：拨动即落运行时——关就卸实例撤命令、开就补命令并立刻挂载，
    // 不用重载插件。比对放在落盘之前：saveData 失败也照样把运行时拨到位（内存值已是用户的意图）。
    const smartcatOn = this.settings.smartcatEnabled !== false;
    if (smartcatOn !== this.smartcatDomainOn) {
      this.smartcatDomainOn = smartcatOn;
      this.applySmartcatDomain(smartcatOn);
    }
    // C15：落盘串行化——并发调用（连拨开关/域设置弹窗连写）经 promise 链排队写入，
    // 防 saveData 并发写 data.json 交错（历史上有并发写损坏先例）；失败不断链
    const run = this.saveQueue
      .then(() => this.saveData(this.settings))
      .then(() => {
        // 设置变更后重置 AI provider 缓存：DeepSeek key/服务商改动立即生效（AI 消费方）
        resetAIProviderCache();
      });
    this.saveQueue = run.catch(() => undefined);
    await run;
  }

  /** 小橘域开关落到运行时（ADR-0254）。命令表增删用的是卸载路径早就在用的同一对 API
   *  （addCommand / removeCommand）；同 id 重新注册会恢复命令本身，但用户给它绑的快捷键
   *  在命令被撤期间一并失效——这是「关掉整个域」必须付的代价，域开着时不发生。 */
  private applySmartcatDomain(on: boolean): void {
    const commands = (this.app as any).commands;
    for (const c of COMMANDS) {
      if (!isSmartcatCommand(c.id)) continue;
      if (on) {
        commands.addCommand({
          id: c.id,
          name: cmdName(c.name),
          icon: c.icon,
          callback: this.withNoteHook(c.callback, c.id),
        });
        if (!this.registeredCommandIds.includes(c.id)) this.registeredCommandIds.push(c.id);
      } else {
        try {
          commands.removeCommand(c.id);
        } catch (e) {
          /* 命令可能已被移除 */
        }
        this.registeredCommandIds = this.registeredCommandIds.filter((id) => id !== c.id);
      }
    }
    if (on) void ensureSmartCat(this.app);
    else unloadSmartCat();
  }

  /** 升级提示「上膛」（2026-11-02，精简版）。
   *
   *  判据只有一条：`settings.changelogSeenVersion` 比 `manifest.version` 旧 = 升级过 → 上膛，
   *  等用户**第一次打开 bz 任意界面**（noteBzUsed）时才弹一次小窗。启动本身不弹任何东西。
   *  - data.json 本来就不存在（`settingsFileExisted` 为假）= 真新装：只记账不弹；
   *  - data.json 存在、seen 为空 = 本功能上线前的老库：当作升级，上膛一次——
   *    这一版正好是「老用户该看到的那次更新」；
   *  - 降级 / 回滚（current < seen）：只记账不弹。
   *  上膛只是内存标记，不落盘：没弹成就下次启动再来，落盘由 showChangelogNote 负责。 */
  private armChangelogNote(): void {
    const current = String(this.manifest?.version || '');
    if (!current) return;
    if (!this.settingsFileExisted) {
      void this.markChangelogSeen(current);
      return;
    }
    const seen = String(this.settings.changelogSeenVersion || '');
    const cmp = seen ? compareVersions(current, seen) : 1; // seen 为空 = 老库，算升级
    if (cmp > 0) this.pendingNoteVersion = current;
    else if (cmp < 0) void this.markChangelogSeen(current); // 降级：记账，不打扰
  }

  /** 「用过 bz」的信号：命令 / ribbon / 状态栏入口都先打这个点再干活。
   *  只在有待弹版本时生效，且取走即清空（同一次会话内绝不弹第二次）。 */
  private noteBzUsed(): void {
    const version = this.pendingNoteVersion;
    if (!version) {
      void maybeShowAnnouncement();
      return;
    }
    this.pendingNoteVersion = null;
    void this.showChangelogNote(version).then(() => maybeShowAnnouncement());
  }

  /** 命令回调的包装（含小橘域重注册那条路径，三处用法一致） */
  private withNoteHook(fn: () => void, commandId?: string): () => void {
    return () => {
      this.noteBzUsed();
      if (commandId) trackCommand(commandId);
      fn();
    };
  }

  /**
   * 弹「本次更新」小窗。数据是**内置**的（core/changelog-data）：不下载远端日志，
   * 也就不存在「远端没跟上、弹了上一版内容」这回事。
   *  - 小窗里列**内置的全部版本**（最新展开、更早的折叠，用户自己点开）——
   *    跨版本更新的用户不会被吞掉中间几版，也不必去猜他跨了几版；
   *  - 内置数据里没有当前这一版（发版漏加）/ 三段全空 → 记账，不弹空窗；
   *  - **先记账、写成功才弹**：写不进去就这次不弹、下次启动再试——绝不出现
   *    「弹了但没记住 → 每次启动都弹」的死循环。
   */
  private async showChangelogNote(version: string): Promise<void> {
    // 单飞闸：同一 tick 里多个入口各调一次（连点/多窗口入口），都会在 await loadData 处
    // 读到同一个旧 seen，于是各弹一个窗——真环境实测会叠出两层遮罩。这里只放一个进去。
    if (this.changelogNoteBusy) return;
    this.changelogNoteBusy = true;
    try {
      // 两个 Obsidian 窗口各持一份启动时读的旧 seen，都会上膛。弹之前重新读一次盘：
      // 另一个窗口已经写过 = 它已经弹过，这边就安静退出。只多一次 loadData，不引入任何新文件。
      try {
        const disk = (await this.loadData()) as { changelogSeenVersion?: string } | null;
        const diskSeen = String(disk?.changelogSeenVersion || '');
        if (diskSeen && compareVersions(diskSeen, version) >= 0) return;
      } catch {
        /* 读不到就按内存里的判断走 */
      }

      const release = pickReleaseFor(CHANGELOG_RELEASES, version);
      if (!release || releaseEntryCount(release) === 0) {
        if (!release) {
          console.warn(`[bz] 更新提示：内置日志里没有 v${version} 这一版（发版时漏加了？），本次不弹`);
        }
        await this.markChangelogSeen(version);
        return;
      }
      if (!(await this.markChangelogSeen(version))) return;
      const note = await import('./settings-panel/changelog-note');
      note.openChangelogNote(CHANGELOG_RELEASES, version);
    } finally {
      this.changelogNoteBusy = false;
    }
  }

  /** 记下「这一版的提示已经给过了」并落盘；返回是否写成功 */
  private async markChangelogSeen(version: string): Promise<boolean> {
    this.settings.changelogSeenVersion = version;
    try {
      await this.saveSettings();
      return true;
    } catch (e) {
      console.error('[bz] 更新日志版本记录落盘失败:', e);
      return false;
    }
  }
}

/** 第二大脑在布局就绪后初始化（按设置开关；ticket 103 原闪念懒加载换线） */
function ensureSecondBrainOnReady(app: any, isUnloaded: () => boolean) {
  // 延迟到 onLayoutReady 之后的事件循环，避免 onload 时序问题
  setTimeout(() => {
    // C13：插件已卸载（setTimeout 到点晚于 onunload）→ 不再幽灵初始化
    if (isUnloaded()) return;
    // 动态引入避免循环依赖；第二大脑自身懒加载
    import('./secondbrain').then((m) => m.ensureSecondBrain(app));
  }, 0);
}

// ===== 设置页（issue 345：原生设置页不再平铺设置项，只留一个「打开设置面板」按钮——
// 全部设置已聚合 settings-panel 面板；原 ADR-0009 单页平铺与本页退役，mainSettingsSchema
// 聚合器仍留在 core/settings-main-schema 供测试与文案 lint 全量断言）=====

export class BzSettingTab extends PluginSettingTab {
  plugin: BzPlugin;

  constructor(app: any, plugin: BzPlugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  display() {
    const { containerEl } = this;
    containerEl.empty();
    new Setting(containerEl)
      .setName('打开设置面板')
      .setDesc('点下面的按钮，在 bz 设置面板里打开——全部设置（AI、数据存储路径、通知、各域）都集中在那里')
      .addButton((btn) =>
        btn.setButtonText('打开设置面板').setCta().onClick(() =>
          // 宿主设置 Modal 不收起会攥着焦点：移动端输入全跑进它自己的搜索框（iPad 可见，
          // iPhone / 安卓干脆输不进）。先收宿主，等它真离场再开面板。
          afterHostSettingsClosed(this.plugin.app, containerEl, () => openSettingsPanel(this.plugin.app))
        )
      );
  }
}

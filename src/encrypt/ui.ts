/**
 * 统一保险库 UI（encrypt 域；ADR-0085 合并保险库 × 保险库，ADR-0158 密码资产视图退役）
 * 主面板 = 保险库三栏工作台（P1 资产档案库视觉）：
 *   - 左栏资产导航：品牌印章 + 概览 + 加密笔记（分类色计数）+ 体检状态 + 立即上锁
 *   - 中栏列表 / 右栏详情：加密笔记（预览/还原/删除）、加密日记（预览/还原回日记/复制正文/
 *     彻底销毁）；概览 = hero 计数 + 统计卡 + 最近 + 体检摘要；密码资产 UI 归 password-vault 域
 *   - 移动端：恒真全屏 + 底部资产 tab + 详情页
 * 数据：SafeManager 单例（各类资产同一 manifest）+ PasswordVaultDataManager（仅数据层：
 * 解锁屏统计快照与上锁清缓存，无视图）。
 * 解锁弹窗（showPasswordDialog）、压缩预览窗、体检弹窗、加锁当前笔记协调均保留于此。
 */
import { MarkdownRenderer, Component } from 'obsidian';
import { notice, notify, notifyActionError } from '../core/notice';
import { t } from '../i18n';
import { bindMaskDismiss } from '../core/mask-dismiss';
import type { NoticeHandle } from '../core/notice';
import { getApp } from '../core/app';
import { escManager, registerPanelEsc, unregisterPanelEsc } from '../core/esc-manager';
import { trapPanelFocus } from '../core/ui/focus-trap';
import { openFlowDialog, cancelActiveFlowDialog } from '../core/flow-dialog';
import { createOverlay, topifyZ } from '../core/dom';
import {
  attachItemActions,
  openItemMenu,
  openItemSheet,
  registerSheetCompanion,
  unregisterSheetCompanion,
  type ItemAction,
  type ItemActionsOptions,
} from '../core/item-actions';
import {  debounce, escapeHtml, formatRelativeTime , cancelClipboardClear, copySensitiveWithFallback } from '../core/utils';
import { uiEmpty, uiProgress, mountIcons, uiResizable } from '../core/ui';
import { isMobileEnv } from '../core/mobile';
import { tryGetSettings, getSettings, saveSettings, panelSizePersist } from '../core/settings-provider';
import { openSettingsModal } from '../core/settings-modal';
import { makeReloadWarnOnce, numStrBinding } from '../core/settings-common';
import type { SettingsSchema } from '../core/settings-schema';
import { SafeManager, ENCRYPT_UNLOCK_CHANGED_CHANNEL, base64ToBytes, bytesToBase64, type SafeNote, type SafeAttachment, type HealthReport, type HealthItem, type LockAttachmentInput } from './data';
import { onDomainEvent } from '../core/domain-bus';
import { compressImage, videoFrame } from './preview';
import { PasswordVaultDataManager } from '../password-vault/data';
import { overviewHTML, noteRowHTML, noteDetailHTML, statusbarHtml, type VaultAsset, type OverviewStats, vIc } from './vault-assets-view';
import { uiLockScreen } from '../core/ui/lock-screen';
import { uiSetupScreen } from '../core/ui/setup-screen';
import type { LockScreenKind, LockScreenStat } from '../core/ui/lock-screen';
import { readLockStats, writeLockStats } from '../core/lock-stats';
import {
  motionArmBoot, motionArmSwitch, motionArmSearch,
  motionRendered, motionPanelIn, motionPanelCollapse, motionLockSealing,
  motionLockScreenIn, motionUnlockBurst, motionRejectShake,
  motionPreviewIn, motionRevealBody, motionOriginalFlash,
  motionHealthIn, motionScanStart, motionScanStop, motionReportIn, motionFindRowIn,
  motionStatusbarSpin, motionTeardown,
} from './motion';

/** 预览窗 Markdown 渲染超时（默认 3000ms；挂起降级用例注入短值，不必真等 3 秒——
 *  沿用 __set*ForTests 注入口径） */
export let PREVIEW_RENDER_TIMEOUT_MS = 3000;
export function __setPreviewRenderTimeoutMsForTests(ms: number): void {
  PREVIEW_RENDER_TIMEOUT_MS = ms;
}

/**
 * 解锁屏四域口径（结构同源，内容与统计按域注入；ADR-0002：共享壳在 core，语义在数据域）
 * 模块常量（T15 降级：无外部消费，不再导出——解锁屏语义只归本域 showPasswordDialog）。
 * 统计口径：
 *   - vault：笔记条目 / 随库附件 / 附件密文（正文 .enc 大小清单未记，故只统计附件镜像）
 *   - password-vault：平台 / 口令条目 / 收藏
 *   - diary：加密条目 / 随库附件 / 附件密文
 *   - people（issue 482）：联系人 / 随记录附件 / 附件密文（附件 = 头像；清单级计数，不解密正文）
 */
const LOCK_KIND_META: Record<
  LockScreenKind,
  { icon: 'shield' | 'key' | 'lock' | 'contact'; title: string; sub: string; action: string; stats: LockScreenStat[] }
> = {
  vault: {
    icon: 'shield',
    title: '保险库已上锁',
    sub: '解锁前，笔记正文与附件均以密文保存',
    action: '解锁',
    stats: [
      { num: '—', label: '笔记条目' },
      { num: '—', label: '随库附件' },
      { num: '—', label: '附件密文' },
    ],
  },
  'password-vault': {
    icon: 'key',
    title: '密码本已上锁',
    sub: '解锁前，平台与口令均以密文保存',
    action: '解锁',
    stats: [
      { num: '—', label: '平台' },
      { num: '—', label: '口令条目' },
      { num: '—', label: '收藏' },
    ],
  },
  diary: {
    icon: 'lock',
    title: '加密日记已上锁',
    sub: '解锁前，加密日记条目与附件均为密文',
    action: '解锁',
    stats: [
      { num: '—', label: '加密条目' },
      { num: '—', label: '随库附件' },
      { num: '—', label: '附件密文' },
    ],
  },
  people: {
    icon: 'lock',
    title: '脸谱',
    sub: '人物消息脸谱',
    action: '解锁保险库',
    stats: [
      { num: '—', label: '联系人' },
      { num: '—', label: '随记录附件' },
      { num: '—', label: '附件密文' },
    ],
  },
};

// statusbarHtml 单源居 vault-assets-view.ts（一致性整改：本文件 attachStatusBar 与
// index.ts mountEncryptStatusBar 两侧消费同一份，铁律：图标不用 emoji）

/**
 * 搜索框尾部 ✕ 清除钮（桌面列表头/移动常驻框共用 markup，效率整改 3）。
 * 样式随 clipbook `bz-clip-search-clear` 既有形制内联（styles.css 归样式批；本域暂无对应类，
 * 内联保证无样式时也不破版）。有词才显示（hidden 同步见 bindSearchInput）。
 */
function searchClearHtml(): string {
  return `<button type="button" class="bz-search-clear" data-search-clear title="${t('清除搜索')}" aria-label="${t('清除搜索')}" hidden>${vIc('x', 12)}</button>`;
}

export interface EncryptUIConfig {
  root: string;
  previewEnabled: boolean;
  previewSize: number;
  previewQuality: number;
  autoLoadOriginal: boolean;
  securityMode: boolean;
}

// cancelClipboardClear / copySensitiveWithFallback（含 textarea+execCommand 降级兜底，issue 365 收口）
// 收口 core/utils（与 password-vault 同源共用单定时器，批次 G）；密码生成/强度计算随
// ADR-0158 密码视图退役归 password-vault 域，本域仅保留日记正文复制（60s 清空）链路。
// （T15：DEFAULT_PW_CHARSET 再导出已删——唯一定义与唯一消费均在 password-vault 域。）

/** 上次停留资产（会话级记忆）：下次打开面板直落该资产，不回概览 */
let lastVisitedAsset: VaultAsset = 'note';

/**
 * 解锁屏单例句柄（N11）：模块级存活登记，进行中复用同一 Promise——
 * 状态栏/命令快速双触发不再连开两层解锁屏（两层同名 ESC 层、解锁一次另一层悬着）。
 * cancel 供 closeAllDialogs 收场时走正规取消链（等待方 resolve(false) 不悬挂）。
 */
let activeUnlock: { el: HTMLElement; promise: Promise<boolean>; cancel(): void } | null = null;

/** 解码附件引用（P1）：附件名含孤立 `%`（如 `![[100%.png]]`）时 decodeURIComponent 抛
 *  URIError，「加密当前笔记」整链静默失败——解不动就按原文匹配，不阻断加密链。 */
function safeDecode(s: string): string {
  try {
    return decodeURIComponent(s);
  } catch (e) {
    return s;
  }
}

/**
 * 收集笔记引用的图片/视频附件路径（纯函数，只读，便于单测）。
 * 引用来源双通道：
 * 1. embedLinks：调用方从 metadataCache.getFileCache(file).embeds 直接取 Obsidian
 *    已索引的 `![[...]]` 嵌入（权威、含带块引用等变体）——用户拍板直接拿自带链接信息；
 * 2. 正则兜底：embeds 不覆盖 markdown 图片 `![](x)` 与本地 `<video src>`，
 *    且新建/刚保存文件缓存可能尚未刷新，故保留三件套正则取并集，不降级功能。
 * 查找用 basename 索引（一次 O(n) 建表，逐引用 O(1)），替代逐引用全表扫描。
 */
export function collectNoteAttachments(
  content: string,
  embedLinks: string[],
  vaultFiles: { path: string }[]
): string[] {
  const refs = new Set<string>();
  for (const l of embedLinks) {
    if (l && typeof l === 'string') refs.add(l.trim());
  }
  // wikilink 嵌入 ![[x.png]] / ![[x.png|alt]]（图片/视频附件）
  const wiki = /!\[\[([^\]|#]+)(?:\|[^\]]*)?\]\]/g;
  let m: RegExpExecArray | null;
  while ((m = wiki.exec(content)) !== null) refs.add(m[1].trim());
  // markdown 图片 ![](x.png) / 本地视频 <video src="x.mp4">
  const mdImg = /!\[[^\]]*\]\(([^)\s]+)\)/g;
  while ((m = mdImg.exec(content)) !== null) refs.add(m[1].trim());
  const vid = /<video[^>]*src=["']([^"']+)["']/g;
  while ((m = vid.exec(content)) !== null) refs.add(m[1].trim());
  // 一次性索引：全路径 Set + basename → 首个 path（顺序稳定，与旧 find 首命中一致）
  const paths = new Set<string>();
  const byName = new Map<string, string>();
  for (const f of vaultFiles) {
    paths.add(f.path);
    const name = f.path.slice(f.path.lastIndexOf('/') + 1);
    if (name && !byName.has(name)) byName.set(name, f.path);
  }
  const valid = new Set<string>();
  for (const r of refs) {
    if (!r) continue;
    const clean = safeDecode(r).replace(/^\.\//, '');
    let hit: string | undefined;
    if (paths.has(clean)) hit = clean;
    else if (!clean.includes('/')) hit = byName.get(clean);
    else {
      // 相对路径（含子目录）形式：退化为全表后缀匹配（低频路径）
      for (const p of paths) {
        if (p.endsWith('/' + clean)) {
          hit = p;
          break;
        }
      }
    }
    if (hit) valid.add(hit);
  }
  return [...valid];
}

/**
 * 从 app 直接收集当前笔记引用的附件路径（UI/日记共用入口）：
 * metadataCache.getFileCache().embeds 为主 + 正则兜底（见 collectNoteAttachments）。
 * 兼容 file 对象或路径字符串；缓存缺失则退化为纯正则（功能不降级）。
 */
export function collectNoteAttachmentPaths(app: any, file: any, content: string): string[] {
  const embedLinks: string[] = [];
  try {
    const cache = app?.metadataCache?.getFileCache?.(file);
    const embeds = cache && Array.isArray(cache.embeds) ? cache.embeds : [];
    for (const e of embeds) {
      if (e && typeof e.link === 'string') embedLinks.push(e.link);
    }
  } catch (e) {
    /* 缓存读取失败退化为纯正则 */
  }
  const vaultFiles: { path: string }[] = (app?.vault?.getFiles && app.vault.getFiles()) || [];
  return collectNoteAttachments(content, embedLinks, vaultFiles);
}

/**
 * 他引检查（纯函数，只读，便于单测；issue 338）：候选附件中被「其他笔记」同时引用者视为共享。
 * @param notePath 被加密笔记自身路径（排除——自引不算他引）
 * @param attPaths 候选附件路径（collectNoteAttachmentPaths 解析出的 vault 全路径）
 * @param others 其他 md 文件的引用列表（path + metadataCache embeds/links 的原始 link 串）
 * 引用解析复用 collectNoteAttachments 的三段式（精确路径 → basename 索引 → 后缀匹配），
 * 额外剥 `#` 子路径（标题/块引用变体）。与 Obsidian 自身链接能力同边界：
 * 缓存未索引的极端场景可能漏判，不做全库文本扫描兜底（issue 338 边界拍板）。
 */
export function findSharedAttachmentPaths(
  notePath: string,
  attPaths: string[],
  others: { path: string; links: string[] }[]
): string[] {
  const cand = new Set<string>();
  for (const p of attPaths) {
    if (p) cand.add(p);
  }
  if (!cand.size || !others.length) return [];
  // 一次性索引：候选附件 basename → 全路径（一次建表逐引用 O(1)，同 collectNoteAttachments 思路）
  const byName = new Map<string, string>();
  for (const p of cand) {
    const name = p.slice(p.lastIndexOf('/') + 1);
    if (name && !byName.has(name)) byName.set(name, p);
  }
  const shared = new Set<string>();
  for (const o of others) {
    if (!o || o.path === notePath) continue; // 排除被加密笔记自身
    for (const l of o.links || []) {
      if (!l || typeof l !== 'string') continue;
      const clean = safeDecode(l.split('#')[0].trim()).replace(/^\.\//, '');
      if (!clean) continue;
      let hit: string | undefined;
      if (cand.has(clean)) hit = clean;
      else if (!clean.includes('/')) hit = byName.get(clean);
      else {
        // 相对路径（含子目录）形式：退化为候选集后缀匹配（低频路径）
        for (const p of cand) {
          if (p.endsWith('/' + clean)) {
            hit = p;
            break;
          }
        }
      }
      if (hit) shared.add(hit);
    }
  }
  return [...shared];
}

/**
 * 从 app 收集候选附件中被其他笔记引用者（collectNoteAttachmentPaths 的姊妹口，issue 338）：
 * 扫全库 md 的 metadataCache（embeds + links，排除被加密笔记自身），解析命中候选附件路径者视为共享。
 * 缓存缺失/读取失败按「无他引」处理（功能不阻断）；不做全库文本扫描兜底（边界见 findSharedAttachmentPaths）。
 */
export function collectSharedAttachmentPaths(app: any, notePath: string, attPaths: string[]): string[] {
  if (!attPaths.length) return [];
  let mds: { path: string }[] = [];
  try {
    mds = (app?.vault?.getMarkdownFiles && app.vault.getMarkdownFiles()) || [];
  } catch (e) {
    return [];
  }
  const others: { path: string; links: string[] }[] = [];
  for (const f of mds) {
    const links: string[] = [];
    try {
      const cache = app?.metadataCache?.getFileCache?.(f);
      const embeds = cache && Array.isArray(cache.embeds) ? cache.embeds : [];
      const mdLinks = cache && Array.isArray(cache.links) ? cache.links : [];
      for (const e of embeds) {
        if (e && typeof e.link === 'string') links.push(e.link);
      }
      for (const l of mdLinks) {
        if (l && typeof l.link === 'string') links.push(l.link);
      }
    } catch (e) {
      /* 单文件缓存读取失败跳过 */
    }
    others.push({ path: f.path, links });
  }
  return findSharedAttachmentPaths(notePath, attPaths, others);
}

/** 判断附件类型（按扩展名） */
export function kindOf(path: string): 'image' | 'video' {
  const ext = path.split('.').pop()?.toLowerCase() || '';
  return /^(mp4|webm|mov|mkv|avi|m4v|ogv)$/.test(ext) ? 'video' : 'image';
}

/** 按扩展名推断 MIME（缩略图点击加载原图/视频的 Blob 类型；未知回退 octet-stream） */
export function mimeOf(path: string): string {
  const ext = path.split('.').pop()?.toLowerCase() || '';
  const IMG: Record<string, string> = {
    png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif',
    webp: 'image/webp', bmp: 'image/bmp', svg: 'image/svg+xml', avif: 'image/avif',
  };
  const VID: Record<string, string> = {
    mp4: 'video/mp4', m4v: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime',
    mkv: 'video/x-matroska', avi: 'video/x-msvideo', ogv: 'video/ogg',
  };
  return IMG[ext] || VID[ext] || 'application/octet-stream';
}

/** 预览窗混排占位槽：正文里每个嵌入对应一个槽 */
export interface MediaSlot {
  attachment: SafeAttachment | null;
  token: string;
}

/**
 * 把正文中的图片/视频嵌入改写为占位 token（按文档顺序），并映射回附件。
 * 渲染 Markdown 后按 token 原位替换成解密出的预览图——实现「图随文走」混排，
 * 而非把图片全部堆到末尾。未被引用的附件由调用方放到底部画廊兜底。
 */
export function collectMediaSlots(md: string, attachments: SafeAttachment[]): {
  text: string;
  slots: MediaSlot[];
  inlined: Set<string>;
} {
  // 三种嵌入（按出现顺序单次扫描）：![[x]] / ![...](x) / <video src=x>
  const re = /!\[\[([^\]|#]+)(?:\|[^\]]*)?\]\]|!\[[^\]]*\]\(([^)\s]+)\)|<video[^>]*src=["']([^"']+)["']/g;
  const slots: MediaSlot[] = [];
  const inlined = new Set<string>();
  let out = '';
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(md)) !== null) {
    const target = (m[1] || m[2] || m[3] || '').trim().replace(/^\.\//, '');
    const att = findAttachment(target, attachments);
    const token = '@@ENC_MEDIA_' + slots.length + '@@';
    slots.push({ attachment: att ?? null, token });
    if (att) inlined.add(att.path);
    out += md.slice(last, m.index) + token;
    last = m.index + m[0].length;
  }
  out += md.slice(last);
  return { text: out, slots, inlined };
}

/** 按路径（basename 或全路径后缀）匹配附件 */
function findAttachment(target: string, attachments: SafeAttachment[]): SafeAttachment | undefined {
  const key = safeDecode(target).trim();
  return attachments.find((a) => a.path === key || a.path.endsWith('/' + key));
}

/**
 * 附件预览媒体 HTML：slot 包裹（缩略图/占位 + 加载转圈），data-attach 按附件 path 标记。
 * 有预览层 → 省略图 <img>；无 → 占位提示。点击 slot 由 bindMediaClicks 按需解密原始层，
 * 原地替换为原始质量图片/可播放视频（只加载被点的那一张，缩略图内转圈，不弹通知）。
 */
function mediaHtml(a: SafeAttachment | null | undefined, dataUrl: string | null | undefined): string {
  if (!a) return '';
  const alt = escapeHtml(a.path || '');
  const key = encodeURIComponent(a.path);
  const kindLabel = a.kind === 'video' ? t('视频') : t('图');
  let inner: string;
  if (dataUrl) {
    inner = `<img class="bz-encrypt-preview-media" src="${dataUrl}" alt="${alt}" loading="lazy">`;
  } else {
    inner = `<div class="bz-encrypt-preview-missing" title="${alt}">
      <span class="bz-encrypt-preview-missing-name">${alt}</span>
      <span>${a.kind === 'video' ? t('视频抽帧预览不可用') : t('无压缩预览')}，${t('点击加载原{kind}', { kind: kindLabel })}</span>
    </div>`;
  }
  return `<span class="bz-encrypt-preview-slot" data-attach="${key}" data-kind="${a.kind}">${inner}<span class="bz-encrypt-preview-spinner"></span></span>`;
}

/** 进度通知按次独立：每次加密/还原用唯一键，避免相邻操作被去重抑制 */
function progressKey() {
  return 'encrypt-progress-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6);
}

/** 创建顶部动态进度通知（progress 类型，不自动消失） */
function progressNotify(title: string): NoticeHandle | null {
  try {
    return notify('0/0', { type: 'progress', title, dedupeKey: progressKey(), duration: -1 });
  } catch (e) {
    return null;
  }
}

/** 文件名过长截断（先取 basename，再按 20 字符截断加省略号，防通知栏忽高忽低） */
export function truncateName(current: string, maxLen = 20): string {
  let name = current.split('/').pop() || current;
  if (name.length > maxLen) name = name.slice(0, maxLen) + '…';
  return name;
}

/** 更新进度通知：左「已处理 N/总数」右「当前文件名（截断）」 */
function updateProgress(h: NoticeHandle | null, done: number, total: number, current: string) {
  if (!h) return;
  const base = t('已处理 {done}/{total}', { done, total });
  h.setMessage(t('{base} · 当前：{name}', { base, name: truncateName(current) }));
  const pct = total > 0 ? Math.max(0, Math.min(100, Math.round((done / total) * 100))) : 0;
  h.setProgress(pct);
}

/** 完成进度通知：转成功态并收起 */
function finishProgress(h: NoticeHandle | null, done: number, msg: string) {
  if (!h) return;
  h.setMessage(t('{msg}（{n} 个文件）', { msg, n: done }));
  h.setType('success');
}



/** 保险库设置 schema（ticket 131；ADR-0064；ADR-0085 统一收纳保险库；ADR-0109 密码「生成」组
 *  归还密码本域 schema——password-vault/settings.ts）。存储/预览/安全/移动端 + 外观。
 *  全部配置项为启动快照（控制器构造时读取），改动需重载插件后生效——warnReload 收敛为
 *  makeReloadWarnOnce（onCommit/onChange 一次性提示）。置于模块顶层供文案 lint 直接引用。 */
export function encryptSettingsSchema(): SettingsSchema {
  const warnReload = makeReloadWarnOnce();
  return {
    groups: [
      {
        // 外观组（issue 246 占位单卡）：布局/主题各一档，域 UI 消费待皮肤设计时接入
        icon: 'palette',
        name: t('外观'),
        rows: [
          { type: 'choiceCards', name: t('面板布局'), binding: { key: 'encryptSkin' }, options: [{ value: 'default', label: t('三栏'), prevClass: 'bz-sp-prev-panel' }] },
          { type: 'choiceCards', name: t('面板主题'), binding: { key: 'encryptSkinTheme' }, layoutKey: 'encryptSkin', options: [{ value: 'steel', label: t('钢灰'), layout: 'default', prevClass: 'bz-sp-prev-steel' }] },
        ],
      },
      // 2026-09-26「目录」组整组退役：密文根目录固定 = <数据存储路径>/.ENCRYPT（core/storage 的
      // encryptDir 单源），不再给用户单独配——面板少一行需要解释「为什么不跟着数据目录走」的设置。
      {
        icon: 'shield',
        name: t('安全'),
        rows: [
          // 统一「安全模式」：密码(securityMode)与加密(encryptSecurityMode)历史双键 OR 读取、
          // 同步双写（键位冻结兼容老用户任一键开启状态；ADR-0085 统一行为=关闭保险库立即自动上锁）
          {
            type: 'toggle',
            name: t('安全模式'),
            desc: t('关闭保险库窗口立即自动上锁'),
            binding: {
              get: () => !!(tryGetSettings() as any).securityMode || !!(tryGetSettings() as any).encryptSecurityMode,
              set: (v: boolean) => {
                const s = getSettings() as any;
                s.securityMode = v;
                s.encryptSecurityMode = v;
              },
              save: () => saveSettings(),
            },
            onChange: warnReload,
          },
        ],
      },
      {
        icon: 'image',
        name: t('预览'),
        rows: [
          { type: 'toggle', name: t('生成压缩预览'), desc: t('加密时生成图片视频的压缩预览'),
            help: t('加密图片与视频时同时生成压缩预览层，之后不解密即可看缩略图。下面「预览长边」「预览质量」两行是它的子项，开关关闭时一并隐藏。'),
            binding: { key: 'encryptPreviewEnabled' }, onChange: warnReload },
          { type: 'number', name: t('预览长边'), desc: t('预览图目标长边像素'), binding: numStrBinding('encryptPreviewSize', 384), min: 64, max: 1024, step: 16, onCommit: warnReload, isChild: true },
          { type: 'number', name: t('预览质量'), desc: t('JPEG 图像压缩质量'), binding: numStrBinding('encryptPreviewQuality', 0.5), min: 0.1, max: 1, step: 0.1, onCommit: warnReload, isChild: true },
          { type: 'toggle', name: t('预览自动加载原图'), desc: t('打开预览自动解密原图'),
            help: t('默认关。开启后打开预览即自动解密全部原图替换缩略图，因此明显变慢；明文以 Blob URL 形式短暂驻留内存，关闭预览时统一 revokeObjectURL 回收。'),
            binding: { key: 'encryptAutoLoadOriginal' }, onChange: warnReload, isChild: true },
        ],
      },
    ],
  };
}

/** 主面板桌面缩放边界（ADR-0084）：拖拽下限 / 硬上限，视口 92% 由 uiResizable 逐帧钳 */
const PANEL = { MIN_W: 560, MIN_H: 420, MAX_W: 1000, MAX_H: 820 };

export class UIManager {
  dataManager: SafeManager;
  config: EncryptUIConfig;
  /** 顶部「加密当前笔记」按钮回调（由 Controller 注入，调 lockCurrentNote） */
  onLockCurrentNote: (() => void) | null = null;
  // DOM
  mask: HTMLDivElement | null = null;
  popup: HTMLDivElement | null = null;
  listContainer: HTMLElement | null = null;
  previewMask: HTMLDivElement | null = null;
  previewPopup: HTMLDivElement | null = null;
  /** 体检弹窗（右上角 🩺 替换原清理扫把：先报告后勾选清理，用户拍板） */
  healthMask: HTMLDivElement | null = null;
  healthPopup: HTMLDivElement | null = null;
  /** 缩略图按需加载产生的 Blob URL（预览窗关闭时统一 revoke，防泄漏） */
  private _previewUrls: string[] = [];
  _initialized = false;
  /** 解锁连续失败次数（P2 节流：冷却 = min(2^(n-1) 秒, 8 秒)；成功复位） */
  private unlockFailStreak = 0;
  /** 当前冷却截止时间戳（ms）；早于此的尝试被拒绝并提示剩余等待 */
  private unlockCooldownUntil = 0;
  /** 搜索防抖（180ms 尾触；issue 365 收编 core debounce，原手写无 teardown 取消路径） */
  searchDebounced = debounce(() => this.renderAll(), 180);

  // ---------- 密码数据层（ADR-0158：仅共享锁/统计用途，视图归 password-vault 域） ----------
  /**
   * 密码数据管理器（与保险库同一 SafeManager 单例）。encrypt 面板不再渲染密码资产，
   * 本实例只承担三件共享职责：解锁后 load 供统计快照（captureLockStats 的 password-vault 档）、
   * 上锁时清本侧明文缓存（lock/hide）、订阅域事件保持内存与盘一致（事件订阅在数据层构造器内）。
   */
  pwDataManager: PasswordVaultDataManager;
  /** 列表搜索关键词（笔记列表头搜索框 / 移动端常驻框共用；防抖后触发重绘） */
  searchKw = '';
  /** 当前资产视图（概览/笔记/日记） */
  asset: VaultAsset = 'overview';
  /** 加密日记详情临时明文缓存（渲染详情时惰性解密） */
  private _diaryPlain: Record<string, string> = {};
  /**
   * 加密日记详情缩略图缓存：key = `noteId|附件 path`，值为预览层 dataUrl（无预览层记 null）。
   * 详情首帧（正文未就绪）与正文落定后的重绘会各调一次 fillDiaryMedia，按正文顺序重排时
   * 不应把同一批缩略图再解一遍（decryptPreview 本身无缓存）；随上锁与 `_diaryPlain` 一并清空。
   */
  private _diaryPreviewCache = new Map<string, string | null>();
  /** 最近一次体检结果缓存（E5：概览健康卡随 scanHealth 更新，未体检为 null；上锁清空） */
  lastHealth: { issues: number; lastChecked: string } | null = null;
  /** 本次解锁会话起点（ms；notifyUnlockUi 同步，上锁清空）——左栏「已解锁时长」计时用 */
  private unlockedAt: number | null = null;
  /** 已解锁时长刷新计时器（面板可见时每秒跳一次） */
  private sessionTimer: ReturnType<typeof setInterval> | null = null;
  /** 安全模式无交互自动上锁计时器（15 分钟；面板内交互重置） */
  private idleLockTimer: ReturnType<typeof setTimeout> | null = null;
  /** 桌面拖动缩放句柄（ADR-0084/0094）：show 挂、hide 摘，与面板显隐成对（幂等防重复挂） */
  private panelResizeDetach: { flush: () => void; detach: () => void } | null = null;

  constructor(dataManager: SafeManager, config: EncryptUIConfig, pwDataManager?: PasswordVaultDataManager) {
    this.dataManager = dataManager;
    this.config = config;
    // 密码数据管理器缺省自建（同一 SafeManager 单例）——Controller 可注入；无视图（ADR-0158）
    this.pwDataManager = pwDataManager || new PasswordVaultDataManager(dataManager);
    // 外部写密码条目不再触发面板重绘（无密码视图）：数据层重载照常，统计在下一次 renderAll 取新值
    // 信封迁移进度（ADR-0211，issue 508）：v1→v2 升级走顶部进度通知（同加密/还原语汇），
    // 收场三态——成功转成功态、上锁中止/失败转警示文案；空库瞬时完成不出通知（0 进度不回调）
    dataManager.onMigrationProgress = (done, total) => {
      if (!this._migNotify) this._migNotify = progressNotify(t('加密结构升级'));
      updateProgress(this._migNotify, done, total, t('重加密密文镜像'));
    };
    dataManager.onMigrationEnd = (ok, reason) => {
      if (!this._migNotify) return;
      if (ok) {
        this._migNotify.setMessage(t('加密结构升级完成，修改主密码已可用'));
        this._migNotify.setType('success');
      } else if (reason === 'locked') {
        this._migNotify.setMessage(t('加密结构升级已中止（保险库上锁）：下次解锁自动继续'));
        this._migNotify.setType('warning');
      } else {
        this._migNotify.setMessage(t('加密结构升级失败：数据未受影响，下次解锁自动重试'));
        this._migNotify.setType('error');
      }
      this._migNotify = null;
    };
  }
  /** 信封迁移进度通知句柄（迁移是解锁后一次性任务，句柄用完即清） */
  private _migNotify: NoticeHandle | null = null;

  /** 解锁成功后复位节流状态 */
  private resetUnlockThrottle() {
    this.unlockFailStreak = 0;
    this.unlockCooldownUntil = 0;
  }

  /** 登记一次密码错误：递增失败连击并按 1s/2s/4s…封顶 8s 设置下次可试时间，返回本次冷却秒数 */
  private registerUnlockFailure(): number {
    this.unlockFailStreak += 1;
    const delaySec = Math.min(2 ** (this.unlockFailStreak - 1), 8);
    this.unlockCooldownUntil = Date.now() + delaySec * 1000;
    return delaySec;
  }

  // ---------- 创建 DOM（统一保险库三栏工作台） ----------
  /** 桌面 nav 图标容器 / 计数 / 中列表 / 右详情 / 搜索 / 移动端引用 */
  private desk!: {
    nav: HTMLElement;
    area: HTMLElement;
    list: HTMLElement;
    detail: HTMLElement;
    count: HTMLElement;
  };
  /**
   * 桌面搜索框（评审 2026-09-12：从顶栏下移到列表头里）——它现在随
   * 列表头一起渲染，故不再缓存引用而按需现取；null = 当前资产没有列表头（概览）。
   */
  private get deskSearch(): HTMLInputElement | null {
    return this.popup?.querySelector<HTMLInputElement>('[data-vault-search]') ?? null;
  }
  /** 上次渲染的资产：资产未变时保留列表头（连同搜索框），避免搜索输入被重建而掉焦点 */
  private _lastRenderedAsset: VaultAsset | null = null;
  private mob!: {
    body: HTMLElement;
    search: HTMLInputElement;
    seg: HTMLElement;
  };

  ensureElements() {
    if (this._initialized) return;
    this.mask = this.createMask('bz-encrypt-mask');
    this.popup = this.createPopup('bz-encrypt-popup');
    this.popup.classList.add('bz-main-panel');
    // ≤768px 恒真全屏：挂顶距工具类（44px 避让 Obsidian 移动端头，components.css 统一档）
    this.popup.classList.add('bz-panel-mtop');
    // 统一骨架：nav（三栏左）+ main（顶栏 + area：中列表 / 右详情）
    this.popup.innerHTML = `
      <div class="bz-vault-desk">
        <div class="bz-vault-nav">
          <div class="bz-vault-brand">
            <div class="seal">${vIc('lock', 19)}</div>
            <div class="nm">${t('保险库')}<small>VAULT</small></div>
          </div>
          <div class="bz-vault-item on" role="button" tabindex="0" data-asset="overview">${vIc('layout-grid', 16)}${t('概览')}<span class="cnt" data-cnt="overview"></span></div>
          <div class="bz-vault-sec">${t('资产档案')}</div>
          <div class="bz-vault-item k-note" role="button" tabindex="0" data-asset="note">${vIc('file-lock', 16)}${t('笔记')}<span class="cnt" data-cnt="note"></span></div>
          <div class="bz-vault-item k-diary" role="button" tabindex="0" data-asset="diary">${vIc('book-lock', 16)}${t('加密日记')}<span class="cnt" data-cnt="diary"></span></div>
          <div class="grow"></div>
          <div class="bz-vault-health" role="button" tabindex="0" data-act="health-card" title="${t('打开保险库体检')}">
            <div class="ht"><span class="okdot"></span><span data-health-t>${t('保险库健康')}</span></div>
            <div class="hd" data-health-d>${t('未体检')}</div>
          </div>
          <div class="bz-vault-lockbtn" role="button" tabindex="0" data-act="lock"><span class="lbl">${vIc('lock', 14)} ${t('立即上锁')}</span><span class="dur" data-unlock-dur></span><span class="dot"></span></div>
        </div>
        <div class="bz-vault-main">
          <!-- 顶栏只留标题：右侧三按钮（存入笔记/体检/关闭）按评审去掉——关闭走 Esc 或点遮罩，
               体检走左栏健康卡，存入笔记走命令「加密当前笔记」，三条入口都不丢 -->
          <div class="bz-vault-bar">
            <h1 data-vault-title>${t('保险库')}</h1>
          </div>
          <div class="bz-vault-pane">
            <div class="bz-vault-listcol" data-vault-list></div>
            <div class="bz-vault-detail" data-vault-detail></div>
          </div>
        </div>
      </div>
      <div class="bz-vault-mob">
        <div class="bz-vault-mbar">
          <div class="seal">${vIc('lock', 15)}</div>
          <div class="t">${t('保险库')}</div>
          <span class="st" data-mob-unlock>${t('已解锁')}</span>
          <button class="bz-vault-mobclose bz-touch-target--xl" data-act="mob-close" aria-label="${t('关闭')}">${vIc('x', 15)}</button>
        </div>
        <div class="bz-search bz-vault-msearch"><i data-lucide="search" class="bz-ic"></i><input class="bz-input" placeholder="${t('搜索全部资产…')}" data-mob-search>${searchClearHtml()}</div>
        <div class="bz-vault-mseg" data-mob-seg>
          <span class="sg on" role="button" tabindex="0" data-masset="overview">${t('概览')}</span>
          <span class="sg" role="button" tabindex="0" data-masset="note">${t('笔记')}</span>
          <span class="sg" role="button" tabindex="0" data-masset="diary">${t('日记')}</span>
        </div>
        <div class="bz-vault-mbody" data-mob-body></div>
      </div>`;
    this.popup.style.display = 'none';
    // DOM 引用
    const desk = this.popup.querySelector('.bz-vault-desk') as HTMLElement;
    this.desk = {
      nav: desk.querySelector('.bz-vault-nav')!,
      area: desk.querySelector('.bz-vault-pane')!,
      list: desk.querySelector('[data-vault-list]')!,
      detail: desk.querySelector('[data-vault-detail]')!,
      count: desk.querySelector('[data-cnt="overview"]')!,
    };
    const mob = this.popup.querySelector('.bz-vault-mob') as HTMLElement;
    this.mob = {
      body: mob.querySelector('[data-mob-body]')!,
      search: mob.querySelector('[data-mob-search]')!,
      seg: mob.querySelector('[data-mob-seg]')!,
    };
    // 列表容器兼容字段（旧测试/工具引用）
    this.listContainer = this.desk.list;
    document.body.appendChild(this.mask);
    document.body.appendChild(this.popup);
    // 预览窗
    const ov = createOverlay({ maskId: 'bz-encrypt-preview-mask', popupId: 'bz-encrypt-preview-popup', maxWidth: 640, onMaskClick: () => this.closePreview() });
    this.previewMask = ov.mask;
    this.previewPopup = ov.popup;
    document.body.appendChild(this.previewMask);
    document.body.appendChild(this.previewPopup);
    // 绑定
    this.bindVaultShell();
    this.registerEscape();
    // 呈报#59/E5：骨架 innerHTML 里的 <i data-lucide> 占位统一兑现（core mountIcons 单源，
    // 随 Obsidian lucide 升级自动跟随）
    mountIcons(this.popup!);
    // N10：外部上锁事件侧清场（他域/密码本面板直调 SafeManager.lock() 不经本域 lockNow/hide）
    this._unlockOff = onDomainEvent<{ unlocked: boolean }>(ENCRYPT_UNLOCK_CHANGED_CHANNEL, (evt) => {
      if (evt && evt.unlocked === false) this.onExternalLock();
    });
    this._initialized = true;
  }

  /** 统一骨架交互：资产导航 / 顶栏动作 / 搜索防抖 / 移动端 seg */
  private bindVaultShell(): void {
    const setAsset = (a: VaultAsset) => {
      if ((a as string) === 'pw') a = 'note'; // 资产兜底：pw 入口已随 ADR-0158 摘除，残留值落加密笔记（diary 入口 ADR-0158 拍板回潮，是正规资产）
      this.asset = a;
      lastVisitedAsset = a; // 记住停留资产：下次打开直落
      this.searchKw = '';
      const headSearch = this.deskSearch;
      if (headSearch) headSearch.value = '';
      this.mob.search.value = '';
      motionArmSwitch(); // 动效层：资产切换——新内容分块揭出
      this.renderAll();
    };
    this.desk.nav.querySelectorAll('.bz-vault-item').forEach((el) => {
      el.addEventListener('click', () => setAsset((el.getAttribute('data-asset') as VaultAsset) || 'overview'));
    });
    this.mob.seg.querySelectorAll('.sg').forEach((el) => {
      el.addEventListener('click', () => setAsset((el.getAttribute('data-masset') as VaultAsset) || 'overview'));
    });
    // 动作绑定：顶栏三按钮已按评审去掉，只留左栏「立即上锁」与移动端关闭
    this.popup!.querySelector('[data-act="lock"]')?.addEventListener('click', () => this.lockNow());
    this.popup!.querySelector('[data-act="mob-close"]')?.addEventListener('click', () => this.hide());
    // 设置入口：顶栏按钮已按原型去掉，改为面板空白处右键菜单。
    // 行/卡（自带条目抽屉）、菜单本体、表单控件不冒泡开面板菜单——否则两级菜单互顶
    this.popup!.addEventListener('contextmenu', (e) => {
      const el = e.target;
      if (!(el instanceof HTMLElement)) return;
      if (el.closest('.bz-vault-row, .bz-pwv-plrow, .bz-pwv-acctcard, .bz-pwv-mobcard, .bz-item-menu, input, textarea, button')) return;
      e.preventDefault();
      this.openPanelMenu(e.clientX, e.clientY);
    });
    // 左栏健康卡：读真实体检状态 + 点击直达体检（顶栏体检按钮已按评审删除，这里是唯一入口）
    this.popup!.querySelector('[data-act="health-card"]')?.addEventListener('click', () => void this.openHealthDialog());
    // 呈报#12-E7 工作台键盘化：div 化控件（导航项/列表行/健康卡/上锁钮/概览卡/流水行）统一
    // 「role=button + tabindex=0 + Enter/Space → click」一条键盘路径（委托，随渲染重建免重挂）。
    // 行选中会整刷列表，键盘触发后把焦点接回当前选中行，Tab 序不断（鼠标点击不抢焦）。
    // 备忘：memo 同型工作台面板随 memo 队尾重审统一处理（呈报#12 备注），本轮不动 memo。
    this.popup!.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      if (e.isComposing || e.defaultPrevented) return;
      const target = e.target as HTMLElement | null;
      const btn = target?.closest?.('[role="button"]') as HTMLElement | null;
      if (!btn || !this.popup!.contains(btn)) return;
      e.preventDefault();
      btn.click();
      if (btn.classList.contains('bz-vault-row')) {
        this.popup!.querySelector<HTMLElement>('.bz-vault-row.on')?.focus();
      }
    });
    // 搜索防抖（资产内过滤）：概览页输入 → 自动切到加密笔记结果（保留关键词）。
    // 桌面搜索框已下移到列表头里、随渲染重建，故绑定在 renderDeskNotes 里每次重挂；
    // 这里只挂移动端常驻框（两框共用一个绑定方法，语义不裂）。
    this.bindSearchInput(this.mob.search, true);
    // 桌面点遮罩关闭
    // 点遮罩关闭：手势配对判据（core/mask-dismiss）——主壳 mask 与 popup 并列挂 body
    bindMaskDismiss(this.mask!, () => {
      if (this.mask!.style.display === 'block') this.hide();
    });
    // 安全模式防偷看自动上锁：任何交互重置 15 分钟倒计时（捕获阶段兜底输入框事件）。
    // N9/新-2：改挂 document 捕获——预览窗/解锁屏/销毁确认/体检窗等 body 弹层内的持续
    // 操作同样算「活跃使用」，到点不再把长确认流程拦腰打断、活跃看图时不再被误上锁。
    // document 级监听不随 DOM 摘除自动回收，摘除走 detachGlobalListeners（cleanup 调）。
    this._idleBump = () => this.bumpIdleLock();
    document.addEventListener('pointerdown', this._idleBump, true);
    document.addEventListener('keydown', this._idleBump, true);
  }

  /** 空闲计时 bump（document 捕获阶段；见 bindVaultShell 尾部） */
  private _idleBump: (() => void) | null = null;

  /** encrypt:unlock-changed 订阅句柄（ensureElements 挂 / detachGlobalListeners 摘） */
  private _unlockOff: (() => void) | null = null;

  /** 全局监听摘除（cleanup 专用）：document 空闲 bump + 域事件订阅均不随 DOM 摘除自动回收 */
  detachGlobalListeners(): void {
    if (this._idleBump) {
      document.removeEventListener('pointerdown', this._idleBump, true);
      document.removeEventListener('keydown', this._idleBump, true);
      this._idleBump = null;
    }
    if (this._unlockOff) {
      this._unlockOff();
      this._unlockOff = null;
    }
  }

  /**
   * 搜索输入绑定（桌面列表头框 / 移动端常驻框共用一条语义）。
   * 桌面框随列表头重建，故每次渲染都要重挂一次——抽成方法避免两处逻辑漂移。
   * 效率整改 3：ESC 有词清词（stopPropagation 截断 escManager 关面板链，安全模式不误上锁）、
   * 无词放行；尾部 ✕ 一键清除（对齐 clipbook「ESC 清词 + ✕」定稿范式）。
   * @param isMob 输入源是移动端框：决定把关键词同步到哪一侧（桌面框是动态的，现取）
   */
  private bindSearchInput(input: HTMLInputElement, isMob: boolean): void {
    input.addEventListener('input', () => {
      const v = input.value.trim();
      if (this.asset === 'overview' && v) {
        this.asset = 'note';
        lastVisitedAsset = 'note';
      }
      this.searchKw = v;
      if (isMob) {
        const deskSearch = this.deskSearch;
        if (deskSearch) deskSearch.value = v; // 移动端输入 → 同步桌面框
      } else {
        this.mob.search.value = v; // 桌面输入 → 同步移动端框
      }
      this.syncSearchClear();
      motionArmSearch(); // 动效层：搜索刷新——列表行快级联
      this.searchDebounced();
    });
    // ESC 清词：有词 = 只清词不冒泡（escManager 的 document 层收不到，防「清词变成关整个面板」、
    // 安全模式不误上锁）；无词放行 → 走面板关闭链（与 clipbook 效率#11 同语义）
    input.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || !input.value.trim()) return;
      e.preventDefault();
      e.stopPropagation();
      this.clearSearchKw();
      input.focus();
    });
    // 尾部 ✕（效率#12）：点 = 清词 + 刷新 + 焦点回框
    input.parentElement?.querySelector<HTMLElement>('[data-search-clear]')?.addEventListener('click', () => {
      this.clearSearchKw();
      input.focus();
    });
  }

  /** ✕ 显隐同步（有词才显示；两框词互同步后一起刷，clipbook syncDeskSearchClear 同款） */
  private syncSearchClear(): void {
    const v = !!this.searchKw || !!this.mob.search.value.trim() || !!this.deskSearch?.value.trim();
    for (const box of [this.deskSearch?.parentElement, this.mob.search.parentElement]) {
      const btn = box?.querySelector<HTMLElement>('[data-search-clear]');
      if (btn) btn.hidden = !v;
    }
  }

  /** 清词统一出口（ESC / ✕ 共用）：两框同清 + 立即重绘（不走防抖） */
  private clearSearchKw(): void {
    this.searchKw = '';
    const deskSearch = this.deskSearch;
    if (deskSearch) deskSearch.value = '';
    this.mob.search.value = '';
    this.syncSearchClear();
    motionArmSearch(); // 动效层：清词回归全量列表——同搜索级联
    this.renderAll();
  }

  createMask(id: string): HTMLDivElement {
    const mask = document.createElement('div');
    mask.id = id;
    mask.className = 'bz-overlay-mask';
    mask.style.display = 'none';
    return mask;
  }

  createPopup(id: string): HTMLDivElement {
    const popup = document.createElement('div');
    popup.id = id;
    popup.className = 'bz-overlay-popup';
    // 视觉尺寸已收敛至 styles.css（#bz-encrypt-popup），此处只保留功能性显隐（display）
    popup.style.display = 'none';
    return popup;
  }

  // ---------- 显示/隐藏 ----------
  show() {
    if (!this._initialized) this.ensureElements();
    topifyZ(this.mask!, this.popup!); // ADR-0067：显示即发号，谁后显示谁在上
    this.mask!.style.display = 'block';
    this.popup!.style.display = 'flex';
    // 桌面拖动缩放（ADR-0084）：常驻 DOM 工作台，show 幂等挂（重入不重复挂）、hide 摘；
    // persist 记忆键 encryptPanelWidth/Height（ADR-0094，core 工厂读写）
    if (!isMobileEnv() && !this.panelResizeDetach && this.popup) {
      this.panelResizeDetach = uiResizable(this.popup, {
        minW: PANEL.MIN_W, minH: PANEL.MIN_H,
        maxW: PANEL.MAX_W, maxH: PANEL.MAX_H,
        persist: panelSizePersist('encryptPanelWidth', 'encryptPanelHeight', PANEL.MIN_W, PANEL.MIN_H),
      });
    }
    // 动效层：遮罩淡入 + 标题揭出；boot 意图置位（首个可见渲染消费即熄，刷新静默）
    motionArmBoot();
    motionPanelIn(this.popup!);
    // 打开即入焦 + Tab 圈闭（呈报#13 F3+H3 全域范式，core trapPanelFocus 单源；E7 键盘化起点）
    trapPanelFocus(this.popup!);
    this.notifyUnlockUi();
    void this.renderList();
    this.startSessionTimers();
  }

  hide(suppressAutoLockNotice = false) {
    // 收场（N9/新-2 同根）：预览明文浮层与 body 弹层（解锁屏/销毁确认/体检窗）随面板
    // 关闭一并收起，已解密内容不再残留屏上
    this.closePreview();
    this.closeAllDialogs();
    // 动效层：面板同步收 display 前让 body 替身覆层演退场（同步收语义不变，无 fill 残留）
    if (this.popup && this.popup.style.display === 'flex') motionPanelCollapse(this.popup);
    // 桌面缩放随面板隐藏摘除（与 show 成对；detach 内含 flush，防抖尾值不丢）
    this.panelResizeDetach?.detach();
    this.panelResizeDetach = null;
    if (this.mask) this.mask.style.display = 'none';
    if (this.popup) this.popup.style.display = 'none';
    this.stopSessionTimers();
    if (this.isSecurityMode()) {
      // T12：统计快照挪消费点——上锁前快照一次（lock() 会清空清单，锁后只能取到零值）
      if (this.dataManager.unlocked) this.captureLockStats();
      this.dataManager.lock();
      this.pwDataManager.lock(); // 共享锁：本侧密码明文缓存一并清出
      this._selNoteId = null;
      this.clearDiaryCaches(); // G：明文缓存（正文 + 详情缩略图）随上锁一并清出内存（与 lockNow 同口径）
      // E11：lockNow 路径传 suppress——一次上锁只由触发方发一条通知，不再 lockNow/hide 各弹一条
      if (!suppressAutoLockNotice) this.noticeAutoLock();
    }
  }

  /** 安全模式双口径（config 快照可能落后于设置实时值：单读 config 会漏，历史双键 OR） */
  private isSecurityMode(): boolean {
    return !!this.config.securityMode || !!(tryGetSettings() as any)?.securityMode;
  }

  // ---------- 解锁会话可见性（已解锁时长 + 安全模式无交互自动上锁） ----------
  /** 面板可见期间：每秒刷新「已解锁时长」+ 布防无交互自动上锁 */
  private startSessionTimers(): void {
    this.stopSessionTimers();
    if (!this.dataManager.unlocked) return;
    if (this.unlockedAt === null) this.unlockedAt = Date.now();
    this.updateUnlockDuration();
    this.sessionTimer = setInterval(() => this.updateUnlockDuration(), 1000);
    this.bumpIdleLock();
  }

  /** 停会话计时（时长刷新 + 无交互自动上锁；hide/上锁/卸载共用） */
  stopSessionTimers(): void {
    if (this.sessionTimer !== null) {
      clearInterval(this.sessionTimer);
      this.sessionTimer = null;
    }
    this.clearIdleLock();
  }

  /** 左栏「立即上锁」旁的已解锁时长（mm:ss，超 1 小时 h:mm:ss） */
  private updateUnlockDuration(): void {
    const el = this.popup?.querySelector('[data-unlock-dur]');
    if (!el) return;
    if (!this.dataManager.unlocked || this.unlockedAt === null) {
      el.textContent = '';
      return;
    }
    const s = Math.max(0, Math.floor((Date.now() - this.unlockedAt) / 1000));
    const mm = String(Math.floor(s / 60) % 60).padStart(2, '0');
    const ss = String(s % 60).padStart(2, '0');
    const h = Math.floor(s / 3600);
    el.textContent = h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
    (el as HTMLElement).title = t('已解锁时长');
  }

  /** 安全模式：15 分钟无面板交互自动上锁（交互即重置；非安全模式/未解锁不布防） */
  static readonly IDLE_LOCK_MS = 15 * 60 * 1000;

  private bumpIdleLock(): void {
    this.clearIdleLock();
    if (!this.isSecurityMode() || !this.dataManager.unlocked) return;
    if (!this.rootVisible()) return;
    this.idleLockTimer = setTimeout(() => {
      this.idleLockTimer = null;
      if (!this.isSecurityMode() || !this.dataManager.unlocked || !this.rootVisible()) return;
      notice(t('安全模式：15 分钟无操作，已自动上锁'));
      this.lockNow(true); // E11：安静上锁，通知由本处发一次（hide 不再补发「已自动上锁」）
    }, UIManager.IDLE_LOCK_MS);
  }

  private clearIdleLock(): void {
    if (this.idleLockTimer !== null) {
      clearTimeout(this.idleLockTimer);
      this.idleLockTimer = null;
    }
  }

  private noticeAutoLock(): void {
    notice(t('安全模式：已自动上锁'));
  }

  // ---------- 体检弹窗 ----------
  /**
   * 体检（用户拍板：右上角 🩺 按钮替换原清理扫把，先报告后勾选清理）。
   * 体检需解锁（对账依赖清单明文，完整性检测需解密）——未解锁先弹主密码，取消则不进入。
   * 可清理类（失效条目/孤儿密文）默认不全选、勾选后二次确认才删（ticket 18）；损坏/缺失类只展示不清理（删了就是真丢数据）。
   * 清理后自动重新体检，报告收敛。
   */
  async openHealthDialog() {
    if (!this.dataManager.unlocked) {
      const ok = await this.showPasswordDialog();
      if (!ok) return;
    }
    if (!this.healthMask) this.ensureHealthElements();
    topifyZ(this.healthMask!, this.healthPopup!); // ADR-0067：显示即发号
    this.healthMask!.style.display = 'flex';
    this.healthPopup!.style.display = 'flex';
    motionHealthIn(this.healthPopup!); // 动效层：体检窗升起 + 光缝短扫
    void this.runHealthScan();
  }

  private ensureHealthElements() {
    const mask = document.createElement('div');
    mask.id = 'bz-encrypt-health-mask';
    mask.className = 'bz-overlay-mask bz-encrypt-health-mask'; // issue 365：底/blur 归 core 单源，域类仅覆写 padding
    mask.style.display = 'none';
    const popup = document.createElement('div');
    popup.id = 'bz-encrypt-health-popup';
    popup.className = 'bz-encrypt-health-box';
    popup.style.display = 'none';
    const head = document.createElement('div');
    head.className = 'bz-encrypt-health-head';
    const title = document.createElement('h4');
    title.textContent = t('保险库体检');
    // 无右上角关闭按钮（用户拍板）：关闭走遮罩点击 / ESC（escManager 层级）
    head.appendChild(title);
    popup.appendChild(head);
    const body = document.createElement('div');
    body.id = 'bz-encrypt-health-body';
    body.className = 'bz-encrypt-health-body';
    popup.appendChild(body);
    const foot = document.createElement('div');
    foot.className = 'bz-encrypt-health-foot';
    const cleanBtn = document.createElement('button');
    cleanBtn.id = 'bz-encrypt-health-clean';
    cleanBtn.className = 'bz-encrypt-dialog-btn bz-encrypt-dialog-btn--primary';
    cleanBtn.textContent = t('清理勾选项 ({n})', { n: 0 });
    cleanBtn.onclick = () => void this.confirmHealthCleanup();
    const rescanBtn = document.createElement('button');
    rescanBtn.className = 'bz-encrypt-dialog-btn';
    rescanBtn.id = 'bz-encrypt-health-rescan'; // 体检重入守卫/锁定态禁用按 id 取用
    rescanBtn.textContent = t('重新体检');
    rescanBtn.onclick = () => void this.runHealthScan();
    // 无底部关闭按钮（用户拍板）：关闭走遮罩点击 / ESC
    foot.appendChild(cleanBtn);
    foot.appendChild(rescanBtn);
    popup.appendChild(foot);
    // 弹窗必须挂在遮罩内（mask 的 flex 居中承载；误挂 body 会脱离 flex 容器，
    // 且本卡片无 fixed 定位 → 沉入文档流被遮罩盖住——曾出现「只有遮罩没有内容」）
    mask.appendChild(popup);
    document.body.appendChild(mask);
    // 点遮罩（非内容区）关闭 = 取消（同解锁弹窗语义）；手势配对判据防跨元素松手误关
    bindMaskDismiss(mask, () => this.hideHealthDialog());
    // esc 独立层级（后注册优先）：体检窗开着时 ESC 关体检而不是关主面板
    escManager.register('encrypt-health', {
      isVisible: () => !!(this.healthMask && this.healthMask.style.display === 'flex'),
      close: () => this.hideHealthDialog(),
    });
    this.healthMask = mask;
    this.healthPopup = popup;
  }

  private hideHealthDialog() {
    if (this.healthMask) this.healthMask.style.display = 'none';
    if (this.healthPopup) this.healthPopup.style.display = 'none';
  }

  /** 体检进行中旗标（T9 重入守卫：扫描中「重新体检」/清理后自动复扫不再并发双扫） */
  private _scanning = false;

  /** 体检执行：动态显示（用户拍板）——扫描是长任务（逐镜像 PBKDF2），
   *  顶部实时进度（计数 + 当前对象），发现的问题即时追加，扫完再整理成完整勾选报告。 */
  private async runHealthScan() {
    if (!this.healthPopup) return;
    const body = this.healthPopup.querySelector('#bz-encrypt-health-body') as HTMLElement | null;
    if (!body) return;
    if (this._scanning) return; // 重入直接忽略：两个扫描共享同一 body，进度互踩 + PBKDF2 双跑
    this._scanning = true;
    try {
      // T10 锁定态如实呈现（外部上锁后体检窗若仍开着）：不再被汇报成「0 个问题全绿」；
      // 清理/重扫一并禁用，解锁后重开体检窗自愈
      if (!this.dataManager.unlocked) {
        body.innerHTML = '';
        const locked = document.createElement('div');
        locked.className = 'bz-encrypt-health-summary';
        locked.textContent = t('保险库已上锁，无法体检');
        body.appendChild(locked);
        this.setHealthButtonsDisabled(true);
        return;
      }
      this.setHealthButtonsDisabled(true); // 扫描中禁用清理/重扫（连点/清理并发被旗标+disabled 双路拦下）
      body.innerHTML = '';
      // 骨架：进度区（文本 + 条，宽度为功能性动态计算）+ 实时发现区
      const progress = document.createElement('div');
      progress.className = 'bz-encrypt-health-progress';
      progress.textContent = t('体检中…');
      const bar = uiProgress({ value: 0 });
      bar.el.classList.add('bz-encrypt-health-bar'); // 域内仅保留 8px 下距（styles.css），条形基线走样式库 .bz-progress
      body.appendChild(progress);
      body.appendChild(bar.el);
      const live = document.createElement('div');
      live.className = 'bz-encrypt-health-live';
      const liveTitle = document.createElement('div');
      liveTitle.className = 'bz-encrypt-health-section-title';
      liveTitle.textContent = t('发现的异常');
      live.appendChild(liveTitle);
      body.appendChild(live);
      motionScanStart(this.healthPopup); // 动效层：巡逻扫描线开（句柄入池，finally 必收）
      try {
        const report = await this.dataManager.scanHealth((p) => {
          progress.textContent = t('检查中 {done}/{total} · {name}', { done: p.done, total: p.total, name: truncateName(p.current) });
          bar.setValue(Math.round((p.done / p.total) * 100));
          for (const item of p.found) {
            const row = document.createElement('div');
            row.className =
              'bz-encrypt-health-item ' +
              (item.cat === 'corrupted-body' || item.cat === 'corrupted-attachment'
                ? 'bz-encrypt-health-item--bad'
                : item.cat === 'missing-attachment'
                  ? 'bz-encrypt-health-item--warn'
                  : '');
            row.textContent = item.label;
            live.appendChild(row);
            motionFindRowIn(row); // 动效层：异常发现行微揭出
          }
        });
        // 扫描完成：缓存问题数供概览健康卡（E5）+ 全量重渲染（分类规整 + 勾选框 + 底部按钮计数）
        // T15：时间格式统一 zh-CN 24 小时制（此前 toLocaleString 随环境locale/12小时制漂移）
        this.lastHealth = { issues: report.items.length, lastChecked: new Date().toLocaleString('zh-CN', { hour12: false }) };
        this.renderHealthReport(report, body);
        motionReportIn(body); // 动效层：报告落定——摘要验讫一闪 + 分区接力
        // 概览健康卡即时跟随（若正停在概览视图）
        this.renderNav();
      } catch (e: any) {
        body.innerHTML = '';
        const err = document.createElement('div');
        err.textContent = t('体检失败：{msg}', { msg: e.message });
        body.appendChild(err);
      }
      // 扫描收场（成功/失败两路）：恢复按钮可用（锁定态分支已在上方提前返回保持禁用）
      this.setHealthButtonsDisabled(false);
      motionScanStop(this.healthPopup); // 动效层：扫描线必收（句柄池摘除）
    } finally {
      this._scanning = false;
    }
  }

  /** 体检窗底部两按钮（清理/重扫）禁用态：扫描中与锁定态防重入（true=禁用） */
  private setHealthButtonsDisabled(disabled: boolean): void {
    if (!this.healthPopup) return;
    const clean = this.healthPopup.querySelector<HTMLButtonElement>('#bz-encrypt-health-clean');
    const rescan = this.healthPopup.querySelector<HTMLButtonElement>('#bz-encrypt-health-rescan');
    if (clean) clean.disabled = disabled;
    if (rescan) rescan.disabled = disabled;
  }

  /** 渲染体检报告（UI 保证解锁后调用，integrityChecked 恒 true）：可清理类默认不全选；损坏/缺失只展示 */
  private renderHealthReport(report: HealthReport, body: HTMLElement) {
    body.innerHTML = '';
    const cleanable = report.items.filter((i) => i.cat === 'dead-entry' || i.cat === 'orphan-file');
    const bad = report.items.filter((i) => i.cat === 'corrupted-body' || i.cat === 'corrupted-attachment');
    const missing = report.items.filter((i) => i.cat === 'missing-attachment');
    const summary = document.createElement('div');
    summary.className = 'bz-encrypt-health-summary';
    summary.textContent = t('体检完成：{n} 个问题', { n: report.items.length });
    body.appendChild(summary);
    this.appendCleanableSection(body, cleanable);
    if (bad.length) {
      const sec = document.createElement('div');
      sec.className = 'bz-encrypt-health-section bz-encrypt-health-section--bad';
      const secTitle = document.createElement('div');
      secTitle.className = 'bz-encrypt-health-section-title';
      secTitle.textContent = t('损坏镜像（{n}）——不可清理，请从备份恢复后重试还原', { n: bad.length });
      sec.appendChild(secTitle);
      for (const item of bad) {
        const row = document.createElement('div');
        row.className = 'bz-encrypt-health-item bz-encrypt-health-item--bad';
        row.textContent = item.label;
        row.title = t('损坏的密文镜像，删除即丢失数据');
        sec.appendChild(row);
      }
      body.appendChild(sec);
    }
    if (missing.length) {
      const sec = document.createElement('div');
      sec.className = 'bz-encrypt-health-section';
      const secTitle = document.createElement('div');
      secTitle.className = 'bz-encrypt-health-section-title';
      secTitle.textContent = t('附件镜像缺失（{n}）——还原时该附件将不可用', { n: missing.length });
      sec.appendChild(secTitle);
      for (const item of missing) {
        const row = document.createElement('div');
        row.className = 'bz-encrypt-health-item bz-encrypt-health-item--warn';
        row.textContent = item.label;
        sec.appendChild(row);
      }
      body.appendChild(sec);
    }
    if (!bad.length && !missing.length) {
      const ok = document.createElement('div');
      ok.className = 'bz-encrypt-health-hint';
      ok.textContent = t('全部镜像完整（解密+指纹校验通过）');
      body.appendChild(ok);
    }
    this.updateHealthCleanCount();
  }

  /** 可清理区块：失效条目 + 孤儿密文（checkbox 默认不全选，勾选才计入清理） */
  private appendCleanableSection(body: HTMLElement, items: HealthItem[]) {
    const sec = document.createElement('div');
    sec.className = 'bz-encrypt-health-section bz-encrypt-health-section--clean';
    const secTitle = document.createElement('div');
    secTitle.className = 'bz-encrypt-health-section-title';
    const dead = items.filter((i) => i.cat === 'dead-entry').length;
    const orphan = items.filter((i) => i.cat === 'orphan-file').length;
    secTitle.textContent = items.length
      ? t('可清理（{n}）：{dead} 个失效条目、{orphan} 个孤儿密文', { n: items.length, dead, orphan })
      : t('可清理：无');
    sec.appendChild(secTitle);
    for (const item of items) {
      const row = document.createElement('label');
      row.className = 'bz-encrypt-health-item';
      const box = document.createElement('input');
      box.type = 'checkbox';
      box.className = 'bz-encrypt-health-check';
      box.value = item.key;
      box.checked = false; // 用户拍板（ticket 18）：可清理项默认不全选，勾选即明确同意删除
      box.addEventListener('change', () => this.updateHealthCleanCount());
      row.appendChild(box);
      row.appendChild(document.createTextNode(item.label));
      sec.appendChild(row);
    }
    body.appendChild(sec);
  }

  private updateHealthCleanCount() {
    const btn = document.getElementById('bz-encrypt-health-clean') as HTMLButtonElement | null;
    if (!btn) return;
    btn.textContent = t('清理勾选项 ({n})', { n: this.collectCheckedKeys().length });
  }

  private collectCheckedKeys(): string[] {
    const popup = this.healthPopup;
    if (!popup) return [];
    return [...popup.querySelectorAll<HTMLInputElement>('input.bz-encrypt-health-check:checked')].map((i) => i.value);
  }

  /**
   * 清理勾选项（ticket 18）：执行前二次确认——写明将永久删除的数量（失效条目含残余附件镜像、
   * 孤儿密文），确认后才执行；只处理可清理类（resolveHealth 对损坏/缺失类防御性忽略），
   * 完成后自动重新体检。
   */
  private async confirmHealthCleanup() {
    const keys = this.collectCheckedKeys();
    if (!keys.length) {
      notice(t('未勾选任何可清理项'));
      return;
    }
    // 勾选 key 按类别计数（契约见 data.ts HealthItem：dead-entry=`entry:<id>`、orphan-file=`file:<文件名>`）
    const dead = keys.filter((k) => k.startsWith('entry:')).length;
    const orphan = keys.filter((k) => k.startsWith('file:')).length;
    const parts: string[] = [];
    if (dead > 0) parts.push(t('{n} 条失效条目（含残余附件镜像）', { n: dead }));
    if (orphan > 0) parts.push(t('{n} 个孤儿密文', { n: orphan }));
    void openFlowDialog({
      title: t('清理确认'),
      message: t('{parts}将永久删除，不可恢复', { parts: parts.join('、') }),
      actions: [
        { label: t('取消'), value: 'cancel' },
        // danger（issue 291 评审补）：永久删除密文/失效条目，主按钮不得高亮（手册 §9/§10）
        { label: t('永久删除'), value: 'ok', cta: true, danger: true },
      ],
    }).then((v) => {
      if (v === 'ok') void this.executeHealthCleanup(keys);
    });
  }

  /** 执行清理（二次确认通过后）：resolveHealth 只处理可清理类，完成后自动重新体检 */
  private async executeHealthCleanup(keys: string[]) {
    try {
      const { notes, files } = await this.dataManager.resolveHealth(keys);
      const parts: string[] = [];
      if (notes > 0) parts.push(t('{n} 个失效条目', { n: notes }));
      if (files > 0) parts.push(t('{n} 个孤儿密文', { n: files }));
      notice(parts.length ? t('已清理：{parts}', { parts: parts.join('、') }) : t('已清理所选项'), 'success');
      void this.renderList();
      void this.runHealthScan(); // 清理后重新体检，报告收敛
    } catch (e: any) {
      notifyActionError(e, t('清理'));
    }
  }

  // ---------- 解锁弹窗 ----------
  /**
   * 解锁弹窗：三域共用解锁屏骨架（core/ui/lock-screen，ADR-0124），文案与统计按域注入。
   * 行内报错走 rejectInput（行内 + 通知双通道）；挂 body 弹层自声明 ESC 层（兜底链）。
   */
  /** 解锁输入类失败：行内报错 + 通知双通道（原型为行内报错，插件既有语义保留通知） */
  private rejectInput(msg: string, setErr: (m: string) => void, tone?: 'error' | 'warning'): void {
    setErr(msg);
    notice(msg, tone || undefined);
  }

  /** 面板空白处右键菜单：设置入口（顶栏按原型去掉了设置按钮，收在这里） */
  private openPanelMenu(x: number, y: number): void {
    const actions: ItemAction[] = [
      { icon: 'settings', label: t('保险库设置'), onClick: () => this.openSettings() },
      { icon: 'stethoscope', label: t('保险库体检'), onClick: () => void this.openHealthDialog() },
      // 修改主密码（ADR-0211）：未解锁不进（菜单本身只在解锁态面板内可达）；迁移中数据层拒绝并提示
      { icon: 'key-round', label: t('修改主密码'), onClick: () => this.openChangePassword() },
    ];
    openItemMenu(x, y, actions, true, 'bz-vault-menu');
  }

  /** 解锁屏：三域共用骨架（core/ui/lock-screen），文案与统计按域注入。
   *  N11 单例守卫：已有解锁屏在进行中 → 复用同一 Promise（快速双触发不再连开两层）。 */
  async showPasswordDialog(kind: LockScreenKind = 'vault'): Promise<boolean> {
    // 存活自愈：句柄在而解锁屏 DOM 已被外部摘除（绕过正规取消链）→ 视为已结束，不再复用；
    // el 为 null = 占位构建中（exists()/readLockStats 的 await 窗口），必须复用不可清
    if (activeUnlock) {
      if (activeUnlock.el && !activeUnlock.el.isConnected) activeUnlock = null;
      else return activeUnlock.promise;
    }
    let resolveFn!: (ok: boolean) => void;
    let cancelled = false;
    const promise = new Promise<boolean>((resolve) => { resolveFn = resolve; });
    // 同步占位登记：exists()/readLockStats 的 await 窗口内再触发同样复用（完成构建后补挂 el）
    activeUnlock = {
      el: null as unknown as HTMLElement,
      promise,
      cancel: () => {
        cancelled = true;
        if (activeUnlock?.promise === promise) activeUnlock = null;
        resolveFn(false);
      },
    };
    try {
      return await this.openUnlockScreen(kind, promise, resolveFn, () => cancelled);
    } catch (e) {
      if (activeUnlock?.promise === promise) activeUnlock = null;
      throw e;
    }
  }

  /**
   * 首设屏：三域共用的一块面板（core/ui/setup-screen）。
   * 保险库、加密日记、密码本第一次设密码都落到这里——同一把主密码，同一个样子；
   * 解锁屏仍各穿各的皮，故两者不共用骨架。收场出口唯一：done()。
   */
  private async openFirstSetupScreen(
    promise: Promise<boolean>,
    resolveFn: (ok: boolean) => void
  ): Promise<boolean> {
    let done: (ok: boolean) => void = () => {};
    const su = uiSetupScreen({
      title: t('设置主密码'),
      action: t('设置并解锁'),
      onSubmit: async (pw) => {
        const ok = await this.dataManager.unlock(pw);
        // 首设场景清单原本不存在，unlock 返回 false 只可能是写盘失败——抛给面板亮错误行，
        // 让人清完磁盘原地重试（而不是关屏 + 一条通知，逼他重新走一遍）
        if (!ok) throw new Error(t('设置失败：无法写入清单，请检查磁盘空间后重试'));
        done(true);
        notice(t('密码已设置，数据已加密'), 'success');
      },
      onCancel: () => done(false),
    });
    topifyZ(su.el); // ADR-0067：一次性弹窗，创建即显示即发号
    document.body.appendChild(su.el);
    // 唯一出口：清单例句柄（防悬挂）→ 摘 DOM → 放行等待方（ESC / 点遮罩由组件自己接）
    done = (ok: boolean) => {
      if (activeUnlock && activeUnlock.promise === promise) activeUnlock = null;
      su.close();
      resolveFn(ok);
    };
    // 焦点：元素挂载后再聚焦才生效；移动端 WebView 需二次聚焦才弹键盘
    su.focus();
    setTimeout(() => su.focus(), 150);
    // 单例登记（N11）：进行中复用同一 Promise；cancel 供 closeAllDialogs 收场走正规取消链
    activeUnlock = { el: su.el, promise, cancel: () => done(false) };
    return promise;
  }

  /** 实际构建解锁屏（单例登记在 showPasswordDialog，唯一收场出口为 done()） */
  private async openUnlockScreen(
    kind: LockScreenKind,
    promise: Promise<boolean>,
    resolveFn: (ok: boolean) => void,
    isCancelled: () => boolean
  ): Promise<boolean> {
    const exists = await this.dataManager.exists();
    const meta = LOCK_KIND_META[kind];
    // 占位期已被收场（closeAllDialogs 等）：不再开屏，等待方已按取消放行
    if (isCancelled()) return promise;
    // 首设：三域共用同一块面板（core/ui/setup-screen）。锁屏那套统计卡 / 分段输两次 /
    // 风险块在「还没有任何数据」时全是噪音，故整条换掉，不进下面的解锁屏。
    if (!exists) return this.openFirstSetupScreen(promise, resolveFn);
    // 统计项：会话快照优先，冷启动回落 lock-stats.json 上次快照（ADR-0124 决策 4 修订），都没有才「—」
    const statsRaw =
      this.lockStatsCache[kind] || (await readLockStats(kind)) || meta.stats.map((s) => ({ ...s, num: '—' }));
    const stats = statsRaw.map((s) => ({ ...s, label: t(s.label) }));
    const ls = uiLockScreen({
      kind,
      icon: meta.icon,
      title: t(meta.title),
      sub: t(meta.sub),
      stats,
      action: t(meta.action),
      secText: t('主密码不会存储 · 遗忘将无法恢复密文'),
      secTone: 'warn',
      // 脸谱封面给一颗看得见的退出口（issue 506）：取消 = 不开面板 / 不展示任何数据（ADR-0194 决策 3）
      cancel: kind === 'people' ? t('取消') : undefined,
    });
    topifyZ(ls.el); // ADR-0067：一次性弹窗，创建即显示即发号
    document.body.appendChild(ls.el);
    // 呈报#59/E5：首设风险提醒（triangle-alert）等占位兑现
    mountIcons(ls.el);
    // 动效层：封条验印入场——印章压落 + 标题/统计/输入行接力（销毁确认共用此语汇）
    motionLockScreenIn(ls.el);
    // 挂 body 弹层自声明 ESC 层（兜底链）：解锁屏开着时 ESC 只关解锁屏，不穿透主面板
    const esc = escManager.register('bz-vault-unlock', {
      isVisible: () => ls.el.isConnected,
      close: () => done(false),
    });

    // 唯一出口：清单例句柄（防悬挂）→ 解挂 ESC 层 → 摘 DOM → 放行等待方
    const done = (ok: boolean) => {
      if (activeUnlock && activeUnlock.promise === promise) activeUnlock = null;
      esc.unregister();
      ls.close();
      resolveFn(ok);
    };
    const setErr = (m: string) => {
      ls.setError(m);
      setTimeout(() => { if (ls.input.value) ls.setError(''); }, 2600);
    };

    // 次按钮「取消」（脸谱封面那颗，issue 506）：与点空白 / ESC 同一条收场路——done(false)，
    // 等待方自行决定后续（脸谱开面板那条会发一条「数据在保险库里」的通知）
    if (ls.cancelBtn) ls.cancelBtn.onclick = () => done(false);

    ls.actionBtn.onclick = async () => {
      const pw = ls.input.value;
      if (!pw) { this.rejectInput(t('请输入密码'), setErr); return; }
      // 冷却期内（P2 节流）：拒绝本次尝试并提示剩余等待
      const remainMs = this.unlockCooldownUntil - Date.now();
      if (remainMs > 0) { this.rejectInput(t('尝试过于频繁，请再等 {n} 秒', { n: Math.ceil(remainMs / 1000) }), setErr, 'warning'); return; }
      // T7 busy 防重：派生密钥窗口内回车/连点不再并发 unlock
      ls.setBusy(true);
      try {
        const success = await this.dataManager.unlock(pw);
        if (success) {
          this.resetUnlockThrottle();
          motionUnlockBurst(ls.el.querySelector<HTMLElement>('[data-ls="seal"]')); // 动效层：验讫余韵
          // issue 492 续：解锁成功即快照落盘（清单此刻已在内存）——硬退 / 重载 / 上锁之后，
          // 下次解锁屏都有真实数字，不再依赖「经历一次上锁或走控制器卸载」
          this.captureLockStats();
          done(true);
          const healMsg = this.dataManager.selfHealRolledBack > 0 ? t('；上次未完成的加密已自动回滚，原文未动') : '';
          notice(t('解锁成功{msg}', { msg: healMsg }), 'success');
        } else {
          // 区分「清单损坏」与「密码错误」：损坏必须显式确认后才能重设，绝不静默
          const issue = this.dataManager.manifestIssue;
          if (issue === 'empty' || issue === 'corrupt') {
            ls.setBusy(false); // 损坏确认是独立弹窗：解锁屏复位可输入态，取消后可继续重试
            void openFlowDialog({
              title: t('清单疑似损坏'),
              message:
                t('保险库清单文件为空或无法解析（可能因写入中断/同步冲突损坏）。重设主密码将生成全新空清单，旧加密数据将永久无法恢复。确定重设吗？'),
              actions: [
                { label: t('暂不重设'), value: 'cancel' },
                // danger（issue 291 评审补）：与 password-vault 同名同义的另一份实现——重设会生成
                // 全新空清单、旧加密数据永久无法恢复，破坏性主动作不得高亮（手册 §9/§10）。
                { label: t('仍要重设'), value: 'ok', cta: true, danger: true },
              ],
            }).then((v) => {
              if (v === 'ok') {
                void this.dataManager.unlock(pw, true).then((ok) => {
                  if (ok) {
                    this.resetUnlockThrottle();
                    motionUnlockBurst(ls.el.querySelector<HTMLElement>('[data-ls="seal"]')); // 动效层：验讫余韵
                    done(true);
                    notice(t('已重设主密码（旧数据不可恢复）'), 'warning');
                  } else {
                    this.rejectInput(t('重设失败：无法写入清单'), setErr, 'error');
                  }
                });
              } else {
                notice(t('未重设：请先检查或备份数据文件'), 'warning');
              }
            });
          } else {
            ls.setBusy(false);
            // T11 密码错误单通知（效率新-8）：行内报错与冷却提示合并为一条，不再两连发互顶
            const delaySec = this.registerUnlockFailure();
            motionRejectShake(ls.el); // 动效层：拒盖三摇（固定节拍，不泄露任何输入信息）
            this.rejectInput(t('密码错误，{n} 秒后可重试', { n: delaySec }), setErr, 'error');
            ls.input.value = '';
            ls.focus();
          }
        }
      } catch (e: any) {
        // unlock 抛错（读盘失败等）：复位 busy，弹窗保留可重试，如实报错不静默
        ls.setBusy(false);
        notifyActionError(e, t('解锁'));
      }
    };
    // （输入框回车提交已由 uiLockScreen 内置：Enter → 主按钮，效率整改 13；busy 期按钮 disabled 天然防重）
    // 点遮罩（非内容区）关闭弹窗 = 取消
    bindMaskDismiss(ls.el, () => done(false)); // 手势配对判据（core/mask-dismiss）
    // 焦点：元素挂载后再聚焦才生效；移动端 WebView 需二次聚焦才弹键盘
    ls.focus();
    setTimeout(() => ls.focus(), 150);
    // 单例登记（N11）：进行中复用同一 Promise；cancel 供 closeAllDialogs 收场走正规取消链
    activeUnlock = { el: ls.el, promise, cancel: () => done(false) };
    return promise;
  }

  // ---------- 修改主密码（ADR-0211，issue 508） ----------
  /** 改密屏进行中句柄（两屏接力共用；进行中不重开） */
  private activeChangePw: { el: HTMLElement | null } | null = null;

  /**
   * 修改主密码入口（面板右键菜单 / 命令）：信封结构下只重包清单内的密钥并重加密清单，
   * 数据镜像零接触（ADR-0211）。两屏接力复用解锁屏骨架——屏1 验证当前主密码
   * （同销毁确认语汇），屏2 双输入设置新密码（首设同款确认）。
   */
  openChangePassword(): void {
    if (this.activeChangePw?.el?.isConnected) return; // 进行中不重开
    if (!this.dataManager.unlocked) return; // 命令入口先走解锁屏；面板内调用双保险
    this.activeChangePw = null;
    this.openChangePwVerify();
  }

  /** 改密屏共通壳：挂 body + 动效入场 + ESC/点遮罩收场；返回收场函数（重入防抖句柄同清） */
  private mountChangePwScreen(ls: ReturnType<typeof uiLockScreen>): () => void {
    topifyZ(ls.el);
    document.body.appendChild(ls.el);
    mountIcons(ls.el);
    motionLockScreenIn(ls.el);
    const done = () => {
      this.activeChangePw = null;
      esc.unregister();
      ls.close();
    };
    const esc = escManager.register('bz-vault-changepw', {
      isVisible: () => ls.el.isConnected,
      close: () => done(),
    });
    if (ls.cancelBtn) ls.cancelBtn.onclick = () => done();
    bindMaskDismiss(ls.el, () => done()); // 手势配对判据（core/mask-dismiss）
    ls.focus();
    setTimeout(() => ls.focus(), 150);
    this.activeChangePw = { el: ls.el };
    return done;
  }

  /** 屏1：验证当前主密码（只读 verifyPassword，不触解锁态；同销毁确认「重验封印」语汇） */
  private openChangePwVerify(): void {
    const ls = uiLockScreen({
      kind: 'vault',
      icon: 'key-round',
      title: t('修改主密码'),
      sub: t('请先验证当前主密码'),
      action: t('验证'),
      placeholder: t('当前主密码'),
      secText: t('修改只重加密清单 · 数据文件保持不变'),
      secTone: 'ok',
      cancel: t('取消'),
    });
    const done = this.mountChangePwScreen(ls);
    const setErr = (m: string) => {
      ls.setError(m);
      setTimeout(() => { if (ls.input.value) ls.setError(''); }, 2600);
    };
    ls.actionBtn.onclick = async () => {
      const pw = ls.input.value;
      if (!pw) { this.rejectInput(t('请输入当前主密码'), setErr); return; }
      ls.setBusy(true); // T7 busy 防重（同解锁屏先例）：PBKDF2 窗口内 Enter/连点不并发提交
      try {
        if (await this.dataManager.verifyPassword(pw)) {
          // 深审 P1-2：busy 窗口内 ESC/点遮罩/closeAllDialogs 已收场 → 不再前进（防幽灵弹屏2）
          if (!ls.el.isConnected) return;
          done();
          this.openChangePwNew(pw);
        } else {
          if (!ls.el.isConnected) return;
          ls.setBusy(false);
          this.rejectInput(t('当前主密码不正确'), setErr, 'error');
          ls.input.value = '';
          ls.focus();
        }
      } catch (e: any) {
        if (!ls.el.isConnected) return;
        ls.setBusy(false);
        notifyActionError(e, t('验证主密码'));
      }
    };
  }

  /** 屏2：设置新主密码（双输入 + 牢记勾选，首设同款确认）→ changePassword */
  private openChangePwNew(currentPw: string): void {
    const ls = uiLockScreen({
      kind: 'vault',
      icon: 'key-round',
      title: t('设置新主密码'),
      sub: t('新主密码加密整库清单；各文件密钥随清单保存，数据文件不动'),
      action: t('修改密码'),
      firstSetup: true,
      placeholder: t('新主密码'),
      warningHtml:
        `${vIc('triangle-alert', 14)} ${t('<strong>重要提醒</strong><br>• 新主密码 <b>不会存储</b>，也无法找回，请务必牢记！<br>• 若遗忘新密码，保险库将无法解锁。')}`,
      ackText: t('我已牢记新主密码：遗忘将无法解锁保险库'),
      secText: t('只重加密清单 · 亚秒级完成 · 数据文件不变'),
      secTone: 'ok',
      cancel: t('取消'),
    });
    const done = this.mountChangePwScreen(ls);
    const setErr = (m: string) => {
      ls.setError(m);
      setTimeout(() => { if (ls.input.value) ls.setError(''); }, 2600);
    };
    ls.actionBtn.onclick = async () => {
      const pw = ls.input.value;
      if (!pw) { this.rejectInput(t('请输入新主密码'), setErr); return; }
      if (pw !== ls.input2.value) { this.rejectInput(t('两次密码不一致'), setErr); return; }
      // 不设长度下限（与首设同规则）：密码强度由用户自己把握，插件只校验非空与两遍一致
      if (pw === currentPw) { this.rejectInput(t('新密码不能与当前密码相同'), setErr); return; }
      if (!ls.ackBox?.checked) { this.rejectInput(t('请先勾选确认'), setErr); return; }
      ls.setBusy(true);
      try {
        const ok = await this.dataManager.changePassword(currentPw, pw);
        // 深审 P1-2：等待窗口内已收场 → 静默终了（数据层已生效与否都不再动 UI）
        if (!ls.el.isConnected) return;
        if (ok) {
          motionUnlockBurst(ls.el.querySelector<HTMLElement>('[data-ls="seal"]')); // 动效层：验讫余韵
          done();
          notice(t('主密码已修改，数据文件未变动'), 'success');
        } else {
          ls.setBusy(false);
          this.rejectInput(t('当前主密码不正确，未修改'), setErr, 'error');
          ls.input.value = '';
          ls.focus();
        }
      } catch (e: any) {
        // 迁移中/未就绪等数据层拒绝：如实透传文案，弹窗保留可重试
        if (!ls.el.isConnected) return;
        ls.setBusy(false);
        notifyActionError(e, t('修改主密码'));
      }
    };
  }

  // ---------- 统一工作台渲染 ----------
  /**
   * 共享锁密码载荷装载旗标（效率整改 4：load 仅解锁后首次 renderList 执行——
   * 统计无需逐次刷新，loadCache 本就按密文判等；上锁后复位，下次解锁重新装载）
   */
  private _pwLoadedSinceUnlock = false;

  /** show/解锁/外部变更/资产切换统一入口：加载 → 全量重绘 */
  async renderList() {
    if (!this.listContainer) return;
    // 密码资产数据（未解锁静默，锁屏接管；解锁会话内只装一次，效率整改 4）
    if (this.dataManager.unlocked) {
      if (!this._pwLoadedSinceUnlock) {
        this._pwLoadedSinceUnlock = true;
        try {
          await this.pwDataManager.load();
        } catch (e) {
          /* 密码载荷损坏等：保持空态，详情由 UI 呈现 */
        }
      }
    } else {
      this._pwLoadedSinceUnlock = false;
    }
    this.renderAll();
  }

  /** 全量重绘：导航计数 + 概览/资产内容 + 移动端 + 健康卡 + 顶栏标题 */
  renderAll() {
    if (!this.rootVisible()) return;
    // 锁屏统计快照已从 renderAll 摘除（效率整改 4：快照只在解锁屏消费，不随最高频重绘跑；
    // 快照落点收敛到上锁消费点——由 show/hide/lockNow 侧批次收口）
    this.renderNav();
    this.renderDesktop();
    this.renderMobile();
    // 动效层：按意图播编排（boot 全编排 / 资产切换分块 / 搜索级联 / 默认详情轻揭出），
    // 意图消费即熄——写操作等普通重绘不重播全编（motionRendered 内部判可见性）
    if (this.popup) motionRendered(this.popup);
  }

  /** 列表头搜索框聚焦（openManager 渲染收口后补挂；无列表头/面板未显示时静默） */
  focusListSearch(): void {
    const search = this.deskSearch;
    if (!search) return;
    try {
      search.focus({ preventScroll: true } as any);
    } catch (e) {
      search.focus();
    }
  }

  private rootVisible(): boolean {
    return !!(this.popup && this.popup.style.display === 'flex');
  }

  /** 资产计数 + 导航高亮 */
  private counts(): { note: number; diary: number } {
    const notes = this.dataManager.manifest.notes;
    return {
      note: notes.filter((n) => n.kind !== 'diary-entry' && n.kind !== 'password-vault' && n.kind !== 'people').length,
      diary: notes.filter((n) => n.kind === 'diary-entry').length,
    };
  }

  /**
   * 快照解锁屏统计项（四域各一份）。
   * 清单本身是密文，锁定态无法读计数 —— 故只在解锁期间快照，供下次上锁后的解锁屏显示；
   * 快照同时写明文档 lock-stats.json（core/lock-stats），冷启动回落上次快照而非「—」。
   */
  /**
   * 卸载前统计快照兜底（issue 492）：直接关 Obsidian / 重载插件不走 lockNow——解锁态下本次
   * 会话的统计从未落盘，下次解锁屏（含 482 的 people 档）冷启动只能回落旧值或「—」。
   * T12 同款守卫：仅解锁态补拍（锁定态清单已清，拍了也是零值）。
   */
  captureForUnload(): void {
    if (this.dataManager.unlocked) this.captureLockStats();
  }

  private captureLockStats(): void {
    try {
      const all = this.dataManager.manifest?.notes || [];
      const kb = (b: number) => (b > 0 ? (b / 1024).toFixed(1) + ' KB' : '—');
      const stat = (list: SafeNote[], labels: [string, string, string]): LockScreenStat[] => {
        const atts = list.reduce((s, n) => s + n.attachments.length, 0);
        const bytes = list.reduce((s, n) => s + n.attachments.reduce((b, a) => b + (a.blobSize || 0), 0), 0);
        return [{ num: String(list.length), label: labels[0] }, { num: String(atts), label: labels[1] }, { num: kb(bytes), label: labels[2] }];
      };
      this.lockStatsCache.vault = stat(
        all.filter((n) => n.kind !== 'diary-entry' && n.kind !== 'password-vault' && n.kind !== 'people'),
        ['笔记条目', '随库附件', '附件密文'],
      );
      this.lockStatsCache.diary = stat(
        all.filter((n) => n.kind === 'diary-entry'),
        ['加密条目', '随库附件', '附件密文'],
      );
      // people 档（issue 482）：脸谱解锁屏统计 = 联系人数 / 随记录附件（头像）/ 附件密文。
      // 清单级计数不解密正文；脸谱面板只经 ensureSafeUnlocked('people') 走到解锁，快照在此顺带刷新
      this.lockStatsCache.people = stat(
        all.filter((n) => n.kind === 'people'),
        ['联系人', '随记录附件', '附件密文'],
      );
      const plats = this.pwDataManager.platforms();
      // password-vault 档 = 共享锁解锁屏统计（密码本域锁屏同款口径）；encrypt 侧代为快照：
      // 只经保险库解锁的会话也能刷新该档（ADR-0158 后密码视图已摘，快照链路保留）
      this.lockStatsCache['password-vault'] = [
        { num: String(plats.length), label: '平台' },
        { num: String(this.pwDataManager.pwData.length), label: '口令条目' },
        { num: String(plats.filter((p) => this.pwDataManager.hasFav(p.platform)).length), label: '收藏' },
      ];
      // 快照即落明文档（fire-and-forget：统计丢一拍不伤数据，下次解锁会重写）
      for (const k of ['vault', 'diary', 'password-vault', 'people'] as LockScreenKind[]) {
        void writeLockStats(k, this.lockStatsCache[k]!).catch(() => {});
      }
    } catch (e) {
      /* 清单不可读时保持上一次快照 */
    }
  }

  /** 解锁屏统计快照（会话内缓存；冷启动回落 lock-stats.json 上次快照，见 core/lock-stats） */
  private lockStatsCache: Partial<Record<LockScreenKind, LockScreenStat[]>> = {};

  private renderNav() {
    const c = this.counts();
    const setCnt = (a: string, v: number) => {
      const el = this.popup!.querySelector(`[data-cnt="${a}"]`);
      if (el) el.textContent = String(v);
    };
    // 概览计数/健康卡口径：密码本已移出保险库面板，只算库内加密资产（笔记+日记）
    setCnt('overview', c.note + c.diary);
    setCnt('note', c.note);
    setCnt('diary', c.diary);
    this.desk.nav.querySelectorAll('.bz-vault-item').forEach((el) => {
      const on = el.getAttribute('data-asset') === this.asset;
      el.classList.toggle('on', on);
      el.setAttribute('aria-current', on ? 'true' : 'false');
    });
    this.mob.seg.querySelectorAll('.sg').forEach((el) => {
      const on = el.getAttribute('data-masset') === this.asset;
      el.classList.toggle('on', on);
      el.setAttribute('aria-current', on ? 'true' : 'false');
    });
    // 健康卡（真实体检状态：未体检/健康/N 个待处理；点击直达体检——绑定见 bindVaultShell）
    const ht = this.popup!.querySelector('[data-health-t]');
    const hd = this.popup!.querySelector('[data-health-d]');
    const dot = this.popup!.querySelector<HTMLElement>('.bz-vault-health .okdot');
    if (ht) ht.textContent = c.note + c.diary ? t('保险库健康') : t('保险库为空');
    if (hd) {
      if (!this.lastHealth) hd.textContent = t('未体检 · 点此体检');
      else if (this.lastHealth.issues === 0) hd.textContent = t('体检通过 · {at}', { at: this.lastHealth.lastChecked });
      else hd.textContent = t('{n} 个待处理 · 点此查看', { n: this.lastHealth.issues });
    }
    if (dot) {
      // 状态不只靠颜色（WCAG 1.4.1）：文案已随状态变化，色点仅作辅助佐证
      const color = !this.lastHealth
        ? 'var(--bz-text-3)'
        : this.lastHealth.issues > 0
          ? 'var(--bz-warning)'
          : 'var(--bz-success)';
      dot.style.background = color;
      dot.style.boxShadow = 'none';
    }
  }

  /** 概览统计（供 overviewHTML；口径与 captureLockStats 的 vault 档一致：附件/字节只算纯笔记） */
  private overviewStats(): OverviewStats {
    const c = this.counts();
    const vaultNotes = [...this.dataManager.manifest.notes].filter((n) => n.kind !== 'password-vault' && n.kind !== 'people');
    const pureNotes = vaultNotes.filter((n) => n.kind !== 'diary-entry');
    const attachments = pureNotes.reduce((s, n) => s + n.attachments.length, 0);
    const attBytes = pureNotes.reduce((s, n) => s + n.attachments.reduce((b, a) => b + (a.blobSize || 0), 0), 0);
    // 密码本已移出保险库面板，概览流水只收笔记/日记（diary 行按真实值落加密日记列表）
    // 效率/一致性整改：先全量映射 {note, ts} → ts 降序排序 → 再 slice(0,6)——
    // 旧实现先 slice(0,6) 后排序，实际显示的是清单里最早的 6 条
    const candidates = vaultNotes.map((n) => ({
      n,
      kind: (n.kind === 'diary-entry' ? 'diary' : 'note') as 'note' | 'diary',
      ts: Date.parse(n.createdAt || '') || 0,
    }));
    candidates.sort((a, b) => b.ts - a.ts);
    const recent: Array<{ kind: 'note' | 'diary'; id?: string; title: string; sub: string; time: string; ts: number }> = [];
    for (const { n, kind, ts } of candidates.slice(0, 6)) {
      recent.push({
        kind,
        id: n.id, // 笔记/日记均可定位：点击流水直落对应资产列表并选中该条目
        title: n.title,
        sub: t('{n} 个附件 · {path}', { n: n.attachments.length, path: n.path }),
        time: formatRelativeTime(n.createdAt),
        ts,
      });
    }
    return {
      counts: c,
      attachments,
      attBytes,
      recent: recent.slice(0, 6).map(({ kind, id, title, sub, time }) => ({ kind, id, title, sub, time })),
      health: this.lastHealth, // E5：随最近一次体检结果更新（未体检 null → 显示「未体检」）
    };
  }

  /** 桌面区渲染（中列表 + 右详情按资产分发） */
  private renderDesktop() {
    // 资产未变时保留列表头（连同搜索框）：搜索/选中触发的重渲染若把输入框一起重建，
    // 输入焦点与光标会丢——搜索框从顶栏下移到列表头后新增的约束（评审 2026-09-12）。
    const keepHead = this._lastRenderedAsset === this.asset && (this.asset === 'note' || this.asset === 'diary');
    if (!keepHead) this.desk.list.innerHTML = '';
    this.desk.detail.innerHTML = '';
    // 概览跨栏（评审）：概览横跨中列表 + 右详情两栏
    this.setOverviewSpan(this.asset === 'overview');
    this._lastRenderedAsset = this.asset;
    if (this.asset === 'overview') {
      this.renderDeskOverview();
      return;
    }
    const kind: 'note' | 'diary' = this.asset;
    this.renderDeskNotes(kind, keepHead);
  }

  /** 概览跨栏开关：概览内容横跨「中列表 + 右详情」——隐藏中列表栏，让详情铺满整行 */
  private setOverviewSpan(on: boolean): void {
    this.popup!.querySelector('.bz-vault-pane')?.classList.toggle('is-overview', on);
  }

  /** 顶栏标题（各资产渲染器共用出口）。副标题已按评审去掉——条目数由列表头「N 项」承担 */
  private setVaultHead(title: string): void {
    (this.popup!.querySelector('[data-vault-title]') as HTMLElement).textContent = title;
  }

  /** 桌面概览：hero 计数 + 统计卡 + 最近 + 体检摘要（点击跳资产/动作） */
  private renderDeskOverview() {
    const stats = this.overviewStats();
    this.setVaultHead(t('保险库'));
    const detail = this.desk.detail;
    const area = document.createElement('div');
    area.className = 'bz-vault-area';
    area.innerHTML = overviewHTML(stats);
    this.bindOverviewArea(area);
    detail.appendChild(area);
  }

  /**
   * 概览区交互绑定（桌面跨栏区 / 移动概览页共用，效率整改 4——移动概览此前零绑定全哑：
   * hero 按钮/统计卡/最近流水/体检卡点了没反应）。
   * 流水行按 data-recent 真实资产值分流（diary 行落加密日记列表并定位条目）。
   */
  private bindOverviewArea(area: HTMLElement): void {
    // 空态走 emptyHtmlStr 字符版（<i data-lucide> 占位）→ 挂载后统一兑现（core mountIcons 单源）
    mountIcons(area);
    // 概览卡/hero 点击 → 资产跳转（卡片统一落加密笔记；pw 残留值由 setAssetFromNav 兜底收敛）
    area.querySelectorAll('.card[data-nav]').forEach((el) =>
      el.addEventListener('click', () => this.setAssetFromNav((el.getAttribute('data-nav') as VaultAsset)))
    );
    area.querySelector('[data-hero="lock-note"]')?.addEventListener('click', () => this.onLockCurrentNote?.());
    // hero「体检」按钮 + 概览体检卡（整卡可点）都直达体检
    area.querySelectorAll('[data-hero="health"]').forEach((el) =>
      el.addEventListener('click', () => void this.openHealthDialog())
    );
    area.querySelector('[data-hero="recent-all"]')?.addEventListener('click', () => this.setAssetFromNav('note'));
    area.querySelectorAll('.bz-vault-minirow[data-recent]').forEach((el) =>
      el.addEventListener('click', () => {
        // 原型口径：点流水 → 落对应资产列表并定位该条目
        const rid = el.getAttribute('data-recent-id');
        if (rid) this._selNoteId = rid;
        this.setAssetFromNav(el.getAttribute('data-recent') as 'note' | 'diary');
      })
    );
  }

  /** 桌面加密笔记/日记：列表 + 详情（异步解密日记正文预览） */
  /**
   * 桌面加密笔记/日记：列表 + 详情。
   * @param keepHead 复用已有列表头（资产未变的刷新路径）——搜索框就在列表头里，
   *   整块重建会让正在输入的用户掉焦点，故只有切资产/首次渲染才重建它。
   */
  private renderDeskNotes(kind: 'note' | 'diary', keepHead = false) {
    const list = this.desk.list;
    const detail = this.desk.detail;
    const kw = this.searchKw;
    let notes = [...this.dataManager.manifest.notes]
      .filter((n) => (kind === 'diary' ? n.kind === 'diary-entry' : n.kind !== 'diary-entry' && n.kind !== 'password-vault' && n.kind !== 'people'))
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
    // 顶栏只留标题；列表头按评审再去掉「全部加密笔记 · N 项」，只留搜索框（仅笔记资产）
    this.setVaultHead(kind === 'note' ? t('笔记') : t('加密日记'));
    if (kw) {
      const lower = kw.toLowerCase();
      notes = notes.filter((n) => (n.title || '').toLowerCase().includes(lower) || (n.path || '').toLowerCase().includes(lower));
    }
    let listBody = keepHead ? list.querySelector<HTMLElement>('.bz-vault-lc-body') : null;
    // 滚位保留（效率整改 2）：全量重建前记录 scrollTop，行挂载完毕后还原——
    // 行选中/搜索防抖/写操作重绘不再把视口跳回顶部（重建瞬间高度塌陷会钳到 0）
    const prevScroll = listBody ? listBody.scrollTop : 0;
    if (!listBody) {
      list.innerHTML = '';
      // 列表头按评审去掉标题与计数，只剩搜索框；日记条目视图（无搜索语义）直接无头。
      // 壳收编 core .bz-search 公共壳 + .bz-input 基线（呈报#60/E4，样式单源 components.css E 段）
      if (kind === 'note') {
        const head = document.createElement('div');
        head.className = 'bz-vault-lc-head';
        head.innerHTML = `<div class="bz-search"><i data-lucide="search" class="bz-ic"></i><input class="bz-input" placeholder="${t('搜索笔记…')}" data-vault-search>${searchClearHtml()}</div>`;
        list.appendChild(head);
        // 呈报#59/E5：壳内搜索图标占位兑现（bindSearchInput 绑 input 引用，不受 mountIcons 替换影响）
        mountIcons(head);
        const headSearch = head.querySelector<HTMLInputElement>('[data-vault-search]');
        if (headSearch) {
          headSearch.value = kw;
          this.bindSearchInput(headSearch, false);
          this.syncSearchClear(); // 带词重建（防御路径）时 ✕ 同步显隐
        }
      }
      listBody = document.createElement('div');
      listBody.className = 'bz-vault-lc-body';
      list.appendChild(listBody);
    } else {
      listBody.innerHTML = '';
    }
    if (!notes.length) {
      // 空态走组件库 uiEmpty（.bz-empty 基线）
      listBody.replaceChildren(
        uiEmpty(
          kind === 'note'
            ? { title: t('还没有笔记'), desc: t('用「加密当前笔记」把整篇笔记移入保险库') }
            : { title: t('还没有加密日记'), desc: t('在日记本里右键点「加密」，这条日记就会收进这里') }
        )
      );
      return;
    }
    const selId = this._selNoteId && notes.some((n) => n.id === this._selNoteId) ? this._selNoteId : notes[0].id;
    for (const n of notes) {
      const row = document.createElement('div');
      row.innerHTML = noteRowHTML(n, kind, n.id === selId);
      const el = row.firstElementChild as HTMLElement;
      el.addEventListener('click', () => {
        this._selNoteId = n.id;
        this.renderDesktop();
      });
      el.addEventListener('dblclick', () => {
        if (this.previewMask) registerSheetCompanion(this.previewMask);
        void this.openPreview(n);
      });
      this.attachNoteDrawer(el, n, kind);
      listBody.appendChild(el);
    }
    // 呈报#59/E5：行内资产图标（file-lock/book-lock）占位兑现
    mountIcons(listBody);
    if (keepHead) listBody.scrollTop = prevScroll; // 滚位还原（同资产刷新路径；切资产从顶部起算）
    this.renderNoteDetail(detail, notes.find((n) => n.id === selId) || notes[0], kind);
  }

  private _selNoteId: string | null = null;

  /** 加密笔记/日记详情（异步解密日记正文 + 图片视频） */
  private renderNoteDetail(detail: HTMLElement, note: SafeNote, kind: 'note' | 'diary') {
    const plain = kind === 'diary' ? this._diaryPlain[note.id] : undefined;
    detail.innerHTML = noteDetailHTML(note, kind, plain);
    // 呈报#59/E5：详情卡大图标 + 动作按钮图标占位兑现
    mountIcons(detail);
    this.bindNoteDetail(detail, note, kind);
    // 详情的 ⋮ 菜单按评审去掉（桌面端右上角三点）：行级操作改从**行右键菜单**进入
    // （attachNoteDrawer 同一套 attachItemActions，功能不丢，只是不再有第二个入口）
    // 无 kind 过滤（正文预览异步）
    if (kind === 'diary') {
      /* 「点开加密日记只显示文字」改掉（2026-11-06 用户要求）：图与视频铺在正文下面，
         按保险库的预览设置走（有压缩预览先显缩略图，点开才解密原层）。 */
      void this.fillDiaryMedia(detail, note, plain);
      if (!this._diaryPlain[note.id]) {
        void this.dataManager
          .decryptNoteBody(note)
          .then((plain) => {
            // E3：解密耗时窗口内用户可能已切走资产——除条目 id 外还须验当前资产，
            // 否则切到「密码」后半秒详情区被日记卡盖掉（导航高亮停在密码）
            if (plain !== null && this.asset === 'diary' && this._selNoteId === note.id) {
              this._diaryPlain[note.id] = plain;
              this.renderNoteDetail(detail, note, kind);
              // 动效层：日记正文解密落定——正文预览块显影（异步解密窗口的收束一拍）
              const pre = detail.querySelector<HTMLElement>('.note.pre');
              if (pre) motionRevealBody(pre);
            }
          })
          .catch(() => {});
      }
    }
  }

  /** 详情卡动作绑定（桌面右栏与移动二级页共用一份） */
  private bindNoteDetail(detail: HTMLElement, note: SafeNote, kind: 'note' | 'diary'): void {
    const bind = (a: string, fn: () => void) => {
      detail.querySelector(`[data-detail="${a}"]`)?.addEventListener('click', (e) => {
        e.stopPropagation();
        fn();
      });
    };
    bind('preview', () => {
      if (this.previewMask) registerSheetCompanion(this.previewMask);
      void this.openPreview(note);
    });
    bind('restore', () => this.confirmRestore(note));
    bind('delete', () => this.confirmDeleteNote(note));
    bind('restore-diary', () => this.confirmRestoreDiary(note));
    bind('copy-diary', () => this.copyDiaryText(note));
    bind('destroy-diary', () => this.confirmDestroyDiary(note));
    void kind; // 动作集已按 data-detail 分流，kind 保留给后续差异化
  }

  /**
   * 加密日记详情里的图与视频（2026-11-06 用户要求：文字旁边也要看得到图）：
   * - 顺序：正文里出现的先后，没被引用的接在后面；
   * - 有压缩预览层先显缩略图/视频封面，点它才解密原始层（大视频不直接进内存）；
   * - `encryptAutoLoadOriginal` 开着时自动解密全部**原图**——与预览窗同一套保险库设置；
   *   视频保持点击按需加载（几十 MB 视频的原始 base64 → Blob 会整段驻留内存，且设置文案就是「原图」）。
   */
  private async fillDiaryMedia(root: HTMLElement, note: SafeNote, plain?: string): Promise<void> {
    const box = root.querySelector<HTMLElement>('[data-diary-media]');
    if (!box) return;
    const media = note.attachments.filter((a) => a.kind === 'image' || a.kind === 'video');
    if (!media.length) return;
    const ordered: SafeAttachment[] = [];
    if (plain) {
      const { slots, inlined } = collectMediaSlots(plain, note.attachments);
      for (const s of slots) {
        if (s.attachment && media.includes(s.attachment) && !ordered.includes(s.attachment)) {
          ordered.push(s.attachment);
        }
      }
      for (const a of media) if (!inlined.has(a.path) && !ordered.includes(a)) ordered.push(a);
    } else {
      ordered.push(...media);
    }
    let previews: (string | null)[];
    try {
      previews = await Promise.all(ordered.map((a) => this.diaryPreviewOf(note.id, a)));
    } catch {
      previews = ordered.map(() => null);
    }
    if (!box.isConnected) return; // 解密窗口内详情被重建/切走：这批结果作废（旧容器已离树）
    box.innerHTML = '';
    ordered.forEach((a, i) => {
      const wrap = document.createElement('div');
      wrap.innerHTML = mediaHtml(a, previews[i]);
      if (wrap.firstElementChild) box.appendChild(wrap.firstElementChild);
    });
    if (!box.childElementCount) return;
    this.bindMediaClicks(box, ordered);
    if (this.config.autoLoadOriginal) {
      // 只自动加载图片：视频原始层体积大（几十 MB 的解密结果会以 Blob 形式驻留内存）
      box
        .querySelectorAll<HTMLElement>('.bz-encrypt-preview-slot[data-kind="image"]')
        .forEach((slot) => slot.click());
    }
  }

  /**
   * 解密一张附件的预览层（详情内缓存）：同一 `noteId|path` 只解一次——
   * 首帧与正文落定后的重绘共用；上锁清空（迟到的解密结果不回填，防明文跨锁驻留）。
   */
  private async diaryPreviewOf(noteId: string, a: SafeAttachment): Promise<string | null> {
    const key = noteId + '|' + a.path;
    if (this._diaryPreviewCache.has(key)) return this._diaryPreviewCache.get(key)!;
    if (!a.hasPreview) {
      this._diaryPreviewCache.set(key, null);
      return null;
    }
    const du = await this.dataManager.decryptPreview(a).catch(() => null);
    if (this.dataManager.unlocked) this._diaryPreviewCache.set(key, du);
    return du;
  }

  /** 整体清空日记详情明文缓存（上锁/外部上锁/安全模式隐藏共用） */
  private clearDiaryCaches(): void {
    this._diaryPlain = {};
    this._diaryPreviewCache.clear();
  }

  /** 丢掉某条日记的详情明文缓存（还原回日记 / 彻底销毁后条目已出库） */
  private dropDiaryCaches(noteId: string): void {
    delete this._diaryPlain[noteId];
    const prefix = noteId + '|';
    for (const k of [...this._diaryPreviewCache.keys()]) {
      if (k.startsWith(prefix)) this._diaryPreviewCache.delete(k);
    }
  }

  /** 笔记/日记动作集（行卡抽屉与移动详情页 ⋮ 共用） */
  private noteDrawerActions(note: SafeNote, kind: 'note' | 'diary'): { actions: ItemAction[]; opts: ItemActionsOptions } {
    const isDiary = kind === 'diary';
    const actions: ItemAction[] = [];
    actions.push({
      icon: 'eye',
      label: isDiary ? t('预览正文') : t('预览'),
      keepOpen: true,
      onClick: () => {
        if (this.previewMask) registerSheetCompanion(this.previewMask);
        void this.openPreview(note);
      },
    });
    if (isDiary) {
      actions.push({
        icon: 'download',
        label: t('还原回日记'),
        onClick: () => this.confirmRestoreDiary(note),
      });
      actions.push({
        icon: 'trash-2',
        label: t('彻底销毁'),
        kind: 'danger',
        onClick: () => this.confirmDestroyDiary(note),
      });
    } else {
      actions.push({
        icon: 'undo-2',
        label: t('还原'),
        kind: 'danger',
        onClick: () => this.confirmRestore(note),
      });
      actions.push({
        icon: 'trash-2',
        label: t('删除'),
        kind: 'danger',
        onClick: () => this.confirmDeleteNote(note),
      });
    }
    return { actions, opts: { sheetHead: this.buildSheetHead(note, isDiary) } };
  }

  /** 笔记行/详情统一右键抽屉（预览/还原/删除） */
  private attachNoteDrawer(el: HTMLElement, note: SafeNote, kind: 'note' | 'diary'): void {
    const { actions, opts } = this.noteDrawerActions(note, kind);
    attachItemActions(el, actions, opts);
  }

  private buildSheetHead(note: SafeNote, isDiary = false): HTMLElement {
    const head = document.createElement('div');
    head.className = 'bz-item-sheet-entry';
    const body = document.createElement('div');
    body.style.cssText = 'display:flex; align-items:flex-start; gap:10px;';
    const emoji = document.createElement('span');
    emoji.className = 'bz-item-sheet-emoji';
    // 抽屉头资产图标：lucide 锁系（笔记=文件锁 / 日记=本子锁，对齐保险库资产图标语言），不用 emoji
    emoji.innerHTML = vIc(isDiary ? 'book-lock' : 'file-lock', 16);
    // 呈报#59/E5：占位兑现
    mountIcons(emoji);
    body.appendChild(emoji);
    const info = document.createElement('div');
    info.style.cssText = 'flex:1; min-width:0;';
    const titleEl = document.createElement('div');
    titleEl.className = 'bz-item-sheet-title';
    titleEl.textContent = note.title;
    info.appendChild(titleEl);
    const s = document.createElement('div');
    s.className = 'bz-item-sheet-sub';
    s.textContent = t('{time} · {n} 个附件', { time: formatRelativeTime(note.createdAt), n: note.attachments.length });
    info.appendChild(s);
    body.appendChild(info);
    head.appendChild(body);
    return head;
  }

  /**
   * 卸载/上锁收场：清 body 上的一次性弹层（幂等）。
   * - 进行中的解锁屏先走正规取消链（done(false)）：解挂 ESC 层 + 等待方 resolve(false) 不悬挂；
   * - 现行解锁屏/销毁确认走 core uiLockScreen 直挂 body（bz-lockscreen--mask）：摘 DOM 后
   *   其 ESC 层 isVisible(=isConnected) 自灭——禁用/重载插件不再残留可交互锁屏（新-3）；
   * - 体检窗挂独立 id 遮罩，一并收起（窗内为密文体检发现，不随上锁残留）。
   */
  closeAllDialogs(): void {
    if (activeUnlock && activeUnlock.el?.isConnected) activeUnlock.cancel();
    this.activeChangePw = null; // 改密屏（bz-lockscreen--mask）：DOM 由下方统一摘除，句柄同清
    document.querySelectorAll('body > .bz-vault-dlg-mask').forEach((el) => el.remove());
    // ui 新-8：body 锁屏按 kind 过滤——只拆自家（vault）解锁屏/销毁确认，不越界代拆他域
    // （密码本快速取密 ensureSafeUnlocked / 日记域）挂在 body 的解锁屏。对齐 onExternalLock
    // 的边界口径（「他域解锁屏与本次上锁无关」）：否则快速取密输密码时 ESC 关保险库面板
    // 会把取密解锁屏一并拆掉，输入丢弃、快速取密静默终止。
    document.querySelectorAll('body > .bz-lockscreen--mask').forEach((el) => {
      if (el.classList.contains('bz-lockscreen--password-vault') || el.classList.contains('bz-lockscreen--diary')) return;
      el.remove();
    });
    this.hideHealthDialog();
    // 批B残款收口：流程确认框（还原/清理等 openFlowDialog）挂 body 独立浮层，上锁收场一并取消
    cancelActiveFlowDialog();
  }

  /**
   * 流程确认框（取消 / 确认 cta）：笔记/日记动作共用。
   * `danger`（issue 291 评审补）= 主动作是删除/销毁类 → 弹窗挂 `.bz-flow-dialog--danger`，
   * 主按钮降为中性底 + 红字（设计手册 §9/§10）。默认 false（还原等非破坏动作保持高亮）。
   * password-vault 的 `askConfirm` 已随 issue 365 一并收编同一 core 流程框（两域同源）。
   */
  private askConfirm(
    title: string,
    message: string,
    okLabel: string,
    danger: boolean,
    onYes: () => void
  ): void {
    void openFlowDialog({
      title,
      message,
      actions: [
        { label: t('取消'), value: 'cancel' },
        { label: okLabel, value: 'ok', cta: true, danger },
      ],
    }).then((v) => {
      if (v === 'ok') onYes();
    });
  }

  // 敏感文本复制（含降级兜底）+ 60s 自动清空：收口 core/utils copySensitiveWithFallback
  // （issue 365：与 password-vault 两份逐字雷同的兜底实现一并删除，两域消费同一实现）。

  private setAssetFromNav(a: VaultAsset): void {
    // 资产兜底：pw 入口已随 ADR-0158 摘除，旧停留值残留统一落 note（diary 是正规资产，ADR-0158 拍板回潮）
    if ((a as string) === 'pw') a = 'note';
    this.asset = a;
    lastVisitedAsset = a; // 记住停留资产：下次打开直落
    this.desk.nav.querySelectorAll('.bz-vault-item').forEach((el) =>
      el.classList.toggle('on', el.getAttribute('data-asset') === a)
    );
    this.mob.seg.querySelectorAll('.sg').forEach((el) =>
      el.classList.toggle('on', el.getAttribute('data-masset') === a)
    );
    motionArmSwitch(); // 动效层：资产切换——新内容分块揭出
    this.renderAll();
  }

  /**
   * 解锁成功落点：直落加密笔记资产并聚焦搜索框——
   * 面板已只管加密笔记（密码本入口移除），打开即进入笔记列表多点一行都不用。
   * 方法名保留快速取密时代的旧称，稳住调用面与测试面。
   */
  enterPwQuickAccess(): void {
    if (!this._initialized) return;
    this.setAssetFromNav('note');
    // 搜索框现在在列表头里（随渲染重建）→ 渲染完之后现取；面板尚未渲染时跳过聚焦
    const search = this.deskSearch;
    if (!search) return;
    search.value = '';
    try {
      search.focus({ preventScroll: true } as any);
    } catch (e) {
      search.focus();
    }
  }

  /** 直落上次停留资产（已解锁直接打开面板时；无记忆回落加密笔记） */
  restoreLastAsset(): void {
    if (!this._initialized) return;
    this.setAssetFromNav(lastVisitedAsset);
  }

  /** 立即上锁（锁屏接管）。@param silent E11：安静上锁（触发方自带通知，如空闲自动上锁），hide 不再补一条 */
  lockNow(silent = false): void {
    // 动效层：铁门横档合拢盖住随后的同步重绘——门后换好锁定态，门开即是锁定世界
    // （安全模式下紧随的 hide 会让面板换 collapse 替身继续沉没：门合上、库沉走）
    if (this.popup) motionLockSealing(this.popup);
    // T12：统计快照挪消费点——上锁前快照一次（lock() 会清空清单，锁后只能取到零值）
    if (this.dataManager.unlocked) this.captureLockStats();
    this.dataManager.lock();
    this.pwDataManager.lock(); // 共享锁：本侧密码明文缓存一并清出
    this._selNoteId = null;
    this.clearDiaryCaches();
    // E3：收敛回概览 + 锁态文案——避免停在「笔记」视图显示空态，
    // 视觉像"清空"而非"上锁"
    this.asset = 'overview';
    // E5：上锁后体检结果无意义，复位未体检态
    this.lastHealth = null;
    // 解锁会话计时终止（已解锁时长/无交互自动上锁）
    this.unlockedAt = null;
    this.stopSessionTimers();
    // 收场（N9/新-2 同根）：预览明文浮层 + body 弹层随上锁一并收起（非安全模式面板保持打开也照收）
    this.closePreview();
    this.closeAllDialogs();
    this.notifyUnlockUi();
    if (this.isSecurityMode()) {
      // G：与 hide() 同双口径（securityMode 可能只写在旧全局键上——单读 config 会漏上锁）
      this.hide(silent);
    }
  }

  /**
   * 外部上锁清场（N10 事件侧）：他域/密码本面板直调 SafeManager.lock() 不经本域 lockNow/hide，
   * 经 encrypt:unlock-changed(false) 兜底——清会话明文与选择态、收起预览/体检浮层、面板收起
   * （重开走状态栏重新解锁，hero 动态文案归 vault-assets-view 并行批）。
   * 刻意不走 hide()：hide 的安全模式分支会再调 lock()，unlock-changed(false) 会递归重入；
   * 也不全量扫 body 锁屏——他域（如日记）的解锁屏与本次上锁无关，不越界代拆。
   */
  private onExternalLock(): void {
    // 非活实例（popup 已摘/未挂载）不抢戏：重载与测试场景存在多实例并存
    if (!this._initialized || !this.popup?.isConnected) return;
    this.closePreview();
    this.hideHealthDialog();
    this._selNoteId = null;
    this.clearDiaryCaches();
    this.lastHealth = null;
    this.unlockedAt = null;
    this.stopSessionTimers();
    if (this.mask) this.mask.style.display = 'none';
    if (this.popup) this.popup.style.display = 'none';
    // T12 快照兜底：此刻清单已被 lock() 清空，重拍会以零值覆盖真实统计——
    // 仅防御异常时序（事件先于清单清空）才补拍得到真实值，否则保持上次快照
    if (this.dataManager.unlocked) this.captureLockStats();
  }

  /** 解锁态变更后 UI 同步（Controller attachStatusBar 也调；锁屏/已解锁文本 + 重绘）。未建 DOM 时静默 */
  notifyUnlockUi(): void {
    if (!this.popup || !this._initialized) return;
    const st = this.popup.querySelector('[data-mob-unlock]');
    if (st) st.textContent = this.dataManager.unlocked ? t('已解锁') : t('已锁定');
    // 解锁会话起点（供左栏「已解锁时长」计时；上锁清零）
    if (this.dataManager.unlocked) {
      if (this.unlockedAt === null) this.unlockedAt = Date.now();
    } else {
      this.unlockedAt = null;
    }
    this.updateUnlockDuration();
    this.renderAll();
  }

  // ---------- 移动端渲染 ----------
  private renderMobile() {
    const body = this.mob.body;
    body.innerHTML = '';
    const c = this.counts();
    if (this.asset === 'overview') {
      const area = document.createElement('div');
      area.className = 'bz-vault-mob-overview';
      area.innerHTML = overviewHTML(this.overviewStats());
      this.bindOverviewArea(area); // 效率整改 4：移动概览与桌面共用一套绑定（此前零绑定全哑）
      body.appendChild(area);
      return;
    }
    // 笔记/日记
    const kind = this.asset;
    const notes = [...this.dataManager.manifest.notes]
      .filter((n) => (kind === 'diary' ? n.kind === 'diary-entry' : n.kind !== 'diary-entry' && n.kind !== 'password-vault' && n.kind !== 'people'))
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
    const kw = this.searchKw;
    const filtered = kw
      ? notes.filter((n) => (n.title || '').toLowerCase().includes(kw.toLowerCase()) || (n.path || '').toLowerCase().includes(kw.toLowerCase()))
      : notes;
    if (!filtered.length) {
      // G：日记空态不复用笔记文案（移动端此前恒显「加密当前笔记」引导，日记条目无从入口）；空态走 uiEmpty
      body.replaceChildren(
        uiEmpty(
          kind === 'diary'
            ? { title: t('还没有加密日记'), desc: t('在日记本里右键点「加密」，这条日记就会收进这里') }
            : { title: t('还没有笔记'), desc: t('用「加密当前笔记」把整篇笔记移入保险库') }
        )
      );
      return;
    }
    for (const n of filtered) {
      const row = document.createElement('div');
      row.innerHTML = noteRowHTML(n, kind, false);
      const el = row.firstElementChild as HTMLElement;
      el.addEventListener('click', () => {
        this._selNoteId = n.id;
        this.openNoteMobPage(n, kind);
      });
      this.attachNoteDrawer(el, n, kind);
      body.appendChild(el);
    }
  }

  /** 移动端二级页骨架：顶栏（返回 + 标题 + ⋮）+ 内容体；back/menu 绑定由调用方接 */
  private createMobPage(titleHtml: string): { page: HTMLDivElement; body: HTMLElement } {
    const page = document.createElement('div');
    page.className = 'bz-vault-mobpage';
    page.innerHTML = `<div class="head"><button class="back bz-touch-target--xl" data-mob-back>${vIc('chevron-left', 16)}</button><div class="t">${titleHtml}</div><button class="ic" data-mob-menu>${vIc('more-h', 16)}</button></div><div class="body"></div>`;
    // 呈报#59/E5：顶栏返回/菜单图标占位兑现
    mountIcons(page);
    return { page, body: page.querySelector('.body') as HTMLElement };
  }

  private openNoteMobPage(note: SafeNote, kind: 'note' | 'diary') {
    // 移动端详情 = 全屏二级页（复用桌面详情 HTML，顶部带返回）
    const { page, body } = this.createMobPage(kind === 'note' ? t('笔记') : t('加密日记'));
    body.innerHTML = noteDetailHTML(note, kind);
    // 呈报#59/E5：详情卡图标占位兑现（createMobPage 只兑现了页头，正文体此处另挂）
    mountIcons(body);
    this.bindNoteDetail(body, note, kind);
    page.querySelector('[data-mob-back]')?.addEventListener('click', () => page.remove());
    page.querySelector('[data-mob-menu]')?.addEventListener('click', () => {
      // 移动端详情 ⋮：直接开底部抽屉（E6：旧实现 tmp.click() 触发不了 contextmenu/长按手势，
      // 移动端预览/还原/删除/编辑全入口丢失）
      const { actions, opts } = this.noteDrawerActions(note, kind);
      openItemSheet(actions, opts);
    });
    this.mob.body.appendChild(page);
    motionRevealBody(page); // 动效层：二级页显影揭出
    // 日记：正文解密后重建详情（文字 + 图片视频），不只是往正文格里塞字
    if (kind === 'diary') {
      void this.fillDiaryMedia(body, note);
      void this.dataManager
        .decryptNoteBody(note)
        .then((plain) => {
          if (plain === null || !body.isConnected) return;
          body.innerHTML = noteDetailHTML(note, kind, plain);
          mountIcons(body);
          this.bindNoteDetail(body, note, kind);
          const pre = body.querySelector<HTMLElement>('.note.pre');
          if (pre) motionRevealBody(pre); // 动效层：正文解密落定显影
          void this.fillDiaryMedia(body, note, plain);
        })
        .catch(() => {});
    }
  }

  /** 轻量 toast（保险库窗口内） */
  toast(msg: string, isErr = false) {
    notice(msg, isErr ? 'error' : undefined);
  }

  // ---------- 加密笔记/日记销毁/还原 ----------
  /**
   * 销毁确认共通壳（T4）：复用共享解锁屏（全屏遮罩模式），重输主密码 + verifyPassword
   * 只读校验——通过才执行 onConfirmed。这是防误触确认而非解锁，不进解锁冷却节流。
   * 加密笔记销毁与日记彻底销毁同款防护（此前日记仅普通确认框，防护不对齐）。
   */
  private confirmDestroyWithPassword(opts: {
    title: string;
    sub: string;
    action: string;
    onConfirmed: () => void;
  }): void {
    const ls = uiLockScreen({
      kind: 'vault',
      icon: 'lock',
      title: opts.title,
      sub: opts.sub,
      stats: [],
      placeholder: t('重输主密码确认'),
      action: opts.action,
      secText: t('销毁后密文不可恢复'),
      secTone: 'bad',
    });
    topifyZ(ls.el); // ADR-0067：一次性弹窗，创建即显示即发号
    document.body.appendChild(ls.el);
    motionLockScreenIn(ls.el); // 动效层：封条验印入场（销毁确认=重验封印，同解锁屏语汇）
    const esc = escManager.register('bz-vault-destroy-confirm', {
      isVisible: () => !!ls.el.isConnected,
      close: () => done(false),
    });
    const setErr = (m: string) => {
      ls.setError(m);
      setTimeout(() => { if (ls.input.value) ls.setError(''); }, 2600);
    };
    const done = (ok: boolean) => {
      esc.unregister();
      ls.close();
      if (!ok) return;
      opts.onConfirmed();
    };
    const submit = async () => {
      const pw = ls.input.value;
      if (!pw) { this.rejectInput(t('请输入主密码确认'), setErr); return; }
      ls.setBusy(true);
      try {
        if (await this.dataManager.verifyPassword(pw)) {
          motionUnlockBurst(ls.el.querySelector<HTMLElement>('[data-ls="seal"]')); // 动效层：验讫余韵
          done(true);
        } else {
          ls.setBusy(false);
          motionRejectShake(ls.el); // 动效层：拒盖三摇
          this.rejectInput(t('主密码错误，未销毁'), setErr, 'error');
          ls.input.value = '';
          ls.focus();
        }
      } catch (e: any) {
        ls.setBusy(false);
        this.rejectInput(t('校验失败：{msg}', { msg: e?.message || t('请重试') }), setErr, 'error');
      }
    };
    ls.actionBtn.addEventListener('click', () => void submit());
    // （输入框回车提交已由 uiLockScreen 内置：Enter → 主按钮 = submit，效率整改 13）
    // 点遮罩（非内容区）关闭 = 取消（同解锁屏语义）
    bindMaskDismiss(ls.el, () => done(false)); // 手势配对判据（core/mask-dismiss）
    ls.focus();
    setTimeout(() => ls.focus(), 150);
  }

  /** 销毁加密笔记：重输主密码二次确认（高危操作防误触），通过后执行移除。 */
  confirmDeleteNote(note: SafeNote) {
    this.confirmDestroyWithPassword({
      title: t('销毁确认'),
      sub: t('将永久销毁「{name}」的正文与全部附件密文，销毁后不可恢复', { name: note.title }),
      action: t('确认销毁'),
      onConfirmed: () => {
        void this.dataManager
          .removeNote(note.id)
          .then(() => {
            if (this._selNoteId === note.id) this._selNoteId = null;
            this.renderList();
            this.toast(t('已销毁笔记「{name}」', { name: note.title }));
          })
          .catch((e: any) => notifyActionError(e, t('销毁'))); // T14：错误文案收口 notifyActionError 单源
      },
    });
  }

  /** 日记还原回日记（复用 diary reclassifyEntry 语义：还原块 merge 回原日期 md） */
  confirmRestoreDiary(note: SafeNote) {
    this.askConfirm(
      t('还原回日记'),
      t('将「{name}」的正文与附件还原到日记本（按当前的日记格式与目录落位）？', { name: note.title }),
      t('还原'),
      false, // 还原是取出动作，非破坏 → 保持普通高亮主动作
      () => {
        const h = progressNotify(t('还原日记 {name}', { name: note.title }));
        void this.restoreDiaryEntry(note, h);
      }
    );
  }

  /** 实际执行日记还原（调 SafeManager.restoreDiaryEntry——diary 域同款语义） */
  private async restoreDiaryEntry(note: SafeNote, h: NoticeHandle | null): Promise<void> {
    try {
      const plain = await this.dataManager.decryptNoteBody(note);
      if (plain === null) {
        if (h) h.hide();
        this.toast(t('正文解密失败，无法还原'), true);
        return;
      }
      // 目录真源=diary 域 DIARY_DIRECTORY 快照（applyDirectories 维护）：函数级动态 import
      // 延迟解析（ADR-0002，encrypt→diary 面反方向），取不到时 data 层回落 settings 兜底
      let diaryDir: string | undefined;
      try {
        diaryDir = (await import('../diary/config')).DIARY_DIRECTORY;
      } catch {
        /* 测试/极端环境：交 data 层 settings 兜底 */
      }
      const ok = await this.dataManager.restoreDiaryEntry(note.id, plain, diaryDir);
      if (h) h.hide();
      if (ok) {
        this.dropDiaryCaches(note.id);
        if (this._selNoteId === note.id) this._selNoteId = null;
        this.renderList();
        this.toast(t('已还原回日记'));
      } else {
        this.toast(t('还原失败：附件冲突、目标那天是 Obsidian 原生日记（需先切换日记格式）或写回失败'), true);
      }
    } catch (e: any) {
      if (h) h.hide();
      notifyActionError(e, t('还原日记')); // T14：错误文案收口 notifyActionError 单源（不再手拼 toast）
    }
  }

  copyDiaryText(note: SafeNote) {
    void this.dataManager
      .decryptNoteBody(note)
      .then((plain) => {
        if (plain === null) {
          this.toast(t('正文解密失败'), true);
          return;
        }
        /* 块头 `# 标签/标签 HH:mm` 是存储用的，复制给人读的正文时剥掉 */
        const bodyText = plain.replace(/^#\s+.+\s+\d{2}:\d{2}\s*\r?\n?/, '');
        void copySensitiveWithFallback(bodyText).then((ok) => this.toast(ok ? t('正文已复制（60 秒后自动清空）') : t('复制失败'), !ok));
      })
      .catch(() => this.toast(t('正文解密失败'), true));
  }

  confirmDestroyDiary(note: SafeNote) {
    // T4 防护对齐（原仅普通确认框）：日记彻底销毁同为不可逆密文销毁 → 升级重输主密码 + verifyPassword
    this.confirmDestroyWithPassword({
      title: t('彻底销毁日记'),
      sub: t('将永久销毁「{name}」的密文（含附件），销毁后不可恢复', { name: note.title }),
      action: t('永久销毁'),
      onConfirmed: () => {
        void this.dataManager
          .removeNote(note.id)
          .then(() => {
            this.dropDiaryCaches(note.id);
            if (this._selNoteId === note.id) this._selNoteId = null;
            this.renderList();
            this.toast(t('已销毁「{name}」', { name: note.title }));
          })
          .catch((e: any) => notifyActionError(e, t('销毁'))); // T14：错误文案收口 notifyActionError 单源
      },
    });
  }

  confirmRestore(note: SafeNote) {
    const att = note.attachments.length ? t('与 {n} 个原质量附件', { n: note.attachments.length }) : '';
    this.askConfirm(
      t('还原'),
      t('将「{name}」的原文{att}还原到原路径？', { name: note.title, att }),
      t('还原'),
      false, // 还原是取出动作，非破坏
      () => {
        const h = progressNotify(t('还原 {name}', { name: note.title }));
        void this.dataManager
          .restoreNote(note.id, (p) => updateProgress(h, p.done, p.total, p.current))
          .then(({ conflicts, removed, manifestSaveFailed }) => {
            const total = note.attachments.length + 1;
            if (removed) {
              // 取出即删：进度通知内直接显示完成；随后跳转笔记并关闭面板
              finishProgress(h, total, t('还原完成'));
              this.hide();
              this.openRestoredNote(note);
            } else if (manifestSaveFailed) {
              // 文件已还原、仅清单落盘失败（磁盘异常）：如实告知，重试可幂等收敛
              finishProgress(h, total, t('文件已还原（清单保存失败）'));
              notice(
                t('笔记与附件已还原到原位置，但保险库清单保存失败（磁盘异常）；下次解锁后重试还原将自动完成清理'),
                'warning'
              );
            } else {
              // 原子还原（优化五）：任一冲突/失败 → 整体未写回，条目保留在保险库
              finishProgress(h, total, t('还原未完成（{n} 个目标有冲突）', { n: conflicts.length }));
              // 列出具体冲突路径（保留目录信息让用户知道是哪个目标被占用；超长截断防通知栏过高）
              const cap = (p: string) => (p.length > 48 ? p.slice(0, 48) + '…' : p);
              const paths = conflicts.map(cap).join('、');
              notice(
                t('还原中止：{n} 个目标被占用或不可用（{paths}），未写入任何文件，条目保留在保险库', { n: conflicts.length, paths }),
                'warning'
              );
            }
            void this.renderList();
          })
          .catch((e: any) => {
            // 失败分支收尾进度通知（ticket 5）：收起常驻转圈，不残留幽灵进度条
            if (h) h.hide();
            notifyActionError(e, t('还原'));
          });
      }
    );
  }

  /** 还原成功后打开该笔记（Obsidian 当前叶子页打开） */
  openRestoredNote(note: SafeNote) {
    const app = getApp();
    try {
      const file = app.vault.getAbstractFileByPath(note.path);
      if (file && (file as any).isFolder !== true) {
        (app.workspace as any).openLinkText?.(note.path, note.path);
      }
    } catch (e) {
      /* 打开失败静默 */
    }
  }

  // ---------- 预览窗 ----------
  /**
   * 打开预览窗。关键：先同步显示弹窗骨架再异步填充正文——
   * 真实 Obsidian 里 MarkdownRenderer.render 可能挂起（历史 b0831de 修过预览挂起），
   * 若把所有 await 跑完才设 display，挂起时单击就毫无反应；故拆成「先显骨架 + 异步填充」。
   */
  async openPreview(note: SafeNote) {
    if (!this.previewPopup) this.ensureElements();
    if (!this.dataManager.unlocked || !this.dataManager.password) {
      // N10：锁定态早退不再静默——给出原因，避免「点了没反应」
      notice(t('保险库已上锁，请先解锁再预览'), 'warning');
      return;
    }
    // 连开多篇预览不关窗：先释放上一批 Blob URL（防内存泄漏）
    this.revokePreviewUrls();
    const popup = this.previewPopup!;
    const mask = this.previewMask!;
    popup.innerHTML = '';
    const header = document.createElement('div');
    header.className = 'bz-encrypt-preview-head';
    const title = document.createElement('h4');
    title.textContent = note.title;
    header.appendChild(title);
    popup.appendChild(header);
    const body = document.createElement('div');
    body.className = 'bz-encrypt-preview-body';
    const loadHint = document.createElement('div');
    loadHint.className = 'bz-encrypt-preview-loading';
    loadHint.textContent = t('解密中…');
    body.appendChild(loadHint);
    popup.appendChild(body);
    // 先显示弹窗（同步），内容异步填充，保证单击必然弹出
    topifyZ(this.previewMask, this.previewPopup); // ADR-0067：复用面板显示即发号
    mask.style.display = 'block';
    popup.style.display = 'flex';
    motionPreviewIn(popup); // 动效层：升起 + 光缝（骨架先显，内容后到同拍）
    void this.fillPreviewBody(note, body);
  }

  /** 预览窗正文异步填充：解密 → 渲染（带超时兜底）→ 图随文走 → 画廊 */
  private async fillPreviewBody(note: SafeNote, body: HTMLDivElement) {
    try {
      // 正文与全部预览层并行解密（PBKDF2 派生在浏览器多线程实现，串行逐个解会很慢；
      // 并行后多附件预览窗显著提速；每个附件只解一次，嵌入与底部画廊共用）
      const bodyP = this.dataManager.decryptNoteBody(note);
      const previewP: Promise<{ path: string; du: string }>[] = [];
      const seen = new Set<string>();
      for (const a of note.attachments) {
        if (!a.hasPreview || seen.has(a.path)) continue;
        seen.add(a.path);
        previewP.push(
          this.dataManager.decryptPreview(a).then(
            (du) => ({ path: a.path, du: du || '' }),
            () => ({ path: a.path, du: '' })
          )
        );
      }
      const [plain, previewResults] = await Promise.all([bodyP, Promise.all(previewP)]);
      const dataUrls = new Map<string, string>();
      for (const r of previewResults) dataUrls.set(r.path, r.du);
      let bodyEl: HTMLElement;
      let inlined = new Set<string>();
      if (plain === null) {
        // 新-7：null=解密失败/镜像缺失（data.ts 合同）——显式占位（与 throw 分支同文案），
        // 不再静默空白；附件仍走底部画廊兜底
        const err = document.createElement('div');
        err.textContent = t('正文解密失败');
        bodyEl = err;
      } else {
        /* 加密日记的块头 `# 标签/标签 HH:mm` 是存储用的，预览里剥掉，别渲染成一级标题 */
        const bodyPlain = note.kind === 'diary-entry' ? plain.replace(/^#\s+.+\s+\d{2}:\d{2}\s*\r?\n?/, '') : plain;
        // 先把嵌入改写占位 token（按文档顺序混排），渲染后再原位替换为预览图
        const { text, slots, inlined: inl } = collectMediaSlots(bodyPlain, note.attachments);
        inlined = inl;
        // Markdown 渲染（占位 token 原样保留）——带超时：render 挂起时降级纯文本而不是让弹窗空白
        const { ok: rendered, el: mdEl } = await this.renderWithTimeout(getApp(), text, note.path);
        mdEl.className = 'bz-encrypt-preview-md';
        if (rendered) {
          // 原位替换 token → 预览图，实现图随文走
          let html = mdEl.innerHTML;
          for (const slot of slots) {
            const a = slot.attachment;
            if (a) html = html.split(slot.token).join(mediaHtml(a, dataUrls.get(a.path)));
            else html = html.split(slot.token).join('');
          }
          mdEl.innerHTML = html;
        } else {
          // 渲染失败/超时 → 纯文本兜底（至少能看正文）
          mdEl.textContent = bodyPlain;
        }
        bodyEl = mdEl;
      }
      body.innerHTML = '';
      body.appendChild(bodyEl);
      motionRevealBody(bodyEl); // 动效层：密文显影——解密内容从雾面浮出（节拍恒定不随长度变）
      // 底部画廊：未被正文引用的附件兜底展示（避免漏看；正文解密失败时全量兜底）
      const residuals = note.attachments.filter((a) => !inlined.has(a.path));
      if (residuals.length) {
        const gallery = document.createElement('div');
        gallery.className = 'bz-encrypt-preview-gallery';
        for (const a of residuals) {
          const wrap = document.createElement('div');
          wrap.innerHTML = mediaHtml(a, dataUrls.get(a.path));
          gallery.appendChild(wrap);
        }
        body.appendChild(gallery);
      }
      // 缩略图/占位统一绑定：点击按需解密原始层（只加载被点的那一张）
      this.bindMediaClicks(body, note.attachments);
      // 自动加载原图（设置开关，默认关）：预览打开即自动解密全部原始层替换省略图；
      // 复用点击链路的 loadOriginal（每 slot 独立转圈/失败恢复，与手动点击同语义）
      if (this.config.autoLoadOriginal) {
        body.querySelectorAll<HTMLElement>('.bz-encrypt-preview-slot').forEach((slot) => slot.click());
      }
    } catch (e) {
      body.innerHTML = '';
      const err = document.createElement('div');
      err.textContent = t('正文解密失败');
      body.appendChild(err);
    }
  }

  /** 预览 Markdown 渲染生命周期句柄（T13）：closePreview/下一次填充前 unload，渲染任务不滞留 */
  private _previewComponent: Component | null = null;

  private unloadPreviewComponent(): void {
    const c = this._previewComponent;
    this._previewComponent = null;
    if (c) {
      try {
        c.unload();
      } catch (e) {
        /* 已卸载/环境差异容错 */
      }
    }
  }

  /**
   * 渲染带超时：PREVIEW_RENDER_TIMEOUT_MS（默认 3000ms）内不完成视为失败（防真实环境 render
   * 挂起导致弹窗永久空白/不可关）。
   * E9：render 渲入私有容器——超时弃用该容器（迟到 promise 追加进孤儿节点永不入 DOM），
   * 返回全新容器给调用方走纯文本兜底，正文不再「纯文本 + 迟到渲染」叠双份。
   * T13：返回渲染 Component，调用链在关窗/下一次填充前 unload 收掉生命周期。
   */
  private async renderWithTimeout(
    app: any,
    text: string,
    path: string,
    timeoutMs = PREVIEW_RENDER_TIMEOUT_MS
  ): Promise<{ ok: boolean; el: HTMLElement; component: Component }> {
    this.unloadPreviewComponent(); // 下一次填充前收掉上一次渲染生命周期
    const el = document.createElement('div');
    const component = new Component();
    this._previewComponent = component;
    let finished = false;
    const render = MarkdownRenderer.render(app, text, el, path, component).then(
      () => {
        finished = true;
      },
      () => {
        finished = true;
      }
    );
    await Promise.race([render, new Promise((r) => setTimeout(r, timeoutMs))]);
    if (!finished) return { ok: false, el: document.createElement('div'), component };
    return { ok: true, el, component };
  }

  /** 预览窗内所有缩略图/占位 slot 绑定点击：只加载被点的那一张原始层 */
  private bindMediaClicks(root: HTMLElement, attachments: SafeAttachment[]) {
    const slots = root.querySelectorAll<HTMLElement>('.bz-encrypt-preview-slot');
    for (const slot of slots) {
      const key = slot.getAttribute('data-attach');
      if (!key) continue;
      const a = attachments.find((x) => x.path === decodeURIComponent(key));
      if (!a) continue;
      slot.addEventListener('click', () => void this.loadOriginal(a, slot));
    }
  }

  /**
   * 点击缩略图：该图 slot 显示转圈 → 解密原始层 → 原地替换为原始质量图片 / 可播放视频。
   * 不弹通知（缩略图内加载态更直观）；失败恢复缩略图并提示 title 可重试。
   */
  private async loadOriginal(a: SafeAttachment, slot: HTMLElement) {
    if (slot.dataset.loaded === '1' || slot.dataset.loading === '1') return;
    slot.dataset.loading = '1';
    slot.classList.add('bz-encrypt-preview-slot--loading');
    try {
      const b64 = await this.dataManager.decryptAttachmentOriginal(a);
      if (!b64) throw new Error('无密文');
      const url = await this.blobUrlOf(b64, mimeOf(a.path));
      const img = slot.querySelector<HTMLImageElement>('img.bz-encrypt-preview-media');
      const missing = slot.querySelector<HTMLElement>('.bz-encrypt-preview-missing');
      if (a.kind === 'video') {
        // 视频：缩略图/占位替换为可播放 <video>
        const video = document.createElement('video');
        video.className = 'bz-encrypt-preview-video';
        video.controls = true;
        video.preload = 'metadata';
        video.src = url;
        if (img) img.replaceWith(video);
        else if (missing) missing.replaceWith(video);
        else slot.appendChild(video);
      } else if (img) {
        // 图片：原地换 src（不用换元素，保持布局）
        img.src = url;
      } else if (missing) {
        const im = document.createElement('img');
        im.className = 'bz-encrypt-preview-media';
        im.alt = escapeHtml(a.path || '');
        im.src = url;
        missing.replaceWith(im);
      }
      slot.dataset.loaded = '1';
      slot.classList.add('bz-encrypt-preview-slot--loaded');
      motionOriginalFlash(slot); // 动效层：原始层曝光一闪（照片在灯箱下亮起来的那一下）
    } catch (e) {
      // 失败：恢复缩略图，title 提示可重试（不弹通知）
      const img = slot.querySelector<HTMLImageElement>('img.bz-encrypt-preview-media');
      const missing = slot.querySelector<HTMLElement>('.bz-encrypt-preview-missing');
      if (img) img.title = t('加载失败，点击重试');
      if (missing) missing.title = t('加载失败，点击重试');
    } finally {
      delete slot.dataset.loading;
      slot.classList.remove('bz-encrypt-preview-slot--loading');
    }
  }

  /** 原始 base64 → 展示 URL：优先 Blob URL（大视频/大图不撑坏内存），环境不支持时退回 dataURL */
  private async blobUrlOf(b64: string, mime: string): Promise<string> {
    try {
      const bytes = base64ToBytes(b64);
      const url = URL.createObjectURL(new Blob([bytes as any], { type: mime }));
      if (url) {
        this._previewUrls.push(url);
        return url;
      }
    } catch (e) {
      /* 环境不支持 Blob URL → 退回 dataURL */
    }
    return `data:${mime};base64,${b64}`;
  }

  /** 释放本次预览积累的全部 Blob URL（关预览/换预览共用，防内存泄漏） */
  private revokePreviewUrls() {
    for (const u of this._previewUrls) {
      try {
        URL.revokeObjectURL(u);
      } catch (e) {
        /* 忽略 */
      }
    }
    this._previewUrls = [];
  }

  closePreview() {
    // 释放本次预览产生的全部 Blob URL（防内存泄漏）
    this.revokePreviewUrls();
    // T13：收掉预览 Markdown 渲染生命周期（closePreview/下一次填充前双路覆盖）
    this.unloadPreviewComponent();
    // 抽屉来源打开时注册过附属浮层：关闭预览注销（常驻元素，非抽屉路径 unregister 为 no-op）
    if (this.previewMask) unregisterSheetCompanion(this.previewMask);
    if (this.previewMask) this.previewMask.style.display = 'none';
    if (this.previewPopup) this.previewPopup.style.display = 'none';
  }

  // ---------- 设置弹窗 ----------
  openSettings() {
    // 以下配置项均为启动快照（控制器构造时读取），改动需重载插件后生效——warnReload 一次性提示
    // 收敛为渲染器 onCommit（text/path 行）/ onChange 一次性闭包（toggle），文案逐字保留（ticket 131）
    openSettingsModal({ title: t('保险库设置'), maxWidth: 560, schema: encryptSettingsSchema() });
  }

  registerEscape() {
    // 呈报#12-E7：ESC 层收编 registerPanelEsc 样板，层 id 对齐 'bz-<域>' 约定（原 'encrypt'）。
    // 先 unregister 再挂（settings-panel C-5 重放注册先例）：工作台壳 ensureElements 一生一次，
    // 但测试/多实例场景下重放注册保证 ESC 栈始终指向最新实例；层可见性由 isVisible 判活，
    // 且带 isConnected（cleanup 摘 DOM 后旧层自愈失活）。工作台 ESC 语义不变：预览窗 > 主面板。
    unregisterPanelEsc('bz-encrypt');
    registerPanelEsc(
      'bz-encrypt',
      // isVisible 判活带 isConnected（六域先例口径：判「还在屏上」而非仅样式位）——
      // cleanup 摘 DOM 后旧层自愈失活，不会吞掉重启用后新面板的 ESC
      () =>
        !!(this.mask && this.mask.isConnected && this.mask.style.display === 'block') ||
        !!(this.previewMask && this.previewMask.isConnected && this.previewMask.style.display === 'block'),
      () => {
        if (this.previewMask && this.previewMask.style.display === 'block') this.closePreview();
        else if (this.mask && this.mask.style.display === 'block') this.hide();
      },
    );
  }
}

// ==================== 协调/命令入口（Controller） ====================

export class EncryptAppController {
  static instance: EncryptAppController | null = null;
  static getInstance(config: EncryptUIConfig): EncryptAppController {
    if (!EncryptAppController.instance) {
      EncryptAppController.instance = new EncryptAppController(config);
    }
    return EncryptAppController.instance;
  }

  config: EncryptUIConfig;
  dataManager: SafeManager;
  uiManager: UIManager;
  _initialized = false;
  /** 加密进行中标志（重入保护：处理中拒绝再次触发 lockCurrentNote） */
  private _locking = false;
  /** 状态栏元素（main.ts mount 注入；解锁态变化时刷新，补丁：状态栏锁状态提示） */
  private statusBarEl: HTMLElement | null = null;

  constructor(config: EncryptUIConfig) {
    this.config = config;
    this.dataManager = new SafeManager(config.root);
    // ADR-0085：密码资产数据管理器与保险库同一 SafeManager 单例（统一解锁态/清单）
    this.uiManager = new UIManager(this.dataManager, config);
    this.uiManager.onLockCurrentNote = () => {
      void this.lockCurrentNote();
    };
  }

  /**
   * 状态栏挂载（main.ts onload 调用）：初始为锁定态；订阅解锁态变化刷新，
   * 点击打开统一保险库面板（openEncrypt 有解锁引导）。
   */
  attachStatusBar(el: HTMLElement) {
    this.statusBarEl = el;
    this.dataManager.onUnlockChange = (unlocked) => {
      if (this.statusBarEl) {
        this.statusBarEl.innerHTML = statusbarHtml(unlocked);
        // 呈报#59/E5：状态栏锁图标占位兑现（innerHTML 重绘后必须重挂）
        mountIcons(this.statusBarEl);
        motionStatusbarSpin(this.statusBarEl); // 动效层：锁芯开合小转
      }
      // 解锁/上锁后 UI 同步（密码数据加载/锁屏态）
      this.uiManager.notifyUnlockUi?.();
    };
    this.dataManager.onUnlockChange(this.dataManager.unlocked);
  }

  async init() {
    if (this._initialized) return;
    this.uiManager.ensureElements();
    this._initialized = true;
  }

  /** 打开保险库主面板：解锁成功直落加密笔记资产并聚焦搜索；
   *  已解锁直接打开则恢复上次停留资产（会话级记忆）。 */
  async openManager() {
    const needUnlock = !this.dataManager.unlocked;
    if (needUnlock) {
      const ok = await this.uiManager.showPasswordDialog();
      if (!ok) return;
    }
    // 效率整改 5：先落定资产再渲染一次收口——落资产入口（enterPwQuickAccess/restoreLastAsset）
    // 的 renderAll 在面板未显示时被 rootVisible 守卫空转，show() 成为唯一一次全量渲染；
    // 搜索框聚焦依赖渲染完成，随 show 之后补挂（focusListSearch）
    if (needUnlock) this.uiManager.enterPwQuickAccess();
    else this.uiManager.restoreLastAsset();
    this.uiManager.show();
    if (needUnlock) this.uiManager.focusListSearch();
  }

  /** 二次确认：正文与附件将移入保险库（原路径消失），点确认才开始；共享附件原件保留（issue 338） */
  private async confirmLockProceed(file: { basename: string }, attCount: number, sharedCount = 0): Promise<boolean> {
    // 共享附件提示（仅他引存在时追加，非共享路径文案逐字不变）：这些附件不随加密移出
    const sharedNote = sharedCount > 0 ? t('其中 {n} 个附件被其他笔记共用，原件将保留在原位置。', { n: sharedCount }) : '';
    const att = attCount ? t('与 {n} 个附件', { n: attCount }) : '';
    return (
      (await openFlowDialog({
        title: t('加密到保险库'),
        message: t('把「{name}」的正文{att}加密移入保险库？加密后原笔记与附件将从原路径移出（保险库内为密文）。{sharedNote}', { name: file.basename, att, sharedNote }),
        actions: [
          { label: t('取消'), value: 'cancel' },
          // 刻意不标 danger（issue 291 评审）：加密是「搬进保险库」而非销毁——原路径消失但正文/附件
          // 完整保留在库内（可解密取回），不构成不可逆数据破坏。
          { label: t('加密'), value: 'ok', cta: true },
        ],
      })) === 'ok'
    );
  }

  /**
   * 读取附件原始内容并按设置生成预览层。
   * Q3-A：任一附件读取失败 → 整笔放弃（返回 null，不落任何东西、原文件不动）；预览失败不算失败（可选增强）。
   */
  private async readAttachmentInputs(app: any, attPaths: string[]): Promise<LockAttachmentInput[] | null> {
    const attachments: LockAttachmentInput[] = [];
    // 预览档取构造时注入的设置快照（长边/质量，缺省 384/0.5）
    const size = this.config.previewSize || 384;
    const quality = this.config.previewQuality || 0.5;
    for (const p of attPaths) {
      try {
        const f = app.vault.getAbstractFileByPath(p);
        if (!f) throw new Error('附件不存在');
        const buf = await app.vault.readBinary(f as any);
        const data = bytesToBase64(new Uint8Array(buf)); // 统一分块 util（防大附件栈溢出/性能劣化）
        let previewData: string | undefined;
        if (this.config.previewEnabled) {
          try {
            const resourceUrl = (app.vault as any).getResourcePath?.(f) || '';
            const result =
              kindOf(p) === 'video'
                ? await videoFrame(resourceUrl, size, quality)
                : await compressImage(resourceUrl, size, quality);
            if (result) previewData = result.dataUrl;
          } catch (e) {
            previewData = undefined;
          }
        }
        attachments.push({ path: p, kind: kindOf(p), data, previewData });
      } catch (e: any) {
        notice(t('加密失败：附件读取失败（{path}）', { path: p }), 'error');
        return null;
      }
    }
    return attachments;
  }

  /** 加锁当前打开笔记（正文 + 双链图片/视频附件；执行前弹确认）。重入保护：处理中拒绝再次触发 */
  async lockCurrentNote() {
    if (this._locking) {
      notice(t('正在加密当前笔记，请稍候'));
      return;
    }
    this._locking = true;
    try {
      const app = getApp();
      const file = app.workspace.getActiveFile();
      if (!file) {
        notice(t('请先打开要加密的笔记'));
        return;
      }
      // 锁定状态点「加密当前笔记」：先弹解锁，成功后继续原操作（不再只提示让用户自己绕路）
      if (!this.dataManager.unlocked || !this.dataManager.password) {
        const ok = await this.uiManager.showPasswordDialog();
        if (!ok) {
          notice(t('未解锁，已取消加密'));
          return;
        }
      }
      const content = await app.vault.read(file);
      // 附件引用：metadataCache.embeds（Obsidian 自带链接信息）为主 + 正则兜底（collectNoteAttachmentPaths）
      const attPaths = collectNoteAttachmentPaths(app, file, content);
      // 他引检查（issue 338）：被其他笔记共用的附件 → 原件保留不删（他篇嵌入不断链），密文侧照常入库
      const sharedSet = new Set(collectSharedAttachmentPaths(app, file.path, attPaths));
      if (!(await this.confirmLockProceed(file, attPaths.length, sharedSet.size))) return;
      const attachments = await this.readAttachmentInputs(app, attPaths);
      if (!attachments) return;
      // 共享标记随附件入 manifest（还原取出时跳过该附件的明文写回，防覆盖保留的原件）
      for (const a of attachments) {
        if (sharedSet.has(a.path)) a.keptShared = true;
      }
      const h = progressNotify(t('加密 {name}', { name: file.basename }));
      try {
        await this.dataManager.lockNote(
          {
            path: file.path,
            title: file.basename,
            content,
            attachments,
          },
          (p) => updateProgress(h, p.done, p.total, p.current),
          (failed) => {
            // Q4-A：删原文件失败仅提示、不回滚（冗余原文件可见、可手动删除）
            if (failed.length) {
              notice(t('{n} 个原文件删除失败（已保留在原位置，可手动删除）', { n: failed.length }), 'warning');
            }
          },
          (stale) => {
            // E14：加密期间笔记又被编辑——原文件保留（增量在里面），密文是加密时旧内容
            if (stale.length) {
              notice(t('加密期间笔记有新的修改，原文件已保留；保险库内为加密时的内容，可删除后重新加密'), 'warning');
            }
          }
        );
        // 主动打开保险库面板，展示刚加密的条目（无独立完成 toast，进度通知已显示完成）；
        // 共享附件在完成通知中区分（issue 338：N 个附件被其他笔记共用，原件保留）
        finishProgress(
          h,
          attachments.length + 1,
          sharedSet.size ? t('加密完成（{n} 个附件被其他笔记共用，原件保留）', { n: sharedSet.size }) : t('加密完成')
        );
        this.uiManager.show();
      } catch (e: any) {
        // 失败分支收尾进度通知（ticket 5）：收起常驻转圈，不残留幽灵进度条；错误另由 error toast 明示
        if (h) h.hide();
        notifyActionError(e, t('加密'));
      }
    } catch (e: any) {
      // T1 整链兜底：收集/读盘/确认等前置步骤的异常不再静默 reject——
      // 此前附件名含孤立 % 触发 URIError 时「加密当前笔记」无声失败（P1）
      notifyActionError(e, t('加密当前笔记'));
    } finally {
      this._locking = false;
    }
  }

  /** 卸载清理 */
  cleanup() {
    // issue 492：卸载路径不走 lockNow——解锁态下先把锁屏统计快照落盘（lock-stats.json），
    // 否则「解锁态直接关 Obsidian / 重载插件」会丢掉本次会话的快照，下次解锁屏回落旧值或「—」
    this.uiManager.captureForUnload();
    const ids = ['bz-encrypt-mask', 'bz-encrypt-popup', 'bz-encrypt-preview-mask', 'bz-encrypt-preview-popup', 'bz-encrypt-health-mask', 'bz-encrypt-health-popup'];
    for (const id of ids) {
      const el = document.getElementById(id);
      if (el) el.remove();
    }
    // G：无 id 挂 body 的一次性弹层、剪贴板自动清空计时器、密码数据域事件订阅
    this.uiManager.closeAllDialogs();
    // document 级空闲 bump + encrypt:unlock-changed 订阅：不随 DOM 摘除自动回收，随卸载显式摘除
    this.uiManager.detachGlobalListeners();
    cancelClipboardClear();
    // 解锁会话计时（时长刷新/无交互自动上锁）
    this.uiManager.stopSessionTimers();
    motionTeardown(); // 动效层清场：延时编排 + 长驻循环（扫描线）一并无孤儿
    this.uiManager.pwDataManager.destroy();
    this.uiManager.mask = null;
    this.uiManager.popup = null;
    this.uiManager.previewMask = null;
    this.uiManager.previewPopup = null;
    this.uiManager.healthMask = null;
    this.uiManager.healthPopup = null;
    this.uiManager._initialized = false;
    this.dataManager.onUnlockChange = null;
    this.dataManager.lock();
    // E10：静态单例一并复位——同会话禁用再启用插件时，getInstance 才会按新设置建新控制器
    //（此前旧实例复活，encryptRoot 等设置改动不生效；对齐 password-vault 侧先例）
    EncryptAppController.instance = null;
  }
}
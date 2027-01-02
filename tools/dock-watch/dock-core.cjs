/* 生成物 —— 由 scripts/build-dock-watch.mjs 从 src/dock 打出（判据的唯一真理源在 src/dock/rules.ts）。勿手改。 */
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/dock/watch-core.ts
var watch_core_exports = {};
__export(watch_core_exports, {
  BREAKER_THRESHOLD: () => BREAKER_THRESHOLD,
  CONTRACT_VERSION: () => CONTRACT_VERSION,
  DECLARATION_FILENAME: () => DECLARATION_FILENAME,
  DEFAULT_STORAGE_DIR: () => DEFAULT_STORAGE_DIR,
  FAIL_COOLDOWN_MS: () => FAIL_COOLDOWN_MS,
  HEARTBEAT_FILENAME: () => HEARTBEAT_FILENAME,
  HEARTBEAT_STALE_MS: () => HEARTBEAT_STALE_MS,
  INTENT_FILENAME: () => INTENT_FILENAME,
  INTENT_VERSION: () => INTENT_VERSION,
  KEEP_ALIVE_MS: () => KEEP_ALIVE_MS,
  LOCK_FILENAME: () => LOCK_FILENAME,
  LOCK_STALE_MS: () => LOCK_STALE_MS,
  MAX_ATTEMPTS: () => MAX_ATTEMPTS,
  PANEL_FILENAME: () => PANEL_FILENAME,
  REGISTRY_FILENAME: () => REGISTRY_FILENAME,
  REGISTRY_VERSION: () => REGISTRY_VERSION,
  RUNS_FILENAME: () => RUNS_FILENAME,
  RUNS_KEEP: () => RUNS_KEEP,
  RUNS_TAIL_BYTES: () => RUNS_TAIL_BYTES,
  RUNTIME_FILENAME: () => RUNTIME_FILENAME,
  RUNTIME_VERSION: () => RUNTIME_VERSION,
  RUN_TIMEOUT_MS: () => RUN_TIMEOUT_MS,
  SETTINGS_FILENAME: () => SETTINGS_FILENAME,
  SETTINGS_VERSION: () => SETTINGS_VERSION,
  TOOL_ID_MAX_LEN: () => TOOL_ID_MAX_LEN,
  TOOL_ID_RE: () => TOOL_ID_RE,
  TRIGGER_KINDS: () => TRIGGER_KINDS,
  TRIGGER_LABEL: () => TRIGGER_LABEL,
  VAULT_PATH_PREFIX: () => VAULT_PATH_PREFIX,
  acquireLock: () => acquireLock,
  actionText: () => actionText,
  buildArgs: () => buildArgs,
  clearBreaker: () => clearBreaker,
  currentFs: () => currentFs,
  dirOf: () => dirOf,
  displayNameOf: () => displayNameOf,
  dockVaultRootNow: () => dockVaultRootNow,
  findByRunId: () => findByRunId,
  hintOf: () => hintOf,
  inspectLock: () => inspectLock,
  isEventTrigger: () => isEventTrigger,
  isPortablePath: () => isPortablePath,
  joinPath: () => joinPath,
  judgeRun: () => judgeRun,
  latestRun: () => latestRun,
  liveAll: () => liveAll,
  liveOf: () => liveOf,
  loadToolView: () => loadToolView,
  loadToolViews: () => loadToolViews,
  makeRunId: () => makeRunId,
  missingParams: () => missingParams,
  nextDueOf: () => nextDueOf,
  normalizeStorageDir: () => normalizeStorageDir,
  parseIntent: () => parseIntent,
  parseManifest: () => parseManifest,
  parseRegistry: () => parseRegistry,
  parseRunLines: () => parseRunLines,
  parseRuntime: () => parseRuntime,
  parseSettingsText: () => parseSettingsText,
  pathOf: () => pathOf,
  planTick: () => planTick,
  portableToolPath: () => portableToolPath,
  readRegistryAt: () => readRegistryAt,
  readTextOf: () => readTextOf,
  reclaimStale: () => reclaimStale,
  removeToolAt: () => removeToolAt,
  resolveToolPath: () => resolveToolPath,
  ruleDue: () => ruleDue,
  ruleName: () => ruleName,
  runSignature: () => runSignature,
  runTick: () => runTick,
  runToolNow: () => runToolNow,
  secretEnvOf: () => secretEnvOf,
  setDockFs: () => setDockFs,
  setDockVaultRoot: () => setDockVaultRoot,
  setExecDeps: () => setExecDeps,
  settle: () => settle,
  statusText: () => statusText,
  storageFileIn: () => storageFileIn,
  tickOnce: () => tickOnce,
  triggerText: () => triggerText,
  upsertToolAt: () => upsertToolAt,
  withLock: () => withLock,
  writeAtomic: () => writeAtomic,
  writeRegistryAt: () => writeRegistryAt
});
module.exports = __toCommonJS(watch_core_exports);

// src/dock/types.ts
var CONTRACT_VERSION = 2;
var DECLARATION_FILENAME = "manifest.json";
var SETTINGS_FILENAME = "data.json";
var RUNS_FILENAME = "runs.jsonl";
var HEARTBEAT_FILENAME = "heartbeat.json";
var PANEL_FILENAME = "panel.html";
var INTENT_FILENAME = "dock.intent.json";
var RUNTIME_FILENAME = "dock.runtime.json";
var LOCK_FILENAME = "dock.lock";
var REGISTRY_FILENAME = "dock.json";
var REGISTRY_VERSION = 3;
var VAULT_PATH_PREFIX = "vault:";
var SETTINGS_VERSION = 2;
var INTENT_VERSION = 1;
var RUNTIME_VERSION = 1;
var RUNS_KEEP = 200;
var RUNS_TAIL_BYTES = 256 * 1024;
var HEARTBEAT_STALE_MS = 6e4;
var RUN_TIMEOUT_MS = 10 * 6e4;
var LOCK_STALE_MS = 9e4;
var FAIL_COOLDOWN_MS = 15 * 6e4;
var BREAKER_THRESHOLD = 3;
var TOOL_ID_RE = /^[a-z0-9][a-z0-9-]*$/;
var TOOL_ID_MAX_LEN = 64;
var TRIGGER_KINDS = [
  "daily",
  "interval",
  "on-launch",
  "panel-open",
  "obsidian-exit",
  "tool-ok",
  "tool-fail",
  "domain-event",
  "file-change",
  "value-threshold"
];
var TRIGGER_LABEL = {
  daily: "每天某时",
  interval: "每隔一段时间",
  "on-launch": "启动 Obsidian 后",
  "panel-open": "打开工具坞时",
  "obsidian-exit": "关闭 Obsidian 时",
  "tool-ok": "某个工具成功后",
  "tool-fail": "某个工具失败后",
  "domain-event": "某个事件发生时",
  "file-change": "某个目录有变动",
  "value-threshold": "某个数值达到条件"
};

// src/i18n/en/core-shell.ts
var EN_CORE_SHELL = {
  "界面": "Interface",
  "界面语言": "Interface language",
  "默认跟随 Obsidian 的语言，改完重开面板或重启后生效": "Follows the Obsidian language by default; reopen the panel or restart to apply everywhere",
  "跟随 Obsidian": "Follow Obsidian",
  "中文": "Chinese",
  "存储路径已修改：仅改路径，文件不会自动迁移，旧数据需自行迁移；重载插件后生效。": "Storage path changed: only the path changes, files are not migrated automatically; move existing data yourself. Takes effect after reloading the plugin.",
  // ---- 通用通知 / 动作钮（core/notice.ts） ----
  "撤销": "Undo",
  "重试": "Retry",
  "保存失败（{what}）：{msg}": "Save failed ({what}): {msg}",
  "保存失败：{msg}": "Save failed: {msg}",
  "{action}失败：{msg}，请重试": "{action} failed: {msg}. Please try again",
  // ---- QQ 群（core/qq-group.ts） ----
  "群号 {id} 已复制": "Group number {id} copied",
  "复制失败，群号 {id}": "Copy failed. Group number {id}",
  "群号 {id} 已复制 · 到 QQ 里搜群号加入": "Group number {id} copied · search it in QQ to join",
  "复制失败，请在 QQ 里搜索群号 {id}": "Copy failed. Please search group number {id} in QQ",
  // ---- 支持作者弹窗（core/reward-dialog.ts） ----
  "赞助人": "Patron",
  "还没有人留名。": "No one has left a name yet.",
  "名单正在加载…": "Loading the supporter list…",
  "名单还没拉到，稍后再试。": "Could not load the list yet. Please try again later.",
  "支持作者": "Support the author",
  "关闭": "Close",
  "插件、教程和维护都是一个人在做。用得顺手的话，扫码赞赏一杯咖啡；留名会出现在下面的名单里。": "The plugin, tutorials and maintenance are all done by one person. If it helps, scan the code to buy a coffee; your name will appear in the list below.",
  "微信赞赏码": "WeChat tip code",
  "扫码后用微信赞赏": "Scan to tip with WeChat",
  "支持者名单": "Supporters",
  "谢谢每一位留名的人": "Thank you to everyone who left a name",
  "知道了": "Got it",
  "成为赞助人": "Become a patron",
  "给个 Star": "Give a Star",
  // ---- bz home 交接（core/bz-home-handoff.ts） ----
  "bz home 还没就绪：稍等一秒再打开": "bz home is not ready yet. Wait a second and try again",
  "打开 bz home 失败：从它自己的侧边栏图标或命令面板进入": "Failed to open bz home. Open it from its own sidebar icon or the command palette",
  "bz home：{label}": "bz home: {label}",
  "bz home 安装失败：{msg}": "bz home installation failed: {msg}",
  "bz home 没有装好：到「设置 → 插件」里重新安装": "bz home is not installed properly. Reinstall it under Settings → Plugins",
  "bz home 已安装，但没能自动启用：到「设置 → 第三方插件」里启用": "bz home is installed but could not be enabled automatically. Enable it under Settings → Community plugins",
  "bz home 已就绪，但面板没能自动打开：从它自己的侧边栏图标或命令面板进入": "bz home is ready, but the panel could not open automatically. Open it from its own sidebar icon or the command palette",
  "打开 bz home 失败：{msg}": "Failed to open bz home: {msg}",
  // ---- 流程框（core/flow-dialog.ts） ----
  "确认": "Confirm",
  "放弃未保存的内容？": "Discard unsaved changes?",
  "弹窗内有未保存的输入，关闭后将丢失": "There are unsaved inputs in this dialog that will be lost on close",
  "放弃": "Discard",
  "继续编辑": "Continue editing",
  // ---- 设置通用（core/settings-common.ts） ----
  "设置已保存，重载插件后生效": "Settings saved. Reload the plugin to apply",
  // ---- 设置弹窗（core/settings-modal.ts） ----
  "0 项": "0 items",
  "{n} 项": "{n} items",
  "暂无设置项": "No settings here",
  // ---- 模型选择器（core/settings-model-picker.ts） ----
  "选择模型（{providerLabel}）": "Select model ({providerLabel})",
  "当前模型": "Current model",
  "未设置（使用服务商默认）": "Not set (uses the provider default)",
  "该服务商未返回可用模型": "The provider returned no available models",
  // ---- 外部工具引导（core/tool-hint.ts） ----
  "「设置 → 通用 → 外部工具」": "Settings → General → External tools",
  "外部工具": "External tool",
  "未找到{label}：到{hint}里下载它，下载完即可用": "{label} not found. Download it from {hint}; it works once installed",
  // ---- 关于组（core/about-group.ts） ----
  "版本未知": "Version unknown",
  "{base}，已下载 v{pending}，重载后生效": "{base}. v{pending} downloaded; reload to apply",
  "{base}，有新版本 v{version}": "{base}. A new version v{version} is available",
  "{base}，上次检查更新失败": "{base}. The last update check failed",
  "版本": "Version",
  "「检查并更新」会立刻去仓库取最新发布：有新版本就装下来，重载插件后生效。装之前会把当前版本备份进插件目录的 downloads/.backup 里，写盘是「先写临时文件、核对无误再整体换上」，中途失败会自动退回旧版；磁盘空间不足会在动手前就拦下。": '"Check & update" fetches the latest release from the repo right away; if a new version exists it installs it, and a reload applies it. Before installing, the current version is backed up to downloads/.backup in the plugin folder. Files are written to a temp file first and swapped in only after verification; a mid-way failure rolls back to the old version automatically. Low disk space is blocked before anything starts.',
  "检查并更新": "Check & update",
  "已是最新": "Up to date",
  "打开": "Open",
  "QQ 交流群": "QQ group",
  "点击复制群号": "Click to copy the group number",
  "加入": "Join",
  "复制群号": "Copy group number",
  "视频教程": "Video tutorial",
  "观看": "Watch",
  "环境自检": "Environment check",
  "查 Node、工具、数据目录是否就绪": "Check whether Node, tools and data folders are ready",
  "检查": "Check",
  "打赏": "Tip",
  "关于": "About",
  "正在检查更新…": "Checking for updates…",
  "检查更新失败": "Update check failed",
  "；配套插件已更新 {n} 个": "; {n} companion plugin(s) updated",
  "；{names} 更新失败": "; {names} failed to update",
  "已更新到 v{ver}：重载插件（或重启 Obsidian）后生效{note}{fail}": "Updated to v{ver}: reload the plugin (or restart Obsidian) to apply{note}{fail}",
  "已更新：重载插件后生效{note}{fail}": "Updated: reload the plugin to apply{note}{fail}",
  "发现新版本{version}，请点「检查并更新」安装{note}{fail}": 'New version{version} found. Click "Check & update" to install{note}{fail}',
  "{running}{note}{fail}": "{running}{note}{fail}",
  "已是最新版本 v{running}": "Latest version v{running}",
  "已是最新版本": "Already on the latest version",
  "检查更新失败：{msg}": "Update check failed: {msg}",
  // ---- main.ts 命令 / 功能区 / 设置页 ----
  "全屏": "Fullscreen",
  "内容首页": "Home",
  "备忘录": "Memos",
  "加备忘录": "Add a memo",
  "给当前笔记记一笔": "Memo the current note",
  "加物品": "Add an item",
  "归物本": "Belongings",
  "归物本年度报告": "Belongings report for this year",
  "剪藏本": "Clipbook",
  "重新生成当前剪藏摘要": "Regenerate summary of current clipping",
  "未读全部标为已读": "Mark all as read",
  "剪藏本抓取新文章": "Fetch new articles",
  "剪藏阅读报告": "Reading report",
  "日记本": "Diary",
  "写日记": "Write diary",
  "收藏本": "Favorites",
  "加收藏": "Add a favorite",
  "脸谱": "Profiles",
  "脸谱数据源": "Profile data source",
  "影视分析报告": "Movie analysis report",
  "影院": "Cinema",
  "加影视": "Add a movie",
  "随机抽一部": "Pick a random one",
  "游戏库": "Game Library",
  "同步游戏库": "Sync game library",
  "游戏库数据统计": "Game library stats",
  "第二大脑面板": "Second brain panel",
  "第二大脑参考": "Second brain reference",
  "第二大脑对话": "Second brain chat",
  "重建索引": "Rebuild index",
  "本周知识动态": "This week's activity",
  "番茄钟": "Pomodoro",
  "开始/重置专注": "Start / reset focus",
  "跳过休息": "Skip break",
  "暂停/继续专注": "Pause / resume focus",
  "知识盒": "Knowledge box",
  "名词生成文献笔记": "Make note from term",
  "影像生成文献笔记": "Make note from video",
  "段落生成文献笔记": "Make note from passage",
  "图版生成文献笔记": "Make note from image",
  "重跑当前笔记关联": "Re-link current note",
  "为未关联笔记批量补链": "Batch-link unlinked notes",
  "看挂载树": "Open mount tree",
  "重跑挂载建议": "Refresh mount suggestions",
  "搬移附件": "Move attachments",
  "保险库": "Vault",
  "加密当前笔记": "Encrypt current note",
  "锁定保险库": "Lock vault",
  "修改保险库密码": "Change vault password",
  "密码本": "Password Vault",
  "快速取密": "Quick pick",
  "快速生成密码": "Quick generate password",
  "锁定密码本": "Lock passwords",
  "小橘": "Mochi",
  "小橘聊天": "Mochi chat",
  "隐藏小橘": "Hide Mochi",
  "小橘数据面板": "Mochi dashboard",
  "设置面板": "Settings panel",
  "数据体检": "Data checkup",
  "工具坞": "Tool dock",
  "运行工具：{label}": "Run tool: {label}",
  "看挂载树：先打开一张笔记，它会作为主卡": "Mount tree: open a note first so it becomes the main card",
  "第二大脑还没就绪，稍后再试": "The second brain is not ready yet. Please try again later",
  "不支持的动作：{raw}": "Unsupported action: {raw}",
  "操作失败": "Operation failed",
  "打开设置面板": "Open settings panel",
  "点下面的按钮，在 bz 设置面板里打开——全部设置（AI、数据存储路径、通知、各域）都集中在那里": "Use the button below to open the bz settings panel — all settings (AI, data storage path, notifications, and each domain) are gathered there",
  // ---- 路径选择器（core/path-picker.ts） ----
  "未选择": "Not selected",
  "（库根目录）": "(Vault root)",
  "移除 {label}": "Remove {label}",
  "未单独设置时的实际生效目录（点击可改为显式设置）": "The effective folder when no explicit value is set (click to set one)",
  "添加…": "Add…",
  "选择…": "Select…",
  "选择文件夹": "Select folder",
  "搜索目录…": "Search folders…",
  "搜索目录": "Search folders",
  "清空": "Clear",
  "新建文件夹": "New folder",
  "新建文件夹 {full}": "New folder {full}",
  "下一步": "Next",
  "没有匹配的目录": "No matching folders",
  "已显示前 {limit} 个（共 {total} 个匹配目录），请输入关键词缩小范围": "Showing first {limit} of {total} matching folders; type a keyword to narrow down",
  "已选（库根目录）": "Selected (Vault root)",
  "已选 {first}": "Selected {first}",
  "已选 {n} 项": "{n} selected",
  "选择文件": "Select file",
  // ---- 环境自检 / 目录准备（core/env-check.ts, folder-setup.ts） ----
  "AI 服务": "AI service",
  "vault 路径": "Vault path",
  "vault 路径较长（约 {deep} 字符），Windows 260 上限下可能解包失败；建议把 vault 放到更浅的目录": "Vault path is long (~{deep} chars); under the Windows 260-char limit unpacking may fail. Put the vault in a shallower folder.",
  "{path}（写不进去：检查是否只读 / 被同步盘占用）": "{path} (not writable: check whether it is read-only or held by a sync drive)",
  "{path}（写不进去：自更新与资源下载都会失败）": "{path} (not writable: self-update and resource downloads will fail)",
  "代理要求认证": "Proxy requires authentication",
  "取不到（插件可能不在桌面端运行）": "Unavailable (the plugin may not be running on desktop)",
  "响应没有状态码": "Response has no status code",
  "域名解析失败": "DNS resolution failed",
  "插件目录可写": "Plugin folder writable",
  "数据目录可写": "Data folder writable",
  "未探测": "Not detected",
  "未知原因": "Unknown reason",
  "未配置（摘要、小橘等 AI 功能不可用）": "Not configured (summary, Mochi and other AI features unavailable)",
  "本地 Ollama（无需密钥）": "Local Ollama (no key required)",
  "本机没有网络": "No network on this device",
  "超时（{ms} ms 内没有响应）": "Timed out (no response within {ms} ms)",
  "超时": "Timed out",
  "未配置": "Not configured",
  "证书校验失败（代理做了解密？）": "Certificate verification failed (is the proxy decrypting TLS?)",
  "连接被拒绝（代理没开？）": "Connection refused (proxy off?)",
  "连接被重置（常见于被墙）": "Connection reset (often blocked by network)",
  "路径长度": "Path length",
  "运行环境": "Runtime environment",
  "桌面端": "Desktop",
  "智谱 Coding 套餐": "Zhipu Coding plan",
  "移动端（部分功能需要桌面端 Obsidian）": "Mobile (some features require desktop Obsidian)",
  "{label}（推荐 {reco}）": "{label} (recommended: {reco})",
  "要填：{need}": "Required: {need}",
  "设置面板没能打开，可以从「设置 → 包仔」进入": "The settings panel could not open; open it via Settings → Mochi",
  "打开设置": "Open settings",
  // ---- 依赖引导（core/deps-guide.ts） ----
  " 项 · 约 ": " items · ~",
  "bz 依赖什么": "What bz depends on",
  "在浏览器里打开（B 站）": "Open in browser (Bilibili)",
  "复制失败：手动选中下面的提示词再复制": "Copy failed: select the prompt below manually and copy",
  "复制提示词": "Copy prompt",
  "复制给 AI 的提示词": "Prompt to paste into the AI",
  "外部工具只能在电脑上装：手机没有能放这些运行时和模型的位置": "External tools can only be installed on a computer; a phone has no room for these runtimes and models",
  "提示词已复制，粘给 AI 就行": "Prompt copied; paste it into the AI",
  "本地重排只在向量模型选 qwen3-embedding:8b 时启用。现在这套组合装了也不会跑，最后一步会把重排总闸写成关闭。": "Local rerank only enables when the embedding model is qwen3-embedding:8b. With this combo it won’t run even if installed; the last step will turn the rerank master switch off.",
  "路径按你本机自动填好": "Paths are filled in automatically for this machine",
  "没检测到": "Not detected",
  "运行中": "Running",
  "看视频教程": "Watch video tutorial",
  "已选 ": "Selected ",
  "必装": "Required",
  // ---- 首次准备向导（core/setup-wizard.ts） ----
  "Node 运行时": "Node runtime",
  "便携版 {version}": "Portable {version}",
  "书库 · EPUB": "Library · EPUB",
  "已装好，但没能自动启用：到「设置 → 第三方插件」里启用": "Installed but could not be enabled automatically. Enable it under Settings → Community plugins",
  "复习卡 · 间隔重复": "Review cards · Spaced repetition",
  "记账本 · AI 分类": "Ledger · AI categorization",
  "超级首页 · 工作台": "Home · Dashboard",
  "主题皮肤": "Theme skins",
  "{n} 套": "{n} sets",
  "{n} 套皮肤下载失败": "{n} skin set(s) failed to download",
  "检查中…": "Checking…",
  "安装": "Install",
  "更新": "Update",
  "安装中…": "Installing…",
  "{name} 已安装并启用（{version}）": "{name} installed and enabled ({version})",
  "{name} 已安装（{version}），到「设置 → 第三方插件」里启用": "{name} installed ({version}); enable it under Settings → Community plugins",
  "安装失败：{msg}": "Install failed: {msg}",
  "{name} 安装失败：{msg}": "{name} install failed: {msg}",
  "引导还没走完，先关掉？": "The setup is not finished yet. Close anyway?",
  "下载和环境设置都还没完成。关掉后这次启动不会再自动弹出——\n要接着弄，去「设置 → 关于 → 环境自检」重新打开。": "Downloads and environment setup are not finished. It will not pop up again on this launch.\nTo continue, reopen it under Settings → About → Environment check.",
  "继续准备": "Keep setting up",
  "关掉": "Close",
  "先看看这台机器缺什么。不会改动笔记。": "First, let’s see what this machine is missing. No notes will be changed.",
  "检查运行环境。": "Checking the runtime environment.",
  "检查中": "Checking",
  "网络": "Network",
  "GitHub 主通道": "GitHub main channel",
  "备用通道 · 码云": "Fallback channel · Gitee",
  "可达 · {ms} ms": "Reachable · {ms} ms",
  "不可达 · {error}": "Unreachable · {error}",
  "本机": "This device",
  "Obsidian 插件": "Obsidian plugins",
  "在线资源": "Online resources",
  "已下载": "Downloaded",
  "有更新": "Update available",
  "未下载": "Not downloaded",
  "{ready}/{total} 已下载": "{ready}/{total} downloaded",
  "连不上资源站。下载类功能等网络恢复后再用，其余功能不受影响。": "Cannot reach the resource site. Download features will resume once the network is back; other features are unaffected.",
  "稍后再说": "Later",
  "连不上？看视频 →": "Cannot connect? Watch the video →",
  "重新检测": "Recheck",
  "安装缺失项": "Install missing items",
  "更改": "Change",
  "数据目录": "Data folder",
  "数据存放在哪": "Where to store data",
  "用这个": "Use this",
  "上一步": "Back",
  "这个目录写不进去，换一个，或检查是否只读 / 被同步盘占用。": "This folder is not writable. Choose another, or check whether it is read-only or held by a sync drive.",
  "正在核对磁盘…": "Checking disk…",
  "未知错误": "Unknown error",
  "超过 {n} 秒没有响应": "No response after {n} seconds",
  "测一下": "Test",
  "本机服务": "Local service",
  "API Key": "API Key",
  "粘贴 API Key": "Paste API Key",
  "正在测…": "Testing…",
  "跳过": "Skip",
  "通了 · {ms} ms · 回复「{reply}」": "OK · {ms} ms · reply “{reply}”",
  "没通：{msg}": "Failed: {msg}",
  "保存并继续": "Save & continue",
  "正在下载，跑完自动进入下一步。": "Downloading; it moves to the next step automatically.",
  "磁盘余量不足：需要约 {need}，当前只剩 {free}。": "Not enough disk space: about {need} needed, only {free} left.",
  "返回修改位置": "Back to change location",
  "进行中": "In progress",
  "已就绪": "Ready",
  "失败": "Failed",
  "首次准备完成，但有 {n} 项失败：{list}。可在「设置 → 通用」的「插件 / 在线资源」里重试": "First-time setup finished, but {n} item(s) failed: {list}. Retry under Settings → General → Plugins / Online resources",
  "首次准备完成，环境与工具已就绪": "First-time setup finished; environment and tools are ready",
  "工具就位。还有一件事要你点头：值守要不要开机自启。": "Tools are in place. One more thing to confirm: whether the watchdog starts on boot.",
  "还有 {n} 项没就位，其余已经能用。": "{n} item(s) not ready; the rest already work.",
  "都就位了。": "All ready.",
  "开始使用": "Start using",
  "安装外部工具": "Install external tools",
  "看使用教程 →": "Watch the tutorial →",
  "bz · 首次准备": "bz · First-time setup",
  "bz 的完整功能需要桌面端 Obsidian": "The full bz feature set requires desktop Obsidian",
  "设置": "Settings",
  "取消": "Cancel",
  "重置": "Reset",
  // ---- 设置面板（settings-panel/**） ----
  "设置写入": "Saving settings",
  "显示密钥": "Show secret",
  "隐藏密钥": "Hide secret",
  "显示 / 隐藏密钥": "Show / hide secret",
  "粘贴": "Paste",
  "当前环境不支持读取剪贴板": "This environment does not support reading the clipboard",
  "读不到剪贴板，请允许粘贴权限": "Cannot read the clipboard; please allow paste permission",
  "剪贴板里没有文字": "No text in the clipboard",
  "已粘贴": "Pasted",
  "添加文件夹 · ": "Add folder · ",
  "选择文件夹 · ": "Select folder · ",
  "添加所选": "Add selected",
  "选用": "Select",
  "自定义设置行渲染失败：{msg}": "Custom settings row failed to render: {msg}",
  "重置本域": "Reset this domain",
  "点击复制": "Click to copy",
  "加载设置…": "Loading settings…",
  "搜索域与设置项": "Search domains and settings",
  "搜索设置、域…": "Search settings, domains…",
  "使用手册": "User manual",
  "完整功能说明，随时可查": "Full feature guide, available anytime",
  "文档": "Docs",
  "更新日志": "Changelog",
  "日志": "Log",
  "每个版本改了什么": "What changed in each version",
  "关闭使用手册": "Close user manual",
  "关闭更新日志": "Close changelog",
  "这一版没有记录。": "No notes for this version.",
  "{n} 处改动": "{n} change(s)",
  "共 {total} 处改动": "{total} changes in total",
  "本次更新": "This update",
  "历史版本": "History",
  "当前": "Current",
  "版本历史": "Version history",
  "{n} 版": "{n} versions",
  "QQ 频道": "QQ channel",
  "QQ 交流群 {num}": "QQ group {num}",
  " · 点击复制群号": " · click to copy group number",
  "GitHub 仓库": "GitHub repository",
  "B 站视频教程": "Bilibili video tutorial",
  "支持作者（已有 {count} 位）": "Support the author ({count} patrons)",
  "加载失败": "Load failed",
  "加载「{name}」设置": "Loading “{name}” settings",
  "读取「{name}」设置": "Reading “{name}” settings",
  "「{name}」没有可重置的设置项": "“{name}” has no settings to reset",
  "重置本域设置": "Reset this domain’s settings",
  "把「{name}」的设置项恢复为默认值（未改动的项不受影响）。确定继续吗？": "Restore the settings of “{name}” to their defaults (unchanged items are untouched). Continue?",
  "重置「{name}」": "Reset “{name}”",
  "「{name}」已重置 {n} 项": "“{name}” reset {n} item(s)",
  "返回": "Back",
  "保险库未解锁，先解锁再清空": "Vault locked; unlock it before clearing",
  "聊天数据已清空": "Chat data cleared",
  "清空聊天数据": "Clear chat data",
  "手册下载失败": "Manual download failed",
  "打开体检": "Open checkup",
  "各域数据文件的只读体检": "Read-only checkup of each domain’s data files",
  "{name} · 暂无设置项": "{name} · No settings here",
  "该域没有可在此配置的设置（设置就近在对应功能面板）": "There are no settings to configure here (the settings live in the corresponding feature panel)",
  "该域的设置项仅移动端可见（如移动端默认全屏），桌面端无需配置": "This domain’s settings are only visible on mobile (e.g. full-screen by default); nothing to configure on desktop",
  "{count} 项 · {groups} 组": "{count} items · {groups} groups",
  "域（{n}）": "Domains ({n})",
  "设置项（{n}）": "Settings ({n})",
  "没有匹配「{q}」的设置或域": "No settings or domains match “{q}”",
  // ---- 在线资源 / 插件资源（settings-panel/online-resources.ts, plugin-resources.ts） ----
  "主题": "Theme",
  "下载": "Download",
  "已安装": "Installed",
  "全部更新": "Update all",
  "等待检查更新": "Waiting for update check",
  "尚未检查更新": "Not checked yet",
  "检查更新": "Check for updates",
  "检查更新失败，可能是网络不可用": "Update check failed; the network may be unavailable",
  "尚未下载，下载后即可查看": "Not downloaded yet; download it to view",
  "尚未下载。资源清单没拉到（网络不可用），联网后可下载": "Not downloaded yet. The resource list could not be fetched (network unavailable); download it once back online",
  "有新版本，可更新到最新": "A new version is available; update to the latest",
  "已是最新版本（{inner}）": "Already on the latest version ({inner})",
  "{word}，可以正常使用（清单没拉到，暂时无法检查更新）": "{word}; it works normally (the list could not be fetched, so updates cannot be checked for now)",
  "{updated} 套主题有更新，另有 {missing} 套未下载": "{updated} theme set(s) have updates; {missing} more not downloaded",
  "{updated} 套主题有更新，已就绪 {ready} 套": "{updated} theme set(s) have updates; {ready} ready",
  "{missing} 套主题可下载，已就绪 {ready} 套": "{missing} theme set(s) available to download; {ready} ready",
  "全部主题已是最新（已下载 {ready} 套{extra}）": "All themes are up to date ({ready} set(s) downloaded{extra})",
  "更新 {n}": "Updated {n}",
  "下载 {n}": "Download {n}",
  "全部更新 {n}": "Update all {n}",
  "全部下载 {n}": "Download all {n}",
  "一次处理三个工具包的未下载与更新": "Install missing and update the three tool packages",
  "一次处理全部未下载与有更新的资源": "Install missing and update all resources",
  "{n} 套主题下载失败，可稍后重试": "{n} theme set(s) failed to download; retry later",
  "{n} 项下载失败，可稍后重试": "{n} item(s) failed to download; retry later",
  "{groups} 组 {items} 条": "{groups} group(s) · {items} item(s)",
  "{cats} 类 {count} 源": "{cats} category(s) · {count} source(s)",
  "{total} 条 · {parts}": "{total} item(s) · {parts}",
  "，共 {size}": ", {size} total",
  "{a}，{b}": "{a}, {b}",
  "未安装": "Not installed",
  "未安装 · 必需插件（稍后自动安装）": "Not installed · required plugin (will install automatically shortly)",
  "已安装 {version}": "Installed {version}",
  "已安装 {version} · 必需插件": "Installed {version} · required plugin",
  "已安装 {version} · 新版 {latest}": "Installed {version} · latest {latest}",
  "已安装 {version} · 必需插件 · 新版 {latest}": "Installed {version} · required plugin · latest {latest}",
  "把已安装的插件更新到最新版（上次自动检查：{ago}）": "Update installed plugins to the latest version (last auto check: {ago})",
  "{name} 已是最新版本（{version}）": "{name} is already on the latest version ({version})",
  "{name} 已更新到 {version}，重启 Obsidian 后生效": "{name} updated to {version}; restart Obsidian to apply",
  "{name} 更新失败：{msg}": "{name} update failed: {msg}",
  // ---- 资源名 / 行内钮状态（core/manual.ts, changelog.ts, settings-btn-state.ts） ----
  "手册": "Manual",
  "已连通": "Connected",
  "已取消": "Cancelled",
  "无密钥": "No key",
  "密钥无效": "Invalid key",
  "服务异常": "Service error",
  "网络不通": "No network",
  "响应异常": "Bad response",
  "请求失败": "Request failed",
  // ---- 自更新 / 配套插件 / Node 运行时（core/self-update.ts, reader-install.ts, node-runtime-install.ts） ----
  "连接超时：{label}": "Connection timed out: {label}",
  "没有可用的下载源": "No download source available",
  "码云 latest 里没有可用的 tag": "No usable tag in Gitee latest",
  "{url}：不是 JSON": "{url}: not JSON",
  "{url}：不是 bz 的 manifest": "{url}: not the bz manifest",
  "码云 {tag} 的 manifest 写的是 {version}，对不上": "Gitee {tag} manifest lists {version}; mismatch",
  "拿不到发布指针：{head}；{e}": "Could not fetch release pointer: {head}; {e}",
  "{url}：内容不是发布指针": "{url}: content is not a release pointer",
  "磁盘空间不足（剩 {free} MB，本次更新约需 {need} MB）": "Not enough disk space ({free} MB left; about {need} MB needed for this update)",
  "{name} 写入失败（磁盘满 / 只读 / 被安全软件锁住）：{msg}": "{name} write failed (disk full / read-only / locked by security software): {msg}",
  "{name} 落盘后读回失败（已放弃覆盖）：{msg}": "{name} read-back after write failed (overwrite aborted): {msg}",
  "{name} 落盘校验不一致（写入的与读回的不同），已放弃覆盖": "{name} written-back mismatch (written differs from read-back); overwrite aborted",
  "{name} 替换失败（正本未动）：{msg}": "{name} replace failed (original untouched): {msg}",
  "当前环境无法写入插件文件（需要在桌面端操作）": "This environment cannot write plugin files (use desktop Obsidian)",
  "备份里没有这个文件": "This file is missing from the backup",
  "当前环境无法读写插件文件（需要在桌面端操作）": "This environment cannot read/write plugin files (use desktop Obsidian)",
  "远端 main.js 内容异常，放弃覆盖": "Remote main.js looks invalid; overwrite aborted",
  "远端 manifest.json 内容异常，放弃覆盖": "Remote manifest.json looks invalid; overwrite aborted",
  "{msg}（没有改动任何文件，插件仍是 v{ver}）": "{msg} (no files changed; plugin remains v{ver})",
  "（已自动回滚到 v{ver}）": "(rolled back to v{ver} automatically)",
  "（回滚失败，备份在 {dir}）": "(rollback failed; backup in {dir})",
  "{msg}{suffix}": "{msg}{suffix}",
  "bz 已更新到 v{version}：重载插件（或重启 Obsidian）后生效": "bz updated to v{version}; reload the plugin (or restart Obsidian) to apply",
  "{head} · 新版 {latest}": "{head} · latest {latest}",
  "{head} · {state}": "{head} · {state}",
  "已启用": "Enabled",
  "未启用": "Disabled",
  "{channel} 返回的不是 manifest.json（可能被代理或镜像改写）": "{channel} did not return manifest.json (proxy or mirror may have rewritten it)",
  "{channel} 的清单 id 不是 {id}": "{channel} manifest id is not {id}",
  "{channel} 的清单没有版本号": "{channel} manifest has no version",
  "{name} 最新版清单": "{name} latest manifest",
  "{name} 最新版（码云 API）": "{name} latest (Gitee API)",
  "{name} 清单（码云 Release）": "{name} manifest (Gitee Release)",
  "{name} 清单（码云 raw）": "{name} manifest (Gitee raw)",
  "两条通道都拿不到最新版：GitHub {gh}；码云 {ge}": "Neither channel returned the latest: GitHub {gh}; Gitee {ge}",
  "两件套下载失败：GitHub {gh}；码云 {ge}": "Two-asset download failed: GitHub {gh}; Gitee {ge}",
  "{name} 内容不完整（{size} 字节）": "{name} incomplete ({size} bytes)",
  "{name} 拿到的是网页而不是文件（通道被劫持或镜像配错）": "{name} returned a web page, not a file (channel hijacked or mirror misconfigured)",
  "获取最新版…": "Fetching latest version…",
  "下载 {version}…": "Downloading {version}…",
  "写入插件目录…": "Writing to plugin folder…",
  "核对安装结果…": "Verifying install…",
  "安装后版本对不上（磁盘 {disk}，期望 {expected}）；可重试一次": "Version mismatch after install (disk {disk}, expected {expected}); retry once",
  "读不到": "unavailable",
  "启用插件…": "Enabling plugin…",
  "检查最新版…": "Checking latest version…",
  "响应没有二进制体": "Response has no binary body",
  "当前环境不支持解压（便携 Node 需要桌面端）": "This environment cannot decompress (portable Node needs desktop)",
  "当前环境不支持解压（缺少 Buffer）": "Extraction is not supported (Buffer missing)",
  "{file} 里没有 {member}": "{member} not found in {file}",
  "本平台没有官方 Node 产物（{platform}/{arch}）：请自行安装 Node.js 后重试": "No official Node build for {platform}/{arch}; install Node.js yourself and retry",
  "用上次下载的归档重装（不联网）": "Reinstalling from the cached archive (offline)",
  "缓存归档不可用：{msg}": "Cached archive unusable: {msg}",
  "用离线包安装 Node 运行时": "Installing Node runtime from offline package",
  "正在下载 Node 运行时（约 36 MB）": "Downloading Node runtime (~36 MB)…",
  "{url} 返回空内容": "{url} returned empty content",
  "{url} 体积异常（{size} 字节），拒收": "{url} has an abnormal size ({size} bytes); rejected",
  "{url} → {msg}": "{url} → {msg}",
  "Node 运行时安装失败：{lastErr}": "Node runtime install failed: {lastErr}",
  "归档体积异常（{size} 字节）": "Archive size abnormal ({size} bytes)",
  "正在解压": "Extracting…",
  "解出的 {member} 太小（{size} 字节），不像运行时": "Extracted {member} too small ({size} bytes); does not look like a runtime",
  "正在写入插件目录": "Writing to plugin folder",
  "当前环境无法写入二进制文件（便携 Node 需要桌面端）": "This environment cannot write binary files (portable Node needs desktop)",
  "正在验证": "Verifying…",
  "下载的 Node 无法运行（可能是网络中断或文件被拦截）": "Downloaded Node cannot run (network dropped or file blocked)",
  // ---- 依赖运行时 / 目录包 / 外部工具 / 更新通道（core/dep-runtime.ts, bundle-asset.ts, external-tool.ts） ----
  "Python 路径": "Python path",
  "ffmpeg 路径": "ffmpeg path",
  "ffprobe 路径": "ffprobe path",
  "Python 运行时": "Python runtime",
  "便携版 {ver}，语音转写与脸谱工具靠它跑": "Portable {ver}; used by speech-to-text and face tools",
  "音视频工具（ffmpeg）": "Audio/video tools (ffmpeg)",
  "ffmpeg + ffprobe {ver}，视频压缩与录音转 wav": "ffmpeg + ffprobe {ver}; video compression and recording to wav",
  "当前环境不支持解压（本地运行时需要桌面端）": "This environment cannot decompress (local runtime needs desktop)",
  "{sec} 秒没有收到数据（这条通道卡住了）": "No data for {sec}s (this channel stalled)",
  "当前环境无法写入二进制文件（本地运行时需要桌面端）": "This environment cannot write binary files (local runtime needs desktop)",
  "正在写入 {i}/{n}": "Writing {i}/{n}",
  "{file} 里没有可落盘的文件": "No files to install in {file}",
  "下载的 {label} 无法运行（可能是网络中断或文件被拦截）": "Downloaded {label} cannot run (network dropped or file blocked)",
  "本平台架构（{arch}）没有可自动下载的 {label}": "No auto-downloadable {label} for this platform architecture ({arch})",
  "{label} 在这台机器上请用系统包管理器安装（macOS：brew install ffmpeg；Linux：apt install ffmpeg），bz 只做探测": "Install {label} via the system package manager on this machine (macOS: brew install ffmpeg; Linux: apt install ffmpeg); bz only detects it",
  "用离线包安装{label}": "Installing {label} from offline package",
  "正在下载{label}（约 {mb} MB）": "Downloading {label} (~{mb} MB)…",
  "{label}安装失败：{lastErr}": "{label} install failed: {lastErr}",
  "「设置 → AI → 外部工具」": "Settings → AI → External tools",
  "未找到{label}：到{hint}里填路径；还没装的话，在「安装外部工具」里复制提示词装一份": '{label} not found: set the path under {hint}; if not installed yet, copy the prompt in "Install external tools" to install one',
  "当前环境不支持解压（目录包需要桌面端）": "This environment cannot decompress (bundle needs desktop)",
  "超时（{ms} ms 内没有下完）": "Timed out (download did not finish within {ms} ms)",
  "bz-offline 里的归档 sha256 对不上（与清单不是同一版）": "Archive sha256 in bz-offline does not match (not the same version as the manifest)",
  "bz-offline 里的副本 sha256 对不上（与清单不是同一版）": "Cached copy sha256 in bz-offline does not match (not the same version as the manifest)",
  "{host} 内容 sha256 不匹配（可能被篡改或版本错位）": "{host} content sha256 mismatch (possibly tampered or wrong version)",
  "{host} 返回内容不是{label}{unit}": "{host} returned something other than {label}{unit}",
  "返回内容不是{label}{unit}": "Returned content is not {label}{unit}",
  "{label}下载后读取失败：插件目录写入异常": "{label} could not be read after download: plugin folder write failed",
  "{label}下载失败：{errors}": "{label} download failed: {errors}",
  "{label}下载失败：{lastErr}": "{label} download failed: {lastErr}",
  "{url} 内容 sha256 不匹配（可能被篡改或版本错位）": "{url} content sha256 mismatch (possibly tampered or wrong version)",
  "{entry}下载失败：{lastErr}": "{entry} download failed: {lastErr}",
  "{entry} 的包名不是 .tar.gz": "{entry} archive name is not .tar.gz",
  "当前环境无法写入二进制文件（目录包需要桌面端）": "This environment cannot write binary files (bundle needs desktop)",
  "仅桌面端可用：外部工具需要 Node.js 子进程": "Desktop only: external tools need a Node.js child process",
  "外部工具异常退出（无退出码）": "External tool exited abnormally (no exit code)",
  "外部工具异常退出（退出码 {code}）": "External tool exited abnormally (exit code {code})",
  // ---- 更新缓存 / 更新通道 / 资源与皮肤整包（core/update-cache.ts, update-pass.ts, auto-assets.ts, download-manifest.ts, skin-pack.ts） ----
  "尚未自动检查": "Not checked automatically yet",
  "刚刚": "Just now",
  "{n} 分钟前": "{n} min ago",
  "{n} 小时前": "{n} hr ago",
  "{n} 天前": "{n} days ago",
  "检查 bz 本体…": "Checking bz core…",
  "更新配套插件…": "Updating companion plugins…",
  "{n} 套下载失败": "{n} pack(s) failed to download",
  "已自动更新 {done} 项资源，相关功能即刻可用": "Auto-updated {done} resource(s); the relevant features are available now",
  "下载清单": "download manifest",
  "皮肤整包": "skin pack",
  "皮肤「{name}」": 'Skin "{name}"',
  // ---- 值守初始化（core/tool-setup.ts） ----
  "当前环境不能起外部进程（需要桌面端）": "This environment cannot spawn external processes (use desktop)",
  "值守已下载，但本机没有 Node 运行时：装好 Node.js 后再启用值守": "Watchdog downloaded, but this machine has no Node runtime; install Node.js before enabling the watchdog",
  "值守已下载，但取不到 vault 路径：无法为它生成配置": "Watchdog downloaded, but the vault path could not be resolved; cannot generate its config",
  "把值守切到这个库": "Switch watchdog to this vault",
  "启用工具坞后台值守": "Enable dock background watchdog",
  "值守现在服务的是另一个库：": "The watchdog is currently serving another vault:",
  "一台机器同时只跑一个值守进程，继续会把它切到这个库来 —— 那个库的定时任务之后不再执行（它的配置与日志都留着，在那边再点一次启用就切回去）。": "Only one watchdog process runs per machine. Continuing will switch it to this vault — the scheduled tasks of the other vault will no longer run (its config and logs are kept; enable it again there to switch back).",
  "继续吗？": "Continue?",
  "值守进程会在后台按你的规则表跑工具，Obsidian 关着也照跑。": "The watchdog runs tools in the background per your rule table, even when Obsidian is closed.",
  "启用后会注册一个登录自启项（计划任务；标准用户自动回退到「启动」文件夹）。": "Enabling registers a login-startup entry (scheduled task; standard users fall back to the Startup folder).",
  "不想现在启用可以点取消，之后在工具坞面板里随时再开。": "You can cancel for now and enable it anytime in the dock panel.",
  "切过来": "Switch over",
  "值守已启用：登录后自动在后台运行": "Watchdog enabled: it will run automatically in the background after login",
  "值守启用失败（退出码 {code}）：{tail}": "Watchdog enable failed (exit code {code}): {tail}",
  "没有输出": "no output",
  "下载后需启用一次（注册登录自启）": "Enable once after download (registers login startup)",
  "下载后另需 Python 环境与 ffmpeg": "Also requires a Python environment and ffmpeg",
  // ---- 设置主 schema（core/settings-main-schema.ts） ----
  "CLI cookie 文件里没有 cookie": "No cookie in the CLI cookie file",
  "已导入 B站 Cookie": "Bilibili Cookie imported",
  "导入失败：找不到 CLI 的 ~/.bilibili-cookies.json": "Import failed: ~/.bilibili-cookies.json not found for the CLI",
  "模型名称": "Model name",
  "AI 生成使用的模型": "Model used for AI generation",
  "默认模型": "Default model",
  "获取模型名": "Get model name",
  "服务商已切换，请重新获取": "Provider switched; please fetch again",
  "模型已设为 {id}": "Model set to {id}",
  "最大输出 token": "Max output tokens",
  "单次回复的长度上限": "Max length of a single reply",
  "默认上限": "Default cap",
  "AI 服务商": "AI provider",
  "当前使用的 AI 服务商": "AI provider currently in use",
  "自定义 API 地址": "Custom API endpoint",
  "OpenAI 兼容服务的完整接口地址": "Full endpoint address of the OpenAI-compatible service",
  "自定义协议": "Custom protocol",
  "自定义服务用哪种报文": "Which message format the custom service uses",
  "OpenAI 兼容": "OpenAI-compatible",
  "粘贴密钥": "Paste key",
  "测试": "Test",
  "思考 reasoning": "Reasoning",
  "思考档位，随服务商不同": "Thinking level, varies by provider",
  "Embedding 模型": "Embedding model",
  "向量化使用的嵌入模型": "Embedding model used for vectorization",
  "获取模型": "Get model",
  "Ollama 向量化": "Ollama embeddings",
  "Embedding 模型已设为 {id}，第二大脑下次打开将重建向量索引": "Embedding model set to {id}; the second brain will rebuild its vector index on next open",
  "Ollama 本地 URL": "Local Ollama URL",
  "本地 Ollama 服务地址": "Local Ollama service address",
  "Jev 服务商": "Jev provider",
  "判定通道的服务商": "Provider for the judgment channel",
  "Jev 密钥": "Jev key",
  "判定通道的接口密钥": "API key for the judgment channel",
  "判定通道使用的模型": "Model used by the judgment channel",
  "Jev 模型已设为 {id}": "Jev model set to {id}",
  "Jev 模型": "Jev model",
  "粘贴 Jev 密钥": "Paste Jev key",
  "启用重排": "Enable rerank",
  "召回结果再精排，相关笔记排序更准": "Re-rank recalled results for more relevant note ordering",
  "重排走 Jev": "Rerank via Jev",
  "改用 Jev 模型云端重排": "Use the Jev model for cloud reranking",
  "重排模型": "Rerank model",
  "重排通道使用的模型": "Model used by the rerank channel",
  "Ollama 重排": "Ollama rerank",
  "Ollama 重排 · 未找到 rerank 字样模型，已列出全部": 'Ollama rerank · no model with "rerank" found; all models listed',
  "重排模型已设为 {id}，下次检索即生效": "Rerank model set to {id}; applies to the next search",
  "B站 Cookie": "Bilibili Cookie",
  "视频录入解析清晰度用的凭据": "Credential for parsing quality when importing Bilibili videos",
  "粘贴从浏览器复制的 Cookie": "Paste the Cookie copied from the browser",
  "从 CLI 导入": "Import from CLI",
  "豆瓣 Cookie": "Douban Cookie",
  "抓取豆瓣字段与导入片单的登录凭据": "Logged-in credential for scraping Douban fields and importing lists",
  "ApiZero Key": "ApiZero Key",
  "可选，补热门短评的第三方密钥": "Optional third-party key for popular short reviews",
  "转写引擎": "Transcription engine",
  "视频转文字的识别引擎": "Recognition engine for video-to-text",
  "Whisper 档位": "Whisper tier",
  "faster-whisper 的模型档位": "Model tier for faster-whisper",
  "tiny（最快）": "tiny (fastest)",
  "small（缺省）": "small (default)",
  "large-v3（最准）": "large-v3 (most accurate)",
  "模型目录": "Model directory",
  "转写模型的缓存根目录，两种引擎共用": "Root cache directory for transcription models, shared by both engines",
  "如 E:/Obsidian/BZDeps/models": "e.g. E:/Obsidian/BZDeps/models",
  "LLM 校对": "LLM proofreading",
  "转写文本发送到所配大模型只修错校对，开启即同意文本出域": "Send transcribed text to the configured LLM for error-only proofreading; enabling means the text leaves this device",
  "语音转写": "Voice transcription",
  "数据源凭据": "Data-source credentials",
  "视频转文字与脸谱工具共用的 Python 路径": "Python path shared by video-to-text and face tools",
  "转写（funasr / faster-whisper）和脸谱的录音、质心、导出都调它。填解释器的完整路径最稳（如 E:/Obsidian/BZDeps/python/python.exe）；留空则按 PATH 上的 python 找。": "Used by transcription (funasr / faster-whisper) and face recording, centroid and export. Entering the interpreter’s full path is safest (e.g. E:/Obsidian/BZDeps/python/python.exe); blank looks up python on PATH.",
  "视频处理与脸谱媒体导出共用的 ffmpeg 路径": "ffmpeg path shared by video processing and face media export",
  "知识盒压缩视频、脸谱录音转 16k wav 都用它。留空则按 PATH 上的 ffmpeg 找。": "Used by knowledge-box video compression and face recording-to-16k-wav. Blank looks up ffmpeg on PATH.",
  "视频处理与脸谱媒体导出共用的 ffprobe 路径": "ffprobe path shared by video processing and face media export",
  "读视频时长、码率、音轨信息用。留空则按 PATH 上的 ffprobe 找。": "Used to read video duration, bitrate and audio track info. Blank looks up ffprobe on PATH.",
  "通知": "Notifications",
  "通知级别": "Notification level",
  "展示哪些级别的通知": "Which notification levels to show",
  "全部": "All",
  "仅警告与错误": "Warnings and errors only",
  "仅错误": "Errors only",
  "停留时长": "Duration",
  "每条通知停留的时长": "How long each notification stays",
  "干脆（2 秒）": "Brief (2 s)",
  "标准（3 秒）": "Standard (3 s)",
  "从容（5 秒）": "Relaxed (5 s)",
  "常驻（点击才关）": "Persistent (dismiss on click)",
  "弹出位置": "Position",
  "通知弹出的屏幕位置": "Screen position of notifications",
  "右上（默认）": "Top right (default)",
  "右下": "Bottom right",
  "左下": "Bottom left",
  "左上": "Top left",
  "同屏上限": "Max on screen",
  "同屏最多的通知条数": "Maximum number of notifications on screen",
  "3 条": "3",
  "5 条": "5",
  "8 条": "8",
  "数据存储路径": "Data storage path",
  "全部 JSON 数据文件统一存放的目录": "Directory where all JSON data files are stored",
  "各域的明文数据都在这里，一个域一份 JSON。加密密文放在本目录下的 .ENCRYPT 子目录里，剪藏的网页图片等媒体仍走 vault 附件目录。带 .vec 的是向量文件，二进制，打不开看。": "Plaintext data for each domain lives here, one JSON per domain. Encrypted ciphertext is in the .ENCRYPT subdirectory; clipped web images and other media still go to the vault attachment folder. Files ending in .vec are binary vector files and cannot be opened.",
  "- belongings.json 归物本": "- belongings.json: belongings",
  "- clipbook.json 剪藏本侧写": "- clipbook.json: clipbook profile",
  "- news.json 剪藏未读流": "- news.json: clipbook unread feed",
  "- favorites.json 收藏本": "- favorites.json: favorites",
  "- memo.json 备忘录": "- memo.json: memos",
  "- pomodoro.json 番茄钟": "- pomodoro.json: pomodoro",
  "- knowledge.json 知识盒": "- knowledge.json: knowledge box",
  "- mount-suggest.json 挂载建议缓存": "- mount-suggest.json: mount suggestion cache",
  "- secondbrain.json 第二大脑": "- secondbrain.json: second brain",
  "- secondbrain.vec 第二大脑向量": "- secondbrain.vec: second brain vectors",
  "- smartcat.json 小橘": "- smartcat.json: companion cat",
  "- smartcat-memory.json 小橘记忆流": "- smartcat-memory.json: companion cat memory stream",
  "- smartcat-memory-vectors.vec 小橘记忆向量": "- smartcat-memory-vectors.vec: companion cat memory vectors",
  "- smartcat-behavior.json 小橘行为流": "- smartcat-behavior.json: companion cat behavior stream",
  "- lock-stats.json 锁屏统计": "- lock-stats.json: lock-screen stats",
  "- bz-reader.json 书库阅读数据（bz 阅读，路径由它自己的设置决定，这里只读）": "- bz-reader.json: library reading data (bz Reader; its path is set by its own settings, read-only here)",
  "改动仅改路径不迁移旧数据；重载插件后生效": "Only the path changes; old data is not migrated. Reload the plugin to apply.",
  "Anthropic（Claude）": "Anthropic (Claude)",
  "{key} 指向的 {raw} 不存在": "{key} points to {raw}, which does not exist",
  "{key} 填的是 {raw}，但 PATH 上找不到它": "{key} is set to {raw}, but it is not found on PATH",
  "本地运行时": "local runtime",
  "下载和环境设置都还没完成。关掉后这次启动不会再自动弹出——": "Downloads and environment setup are not finished yet. Closing will not pop up automatically on this next startup —",
  "要接着弄，去「设置 → 关于 → 环境自检」重新打开。": "To continue, reopen it under Settings → About → Environment check.",
  "列表项": "List item",
  "显示 / 隐藏": "Show / hide",
  "需为数字，已保留原值 {value}": "Must be a number; original value {value} kept",
  "外部工具启动失败：{msg}": "External tool failed to start: {msg}",
  "码云": "Gitee",
  "码云 raw": "Gitee raw",
  "日记本还没定文件夹": "Diary folder not set yet",
  "写下的每一篇都会存进日记文件夹。定了之后才有地方落笔。": "Every entry you write goes into the diary folder. Set it first to have somewhere to write.",
  "信件文件夹可选，用到时才问。": "Mail folder is optional; it will be asked about when needed.",
  "日记文件夹": "Diary folder",
  "剪藏本还没定文件夹": "Clippings folder not set yet",
  "抓到的网页要存成笔记，正文得有个固定的落脚处。": "Captured web pages are saved as notes, so the body needs a fixed location.",
  "剪藏文件夹": "Clip folder",
  "图片文件夹": "Image folder",
  "影院还没定文件夹": "Movies folder not set yet",
  "影视条目一部一条，存在影视目录里。": "One entry per movie, stored in the movies folder.",
  "影视目录": "Movies folder",
  "海报文件夹": "Poster folder",
  "游戏库还没定文件夹": "Game library folder not set yet",
  "一款一条，存在游戏目录里。": "One entry per game, stored in the games folder.",
  "同步还要在设置里填好 SteamID64 与 Web API 密钥。": "Syncing also requires a SteamID64 and Web API key in settings.",
  "游戏目录": "Games folder",
  "知识盒还没定文件夹": "Knowledge box folder not set yet",
  "四类各放一处：长文献、卡片、主题，外加配图。": "Four categories go to separate places: long documents, cards, topics, plus images.",
  "文献文件夹": "Literature folder",
  "向量模型": "Embedding model",
  "MTEB 参考分": "MTEB reference score",
  "下载体积": "Download size",
  "显存": "VRAM",
  "体积": "Size",
  "引擎": "Engine",
  "语言": "Language",
  "模型体积": "Model size",
  "通用": "General",
  "面板外观、通知与存储路径等跨域偏好": "Panel appearance, notifications, storage path and other cross-domain preferences",
  "AI 模型、凭据与外部工具": "AI models, credentials and external tools",
  "日记目录与写日记口径": "Diary folder and writing rules",
  "备忘录工作台与提醒设置": "Memo workspace and reminder settings",
  "物品登记与查找": "Item registration and lookup",
  "微信聊天导入与 AI 人物画像": "WeChat chat import and AI profiles",
  "未读流与剪藏笔记": "Unread feed and clipped notes",
  "收藏条目": "Favorited items",
  "影视目录与海报": "Movies folder and posters",
  "Steam 游戏库同步与统计": "Steam game library sync and stats",
  "嵌入检索与对话": "Embedding retrieval and chat",
  "剪藏自动摘要": "Clipboard auto-summary",
  "专注计时与休息": "Focus timer and breaks",
  "附件整理": "Attachment organization",
  "密码、加密笔记与加密日记": "Passwords, encrypted notes and encrypted diary",
  "密码条目与生成器": "Password entries and generator",
  "桌面宠物陪伴": "Desktop pet companion",
  "文献录入、卡片与主题管理": "Document intake, cards and topic management",
  "第二大脑": "Second Brain",
  "自动摘要": "Auto summary",
  "附件搬移": "Move attachments",
  "小橘陪伴猫": "Companion cat",
  "基础": "Basics",
  "智能": "AI",
  "记录": "Records",
  "收集": "Clippings",
  "媒体与阅读": "Media & reading",
  "工具": "Tools",
  "安全": "Security",
  "其他": "Other",
  "高级用户": "Pro user",
  "新功能": "New",
  "体验优化": "Improved",
  "修复": "Fixed",
  "QQ 好友": "QQ friends",
  "B 站私信": "Bilibili DM",
  "B 站评论区": "Bilibili comments",
  "插件": "Plugins",
  "生成通道用哪个模型，按服务商分别存储，切服务商互不覆盖；留空就用该服务商的注册表默认模型（自定义没有默认，必须自己填）。「获取模型名」从当前服务商的模型列表接口拉取（Ollama 读本机 /api/tags，自定义与其他家走 /models），选中即回填；拉取期间切了服务商，这批结果作废、需要重取。这一行是自由文本，不校验模型是否存在：名字写错面板不会拦，请求会被服务端直接拒绝。": 'Which model the generation channel uses; stored per provider, switching providers does not overwrite each other. Leave blank to use the registry default for that provider (custom has no default and must be filled in). "Get model name" fetches the model list from the current provider (Ollama reads local /api/tags; custom and others use /models); picking one fills it in. If the provider switches during fetch, that batch is discarded and must be refetched. This is free text; the model is not validated. A typo will not be blocked here, but the request will be rejected by the server.',
  "请求里的 max_tokens，是封顶值，不是每次都消耗这么多。解析顺序：本行按服务商存的覆盖值 > 按当前模型名查内置档位表（各模型的官方最大档，8K 到 384K 不等）> 该服务商注册表默认值；留空或填 0 都按未填处理。输入框只做 0 到 200000 的格式钳制，与模型真实上限无关：填得比模型官方档位还大时插件不拦，由服务端以 400 拒绝整个请求。": "The max_tokens in the request is a cap, not the amount consumed every time. Resolution: this row’s per-provider override > built-in tier table looked up by the current model name (each model’s official max, from 8K to 384K) > the provider’s registry default. Blank or 0 is treated as unset. The input only clamps between 0 and 200000; this is unrelated to the model’s real cap. If you enter more than the model’s official tier, the plugin does not block it; the server rejects the whole request with 400.",
  "切换服务商不影响已填内容：密钥、模型名、最大输出 token、思考档位都是按服务商分别存储（per-provider 覆盖），切回哪家就是哪家上次的值。在册的每家都填好密钥即可用，「获取模型名」能直接拉该家的模型列表；插件没列出的服务商选「自定义」，自己填接口地址、协议与模型名。": 'Switching providers does not affect filled-in values: key, model name, max output tokens and thinking level are stored per provider (per-provider overrides); switching back restores that provider’s last values. Any listed provider works once its key is filled in; "Get model name" pulls that provider’s model list directly. For a provider not listed, choose "Custom" and enter the endpoint, protocol and model name yourself.',
  "仅「自定义」服务商使用：填到 /v1 这一层为止，例如 https://api.example.com/v1。地址不对时「测试」会红✕，请求也会被服务端拒绝。选 Anthropic 协议时填到 /v1 为止，插件会在后面接 /messages。": 'Only for the "Custom" provider: fill up to the /v1 level, e.g. https://api.example.com/v1. A wrong address makes "Test" show a red ✕ and the server rejects the request. When choosing the Anthropic protocol, fill up to /v1; the plugin appends /messages.',
  "只对「自定义」生效。OpenAI 兼容是绝大多数服务商的通用格式（请求打到 /chat/completions），选它基本不会错；Anthropic 是 Claude 官方的 Messages 报文（打到 /messages，system 单独成字段）。选错协议的典型表现是「测试」红✕：服务端要么 404 找不到端点，要么 400 说不认识某个字段。": 'Applies only to "Custom". OpenAI-compatible is the common format for most providers (requests go to /chat/completions); choosing it is usually safe; Anthropic is Claude’s official Messages format (goes to /messages; system is a separate field). A wrong protocol typically makes "Test" show a red ✕: the server either 404s the endpoint or 400s that it does not recognize a field.',
  "思考档位（reasoning effort），按服务商分别存储，切换服务商时选项表随之更换：DeepSeek 为关、低、高、最高；智谱 Plan 无关闭档（强制思考），只有低、高、最高；Ollama 为关、低、中、高。选「跟随」＝不注入任何思考参数，交由模型默认。自定义服务商没有固定的参数口径，这一行不显示（一律不注入）。": 'Thinking effort, stored per provider; the option list changes with the provider: DeepSeek = off/low/high/max; Zhipu Plan has no off tier (forced thinking): low/high/max; Ollama = off/low/medium/high. Choosing "Follow" means no thinking parameter is injected; the model default applies. Custom providers have no fixed parameter scheme, so this row is hidden (nothing injected).',
  "第二大脑向量化用的模型，留空回落 bge-m3。换模型会改变向量维度，已建索引全部失效：第二大脑下次打开时自动全量重建，重建期间周期性落盘，中途关掉下次自动续建。「获取模型」按 embedding 能力过滤，但只在 Ollama 返回 capabilities 字段时有效，旧版会把聊天模型一并列出。": 'Model for second-brain vectorization; leave blank to fall back to bge-m3. Changing the model changes vector dimensions, so existing indexes become invalid: the second brain fully rebuilds automatically on next open, saving periodically during rebuild; closing midway resumes next time. "Get model" filters by embedding capability, but only works when Ollama returns a capabilities field; older versions list chat models too.',
  "桌面端第二大脑连接的 Ollama 地址，留空回落 http://localhost:11434。移动端不读这一键：它读 secondBrainRemoteOllamaUrl，由桌面端启动时按本机 IP 自动维护。下面 Embedding 模型、重排模型两处「获取模型」就是去这个服务拉列表。": 'Ollama address the desktop second brain connects to; blank falls back to http://localhost:11434. Mobile does not read this key; it reads secondBrainRemoteOllamaUrl, maintained automatically from the local IP on desktop startup. The "Get model" buttons for Embedding model and Rerank model below pull lists from this service.',
  "Jev 是与生成通道并存的判定通道：输入状态与类型化问题，输出类型化答案与校准概率，不生成文本，知识盒的关联判定走它。可选 Typesafe 与博查两家，与上面生成内容用的 AI 服务商互不影响；切换后密钥与模型各自换成那一家。": "Jev is a judgment channel alongside the generation channel: given a status and a typed question, it outputs a typed answer and calibrated probability, without generating text; the knowledge box uses it for relevance judgment. Typesafe and Bocha are available; they are independent of the AI provider used for generation. Switching changes the key and model to that provider.",
  "判定通道用哪个模型，按 Jev 服务商分别存储；留空就用该家的缺省模型（Typesafe 是 jev-latest，博查是 bocha-jev-v1）。「获取模型」调当前服务商的模型列表，拉取期间切了服务商则弃用结果、需要重取。与「模型名称」一样是自由文本，不做格式校验，名字写错由服务端报错。": 'Which model the judgment channel uses, stored per Jev provider; blank uses that provider’s default (Typesafe: jev-latest; Bocha: bocha-jev-v1). "Get model" calls the current provider’s model list; if the provider switches during fetch, results are discarded and must be refetched. Like "Model name", this is free text with no format validation; a typo is reported by the server.',
  "检索分两段：先用向量召回一批候选，再用 rerank 模型对这批候选重新排序。只改顺序、不动向量索引，关掉照样搜得到，只是排序精度下降。它是下面「重排走 Jev」「重排模型」两行的总开关。": 'Search has two stages: vector recall first returns a batch of candidates, then a rerank model reorders them. It only changes order, not the vector index; disabling it still finds notes, just with lower ranking accuracy. It is the master switch for the "Rerank via Jev" and "Rerank model" rows below.',
  "重排有两个通道：本地 rerank 模型，或 Jev 判定通道（云端）。开启即改用 Jev，下面本地「重排模型」一行随之隐藏。Jev 未配密钥时运行期自动回落余弦相似度排序，不报错。": 'Reranking has two channels: a local rerank model, or the Jev judgment channel (cloud). Enabling switches to Jev and hides the local "Rerank model" row below. If no Jev key is configured, it falls back to cosine similarity ranking at runtime without error.',
  "本地 rerank 模型，留空回落内置的 Qwen3-Reranker-4B。本地重排只在嵌入模型是 Qwen3-Embedding-8B 时可用：换成别的嵌入模型后，即便总闸开着，重排通道判定为 off，这一行也不会出现。": "Local rerank model; blank falls back to the built-in Qwen3-Reranker-4B. Local reranking is only available with the Qwen3-Embedding-8B embedding model: after switching to another embedding model, the rerank channel is off even if the master switch is on, and this row does not appear.",
  "录入 B 站视频时解析可用清晰度的登录凭据；没有它只回落固定清晰度列表。值可从浏览器登录后的请求头复制。桌面端有「从 CLI 导入」，读本机 ~/.bilibili-cookies.json 填进来；移动端没有这个按钮（读不到本机文件），但可用行内「粘贴」从系统剪贴板填入。": 'Logged-in credential used to parse available qualities when importing Bilibili videos; without it only a fixed quality list is used. Copy the value from the request header after logging in via the browser. Desktop has "Import from CLI" to read local ~/.bilibili-cookies.json. Mobile has this button (it cannot read local files), but you can paste from the system clipboard with the inline "Paste" action.',
  "影院抓取的主要凭据：搜索、条目详情、演职员、从豆瓣导入我的标记（想看 / 在看 / 看过）都会带上它。带上登录态后过风控的成功率明显更高，批量导入几百部时差别尤其大。从浏览器登录豆瓣后复制请求头里的 Cookie 粘进来即可；不填也能跑，只是被拦的概率更高。拦截会由队列聚合通知与表单提示报出来，不会静默失败。手机端点行内「粘贴」可直接从剪贴板填入。": 'Main credential for cinema scraping: search, entry details, cast and importing my Douban marks (wishlist/watching/watched) all send it. Logged-in access raises the pass-rate against risk control, especially when bulk-importing hundreds of titles. Log in to Douban in the browser, copy the Cookie from the request header and paste it in. It works without it, but blocking is more likely. Blocks are reported via aggregated queue notices and form prompts, not silent failures. On mobile use the inline "Paste" to fill from the clipboard.',
  "影院条目的评分、导演、主演、类型、地区、片长、上映年份、海报，默认全部从豆瓣自己的移动端详情接口取，不需要这个密钥；这里留空完全不影响抓取与导入。只有想额外拿「热门短评」这一项时才需要填（它是 ApiZero 独有的字段）。该服务免费额度按天算，配了也只在这一项上受益，不会拿它当主通道。": 'Ratings, director, cast, genre, region, runtime, release year and posters for cinema entries are all taken from Douban’s own mobile detail endpoint by default; this key is not needed, and leaving it blank does not affect scraping or importing. Only fill this in to additionally get the "popular short reviews" field (an ApiZero-exclusive field). Its free quota is daily; configuring it only benefits this one field and it is never used as the main channel.',
  "知识盒把视频转成文字时用哪个引擎。SenseVoice-Small 是缺省档，走 funasr，中文识别更好；faster-whisper 是备选，选它之后才会多出「Whisper 档位」这一行。两者都通过外部 Python 执行，环境里缺对应的包时整批转写会失败，错误提示里会点名缺的是哪个。": 'Which engine the knowledge box uses to turn video into text. SenseVoice-Small is the default (funasr; better Chinese recognition); faster-whisper is the alternative, and the "Whisper tier" row appears only after choosing it. Both run via external Python; if the required package is missing, the whole transcription batch fails, and the error names the missing package.',
  "转写时模型从哪里读。下面按引擎各占一个子目录：modelscope/models/<模型名>（SenseVoice、VAD、标点）、huggingface/hub/<模型名>（whisper 各档位）。填了就给这一次转写进程把模型缓存指到这里；留空跟随该 Python 自己的默认缓存（用户目录下的 .cache），不注入任何环境变量。想「把工具和模型放在一起、换机离线也能跑」就填你放模型的那个目录，第一次转写前把 .cache 里的两份内容拷进去即可。": "Where models are read from during transcription. Each engine uses its own subdirectory below: modelscope/models/<model name> (SenseVoice, VAD, punctuation) and huggingface/hub/<model name> (whisper tiers). If set, model cache for this transcription process points here; blank follows that Python’s own default cache (.cache under the user directory) with no environment variables injected. To keep tools and models together and run offline on another machine, enter the directory where you store models; before the first transcription, copy the two contents from .cache into it.",
  "开启后，脸谱语音条、脸谱录音、知识盒影像的转写在入库前发送到本页 LLM 组所配服务商校对：只修同音错别字、串音与识别噪声，不改写内容、不猜存疑数字，口语原样保留。失败保留原文，重跑任务或再点并仓只补校对、不重转文字；知识盒影像的正文文本处理由本开关接管（替换原「AI 润色」，关闭时转写原文直出正文）。注意：开启即表示转写文本将上传至所选 AI 服务商（突破「文本不出本地」默认）；历史已并仓的转写不补校。": 'When enabled, transcriptions of face voice clips, face recordings and knowledge-box videos are proofread by the provider configured in the LLM group here before being stored: it only fixes homophone typos, garbled words and recognition noise; it does not rewrite content, guess uncertain numbers, or change spoken phrasing. On failure the original text is kept; rerunning the task or re-merging only adds proofreading, not re-transcription. Knowledge-box video body text is handled by this switch (replacing the old "AI polish"; when off, raw transcription becomes the body). Note: enabling means transcribed text is uploaded to the chosen AI provider (overriding the "text stays local" default); previously merged transcriptions are not proofretroactively.'
};

// src/i18n/en/core-lib.ts
var EN_CORE_LIB = {
  // ---- AI 思考档位（core/ai.ts） ----
  "跟随模型默认": "Follow model default",
  "关闭（省 token）": "Off (save tokens)",
  "低": "Low",
  "中": "Medium",
  "高": "High",
  "最高": "Max",
  // ---- AI 服务商：下拉名 ----
  "智谱 Plan": "Zhipu Plan",
  "Ollama（本地）": "Ollama (Local)",
  "智谱 GLM": "Zhipu GLM",
  "通义千问": "Qwen",
  "硅基流动": "SiliconFlow",
  "火山方舟": "Volcano Ark",
  "阶跃星辰": "StepFun",
  "LM Studio（本地）": "LM Studio (Local)",
  "自定义（OpenAI 兼容）": "Custom (OpenAI-compatible)",
  "Claude（Anthropic）": "Claude (Anthropic)",
  // ---- AI 服务商：密钥行标题 ----
  "DeepSeek 密钥": "DeepSeek API Key",
  "智谱 Plan 密钥": "Zhipu Plan API Key",
  "Ollama 密钥": "Ollama API Key",
  "智谱 GLM 密钥": "Zhipu GLM API Key",
  "通义千问密钥": "Qwen API Key",
  "Kimi 密钥": "Kimi API Key",
  "硅基流动密钥": "SiliconFlow API Key",
  "火山方舟密钥": "Volcano Ark API Key",
  "阶跃星辰密钥": "StepFun API Key",
  "OpenAI 密钥": "OpenAI API Key",
  "Claude 密钥": "Claude API Key",
  "Gemini 密钥": "Gemini API Key",
  "xAI 密钥": "xAI API Key",
  "Mistral 密钥": "Mistral API Key",
  "Groq 密钥": "Groq API Key",
  "OpenRouter 密钥": "OpenRouter API Key",
  "LM Studio 密钥": "LM Studio API Key",
  "自定义 API 密钥": "Custom API Key",
  // ---- AI 服务商：密钥行描述 ----
  "DeepSeek 官方的接口密钥": "API key for the official DeepSeek platform",
  "智谱 Coding 套餐的接口密钥": "API key for the Zhipu Coding plan",
  "本地服务无需密钥": "No API key required for local services",
  "智谱开放平台的接口密钥": "API key for the Zhipu open platform",
  "阿里云百炼的接口密钥": "API key for Alibaba Cloud Bailian",
  "月之暗面开放平台的接口密钥": "API key for the Moonshot open platform",
  "硅基流动的接口密钥": "API key for SiliconFlow",
  "火山引擎方舟的接口密钥": "API key for Volcano Engine Ark",
  "阶跃星辰开放平台的接口密钥": "API key for the StepFun open platform",
  "OpenAI 官方平台的接口密钥": "API key for the official OpenAI platform",
  "Anthropic 官方平台的接口密钥": "API key for the official Anthropic platform",
  "Google AI Studio 的接口密钥": "API key for Google AI Studio",
  "xAI 控制台的接口密钥": "API key for the xAI console",
  "Mistral 控制台的接口密钥": "API key for the Mistral console",
  "Groq 控制台的接口密钥": "API key for the Groq console",
  "OpenRouter 开放平台的密钥": "API key for OpenRouter",
  "在服务官网获取后填入这里": "Obtain one from the service website and paste it here",
  // ---- AI 错误与提示 ----
  "未配置自定义 AI 服务：请在 AI 配置的 LLM 组填写「自定义 API 地址」与「自定义 API 密钥」": 'No custom AI service configured: fill in "Custom API URL" and "Custom API Key" under the LLM group in AI settings',
  "未填自定义模型：请在 AI 配置的 LLM 组填写「模型名称」（自定义服务商没有默认模型）": 'Custom model not entered: enter the "Model name" under the LLM group in AI settings (custom providers have no default model)',
  "未配置 {label} API Key：插件设置 → AI 配置 → {keyLabel}": "The API Key for {label} is not configured: Plugin settings → AI settings → {keyLabel}",
  "AI 请求超时（{seconds} 秒无响应）": "AI request timed out (no response for {seconds}s)",
  "API {status}: 响应缺少 content": "API {status}: response missing content",
  "图片内容为空": "The image is empty",
  "图片过大（{size} MiB），上限 {max} MiB": "Image too large ({size} MiB); limit is {max} MiB",
  "AI 请求失败: {streamError}（fallback: {err}）": "AI request failed: {streamError} (fallback: {err})",
  "{label} 连通异常：请求成功但回复为空": "{label} connectivity error: request succeeded but the reply was empty",
  // ---- AI 模型列表（core/ai-models.ts） ----
  "{label} 无响应（超过 {seconds}s 未应答）": "{label} did not respond (no answer after {seconds}s)",
  "{label} 拒绝访问（{status}）：请检查 API Key 是否有效": "{label} access denied ({status}): check that the API Key is valid",
  "{label} 不支持模型列表接口（404）": "{label} does not support the model list endpoint (404)",
  "未配置 API 地址：插件设置 → AI 配置 → LLM → 自定义 API 地址": "The custom API URL is not configured: Plugin settings → AI settings → LLM → Custom API URL",
  "{dim} 维": "{dim} dims",
  "Ollama 未返回可用的向量化模型": "Ollama returned no usable embedding model",
  "Ollama 未返回可用的重排模型": "Ollama returned no usable rerank model",
  // ---- Jev（core/jev.ts） ----
  "博查": "Bocha",
  "未配置 {label} 密钥（插件设置 → AI → JEV）": "The API Key for {label} is not configured (Plugin settings → AI → JEV)",
  "{label} 模型列表请求失败（{status}）：{brief}": "{label} model list request failed ({status}): {brief}",
  "无响应正文": "no response body",
  "{label} 模型列表响应不是合法 JSON（HTTP {status}）": "{label} model list response is not valid JSON (HTTP {status})",
  "{label} 未返回可用模型": "{label} returned no usable model",
  "Jev 请求超时（{seconds} 秒无响应）": "Jev request timed out (no response for {seconds}s)",
  "Jev 响应不是合法 JSON（HTTP {status}）": "Jev response is not valid JSON (HTTP {status})",
  "Jev 响应缺少 answers 字段（HTTP {status}）{detail}": "Jev response missing the answers field (HTTP {status}){detail}",
  "未配置 Jev 端点": "The Jev endpoint is not configured",
  "未配置 Jev 密钥（插件设置 → AI → JEV）": "The Jev API Key is not configured (Plugin settings → AI → JEV)",
  "Jev API {status}: {brief}": "Jev API {status}: {brief}",
  "未知模型": "Unknown model",
  // ---- 通用 HTTP（core/http.ts） ----
  "请求超时（{label}，{ms}ms）": "Request timed out ({label}, {ms}ms)",
  "未命名请求": "unnamed request",
  // ---- 归物分类表（core/category-table.ts） ----
  "归物分类表尚未登记到下载清单（可能网络不通，或插件版本过旧）": "The belongings category table is not registered in the download manifest (the network may be offline, or the plugin version is too old)",
  "归物分类表": "Category table",
  "归物分类表数据拉取失败": "Failed to download the category table",
  "归物分类表数据解析失败：": "Failed to parse the category table data: ",
  "归物分类表数据校验失败（结构或 id/name 不唯一）": "Category table data validation failed (structure invalid, or duplicate id/name)",
  // ---- 豆瓣影视索引（core/douban-name-index.ts） ----
  "豆瓣影视索引尚未登记到下载清单（可能网络不通，或插件版本过旧）": "The Douban movie index is not registered in the download manifest (the network may be offline, or the plugin version is too old)",
  "豆瓣影视索引": "Douban movie index",
  "豆瓣影视索引数据拉取失败": "Failed to download the Douban movie index",
  "豆瓣影视索引数据解析失败：": "Failed to parse the Douban movie index data: ",
  "豆瓣影视索引数据校验失败（产物异常或本地文件损坏）；重装下载仍失败请反馈": "Douban movie index validation failed (abnormal output or corrupted local file); if reinstalling and downloading still fails, please report it",
  // ---- RSS 源库（core/rss-catalog.ts） ----
  "RSS 源库尚未登记到下载清单（可能网络不通，或插件版本过旧）": "The RSS catalog is not registered in the download manifest (the network may be offline, or the plugin version is too old)",
  "RSS 源库": "RSS catalog",
  "RSS 源库数据拉取失败": "Failed to download the RSS catalog",
  "RSS 源库数据解析失败：": "Failed to parse the RSS catalog data: ",
  "RSS 源库数据校验失败（产物异常或本地文件损坏）；重装下载仍失败请反馈": "RSS catalog validation failed (abnormal output or corrupted local file); if reinstalling and downloading still fails, please report it",
  // ---- 数据存储留档通知（core/storage.ts） ----
  "数据文件 {name} 解析失败，原内容已留档到 {backupPath}，数据不会丢，已重建默认文件继续使用": "Data file {name} failed to parse; the original content was backed up to {backupPath}. No data was lost, and a default file has been rebuilt to continue.",
  "数据文件 {name} 写入失败，原内容已留档到 {backupPath}，数据不会丢，请稍后重试": "Data file {name} failed to write; the original content was backed up to {backupPath}. No data was lost; please try again later.",
  // ---- tar 解包（core/tar.ts） ----
  "不是 ustar 格式的 tar（头部 magic 不符）": "Not a ustar tar (header magic mismatch)",
  "tar 头部 size 字段损坏": "The tar header size field is corrupted",
  "tar 条目越界（归档被截断）": "Tar entry out of bounds (archive truncated)",
  "tar 条目路径不安全：{path}": "Unsafe tar entry path: {path}",
  "(空)": "(empty)",
  "tar 条目过多（>{max}）": "Too many tar entries (>{max})",
  "tar 解包总大小超限（>{bytes} 字节）": "Total unpacked size exceeds the limit (>{bytes} bytes)",
  "tar 里没有文件": "No files in the tar archive",
  // ---- 工具运行时（core/tool-runtime.ts） ----
  "知识盒工具包": "Knowledge box toolkit",
  "脸谱工具包": "Face pack toolkit",
  "工具坞工具包": "Dock toolkit",
  "{label}已下载，但本机没有可用的 Node 运行时：到「设置 → 通用 → 关于 → 环境自检」一键补齐后重试": '{label} is downloaded, but no usable Node runtime is available on this device: go to "Settings → General → About → Environment check" to install it, then retry.',
  "插件目录": "Plugin directory",
  "(取不到 vault 路径)": "(vault path unavailable)",
  "未找到": "Not found",
  "插件内": "Bundled",
  "系统": "System",
  // ---- zip 解压（core/zip.ts） ----
  "不是有效的 zip（文件太小）": "Not a valid zip (file too small)",
  "不是有效的 zip（找不到目录尾）": "Not a valid zip (central directory end signature not found)",
  "不支持 zip64 格式的压缩包": "Zip64 archives are not supported",
  "zip 目录越界（文件可能未下载完整）": "Zip directory out of bounds (the file may be incomplete)",
  "zip 目录结构损坏": "The zip central directory structure is corrupted",
  "当前环境不支持解压（zip 需要桌面端）": "Extraction is not supported in this environment (zip requires the desktop app)",
  "zip 条目头损坏：{name}": "Zip entry header corrupted: {name}",
  "zip 条目越界：{name}": "Zip entry out of bounds: {name}",
  "不支持的压缩方式 {method}（{name}）": "Unsupported compression method {method} ({name})",
  "{name} 解压后大小不符（期望 {size}，实际 {actual}）": "{name} unpacked size mismatch (expected {size}, got {actual})",
  "{name} 校验失败（crc32 不符）": "{name} checksum failed (crc32 mismatch)",
  // ---- 工具函数（core/utils.ts） ----
  "无效日期": "Invalid date",
  "昨天 {time}": "Yesterday {time}",
  "昨天": "Yesterday",
  "前天 {time}": "Day before yesterday {time}",
  "前天": "Day before yesterday",
  "知乎日报": "Zhihu Daily",
  "知乎专栏": "Zhihu Column",
  "知乎": "Zhihu",
  "果壳": "Guokr",
  "小黑盒": "Heybox",
  "豆瓣": "Douban",
  "微信公众号": "WeChat Official Account",
  "无法打开链接，请复制到浏览器打开": "Cannot open the link; please copy it and open it in a browser",
  // ---- 相对时间（core/ui/str.ts） ----
  // ---- UI 组件 ----
  "移除": "Remove",
  "上一张": "Previous image",
  "下一张": "Next image",
  "无匹配项": "No matches",
  "清除搜索": "Clear search",
  "拖动调整两侧宽度": "Drag to adjust the width of both panes",
  // ---- 教程弹窗（core/ui/tutorial-modal.ts） ----
  "教程视频还没发": "Tutorial video isn't published yet",
  "去 B 站看{title}": "Watch on Bilibili: {title}",
  "教程视频还没发布": "Tutorial video not published yet",
  "B 站 · 视频教程": "Bilibili · Video tutorial",
  "B 站 · 即将上线": "Bilibili · Coming soon",
  "先自己转转": "Explore on my own",
  // ---- 通用全屏（core/ui/global-fullscreen.ts） ----
  "手机端本来就是满屏": "The mobile app is already full screen",
  "当前界面没有可放大的窗口": "There is no panel to maximize in the current view",
  "这个界面不参与全屏": "This view does not support full screen",
  // ---- 解锁屏（core/ui/lock-screen.ts） ----
  "我已了解：主密码无法找回，遗忘将导致密文永久无法恢复": "I understand: the master password cannot be recovered; forgetting it will permanently lock the encrypted data.",
  "主密码": "Master password",
  "再次输入": "Re-enter",
  "处理中…": "Processing…",
  // ---- 首设屏（core/ui/setup-screen.ts） ----
  "只设这一次。<b>保险库</b>、<b>加密日记</b>、<b>密码本</b>、<b>脸谱</b>共用这一把密码。": "Set it once. <b>Vault</b>, <b>encrypted diary</b>, <b>password vault</b> and <b>face pack</b> share this one password.",
  "密码<b>不会保存</b>，也无法找回。忘记它，加密的笔记、日记、口令与脸谱将永久打不开。": "The password <b>is not saved</b> and cannot be recovered. If you forget it, encrypted notes, diaries, passwords and faces will never open again.",
  "设置主密码": "Set master password",
  "输入要设置的主密码": "Enter the master password to set",
  "再输一遍": "Re-enter",
  "重复输入，确认没有打错": "Re-enter to confirm it matches",
  "我已牢记这个密码": "I have memorized this password",
  "设置并解锁": "Set and unlock",
  "暂不设置": "Skip for now",
  "一致": "Match",
  "不一致": "Mismatch",
  "请输入主密码": "Please enter the master password",
  "两次输入不一致": "The two entries do not match",
  "请先勾选确认": "Please tick the confirmation first",
  "设置失败": "Failed to set up",
  // ---- 阅读 companion（core/companions/reader-source.ts） ----
  "bz 阅读数据文件损坏，书库 EPUB 条目暂时无法显示": "The bz Reader data file is corrupted; EPUB entries in the library cannot be shown for now."
};

// src/i18n/en/diary.ts
var EN_DIARY = {
  // ===== tutorial.ts =====
  "去 B 站看日记本视频教程": "Open the diary video tutorial on Bilibili",
  "日记本视频教程还没发布": "The diary video tutorial hasn't been published yet",
  "三分钟上手": "Get started in 3 minutes",
  "先翻翻": "Browse first",
  // ===== settings.ts =====
  "外观": "Appearance",
  "面板布局": "Panel layout",
  "媒体墙": "Media wall",
  "面板主题": "Panel theme",
  "画廊白": "Gallery white",
  "目录": "Folders",
  "留空则跟随 Obsidian 日记的新笔记存放位置": "Leave blank to follow the Obsidian daily notes folder",
  "显示": "Display",
  "默认日期取自文件": "Default date from file",
  "默认日期取自当前打开的日记文件": "Take the default date from the currently open diary note",
  "收录影院": "Include cinema",
  "把影院的观影票根排进这本册子": "Arrange cinema ticket stubs in this book",
  "收录书库": "Include bookshelf",
  "把书库的藏书票排进这本册子": "Arrange bookshelf bookplates in this book",
  "每卷装多少则": "Entries per volume",
  "一册只摊开一卷，凑够这么多则就另装一卷": "Each volume holds one section; a new volume starts once this many entries collect",
  "存储": "Storage",
  "分类": "Category",
  // ===== settings-format.ts =====
  "一篇一个文件": "One entry per file",
  "一天一个文件": "One file per day",
  "之后新写的，每条一个文件": "New entries from now on go into their own file",
  "之后新写的，当天都收进这一份": "New entries from now on are collected into that day's file",
  "日记的存法": "How diaries are stored",
  "日记格式": "Diary format",
  "每条独立成篇，属性里带日期与分类": "Each entry is its own note, with date and category in metadata",
  "Obsidian 日记原生格式，当天的日记分段": "Native Obsidian daily notes format; that day's entries are sections",
  "切换并转换": "Switch and convert",
  "只切换格式": "Switch format only",
  "转换的话，原文件进回收站，可恢复": "Converting sends the original files to the trash, where they can be restored",
  "切换到「{label}」？": 'Switch to "{label}"?',
  "已切换；之后的日记按新格式写，已有日记没动": "Switched; new diaries use the new format, existing ones are untouched",
  "已有日记都已是目标格式": "All existing diaries already use the target format",
  "还没有已存的日记文件": "No diary files saved yet",
  "正在转换…": "Converting…",
  "正在转换：{file}": "Converting: {file}",
  "已转换 {n} 个文件": "Converted {n} file(s)",
  "已有 {count} 个文件保持原样": "{count} file(s) left unchanged",
  "其中 {native} 篇是 Obsidian 原生日记（一整篇，没有分段时间）：转换后每篇算一条，时间按文件创建时间补；文件创建时间不在这天的，记 00:00": "{native} entr(ies) are native Obsidian daily notes (one whole note, no section times): after conversion each becomes one entry, with time filled from the file creation time; files whose creation time is not that day are stamped 00:00",
  "其中 {native} 篇是 Obsidian 原生日记，转换后每篇算一条，时间按文件创建时间补": "{native} entr(ies) are native Obsidian daily notes; after conversion each becomes one entry, with time filled from the file creation time",
  "其中 {n} 篇按文件创建时间补了时分": "{n} entry(ies) filled in the time from file creation time",
  "保险库里的加密日记不受影响": "Encrypted diaries in the vault are unaffected",
  "有 {n} 个文件没法转换，格式没有切换：{reason}": "{n} file(s) could not be converted; the format was not switched: {reason}",
  "转换中断：已转 {done} 个，还有 {n} 个没转，格式没有切换：{reason}": "Conversion interrupted: {done} converted, {n} left; the format was not switched: {reason}",
  "转换失败：{msg}": "Conversion failed: {msg}",
  "{n} 天的原文件没进回收站，可手动清理": "Original files from {n} day(s) were not sent to the trash; clean up manually",
  // ===== settings-types.ts =====
  "添加分类": "Add category",
  "分类名": "Category name",
  "新分类": "New category",
  "未命名": "Untitled",
  "删除分类": "Delete category",
  "删除「{tag}」？": 'Delete "{tag}"?',
  "删除": "Delete",
  "已删除「{tag}」": 'Deleted "{tag}"',
  "换图标": "Change icon",
  "自定义 emoji": "Custom emoji",
  "或粘贴一个 emoji": "Or paste an emoji",
  "上移": "Move up",
  "下移": "Move down",
  "至少留一个分类": "Keep at least one category",
  "还没有分类": "No categories yet",
  "还没有日记用": "No diary entries use it",
  "还有 {n} 篇日记在用「{tag}」这个分类。删除后，这些日记里的 type 不会变，但筛选栏、写日记弹窗里不再出现它。已有日记一个字都不会改。": '{n} entr(ies) use the "{tag}" category. After deletion, the type in those diaries stays unchanged, but it will no longer appear in the filter bar or the new-entry dialog. Existing diaries are not edited at all.',
  "还没有日记在用「{tag}」，删掉不影响任何笔记。": `No diaries use "{tag}"; deleting it won't affect any note.`,
  "统计中…": "Computing…",
  "调整顺序（拖动或上/下方向键）": "Reorder (drag or use Up/Down arrow keys)",
  "{n} 篇在用": "{n} in use",
  // ===== datetime-picker.ts =====
  "选择日期时间": "Pick date and time",
  "日期": "Date",
  "年": "Year",
  "月": "Month",
  "日": "Day",
  "时": "Hour",
  "分": "Minute",
  "此刻": "Now",
  "手输": "Type manually",
  "21:30 或「1 分钟前」": "21:30 or '1 minute ago'",
  "YYYY-MM-DD HH:mm 或 1 分钟前": "YYYY-MM-DD HH:mm or 1 minute ago",
  "日期时间：回车或空格打开滚轮选择，滚轮内可切手输": "Date/time: press Enter or Space to open the wheel picker; switch to manual typing inside it",
  "日期时间格式无效，已恢复": "Invalid date/time format; restored",
  "确定": "OK",
  // ===== dialogs.ts =====
  "保存中…": "Saving…",
  "添加": "Add",
  "类型": "Type",
  "日记": "Diary",
  "日期时间格式不正确": "Invalid date and time format",
  "请至少选择一个类型": "Please select at least one type",
  // ===== entry-actions.ts =====
  "删除日记": "Delete diary",
  "删除日记失败：{msg}": "Failed to delete diary: {msg}",
  "找不到日记文件": "Diary file not found",
  "找不到原文": "Original note not found",
  "找不到原文，无法复制双链": "Original note not found; cannot copy the link",
  "已删除日记「{date} {time}」": 'Deleted diary "{date} {time}"',
  "已复制双链引用：{link}": "Link reference copied: {link}",
  "未能在日记数据中定位该条目，没有删除": "Could not locate the entry in diary data; nothing was deleted",
  "确定删除这篇加密日记吗？\n\n此操作不可撤销，密文将从保险库永久销毁。": "Are you sure you want to delete this encrypted diary?\n\nThis cannot be undone; the ciphertext will be permanently destroyed from the vault.",
  "确定要删除这篇日记吗？\n\n日记将移入 Obsidian 回收站（.trash），可在回收站恢复。": "Are you sure you want to delete this diary?\n\nIt will be moved to the Obsidian trash (.trash), where it can be restored.",
  "确认删除": "Confirm deletion",
  // ===== encrypt.ts =====
  "未解锁": "Locked",
  "未解锁，无法加密日记": "Vault is locked; cannot encrypt the diary",
  "{date} · {time} 日记": "{date} · {time} diary",
  "有 {n} 个附件过大（超过 64MB）未加密（原文件仍留在盘上）。": "{n} attachment(s) are too large (over 64MB) and were not encrypted (original files remain on disk).",
  "加密取消：条目引用的 {n} 个附件都超过 64MB，未加密（原文件仍留在盘上）。请先移出大媒体再加密。": "Encryption canceled: the {n} attachment(s) referenced by this entry are all over 64MB and were not encrypted (originals remain on disk). Remove the large media before encrypting.",
  // ===== convert.ts =====
  "不是日记日期文件": "Not a diary date file",
  "文件不存在": "File does not exist",
  "原文件没有分段时间头，整篇转一条，时间 {time}": "The original had no section time header; the whole note became one entry, time {time}",
  "当天已存在 {name}，整日跳过（避免合并冲突）": "{name} already exists for that day; the whole day was skipped to avoid a merge conflict",
  "当天有条目文件解析失败，整日未转换": "An entry file for that day failed to parse; the whole day was not converted",
  "读取失败，整日未转换：{msg}": "Read failed; the whole day was not converted: {msg}",
  "有 {n} 行游离正文/坏时间头行，整份未转换": "{n} loose line(s) or broken time headers; the whole file was not converted",
  "有 {n} 个原条目文件未移入回收站（可手动删除；重跑也会补移）": "{n} original entry file(s) were not moved to the trash (delete manually; a rerun will move them too)",
  // ===== store.ts =====
  "「{name}」不是日记日期文件，本次修改没有执行。": '"{name}" is not a diary date file; this change was not applied.',
  "「{name}」属性时间与文件名不一致（需人工裁决），本次改字没有执行。请先修正该文件的文件名或属性时间后再试。": '"{name}" metadata time does not match the file name (needs manual resolution); the edit was not applied. Fix the file name or metadata time and try again.',
  "「{name}」属性时间与文件名不一致（需人工裁决），本次改标签没有执行。请先修正该文件的文件名或属性时间后再试。": '"{name}" metadata time does not match the file name (needs manual resolution); the tag change was not applied. Fix the file name or metadata time and try again.',
  "「{name}」无法解析为日记条目（文件名非条目形状或日期非法），本次修改没有执行。请检查该文件的文件名与正文里的日期。": '"{name}" could not be parsed as a diary entry (bad file name shape or invalid date); this change was not applied. Check the file name and the date in the body.',
  "「{name}」日记读取失败，本次修改没有执行（直接写会覆盖整篇日记）。请稍后重试。": 'Failed to read "{name}"; this change was not applied (writing directly would overwrite the whole diary). Please try again later.',
  "「{name}」日记读取失败，本次落笔没有执行。请稍后重试。": 'Failed to read "{name}"; this entry was not saved. Please try again later.',
  "「{name}」是 Obsidian 原生日记（一整篇，没有分段时间），bz 不会改写它。要在这里写，先把日记格式切成「一篇一个文件」。": `"{name}" is a native Obsidian daily note (one whole note, no section times); bz won't rewrite it. To write here, switch the diary format to "One entry per file".`,
  // ===== repair.ts (constant keys) =====
  "旧格式日期文件（未迁移）": "Legacy-format date file (not migrated)",
  "无法解析为条目": "Cannot parse as an entry",
  "属性时间与题目不一致": "Metadata time does not match the title",
  // ===== render.ts =====
  "收起日记本（Esc）": "Close diary (Esc)",
  "收起日记本": "Close diary",
  "抽出册页索引": "Pull out the index",
  "全部解密": "Decrypt all",
  "取下": "Remove",
  "写": "Write",
  "找": "Search",
  "跳": "Jump",
  "类": "Category",
  "贴纸册": "Sticker album",
  "换张贴纸": "Change sticker",
  "写一篇": "Write an entry",
  "找一找": "Search",
  "跳日子": "Jump to a day",
  "按类翻": "Browse by category",
  "解密": "Decrypt",
  "加密": "Encrypt",
  "撕掉": "Tear out",
  "揉掉": "Discard",
  "落笔": "Save entry",
  "誊录位置": "Copy location",
  "誊录正文": "Copy text",
  "这一下要动保险箱，先报主密码": "This touches the vault; enter your master password first",
  "解锁保险库": "Unlock vault",
  "盖上去": "Apply",
  "算了": "Cancel",
  "合上": "Close",
  "打开笔记": "Open note",
  "拆封": "Unseal",
  "收回去": "Put back",
  "改字": "Edit",
  "改日子 · 时辰": "Change date · time",
  "就这天": "This day",
  "笔递给你了，写吧……": "Pen's yours — go ahead and write…",
  "读毕": "Finished",
  "{n} 页": "{n} page(s)",
  " · 观影票根": " · Ticket stub",
  " · {d} 起": " · from {d}",
  " 则": " entries",
  "… 影评全文": "… full review",
  "导演": "Director",
  "片长": "Runtime",
  "上映": "Release",
  "册子的数据没读出来。<br>可以把日记本关掉再开一次试试。": "The book's data failed to load.<br>Try closing and reopening the diary.",
  // ===== ui.ts =====
  "{date} 观影 · {tags}": "{date} Watching · {tags}",
  "{desc}要填{missing}{reco}。": "{desc} You need to fill in {missing}{reco}.",
  "{done} / {total} 篇": "{done} / {total} entries",
  "{m} 月": "Month {m}",
  "{n} 则": "{n} entries",
  "{year} 年": "Year {year}",
  "{year} 年 {month} 月": "{year} · Month {month}",
  "— 新的一页 —": "— A fresh page —",
  "— 旧字重写 —": "— Rewrite the old text —",
  "《{title}》书评": "Book review of 《{title}》",
  "《{title}》影评": "Movie review of 《{title}》",
  "《{title}》观影于 {date}\n{review}": "Watched 《{title}》 on {date}\n{review}",
  "「{kw}」订成一册：{n} 则 · 命中处都划了荧光笔": '"{kw}" bound into one book: {n} entries · hits highlighted',
  "「{tag}」这一册还是空的。": 'The "{tag}" book is still empty.',
  "一个字都没写呢": "Nothing written yet",
  "主密码不对，再来一次": "Wrong master password; try again",
  "从本机选照片 / 录音 / 视频，放进 vault 里引用": "Pick a photo, recording, or video from your device to reference in the vault",
  "以册子为准": "Use the book's version",
  "作罢": "Discard edit",
  "作罢就白改了，原文还在册上。": "Discarding wastes the edits; the original still stays in the book.",
  "保险箱暂不可用：{msg}": "Vault unavailable: {msg}",
  "先不改": "Leave it",
  "先填主密码": "Enter the master password first",
  "先把这张纸写完，或揉掉": "Finish this page or discard it",
  "先把这篇改完，或作罢": "Finish this edit or discard it",
  "先收着": "Keep for now",
  "先收着的话，下次翻开日记本还在这张纸上。": "If you keep it, the next time you open the diary it will still be on this page.",
  "先改好，或把这张纸作罢": "Finish the edit or discard this page",
  "先落笔，或把这张纸揉掉": "Save the entry or discard this page",
  "全部解密完成：{done} 篇": "Decryption complete: {done} entries",
  "全部解密（{n} 篇）": "Decrypt all ({n} entries)",
  "共 {n} 则": "Total {n} entries",
  "共 {vols} 卷 · 现在第 {cur} 卷": "{vols} volumes · currently volume {cur}",
  "册 页 索 引": "I N D E X",
  "册子的数据没读出来。\n可以把日记本关掉再开一次试试。": "The book's data failed to load.\nTry closing and reopening the diary.",
  "册页还空着": "The index is empty",
  "再往前的日子还在读，稍等": "Older entries are still loading; wait a moment",
  "写一个词嘛": "Type a word first",
  "写成 {date} {time}": "Saved as {date} {time}",
  "写日记打开失败：{msg}": "Failed to open the diary: {msg}",
  "写第一篇 →": "Write the first entry →",
  "分类册装订好了：{tag}": "Category book bound: {tag}",
  "删除暂不可用": "Deletion is unavailable",
  "加密册打开了：{n} 篇": "Encrypted book opened: {n} entries",
  "加密册还是空的。": "The encrypted book is still empty.",
  "加密册里还没有日记": "There are no encrypted diaries yet",
  "加密册里还没有日记：先右键「加密」一篇": 'No encrypted diaries yet: right-click an entry and choose "Encrypt"',
  "加密失败": "Encryption failed",
  "加密失败：原文块摘除未生效": "Encryption failed: the original block could not be removed",
  "加密这篇日记": "Encrypt this diary",
  "加载日记失败：{msg}": "Failed to load diary: {msg}",
  "卷 {a}–{b}": "Volume {a}–{b}",
  "卷 {v}": "Volume {v}",
  "原来那篇找不到了，这张纸改成新写一篇": "The original entry was not found; this page became a new entry",
  "原生日记只改字，不换贴纸": "Native notes can only be edited; stickers cannot be changed",
  "取下书签就回整本了，或者换一张分类贴纸。": "Remove the bookmark to return to the whole book, or pick another category sticker.",
  "取下书签，回整本 →": "Remove bookmark, back to whole book →",
  "在日记上右键点「加密」，它就会锁进这里；这里看到的已经是解开的样子。": 'Right-click a diary and choose "Encrypt"; it will be locked here. What you see here is already the unlocked view.',
  "复制双链失败": "Failed to copy the link",
  "好": "OK",
  "字改好了，贴纸没换成": "Text updated, but the sticker could not be changed",
  "密码已设置，数据已加密": "Password set; data encrypted",
  "将把「{date} {time}」从保险库解密，按当前的日记格式与目录写回日记本；保险库里不再保留这份密文。": 'Decrypt "{date} {time}" from the vault and write it back to the diary using the current format and folder; the ciphertext will no longer be kept in the vault.',
  "将把「{date} {time}」这条日记锁进保险库，原位置不再保留明文。想拿回来时，到「加密」分类里解密。": 'Lock the "{date} {time}" diary into the vault; the plaintext will be removed from its original spot. To get it back, decrypt it in the "Encrypt" category.',
  "将把这一册的 {n} 篇加密日记全部解密，按当前的日记格式与目录写回日记本；保险库里不再保留这些密文。": "Decrypt all {n} encrypted diaries in this book, writing them back using the current format and folder; the ciphertexts will no longer be kept in the vault.",
  "已复制加密日记正文": "Encrypted diary body copied",
  "已复制双链引用": "Link reference copied",
  "已解密，写在 {date} {time}": "Decrypted; written at {date} {time}",
  "已解密，回到 {date} {time}——取下书签就能看到": "Decrypted; back to {date} {time} — remove the bookmark to see it",
  "影视、信、书条目请在对应面板中管理": "Manage movie, letter, and book entries in their own panels",
  "打开笔记失败：{msg}": "Failed to open note: {msg}",
  "找不到「{name}」": 'Cannot find "{name}"',
  "找不到原文条目，无法加密": "Original entry not found; cannot encrypt",
  "找不到原文，改不了": "Original note not found; cannot edit",
  "换贴纸失败：{msg}": "Failed to change sticker: {msg}",
  "接着写": "Keep writing",
  "接着改": "Keep editing",
  "揉掉就没了。": "Discarding means it's gone.",
  "撕掉（销毁密文）": "Tear out (destroy ciphertext)",
  "改好": "Finish edit",
  "改好了": "Edit saved",
  "改成一个字都不剩，就先作罢吧": "You've deleted everything; discard the edit instead",
  "放 大 镜": "M A G N I F I E R",
  "放不出": "Cannot play",
  "放进册子 {n} 件": "{n} item(s) added to the book",
  "整本册子回来了": "The whole book is back",
  "整本册子都翻了，没有「{kw}」这个词。": 'The whole book was searched; no "{kw}" found.',
  "无法解密（缺少保险箱记录）": "Cannot decrypt (no vault record)",
  "时辰": "Time",
  "未能在日记数据中定位该条目，贴纸没有换": "Could not locate the entry in diary data; sticker was not changed",
  "未能在日记数据中定位该条目，这次没改": "Could not locate the entry in diary data; this edit was not applied",
  "正在改，等一下": "Editing in progress; wait a moment",
  "正在翻找…": "Looking through…",
  "正在落笔，等一下": "Saving in progress; wait a moment",
  "正在装订…": "Binding…",
  "第 {n} 卷{tail}": "Volume {n}{tail}",
  "翻到最新": "Jump to latest",
  "翻开的是最新那篇": "Opened to the latest entry",
  "自 {from} 至 {to} · 凡 {n} 则 · {months} 个月": "From {from} to {to} · {n} entries · {months} months",
  "至少留一张贴纸": "Keep at least one sticker",
  "要找哪个词？命中的日记替你订成一册，翻着看就够。": "Which word to look for? Matching diaries are bound into one book for easy reading.",
  "解密了 {done} 篇，{failed} 篇没解开": "Decrypted {done} entries, {failed} could not be decrypted",
  "解密失败：主密码可能不正确，密文未受影响": "Decryption failed: the master password may be wrong; the ciphertext is untouched",
  "解密失败：主密码可能不正确，或目标那天是 Obsidian 原生日记（需先把日记格式切成「一篇一个文件」）；密文未受影响": 'Decryption failed: the master password may be wrong, or the target day is a native Obsidian daily note (switch the format to "One entry per file" first); the ciphertext is untouched.',
  "解密这篇日记": "Decrypt this diary",
  "誊不成……": "Couldn't copy…",
  "誊好了，在剪贴板里": "Copied to clipboard",
  "订成册": "Bind into book",
  "记下了，盖个章": "Saved, stamped",
  "设置失败：无法写入清单，请检查磁盘空间后重试": "Setup failed: cannot write the manifest. Check disk space and retry",
  "设置日记文件夹": "Set diary folder",
  "超过 {mb}MB，没放进册子：{names}": "Over {mb}MB, not added to the book: {names}",
  "这些写盘没成：{names}": "These failed to write: {names}",
  "这一册没读出来": "This book failed to load",
  "这张没能解密": "This page could not be decrypted",
  "这张纸还没落笔": "This page has no entry yet",
  "这是最新的一卷了": "This is the latest volume",
  "这是最旧的一卷了": "This is the oldest volume",
  "这本册子还是空的。": "This book is still empty.",
  "这本册子里，那天没落笔": "No entry was written on that day in this book",
  "这段录音放不出来": "This recording cannot be played",
  "这篇在别处刚改过": "This entry was just edited elsewhere",
  "这篇还没改好": "This entry isn't finished",
  "这行时辰没认出来": "This time could not be recognized",
  "磁盘上的字和册子里看到的不一样了。要以册子里的这份为准，盖掉那边的改动吗？": "The text on disk differs from what's in the book. Use this book's version and overwrite the other changes?",
  "（推荐 {reco}）": "(recommended: {reco})",
  "＋ 贴一件": "＋ Add media",
  "相片未冲出": "Photo failed to develop",
  "看视频教程 →": "Watch video tutorial →",
  // ===== processor.ts =====
  "标题": "Title",
  "摘要": "Summary",
  "标签": "Tags",
  "查看": "View",
  "已完成": "Completed",
  "AI 服务未配置或不可用，请到设置页配置": "AI service is not configured or unavailable; configure it in the settings",
  "AI 未生成{miss}": "AI did not generate {miss}",
  "{msg}，可重试": "{msg}; you can retry",
  "已写入{got}，{miss}未能生成": "Wrote {got}; {miss} could not be generated",
  "正在为《{name}》生成摘要…": "Generating summary for 《{name}》…",
  "已重命名为《{title}》": "Renamed to 《{title}》",
  "自动改名失败，标题已写入笔记，请手动重命名": "Auto-rename failed; the title was written to the note, please rename it manually",
  "正文过短（不足 100 字），未生成摘要": "Body too short (under 100 characters); no summary generated",
  "摘要写入失败，请重试": "Failed to save summary; please retry",
  "摘要生成失败，请重试": "Summary generation failed; please retry",
  // ===== index.ts =====
  "AI 连续失败 {limit} 篇，批量摘要已暂停，剩余 {remaining} 篇待处理": "AI failed {limit} times in a row; batch summary paused, {remaining} entry(ies) left",
  "继续": "Continue",
  "已生成 {ok} 篇摘要，{fail} 篇失败": "Generated {ok} summaries, {fail} failed",
  "批量摘要生成失败（{fail} 篇）": "Batch summary generation failed ({fail} entries)",
  "已生成 {ok} 篇摘要": "Generated {ok} summaries",
  "正在生成摘要 {done}/{total}…": "Generating summary {done}/{total}…",
  "已加入摘要队列，当前篇完成后优先处理": "Added to the summary queue; processed after the current entry",
  "该篇正在处理中，请稍后再试": "This entry is being processed; please try again later",
  "当前打开的不是剪藏笔记，无法重新生成摘要": "The open note is not a clipping; summary cannot be regenerated",
  // ===== additional keys =====
  "一条日记一个文件": "One entry per file",
  "日记分类": "Diary categories",
  "目录还在读更旧的日子 · 读齐即全": "Older entries are still being read; the book completes once loaded",
  "读毕 {date}": "Finished {date}",
  "点几张，盖到 {date} 这一页上": "Pick a few to stick on the {date} page",
  "点一张，就按它重装订一本分类册": "Pick one to rebind a category book by it",
  "盖着…": "Applying…",
  "贴纸换好了": "Sticker updated",
  "没 找 到": "N O T   F O U N D",
  "比如：雨、猫、游戏……": "e.g. rain, cat, game…",
  "没改成：{msg}": "Edit failed: {msg}",
  "落笔没成：{msg}": "Save failed: {msg}",
  "又翻开了": "Opened again"
};

// src/i18n/en/memo-pomodoro.ts
var EN_MEMO_POMODORO = {
  // ---------- 备忘录 · 到期 / 提示 ----------
  "{date} {time} 到期": "Due {date} {time}",
  "{n}天前已过期": "Expired {n} day(s) ago",
  "今天 {time} 到期": "Due today {time}",
  "今天 {time} 已过期": "Expired today {time}",
  "明天 {time} 到期": "Due tomorrow {time}",
  // ---------- 备忘录 · 计数 / 面板 ----------
  '· <span class="bz-memo-cnt-num">{total}</span> 项 · <span class="bz-memo-cnt-num">{undone}</span> 未完成': '· <span class="bz-memo-cnt-num">{total}</span> items · <span class="bz-memo-cnt-num">{undone}</span> pending',
  "场景": "Scene",
  "今日": "Today",
  "重要": "Important",
  "添加场景": "Add scene",
  "新建备忘录": "New memo",
  "搜索内容 / 场景…": "Search content / scene…",
  "输入内容，Enter 保存…": "Type a note, press Enter to save…",
  "输入内容，点「添加」补全细节…": "Type a note, tap “Add” to add details…",
  "输入备忘录内容...": "Type memo content...",
  "恢复未完成": "Mark as pending",
  "标记完成": "Mark done",
  "更早 {n} 条": "Earlier {n}",
  "链接": "Link",
  "内容": "Content",
  "标题（可选）": "Title (optional)",
  "脚本名": "Script name",
  "课程名": "Course name",
  "场景名称（如：健身）": "Scene name (e.g. Fitness)",
  // ---------- 备忘录 · 场景 / 排序 / 优先级 ----------
  "剪藏": "Clip",
  "工作": "Work",
  "学习": "Study",
  "生活": "Life",
  "代码": "Code",
  "公开课": "Course",
  "紧急优先": "Priority first",
  "仅按到期": "Due date only",
  "按创建": "By creation",
  "仅按到期时间": "Due date only",
  "按创建时间": "By creation time",
  "次要": "Minor",
  "优先级": "Priority",
  "切换优先级": "Toggle priority",
  "转为重要": "Mark important",
  "转为次要": "Mark minor",
  "已转为重要": "Marked important",
  "已转为次要": "Marked minor",
  "到期优先": "Due date first",
  "排序方式": "Sort order",
  "延后 1 天": "Postpone 1 day",
  "延后 3 天": "Postpone 3 days",
  "已延后 {days} 天": "Postponed by {days} day(s)",
  "延后备忘录": "Postpone memo",
  // ---------- 备忘录 · 菜单项 / 动作 ----------
  "保存": "Save",
  "保存备忘录": "Save memo",
  "保存后 {count} 条备忘录将同步改为新场景名": "After saving, {count} memo(s) will be moved to the new scene name",
  "删除备忘录": "Delete memo",
  "删除场景": "Delete scene",
  "已删除备忘录「{title}」": "Deleted memo “{title}”",
  "已删除场景「{scene}」": "Deleted scene “{scene}”",
  "撤销删除": "Undo delete",
  "重命名": "Rename",
  "重命名场景": "Rename scene",
  "已重命名为「{name}」": "Renamed to “{name}”",
  "打开关联内容": "Open linked content",
  "定位到笔记": "Locate note",
  "跳转关联笔记": "Jump to linked note",
  "复制内容": "Copy content",
  "内容已复制": "Content copied",
  "关联笔记不存在": "Linked note not found",
  "打开设置面板编辑场景列表": "Open settings to edit the scene list",
  "在设置中编辑": "Edit in settings",
  "不选则按名字自动配": "Leave unset to auto-assign by name",
  "可不选": "Optional",
  "按名字自动配": "Auto-assign by name",
  "补全": "Complete",
  "绑定当前打开的笔记位置": "Bind to the currently open note location",
  "图标": "Icon",
  "图标 {name}": "Icon {name}",
  "颜色": "Color",
  "颜色 {hex}": "Color {hex}",
  "设置场景外观": "Set scene appearance",
  "设置场景颜色与图标": "Set scene color and icon",
  "设置外观": "Set appearance",
  "设置外观 · {scene}": "Appearance · {scene}",
  "场景与外观写入备忘录设置（与设置面板同键）": "Scene and appearance are saved in memo settings (same keys as the settings panel)",
  "场景将写入备忘录设置（与设置面板同键）": "Scene will be saved in memo settings (same keys as the settings panel)",
  "场景名不能包含逗号": "Scene name cannot contain a comma",
  "场景已存在": "Scene already exists",
  "至少保留一个场景": "At least one scene must remain",
  "默认场景不支持删除": "The default scene cannot be deleted",
  "默认场景不支持重命名": "The default scene cannot be renamed",
  "请输入场景名称": "Please enter a scene name",
  "请输入内容": "Please enter content",
  "已添加到「{scene}」": "Added to “{scene}”",
  "已添加场景「{name}」": "Added scene “{name}”",
  "已更新「{scene}」的外观": "Updated appearance of “{scene}”",
  // ---------- 备忘录 · 空态 / 空列表 ----------
  "今天到期或已完成的备忘录会显示在这里": "Memos due today or already completed show up here",
  "今日没有备忘录": "No memos today",
  "没有匹配的备忘录": "No matching memos",
  "在条目菜单选「转为重要」，它就会出现在这里": "Choose “Mark important” from an item’s menu and it will appear here",
  "还没有标为重要的备忘录": "No memos marked important yet",
  "这里还没有备忘录": "No memos here yet",
  "随手记一条，别让它溜走": "Jot one down before it slips away",
  "试试其他关键词，或清除搜索": "Try other keywords, or clear the search",
  "该备忘录已不存在，列表已刷新": "This memo no longer exists; the list has been refreshed",
  "无法获取当前位置": "Unable to get current location",
  "数据文件暂时无法读取，可点击重试": "The data file cannot be read right now; tap to retry",
  "备忘录读取失败": "Failed to read memos",
  "备忘录同步失败，数据可能不一致": "Memo sync failed; data may be out of sync",
  "备忘录数据文件损坏（内容不是列表），原内容已留档到 {backup}，已重建空清单继续使用": "Memo data file corrupted (content is not a list); the original content was backed up to {backup}, and an empty list was rebuilt to continue",
  "备忘录数据文件损坏（内容不是列表），已重建空清单继续使用": "Memo data file corrupted (content is not a list); an empty list was rebuilt to continue",
  "读取备忘录": "Read memos",
  "当前没有打开的笔记，未绑定": "No note is open; not bound",
  "编辑": "Edit",
  "编辑备忘录": "Edit memo",
  "创建备忘录": "Create memo",
  "开始一个归属到该备忘录的专注番茄": "Start a focus pomodoro attached to this memo",
  "专注这个": "Focus on this",
  "截止时间（可选）": "Due time (optional)",
  "清除截止时间": "Clear due time",
  "确定删除场景「{scene}」吗？\n其中 {count} 条备忘录将迁入默认场景「{target}」。": "Delete scene “{scene}”?\n{count} memo(s) will be moved to the default scene “{target}”.",
  "确定删除场景「{scene}」吗？\n场景将从设置中移除。": "Delete scene “{scene}”?\nThe scene will be removed from settings.",
  // ---------- 备忘录 · 设置 ----------
  "清单": "List",
  "编辑部": "Newsroom",
  "打开默认场景": "Default scene on open",
  "打开备忘录面板时默认选中的场景": "The scene selected by default when the memo panel opens",
  "上次停留": "Last used",
  "默认排序方式": "Default sort order",
  "面板条目按所选规则排序": "Panel items are sorted by the selected rule",
  "默认显示已完成": "Show completed by default",
  "打开面板时同时展开已完成折叠区": "Expand the completed section when the panel opens",
  "已完成显示范围": "Completed window",
  "已完成折叠区展示的天数": "Number of days shown in the completed section",
  "近 7 天": "Last 7 days",
  "近 30 天": "Last 30 days",
  "近 90 天": "Last 90 days",
  "新建": "New",
  "新条目默认优先级": "Default priority for new items",
  "新建备忘录时默认选中的优先级": "Priority selected by default when creating a memo",
  "新条目默认场景": "Default scene for new items",
  "新建备忘录时默认选用的场景": "Scene used by default when creating a memo",
  "第一个场景": "First scene",
  "场景列表": "Scene list",
  "自定义场景列表": "Custom scene list",
  "逗号分隔的场景名列表": "Comma-separated scene names",
  "提醒": "Reminder",
  "启动时自动弹出": "Auto popup on startup",
  "启动时自动打开备忘录面板提醒到期事项": "Open the memo panel automatically on startup to remind about due items",
  "打开笔记自动提醒": "Auto reminder on note open",
  "打开笔记时弹出备忘录面板并定位": "Popup the memo panel and locate it when a note opens",
  // ---------- 番茄钟 · 阶段 / 动作 ----------
  "专注": "Focus",
  "短休息": "Short break",
  "长休息": "Long break",
  "开始": "Start",
  "暂停": "Pause",
  "已暂停": "Paused",
  "已暂停专注": "Focus paused",
  "已暂停休息": "Break paused",
  "专注 {n}/{total}": "Focus {n}/{total}",
  "专注开始": "Focus started",
  "专注结束后直接进入下一个专注": "Move straight to the next focus after this one",
  "专注进行中 pause、重置、跳过三个动作被状态机直接拦下，按钮与命令面板里的同名操作同挡；未开始时可正常启动，不阻止开始。": "During a focus session, pause, reset and skip are blocked by the state machine; buttons and the command palette are blocked the same way. Before it starts, starting works normally.",
  "专注进行中无法暂停跳过或重置": "Cannot pause, skip or reset during a focus session",
  "休息开始：{minutes} 分钟": "Break started: {minutes} min",
  "休息结束": "Break ended",
  "休息结束：开始专注": "Break ended: starting focus",
  "长休息开始：{minutes} 分钟": "Long break started: {minutes} min",
  "休息 {minutes} 分钟": "Break {minutes} min",
  "长休息 {minutes} 分钟": "Long break {minutes} min",
  "开始专注": "Start focus",
  "开始休息": "Start break",
  "跳过本阶段": "Skip this phase",
  "重置本阶段": "Reset this phase",
  "再点一次即跳过本阶段（不计入历史）": "Tap again to skip this phase (not counted in history)",
  "再点一次即重置本阶段（进度作废）": "Tap again to reset this phase (progress discarded)",
  "专注完成：{breakLabel}": "Focus done: {breakLabel}",
  "专注完成：开始下一轮专注": "Focus done: starting the next focus",
  "专注已停止": "Focus stopped",
  "后台继续": "Continue in background",
  "当前不在休息阶段": "Not in a break phase now",
  "当前没有进行中的计时": "No timer running",
  "已有专注暂停中，本次不重复开始": "A focus session is already paused; not starting another",
  "已有专注计时中，本次不重复开始": "A focus session is already running; not starting another",
  "番茄钟继续：{phase}，还剩 {remain}": "Pomodoro resumed: {phase}, {remain} left",
  "番茄钟：{task}": "Pomodoro: {task}",
  // ---------- 番茄钟 · 统计 ----------
  "今日 {count} 个 · {minutes} 分钟": "Today {count} · {minutes} min",
  "{date}：{count} 个 · {minutes} 分钟": "{date}: {count} · {minutes} min",
  "{month}：{count} 个 · {minutes} 分钟": "{month}: {count} · {minutes} min",
  "{m}月": "Month {m}",
  "近 6 月": "Last 6 months",
  // ---------- 番茄钟 · 设置 ----------
  "预设方案": "Preset",
  "选择现成的工作与休息时长组合": "Pick a ready-made work/break duration combo",
  "工作时长": "Work duration",
  "短休息时长": "Short break length",
  "长休息时长": "Long break length",
  "长休息间隔": "Long break interval",
  "每隔几个专注进入一次长休息": "Focus sessions between long breaks",
  "时间方案": "Time plan",
  "行为": "Behavior",
  "自动循环": "Auto cycle",
  "阶段结束后自动开始下一阶段": "Auto-start the next phase after one ends",
  "自动跳过休息": "Auto skip breaks",
  "自动弹窗": "Auto popup",
  "打开时恢复方式": "Resume on open",
  "插件启动时遇到未走完的倒计时：background＝后台继续（默认），静默接着走；popup＝自动弹出计时盘。": "What to do when the plugin starts with an unfinished countdown: background = keep running silently in the background (default); popup = open the timer panel automatically.",
  "启动遇倒计时的处理方式": "Behavior on countdown at startup",
  "提示音的音量大小": "Alert sound volume",
  "提示音音量": "Alert volume",
  "倒数滴答": "Tick",
  "倒计时最后十秒的轻响": "Soft tick in the last ten seconds",
  "阶段切换时播放提示音": "Play a tone when the phase changes",
  "声音提醒": "Sound alert",
  "试听": "Preview",
  "自定义": "Custom",
  "自定义方案的工作阶段分钟数": "Custom plan work phase minutes",
  "自定义方案的短休息分钟数": "Custom plan short break minutes",
  "自定义方案的长休息分钟数": "Custom plan long break minutes",
  "强制专注模式": "Force focus mode",
  "强制专注模式中，请先在番茄钟面板操作": "Force focus mode on; use the Pomodoro panel first",
  "强制专注模式暂停中，请先在番茄钟面板操作": "Force focus mode paused; use the Pomodoro panel first",
  "计时盘": "Timer panel",
  "保存番茄钟数据": "Save pomodoro data",
  "加载番茄钟数据": "Load pomodoro data",
  "打开番茄钟": "Open pomodoro",
  // 预设方案名（config.ts 原始键，消费处 t(label)）
  "经典标准": "Classic",
  "神经专注": "Deep focus",
  "深度心流": "Flow state",
  "创意激发": "Creative spark",
  "初学入门": "Beginner",
  "高效学习": "Study smart",
  "敏捷冲刺": "Sprint",
  "马拉松式": "Marathon",
  "疲劳恢复": "Recovery",
  "高强度": "High intensity",
  "平衡模式": "Balanced",
  // 面板主题（render.ts 原始键，消费处 t(label)）
  "番茄": "Tomato",
  "墨白": "Ink",
  "方格纸": "Grid paper",
  "苔原": "Tundra",
  "海雾": "Sea mist",
  "暖沙": "Warm sand",
  "蜜柑": "Citrus",
  "樱粉": "Sakura pink",
  "咖啡": "Latte",
  "夜航": "Night flight",
  // ---------- 附件搬移 ----------
  "搬移此笔记附件": "Move this note’s attachments",
  "当前笔记引用 {n} 个附件，选好目标文件夹后进入搬移清单确认（同名冲突自动改名，全库引用链接自动更新）{skip}": "This note references {n} attachment(s). Pick a target folder to review the move list; name conflicts are renamed automatically and vault-wide links are updated automatically. {skip}",
  "；跳过预览模式生效（本会话）：确认文件夹后直接搬移": "; skip-preview mode is on (this session): move directly after confirming the folder",
  "选择目标文件夹": "Choose target folder",
  "当前笔记没有可搬移的附件": "No attachments to move in this note",
  "附件已全部在目标文件夹": "All attachments are already in the target folder",
  "当前笔记引用的 {n} 个附件均已在上次目标「{dest}」，无需搬移。\n要搬到其他文件夹吗？": "All {n} attachment(s) referenced by this note are already in the last target “{dest}”; nothing to move.\nMove to another folder?",
  "无需搬移": "No move needed",
  "搬移清单已打开，请先确认或关闭": "The move list is open; please review or close it first",
  "附件搬移进行中，请稍候": "Moving attachments, please wait",
  "附件搬移适用于 Markdown 笔记，请在笔记上运行": "Attachment moving applies to Markdown notes; run it on a note",
  "没有打开的笔记": "No note open",
  "未勾选任何要搬移的附件": "No attachment selected to move",
  "全选": "Select all",
  "全不选": "Deselect all",
  "搬移 {n} 个": "Move {n}",
  "将搬移 {n} 个附件到「{dest}」{rename}": "Will move {n} attachment(s) to “{dest}” {rename}",
  "，{n} 个将改名（目标已有同名文件）": ", {n} will be renamed (a same-name file already exists in the target)",
  "将改名": "Will rename",
  "搬移后全库引用这些附件的链接会自动更新；不想动的附件可取消勾选。": "After moving, vault-wide links to these attachments are updated automatically; uncheck any you want to keep.",
  "跳过预览直接搬（本会话）": "Skip preview and move directly (this session)",
  "换个文件夹": "Choose another folder",
  "正在搬移附件 0/{total}": "Moving attachment 0/{total}",
  "正在搬移附件 {i}/{total}": "Moving attachment {i}/{total}",
  "已搬移 {n} 个附件到「{dest}」，改名 {renamed} 个{linkTail}{failTail}{abortTail}": "Moved {n} attachment(s) to “{dest}”, renamed {renamed} {linkTail}{failTail}{abortTail}",
  "，内部链接已自动更新": "; internal links updated automatically",
  "，失败 {n} 个": ", {n} failed",
  "，链接未自动更新": ", links not updated automatically",
  "，已中止": "; aborted",
  "{n} 个搬移出错（如 {path}）": "{n} failed to move (e.g. {path})",
  "{n} 个源文件已不存在": "{n} source file(s) no longer exist",
  "附件搬移失败，已中止（原文件未改动）": "Attachment move failed, aborted (original files unchanged)",
  "附件搬移失败：0/{total} 个搬移成功（原文件未改动）": "Attachment move failed: 0/{total} moved (original files unchanged)",
  "附件搬移已中止：0/{total} 个搬移（原文件未改动）": "Attachment move aborted: 0/{total} moved (original files unchanged)",
  "已撤销搬移，{n} 个附件回到原位置": "Move undone; {n} attachment(s) back to original location",
  "撤销未完成：{n} 个附件未能回到原位置（原位置可能已被占用）": "Undo incomplete: {n} attachment(s) could not be restored (original location may be occupied)",
  "已显示前 {limit} 个（共 {total} 个附件），其余默认勾选并将一并移动": "Showing the first {limit} of {total} attachment(s); the rest are checked by default and will be moved together",
  "正在撤销 0/{total}": "Undoing 0/{total}",
  "正在撤销 {done}/{total}": "Undoing {done}/{total}",
  "库根目录": "Vault root",
  "中止": "Abort",
  "不用了": "No thanks",
  // ---------- 数据体检 · 通用 ----------
  "开始体检": "Run checkup",
  "重新体检": "Re-check",
  "还没体检过": "No checkup yet",
  "检查各域数据文件的完整性与失效指向": "Check the integrity and broken references of each domain’s data files",
  "体检": "Checkup",
  "取消体检": "Cancel checkup",
  "修复中…": "Fixing…",
  "体检中（{done}/{total}）：{label}": "Checking ({done}/{total}): {label}",
  "体检完成：{n} 个问题需要处理": "Checkup done: {n} issue(s) need attention",
  "体检完成：{n} 处建议处理": "Checkup done: {n} suggestion(s)",
  "体检完成：全部通过": "Checkup done: all passed",
  "体检完成：未发现问题": "Checkup done: no issues found",
  "上次体检：{time} · 数据可能已变化，": "Last checkup: {time} · data may have changed, ",
  "上次体检：{time} · 此后数据未变化": "Last checkup: {time} · data unchanged since",
  "需要处理": "Needs attention",
  "建议处理": "Suggested",
  "通过（{n}）": "Passed ({n})",
  "没有完全通过的检查项": "No checkups fully passed",
  "查看详情": "View details",
  "收起详情": "Hide details",
  "修复确认": "Fix confirmation",
  "修复{label}确认": "Fix {label} confirmation",
  "清除": "Clear",
  "将清除 {n} 项失效引用（数据文件里的关联/残留，不动你的笔记），清除后可在通知里撤销": "Will clear {n} broken reference(s) (links/residuals in data files; your notes are untouched). The action can be undone from the notification afterward.",
  "一键修复（{n}）": "Fix all ({n})",
  "一键修复": "Fix all",
  "修{label}（{n}）": "Fix {label} ({n})",
  "已清除 {n} 项失效引用：{detail}": "Cleared {n} broken reference(s): {detail}",
  "撤销清除": "Undo clear",
  "没有需要清除的项（数据已变化）": "Nothing to clear (data has changed)",
  "没有需要清除的关联（数据已变化）": "No links to clear (data has changed)",
  "没有需要清除的引用（数据已变化）": "No references to clear (data has changed)",
  "没有需要清除的待回写来源（数据已变化）": "No pending sources to clear (data has changed)",
  "没有需要清除的标注（数据已变化）": "No marks to clear (data has changed)",
  "没有需要清除的残留（数据已变化）": "No residuals to clear (data has changed)",
  "已清除 {n} 条失效的收藏关联（条目保留）": "Cleared {n} broken favorite link(s) (entries kept)",
  "已清除 {n} 条剪藏「已保存」残留": "Cleared {n} clipped “saved” residual(s)",
  "已清除 {n} 条失效的剪藏标注": "Cleared {n} broken clip mark(s)",
  "已清除 {n} 条失效的剪藏待回写来源": "Cleared {n} broken clip pending source(s)",
  "已清除 {n} 处知识盒任务的失效引用（任务保留）": "Cleared {n} broken knowledge task reference(s) (tasks kept)",
  "已从剪贴板预填链接": "Link prefilled from clipboard",
  "{n} 字": "{n} chars",
  "(无标题)": "(Untitled)",
  "清除失效引用": "Clear broken references",
  "未完成：{detail}": "Incomplete: {detail}",
  "检查未能完成": "Checkup could not finish",
  "{label}检查出错": "Error in {label} check",
  // 体检检查项名（run.ts / files.ts 原始键，消费处 t(label)）
  "数据文件可解析": "Data files parseable",
  "字段漂移": "Field drift",
  "孤儿条目": "Orphan entries",
  "同源一致性": "Same-source consistency",
  "同源一致性（备忘录）": "Same-source consistency (Memo)",
  "剪藏本侧写": "Clipbook sidecar",
  "剪藏本（未读流）": "Clipbook (unread feed)",
  "小橘记忆流": "Smartcat memory feed",
  "小橘行为流": "Smartcat behavior feed",
  "锁屏统计": "Lock-screen stats",
  "EPUB 阅读数据（bz 阅读）": "EPUB reading data (bz Reader)",
  // 修复动作标签（checks-orphans.ts 原始键，消费处 t(fixLabel)）
  "清除残留": "Clear residuals",
  "清除标注": "Clear marks",
  "清除待回写来源": "Clear pending source",
  "清除关联": "Clear link",
  "清除笔记引用": "Clear note reference",
  "清除视频路径": "Clear video path",
  // 修复组名（run.ts 原始键，消费处 t(group)）
  "收藏关联": "Favorite links",
  "剪藏残留": "Clip residuals",
  "剪藏标注": "Clip marks",
  "剪藏待回写来源": "Clip pending sources",
  "知识盒引用": "Knowledge references",
  "知识盒任务引用": "Knowledge task references",
  "剪藏残留/标注/待回写来源": "Clip residuals/marks/pending sources",
  // ---------- 数据体检 · JSON 可解析 ----------
  "{existing} 个数据文件中 {bad} 个无法解析": "{bad} of {existing} data file(s) cannot be parsed",
  "{existing} 个数据文件中 {stuck} 个读不动（请重新体检）": "{stuck} of {existing} data file(s) unreadable (please re-run checkup)",
  "{existing} 个数据文件全部可解析": "All {existing} data file(s) parseable",
  "{label}数据文件无法解析": "{label} data file cannot be parsed",
  "{label}数据文件存在但读不动（非损坏非缺失）": "{label} data file exists but cannot be read (not corrupt, not missing)",
  "文件：{file}": "File: {file}",
  "留档：{backups}": "Backup: {backups}",
  "留档：暂无（{dir}/ 下没有该文件的备份）": "Backup: none (no backup for this file under {dir}/)",
  "文件：{file}\n读取时出错（可能被占用、权限不足或同步盘瞬时故障）。本次体检未检查该文件内容，请稍后重新体检。": "File: {file}\nRead error (file may be locked, permission denied, or a sync-drive transient fault). This checkup did not inspect the file’s content; please re-run later.",
  "坏文件将在对应功能下次读取时自动留档并重建（D1 契约）": "Corrupt files are backed up and rebuilt automatically on the next read by the corresponding feature (D1 contract)",
  "对应功能下次读取该文件时，解析失败的原内容会先留档到 {dir}/ 再重建默认文件，数据不会丢；可从留档手工恢复（体检当下不改动任何文件）。": "On the next read by the corresponding feature, the unparsable original content is first backed up to {dir}/ before a default file is rebuilt; no data is lost and it can be restored manually from the backup. The checkup does not modify any file itself.",
  // ---------- 数据体检 · 字段漂移 ----------
  "{n} 个数据文件中 {drifted} 个存在字段漂移": "{drifted} of {n} data file(s) have field drift",
  "{n} 个数据文件字段形态与约定一致": "Field shape of {n} data file(s) matches the expected shape",
  "{label}：不是条目数组形态（读取链会失败）": "{label}: not an entry-array shape (read chain will fail)",
  "{label}：根不是对象形态（既非对象也非数组）": "{label}: root is not an object (neither object nor array)",
  "{label}：出现约定外数据段（{extra}）": "{label}: unexpected data section ({extra})",
  "{label}：部分条目缺少常见字段（读取时自动补默认值）": "{label}: some entries miss common fields (defaults are filled on read)",
  "{label}：缺少数据段（{missing}），读取时补默认值": "{label}: missing data section ({missing}); defaults are filled on read",
  "{label}：条目出现约定外字段（共 {n} 处）": "{label}: entries have unexpected fields ({n} in total)",
  "{label}：文件还是旧的纯数组形态（读取时自动包裹迁移）": "{label}: file is still the old plain-array shape (wrapped and migrated on read)",
  "{label}：{n} 条非对象条目（读取链会在这里中断）": "{label}: {n} non-object entries (read chain stops here)",
  "文件：{file}\n{fields}\n旧数据常态，无需处理。": "File: {file}\n{fields}\nNormal for old data; no action needed.",
  "文件：{file}\n{fields}\n约定字段集：{known}\n不影响读取，只报告不修改。": "File: {file}\n{fields}\nExpected fields: {known}\nDoes not affect reading; reported only, not modified.",
  "文件：{file}\n域读取层会把旧数组自动包裹成对象形态，无需处理。": "File: {file}\nThe domain read layer wraps the old array into an object automatically; no action needed.",
  "文件：{file}\n当前根是 {shape}，收藏本读取链期望「条目数组」；请从留档或备份恢复。": "File: {file}\nRoot is {shape}; the favorites read chain expects an entry array. Restore from backup.",
  "文件：{file}\n数组里混入 {n} 条非对象内容（字符串/数字等），{label}的读取链都会在这里中断，请从留档或备份修复该文件。": "File: {file}\n{n} non-object items (strings/numbers, etc.) mixed into the array; the {label} read chain stops here. Repair the file from backup.",
  "文件：{file}\n约定段：{fields}\n不影响读取，只报告不修改（可能是旧版本残留或外部写入）。": "File: {file}\nExpected section: {fields}\nDoes not affect reading; reported only, not modified (may be an old-version residual or external write).",
  "对象": "Object",
  "数组": "Array",
  // ---------- 数据体检 · 孤儿条目 ----------
  "影视《{name}》的海报文件不存在": "Poster for movie “{name}” does not exist",
  "笔记：{path}\n海报路径：{poster}\n详情页会显示占位图；请补回文件或清空笔记的「海报」字段。": "Note: {path}\nPoster path: {poster}\nThe detail page shows a placeholder image. Restore the file or clear the note’s “Poster” field.",
  "影院 · {name}": "Cinema · {name}",
  "游戏《{name}》的封面/截图文件不存在": "Cover/screenshot for game “{name}” does not exist",
  "笔记：{path}\n缺失路径：\n{missing}\n详情页对应位置会显示占位图；请补回文件或清空笔记的「{cover}」/「{shots}」字段。": "Note: {path}\nMissing paths:\n{missing}\nThe detail page shows placeholder images there. Restore the files or clear the note’s “{cover}” / “{shots}” fields.",
  "游戏库 · {name}": "Gameshelf · {name}",
  "剪藏残留《{title}》对应的剪藏笔记不存在": "Clip residual “{title}”: linked clip note does not exist",
  "侧写文件：{file}\n链接：{url}\n剪藏目录（{dir}）里已没有该链接的笔记，这条「已保存」残留失去意义，可清除。": "Sidecar: {file}\nLink: {url}\nThe clip note for this link no longer exists in the clip folder ({dir}); this “saved” residual is obsolete and can be cleared.",
  "剪藏残留 {done}/{total}": "Clip residuals {done}/{total}",
  "剪藏标注指向的笔记不存在（{name}）": "Clip mark points to a missing note ({name})",
  "侧写文件：{file}\n条目：{key}\n标注原文：{find}\n笔记路径：{notePath}\n这条标注的目标笔记已删除，保存物化时会被跳过，可清除该标注记录。": "Sidecar: {file}\nEntry: {key}\nMark: {find}\nNote path: {notePath}\nThe marked note was deleted; this mark is skipped on save and can be cleared.",
  "剪藏标注 {done}/{total}": "Clip marks {done}/{total}",
  "剪藏待回写来源指向的笔记不存在（{name}）": "Clip pending source points to a missing note ({name})",
  "侧写文件：{file}\n条目：{key}\n笔记路径：{notePath}\n保存物化时这条来源回写会因目标缺失被跳过，可清除该待回写记录。": "Sidecar: {file}\nEntry: {key}\nNote path: {notePath}\nThis source write-back is skipped on save because the target is missing; the pending record can be cleared.",
  "剪藏待回写来源 {done}/{total}": "Clip pending sources {done}/{total}",
  "收藏「{title}」的关联笔记不存在": "Favorite “{title}”: linked note does not exist",
  "数据文件：{file}\n关联路径：{note}\n「跳转笔记」会提示文件不存在；可清除该关联（收藏条目本体保留）。": "Data file: {file}\nLinked path: {note}\n“Jump to note” reports the file is missing. The link can be cleared (the favorite entry itself is kept).",
  "收藏本 · 关联笔记": "Favorites · linked notes",
  "知识盒任务「{title}」的文献笔记不存在": "Knowledge task “{title}”: reference note does not exist",
  "数据文件：{file}\n笔记路径：{note}\n任务卡「打开文献笔记」会失败；可清除该引用（任务本体保留）。": "Data file: {file}\nNote path: {note}\n“Open reference note” on the task card will fail. The reference can be cleared (the task itself is kept).",
  "知识盒任务「{title}」的视频文件不存在": "Knowledge task “{title}”: video file does not exist",
  "数据文件：{file}\n视频路径：{video}\n任务卡「复制视频路径」指向的文件已缺失；可清除该路径（任务本体保留）。": "Data file: {file}\nVideo path: {video}\nThe file pointed to by “Copy video path” on the task card is missing. The path can be cleared (the task itself is kept).",
  "知识盒 · 任务引用": "Knowledge · task references",
  "扫描 {scanned} 个条目，发现 {n} 处指向缺失": "Scanned {scanned} entries; {n} broken reference(s) found",
  "扫描 {scanned} 个条目，未发现指向缺失": "Scanned {scanned} entries; no broken references found",
  // ---------- 数据体检 · 同源一致性（备忘录） ----------
  "memo.json 不存在（还没写过数据），跳过": "memo.json does not exist (no data written yet); skipped",
  "memo.json 无法解析（见「数据文件可解析」项），跳过": "memo.json cannot be parsed (see “Data files parseable”); skipped",
  "memo.json 不是条目数组形态（两条读取链都无法读取）": "memo.json is not an entry-array shape (both read chains cannot read it)",
  "两条读取链都期望「条目数组」；当前文件是其他形态，请从 CONFIG/.CORRUPT/ 留档或备份恢复。": "Both read chains expect an entry array; the current file has another shape. Restore from the CONFIG/.CORRUPT/ backup or a backup copy.",
  "文件不是条目数组形态": "File is not an entry-array shape",
  "双链计数不一致：单例读 {storeTotal} 条/完成 {storeDone}，直读 {rawTotal} 条/完成 {rawDone}": "Dual-chain count mismatch: singleton read {storeTotal} entries/{storeDone} done, direct read {rawTotal} entries/{rawDone} done",
  "同一份 memo.json，两条读取链的统计口径出现分叉，说明字段归一链路有 bug，请反馈修复。": "The two read chains disagree on the stats for the same memo.json, indicating a bug in the field normalization chain; please report it for fixing.",
  "双链归一分叉：{keys}": "Dual-chain normalization divergence: {keys}",
  "同一份 memo.json，「归一口径快照」与 normalizeItem 实际归一对上述字段产出不同结果，说明字段归一链路有 bug，请反馈修复。": "For the same memo.json, the “normalization snapshot” and normalizeItem produce different results for the listed fields, indicating a bug in the field normalization chain; please report it for fixing.",
  "{n} 条非对象条目（两条读取链都会在这里中断）": "{n} non-object entries (both read chains stop here)",
  "数组里混入了非对象内容（字符串/数字等），两条链加载都会失败，请从留档或备份修复。": "Non-object content (strings/numbers, etc.) mixed into the array; both chains fail to load. Repair from backup.",
  "{n} 条重复 id（完成/删除会同 id 联动误伤）": "{n} duplicate id(s) (completion/deletion affect same-id items together)",
  "同 id 条目在两条读取链中都会被当成同一条处理：勾选完成一条，另一条也显示完成。": "Same-id items are treated as one in both read chains: checking one done marks the other done too.",
  "{n} 条缺少标题（列表显示为空行）": "{n} entries miss a title (shown as blank rows)",
  "标题是两条读取链共用的展示字段；缺失多为外部写入导致。": "Title is the display field shared by both read chains; missing titles are usually caused by external writes.",
  "{n} 条缺少 id（下次读取时自动补）": "{n} entries miss an id (auto-filled on next read)",
  "加载链会自动生成 id 写回，无需处理。": "The load chain auto-generates an id and writes it back; no action needed.",
  "发现结构异常": "Structural anomaly found",
  "条数 {total} · 完成 {done}，双链口径一致": "{total} items · {done} done; both chains agree",
  "条数 {total} · 完成 {done}，双链口径一致，另有 {bad} 处小问题": "{total} items · {done} done; both chains agree; {bad} minor issue(s) besides",
  "文件：{file}\n数组里混入了 {n} 条非对象内容（字符串/数字等），{label}的读取链都会在这里中断，请从留档或备份修复该文件。": "File: {file}\nThe array contains {n} non-object entries (strings/numbers, etc.). The {label} read chain stops here. Repair the file from an archive or backup.",
  "修复此项": "Fix this"
};

// src/i18n/en/small-domains.ts
var EN_SMALL_DOMAINS = {
  // ============ 收藏本 Favorites ============
  "新收藏": "New favorite",
  "最新收藏": "Latest",
  "最早收藏": "Oldest",
  "已收藏": "Favorites",
  "添加收藏": "Add favorite",
  "添加第一条收藏试试": "Add your first favorite",
  "编辑收藏": "Edit favorite",
  "删除收藏": "Delete favorite",
  "归档收藏": "Archive favorite",
  "恢复收藏": "Restore favorite",
  "归档": "Archive",
  "归档箱是空的": "The archive is empty",
  "归档的收藏会冷存在这里，可随时恢复": "Archived favorites are kept here and can be restored anytime",
  "这块板上还没有卡片": "No cards on this board yet",
  "换个标签看看，或添加一条试试": "Try another tag, or add one",
  "换个筛选条件，或清除搜索": "Try another filter, or clear the search",
  "「{tag}」标签下还没有收藏": "No favorites under “{tag}”",
  "简介": "Note",
  "网址": "URL",
  "复制网址": "Copy URL",
  "网址已复制": "URL copied",
  "无法复制网址": "Could not copy the URL",
  "标签（可多选）": "Tags (multi-select)",
  "标签工作台": "Tag workspace",
  "标签管理": "Manage tags",
  "编辑标签": "Edit tag",
  "删除标签": "Delete tag",
  "添加标签": "Add tag",
  "保存标签": "Save tag",
  "调整标签排序": "Reorder tags",
  "已有同名标签": "A tag with this name already exists",
  "请输入标签名称": "Please enter a tag name",
  "至少保留一个标签": "At least one tag must remain",
  "标签不存在，请重试": "Tag not found, please try again",
  "已添加标签「{label}」": "Tag “{label}” added",
  "已更新标签「{label}」": "Tag “{label}” updated",
  "已删除标签「{label}」": "Tag “{label}” deleted",
  "已归档收藏「{title}」": "Favorite “{title}” archived",
  "已删除收藏「{title}」": "Favorite “{title}” deleted",
  "已取消归档，「{title}」回到主列表": "“{title}” restored to the main list",
  "确定删除标签「{label}」吗？\n其中 {count} 条收藏将迁入标签「{fallback}」。": "Delete tag “{label}”?\n{count} favorite(s) will be moved to tag “{fallback}”.",
  "确定删除标签「{label}」吗？\n标签将从标签列表中移除。": "Delete tag “{label}”?\nThe tag will be removed from the tag list.",
  "请至少输入标题、链接或简介中的一项，以便 AI 参考": "Enter at least a title, link, or note so the AI can reference it",
  "请至少选择一个标签": "Please select at least one tag",
  "请输入标题": "Please enter a title",
  "请选择或输入分类": "Please select or enter a category",
  "AI 整理": "AI organize",
  "AI 整理中…": "AI organizing…",
  "AI 整理完成": "AI organize finished",
  "AI 整理失败：{message}": "AI organize failed: {message}",
  "AI 分析中…": "AI analyzing…",
  "AI 归类失败：{message}": "AI categorize failed: {message}",
  "AI 归类：按名称建议分类与图标": "AI: suggest category and icon from the name",
  "AI 服务不可用": "AI service unavailable",
  "AI 服务未配置或不可用": "AI service is not configured or unavailable",
  "AI 返回格式错误": "Invalid response format from the AI",
  "AI 整理的标签「{tags}」不在列表中，已忽略": "Tag “{tags}” suggested by the AI is not in the list and was ignored",
  "收藏本 AI 服务未初始化": "Favorites AI service not initialized",
  "收藏本数据管理器未初始化": "Favorites data manager not initialized",
  "收藏数据读取失败，已显示为空列表": "Failed to read favorites; showing an empty list",
  "数据库未加载": "Database not loaded",
  "返回格式无法解析": "Could not parse the response format",
  "无备注": "No note",
  "无标题": "No title",
  "无符号": "No symbol",
  "一句话记住它…": "A line to remember it…",
  "按标题": "By title",
  "记住上次": "Remember last",
  "该名称与内置视图冲突，请换一个名称": "This name conflicts with a built-in view; please pick another",
  "链接需以 http(s):// 开头": "Link must start with http(s)://",
  " · 已置顶": " · pinned",
  " · 已归档": " · archived",
  // ============ 归物本 Belongings ============
  "归物本 — NOTHING MORE, NOTHING LESS": "Belongings — NOTHING MORE, NOTHING LESS",
  "归物本 — {n} 件在列 · FILTERED VIEW": "Belongings — {n} item(s) · FILTERED VIEW",
  "记一笔": "Note one",
  "记一笔时物品的初始状态": "Initial status for a newly logged item",
  "这里还没有物品": "No items here yet",
  "归物本还没有物品": "Belongings is empty",
  "点「记一笔」登记第一个物品": "Tap “Log an item” to record your first item",
  "没有符合条件的物品": "No items match the criteria",
  "没有记录": "No record",
  "名称": "Name",
  "状态": "Status",
  "状态流转": "Status flow",
  "描述（可选）": "Description (optional)",
  "购买价": "Purchase price",
  "购买价格": "Purchase price",
  "购买日期": "Purchase date",
  "出离日期": "Leave date",
  "转卖售价（可选）": "Resale price (optional)",
  "录入 / 更新": "Logged / Updated",
  "备注（可选）": "Note (optional)",
  "规格、颜色、购买原因等…": "Specs, color, reason for buying, etc.",
  "如：iPhone 15 Pro": "e.g. iPhone 15 Pro",
  "如：某篇好文": "e.g. a great article",
  "如：装修灵感": "e.g. home décor inspiration",
  "输入或从分类表选择": "Type or pick from the category list",
  "更换图标": "Change icon",
  "搜索图标…": "Search icons…",
  "选择图标": "Choose icon",
  "没有匹配的图标": "No matching icon",
  "留空不记售价": "Leave blank to omit the resale price",
  "请输入物品名称": "Please enter an item name",
  "请输入有效的价格": "Please enter a valid price",
  "请输入有效的售价": "Please enter a valid resale price",
  "请选择购买日期": "Please choose a purchase date",
  "出离日期不能早于购买日期": "Leave date cannot be earlier than the purchase date",
  "价格超出可记录范围（上限一万亿），请检查是否多输了几位": "Price exceeds the recordable limit (1 trillion); check for extra digits",
  "售价超出可记录范围（上限一万亿），请检查是否多输了几位": "Resale price exceeds the recordable limit (1 trillion); check for extra digits",
  "编辑物品": "Edit item",
  "删除物品": "Delete item",
  "已删除「{name}」": "Deleted “{name}”",
  "已恢复「{name}」": "“{name}” restored",
  "已撤销，「{name}」回到{status}": "Undone; “{name}” returned to {status}",
  "「{name}」已标记为{status}": "“{name}” marked as {status}",
  "已用 {days} 天": "Used for {days} days",
  "已离场 · 回收": "Left · recovered",
  "未分类": "Uncategorized",
  "元": "Yuan",
  "金额单位": "Currency unit",
  "价格与统计的金额显示方式": "How amounts are shown in prices and statistics",
  "在售": "On sale",
  "原价": "Original price",
  "转卖回血": "Resale recovered",
  "在库件数": "In-stock count",
  "购入件数": "Purchased count",
  "购入金额": "Purchase amount",
  "离场件数": "Left count",
  "在库投入": "In-stock value",
  "日均成本": "Daily cost",
  "日均成本走势": "Daily cost trend",
  "投入最高": "Highest value",
  "日均最高": "Highest daily cost",
  "最近购入": "Recent purchase",
  "分类占比": "Category share",
  "分类占比无可统计": "No category share to chart",
  "月度花销走势": "Monthly spending trend",
  "月度花销无可绘制": "No monthly spending to plot",
  "陪伴最久榜": "Longest kept list",
  "资产": "Assets",
  "全部年份": "All years",
  "只看在库（使用中与闲置）": "In stock only (in use and idle)",
  "默认排序": "Default sort",
  "默认状态筛选": "Default status filter",
  "打开默认筛选": "Open with the default filter",
  "打开面板时物品的排列方式": "How items are arranged when the panel opens",
  "打开面板时选中的物品状态": "Selected item status when the panel opens",
  "新增物品默认状态": "Default status for new items",
  "年度资产报告": "Annual asset report",
  "归物本年度资产报告": "Belongings annual asset report",
  "归物本数据加载": "Belongings data loading",
  "归物本数据自动刷新": "Belongings auto-refresh",
  "年度报告完成": "Annual report finished",
  "正在汇总购入与离场…": "Summarizing purchases and removals…",
  "正在统计年度数据…": "Computing annual data…",
  "正在读取归物本…": "Reading belongings…",
  "正在生成{section}…": "Generating {section}…",
  "统计失败": "Statistics failed",
  "统计失败：读取归物本数据时出错，请重试": "Calculation failed: error reading belongings data; please retry",
  "仓库简介获取失败，按常规整理…": "Failed to fetch the repo summary; organizing normally…",
  "已获取仓库信息，正在整理…": "Repo info fetched; organizing…",
  "读取归物本数据时出错，请关闭后重试": "Error reading belongings data; please close and retry",
  "截至 {year} 年末": "As of end of {year}",
  "截至今日": "As of today",
  "全年购入 {amount}": "Purchased {amount} this year",
  "当年无购入": "No purchases this year",
  "当年无购入 · 只有出离记录": "No purchases this year · only removals",
  "这一年没有购入记录，只有出离": "No purchases recorded this year, only removals",
  "{year} 年没有物品记录": "No item records in {year}",
  "{year} 年购入与离场": "Purchases and removals in {year}",
  "{year} 年购入{gone} · 日均 {daily}": "Purchased in {year} {gone} · daily avg {daily}",
  "{date} 起 · {days} 天 · 日均 {daily}": "Since {date} · {days} days · daily avg {daily}",
  "{date} 起 · 陪伴 {days} 天{note}": "Since {date} · kept for {days} days{note}",
  "{count} 件 · {amount} · {pct}%": "{count} item(s) · {amount} · {pct}%",
  "{count} 件 · {recover}": "{count} item(s) · {recover}",
  "{label}购入 {count} 件 · {amount}": "{label}: purchased {count} item(s) · {amount}",
  "{label}无购入": "{label}: no purchases",
  "{label}末尚未到来": "{label} has not ended yet",
  "{label}末日均 {daily}{per}": "{label}: daily avg {daily}{per}",
  "{label}截至今日日均 {daily}{per}": "{label}: daily avg {daily}{per} (as of today)",
  "{asOf} · Top {count}": "{asOf} · Top {count}",
  "投入 {total} · 日均 {daily}": "Invested {total} · daily avg {daily}",
  "口径：各月末时点{cap} ·（总购入 − 转卖回本）/ 累计持有天数": "Basis: month-end snapshot{cap} · (total purchases − resale recovered) / total days held",
  "（当月截至今日）": "(this month, as of today)",
  "（已封口）": "(closed)",
  "（这张卡只写了个名字）": "(this card only has a name)",
  "下一年": "Next year",
  "上一年": "Previous year",
  "用上方 ‹ › 切换到有记录的年份": "Use ‹ › above to switch to a year with records",
  "在归物本补记这一年的物品后，这里会生成报告": "Once you log this year’s items in Belongings, a report will be generated here",
  "登记物品后按年生成资产报告": "Asset reports are generated by year after items are logged",
  "暂无可统计的物品": "No items to calculate yet",
  "关闭报告": "Close report",
  "已归档": "Archived",
  "已置顶": "Pinned",
  "置顶": "Pin",
  "置顶后恒排最前": "Pinned items always stay on top",
  "置顶收藏": "Pin favorite",
  "取消置顶": "Unpin",
  "取消归档": "Unarchive",
  "全部条目": "All entries",
  "使用中": "In use",
  "闲置": "Idle",
  "已转卖": "Sold",
  "已丢弃": "Discarded",
  " · {year} 年离场": " · removed in {year}",
  " · 售出 ": " · sold ",
  "→ ": "→ ",
  "{days} 天": "{days} days",
  "在库": "In stock",
  "日期未知": "Unknown date",
  "搜索名称 / 分类 / 备注…": "Search name / category / note…",
  "购入与离场概览": "Purchases & removals overview",
  "共 {count} 类 · 按购入金额": "{count} categories · by purchase amount",
  "其他（{count} 类）": "Other ({count} categories)",
  "/天": "/day",
  "/天 · 越用越便宜": "/day · cheaper the longer you keep it",
  "标记为{status}": "Mark as {status}",
  "归类请求已取消": "Categorization request canceled",
  "LLM 回落返回的归类结果无法解析（不是合法 JSON）": "The LLM fallback result could not be parsed (invalid JSON)",
  "LLM 回落给出的分类「{category}」不在分类表候选集内，已拒绝（有表时绝不造表外分类）": "The category “{category}” from the LLM fallback is not in the candidate list and was rejected (when a table exists, never invent a category outside it)",
  "先填物品名称，AI 才能归类": "Enter the item name first so the AI can categorize it",
  "已存在同 id 物品（{id}），跳过恢复": "An item with the same id already exists ({id}); skipping restore",
  "已有打开的表单，请先保存或关闭后再编辑其他物品": "A form is already open; save or close it before editing another item",
  "撤销状态": "Undo status",
  "数据文件结构异常，已按空库继续，原文件未改动": "Data file structure is abnormal; continued with an empty library, the original file was left unchanged",
  "该物品已被外部变更删除，列表已刷新": "This item was deleted externally; the list has been refreshed",
  "该物品已被外部变更删除，无法撤销": "This item was deleted externally; the change cannot be undone",
  "该物品已被外部变更删除，本次保存未写入": "This item was deleted externally; this save was not written",
  // ============ 游戏库 Game Library ============
  "游戏文件夹": "Game folder",
  "游戏库读取的游戏笔记文件夹": "Folder where the game library reads game notes",
  "游戏封面与图标缓存到本地的文件夹，留空跟随 Obsidian 的默认附件位置": "Folder where covers and icons are cached locally; leave blank to follow Obsidian’s default attachment location",
  "海报墙": "Poster wall",
  "墨黑": "Ink black",
  "Steam 的数字账号 ID": "Steam’s numeric account ID",
  "Steam 账号的固定数字 ID，用来拉已购游戏、累计时长（分钟）、最近游玩时间与成就进度。格式是 17 位纯数字、固定以 7656 开头，不符合就判定为未配置，不会发出请求。它和 Web API 密钥必须同时填好，同步才跑得起来；拉取走 Steam 官方接口，国内直连常被重置，需要系统代理。": "The fixed numeric Steam account ID used to fetch owned games, cumulative playtime (minutes), last played time, and achievement progress. It is a 17-digit number starting with 7656; anything else is treated as unconfigured and no request is sent. It and the Web API key must both be set before sync works. Data comes from the official Steam API, which is often blocked on direct connections in mainland China; a system proxy is required.",
  "Web API 密钥": "Web API key",
  "在 Steam 官网开发者页免费申请": "Apply for free on the Steam developer page",
  "Steam Web API 的密钥，拉已购游戏、近期游玩与成就都要用它，在 Steam 官网开发者页免费申请。它与 SteamID64 是并列的必填项：任一为空，同步就停在未配置状态，不发出请求。密钥是账号级的，要跟上面的 SteamID64 对上——配成别人的 ID，拉回来的就是别人的库；接口在国内直连常被重置，需要系统代理。": "The Steam Web API key used to fetch owned games, recent playtime, and achievements; apply for free on the Steam developer page. It and the SteamID64 are both required: if either is blank, sync stays unconfigured and sends no request. The key is account-specific and must match the SteamID64 above — entering someone else’s ID will pull their library. The API is often blocked on direct connections in mainland China; a system proxy is required.",
  "32 位十六进制串": "32-character hex string",
  "自动同步": "Auto sync",
  "打开面板时数据过期即自动拉取": "Auto-refresh stale data when the panel opens",
  "去配置": "Go to settings",
  "接上 Steam，游戏库自己长出来": "Connect Steam and your library builds itself",
  "在设置面板填好 SteamID64 与密钥后点同步": "Fill in the SteamID64 and key in settings, then tap sync",
  "立即同步": "Sync now",
  "返回游戏墙": "Back to the wall",
  "数据统计": "Statistics",
  "最近在玩": "Recently played",
  "名称首位": "Name first",
  "时长第一": "Most hours",
  "时长": "Playtime",
  "最近玩": "Recently played",
  "在架游戏": "In library",
  "累计小时": "Total hours",
  "从未启动": "Never launched",
  "累计时长": "Total playtime",
  "在库 {total} 款中第 {rank} 位": "Rank {rank} of {total} in library",
  "{n} 小时": "{n} h",
  "小时": "hours",
  "折合 {n} 天": "≈ {n} days",
  "最后游玩 {date}": "Last played {date}",
  "没有游玩记录": "No play record",
  "全成就达成": "All achievements unlocked",
  "已下架": "Removed",
  "已下架保留": "Kept after removal",
  "库里还没有游戏": "No games in the library yet",
  "时长排行 · Top 10": "Playtime ranking · Top 10",
  "时长档位分布": "Playtime bucket distribution",
  "最后游玩年份分布": "Last-played year distribution",
  "按最后游玩日期归年，不代表当年新增；深色柱 = 今年": "Grouped by last-played year, not purchases that year; dark bar = this year",
  "平台分项时长": "Playtime by platform",
  "最近玩过": "Recently played",
  "成就页覆盖 {ach} / {total} 款（{pct}%）· 平均每款 {avg} 小时 · 折合 {days} 天": "Achievement pages cover {ach}/{total} games ({pct}%) · avg {avg} hours per game · ≈ {days} days",
  "另有 {n} 款下架保留": "{n} other game(s) kept after removal",
  "玩过 {n} 款": "{n} played",
  "最近 {date}": "Recently {date}",
  "成就页覆盖": "Achievement pages",
  "还没有带日期的游玩记录": "No dated play records yet",
  "Steam 没有给出平台分项时长": "Steam did not provide per-platform playtime",
  "Steam 没给最后游玩日期": "Steam did not provide the last-played date",
  "Steam 只提供累计时长和最后游玩日期，没有逐日游玩时长，所以这里没有每日曲线；年份分布按最后游玩日期归年，不代表当年新增。": "Steam only provides cumulative playtime and last-played date, not daily playtime, so there is no daily curve; the year chart groups by last-played date and does not mean games were added that year.",
  "成就": "Achievements",
  "游戏资料": "Game details",
  "加载中…": "Loading…",
  "这款游戏没有成就页": "This game has no achievement page",
  "未配置 Steam，无法拉取成就": "Steam not configured; cannot fetch achievements",
  "我的游玩数据": "My play data",
  "库里状态": "Library status",
  "在架": "In library",
  "成就页": "Achievement page",
  "有": "Yes",
  "没有": "No",
  "最后游玩": "Last played",
  "同步时间": "Synced",
  "支持简体中文": "Supports Simplified Chinese",
  "原名 {orig} · ": "Original name {orig} · ",
  "成就进度": "Achievement progress",
  "稀有成就：{rare}": "Rare achievement: {rare}",
  "全球解锁率": "Global unlock rate",
  "已解锁": "Unlocked",
  "隐藏成就，解锁后可见说明": "Hidden achievement; description appears when unlocked",
  "按全球解锁率从稀有到常见排序": "Sorted by global unlock rate, rarest to most common",
  "，仅显示前 200 条（共 {n} 条）": ", showing only the first 200 of {n}",
  "稀有成就：{name}（全球 {pct}% 拥有）": "Rare achievement: {name} ({pct}% owned globally)",
  "成就明细未拉取": "Achievement details not fetched",
  "（上方为上次同步缓存）": "(above is the last synced cache)",
  "商店截图": "Store screenshots",
  "价格": "Price",
  "开发商": "Developer",
  "发行商": "Publisher",
  "发行日期": "Release date",
  "平台": "Platforms",
  "玩法": "Features",
  "评价": "Reviews",
  "推荐数": "Recommendations",
  "商店成就数": "Store achievements",
  "简体中文": "Simplified Chinese",
  "官网": "Website",
  "{n} 条评测": "{n} reviews",
  "好评 {n}": "{n} positive",
  "差评 {n}": "{n} negative",
  "{n} 个": "{n}",
  "支持": "Supported",
  "无官方": "No official support",
  "在商店打开": "Open in store",
  "以下为上次同步时缓存的资料": "Below is the data cached at the last sync",
  "排序": "Sort",
  "全部 {n}": "All {n}",
  "{label} {n}": "{label} {n}",
  "按{label}": "By {label}",
  "搜索游戏名": "Search game name",
  "清除筛选": "Clear filters",
  "还没有游戏": "No games yet",
  "没有匹配的游戏": "No matching games",
  "点右上角立即同步，从 Steam 把库和时长拉进来。": "Tap Sync now in the top right to pull your library and playtime from Steam.",
  "换个关键词，或把时长档位放宽。": "Try another keyword, or widen the playtime range.",
  "200 小时以上": "Over 200h",
  "50 到 200 小时": "50–200h",
  "10 到 50 小时": "10–50h",
  "10 小时以内": "Under 10h",
  "新增 {n}": "Added {n}",
  "下架标记 {n}": "Marked removed {n}",
  "同步完成：{parts}": "Sync finished: {parts}",
  "游戏库已同步：{parts}": "Library synced: {parts}",
  "同步失败：{msg}": "Sync failed: {msg}",
  "游戏库同步失败：{msg}": "Library sync failed: {msg}",
  "游戏库已是最新（{time}同步）": "Library up to date (synced {time})",
  "尚未配置 SteamID64 与 Web API 密钥": "SteamID64 and Web API key are not configured yet",
  "正在从 Steam 拉取游戏库…": "Fetching your library from Steam…",
  "已同步，暂无变化": "Synced, no changes",
  "游戏库尚未配置：先在设置面板填写 SteamID64 与 Web API 密钥": "Library not configured: fill in the SteamID64 and Web API key in settings first",
  "同步已在进行中": "Sync is already in progress",
  "SteamID64 未填写或格式不对（应为 17 位数字）": "SteamID64 is blank or invalid (should be 17 digits)",
  "Web API 密钥未填写，请在设置面板游戏库页填入": "Web API key is blank; enter it in the game library settings",
  "Web API 密钥无效或已被吊销，请去 Steam 开发者页重新生成": "Web API key is invalid or revoked; regenerate it on the Steam developer page",
  "Steam 接口返回异常（{status}），稍后重试": "Steam API returned an error ({status}); please retry later",
  "连不上 Steam 接口：请检查网络，国内网络需系统代理开启后再同步": "Cannot reach the Steam API: check your network; in mainland China, a system proxy must be enabled before syncing",
  "这款游戏没有公开成就，或成就页不可见": "This game has no public achievements, or the achievement page is hidden",
  "成就拉取失败：请检查网络与系统代理": "Failed to fetch achievements: check network and system proxy",
  "Steam 没有返回这款游戏的商店数据（可能已下架或地区限制）": "Steam returned no store data for this game (it may be removed or region-locked)",
  "商店数据拉到了但解析不出（可能已下架）": "Store data fetched but could not be parsed (it may be removed)",
  "商店数据拉取失败：请检查网络": "Failed to fetch store data: check your network",
  "商店没有给出这款游戏的名字": "The store did not provide a name for this game",
  "中文名拉取失败：请检查网络": "Failed to fetch the Chinese name: check your network",
  "网络不畅，游戏库自动补全已暂停，下次打开会继续": "Network unstable; automatic library backfill paused. It will continue on next open.",
  "亚麻": "Linen",
  "暖白": "Warm white",
  "金印": "Gold seal",
  "三栏": "Three columns",
  "大字报": "Poster board",
  // ============ 密码本 Password Vault ============
  "搜索平台 / 账号，或选「生成新密码」…": "Search platform / account, or pick “Generate password”…",
  "搜索密码条目或生成新密码": "Search password entries or generate a new password",
  "生成新密码": "Generate password",
  "按设置的长度与字符集随机生成": "Randomly generated using the configured length and character set",
  "Enter 生成": "Enter to generate",
  "Enter 复制": "Enter to copy",
  "(无账号)": "(No account)",
  "(无平台)": "(No platform)",
  "已显示前 {limit} 条（共 {total} 条命中），请输入关键词缩小范围": "Showing the first {limit} of {total} match(es); type a keyword to narrow down",
  "没有匹配的密码条目": "No matching password entries",
  "添加密码条目": "Add entry",
  "编辑密码条目": "Edit entry",
  "带 * 为必填 · 平台与账号密码不可为空": "Required fields marked * · platform, account and password cannot be empty",
  "平台 *": "Platform *",
  "账号 *": "Account *",
  "密码 *": "Password *",
  "链接（可选）": "Link (optional)",
  "登录账号 / 邮箱 / 手机号": "Login / email / phone",
  "密码": "Password",
  "显示密码": "Show password",
  "隐藏密码": "Hide password",
  "生成": "Generate",
  "备用信息…": "Extra info…",
  "编辑平台信息": "Edit platform",
  "改名/改链接将应用到该平台全部账号": "Renaming or changing the link applies to all accounts under this platform",
  "平台名 *": "Platform name *",
  "平台名不能为空": "Platform name cannot be empty",
  "账号和密码不能为空": "Account and password cannot be empty",
  "搜索平台、账号、备注…": "Search platform, account, note…",
  "选择一条记录": "Select an entry",
  "左侧列表选中后，这里显示完整详情与操作": "Select an entry on the left to see full details and actions here",
  "详情": "Details",
  "复制账号": "Copy account",
  "复制密码": "Copy password",
  "收藏": "Favorite",
  "取消收藏": "Unfavorite",
  "打开链接": "Open link",
  "删除密码条目": "Delete entry",
  "确定删除账号「{account}」吗？删除后可在通知中撤销。": "Delete account “{account}”? It can be undone from the notification.",
  "该条目无账号": "This entry has no account",
  "该条目无密码": "This entry has no password",
  "该条目没有链接": "This entry has no link",
  "账号已复制（60 秒后自动清空）": "Account copied (clipboard cleared in 60s)",
  "密码已复制（60 秒后自动清空）": "Password copied (clipboard cleared in 60s)",
  "复制失败，请手动复制": "Copy failed; please copy manually",
  "复制失败": "Copy failed",
  "操作失败：{msg}": "Operation failed: {msg}",
  "删除失败：{msg}": "Delete failed: {msg}",
  "撤销失败：{msg}": "Undo failed: {msg}",
  "已删除「{account}」": "“{account}” deleted",
  "已删除平台「{platform}」与 {n} 个账号": "Deleted platform “{platform}” and {n} account(s)",
  "复制最近账号": "Copy latest account",
  "复制最近密码": "Copy latest password",
  "最近账号已复制（60 秒后自动清空）": "Latest account copied (clipboard cleared in 60s)",
  "最近密码已复制（60 秒后自动清空）": "Latest password copied (clipboard cleared in 60s)",
  "在该平台新增账号": "Add account under this platform",
  "删除整个平台": "Delete entire platform",
  "将删除「{platform}」的 {count} 个账号，删除后可在通知中撤销。确定继续？": "This deletes {count} account(s) for “{platform}”; it can be undone from the notification. Continue?",
  "没有匹配的条目": "No matching entries",
  "换个关键词，或清空搜索": "Try another keyword, or clear the search",
  "换个关键词试试": "Try another keyword",
  "还没有收藏": "Nothing favorited yet",
  "点条目里的 ★ 收藏常用账号": "Tap the ★ on an entry to favorite commonly used accounts",
  "密码本还是空的": "The vault is empty",
  "点击右上角「添加密码」开始收录": "Tap “Add entry” in the top right to start",
  "点击右下角 + 添加第一条密码": "Tap the + in the bottom right to add your first entry",
  "添加第一条密码": "Add your first entry",
  "添加密码": "Add entry",
  "选择一条结果": "Select a result",
  "点击左侧结果查看详情": "Select a result on the left to view details",
  "选择一个平台": "Select a platform",
  "左侧选择平台后，这里显示其全部账号": "Select a platform on the left to see all its accounts here",
  "该平台暂无收藏账号": "No favorited accounts under this platform",
  "该平台暂无账号": "No accounts under this platform",
  "无链接": "No link",
  "创建于 {date}": "Created {date}",
  "+ 在该平台新增账号": "+ Add account under this platform",
  "+ 新增账号": "+ Add account",
  "编辑平台 · {platform}": "Edit platform · {platform}",
  "平台不能为空": "Platform cannot be empty",
  "已保存": "Saved",
  "平台信息已更新": "Platform info updated",
  "请先解锁密码本": "Unlock the vault first",
  "安全模式": "Security mode",
  "关闭密码本窗口立即自动上锁": "Lock automatically when the vault window closes",
  "安全模式：已自动上锁": "Security mode: locked automatically",
  "安全模式：15 分钟无操作，已自动上锁": "Security mode: locked after 15 minutes of inactivity",
  "口令条目": "Password entries",
  "密码本已上锁": "Password vault locked",
  "解锁后可查看平台与口令": "Unlock to view platforms and passwords",
  "解锁": "Unlock",
  "密码本已解锁": "Vault unlocked",
  "密码错误，{n} 秒后可重试": "Wrong password. Retry in {n} s",
  "尝试过于频繁，请再等 {n} 秒": "Too many attempts. Wait another {n} s",
  "清单疑似损坏": "Manifest may be corrupted",
  "密码本清单文件为空或无法解析（可能因写入中断/同步冲突损坏）。重设主密码将生成全新空清单，旧加密数据将永久无法恢复。确定重设吗？": "The vault manifest is empty or unparseable (it may be corrupted by an interrupted write or sync conflict). Resetting the master password creates a brand-new empty manifest, and the old encrypted data can never be recovered. Reset anyway?",
  "暂不重设": "Don't reset",
  "仍要重设": "Reset anyway",
  "已重设主密码（旧数据不可恢复）": "Master password reset (old data unrecoverable)",
  "重设失败：无法写入清单": "Reset failed: cannot write the manifest",
  "未重设：请先检查或备份数据文件": "Not reset: check or back up the data files first",
  "密码本初始化失败，请重试": "Vault initialization failed; please retry",
  "已生成并复制密码，60 秒后自动清空；解锁密码本时将自动弹出录入窗": "Password generated and copied; clipboard cleared in 60s. The entry dialog opens automatically when you unlock the vault.",
  "已生成并复制密码，60 秒后自动清空剪贴板": "Password generated and copied; clipboard cleared in 60s",
  "已复制「{platform}」{account}的密码，60 秒后自动清空": "Copied the password for “{platform}”{account}; clipboard cleared in 60s",
  "密码本已锁定": "Vault locked",
  "密码本本来就是锁着的": "The vault was already locked",
  "已生成新密码": "New password generated",
  "密码生成字符集": "Password character set",
  "密码生成长度": "Password length",
  "随机生成密码时使用的字符集": "Character set used for random passwords",
  "随机生成密码的字符个数": "Number of characters in a random password",
  "覆盖已填密码？": "Overwrite the entered password?",
  "密码框已有内容，生成新密码将替换它，替换后无法找回。": "The password field already has content; generating a new password will replace it, and it cannot be recovered.",
  "密码本数据损坏": "Vault data corrupted",
  "密码本数据解密失败": "Vault data decryption failed",
  "未解锁，无法加载数据": "Locked; cannot load data",
  "未解锁，无法保存数据": "Locked; cannot save data",
  "条目不存在": "Entry not found",
  "加载数据": "Loading data",
  "{n} 个平台": "{n} platform(s)",
  "{n} 个账号": "{n} account(s)",
  "{n} 条匹配": "{n} match(es)"
};

// src/i18n/en/cinema.ts
var EN_CINEMA = {
  // ---- 状态 / 类型 / 片单（常量键，展示处 t() 引用） ----
  "想看": "Want to watch",
  "在看": "Watching",
  "已看": "Watched",
  "首看": "First watch",
  "电影": "Film",
  "剧集": "TV series",
  "动漫": "Animation",
  "纪录片": "Documentary",
  "电视剧": "TV series",
  "动画": "Animation",
  "综艺": "Variety",
  "国产剧": "Chinese drama",
  "美剧": "US drama",
  "英剧": "UK drama",
  "德剧": "German drama",
  "日剧": "Japanese drama",
  "韩剧": "Korean drama",
  "哥伦比亚剧": "Colombian drama",
  "日漫": "Japanese anime",
  "国漫": "Chinese animation",
  "美漫": "US animation",
  "重映厅": "Rewatch shelf",
  "已存在同名影视": "A film with this name already exists",
  "{hint}，请换个名称": "{hint}; please pick another name",
  '名称含非法字符（\\ / : * ? " < > |）': 'Name contains illegal characters (\\ / : * ? " < > |)',
  // ---- 侧栏 / 视图骨架 ----
  "类 型": "Type",
  "状 态": "Status",
  "AI 荐片": "AI Recommendations",
  "观影分析": "Watching Analysis",
  "添加影片": "Add film",
  "导入片单": "Import list",
  "从豆瓣导入我的标记": "Import my Douban marks",
  "搜索片名、类型、导演、主演、影评…": "Search title, type, director, cast, review…",
  "清空搜索": "Clear search",
  "片 单": "Lists",
  "无匹配影片": "No matching films",
  "影片空空如也": "Your library is empty",
  "清空筛选": "Clear filters",
  "点右上「添加影片」开始记录": "Tap “Add film” in the top right to start tracking",
  "· {n} 部": "· {n}",
  // ---- 豆瓣队列 / 导入通知 ----
  "豆瓣风控拦截，以下影片本轮未抓到：{names}（重启 Obsidian（重载插件）后会自动重试）": "Blocked by Douban risk control; the following films were not fetched this round: {names} (Obsidian will retry after you restart the plugin)",
  "以下影片豆瓣信息获取失败：{names}（重启 Obsidian（重载插件）后会自动重试）": "Failed to fetch Douban info for: {names} (Obsidian will retry after you restart the plugin)",
  "已重新入队 {n} 部影片的豆瓣抓取": "Re-queued {n} films for Douban fetching",
  "没有可重试的影片": "No films left to retry",
  // ---- AI 荐片 ----
  "首轮候选在库较多，正在补充推荐…": "Many first-round picks are already in your library; fetching more…",
  "条目缺少片名，已跳过": "Entry missing a title; skipped",
  "推荐条目缺少片名，已跳过加入想看": "Recommendation missing a title; skipped from Want to watch",
  "{hint}，已跳过{tail}": "{hint}; skipped{tail}",
  "加入想看": " to Want to watch",
  "影视「{name}」已在库中": "“{name}” is already in your library",
  "已加入{status}：「{name}」": "Added to {status}: “{name}”",
  "加入{status}": "Add to {status}",
  "AI 分析失败：返回格式无法解析": "AI analysis failed: could not parse the response",
  "没有凑齐可推荐的库外新片，换一批再试": "Could not gather enough new films outside your library; try another batch",
  "AI 分析失败：{msg}": "AI analysis failed: {msg}",
  "AI 正在分析你的观影口味…": "AI is analyzing your taste…",
  "已分析 {n} 部观影历史，正在生成推荐…": "Analyzed {n} watched titles; generating recommendations…",
  "AI 正在分析同类影片…": "AI is analyzing similar films…",
  "已分析 {n} 部影视，正在生成同类推荐…": "Analyzed {n} titles; generating similar picks…",
  "正在生成推荐，请稍候": "Generating recommendations, please wait",
  "AI 分析失败": "AI analysis failed",
  "在豆瓣搜索": "Search on Douban",
  "已在库中": "In library",
  "＋ 想看": "＋ Want",
  "偏好：": "Taste: ",
  "换一批": "Another batch",
  "让 AI 读懂你的片库": "Let AI read your library",
  "基于你的评分、影评与偏好标签生成荐片，<br>结果可直接加入想看清单": "Recommendations based on your ratings, reviews and tags,<br>ready to add to your Want list",
  "开始推荐": "Start recommending",
  // ---- 设置面板 ----
  "午夜场": "Midnight",
  "夜幕": "Nightfall",
  "影视文件夹": "Films folder",
  "影院读取的影视文件夹，日记本也共用": "The films folder read by Cinema; the diary shares it",
  "豆瓣抓取的海报图片保存位置，留空跟随 Obsidian 的默认附件位置": "Where posters fetched from Douban are saved; leave empty to follow Obsidian’s default attachment location",
  "打开面板时列表按所选规则排序": "How the list is sorted when the panel opens",
  "最近观看": "Recently watched",
  "按评分": "By rating",
  "打开面板时选中的状态筛选": "Status filter selected when the panel opens",
  "按季合并": "Merge seasons",
  "同一部剧或纪录片的各季合并成一张卡片": "Merge seasons of the same series or documentary into one card",
  "影评写入笔记正文": "Write reviews into note body",
  "影评写进笔记正文标记区，可用 markdown 编辑": "Write reviews into the marked section of the note body, editable in Markdown",
  "是否把所有影片的影评放到笔记当中？当前有 {n} 篇可搬。": "Move all film reviews into the notes? {n} can be moved now.",
  "确认后批量写入正文的 <BZ-MOVIE> 标记区，属性里仍保留影评备份。": "On confirm, reviews are written in bulk to the <BZ-MOVIE> section of the body; the property backup is kept.",
  "确认打开": "Turn on",
  "正在写入影评，共 {n} 篇…": "Writing reviews, {n} in total…",
  "已把 {done} 篇影评写入笔记{failed}": "Wrote {done} reviews into notes{failed}",
  "，{n} 篇失败": ", {n} failed",
  "关闭影评写入笔记": "Turn off review writing",
  "当前有 {n} 篇笔记在正文放了影评。": "{n} notes currently have a review in the body.",
  "关掉后是否批量清除正文里的标记、只在属性中保留影评？正文里改过的内容会先并回属性，不会丢。": "When off, bulk-clear the marks from the body and keep only the property review? Edits made in the body are merged back to properties first; nothing is lost.",
  "确认关闭": "Turn off",
  "正在清除正文影评，共 {n} 篇…": "Clearing body reviews, {n} in total…",
  "已清除 {done} 篇正文影评{failed}": "Cleared {done} body reviews{failed}",
  // ---- 卡片 / 详情弹窗 ----
  "各季进度：共 {total} 季，已看 {watched}、在看 {watching}、未看 {empty}": "Season progress: {total} seasons — watched {watched}, watching {watching}, not started {empty}",
  "未评分": "Not rated",
  "{name}，{status}": "{name}, {status}",
  "共看过 {n} 刷": "Watched {n} times",
  "{n} 刷": "{n} times",
  "{ep} 集": "{ep} episodes",
  "豆 瓣 信 息": "DOUBAN INFO",
  "豆瓣链接": "Douban link",
  "热 门 短 评": "POPULAR REVIEWS",
  "展开全文（{n} 字）": "Expand full text ({n} chars)",
  "简 介": "SYNOPSIS",
  "重温 +1": "Rewatch +1",
  "找同类": "Find similar",
  "《{name}》第 {n} 刷": "“{name}” — watch #{n}",
  "这次的评分": "Rating this time",
  "记下这一刷": "Save this watch",
  "{n} 部{type}": "{n} {type}",
  "共 {n} 季": "{n} seasons",
  "观影 {date}": "Watched {date}",
  "名 称": "Name",
  "影视名称": "Film name",
  "评 分": "Rating",
  "影 评": "Review",
  "写点什么…": "Write something…",
  "编辑影视": "Edit film",
  "添加影视": "Add film",
  "解析": "Parse",
  "主演": "Cast",
  "制片国家/地区": "Region",
  "上映日期": "Release date",
  "季集": "Episodes",
  "豆瓣评分": "Douban rating",
  "豆瓣类型": "Douban type",
  "想 看 时 间": "Want date",
  "在 看 时 间": "Watching date",
  "已 看 时 间": "Watched date",
  // ---- 表单 / 状态日期校验 ----
  "请选择{status}日期": "Pick a {status} date",
  "请选择{status}时间": "Pick a {status} time",
  "{status}日期不能晚于今天": "The {status} date cannot be later than today",
  "今天的时间不能晚于现在": "Today’s time cannot be later than now",
  "原记录 {orig} → 改为 {cur}": "Was {orig} → now {cur}",
  "标记在看": "Mark Watching",
  "标记已看": "Mark Watched",
  "已把「{name}」标记为{status}": "Marked “{name}” as {status}",
  "，均分 {avg}": ", avg {avg}",
  "，已移出「{shelf}」": ", removed from “{shelf}”",
  "「{name}」记下第 {n} 刷（{date}，本次 {rating}{avg}）{shelf}": "“{name}” logged as watch #{n} ({date}, this time {rating}{avg}){shelf}",
  "「{name}」": "“{name}”",
  "{n} 部": "{n} films",
  "已把{who}归入「{list}」": "Added {who} to “{list}”",
  "已把{who}移出「{list}」": "Removed {who} from “{list}”",
  "已把「{name}」归入合集「{target}」": "Added “{name}” to collection “{target}”",
  "已把「{name}」移出合集": "Removed “{name}” from collection",
  "归入合集": "Add to collection",
  "库里还没有合集——同一部作品至少两季才会成卡": "No collections yet; a work needs at least two seasons to form a card",
  "（{n} 部成员同步更新）": "({n} members updated together)",
  "片单已改名：「{old}」→「{new}」{member}": "List renamed: “{old}” → “{new}”{member}",
  "片单「{name}」里的影片都已在影院中": "All films in list “{name}” are already in Cinema",
  "收录进影院": "Add to Cinema",
  "这 {n} 部收录后照常出现在影视视图里，片单保留": "These {n} films stay in the Films view after being added; the list remains",
  "收录": "Add",
  "片单「{name}」的 {n} 部已收录进影院（照常出现在影视视图里，片单保留）": "{n} films from list “{name}” were added to Cinema (they stay in the Films view; the list remains)",
  "片单「{name}」收录了 {done}/{n} 部，其余写盘失败": "Added {done}/{n} films from list “{name}”; the rest failed to save",
  "片单「{name}」里没有影片": "List “{name}” has no films",
  "移除片单": "Remove from list",
  "只在片单里的 {n} 部移入回收站，可在回收站恢复": "{n} films that exist only in the list move to Trash; recoverable there",
  "其余 {n} 部保留，只退出这个片单": "The other {n} films stay; they only leave this list",
  "这 {n} 部都只在片单里，移除后移入回收站，可在回收站恢复": "All {n} films exist only in this list; removing them moves them to Trash, recoverable there",
  "这 {n} 部都保留，移除后只退出这个片单": "All {n} films stay; after removal they only leave this list",
  "正在移除「{name}」，共 {n} 部…": "Removing “{name}”, {n} films…",
  "{n} 部留在影院": "{n} films stay in Cinema",
  "{n} 部移入回收站": "{n} films move to Trash",
  "片单「{name}」已移除：{parts}": "List “{name}” removed: {parts}",
  "片单「{name}」处理了 {done}/{n} 部，其余未能完成": "Processed {done}/{n} films from list “{name}”; the rest could not be completed",
  "片单改名": "Rename list",
  "新片单名，回车保存": "New list name; Enter to save",
  "片单名不能为空": "List name cannot be empty",
  "{hint}，请修改": "{hint}; please change it",
  "片单「{name}」已存在": "List “{name}” already exists",
  "改名": "Rename",
  "片单 · {n} 部": "List · {n} films",
  "改名片单": "Rename list",
  "还没有片单——下面建第一个": "No lists yet — create your first below",
  "归入片单": "Add to list",
  "新片单名，回车新建并归入": "New list name; Enter to create and add",
  "归入片单…": "Add to list…",
  "移出{list}": "Remove from {list}",
  "移出合集「{name}」": "Remove from collection “{name}”",
  "归入合集…": "Add to collection…",
  // ---- 豆瓣导入（我的标记 / 豆列） ----
  "这份豆瓣 Cookie 里没有登录信息（缺 dbcl2），重新从浏览器复制一份完整的再来": "This Douban cookie has no login info (missing dbcl2); copy a fresh full one from your browser",
  "先填豆瓣 Cookie 才能从豆瓣导入你的想看 / 在看 / 看过（浏览器登录后从 devtools 复制）": "Fill in your Douban cookie first to import your Want / Watching / Watched (log in in the browser and copy it from devtools)",
  "去设置": "Open Settings",
  "从豆瓣导入": "Import from Douban",
  "正在读取你的豆瓣标记…": "Reading your Douban marks…",
  "读取中…": "Reading…",
  "读取中": "Reading",
  "重新导入": "Re-import",
  "开始同步": "Start sync",
  "确认同步": "Confirm sync",
  "部": "films",
  "豆瓣会限流。": "Douban may rate-limit.",
  '海报和详情按 <span class="mine-hl">每 {gap} 秒 1 部</span> 补抓，避免被判定成爬虫。中途被拦会自动退避再试，条目不会丢。': 'Posters and details are fetched <span class="mine-hl">1 film every {gap} seconds</span> to avoid being flagged as a crawler. If blocked midway, it backs off and retries; entries are not lost.',
  "确认同步 {n} 部": "Sync {n} films",
  "正在同步": "Syncing",
  "建档": "Create",
  "海报与详情": "Posters & details",
  "暂停补抓": "Pause fetching",
  "已选 <b>{sel}</b>{lib}": "Selected <b>{sel}</b>{lib}",
  " · 本地已有 {lib} 部": " · {lib} already in library",
  "已选 {n}": "Selected {n}",
  "0 部": "0 films",
  "已选 <b>{n}</b> 部 · 新建 {n} 张卡{lib}": "Selected <b>{n}</b> films · {n} new cards{lib}",
  "· {lib} 部已在影院": "· {lib} already in Cinema",
  "还没有选片": "No films selected",
  "正在读取你的豆瓣标记… 已 <b>{n}</b> 部": "Reading your Douban marks… <b>{n}</b> so far",
  "缓存自 {when} · ": "Cached since {when} · ",
  "{when}共 <b>{n}</b> 部，其中 <b>{lib}</b> 部已在影院，不会重复导入": "{when}<b>{n}</b> total, <b>{lib}</b> already in Cinema and won’t be imported again",
  "一条都没抓到：Cookie 可能过期或被豆瓣风控拦截，去设置里换一份再试": "Nothing fetched: the cookie may have expired or been blocked by Douban; swap it in Settings and retry",
  "豆瓣一条都没抓到：Cookie 可能过期或被风控拦截": "Nothing fetched from Douban: the cookie may have expired or been rate-limited",
  "{n} 分钟": "{n} min",
  "{h} 小时 {m} 分": "{h} h {m} min",
  "完成": "Done",
  "未取到详情": "Details not fetched",
  "补全中": "Filling in",
  "等待": "Waiting",
  "同步完成": "Sync complete",
  "已把 <b>{total}</b> 部写进影院，其中 <b>{miss}</b> 部豆瓣没给到详情": "Added <b>{total}</b> films to Cinema; <b>{miss}</b> had no Douban details",
  "已把 <b>{total}</b> 部写进影院，海报与详情全部就位": "Added <b>{total}</b> films to Cinema; posters and details are all ready",
  "已把 <b>{total}</b> 部写进影院，海报与详情在后台补": "Added <b>{total}</b> films to Cinema; posters and details are filled in the background",
  "全部完成": "All done",
  "约 {eta} 补完": "~{eta} to finish",
  "剩 {n} 部 · 约 {eta}": "{n} left · ~{eta}",
  "继续补抓": "Continue fetching",
  "已暂停，队列还留着": "Paused; the queue is kept",
  "已同步 {n} 部到影院，海报与详情已补齐": "Synced {n} films to Cinema; posters and details are complete",
  "已同步 {n} 部到影院，海报与详情在后台补抓（约 {eta}）": "Synced {n} films to Cinema; posters and details are fetched in the background (~{eta})",
  "粘贴 wish 收藏页 / 豆列链接": "Paste a wishlist / Douban list link",
  "抓取片单": "Fetch list",
  "片单名（留空不归入）": "List name (leave empty to skip grouping)",
  "导入": "Import",
  "已在库": "In library",
  "新片": "New",
  "（其中 {n} 部已在库）": "({n} already in library)",
  "抓到 {n} 部{tail}": "Fetched {n} films{tail}",
  "抓取中… 已 {n} 部": "Fetching… {n} films",
  "抓取中…": "Fetching…",
  "豆列一条都没抓到：可能被豆瓣风控拦截或链接已失效，稍后再试": "Nothing from the list: it may be blocked by Douban or the link has expired; try again later",
  "一条都没抓到：个人收藏页需要登录态（设置里填豆瓣 Cookie）": "Nothing fetched: the personal favorites page requires a login (fill in the Douban cookie in Settings)",
  "这个链接没解析出条目，确认是豆瓣 wish 页或豆列链接": "No entries parsed from this link; make sure it’s a Douban wishlist or list link",
  "导入 {n} 部": "Import {n} films",
  "先贴一个豆瓣片单链接（movie.douban.com 下）": "Paste a Douban list link first (under movie.douban.com)",
  "导入中…": "Importing…",
  "，归入片单「{list}」（仅在片单中显示）": ", added to list “{list}” (shown only in the list)",
  "（仅在片单中显示，可右键「归入片单…」补归）": "(shown only in the list; right-click “Add to list…” to add it elsewhere)",
  "（{n} 部已在库保持不动）": "({n} already in library, left as-is)",
  "已从豆瓣片单导入 {n} 部到想看{skipped}{tail}，海报与信息后台补齐": "Imported {n} films from the Douban list to Want{skipped}{tail}; posters and info fill in the background",
  "片单里的片都已在库，没有新增": "All films in the list are already in library; nothing new",
  // ---- 条目动作 / 抽屉 ----
  "找不到笔记：{name}": "Note not found: {name}",
  "打开详情": "Open details",
  "移出重映厅": "Remove from Rewatch",
  "放入重映厅": "Add to Rewatch",
  "在豆瓣打开": "Open on Douban",
  "搜索·{kw}": "Search · {kw}",
  "片单·{filter}": "List · {filter}",
  "「{name}」全部 {n} 部": "All {n} films in “{name}”",
  "查看全部": "View all",
  "移出{shelf}": "Remove from {shelf}",
  "放入{shelf}": "Add to {shelf}",
  "展开全文": "Expand full text",
  "收起": "Collapse",
  "影院里还没有片子可抽": "Nothing in Cinema to draw",
  "抽到「{name}」": "Drew “{name}”",
  "想看清单空着，从全部影视里抽到「{name}」": "Want list is empty; drew “{name}” from all films",
  "关闭观影分析": "Close Watching Analysis",
  "影院还是空的——先添一部，这一页才有得放。": "Cinema is still empty — add a film first, and this page will have something to show.",
  "解析中": "Parsing",
  "请输入名称": "Please enter a name",
  "网络不畅，未能获取豆瓣信息": "Network issue; could not get Douban info",
  "豆瓣搜索被风控，稍后再试": "Douban search is rate-limited; try again later",
  "豆瓣没有找到这部影视": "This title was not found on Douban",
  "评分 {score}": "Rating {score}",
  "已添加「{name}」": "Added “{name}”",
  "已保存「{name}」": "Saved “{name}”",
  "删除影视": "Delete film",
  "将移入 Obsidian 回收站（.trash），可在回收站恢复": "It will move to the Obsidian Trash (.trash), where it can be restored",
  "删除失败：文件可能被占用，请重试": "Delete failed: the file may be in use; please retry",
  "暂无": "None",
  // ---- 年度观影志：时长 / 工具 ----
  "{d} 天 {h} 小时": "{d}d {h}h",
  "{m} 分钟": "{m} min",
  "{d}天{h}时": "{d}d {h}h",
  "{h}小时": "{h}h",
  // ---- 年度观影志：浮签（motions） ----
  "<b>{m}</b> 分钟 · 上下 12 分钟里有 {n} 部": "<b>{m}</b> min · {n} films within ±12 min",
  "<b>{s}</b> 分 · {n} 部": "<b>{s}</b> · {n} films",
  "<b>{s}</b> 分 · 我的 {m} 部 · 豆瓣 {d} 部": "<b>{s}</b> · mine {m} · Douban {d}",
  "{base} · {n} 集": "{base} · {n} eps",
  "{r} × {c} · {n} 部": "{r} × {c} · {n} films",
  // ---- 年度观影志：版式标签 ----
  "峰值年": "Peak year",
  "逐年": "Per year",
  "{m} 月 {d} 日": "{m}/{d}",
  "{n} 天": "{n} days",
  "最常落座": "Most frequent day",
  "周末": "Weekend",
  "工作日": "Weekday",
  "按观影日期落星期": "Weekday of the watched date",
  "最长连看": "Longest streak",
  "天": "days",
  "共 {n} 部": "{n} films total",
  "单日落笔之最": "Most films in one day",
  "…等 {n} 部": "…and {n} more",
  "把 {n} 部的片长加起来": "Total runtime of {n} films",
  "平均": "Average",
  "分钟": "min",
  "总计": "Total",
  "最短": "Shortest",
  "最长": "Longest",
  "片子出品的年份 · 1915 → 2026": "Release year · 1915 → 2026",
  "你看的年份 · 2015 → 2026": "Your watch year · 2015 → 2026",
  "最早看的片": "Oldest watched",
  "跨过的年头": "Years spanned",
  "出片最密的一年": "Most prolific year",
  "《{name}》 · {age} 年": "“{name}” · {age} yr",
  "{n} 年": "{n} yr",
  "平均片龄": "Average age",
  "最老的一部": "Oldest film",
  "当年上映": "Released this year",
  "十年以上": "10+ years",
  "《{name}》 {r} 分 · {y} 年": "“{name}” {r} · {y}",
  "打过分": "Rated",
  "9 分以上": "9+ rating",
  "最低": "Lowest",
  "我的评分": "My rating",
  "比豆瓣 {dir} <b>{diff}</b> 分": "vs Douban {dir} <b>{diff}</b>",
  "我": "Me",
  "豆": "Douban",
  "我的均分": "My average",
  "豆瓣均分": "Douban average",
  "眼光独到 · 我 ≥ 豆 +0.9": "Great taste · mine ≥ Douban +0.9",
  "看走了眼 · 豆 ≥ 我 +1.5": "Missed · Douban ≥ mine +1.5",
  "部 ≥ 9 分": "films rated 9+",
  "其余": "More",
  "座上常客": "Frequent guests",
  "集": "eps",
  "有集数": "With episodes",
  "集数合计": "Total episodes",
  "篇写下的字": "words written",
  "条热门短评": "popular reviews",
  "部影视": "films",
  "部已看": "watched",
  "片长合计": "Total runtime",
  "集剧集": "episodes",
  // ---- 年度观影志：星期 / 片长桶 / 片龄桶 / 幕名 ----
  "周一": "Mon",
  "周二": "Tue",
  "周三": "Wed",
  "周四": "Thu",
  "周五": "Fri",
  "周六": "Sat",
  "周日": "Sun",
  "≤59 分": "≤59 min",
  "60–89 分": "60–89 min",
  "90–119 分": "90–119 min",
  "120–149 分": "120–149 min",
  "≥150 分": "≥150 min",
  "当年": "This year",
  "1–3 年": "1–3 years",
  "4–10 年": "4–10 years",
  "≥10 年": "10+ years",
  "榜首": "Top",
  "榜眼": "Runner-up",
  "探花": "Third",
  "开卷": "Opening",
  "十二年": "Twelve years",
  "落笔的日子": "Days of watching",
  "星期节律": "Weekly rhythm",
  "连看与单日": "Streaks & single days",
  "片长画像": "Runtime profile",
  "长短两端": "Longest & shortest",
  "类型光谱": "Type spectrum",
  "类型流向": "Type flow",
  "出品印章": "Release stamps",
  "年代长河": "River of eras",
  "片龄横轴": "Film age axis",
  "与豆瓣对照": "Against Douban",
  "打分天平": "Rating balance",
  "榜首三部": "Top three",
  "高分墙": "High-score wall",
  "御用导演": "Go-to directors",
  "连映系列": "Connected series",
  "追剧深度": "Binge depth",
  "影评手记": "Review notes",
  "豆瓣短评": "Douban quotes",
  "口味矩阵": "Taste matrix",
  "落款": "Colophon",
  "更高": "higher",
  "更低": "lower",
  "同一部剧集、动漫或纪录片的多个季，在海报墙上合并成一张卡片，点进去才展开各季；「剧名：副标题」这类特别篇也归进卡里单独一段。它只改变海报墙怎么分组，不碰笔记、不改文件名、不动目录；关掉立刻恢复成每季一张卡，数据层面没有任何变化。": "Multiple seasons of the same series, animation or documentary merge into one card on the poster wall; opening it expands each season. Specials like “Show: Subtitle” are grouped into the card as their own section. It only changes how the poster wall is grouped; it does not touch notes, filenames or folders. Turning it off immediately restores one card per season; no data changes.",
  "打开后，影评会写进影片笔记正文的 <BZ-MOVIE> 标记区，位置在笔记顶部、海报上面，可以直接用 markdown 语法编辑；界面和正文两边改动会互相同步。属性里的影评仍留着做备份。打开和关闭都会先弹确认框：打开时统计可搬的篇数，关闭时统计正文已有影评的篇数，并问是否批量清除、只在属性保留。": "When on, reviews are written into the <BZ-MOVIE> section of the note body, at the top above the poster, and can be edited with Markdown; changes on either side stay in sync. The review in properties stays as a backup. Both on and off open a confirmation first: on counts reviews that can be moved, off counts reviews already in the body, and asks whether to bulk-clear them and keep only the property copy."
};

// src/i18n/en/clipbook.ts
var EN_CLIPBOOK = {
  // ── 通用 / 动作 ──
  "管理": "Manage",
  "搜索": "Search",
  "报告": "Report",
  // ── index.ts：未读全部标已读 ──
  "读不到未读流（news.json）": "Cannot read the unread stream (news.json)",
  "未读流已经空了": "The unread stream is already empty",
  "将把未读流里的 {n} 篇全部标为已读。": "Mark all {n} items in the unread stream as read.",
  "全部已读（{n} 篇）": "Mark all read ({n})",
  "已把 {n} 篇标为已读": "Marked {n} items as read",
  "已撤销：条目恢复未读": "Undone: item restored to unread",
  // ── file-sync.ts ──
  "剪藏本同步失败，数据可能不一致": "Clipbook sync failed; the data may be out of sync",
  // ── image-save.ts ──
  "图片下载失败或超时：{url}": "Image download failed or timed out: {url}",
  "还没定图片存哪：先在设置里配好剪藏文件夹": "No image folder yet: set the clipbook folder in Settings first",
  "不是可保存的图片地址": "Not a savable image URL",
  "图片已是本地数据，无需保存": "Image is already local data, no need to save",
  "图片已保存并替换进笔记": "Image saved and replaced in the note",
  "图片已保存，保存剪藏时一并换链": "Image saved; the link will be swapped in when the clip is saved",
  // ── save.ts ──
  "先定一下剪藏文件夹，剪下来的笔记才有地方放": "Set the clipbook folder first so clipped notes have somewhere to go",
  "标题为空": "Title is empty",
  "已保存：{title}": "Saved: {title}",
  "正在保存图片 1/{total}…": "Saving image 1/{total}…",
  "正在保存图片 {done}/{total}…": "Saving image {done}/{total}…",
  "，{n} 张失败保留外链": ", {n} failed; external links kept",
  "已本地化 {n} 张图片{reused}{partial}": "Localized {n} images{reused}{partial}",
  "（复用 {n} 张）": " (reused {n})",
  "{n} 张图片保存失败，正文保留原外链": "{n} images failed to save; external links kept in the body",
  "已存在同名剪藏": "A clip with the same name already exists",
  "「{file}」已存在": "「{file}」 already exists",
  "将覆盖现有摘要、标签与正文编辑": "Existing summary, tags and body edits will be overwritten",
  "另存为新剪藏": "Save as a new clip",
  "覆盖更新": "Overwrite and update",
  // ── report-ui.ts ──
  "读取阅读记录时出错，请重新打开；若反复出现请查看控制台": "Failed to read reading records; reopen the panel. If it keeps happening, check the console",
  "本周": "This week",
  "本月": "This month",
  "{period}还没读过": "Nothing read in {period} yet",
  "阅读记录还在，换个周期看看": "Reading records are still here; try another period",
  "阅读记录还不在这两个周期里": "No reading records in either period yet",
  "切到{period}看看": "Switch to {period}",
  "还没有阅读记录": "No reading records yet",
  "打开文章阅读满一分钟自动记录": "Reading an article for a full minute is recorded automatically",
  "去剪藏本读几篇": "Go read a few in the Clipbook",
  "正在统计剪藏阅读数据…": "Computing clipbook reading stats…",
  "正在计算统计数据…": "Calculating statistics…",
  "正在生成{label}…": "Generating {label}…",
  "剪藏阅读统计完成": "Clipbook reading statistics ready",
  // ── report-stats.ts ──
  "{h} 小时 {r} 分钟": "{h} h {r} min",
  "{h} 小时": "{h} h",
  "夜班": "Night shift",
  "晨班": "Morning shift",
  "午班": "Afternoon shift",
  "晚班": "Evening shift",
  "0-6 点": "0-6",
  "6-12 点": "6-12",
  "12-18 点": "12-18",
  "18-24 点": "18-24",
  // ── news-fetcher.ts ──
  "B站接口被风控，将自动重试，也可稍后手动抓取": "Bilibili API rate-limited; it will retry automatically, or you can fetch manually later",
  "已抓取，新增 {n} 篇文章": "Fetched {n} new article(s)",
  "已抓取，暂无新文章": "Fetched; no new articles",
  "去剪藏本": "Go to Clipbook",
  "抓取已在进行中，请稍候": "Fetch already in progress, please wait",
  "聚合讯抓取失败：{msg}，请稍后重试": "Feed fetch failed: {msg}. Please try again later",
  "聚合讯抓取部分失败：{parts}": "Partial fetch failure: {parts}",
  // ── news-sources-group.ts ──
  "RSS 订阅源": "RSS Feeds",
  "RSS 订阅管理": "RSS Subscription Management",
  "RSSHub 实例": "RSSHub Instance",
  "UP 主名单": "UP Creator List",
  "UP 主名单管理": "Manage UP Creators",
  "数据源开关": "Data source switch",
  "立即抓取": "Fetch now",
  "抓取": "Fetch",
  "新闻自动抓取的最小间隔": "Minimum interval between automatic news fetches",
  "抓取间隔": "Fetch interval",
  "果壳科学人": "Guokr",
  "抓取知乎日报每日文章": "Fetch daily articles from Zhihu Daily",
  "抓取果壳科学人最新文章": "Fetch latest articles from Guokr",
  "已跟踪 {n} 位 UP 主": "Following {n} UP creator(s)",
  "暂未跟踪任何 UP 主": "No UP creators followed yet",
  "B站抓取条数": "Bilibili posts per creator",
  "每位 UP 主抓取的动态条数上限": "Max posts fetched per UP creator",
  "文章保留天数": "Article retention days",
  "已读文章数据的保留天数": "Days to keep read article data",
  "还没有抓取过": "Not fetched yet",
  "上次抓取 {time}": "Last fetched {time}",
  "已订阅 {n} 个 RSS 源": "Subscribed to {n} RSS feed(s)",
  "暂未订阅任何 RSS 源": "No RSS feeds subscribed yet",
  "添加 UP 主": "Add UP creator",
  "粘贴链接或 UID": "Paste link or UID",
  "名单列表": "List",
  "暂无跟踪 UP 主，在上方粘贴主页链接或视频链接添加": "No UP creators followed yet; paste a profile or video link above to add one",
  "已移除 UP 主 {uid}": "Removed UP creator {uid}",
  "已移除 RSS 源 {name}": "Removed RSS feed {name}",
  "已添加 UP 主 {uid}": "Added UP creator {uid}",
  "网络读取 B站信息失败，请检查网络后重试": "Failed to read Bilibili info; check your network and retry",
  "无法识别 UID，请粘贴 space.bilibili.com 内的主页链接": "UID not recognized; paste a profile link from space.bilibili.com",
  "该 UP 主已在名单中": "This UP creator is already in the list",
  "网络读取 UP 主资料失败，抓取时会自动回填": "Failed to read UP creator profile; it will backfill automatically on fetch",
  "回填 UP 主资料": "Backfill UP creator profile",
  "添加 RSS 源": "Add RSS feed",
  "订阅列表": "Subscriptions",
  "暂无订阅源，在上方粘贴 RSS 地址添加，或切到「源库」页签挑选": "No feeds yet; paste an RSS URL above, or pick one from the Source Library tab",
  "无效的 RSS 地址，请粘贴 http/https 开头的订阅链接": "Invalid RSS URL; paste a subscription link starting with http/https",
  "该 RSS 源已在订阅列表中": "This RSS feed is already subscribed",
  "正在校验 RSS 地址…": "Validating RSS URL…",
  "试拉失败：地址不可达或不是有效的 RSS 源，未添加": "Test fetch failed: the URL is unreachable or not a valid RSS feed; not added",
  "已订阅 {name}": "Subscribed to {name}",
  "必填参数：{missing}": "Required parameters: {missing}",
  "请按模板顺序填写参数（可选参数只能连续省略尾段）": "Fill parameters in template order; optional parameters can only be omitted from the tail",
  "RSSHub 路由源订阅时使用的实例地址": "RSSHub instance URL used for routing feeds",
  "源库里 RSSHub 路由源订阅时使用的实例地址": "Instance URL used for RSSHub routing feeds in the Source Library",
  "移除 RSS 源 {name}": "Remove RSS feed {name}",
  "移除 UP 主 {uid}": "Remove UP creator {uid}",
  "实例：{instance}（可在设置 · 剪藏本 · 数据源里修改；公共实例部分路由可能拉不到，自建更稳）": "Instance: {instance} (changeable in Settings · Clipbook · Data sources; some routes may not work on public instances, a self-hosted instance is more stable)",
  "订阅地址预览": "Subscription URL preview",
  "参数值": "Parameter value",
  "{name}（可选）": "{name} (optional)",
  "试拉并订阅": "Test fetch & subscribe",
  "试拉中…": "Testing fetch…",
  "拼出的地址不合法，请检查参数值": "The assembled URL is invalid; check the parameter values",
  "试拉失败：参数可能不对，或该路由在当前实例上不可用": "Test fetch failed: parameters may be wrong, or this route is unavailable on the current instance",
  "仍要订阅": "Subscribe anyway",
  "订阅 RSSHub 路由 · {name}": "Subscribe RSSHub route · {name}",
  "订阅中…": "Subscribing…",
  "订阅": "Subscribe",
  "已订阅": "Subscribed",
  "填参数订阅": "Fill parameters",
  "无效的源地址，未能订阅": "Invalid feed URL, not subscribed",
  "订阅 {name}": "Subscribe to {name}",
  "路由 {via}，订阅地址按 RSSHub 实例「{instance}」拼出；公共实例对部分路由可能拉不到，自建实例更稳": "Route {via}; the subscription URL is built from RSSHub instance “{instance}”. Some routes may not work on public instances; a self-hosted instance is more stable",
  "源库尚未下载或未收录该路由，可粘贴完整订阅地址，或到「源库」页签挑选": "The Source Library is not downloaded or does not include this route; paste a full subscription URL or pick one from the Source Library tab",
  "下载源库": "Download Source Library",
  "下载中…": "Downloading…",
  "源库已就绪，共收录 {n} 个源": "Source Library ready: {n} feeds in total",
  "源库还没下载。下载后可按分类浏览、搜索并一键订阅上千个中文 RSS 源（数据来自社区维护的开源清单）。": "The Source Library is not downloaded yet. Once downloaded, browse by category, search and subscribe to thousands of Chinese RSS feeds (data from a community-maintained open list).",
  "共 {n} 个源": "{n} feeds",
  "命中 {n} / {total} 个源": "{n} / {total} feeds matched",
  "没有匹配的源，换个关键词或分类试试": "No feeds match; try another keyword or category",
  "仅显示前 {n} 条，请搜索或选分类缩小范围": "Showing only the first {n}; search or pick a category to narrow down",
  "已收录 {n} 个源 · {cats} 个分类 · 更新于 {date}": "{n} feeds · {cats} categories · updated {date}",
  "来源：{sources}": "Sources: {sources}",
  "搜索名称、域名、标签或路由…": "Search name, domain, tag or route…",
  "我的订阅": "My subscriptions",
  "源库": "Source Library",
  "news.json 不可读或已损坏": "news.json unreadable or corrupted",
  "已更新 {n} 条 RSSHub 路由订阅的实例地址": "Updated instance URL for {n} RSSHub route subscription(s)",
  // ── render.ts（纯层） ──
  "SITE 站点": "SITE Sources",
  "检索标题、摘要、站点、来源…": "Search title, summary, site, source…",
  "清除检索": "Clear search",
  "存为剪藏": "Save as clip",
  "返回 ›": "Back ›",
  "在读": "Reading",
  "已读": "Read",
  "已收": "Clipped",
  "未读": "Unread",
  "今日已读": "Read today",
  "篇": "articles",
  "我读了什么": "What I read",
  "不到 1 分钟": "Less than 1 min",
  "{label} <b>{n}</b> 篇": "{label} <b>{n}</b> articles",
  "↓ 读下一则": "↓ Read next",
  "全部标为已读": "Mark all as read",
  "全部标为已读（{n} 篇）": "Mark all as read ({n})",
  "{n} 未读": "{n} unread",
  "{n} 已读": "{n} read",
  "{n} 已收": "{n} clipped",
  "统计周期": "Period",
  "统计概览": "Overview",
  "来源分布": "Source breakdown",
  "阅读时段": "Reading hours",
  "报库盘点": "Library review",
  "打开该篇回看": "Open to reread",
  "最投入的一天": "Most dedicated day",
  "已读篇数": "Articles read",
  "总时长": "Total time",
  "活跃天数": "Active days",
  "连续天数": "Streak days",
  "读得最久": "Longest reads",
  "本期暂无来源数据": "No source data in this period",
  "{n} 篇 · {min}": "{n} articles · {min}",
  "{h} 点 · {min}": "{h}:00 · {min}",
  "{label} · {min}": "{label} · {min}",
  "{h} 点前后（{shift}）": "Around {h}:00 ({shift})",
  "工班盘点": "Shift breakdown",
  "全天 24 小时": "24 hours",
  "每根柱 = 该小时的阅读分钟 · 阅读高峰在 {peak}": "Each bar = minutes read in that hour · peak at {peak}",
  "{label} · 收 {n} 篇": "{label} · {n} clipped",
  "压库": "Backlog",
  "压了 {n} 天": "sitting {n} days",
  "报库盘点 · 建库以来": "Library review · since inception",
  "在流篇数": "In-stream items",
  "待读": "To read",
  "已读率": "Read rate",
  "近 14 天收录节奏": "Last 14 days intake",
  "每天收进来的新剪报 · 单日最多收 {n} 篇": "New clips arriving daily · peak {n} in one day",
  "在流来源": "In-stream sources",
  "读得最久 · Top 5": "Longest reads · Top 5",
  // ── ui.ts ──
  "正在装载剪藏…": "Loading clipbook…",
  "news.json 损坏（原文件已保留）": "news.json corrupted (original file kept)",
  "剪藏本数据读取": "Clipbook data read",
  "剪藏本数据读取失败：{reason}": "Failed to read clipbook data: {reason}",
  "第 {n} 期": "Issue {n}",
  "全部未读": "All unread",
  "把「{label}」的 {n} 篇未读标为已读": "Mark {n} unread item(s) from “{label}” as read",
  "将把「{label}」的 {n} 篇未读全部标为已读。": "Mark all {n} unread item(s) from “{label}” as read.",
  "这个源暂无内容": "Nothing in this source yet",
  "已抓到 {n} 篇，都处理过了": "Fetched {n} item(s), all handled",
  "读完的和收进剪藏本的条目不会留在未读里。": "Read and clipped items no longer stay in the unread stream.",
  "订阅地址：{url}。拉不到多是 RSSHub 实例限流或不可达，可在 设置 · 剪藏本 · 数据源 换自建实例。": "Feed URL: {url}. Fetch failure is usually RSSHub instance rate-limiting or unreachable; switch to a self-hosted instance in Settings · Clipbook · Data sources.",
  "已订阅 {n} 个 RSS 源，但一篇都没抓到。公共 RSSHub 实例限流或不可达时就是这样，可在 设置 · 剪藏本 · 数据源 换自建实例。": "Subscribed to {n} RSS feed(s), but no articles fetched yet. This happens when public RSSHub instances are rate-limited or unreachable; switch to a self-hosted instance in Settings · Clipbook · Data sources.",
  "已订阅，还没抓到文章": "Subscribed, no articles fetched yet",
  "查无此条": "No match",
  "剪藏本为空": "Clipbook is empty",
  "打开剪藏笔记": "Open clipped note",
  "复制双链": "Copy link",
  "复制双链引用": "Copy backlink reference",
  "双链已复制": "Backlink copied",
  "复制原文链接": "Copy original link",
  "原文链接已复制": "Original link copied",
  "重新生成摘要": "Regenerate summary",
  "AI 重新生成该剪藏的摘要与标签，不改动已有标题": "Regenerate AI summary and tags for this clip; existing title is kept",
  "删除剪藏笔记": "Delete clipped note",
  "保存到剪藏本": "Save to Clipbook",
  "保存为正式剪藏": "Save as a permanent clip",
  "标记为已读": "Mark as read",
  "不再出现在收件流": "Will no longer appear in the inbox stream",
  "从收件流删除": "Remove from inbox stream",
  "从列表挑一篇，在这里读": "Pick an item from the list to read here",
  "（笔记暂无正文）": "(Note has no body)",
  "正在读取剪藏正文…": "Reading clipped body…",
  "正文已清空（已处理条目）": "Body cleared (handled item)",
  "正文已清空": "Body cleared",
  "正文读取失败，可打开笔记查看": "Failed to read body; open the note to view",
  "标记已读": "Mark read",
  "已将「{title}」标为已读": "Marked “{title}” as read",
  "删除条目": "Delete item",
  "已删除条目「{title}」": "Deleted item “{title}”",
  "已撤销删除：条目已恢复": "Undone: item restored",
  "已删除剪藏「{title}」（已移入 Obsidian 回收站）": "Deleted clip “{title}” (moved to Obsidian trash)",
  "删除剪藏": "Delete clip",
  "已撤销删除：剪藏已恢复": "Undone: clip restored",
  "撤销失败：原路径已存在同名文件": "Undo failed: a file with the same name already exists at the original path",
  "撤销失败：{msg}，请重试": "Undo failed: {msg}. Please retry",
  "复制": "Copy",
  "暂无剪藏内容": "No clipbook content",
  "{site} · 目录": "{site} · TOC",
  "已存": "Saved",
  "第 {cur} 则 / {total}": "{cur} of {total}",
  "存为名词": "Save as term",
  "存为知识盒名词，并在此处留下锚定双链": "Save as a knowledge-box term and leave an anchored backlink here",
  "存为段落": "Save as passage",
  "存为知识盒段落，并在此处留下锚定双链": "Save as a knowledge-box passage and leave an anchored backlink here",
  "存为图版": "Save as plate",
  "存为知识盒图版（读图成文）": "Save as a knowledge-box plate (image to text)",
  "下载图片到剪藏图片文件夹": "Download image to the clipbook image folder",
  "保存图片": "Save image",
  "知识盒模块加载失败": "Knowledge-box module failed to load",
  "知识盒尚未支持划词录入，请更新插件": "Knowledge-box does not support text selection entry yet; update the plugin",
  "知识盒尚未支持图版录入，请更新插件": "Knowledge-box does not support plate entry yet; update the plugin",
  "锚定写入": "Anchor write",
  "图片保存失败，请检查网络后重试": "Image save failed; check your network and retry",
  "复制图片链接": "Copy image link",
  "图片读取失败，无法生成图版": "Failed to read image; cannot create plate",
  "图版来源登记": "Register plate source",
  "若有帮助，记得一键三连": "If it helps, feel free to like, coin and share",
  "看视频": "Watch video",
  "新闻纸": "Newsprint",
  "阅读字号": "Reading font size",
  "桌面阅读面正文字号": "Body font size for the desktop reading pane",
  "小": "Small",
  "大": "Large",
  "存放网页剪藏文章的文件夹": "Folder for clipped web articles",
  "网页图片的保存文件夹，留空跟随 Obsidian 的默认附件位置": "Folder for saved web images; leave empty to follow Obsidian’s default attachment location",
  "新剪藏的文章自动生成 AI 摘要": "Automatically generate an AI summary for new clips",
  "摘要长度": "Summary length",
  "控制生成的摘要详略程度": "How detailed the generated summary is",
  "简短（50-100 字）": "Short (50–100 words)",
  "标准（150-250 字）": "Standard (150–250 words)",
  "详细（300-400 字）": "Detailed (300–400 words)",
  "生成标签": "Generate tags",
  "为剪藏生成中文标签": "Generate Chinese tags for clips",
  "标签数量": "Tag count",
  "生成的标签个数写成区间，如 3-6": "Tag count as a range, e.g. 3-6",
  "AI 标题改名": "AI title rename",
  "摘要生成后把笔记文件名换成 AI 给的标题": "Rename the note file to the AI-generated title after summary",
  "摘要时机": "Summary timing",
  "生成剪藏摘要的时机": "When to generate clip summaries",
  "保存后立刻": "Immediately after saving",
  "懒触发（打开时）": "Lazy (on open)",
  "笔记内摘要卡": "In-note summary card",
  "AI 摘要写回后在笔记正文顶部生成摘要卡": "Add a summary card at the top of the note body after the AI summary is written",
  "数据源": "Data source",
  "剪藏本设置": "Clipbook Settings",
  // ── press/index.ts ──
  "关闭读报特刊": "Close the reading digest",
  // ── press/data.ts ──
  "今天 {h} 点": "Today {h}:00",
  // ── press/view.ts ──
  "最深一段": "Deepest stretch",
  "不歇气": "straight through",
  "读报特刊 · 建库以来": "Reading digest · since inception",
  "本期速览": "This issue at a glance",
  "总阅读时长": "Total reading time",
  "工班钟 · 什么时刻在读": "Shift clock · when you read",
  "{h} 点": "{h}:00",
  "还没读过": "Nothing read yet",
  "消息源榜 · 谁在供版": "Source ranking · who feeds you",
  "橙条 = 阅读分钟 · 细条 = 供版篇数": "Orange bar = minutes read · thin bar = articles supplied",
  "王牌": "Ace",
  "号外 · 最近在读": "Extra · currently reading",
  "今晨已读 {n} 分钟 · 共 {s} 段": "Read {n} min this morning · {s} session(s)",
  "今晨还没开张": "No reading yet this morning",
  "收录节奏 · 近 14 天": "Intake · last 14 days",
  "报库数据暂缺": "Library data unavailable",
  "驻留日历 · 近 56 天": "Stay calendar · last 56 days",
  "班次 × 来源 · 谁在哪一班供版": "Shift × source · who feeds which shift",
  "关键词 · 你读的标题里什么最多": "Keywords · what appears most in your titles",
  "报库数据暂缺——news.json 没读到，这一页先欠着。": "Library data unavailable — news.json not read; this page is deferred.",
  "压库专页 · 压得最久的三份": "Backlog · three longest-sitting items",
  "没有压库的待读——报库很干净。": "No backlogged to-read — the library is clean.",
  "未读版图 · 待读都在谁家": "Unread map · where the to-read items are",
  "总账 · 这间报馆一共": "Ledger · totals for this newsroom",
  "累计已读": "Cumulative read",
  "在流待读": "In-stream to read",
  "剪藏入册": "Clipped to registry",
  "平均每天读报": "Avg. reads per day",
  "篇 / 天": "articles / day",
  "总账缺页——news.stats 没读到。": "Ledger missing — news.stats not read.",
  "幕目录": "Scene index",
  "开印": "First Print",
  "速览": "Overview",
  "工班钟": "Shift Clock",
  "热力带": "Heat Band",
  "消息源榜": "Source Ranking",
  "号外": "Extra",
  "收录节奏": "Intake Pace",
  "驻留日历": "Stay Calendar",
  "班次×来源": "Shift × Source",
  "关键词": "Keywords",
  "压库专页": "Backlog Page",
  "未读版图": "Unread Map",
  "总账": "Ledger",
  "夜班 0-6": "Night 0-6",
  "晨班 6-12": "Morning 6-12",
  "午班 12-18": "Afternoon 12-18",
  "晚班 18-24": "Evening 18-24",
  "压了 {n} 天的报": "sitting {n} days",
  "{n} 篇": "{n} articles",
  // ── press/motions.ts ──
  "{h} 小时 {r} 分": "{h} h {r} min",
  "{h} 点 · {min}（{shift}）": "{h}:00 · {min} ({shift})",
  "{label} {c} 点 · {min}": "{label} {c}:00 · {min}",
  "没翻报": "No reading",
  "连 续 天 数": "Streak days",
  "{name} · {min}（夜 {n0} / 晨 {n1} / 午 {n2} / 晚 {n3}）": "{name} · {min} (Night {n0} / Morning {n1} / Afternoon {n2} / Evening {n3})",
  "文章目录": "Contents",
  "立刻跑一轮抓取，不必等抓取间隔到点。范围是所有启用的源：知乎日报、果壳，以及名单非空的 B 站与 RSS——名单为空的源直接跳过。四个源并行抓，已经在抓的时候再点会提示稍候。这一步只发 HTTP 请求、不调 AI，不产生费用；被风控或抓取失败会弹通知，不静默。": "Run one fetch now, without waiting for the fetch interval. Scope: all enabled sources — Zhihu Daily, Guokr, and Bilibili/RSS with non-empty lists; sources with empty lists are skipped directly. The four sources fetch in parallel; clicking again while fetching prompts you to wait. This step only sends HTTP requests, calls no AI and incurs no cost; rate-limiting or fetch failures raise a notice instead of failing silently.",
  "要跟进的 B 站 UP 主名单，点「管理」增删，行描述里显示当前条数。名单为空时 B 站这一路直接跳过，不算报错，只是不抓。抓取时按名单逐个 UP 主翻最近投稿，每位抓多少条由下面的「B站抓取条数」决定。": "The Bilibili UP creators to follow. Click “Manage” to add or remove; the row description shows the current count. When the list is empty, the Bilibili route is skipped without error. During fetching, recent posts are pulled per UP creator in the list; how many posts per creator is set by “Bilibili posts per creator” below.",
  "RSS 订阅列表，点「管理」增删，行描述里显示当前条数。名单为空时 RSS 这一路整个跳过，不报错。抓回来的文章走与其它源统一的入库流程：默认进未读流，要不要立刻生成摘要由上方的「自动摘要」设置决定。": "RSS subscription list. Click “Manage” to add or remove; the row description shows the current count. When the list is empty, the RSS route is skipped entirely without error. Fetched articles go through the same intake flow as other sources: they default to the unread stream; whether a summary is generated immediately follows the “Auto summary” setting above.",
  "新入库的剪藏文章自动跑一遍 AI 摘要，每篇消耗一次 LLM 调用。关掉之后，摘要长度、生成标签、标签数量、摘要时机这几行会一起收起来（它们只在这个开关打开时才有意义）。已有摘要不受影响，之后再想要摘要得在文章里手动触发；它只管新进来的文章。": "New clipped articles get an AI summary automatically; each one uses one LLM call. When this is off, summary length, tag generation, tag count and timing rows collapse together (they only apply while this switch is on). Existing summaries are unaffected; ask for a summary manually in an article later. This only applies to newly arriving articles.",
  "关掉后保留剪藏时的原文件名：AI 只补摘要和标签，不生成标题、也不改名。已经改过名的笔记不受影响，要还原得手动改回去。": "When off, keep the original clipped filename: AI only adds summary and tags, no title or rename. Already renamed notes are unaffected; restore the name manually if needed.",
  "immediate＝保存后立刻跑摘要；lazy＝懒触发，打开文章时才跑。前者进库即消耗一次 LLM 调用（批量导入就是 N 次），后者推迟到真正打开时。": "immediate = generate right after saving; lazy = generate lazily when the article is opened. The former uses one LLM call on intake (N calls for bulk import); the latter delays it until the article is actually opened.",
  "摘要卡是 Obsidian 原生的提示块（不是插件渲染），打开笔记一眼能看到摘要和标签，不依赖任何插件。关掉之后摘要只留在笔记属性里，正文保持纯正文。只有 AI 摘要真正生成出来才写——AI 没配好或生成失败，正文不会留一张空卡。": "The summary card is a native Obsidian callout (not plugin-rendered); the summary and tags are visible at a glance without depending on any plugin. When off, the summary stays only in note properties; the body stays plain text. Only written when an AI summary is actually generated; if AI is not configured or generation fails, no empty card is left in the body."
};

// src/i18n/en/knowledge.ts
var EN_KNOWLEDGE = {
  // ── 面板 / 分区标题 ──
  "知 识 盒": "Knowledge Box",
  "部壹 · 文献": "Part 1 · Literature",
  "部贰 · 卡片": "Part 2 · Cards",
  "部叁 · 主题": "Part 3 · Topics",
  "主 题": "Topic",
  "卡 片": "Card",
  "影 像": "Video",
  "历 史": "History",
  "关 联": "Links",
  "来 源": "Source",
  "同 领 域": "Same domain",
  "其 他": "Other",
  "挂 到 笔 记": "Link to note",
  "挂 到 这 篇": "Link to this note",
  "词条": "Entries",
  "主 卡": "Main card",
  // ── 条目类型 / 形态 / 来源徽标 ──
  "名词": "Term",
  "段落": "Passage",
  "图版": "Plate",
  "影像": "Video",
  "音声": "Audio",
  "图片": "Image",
  "视频": "Video",
  "文献": "Literature",
  "卡片": "Card",
  "主题笔记": "Topic note",
  "文献笔记": "Literature note",
  "整篇": "Whole note",
  "主卡": "Main card",
  "双链": "Wikilink",
  "关联": "Relation",
  "手动": "Manual",
  "AI 建议": "AI suggestion",
  "外 部": "External",
  "原 文": "Source",
  "内 部": "Internal",
  "视频与音声": "Video & audio",
  "段音声": "audio clip",
  "个视频": "videos",
  "张图片": "images",
  " 个": " ",
  "{n} 个视频": "{n} videos",
  "{n} 张图片": "{n} images",
  // ── 设置项：目录与分类 ──
  "目录与分类": "Folders & categories",
  "文献笔记所在文件夹，部壹扫描这里": "Folder holding literature notes; Part 1 scans here",
  "图版图片文件夹": "Plate image folder",
  "图版图片保存位置，留空跟随 Obsidian 附件位置，再退回卡片文件夹下的 assets": "Where plate images are saved; blank follows the Obsidian attachment folder, falling back to assets under the card folder",
  "视频文件夹": "Video folder",
  "影像音声保存位置，留空跟随附件目录，否则进卡片文件夹 media": "Where videos and audio are saved; blank follows the attachment folder, otherwise media under the card folder",
  "卡片文件夹": "Card folder",
  "自己写的卡片笔记所在文件夹，图版与视频留空时会跟随它": "Folder of your own card notes; plates and videos fall back to it when blank",
  "主题文件夹": "Topic folder",
  "主题笔记所在文件夹": "Folder holding topic notes",
  "领域词表": "Domain list",
  "逗号分隔的领域词表": "Comma-separated list of domains",
  "物理,医学,计算机,经济…": "Physics, Medicine, CS, Economics…",
  "领域名；留空 = 未分类": "Domain name; blank = Uncategorized",
  // ── 设置项：自动关联 ──
  "自动关联": "Auto-relations",
  "笔记改动后自动建关联": "Auto-create relations after note edits",
  "单篇候选数量 TopK": "Top-K candidates per note",
  "每篇笔记的近邻候选数": "Number of nearby candidates per note",
  "每篇关联上限": "Max relations per note",
  "0 表示不限量，由 AI 裁判自行决定": "0 = no limit; the AI judge decides",
  "候选相似度下限": "Candidate similarity floor",
  "送 AI 裁判的相似度下限，0 不过滤": "Similarity floor for the AI judge; 0 = no filtering",
  "完成通知": "Completion notice",
  "处理完成后通知提醒": "Notify when processing finishes",
  "失效关联自动清理": "Auto-clean orphaned links",
  "自动清理失效关联": "Auto-clean orphaned relations",
  "已有关联不再建链": "Skip notes that already have relations",
  "笔记已有关联时自动跳过处理": "Skip notes that already have relations",
  "笔记自动分段": "Auto-paragraph notes",
  "转写正文按句子分自然段，不改字，旧笔记不回改": "Split transcribed body into paragraphs by sentences; wording unchanged, old notes are not rewritten",
  "详细进度提示": "Detailed progress",
  "显示当前步骤与耗时": "Show current step and elapsed time",
  "保留视频原件": "Keep original video",
  "转文献后保留视频文件": "Keep video file after conversion",
  "下载清晰度": "Download quality",
  "下载视频的清晰度": "Quality for downloading videos",
  "视频压缩": "Video compression",
  "转文字前压缩视频": "Compress video before transcription",
  "压缩质量 CRF": "Compression quality (CRF)",
  "压缩画质，越小越高": "Lower CRF = higher quality",
  "遇错即停": "Stop on error",
  "失败即停止批量处理": "Stop batch on first failure",
  // ── 设置项：维护 ──
  "维护": "Maintenance",
  "挂载建议": "Mount suggestions",
  "打开挂载树时自动生成建议": "Auto-generate suggestions when opening the mount tree",
  "清空建议缓存": "Clear suggestion cache",
  "清空建议的候选与缓存": "Clear suggestion candidates and cache",
  // ── 录入面板：名词 / 段落 / 图版 ──
  "重新生成": "Regenerate",
  "确认写入": "Confirm write",
  "术语": "Term",
  "领域": "Domain",
  "来源": "Source",
  "图注（可选）": "Caption (optional)",
  "剪辑": "Clip",
  "清晰度": "Quality",
  "整片": "Whole clip",
  "分P": "Part",
  "粘贴一段文字…": "Paste some text…",
  "粘贴链接，或写库内笔记名": "Paste a link, or a note name in the vault",
  "笔记名或路径，如 日记/2026-10-26": "Note name or path, e.g. Diary/2026-10-26",
  "拖入图片，或 Ctrl+V 粘贴截图": "Drag in images, or paste a screenshot with Ctrl+V",
  "拖入图片，或 Ctrl+V 粘贴截图（可多张）": "Drag in images, or paste screenshots with Ctrl+V (multiple allowed)",
  "一次最多放 {max} 张图": "At most {max} images at a time",
  "只支持 PNG / JPEG / GIF / WebP 图片": "Only PNG / JPEG / GIF / WebP images are supported",
  "读取图片失败": "Failed to read image",
  "图片不可用": "Image unavailable",
  "图片已丢失，请重新拖入": "Images are gone; drag them in again",
  "请先拖入或粘贴图片": "Drag or paste images in first",
  "请先点击「生成」获取预览": "Tap Generate first to get a preview",
  "标题不能为空": "Title cannot be empty",
  "请输入名词": "Enter a term",
  "请粘贴要整理的段落": "Paste the passage to organize",
  "已存在同名文献笔记：{name}": "A literature note with this name already exists: {name}",
  "生成中断：已保留收到的内容，请重新生成后再写入": "Generation interrupted: received content kept; regenerate before writing",
  "生成中断：请重新生成后再写入": "Generation interrupted; regenerate before writing",
  "生成失败：{msg}": "Generation failed: {msg}",
  "写入中…": "Writing…",
  "写入失败：{message}": "Write failed: {message}",
  "笔记已写入，但关联写入失败": "Note written, but relations failed to write",
  "已生成名词文献笔记：{term}": "Term literature note generated: {term}",
  "已生成段落文献笔记：{title}": "Passage literature note generated: {title}",
  "已生成图版文献笔记：{title}": "Plate literature note generated: {title}",
  "已生成文献笔记": "Literature note generated",
  "请先打开一个笔记": "Open a note first",
  "这条笔记里没有视频或图片可挂": "This note has no video or image to link",
  "这篇笔记已经不在库里了": "This note is no longer in the vault",
  "找不到这篇笔记：{target}": "Note not found: {target}",
  "认不出这是链接还是笔记名": "Cannot tell whether this is a link or a note name",
  "再挂一次会就地更新那一块": "Re-linking updates that block in place",
  "原有内容不动": "Original content stays intact",
  // ── 录入面板：影像任务 ──
  "新增影像": "Add video",
  "编辑任务": "Edit task",
  "换文件": "Replace file",
  "UP 主": "UP uploader",
  "UP主": "UP uploader",
  "选择视频或音声": "Select a video or audio file",
  "从本机选视频或音声文件（只支持桌面端）": "Pick a video or audio file from this device (desktop only)",
  "本机导入只支持桌面端": "Local import is desktop-only",
  "不认识的文件类型：{name}": "Unrecognized file type: {name}",
  "找不到这个文件，可能已被移动或删除": "File not found; it may have been moved or deleted",
  "解析中…": "Resolving…",
  "解析中，请稍候": "Resolving, please wait…",
  "解析失败：拿不到视频信息（网络不可达 / 视频被删 / 非 B 站链接）——可手动填写分 P 与时间范围": "Resolve failed: could not get video info (network unreachable / video deleted / not a Bilibili link) — you can enter the part and time range manually",
  "全局 {gv}P 在该视频不可用，已选最高可用 {h}P": "Global {gv}P is unavailable for this video; the highest available {h}P was selected",
  "时间格式看不懂：支持 12.2 / 12-2 / 1:30:05 等，单个数字按分钟算": "Unrecognized time format: use 12.2 / 12-2 / 1:30:05 etc.; a bare number is treated as minutes",
  "开始与结束时间需成对填写": "Start and end times must be provided together",
  "结束时间需大于开始时间": "End time must be after the start time",
  "分P 应为正整数（留空 = 第 1 P）": "Part must be a positive integer (leave blank = Part 1)",
  "请填写视频链接或 BV 号": "Enter a video link or BV number",
  "任务已更新": "Task updated",
  "已加入影像处理队列": "Added to the video processing queue",
  "保存失败：{err}": "Save failed: {err}",
  "下载工具未安装：到「设置 → 通用 → 外部工具」里下载「知识盒工具包」后重试": "Download tool not installed: download the Knowledge Box toolkit in Settings → General → External Tools, then retry",
  "视频处理工具（ffmpeg）不可用：检查电脑是否已安装，或设置里的「ffmpeg 路径」": "Video processor (ffmpeg) unavailable: check that it is installed, or the ffmpeg path in Settings",
  "视频探测工具（ffprobe）不可用：检查电脑是否已安装，或设置里的「ffprobe 路径」": "Video probe (ffprobe) unavailable: check that it is installed, or the ffprobe path in Settings",
  "语音转写失败：faster-whisper 未安装，请在目标 Python 中运行 pip install faster-whisper": "Transcription failed: faster-whisper is not installed; run pip install faster-whisper in the target Python",
  "语音转写失败：未找到 Python——设置里「Python 路径」填 python（一般装了 Python 即可），或运行 where python 查绝对路径填入": "Transcription failed: Python not found — set the Python path in Settings to python (usually works once Python is installed), or run where python and paste the absolute path",
  "语音转写失败：检查设置里的「Python 路径」与「Whisper 模型」": "Transcription failed: check the Python path and Whisper model in Settings",
  "语音转写未配置：知识盒设置「Python 路径」填 python 即可（一般装了 Python 就能用，走系统 PATH），或填绝对路径（Windows 在命令提示符运行 where python 可查）": "Transcription not configured: set the Python path to python in Knowledge Box Settings (usually works after installing Python, via system PATH), or an absolute path (on Windows, run where python in Command Prompt to find it)",
  "转写稿缺失：视频处理步骤未完成，可重试": "Transcript missing: video processing did not finish; you can retry",
  "转录文件读取失败": "Failed to read transcription file",
  "转写结果为空，没有识别出一个字。多半是 SenseVoice 的依赖没装齐：缺 torchaudio 或 kaldi-native-fbank 时不会报错，只会出空文本。到设置 → 依赖安装，按那条 pip 命令补装后重跑。": "Transcription is empty; not a single character recognized. Likely a missing SenseVoice dependency: torchaudio or kaldi-native-fbank missing produces no error, only empty text. Go to Settings → Dependency install and run the pip command, then retry.",
  "转写结果为空，没有识别出一个字。常见原因是音频里没人声或声音太小，换个文件重试。": "Transcription is empty; not a single character recognized. Often the audio has no speech or the volume is too low; try another file.",
  "视频不存在或已删除：请检查链接是否正确": "Video missing or deleted: check the link",
  // ── 任务队列 / 历史 ──
  "批量处理（桌面端）": "Batch process (desktop)",
  "仅桌面端可用：批量处理需要 Node.js 外部进程": "Desktop only: batch processing requires the Node.js external process",
  "没有待处理或失败的任务": "No pending or failed tasks",
  "正在准备处理…": "Preparing to process…",
  "正在处理 第 {idx}/{total} 部…": "Processing {idx}/{total}…",
  "{n} 待处理": "{n} pending",
  "{n} 处理中": "{n} processing",
  "{n} 失败": "{n} failed",
  "处理中": "Processing",
  "处理完成：成功 {success} 部": "Done: {success} succeeded",
  "，失败 {failed} 部": ", {failed} failed",
  "（已中止）": "(aborted)",
  "（遇错即停）": "(stopped on error)",
  "中止批量处理？": "Abort batch processing?",
  "当前正在处理的视频将停止，已成功的保留在列表；未开始的项保持待处理，可稍后继续。": "The video being processed will stop; completed ones stay in the list. Items not yet started remain pending and can resume later.",
  "中止批量处理": "Abort batch",
  "中止整批（处理失败任务中）": "Abort the whole batch (retrying failed tasks)",
  "删除转文献任务": "Delete conversion task",
  "仅从列表移除记录，已生成的文献笔记与视频不受影响。": "Only removes the record from the list; generated literature notes and videos are unaffected.",
  "清空历史": "Clear history",
  "将移除全部「成功」归档记录；文献笔记与视频文件保留在原处。": "Removes all archived completed records; literature notes and video files stay in place.",
  "清空转文献的归档记录": "Clear archived conversion records",
  "历史": "History",
  "返回处理队列": "Back to processing queue",
  "返回文献列表": "Back to literature list",
  "暂无历史记录。成功的任务完成时会自动归档到这里。": "No history yet. Completed tasks are archived here automatically.",
  "暂无转文献任务。点右上角加号添加视频链接与起止时间，回到桌面端即可批量处理。": "No conversion tasks yet. Tap the plus in the top right to add a video link and time range; return to the desktop to process in batch.",
  "上次处理失败：{err}": "Last run failed: {err}",
  "打开文献笔记": "Open literature note",
  "复制视频路径": "Copy video path",
  "复制音声路径": "Copy audio path",
  "移出历史": "Remove from history",
  "（未取到标题）": "(no title fetched)",
  "（未取到）": "(not fetched)",
  "（本机文件）": "(local file)",
  // ── 列表行 / 卡片 / 空态 ──
  "全部 {n} 张": "All {n}",
  "共 {n} 条": "{n} total",
  "共 {n} 篇": "{n} total",
  "孤 儿": "Orphan",
  " · 未统计": " · n/a",
  "只列既无入链也无挂载的卡": "Only show cards with no incoming links or mounts",
  "挂载索引未统计（扫描失败）": "Mount index not counted (scan failed)",
  "既无入链也无挂载": "No incoming links or mounts",
  "被引 {n}": "Cited {n}",
  "被 {n} 处引用（正文双链 + 关联属性）": "Referenced in {n} places (body wikilinks + relation property)",
  "以这张卡为主卡打开挂载树": "Open the mount tree with this card as the main card",
  "没有孤儿卡——每张卡都有人挂或挂着谁。": "No orphan cards — every card links to or is linked by another.",
  "卡片目录还没有卡片——在「卡片文件夹」里新建一篇笔记即可。": "The card folder has no cards yet — create a note in the Card folder.",
  "主题目录还没有笔记。": "The topic folder has no notes yet.",
  "「文献目录」还没有文献笔记——从上面的四种录入开始。": "The literature folder has no notes yet — start from the four entry types above.",
  "↓ 还有 {rest} 张，滚动或点此加载": "↓ {rest} more; scroll or tap here to load",
  " · 只列最近 {shown} 篇": " · recent {shown} only",
  " · 同领域 {nearN} 篇": " · same domain: {nearN}",
  "搜笔记名、领域，或摘要里的词": "Search note names, domains, or words in the summary",
  "没有匹配的笔记": "No matching notes",
  "找不到？手动输入": "Not found? Enter manually",
  "挂到笔记": "Link to note",
  "挂到笔记…": "Link to note…",
  "挂": "Link",
  "选": "Select",
  "先选一篇笔记": "Pick a note first",
  "已挂": "Linked",
  "已挂过": "Already linked",
  "将追加到": "Will append to",
  "已挂到「{label}」": "Linked to 「{label}」",
  "挂载失败，原文件没动": "Mount failed; the original file was not touched",
  "不能挂到自己身上": "Cannot link a note to itself",
  "这条不写入": "Do not write this",
  "这篇正在重跑关联…": "Relations are being re-run for this note…",
  "（无正文）": "(no body)",
  // ── 挂载树白板 ──
  "关闭挂载树": "Close mount tree",
  "准备生成建议": "Preparing suggestions",
  "放大": "Zoom in",
  "缩小": "Zoom out",
  "适应窗口": "Fit to window",
  "已缓存建议": "Cached suggestions",
  "新生成建议": "New suggestions",
  "自动建议已关闭": "Auto-suggestions are off",
  "未建向量索引 · 只画双链": "Vector index not built · only wikilinks drawn",
  "AI 不可用 · 只画双链": "AI unavailable · only wikilinks drawn",
  "AI 未给出可用建议 · 只画双链（可点「重新生成」）": "AI returned no usable suggestion · only wikilinks drawn (tap Regenerate)",
  "生成中 · 建议就绪后一起上屏": "Generating · suggestions appear together when ready",
  "生成中 · 真实双链已上屏": "Generating · real wikilinks already shown",
  "生成中…": "Generating…",
  "重跑当前主卡的挂载建议": "Re-run mount suggestions for the current main card",
  "关闭知识盒": "Close Knowledge Box",
  "看挂载树：这张卡没有可解析的路径": "Open mount tree: this card has no resolvable path",
  "重跑挂载建议：先打开一张挂载树白板": "Re-run mount suggestions: open a mount tree board first",
  "重新生成挂载建议": "Regenerate mount suggestions",
  "会重跑一遍 AI 建议（查询官 → 检索 → 采纳官 → 定位官），大约半分钟到一分钟；已在正文里的双链不受影响，已固定 / 已取消的不会再推。": "Reruns the AI suggestion pass (Query → Recall → Adoption → Locate), about 30–60 seconds. Existing wikilinks in the body are untouched; pinned or dismissed entries will not be suggested again.",
  "这张卡还没有挂载——先看 AI 能不能找到关联": "This card has no mounts yet — let us see whether AI can find relations",
  "重新生成中——建议回来连同已有的挂载一起显示": "Regenerating — suggestions return together with existing mounts",
  "上游 · 谁挂了我": "Upstream · who links to me",
  "下游 · 我挂了谁": "Downstream · what I link to",
  "本卡建议未跑（自动建议已关闭）": "Suggestions not generated for this card (auto-suggestions are off)",
  "· 图大，已按 {n} 张封顶": " · large graph, capped at {n} nodes",
  "打开第二大脑重建索引（绝不自动建）": "Open Second Brain to rebuild the index (never built automatically)",
  "去建索引": "Build index",
  "点卡片血缘高亮 · 长按卡片出菜单 · 双指缩放 · 单指拖拽平移": "Tap a card to highlight lineage · long-press for menu · pinch to zoom · one-finger drag to pan",
  "点卡片血缘高亮（再点取消）· 右键菜单 · 拖拽平移 · 滚轮缩放 · 点标题折/展": "Tap a card to highlight lineage (tap again to clear) · right-click menu · drag to pan · scroll to zoom · click title to collapse/expand",
  "已转交「重建索引」——建完回到白板点「重新生成」": "Sent to Rebuild Index — after it finishes, go back to the board and tap Regenerate",
  "未建向量索引：请先在第二大脑执行「重建索引」，再回白板点「重新生成」": "Vector index not built: first run Rebuild Index in Second Brain, then tap Regenerate on the board",
  "{title}（失效）": "{title} (orphaned)",
  "点击标题折 / 展这张卡": "Click the title to collapse / expand this card",
  "AI 建议的挂载点：这句挂到虚线那头": "AI-suggested anchor: this sentence attaches to the dashed line",
  "挂载点：这条线从这句话扯出": "Anchor: this line starts from this sentence",
  "失效：目标已不存在（改名或删除后残留）": "Orphaned: the target no longer exists (left over after a rename or deletion)",
  "看文献笔记": "View literature note",
  "这篇卡片没有同名文献": "This card has no same-name literature",
  "设为主卡": "Set as main card",
  "看谁挂了我（翻向上游）": "See who links to me (go upstream)",
  "固定（正文写入双链）": "Pin (write wikilink to body)",
  "取消建议": "Dismiss suggestion",
  "看理由": "View reason",
  "复制失败：剪贴板不可用": "Copy failed: clipboard unavailable",
  "建议理由：{reason}": "Reason: {reason}",
  "（无理由）": "(no reason)",
  "固定失败：{message}": "Pin failed: {message}",
  "固定失败：读不到主卡文件": "Pin failed: main card file could not be read",
  "已固定：正文写入 {written}": "Pinned: wrote {written} to the body",
  "已固定：正文里已有 [[{link}]]，本次只留档": "Pinned: [[{link}]] was already in the body; this entry is archived only",
  "已取消建议：永久不再推荐这条": "Suggestion dismissed; it will never be recommended again",
  "以《{title}》为主卡重开": "Reopen with 《{title}》 as the main card",
  "AI 建议：这张卡与主卡有实质关联。": "AI suggestion: this card has a meaningful link to the main card.",
  "已复制：{text}": "Copied: {text}",
  // ── 建议流水线阶段 ──
  "查询官：为正文片段生成检索查询": "Query: generate a search query for the passage",
  "检索：召回候选笔记": "Recall: retrieve candidate notes",
  "采纳官：判断片段与候选的关联": "Adoption: judge the relation between passage and candidate",
  "定位官：现读全文定粒度": "Locate: read the full text to decide granularity",
  "落缓存": "Save to cache",
  "相关主题": "Related topics",
  // ── 关联 / 补链通知 ──
  "知识盒关联失败：{err}": "Knowledge Box linking failed: {err}",
  "知识盒关联：后台分析中…": "Knowledge Box linking: analyzing in background…",
  "知识盒关联：后台建链中…": "Knowledge Box linking: writing links in background…",
  "知识盒关联：已写入 {n} 条关联": "Knowledge Box linking: wrote {n} relations",
  "知识盒关联：未发现实质关联": "Knowledge Box linking: no meaningful relation found",
  "知识盒关联：检索服务不可用，已入队，服务可达后自动处理": "Knowledge Box linking: retrieval unavailable; queued and processed once it is back",
  "知识盒关联：自动关联未开启，未写入": "Knowledge Box linking: auto-relations off, nothing written",
  "知识盒关联：该笔记不在三个盒子内，未写入": "Knowledge Box linking: this note is outside the three boxes, nothing written",
  "关联处理失败：{error}": "Relation processing failed: {error}",
  "关联失败": "Linking failed",
  "自动关联已在知识盒设置中关闭": "Auto-relations are disabled in Knowledge Box settings",
  "自动关联暂不可用：第二大脑尚未就绪": "Auto-relations unavailable: Second Brain is not ready yet",
  "自动双链未开启": "Auto-wikilinks are off",
  "暂无关联": "No relations yet",
  "检索服务不可用，延后至桌面端处理": "Retrieval service unavailable; deferred to the desktop",
  "已建立关联": "Linked",
  "已新建关联 {n} 条": "Created {n} new relations",
  "未发现实质关联，未新建": "No meaningful relation found; none created",
  "embedding 服务不可达，已加入待处理队列，服务可达后自动处理": "Embedding service unreachable; added to the queue and processed once it is back",
  "embedding 服务不可达，无法补链；服务恢复后可在下次启动自动补链": "Embedding service unreachable, backlinks could not be added; they are added automatically on next startup once the service is back",
  "批量补链失败：{error}": "Batch backlinking failed: {error}",
  "批量补链完成：处理 {processed} 篇 / 新建关联 {created} 条": "Batch backlinking done: processed {processed} / created {created} relations",
  "批量补链完成：未发现实质关联，未新建": "Batch backlinking done: no meaningful relation found, none created",
  "批量补链跳过（自动关联已关闭）": "Batch backlinking skipped (auto-relations are off)",
  "该笔记不在三个盒子内：自动关联只在文献盒、卡片盒、主题盒里生效": "This note is outside the three boxes: auto-relations only work in the literature, card, and topic boxes",
  "该笔记暂无法处理（文件缺失、非 Markdown 或位于加密目录）": "This note cannot be processed right now (missing file, non-Markdown, or in an encrypted folder)",
  "当前无待补链笔记：三个盒子内未连接的笔记已处理完": "No notes awaiting backlinks: all unlinked notes in the three boxes are processed",
  "未提供笔记路径，无法打开文献预览": "No note path provided; literature preview cannot open",
  "不在知识盒文献目录，改用 Obsidian 打开：{path}": "Not in the Knowledge Box literature folder; opened in Obsidian instead: {path}",
  "自动关联设置已保存，重载插件后生效": "Auto-relations setting saved; it takes effect after reloading the plugin",
  // ── 来源行 / 来源回退 ──
  "添加来源": "Add source",
  "已添加来源": "Source added",
  "删除来源": "Remove source",
  "已删除来源": "Source removed",
  "清除来源": "Clear source",
  "换一个来源": "Pick another source",
  "改领域": "Change domain",
  "已清空领域": "Domain cleared",
  "摘掉来源：{shown}": "Sources removed: {shown}",
  "已把 {n} 张知识卡片来源回退为原链接": "Reverted sources of {n} knowledge cards back to the original link",
  "已摘除 {n} 张知识卡片的失效来源": "Removed orphaned sources from {n} knowledge cards",
  "「{label}」里的挂载已更新": "Mounts in 「{label}」 have been updated",
  "《{title}》移入回收站（.trash）{refsPart}": "Moved 《{title}》 to .trash {refsPart}",
  "，有 {refs} 处引用会变成断链": ", {refs} references will become broken links",
  "已移入回收站": "Moved to trash",
  // ── 错误 / 校验 / 空态（note-gen / processor / data） ──
  "任务不存在": "Task not found",
  "AI 未返回正文": "AI returned no body text",
  "AI 返回为空": "AI returned empty",
  "AI 返回的不是 JSON：{raw}": "AI did not return JSON: {raw}",
  "术语为空": "Term is empty",
  "段落为空": "Passage is empty",
  "图片为空": "No images",
  "图版为空": "No plate",
  "图版没有图片": "Plate has no images",
  "内容为空": "Content is empty",
  "领域判定": "Domain classification",
  "知识盒还没定文献文件夹：先在设置里选一个": "No literature folder set for the Knowledge Box: choose one in Settings first",
  "还没定图片存哪：先在设置里配好卡片文件夹": "No image location set yet: configure the card folder in Settings first",
  "LLM 校对失败——按转写原文生成文献正文": "LLM proofreading failed — literature body generated from the transcription as-is",
  "AI 生成文献笔记失败：{message}": "Failed to generate literature note via AI: {message}",
  "仅桌面端可用：文献盒处理需要 Node.js 外部进程": "Desktop only: literature processing requires the Node.js external process",
  "启动失败：{message}": "Startup failed: {message}",
  "启动失败：{message}。{hint}": "Startup failed: {message}. {hint}",
  "处理失败（退出码 {code}）。{hint}": "Processing failed (exit code {code}). {hint}",
  "无转录文件": "No transcription file",
  "知识盒同步失败，数据可能不一致": "Knowledge Box sync failed; the data may be out of sync",
  "AI 响应异常：网络不稳定或服务繁忙，稍后重试": "AI response error: unstable network or service busy; try again later",
  "AI 配置不可用：请在插件设置 → AI 配置里检查 API Key": "AI config unavailable: check the API key in Settings → AI Config",
  "B 站风控拦截：稍后再试，或在设置里配置登录 Cookie": "Blocked by Bilibili risk control: try later, or configure a logged-in Cookie in Settings",
  "AI 未配置：部分旧笔记缺少领域分类，已跳过补全（配置 AI 后重新打开面板可补全）": "AI not configured: some older notes lack a domain and were skipped (reopen the panel after configuring AI to fill them in)",
  "未配置 AI：请到插件设置「AI 配置」页填 API Key 后再生成": "AI not configured: enter your API key in the AI Config page of plugin Settings before generating",
  "网络超时：请检查网络连接后重试": "Network timeout: check your connection and retry",
  "网络连接失败：请检查网络或代理设置后重试": "Network connection failed: check network or proxy settings and retry",
  "删除失败：{message}": "Delete failed: {message}",
  "文献笔记不存在：{path}": "Literature note not found: {path}",
  "已落盘笔记": "Note saved to disk",
  "正在生成…": "Generating…",
  "领域改为：{domain}": "Domain changed to: {domain}",
  "命中 <b>{n}</b> 篇": "Matched <b>{n}</b> notes",
  "分析中…": "Analyzing…",
  "开始把手": "Start handle",
  "结束把手": "End handle",
  "三分钟看懂知识盒": "Understand the Knowledge Box in three minutes",
  "四种录入各管什么、文献目录怎么配、影像怎么变成文献——一集讲完。": "What each of the four entry types does, how to set up the literature folder, and how videos become literature — one video covers it all.",
  "留空时先看 Obsidian 的附件位置，没有就跟着卡片文件夹走，设置页会显示算出来的实际目录。也可以填库外的绝对路径，但那样笔记里嵌的是绝对路径，换台电脑或换个库视频就打不开。": "When blank, it first follows the Obsidian attachment folder, then the card folder; the Settings page shows the resolved folder. An absolute path outside the vault also works, but then notes embed an absolute path and videos will not open on another computer or vault.",
  "{what}还没生成写入，关闭后将丢失": "{what} has not been generated or written yet; it will be lost on close",
  "影像信息还没保存，关闭后将丢失": "Video info has not been saved; it will be lost on close",
  "已放 {n} 张 · 继续拖入 / 粘贴，或点此添加": "{n} placed · keep dragging / pasting, or tap here to add",
  "移除这张": "Remove this one",
  "重跑关联": "Re-run relations",
  "牛皮纸": "Manila",
  "视频处理": "Video processing",
  "删除{kind}": "Delete {kind}",
  "（{done}/{total}）": " ({done}/{total})",
  "话题": "Topic",
  "关联监听的注册发生在插件启动时，改这个开关需重载插件才生效（面板会提示）。参与范围固定为文献、卡片、主题三个文件夹，不可在此缩小；要排除只能把笔记移出这三个目录。": "The link listener is registered at startup; changing this toggle takes effect after reloading the plugin (the panel will remind you). Scope is fixed to the literature, card, and topic folders and cannot be narrowed here; to exclude a note, move it out of these folders."
};

// src/i18n/en/people.ts
var EN_PEOPLE = {
  // ── render.ts：片段 / 计数 / 状态 ──
  " · {g} 个群聊未纳入": " · {g} group chats excluded",
  " · {list}（无法描述）": " · {list} (undepictable)",
  " · {n} 位读文件失败": " · {n} contacts failed to read files",
  " · {n} 条等待": " · {n} pending",
  " · {n} 轮": " · {n} turns",
  " · 全部有描述": " · all described",
  " · 单质心：非我即对方": " · single centroid: only me vs. other",
  " · 已 {el}": " · {el}",
  " · 旁音 {n}（不进聊天仓）": " · side speech {n} (not imported)",
  " · 无质心：盲分": " · no centroid: blind split",
  " · 未描述 {n} 张": " · {n} undescribed",
  " · 语 ": " · voice ",
  " 位 · ": " contacts · ",
  " 位 · {name}": " contacts · {name}",
  " 同时删除录音原件（不勾只清账本，之后可重跑）": " also delete the recording source file (leave unchecked to clear only the ledger; it can be re-run later)",
  " 张脸谱": " faces",
  " 条 · ": " msgs · ",
  " 条": " msgs",
  " 条消息 · ": " messages · ",
  " 次导入": " imports",
  " 解锁保险库": " unlock the vault",
  "# {file} · 转写时间轴": "# {file} · transcription timeline",
  "+ 标签": "+ Tag",
  "+ 社交账号": "+ Social account",
  "+ 身边人": "+ Person",
  "+ 重要日子": "+ Important date",
  "- 模式：{mode}": "- Mode: {mode}",
  "- 段落：{n} 段（同一人连续说话并为一段，进聊天仓的就是这 {n} 条）": "- Segments: {n} segments (one continuous speaker turn per segment; these {n} entries go into the chat store)",
  "- 起点：{stamp}": "- Start: {stamp}",
  "- 轮次：{n}{suffix}": "- Turns: {n}{suffix}",
  "/ {n} 位": "/ {n} contacts",
  "/ {total} 位": "/ {total} contacts",
  "AI 只填空白字段，填完你可检查再保存": "AI fills only the empty fields; review before saving",
  "AI 回执 JSON 不完整": "AI reply JSON is incomplete",
  "AI 回执里没有 JSON": "No JSON in the AI reply",
  "AI 已补 {n} 项，请检查后点「保存档案」": 'AI filled in {n} items; review and tap "Save profile"',
  "AI 正在读交往素材补充背景…": "AI is reading interaction material for background…",
  "AI 补充": "AI supplement",
  "AI 补充背景": "AI background",
  "AI 读交往素材推断档案，填进表单待你确认": "AI infers the profile from interaction material and fills the form for your confirmation",
  "AI 读交往素材推断缺失字段，填进表单待你确认": "AI infers missing fields from interaction material and fills the form for your confirmation",
  "CSV 没有数据行": "CSV has no data rows",
  "CSV 缺少消息内容或时间列（不是留痕导出格式？）": "CSV is missing the message body or time column (not a trace export?)",
  "JSON 解析失败: {msg}": "Failed to parse JSON: {msg}",
  "JSON 里没有消息数组": "No message array in JSON",
  "LLM 校对语音条 {done}/{total} 批": "LLM proofreading voice clips {done}/{total} batches",
  "LLM 校对语音条中（{n} 条）…": "LLM proofreading voice clips ({n})…",
  "Python 缺少同步依赖": "Python sync dependencies are missing",
  "Python 缺少预处理依赖": "Python preprocessing dependencies are missing",
  "TA 喜欢被怎么称呼": "What they like to be called",
  "VAD 切窗": "VAD windowing",
  "YYYY-MM-DD 或 MM-DD": "YYYY-MM-DD or MM-DD",
  "_「段」列：粗体数字 = 这一段的第一轮；↳ = 与上一行同属一段；旁音 / 空转写轮不属于任何段。_": '_The "Seg" column: bold number = first turn of that segment; ↳ = same segment as the row above; side-speech / empty turns belong to no segment._',
  "_由 bz 生成（每次并仓 / 改起点重写）。旁音轮不进聊天仓，只在这份档里留底供复核。_": "_Generated by bz (rewritten on each merge / start change). Side-speech turns are not stored in the chat; kept here for review only._",
  "bz-face 命令没有执行权限": "bz-face command has no execute permission",
  "{dir} · 扫描于 {at}": "{dir} · scanned at {at}",
  "{done}/{total} 批": "{done}/{total} batches",
  "{from} ~ {to} · 共 {n} 条文本（形态占比含图片/语音等全部消息形态）": "{from} ~ {to} · {n} text messages in total (share covers all message types incl. images/voice)",
  "{i} 点 · {n} 条": "{i}:00 · {n} messages",
  "{month} · {n} 条": "{month} · {n} messages",
  "{m} 分 {s} 秒": "{m} min {s} sec",
  "{m}分{s}秒": "{m}m {s}s",
  "{m}月{d}日 {hm}": "{m}-{d} {hm}",
  "{names} 接着上次没画完的批次继续（已完成的不重烧）": "{names} continue from the last unfinished batch (completed batches are not redrawn)",
  "{name} · {n} 条消息": "{name} · {n} messages",
  "{name} · 编辑中": "{name} · editing",
  "{n} / 共 {total} 位": "{n} / {total} contacts",
  "{n} 位人物 · {msgs} 条消息 · {faces} 张脸谱": "{n} contacts · {msgs} messages · {faces} faces",
  "{n} 位失败": "{n} failed",
  "{n} 位有新消息": "{n} contacts with new messages",
  "{n} 位没有新消息、无需重画": "{n} contacts have no new messages and need no redraw",
  "{n} 位联系人{groups}": "{n} contacts{groups}",
  "{n} 分": "{n} min",
  "{n} 张": "{n} images",
  "{n} 张图片的源图损坏或缺失，一张都没描述成功": "Source images for {n} are corrupted or missing; not a single one was described",
  "{n} 张已描述": "{n} described",
  "{n} 张待描述": "{n} pending description",
  "{n} 批": "{n} batches",
  "{n} 时": "{n}:00",
  "{n} 条": "{n} messages",
  "{n} 条仓内轮次": "{n} turns in store",
  "{n} 条待 LLM 校对": "{n} pending LLM proofreading",
  "{n} 条待校对": "{n} pending proofreading",
  "{n} 条待转写": "{n} pending transcription",
  "{n} 条抽检存疑未导入": "{n} flagged in spot check, not imported",
  "{n} 秒": "{n} sec",
  "{n} 行没填完整，已跳过": "{n} rows incomplete, skipped",
  "{n} 轮": "{n} turns",
  "{n}秒": "{n}s",
  "{ptext} · 已 {el}": "{ptext} · {el}",
  "{raw}{where}{p}。账本已留，点「重试」只补缺口": '{raw}{where}{p}. The ledger is kept; tap "Retry" to fill only the gaps.',
  "{reason}，无法生成描述——重新导出媒体后会自动重试": "{reason}; description cannot be generated — it will retry automatically after re-exporting media",
  "{summary}——新照片飞回册页了": "{summary} — new photos are back in the album",
  "{summary}。到对应联系人的详情页点「画脸谱」生成。": `{summary}. Open the contact's detail page and tap "Draw face" to generate.`,
  "{s} 秒": "{s} sec",
  "{what} {days} 天": "{what} {days} days",
  "{what} · {date}（还有 {days} 天）": "{what} · {date} ({days} days left)",
  "{who} · {n} 条": "{who} · {n} messages",
  "{who} · 失败": "{who} · failed",
  "{who}没有新消息，也没有待描述 / 待转写 / 待校对的素材，无需重新生成。": "{who} has no new messages and no pending description / transcription / proofreading material; no regeneration needed.",
  "{w} 万": "{w}0k",
  "{year} 年认识的": "Met in {year}",
  "{y}年{m}月{d}日 {hm}": "{y}-{m}-{d} {hm}",
  "| # | 段 | 绝对时间 | 起-止 | 说话人 | 情感 | 文本 |": "| # | Seg | Absolute time | Start-End | Speaker | Emotion | Text |",
  "——点「处理」开始转写": '— tap "Process" to start transcription',
  "…另有 {n} 个片刻": "…{n} more moments",
  "…另有 {n} 条": "…{n} more messages",
  "…同月另有 {n} 条": "…{n} more this month",
  "。旧明文文件校验未全部通过，暂未删除（下次打开自动重试）": ". Legacy plaintext files did not all pass check and are kept for now (auto-retried next open)",
  "《其人》《相交》《纪事》": "Self · Relationship · Chronicle",
  "《其人》完成，正在生成《相交》…": "Self profile done; generating Relationship…",
  "《相交》完成，正在生成《纪事》…": "Relationship done; generating Chronicle…",
  "《纪事》完成，正在提炼人物档案…": "Chronicle done; extracting the profile…",
  "「{file}」LLM 校对失败——按原文并仓，重跑或再点并仓可补校": "「{file}」 LLM proofreading failed — merged as-is; rerun or re-tap merge to re-proofread",
  "「{file}」LLM 校对结果写回失败——按原文并仓": "「{file}」 failed to write back LLM proofreading — merged as-is",
  "「{file}」LLM 校对转写中（{n} 轮）…": "「{file}」 LLM proofreading turns ({n})…",
  "「{file}」已并入 {n} 条转写轮次": "「{file}」 merged {n} transcription turns",
  "「{file}」已并入 {n} 条转写轮次（账本收尾标记缺失，已按全部轮次并入）": "「{file}」 merged {n} transcription turns (ledger end marker missing; all turns merged)",
  "「{file}」已转写完成（{n} 轮）——要重新转写先删除它的 .turns.json 账本": "「{file}」 transcription done ({n} turns) — to re-transcribe, delete its .turns.json ledger first",
  "「{file}」无法开始：{msg}": "「{file}」 cannot start: {msg}",
  "「{file}」起点已改——仓里 {n} 条轮次的绝对时间已重排": "「{file}」 start changed — absolute times of {n} stored turns were re-aligned",
  "「{file}」起点已改（下次并仓按新起点排绝对时间）": "「{file}」 start changed (next merge will align absolute times from the new start)",
  "「{id}」从第 {next} 批继续——已完成的 {done} 批不重画": "「{id}」 continue from batch {next} — completed {done} batches are not redrawn",
  "「{label}」已完成的批次断点将一并丢弃{done}，之后要画得从头再来。": "「{label}」 the checkpoint of completed batches will be discarded{done}; redrawing would start from scratch.",
  "「{name}」{reason}（{prog}）——去详情页从断点继续，已画完的批次不重画": "「{name}」 {reason} ({prog}) — open the detail page to resume from checkpoint; completed batches are not redrawn",
  "「{name}」上次生成中断且接不上（消息集已变）——去详情页重新生成": "「{name}」 last generation broke and cannot resume (message set changed) — regenerate from the detail page",
  "「{name}」从第 {next} 批继续——已完成的 {done} 批不重画": "「{name}」 continue from batch {next} — completed {done} batches are not redrawn",
  "「{name}」另有 {n} 条消息早于上次提炼点，本次不重复提炼": "「{name}」 has {n} messages earlier than the last extraction point; not re-extracted this round",
  "「{name}」同名副本太多，跳过": "「{name}」 too many duplicate-name copies, skipped",
  "「{name}」排在队里，等着画": "「{name}」 in queue, waiting to be drawn",
  "「{name}」生成完成但其人画像为空": "「{name}」 generation finished but the self profile is empty",
  "「{name}」的消息集已变，断点接不上——点印章上的「重新生成」会从头重画": '「{name}」 message set changed; checkpoint cannot resume — tap "Regenerate" on the seal to redraw from scratch',
  "「{name}」的联系人已删除，本次生成结果不再保存": "「{name}」 contact was deleted; this generation result is not saved",
  "「{name}」的脸谱已生成": "「{name}」 face is generated",
  "「{name}」的脸谱已画到这天——去详情页用新导入的消息补画（没有新消息会跳过）": "「{name}」 face is drawn up to this date — open the detail page to supplement with newly imported messages (skipped if none)",
  "「{name}」的脸谱还是旧版单卷——去详情页重画一次": "「{name}」 face is still the old single-volume version — redraw once from the detail page",
  "「{name}」的记录已在解锁后自动恢复": "「{name}」 record was restored automatically after unlock",
  "「{name}」语音条 LLM 校对失败——按原文并仓，重跑任务可补校": "「{name}」 voice clip LLM proofreading failed — merged as-is; rerun the task to re-proofread",
  "「{name}」语音条校对结果写回失败——按原文并仓": "「{name}」 failed to write back voice proofreading — merged as-is",
  "「{name}」这批 {n} 条消息早于上次提炼点，将作为补充素材提炼": "「{name}」 these {n} messages are earlier than the last extraction point and will be extracted as supplementary material",
  "「{who}」那一趟还没收工——先接着画它（或删掉它的任务），再画这位": "「{who}」 that run is not finished — resume it first (or delete its task), then draw this contact",
  "一句话备注": "One-line note",
  "一句话记下这一天……": "Jot down this day in one line…",
  "三卷": "Three volumes",
  "上传图片…": "Uploading image…",
  "上次中断": "Interrupted last time",
  "上次未完成，可从断点继续": "Unfinished last time; resume from checkpoint",
  "上次没画完": "Unfinished last time",
  "上次生成失败": "Generation failed last time",
  "不从头重烧": "no redraw from scratch",
  "不是可识别的聊天导出文件（支持留痕导出的 CSV / JSON）": "Not a recognized chat export file (trace-export CSV / JSON supported)",
  "与库里「{name}」内容相同": "Same content as 「{name}」 in the store",
  "中断": "Interrupted",
  "中间工序": "Intermediate stages",
  "主密码不对，再试一次。": "Wrong master password; try again.",
  "互动统计": "Interaction stats",
  "交往 {from} ~ {to}": "Interactions {from} ~ {to}",
  "交往纪事还没生成——画一次脸谱就会排出来。": "Relationship chronicle not generated yet — it will appear once a face is drawn.",
  "人物不存在: {id}": "Contact not found: {id}",
  "人物卡、聊天数据、任务与头像按联系人各存一条保险库加密记录，与保险库共用主密码；上锁即不可读": "Profile cards, chat data, tasks and avatars are stored as one encrypted vault record per contact, sharing the vault master password; locked means unreadable",
  "人物消息脸谱": "Profile message cards",
  "仅标签": "Tags only",
  "仍然导入": "Import anyway",
  "仍然导入：已允许": "Import anyway: allowed",
  "从微信重新解密并导出，需要微信已登录": "Re-decrypting and exporting from WeChat requires WeChat to be logged in",
  "从时间线里删掉这张（原件留在数据根，不会动）": "Remove this one from the timeline (source stays in the data root, untouched)",
  "从该联系人的微信语音按归属建声纹参考（本地跑，几分钟）": "Build a voiceprint reference from this contact's attributed WeChat voice (local run, a few minutes)",
  "仓内共 {n} 条": "{n} in store",
  "代表原话": "Representative quotes",
  "位": "contact",
  "作息 / 习惯": "Routine / habits",
  "作息 / 生活习惯": "Routine / lifestyle habits",
  "例如 D:\\微信备份\\export_full": "e.g. D:\\WeChatBackup\\export_full",
  "保存档案": "Save profile",
  "保库记录损坏（解密成功但解析失败）": "Vault record corrupted (decrypted but parsing failed)",
  "保库记录解密失败": "Failed to decrypt vault record",
  "保库记录读取失败": "Failed to read vault record",
  "保库记录逐位解密中——先不急着看，摊开就好。": "Decrypting vault records one by one — don't rush; it'll open up.",
  "保库记录逐位解密中——清单还在读，先不急着看。": "Decrypting vault records one by one — the list is still loading; don't rush.",
  "保险库上锁": "Vault locked",
  "保险库上锁——先解锁再解除敏感标注": "Vault locked — unlock before removing the sensitive flag",
  "保险库上锁——删除要连仓里的转写轮次一起清，请先解锁保险库再删": "Vault locked — deletion also clears stored transcription turns; unlock the vault first",
  "保险库上锁——解锁后在这条录音上点「并仓」补上": 'Vault locked — after unlock, tap "Merge" on this recording to finish',
  "保险库已上锁——解锁后再同步头像": "Vault locked — sync avatars after unlock",
  "保险库已上锁，解锁后继续": "Vault locked; continue after unlock",
  "保险库未解锁——先解锁再删": "Vault not unlocked — unlock before deleting",
  "保险库未解锁，脸谱数据不可读": "Vault not unlocked; face data is unreadable",
  "保险库未解锁，迁移不能执行": "Vault not unlocked; migration cannot run",
  "停": "Stop",
  "停止": "Stop",
  "停止同步——已导出的部分保留，重跑可续传": "Sync stopped — exported parts are kept; rerun to resume",
  "先不急着看": "Don't rush",
  "先在下方配置数据根目录——同步会把微信数据解密导出到那里": "Set the data root folder below first — sync will decrypt and export WeChat data there",
  "先接上没画完的那位": "Finish the unfinished contact first",
  "全新 {n} 位": "New {n} contacts",
  "全新 · {n} 条": "New · {n} messages",
  "全部文件": "All files",
  "共 ": "Total ",
  "共 {total} 位": "{total} contacts total",
  "共 {total} 位，输一个字就能把人捞出来，点一下就翻到 TA 那页。": "{total} contacts in total; type a character to find someone, tap to open their page.",
  "关系画像还没生成——画一次脸谱就会写出来。": "Relationship profile not generated yet — it will be written once a face is drawn.",
  "关系（如 母亲）": "Relation (e.g. mother)",
  "兴趣爱好": "Interests",
  "其中 {n} 张图片被判敏感已跳过描述——图片页签里可以解除标注并重试": "{n} images were flagged sensitive and skipped description — unflag and retry in the Images tab",
  "其人": "Self",
  "其人画像还没生成——画一次脸谱就会写出来。": "Self profile not generated yet — it will be written once a face is drawn.",
  "写入「{name}」的脸谱": "Write to 「{name}」 face",
  "准备图片描述…": "Preparing image descriptions…",
  "删掉": "Delete",
  "删掉这张": "Delete this one",
  "删掉这张？": "Delete this one?",
  "删掉这条录音（二次确认里可勾选是否连原件一起删）": "Delete this recording (in the confirmation, choose whether to delete the source file too)",
  "删除「{name}」": "Delete 「{name}」",
  "删除任务": "Delete task",
  "删除会把这条录音的转写轮次从聊天仓一并清掉{tail}。": "Deletion also clears this recording's turns from the chat store{tail}.",
  "删除录音": "Delete recording",
  "删除标签 {tag}": "Delete tag {tag}",
  "删除留影": "Delete photo",
  "删除联系人": "Delete contact",
  "删除这条社交账号": "Delete this social account",
  "删除这条身边人": "Delete this person",
  "删除这条重要日子": "Delete this date",
  "删除随手记": "Delete note",
  "到「设置 → 脸谱 → 数据源」粘贴数据根目录路径，再点同步": 'Paste the data root path in "Settings → Faces → Data source", then tap sync',
  "到终端运行 bz-face doctor 可自检环境": "Run bz-face doctor in the terminal to self-check the environment",
  "到终端运行 bz-face doctor 可自检环境，按提示安装缺的依赖后重试": "Run bz-face doctor in the terminal to self-check the environment; install missing dependencies as prompted and retry",
  "加标签…": "Add tag…",
  "勾有更新的": "Check only updated",
  "十维档案回填": "Fill ten-dimension profile",
  "单质心：非我即对方": "Single centroid: only me vs. other",
  "卷一 · 人物画像与代表原话": "Vol.1 · Self profile & representative quotes",
  "卷一《其人》生成为空": 'Vol.1 "Self" came back empty',
  "卷二 · 关系画像": "Vol.2 · Relationship profile",
  "卷二《相交》生成为空": 'Vol.2 "Relationship" came back empty',
  "原件已不在磁盘 · 仓内 {n} 条转写轮次仍在统计与素材": "Source no longer on disk · {n} stored turns still count in stats and material",
  "原声": "Original audio",
  "反感 / 雷点": "Dislikes / dealbreakers",
  "取消任务": "Cancel task",
  "取消这次画脸谱": "Cancel this face drawing",
  "口头禅 / 代表句": "Catchphrases / signature lines",
  "口头禅": "Catchphrase",
  "只读 · 来自微信导入的聊天记录 · 共 {n} 条": "Read-only · imported from WeChat · {n} messages",
  "只读 · 来自微信导入的聊天记录": "Read-only · imported from WeChat",
  "右": "Right",
  "合上这页": "Close this page",
  "合并人物": "Merge contacts",
  "同名不同内容 {n} 条已另存": "{n} same-name different-content items saved separately",
  "同步": "Sync",
  "同步仅桌面端支持（需要调用外部工具 bz-face）。": "Sync is desktop-only (requires the external bz-face tool).",
  "同步失败": "Sync failed",
  "同步失败：工具报错，没有给出原因": "Sync failed: tool reported an error with no reason",
  "同步完成（{n} 位失败）": "Sync complete ({n} failed)",
  "同步完成，{n} 位联系人失败{names}——重跑同步只补失败项": "Sync complete; {n} contacts failed{names} — rerun sync to retry only the failed ones",
  "同步完成：{parts}，消息 {n} 条": "Sync complete: {parts}, {n} messages",
  "同步完成：更新 {w} 位、未变 {u} 位联系人": "Sync complete: {w} contacts updated, {u} unchanged",
  "同步已停止——已导出的部分保留，重跑可续传": "Sync stopped — exported parts are kept; rerun to resume",
  "同步进程异常退出，没有给出原因": "Sync process exited abnormally with no reason",
  "同步进行中——等同步完成再画脸谱": "Syncing — wait until sync finishes before drawing faces",
  "名字或标签，比如「摄影」「表妹」「阿澈」…": 'Name or tag, e.g. "photography", "cousin", "Ache"…',
  "听着不像你们俩": "Doesn't sound like either of you",
  "启动模型": "Loading model",
  "启动模型…（首次冷加载约 1-2 分钟）": "Loading model… (first cold load takes about 1–2 min)",
  "喜欢": "Likes",
  "回到最新": "Back to latest",
  "回复时延": "Reply latency",
  "图 ": "img ",
  "图片 {n} 张": "Images {n}",
  "图片描述 0/{total} 批": "Image description 0/{total} batches",
  "图片描述 {d}/{t} 批": "Image description {d}/{t} batches",
  "图片描述": "Image description",
  "图片描述回执缺少 descs 数组": "Image description reply missing the descs array",
  "图片描述完成，已并进时间线": "Image descriptions done; merged into the timeline",
  "图片描述数量不符（回 {n} 条，应为 {m} 条）": "Image description count mismatch (got {n}, expected {m})",
  "图片描述没有跑：{reason}": "Image description did not run: {reason}",
  "图片语音视频文件留在外部数据目录，加密记录只存消息与路径；头像以密文附件随记录走": "Image/voice/video files stay in the external data folder; encrypted records store only messages and paths; avatars travel as ciphertext attachments",
  "增量 {n} 位": "Incremental {n} contacts",
  "增量 · {n} 条": "Incremental · {n} messages",
  "增量 · 有新消息": "Incremental · new messages",
  "声纹分离": "Voiceprint separation",
  "声纹参考已建好——之后的录音按双人分离归属": "Voiceprint reference built — later recordings are split between the two speakers",
  "声纹参考：": "Voiceprint reference:",
  "处理": "Process",
  "备注": "Note",
  "多位发送者的会话也进勾选列表": "Conversations with multiple senders also enter the check list",
  "失败待续": "Failed, to resume",
  "头像已恢复默认": "Avatar restored to default",
  "头像已换成这张图": "Avatar changed to this image",
  "媒体本体不入库": "Media files not stored in the vault",
  "存疑·已允许": "Flagged · allowed",
  "存量数据迁移没有完成，将在下次打开时重试": "Legacy data migration did not finish; it will retry on next open",
  "家乡 / 现居": "Hometown / current home",
  "家乡 · 现居": "Hometown · Current home",
  "对方发的": "From the other",
  "导入图片": "Import images",
  "导入失败：读数据文件时出错。": "Import failed: error reading the data file.",
  "导入所选": "Import selected",
  "导出名单为空——先勾选联系人": "Export list empty — select contacts first",
  "导出失败": "Export failed",
  "导出失败：{err}": "Export failed: {err}",
  "导出失败：工具报错，没有给出原因": "Export failed: tool reported an error with no reason",
  "导出已停止——已完成的部分保留，重新点「导入所选」可续": 'Export stopped — completed parts are kept; tap "Import selected" again to resume',
  "将清空所有联系人的聊天消息，不可恢复；人物卡与已生成的脸谱保留。": "All contacts' chat messages will be cleared and cannot be restored; profile cards and generated faces are kept.",
  "尚未切批": "Batches not yet split",
  "峰值 {i} 点": "Peak {i}:00",
  "左": "Left",
  "已 {elapsed}": "{elapsed}",
  "已 {el}": "{el}",
  "已中断": "Interrupted",
  "已停止": "Stopped",
  "已入库图片 {n} 张{rest}{unusable}": "{n} images stored{rest}{unusable}",
  "已删掉「{name}」——原件还在数据根 desc/ 里，没动": "「{name}」 removed — source still in data root desc/, untouched",
  "已删除「{file}」{removed}{keep}": "「{file}」 deleted{removed}{keep}",
  "已删除「{name}」{why}": "「{name}」 deleted{why}",
  "已删除该任务": "Task deleted",
  "已删除随手记{brief}": "Note deleted{brief}",
  "已加入录音队列（全局一条串行跑，进度见左下面板）": "Added to recording queue (one global serial run; progress in the lower-left panel)",
  "已加入队列（建质心，全局一条串行跑）": "Added to queue (building centroid; one global serial run)",
  "已取消这次画脸谱——详情页可重新补画": "Face drawing canceled — redraw from the detail page later",
  "已取消，本次不生成": "Canceled; nothing generated this round",
  "已完成 {done}/{total} 批": "Done {done}/{total} batches",
  "已完成的部分保留": "Completed parts are kept",
  "已导 {n} 条 · {drawn}": "Imported {n} · {drawn}",
  "已导入 {n} 张图片——要进时间线就点「生成描述」": '{n} images imported — tap "Generate descriptions" to add them to the timeline',
  "已导入（新增 {n} 条）{fail}": "Imported ({n} new){fail}",
  "已导出 · 待入库": "Exported · pending import",
  "已导出的部分保留——本次已更新 {n} 位，重跑可续传": "Exported parts are kept — {n} contacts updated this round; rerun to resume",
  "已导无更新": "Imported, no updates",
  "已并入": "Merged",
  "已建": "Built",
  "已开始生成 {n} 张脸谱（后台进行，可关面板）": "Started generating {n} faces (runs in background; panel can be closed)",
  "已把 {n} 位联系人的数据迁入保险库加密记录{extra}": "Migrated {n} contacts' data into encrypted vault records{extra}",
  "已把「{from}」并到「{to}」——原人物已删除，要更新脸谱可从数据源补画": "Merged 「{from}」 into 「{to}」 — original contact deleted; to update the face, supplement from the data source",
  "已暂停 · {stage}": "Paused · {stage}",
  "已暂停 · 保险库上锁——解锁后可继续": "Paused · vault locked — continue after unlock",
  "已有描述任务在跑": "A description task is already running",
  "已有生成在进行——等它完成或暂停后再画": "A generation is already running — wait until it finishes or pause it first",
  "已有画谱在进行——等它收工再画这位": "A face drawing run is in progress — wait for it to finish before drawing this contact",
  "已添加 {n} 条录音": "Added {n} recordings",
  "已清空队列（{n} 条）": "Queue cleared ({n})",
  "已滤 {n} 轮旁音": "Filtered {n} side-speech turns",
  "已画": "Drawn",
  "已解除敏感标注，重新描述完成": "Sensitive flag removed; re-description done",
  "已记 {n} 笔": "{n} notes recorded",
  "已记一笔": "Note recorded",
  "已跳过图片描述，继续生成画像": "Skipped image description; continuing profile generation",
  "已转后台继续生成，重开面板查看进度": "Moved to background; reopen the panel to check progress",
  "已选 {n} 位 · {bits}": "Selected {n} · {bits}",
  "已选 {n} 位 · 所选暂无新素材": "Selected {n} · no new material for the selection",
  "已选 {picked} 位 · 将并入 {msgs} 条{bits}": "Selected {picked} · will merge {msgs} messages{bits}",
  "平台（微信 / 微博…）": "Platform (WeChat / Weibo…)",
  "并仓": "Merge to store",
  "并仓录音轮次": "Merge recording turns",
  "库里有 {n} 组疑似重复（内容一样、名字不同）——没有自动删，你看过再定：": "{n} suspected duplicates in store (same content, different names) — not auto-deleted; review before deciding:",
  "建质心": "Build centroid",
  "开始生成": "Start generation",
  "开始生成脸谱": "Start drawing face",
  "归属抽检没跑成（{err}）——这批录音不做预检，直接落盘": "Attribution spot check failed ({err}) — this batch skips pre-check and writes directly to disk",
  "当前：微信数据里扒出来的本人头像": "Current: your avatar pulled from WeChat data",
  "当前：自定义图片（存在 vault 的 CONFIG/FACES/我 里）": "Current: custom image (stored in vault CONFIG/FACES/我)",
  "当前：还没设置——先配好数据根再同步，或者直接传一张": "Current: not set — set the data root and sync, or upload an image directly",
  "当前：还没设置——跑一次同步就能拿到微信里的本人头像，也可以直接传一张": "Current: not set — run one sync to fetch your WeChat avatar, or upload an image directly",
  "录音 {n} 段": "Recordings {n} segments",
  "录音": "Recording",
  "录音任务无法启动：{msg}": "Recording task cannot start: {msg}",
  "录音原件删不掉（可能被播放器占用）：「{file}」——账本与仓内数据已清": "Recording source cannot be deleted (possibly held by a player): 「{file}」 — ledger and stored data cleared",
  "录音处理 · {running} 条在跑{wait}": "Recording · {running} running{wait}",
  "录音处理失败：{err}（可点「重试」，账本续跑只补缺口）": 'Recording failed: {err} (tap "Retry"; the resumed run fills only gaps)',
  "录音开始录的时刻——改完绝对时间跟着重排（已并仓的同步回写）": "When the recording started — changing it re-aligns absolute times (already-merged turns are written back)",
  "录音转写转后台继续，重开面板查看进度": "Recording transcription continues in background; reopen the panel for progress",
  "往前翻一摊（前面还有 {n} 页）": "Go back a batch ({n} pages earlier)",
  "往后翻一摊（后面还有 {n} 页）": "Go forward a batch ({n} pages more)",
  "待入库 {n} 位": "Pending import {n}",
  "待处理": "Pending",
  "待并仓": "Pending merge",
  "待画": "Pending draw",
  "微信语音条": "WeChat voice clips",
  "微信账号目录": "WeChat account folder",
  "必填：这条录音的起点": "Required: the start of this recording",
  "怎么认识的": "How we met",
  "性格": "Personality",
  "性格特点，一段话": "Personality traits, in one paragraph",
  "性格特质": "Traits",
  "恢复默认": "Restore default",
  "恢复默认头像": "Restore default avatar",
  "我 ": "Me ",
  "我 {me} · 对方 {other}": "Me {me} · Other {other}",
  "我发的": "From me",
  "我的头像": "My avatar",
  "所选图片都已在库里": "All selected images are already in the store",
  "所选暂无新素材（已导过的会被跳过）": "No new material for the selection (already imported will be skipped)",
  "打开「数据源」勾选联系人导入，再点「画脸谱」——AI 会为对方修一册脸谱：画像、性格、共同回忆，洗成照片贴进来。聊天原文只在本机提炼，不落盘。": 'Open "Data source", check contacts to import, then tap "Draw face" — AI builds a face: profile, personality, shared memories, rendered as photos. Chat text is extracted on-device only and never written to disk.',
  "打开数据源": "Open data source",
  "扫描失败：读不到数据文件夹或文件格式不对。": "Scan failed: cannot read the data folder or file format is wrong.",
  "找到 {n} 位": "Found {n}",
  "抽检中…": "Spot checking…",
  "抽检听不出「我」或该联系人的声音（可能选错了录音）——默认跳过，确认要导就点右钮": 'Spot check cannot recognize "me" or this contact (possibly the wrong recording) — skipped by default; tap the right button to import anyway',
  "抽检：{n} 条录音里听不出你或「{talker}」的声音——可能选错了（默认不导入；确认没错就点「仍然导入」）": 'Spot check: {n} recordings cannot recognize you or 「{talker}」 — possibly wrong selection (not imported by default; tap "Import anyway" if sure)',
  "按名字过滤联系人…": "Filter contacts by name…",
  "排队中 · 第 {pos} 位": "Queued · #{pos}",
  "排队中": "Queued",
  "描述没有跑完（保险库上锁或任务被移除），稍后重试": "Description did not finish (vault locked or task removed); retry later",
  "描述进行中…": "Describing…",
  "撕掉这张？": "Tear this off?",
  "撤回与打招呼等锚点消息保留": "Retractions and greeting anchor messages are kept",
  "改动还没保存——放弃？": "Changes not saved — discard?",
  "改好路径后重新点「同步」": 'Fix the path, then tap "Sync" again',
  "改起点": "Change start",
  "敏感 · 解除": "Sensitive · Unflag",
  "敏感": "Sensitive",
  "数据在保险库里": "Data is in the vault",
  "数据根未配置": "Data root not configured",
  "数据根未配置——媒体导出与语音转写没有可跑的目录": "Data root not configured — no folder for media export or voice transcription",
  "数据根目录": "Data root folder",
  "数据源:{name}": "Data source: {name}",
  "数据源导入仅桌面端支持（要读库外文件夹）——手机 / 平板上仍可查看已画好的脸谱。": "Data source import is desktop-only (reads folders outside the vault) — faces already drawn remain viewable on phone/tablet.",
  "数据源导入仅桌面端支持（需要读取库外文件夹）。": "Data source import is desktop-only (requires reading folders outside the vault).",
  "数据源目录与聊天原文不动，之后可以重新导入。": "The data source folder and chat text are untouched; re-import later if needed.",
  "数据目录下的微信账号文件夹，留空自动探测": "WeChat account folder under the data directory; leave blank to auto-detect",
  "文件名只给了「周X / N点N分」这类相对信息——选一个候选日期": 'The filename only gives relative info like "weekday / N:NN" — pick a candidate date',
  "文件描述": "File description",
  "新 {n}": "New {n}",
  "新素材 {n} 条": "New material {n}",
  "旁音": "Side speech",
  "无新素材": "No new material",
  "无样本": "No sample",
  "无法描述": "Undescribable",
  "无质心：盲分": "No centroid: blind split",
  "日子（如 05-20 / 每年立冬）": "Date (e.g. 05-20 / every Start of Winter)",
  "旧": "Old",
  "旧版": "Old version",
  "昨天 {hm}": "Yesterday {hm}",
  "是什么日子": "What occasion",
  "暂停生成：{name}": "Pause generation: {name}",
  "暂无会话": "No conversations yet",
  "更新 {n} 位": "Updated {n}",
  "更早的消息": "Earlier messages",
  "更早的消息（还有 {n} 条）": "Earlier messages ({n} more)",
  "最热的一月": "Busiest month",
  "最近在忙什么 / 状态": "What they're up to / status",
  "最近在聊什么": "What's been talked about lately",
  "最近说过话的": "Recently talked to",
  "有 {n} 条录音中断可续跑：{names}{ell}——点「续跑」按账本只补缺口": '{n} interrupted recordings can resume: {names}{ell} — tap "Resume" to fill only gaps per the ledger',
  "有 {n} 条录音的原件已不在磁盘，但聊天仓里的转写轮次还在（仍计入统计、也进画谱素材）——在下面标「源已失」的行点「删除」即可清掉。": '{n} recording sources are no longer on disk, but their stored turns remain (still counted in stats and drawing material) — tap "Delete" on rows marked "Source lost" below to clear them.',
  "有 {n} 条抽检听不出你或该联系人的声音（可能选错了录音）——默认不导入；确认没错就点「仍然导入」。": '{n} recordings cannot recognize you or this contact in spot check (possibly the wrong recording) — not imported by default; tap "Import anyway" if sure.',
  "有 {n} 条记录损坏，无法读取": "{n} records are corrupted and cannot be read",
  "有 {n} 条还没确认起点（标红处）——录音起点决定整条转写的绝对时间，填完再落盘。": "{n} have an unconfirmed start (marked red) — the recording start determines absolute times of the whole transcription; fill in before writing to disk.",
  "有 {n} 条还没确认起点：{names}": "{n} have an unconfirmed start: {names}",
  "有描述的图片以描述文本进时间线（chat.json 已回填，读文件为兼容兜底）；无描述只计数": "Described images enter the timeline as description text (chat.json backfilled; reading files as a compatibility fallback); undescribed are counted only",
  "未勾选联系人": "No contact selected",
  "未变 {n} 位": "Unchanged {n}",
  "未导入": "Not imported",
  "未建": "Not built",
  "未找到 bz-face 命令": "bz-face command not found",
  "未描述": "Undescribed",
  "未画脸谱": "No face drawn",
  "未竟之事": "Unfinished matters",
  "未纳入": "Excluded",
  "未解锁，无法保存任务": "Locked; cannot save the task",
  "本批 {n} 张": "This batch {n} images",
  "本批 {n} 张中 {m} 张被判敏感，已标注跳过": "Of this batch's {n} images, {m} were flagged sensitive and marked to skip",
  "本机脸谱工具包（v{v}）过旧：v0.6 起才有「账本替换重试（修你遇到的那个 PermissionError 拒绝访问）」+ 旁音过滤 + 归属抽检——到「设置 → 通用 → 在线资源」里重新下载「脸谱工具包」，覆盖安装后重试": 'Local face toolkit (v{v}) is outdated: ledger-replacement retry (fixes the PermissionError access denied you hit), side-speech filtering and attribution spot check require v0.6+ — re-download "Face toolkit" in "Settings → General → Online resources", install over it and retry',
  "本条做完即停": "Stop after this item",
  "本次没有可提炼的内容": "Nothing extractable this round",
  "本次没有可提炼的内容：{n} 张图片的源图损坏或缺失，无法生成描述": "Nothing extractable this round: source images for {n} are corrupted or missing, descriptions cannot be generated",
  "本趟要处理的素材": "Material to process this run",
  "构建中…": "Building…",
  "查看聊天": "View chat",
  "查看轮次": "View turns",
  "校验失败：{err}": "Validation failed: {err}",
  "档案已保存": "Profile saved",
  "档案已清空": "Profile cleared",
  "检查命令权限，或重新 link 后重试": "Check command permissions, or re-link and retry",
  "概述": "Overview",
  "歇": "Rest",
  "正在切批组装素材…": "Splitting batches and assembling material…",
  "正在同步…": "Syncing…",
  "正在同步微信数据——同步完成后再操作脸谱": "Syncing WeChat data — wait until sync finishes before touching faces",
  "正在同步微信数据——同步完成后再画脸谱": "Syncing WeChat data — wait until sync finishes before drawing faces",
  "正在同步微信数据——同步完成后再继续生成": "Syncing WeChat data — wait until sync finishes before continuing generation",
  "正在处理录音——同一时刻只跑一件事，录音跑完再画脸谱": "Processing recording — one thing at a time; draw faces after the recording finishes",
  "正在处理录音——录完再画脸谱": "Processing recording — draw faces after recording finishes",
  "正在导入所选——等导入完成再同步": "Importing selection — wait until import finishes before syncing",
  "正在导入聊天仓…": "Importing into chat store…",
  "正在导出「{name}」的完整聊天（{idx}/{total}）…": "Exporting full chat of 「{name}」 ({idx}/{total})…",
  "正在导出所选联系人的完整聊天…": "Exporting full chats of selected contacts…",
  "正在并入「{name}」（{idx}/{total}）…": "Merging into 「{name}」 ({idx}/{total})…",
  "正在扫描…": "Scanning…",
  "正在扫描联系人目录…": "Scanning contact folders…",
  "正在生成": "Generating",
  "正在生成《其人》…": "Generating Self…",
  "正在生成《相交》…": "Generating Relationship…",
  "正在生成《纪事》…": "Generating Chronicle…",
  "正在生成「{name}」的脸谱（{prog}）——点这里在本批做完后暂停": "Generating face for 「{name}」 ({prog}) — tap here to pause after this batch",
  "正在生成脸谱——等这批结束再同步": "Generating face — wait for this batch to finish before syncing",
  "正在生成脸谱，请等这批结束再开数据源": "Generating face; wait for this batch to finish before opening the data source",
  "正在确认…": "Confirming…",
  "正在给「{who}」画谱——一位一位来，等它画完再画这位": "Drawing 「{who}」 — one at a time; wait until it finishes before drawing this contact",
  "正在解密联系人数据": "Decrypting contact data",
  "正在读聊天记录…": "Reading chat records…",
  "每批图片数": "Images per batch",
  "比如 2023 年夏天": "e.g. summer 2023",
  "没匹配「{q}」的联系人——清掉过滤字再看全名单。": "No contact matches 「{q}」 — clear the filter to see the full list.",
  "没找到「{q}」这个人。换个字试试，或者去「数据源」看看是不是还没导进来。": "「{q}」 not found. Try another character, or check the data source to see whether it has been imported.",
  "没有可提炼的文本消息": "No text messages to extract",
  "没有可提炼的新消息": "No new messages to extract",
  "没有可提炼的新消息，请删除任务后重新生成": "No new messages to extract; delete the task and regenerate",
  "没有转写出有效语音（整段可能都是旁音或静音）。点「重试」可再跑一次": 'No valid speech transcribed (the segment may be all side speech or silence). Tap "Retry" to run again',
  "没有需要描述的图片": "No images to describe",
  "没有需要描述的图片（零图片或已全部描述）": "No images to describe (none or all described)",
  "活跃时段": "Active hours",
  "消息 {msg} 条 → {batches} 批 · 共 {calls} 次 AI 调用": "{msg} messages → {batches} batches · {calls} AI calls in total",
  "消息 {msg} 条 → 均匀抽样 {kept} 批": "{msg} messages → evenly sampled {kept} batches",
  "消息形态": "Message types",
  "添加录音": "Add recording",
  "添加录音…": "Add recording…",
  "清掉各加密记录里的消息数据（需先解锁），不动已生成的脸谱": "Clear message data from encrypted records (unlock first); generated faces are untouched",
  "清掉这条录音在聊天仓里的转写轮次（原件早已不在磁盘）": "Clear this recording's turns from the chat store (source left disk long ago)",
  "清空过滤": "Clear filter",
  "清空队列": "Clear queue",
  "源图打不开（文件本身损坏）": "Source image cannot be opened (file corrupted)",
  "源图损坏 {n} 张": "Source corrupted {n}",
  "源图损坏": "Source corrupted",
  "源图损坏/缺失": "Source corrupted/missing",
  "源图没导出（数据根里只有微信缩略图）": "Source not exported (only WeChat thumbnails in data root)",
  "源图缺失 {n} 张": "Source missing {n}",
  "源图缺失": "Source missing",
  "源已失": "Source lost",
  "点「同步」重跑续传——已导出的部分不会重复搬": 'Tap "Sync" to resume — exported parts are not re-copied',
  "点一下换归属（默认对方发的）": "Tap to switch attribution (default: from the other)",
  "点开看大图": "Tap to view large",
  "现在续不了这一趟——看进度块里的原因（可能要先删了重新生成）": "This run cannot resume now — check the reason in the progress block (may need to delete and regenerate)",
  "生成失败": "Generation failed",
  "生成描述（{model}）": "Generate description ({model})",
  "生日": "Birthday",
  "用 AI 面板当前模型给未描述的图片写画面描述，按张计费": "Use the current AI panel model to write image descriptions for undescribed images; billed per image",
  "用已导入的消息生成": "Generate from imported messages",
  "用新导入的消息": "Use newly imported messages",
  "画": "Draw",
  "画到 ": "Up to ",
  "画到 {date}": "Up to {date}",
  "画脸谱": "Draw face",
  "画脸谱时图片描述每批的张数，一次 AI 调用一批（默认 20）": "Images per description batch when drawing a face; one AI call per batch (default 20)",
  "画谱中 {pct}%": "Drawing {pct}%",
  "画谱中": "Drawing",
  "画谱任务进行中——等它跑完再补描述": "Drawing task in progress — wait until it finishes before adding descriptions",
  "留下的片刻": "Kept moments",
  "留影": "Photo",
  "相交": "Relationship",
  "相册簿还是空的": "The album is still empty",
  "确认重建": "Confirm rebuild",
  "社交账号": "Social account",
  "称呼": "Name",
  "称呼（如 老妈）": "How to call (e.g. Mom)",
  "移出队列": "Remove from queue",
  "空 = 自动探测": "Blank = auto-detect",
  "空位": "Empty slot",
  "空位都留着": "Leave slots empty",
  "空册": "Empty album",
  "空页": "Empty page",
  "第 ": "Batch ",
  "第 {done}/{total} 批": "Batch {done}/{total}",
  "第 {i}/{total} 批 · {from} ~ {to} · {count} 条": "Batch {i}/{total} · {from} ~ {to} · {count} messages",
  "第 {i}/{total} 批失败，重试 {attempt}/{max}…": "Batch {i}/{total} failed, retry {attempt}/{max}…",
  "第 {page} 页 {half} · {state}": "Page {page} {half} · {state}",
  "第一张照片等着贴": "First photo waiting to be pasted",
  "等": "Wait",
  "等「{who}」画完": "Wait for 「{who}」 to finish",
  "等前一位收工": "Wait for the previous one to finish",
  "等同步完成": "Wait for sync to finish",
  "等录音跑完": "Wait for the recording to finish",
  "等待录音处理结束…": "Waiting for recording to finish…",
  "等待确认图片描述…": "Waiting to confirm image descriptions…",
  "等待确认画像生成…": "Waiting to confirm profile generation…",
  "等新照片": "Waiting for new photos",
  "系统消息": "System message",
  "素材升级重切为 {total} 批——前 {keep} 批边界没变接着用，其余重跑": "Material upgraded and re-split into {total} batches — first {keep} keep unchanged boundaries; the rest rerun",
  "素材水位": "Material level",
  "素材里没有能支撑的档案信息，未作补充": "Material had no profile information to support; no supplement was made",
  "素材：事件 {events} · 原话 {quotes} · 场景 {moments} · 特质 {traits}": "Material: events {events} · quotes {quotes} · moments {moments} · traits {traits}",
  "纪事 · 按月": "Chronicle · by month",
  "纪事": "Chronicle",
  "绘": "Render",
  "继续生成": "Continue generation",
  "继续生成——已完成的批次不重画": "Continue generation — completed batches are not redrawn",
  "继续生成：已完成 {done}/{total} 批": "Continue: done {done}/{total} batches",
  "继续画": "Continue drawing",
  "续跑": "Resume",
  "编年 + 按月交往事件": "Timeline + monthly interaction events",
  "编辑档案": "Edit profile",
  "缺声纹质心——先建质心再转写（本地跑，按语音量几分钟）…": "Missing voiceprint centroid — build the centroid before transcribing (local run, a few minutes depending on voice amount)…",
  "群聊纳入列表": "Included group chats",
  "聊天之外的也可以记：": "Things beyond chats can be noted too:",
  "聊天仓": "Chat store",
  "聊天仓里还没有这个人的消息——先在「补充素材」里补几笔，或到数据源导入微信记录。": 'No messages for this contact in the chat store — add a few notes in "Supplementary material" or import WeChat records from the data source.',
  "聊天记录": "Chat records",
  "聊天记录为空，无法提炼": "Chat records are empty; cannot extract",
  "聊天记录是空的——数据可能已被清空，请重新导入聊天数据后再画": "Chat records are empty — data may have been cleared; re-import chat data before drawing",
  "聊天里「我」那一侧的头像；默认用微信数据里导出的本人头像": 'The avatar of "me" in chats; defaults to your avatar exported from WeChat data',
  "职业": "Occupation",
  "脸谱 · {name}": "Face · {name}",
  "脸谱已生成": "Face generated",
  "脸谱数据在保险库里——解锁后才能查看": "Face data is in the vault — unlock to view",
  "脸谱数据在加密保库里 —— 解锁后才能查看。聊天原文只在本机提炼，不落盘。": "Face data is in the encrypted vault — unlock to view. Chat text is extracted on-device only and never written to disk.",
  "脸谱数据根不存在——先到设置里确认数据源目录": "Face data root does not exist — check the data source folder in Settings",
  "脸谱生成于 {date}": "Face generated on {date}",
  "脸谱面板打开失败，请重试": "Failed to open the face panel; please retry",
  "脸谱：{name}": "Face: {name}",
  "落盘": "Write to disk",
  "落盘并导入 {n} 张": "Write and import {n} images",
  "落盘并导入 {n} 条": "Write and import {n} messages",
  "补人物档案": "Supplement profile",
  "补充素材": "Supplementary material",
  "补充背景": "Supplement background",
  "补画脸谱": "Redraw face",
  "补画谱素材图": "Supplement drawing material images",
  "要删除，请重输主密码确认。": "Re-enter the master password to confirm deletion.",
  "视频标签": "Video label",
  "视频消息以时长标签进时间线": "Video messages enter the timeline with a duration label",
  "解密中": "Decrypting",
  "解密完就摊开": "Will open once decrypted",
  "解除敏感标注": "Remove sensitive flag",
  "认识方式": "How met",
  "认识时间": "Met since",
  "记随手记": "Add a note",
  "设置头像": "Set avatar",
  "该联系人可能没有微信语音样本": "This contact may have no WeChat voice sample",
  "该联系人还没有微信语音素材": "This contact has no WeChat voice material yet",
  "该联系人还没有微信语音素材，质心建不出来——本次按「非我即对方」降级跑；先做数据源导入再回来重建": 'This contact has no WeChat voice material, so a centroid cannot be built — this run falls back to "only me vs. other"; import from the data source first, then rebuild',
  "语音 {n} 条": "Voice {n}",
  "语音消息以转写文本进时间线；转写引擎在设置面板「AI → 语音转写」里选择": "Voice messages enter the timeline as transcribed text; choose the transcription engine in Settings → AI → Voice transcription",
  "请输入主密码确认": "Please enter the master password to confirm",
  "读不到这个人的聊天记录——保险库记录缺失或损坏，重开面板再试一次。": "Cannot read this contact's chat records — vault record missing or corrupted; reopen the panel and retry.",
  "读聊天记录时出错了——重开面板再试一次。": "Error reading chat records — reopen the panel and retry.",
  "谁主动": "Who initiated",
  "谁先开口": "Who spoke first",
  "账": "Ledger",
  "账号": "Account",
  "账本里还没有轮次——转写跑完才会有。": "No turns in the ledger yet — they appear after transcription finishes.",
  "质心建不出来（{detail}）——本次按「非我即对方」降级跑；先做数据源导入再回来重建": 'Centroid cannot be built ({detail}) — this run falls back to "only me vs. other"; import from the data source first, then rebuild',
  "质心构建失败：{err}（没有质心也能处理录音，按降级阶梯归属）": "Centroid build failed: {err} (recordings can still be processed without a centroid, attributed via fallback ladder)",
  "起点 = 这条录音开始录的时刻（不是复制进来的时刻）；转写轮次的绝对时间靠它推。之后也能在行上改。": "Start = when the recording began (not when it was copied in); absolute times of turns are derived from it. It can also be edited on the row later.",
  "起点 {time}": "Start {time}",
  "起点": "Start",
  "起点写盘失败——数据根可能不可写": "Failed to write start — data root may be read-only",
  "路径含 % 字符，Windows 命令行会误解析：{v}——请把这个目录挪到不含 % 的路径再试": 'Path contains "%", which the Windows command line mis-parses: {v} — move this folder to a path without "%" and retry',
  "跳过 {n} 位": "Skipped {n}",
  "身边人": "Person",
  "转写中": "Transcribing",
  "转写完成 · {n} 轮{tail}": "Transcription done · {n} turns{tail}",
  "转写完成": "Transcription done",
  "转写完成但还没进时间线——点这里按轮次并仓": "Transcription done but not in the timeline yet — tap here to merge turns",
  "近况": "Status",
  "还有 {n} 张 · 继续看": "{n} more · keep looking",
  "还没扫描。到「设置 → 脸谱 → 数据源」粘贴数据根目录路径，再点右上「同步」。": 'Not scanned yet. Paste the data root path in "Settings → Faces → Data source", then tap "Sync" in the upper right.',
  "还没扫描。点右上「同步」从微信取数，或等同步完成后自动刷新。": 'Not scanned yet. Tap "Sync" in the upper right to fetch from WeChat, or wait for auto-refresh after sync.',
  "还没有人物": "No contacts yet",
  "还没有勾选联系人": "No contact selected yet",
  "还没有可画的消息素材——点右上「数据源」导入后再画": 'No message material to draw yet — import from the "Data source" in the upper right before drawing',
  "还没有导入记录。": "No import record yet.",
  "还没有录音。AAC / M4A / MP3 都行——时间默认取文件名或文件属性，说话人分离与转写交给本地管线。": "No recordings yet. AAC / M4A / MP3 work — time defaults to filename or file attributes; speaker separation and transcription are handled by the local pipeline.",
  "还没有脸谱素材——先导入并画脸谱，AI 才有据可依": "No face material yet — import and draw a face first so AI has something to work from",
  "还没洗出来": "Not rendered yet",
  "还没画过脸谱": "No face drawn yet",
  "还没补过图片。": "No images added yet.",
  "还没记过——上面写一条，就落在这一列。": "Nothing noted yet — write one above; it lands in this column.",
  "还没贴一张照片": "No photo pasted yet",
  "还没贴到这一页": "Not pasted to this page yet",
  "这一批做完就暂停": "Pause after this batch",
  "这一页没有可显示的消息。": "No messages to show on this page.",
  "这个人已经有画成的脸谱——删除会连同脸谱正文、聊天仓、随手记与头像一起销毁，不可恢复。": "This contact already has a face drawn — deletion destroys the face body, chat store, notes and avatar together; unrecoverable.",
  "这个人的脸谱还没画完——删掉要从头再画，未完成的任务一并停掉。": "This face is unfinished — deleting means redrawing from scratch; unfinished tasks are stopped too.",
  "这个人还没画过脸谱——删掉之后要重新导入才能再画。": "No face drawn for this contact — after deleting, re-import before drawing again.",
  "这个任务接不上了，请点「重新生成」": 'This task cannot resume; tap "Regenerate"',
  "这个目录里没有扫到联系人——确认微信已登录、同步已完成，或数据根目录选对了。": "No contacts scanned in this folder — confirm WeChat is logged in, sync is done, or the data root folder is correct.",
  "这些文件字节完全相同": "These files are byte-identical",
  "这些消息还没画过脸谱——画完脸谱后这里会有完整的互动统计（月度分布 / 回复时延 / 活跃时段）。": "No face drawn for these messages yet — after drawing, full interaction stats appear here (monthly distribution / reply latency / active hours).",
  "这些联系人": "These contacts",
  "这位联系人已不在库里": "This contact is no longer in the store",
  "这张图读不动或没写进 vault——换一张图片再试": "This image cannot be read or was not written to the vault — try another image",
  "这张已经没有敏感标注了": "This one is no longer flagged sensitive",
  "这张被判为敏感内容、已跳过描述——点一下解除标注并重试": "This one was flagged sensitive and skipped description — tap to unflag and retry",
  "这条录音的原件已不在磁盘——删除会清掉聊天仓里那 {n} 条转写轮次，统计与画谱素材跟着减{tail}。": "This recording's source left disk — deletion clears its {n} stored turns; stats and drawing material decrease accordingly{tail}.",
  "这条录音还在转写——等它跑完再点「并仓」": 'This recording is still transcribing — wait until it finishes before tapping "Merge"',
  "这条还没进聊天仓——删除只清账本与派生档{tail}。": "This is not in the chat store yet — deletion clears only the ledger and derived files{tail}.",
  "这次导入还没有互动统计（旧版数据）。从数据源再导入一次即可生成。": "No interaction stats for this import yet — legacy data. Re-import from the data source to generate them.",
  "进程异常退出": "Process exited abnormally",
  "进程异常退出（没有留下原因）": "Process exited abnormally (no reason recorded)",
  "选图片…": "Choose image…",
  "选择图片": "Choose image",
  "选择头像图片": "Choose avatar image",
  "选择录音": "Choose recording",
  "逐轮时间轴 · {n} 轮 · 并成 {seg} 段{side}": "Turn timeline · {n} turns · {seg} segments{side}",
  "逐轮时间轴（含被滤的旁音轮）——复核我们没误杀": "Turn timeline (incl. filtered side-speech turns) — review for false drops",
  "逐轮转写": "Turn-by-turn transcription",
  "通话 / 见面录音": "Call / meeting recording",
  "都算「{tag}」": "Count as 「{tag}」",
  "采集提炼": "Collect & extract",
  "重复 {n} 条未再入库": "{n} duplicates not imported",
  "重复": "Duplicate",
  "重建会覆盖现在的声纹质心——确认重建？": "Rebuild overwrites the current voiceprint centroid — confirm rebuild?",
  "重建质心": "Rebuild centroid",
  "重排录音轮次": "Re-align recording turns",
  "重画": "Redraw",
  "重要日子": "Important date",
  "重试失败项": "Retry failed",
  "重试失败项——已完成的产物与批次不重跑": "Retry failed items — completed outputs and batches are not rerun",
  "重试描述没有跑：{reason}": "Retry description did not run: {reason}",
  "队列已是空的": "Queue is already empty",
  "随手记": "Note",
  "随手记一件事": "Jot something down",
  "随手记还没写内容": "Note has no content yet",
  "隐私": "Privacy",
  "非桌面端读不了本机文件——录音导入只在桌面端可用": "Non-desktop cannot read local files — recording import is desktop-only",
  "顿号分隔，如 爬山、摇滚、推理小说": "Separated by 、, e.g. hiking, rock, mystery novels",
  "顿号分隔：反感的事 / 雷点": "Separated by 、: dislikes / dealbreakers",
  "顿号分隔：话题 / 送礼参考": "Separated by 、: topics / gift ideas",
  "预处理中…": "Preprocessing…",
  "预处理产物已覆盖全部待办，直接合并升级，无需起预处理进程": "Preprocessing outputs cover all pending items; merge and upgrade directly, no preprocessing process needed",
  "预处理失败：工具报错，没有给出原因": "Preprocessing failed: tool reported an error with no reason",
  "预处理完成": "Preprocessing done",
  "预处理完成{fail}，开始组装素材…": "Preprocessing done{fail}; assembling material…",
  "预处理导出的联系人数据目录，粘贴完整路径；空 = 数据源页提示先配置": "Folder of contact data exported by preprocessing; paste the full path; blank = data source page prompts to configure first",
  "预处理进程异常退出，没有给出原因": "Preprocessing process exited abnormally with no reason",
  "（其中旁音 {c}）": " ({c} side speech)",
  "（崩在{phase}阶段）": " (crashed at {phase})",
  "（已完成 {n} 批）": " ({n} batches done)",
  "（清掉 {n} 项）": " ({n} cleared)",
  "（空消息）": " (empty message)",
  "（空转写）": " (empty transcription)",
  "（群）": " (group)",
  "（账本收尾标记缺失，已按全部轮次）": " (ledger end marker missing; all turns used)",
  "（重复：{names}）": " (duplicates: {names})",
  "，{n} 条失败待补齐": ", {n} failed to fill",
  "，旧明文文件已清理": ", legacy plaintext files cleaned",
  "，未完成的任务一并停掉": ", unfinished tasks stopped too",
  "，未完成的录音转写一并停掉": ", unfinished recording transcriptions stopped too",
  "，未完成的画谱任务与录音转写一并停掉": ", unfinished drawing tasks and recording transcriptions stopped too",
  "；原件保留，行已回落「待处理」": '; source kept, row reverted to "Pending"',
  "；最后进度：{text}": "; last progress: {text}",
  "；脸谱正文不会跟着变": "; the face body does not change",
  "；脸谱正文不会跟着变，要反映得重新画谱（花钱）": "; the face body does not change; re-draw (costs AI calls) to reflect it",
  // ── 常量原值（经 t(常量) 透出，身份/阶段标签不做比对） ──
  "未找到脸谱工具包：到「设置 → 通用 → 在线资源」里下载「脸谱工具包」，下载完即可用（Python 依赖另见该组提示）": 'Face toolkit not found: download "Face toolkit" in "Settings → General → Online resources"; it works after download (see that group for Python dependencies)',
  "取密钥": "Fetch key",
  "解密数据库": "Decrypt database",
  "统计联系人": "Count contacts",
  "头像源": "Avatar source",
  "媒体导出": "Media export",
  "派生图片档": "Derived image files",
  "图片关联表": "Image mapping"
};

// src/i18n/en/secondbrain.ts
var EN_SECONDBRAIN = {
  // ── 主面板 / 概览 ──
  "索引健康": "Index healthy",
  "索引偏差 {n} 行": "Index off by {n} rows",
  "索引一致": "Index consistent",
  "向量 {a} 行 / 块 {b} 个": "Vectors {a} rows / {b} chunks",
  "占用 {size}": "Size {size}",
  "暂无向量文件": "No vector file yet",
  "上次索引 {when}": "Last indexed {when}",
  "{n} 个来源": "{n} sources",
  "书的向量模型：{models}（当前嵌入模型 {current}）——不一致时书只能看统计，问答里可能搜不到": "Book vector models: {models} (current embedding {current}) — when mismatched, books show stats only and may not appear in Q&A.",
  "最新 {n} 条": "Latest {n}",
  "自动建链 {n} 条": "Auto-linked {n}",
  "{n} 篇 · {c} 段已入脑": "{n} notes · {c} chunks stored",
  "{base} · {b} 本书": "{base} · {b} books",
  "近 12 周向量化": "Vectors, last 12 weeks",
  "最近向量化": "Latest vectorizing",
  "库摘要": "Library summary",
  "近期动态": "Recent activity",
  "增量更新": "Incremental update",
  "全量重建": "Full rebuild",
  "初始化向量数据库": "Initialize vector database",
  "开始向量化": "Start vectorizing",
  "准备中…": "Preparing…",
  "等 {n} 本": "and {n} more",
  "书籍": "Books",
  "书籍 {n} 本": "{n} books",
  "{n} 本 / {c} 块": "{n} books / {c} chunks",
  "{c} 块": "{c} chunks",
  "{n} 篇 / {c} 段": "{n} notes / {c} chunks",
  "没有符合条件的文件": "No files match",
  "返回第二大脑": "Back to Second Brain",
  "问答": "Q&A",
  "AI 设置": "AI settings",
  "灵感参考": "Insight references",
  "清空对话": "Clear chat",
  "继续追问，或指定只从某个盒子找…": "Follow up, or limit to a specific box…",
  "发送": "Send",
  "刚问": "You",
  "正在检索 {n} 条相关段落…": "Searching {n} related chunks…",
  "还没有提问。<br>在下面问第一句。": "No questions yet.<br>Ask your first one below.",
  "本次问题": "Question",
  "再顺着这个思路追问下去": "Follow up on this",
  "顺着追问": "Follow up",
  "回答后，检索到的笔记会列到这里": "References retrieved after answering will appear here.",
  "本次依据": "References",
  "笔记": "Notes",
  "点条目打开原文；依据按最近一轮回答更新。": "Click an entry to open the note. References update after the latest answer.",
  "已锁定当前上下文": "Context locked",
  "正在跟随光标": "Following cursor",
  "当前笔记": "Current note",
  "已锁定": "Locked",
  "锁定": "Lock",
  "未打开笔记": "No open note",
  "把光标放到正文里，这里会显示正在读的那句话。": "Place the cursor in the body; the sentence being read will show here.",
  "打开书": "Open book",
  "插入引用": "Insert citation",
  "已钉住": "Pinned",
  "钉住": "Pin",
  "跟随光标与文件变更": "Follows cursor and file changes",
  "{c} 条 · {s} 个来源": "{c} items · {s} sources",
  "最近一周没有新入脑的笔记与关联，一切安静。": "No new notes or links this past week — all quiet.",
  "正在聚合本周动态…": "Aggregating this week's activity…",
  "周": "w",
  "{w} 周前": "{w}w ago",
  " 篇新增笔记": " new notes",
  " 条新增关联": " new links",
  " 处主题撞车": " topic overlaps",
  "字符": "Chars",
  "向量维度": "Vector dim",
  "{n} 维": "{n} dim",
  "平均段长": "Avg chunk len",
  "平均每篇 {n} 段": "{n} chunks avg per note",
  "存储占用": "Storage",
  "meta {m} + 向量 {v}": "meta {m} + vectors {v}",
  "共 {n} 篇笔记": "{n} notes total",
  "共 {n} 个向量块": "{n} vector chunks total",
  "共 {n} 字": "{n} chars total",
  "嵌入模型 {m} · 维度变更需重建索引": "Embedding model {m} · rebuild index after dim change",
  // ── 参考浮窗 ──
  "从当前笔记联想": "Related to current note",
  "切换：标题 / 标题+内容": "Toggle: title / title+content",
  "AI 对话": "AI chat",
  "切换：标题+内容": "Toggle: title+content",
  "切换：仅标题": "Toggle: title only",
  "已锁定当前上下文，停止自动跟随": "Context locked; auto-follow stopped",
  "已恢复跟随光标": "Resumed cursor following",
  "打开一篇笔记，参考会跟着光标走": "Open a note and references follow the cursor",
  "把光标放到正文里，这里会跟着联想": "Place the cursor in the body to get related ideas here",
  "检索中…": "Searching…",
  "⚠ 向量检索暂不可用，已降级为文本匹配": "⚠ Vector search unavailable; falling back to text match",
  "检索失败：请检查 Ollama 服务后重试": "Search failed: check the Ollama service and retry",
  "上下文已锁定": "Context locked",
  "强相关": "Strong match",
  "可直接引用": "Citable",
  "擦边线索": "Tangential",
  "值得看一眼": "Worth a look",
  "书籍命中 · 匹配度 {pct}%": "Book hit · match {pct}%",
  "高度重合": "High overlap",
  "可作旁证": "Supporting",
  "{n} 段": "{n} chunks",
  "今天 {hh}:{mm}": "Today {hh}:{mm}",
  "昨天 {hh}:{mm}": "Yesterday {hh}:{mm}",
  "{y} 年 {m} 月 {d} 日": "{y}-{m}-{d}",
  "书籍命中不能插入笔记引用": "Book hits cannot be cited as a note reference",
  "没有打开的编辑器": "No editor open",
  "已插入引用": "Citation inserted",
  "匹配度 {pct}%": "Match {pct}%",
  "关闭 (Esc)": "Close (Esc)",
  "展开": "Expand",
  "复位位置": "Reset position",
  "{title}（悬停展开）": "{title} (hover to expand)",
  // ── 移动端面板 ──
  "参考": "Reference",
  "暂无相关笔记": "No related notes",
  "向第二大脑提问，回车发送…": "Ask the Second Brain; press Enter to send…",
  "你好！每次提问会独立检索 {n} 篇笔记作答。": "Hi! Each question retrieves {n} notes independently to answer.",
  "你好！每次提问会独立检索 {n} 条笔记辅助回答。": "Hi! Each question retrieves {n} notes to help answer.",
  "出错了：": "Something went wrong: ",
  // ── 对话面板 ──
  "未配置 AI": "AI not configured",
  "主设置 → AI 配置：填好密钥与模型后，问答才能用": "Main Settings → AI: fill in the key and model before Q&A can work",
  "{n} 条依据": "{n} references",
  "已停止生成。": "Generation stopped.",
  "将清空全部对话历史并写盘，确定继续吗？": "This clears all chat history and saves it. Continue?",
  // ── 每周动态 ──
  "新增笔记 {n} 篇": "{n} new notes",
  "新增关联 {n} 条": "{n} new links",
  "{n} 篇与既有内容高度重合": "{n} notes heavily overlap existing content",
  "本周{parts}。": "This week: {parts}.",
  "文件不存在或已被移动": "File not found or moved",
  "读取动态数据失败，请稍后重开。": "Failed to load activity data; reopen later.",
  "主题撞车提示": "Topic overlaps",
  "新增笔记": "New notes",
  "新增笔记较多，仅显示最近 {n} 条。": "Many new notes; showing the latest {n}.",
  "新增关联": "New links",
  "新增关联较多，仅显示最近 {n} 条。": "Many new links; showing the latest {n}.",
  "撞车提示较多，仅显示相似度最高的 {n} 条。": "Many overlaps; showing the top {n} by similarity.",
  "最近一份（{range}）": "Latest digest ({range})",
  "{n} 篇新增": "{n} new",
  "{n} 条关联": "{n} links",
  "{n} 处撞车": "{n} overlaps",
  // ── 索引 / 初始化流程 ──
  "重新索引": "Reindex",
  "将清空现有向量索引，按当前索引范围（三个盒子与额外检索目录）全部重嵌入（约等于首次初始化全量跑一遍）。期间参考侧边栏与对话的向量检索会降级为文本匹配。确定继续吗？": "This clears the current vector index and re-embeds everything in the current index range (the three boxes plus extra search folders) — roughly a full first-time init. During this, reference and chat vector search falls back to text match. Continue?",
  "开始重建": "Start rebuild",
  "正在初始化向量数据库": "Initializing vector database",
  "正在同步索引": "Syncing index",
  "第二大脑：{n} 段向量化失败，请检查 Ollama 服务": "Second Brain: {n} chunks failed to vectorize; check the Ollama service",
  "正在重建向量数据库": "Rebuilding vector database",
  "重建未完成：正在检测本机 Ollama…": "Rebuild unfinished: checking local Ollama…",
  "重试重建": "Retry rebuild",
  "重建失败：": "Rebuild failed: ",
  "Embedding 模型已更换，正在重建向量索引": "Embedding model changed; rebuilding vector index",
  "没有成功向量化任何内容：正在检测本机 Ollama…": "Nothing vectorized: checking local Ollama…",
  "重试初始化": "Retry init",
  "三个盒子与额外检索目录内都没有可索引的笔记：请检查 ⚙️ 设置中的「目录与分类」": 'No indexable notes in the three boxes and extra folders: check ⚙️ Settings → "Folders & categories"',
  "没有可索引的正文：索引范围内的笔记都是空文件、只有 frontmatter，或是没有文字的空白板": "No indexable body: notes in range are empty, frontmatter-only, or blank boards",
  "初始化失败：": "Init failed: ",
  "（移动端需在 AI 面板配置「移动端远程地址」）": '(On mobile, set "Mobile remote address" in the AI panel)',
  "没有成功向量化任何内容": "Nothing vectorized",
  "重建未完成": "Rebuild unfinished",
  "{head}：Ollama 没在运行。": "{head}: Ollama is not running.",
  "Windows 从开始菜单打开它（或命令行跑 ollama serve），macOS 打开 Ollama.app，任务栏出现羊驼图标后重试": "On Windows, launch it from the Start menu (or run ollama serve); on macOS, open Ollama.app, then retry once the alpaca icon appears in the task bar",
  "{head}：Ollama 在跑，但本机一个模型都还没拉。跑 ollama pull bge-m3（约 1.2 GB）后重试": "{head}: Ollama is running but no model is pulled yet. Run ollama pull bge-m3 (~1.2 GB) and retry",
  "{head}：Ollama 与模型都在，这一段却没跑通。可换 qwen3-embedding:8b 试试，": "{head}: Ollama and the model are up, but this step failed. Try qwen3-embedding:8b,",
  "或到「设置 → 关于 → 环境自检」看详细": "or check Settings → About → Environment self-test for details",
  // ── 设置项 ──
  "对话": "Chat",
  "石墨": "Graphite",
  "服务": "Service",
  "额外检索目录": "Extra search folders",
  "额外纳入检索的笔记文件夹": "Extra note folders included in search",
  "选择额外检索目录": "Choose extra search folders",
  "目录前缀语义：勾选祖先目录即覆盖其下全部子目录": "Folder prefix: checking a parent folder covers all its subfolders",
  "选择": "Select",
  "暂未选择（三个盒子已自动纳入）": "None selected (the three boxes are included automatically)",
  "检索": "Search",
  "参考结果数 TopK": "Reference Top-K",
  "参考侧返回的近邻条数": "Neighbors returned by the reference side",
  "对话参考结果数": "Chat reference count",
  "对话时注入上下文的参考条数": "References injected into chat context",
  "最大历史记录": "Max history",
  "对话保留的历史轮数上限": "Max chat rounds kept",
  "第二大脑设置": "Second Brain settings",
  // ── 向量库状态 / 进度 ──
  "✅ 向量库已清空（索引范围内没有文件）": "✅ Vector store cleared (no files in index range)",
  "⚠️ 索引范围内没有文件": "⚠️ No files in index range",
  "✅ 向量库已最新（清理 {n} 个失效条目）": "✅ Vector store up to date ({n} stale entries removed)",
  "✅ 向量库已最新": "✅ Vector store up to date",
  "✅ 向量化完成（无新内容）": "✅ Vectorizing done (nothing new)",
  "已暂存 {n}/{total} 段（此时关闭也会保留进度，重开自动继续）": "Checkpointed {n}/{total} chunks (progress kept on close; resumes on reopen)",
  "向量化: {p}/{total} chunks ({files} 篇文件, {pct}%)": "Vectorizing: {p}/{total} chunks ({files} files, {pct}%)",
  "✅ 向量化完成：{total} 篇文件，{n} 个段落": "✅ Vectorizing done: {total} files, {n} chunks",
  "⚠️ {failed} 段向量化失败，请检查 Ollama 服务": "⚠️ {failed} chunks failed; check the Ollama service",
  "查询向量维度 {a} 与索引维度 {b} 不符（索引需重建）": "Query vector dim {a} does not match index dim {b} (index needs rebuild)",
  "向量检索超时（{s}s）": "Vector search timed out ({s}s)",
  "✅ 远程 Ollama 已连接": "✅ Remote Ollama connected",
  "✅ TF-IDF 就绪（{n} 段）": "✅ TF-IDF ready ({n} chunks)",
  "⚠️ 没有符合条件的文件": "⚠️ No files match",
  // ── Ollama / 向量校验错误 ──
  "Ollama 无响应（超过 {s}s 未应答）：{url}": "Ollama not responding (no reply in {s}s): {url}",
  "Ollama 错误: {status}": "Ollama error: {status}",
  "向量为空": "Empty vector",
  "向量无效（全零或含非有限分量）": "Invalid vector (all zeros or non-finite components)",
  "批量向量结果与输入不匹配（{a}/{b}）": "Batch vector count mismatch with input ({a}/{b})",
  "批量向量含无效向量（零向量/非有限分量/维度不齐）": "Batch contains invalid vectors (zero / non-finite / uneven dims)",
  // ── 自动关联 ──
  "自动关联：已为文献笔记新建关联 {n} 条": "Auto-link: created {n} links for the literature note",
  "自动关联：embedding 服务不可达，已入队待服务恢复后自动处理": "Auto-link: embedding service unreachable; queued to retry when it recovers",
  "自动关联处理失败：{e}": "Auto-link failed: {e}",
  "自动关联：处理中 {cur}/{total} 篇": "Auto-link: processing {cur}/{total} notes",
  "本批新建关联 {n} 条": "{n} links created in this batch",
  "{n} 篇笔记关联处理失败，已入队稍后自动重试": "{n} notes failed to link; queued for later retry",
  "待处理关联：处理中 {cur}/{total} 篇": "Pending links: processing {cur}/{total} notes",
  "待处理关联已处理完毕：{processed} 篇 / 新建 {created} 条": "Pending links done: {processed} notes / {created} links created",
  "{n} 篇待处理关联处理失败，已保留队列下次重试": "{n} pending links failed; kept in queue for next retry",
  "已清理 {n} 条失效关联": "Removed {n} stale links",
  // ── 教程 / 兜底书名 ──
  "三分钟看懂第二大脑": "The Second Brain in three minutes",
  "索引怎么建、参考浮窗与问答怎么用、阅读器的书怎么并进来源分布——一集讲完。": "How the index is built, how to use the reference panel and Q&A, and how reader books join the source breakdown — all in one episode.",
  "书": "Book",
  "向量块": "Chunks",
  "{n} 篇笔记": "{n} notes",
  "三个盒子（文献、卡片、主题）之外的额外检索范围，可填多个，用英文逗号分隔，按 vault 内相对路径解析。留空就是只额外检索三个盒子（bz-reader 的划线想法镜像目录始终在检索范围里，不用填）。加进来的目录在下一轮增量索引时进库，不需要重建整个索引；把目录摘掉也不会立刻清掉它已经建好的向量。": "Extra search scope beyond the three boxes (literature, cards, topics). Add several, separated by commas, resolved as vault-relative paths. Leave empty to search only the three boxes (the bz-reader highlight mirror folder is always included; no need to add it). Added folders enter the index on the next incremental refresh — no full rebuild needed. Removing a folder does not immediately delete its existing vectors.",
  "参考检索每次从向量库召回的近邻条数，1 到 50。它是重排之前的召回量：先按这个数把候选捞出来，再交给 rerank 重新排序，所以调大之后重排有更多可选，代价是每次检索的计算量更高。它只作用于参考面板，跟对话侧那一行各算各的，也不钳制对话的条数。": "How many neighbors the reference search recalls from the vector store per query, 1–50. This is the pre-rerank recall: candidates are pulled out at this number, then reranked. Raising it gives rerank more to choose from, at a higher compute cost per search. Applies only to the reference panel; it is independent from the chat-side count and does not cap it.",
  "和小橘对话时，往上下文里注入多少条检索结果，1 到 50。它与上面的参考结果数各自独立召回、互不钳制，也不共用候选池。调大模型能看到更多材料，每次提问消耗的 token 也更高；对话保留多少轮历史是另一个键，不受这里影响。": "How many retrieved results are injected into the context when chatting, 1–50. This recalls independently from the reference count above; neither caps the other and they do not share a candidate pool. Higher means more material, at a higher token cost per question. How many chat rounds are kept is a separate setting, unaffected here."
};

// src/i18n/en/encrypt-dock.ts
var EN_ENCRYPT_DOCK = {
  // ---- 解锁屏四域常量（LOCK_KIND_META 标签，经 t(const) 消费） ----
  "保险库已上锁": "Vault locked",
  "解锁前，笔记正文与附件均以密文保存": "Notes and attachments are stored as ciphertext until unlocked",
  "笔记条目": "Notes",
  "随库附件": "Vault attachments",
  "附件密文": "Attachment ciphertext",
  "解锁前，平台与口令均以密文保存": "Platforms and passwords are stored as ciphertext until unlocked",
  "加密日记已上锁": "Encrypted diary locked",
  "解锁前，加密日记条目与附件均为密文": "Diary entries and attachments are ciphertext until unlocked",
  "加密条目": "Entries",
  "加密日记": "Encrypted diary",
  "联系人": "Contacts",
  "随记录附件": "Record attachments",
  "主密码不会存储 · 遗忘将无法恢复密文": "Master password is never stored · if forgotten, ciphertext cannot be recovered",
  // ---- 保险库主面板 / 导航 ----
  "概览": "Overview",
  "资产档案": "Assets",
  "打开保险库体检": "Open vault health check",
  "保险库健康": "Vault healthy",
  "未体检": "Not checked",
  "保险库为空": "Vault empty",
  "未体检 · 点此体检": "Not checked · tap to run a check",
  "体检通过 · {at}": "Check passed · {at}",
  "{n} 个待处理 · 点此查看": "{n} pending · tap to view",
  "立即上锁": "Lock now",
  "已解锁时长": "Time unlocked",
  "搜索全部资产…": "Search all assets…",
  "搜索笔记…": "Search notes…",
  "保险库：点击打开": "Vault: click to open",
  "保险库初始化失败，请重试": "Vault failed to initialize, please retry",
  "保险库已锁定": "Vault locked",
  "保险库本来就是锁着的": "The vault was already locked",
  // ---- 概览统计 / 最近动态 ----
  "还没有动态": "No recent activity yet",
  "笔记或日记入库后，最近动态在这里显示": "Recent activity appears here after notes or diary entries are stored",
  "保险库已解锁 · 笔记集中管理": "Vault unlocked · notes managed in one place",
  "{n} 项资产": "{n} assets",
  " · 尽在掌握": " · all in hand",
  "同一把主密码 · AES-256-GCM": "One master password · AES-256-GCM",
  "存入笔记": "Store note",
  "正文与附件全量密文": "Body and attachments fully encrypted",
  "还没有笔记": "No notes yet",
  "个": "items",
  "随笔记一并加密镜像": "Encrypted alongside the note",
  "附件镜像密文字节": "Attachment ciphertext size",
  "最近加密": "Recently encrypted",
  "查看全部 →": "View all →",
  "保险库体检": "Vault checkup",
  "查看 →": "View →",
  "完整性校验": "Integrity check",
  "{n} 个附件 · {path}": "{n} attachments · {path}",
  " · {n} 个附件": " · {n} attachments",
  "无附件": "No attachments",
  "{path} · 已移出": "{path} · moved out",
  "{path} · 已还原该段": "{path} · this section restored",
  "解密预览": "Decrypt preview",
  "取出还原": "Restore",
  "销毁": "Destroy",
  "图文预览": "Preview",
  "还原回日记": "Restore to diary",
  "复制正文": "Copy body",
  "彻底销毁": "Permanently destroy",
  "附件镜像": "Attachment mirror",
  "加密时间": "Encrypted at",
  "原笔记正文已 100% 密文化；双击列表行可压缩预览（原图按需加载原层）。": "The original note body is fully encrypted. Double-click a row for a compressed preview (original layer loads on demand).",
  "正文": "Body",
  "（未解密预览）": "(preview not decrypted)",
  "图片与视频": "Images & videos",
  "附件": "Attachments",
  "加密于": "Encrypted",
  // ---- 进度通知 / 操作反馈 ----
  "已处理 {done}/{total}": "Processed {done}/{total}",
  "{base} · 当前：{name}": "{base} · current: {name}",
  "{msg}（{n} 个文件）": "{msg} ({n} files)",
  "加密结构升级": "Encrypting structure upgrade",
  "重加密密文镜像": "Re-encrypting ciphertext mirrors",
  "加密结构升级完成，修改主密码已可用": "Structure upgrade complete; changing the master password is now available",
  "加密结构升级已中止（保险库上锁）：下次解锁自动继续": "Structure upgrade paused (vault locked): resumes automatically on next unlock",
  "加密结构升级失败：数据未受影响，下次解锁自动重试": "Structure upgrade failed: data untouched; will retry automatically on next unlock",
  // ---- 设置项（schema） ----
  "钢灰": "Steel gray",
  "关闭保险库窗口立即自动上锁": "Lock automatically when the vault panel closes",
  "预览": "Preview",
  "生成压缩预览": "Generate compressed previews",
  "加密时生成图片视频的压缩预览": "Generate compressed previews for images and videos when encrypting",
  "加密图片与视频时同时生成压缩预览层，之后不解密即可看缩略图。下面「预览长边」「预览质量」两行是它的子项，开关关闭时一并隐藏。": 'When encrypting images and videos, a compressed preview layer is generated so thumbnails can be viewed without decrypting. "Preview long edge" and "Preview quality" below are its sub-items; they hide when this toggle is off.',
  "预览长边": "Preview long edge",
  "预览图目标长边像素": "Target long-edge pixels for preview images",
  "预览质量": "Preview quality",
  "JPEG 图像压缩质量": "JPEG image compression quality",
  "预览自动加载原图": "Auto-load original on preview",
  "打开预览自动解密原图": "Decrypt the original image automatically when opening a preview",
  "默认关。开启后打开预览即自动解密全部原图替换缩略图，因此明显变慢；明文以 Blob URL 形式短暂驻留内存，关闭预览时统一 revokeObjectURL 回收。": "Off by default. When on, opening a preview decrypts all originals and replaces thumbnails, which is noticeably slower. Plain text briefly stays in memory as a Blob URL and is revoked when the preview closes.",
  // ---- 体检弹窗 ----
  "体检中…": "Checking…",
  "发现的异常": "Issues found",
  "检查中 {done}/{total} · {name}": "Checking {done}/{total} · {name}",
  "体检失败：{msg}": "Checkup failed: {msg}",
  "体检完成：{n} 个问题": "Checkup done: {n} issues",
  "保险库已上锁，无法体检": "Vault locked; checkup unavailable",
  "损坏镜像（{n}）——不可清理，请从备份恢复后重试还原": "Corrupted mirrors ({n}) — cannot be cleaned; restore from backup before retrying",
  "损坏的密文镜像，删除即丢失数据": "Corrupted ciphertext mirror; deleting it loses data",
  "附件镜像缺失（{n}）——还原时该附件将不可用": "Missing attachment mirrors ({n}) — the attachment will be unavailable on restore",
  "全部镜像完整（解密+指纹校验通过）": "All mirrors intact (decryption + fingerprint verified)",
  "可清理（{n}）：{dead} 个失效条目、{orphan} 个孤儿密文": "Cleanable ({n}): {dead} dead entries, {orphan} orphaned ciphertexts",
  "可清理：无": "Cleanable: none",
  "清理勾选项 ({n})": "Clean selected ({n})",
  "未勾选任何可清理项": "No cleanable items selected",
  "{n} 条失效条目（含残余附件镜像）": "{n} dead entries (including leftover attachment mirrors)",
  "{n} 个孤儿密文": "{n} orphaned ciphertexts",
  "清理确认": "Cleanup confirmation",
  "{parts}将永久删除，不可恢复": "{parts} will be permanently deleted and cannot be recovered",
  "永久删除": "Delete permanently",
  "{n} 个失效条目": "{n} dead entries",
  "已清理：{parts}": "Cleaned: {parts}",
  "已清理所选项": "Selected items cleaned",
  "清理": "Cleanup",
  // ---- 面板菜单 / 设置入口 ----
  "保险库设置": "Vault settings",
  "修改主密码": "Change master password",
  // ---- 首设屏 ----
  // ---- 解锁屏 / 改密屏 ----
  "请输入密码": "Please enter the password",
  "；上次未完成的加密已自动回滚，原文未动": "; the interrupted encryption was rolled back automatically; the original text is untouched",
  "解锁成功{msg}": "Unlocked{msg}",
  "保险库清单文件为空或无法解析（可能因写入中断/同步冲突损坏）。重设主密码将生成全新空清单，旧加密数据将永久无法恢复。确定重设吗？": "The vault manifest is empty or unreadable (possibly damaged by an interrupted write or sync conflict). Resetting the master password creates a fresh empty manifest; old encrypted data will be permanently unrecoverable. Reset anyway?",
  "请先验证当前主密码": "Verify your current master password first",
  "验证": "Verify",
  "当前主密码": "Current master password",
  "修改只重加密清单 · 数据文件保持不变": "Only re-encrypts the manifest · data files stay unchanged",
  "请输入当前主密码": "Please enter the current master password",
  "当前主密码不正确": "Current master password is incorrect",
  "验证主密码": "Verify master password",
  "设置新主密码": "Set new master password",
  "新主密码加密整库清单；各文件密钥随清单保存，数据文件不动": "The new master password encrypts the whole vault manifest; per-file keys are kept with the manifest; data files are untouched",
  "修改密码": "Change password",
  "新主密码": "New master password",
  "<strong>重要提醒</strong><br>• 新主密码 <b>不会存储</b>，也无法找回，请务必牢记！<br>• 若遗忘新密码，保险库将无法解锁。": "<strong>Important</strong><br>• The new master password is <b>never stored</b> and cannot be recovered; keep it safe! • If forgotten, the vault cannot be unlocked.",
  "我已牢记新主密码：遗忘将无法解锁保险库": "I have memorized the new master password; forgetting it means the vault cannot be unlocked",
  "只重加密清单 · 亚秒级完成 · 数据文件不变": "Only re-encrypts the manifest · done in under a second · data files unchanged",
  "请输入新主密码": "Please enter the new master password",
  "两次密码不一致": "The two passwords do not match",
  "新密码不能与当前密码相同": "The new password cannot match the current one",
  "主密码已修改，数据文件未变动": "Master password changed; data files unchanged",
  "当前主密码不正确，未修改": "Current master password incorrect; not changed",
  // ---- 详情动作 / 抽屉 ----
  "预览正文": "Preview body",
  "还原": "Restore",
  "{time} · {n} 个附件": "{time} · {n} attachments",
  "还没有加密日记": "No encrypted diary entries yet",
  "在日记本里右键点「加密」，这条日记就会收进这里": 'Right-click "Encrypt" on a diary entry in the diary and it will be collected here',
  "用「加密当前笔记」把整篇笔记移入保险库": 'Use "Encrypt current note" to move the whole note into the vault',
  // ---- 销毁 / 还原确认链路 ----
  "重输主密码确认": "Re-enter master password to confirm",
  "销毁后密文不可恢复": "Ciphertext cannot be recovered after destruction",
  "主密码错误，未销毁": "Wrong master password; not destroyed",
  "校验失败：{msg}": "Verification failed: {msg}",
  "请重试": "Please retry",
  "销毁确认": "Destroy confirmation",
  "将永久销毁「{name}」的正文与全部附件密文，销毁后不可恢复": 'Permanently destroy the body and all attachment ciphertext of "{name}"; destruction cannot be undone',
  "确认销毁": "Confirm destroy",
  "已销毁笔记「{name}」": 'Note "{name}" destroyed',
  "将「{name}」的正文与附件还原到日记本（按当前的日记格式与目录落位）？": 'Restore the body and attachments of "{name}" to the diary (using the current diary format and folder)?',
  "还原日记 {name}": "Restore diary {name}",
  "正文解密失败，无法还原": "Body decryption failed; cannot restore",
  "已还原回日记": "Restored to diary",
  "还原失败：附件冲突、目标那天是 Obsidian 原生日记（需先切换日记格式）或写回失败": "Restore failed: attachment conflict, the target day is a plain Obsidian diary (switch diary format first), or write-back failed",
  "还原日记": "Restore diary",
  "正文解密失败": "Body decryption failed",
  "正文已复制（60 秒后自动清空）": "Body copied (auto-cleared after 60 s)",
  "彻底销毁日记": "Permanently destroy diary",
  "将永久销毁「{name}」的密文（含附件），销毁后不可恢复": 'Permanently destroy the ciphertext of "{name}" (including attachments); destruction cannot be undone',
  "永久销毁": "Destroy permanently",
  "已销毁「{name}」": 'Destroyed "{name}"',
  "与 {n} 个原质量附件": " and {n} original-quality attachments",
  "将「{name}」的原文{att}还原到原路径？": 'Restore the original text of "{name}"{att} to its original path?',
  "还原 {name}": "Restore {name}",
  "还原完成": "Restore complete",
  "文件已还原（清单保存失败）": "Files restored (manifest save failed)",
  "笔记与附件已还原到原位置，但保险库清单保存失败（磁盘异常）；下次解锁后重试还原将自动完成清理": "Notes and attachments restored to their original locations, but the vault manifest could not be saved (disk issue). Retrying restore after the next unlock will finish the cleanup automatically",
  "还原未完成（{n} 个目标有冲突）": "Restore incomplete ({n} targets in conflict)",
  "还原中止：{n} 个目标被占用或不可用（{paths}），未写入任何文件，条目保留在保险库": "Restore aborted: {n} targets are occupied or unavailable ({paths}); no files were written, and the entry stays in the vault",
  "保险库已上锁，请先解锁再预览": "Vault locked; unlock before previewing",
  "解密中…": "Decrypting…",
  "加载失败，点击重试": "Load failed; click to retry",
  "无压缩预览": "No compressed preview",
  "视频抽帧预览不可用": "Video frame preview unavailable",
  "点击加载原{kind}": "Click to load the original {kind}",
  "图": "image",
  // ---- 加密当前笔记链路 ----
  "与 {n} 个附件": " and {n} attachments",
  "加密到保险库": "Encrypt into vault",
  "把「{name}」的正文{att}加密移入保险库？加密后原笔记与附件将从原路径移出（保险库内为密文）。{sharedNote}": 'Encrypt the body of "{name}"{att} and move it into the vault? After encryption, the original note and attachments are moved out of their original paths (ciphertext stays in the vault). {sharedNote}',
  "其中 {n} 个附件被其他笔记共用，原件将保留在原位置。": " {n} attachments are shared by other notes; their originals stay in place.",
  "加密失败：附件读取失败（{path}）": "Encryption failed: attachment could not be read ({path})",
  "正在加密当前笔记，请稍候": "Encrypting the current note, please wait",
  "请先打开要加密的笔记": "Open the note you want to encrypt first",
  "未解锁，已取消加密": "Not unlocked; encryption cancelled",
  "加密 {name}": "Encrypt {name}",
  "{n} 个原文件删除失败（已保留在原位置，可手动删除）": "{n} original files could not be deleted (kept in place; you can delete them manually)",
  "加密期间笔记有新的修改，原文件已保留；保险库内为加密时的内容，可删除后重新加密": "The note was edited during encryption; the original file was kept. The vault holds the content at encryption time; you can delete it and re-encrypt",
  "加密完成（{n} 个附件被其他笔记共用，原件保留）": "Encryption done ({n} attachments shared by other notes; originals kept)",
  "加密完成": "Encryption done",
  // ============ 工具坞 dock ============
  // ---- 启动门控 / 运行记录缺失提示 ----
  "这个工具没登记": "This tool is not registered",
  "手机上只能看，不能跑": "View only on mobile; cannot run here",
  "声明里没有启动命令（entry）": "The manifest has no launch command (entry)",
  "这条命令还没授权，先在面板里确认": "This command is not authorized yet; confirm it in the panel first",
  "它正在跑": "It is already running",
  "还有必填参数没填：{missing}": "Required parameters missing: {missing}",
  "跑不了": "Can't run",
  "进程没能启动（命令或工作目录配错了）": "Process could not start (check command or working directory)",
  "工具没写这次运行的记录，多半没跑到写记录那一步": "The tool wrote no record for this run; it likely stopped before that step",
  "登录态失效了，去重新填一次凭据": "Login expired; fill in the credentials again",
  "网络不通，检查代理或稍后重试": "Network unreachable; check proxy or retry later",
  "命令或参数配错了，检查启动命令与工作目录": "Command or parameters are wrong; check the launch command and working directory",
  "跑超时了，可能是网络慢或任务量变大": "Timed out; the network may be slow or the task grew",
  "被手动中止": "Stopped manually",
  "打开运行记录看 stderr 尾部": "Open the run record for the stderr tail",
  "成功": "Success",
  "已中止": "Aborted",
  "没收尾": "Did not finish",
  "看运行记录里的 stderr 尾部": "Check the stderr tail in the run record",
  // ---- 值守 / 完成通知 ----
  "{name} 跑完了": "{name} finished",
  "{name} 已中止": "{name} aborted",
  "{name} 失败：{detail}": "{name} failed: {detail}",
  "规则": "Rule",
  "{name}：该手动跑一次了（{why}）": "{name}: time for a manual run ({why})",
  "{name} 没自动跑：必填参数还没填": "{name} did not auto-run: required parameters are missing",
  "{name} 正在跑，等它结束": "{name} is running; wait for it to finish",
  "{name} 没能开始：调度权正被占用（值守在跑别的工具），过一会儿再点": "{name} could not start: scheduling is busy (watchdog is running another tool); tap again later",
  "bz 自己出错，没跑起来": "bz itself errored; the tool did not start",
  "声明里没有 entry，跑不起来": "The manifest has no entry; it cannot run",
  // ---- 登记表 / 清单校验 ----
  "登记表不是 JSON 对象，已按空处理": "Registry is not a JSON object; treated as empty",
  "登记表版本是 {v}，本版认 {cur} —— 已按空处理": "Registry version is {v}; this build accepts {cur} — treated as empty",
  "登记表里有重复的 id：{id}（只留第一条）": "Duplicate id in registry: {id} (keeping the first)",
  "登记表不是合法 JSON，已按空处理": "Registry is not valid JSON; treated as empty",
  "读不到 manifest.json": "Cannot read manifest.json",
  "manifest.json 不是合法 JSON": "manifest.json is not valid JSON",
  "manifest.json 校验不过（需要 v:2、合法 id、非空 name）": "manifest.json fails validation (needs v:2, valid id, non-empty name)",
  "声明的 id 是 {declared}，登记的是 {registered}": "Declared id is {declared}, registered as {registered}",
  "声明校验不过（需要 v:2、合法 id、非空 name）": "Manifest fails validation (needs v:2, valid id, non-empty name)",
  // ---- 规则文案（rules.ts / TRIGGER_LABEL 常量） ----
  "每天 {at}": "Every day at {at}",
  "每 {duration}": "Every {duration}",
  "启动后 {duration}": "{duration} after launch",
  "打开工具坞时": "When the tool dock opens",
  "关闭 Obsidian 后": "After Obsidian closes",
  "{name} 成功后": "After {name} succeeds",
  "{name} 失败后": "After {name} fails",
  "事件 {channel}": "Event {channel}",
  "{target} 有变动": "{target} changes",
  "{path} 的 {key} {op} {value}": "{key} {op} {value} in {path}",
  "只提醒": "Remind only",
  "规则 {n}": "Rule {n}",
  "每天某时": "Every day at a time",
  "每隔一段时间": "Every interval",
  "启动 Obsidian 后": "After Obsidian launches",
  "关闭 Obsidian 时": "When Obsidian closes",
  "某个工具成功后": "After a tool succeeds",
  "某个工具失败后": "After a tool fails",
  "某个事件发生时": "When an event fires",
  "某个目录有变动": "When a directory changes",
  "某个数值达到条件": "When a value meets a condition",
  // ---- 状态栏 ----
  "{n} 个工具在跑": "{n} tools running",
  "{n} 个在跑": "{n} running",
  // ---- 值守状态 ----
  "正在值守": "Watching",
  "让给插件（锁在插件手里）": "Yielded to plugin (lock held by plugin)",
  "离场调度关着": "Offline scheduling off",
  "自动运行关着": "Auto-run off",
  "在等网络": "Waiting for network",
  "读不到插件数据": "Plugin data unreadable",
  "上一拍出错": "Last tick errored",
  "未知": "Unknown",
  // ---- 卡面状态 / 文案 ----
  "今日未跑": "Not run today",
  "该跑没跑": "Should have run, did not",
  "命令已变，待重新确认": "Command changed; needs re-confirmation",
  "未授权": "Not authorized",
  "还没有运行过": "Never run",
  "声明文件读不到，先把路径修好": "Manifest unreadable; fix the path first",
  "正在 {phase}…": "Running {phase}…",
  "正在运行…": "Running…",
  "后台跑：{step}": "Background: {step}",
  "后台值守正在跑…": "Background watchdog running…",
  "声明里没写 entry —— 只能看": "Manifest has no entry — view only",
  "等它按自己的节奏跑一次": "Wait for its own schedule to run once",
  "{n} 个工具{alarm}": "{n} tools{alarm}",
  " · {n} 个待关注": " · {n} to watch",
  "还没有登记任何外部工具": "No external tools registered yet",
  // ---- 面板头部 / 按钮 ----
  "搜索工具": "Search tools",
  "重新读取运行记录": "Re-read run records",
  "已重新读取": "Re-read",
  "导入工具（选文件夹）": "Import tool (choose folder)",
  "返回列表": "Back to list",
  "自动已暂停": "Auto paused",
  // ---- KPI 瓦片 ----
  "今日自动化达标": "Today’s auto-run target",
  "还没有自动化工具": "No automated tools yet",
  "还差 {n} 个": "{n} still to go",
  "今天都跑成了": "All done today",
  "近 7 天成功率": "Last 7-day success rate",
  "{total} 次里成功 {ok} 次": "{ok} of {total} succeeded",
  "还没有可比的记录": "No records to compare yet",
  "待处理异常": "Pending issues",
  "{name} · {detail}": "{name} · {detail}",
  "上次没跑成": "Last run failed",
  "没有要管的事": "Nothing to take care of",
  "距下次到期": "Until next due",
  "没有能算出下次到期的工具": "No tool with a computable next due time",
  // ---- 列表行 / 卡片 ----
  "正在跑…": "Running…",
  "离线": "Offline",
  "值守进程正在跑": "Watchdog process running",
  "搜工具名 / 描述 / 命令": "Search tool name / description / command",
  "还没有外部工具": "No external tools yet",
  "选一个工具文件夹，bz 会自己找里面的 manifest.json。工具坞据此知道它叫什么、有哪些参数、该怎么跑。": "Pick a tool folder; bz finds the manifest.json inside. The dock uses it to learn the name, parameters, and how to run it.",
  "工具要在桌面端导入。手机上只读 —— 工具目录同步过来之后，这里就能看到它的声明、展示板与运行记录。": "Tools are imported on desktop. Mobile is view-only — once the tool folder syncs over, its manifest, board, and run records appear here.",
  "导入工具": "Import tool",
  "没有匹配的工具": "No matching tool",
  "这个口径下没有 —— 点顶上的 KPI 格回到全部": "Nothing in this filter — tap a KPI tile up top to return to all",
  "换个词试试": "Try another term",
  "声明读不到": "Manifest unreadable",
  "只能看": "View only",
  "{pct}% 成功": "{pct}% success",
  "最近记录里成功了几条": "How many of the recent records succeeded",
  "最近 7 次运行（左旧右新）": "Last 7 runs (oldest on the left)",
  "这一次没有运行记录": "No record for this run",
  "运行": "Run",
  "移动端仅查看": "View only on mobile",
  "恢复自动运行": "Resume auto-run",
  "有工具正在跑，等它跑完再恢复": "A tool is running; wait for it to finish before resuming",
  "重新选目录": "Re-pick folder",
  "启用": "Enable",
  "停用": "Disable",
  "移除登记": "Remove registration",
  "从工具坞移除「{name}」？\n只删登记，不动磁盘上的文件。": 'Remove "{name}" from the tool dock?\nOnly the registration is removed; files on disk stay untouched.',
  // ---- 展示板 ----
  "panel.html 有 {kb} KB，超过 {max} KB 就不渲染了 —— 展示板是「一眼看完的几行数」": "panel.html is {kb} KB; it is not rendered above {max} KB — the board is meant to be a few lines you glance at",
  "{name} 的展示板": "{name} board",
  // ---- 详情 KPI / meta 行 ----
  "参数": "Params",
  "在运行台里改": "Edit in the run panel",
  "这个工具没有参数": "This tool has no parameters",
  "成功率": "Success rate",
  "{n} 条记录": "{n} records",
  "还没跑过": "Never run",
  "自动": "Auto",
  "节奏": "Schedule",
  "{n} 条规则": "{n} rules",
  "没有规则": "No rules",
  "声明文件": "Manifest file",
  "声明文件路径": "Manifest file path",
  "命令": "Command",
  "工作目录": "Working directory",
  "经 shell 启动": "Launched via shell",
  "是": "Yes",
  "声明里没写 entry —— 能看，但不知道该怎么跑": "Manifest has no entry — viewable, but how to run is unknown",
  "参数值文件": "Parameter values file",
  "参数值文件路径": "Parameter values file path",
  "运行记录": "Run records",
  "运行记录路径": "Run records path",
  // ---- 运行台 ----
  "运行台": "Run panel",
  "只读": "Read-only",
  "声明文件读不到。": "Manifest file unreadable.",
  "这个工具没有参数。": "This tool has no parameters.",
  "这份声明没写 entry —— 能看它的记录，但不知道该怎么跑。": "This manifest has no entry — its records are viewable, but how to run is unknown.",
  "上次现场输出（尾部）": "Last live output (tail)",
  "移动端不能启动进程，只能看": "Mobile cannot start processes; view only",
  "后台正在跑": "Running in background",
  "后台值守正在跑它，等它跑完": "The background watchdog is running it; wait for it to finish",
  "授权这条命令": "Authorize this command",
  "重新授权": "Re-authorize",
  "撤销授权": "Revoke authorization",
  "工单 {runId} · {phase}": "Ticket {runId} · {phase}",
  "还没有输出": "No output yet",
  "后台进程在跑 · 工单 {runId}": "Background process running · ticket {runId}",
  "（未标注）": "(unlabeled)",
  "后台这一轮刚开始，还没输出；跑完会出现在右边的记录里": "This background round just started; no output yet. It will appear in the records on the right when done",
  // ---- 参数表单 ----
  "凭据只存本机工具目录，不进命令行、不写运行记录": "Credentials are stored in the local tool folder only; not passed on the command line or written to run records",
  "已设置（手机上不显示）": "Set (not shown on mobile)",
  "未填": "Empty",
  "开": "On",
  "关": "Off",
  // ---- 自动运行 / 规则编辑器 ----
  "自动运行": "Auto-run",
  "只能手动跑": "Manual only",
  "没有规则 —— 加一条就有了": "No rules — add one to get started",
  "添加规则": "Add rule",
  "抖 {n} 分钟": "Jitter {n} min",
  "已停用": "Disabled",
  "下次 {time}": "Next {time}",
  " · 抖 {n} 分钟": " · jitter {n} min",
  "触发条件": "Trigger",
  "执行": "Action",
  "错峰：到点后再等（分钟）": "Offset: wait after the due time (minutes)",
  "0 = 不抖": "0 = no jitter",
  "这条规则生效": "This rule is active",
  "编辑规则": "Edit rule",
  "新建规则": "New rule",
  "还没选工具": "No tool selected",
  "还没填事件通道": "Event channel not filled",
  "还没填目录": "Directory not filled",
  "还没填文件与键": "File and key not filled",
  "每天几点": "Time of day",
  "每隔多少分钟": "Every N minutes",
  "启动 Obsidian 后多少分钟": "Minutes after Obsidian launches",
  "（选一个工具）": "(select a tool)",
  "哪个工具": "Which tool",
  "事件通道": "Event channel",
  "例如 memo-saved；填错了这条规则永远不会响": "e.g. memo-saved; if wrong, this rule will never fire",
  "vault 里的目录": "Directory in vault",
  "那个目录里有文件变动就跑一次": "Run once when a file in that directory changes",
  "大于": "Greater than",
  "小于": "Less than",
  "等于": "Equal to",
  "文件": "File",
  "vault 里的 JSON": "JSON in the vault",
  "键": "Key",
  "条件": "Condition",
  "这条触发不需要参数。": "This trigger needs no parameters.",
  // ---- 运行记录列表 ----
  "还没有运行记录": "No run records yet",
  "跑一次，或等它按规则自动跑完，记录就会出现": "Run once, or wait for an automatic scheduled run; the record will appear",
  "只显示最近 60 条": "Showing the last 60 only",
  "步骤": "Steps",
  "指标": "Metrics",
  "产物": "Artifacts",
  "打开 / 定位产物": "Open / locate artifact",
  "结果": "Result",
  "信息": "Info",
  "stderr 尾部": "stderr tail",
  "跑完了": "Finished",
  "失败了": "Failed",
  // ---- 授权弹窗 ----
  "授权之后，工具坞可以按这条命令启动它。声明里的命令一改，这道授权就失效。": "After authorizing, the dock can launch it with this command. If the manifest command changes, this authorization is invalidated.",
  "授权": "Authorize",
  "{name} 已授权": "{name} authorized",
  "撤销「{name}」的授权？\n撤销后它不能再跑，直到重新授权。": 'Revoke authorization for "{name}"?\nIt cannot run until re-authorized.',
  // ---- 导入工具 ----
  "这个文件夹里没有 manifest.json": "No manifest.json in this folder",
  "这个文件夹里有 {n} 个工具，请选中具体的那一个工具目录": "This folder holds {n} tools; select the specific tool folder",
  "读不到文件夹路径（这个平台不支持）": "Folder path unavailable (not supported on this platform)",
  "桌面端才能导入": "Importing is available on desktop only",
  "读不到这个文件": "Cannot read this file",
  "已登记「{name}」，先看一眼它会跑什么，再授权": 'Registered "{name}". Check what it will do before authorizing',
  // ---- 自动运行简报 ----
  "上次打开之后，自动跑了 {n} 次": "Auto-run {n} times since last open",
  "成功 {n}": "{n} succeeded",
  "没跑成 {n}": "{n} failed",
  "只列最近 12 条，其余去各工具的记录里看": "Showing the last 12; see each tool’s records for the rest",
  "自动运行简报": "Auto-run summary",
  "已复制{what}": "Copied{what}",
  "复制失败，请手动复制：{text}": "Copy failed; copy manually: {text}",
  "产物路径": "Artifact path",
  "条": "items"
};

// src/i18n/en.ts
var EN = {
  ...EN_CORE_SHELL,
  ...EN_CORE_LIB,
  ...EN_DIARY,
  ...EN_MEMO_POMODORO,
  ...EN_SMALL_DOMAINS,
  ...EN_CINEMA,
  ...EN_CLIPBOOK,
  ...EN_KNOWLEDGE,
  ...EN_PEOPLE,
  ...EN_SECONDBRAIN,
  ...EN_ENCRYPT_DOCK
};

// src/i18n/strings.ts
var current = "zh";
function t(zh, vars) {
  const raw = current === "en" ? Object.prototype.hasOwnProperty.call(EN, zh) ? EN[zh] : zh : zh;
  if (!vars) return raw;
  return raw.replace(
    /\{(\w+)\}/g,
    (all, key) => Object.prototype.hasOwnProperty.call(vars, key) ? String(vars[key]) : all
  );
}

// src/dock/parse.ts
function isObj(v) {
  return !!v && typeof v === "object" && !Array.isArray(v);
}
function str(v) {
  if (typeof v !== "string") return void 0;
  const s = v.trim();
  return s === "" ? void 0 : s;
}
function num(v, min, max) {
  if (typeof v !== "number" || !Number.isFinite(v)) return void 0;
  const n = Math.floor(v);
  return n < min || n > max ? void 0 : n;
}
function bool(v) {
  return typeof v === "boolean" ? v : void 0;
}
function parseJsonObjectText(text) {
  if (typeof text !== "string" || text.trim() === "") return null;
  try {
    const v = JSON.parse(text);
    return isObj(v) ? v : null;
  } catch {
    return null;
  }
}
function isToolId(v) {
  return typeof v === "string" && v.length <= TOOL_ID_MAX_LEN && TOOL_ID_RE.test(v);
}
var PARAM_TYPES = [
  "text",
  "number",
  "bool",
  "choice",
  "path",
  "secret",
  "multiline",
  "multichoice"
];
function parseParam(raw) {
  if (!isObj(raw)) return null;
  const key = str(raw.key);
  if (!key || !/^[A-Za-z_][A-Za-z0-9_-]*$/.test(key)) return null;
  const type = PARAM_TYPES.includes(raw.type) ? raw.type : "text";
  const out = { key, type };
  const label = str(raw.label);
  if (label) out.label = label;
  const hint = str(raw.hint);
  if (hint) out.hint = hint;
  const req = bool(raw.required);
  if (req !== void 0) out.required = req;
  if (raw.default !== void 0 && (typeof raw.default === "string" || typeof raw.default === "number" || typeof raw.default === "boolean" || Array.isArray(raw.default))) {
    out.default = raw.default;
  }
  if (Array.isArray(raw.options)) {
    const opts = raw.options.filter((o) => typeof o === "string");
    if (opts.length) out.options = opts;
  }
  if ((type === "choice" || type === "multichoice") && !out.options) return null;
  return out;
}
function parseParams(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  const seen = /* @__PURE__ */ new Set();
  for (const item of raw) {
    const p = parseParam(item);
    if (!p || seen.has(p.key)) continue;
    seen.add(p.key);
    out.push(p);
  }
  return out;
}
function parseEntry(raw) {
  if (!isObj(raw)) return null;
  const cmd = str(raw.cmd);
  if (!cmd) return null;
  const out = { cmd };
  if (Array.isArray(raw.args)) {
    const args = raw.args.filter((a) => typeof a === "string");
    if (args.length) out.args = args;
  }
  const cwd = str(raw.cwd);
  if (cwd) out.cwd = cwd;
  const shell = bool(raw.shell);
  if (shell !== void 0) out.shell = shell;
  return out;
}
function parseManifest(raw) {
  if (!isObj(raw)) return null;
  if (raw.v !== CONTRACT_VERSION) return null;
  if (!isToolId(raw.id)) return null;
  const name = str(raw.name);
  if (!name) return null;
  const out = { v: CONTRACT_VERSION, id: raw.id, name };
  const desc = str(raw.description);
  if (desc) out.description = desc;
  const icon = str(raw.icon);
  if (icon) out.icon = icon;
  const entry = parseEntry(raw.entry);
  if (entry) out.entry = entry;
  const params = parseParams(raw.params);
  if (params.length) out.params = params;
  const rules = parseRules(raw.defaultRules);
  if (rules.length) out.defaultRules = rules;
  return out;
}
function atSecondsOf(at) {
  if (!at) return void 0;
  const m = /^(\d{1,2}):(\d{1,2})$/.exec(at.trim());
  if (!m) return void 0;
  const h = Number(m[1]);
  const mi = Number(m[2]);
  if (h > 23 || mi > 59) return void 0;
  return h * 3600 + mi * 60;
}
function parseTrigger(raw) {
  if (!isObj(raw)) return null;
  switch (raw.kind) {
    case "daily": {
      const at = str(raw.at);
      const sec = atSecondsOf(at);
      if (sec === void 0) return null;
      const h = String(Math.floor(sec / 3600)).padStart(2, "0");
      const mi = String(Math.floor(sec % 3600 / 60)).padStart(2, "0");
      return { kind: "daily", at: `${h}:${mi}` };
    }
    case "interval": {
      const m = num(raw.everyMin, 1, 43200);
      return m === void 0 ? null : { kind: "interval", everyMin: m };
    }
    case "on-launch": {
      const m = num(raw.delayMin, 0, 1440);
      return m === void 0 ? null : { kind: "on-launch", delayMin: m };
    }
    case "panel-open":
      return { kind: "panel-open" };
    case "obsidian-exit":
      return { kind: "obsidian-exit" };
    case "tool-ok": {
      const id = str(raw.toolId);
      return id ? { kind: "tool-ok", toolId: id } : null;
    }
    case "tool-fail": {
      const id = str(raw.toolId);
      return id ? { kind: "tool-fail", toolId: id } : null;
    }
    case "domain-event": {
      const ch = str(raw.channel);
      return ch ? { kind: "domain-event", channel: ch } : null;
    }
    case "file-change": {
      const t2 = str(raw.target);
      return t2 ? { kind: "file-change", target: t2.replace(/\/+$/, "") } : null;
    }
    case "value-threshold": {
      const op = raw.op;
      if (op !== ">" && op !== "<" && op !== "=") return null;
      const value = raw.value;
      if (typeof value !== "number" || !Number.isFinite(value)) return null;
      const path = str(raw.path);
      const key = str(raw.key);
      if (!path || !key) return null;
      return { kind: "value-threshold", path, key, op, value };
    }
    default:
      return null;
  }
}
function parseAction(raw) {
  if (!isObj(raw)) return { kind: "run" };
  return raw.kind === "remind" ? { kind: "remind" } : { kind: "run" };
}
function parseRule(raw) {
  if (!isObj(raw)) return null;
  const id = str(raw.id);
  if (!id) return null;
  const trigger = parseTrigger(raw.trigger);
  if (!trigger) return null;
  const out = { id, trigger, action: parseAction(raw.action) };
  const name = str(raw.name);
  if (name) out.name = name;
  const enabled = bool(raw.enabled);
  if (enabled !== void 0) out.enabled = enabled;
  const jitter = num(raw.jitterMin, 0, 720);
  if (jitter !== void 0) out.jitterMin = jitter;
  return out;
}
function parseRules(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  const seen = /* @__PURE__ */ new Set();
  for (const item of raw) {
    const r = parseRule(item);
    if (!r || seen.has(r.id)) continue;
    seen.add(r.id);
    out.push(r);
  }
  return out;
}
function makeRunId(now = Date.now()) {
  return `r${now.toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}
function emptyIntent(tool) {
  return { v: INTENT_VERSION, tool };
}
function parseIntent(raw, toolId) {
  if (!isObj(raw) || raw.v !== INTENT_VERSION || raw.tool !== toolId) return emptyIntent(toolId);
  const out = emptyIntent(toolId);
  const enabled = bool(raw.enabled);
  if (enabled !== void 0) out.enabled = enabled;
  const auto = bool(raw.autoRun);
  if (auto !== void 0) out.autoRun = auto;
  const rules = parseRules(raw.rules);
  if (rules.length) out.rules = rules;
  return out;
}
function parseRuleRuntime(raw) {
  if (!isObj(raw)) return null;
  const out = {};
  const lastFired = str(raw.lastFiredAt);
  if (lastFired) out.lastFiredAt = lastFired;
  const lastRunId = str(raw.lastRunId);
  if (lastRunId) out.lastRunId = lastRunId;
  const lastStatus = str(raw.lastStatus);
  if (lastStatus) out.lastStatus = lastStatus;
  if (isObj(raw.pending)) {
    const runId = str(raw.pending.runId);
    const dueAt = str(raw.pending.dueAt);
    const claimedAt = str(raw.pending.claimedAt);
    if (runId && dueAt && claimedAt) {
      const pending = { runId, dueAt, claimedAt };
      const startedAt = str(raw.pending.startedAt);
      if (startedAt) pending.startedAt = startedAt;
      const attempts = num(raw.pending.attempts, 0, 1e3);
      if (attempts) pending.attempts = attempts;
      out.pending = pending;
    }
  }
  return Object.keys(out).length ? out : null;
}
function parseRunFacts(raw) {
  if (!isObj(raw)) return null;
  const out = {};
  const at = str(raw.lastAttemptAt);
  if (at) out.lastAttemptAt = at;
  const ok = bool(raw.lastAttemptOk);
  if (ok !== void 0) out.lastAttemptOk = ok;
  const fails = num(raw.consecutiveFailures, 0, 1e3);
  if (fails) out.consecutiveFailures = fails;
  const paused = str(raw.pausedAt);
  if (paused) out.pausedAt = paused;
  const runningAt = str(raw.runningAt);
  if (runningAt) out.runningAt = runningAt;
  const runningRunId = str(raw.runningRunId);
  if (runningRunId) out.runningRunId = runningRunId;
  return Object.keys(out).length ? out : null;
}
function emptyRuntime(tool) {
  return { v: RUNTIME_VERSION, tool };
}
function parseRuntime(raw, toolId) {
  if (!isObj(raw) || raw.v !== RUNTIME_VERSION || raw.tool !== toolId) return emptyRuntime(toolId);
  const out = emptyRuntime(toolId);
  const updatedAt = str(raw.updatedAt);
  if (updatedAt) out.updatedAt = updatedAt;
  if (isObj(raw.rules)) {
    const rules = {};
    for (const [id, v] of Object.entries(raw.rules)) {
      const r = parseRuleRuntime(v);
      if (r) rules[id] = r;
    }
    if (Object.keys(rules).length) out.rules = rules;
  }
  const run = parseRunFacts(raw.run);
  if (run) out.run = run;
  return out;
}
function parseRegistryEntry(raw) {
  if (!isObj(raw)) return null;
  if (!isToolId(raw.id)) return null;
  const path = str(raw.path);
  if (!path) return null;
  return { id: raw.id, path };
}
function emptyRegistry() {
  return { v: REGISTRY_VERSION, tools: [] };
}
function parseRegistry(raw) {
  const errors = [];
  const base = emptyRegistry();
  if (!isObj(raw)) {
    if (raw !== null && raw !== void 0) errors.push(t("登记表不是 JSON 对象，已按空处理"));
    return { registry: base, errors };
  }
  if (raw.v !== REGISTRY_VERSION) {
    errors.push(t("登记表版本是 {v}，本版认 {cur} —— 已按空处理", { v: String(raw.v), cur: REGISTRY_VERSION }));
    return { registry: base, errors };
  }
  const tools = [];
  const seen = /* @__PURE__ */ new Set();
  if (Array.isArray(raw.tools)) {
    for (const item of raw.tools) {
      const e = parseRegistryEntry(item);
      if (!e) continue;
      if (seen.has(e.id)) {
        errors.push(t("登记表里有重复的 id：{id}（只留第一条）", { id: e.id }));
        continue;
      }
      seen.add(e.id);
      tools.push(e);
    }
  }
  return { registry: { v: REGISTRY_VERSION, tools }, errors };
}
function parseStep(raw) {
  if (!isObj(raw)) return null;
  const text = str(raw.text);
  if (!text) return null;
  const at = str(raw.at) ?? (/* @__PURE__ */ new Date(0)).toISOString();
  const status = raw.status === "failed" ? "failed" : "ok";
  return { text, at, status };
}
function parseRunRecord(raw, expectTool) {
  if (!isObj(raw)) return null;
  const runId = str(raw.runId);
  const status = str(raw.status);
  if (!runId || !status) return null;
  if (expectTool && raw.tool !== void 0 && raw.tool !== expectTool) return null;
  const STATUSES = ["ok", "failed", "timeout", "stopped", "abandoned", "running"];
  if (!STATUSES.includes(status)) return null;
  const startedAt = str(raw.startedAt) ?? (/* @__PURE__ */ new Date(0)).toISOString();
  const out = {
    runId,
    tool: str(raw.tool) ?? expectTool ?? "",
    trigger: raw.trigger === "auto" ? "auto" : "manual",
    status,
    startedAt
  };
  const finishedAt = str(raw.finishedAt);
  if (finishedAt) out.finishedAt = finishedAt;
  if (typeof raw.durationMs === "number" && Number.isFinite(raw.durationMs)) out.durationMs = raw.durationMs;
  if (typeof raw.exitCode === "number" || raw.exitCode === null) out.exitCode = raw.exitCode;
  const message = str(raw.message);
  if (message) out.message = message;
  if (isObj(raw.error)) {
    const kind = str(raw.error.kind);
    const KINDS = ["auth", "network", "config", "timeout", "aborted", "unknown"];
    const picked = kind && KINDS.includes(kind) ? kind : "unknown";
    out.error = { kind: picked, detail: str(raw.error.detail), stderr: str(raw.error.stderr) };
  }
  if (Array.isArray(raw.steps)) {
    const steps = raw.steps.map(parseStep).filter((s) => s !== null);
    if (steps.length) out.steps = steps;
  }
  if (Array.isArray(raw.info)) out.info = raw.info;
  if (raw.result !== void 0) out.result = raw.result;
  if (isObj(raw.metrics)) {
    const m = {};
    for (const [k, v] of Object.entries(raw.metrics)) {
      if (typeof v === "number" && Number.isFinite(v)) m[k] = v;
    }
    if (Object.keys(m).length) out.metrics = m;
  }
  if (Array.isArray(raw.artifacts)) {
    const a = raw.artifacts.filter((x) => isObj(x) && typeof x.path === "string").map((x) => ({ path: String(x.path), label: typeof x.label === "string" ? x.label : void 0 }));
    if (a.length) out.artifacts = a;
  }
  return out;
}
function parseRunLines(text, expectTool) {
  if (!text) return [];
  const out = [];
  for (const line of text.split("\n")) {
    const t2 = line.trim();
    if (!t2) continue;
    try {
      const rec = parseRunRecord(JSON.parse(t2), expectTool);
      if (rec) out.push(rec);
    } catch {
    }
  }
  return out;
}
function parseHeartbeat(raw) {
  if (!isObj(raw)) return null;
  const at = str(raw.at);
  if (!at || !Number.isFinite(Date.parse(at))) return null;
  const out = { at };
  const runId = str(raw.runId);
  if (runId) out.runId = runId;
  const step = str(raw.step);
  if (step) out.step = step;
  return out;
}
function findByRunId(records, runId) {
  for (let i = records.length - 1; i >= 0; i--) {
    if (records[i].runId === runId) return records[i];
  }
  return void 0;
}
function latestRun(records) {
  let best;
  let bestAt = -Infinity;
  for (const r of records) {
    const t2 = Date.parse(r.startedAt);
    if (!Number.isFinite(t2)) continue;
    if (t2 >= bestAt) {
      bestAt = t2;
      best = r;
    }
  }
  return best;
}
function parseSettingsText(text, toolId) {
  if (text === null || text === void 0) return null;
  const raw = parseJsonObjectText(text);
  if (!raw) return {};
  if (raw.v !== SETTINGS_VERSION || raw.tool !== toolId) return {};
  return isObj(raw.values) ? { ...raw.values } : {};
}
function buildArgs(manifest, values) {
  const args = [];
  for (const p of manifest.params ?? []) {
    if (p.type === "secret") continue;
    const v = values[p.key];
    if (v === void 0 || v === null) continue;
    if (p.type === "bool") {
      if (v === true) args.push(`--${p.key}`);
      continue;
    }
    if (p.type === "multichoice") {
      const list = Array.isArray(v) ? v : [v];
      for (const item of list) {
        const s2 = String(item);
        if (s2 !== "") args.push(`--${p.key}=${s2}`);
      }
      continue;
    }
    const s = String(v);
    if (s === "" && !p.required) continue;
    args.push(`--${p.key}=${s}`);
  }
  return args;
}
function secretEnvOf(manifest, values) {
  const env = {};
  for (const p of manifest.params ?? []) {
    if (p.type !== "secret") continue;
    const v = values[p.key];
    if (v === void 0 || v === null || String(v) === "") continue;
    const name = `BZ_DOCK_SECRET_${p.key.toUpperCase().replace(/[^A-Z0-9]/g, "_")}`;
    env[name] = String(v);
  }
  return env;
}
function runSignature(entry) {
  if (!entry) return "";
  return [entry.cmd, entry.shell === true ? "shell" : "raw", entry.cwd ?? "", ...entry.args ?? []].join("\0");
}

// src/dock/rules.ts
function startOfDay(ts) {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}
function todayAt(trigger, now) {
  const m = /^(\d{1,2}):(\d{1,2})$/.exec(trigger.at);
  if (!m) return void 0;
  const h = Number(m[1]);
  const mi = Number(m[2]);
  if (h > 23 || mi > 59) return void 0;
  return startOfDay(now) + (h * 3600 + mi * 60) * 1e3;
}
function ruleDue(rule, ctx) {
  const t2 = rule.trigger;
  switch (t2.kind) {
    case "daily": {
      const at = todayAt(t2, ctx.now);
      if (at === void 0) return false;
      if (ctx.now < at) return false;
      return (ctx.lastFiredAt ?? 0) < at;
    }
    case "interval": {
      if (!(t2.everyMin > 0)) return false;
      if (ctx.lastFiredAt === void 0) return true;
      return ctx.now - ctx.lastFiredAt >= t2.everyMin * 6e4;
    }
    case "on-launch": {
      if (ctx.sessionStart === void 0) return false;
      if (ctx.now < ctx.sessionStart + t2.delayMin * 6e4) return false;
      return (ctx.lastFiredAt ?? 0) < ctx.sessionStart;
    }
    case "panel-open":
      return ctx.event?.kind === "panel-open";
    case "obsidian-exit":
      return ctx.event?.kind === "obsidian-exit";
    case "tool-ok":
      return ctx.event?.kind === "tool-ok" && ctx.event.toolId === t2.toolId;
    case "tool-fail":
      return ctx.event?.kind === "tool-fail" && ctx.event.toolId === t2.toolId;
    case "domain-event":
      return ctx.event?.kind === "domain-event" && ctx.event.channel === t2.channel;
    case "file-change": {
      if (ctx.event?.kind !== "file-change") return false;
      const p = ctx.event.path ?? "";
      if (!p) return false;
      return p === t2.target || p.startsWith(`${t2.target}/`);
    }
    case "value-threshold": {
      if (ctx.value === void 0) return false;
      if (t2.op === ">") return ctx.value > t2.value;
      if (t2.op === "<") return ctx.value < t2.value;
      return ctx.value === t2.value;
    }
  }
}
function isEventTrigger(kind) {
  return kind !== "daily" && kind !== "interval" && kind !== "on-launch";
}
function nextDueOf(rule, ctx) {
  const t2 = rule.trigger;
  switch (t2.kind) {
    case "daily": {
      const today = todayAt(t2, ctx.now);
      if (today === void 0) return null;
      if ((ctx.lastFiredAt ?? 0) < today) return today;
      return today + 864e5;
    }
    case "interval": {
      if (!(t2.everyMin > 0)) return null;
      if (ctx.lastFiredAt === void 0) return ctx.now;
      return ctx.lastFiredAt + t2.everyMin * 6e4;
    }
    case "on-launch": {
      if (ctx.sessionStart === void 0) return null;
      const at = ctx.sessionStart + t2.delayMin * 6e4;
      return (ctx.lastFiredAt ?? 0) < ctx.sessionStart ? at : null;
    }
    default:
      return null;
  }
}
var pad2 = (n) => String(n).padStart(2, "0");
function clockText(at) {
  const m = /^(\d{1,2}):(\d{1,2})$/.exec(at);
  if (!m) return at;
  return `${pad2(Number(m[1]))}:${pad2(Number(m[2]))}`;
}
function durationText(min) {
  if (min >= 60 && min % 60 === 0) return t("{n} 小时", { n: min / 60 });
  return t("{n} 分钟", { n: min });
}
function triggerText(tr, nameOf) {
  const name = (id) => nameOf ? nameOf(id) : id;
  switch (tr.kind) {
    case "daily":
      return t("每天 {at}", { at: clockText(tr.at) });
    case "interval":
      return t("每 {duration}", { duration: durationText(tr.everyMin) });
    case "on-launch":
      return t("启动后 {duration}", { duration: durationText(tr.delayMin) });
    case "panel-open":
      return t("打开工具坞时");
    case "obsidian-exit":
      return t("关闭 Obsidian 后");
    case "tool-ok":
      return t("{name} 成功后", { name: name(tr.toolId) });
    case "tool-fail":
      return t("{name} 失败后", { name: name(tr.toolId) });
    case "domain-event":
      return t("事件 {channel}", { channel: tr.channel });
    case "file-change":
      return t("{target} 有变动", { target: tr.target });
    case "value-threshold":
      return t("{path} 的 {key} {op} {value}", { path: tr.path, key: tr.key, op: tr.op, value: tr.value });
  }
}
function actionText(a) {
  return a.kind === "remind" ? t("只提醒") : t("运行");
}
function ruleName(rule, index) {
  return rule.name?.trim() || t("规则 {n}", { n: index + 1 });
}

// src/dock/files.ts
var injected;
function setDockFs(fs) {
  injected = fs;
}
function defaultFs() {
  if (typeof window === "undefined") return null;
  const w = window;
  if (!w.require) return null;
  try {
    const fs = w.require("fs");
    return {
      readText: (p) => {
        try {
          return fs.readFileSync(p, "utf8");
        } catch {
          return null;
        }
      },
      writeText: (p, d) => fs.writeFileSync(p, d),
      rename: typeof fs.renameSync === "function" ? (a, b) => fs.renameSync(a, b) : void 0,
      createExclusive: typeof fs.openSync === "function" ? (p, d) => {
        try {
          const fd = fs.openSync(p, "wx");
          if (typeof fs.writeSync === "function") fs.writeSync(fd, d);
          if (typeof fs.closeSync === "function") fs.closeSync(fd);
          return true;
        } catch {
          return false;
        }
      } : void 0,
      unlink: typeof fs.unlinkSync === "function" ? (p) => fs.unlinkSync(p) : void 0,
      exists: (() => {
        const existsSync = fs.existsSync;
        if (typeof existsSync !== "function") return void 0;
        return (p) => {
          try {
            if (!existsSync(p)) return false;
            return fs.statSync ? fs.statSync(p).isFile() : true;
          } catch {
            return false;
          }
        };
      })(),
      mkdir: typeof fs.mkdirSync === "function" ? (p) => {
        try {
          fs.mkdirSync(p, { recursive: true });
        } catch {
        }
      } : void 0,
      readTail: (p, bytes) => {
        try {
          const size = fs.statSync(p).size;
          const start = Math.max(0, size - bytes);
          const readSync = fs.readSync;
          if (typeof readSync !== "function" || typeof Buffer === "undefined") return fs.readFileSync(p, "utf8");
          const fd = fs.openSync(p, "r");
          try {
            const buf = Buffer.alloc(size - start);
            readSync(fd, buf, 0, buf.length, start);
            return buf.toString("utf8");
          } finally {
            fs.closeSync(fd);
          }
        } catch {
          return null;
        }
      },
      size: (p) => {
        try {
          return fs.statSync(p).size;
        } catch {
          return void 0;
        }
      }
    };
  } catch {
    return null;
  }
}
function currentFs() {
  return injected !== void 0 ? injected : defaultFs();
}
function dirOf(p) {
  const s = p.replace(/\\/g, "/");
  const i = s.lastIndexOf("/");
  if (i < 0) return "";
  if (i === 0) return "/";
  if (s[i - 1] === ":") return s.slice(0, i + 1);
  return s.slice(0, i);
}
function joinPath(dir, name) {
  const d = dir.replace(/\\/g, "/").replace(/\/+$/, "");
  return d === "" ? name : `${d}/${name}`;
}
var dockVaultRoot = "";
function setDockVaultRoot(root) {
  dockVaultRoot = String(root ?? "").replace(/\\/g, "/").replace(/\/+$/, "");
}
function dockVaultRootNow() {
  return dockVaultRoot;
}
function isPortablePath(p) {
  return p.startsWith(VAULT_PATH_PREFIX);
}
function resolveToolPath(p) {
  if (!isPortablePath(p)) return p;
  const rel = p.slice(VAULT_PATH_PREFIX.length).replace(/^\/+/, "");
  return dockVaultRoot ? `${dockVaultRoot}/${rel}` : rel;
}
function portableToolPath(abs, root = dockVaultRoot) {
  const p = String(abs ?? "").replace(/\\/g, "/");
  const base = String(root ?? "").replace(/\\/g, "/").replace(/\/+$/, "");
  if (!base) return p;
  if (p === base) return `${VAULT_PATH_PREFIX}.`;
  if (!p.startsWith(`${base}/`)) return p;
  return `${VAULT_PATH_PREFIX}${p.slice(base.length + 1)}`;
}
var pathOf = {
  manifest: (declPath) => declPath,
  settings: (declPath) => joinPath(dirOf(declPath), SETTINGS_FILENAME),
  runs: (declPath) => joinPath(dirOf(declPath), RUNS_FILENAME),
  heartbeat: (declPath) => joinPath(dirOf(declPath), HEARTBEAT_FILENAME),
  panel: (declPath) => joinPath(dirOf(declPath), PANEL_FILENAME),
  intent: (declPath) => joinPath(dirOf(declPath), INTENT_FILENAME),
  runtime: (declPath) => joinPath(dirOf(declPath), RUNTIME_FILENAME)
};
var writeSeq = 0;
function pidText() {
  try {
    return String(globalThis.process?.pid ?? 0);
  } catch {
    return "0";
  }
}
function writeAtomic(fs, target, text) {
  try {
    if (fs.rename) {
      const tmp = `${target}.${pidText()}.${writeSeq++}.tmp`;
      fs.writeText(tmp, text);
      fs.rename(tmp, target);
    } else {
      fs.writeText(target, text);
    }
    return true;
  } catch {
    return false;
  }
}
function readTextOf(path, fs = currentFs()) {
  return fs ? fs.readText(path) : null;
}
function readRunsText(path, fs = currentFs(), tailBytes = 0) {
  if (!fs) return null;
  if (tailBytes > 0 && fs.readTail) return fs.readTail(path, tailBytes);
  return fs.readText(path);
}
function writeRuntime(declPath, runtime, fs = currentFs()) {
  if (!fs) return false;
  const target = pathOf.runtime(declPath);
  const payload = { ...runtime, v: RUNTIME_VERSION, updatedAt: (/* @__PURE__ */ new Date()).toISOString() };
  const next = JSON.stringify(payload, null, 2);
  const prev = fs.readText(target);
  if (prev !== null && stripUpdatedAt(prev) === stripUpdatedAt(next)) return false;
  return writeAtomic(fs, target, next);
}
function stripUpdatedAt(json) {
  return json.replace(/^\s*"updatedAt":\s*"[^"]*",?\s*$/m, "");
}

// src/dock/view.ts
function readManifestFile(path, fs) {
  const text = readTextOf(path, fs);
  if (text === null) return { manifest: null, error: t("读不到 manifest.json") };
  let raw;
  try {
    raw = JSON.parse(text);
  } catch {
    return { manifest: null, error: t("manifest.json 不是合法 JSON") };
  }
  const manifest = parseManifest(raw);
  if (!manifest) {
    return { manifest: null, error: t("manifest.json 校验不过（需要 v:2、合法 id、非空 name）") };
  }
  return { manifest };
}
function loadToolView(entry, opts = {}) {
  const fs = opts.fs === void 0 ? currentFs() : opts.fs;
  const declPath = resolveToolPath(entry.path);
  const { manifest, error } = readManifestFile(declPath, fs ?? null);
  const intentRaw = fs ? readTextOf(pathOf.intent(declPath), fs) : null;
  const intent = parseIntent(safeJson(intentRaw), entry.id);
  const runtimeRaw = fs ? readTextOf(pathOf.runtime(declPath), fs) : null;
  const runtime = parseRuntime(safeJson(runtimeRaw), entry.id);
  const settingsRaw = fs ? readTextOf(pathOf.settings(declPath), fs) : null;
  const parsedValues = parseSettingsText(settingsRaw, entry.id);
  const values = parsedValues ?? {};
  const records = fs ? parseRunLines(readRunsText(pathOf.runs(declPath), fs, RUNS_TAIL_BYTES), entry.id) : [];
  const beat = heartbeatOf(declPath, fs);
  const heartbeat = beat && !records.some((r) => r.runId === beat.runId) ? beat : null;
  const trust = opts.trust?.[entry.id];
  const signature = runSignature(manifest?.entry ?? null);
  const trusted = !!trust && !!signature && trust.run === signature;
  const rules = intent.rules?.length ? intent.rules : manifest?.defaultRules ?? [];
  return {
    id: entry.id,
    path: declPath,
    declaredPath: entry.path,
    dir: dirOf(declPath),
    manifest,
    error: error ?? (manifest && manifest.id !== entry.id ? t("声明的 id 是 {declared}，登记的是 {registered}", { declared: manifest.id, registered: entry.id }) : void 0),
    entry: manifest?.entry ?? null,
    params: manifest?.params ?? [],
    values,
    intent,
    runtime,
    rules,
    trusted,
    trustStale: !!trust && !!signature && trust.run !== signature,
    lastRun: latestRun(records),
    heartbeat: heartbeat ?? void 0,
    runnable: (opts.canRun ?? true) && !!manifest?.entry
  };
}
function loadToolViews(entries, opts = {}) {
  return entries.map((e) => loadToolView(e, opts));
}
function heartbeatOf(declPath, fs = currentFs()) {
  if (!fs) return null;
  return parseHeartbeat(safeJson(readTextOf(pathOf.heartbeat(resolveToolPath(declPath)), fs)));
}
function safeJson(text) {
  if (text === null) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}
function displayNameOf(view) {
  return view.manifest?.name?.trim() || view.id;
}

// src/dock/kernel.ts
function thresholdKey(toolId, ruleId) {
  return `${toolId}\0${ruleId}`;
}
function missingParams(view) {
  const out = [];
  for (const p of view.params) {
    if (!p.required) continue;
    const v = view.values[p.key];
    const empty = v === void 0 || v === null || typeof v === "string" && v.trim() === "" || Array.isArray(v) && v.length === 0;
    if (empty) out.push(p.label ?? p.key);
  }
  return out;
}
function runningElsewhere(view, now) {
  const at = Date.parse(view.runtime.run?.runningAt ?? "");
  if (!Number.isFinite(at)) return false;
  return now - at < RUN_TIMEOUT_MS + 6e4;
}
function planTick(input) {
  const decisions = [];
  const ready = [];
  for (const view of input.views) {
    for (const rule of view.rules) {
      const ruleState = view.runtime.rules?.[rule.id] ?? {};
      const action = rule.action.kind === "remind" ? "remind" : "run";
      const push = (kind, reason, dueAt2) => {
        decisions.push({ toolId: view.id, ruleId: rule.id, action, kind, reason, dueAt: dueAt2 });
      };
      const pending = ruleState.pending;
      if (pending) {
        const due = Date.parse(pending.dueAt);
        const started = Date.parse(pending.startedAt ?? "");
        const inFlight = Number.isFinite(started) && input.now - started < RUN_TIMEOUT_MS + 6e4;
        if (Number.isFinite(due) && due <= input.now && !inFlight) {
          ready.push({ view, rule, runId: pending.runId });
          push("run");
        } else {
          push("skip", "waiting", pending.startedAt ?? pending.dueAt);
        }
        continue;
      }
      if (rule.enabled === false) {
        push("skip", "disabled");
        continue;
      }
      if (view.intent.enabled === false) {
        push("skip", "disabled");
        continue;
      }
      if (view.intent.autoRun === false) {
        push("skip", "tool-auto-off");
        continue;
      }
      if (view.runtime.run?.pausedAt) {
        push("skip", "paused");
        continue;
      }
      if (!view.trusted) {
        push("skip", view.trustStale ? "untrusted" : "untrusted");
        continue;
      }
      if (!view.entry || !view.runnable) {
        push("skip", "no-entry");
        continue;
      }
      if (action === "run" && missingParams(view).length > 0) {
        push("skip", "missing-params");
        continue;
      }
      if (action === "run" && input.liveIds.has(view.id)) {
        push("skip", "running");
        continue;
      }
      if (action === "run" && runningElsewhere(view, input.now)) {
        push("skip", "running");
        continue;
      }
      const lastAttempt = Date.parse(view.runtime.run?.lastAttemptAt ?? "");
      if (action === "run" && view.runtime.run?.lastAttemptOk === false && Number.isFinite(lastAttempt) && input.now - lastAttempt < FAIL_COOLDOWN_MS) {
        push("skip", "cooldown");
        continue;
      }
      const ctx = {
        now: input.now,
        lastFiredAt: Number.isFinite(Date.parse(ruleState.lastFiredAt ?? "")) ? Date.parse(ruleState.lastFiredAt) : void 0,
        sessionStart: input.sessionStart,
        value: input.values?.get(thresholdKey(view.id, rule.id))
      };
      const hit = ruleDue(rule, ctx) || (input.events ?? []).some((e) => {
        if ((e.kind === "tool-ok" || e.kind === "tool-fail") && e.toolId === view.id) return false;
        return ruleDue(rule, { ...ctx, event: e });
      });
      if (!hit) continue;
      const jitterMin = rule.jitterMin ?? 0;
      const delayMs = jitterMin > 0 ? Math.floor(Math.random() * jitterMin * 6e4) : 0;
      const dueAt = new Date(input.now + delayMs).toISOString();
      push("queue", delayMs > 0 ? "jitter" : void 0, dueAt);
    }
  }
  return { decisions, ready };
}
var MAX_RUNS_PER_TICK = 8;
async function runTick(deps2) {
  const plan = planTick({
    views: deps2.views,
    now: deps2.now,
    sessionStart: deps2.sessionStart,
    events: deps2.events,
    liveIds: deps2.liveIds,
    values: deps2.values
  });
  const ran = [];
  let executed = 0;
  const jobs = plan.ready.map((r) => ({
    toolId: r.view.id,
    ruleId: r.rule.id,
    runId: r.runId
  }));
  for (const d of plan.decisions) {
    if (d.kind !== "queue" || !d.dueAt) continue;
    const view = deps2.views.find((v) => v.id === d.toolId);
    if (!view) continue;
    const rule = view.rules.find((r) => r.id === d.ruleId);
    if (!rule) continue;
    if (d.action === "remind") {
      deps2.remind?.(view, rule);
      patchRule(view, rule.id, { lastFiredAt: new Date(deps2.now).toISOString(), lastStatus: "ok" }, deps2.fs);
      continue;
    }
    const runId = makeRunId(deps2.now);
    patchRule(
      view,
      rule.id,
      { pending: { runId, dueAt: d.dueAt, claimedAt: new Date(deps2.now).toISOString() } },
      deps2.fs
    );
    if (Date.parse(d.dueAt) <= deps2.now) jobs.push({ toolId: view.id, ruleId: rule.id, runId });
  }
  while (jobs.length && executed < MAX_RUNS_PER_TICK) {
    if (deps2.shouldStop?.()) break;
    const job = jobs.shift();
    const view = deps2.views.find((v) => v.id === job.toolId);
    if (!view) continue;
    const rule = view.rules.find((r) => r.id === job.ruleId);
    if (!rule) continue;
    markStarted(view, rule.id, job.runId, deps2.now, deps2.fs);
    executed += 1;
    const startedAt = (/* @__PURE__ */ new Date()).toISOString();
    let outcome;
    try {
      outcome = await deps2.execute(view, rule, job.runId);
    } catch (e) {
      outcome = {
        ok: false,
        status: "failed",
        runId: job.runId,
        code: null,
        stderr: "",
        error: e instanceof Error ? e : new Error(String(e)),
        kind: "config",
        startedAt,
        finishedAt: (/* @__PURE__ */ new Date()).toISOString(),
        durationMs: 0,
        recordMissing: t("bz 自己出错，没跑起来")
      };
    }
    if (deps2.shouldStop?.()) break;
    settle(view, job.ruleId, job.runId, outcome, deps2.fs);
    ran.push({ toolId: view.id, ruleId: job.ruleId, runId: job.runId, status: outcome.status });
  }
  return { decisions: plan.decisions, ran, executed };
}
function patchRule(view, ruleId, patch, fs) {
  const runtime = view.runtime;
  const rules = { ...runtime.rules ?? {} };
  rules[ruleId] = { ...rules[ruleId] ?? {}, ...patch };
  view.runtime = { ...runtime, rules };
  writeRuntime(view.path, view.runtime, fs ?? null);
}
function settle(view, ruleId, runId, outcome, fs) {
  const now = outcome.finishedAt || (/* @__PURE__ */ new Date()).toISOString();
  const runtime = { ...view.runtime, rules: { ...view.runtime.rules ?? {} } };
  const rules = runtime.rules;
  rules[ruleId] = { lastFiredAt: now, lastRunId: runId, lastStatus: outcome.status };
  const facts = { ...runtime.run ?? {} };
  facts.lastAttemptAt = now;
  facts.lastAttemptOk = outcome.ok;
  delete facts.runningAt;
  delete facts.runningRunId;
  if (outcome.ok) {
    delete facts.consecutiveFailures;
    delete facts.pausedAt;
  } else if (outcome.status !== "stopped") {
    const fails = (facts.consecutiveFailures ?? 0) + 1;
    facts.consecutiveFailures = fails;
    if (fails >= BREAKER_THRESHOLD) facts.pausedAt = now;
  }
  runtime.run = facts;
  view.runtime = runtime;
  writeRuntime(view.path, runtime, fs ?? null);
}
function clearBreaker(view, fs) {
  const runtime = { ...view.runtime };
  if (runtime.run) {
    const facts = { ...runtime.run };
    delete facts.pausedAt;
    delete facts.consecutiveFailures;
    runtime.run = facts;
  }
  view.runtime = runtime;
  writeRuntime(view.path, runtime, fs ?? null);
}
var MAX_ATTEMPTS = 3;
function markStarted(view, ruleId, runId, now, fs) {
  const pending = view.runtime.rules?.[ruleId]?.pending;
  const at = new Date(now).toISOString();
  patchRule(
    view,
    ruleId,
    {
      pending: {
        runId,
        dueAt: pending?.dueAt ?? at,
        claimedAt: pending?.claimedAt ?? at,
        startedAt: at,
        attempts: (pending?.attempts ?? 0) + 1
      }
    },
    fs
  );
}
function reclaimStale(view, now, fs) {
  const rules = { ...view.runtime.rules ?? {} };
  let verdict = null;
  for (const [id, st] of Object.entries(rules)) {
    const pending = st.pending;
    if (!pending?.startedAt) continue;
    const started = Date.parse(pending.startedAt);
    if (!Number.isFinite(started) || now - started <= RUN_TIMEOUT_MS + 6e4) continue;
    if ((pending.attempts ?? 1) < MAX_ATTEMPTS) {
      rules[id] = { ...st, pending: { ...pending, startedAt: void 0 } };
      verdict = "requeue";
    } else {
      const facts = { ...view.runtime.run ?? {} };
      facts.lastAttemptAt = new Date(now).toISOString();
      facts.lastAttemptOk = false;
      facts.consecutiveFailures = (facts.consecutiveFailures ?? 0) + 1;
      if (facts.consecutiveFailures >= BREAKER_THRESHOLD) {
        facts.pausedAt = new Date(now).toISOString();
      }
      rules[id] = { ...st, lastFiredAt: new Date(now).toISOString(), lastStatus: "abandoned" };
      delete rules[id].pending;
      view.runtime = { ...view.runtime, run: facts };
      verdict = "abandon";
    }
  }
  if (verdict) {
    view.runtime = { ...view.runtime, rules };
    writeRuntime(view.path, view.runtime, fs ?? null);
  }
  return verdict;
}

// src/dock/lock.ts
function pidAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  const proc = globalThis.process;
  if (!proc?.kill) return true;
  try {
    proc.kill(pid, 0);
    return true;
  } catch (e) {
    return e?.code === "EPERM";
  }
}
function newToken() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}
function currentBootId() {
  try {
    const g = globalThis;
    const req = g.window?.require ?? g.require;
    const os = req?.("os");
    const sec = os?.uptime?.();
    if (typeof sec !== "number" || !Number.isFinite(sec)) return "";
    const host = os?.hostname?.();
    if (!host) return "";
    return `${host}:${Math.round((Date.now() - sec * 1e3) / 6e4)}`;
  } catch {
    return "";
  }
}
function sameHostOf(a, b) {
  const cut = (v) => v.slice(0, v.lastIndexOf(":"));
  const ha = cut(a);
  return ha !== "" && ha === cut(b);
}
function readLock(fs, path) {
  const text = fs.readText(path);
  if (!text) return null;
  try {
    const v = JSON.parse(text);
    if (typeof v.owner !== "string" || typeof v.token !== "string" || typeof v.at !== "string") return null;
    return {
      owner: v.owner,
      pid: typeof v.pid === "number" ? v.pid : 0,
      bootId: typeof v.bootId === "string" ? v.bootId : "",
      at: v.at,
      token: v.token
    };
  } catch {
    return null;
  }
}
function lockPathOf(dataDir) {
  return joinPath(dataDir, LOCK_FILENAME);
}
function acquireLock(dataDir, owner, opts = {}) {
  const fs = opts.fs ?? currentFs();
  if (!fs) return null;
  const path = lockPathOf(dataDir);
  const staleMs = opts.staleMs ?? LOCK_STALE_MS;
  const now = opts.now ?? Date.now();
  const token = newToken();
  const info = {
    owner,
    pid: globalThis.process?.pid ?? 0,
    bootId: opts.bootId ?? currentBootId(),
    at: new Date(now).toISOString(),
    token
  };
  const text = JSON.stringify(info);
  if (fs.mkdir) fs.mkdir(dataDir);
  const take = () => {
    const ok = fs.createExclusive ? fs.createExclusive(path, text) : false;
    if (ok) return handleOf(fs, path, token);
    if (!fs.createExclusive && fs.readText(path) === null) {
      fs.writeText(path, text);
      return handleOf(fs, path, token);
    }
    return null;
  };
  const first = take();
  if (first) return first;
  const held = readLock(fs, path);
  const expiredByTime = !held || now - Date.parse(held.at) > staleMs || !Number.isFinite(Date.parse(held?.at ?? ""));
  const expiredByPid = !!held && held.pid > 0 && !pidAlive(held.pid);
  const expiredByBoot = !!held && held.bootId !== "" && info.bootId !== "" && sameHostOf(held.bootId, info.bootId) && held.bootId !== info.bootId;
  if (!expiredByTime && !expiredByPid && !expiredByBoot) return null;
  const saved = `${path}.stale`;
  if (fs.rename) {
    if (fs.unlink) {
      try {
        fs.unlink(saved);
      } catch {
      }
    }
    try {
      fs.rename(path, saved);
    } catch {
      return null;
    }
    if (fs.unlink) {
      try {
        fs.unlink(saved);
      } catch {
      }
    }
  } else if (fs.unlink) {
    try {
      fs.unlink(path);
    } catch {
      return null;
    }
  } else {
    return null;
  }
  return take();
}
function handleOf(fs, path, token) {
  let lost = false;
  return {
    token,
    lost() {
      return lost;
    },
    renew() {
      const held = readLock(fs, path);
      if (!held || held.token !== token) {
        lost = true;
        return false;
      }
      const next = JSON.stringify({ ...held, at: (/* @__PURE__ */ new Date()).toISOString() });
      if (fs.rename) {
        const tmp = `${path}.${token}.tmp`;
        try {
          fs.writeText(tmp, next);
          fs.rename(tmp, path);
        } catch {
          return false;
        }
      } else {
        fs.writeText(path, next);
      }
      const after = readLock(fs, path);
      const mine = !!after && after.token === token;
      if (!mine) lost = true;
      return mine;
    },
    release() {
      const held = readLock(fs, path);
      if (!held || held.token !== token || !fs.unlink) return;
      for (let i = 0; i < 2; i += 1) {
        try {
          fs.unlink(path);
          return;
        } catch {
        }
      }
    }
  };
}
async function withLock(dataDir, owner, fn, opts = {}) {
  const lock = acquireLock(dataDir, owner, opts);
  if (!lock) return null;
  const hb = opts.keepAliveMs && opts.keepAliveMs > 0 ? setInterval(() => {
    lock.renew();
  }, opts.keepAliveMs) : null;
  try {
    return await fn(lock);
  } finally {
    if (hb) clearInterval(hb);
    lock.release();
  }
}
function inspectLock(dataDir, fs = currentFs()) {
  if (!fs) return null;
  return readLock(fs, lockPathOf(dataDir));
}

// src/dock/registry-file.ts
function readRegistryAt(path, fs) {
  const text = readTextOf(path, fs);
  if (text === null) return { registry: emptyRegistry() };
  let raw = null;
  try {
    raw = JSON.parse(text);
  } catch {
    return { registry: emptyRegistry(), error: t("登记表不是合法 JSON，已按空处理") };
  }
  const parsed = parseRegistry(raw);
  return { registry: parsed.registry, error: parsed.errors[0] };
}
function writeRegistryAt(path, reg, fs) {
  if (!fs) return false;
  return writeAtomic(fs, path, JSON.stringify(reg, null, 2));
}
function upsertToolAt(path, entry, fs) {
  const { registry } = readRegistryAt(path, fs);
  const i = registry.tools.findIndex((t2) => t2.id === entry.id);
  const tools = registry.tools.slice();
  if (i >= 0) tools[i] = entry;
  else tools.push(entry);
  const next = { ...registry, tools };
  writeRegistryAt(path, next, fs);
  return next;
}
function removeToolAt(path, id, fs) {
  const { registry } = readRegistryAt(path, fs);
  const next = { ...registry, tools: registry.tools.filter((t2) => t2.id !== id) };
  writeRegistryAt(path, next, fs);
  return next;
}

// src/core/tool-hint.ts
var TOOL_SETTINGS_HINT = "「设置 → 通用 → 外部工具」";
function toolMissingHint(label = t("外部工具")) {
  return t("未找到{label}：到{hint}里下载它，下载完即可用", { label, hint: t(TOOL_SETTINGS_HINT) });
}

// src/core/external-tool.ts
var ASK_TIMEOUT_DEFAULT_SEC = 300;
var ASK_TIMEOUT_MIN_SEC = 10;
var ASK_TIMEOUT_MAX_SEC = 600;
var BZ_LINE_PREFIX_RE = /^\[bz-(step|p|info|result|ask)\]/;
function parseAskBody(body) {
  const id = typeof body.id === "string" ? body.id.trim() : "";
  if (!id) return null;
  const title = typeof body.title === "string" ? body.title.trim() : "";
  if (!title) return null;
  const raw = typeof body.body === "string" ? body.body : "";
  const html = typeof body.bodyHtml === "string" ? body.bodyHtml.trim() : "";
  const sec = Number(body.timeoutSec);
  const timeoutSec = Number.isFinite(sec) ? Math.min(ASK_TIMEOUT_MAX_SEC, Math.max(ASK_TIMEOUT_MIN_SEC, Math.floor(sec))) : ASK_TIMEOUT_DEFAULT_SEC;
  return {
    id,
    title,
    body: raw,
    bodyHtml: html,
    confirmText: typeof body.confirmText === "string" && body.confirmText.trim() ? body.confirmText.trim() : t("确认"),
    cancelText: typeof body.cancelText === "string" && body.cancelText.trim() ? body.cancelText.trim() : t("取消"),
    timeoutSec
  };
}
function parseBzLine(line) {
  const text = line.endsWith("\r") ? line.slice(0, -1) : line;
  const m = text.match(BZ_LINE_PREFIX_RE);
  if (!m) {
    if (!text.trim()) return null;
    return { kind: "raw", text };
  }
  const body = text.slice(m[0].length).trim();
  switch (m[1]) {
    case "step":
      return body ? { kind: "step", text: body } : null;
    case "p": {
      const p = parseJsonObject(body);
      if (!p) return null;
      return {
        kind: "progress",
        phase: typeof p.phase === "string" ? p.phase : null,
        // pct 允许 null = 该阶段不可估；缺失/非有限数一律归 null（绝不假报）
        pct: Number.isFinite(p.pct) ? Number(p.pct) : null
      };
    }
    case "info": {
      const info = parseJsonObject(body);
      return info ? { kind: "info", data: info } : null;
    }
    case "ask": {
      const b = parseJsonObject(body);
      const ask = b ? parseAskBody(b) : null;
      return ask ? { kind: "ask", ask } : null;
    }
    default: {
      const r = parseJsonObject(body);
      return r ? { kind: "result", data: r } : null;
    }
  }
}
function parseJsonObject(body) {
  try {
    const v = JSON.parse(body);
    return v && typeof v === "object" && !Array.isArray(v) ? v : null;
  } catch {
    return null;
  }
}
var MAX_LINE_BYTES = 1024 * 1024;
var BzLineSplitter = class {
  constructor(maxLineBytes = MAX_LINE_BYTES) {
    this.maxLineBytes = maxLineBytes;
    this.parts = [];
    this.len = 0;
    this.overflowed = false;
  }
  /** 喂一段 stdout（Buffer 或 string），返回其中切出的完整行（不含行尾符） */
  push(chunk) {
    const buf = typeof chunk === "string" ? Buffer.from(chunk, "utf8") : chunk;
    const lines = [];
    let pos = 0;
    while (pos < buf.length) {
      const nl = buf.indexOf(10, pos);
      if (nl === -1) {
        this.accumulate(buf.subarray(pos));
        break;
      }
      this.accumulate(buf.subarray(pos, nl));
      lines.push(this.takeLine());
      pos = nl + 1;
    }
    return lines;
  }
  /** 进程终结时冲刷残留半行（无残留返回 null）——无尾换行的最后一行靠这里出列 */
  flush() {
    return this.len > 0 || this.overflowed ? this.takeLine() : null;
  }
  /** 累积字节；超出单行上限后丢弃后续字节（截断语义，待换行时一并出列） */
  accumulate(part) {
    if (this.overflowed) return;
    const room = this.maxLineBytes - this.len;
    if (part.length <= room) {
      this.parts.push(part);
      this.len += part.length;
    } else {
      this.parts.push(part.subarray(0, room));
      this.len = this.maxLineBytes;
      this.overflowed = true;
    }
  }
  /** 出列一行（overflow 时为截断行）；CRLF 的 \r 在此剥除 */
  takeLine() {
    const s = Buffer.concat(this.parts).toString("utf8");
    this.parts = [];
    this.len = 0;
    this.overflowed = false;
    return s.endsWith("\r") ? s.slice(0, -1) : s;
  }
};
var STDERR_TAIL_CHARS = 2048;
var FORCE_KILL_GRACE_MS = 3e3;
function defaultChildProcess() {
  if (typeof window === "undefined") return null;
  const w = window;
  if (!w.require) return null;
  try {
    return w.require("child_process");
  } catch {
    return null;
  }
}
function runExternalTool(spec, cb, deps2) {
  const cp = deps2 && deps2.cp ? deps2.cp : defaultChildProcess();
  const splitter = new BzLineSplitter();
  let stderrTail = "";
  let settled = false;
  let stopped = false;
  let child = null;
  let exitSeen = false;
  let exitCode = null;
  let forceTimer = null;
  let resolveDone;
  const done = new Promise((r) => {
    resolveDone = r;
  });
  const settle2 = (o) => {
    if (settled) return;
    settled = true;
    if (forceTimer !== null) {
      clearTimeout(forceTimer);
      forceTimer = null;
    }
    resolveDone(o);
  };
  const collectStderr = (d) => {
    stderrTail += String(d);
    if (stderrTail.length > STDERR_TAIL_CHARS) stderrTail = stderrTail.slice(-STDERR_TAIL_CHARS);
  };
  const dispatchLine = (line) => {
    const ev = parseBzLine(line);
    if (!ev) return;
    switch (ev.kind) {
      case "step":
        cb.onStep(ev.text);
        break;
      case "progress":
        cb.onProgress(ev.phase, ev.pct);
        break;
      case "info":
        cb.onInfo(ev.data);
        break;
      case "result":
        cb.onResult(ev.data);
        break;
      case "ask":
        cb.onAsk?.(ev.ask);
        break;
      case "raw":
        if (cb.onRaw) cb.onRaw(ev.text);
        break;
    }
  };
  if (!cp) {
    settle2({ ok: false, stopped: false, code: null, stderr: "", error: new Error(t("仅桌面端可用：外部工具需要 Node.js 子进程")) });
    return { stop: () => {
    }, answer: () => {
    }, done };
  }
  if (!String(spec.cmd || "").trim()) {
    settle2({ ok: false, stopped: false, code: null, stderr: "", error: new Error(toolMissingHint()) });
    return { stop: () => {
    }, answer: () => {
    }, done };
  }
  const spawnOpts = {
    shell: !!spec.shell,
    windowsHide: true,
    // stdin 只在交互运行下开 pipe（见 spec.interactive 的说明）：给所有工具无差别开管道，
    // 等于让一个「顺手读了 stdin」的工具凭空挂住——而它本来只是想要 /dev/null。
    stdio: [spec.interactive ? "pipe" : "ignore", "pipe", "pipe"]
  };
  if (spec.cwd) spawnOpts.cwd = spec.cwd;
  if (spec.env) spawnOpts.env = spec.env;
  try {
    child = cp.spawn(spec.cmd, spec.args || [], spawnOpts);
  } catch (e) {
    settle2({ ok: false, stopped: false, code: null, stderr: stderrTail.trim(), error: new Error(t("外部工具启动失败：{msg}", { msg: e?.message || String(e) })) });
    return { stop: () => {
    }, answer: () => {
    }, done };
  }
  child.stdout?.on("data", (d) => {
    for (const line of splitter.push(d)) dispatchLine(line);
  });
  child.stderr?.on("data", collectStderr);
  child.on("error", (e) => {
    if (settled) return;
    settle2({ ok: false, stopped: false, code: null, stderr: stderrTail.trim(), error: new Error(t("外部工具启动失败：{msg}", { msg: e.message })) });
  });
  child.on("exit", (code) => {
    exitSeen = true;
    exitCode = code;
  });
  child.on("close", (code) => {
    if (settled) return;
    const rest = splitter.flush();
    if (rest !== null) dispatchLine(rest);
    const stderr = stderrTail.trim();
    if (stopped) {
      settle2({ ok: false, stopped: true, code, stderr, error: null });
      return;
    }
    if (code === 0) {
      settle2({ ok: true, stopped: false, code: 0, stderr, error: null });
      return;
    }
    const err = new Error((code === null ? t("外部工具异常退出（无退出码）") : t("外部工具异常退出（退出码 {code}）", { code })) + (stderr ? `：${stderr}` : ""));
    err.stderr = stderr;
    settle2({ ok: false, stopped: false, code, stderr, error: err });
  });
  const isWindows = () => process.platform === "win32";
  const spawnSuppressed = (cmd, args) => {
    try {
      const killer = cp.spawn(cmd, args, { stdio: "ignore", windowsHide: true });
      killer.on?.("error", () => {
      });
    } catch {
    }
  };
  const escalateForceKill = () => {
    forceTimer = null;
    if (settled) return;
    const pid = child?.pid;
    if (typeof pid !== "number" || pid <= 0) return;
    if (exitSeen) {
      settle2({ ok: false, stopped: true, code: exitCode, stderr: stderrTail.trim(), error: null });
      return;
    }
    if (isWindows()) {
      spawnSuppressed("taskkill", ["/pid", String(pid), "/T", "/F"]);
      return;
    }
    try {
      process.kill(pid, "SIGKILL");
    } catch {
    }
  };
  const stopChild = () => {
    const pid = child?.pid;
    if (spec.shell && isWindows() && typeof pid === "number" && pid > 0) {
      spawnSuppressed("taskkill", ["/pid", String(pid), "/T"]);
    } else {
      try {
        child?.kill?.();
      } catch {
      }
    }
    if (typeof pid === "number" && pid > 0) {
      forceTimer = setTimeout(escalateForceKill, FORCE_KILL_GRACE_MS);
    }
  };
  return {
    stop: () => {
      if (settled || stopped) return;
      stopped = true;
      stopChild();
    },
    answer: (id, ok) => {
      const s = child?.stdin;
      if (!s || s.destroyed || s.writableEnded) return;
      try {
        s.write(`[bz-answer] ${JSON.stringify({ id, ok: !!ok })}
`);
      } catch {
      }
    },
    done
  };
}

// src/dock/exec.ts
function dockEnv(input) {
  const env = {
    BZ_DOCK_CONTRACT: String(CONTRACT_VERSION),
    BZ_DOCK_TOOL: input.toolId,
    BZ_DOCK_RUN_ID: input.runId,
    BZ_DOCK_TRIGGER: input.trigger,
    BZ_DOCK_RUNS_FILE: pathOf.runs(input.declPath),
    BZ_DOCK_HEARTBEAT_FILE: pathOf.heartbeat(input.declPath)
  };
  if (input.vaultPath) env.BZ_DOCK_VAULT = input.vaultPath.replace(/[\\/]+$/, "");
  if (input.manifest) Object.assign(env, secretEnvOf(input.manifest, input.values));
  return env;
}
function judgeRun(input, records) {
  const base = {
    runId: input.runId,
    code: input.code,
    signal: input.signal,
    stderr: input.stderr,
    error: input.error,
    startedAt: input.startedAt,
    finishedAt: input.finishedAt,
    durationMs: input.durationMs
  };
  if (input.stopped) {
    return { ...base, ok: false, status: "stopped", kind: "aborted", record: findByRunId(records, input.runId) };
  }
  if (input.timedOut) {
    return { ...base, ok: false, status: "timeout", kind: "timeout", record: findByRunId(records, input.runId) };
  }
  const record = findByRunId(records, input.runId);
  if (record) {
    const status = record.status === "running" ? "abandoned" : record.status;
    return {
      ...base,
      ok: status === "ok",
      status,
      kind: record.error?.kind ?? (status === "ok" ? "unknown" : "unknown"),
      record: { ...record, status }
    };
  }
  const ok = input.code === 0 && !input.error;
  const kind = input.code === null ? "config" : "unknown";
  return {
    ...base,
    ok,
    status: ok ? "ok" : "failed",
    kind,
    recordMissing: input.code === null ? t("进程没能启动（命令或工作目录配错了）") : t("工具没写这次运行的记录，多半没跑到写记录那一步")
  };
}
function hintOf(kind, recordMissing) {
  if (recordMissing) return recordMissing;
  switch (kind) {
    case "auth":
      return t("登录态失效了，去重新填一次凭据");
    case "network":
      return t("网络不通，检查代理或稍后重试");
    case "config":
      return t("命令或参数配错了，检查启动命令与工作目录");
    case "timeout":
      return t("跑超时了，可能是网络慢或任务量变大");
    case "aborted":
      return t("被手动中止");
    default:
      return t("打开运行记录看 stderr 尾部");
  }
}
function statusText(status) {
  switch (status) {
    case "ok":
      return t("成功");
    case "failed":
      return t("失败");
    case "timeout":
      return t("超时");
    case "stopped":
      return t("已中止");
    case "abandoned":
      return t("没收尾");
    case "running":
      return t("运行中");
  }
}
var deps;
function setExecDeps(d) {
  deps = d;
}
var live = /* @__PURE__ */ new Map();
var listeners = /* @__PURE__ */ new Set();
function liveOf(toolId) {
  return live.get(toolId);
}
function liveAll() {
  return Array.from(live.values()).sort((a, b) => (Date.parse(a.startedAt) || 0) - (Date.parse(b.startedAt) || 0));
}
function fireLive() {
  for (const fn of listeners) {
    try {
      fn();
    } catch {
    }
  }
}
function runToolNow(args) {
  const runId = args.runId ?? makeRunId();
  const trigger = args.trigger ?? "manual";
  const startedMs = Date.now();
  const startedAt = new Date(startedMs).toISOString();
  const rawTail = [];
  const steps = [];
  const spec = {
    cmd: args.entry.cmd,
    args: [...args.entry.args ?? [], ...buildArgs(args.manifest ?? { params: [] }, args.values), ...args.extraArgs ?? []],
    shell: args.entry.shell ?? /\.(cmd|bat)$/i.test(args.entry.cmd),
    /**
     * 工作目录，契约写的是「缺省 = 声明所在目录」。
     *
     * 这一句必须显式给：不给的话子进程继承宿主进程的 cwd —— 插件里是 Obsidian 的目录，
     * 值守里是仓库根。两种都不是工具目录，「`args: ['main.mjs']` 的相对路径」当场失效，
     * 症状是「面板上跑得起来、值守里报找不到文件」。
     */
    cwd: args.entry.cwd ?? dirOf(args.declPath),
    env: dockEnv({
      toolId: args.toolId,
      declPath: args.declPath,
      runId,
      trigger,
      vaultPath: args.vaultPath,
      manifest: args.manifest,
      values: args.values
    }),
    interactive: typeof args.cb?.onAsk === "function"
  };
  let phase = null;
  let pct = null;
  let timedOut = false;
  let handleRef = null;
  let runRef = null;
  const handle = runExternalTool(
    spec,
    {
      onStep: (text) => {
        steps.push({ text, at: (/* @__PURE__ */ new Date()).toISOString(), status: "ok" });
        args.cb?.onStep?.(text);
      },
      onProgress: (p, v) => {
        phase = p;
        pct = v;
        if (runRef) {
          runRef.phase = p;
          runRef.pct = v;
        }
        args.cb?.onProgress?.(p, v);
      },
      onInfo: (d) => args.cb?.onInfo?.(d),
      onResult: (d) => args.cb?.onResult?.(d),
      onRaw: (t2) => {
        rawTail.push(t2);
        if (rawTail.length > 200) rawTail.shift();
      },
      onAsk: (req) => {
        const ask = args.cb?.onAsk;
        if (!ask) {
          handleRef?.answer?.(req.id, false);
          return;
        }
        void Promise.resolve().then(() => ask(req)).then((yes) => handleRef?.answer?.(req.id, !!yes)).catch(() => handleRef?.answer?.(req.id, false));
      }
    },
    deps
  );
  handleRef = handle;
  const run = {
    runId,
    toolId: args.toolId,
    trigger,
    startedAt,
    steps,
    phase,
    pct,
    rawTail,
    handle,
    done: Promise.resolve(void 0)
  };
  runRef = run;
  const timeoutMs = args.timeoutMs ?? RUN_TIMEOUT_MS;
  const timer = timeoutMs > 0 ? setTimeout(() => {
    timedOut = true;
    handle.stop();
  }, timeoutMs) : null;
  run.done = handle.done.then((o) => {
    if (timer) clearTimeout(timer);
    const finishedAt = (/* @__PURE__ */ new Date()).toISOString();
    const outcome = judgeRun(
      {
        runId,
        toolId: args.toolId,
        startedAt,
        finishedAt,
        durationMs: Date.parse(finishedAt) - startedMs,
        code: o.code,
        stopped: o.stopped && !timedOut,
        timedOut,
        error: o.error,
        stderr: o.stderr
      },
      args.records()
    );
    live.delete(args.toolId);
    fireLive();
    args.cb?.onDone?.(outcome);
    return outcome;
  });
  live.set(args.toolId, run);
  fireLive();
  return run;
}

// src/dock/exit-pulse.ts
var EXIT_PULSE_FILENAME = "dock.exit.json";
function exitPulsePath(dataDir) {
  return joinPath(dataDir, EXIT_PULSE_FILENAME);
}
function selfPid() {
  try {
    const p = globalThis.process;
    const n = p?.pid;
    return typeof n === "number" && Number.isFinite(n) && n > 0 ? n : 0;
  } catch {
    return 0;
  }
}
function pidAlive2(pid) {
  if (!Number.isFinite(pid) || pid <= 0) return true;
  const p = globalThis.process;
  if (typeof p?.kill !== "function") return true;
  try {
    p.kill(pid, 0);
    return true;
  } catch (e) {
    return e?.code === "EPERM";
  }
}
function readExitPulse(dataDir, fs = currentFs()) {
  if (!fs || !dataDir) return null;
  const raw = fs.readText(exitPulsePath(dataDir));
  if (raw === null) return null;
  try {
    const o = JSON.parse(raw);
    const at = typeof o?.at === "string" ? o.at : "";
    const pid = typeof o?.pid === "number" ? o.pid : Number(o?.pid);
    if (!at || !Number.isFinite(Date.parse(at))) return null;
    return { at, pid: Number.isFinite(pid) ? pid : 0 };
  } catch {
    return null;
  }
}
function clearExitPulse(dataDir, fs = currentFs()) {
  if (!fs || !dataDir || !fs.unlink) return;
  try {
    fs.unlink(exitPulsePath(dataDir));
  } catch {
  }
}
function exitPulseFires(pulse, self = selfPid()) {
  if (!pulse) return false;
  if (!Number.isFinite(Date.parse(pulse.at))) return false;
  if (!Number.isFinite(pulse.pid) || pulse.pid <= 0) return false;
  if (self > 0 && pulse.pid === self) return false;
  return !pidAlive2(pulse.pid);
}

// src/dock/tick-once.ts
var KEEP_ALIVE_MS = 2e4;
async function tickOnce(opts) {
  const fs = opts.fs === void 0 ? currentFs() : opts.fs;
  if (!fs) return { skipped: "no-fs" };
  const now = opts.now ?? Date.now();
  let inner;
  try {
    inner = await withLock(
      opts.dataDir,
      opts.owner,
      async (lock) => {
        const { registry } = readRegistryAt(opts.registryPath, fs);
        const views = loadToolViews(registry.tools, { trust: opts.trust, fs });
        for (const view of views) {
          try {
            reclaimStale(view, now, fs);
          } catch (e) {
            opts.onError?.(e);
          }
        }
        const pulse = readExitPulse(opts.dataDir, fs);
        const exitFires = exitPulseFires(pulse);
        const events = exitFires ? [...opts.events ?? [], { kind: "obsidian-exit" }] : [...opts.events ?? []];
        const result = await runTick({
          dataDir: opts.dataDir,
          registry,
          views,
          now,
          sessionStart: opts.sessionStart,
          events,
          liveIds: opts.liveIds ?? /* @__PURE__ */ new Set(),
          values: readThresholds(views, opts.vaultPath, fs),
          fs,
          execute: (view, rule, runId) => executeOne(view, rule, runId, opts, fs),
          remind: (view, rule) => opts.onRemind?.(view, rule),
          shouldStop: () => lock.lost()
        });
        if (exitFires) clearExitPulse(opts.dataDir, fs);
        opts.onPlan?.(result.decisions, result);
        return { registry, views, result };
      },
      { fs, now, keepAliveMs: opts.keepAliveMs ?? KEEP_ALIVE_MS }
    );
  } catch (e) {
    opts.onError?.(e);
    return { skipped: "error" };
  }
  if (inner === null) return { skipped: "locked" };
  return { skipped: inner.skip, registry: inner.registry, views: inner.views, result: inner.result };
}
var MAX_THRESHOLD_BYTES = 2 * 1024 * 1024;
function readThresholds(views, vaultPath, fs) {
  const out = /* @__PURE__ */ new Map();
  const docs = /* @__PURE__ */ new Map();
  for (const view of views) {
    for (const rule of view.rules) {
      const t2 = rule.trigger;
      if (t2.kind !== "value-threshold") continue;
      const file = vaultFileOf(t2.path, vaultPath);
      if (!file) continue;
      let doc;
      if (docs.has(file)) {
        doc = docs.get(file);
      } else {
        doc = void 0;
        const size = fs.size?.(file);
        const text = size !== void 0 && size > MAX_THRESHOLD_BYTES ? null : fs.readText(file);
        if (text !== null && text.length <= MAX_THRESHOLD_BYTES) {
          try {
            doc = JSON.parse(text);
          } catch {
            doc = void 0;
          }
        }
        docs.set(file, doc);
      }
      const n = pickNumber(doc, t2.key);
      if (n !== void 0) out.set(thresholdKey(view.id, rule.id), n);
    }
  }
  return out;
}
function vaultFileOf(p, vaultPath) {
  const raw = String(p ?? "").trim();
  if (!raw) return null;
  if (/^[A-Za-z]:[\\/]/.test(raw) || raw.startsWith("//")) return raw;
  const root = vaultPath?.replace(/\\/g, "/").replace(/\/+$/, "");
  if (raw.startsWith("/")) return root ? `${root}${raw}` : null;
  return root ? joinPath(root, raw) : null;
}
function pickNumber(doc, key) {
  const parts = String(key ?? "").split(".").map((s) => s.trim()).filter(Boolean);
  if (!parts.length) return void 0;
  let cur = doc;
  for (const part of parts) {
    if (cur === null || typeof cur !== "object") return void 0;
    cur = cur[part];
  }
  return typeof cur === "number" && Number.isFinite(cur) ? cur : void 0;
}
async function executeOne(view, rule, runId, opts, fs) {
  const at = (/* @__PURE__ */ new Date()).toISOString();
  if (!view.entry) {
    return {
      ok: false,
      status: "failed",
      runId,
      code: null,
      stderr: "",
      error: new Error("没有可执行的启动命令"),
      kind: "config",
      startedAt: at,
      finishedAt: at,
      durationMs: 0,
      recordMissing: t("声明里没有 entry，跑不起来")
    };
  }
  const live2 = runToolNow({
    toolId: view.id,
    declPath: view.path,
    entry: view.entry,
    manifest: view.manifest,
    values: view.values,
    vaultPath: opts.vaultPath,
    trigger: "auto",
    // 工单号由内核定（pending 里已经记下），这里必须原样传
    runId,
    records: () => parseRunLines(readRunsText(pathOf.runs(view.path), fs, RUNS_TAIL_BYTES), view.id),
    cb: {
      onStep: (text) => opts.onStep?.(view, text, runId)
      // 没人可问 = 立即按取消回（`exec` 的既有约定），这里不需要额外处理
    }
  });
  const outcome = await live2.done;
  opts.onOutcome?.(view, outcome);
  return outcome;
}

// src/core/storage-path.ts
var DEFAULT_STORAGE_DIR = ".obsidian/plugins/bz/storage";
function normalizeStorageDir(value) {
  let dir = (value || "").trim().replace(/\\/g, "/").replace(/\/+$/, "");
  if (/\.json$/i.test(dir)) {
    const idx = dir.lastIndexOf("/");
    dir = idx >= 0 ? dir.slice(0, idx) : "";
  }
  return dir || DEFAULT_STORAGE_DIR;
}
function storageFileIn(dir, name) {
  return `${normalizeStorageDir(dir).replace(/\/+$/, "")}/${name}`;
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  BREAKER_THRESHOLD,
  CONTRACT_VERSION,
  DECLARATION_FILENAME,
  DEFAULT_STORAGE_DIR,
  FAIL_COOLDOWN_MS,
  HEARTBEAT_FILENAME,
  HEARTBEAT_STALE_MS,
  INTENT_FILENAME,
  INTENT_VERSION,
  KEEP_ALIVE_MS,
  LOCK_FILENAME,
  LOCK_STALE_MS,
  MAX_ATTEMPTS,
  PANEL_FILENAME,
  REGISTRY_FILENAME,
  REGISTRY_VERSION,
  RUNS_FILENAME,
  RUNS_KEEP,
  RUNS_TAIL_BYTES,
  RUNTIME_FILENAME,
  RUNTIME_VERSION,
  RUN_TIMEOUT_MS,
  SETTINGS_FILENAME,
  SETTINGS_VERSION,
  TOOL_ID_MAX_LEN,
  TOOL_ID_RE,
  TRIGGER_KINDS,
  TRIGGER_LABEL,
  VAULT_PATH_PREFIX,
  acquireLock,
  actionText,
  buildArgs,
  clearBreaker,
  currentFs,
  dirOf,
  displayNameOf,
  dockVaultRootNow,
  findByRunId,
  hintOf,
  inspectLock,
  isEventTrigger,
  isPortablePath,
  joinPath,
  judgeRun,
  latestRun,
  liveAll,
  liveOf,
  loadToolView,
  loadToolViews,
  makeRunId,
  missingParams,
  nextDueOf,
  normalizeStorageDir,
  parseIntent,
  parseManifest,
  parseRegistry,
  parseRunLines,
  parseRuntime,
  parseSettingsText,
  pathOf,
  planTick,
  portableToolPath,
  readRegistryAt,
  readTextOf,
  reclaimStale,
  removeToolAt,
  resolveToolPath,
  ruleDue,
  ruleName,
  runSignature,
  runTick,
  runToolNow,
  secretEnvOf,
  setDockFs,
  setDockVaultRoot,
  setExecDeps,
  settle,
  statusText,
  storageFileIn,
  tickOnce,
  triggerText,
  upsertToolAt,
  withLock,
  writeAtomic,
  writeRegistryAt
});

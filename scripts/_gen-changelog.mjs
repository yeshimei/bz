/**
 * 更新日志生成器（issue 472 立；2026-11-02 退出发版分发链）：从 git 提交历史生成
 * docs/changelog.html，并把最新版本号回写 manifest.json（版本事实源 = 提交历史 + 本文件合成规则）。
 *
 * 产物去向（2026-11-02 用户拍板）：日志**全部内置在插件里**（core/changelog-data，更新提示
 * 与设置页「更新日志」共用那一份），不再下载、不再进在线资源清单。本文件产出的 html 只留在
 * 仓库 docs/ 里当浏览器可读的存档，**不进 downloads/、不进 manifest、不上分发仓库**。
 *
 * 版本合成规则：
 *   - 版本切点 = 「主构建部署产物」提交日（部署即发版）；该约定（2026-09-08）之前按自然周归并；
 *   - 版本号前向合成：首个版本 v1.0.0（插件诞生周）；此后每个版本块含 feat → 次版本 +1（修订归 0），
 *     仅 fix/perf → 修订 +1（判定用原始提交类型，不受内容过滤影响）；
 *   - 最新版本写回 manifest.json。
 *
 * 内容口径（给用户看，不是给程序员看）：
 *   - 只收 feat/fix/perf 非 merge 提交；scope→域映射 + 关键词兜底（域降级为条目上的标签）；
 *   - 主题句 = 「——」前的部分，其后的细节作弱化副行（过长截断）；剥 issue/ticket/ADR/呈报 尾注与 emoji；
 *   - 内部工程条目过滤（评审/走查/收口/测试/守卫/契约/基准/单源/重构…）；块内按主题句去重。
 * 重跑：`pnpm changelog`（仓库根执行，**只在主仓库跑**——worktree 里跑会生成残缺版本）。
 * 只写 docs/changelog.html 与 manifest.json（downloads/ 一律不碰）。
 */
import { execSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));

/* ==================== 域映射（对齐设置面板 DOMAINS id） ==================== */

const SCOPE2DOMAIN = {
  global: 'global', general: 'global', settings: 'global',
  'settings-panel': 'settings-panel', appearance: 'settings-panel', sp: 'settings-panel',
  notice: 'notice', ai: 'ai',
  diary: 'diary', 'diary-wall': 'diary',
  memo: 'memo', belongings: 'belongings',
  people: 'people', person: 'people', tools: 'people',
  clipbook: 'clipping', clipping: 'clipping', news: 'clipping', rss: 'clipping', up: 'clipping',
  favorites: 'favorites', fav: 'favorites',
  'reading-report': 'reading-report',
  cinema: 'cinema', bookshelf: 'bookshelf', book: 'bookshelf',
  gameshelf: 'gameshelf', steam: 'gameshelf',
  review: 'review', secondbrain: 'secondbrain',
  'auto-summary': 'auto-summary', summary: 'auto-summary', digest: 'auto-summary',
  home: 'home', pomodoro: 'pomodoro', attach: 'attach',
  encrypt: 'encrypt', safe: 'encrypt',
  'password-vault': 'password-vault', vault: 'password-vault',
  smartcat: 'smartcat', knowledge: 'knowledge', literature: 'knowledge',
  core: 'core', ui: 'ui', components: 'ui', styles: 'ui',
  dock: 'dock', external: 'dock',
  checkup: 'checkup',
};
const KEYWORDS = [
  [/\b(people|脸谱|画像|聊天仓|微信)/i, 'people'],
  [/(剪藏|clipbook|clipping|rss|未读流|聚合讯)/i, 'clipping'],
  [/(日记|diary)/i, 'diary'], [/(备忘录|memo)/i, 'memo'],
  [/(归物|belongings)/i, 'belongings'], [/(影院|cinema|影视)/i, 'cinema'],
  [/(书库|bookshelf|epub)/i, 'bookshelf'], [/(游戏库|gameshelf|steam)/i, 'gameshelf'],
  [/(复习|做题|间隔重复)/i, 'review'], [/(第二大脑|secondbrain|向量|rerank|嵌入)/i, 'secondbrain'],
  [/(番茄|pomodoro)/i, 'pomodoro'], [/(保险库|加密|encrypt|safe)/i, 'encrypt'],
  [/(密码本|password-vault)/i, 'password-vault'], [/(小橘|smartcat|陪伴猫)/i, 'smartcat'],
  [/(知识盒|knowledge|文献)/i, 'knowledge'], [/(收藏|favorites)/i, 'favorites'],
  [/(首页|home)/i, 'home'], [/(摘要|summary)/i, 'auto-summary'],
  [/(阅读报告|reading-report)/i, 'reading-report'], [/(附件|attach)/i, 'attach'],
  [/(体检|checkup)/i, 'checkup'], [/(通知|notice)/i, 'notice'],
  [/(设置|settings|面板)/i, 'settings-panel'], [/(AI|模型|deepseek)/i, 'ai'],
];
const DOMAIN_NAMES = {
  global: '通用', notice: '通知', ai: '人工智能', 'settings-panel': '设置面板',
  diary: '日记本', memo: '备忘录', belongings: '归物本', people: '脸谱',
  clipping: '剪藏本', favorites: '收藏本', 'reading-report': '阅读报告',
  cinema: '影院', bookshelf: '书库', gameshelf: '游戏库', review: '复习计划',
  secondbrain: '第二大脑', 'auto-summary': '自动摘要', knowledge: '知识盒',
  home: '首页', pomodoro: '番茄钟', smartcat: '小橘陪伴猫', attach: '附件搬移',
  encrypt: '保险库', 'password-vault': '密码本',
  core: '核心', ui: '界面', checkup: '数据体检', other: '其他',
};

/* ==================== 内容改写（用户视角） ==================== */

const EMOJI_RE = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE0F}]/gu;
// 尾注（issue/ticket/ADR/呈报/原型/自检…）——反复剥到剥不动
const TAIL_PAREN_RE = /\s*[（(]((?:issue|ticket|adr|呈报|rc|快速原型|原型|自检|selftest|#)\b[^）)]*)[）)]\s*$/i;
// 角色开头（内部工程动作）→ 整条丢弃
const ROLE_START_RE = /^(评审|走查|深审|收口|收编|守卫|测试|基准|契约|回归|对齐|对账|合并交叉|合并冲突|补\s*\d|补测|补登|样式聚合|清单|文档|构建|部署|合并|冲突切分|同皮|生命周期|同步门禁|lint|docs|test|chore|\d+\s)/i;
// 强内部标记（正文出现即丢）
const STRONG_INTERNAL_RE = /(单测|单源|mock|fake|行尾|指纹|白名单|重构|门禁|tsconfig|esbuild|eslint|vitest|CRLF|渲染纯层|upsert|内容哈希|回归测试|基线|sp-contract)/i;
const DETAIL_MAX = 78;
// 符号清理（用户要求：一句话，分隔只用逗号）——加号/箭头/斜杠/间隔点/竖线/顿号一律转逗号
const SYMBOL_COMMA_RE = /[+＋→←↔⇄\/／·•｜|、]/g;
function toSentence(s) {
  return s.replace(SYMBOL_COMMA_RE, '，').replace(/\s*，\s*/g, '，').replace(/，{2,}/g, '，').replace(/^，+|，+$/g, '').trim();
}

function cleanTail(t) {
  let prev;
  do { prev = t; t = t.replace(TAIL_PAREN_RE, ''); } while (t !== prev);
  return t.replace(EMOJI_RE, '').replace(/\s+/g, ' ').trim();
}

/** 提交主题 → { text 主题句, sub 弱化副行（可空） } 或 null（内部条目） */
function rewrite(subject) {
  let t = subject
    .replace(/^(issue|ticket)\s*\d+\s*[-—:：]?\s*/i, '')
    .replace(/^评审\s*\d+\s*/, '')
    .replace(/^\/+\d+\s*/, '') // 早期「/17 完成」式序号残留
    .replace(/\s+/g, ' ')
    .trim();
  // 中置括号引用（（ticket 150）/（issue 448 反馈）/（用户反馈，ticket 60 后续））——用户不关心出处
  t = t.replace(/[（(][^）)]*(?:issue|ticket)\s*\d+[^）)]*[）)]/gi, '');
  // 早期提交的「（N 测试全绿）/，N 新测试」式测试计数（用户不关心）
  t = t
    .replace(/[（(][^）)]*\d+\s*新?测试[^）)]*[）)]/g, '')
    .replace(/[，,]?\s*\d+\s*新?测试[^，。]*$/, '');
  t = cleanTail(t);
  const dash = t.indexOf('——');
  let text = t, sub = '';
  if (dash > 0) {
    text = t.slice(0, dash).trim();
    sub = cleanTail(t.slice(dash + 2));
  }
  text = toSentence(text);
  sub = toSentence(sub);
  if (text.length > 42) text = text.slice(0, 41) + '…';
  if (!ROLE_START_RE.test(text) && !STRONG_INTERNAL_RE.test(text) && text.length >= 4) {
    if (sub && (STRONG_INTERNAL_RE.test(sub) || sub.length < 6)) sub = '';
    if (sub && /(测试|断言|字面量|恒真|收口|清账)/.test(sub)) sub = ''; // 副行残留开发措辞 → 清空副行保留主题句
    if (sub.length > DETAIL_MAX) sub = sub.slice(0, DETAIL_MAX - 1) + '…';
    // 兜底：纯工程动作标题（收口/整改）或清洗后仍带测试计数/裸 issue·ticket 的是开发汇报条目，整条丢弃
    if (!/收口|整改/.test(text) && !/(\bticket\b|\bissue\b|\d+\s*新?测试|测试全绿|测试全过)/i.test(text + ' ' + sub)) {
      return { text, sub };
    }
  }
  return null;
}

/* ==================== 收集提交与版本切点 ==================== */

/** 版本基线：只从这一版起算（更早的 tag 与提交不进日志，历史不重写、不改写） */
const BASELINE_TAG = 'v1.35.0';

/** 今天（本地时区）。别用 toISOString：它是 UTC，东八区凌晨跑出来的日志会写成前一天
 *  ——2026-11-02 早发 v1.40.0 就撞过：tag 记 11-02、日志块写 11-01。 */
const generatedAt = (() => {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
})();

const git = (args) => execSync(`git ${args}`, {
  cwd: ROOT, maxBuffer: 64 * 1024 * 1024, encoding: 'utf8',
}).trim();

/** 仓库里的版本 tag（形如 v1.2.3，按版本号升序；其他形状的 tag 一律忽略） */
function listVersionTags() {
  const out = git('tag --list "v*" --sort=v:refname');
  if (!out) return [];
  return out.split('\n').map((t) => t.trim()).filter((t) => /^v\d+\.\d+\.\d+$/.test(t));
}

/** tag 的提交日（日志里显示的日期；不取 tagger 时间——同一版重打 tag 不该改日期） */
function tagDateOf(tag) {
  return git(`log -1 --format=%ad --date=short ${tag}`) || generatedAt;
}

/** 某个版本块覆盖的提交：上一个 tag → 本 tag（没有上一个 tag 时用整条历史） */
function collectCommits(range) {
  const raw = git(`log ${range} --no-merges --format=%ad%x09%s --date=short`);
  const out = [];
  if (!raw) return out;
  for (const line of raw.split('\n')) {
    if (!line) continue;
    const i = line.indexOf('\t');
    const date = line.slice(0, i);
    const subject = line.slice(i + 1);
    const m = subject.match(/^([a-z]+)(?:\(([^)]*)\))?!?:\s*(.*)$/);
    if (!m || !['feat', 'fix', 'perf'].includes(m[1])) continue;
    const text = m[3];
    if (text.length < 8) continue;
    const scope = (m[2] || '').toLowerCase();
    let domain = SCOPE2DOMAIN[scope];
    if (!domain) {
      domain = 'other';
      for (const [re, d] of KEYWORDS) {
        if (re.test(text) || (scope && re.test(scope))) { domain = d; break; }
      }
    }
    out.push({ date, type: m[1], text, domain });
  }
  return out;
}

/* ==================== 版本合成（按 tag，不按天） ==================== */

const CAPS = { added: 14, fixed: 12, improved: 8 };

const allTags = listVersionTags();
const firstUsed = allTags.indexOf(BASELINE_TAG);
// 基线之前的 tag 整体跳过；基线还不存在时（还没发这一版）版本列表为空
const usedTags = firstUsed >= 0 ? allTags.slice(firstUsed) : [];

const releases = [];
for (const tag of usedTags) {
  const idx = allTags.indexOf(tag);
  const prev = idx > 0 ? allTags[idx - 1] : '';
  const items = { added: [], fixed: [], improved: [] };
  for (const c of collectCommits(prev ? `${prev}..${tag}` : tag)) {
    const r = rewrite(c.text);
    if (!r) continue;
    const sec = c.type === 'feat' ? 'added' : c.type === 'fix' ? 'fixed' : 'improved';
    items[sec].push({ domain: c.domain, ...r });
  }
  const dedup = (arr, cap) => {
    const seen = new Set();
    const out = [];
    for (const it of arr) {
      if (seen.has(it.text)) continue;
      seen.add(it.text);
      out.push(it);
      if (out.length >= cap) break;
    }
    return out;
  };
  const trimmed = {
    added: dedup(items.added, CAPS.added),
    fixed: dedup(items.fixed, CAPS.fixed),
    improved: dedup(items.improved, CAPS.improved),
  };
  const count = trimmed.added.length + trimmed.fixed.length + trimmed.improved.length;
  if (!count) continue; // 全是内部条目的版本不展示（版本链照常，用户看到的就是空）
  releases.push({ version: tag.slice(1), date: tagDateOf(tag), current: false, ...trimmed });
}
if (releases.length) releases[releases.length - 1].current = true;

/* 未发布块（`--next=1.35.0`）：发版顺序是「先七步出产物、提交、再打 tag」，
 * 打 tag 之前这一个块还不存在——不加这个参数，发布前的日志会少最新一版。
 * 只取「最新 tag → HEAD」之间的提交，版本号由人给（tag 还没打，没法从 tag 推）。 */
const nextArg = (process.argv.find((a) => a.startsWith('--next=')) || '').slice('--next='.length);
if (nextArg && !/^\d+\.\d+\.\d+$/.test(nextArg)) {
  console.error('--next 要写成 --next=1.2.3');
  process.exit(1);
}
if (nextArg) {
  const latest = allTags.length ? allTags[allTags.length - 1] : '';
  const range = latest ? `${latest}..HEAD` : 'HEAD';
  const items = { added: [], fixed: [], improved: [] };
  for (const c of collectCommits(range)) {
    const r = rewrite(c.text);
    if (!r) continue;
    const sec = c.type === 'feat' ? 'added' : c.type === 'fix' ? 'fixed' : 'improved';
    items[sec].push({ domain: c.domain, ...r });
  }
  const dedup = (arr, cap) => {
    const seen = new Set();
    const out = [];
    for (const it of arr) {
      if (seen.has(it.text)) continue;
      seen.add(it.text);
      out.push(it);
      if (out.length >= cap) break;
    }
    return out;
  };
  const trimmed = {
    added: dedup(items.added, CAPS.added),
    fixed: dedup(items.fixed, CAPS.fixed),
    improved: dedup(items.improved, CAPS.improved),
  };
  if (trimmed.added.length + trimmed.fixed.length + trimmed.improved.length) {
    if (releases.length) releases[releases.length - 1].current = false;
    releases.push({ version: nextArg, date: generatedAt, current: true, ...trimmed });
  }
}

/* ==================== manifest.json 版本对齐 ==================== */

const manifestPath = join(ROOT, 'manifest.json');
const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));

const latestTag = allTags.length ? allTags[allTags.length - 1] : '';
const current = releases.length ? releases[releases.length - 1].version : manifest.version;
const targetVersion = nextArg || current;

/* ==================== note 定稿：发现 + 解析（--check 也要用，先于它定义） ====================
 * 「用户改完的 note 就是在线日志的真理源」这条口径的实现：
 *  - 定稿留档在 docs/note-v<版本>.md，**自动按版本号扫描**（不靠人记得传 --note；
 *    2026-10-31 翻车就是这么来的：七步流程的 changelog 步不传 --note，重跑把定稿冲掉）；
 *  - --check 额外对账「已产出的 docs/changelog.html 各版本块 == 定稿」，冲掉当场报红。
 * 显式 --note 仍可用（临时改稿不入 docs/ 时），同版本以显式为准。 */
const NOTE_DIR = join(ROOT, 'docs');

/** 扫 docs/note-v<版本>.md → [{ version, file }]（版本号取自文件名，按版本升序） */
function discoverNoteFiles() {
  if (!existsSync(NOTE_DIR)) return [];
  const out = [];
  for (const name of readdirSync(NOTE_DIR)) {
    const m = /^note-v(\d+\.\d+\.\d+)\.md$/.exec(name);
    if (m) out.push({ version: m[1], file: `docs/${name}` });
  }
  return out.sort((a, b) => (a.version < b.version ? -1 : a.version > b.version ? 1 : 0));
}

/** note 里的小节名 → 日志分区 */
const NOTE_SEC_MAP = {
  '✨ 新增': 'added', '新功能': 'added',
  '🐛 修复': 'fixed', '问题修复': 'fixed',
  '⚡ 优化': 'improved', '体验优化': 'improved',
};

/** 条目说明尾部的链接标记 → `[QQ 交流群 ↗](url)` / `[QQ 频道 ↗](url)` / `[#N ↗](url)`。
 *  与 bz-reader 的 note 同格式。剥出来存成独立字段，正文只留说明句——
 *  渲染层据此挂可点角标，不再把 markdown 链接当纯文字显示。
 *  角标文字取 note 里的 label（写真实来源：QQ 交流群 / B 站评论区…），但只认白名单，
 *  其余一律回落「QQ 频道」——链接文字不放任意文本进去。 */
const NOTE_LINK_RE = /\s*\[([^\]]+)\]\(([^)]+)\)\s*$/;
/** 角标可用的来源文字（2026-11-23 用户要求：地址仍指频道帖，标题写真实来源） */
const QQ_LABELS = [
  'QQ 频道', 'QQ 交流群', 'QQ 好友', 'B 站私信', 'B 站评论区',
  '交流群反馈', 'QQ 频道反馈', 'QQ 好友反馈', 'B 站私信反馈', 'B 站评论区反馈',
];
const DEFAULT_QQ_LABEL = 'QQ 频道';
function stripNoteLinks(raw) {
  let text = String(raw || '').trim();
  let issue = 0;
  let qq = '';
  let qqLabel = '';
  // 一条可能挂多个角标，从尾部反复剥
  for (;;) {
    const m = text.match(NOTE_LINK_RE);
    if (!m) break;
    const label = m[1].trim().replace(/\s*↗\s*$/, '');
    const url = m[2].trim();
    const iss = /^#(\d+)$/.exec(label) || /\/issues\/(\d+)\b/.exec(url);
    if (iss) issue = Number(iss[1]);
    else if (/pd\.qq\.com/.test(url) || /QQ|B 站/i.test(label)) {
      qq = url;
      if (QQ_LABELS.includes(label)) qqLabel = label;
    }
    text = text.slice(0, m.index).trim();
  }
  return { text, issue, qq, qqLabel };
}

/**
 * 解析一份 note 的「更新日志」节 → { added, fixed, improved }。
 * 解析不了就抛（带行内容），绝不静默丢条目——定稿丢一条 = 用户端少一条。
 */
function parseNoteItems(noteFile) {
  const notePath = join(ROOT, noteFile);
  const md = readFileSync(notePath, 'utf8');
  const logStart = md.indexOf('# 更新日志');
  const logEnd = md.indexOf('\n# ', logStart + 1);
  if (logStart < 0 || logEnd < 0) {
    throw new Error(`note ${noteFile} 里找不到「# 更新日志」一级标题节（到下一个一级标题之前）`);
  }
  const items = { added: [], fixed: [], improved: [] };
  let cur = null;
  for (const lineRaw of md.slice(logStart, logEnd).split('\n')) {
    const line = lineRaw.trim();
    if (line.startsWith('## ')) {
      cur = NOTE_SEC_MAP[line.slice(3).trim()] || null;
      continue;
    }
    if (!cur || !line.startsWith('- ')) continue;
    const m = line.slice(2).match(/^\*\*(.+?)\*\*\s*：\s*(.+)$/);
    if (!m) {
      throw new Error(`note ${noteFile} 里有一条解析不了的条目（格式必须是 \`- **标签** ：说明\`）：\n  ${line}`);
    }
    // 尾部可带 [QQ 交流群 ↗](url) / [#N ↗](url)，剥成独立字段；正文只留说明句
    const { text, issue, qq, qqLabel } = stripNoteLinks(m[2].trim());
    items[cur].push({
      domain: m[1].trim(),
      text,
      sub: '',
      ...(issue ? { issue } : {}),
      ...(qq ? { qq } : {}),
      ...(qq && qqLabel ? { qqLabel } : {}),
    });
  }
  if (!items.added.length && !items.fixed.length && !items.improved.length) {
    throw new Error(`note ${noteFile} 更新日志节里没解析出条目（格式：\`- **标签** ：说明\`）`);
  }
  return items;
}

/** 定稿来源 = 自动发现的留档 + 显式传入的；同版本显式覆盖留档 */
function resolveNoteSources() {
  const map = new Map();
  for (const d of discoverNoteFiles()) map.set(d.version, d.file);
  const noteArg = (process.argv.find((a) => a.startsWith('--note=')) || '').slice('--note='.length);
  const noteVersionArg = (process.argv.find((a) => a.startsWith('--note-version=')) || '').slice('--note-version='.length);
  const files = noteArg ? noteArg.split(',').map((s) => s.trim()).filter(Boolean) : [];
  const versions = noteVersionArg ? noteVersionArg.split(',').map((s) => s.trim()).filter(Boolean) : [];
  files.forEach((f, i) => {
    const v = versions[i];
    if (v) map.set(v, f); // 显式定稿覆盖同版本的留档
  });
  return [...map.entries()].map(([version, file]) => ({ version, file }));
}

/* ==================== 内置更新日志：从定稿自动生成（2026-11-05 固化） ====================
 * 升级提示小窗读的是 src/core/changelog-data.ts 里的 CHANGELOG_RELEASES，不是 note 文件。
 * 原来这份数据靠人手抄 note——抄漏、抄成上一稿都是静默的：`--check` 第六项只验「有本版」，
 * 条目文本对不上照样绿。2026-11-05 v1.39.4 当场撞了两次（note 从 3 新增改成 4 优化、
 * 又改成 3 优化，小窗还停在前一稿，用户看到的原话是「更新日记和我写的不一样」）。
 *
 * 现在：**这一整段数组由本脚本从 releases 生成并写盘**，note 定稿是唯一事实源；
 * 手改 changelog-data.ts 的数组体没有意义（下次跑就被覆盖），`--check` 也会报红。
 * 数组以外的部分（文件头注释、releaseEntryCount、pickReleaseFor）原样保留。
 * ==================================================================== */
const BUILTIN_PATH = join(ROOT, 'src/core/changelog-data.ts');
const BUILTIN_HEAD = 'export const CHANGELOG_RELEASES: readonly ChangelogRelease[] = [';

/** TS 单引号字符串字面量（转义反斜杠与单引号；与文件里现有风格一致） */
function q(s) {
  return `'${String(s == null ? '' : s).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
}

/** releases → CHANGELOG_RELEASES 数组体（含首尾行，不含文件其余部分）。
 *  releases 按版本升序收集，内置数组的约定是**新在前**（小窗从头往下读、`--check`
 *  第六项与测试都按「首条 == manifest 版本」验），这里倒序输出。 */
function renderBuiltinReleases(list) {
  const lines = [BUILTIN_HEAD];
  for (const r of [...list].reverse()) {
    lines.push('  {');
    lines.push(`    version: ${q(r.version)},`);
    if (r.date) lines.push(`    date: ${q(r.date)},`);
    lines.push(`    // 条目与 docs/note-v${r.version}.md 同稿（scripts/_gen-changelog.mjs 自动生成，勿手改）`);
    for (const sec of ['added', 'fixed', 'improved']) {
      const rows = r[sec] || [];
      if (!rows.length) continue;
      lines.push(`    ${sec}: [`);
      for (const it of rows) {
        const parts = [`domain: ${q(it.domain)}`, `text: ${q(it.text)}`];
        if (it.sub) parts.push(`sub: ${q(it.sub)}`);
        if (it.issue) parts.push(`issue: ${it.issue}`);
        if (it.qq) parts.push(`qq: ${q(it.qq)}`);
        if (it.qqLabel) parts.push(`qqLabel: ${q(it.qqLabel)}`);
        lines.push(`      { ${parts.join(', ')} },`);
      }
      lines.push('    ],');
    }
    lines.push('  },');
  }
  lines.push('];');
  return lines.join('\n');
}

/** 数组体在文件里的 [start, end) 区间（end 含 `\n];`），找不到返回 null */
function builtinRange(src) {
  const start = src.indexOf(BUILTIN_HEAD);
  if (start < 0) return null;
  const end = src.indexOf('\n];', start);
  if (end < 0) return null;
  return { start, end: end + 3 };
}

/** 把 releases 写回 changelog-data.ts；返回是否真的改动了文件 */
function syncBuiltinReleases(list) {
  if (!existsSync(BUILTIN_PATH)) return false;
  const src = readFileSync(BUILTIN_PATH, 'utf8');
  const range = builtinRange(src);
  if (!range) return false;
  const next = src.slice(0, range.start) + renderBuiltinReleases(list) + src.slice(range.end);
  if (next === src) return false;
  writeFileSync(BUILTIN_PATH, next, 'utf8');
  return true;
}

/** 把 note 定稿应用到 releases 的副本上（不改进程里的 releases，--check 用） */
function releasesWithNotes(list, notes) {
  return list.map((r) => {
    const ns = notes.find((s) => s.version === r.version);
    if (!ns) return r;
    const items = parseNoteItems(ns.file);
    return { ...r, added: items.added, fixed: items.fixed, improved: items.improved };
  });
}

/* --check：发布前的七项对账。版本号的事实源是 tag，manifest 与日志都必须跟它一致；
 * 第四项守「清单与文件同一版」：清单 docs 条目的 sha256 必须与 downloads/ 现产文件一致
 * ——漏跑 manifest 步的翻车（2026-10-31）就是这一项没对账，--check 却报绿。
 * 第五项守「定稿即真理源」：已产出的日志文件里，各版本块的条目必须与 note 定稿逐条一致
 * ——七步流程重跑冲掉定稿的那次翻车（Release 页 2+8+2、线上日志 5+0+11）就靠它拦。
 * 第六项守「内置数据含本版」：升级提示小窗只读内置的 changelog-data.ts 且全等匹配，
 * 缺了本版就静默不弹——v1.39.3 就是这么出去的（七步不跑 vitest，那条守卫没人执行）。
 * 第七项守「内置数据 == 定稿」：第六项只验「有本版」，条目文本对不上照样绿——
 * v1.39.4 当天 note 改了三稿、小窗还停在前一稿（用户原话「更新日记和我写的不一样」）。 */
if (process.argv.includes('--check')) {
  const problems = [];
  if (!latestTag) {
    problems.push('仓库里没有任何 v<版本> tag（版本号事实源缺失）');
  } else {
    const latestVer = latestTag.slice(1);
    if (manifest.version !== latestVer) {
      problems.push(`manifest.json 的 version 是 ${manifest.version}，最新 tag 是 ${latestTag}`);
    }
    if (!releases.length) {
      problems.push(`基线 ${BASELINE_TAG} 之后没有可展示的版本块（先打 tag 再生成日志）`);
    } else if (releases[releases.length - 1].version !== latestVer) {
      problems.push(`日志顶部版本是 ${releases[releases.length - 1].version}，最新 tag 是 ${latestTag}`);
    }
  }
  const distManifestPath = join(ROOT, 'downloads', 'manifest.json');
  if (existsSync(distManifestPath)) {
    const distManifest = JSON.parse(readFileSync(distManifestPath, 'utf8'));
    /* 与 build-manifest 同口径：tar.gz 目录包按字节算，文本产物归一换行后算 */
    const shaOf = (abs) => {
      const buf = readFileSync(abs);
      if (abs.endsWith('.tar.gz')) return createHash('sha256').update(buf).digest('hex');
      return createHash('sha256').update(Buffer.from(buf.toString('utf8').replace(/\r\n/g, '\n'), 'utf8')).digest('hex');
    };
    for (const d of distManifest.docs || []) {
      const abs = join(ROOT, 'downloads', d.file);
      if (!existsSync(abs)) {
        problems.push(`清单声明了 downloads/${d.file}，文件不在（先跑产物步骤）`);
        continue;
      }
      const got = shaOf(abs);
      if (got !== d.sha256) {
        problems.push(`downloads/${d.file} 与清单不是同一版（清单 ${d.sha256.slice(0, 8)}…，实际 ${got.slice(0, 8)}…）——重灌产物后漏跑 manifest 步`);
      }
    }
  }
  /* 第五项：定稿即真理源——已产出的日志文件里，各版本块必须与 note 定稿逐条一致。
   * 读的是**文件**（不是内存里的 releases）：内存块在生成阶段还没应用定稿，
   * 这里要验的是「用户真正下载到的那份」有没有被重跑冲掉。 */
  const noteSources = resolveNoteSources();
  if (noteSources.length) {
    const logHtmlPath = join(ROOT, 'docs', 'changelog.html');
    if (!existsSync(logHtmlPath)) {
      problems.push('docs/changelog.html 不存在（先跑 changelog 步出产物）');
    } else {
      const html = readFileSync(logHtmlPath, 'utf8');
      const m = html.match(/const DATA = (\{.*?\});/s);
      let data = null;
      try {
        data = m ? JSON.parse(m[1]) : null;
      } catch (e) {
        problems.push('docs/changelog.html 里的 DATA 解析失败（产物坏了，重出）');
      }
      if (!data && m) problems.push('docs/changelog.html 里的 DATA 解析失败（产物坏了，重出）');
      if (data) {
        const byVer = new Map((data.releases || []).map((r) => [r.version, r]));
        const secLabel = { added: '新功能', fixed: '问题修复', improved: '体验优化' };
        for (const { version, file } of noteSources) {
          const got = byVer.get(version);
          if (!got) {
            problems.push(`定稿 v${version} 在已产出的日志里没有对应版本块（重跑 changelog 步）`);
            continue;
          }
          let want;
          try {
            want = parseNoteItems(file);
          } catch (e) {
            problems.push(String(e.message || e));
            continue;
          }
          for (const sec of ['added', 'fixed', 'improved']) {
            // 链接字段一并纳入签名：链接被悄悄改掉也要当场红
            const sig = (i) => `${i.domain}|${i.text}|${i.issue || 0}|${i.qq || ''}|${i.qqLabel || ''}`;
            const wantTexts = want[sec].map(sig);
            const gotTexts = (got[sec] || []).map(sig);
            if (wantTexts.join('\n') !== gotTexts.join('\n')) {
              problems.push(
                `日志 v${version} 的「${secLabel[sec]}」与定稿 ${file} 不一致` +
                `（定稿 ${wantTexts.length} 条，日志 ${gotTexts.length} 条）——` +
                `重跑日志时没带定稿，跑 node scripts/_gen-changelog.mjs（会自动应用 docs/note-v*.md）`,
              );
            }
          }
        }
      }
    }
  }
  /* 第六项：内置更新日志必须有本版那一条，且排在最前（2026-11-03 加，v1.39.3 的教训）。
   * 升级提示小窗**不再下载远端日志**，只认 src/core/changelog-data.ts 里内置的数据，
   * 而且是全等匹配——数组里没有本版就返回 null，什么都不弹，日志页、构建、七步流程
   * 全都照样绿。v1.39.3 就是这么发出去的：manifest 升到 1.39.3、内置数据停在 1.39.2，
   * 唯一的守卫 tests/core/changelog-data.test.ts 没被执行（七步不跑 vitest）。
   * 这里只读源码文本，不引 TS、不跑测试，几毫秒的事，但能把这个静默故障卡在发版前。 */
  const cdPath = join(ROOT, 'src/core/changelog-data.ts');
  if (!existsSync(cdPath)) {
    problems.push('src/core/changelog-data.ts 不存在（内置更新日志是升级提示的数据源，不能丢）');
  } else {
    const builtinVersions = [...readFileSync(cdPath, 'utf8').matchAll(/^ {4}version: '([^']+)'/gm)].map((m) => m[1]);
    if (!builtinVersions.length) {
      problems.push('src/core/changelog-data.ts 里读不到任何版本条目（格式变了？按 `    version: \'x.y.z\',` 逐行读）');
    } else {
      if (!builtinVersions.includes(manifest.version)) {
        problems.push(
          `内置更新日志里没有本版 ${manifest.version} 这一条——升级提示会静默不弹` +
          `（往 CHANGELOG_RELEASES 数组最前面补一条，条目抄 docs/note-v${manifest.version}.md）`,
        );
      } else if (builtinVersions[0] !== manifest.version) {
        problems.push(`内置更新日志第一条是 ${builtinVersions[0]}，本版是 ${manifest.version}（约定新在前）`);
      }
      const dup = [...new Set(builtinVersions.filter((v, i) => builtinVersions.indexOf(v) !== i))];
      if (dup.length) problems.push(`内置更新日志版本重复：${dup.join('、')}（全等匹配会取到哪一条不确定）`);
    }
  }
  /* 第七项：内置日志 == 定稿逐条对账（2026-11-05 固化）。
   * 第六项只验「有本版」，条目文本对不上照样绿——v1.39.4 当天 note 改了三稿，
   * 小窗还停在前一稿，用户原话「更新日记和我写的不一样」。这里把「期望的数组体」
   * 整段渲染出来逐字比对，措辞、条数、分组顺序任何一处不同都当场红。 */
  if (existsSync(BUILTIN_PATH)) {
    const src = readFileSync(BUILTIN_PATH, 'utf8');
    const range = builtinRange(src);
    if (!range) {
      problems.push('src/core/changelog-data.ts 里找不到 CHANGELOG_RELEASES 数组（格式变了？）');
    } else {
      let expect = null;
      try {
        expect = renderBuiltinReleases(releasesWithNotes(releases, noteSources));
      } catch (e) {
        problems.push(String(e.message || e));
      }
      if (expect !== null && src.slice(range.start, range.end) !== expect) {
        problems.push(
          'src/core/changelog-data.ts 的内置日志与 note 定稿不一致（升级小窗会弹旧文案）——' +
          '跑 node scripts/_gen-changelog.mjs，它会把定稿自动写回内置数据',
        );
      }
    }
  }
  if (problems.length) {
    console.error('更新日志与版本不一致：');
    for (const p of problems) console.error('  - ' + p);
    process.exit(1);
  }
  console.log(`更新日志与 tag 一致 ✓（最新 ${latestTag}，共 ${releases.length} 个版本块；内置数据含本版 ${manifest.version} 且与定稿逐条同稿；docs sha256 对账 ${JSON.parse(readFileSync(distManifestPath, 'utf8')).docs.length} 条${noteSources.length ? `；定稿对账 ${noteSources.length} 版` : ''}）`);
  process.exit(0);
}

let manifestSynced = false;
if (targetVersion && manifest.version !== targetVersion) {
  manifest.version = targetVersion;
  writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
  /* package.json 版本跟着同步——manifest-meta 守卫比对两者，漂移就是红的
     （v1.36.0 发布时只回写了 manifest.json，package.json 停在 1.35.0 翻过车） */
  const pkgPath = join(ROOT, 'package.json');
  if (existsSync(pkgPath)) {
    const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
    if (pkg.version !== targetVersion) {
      pkg.version = targetVersion;
      writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n', 'utf8');
      console.log(`package.json 版本同步为 ${targetVersion}`);
    }
  }
  manifestSynced = true;
}

/* ==================== note 覆盖（定稿即真理源） ====================
 * Release note 的「更新日志」节经用户改定后，才是给用户看的最终口径——发版前把它
 * 喂回生成器，覆盖对应版本块、重出 docs/changelog.html（更新提示内置数据与 Release
 * 页同源同稿）。解析只认 `- **标签** ：说明` 条目行；`## 新功能`（或 ✨ 新增）→added、
 * `## 问题修复`（或 🐛 修复）→fixed、`## 体验优化`（或 ⚡ 优化）→improved；标签原样作 domain
 * （DOMAIN_NAMES 没有的键渲染端直出原文）。条目数不受 CAPS 裁剪——这是用户拍板的定稿。
 *
 * 定稿来源 = docs/note-v<版本>.md 留档（**自动扫描**）+ 显式 --note（同版本以显式为准）。
 * 自动扫描是必须的：原来靠人记得传 --note，七步流程的 changelog 步不传 → 重跑就把定稿
 * 冲成提交历史口径（2026-10-31 翻车：Release 页 2+8+2、线上日志 5+0+11）。 */
const noteSources = resolveNoteSources();
if (noteSources.length) {
  console.log(`定稿来源：${noteSources.map((s) => `v${s.version}=${s.file}`).join('  ')}`);
}
for (const { version: wantVersion, file: noteFile } of noteSources) {
  let items;
  try {
    items = parseNoteItems(noteFile);
  } catch (e) {
    console.error(String(e.message || e));
    process.exit(1);
  }
  const rel = releases.find((r) => r.version === wantVersion);
  if (!rel) {
    console.error(`note 要覆盖的版本 v${wantVersion} 不在日志里（检查基线与 tag）`);
    process.exit(1);
  }
  rel.added = items.added;
  rel.fixed = items.fixed;
  rel.improved = items.improved;
  console.log(`note 覆盖 v${rel.version}：新增 ${items.added.length} / 修复 ${items.fixed.length} / 优化 ${items.improved.length}`);
}

/* 内置日志与定稿同源（2026-11-05 固化）：升级小窗读的是 changelog-data.ts，不是 note；
 * 这里把已应用定稿的 releases 直接写回，手抄这一环从此不存在。 */
const builtinRewritten = syncBuiltinReleases(releases);
console.log(
  builtinRewritten
    ? '内置更新日志已按定稿重写：src/core/changelog-data.ts'
    : '内置更新日志已是定稿：src/core/changelog-data.ts（无需改写）',
);

/* ==================== 产出单文件 HTML（2026-11-02 起只作存档） ====================
 * 日志的**唯一消费者**是插件内置数据（core/changelog-data）：更新提示小窗与设置页
 * 「更新日志」读同一份，不联网、不下载。这里产出的 single-file html 只留在仓库
 * docs/ 里，给「在浏览器里翻历史」用——不进 downloads/、不进 manifest、不上分发仓库。
 * ==================================================================== */

/** HTML 文本转义（title/属性位；正文数据走 JSON.stringify 无需转义） */
const htmlEsc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

let shown = 0;
for (const r of releases) for (const sec of ['added', 'fixed', 'improved']) shown += r[sec].length;

const payload = JSON.stringify({
  current,
  generatedAt,
  domainNames: DOMAIN_NAMES,
  releases: releases.map((r) => ({
    version: r.version, date: r.date, current: r.current,
    added: r.added, fixed: r.fixed, improved: r.improved,
  })),
}).replace(/<\//g, '<\\/'); // 防数据里出现 </script> 提前闭合

const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>更新日志</title>
<style>
:root{--sp-bg:#f6f2e9;--sp-panel:#fffcf6;--sp-line:#e5dfcf;--sp-line-soft:#f2eee1;--sp-ink:#2c2924;
--sp-ink-2:#7a7466;--sp-ink-3:#aca595;--sp-accent:#c95a28;--sp-accent-soft:#f7e8dd;--sp-on-accent:#fff;
--sp-radius:12px;--sp-code:#f7f3ea;}
.theme-dark{--sp-bg:#1b1b1f;--sp-panel:#242429;--sp-line:#35353c;--sp-line-soft:#2c2c32;--sp-ink:#e8e8ec;
--sp-ink-2:#a2a2ac;--sp-ink-3:#6a6a74;--sp-accent:#eda75c;--sp-accent-soft:rgba(237,167,92,.14);
--sp-on-accent:#1b1b1f;--sp-code:#1f1f24;}
*{box-sizing:border-box;margin:0;padding:0}
html,body{height:100%}
body{background:var(--sp-bg);color:var(--sp-ink);font:14px/1.6 system-ui,'Segoe UI','Microsoft YaHei',sans-serif}
*{scrollbar-width:none}*::-webkit-scrollbar{display:none}
.cg{display:flex;flex-direction:column;height:100%}
.cg-bar{flex:none;display:flex;align-items:center;gap:12px;height:48px;padding:0 18px;background:var(--sp-panel);
border-bottom:1px solid var(--sp-line)}
.cg-title{display:flex;align-items:center;gap:8px;font-weight:600;font-size:14px}
.cg-title svg{width:17px;height:17px;color:var(--sp-accent)}
/* ☰ 版本抽屉开关：仅移动端出现（桌面版本栏常驻，不需要开关） */
.cg-menu{display:none;flex:none;align-items:center;justify-content:center;
width:40px;height:40px;margin-right:2px;border:0;background:none;color:var(--sp-ink-2);
cursor:pointer}
.cg-menu:active{color:var(--sp-ink)}
.cg-spacer{flex:1}
.cg-body{flex:1;display:flex;min-height:0}
.cg-side{width:196px;flex:none;overflow-y:auto;padding:10px 8px 24px;background:var(--sp-panel);
border-right:1px solid var(--sp-line);display:flex;flex-direction:column;gap:2px}
.cg-nav{width:100%;display:flex;align-items:center;gap:7px;padding:6px 10px;border:0;border-radius:9px;
background:none;font:inherit;font-size:12.5px;color:var(--sp-ink);cursor:pointer;text-align:left}
.cg-nav:hover{background:var(--sp-accent-soft)}
.cg-nav.on{background:var(--sp-accent);color:var(--sp-on-accent)}
.cg-nav .v{font-weight:600;font-variant-numeric:tabular-nums;flex:none}
.cg-nav .cur{font-size:10px;line-height:1;padding:3px 5px;border-radius:999px;background:var(--sp-accent-soft);
color:var(--sp-accent);flex:none}
.cg-nav.on .cur{background:rgba(255,255,255,.25);color:inherit}
.theme-dark .cg-nav.on .cur{background:rgba(27,27,31,.25)}
.cg-nav .d{margin-left:auto;font-size:11px;color:var(--sp-ink-3);font-variant-numeric:tabular-nums}
.cg-nav.on .d{color:inherit;opacity:.8}
.cg-main{flex:1;min-width:0;display:flex;flex-direction:column;background:var(--sp-bg)}
.cg-page{flex:1;overflow-y:auto;padding:24px 30px 60px}
.cg-rel-head{display:flex;align-items:baseline;gap:10px;flex-wrap:wrap;margin-bottom:4px}
.cg-rel-ver{font-size:21px;font-weight:700;font-variant-numeric:tabular-nums}
.cg-rel-cur{font-size:11px;padding:3px 8px;border-radius:999px;background:var(--sp-accent-soft);color:var(--sp-accent)}
.cg-rel-date{font-size:11.5px;color:var(--sp-ink-3);font-variant-numeric:tabular-nums}
.cg-blk{margin-top:20px}
.cg-blk-t{font-size:12px;font-weight:600;letter-spacing:.04em;padding-bottom:7px;border-bottom:1px solid var(--sp-line);
margin-bottom:2px}
.cg-blk-t--pri{color:var(--sp-accent)}
.cg-blk-t--sec{color:var(--sp-ink-2)}
/* 条目：域名标签固定宽 + 右对齐，后面描述文字从同一条竖线起（用户要求对齐） */
.cg-it{display:flex;gap:10px;padding:9px 0;border-bottom:1px solid var(--sp-line-soft)}
.cg-it:last-child{border-bottom:0}
.cg-dom{flex:none;width:76px;text-align:right;font-size:11.5px;line-height:1.55;
color:var(--sp-ink-2);white-space:nowrap}
.cg-it--pri .cg-dom{color:var(--sp-accent)}
.cg-txt{flex:1;min-width:0;font-size:12.5px;line-height:1.55;color:var(--sp-ink)}
.cg-it--sec .cg-txt{font-size:12px;color:var(--sp-ink-2)}
.cg-sub{font-size:11.5px;color:var(--sp-ink-3);margin-top:2px;line-height:1.5}
.cg-link{margin-left:6px;font-size:10.5px;font-weight:700;color:var(--sp-accent);text-decoration:none;white-space:nowrap}
.cg-link:hover{text-decoration:underline}
.cg-empty{padding:20px 0;color:var(--sp-ink-3);font-size:12.5px}
@media (max-width:768px){
/* 标准移动端文档布局（用户 2026-09-26 拍板）：顶栏 = ☰ + 标题 + ✕ 三格同行；
   版本栏收成左侧抽屉，点 ☰ 滑出、点遮罩/版本收回；正文独占整宽。
   ✕ 由外壳给，定在顶栏中心线上（top:24px），故顶栏只需右侧留出它的宽度。 */
.cg-bar{padding:0 48px 0 8px}
.cg-menu{display:flex}
.cg-body{position:relative}
.cg-side{position:absolute;inset:0 auto 0 0;z-index:4;width:min(76vw,280px);
flex:none;flex-direction:column;overflow-y:auto;gap:2px;padding:12px 8px 24px;
border-right:1px solid var(--sp-line);box-shadow:8px 0 24px rgba(0,0,0,.16);
transform:translateX(-102%);transition:transform .2s ease}
body.toc-open .cg-side{transform:none}
.cg-scrim{position:absolute;inset:0;z-index:3;background:rgba(0,0,0,.28);
opacity:0;pointer-events:none;transition:opacity .2s ease}
body.toc-open .cg-scrim{opacity:1;pointer-events:auto}
.cg-nav{width:100%;padding:9px 10px;font-size:13px}
.cg-page{padding:16px 14px 40px}
/* 窄屏收窄域名列，避免挤掉描述文字 */
.cg-dom{width:62px;font-size:11px}
}
</style>
</head>
<body>
<div class="cg">
  <div class="cg-bar">
    <button class="cg-menu" id="menu" type="button" aria-label="版本列表">
      <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2"
        stroke-linecap="round"><path d="M3 6h18"/><path d="M3 12h18"/><path d="M3 18h18"/></svg></button>
    <div class="cg-title"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"
      stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>
      <path d="M12 7v5l3 2"/></svg>
      更新日志</div>
    <span class="cg-spacer"></span>
  </div>
  <div class="cg-body">
    <div class="cg-scrim" id="scrim"></div>
    <aside class="cg-side" id="side"></aside>
    <main class="cg-main"><div class="cg-page" id="page"></div></main>
  </div>
</div>
<script>
const DATA = ${payload};
const DOMAIN_NAMES = DATA.domainNames;
const SECTIONS = [
  { key: 'added', label: '新功能', tier: 'pri' },
  { key: 'improved', label: '体验优化', tier: 'sec' },
  { key: 'fixed', label: '问题修复', tier: 'sec' }
];
const RAIL = DATA.releases.slice().reverse();
const BY_VER = {};
for (const r of DATA.releases) BY_VER[r.version] = r;
let cur = DATA.current;
function esc(s){ return String(s == null ? '' : s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
function renderRail(){
  let h = '';
  for (const r of RAIL){
    h += '<button class="cg-nav' + (r.version === cur ? ' on' : '') + '" data-v="' + esc(r.version) + '">' +
      '<span class="v">v' + esc(r.version) + '</span>' +
      (r.current ? '<span class="cur">当前</span>' : '') +
      '<span class="d">' + esc(r.date.slice(5)) + '</span></button>';
  }
  const side = document.getElementById('side');
  side.innerHTML = h;
  side.querySelectorAll('[data-v]').forEach(b => b.onclick = () => {
    cur = b.dataset.v;
    setDrawer(false); // 选完版本就收回抽屉，让正文立刻可见
    render();
  });
}
/* 版本抽屉（移动端）：点 ☰ 开、点遮罩关；桌面上这些类名与 .cg-menu 都不生效 */
function setDrawer(open){ document.body.classList.toggle('toc-open', !!open); }
function renderPage(){
  const r = BY_VER[cur];
  const page = document.getElementById('page');
  if (!r){ page.innerHTML = '<div class="cg-empty">没有这一版</div>'; return; }
  let h = '<div class="cg-rel-head"><span class="cg-rel-ver">v' + esc(r.version) + '</span>' +
    (r.current ? '<span class="cg-rel-cur">当前版本</span>' : '') +
    '<span class="cg-rel-date">' + esc(r.date) + '</span></div>';
  for (const s of SECTIONS){
    const items = r[s.key];
    if (!items.length) continue;
    h += '<div class="cg-blk"><div class="cg-blk-t cg-blk-t--' + s.tier + '">' + s.label + '</div>';
    for (const it of items){
      const dom = DOMAIN_NAMES[it.domain] || it.domain;
      // 条目尾部角标：issue 跳仓库 issue，qq 走白名单校验（与弹窗同口径）
      let tail = '';
      if (Number.isInteger(it.issue) && it.issue > 0) {
        tail += '<a class="cg-link" href="https://github.com/yeshimei/bz/issues/' + it.issue +
          '" target="_blank" rel="noopener">#' + it.issue + ' ↗</a>';
      }
      if (typeof it.qq === 'string' && it.qq) {
        try {
          const u = new URL(it.qq);
          if ((u.protocol === 'https:' || u.protocol === 'http:') &&
              ['pd.qq.com', 'qm.qq.com'].includes(u.hostname.toLowerCase())) {
            tail += '<a class="cg-link" href="' + esc(u.toString()) +
              '" target="_blank" rel="noopener">' + esc(it.qqLabel || 'QQ 频道') + ' ↗</a>';
          }
        } catch(_){}
      }
      h += '<div class="cg-it cg-it--' + s.tier + '"><span class="cg-dom">' + esc(dom) + '</span>' +
        '<div class="cg-txt">' + esc(it.text) + tail +
        (it.sub ? '<div class="cg-sub">' + esc(it.sub) + '</div>' : '') + '</div></div>';
    }
    h += '</div>';
  }
  page.innerHTML = h;
  page.scrollTop = 0;
}
function render(){ renderRail(); renderPage(); }
document.addEventListener('DOMContentLoaded', () => {
  try { if (localStorage.getItem('bz-changelog-theme') === 'dark') document.documentElement.classList.add('theme-dark'); } catch(_){}
  document.getElementById('menu').onclick = () => setDrawer(!document.body.classList.contains('toc-open'));
  document.getElementById('scrim').onclick = () => setDrawer(false);
  render();
});
</script>
</body>
</html>
`;

writeFileSync(join(ROOT, 'docs', 'changelog.html'), html, 'utf8');
console.log(`版本数=${releases.length} 条目=${shown} 当前=${current}${manifestSynced ? '（manifest 已回写）' : ''}`);
console.log(`产出 docs/changelog.html（${(Buffer.byteLength(html) / 1024).toFixed(1)}KB）`);
console.log(releases.slice(-6).map((r) => `v${r.version}(${r.date}): +${r.added.length} !${r.fixed.length} ^${r.improved.length}`).join('  '));

/* ---- 清单重算 ----
 * 本生成器改的是 docs/changelog.html 与 manifest.json 的 version；downloads/ 已不再
 * 产出日志，清单里也没有它这一条。仍然无条件重跑一次 build-manifest：版本号变更会
 * 影响清单里的 since/until 区间判定，把清单留在上一版同样会翻车。 */
{
  const manifestRun = spawnSync(process.execPath, [join(ROOT, 'scripts', 'build-manifest.mjs')], { stdio: 'inherit' });
  if (manifestRun.status !== 0) {
    console.error('清单重算（build-manifest）失败，见上方输出');
    process.exit(1);
  }
}

/* ============================================================
 * bz · 更新日志数据（core/changelog-data.ts，内置）
 *
 * 2026-11-02 用户拍板：**更新提示不再下载远端日志**，直接内置进 main.js——
 * 省掉一次网络往返、省掉「远端日志没跟上就弹上一版内容」这一整类问题，
 * 也让提示在离线时照常能弹。
 *
 * 2026-11-02 二次拍板：小窗里**把能拿到的历史版本全列出来**（保留最近 50 版），
 * 用户自己滚、自己点，不再按「上次看到哪版」掐区间，也就不必猜用户的升级路径。
 *
 * 数据来源，以及一次必须记住的翻车（2026-11-02 用户当场纠正）：
 *  - 1.35.0 起取自 downloads/bz-changelog.html（按 git tag 切块，与 Releases 一一对应）；
 *  - 曾按旧手册回填过 1.0.0 → 1.25.0 那 26 条——日期是「每周一一条、09-08 起每天一条」
 *    的**部署周记**，版本号是我照顺序硬套上去的，等于编了 26 个从未发布的版本。
 *    已整段删除。**宁可少，不许假**：内置日志是小窗唯一的真相源，混进假版本就是骗人。
 *  - 1.26.0 → 1.34.1 本来就没有日志块（当年版本号手写，不生成），不必补。
 *
 * 发版时的手工约定：每版发布前在这里**插到最前面**一条，version 必须与 manifest.json
 * 完全一致（`pickReleaseFor` 是全等匹配，不是就近匹配）。忘了加 = 这版不弹提示，
 * 不会弹错版本——这是刻意选的失败方向。条数超过 50 版时从末尾裁掉最旧的。
 * ============================================================ */
import { normalizeVersion } from './version';

/** 一条日志条目（domain 是域名小标签，sub 是弱化副行） */
export interface ChangelogEntry {
  domain: string;
  text: string;
  sub?: string;
  /** 对应的 GitHub issue 编号；有值时正文尾部挂 #N 链接 */
  issue?: number;
  /** 对应的 QQ 频道帖子地址；有值时正文尾部挂可点链接（渲染前须过白名单） */
  qq?: string;
  /** 角标文字：写真实来源（QQ 交流群 / QQ 好友 / B 站私信 / B 站评论区）；
   *  地址仍是频道帖子，标题只是说明反馈从哪来。渲染层按白名单取，缺省「QQ 频道」 */
  qqLabel?: string;
}

/** 一个版本的日志块 */
export interface ChangelogRelease {
  version: string;
  date?: string;
  added?: ChangelogEntry[];
  improved?: ChangelogEntry[];
  fixed?: ChangelogEntry[];
}

/** 取与 version 完全相等的那个日志块；找不到 → null（调用方据此「不弹、不记账」） */
export function pickReleaseFor(releases: readonly ChangelogRelease[], version: string): ChangelogRelease | null {
  const target = normalizeVersion(version);
  if (!target) return null;
  return releases.find((r) => normalizeVersion(r?.version || '') === target) || null;
}

/** 这一版有多少条改动（三段求和） */
export function releaseEntryCount(release: ChangelogRelease): number {
  return (release.added?.length || 0) + (release.improved?.length || 0) + (release.fixed?.length || 0);
}

/**
 * 内置日志（**最新在前**，最多 50 版）。
 * 文案口径与 docs/note-v<版本>.md（以及由此产出的 docs/changelog.html）一致——
 * 同名同句，不要在这里另写一版。
 */
export const CHANGELOG_RELEASES: readonly ChangelogRelease[] = [
  {
    version: '1.45.0',
    date: '2027-01-02',
    // 条目与 docs/note-v1.45.0.md 同稿（scripts/_gen-changelog.mjs 自动生成，勿手改）
    added: [
      { domain: '英文界面', text: '整套界面支持英文，设置面板、首次向导与日记、备忘录、番茄钟、收藏、归物、游戏架、密码本、剪藏本、知识盒、影院、人物等页面都有英文文案。' },
      { domain: '界面语言', text: '设置里新增「界面语言」，可选跟随 Obsidian、简体中文或 English，切换后重开面板即整板换成新语言。' },
    ],
    fixed: [
      { domain: '知识盒', text: '影像转写子进程自动带上设置里的 ffmpeg 目录，失败时直接显示真实报错，不再只提示未产出文本。', issue: 6 },
      { domain: '知识盒', text: 'SenseVoice 解码失败时直接显示具体原因，不再只报笼统的转写失败。' },
    ],
  },
  {
    version: '1.44.14',
    date: '2027-01-01',
    // 条目与 docs/note-v1.44.14.md 同稿（scripts/_gen-changelog.mjs 自动生成，勿手改）
    added: [
      { domain: '首页', text: '首页入口改由 bz home 接管，bz home 公开直接可用，不再要求激活记录。' },
      { domain: '配套插件', text: 'bz home 标为必需插件，卸载后自动装回、禁用后自动启回。' },
    ],
    improved: [
      { domain: '插件精简', text: '移除已退役的复习、书架、阅读分析报告与内置首页界面，并清理遗留设置项。' },
    ],
  },
  {
    version: '1.44.13',
    date: '2026-12-30',
    // 条目与 docs/note-v1.44.13.md 同稿（scripts/_gen-changelog.mjs 自动生成，勿手改）
    added: [
      { domain: '备忘录到期日', text: '备忘录可以设置到期日，bz home 工作台也能直接读取和修改到期信息。' },
      { domain: '统一联动', text: '开放 bzApi 主插件命令与动作接口，番茄钟、备忘录等状态可由 bz home 工作台直接调用。' },
    ],
    improved: [
      { domain: '首次引导', text: '首次进入设置向导时可以直接安装 bz home，完成页会补齐配套插件的安装状态。' },
      { domain: '启动提速', text: '活动河预热时多天回顾一次采集，共享数据源只扫描一轮，打开首页更快。' },
      { domain: '日记本', text: '收起状态下后台回写不再触发整本重排，日记保持原来的位置。' },
    ],
  },
  {
    version: '1.44.12',
    date: '2026-12-24',
    // 条目与 docs/note-v1.44.12.md 同稿（scripts/_gen-changelog.mjs 自动生成，勿手改）
    added: [
      { domain: '归物本', text: '记一笔与编辑表单的分类旁常驻图标钮，点开可搜索并手动更换条目图标。', qq: 'https://pd.qq.com/s/2k0xlqjqjk' },
    ],
    fixed: [
      { domain: '配套插件', text: '自动更新只更新已安装的插件，卸载后不再被装回。', qq: 'https://pd.qq.com/s/5wtezibtf7', qqLabel: '交流群反馈' },
      { domain: '备忘录', text: '已完成折叠区展开后不再被压成 0 高。', qq: 'https://pd.qq.com/s/chvb9mkeam', qqLabel: '交流群反馈' },
      { domain: '日记本', text: '收起状态下改窗口尺寸不再重排，重开整本不再错位。', qq: 'https://pd.qq.com/s/0jzg1jejgn', qqLabel: '交流群反馈' },
      { domain: '日记本', text: 'iPad 上轻点照片进灯箱，竖图不再撑高并裁掉后续照片。', qq: 'https://pd.qq.com/s/6ef38b9rdp', qqLabel: '交流群反馈' },
      { domain: '密码本', text: '首次设置主密码的弹窗不再被解锁层样式串味。' },
    ],
  },
  {
    version: '1.44.11',
    date: '2026-12-11',
    // 条目与 docs/note-v1.44.11.md 同稿（scripts/_gen-changelog.mjs 自动生成，勿手改）
    added: [
      { domain: '首页', text: '新增「bz home」入口。' },
      { domain: '首页', text: '设置里可以关掉入场动效、视差与卡片倾斜。' },
    ],
    fixed: [
      { domain: '首页', text: '窄窗口下时间线的文字错位、时刻未对齐，状态栏番茄钟图标归位。', qq: 'https://pd.qq.com/s/dfia0cxu0c', qqLabel: '交流群反馈' },
    ],
  },
  {
    version: '1.44.10',
    date: '2026-12-08',
    // 条目与 docs/note-v1.44.10.md 同稿（scripts/_gen-changelog.mjs 自动生成，勿手改）
    added: [
      { domain: '备忘录', text: '自定义场景可以选颜色和内置图标，场景按名字自动分色，一眼就能分清。', issue: 3 },
      { domain: '影院', text: '标记「在看」「已看」时可以自选日期和时刻，未来的时间会被拦下。', qq: 'https://pd.qq.com/s/dfia0cxu0c', qqLabel: '交流群反馈' },
    ],
    fixed: [
      { domain: '设置', text: 'iPhone 上设置面板的凭据输入框可以直接点「粘贴」，不用再长按等菜单。', qq: 'https://pd.qq.com/s/bfqcnadoxd', qqLabel: 'QQ 频道反馈' },
    ],
  },
  {
    version: '1.44.9',
    date: '2026-12-02',
    // 条目与 docs/note-v1.44.9.md 同稿（scripts/_gen-changelog.mjs 自动生成，勿手改）
    added: [
      { domain: '首页', text: '新增「记账本」。' },
      { domain: '首页', text: '新增「读书」。' },
      { domain: '剪藏本', text: '自动摘要可以关掉 AI 标题改名，剪藏的原文件名不再被换掉。', qq: 'https://pd.qq.com/s/ccfj31f75e', qqLabel: '交流群反馈' },
    ],
    fixed: [
      { domain: '设置', text: '从 Obsidian 设置页点进 bz 设置面板，移动端的输入框不再失效。', qq: 'https://pd.qq.com/s/Nefq0b1f1r', qqLabel: '交流群反馈' },
      { domain: '剪藏本', text: '删掉的资讯条目不会再被下一轮抓取拉回来。', qq: 'https://pd.qq.com/s/N5yi39b0dr', qqLabel: '交流群反馈' },
    ],
    improved: [
      { domain: '首页', text: '首页「复习」改为指向独立的 bz review 插件。' },
      { domain: '知识盒', text: '检索范围自动带上 bz reader 的划线想法镜像目录，不用再手动加。' },
    ],
  },
  {
    version: '1.44.8',
    date: '2026-11-24',
    // 条目与 docs/note-v1.44.8.md 同稿（scripts/_gen-changelog.mjs 自动生成，勿手改）
    improved: [
      { domain: '知识盒', text: '设置里直接显示视频的实际落点，留空时能看到跟随卡片文件夹算出来的目录。' },
    ],
  },
  {
    version: '1.44.7',
    date: '2026-11-23',
    // 条目与 docs/note-v1.44.7.md 同稿（scripts/_gen-changelog.mjs 自动生成，勿手改）
    improved: [
      { domain: '影院', text: '影评可以直接写在笔记正文里，用 markdown 编辑，界面与正文两边改动互相同步。', qq: 'https://pd.qq.com/s/N1od27bv9g', qqLabel: 'QQ 交流群' },
      { domain: '日记本', text: '台历固定六行，切月不再跳高度，点快了也不会误关。', qq: 'https://pd.qq.com/s/Nbfmwqxea0', qqLabel: 'QQ 交流群' },
      { domain: '书架', text: '分类只认你手动指定的分类，不再混进书自带的题材。', qq: 'https://pd.qq.com/s/N2mh8aj9ll', qqLabel: 'QQ 交流群' },
      { domain: '设置', text: '额外检索目录选多了，标题与胶囊不再被挤成竖排、冲出卡片。' },
    ],
  },
  {
    version: '1.44.6',
    date: '2026-11-20',
    // 条目与 docs/note-v1.44.6.md 同稿（scripts/_gen-changelog.mjs 自动生成，勿手改）
    fixed: [
      { domain: '日记本', text: '窗口模式下写日记，正文不再被挤得只剩一两行。', qq: 'https://pd.qq.com/s/N4jpfbpqml', qqLabel: 'QQ 频道' },
      { domain: '更新日志', text: '路线图只显示 bz 自己的功能，不再混进另一个插件的内容。' },
    ],
    improved: [
      { domain: '日记本', text: '放大镜搜到的日记订成一册，翻着就能看完全部命中。' },
    ],
  },
  {
    version: '1.44.5',
    date: '2026-11-19',
    // 条目与 docs/note-v1.44.5.md 同稿（scripts/_gen-changelog.mjs 自动生成，勿手改）
    added: [
      { domain: '更新日志', text: '日志页新增路线图与功能建议、问题反馈，能看每条反馈的处理进展。' },
    ],
    fixed: [
      { domain: '日记本', text: '册页里的一段话换行后不再被吞成一段。', qq: 'https://pd.qq.com/s/Nan5656ji7', qqLabel: 'QQ 频道' },
      { domain: '日记本', text: '收起日记本后，主编辑区的左右键不再失灵。', qq: 'https://pd.qq.com/s/Nbyraourwo', qqLabel: 'QQ 频道' },
    ],
  },
  {
    version: '1.44.4',
    date: '2026-11-15',
    // 条目与 docs/note-v1.44.4.md 同稿（scripts/_gen-changelog.mjs 自动生成，勿手改）
    added: [
      { domain: '日记本', text: '写日记时随手收着，关掉 Obsidian 再打开还能接着写。' },
    ],
    fixed: [
      { domain: '第二大脑', text: '手机上引导与建索引进度页有了关闭钮，骨架图标不再显示成空方块。' },
      { domain: '备忘录', text: '手机上主界面的关闭钮不再被皮肤藏掉。' },
      { domain: '日记本', text: '写日记时的确认框换成了日记本的纸面皮肤。' },
    ],
    improved: [
      { domain: '首页', text: '重开首页不再每次重扫全库，数据没变就原样显示。' },
      { domain: '首页', text: '第一次打开先把左右两栏铺出来，时间线后台补上。' },
    ],
  },
  {
    version: '1.44.3',
    date: '2026-11-13',
    // 条目与 docs/note-v1.44.3.md 同稿（scripts/_gen-changelog.mjs 自动生成，勿手改）
    added: [
      { domain: '剪藏成书', text: '剪藏本里的订阅文章与笔记可以当书读，在阅读器里就能标已读、存剪藏、生成摘要。' },
    ],
    fixed: [
      { domain: '剪藏本', text: 'RSS 里分好几段的长文章，正文不再残留多余标记，内容也不丢。' },
      { domain: '剪藏本', text: '剪藏后的条目副标题重新显示日期。' },
    ],
    improved: [
      { domain: '阅读时长', text: '在阅读器里读的时间也记进剪藏本，和面板里读的合成一份。' },
    ],
  },
  {
    version: '1.44.2',
    date: '2026-11-12',
    // 条目与 docs/note-v1.44.2.md 同稿（scripts/_gen-changelog.mjs 自动生成，勿手改）
    fixed: [
      { domain: '界面', text: '按钮样式只在 bz 自己的面板里生效，不影响其它插件。' },
    ],
    improved: [
      { domain: 'AI 配置', text: '服务商扩到 18 家，国内外常用模型选好填密钥就能用。' },
      { domain: '书库', text: '改由 bz Reader 供书，没装的话引导页可以一键安装。' },
      { domain: '书库', text: '借书卡按真实格式显示，PDF、TXT 等不再一律写成 EPUB。' },
    ],
  },
  {
    version: '1.44.1',
    date: '2026-11-12',
    // 条目与 docs/note-v1.44.1.md 同稿（scripts/_gen-changelog.mjs 自动生成，勿手改）
    improved: [
      { domain: '插件介绍', text: '插件列表里的一句话介绍换成完整功能概览，一眼看得出有哪些模块。' },
    ],
  },
  {
    version: '1.44.0',
    date: '2026-11-11',
    // 条目与 docs/note-v1.44.0.md 同稿（scripts/_gen-changelog.mjs 自动生成，勿手改）
    added: [
      { domain: 'AI 配置', text: '服务商下拉新增「自定义（OpenAI 兼容）」，插件没列出的服务填好地址与密钥即可使用。' },
    ],
  },
  {
    version: '1.43.0',
    date: '2026-11-10',
    // 条目与 docs/note-v1.43.0.md 同稿（scripts/_gen-changelog.mjs 自动生成，勿手改）
    added: [
      { domain: '全屏', text: '加了一条通用全屏命令，各域主面板都能铺满窗口。' },
      { domain: '首页', text: '设置里可打开「关闭后回到首页」，功能关掉后首页重新出现。' },
      { domain: '知识盒', text: '支持导入本机音视频文件，影像笔记自动分段。' },
    ],
    improved: [
      { domain: '命令面板', text: '全部命令统一加上 bz 前缀，查找时不再混进别的插件。' },
      { domain: '知识盒', text: '阅读器可直接打开知识盒预览。' },
    ],
  },
  {
    version: '1.42.1',
    date: '2026-11-08',
    // 条目与 docs/note-v1.42.1.md 同稿（scripts/_gen-changelog.mjs 自动生成，勿手改）
    added: [
      { domain: '更新日志', text: '「支持作者」右上角多了一枚支持者人数角标。' },
    ],
    fixed: [
      { domain: 'B 站视频', text: '整片压缩不再因为时长差半秒被判失败。' },
      { domain: 'B 站视频', text: '下载没下全时会直接提示，不再拿半截视频继续处理。' },
    ],
  },
  {
    version: '1.42.0',
    date: '2026-11-08',
    // 条目与 docs/note-v1.42.0.md 同稿（scripts/_gen-changelog.mjs 自动生成，勿手改）
    added: [
      { domain: '灵感参考', text: '改成右侧浮窗，顶部显示正在读的那句话，结果分强相关与擦边。' },
      { domain: 'AI 对话', text: '改成三栏弹窗，左边问过什么、右边本次依据，正文引用编号可点。' },
      { domain: '视频教程', text: '知识盒与第二大脑的教程上线，空态与第一次打开都能看。' },
    ],
    fixed: [
      { domain: '向量库', text: '只有空文件或纯 frontmatter 的库初始化不再报错、不再反复重跑。' },
      { domain: 'AI 对话', text: '没配 AI 时顶栏照实显示未配置，不再假装就绪。' },
    ],
    improved: [
      { domain: '灵感参考', text: '能锁定当前上下文，锁定后不再跟着光标跑。' },
      { domain: 'AI 对话', text: '每次回答后给四个可点的追问，顶栏显示当前用的模型。' },
      { domain: '灵感参考', text: '卡片单击就地展开，能一键打开、插入引用、钉住。' },
      { domain: '灵感参考', text: '收起后是 18 像素窄条，不再占一条带图标的边。' },
    ],
  },
  {
    version: '1.41.0',
    date: '2026-11-07',
    // 条目与 docs/note-v1.41.0.md 同稿（scripts/_gen-changelog.mjs 自动生成，勿手改）
    added: [
      { domain: 'bz reader', text: '阅读器可接上第二大脑的检索与嵌入与知识盒的存为名词和存为段落文献笔记。' },
    ],
    improved: [
      { domain: '知识盒', text: '设置里只需配文献目录，卡片与主题目录按缺省盒名继续工作。' },
      { domain: '知识盒', text: '图版图片固定跟卡片盒走，不再依赖那两个目录设置。' },
    ],
  },
  {
    version: '1.40.0',
    date: '2026-11-06',
    // 条目与 docs/note-v1.40.0.md 同稿（scripts/_gen-changelog.mjs 自动生成，勿手改）
    added: [
      { domain: '日记本', text: '首次打开会弹视频教程，空册页常驻入口。' },
      { domain: '日记本', text: '一天一个文件成为默认，文件名跟随 Obsidian 日记的日期格式。' },
      { domain: '设置面板', text: '新增「插件」组，能看 bz reader 版本并就地更新。' },
    ],
    fixed: [
      { domain: '存储', text: '数据目录在插件里时也能正常读，剪藏本、首页计数、小橘、体检一并恢复。' },
      { domain: '剪藏本', text: '订阅了却没抓到的源在左栏可见，空源提示分清「没抓到」和「都处理过了」。' },
      { domain: '剪藏本', text: '剪藏笔记不再写私人脚本，摘要卡改用 Obsidian 原生提示块。' },
      { domain: '日记本', text: '切换格式不再出现半批，整批能转才动手。' },
    ],
    improved: [
      { domain: '日记本', text: '册子上能改正文。' },
      { domain: '日记本', text: '分类全部改平级，老库的二级分类升级时一并拍平。' },
      { domain: '日记本', text: '加密分类册接管加密解密。' },
      { domain: '日记本', text: '藏书票改版，读完的书盖上读毕印章。' },
      { domain: '日记本', text: '日记目录留空时跟随 Obsidian 日记本的位置。' },
    ],
  },
  {
    version: '1.39.4',
    date: '2026-11-05',
    // 条目与 docs/note-v1.39.4.md 同稿（scripts/_gen-changelog.mjs 自动生成，勿手改）
    improved: [
      { domain: '书库', text: '接上 bz reader，书、进度、划线和阅读时长都跟着显示。' },
      { domain: '阅读报告', text: 'bz reader 的书也一并算进统计。' },
      { domain: '影视', text: '没配目录或一部片都没有时，空态给一个视频教程入口。' },
    ],
  },
  {
    version: '1.39.3',
    date: '2026-11-02',
    // 条目与 docs/note-v1.39.3.md 同稿（scripts/_gen-changelog.mjs 自动生成，勿手改）
    fixed: [
      { domain: '更新提示', text: '手机上顶栏和关闭钮不再被状态栏压住。' },
    ],
    improved: [
      { domain: '下载通道', text: '备用线路换成码云。' },
    ],
  },
  {
    version: '1.39.2',
    date: '2026-11-02',
    // 条目与 docs/note-v1.39.2.md 同稿（scripts/_gen-changelog.mjs 自动生成，勿手改）
    improved: [
      { domain: 'QQ 交流群', text: '在关于页加了入口。' },
      { domain: '更新日志', text: '内置进插件。' },
    ],
  },
  {
    version: '1.39.1',
    date: '2026-11-02',
    // 条目与 docs/note-v1.39.1.md 同稿（scripts/_gen-changelog.mjs 自动生成，勿手改）
    fixed: [
      { domain: '游戏库', text: '后台拉封面、中文名、成就时主界面不再一遍遍闪，只改变化的那几处' },
    ],
    improved: [
      { domain: '游戏库', text: '打开 Obsidian 就静默同步一次，首页时间线的「玩了 X」不必先开游戏库' },
      { domain: '游戏库', text: 'Steam 上没封面的游戏，改用同款封面图、商店截图或库内主视觉补上' },
      { domain: '游戏库', text: '排序默认改成「最近玩」，并排在最前' },
      { domain: '插件更新', text: '每次启动都查一遍新版本，不再被节流跳过' },
      { domain: '在线资源', text: '手册、更新日志、皮肤、工具包跟着版本一起自动补齐' },
    ],
  },
  {
    version: '1.39.0',
    date: '2026-11-01',
    // 条目与 docs/note-v1.39.0.md 同稿（scripts/_gen-changelog.mjs 自动生成，勿手改）
    added: [
      { domain: '外部工具', text: '新增「bz 依赖什么」清单——勾选要装的东西（Node、Python、Ollama、向量模型、ffmpeg、转写引擎、脸谱的 Python 包），当场生成一段安装提示词，复制给任意 AI 就能从头装到尾，连 bz 里的设置一起回填' },
    ],
  },
  {
    version: '1.38.0',
    date: '2026-11-01',
    // 条目与 docs/note-v1.38.0.md 同稿（scripts/_gen-changelog.mjs 自动生成，勿手改）
    added: [
      { domain: '影院', text: '可以从豆瓣导入影片至影院中' },
      { domain: '影院', text: '片单可以整单收录进影院' },
    ],
    fixed: [
      { domain: '影院', text: '中文输入法在搜索框打字不再被打断' },
    ],
    improved: [
      { domain: '影院', text: '评分、导演、主演、海报都改从豆瓣详情接口取' },
    ],
  },
  {
    version: '1.37.0',
    date: '2026-10-31',
    // 条目与 docs/note-v1.37.0.md 同稿（scripts/_gen-changelog.mjs 自动生成，勿手改）
    improved: [
      { domain: '下载通道', text: '插件更新与在线资源全面改走 GitHub 主通道、jsDelivr 备用，国内直连下载更快更稳' },
      { domain: '更新日志', text: '插件更新重启后会自动弹出本次的更新说明' },
    ],
  },
  {
    version: '1.36.0',
    date: '2026-10-31',
    // 条目与 docs/note-v1.36.0.md 同稿（scripts/_gen-changelog.mjs 自动生成，勿手改）
    added: [
      { domain: '域目录', text: '日记、剪藏、影视等六个板块的存放位置默认不再替您猜，第一次用时会有引导卡带您指一次就好' },
      { domain: '保险库', text: '四个板块第一次设置主密码时，共用同一块设置面板' },
    ],
    fixed: [
      { domain: '保险库', text: '全新的库第一次设置主密码不再失败' },
      { domain: '番茄钟', text: '重新打开番茄钟不再丢失正在进行的倒计时' },
    ],
    improved: [
      { domain: '界面', text: '在弹窗里选字、滑动时不会再误点外面把弹窗关掉' },
      { domain: '自动更新', text: '默认打开' },
      { domain: '自动更新', text: '更新时只下载插件本身和外部工具包，皮肤等在线资源不再跟着动' },
      { domain: '保险库', text: '第一次设密码时输入框改为明文显示，两个输入框上下排列' },
      { domain: '域目录', text: '图片附件统一存进对应目录下的 assets 子文件夹' },
      { domain: '域目录', text: '图片没单独配目录时，界面直接显示图片实际存到了哪，并跟着 Obsidian 的附件设置走' },
      { domain: '自检', text: '手机上断网页面的三个按钮放不下会自动换行，并加了「连不上？看视频」教程入口' },
      { domain: '其他', text: '断网时打开插件不再重复请求更新，启动更快' },
    ],
  },
  {
    version: '1.35.0',
    date: '2026-10-30',
    // 条目与 docs/note-v1.35.0.md 同稿（scripts/_gen-changelog.mjs 自动生成，勿手改）
    added: [
      { domain: '首页', text: '时间线改为直接汇总各板块的数据来展示，内容筛选也整个重做，更快更准' },
      { domain: '剪藏本', text: '知乎日报与果壳科学人两个订阅源默认关闭，想看再打开' },
      { domain: '关于组', text: '加了 GitHub 主页与使用教程两个入口' },
      { domain: '关于组', text: '反馈、GitHub、教程、赞赏四行加了彩色图标' },
      { domain: '更新日志', text: '改为按版本划分展示' },
      { domain: '其他', text: '状态日期、书影游进度与物品流转的时间精确显示到秒' },
    ],
    fixed: [
      { domain: '其他', text: '修复两处只在自动化测试环境出现的误报，不影响日常使用' },
    ],
  },
];

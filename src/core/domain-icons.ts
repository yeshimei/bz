/**
 * 域图标单一事实源（enh-sweep-a 收敛）：域 id → lucide 图标名。
 *
 * 消费方（一处定义、多处引用，禁止各写各的）：
 * - src/main.ts COMMANDS 命令表：域入口命令的 icon 从本表取；
 * - src/settings-panel/ui.ts DOMAINS：设置面板导航域图标从本表取；
 * - src/home/domains.ts：内容首页磁贴 icon 从本表取（终局 review 批 B 迁移）；
 * - src/diary/ui/quote.ts：bz-diary-write 命令 icon 引 DOMAIN_ICONS.diary（同批）。
 *
 * 取值基准 = 当前实际注册（enh-sweep-a 全仓核对；批 B 补缺两项）：
 * - 与内容首页磁贴/ribbon 对齐：diary=notebook-pen（ribbon「日记本」同款）、
 *   cinema=clapperboard（磁贴同款，命令旧 film 漂移由此收敛）、review=repeat-2（磁贴同款）；
 * - settings-panel=settings-2（设置面板命令/磁贴同款，批 B 入表）；
 * - 历史重复图标错开：diary 不再与 bookshelf 同用 book-open（bookshelf 独占）；
 *   复习报告命令 bz-review-report 弃 bar-chart-3（阅读分析报告独占）改 calendar-check；
 *   影视分析 bz-cinema-analysis 保持 pie-chart（三份报告 bar-chart-3/calendar-check/pie-chart 各异）。
 */
export const DOMAIN_ICONS: Readonly<Record<string, string>> = {
  // 面板专属域（无对应命令）
  global: 'settings',
  // 通知（2026-09-12）：自「通用」域拆出的独立面板页；「设置」页并入通用后 appearance 键退役
  notice: 'bell',
  ai: 'sparkles',
  // 域入口命令与面板导航共用
  home: 'layout-grid',
  // bz home（2026-12-11）：首页入口指向独立插件 bz home；与 bz 自己的首页同一个图案——
  // 两个都是首页入口，只是归属不同插件。
  bzhome: 'layout-grid',
  memo: 'check-square',
  belongings: 'package',
  // 记账本（2026-12-01）：首页入口指向独立插件 bz bill，不是 bz 自己的域。
  // 用「钱包」而不是「收据」：入口代表「账本」这件事，收据只是单据。
  bill: 'wallet',
  clipping: 'scissors',
  favorites: 'star',
  people: 'drama',
  diary: 'notebook-pen',
  'reading-report': 'bar-chart-3',
  cinema: 'clapperboard',
  gameshelf: 'gamepad-2',
  bookshelf: 'book-open',
  // 读书（2026-12-01）：首页入口指向独立插件 bz reader。book-open 已被书库占用，
  // 阅读用「摊开的带字书」区分：一个是我收的书，一个是我正在读。
  reader: 'book-open-text',
  review: 'repeat-2',
  secondbrain: 'brain',
  'auto-summary': 'sparkles',
  pomodoro: 'timer',
  attach: 'folder-down',
  encrypt: 'lock',
  'password-vault': 'key',
  smartcat: 'cat',
  knowledge: 'list-video',
  // 工具坞（dock 域）：外部工具的登记/启动/观测台（与 `square-terminal` 的「终端」语义错开，
  // 用「插槽/坞」语义的 container）
  dock: 'container',
  // 命令专属域
  'settings-panel': 'settings-2',
};

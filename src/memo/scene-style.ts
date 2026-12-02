/**
 * 备忘录场景外观（票 575 / GitHub issue #3）：颜色与图标的纯数据层。
 *
 * 存储：设置键 `memoSceneStyles`（JSON 字符串，缺省 `{}`），形如
 * `{"健身":{"color":"#d1603d","icon":"dumbbell"}}`。不与 `memoScenarios` 合并——
 * 那个键是逗号分隔串、与旧 memo 并存共享，塞后缀会污染兼容面。
 *
 * 纯度：零依赖（不 import obsidian / core 服务 / render），data / render / ui 三侧共用；
 * 解析一律宽容（坏 JSON、非法色值、非白名单图标都静默丢弃），不让手改设置炸面板。
 */

export interface SceneStyle {
  color?: string;
  icon?: string;
}

/** 内置六场景的固定语义色（与旧 memo 相近语义）：没配过外观的默认场景按这套显示 */
export const SCENE_FIXED_COLORS: Record<string, string> = {
  剪藏: '#e67341', 工作: '#b25757', 学习: '#4c9e6c', 生活: '#c27a48', 代码: '#4c82c8', 公开课: '#8f5fc0',
};

/** 场景色板（issue #3 原型拍板「① 暖调衔接盘」）：前六枚 = 内置六场景固定色（同值同序），
 *  后六枚补足色相；自动分色与颜色选择器都从整盘取。改内置场景色只改上面一处。 */
export const SCENE_PALETTE: readonly string[] = [
  ...Object.values(SCENE_FIXED_COLORS), '#c9a227', '#8a9a4e', '#3f9e9e', '#6b7f95', '#6f6fd0', '#c96a9a',
];

/** 内置图标白名单（48 枚，全部经 `belongings/catalog/icon-pool.json` 核对存在于
 *  Obsidian 内置 lucide 表）。只收常见场景语义；未知名不写入——setIcon 对不存在的
 *  图标静默失败，界面上就是一块空白槽位，比报错更难查。 */
export const SCENE_ICONS: readonly string[] = [
  'star', 'flag', 'target', 'rocket', 'lightbulb', 'briefcase', 'building', 'laptop',
  'file-text', 'book-open', 'book', 'library', 'graduation-cap', 'notebook', 'pencil', 'code',
  'terminal', 'bug', 'scissors', 'link', 'bookmark', 'newspaper', 'video', 'presentation',
  'mic', 'dumbbell', 'bike', 'activity', 'heart-pulse', 'trophy', 'plane', 'map',
  'luggage', 'tent', 'mountain', 'cat', 'dog', 'paw-print', 'fish', 'bird',
  'music', 'headphones', 'camera', 'image', 'pill', 'leaf', 'flower', 'wallet',
];

const HEX_RE = /^#(?:[0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i;

/** 合法颜色值（#rgb / #rrggbb / #rrggbbaa）；界面只给色板，此校验防手改设置 */
export function isHexColor(v: unknown): v is string {
  return typeof v === 'string' && HEX_RE.test(v.trim());
}

/** 白名单图标名 */
export function isSceneIcon(v: unknown): v is string {
  return typeof v === 'string' && SCENE_ICONS.includes(v);
}

/** 单条外观归一：只留合法字段，两者皆无返回 null（调用方据此删键） */
export function normalizeSceneStyle(raw: unknown): SceneStyle | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const src = raw as Record<string, unknown>;
  const out: SceneStyle = {};
  if (isHexColor(src.color)) out.color = String(src.color).trim().toLowerCase();
  if (isSceneIcon(src.icon)) out.icon = String(src.icon);
  return out.color || out.icon ? out : null;
}

/** 设置串 → 样式表（坏 JSON / 非对象 / 非法条目一律丢弃，绝不让面板炸） */
export function parseSceneStyles(raw: string | undefined): Record<string, SceneStyle> {
  const text = String(raw ?? '').trim();
  if (!text) return {};
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return {};
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) return {};
  const out: Record<string, SceneStyle> = {};
  for (const [scene, val] of Object.entries(data as Record<string, unknown>)) {
    const key = scene.trim();
    if (!key) continue;
    const style = normalizeSceneStyle(val);
    if (style) out[key] = style;
  }
  return out;
}

/** 样式表 → 设置串（键按场景名字典序，落盘 diff 稳定） */
export function serializeSceneStyles(map: Record<string, SceneStyle>): string {
  const out: Record<string, SceneStyle> = {};
  for (const key of Object.keys(map).sort()) {
    const style = normalizeSceneStyle(map[key]);
    if (style) out[key] = style;
  }
  return JSON.stringify(out);
}

/** 按当前场景列表剪枝：改名/删除/手改设置串留下的孤儿键不参与渲染 */
export function pruneSceneStyles(
  map: Record<string, SceneStyle>,
  scenes: readonly string[],
): Record<string, SceneStyle> {
  const keep = new Set(scenes);
  const out: Record<string, SceneStyle> = {};
  for (const [scene, style] of Object.entries(map)) {
    const norm = normalizeSceneStyle(style);
    if (norm && keep.has(scene)) out[scene] = norm;
  }
  return out;
}

/**
 * 按名字哈希自动分色（djb2 % 12）：同名恒同色，加/删场景不影响其他场景——
 * issue #3 说的「自定义场景一律灰点、区分度下降」由此解决。
 */
export function autoSceneColor(scene: string): string {
  let h = 5381;
  for (const ch of String(scene || '')) h = ((h << 5) + h + (ch.codePointAt(0) ?? 0)) >>> 0;
  return SCENE_PALETTE[h % SCENE_PALETTE.length];
}

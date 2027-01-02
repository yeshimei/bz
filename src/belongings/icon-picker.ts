/**
 * 归物本 · 图标选择面板（问题清单 1216）
 *
 * 记一笔 / 编辑表单分类输入框左侧常驻图标钮：点击打开图标搜索面板，
 * 从 Obsidian 全部内置图标里手动更换条目图标。
 *
 * 列表来源：运行期 getIconIds()（已注册内置图标，权威）；接口异常或空表时
 * 回落源码随包静态图标池（catalog/icon-pool.json），面板不白屏。
 * 过滤为纯函数：小写后名称包含 / 连字符分词任一词词首包含，保持原顺序。
 */
import { getIconIds } from 'obsidian';
import { t } from '../i18n';
import { uiModal, uiSearch, mountIcons } from '../core/ui';
import poolJson from './catalog/icon-pool.json';

/** 静态图标池（源码随包；运行期表不可用时回落） */
const STATIC_POOL: string[] = poolJson.names;

/** 规范图标名：剥离运行期表自带的 `lucide-` 前缀，与既有条目存图标的裸名口径一致；空串返回 null */
function normalizeIconName(id: unknown): string | null {
  if (typeof id !== 'string') return null;
  const raw = id.trim();
  if (!raw) return null;
  return raw.startsWith('lucide-') ? raw.slice(7) : raw;
}

/** 取内置图标名表：运行期表优先（规范成裸名、去重保序）；取不到（异常 / 空）回落静态池 */
export function listBuiltinIcons(): string[] {
  let raw: string[] = [];
  try {
    const ids = getIconIds();
    if (Array.isArray(ids) && ids.length) raw = ids.map(String);
  } catch {
    /* 回落静态池 */
  }
  if (!raw.length) return [...STATIC_POOL];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const id of raw) {
    const name = normalizeIconName(id);
    if (name && !seen.has(name)) {
      seen.add(name);
      out.push(name);
    }
  }
  return out;
}

/** 过滤图标名：小写后包含匹配，或连字符分词后任一词词首包含；空查询全量；保持原顺序 */
export function filterIconNames(query: string, names: string[]): string[] {
  const q = String(query || '').trim().toLowerCase();
  if (!q) return [...names];
  return names.filter((name) => {
    const n = name.toLowerCase();
    if (n.includes(q)) return true;
    return n.split('-').some((word) => word.startsWith(q));
  });
}

export interface IconPickerOpts {
  /** 当前条目图标（null = 未设） */
  current: string | null;
  /** 点选回调（面板关闭前触发） */
  onPick: (icon: string) => void;
}

/** 打开图标选择面板（uiModal 壳；本域皮）。点遮罩 / ESC 只关面板，不改图标。 */
export function openIconPicker(opts: IconPickerOpts): void {
  const names = listBuiltinIcons();
  const root = document.createElement('div');
  root.className = 'bz-bel-iconpicker-body';

  const title = document.createElement('div');
  title.className = 'bz-bel-iconpicker-title';
  title.textContent = t('选择图标');
  root.appendChild(title);

  const search = uiSearch({
    placeholder: t('搜索图标…'),
    onInput: () => render(),
  });
  root.appendChild(search.el);

  const grid = document.createElement('div');
  grid.className = 'bz-bel-iconpicker-grid';
  root.appendChild(grid);

  const empty = document.createElement('div');
  empty.className = 'bz-bel-iconpicker-empty';
  empty.textContent = t('没有匹配的图标');
  root.appendChild(empty);

  const { close } = uiModal({
    content: root,
    className: 'bz-bel-iconpicker',
    maxWidth: 420,
    title: t('选择图标'),
  });

  const render = (): void => {
    const filtered = filterIconNames(search.input.value, names);
    grid.replaceChildren();
    empty.hidden = filtered.length > 0;
    for (const name of filtered) {
      const item = document.createElement('button');
      item.type = 'button';
      item.className = 'bz-bel-iconpicker-item' + (name === opts.current ? ' is-on' : '');
      item.dataset.icon = name;
      const glyph = document.createElement('i');
      glyph.setAttribute('data-lucide', name);
      const label = document.createElement('span');
      label.className = 'bz-bel-iconpicker-name';
      label.textContent = name;
      item.append(glyph, label);
      item.addEventListener('click', () => {
        opts.onPick(name);
        close();
      });
      grid.appendChild(item);
    }
    mountIcons(grid);
  };
  render();
}

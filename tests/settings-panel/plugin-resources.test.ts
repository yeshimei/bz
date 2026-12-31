// @vitest-environment jsdom
/**
 * 「插件」组（settings-panel/plugin-resources.ts）——2026-11-05 用户要求：
 * - 组在「外部工具」上面：组首「全部更新」+ 每个配套插件一行；
 * - 行右侧 GitHub（带图标，跳仓库）+ 安装/更新；
 * - **已装就只剩 GitHub，不摆一枚灰的「已安装」**；只有确认有新版才露「更新」；
 * - 行里显示版本号，后台查到最新版后补成「已安装 x · 新版 y」；
 * - 关掉自动更新只是不自动装，版本号照旧显示（点「更新」才装）。
 *
 * 2026-11-22 用户要求把 bz review 也纳进来：一组两个插件（reader → review），
 * 每行一套独立的版本号与按钮状态，行序固定（review 依赖 reader）。
 * 2026-12-01 再加第三个 bz bill（记账本）：排最后，与前两个无依赖。
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { requestUrl } from 'obsidian';
import { resetObsidianMocks, clearNotices, getNoticeMessages } from '../mock-obsidian-entry';
import {
  PLUGIN_ENTRIES,
  PLUGIN_GROUP_NAME,
  pluginDescOf,
  pluginResourcesGroup,
  resetPluginResourcesState,
} from '../../src/settings-panel/plugin-resources';
import { renderPanelSchema } from '../../src/settings-panel/renderer';
import { setSettingsProvider } from '../../src/core/settings-provider';
import { setApp } from '../../src/core/app';
import { clearUpdateCache, isAutoUpdateDue } from '../../src/core/update-cache';
import { MockVault } from '../mock-vault';

const PLUGIN_DIR = '.obsidian/plugins/bz-reader';
const REVIEW_DIR = '.obsidian/plugins/bz-review';
const BILL_DIR = '.obsidian/plugins/bz-bill';
const BZ_HOME_DIR = '.obsidian/plugins/bz-home';
const BZ_HOME_MANIFEST = JSON.stringify({
  id: 'bz-home',
  name: 'bz home',
  version: '0.1.0',
  minAppVersion: '1.8.7',
});

const MANIFEST = JSON.stringify({
  id: 'bz-reader',
  name: 'bz Reader',
  version: '0.2.0',
  minAppVersion: '1.8.7',
});
const REVIEW_MANIFEST = JSON.stringify({
  id: 'bz-review',
  name: 'bz Review',
  version: '1.0.2',
  minAppVersion: '1.8.7',
});
const BILL_MANIFEST = JSON.stringify({
  id: 'bz-bill',
  name: 'bz bill',
  version: '1.0.1',
  minAppVersion: '1.8.7',
});
const MAIN_JS = 'console.log("bz reader");\n' + 'x'.repeat(2000);
const STYLES = '.bz-reader{color:red}\n' + 'x'.repeat(200);

const ok = (text: string) => ({ status: 200, text });
const tick = (ms = 30) => new Promise((r) => setTimeout(r, ms));

/** bz review / bz bill 默认装好且已是最新：多数用例只关心 reader 那一行，别让它们干扰「全部更新」 */
const REVIEW_INSTALLED = JSON.stringify({ id: 'bz-review', version: '1.0.2' });
const BILL_INSTALLED = JSON.stringify({ id: 'bz-bill', version: '1.0.1' });

function newVault(): MockVault {
  const vault = new MockVault();
  vault.files.set(`${REVIEW_DIR}/manifest.json`, REVIEW_INSTALLED);
  vault.files.set(`${BILL_DIR}/manifest.json`, BILL_INSTALLED);
  setApp({ vault, workspace: {} } as any);
  return vault;
}

/** 按 URL 包含匹配；未命中的抛错，暴露漏配 */
function route(rules: Array<[string, string | Error]>): void {
  vi.mocked(requestUrl).mockImplementation((async (opts: { url: string }) => {
    for (const [needle, value] of rules) {
      if (!opts.url.includes(needle)) continue;
      if (value instanceof Error) throw value;
      return ok(value);
    }
    throw new Error(`unmocked url: ${opts.url}`);
  }) as never);
}

/** 三个插件各自的最新版清单（needle 精确到插件名，避免互相串台） */
function routeBoth(
  reader: string | Error,
  extra: Array<[string, string | Error]> = [],
  review: string | Error = REVIEW_MANIFEST,
  bill: string | Error = BILL_MANIFEST,
  bzHome: string | Error = BZ_HOME_MANIFEST,
): void {
  route([
    ['/bz-reader/releases/latest/download/manifest.json', reader],
    ['/bz-review/releases/latest/download/manifest.json', review],
    ['/bz-bill/releases/latest/download/manifest.json', bill],
    // bz home 转正后走 latest（/releases/latest/download/）：与 reader 同一份最新清单，
    // 单独要测它时用 extra 覆盖（needle 精确到插件名，先命中先生效）
    ['/bz-home/releases/latest/download/manifest.json', bzHome],
    ...extra,
  ]);
}

beforeEach(() => {
  resetObsidianMocks();
  clearNotices();
  document.body.innerHTML = '';
  resetPluginResourcesState();
  clearUpdateCache();
  setSettingsProvider(() => ({ autoUpdate: false }) as any);
  vi.mocked(requestUrl).mockReset();
});
afterEach(() => {
  document.body.innerHTML = '';
});

async function renderGroup(): Promise<{ el: HTMLElement; group: Awaited<ReturnType<typeof pluginResourcesGroup>> }> {
  const group = await pluginResourcesGroup();
  const el = document.createElement('div');
  document.body.appendChild(el);
  renderPanelSchema(el, { groups: [group] });
  await tick();
  return { el, group };
}

const rows = (el: HTMLElement) => el.querySelectorAll<HTMLElement>('.bz-sp-group-body > .bz-sp-set-row');
const rowName = (el: HTMLElement, i: number) =>
  rows(el)[i]?.querySelector('.bz-sp-set-name')?.textContent ?? '';
const rowDesc = (el: HTMLElement, i: number) =>
  rows(el)[i]?.querySelector('.bz-sp-set-desc')?.textContent ?? '';
const rowBtns = (el: HTMLElement, i: number): HTMLButtonElement[] =>
  Array.from(rows(el)[i]?.querySelectorAll<HTMLButtonElement>('.bz-sp-btn') ?? []);
/** 露在行里的按钮（被状态收起的按钮仍在 DOM 里，只是 display:none） */
const shownBtns = (el: HTMLElement, i: number): HTMLButtonElement[] =>
  rowBtns(el, i).filter((b) => b.style.display !== 'none');

describe('组形状', () => {
  it('组名「插件」、图标 puzzle；组首「全部更新」，下面 reader / review / bill / bz home 各一行', async () => {
    const vault = newVault();
    vault.files.set(`${BZ_HOME_DIR}/manifest.json`, JSON.stringify({ id: 'bz-home', version: '0.1.0' }));
    routeBoth(MANIFEST);
    const { el, group } = await renderGroup();
    expect(group.name).toBe(PLUGIN_GROUP_NAME);
    expect(group.icon).toBe('puzzle');
    expect(group.rows).toHaveLength(5);
    expect(group.rows[0].type).toBe('button');
    expect((group.rows[0] as { name: string }).name).toBe('全部更新');
    expect(group.rows[1].type).toBe('info');
    expect(rowName(el, 1)).toBe('bz reader');
    expect(rowName(el, 2)).toBe('bz review');
    expect(rowName(el, 3)).toBe('bz bill');
    expect(rowName(el, 4)).toBe('bz home');
    // bz home 行带必需说明（实际界面文案由 pluginDescOf 产出，状态同步后带「必需插件」）
    expect(rowDesc(el, 4)).toContain('必需插件');
  });

  it('未安装 → 行右侧两个按钮：GitHub（带图标）+ 安装', async () => {
    newVault();
    routeBoth(MANIFEST);
    const { el } = await renderGroup();
    const btns = rowBtns(el, 1);
    expect(btns).toHaveLength(2);
    expect(btns[0].textContent).toBe('GitHub');
    // 图标取「关于」组那只 GitHub（feather 描边标记）：字前面立一枚，认得出来是仓库入口
    const svg = btns[0].querySelector('svg');
    expect(svg).toBeTruthy();
    expect(svg?.getAttribute('aria-hidden')).toBe('true');
    expect(svg?.querySelector('path')?.getAttribute('d')).toMatch(/^M9 19c-5 1\.5/);
    expect(btns[1].textContent).toBe('安装');
    expect(shownBtns(el, 1).map((b) => b.textContent)).toEqual(['GitHub', '安装']);
  });

  it('组首描述带「上次自动检查」时间（显式告诉用户 24 小时缓存）', async () => {
    newVault();
    routeBoth(MANIFEST);
    const { el } = await renderGroup();
    expect(rowDesc(el, 0)).toContain('上次自动检查');
  });
});

describe('24 小时缓存：面板显示用缓存，不重复联网（2026-12-03）', () => {
  it('首次打开联网核对，写入缓存；24 小时内再开面板零请求', async () => {
    const vault = newVault();
    vault.files.set(`${PLUGIN_DIR}/manifest.json`, JSON.stringify({ id: 'bz-reader', version: '0.2.0' }));
    const newer = JSON.stringify({ id: 'bz-reader', name: 'bz Reader', version: '0.2.1' });
    routeBoth(newer);
    const first = await renderGroup();
    await vi.waitFor(() => expect(rowDesc(first.el, 1)).toBe('已安装 0.2.0 · 新版 0.2.1'));

    // 关面板再开：模块级状态清掉，缓存仍在（模拟 Obsidian 重开设置面板）
    resetPluginResourcesState();
    vi.mocked(requestUrl).mockClear();
    vi.mocked(requestUrl).mockImplementation((async () => {
      throw new Error('缓存命中不该联网');
    }) as never);
    const second = await renderGroup();
    expect(rowDesc(second.el, 1), '最新版直接取缓存').toBe('已安装 0.2.0 · 新版 0.2.1');
    expect(requestUrl, '第二次打开零请求').not.toHaveBeenCalled();
  });
});

describe('版本号与按钮文字', () => {
  it('未安装 → 「未安装」/「安装」', async () => {
    newVault();
    routeBoth(MANIFEST);
    const { el } = await renderGroup();
    expect(rowDesc(el, 1)).toBe('未安装');
    expect(shownBtns(el, 1).map((b) => b.textContent)).toEqual(['GitHub', '安装']);
  });

  it('已装且已是最新 → 只留 GitHub，安装钮不露（不摆灰钮）', async () => {
    const vault = newVault();
    vault.files.set(`${PLUGIN_DIR}/manifest.json`, JSON.stringify({ id: 'bz-reader', version: '0.2.0' }));
    routeBoth(MANIFEST);
    const { el } = await renderGroup();
    // 打开面板那一刻就已经是「已装」——不等联网核对，安装钮就不该出现（否则先闪一下再收起）
    expect(shownBtns(el, 1).map((b) => b.textContent)).toEqual(['GitHub']);
    await vi.waitFor(() => expect(rowDesc(el, 1)).toBe('已安装 0.2.0'));
    expect(shownBtns(el, 1).map((b) => b.textContent)).toEqual(['GitHub']);
  });

  it('最新版查不到（网络坏）→ 同样只留 GitHub，不摆灰钮', async () => {
    const vault = newVault();
    vault.files.set(`${PLUGIN_DIR}/manifest.json`, JSON.stringify({ id: 'bz-reader', version: '0.2.0' }));
    route([
      ['github.com', new Error('ENOTFOUND')],
      ['gitee.com', new Error('ENOTFOUND')],
    ]);
    const { el } = await renderGroup();
    await vi.waitFor(() => expect(rowDesc(el, 1)).toBe('已安装 0.2.0'));
    expect(shownBtns(el, 1).map((b) => b.textContent)).toEqual(['GitHub']);
  });

  it('已装 + 有新版 → 「更新」露出来（可点）', async () => {
    const vault = newVault();
    vault.files.set(`${PLUGIN_DIR}/manifest.json`, JSON.stringify({ id: 'bz-reader', version: '0.2.0' }));
    const newer = JSON.stringify({ id: 'bz-reader', name: 'bz reader', version: '0.2.1' });
    routeBoth(newer);
    const { el } = await renderGroup();
    await vi.waitFor(() => expect(rowBtns(el, 1)[1].textContent).toBe('更新'));
    const shown = shownBtns(el, 1);
    expect(shown.map((b) => b.textContent)).toEqual(['GitHub', '更新']);
    expect(shown[1].disabled).toBe(false);
  });

  it('后台查到新版 → 补成「已安装 0.2.0 · 新版 0.2.1」', async () => {
    const vault = newVault();
    vault.files.set(`${PLUGIN_DIR}/manifest.json`, JSON.stringify({ id: 'bz-reader', version: '0.2.0' }));
    const newer = JSON.stringify({ id: 'bz-reader', name: 'bz Reader', version: '0.2.1' });
    routeBoth(newer);
    const { el } = await renderGroup();
    await vi.waitFor(() => expect(rowDesc(el, 1)).toBe('已安装 0.2.0 · 新版 0.2.1'));
    // 有新版 → 「全部更新」可点
    expect(rowBtns(el, 0)[0].disabled).toBe(false);
  });

  it('四个都是最新 → 「全部更新」禁用（没有可做的）', async () => {
    const vault = newVault();
    vault.files.set(`${PLUGIN_DIR}/manifest.json`, JSON.stringify({ id: 'bz-reader', version: '0.2.0' }));
    // bz home 也装好且与远端同版，否则「有可做的」会一直亮着
    vault.files.set(`${BZ_HOME_DIR}/manifest.json`, JSON.stringify({ id: 'bz-home', version: '0.2.0' }));
    routeBoth(MANIFEST, [], REVIEW_MANIFEST, BILL_MANIFEST, JSON.stringify({ id: 'bz-home', version: '0.2.0' }));
    const { el } = await renderGroup();
    await vi.waitFor(() => expect(rowBtns(el, 0)[0].disabled).toBe(true));
  });

  it('最新版查不到（网络坏）→ 只显示本机版本，不报错', async () => {
    const vault = newVault();
    vault.files.set(`${PLUGIN_DIR}/manifest.json`, JSON.stringify({ id: 'bz-reader', version: '0.2.0' }));
    route([
      ['github.com', new Error('ENOTFOUND')],
      ['gitee.com', new Error('ENOTFOUND')],
    ]);
    const { el } = await renderGroup();
    await vi.waitFor(() => expect(rowDesc(el, 1)).toBe('已安装 0.2.0'));
  });
});

describe('bz review 那一行', () => {
  it('已装 review → 自己的版本号，与 reader 互不串台', async () => {
    newVault();
    routeBoth(MANIFEST);
    const { el } = await renderGroup();
    await vi.waitFor(() => expect(rowDesc(el, 2)).toBe('已安装 1.0.2'));
    // reader 未装，不能因为 review 装了就被顶成已装
    expect(rowDesc(el, 1)).toBe('未安装');
  });

  it('review 未装 → 自己一枚安装钮（不影响 reader 那行）', async () => {
    const vault = newVault();
    vault.files.delete(`${REVIEW_DIR}/manifest.json`);
    vault.files.set(`${PLUGIN_DIR}/manifest.json`, JSON.stringify({ id: 'bz-reader', version: '0.2.0' }));
    routeBoth(MANIFEST);
    const { el } = await renderGroup();
    expect(shownBtns(el, 2).map((b) => b.textContent)).toEqual(['GitHub', '安装']);
    expect(shownBtns(el, 1).map((b) => b.textContent)).toEqual(['GitHub']);
  });

  it('review 有新版 → 只在那行露「更新」，reader 行不受影响', async () => {
    const vault = newVault();
    vault.files.set(`${PLUGIN_DIR}/manifest.json`, JSON.stringify({ id: 'bz-reader', version: '0.2.0' }));
    const newer = JSON.stringify({ id: 'bz-review', name: 'bz Review', version: '1.0.3' });
    routeBoth(MANIFEST, [], newer);
    const { el } = await renderGroup();
    await vi.waitFor(() => expect(rowDesc(el, 2)).toBe('已安装 1.0.2 · 新版 1.0.3'));
    expect(rowDesc(el, 1)).toBe('已安装 0.2.0');
    expect(shownBtns(el, 2).map((b) => b.textContent)).toEqual(['GitHub', '更新']);
  });
});

describe('bz bill 那一行', () => {
  it('已装 bill → 自己的版本号，不串到 reader / review 行', async () => {
    newVault();
    routeBoth(MANIFEST);
    const { el } = await renderGroup();
    await vi.waitFor(() => expect(rowDesc(el, 3)).toBe('已安装 1.0.1'));
    expect(rowDesc(el, 1)).toBe('未安装');
    expect(rowDesc(el, 2)).toBe('已安装 1.0.2');
  });

  it('bill 未装 → 自己一枚安装钮', async () => {
    const vault = newVault();
    vault.files.delete(`${BILL_DIR}/manifest.json`);
    routeBoth(MANIFEST);
    const { el } = await renderGroup();
    expect(shownBtns(el, 3).map((b) => b.textContent)).toEqual(['GitHub', '安装']);
  });

  it('bill 有新版 → 只在那行露「更新」', async () => {
    const vault = newVault();
    vault.files.set(`${PLUGIN_DIR}/manifest.json`, JSON.stringify({ id: 'bz-reader', version: '0.2.0' }));
    const newer = JSON.stringify({ id: 'bz-bill', name: 'bz bill', version: '1.0.2' });
    routeBoth(MANIFEST, [], REVIEW_MANIFEST, newer);
    const { el } = await renderGroup();
    await vi.waitFor(() => expect(rowDesc(el, 3)).toBe('已安装 1.0.1 · 新版 1.0.2'));
    expect(shownBtns(el, 3).map((b) => b.textContent)).toEqual(['GitHub', '更新']);
    expect(rowDesc(el, 2)).toBe('已安装 1.0.2');
  });
});

describe('点「安装」真的装', () => {
  it('未安装 → 点安装：下载三件套、写盘、装完收起安装钮', async () => {
    const vault = newVault();
    routeBoth(MANIFEST, [
      ['/bz-reader/releases/download/0.2.0/main.js', MAIN_JS],
      ['/bz-reader/releases/download/0.2.0/styles.css', STYLES],
    ]);
    const { el } = await renderGroup();
    rowBtns(el, 1)[1].click();
    await vi.waitFor(() => expect(vault.files.get(`${PLUGIN_DIR}/main.js`)).toBe(MAIN_JS));
    await vi.waitFor(() => expect(rowDesc(el, 1)).toBe('已安装 0.2.0'));
    // 装完就没什么可点的了：行里只剩 GitHub
    await vi.waitFor(() => expect(shownBtns(el, 1).map((b) => b.textContent)).toEqual(['GitHub']));
    // 手动更新成功 → 顺手刷新 24 小时时间戳（下次启动不用马上重查）
    expect(isAutoUpdateDue()).toBe(false);
    // 装完有一条通知（文案随是否首次安装/能否自动启用而不同，这里只钉「有反馈」）
    expect(getNoticeMessages().length).toBeGreaterThan(0);
  });
});

describe('只更新已安装的插件（2026-12-17）', () => {
  it('没有任何已安装插件 → 「全部更新」禁用（未安装的不算待更新）', async () => {
    const vault = new MockVault();
    setApp({ vault, workspace: {} } as any);
    routeBoth(MANIFEST);
    const { el } = await renderGroup();
    await vi.waitFor(() => expect(rowBtns(el, 0)[0].disabled).toBe(true));
  });

  it('未安装的插件不查最新版：只给已安装的插件发请求', async () => {
    newVault(); // review / bill 已装；reader / bz home 未装
    route([
      ['/bz-review/releases/latest/download/manifest.json', REVIEW_MANIFEST],
      ['/bz-bill/releases/latest/download/manifest.json', BILL_MANIFEST],
    ]);
    await renderGroup();
    await tick(60);
    const urls = vi.mocked(requestUrl).mock.calls.map(([arg]) => String((arg as { url?: string }).url || ''));
    expect(urls.some((u) => u.includes('bz-review'))).toBe(true);
    expect(urls.some((u) => u.includes('bz-reader'))).toBe(false);
    expect(urls.some((u) => u.includes('bz-home'))).toBe(false);
  });

  it('「全部更新」只更新已安装的插件，不装回卸载掉的', async () => {
    const vault = newVault();
    vault.files.set(`${PLUGIN_DIR}/manifest.json`, JSON.stringify({ id: 'bz-reader', version: '0.2.0' }));
    const newer = JSON.stringify({ id: 'bz-reader', name: 'bz Reader', version: '0.2.1' });
    routeBoth(newer, [
      ['/bz-reader/releases/latest/download/main.js', MAIN_JS],
      ['/bz-reader/releases/latest/download/styles.css', STYLES],
    ]);
    const { el } = await renderGroup();
    await vi.waitFor(() => expect(rowDesc(el, 1)).toBe('已安装 0.2.0 · 新版 0.2.1'));
    vi.mocked(requestUrl).mockClear();
    rowBtns(el, 0)[0].click();
    await vi.waitFor(() => expect(vault.files.get(`${PLUGIN_DIR}/main.js`)).toBe(MAIN_JS));
    await vi.waitFor(() => expect(rowDesc(el, 1)).toBe('已安装 0.2.1'));
    const urls = vi.mocked(requestUrl).mock.calls.map(([arg]) => String((arg as { url?: string }).url || ''));
    expect(urls.some((u) => u.includes('bz-home'))).toBe(false);
    expect(vault.files.has(`${BZ_HOME_DIR}/main.js`)).toBe(false);
    expect(vault.files.has(`${BZ_HOME_DIR}/manifest.json`)).toBe(false);
  });
});

describe('pluginDescOf', () => {
  const base = {
    id: 'bz-reader',
    dir: PLUGIN_DIR,
    installed: true,
    version: '0.2.0',
    enabled: true,
    broken: false,
  };

  it('未安装 / 已安装 / 有新版 / 半装', () => {
    expect(pluginDescOf({ ...base, installed: false }, null)).toBe('未安装');
    expect(pluginDescOf(base, null)).toBe('已安装 0.2.0');
    expect(pluginDescOf(base, '0.2.1')).toBe('已安装 0.2.0 · 新版 0.2.1');
    expect(pluginDescOf(base, '0.2.0')).toBe('已安装 0.2.0');
    expect(pluginDescOf({ ...base, broken: true }, '0.2.1')).toBe('未安装');
  });

  it('bz home 行标「必需插件」（2026-12-31 作者定）：未装提示稍后自动安装，已装带必需标记', () => {
    const homeSpec = { id: 'bz-home' };
    expect(pluginDescOf({ ...base, id: 'bz-home', installed: false }, null, homeSpec)).toBe(
      '未安装 · 必需插件（稍后自动安装）'
    );
    expect(pluginDescOf({ ...base, id: 'bz-home' }, null, homeSpec)).toBe('已安装 0.2.0 · 必需插件');
    expect(pluginDescOf({ ...base, id: 'bz-home' }, '0.2.1', homeSpec)).toBe(
      '已安装 0.2.0 · 必需插件 · 新版 0.2.1'
    );
    // 其他配套插件不带必需标记
    expect(pluginDescOf({ ...base, installed: false }, null, { id: 'bz-reader' })).toBe('未安装');
  });

  it('插件目录里现在是 reader + review + bill + bz home，顺序固定', () => {
    // 2026-12-01 加 bz bill（记账本）；2026-12-11 加 bz home（首页入口面板，走 latest）
    expect(PLUGIN_ENTRIES.map((e) => e.id)).toEqual(['bz-reader', 'bz-review', 'bz-bill', 'bz-home']);
    expect(PLUGIN_ENTRIES.map((e) => e.repoUrl)).toEqual([
      'https://github.com/yeshimei/bz-reader',
      'https://github.com/yeshimei/bz-review',
      'https://github.com/yeshimei/bz-bill',
      'https://github.com/yeshimei/bz-home',
    ]);
  });
});

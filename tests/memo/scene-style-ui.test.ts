/**
 * 场景外观 UI（票 575 / GitHub issue #3）：添加场景配颜色与图标、场景右键「设置外观」、
 * 改名搬样式键、删除清样式键。断言落在设置串与左栏渲染色上（不测像素）。
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { setApp } from '../../src/core/app';
import { setSettingsProvider, setSettingsSaver } from '../../src/core/settings-provider';
import { resetObsidianMocks, Platform as MockPlatform } from '../mock-obsidian-entry';
import { MockVault, mockAppWithVault } from '../mock-vault';
import { resetMemoState } from '../../src/memo/state';
import { openMemoPanel, closeMemoPanel } from '../../src/memo/ui';
import { MemoData } from '../../src/memo/data';
import { resetSkinPackState } from '../../src/core/skin-pack';
import { autoSceneColor } from '../../src/memo/scene-style';

vi.mock('../../src/settings-panel', () => ({ openSettingsPanel: vi.fn() }));

const SETTINGS = {
  storagePath: 'CONFIG/STORAGE',
  memoFilePath: 'CONFIG/STORAGE',
  memoScenarios: '剪藏,工作,学习,生活,代码,公开课,副业',
  memoSceneStyles: '{}',
  memoSortMode: 'priority',
  memoDefaultPriority: 'minor',
  memoDefaultScene: '',
  memoAutoArchive: true,
  cinemaFolderPath: '我的/影视',
};

function seed(overrides: Record<string, unknown> = {}): { app: ReturnType<typeof mockAppWithVault>; settings: any } {
  const vault = new MockVault();
  vault.files.set('CONFIG/STORAGE/memo.json', JSON.stringify([
    { id: 'a', title: '学习条目', scene: '学习', priority: 'minor', created: '2026-09-01 10:00:00', completed: null, due: null },
    { id: 'g', title: '副业条目', scene: '副业', priority: 'minor', created: '2026-09-01 11:00:00', completed: null, due: null },
  ], null, 2));
  const settings: any = { ...SETTINGS, ...overrides };
  const app = mockAppWithVault(vault);
  setApp(app);
  setSettingsProvider(() => settings);
  setSettingsSaver(vi.fn(async () => {}));
  MemoData.init(settings);
  return { app, settings };
}

/** 当前弹窗里的按钮（按文案） */
function dialogButton(label: string): HTMLButtonElement {
  const popup = document.querySelector('.bz-overlay-popup') as HTMLElement;
  const hit = ([...popup.querySelectorAll('button')] as HTMLButtonElement[]).find((b) => b.textContent === label);
  expect(hit, `弹窗按钮「${label}」应存在`).toBeTruthy();
  return hit as HTMLButtonElement;
}

/** 在浮层菜单里按文案点菜单项 */
function clickMenuItem(label: string): void {
  const hit = ([...document.querySelectorAll('.bz-item-menu-item')] as HTMLElement[])
    .find((b) => b.querySelector('.bz-item-menu-label')?.textContent === label);
  expect(hit, `菜单项「${label}」应存在`).toBeTruthy();
  (hit as HTMLElement).click();
}

/** 打开面板 → 右键场景 → 点菜单项 */
async function openSceneMenu(app: ReturnType<typeof mockAppWithVault>, scene: string, item: string): Promise<void> {
  openMemoPanel(app);
  await vi.waitFor(() => expect(document.querySelector(`[data-memo-nav] [data-memo-scene="${scene}"]`)).toBeTruthy());
  const navBtn = document.querySelector(`[data-memo-nav] [data-memo-scene="${scene}"]`) as HTMLElement;
  navBtn.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 30, clientY: 30 }));
  await vi.waitFor(() => expect(document.querySelector('.bz-item-menu')).toBeTruthy());
  clickMenuItem(item);
}

describe('备忘录场景外观（票 575 / issue #3）', () => {
  beforeEach(() => {
    resetObsidianMocks();
    resetMemoState();
    document.body.innerHTML = '';
    MockPlatform.isMobile = false;
    resetSkinPackState();
  });
  afterEach(() => {
    closeMemoPanel();
    MockPlatform.isMobile = false;
    document.body.innerHTML = '';
  });

  it('添加场景：选颜色与图标 → 写入 memoScenarios / memoSceneStyles，左栏出现染色图标槽', async () => {
    const { app, settings } = seed();
    openMemoPanel(app);
    await vi.waitFor(() => expect(document.querySelector('[data-memo-addscene]')).toBeTruthy());
    (document.querySelector('[data-memo-addscene]') as HTMLElement).click();
    await vi.waitFor(() => expect(document.querySelector('.bz-memo-style-fields')).toBeTruthy());

    const input = document.querySelector('.bz-overlay-popup .bz-memo-addscene .bz-input') as HTMLInputElement;
    input.value = '健身';
    (document.querySelector('.bz-overlay-popup .bz-memo-style-sw[data-color="#3f9e9e"]') as HTMLElement).click();
    (document.querySelector('.bz-overlay-popup .bz-memo-style-ic[data-icon="dumbbell"]') as HTMLElement).click();
    dialogButton('添加').click();

    await vi.waitFor(() => expect(settings.memoScenarios).toContain('健身'));
    expect(JSON.parse(settings.memoSceneStyles)).toEqual({ 健身: { color: '#3f9e9e', icon: 'dumbbell' } });
    await vi.waitFor(() => {
      const btn = document.querySelector('[data-memo-nav] [data-memo-scene="健身"]') as HTMLElement;
      expect(btn).toBeTruthy();
      expect(btn.querySelector('.bz-memo-scene-lead')).toBeTruthy();
      expect(btn.innerHTML).toContain('--bz-memo-scene-tint:#3f9e9e');
    });
  });

  it('添加场景不选外观：不写样式键，左栏仍是自动分色的色点（不再一律灰）', async () => {
    const { app, settings } = seed();
    openMemoPanel(app);
    await vi.waitFor(() => expect(document.querySelector('[data-memo-addscene]')).toBeTruthy());
    (document.querySelector('[data-memo-addscene]') as HTMLElement).click();
    await vi.waitFor(() => expect(document.querySelector('.bz-memo-style-fields')).toBeTruthy());
    (document.querySelector('.bz-overlay-popup .bz-memo-addscene .bz-input') as HTMLInputElement).value = '家务';
    dialogButton('添加').click();

    await vi.waitFor(() => expect(settings.memoScenarios).toContain('家务'));
    expect(JSON.parse(settings.memoSceneStyles)).toEqual({});
    await vi.waitFor(() => {
      const btn = document.querySelector('[data-memo-nav] [data-memo-scene="家务"]') as HTMLElement;
      expect(btn).toBeTruthy();
      expect(btn.querySelector('.bz-memo-scene-lead')).toBeNull();
      expect(btn.querySelector('.bz-rail-dot')).toBeTruthy();
      expect(btn.innerHTML).toContain(`--bz-rail-tint:${autoSceneColor('家务')}`);
    });
  });

  it('右键「设置外观」：改色保存 → 设置串更新、左栏图标染色跟着变', async () => {
    const { app, settings } = seed({
      memoSceneStyles: JSON.stringify({ 副业: { color: '#6f6fd0', icon: 'wallet' } }),
    });
    await openSceneMenu(app, '副业', '设置外观');
    await vi.waitFor(() => expect(document.querySelector('.bz-memo-style-fields')).toBeTruthy());
    (document.querySelector('.bz-overlay-popup .bz-memo-style-sw[data-color="#c96a9a"]') as HTMLElement).click();
    dialogButton('保存').click();

    await vi.waitFor(() => expect(JSON.parse(settings.memoSceneStyles)['副业']?.color).toBe('#c96a9a'));
    expect(JSON.parse(settings.memoSceneStyles)['副业']).toEqual({ color: '#c96a9a', icon: 'wallet' });
    await vi.waitFor(() => {
      const btn = document.querySelector('[data-memo-nav] [data-memo-scene="副业"]') as HTMLElement;
      expect(btn.innerHTML).toContain('--bz-memo-scene-tint:#c96a9a');
    });
  });

  it('设置外观：手改设置里的色板外 hex 原样保留（打开不点颜色直接保存不降级）', async () => {
    const { app, settings } = seed({
      memoSceneStyles: JSON.stringify({ 副业: { color: '#123456' } }),
    });
    await openSceneMenu(app, '副业', '设置外观');
    await vi.waitFor(() => expect(document.querySelector('.bz-memo-style-fields')).toBeTruthy());
    // 色板外的颜色补一枚临时色点并选中，直接保存不会被静默改成灰/默认色
    expect(document.querySelector('.bz-overlay-popup .bz-memo-style-sw[data-color="#123456"]')).toBeTruthy();
    dialogButton('保存').click();
    await vi.waitFor(() => expect(JSON.parse(settings.memoSceneStyles)['副业']?.color).toBe('#123456'));
  });

  it('重命名场景：样式键跟着搬到新名（旧名不留）', async () => {
    const { app, settings } = seed({
      memoSceneStyles: JSON.stringify({ 副业: { color: '#6f6fd0', icon: 'wallet' } }),
    });
    await openSceneMenu(app, '副业', '重命名');
    await vi.waitFor(() => expect(document.querySelector('.bz-overlay-popup .bz-memo-addscene .bz-input')).toBeTruthy());
    (document.querySelector('.bz-overlay-popup .bz-memo-addscene .bz-input') as HTMLInputElement).value = '副业2';
    dialogButton('保存').click();

    await vi.waitFor(() => expect(settings.memoScenarios).toContain('副业2'));
    const styles = JSON.parse(settings.memoSceneStyles);
    expect(styles['副业2']).toEqual({ color: '#6f6fd0', icon: 'wallet' });
    expect(styles['副业']).toBeUndefined();
  });

  it('删除场景：样式键一并清掉', async () => {
    const { app, settings } = seed({
      memoSceneStyles: JSON.stringify({ 副业: { color: '#6f6fd0', icon: 'wallet' } }),
    });
    await openSceneMenu(app, '副业', '删除场景');
    await vi.waitFor(() => expect(document.getElementById('__shared_confirm_popup__')).toBeTruthy());
    const confirm = document.getElementById('__shared_confirm_popup__') as HTMLElement;
    const del = ([...confirm.querySelectorAll('button')] as HTMLButtonElement[]).find((b) => b.textContent === '删除');
    expect(del).toBeTruthy();
    (del as HTMLButtonElement).click();

    await vi.waitFor(() => expect(settings.memoScenarios).not.toContain('副业'));
    expect(JSON.parse(settings.memoSceneStyles)['副业']).toBeUndefined();
  });
});

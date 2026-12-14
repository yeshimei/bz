/**
 * 脸谱「找一找」中文输入法组字回归（用户反馈：搜索框打不出中文）。
 *
 * 找一找每次键入都会整册重画，输入框节点跟着换；中文输入法下组字会话
 * 会被拆掉，拼音原样留在框里。这里走真实面板 + 真实事件序列（compositionstart
 * → isComposing input → compositionend），验证：
 *  · 组字期间不重画，输入框还是同一个节点、页眉不出现拼音；
 *  · 定字后按汉字重画一次，焦点与光标回到输入框。
 *
 * 数据全构造；保库注入 MockVault 上的真 SafeManager（467 范式）。
 */
// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { resetObsidianMocks } from '../mock-obsidian-entry';
import { MockVault } from '../mock-vault';
import { makeApp } from '../helpers/app';
import { setApp, getApp } from '../../src/core/app';
import { setSettingsProvider } from '../../src/core/settings-provider';
import {
  closePeoplePanel,
  openPeoplePanel,
  setJobsModuleForTests,
  setUnlockGateForTests,
  type JobsApi,
} from '../../src/people/ui';
import { PeopleSafeStore, setPeopleSafeStoreForTests } from '../../src/people/safe-store';
import { SafeManager } from '../../src/encrypt/data';
import type { JobsSnapshot } from '../../src/people/jobs';

const PW = 'people-ime-pw';

function click(sel: string): void {
  const node = document.querySelector(sel);
  if (!node) throw new Error(`找不到节点：${sel}`);
  node.dispatchEvent(new MouseEvent('click', { bubbles: true }));
}

/** 最小假引擎：面板打开只读一次快照 / 订阅，不起任何任务 */
class FakeEngine implements JobsApi {
  startJobs = async (): Promise<{ queued: string[]; skipped: string[]; resumed: string[] }> => ({
    queued: [],
    skipped: [],
    resumed: [],
  });
  resumeJobs = async (): Promise<void> => {};
  resume = (): boolean => false;
  pauseJobs = (): void => {};
  removeJob = (): boolean => false;
  subscribe = (): (() => void) => () => {};
  snapshot = (): JobsSnapshot => ({ queue: [], currentIndex: 0, running: false });
}

async function bootFind(): Promise<HTMLInputElement> {
  const vault = new MockVault();
  setApp(makeApp(vault));
  setSettingsProvider(
    () =>
      ({
        storagePath: 'CONFIG/STORAGE',
        peopleDataDir: '',
        peopleMyAvatar: '',
      }) as never
  );
  const sm = new SafeManager('CONFIG/.ENCRYPT');
  await sm.unlock(PW);
  const safe = new PeopleSafeStore(sm);
  setPeopleSafeStoreForTests(safe);
  await safe.write('大琳', (rec) => {
    rec.person = { id: '大琳', name: '大琳', createdAt: '2026-09-25T02:57:37.341Z', imports: [] };
  });
  setJobsModuleForTests(new FakeEngine());
  setUnlockGateForTests(() => Promise.resolve(true));
  openPeoplePanel(getApp());
  await vi.waitFor(() => expect(document.querySelector('[data-people-dialog="find"]')).toBeTruthy());
  click('[data-people-dialog="find"]');
  await vi.waitFor(() => expect(document.querySelector<HTMLInputElement>('[data-people-find]')).toBeTruthy());
  return document.querySelector<HTMLInputElement>('[data-people-find]')!;
}

beforeEach(() => {
  resetObsidianMocks();
  document.body.innerHTML = '';
});

afterEach(() => {
  try {
    closePeoplePanel();
  } catch {
    /* 幂等 */
  }
  setJobsModuleForTests(null);
  setUnlockGateForTests(null);
  setPeopleSafeStoreForTests(null);
  vi.restoreAllMocks();
});

describe('脸谱「找一找」输入法组字', () => {
  it('组字期间不重画、拼音不进搜索；定字后才按汉字过滤并回焦', async () => {
    const input = await bootFind();
    input.focus();

    input.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
    input.value = 'laowang';
    input.dispatchEvent(new InputEvent('input', { bubbles: true, isComposing: true, data: 'laowang' }));
    await new Promise((r) => setTimeout(r, 260)); // 越过 150ms 防抖

    expect(document.querySelector('[data-people-find]'), '组字期间不许换掉输入框').toBe(input);
    expect(document.querySelector('[data-people-sub="find"]')!.textContent, '页眉不出现拼音').not.toContain('laowang');

    // 定字：compositionend 带汉字 → 150ms 后整册重画，按汉字过滤
    input.value = '老王';
    input.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true, data: '老王' }));
    // 等重画落地（页眉 meta 从「共 N 位」变成「老王」），再断言节点与焦点
    await vi.waitFor(
      () => expect(document.querySelector('[data-people-sub="find"]')!.textContent).toContain('「老王」'),
      { timeout: 1500 }
    );
    const q = document.querySelector<HTMLInputElement>('[data-people-find]')!;
    expect(q.value).toBe('老王');
    expect(document.activeElement, '定字重画后焦点回到搜索框').toBe(q);
    expect(q.selectionStart).toBe(q.value.length);

    // 第二轮：重画已换过节点，委托仍要守得住（监听挂在 overlay，不在输入框上）
    q.focus();
    q.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
    q.value = 'xiaozhang';
    q.dispatchEvent(new InputEvent('input', { bubbles: true, isComposing: true, data: 'xiaozhang' }));
    await new Promise((r) => setTimeout(r, 260));
    expect(document.querySelector('[data-people-find]'), '第二轮组字同样不许换节点').toBe(q);

    q.value = '小张';
    q.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true, data: '小张' }));
    await vi.waitFor(
      () => expect(document.querySelector('[data-people-sub="find"]')!.textContent).toContain('「小张」'),
      { timeout: 1500 }
    );
    const q2 = document.querySelector<HTMLInputElement>('[data-people-find]')!;
    expect(q2).not.toBe(q);
    expect(q2.value).toBe('小张');
    expect(document.activeElement).toBe(q2);
  });
});
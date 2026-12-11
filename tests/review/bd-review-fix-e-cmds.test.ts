/**
 * review 域「全域深审拍板后修复批」Wave1 · 命令名回归（呈报#56/R12）：
 * 六条复习命令 name 从括号式改动宾式（命令面板顺读；id 一律不动，本批不新增不改命令 id）。
 * 命名对照：跳转逾期复习 / 选择复习难度 / 复习评级：忘了·困难·一般·简单。
 *
 * 2026-12-11 起 bz 自带复习域整套由独立插件 bz review 接管：命令表保留但注册出口整组挡住，
 * 本文件改为守「六条命令不再出现在命令面板」。
 */
import { describe, it, expect, beforeEach, afterAll } from 'vitest';
import BzPlugin from '../../src/main';
import { unloadSmartCat } from '../../src/smartcat/index';
import { setApp } from '../../src/core/app';
import { setSettingsProvider } from '../../src/core/settings-provider';
import { MockVault } from '../mock-vault';
import { resetObsidianMocks } from '../mock-obsidian-entry';

// 插件加载经 onLayoutReady 触发 `void ensureSmartCat(app)`（fire-and-forget 常驻装配）。
// 文件结束时若装配链仍在 await，jsdom 拆除后会跑到 mountCatContainer 读 document →
// Unhandled Rejection；按生产卸载路径短路（竞态守卫以 initialized=false 中止装配）。
afterAll(() => { unloadSmartCat(); });

const registeredCommands: any[] = [];

function makeMockApp() {
  return {
    vault: new MockVault(),
    workspace: {
      onLayoutReady: (cb: () => void) => cb(),
      getActiveFile: () => null,
      getActiveViewOfType: () => null,
      activeEditor: null,
      on: () => ({ ref: 'ref' }),
    },
    commands: {
      addCommand: (c: any) => {
        registeredCommands.push(c);
      },
      removeCommand: () => undefined,
      listCommands: () => [],
      executeCommandById: () => undefined,
    },
    metadataCache: { getFileCache: () => null, getBacklinksForFile: () => null, on: () => ({ ref: 'ref' }) },
    fileManager: { processFrontMatter: () => Promise.resolve() },
  };
}

const EXPECTED_NAMES: Array<[string, string]> = [
  ['bz-review-overdue', '跳转逾期复习'],
  ['bz-review-rate', '选择复习难度'],
  ['bz-review-again', '复习评级：忘了'],
  ['bz-review-hard', '复习评级：困难'],
  ['bz-review-good', '复习评级：一般'],
  ['bz-review-easy', '复习评级：简单'],
];

beforeEach(async () => {
  resetObsidianMocks();
  registeredCommands.length = 0;
  document.body.innerHTML = '';
  setSettingsProvider(() => ({}) as any);
  const app = makeMockApp();
  setApp(app as any);
  const plugin: any = new BzPlugin(app as any, {} as any);
  plugin.app = app;
  plugin.loadData = async () => null;
  plugin.saveData = async () => undefined;
  await plugin.onload();
});

describe('呈报#56（R12）：六条复习命令名改动宾式', () => {
  it('六条复习命令随域退役不再注册（命令表原样保留，见 main.ts REVIEW_DOMAIN_RETIRED）', () => {
    for (const [id] of EXPECTED_NAMES) {
      const cmd = registeredCommands.find((c) => c.id === id);
      expect(cmd, `${id} 应随复习域退役不注册`).toBeUndefined();
    }
  });
});

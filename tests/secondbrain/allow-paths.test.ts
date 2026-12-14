// @vitest-environment node
/**
 * 第二大脑索引范围解析测试（ADR-0141 §3）：
 * ALLOW_PATHS = 三个盒子（无条件）∪ bz-reader 镜像目录 ∪ 白名单额外目录；白名单里的三盒条目剔除（幂等）。
 * 逗号目录串的**拆分与归一**归 core parseDirList（见 tests/core/knowledge-boxes.test.ts），
 * 本文件只测域侧的范围拼装语义。
 *
 * 2026-11-30：多了 `bz-reader/kb` 这一档（bz-reader 的划线想法镜像目录，
 * 两插件约定见 src/secondbrain/config.ts 的 READER_KB_DIR）。
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { setSettingsProvider } from '../../src/core/settings-provider';
import { READER_KB_DIR, readerRootOfDataDir, refreshReaderKbDir, resolveAllowPaths } from '../../src/secondbrain/config';

describe('resolveAllowPaths（三盒恒含 + 镜像目录 + 额外目录）', () => {
  const BOXES = ['文献盒', '卡片盒', '主题盒'];
  const set = (overrides: Record<string, unknown> = {}) =>
    setSettingsProvider(() => ({ knowledgeDirectory: '文献盒', knowledgeCardboxDirectory: '卡片盒', knowledgeTopicDirectory: '主题盒', ...overrides }) as any);

  beforeEach(() => set());
  afterEach(() => setSettingsProvider(() => ({}) as any));

  it('白名单留空：三盒 + bz-reader 镜像目录（永不为空）', () => {
    expect(resolveAllowPaths('')).toEqual([...BOXES, READER_KB_DIR]);
    expect(resolveAllowPaths(undefined)).toEqual([...BOXES, READER_KB_DIR]);
  });

  it('白名单里的三盒条目被剔除，只留真正的额外目录', () => {
    expect(resolveAllowPaths('文献盒,卡片盒,主题盒,归档/网页剪藏')).toEqual([...BOXES, READER_KB_DIR, '归档/网页剪藏']);
    expect(resolveAllowPaths('文献盒,归档/网页剪藏')).toEqual([...BOXES, READER_KB_DIR, '归档/网页剪藏']);
  });

  it('手写镜像目录进白名单不重复出现', () => {
    expect(resolveAllowPaths(`文献盒,${READER_KB_DIR}`)).toEqual([...BOXES, READER_KB_DIR]);
  });

  it('剔除是幂等的：反复解析同一值结果一致（不写回脏值也能自洽）', () => {
    const once = resolveAllowPaths('文献盒,卡片盒,主题盒,归档/网页剪藏');
    expect(resolveAllowPaths(once.join(','))).toEqual(once);
  });

  it('盒子目录改了自动跟随（白名单无需跟着改）', () => {
    set({ knowledgeCardboxDirectory: '卡片盒2', knowledgeTopicDirectory: '' });
    expect(resolveAllowPaths('文献盒')).toEqual(['文献盒', '卡片盒2', '主题盒', READER_KB_DIR]);
    // 旧卡片盒条目此时不再是「盒目录」→ 作为额外目录保留（用户显式写过就不悄悄丢）
    expect(resolveAllowPaths('卡片盒')).toEqual(['文献盒', '卡片盒2', '主题盒', READER_KB_DIR, '卡片盒']);
  });

  it('额外目录可为库内根级单文件（前缀/全等语义由向量库消费侧完成）', () => {
    expect(resolveAllowPaths('CODE/root.md')).toEqual([...BOXES, READER_KB_DIR, 'CODE/root.md']);
  });
});

describe('readerRootOfDataDir（镜像目录跟着 bz 阅读的数据根）', () => {
  it('默认目录取父级 bz-reader', () => {
    expect(readerRootOfDataDir('bz-reader/storage')).toBe('bz-reader');
  });

  it('用户自定义目录本身就是根', () => {
    expect(readerRootOfDataDir('BZ数据')).toBe('BZ数据');
    expect(readerRootOfDataDir('资料/BZ数据')).toBe('资料/BZ数据');
  });

  it('自定义目录里再套 storage 也取父级', () => {
    expect(readerRootOfDataDir('BZ数据/storage')).toBe('BZ数据');
  });

  it('空值回落默认数据目录的根', () => {
    expect(readerRootOfDataDir('')).toBe('bz-reader');
    expect(readerRootOfDataDir(undefined)).toBe('bz-reader');
  });

  it('bz 阅读切到 BZ数据 后，镜像目录与检索范围一起跟着变', async () => {
    const app = {
      plugins: { manifests: { 'bz-reader': { dir: '.obsidian/plugins/bz-reader' } } },
      vault: { adapter: { read: async () => JSON.stringify({ dataDir: 'BZ数据' }) } },
    };
    try {
      await refreshReaderKbDir(app as any);
      expect(READER_KB_DIR).toBe('BZ数据/kb');
      expect(resolveAllowPaths('')).toContain('BZ数据/kb');
    } finally {
      // 复位，别把目录状态漏给后面的用例
      const back = {
        plugins: { manifests: { 'bz-reader': { dir: '.obsidian/plugins/bz-reader' } } },
        vault: { adapter: { read: async () => JSON.stringify({ dataDir: 'bz-reader/storage' }) } },
      };
      await refreshReaderKbDir(back as any);
    }
  });
});

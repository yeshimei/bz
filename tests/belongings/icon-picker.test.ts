// @vitest-environment node
/**
 * 归物本图标选择面板（问题清单 1216）：列表来源与名称过滤纯函数。
 *
 * 列表来源：运行期 getIconIds()（已注册内置图标，权威）；异常 / 空表回落源码随包静态池。
 * 过滤：小写后按名称包含，或连字符分词后任一词词首包含；保持原顺序；空查询全量。
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { filterIconNames, listBuiltinIcons } from '../../src/belongings/icon-picker';
import { getIconIds } from 'obsidian';

const here = dirname(fileURLToPath(import.meta.url));
const POOL = resolve(here, '../../src/belongings/catalog/icon-pool.json');
const staticPool: string[] = JSON.parse(readFileSync(POOL, 'utf8')).names;

const getIconIdsMock = vi.mocked(getIconIds);

beforeEach(() => {
  getIconIdsMock.mockReset();
  getIconIdsMock.mockReturnValue([]);
});

describe('filterIconNames 名称过滤', () => {
  const names = ['Smartphone', 'laptop', 'battery-charging', 'sofa'];

  it('小写包含匹配，大小写不敏感', () => {
    expect(filterIconNames('phone', names)).toEqual(['Smartphone']);
    expect(filterIconNames('LAP', names)).toEqual(['laptop']);
  });

  it('连字符分词后任一词词首包含命中', () => {
    expect(filterIconNames('bat', names)).toEqual(['battery-charging']);
    expect(filterIconNames('char', names)).toEqual(['battery-charging']);
  });

  it('空查询 / 纯空白 → 全量，顺序保持', () => {
    expect(filterIconNames('', names)).toEqual(names);
    expect(filterIconNames('   ', names)).toEqual(names);
  });

  it('无命中 → 空数组', () => {
    expect(filterIconNames('zzz', names)).toEqual([]);
  });
});

describe('listBuiltinIcons 列表来源', () => {
  it('运行期表非空 → 规范成裸名（剥离 lucide- 前缀）、去重保序', () => {
    getIconIdsMock.mockReturnValue(['lucide-a-arrow-down', 'battery-charging', 'lucide-battery-charging', '']);
    expect(listBuiltinIcons()).toEqual(['a-arrow-down', 'battery-charging']);
  });

  it('运行期表同时含裸名与前缀名 → 归一到同一裸名，不重复', () => {
    getIconIdsMock.mockReturnValue(['sofa', 'lucide-sofa', 'watch']);
    expect(listBuiltinIcons()).toEqual(['sofa', 'watch']);
  });

  it('运行期表为空 → 回落静态图标池', () => {
    expect(listBuiltinIcons()).toEqual(staticPool);
    expect(staticPool.length).toBeGreaterThan(1000);
  });

  it('运行期接口抛错 → 回落静态图标池（面板不白屏）', () => {
    getIconIdsMock.mockImplementation(() => { throw new Error('no registry'); });
    expect(listBuiltinIcons()).toEqual(staticPool);
  });
});

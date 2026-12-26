import { describe, it, expect } from 'vitest';
import { composeMemoItem, MEMO_TITLE_MAX } from '../../src/memo/external-api';

describe('composeMemoItem（工作台速记 → bz 备忘录条目）', () => {
  it('裁掉首尾空白、截断超长标题，并补齐新条目默认字段', () => {
    const item = composeMemoItem('  买牛奶  ', '生活', 'minor', '2026-12-26 10:00:00', 'item-1');
    expect(item).toMatchObject({
      id: 'item-1',
      title: '买牛奶',
      scene: '生活',
      priority: 'minor',
      created: '2026-12-26 10:00:00',
      completed: null,
      due: null,
      notePath: null,
    });
  });

  it('标题超长按上限截断；带链接时提取 url', () => {
    const long = 'a'.repeat(MEMO_TITLE_MAX + 20);
    expect(composeMemoItem(long, '工作', 'important', 't', 'id').title).toHaveLength(MEMO_TITLE_MAX);
    const withUrl = composeMemoItem('https://example.com/a', '工作', 'minor', 't', 'id');
    expect(withUrl.url).toBe('https://example.com/a');
  });
});

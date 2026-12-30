import { describe, expect, it } from 'vitest';
import BzPlugin from '../src/main';

describe('bzApi v2 通用门面', () => {
  it('暴露动作清单并诚实拒绝未知动作', async () => {
    const plugin = new BzPlugin({} as never, {} as never);
    expect(plugin.bzApi.version).toBe(2);
    expect(plugin.bzApi.manifest()).toContain('command');
    expect(plugin.bzApi.manifest()).toContain('memo.add');
    const res = await plugin.bzApi.invoke('no-such-action', {});
    expect(res.ok).toBe(false);
  });
});
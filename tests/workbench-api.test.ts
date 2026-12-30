import { describe, expect, it, vi } from 'vitest';
import BzPlugin from '../src/main';
import { setApp } from '../src/core/app';

describe('bzApi v2 通用门面', () => {
  it('暴露动作清单并诚实拒绝未知动作', async () => {
    const plugin = new BzPlugin({} as never, {} as never);
    expect(plugin.bzApi.version).toBe(2);
    expect(plugin.bzApi.manifest()).toContain('command');
    expect(plugin.bzApi.manifest()).toContain('memo.add');
    const res = await plugin.bzApi.invoke('no-such-action', {});
    expect(res.ok).toBe(false);
  });

  it('commands 只列自有 bz- 命令，command 拒绝跨插件命令', () => {
    const exec = vi.fn(() => true);
    setApp({
      commands: {
        commands: {
          a: { id: 'bz-1', name: '一' },
          b: { id: 'bz-reader:open', name: '阅读器打开' },
          c: { id: 'bz-memo-open', name: '备忘录' },
        },
        executeCommandById: exec,
      },
    } as never);
    const plugin = new BzPlugin({} as never, {} as never);
    expect(plugin.bzApi.commands().map((c) => c.id)).toEqual(['bz-1', 'bz-memo-open']);
    expect(plugin.bzApi.command('memo-open')).toBe(true);
    expect(exec).toHaveBeenLastCalledWith('bz-memo-open');
    expect(plugin.bzApi.command('bz-reader:open')).toBe(false);
    expect(plugin.bzApi.command('bz:open')).toBe(false);
    expect(exec).not.toHaveBeenCalledWith('bz-reader:open');
  });
});
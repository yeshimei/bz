// @vitest-environment node
/**
 * 图标选择面板海报皮守卫（问题清单 1216 第 2 条）。
 *
 * 真机旧图（桌面 03/04、移动 10/11）样式混乱：面板掉回通用圆角灰卡、无可见标题、
 * 搜索行在纵向 flex 里被 flex:1 拉成巨大空白、图标名 break-all 逐字硬断、网格底部被裁。
 * 守卫断言域样式表里海报皮 / 标题 / 搜索不拉伸 / 名称换行 / 网格内部滚动五条规则在位；
 * 修复前必红：这些规则尚不存在。
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const css = readFileSync(fileURLToPath(new URL('../../src/belongings/styles.css', import.meta.url)), 'utf8');
const ts = readFileSync(fileURLToPath(new URL('../../src/belongings/icon-picker.ts', import.meta.url)), 'utf8');

function rule(pattern: RegExp): string | null {
  const m = css.match(pattern);
  return m ? m[0] : null;
}

describe('图标选择面板海报皮', () => {
  it('面板壳挂海报皮：纸面底 + 2px 墨框 + 方角 + 硬偏移阴影（同源 .bz-bel-form）', () => {
    const skin = rule(/\.bz-overlay-popup\.bz-bel-iconpicker\s*\{[^}]*\}/);
    expect(skin, '存在 .bz-overlay-popup.bz-bel-iconpicker 海报皮规则').not.toBeNull();
    expect(skin!).toContain('background: var(--bz-bel-paper)');
    expect(skin!).toContain('border: 2px solid var(--bz-bel-ink)');
    expect(skin!).toContain('border-radius: 0');
    expect(skin!).toContain('box-shadow: 10px 10px 0 var(--bz-bel-shadow-strong)');
  });

  it('面板内可见标题：标题元素渲染，规则同源 .bz-bel-form-title 字号档', () => {
    expect(ts).toContain('bz-bel-iconpicker-title');
    const title = rule(/\.bz-bel-iconpicker-title\s*\{[^}]*\}/);
    expect(title, '存在 .bz-bel-iconpicker-title 标题规则').not.toBeNull();
    expect(title!).toContain('font-size: 22px');
    expect(title!).toContain('font-weight: 800');
    expect(title!).toContain('border-bottom: 4px solid var(--bz-bel-ink)');
  });

  it('搜索行不被纵向拉伸：作用域内 .bz-search 取消 flex:1（flex: 0 0 auto / none）', () => {
    const search = rule(/\.bz-bel-iconpicker-body \.bz-search\s*\{[^}]*\}/);
    expect(search, '存在面板作用域 .bz-search 规则').not.toBeNull();
    expect(/flex:\s*(0 0 auto|none)/.test(search!)).toBe(true);
    expect(search!).not.toContain('flex: 1');
  });

  it('搜索框输入控件覆盖宿主 input[type=text] 默认样式：海报墨框、控件高度、8px 圆角与左右让位', () => {
    const input = rule(/\.bz-bel-iconpicker-body \.bz-search input\.bz-input\s*\{[^}]*\}/);
    expect(input, '存在高特异性的面板搜索输入框规则').not.toBeNull();
    expect(input!).toContain('height: var(--bz-control-h)');
    expect(input!).toContain('border: 1px solid var(--bz-bel-ink)');
    expect(input!).toContain('border-radius: var(--bz-radius-sm)');
    expect(input!).toContain('padding: 0 26px 0 30px');
    expect(input!).toContain('background: transparent');
  });

  it('图标名不再 break-all 硬断：改用 overflow-wrap: anywhere 在词/连字符边界换行', () => {
    const name = rule(/\.bz-bel-iconpicker-name\s*\{[^}]*\}/);
    expect(name, '存在 .bz-bel-iconpicker-name 规则').not.toBeNull();
    expect(name!).not.toContain('word-break: break-all');
    expect(name!).toContain('overflow-wrap: anywhere');
  });

  it('网格内部滚动：min-height: 0 + overflow-y: auto，底部不被弹窗级滚动裁掉', () => {
    const grid = rule(/\.bz-bel-iconpicker-grid\s*\{[^}]*\}/);
    expect(grid, '存在 .bz-bel-iconpicker-grid 规则').not.toBeNull();
    expect(grid!).toContain('min-height: 0');
    expect(grid!).toContain('overflow-y: auto');
  });
});

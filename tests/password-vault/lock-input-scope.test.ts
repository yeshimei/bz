// @vitest-environment node
/**
 * 2026-12-13 真机：密码本首设面板 UI 混乱的防回潮守卫。
 *
 * 事由：密码本首次设置主密码走「内联」的共用首设屏（uiSetupScreen inline），挂在
 * 密码本解锁层 .bz-password-vault-lock 里；该层按元素刷的 `.bz-password-vault-lock input`
 * （宽 min(280px,80%)、文字居中、域字号、域内边距）连首设屏的输入框与勾选框一起命中，
 * 比特异性压过共用组件 .bz-su-input 的单类规则——输入框被压窄居中、勾选框被拉成长条、
 * 状态提示飘出框外。域样式在聚合产物里又排在 core 之后，光靠顺序救不回来。
 *
 * 两条防线（任一缺口即红）：
 * 1) 解锁层只许锚自己的 .bz-lockscreen-input，不得按 input 元素刷；
 * 2) 首设屏观感元素（输入框 / 副题 / 风险段 / 勾选框）挂 .bz-su 根类，压过宿主
 *    input[type='text'] 与域基线这类 (0,1,1) 级规则。
 * 样式断言读源文件文本（jsdom 不解析 css 文件；先例 ui-scrollbar.test.ts）。
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const repo = (p: string) => readFileSync(join(process.cwd(), p), 'utf8');

describe('密码本首设面板：宿主元素级 input 规则不得溢出到共用首设屏', () => {
  it('解锁层输入框规则只锚 .bz-lockscreen-input，不再按 input 元素刷', () => {
    const css = repo('src/password-vault/styles.css');
    const bare = css.match(/\.bz-password-vault-lock\s+input\s*[,{]/g) ?? [];
    expect(bare, '裸 .bz-password-vault-lock input 会把共用首设屏的输入框/勾选框一起刷坏').toEqual([]);
    expect(css, '解锁屏自己的输入框样式（宽度/居中/字号/内边距）不能丢').toMatch(
      /\.bz-password-vault-lock \.bz-lockscreen-input\s*\{/,
    );
  });

  it('首设屏观感元素挂 .bz-su 根类（压过宿主与域基线的单类规则）', () => {
    const css = repo('src/core/ui/components.css');
    for (const sel of [
      '.bz-su .bz-su-input',
      '.bz-su .bz-su-input::placeholder',
      '.bz-su .bz-su-input:focus',
      '.bz-su .bz-su-control .bz-su-input',
      '.bz-su .bz-su-control.is-bad .bz-su-input',
      '.bz-su .bz-su-sub',
      '.bz-su .bz-su-sub b',
      '.bz-su .bz-su-warn p',
      '.bz-su .bz-su-warn p b',
      '.bz-su .bz-su-ack input',
    ]) {
      const pattern = sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      expect(css, `缺 ${sel} 规则（首设屏会被宿主/域样式串味）`).toMatch(new RegExp(pattern + '\\s*[,{]'));
    }
    // 单类裸规则会与宿主 input[type='text'] (0,1,1) 打平/打输，不许回潮
    expect(css, '不许再出现单类 .bz-su-input 规则').not.toMatch(/(^|\n)\.bz-su-input\s*\{/);
    // 勾选框恒 15px 见方：内边距吃进 border-box 会把它撑大，圆角吃域输入框会变圆点
    const ack = css.match(/\.bz-su \.bz-su-ack input\s*\{[^}]*\}/)?.[0] ?? '';
    expect(ack).toContain('padding: 0');
    expect(ack).toContain('box-sizing: border-box');
  });
});

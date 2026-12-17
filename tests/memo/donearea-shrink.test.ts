// @vitest-environment node
/**
 * 已完成折叠区高度守卫（2026-12-17 QQ 群反馈）：
 * `.bz-memo-donearea` 是 `.bz-memo-content` 纵向 flex 滚动容器的子项，默认 flex-shrink:1
 * 叠加 overflow:hidden 会在未完成条目撑满面板时被压成 0 高，已完成卡片全部被裁掉、
 * 外层也撑不出滚动高度。纯布局缺陷，jsdom 算不出高度，用样式规则守卫钉住。
 */
import fs from 'node:fs';
import path from 'node:path';
import { it, expect } from 'vitest';

const css = fs.readFileSync(path.join(process.cwd(), 'src/memo/styles.css'), 'utf8');

it('.bz-memo-donearea 不允许被纵向 flex 容器压缩（flex-shrink: 0）', () => {
  const match = css.match(/\.bz-memo-donearea\s*\{([^}]*)\}/);
  expect(match, '缺少 .bz-memo-donearea 规则').not.toBeNull();
  const body = match![1];
  expect(body).toMatch(/display:\s*grid/);
  expect(body).toMatch(/overflow:\s*hidden/);
  expect(body).toMatch(/flex-shrink:\s*0/);
});
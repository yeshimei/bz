// @vitest-environment node
/**
 * 窄列排版回归（2026-12-10 QQ 群反馈「今天的痕迹」）：
 *  - 空态文案不写死 <br>：窄列里硬换行再叠自动折行，破折号/半句被甩到独立一行；
 *  - 空态左缩进让开轨道虚线、行高收一档（原来 24px 6px / line-height 2，窄列里又贴线又松散）；
 *  - 时刻列宽度与条目缩进按列宽 clamp：234px 列里 42px + 24px + 16px gap 会吃掉一半正文宽度；
 *  - 时刻字形中线对齐圆点（11px 等宽数字在 1.6 行框里偏上，padding-top 2px 时高出一截）；
 *  - 正文允许 anywhere 断行 + 容器 overflow-x 兜底，长英文串不横向溢出被卡片圆角切掉。
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { flowHtml } from '../../src/home/layouts/river/render';
import { DEFAULT_TIMELINE_FILTER } from '../../src/home/shared';
import { ev, river } from './river-fixture';

const repoCss = (): string => readFileSync(resolve(process.cwd(), 'src/home/styles.css'), 'utf8');

const emptyHtml = (): string => flowHtml(river([]), '2026-09-10', { filter: DEFAULT_TIMELINE_FILTER });
const filteredHtml = (): string =>
  flowHtml(river([ev('新增备忘录『甲』', '11:03', 'progress')]), '2026-09-11', {
    filter: { ...DEFAULT_TIMELINE_FILTER, progress: false },
  });

describe('时间线窄列排版（2026-12-10 反馈）', () => {
  it('空态文案不写死 <br>（两种空态都交给容器自然折行）', () => {
    expect(emptyHtml()).toContain('这一天还没有留下痕迹');
    expect(emptyHtml()).not.toContain('<br>');
    expect(filteredHtml()).toContain('内容过滤');
    expect(filteredHtml()).not.toContain('<br>');
  });

  it('空态样式：左缩进让开轨道虚线、行高收到 1.8 档、长串可断', () => {
    const css = repoCss();
    // 左缩进是本次关键值（6 → 16 → 32px，作者看真机后要求加倍）：文字要离开 left:9px 的虚线轨道
    expect(/\.bz-home-flow-empty \{[^}]*padding: 24px 12px 24px 32px/.test(css)).toBe(true);
    expect(/\.bz-home-flow-empty \{[^}]*line-height: 1\.85/.test(css)).toBe(true);
    expect(/\.bz-home-flow-empty \{[^}]*overflow-wrap: anywhere/.test(css)).toBe(true);
  });

  it('时刻列宽度与条目缩进按列宽 clamp（窄列把宽度让给正文）', () => {
    const css = repoCss();
    expect(/\.bz-home-ev \{[^}]*padding: 9px 0 9px clamp\(/.test(css)).toBe(true);
    expect(/\.bz-home-ev-tm \{[^}]*width: clamp\(/.test(css)).toBe(true);
  });

  it('时刻字形中线对齐圆点：padding-top 5px（2px 时数字比圆点高一截）', () => {
    expect(/\.bz-home-ev-tm \{[^}]*padding-top: 5px/.test(repoCss())).toBe(true);
  });

  it('正文长串可断 + 容器 overflow-x 兜底（不被卡片圆角横向切掉）', () => {
    const css = repoCss();
    expect(/\.bz-home-ev-tx \{[^}]*overflow-wrap: anywhere/.test(css)).toBe(true);
    expect(/\.bz-home-flow \{[^}]*overflow-x: hidden/.test(css)).toBe(true);
  });

  it('时间线列不做 CSS 容器：否则移动档 @container(≤768) 会把三栏窄列误判成手机版', () => {
    // 2026-12-10 踩过的坑：给 .bz-home-flow 加 container-type 后整套字号变 1.5 倍。
    // 这里是负断言、结构大改时可能空转；真判据在「移动档断点是否仍以面板为容器」，
    // 改这条规则时请连同 205 行附近的 @container 块一起看。
    expect(/\.bz-home-flow \{[^}]*container-type/.test(repoCss())).toBe(false);
  });
});

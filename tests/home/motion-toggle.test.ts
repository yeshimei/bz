/**
 * 首页「关闭动效」总闸（2026-12-10 小红书反馈）：
 *  - 默认不关=动效照旧；
 *  - 打开开关后周历弹跳这类即时动效不再启动；
 *  - 已经挂上的卡片倾斜立即落平、光泽层隐藏（设置页开着、首页在下面也不会继续晃）。
 */
import { afterEach, describe, expect, it } from 'vitest';
import { motionPanelIn, motionWeekPop, setHomeMotionDisabled } from '../../src/home/motion';

afterEach(() => {
  setHomeMotionDisabled(false);
  document.body.innerHTML = '';
});

describe('首页关闭动效总闸', () => {
  it('默认保留动效：周历弹跳照旧加类', () => {
    const el = document.createElement('div');
    setHomeMotionDisabled(false);
    motionWeekPop(el);
    expect(el.classList.contains('bz-hm-wkpop')).toBe(true);
  });

  it('打开关闭动效：周历弹跳不再启动', () => {
    const el = document.createElement('div');
    setHomeMotionDisabled(true);
    motionWeekPop(el);
    expect(el.classList.contains('bz-hm-wkpop')).toBe(false);
  });

  it('打开关闭动效：重开清掉退场钉在遮罩上的 opacity:0', () => {
    const overlay = document.createElement('div');
    overlay.className = 'bz-home-overlay';
    overlay.innerHTML = '<div class="bz-home-panel"></div>';
    overlay.style.opacity = '0';
    setHomeMotionDisabled(true);
    motionPanelIn(overlay, true);
    expect(overlay.style.opacity).toBe('');
  });

  it('打开关闭动效：已挂的卡片倾斜立刻落平、光泽层隐藏', () => {
    const panel = document.createElement('div');
    panel.className = 'bz-home-panel';
    const card = document.createElement('div');
    card.className = 'bz-home-pr bz-hm-tilt';
    card.dataset.hmTilt = '1';
    card.innerHTML = '<i class="bz-hm-glare"></i>';
    panel.appendChild(card);
    document.body.appendChild(panel);

    setHomeMotionDisabled(true);

    const glare = card.querySelector<HTMLElement>('.bz-hm-glare');
    expect(card.classList.contains('bz-hm-tilt')).toBe(false);
    expect(card.dataset.hmTilt).toBe('1'); // 监听已绑过，重开只补视觉层，不重复挂
    expect(card.style.transform).toBe('');
    expect(glare).not.toBeNull();
    expect(glare!.style.opacity).toBe('0');
  });
});

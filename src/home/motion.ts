/**
 * 首页动效层（2026-09-22 快速原型批，用户命题：在原 UI 上做同量级复杂动画，布局零改动）。
 *
 * 原则：
 *  - **只动表现，不动布局**——注入件（河面 SVG / 迸光画布 / 光泽层）全部绝对定位、
 *    不吃事件、不参与排版；入场用 transform/opacity/filter，几何从不改写。
 *  - 台账对齐 cinema/motion.ts（issue 400 口径）：fast 160 / move 200 / base 280 /
 *    impulse 740，接力 30ms；揭示用 out 曲线，位移用 move 曲线。
 *  - reduced-motion（评审期口径）：默认**无视**系统设置放完整动画——用户系统开着
 *    「减少动态效果」时按正式口径直达终态，评审者将什么都看不到（2026-09-23 实例）。
 *    ?rm=1 显式模拟 RM。jsdom / 无 matchMedia 环境按非 RM 走，无 WAAPI 时直达终态，
 *    域内测试零感知。正式版要不要让步系统 RM（放缓不减义）= 待拍板项。
 *  - 与渲染纯层解耦：render.ts markup 一字不改；本层只在 ui.ts 生命周期挂点被调用。
 */

/* ================= 台账与口径 ================= */

const M = { fast: 160, move: 200, base: 280, impulse: 740 } as const;
const E = {
  out: 'cubic-bezier(.22,.82,.3,1)',
  move: 'cubic-bezier(.34,.06,.16,1)',
} as const;
const STAG = 30;

/** 用户设置的总闸（首页设置 → 外观 → 关闭动效）：关掉后所有编排直达终态。
 *  与 ?rm=1 同一条 reduced() 判据，各出口不必各记一份。 */
let motionDisabledByUser = false;

/** 首页每次打开时按设置刷新总闸（默认 false = 保留动效） */
export function setHomeMotionDisabled(disabled: boolean): void {
  motionDisabledByUser = disabled;
  if (typeof document === 'undefined') return;
  if (!disabled) {
    // 从「关」拨回「开」：重开时 render 可能走缓存快路、不重跑编排，这里把预告卡倾斜补挂回去
    const panel = document.querySelector<HTMLElement>('.bz-home-panel');
    if (panel) bindNextTilt(panel.querySelector<HTMLElement>('[data-home-next]'), panel.clientWidth <= 768);
    return;
  }
  cancelPending(); // 已排队的入场/揭出立刻作废，避免关掉后还从半空里冒出来
  for (const overlay of [...parallax.keys()]) stopParallax(overlay);
  for (const [canvas, sparks] of [...sparkPools.entries()]) {
    sparks.length = 0;
    if (!sparks.length) sparkPools.delete(canvas);
  }
  // 已经挂上的卡片倾斜与光泽层一并安静下来（设置页开着、首页在下面时也立即停）
  // 监听与数据集保留：重开恢复时只补视觉层，不重复挂 pointermove
  document.querySelectorAll<HTMLElement>('.bz-home-panel .bz-hm-tilt').forEach((card) => {
    card.classList.remove('bz-hm-tilt');
    card.style.transform = '';
    const glare = card.querySelector<HTMLElement>(':scope > .bz-hm-glare');
    if (glare) glare.style.opacity = '0';
  });
  // 入场中被打断的彩点 / 周历弹跳也一并落回稳态，别停在半截动画上
  document.querySelectorAll<HTMLElement>('.bz-home-panel .bz-hm-ign')
    .forEach((el) => el.classList.remove('bz-hm-ign'));
  document.querySelectorAll<HTMLElement>('.bz-home-panel .bz-hm-wkpop')
    .forEach((el) => el.classList.remove('bz-hm-wkpop'));
  document.querySelectorAll<HTMLElement>('.bz-home-panel .bz-hm-rv-base.bz-hm-flowing')
    .forEach((base) => base.classList.remove('bz-hm-flowing'));
}

/** 评审模拟 RM（?rm=1）或用户关掉动效：直达终态。 */
function reduced(): boolean {
  if (motionDisabledByUser) return true;
  try { return typeof location !== 'undefined' && location.search.includes('rm=1'); }
  catch { return false; }
}
function canHover(): boolean {
  try { return typeof matchMedia === 'function' && matchMedia('(hover: hover)').matches; }
  catch { return false; }
}

/** 安全 WAAPI：?rm=1 时直达终态（落最后一帧）；否则真实演出，宿主不支持也落终态 */
function waapi(el: HTMLElement, frames: Keyframe[], opts: KeyframeAnimationOptions): Animation | null {
  if (!el || reduced() || typeof el.animate !== 'function') {
    const last = frames[frames.length - 1];
    if (el && last) for (const k of Object.keys(last)) {
      if (k === 'offset') continue;
      try { (el.style as unknown as Record<string, string>)[k] = String((last as Record<string, unknown>)[k]); } catch { /* 不可内联属性忽略 */ }
    }
    return null;
  }
  try { return el.animate(frames, opts); } catch { return null; }
}
/** rAF 补间 */
function tween(dur: number, step: (v: number) => void, ease: (t: number) => number = (t) => 1 - Math.pow(1 - t, 3)): void {
  const t0 = performance.now();
  const tick = (now: number): void => {
    const p = Math.min(1, (now - t0) / dur);
    step(ease(p));
    if (p < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
const easeOutQuart = (t: number): number => 1 - Math.pow(1 - t, 4);

/** 延时调度（面板级取消，防快速刷新时编排叠加） */
const timers = new Set<ReturnType<typeof setTimeout>>();
function after(ms: number, fn: () => void): void {
  const id = setTimeout(() => { timers.delete(id); fn(); }, ms);
  timers.add(id);
}
function cancelPending(): void {
  timers.forEach(clearTimeout); timers.clear();
}

/* ================= 面板壳：开 / 关 ================= */

/** 退场动画的 id（motionPanelIn 按 id 撤残留，不误伤面板上的 CSS 动画）；
    遮罩淡出独立 id（2026-09-23 修复：关面板时遮罩同步淡出，消灭「黑幕滞留一拍再硬切」的闪烁感） */
const EXIT_ANIM_ID = 'bz-home-panel-exit';
const EXIT_MASK_ANIM_ID = 'bz-home-mask-exit';

/** 撤掉指定 id 的残留动画（getAnimations 不可用的宿主安全跳过） */
function cancelAnimsBy(el: HTMLElement, ids: string[]): void {
  if (typeof el.getAnimations !== 'function') return;
  for (const a of el.getAnimations()) {
    if (ids.includes(a.id)) { try { a.cancel(); } catch { /* 已结束 */ } }
  }
}

export function motionPanelIn(overlay: HTMLElement, reopen: boolean): void {
  const panel = overlay.querySelector<HTMLElement>('.bz-home-panel');
  if (!panel) return;
  overlay.style.opacity = ''; // 关动效时退场走 waapi 终态，会把 opacity:0 钉在遮罩内联上
  panel.style.opacity = ''; panel.style.transform = ''; panel.style.filter = ''; // 清 RM 内联残留
  // 撤退场残留：上次退场的 fill:forwards 会把 opacity:0 钉在动画层（内联样式清不掉）——
  // 不撤则「关→再开」入场播完自移除后，面板重新落回钉住的透明（整屏不可见但可点）
  cancelAnimsBy(panel, [EXIT_ANIM_ID]);
  cancelAnimsBy(overlay, [EXIT_MASK_ANIM_ID]); // 遮罩退场残留同撤（不动内联，入场动画自己收口）
  waapi(panel,
    [{ opacity: 0, transform: 'translateY(14px) scale(.985)', filter: 'blur(8px)' },
     { opacity: 1, transform: 'none', filter: 'blur(0px)' }],
    { duration: reopen ? 300 : 480, easing: E.out });
  bindParallax(overlay);
}

/**
 * 关闭 = 先演 240ms 退场再交还 display:none（done 由调用方收口）。
 * 退场期间被重开（showOverlay 已把 display 拉回）：done 里判 H 侧可见位，不抢。
 * 宿主不支持 WAAPI（测试 / 老宿主）：同步收口，绝不让 display:none 晚到。
 */
export function motionPanelOut(overlay: HTMLElement, done: () => void): void {
  const panel = overlay.querySelector<HTMLElement>('.bz-home-panel');
  stopParallax(overlay);
  if (!panel) { done(); return; }
  let finished = false;
  let maskAnim: Animation | null = null;
  const finish = (): void => {
    if (finished) return;
    finished = true;
    // 面板收口后撤掉退场动画：fill:forwards 钉住的 opacity:0 不得活到下一次打开
    try { if (a && a.playState !== 'idle') a.cancel(); } catch { /* 已收口忽略 */ }
    try { if (maskAnim && maskAnim.playState !== 'idle') maskAnim.cancel(); } catch { /* 已收口忽略 */ }
    done();
  };
  const a = waapi(panel,
    [{ opacity: 1, transform: 'none', filter: 'blur(0px)' },
     { opacity: 0, transform: 'translateY(10px) scale(.985)', filter: 'blur(6px)' }],
    { duration: M.move + 40, easing: E.out, fill: 'forwards', id: EXIT_ANIM_ID });
  // 遮罩同步淡出（2026-09-23 修复）：面板淡出期间遮罩恒黑滞留一拍、随后 display:none 硬切，
  // 用户感知「遮罩等一下才关 + 闪一下」——让遮罩与面板同一时长一起淡出即可消除
  maskAnim = waapi(overlay, [{ opacity: 1 }, { opacity: 0 }],
    { duration: M.move + 40, easing: E.out, id: EXIT_MASK_ANIM_ID });
  if (!a) { finish(); return; }
  a.finished.then(finish).catch(finish);
  after(M.move + 200, finish); // 兜底：动画事件丢失也不能卡住关闭
}

/* ================= 渲染完成：首屏编排 / 刷新静默 ================= */

export function motionRendered(overlay: HTMLElement, boot: boolean): void {
  cancelPending(); // 新渲染覆盖旧编排（对齐 cinema clearSoftRender 口径）
  const panel = overlay.querySelector<HTMLElement>('.bz-home-panel');
  if (!panel) return;
  const narrow = panel.clientWidth > 0 && panel.clientWidth <= 768;
  const week = overlay.querySelector<HTMLElement>('[data-home-week]');
  const entries = overlay.querySelector<HTMLElement>('[data-home-entries]');
  const flow = overlay.querySelector<HTMLElement>('[data-home-flow]');
  const next = overlay.querySelector<HTMLElement>('[data-home-next]');
  // 预告卡倾斜/光泽 = **绑定件**，不是编排：静默档也得挂（详见 bindNextTilt 注释）
  bindNextTilt(next, narrow);
  if (!boot) {
    // 后台刷新（keepHome 落地等）：整屏不闪；河道静默补挂（innerHTML 重建会冲掉注入件）
    // 关掉动效时不注入河道，留住 render 自带的静态虚线，避免一截实线一截空档
    if (flow && !reduced()) { const tl = flow.querySelector<HTMLElement>('.bz-home-timeline'); if (tl) ensureRiver(tl, false); }
    return;
  }
  if (reduced()) return; // 评审模拟 RM：内容已由 render 直接落终态，零编排

  /* —— 周历：3D 翻落接力 —— */
  if (week) {
    const cells = [...week.querySelectorAll<HTMLElement>('.bz-home-wk')];
    cells.forEach((el, i) => {
      after(140 + i * 46, () => {
        waapi(el,
          [{ opacity: 0, transform: 'rotateX(-64deg) translateY(6px)' },
           { opacity: 1, transform: 'none' }],
          { duration: 560, easing: E.out, fill: 'backwards' });
      });
    });
    const sel = cells.find((c) => c.classList.contains('bz-home-wk--sel'));
    if (sel) after(620, () => popBar(sel));
  }

  /* —— 入口行：涟漪上浮（30ms 接力，前 14 行，其余直达）—— */
  if (entries) {
    const rows = [...entries.querySelectorAll<HTMLElement>('.bz-home-erow')];
    rows.forEach((el, i) => {
      if (i >= 14) return;
      after(260 + i * STAG, () => {
        waapi(el,
          [{ opacity: 0, transform: 'translateY(8px)', filter: 'blur(4px)' },
           { opacity: 1, transform: 'none', filter: 'blur(0px)' }],
          { duration: M.base, easing: E.out, fill: 'backwards' });
      });
    });
  }

  /* —— 时间线：河道描线 + 事件接力揭出 —— */
  if (flow) {
    const tl = flow.querySelector<HTMLElement>('.bz-home-timeline');
    if (tl) {
      after(300, () => ensureRiver(tl, true));
      revealEvents(tl, { base: 460, stagger: 100, cap: 12 });
    }
    const empty = flow.querySelector<HTMLElement>('.bz-home-flow-empty');
    if (empty) waapi(empty, [{ opacity: 0 }, { opacity: 1 }], { duration: M.base, easing: E.out, fill: 'backwards' });
  }

  /* —— 明天预告：clip 展开 +（桌面）倾斜光泽 —— */
  if (next) {
    const head = next.querySelector<HTMLElement>('.bz-home-sec-t');
    if (head) waapi(head, [{ opacity: 0, transform: 'translateY(5px)' }, { opacity: 1, transform: 'none' }],
      { duration: M.base, easing: E.out, fill: 'backwards' });
    next.querySelectorAll<HTMLElement>('.bz-home-pr').forEach((el, i) => {
      after(640 + i * 90, () => {
        waapi(el,
          [{ opacity: 0, clipPath: 'inset(0 0 100% 0)', transform: 'translateY(7px)' },
           { opacity: 1, clipPath: 'inset(0 0 -8% 0)', transform: 'none' }],
          { duration: M.base + 120, easing: E.out, fill: 'backwards' });
      });
    });
  }
}

/**
 * 明天预告卡的 3D 倾斜 + 跟手光泽：**绑定件**（往卡里注入 .bz-hm-glare + 挂 pointermove），
 * 不是首屏编排。
 *
 * 坑（2026-09-23 用户报「BZ 与原型动效不一样」）：`renderAll` 每次全量重写
 * `[data-home-next]` 的 innerHTML（ui.ts:514），`.bz-home-pr` 元素是全新的——注入的光泽层
 * 与监听随旧元素一起没了。而 bindTilt 原先只挂在 boot 档、静默档（上面 `!boot` 早退分支）
 * 不挂，于是：**插件里关闭再打开（showOverlay → refreshRiverAndRender）就没动效了**；
 * 原型壳每次都是首屏渲染，永远看得到 → 两侧表现不一致。
 *
 * 挂在 boot 判据之外，两个档位都走这一处：静默档本来就不闪（bindTilt 自身不产生动画，
 * 只加类 + 注入 opacity:0 的光泽层），且 bindTilt 有 `dataset.hmTilt` 守卫、重复调用幂等。
 * RM 下仍不挂（评审模拟 RM 的零编排口径）。
 */
function bindNextTilt(next: HTMLElement | null, narrow: boolean): void {
  if (!next || reduced() || narrow || !canHover()) return;
  next.querySelectorAll<HTMLElement>('.bz-home-pr').forEach(bindTilt);
}

/* ================= 周历切天：旧河退场 → 重写 → 新河揭出 ================= */

/** 重写闭包由 ui.ts 提供（innerHTML 单源不动）；本函数只包退场/揭出的节奏 */
export function motionDaySwitch(flow: HTMLElement, rewrite: () => void): void {
  const tl = flow.querySelector<HTMLElement>('.bz-home-timeline');
  if (reduced() || !tl) { rewrite(); return; }
  const out = waapi(tl,
    [{ opacity: 1, transform: 'none', filter: 'blur(0px)' },
     { opacity: 0, transform: 'translateY(-6px)', filter: 'blur(4px)' }],
    { duration: M.fast + 20, easing: E.out, fill: 'forwards' });
  if (!out) { rewrite(); return; } // 无动画宿主：同步重写，内容绝不满天飞
  after(M.fast + 30, () => {
    rewrite();
    const nt = flow.querySelector<HTMLElement>('.bz-home-timeline');
    if (nt) {
      ensureRiver(nt, true);
      revealEvents(nt, { base: 40, stagger: 70, cap: 12 });
    } else {
      const empty = flow.querySelector<HTMLElement>('.bz-home-flow-empty');
      if (empty) waapi(empty, [{ opacity: 0 }, { opacity: 1 }], { duration: M.base, easing: E.out, fill: 'backwards' });
    }
  });
}

/** 选中格彩条弹跳（切天 / 首屏落到选中日） */
export function motionWeekPop(wk: HTMLElement): void {
  if (reduced()) return;
  wk.classList.remove('bz-hm-wkpop');
  void wk.offsetWidth; // 重启动画
  wk.classList.add('bz-hm-wkpop');
}
function popBar(wk: HTMLElement): void { motionWeekPop(wk); }

/* ================= 事件揭出：彩点点亮 + 迸光 + 卡片上浮 ================= */

const SPARK_FALLBACK: Record<string, string> = { ok: '#2f9e5f', warn: '#d98a1f', hot: '#c74a2c' };

/** 圆点锚（::before 的 left/top 随字号档变化）；伪元素读取在测试宿主可能不可用，兜基础档 */
function beforeAnchor(li: HTMLElement): { left: number; top: number } {
  try {
    const cs = getComputedStyle(li, '::before');
    return { left: parseFloat(cs.left) || 6, top: parseFloat(cs.top) || 17 };
  } catch { return { left: 6, top: 17 }; }
}

function sparkColor(tl: HTMLElement, li: HTMLElement): string {
  const key = li.classList.contains('bz-home-ev--hot') ? '--h-red'
    : li.classList.contains('bz-home-ev--warn') ? '--h-amber' : '--h-ok';
  try {
    const v = getComputedStyle(tl).getPropertyValue(key).trim();
    if (v) return v;
  } catch { /* 测试宿主无 computedStyle 时走兜底色 */ }
  return SPARK_FALLBACK[key === '--h-red' ? 'hot' : key === '--h-amber' ? 'warn' : 'ok'];
}

function revealEvents(
  tl: HTMLElement,
  opts: { base: number; stagger: number; cap: number },
): void {
  const lis = [...tl.querySelectorAll<HTMLElement>('.bz-home-ev')];
  lis.forEach((li, i) => {
    const delay = opts.base + Math.min(i, opts.cap) * opts.stagger;
    li.style.willChange = 'transform,filter,opacity';
    after(delay, () => {
      waapi(li,
        [{ opacity: 0, transform: 'translateY(10px)', filter: 'blur(5px)' },
         { opacity: 1, transform: 'none', filter: 'blur(0px)' }],
        { duration: M.base + 140, easing: E.out, fill: 'backwards' });
      li.classList.add('bz-hm-ign');
      after(620, () => li.classList.remove('bz-hm-ign'));
      after(120, () => {
        const a = beforeAnchor(li);
        const r = li.getBoundingClientRect(), tr = tl.getBoundingClientRect();
        burst(tl, r.left - tr.left + a.left + 4, r.top - tr.top + a.top + 4, sparkColor(tl, li));
      });
    });
  });
  // ✦ 规则点评晚一拍浮现（AI 语汇：先事，后评）
  lis.forEach((li, i) => {
    const note = li.querySelector<HTMLElement>('.bz-home-ev-note');
    if (!note) return;
    after(opts.base + Math.min(i, opts.cap) * opts.stagger + 240, () => {
      waapi(note, [{ opacity: 0, transform: 'translateY(4px)' }, { opacity: 1, transform: 'none' }],
        { duration: M.base, easing: E.out, fill: 'backwards' });
    });
  });
}

/* ================= 河道：SVG 描线 + 虚线常流（替换 ::before 的视觉，几何同位） ================= */

/**
 * 几何取自事件行的圆点锚（::before left/top 随字号档变化，现算）；
 * 纵向轻微摆幅的贝塞尔串 = 「河」，描完后虚线沿流向缓动（河是活的）。
 * .has-river 同步隐掉原生 ::before 虚线——视觉同位替换，不改任何几何。
 */
function ensureRiver(tl: HTMLElement, animate: boolean): void {
  const lis = [...tl.querySelectorAll<HTMLElement>('.bz-home-ev')];
  let svg = tl.querySelector<SVGSVGElement>(':scope > .bz-hm-river');
  if (!lis.length) { svg?.remove(); tl.classList.remove('has-river'); return; }
  const w = tl.scrollWidth, h = tl.scrollHeight;
  if (w < 10 || h < 10) return;
  if (!svg) {
    svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.classList.add('bz-hm-river');
    svg.innerHTML = '<defs></defs>'
      + '<mask id="bz-hm-rv-mask" maskUnits="userSpaceOnUse"><path class="bz-hm-rv-reveal" fill="none" stroke="#fff" stroke-width="8"/></mask>'
      + '<path class="bz-hm-rv-base" fill="none" stroke-width="2" stroke-linecap="round" stroke-dasharray="3 3" mask="url(#bz-hm-rv-mask)"/>';
    tl.prepend(svg);
  }
  tl.classList.add('has-river');
  svg.setAttribute('width', String(w));
  svg.setAttribute('height', String(h));
  svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
  svg.style.width = `${w}px`; svg.style.height = `${h}px`;
  const base = svg.querySelector<SVGPathElement>('.bz-hm-rv-base');
  const reveal = svg.querySelector<SVGPathElement>('.bz-hm-rv-reveal');
  if (!base || !reveal) return;
  base.style.stroke = 'var(--h-line)';
  const tr = tl.getBoundingClientRect();
  const pts = lis.map((li) => {
    const a = beforeAnchor(li);
    const r = li.getBoundingClientRect();
    return { x: r.left - tr.left + a.left + 4, y: r.top - tr.top + a.top + 4 };
  });
  let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], sway = i % 2 ? 7 : -7, dy = (b.y - a.y) * .4;
    d += ` C ${(a.x + sway).toFixed(1)} ${(a.y + dy).toFixed(1)}, ${(b.x - sway).toFixed(1)} ${(b.y - dy).toFixed(1)}, ${b.x.toFixed(1)} ${b.y.toFixed(1)}`;
  }
  base.setAttribute('d', d);
  reveal.setAttribute('d', d);
  const len = base.getTotalLength() + 2;
  base.classList.remove('bz-hm-flowing');
  if (!animate) { reveal.style.strokeDasharray = 'none'; reveal.style.strokeDashoffset = '0'; base.classList.add('bz-hm-flowing'); return; }
  reveal.style.strokeDasharray = String(len);
  reveal.style.strokeDashoffset = String(len);
  tween(850, (v) => { reveal.style.strokeDashoffset = String(len * (1 - v)); }, easeOutQuart);
  after(870, () => base.classList.add('bz-hm-flowing'));
}

/* ================= 迸光画布：彩点点亮时的一撮火星（按需起停，各归各画布） ================= */

type Spark = { x: number; y: number; vx: number; vy: number; life: number; r: number; color: string };
const sparkPools = new Map<HTMLCanvasElement, Spark[]>();
let fxRaf = 0;

function burst(tl: HTMLElement, x: number, y: number, color: string): void {
  if (reduced()) return;
  let fx = tl.querySelector<HTMLCanvasElement>(':scope > .bz-hm-fx');
  if (!fx) {
    fx = document.createElement('canvas');
    fx.className = 'bz-hm-fx';
    tl.appendChild(fx);
  }
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = tl.scrollWidth, h = tl.scrollHeight;
  if (fx.width !== Math.round(w * dpr) || fx.height !== Math.round(h * dpr)) {
    fx.width = Math.round(w * dpr); fx.height = Math.round(h * dpr);
    fx.style.width = `${w}px`; fx.style.height = `${h}px`;
  }
  const ctx = fx.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const pool = sparkPools.get(fx) ?? [];
  for (let i = 0; i < 8; i++) {
    const ang = -Math.PI / 2 + (Math.random() - .5) * 2.4;
    const sp = 1.1 + Math.random() * 2;
    pool.push({ x, y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, life: 1, r: .9 + Math.random() * 1.3, color });
  }
  sparkPools.set(fx, pool);
  if (!fxRaf) fxRaf = requestAnimationFrame(fxTick);
}
function fxTick(): void {
  fxRaf = 0;
  for (const [fx, pool] of [...sparkPools.entries()]) {
    const ctx = fx.getContext('2d');
    if (!ctx || !fx.isConnected) { sparkPools.delete(fx); continue; }
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, fx.width, fx.height);
    for (let i = pool.length - 1; i >= 0; i--) {
      const s = pool[i];
      s.x += s.vx; s.y += s.vy; s.vy += .05; s.vx *= .985; s.life -= .025;
      if (s.life <= 0) { pool.splice(i, 1); continue; }
      ctx.globalAlpha = Math.max(0, s.life);
      ctx.fillStyle = s.color;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r * s.life, 0, 7);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    if (!pool.length) sparkPools.delete(fx);
  }
  if (sparkPools.size) fxRaf = requestAnimationFrame(fxTick);
}

/* ================= 景深视差（桌面）：三栏 + 头行按深度微移 ================= */

type ParallaxState = { overlay: HTMLElement; layers: { el: HTMLElement; d: number }[]; tx: number; ty: number; x: number; y: number; raf: number; onMove: (e: PointerEvent) => void; onLeave: () => void };
const parallax = new Map<HTMLElement, ParallaxState>();

function bindParallax(overlay: HTMLElement): void {
  const panel = overlay.querySelector<HTMLElement>('.bz-home-panel');
  if (!panel || parallax.has(overlay)) return;
  if (reduced() || !canHover() || panel.clientWidth <= 768) return;
  const layers = [
    { el: panel.querySelector<HTMLElement>('.bz-home-head'), d: 2 },
    { el: panel.querySelector<HTMLElement>('[data-home-entries]'), d: 3.5 },
    { el: panel.querySelector<HTMLElement>('[data-home-flow]'), d: 5 },
    { el: panel.querySelector<HTMLElement>('[data-home-next]'), d: 3 },
  ].filter((l): l is { el: HTMLElement; d: number } => !!l.el);
  const st: ParallaxState = { overlay, layers, tx: 0, ty: 0, x: 0, y: 0, raf: 0,
    onMove: (e) => {
      const r = panel.getBoundingClientRect();
      st.tx = ((e.clientX - r.left) / r.width - .5) * 2;
      st.ty = ((e.clientY - r.top) / r.height - .5) * 2;
      if (!st.raf) st.raf = requestAnimationFrame(parallaxTick);
    },
    onLeave: () => { st.tx = 0; st.ty = 0; if (!st.raf) st.raf = requestAnimationFrame(parallaxTick); },
  };
  panel.addEventListener('pointermove', st.onMove);
  panel.addEventListener('pointerleave', st.onLeave);
  parallax.set(overlay, st);
}
function parallaxTick(): void {
  let active = false;
  for (const st of parallax.values()) {
    st.raf = 0;
    st.x += (st.tx - st.x) * .07; st.y += (st.ty - st.y) * .07;
    if (Math.abs(st.tx - st.x) < .002 && Math.abs(st.ty - st.y) < .002) { st.x = st.tx; st.y = st.ty; }
    for (const l of st.layers) l.el.style.transform = `translate3d(${(st.x * l.d).toFixed(2)}px, ${(st.y * l.d * .6).toFixed(2)}px, 0)`;
    if (st.x !== st.tx || st.y !== st.ty) active = true;
  }
  if (active) for (const st of parallax.values()) if (!st.raf) st.raf = requestAnimationFrame(parallaxTick);
}
function stopParallax(overlay: HTMLElement): void {
  const st = parallax.get(overlay);
  if (!st) return;
  st.overlay.removeEventListener('pointermove', st.onMove);
  st.overlay.removeEventListener('pointerleave', st.onLeave);
  if (st.raf) cancelAnimationFrame(st.raf);
  for (const l of st.layers) l.el.style.transform = '';
  parallax.delete(overlay);
}

/* ================= 明天预告卡：3D 倾斜 + 光泽（桌面） ================= */

function bindTilt(card: HTMLElement): void {
  if (card.dataset.hmTilt) {
    // 已绑过（关闭动效时只摘了视觉层）：别再挂一套监听，只把倾斜层补回来
    card.classList.add('bz-hm-tilt');
    const glare = card.querySelector<HTMLElement>(':scope > .bz-hm-glare');
    if (glare) glare.style.opacity = '';
    return;
  }
  card.dataset.hmTilt = '1';
  card.classList.add('bz-hm-tilt');
  let rx = 0, ry = 0, trx = 0, tryy = 0, raf = 0;
  const glare = document.createElement('i');
  glare.className = 'bz-hm-glare';
  card.appendChild(glare);
  const loop = (): void => {
    if (reduced()) { card.style.transform = ''; raf = 0; return; } // 关掉动效：旧监听/旧帧一律落回平面
    rx += (trx - rx) * .14; ry += (tryy - ry) * .14;
    card.style.transform = (Math.abs(rx) > .02 || Math.abs(ry) > .02)
      ? `perspective(620px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg)` : '';
    if (Math.abs(trx - rx) > .01 || Math.abs(tryy - ry) > .01 || trx || tryy) raf = requestAnimationFrame(loop);
    else raf = 0;
  };
  card.addEventListener('pointermove', (e) => {
    if (reduced()) return;
    const r = card.getBoundingClientRect();
    const mx = (e.clientX - r.left) / r.width - .5, my = (e.clientY - r.top) / r.height - .5;
    trx = -my * 4.5; tryy = mx * 5;
    glare.style.setProperty('--gx', `${(mx * 100 + 50).toFixed(1)}%`);
    glare.style.setProperty('--gy', `${(my * 100 + 50).toFixed(1)}%`);
    if (!raf) raf = requestAnimationFrame(loop);
  });
  card.addEventListener('pointerleave', () => {
    if (reduced()) { card.style.transform = ''; return; }
    trx = 0; tryy = 0; if (!raf) raf = requestAnimationFrame(loop);
  });
}

/**
 * 重开补画河面（2026-11-15 发版 review）：面板藏着的时候慢数据落地，`ensureRiver` 量到的是
 * 0×0（display:none 的 scrollWidth/Height 归零）直接返回、也没加 `.has-river`；重开若走会话缓存
 * 快路（引用相同 → 不重建），这层描线就永远缺着。显示后补一次，幂等：已画过的不再动。
 */
export function repaintRiverSurface(overlay: HTMLElement): void {
  if (reduced()) return; // 关闭动效：保留 render 自带的静态虚线
  const flow = overlay.querySelector<HTMLElement>('[data-home-flow]');
  const tl = flow?.querySelector<HTMLElement>('.bz-home-timeline');
  if (tl && !tl.classList.contains('has-river')) ensureRiver(tl, false);
}

/* ================= 评审便利：#replay 重播首屏编排（快速原型批；插件内同样无害） =================
   壳在页面加载时就跑 openHome，编排可能发生在你看到页面之前——带 #replay 打开（或刷新）
   会在 0.6s 后重播一次：面板唤醒 + 内容全编排。ui.ts 在 createOverlay 里挂 __bzHomeReplay。 */
if (typeof window !== 'undefined') {
  window.addEventListener('hashchange', () => {
    if (location.hash !== '#replay') return;
    location.hash = '';
    const replay = (window as unknown as Record<string, unknown>).__bzHomeReplay as (() => void) | undefined;
    if (typeof replay === 'function') setTimeout(replay, 600);
  });
  if (location.hash === '#replay') {
    // 首载即带 hash：hashchange 不会自发触发，等 ui 挂好钩子后播一次
    const wait = (): void => {
      const replay = (window as unknown as Record<string, unknown>).__bzHomeReplay as (() => void) | undefined;
      if (typeof replay === 'function') { location.hash = ''; setTimeout(replay, 600); }
      else setTimeout(wait, 120);
    };
    setTimeout(wait, 120);
  }
}

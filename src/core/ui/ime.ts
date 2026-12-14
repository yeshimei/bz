/* ============================================================
 * bz 组件库 · 中文输入法（IME）组字安全（src/core/ui/ime.ts）
 *
 * 边打边筛的面板常见一种写法：input 一到就整页重画。中文输入法下，
 * 整页重画会把正在组字的输入框节点一起换掉——浏览器立刻结束组字会话，
 * 候选窗消失，拼音原样留在框里（用户看到的是「打不出中文」）。
 *
 * bindImeSafeInput 把「组字期」从普通键入里摘出来：
 *   · compositionstart → compositionend 之间只认输入框里的拼音，不回调；
 *   · 组字结束（定字）后才回调最终文本；
 *   · 组字期间渲染方用 isComposing() 把重画押后（compositionend 再补画）。
 * 监听挂在不随重画消失的容器上（事件委托），输入框换了也照常守卫。
 * ============================================================ */

export type BzTextField = HTMLInputElement | HTMLTextAreaElement;

/** 是不是可组字的文本输入框（排除 checkbox / range / button 这类无选区的控件） */
export function isTextField(el: unknown): el is BzTextField {
  if (!el || typeof el !== 'object') return false;
  const node = el as HTMLElement;
  if (node.tagName === 'TEXTAREA') return true;
  if (node.tagName !== 'INPUT') return false;
  const type = (node as HTMLInputElement).type;
  return (
    type !== 'button' &&
    type !== 'checkbox' &&
    type !== 'radio' &&
    type !== 'range' &&
    type !== 'color' &&
    type !== 'file' &&
    type !== 'submit' &&
    type !== 'reset' &&
    type !== 'image' &&
    type !== 'hidden'
  );
}

export interface BzImeSafeInputOpts {
  /** 只接管命中的输入框；不传 = 容器内所有文本输入框 */
  match?: (el: BzTextField) => boolean;
  /** 组字结束 / 普通键入后的最终值（组字中的拼音不会进这里） */
  onValue: (value: string, el: BzTextField) => void;
  /** 组字开始 / 进行中（用于停掉排着队的重画；可多次触发） */
  onCompose?: (el: BzTextField) => void;
  /** compositionend 丢失时的自愈时限（默认 15s） */
  safetyMs?: number;
}

export interface BzImeSafeInputHandle {
  /** 是否正处在组字会话中（整页重画据此押后） */
  isComposing(): boolean;
  /** 摘监听（面板关闭 / 重建时调） */
  detach(): void;
}

/**
 * 给稳定容器挂「输入法组字安全」的键入委托。
 *
 * 为什么用委托：面板每次重画都会把输入框换成一个新节点；监听若挂在输入框上，
 * 组字刚开始就随重画一起没了，第二次键入又回到「拼音被当英文提交」的老路。
 * 容器（overlay / 面板内容区）不随重画消失，挂它才守得住一整段组字会话。
 */
export function bindImeSafeInput(root: HTMLElement, opts: BzImeSafeInputOpts): BzImeSafeInputHandle {
  const safetyMs = opts.safetyMs ?? 15000;
  let composing = false;
  let composeEl: BzTextField | null = null;
  let safety: ReturnType<typeof setTimeout> | null = null;
  /** 定字后浏览器还会补一个同值的 input，别让同一次上屏回调两遍 */
  let trailingValue: string | null = null;

  const hit = (el: unknown): el is BzTextField => isTextField(el) && (!opts.match || opts.match(el));

  const clearSafety = (): void => {
    if (safety !== null) {
      clearTimeout(safety);
      safety = null;
    }
  };
  const armSafety = (): void => {
    clearSafety();
    safety = setTimeout(() => {
      safety = null;
      if (!composing) return;
      // 输入法没正常收尾（崩溃 / 面板被切走）：按最后一次值补一发，别让重画永远押着
      composing = false;
      const el = composeEl;
      composeEl = null;
      if (el && el.isConnected) opts.onValue(el.value, el);
    }, safetyMs);
  };

  const onStart = (e: Event): void => {
    if (!hit(e.target)) return;
    composing = true;
    composeEl = e.target;
    trailingValue = null;
    armSafety();
    opts.onCompose?.(e.target);
  };
  const onUpdate = (e: Event): void => {
    if (!composing || !hit(e.target)) return;
    composeEl = e.target;
    armSafety();
    opts.onCompose?.(e.target);
  };
  const onEnd = (e: Event): void => {
    if (!hit(e.target)) return;
    composing = false;
    composeEl = null;
    clearSafety();
    trailingValue = e.target.value;
    // 只挡「紧接着」的那一个同值 input；下一拍放开，不误吞后来的键入
    setTimeout(() => {
      trailingValue = null;
    }, 0);
    opts.onValue(e.target.value, e.target);
  };
  const onInput = (e: Event): void => {
    if (!hit(e.target)) return;
    if (composing || (e as InputEvent).isComposing) return;
    if (trailingValue !== null && e.target.value === trailingValue) {
      trailingValue = null;
      return;
    }
    trailingValue = null;
    opts.onValue(e.target.value, e.target);
  };

  root.addEventListener('compositionstart', onStart, true);
  root.addEventListener('compositionupdate', onUpdate, true);
  root.addEventListener('compositionend', onEnd, true);
  root.addEventListener('input', onInput, true);

  return {
    isComposing: () => composing,
    detach: () => {
      root.removeEventListener('compositionstart', onStart, true);
      root.removeEventListener('compositionupdate', onUpdate, true);
      root.removeEventListener('compositionend', onEnd, true);
      root.removeEventListener('input', onInput, true);
      clearSafety();
      composing = false;
      composeEl = null;
      trailingValue = null;
    },
  };
}
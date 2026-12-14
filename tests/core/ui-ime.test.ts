/**
 * core bindImeSafeInput（中文输入法组字安全）单测：
 * - 普通键入逐键回调，值是输入框当前完整值；
 * - 组字期间（compositionstart → compositionend）的 input 一律不回调，拼音不进业务；
 * - 定字（compositionend）只回调一次最终文本，浏览器随后补的同值 input 不重复回调；
 * - isComposing() 在组字期为真、定字后为假（面板据此押住整页重画）；
 * - match 只接管指定输入框；detach 后不再回调。
 */
import { describe, expect, it, vi } from 'vitest';
import { bindImeSafeInput } from '../../src/core/ui/ime';

function setup(): { root: HTMLDivElement; input: HTMLInputElement; onValue: ReturnType<typeof vi.fn>; handle: ReturnType<typeof bindImeSafeInput> } {
  const root = document.createElement('div');
  const input = document.createElement('input');
  root.appendChild(input);
  document.body.appendChild(root);
  const onValue = vi.fn();
  const handle = bindImeSafeInput(root, { onValue });
  return { root, input, onValue, handle };
}

describe('bindImeSafeInput', () => {
  it('普通键入逐键回调（非组字）', () => {
    const { input, onValue, handle } = setup();
    input.value = 'hao';
    input.dispatchEvent(new InputEvent('input', { bubbles: true, isComposing: false, data: 'hao' }));
    expect(onValue).toHaveBeenCalledTimes(1);
    expect(onValue).toHaveBeenLastCalledWith('hao', input);
    handle.detach();
  });

  it('组字期间不回调、isComposing 为真；定字后只回调一次最终文本', () => {
    const { input, onValue, handle } = setup();
    input.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
    expect(handle.isComposing()).toBe(true);

    // 拼音阶段：输入框里是拼音，事件带 isComposing
    input.value = 'hao';
    input.dispatchEvent(new InputEvent('input', { bubbles: true, isComposing: true, data: 'hao' }));
    input.value = 'haode';
    input.dispatchEvent(new InputEvent('input', { bubbles: true, isComposing: true, data: 'haode' }));
    expect(onValue, '组字中的拼音不许进业务').not.toHaveBeenCalled();

    // 定字：先 compositionend 再补一个同值 input（浏览器真实顺序）
    input.value = '好的';
    input.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true, data: '好的' }));
    expect(handle.isComposing()).toBe(false);
    expect(onValue).toHaveBeenCalledTimes(1);
    expect(onValue).toHaveBeenLastCalledWith('好的', input);

    input.dispatchEvent(new InputEvent('input', { bubbles: true, isComposing: false, data: '好的' }));
    expect(onValue, '定字后的同值 input 不重复回调').toHaveBeenCalledTimes(1);
    handle.detach();
  });

  it('match 只接管命中的输入框，别的输入框原样放行', () => {
    const root = document.createElement('div');
    const hit = document.createElement('input');
    hit.id = 'target';
    const other = document.createElement('input');
    root.append(hit, other);
    document.body.appendChild(root);
    const onValue = vi.fn();
    const handle = bindImeSafeInput(root, { match: (el) => el.id === 'target', onValue });

    other.value = 'a';
    other.dispatchEvent(new InputEvent('input', { bubbles: true, isComposing: false }));
    expect(onValue).not.toHaveBeenCalled();

    hit.value = 'b';
    hit.dispatchEvent(new InputEvent('input', { bubbles: true, isComposing: false }));
    expect(onValue).toHaveBeenCalledTimes(1);
    expect(onValue).toHaveBeenLastCalledWith('b', hit);
    handle.detach();
  });

  it('detach 后不再回调，组字状态归零', () => {
    const { input, onValue, handle } = setup();
    input.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
    handle.detach();
    expect(handle.isComposing()).toBe(false);
    input.dispatchEvent(new InputEvent('input', { bubbles: true, isComposing: false }));
    expect(onValue).not.toHaveBeenCalled();
  });
});
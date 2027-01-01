/**
 * humanizeError · issue #6：
 * funasr 解码失败的原始报错是 FileNotFoundError，旧启发式里的 /ENOTFOUND/i 会把它
 * 误判成「网络连接失败」——转写子进程已写好「转写失败：…」的，要原样展示给用户。
 */
import { describe, it, expect } from 'vitest';
import { humanizeError } from '../../src/knowledge/ui';

describe('humanizeError：转写失败原文不被 ENOTFOUND 启发式劫持（issue #6）', () => {
  it('「转文字失败：转写失败：FileNotFoundError: …」原样展示', () => {
    const msg = '转文字失败：转写失败：FileNotFoundError: [WinError 2] 系统找不到指定的文件。（请确认 funasr 环境已安装：目标 Python 已 pip install funasr torch torchaudio）';
    expect(humanizeError(msg)).toBe(msg);
  });

  it('真正的网络错误仍按原口径白话化', () => {
    expect(humanizeError('fetch failed: ECONNRESET')).toBe('网络连接失败：请检查网络或代理设置后重试');
  });
});

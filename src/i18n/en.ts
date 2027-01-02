/**
 * 英文包总装（src/i18n/en.ts）：中文原文为键，英文文案为值。
 *
 * 按域拆文件，避免多个域并行改动同一份词典冲突；每个域只改自己的
 * `src/i18n/en/<域>.ts`，本文件只做合并，不要往里直接加词条。
 * 漏翻的键会退回中文（见 ./strings.ts），`node scripts/check-i18n.mjs` 会指出缺口。
 */
import { EN_CORE_SHELL } from './en/core-shell';
import { EN_CORE_LIB } from './en/core-lib';
import { EN_DIARY } from './en/diary';
import { EN_MEMO_POMODORO } from './en/memo-pomodoro';
import { EN_SMALL_DOMAINS } from './en/small-domains';
import { EN_CINEMA } from './en/cinema';
import { EN_CLIPBOOK } from './en/clipbook';
import { EN_KNOWLEDGE } from './en/knowledge';
import { EN_PEOPLE } from './en/people';
import { EN_SECONDBRAIN } from './en/secondbrain';
import { EN_ENCRYPT_DOCK } from './en/encrypt-dock';

export const EN: Record<string, string> = {
  ...EN_CORE_SHELL,
  ...EN_CORE_LIB,
  ...EN_DIARY,
  ...EN_MEMO_POMODORO,
  ...EN_SMALL_DOMAINS,
  ...EN_CINEMA,
  ...EN_CLIPBOOK,
  ...EN_KNOWLEDGE,
  ...EN_PEOPLE,
  ...EN_SECONDBRAIN,
  ...EN_ENCRYPT_DOCK,
};

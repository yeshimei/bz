/**
 * 互动统计（issue 440）：客观数据侧的纯本地计算，零 AI 成本。
 * 输入是内存里的统一消息流（用完即弃）与解析层的形态计数，输出 ContactStats 聚合结果——
 * 落盘只有聚合数字，不含聊天原文（与 ADR-0191 §2 隐私口径一致）。
 * issue 445：顺带累计媒体素材（语音条数 / 总时长 / 图片张数，见 media.ts）。
 */
import { t } from '../i18n/strings';
import type { ContactStats, UnifiedMessage } from './types';
import { collectMediaStats } from './media';

/** 会话切分阈值：相邻消息间隔 ≥ 30 分钟视为新会话 */
const SESSION_GAP_MS = 30 * 60 * 1000;

/** 回复时延封顶：相邻间隔 > 3600 秒不当作回复样本（issue 449 新口径；会话切分 30 分钟先截断，此为双保险） */
const REPLY_CAP_SEC = 3600;

/** 本地月键：YYYY-MM（字典序即时间序） */
function monthKey(ts: number): string {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

/** 样本均值：无样本返回 0（与「0 = 无样本」口径一致） */
export function avgOf(samples: number[]): number {
  if (!samples.length) return 0;
  return samples.reduce((a, b) => a + b, 0) / samples.length;
}

/** 样本中位数：偶数个取中间两数均值；无样本返回 0 */
export function medianOf(samples: number[]): number {
  if (!samples.length) return 0;
  const s = [...samples].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

/**
 * 纯函数：消息流 → 互动统计。
 * - monthly：按本地时间归月计数，升序；
 * - 会话发起：首条消息开启首个会话；之后与上一条间隔 ≥ 30 分钟即新会话，看首条是谁发的；
 * - 回复时延（issue 449 新口径）：会话首条不计；相邻异侧切换且间隔 ≤ 3600 秒记一次样本，
 *   均值与中位数双向统计（中位数抗离群，是展示主口径）；无样本记 0；
 * - hourly：24 长度数组，本地小时分布；
 * - kindCounts：透传（形态计数在 parse 层算好）；
 * - 媒体素材（issue 445 / 509）：voiceCount / voiceTotalSec / imageCount / recordingCount /
 *   recordingTotalSec 全由 media.collectMediaStats 从消息文本算出——采集器给什么就搬什么，
 *   不许在这里漏字段（漏了 = 录音在统计里隐形：媒体徽章不显示、给 AI 的素材说明也没有它）。
 */
export function computeStats(messages: UnifiedMessage[], kindCounts: Record<string, number>): ContactStats {
  const msgs = [...messages].sort((a, b) => a.ts - b.ts);
  const monthly = new Map<string, number>();
  const myHourly = new Array<number>(24).fill(0);
  const otherHourly = new Array<number>(24).fill(0);
  let initiatedByMe = 0;
  let initiatedByOther = 0;
  const mySamples: number[] = [];
  const otherSamples: number[] = [];
  let prev: UnifiedMessage | null = null;
  for (const m of msgs) {
    if (!Number.isFinite(m.ts)) continue;
    const d = new Date(m.ts);
    monthly.set(monthKey(m.ts), (monthly.get(monthKey(m.ts)) ?? 0) + 1);
    myHourly[d.getHours()] += m.isSender ? 1 : 0;
    otherHourly[d.getHours()] += m.isSender ? 0 : 1;
    if (!prev || m.ts - prev.ts >= SESSION_GAP_MS) {
      if (m.isSender) initiatedByMe++;
      else initiatedByOther++;
    } else if (m.isSender !== prev.isSender) {
      const sec = (m.ts - prev.ts) / 1000;
      if (sec <= REPLY_CAP_SEC) (m.isSender ? mySamples : otherSamples).push(sec);
    }
    prev = m;
  }
  const media = collectMediaStats(msgs);
  return {
    monthly: [...monthly.entries()].sort((a, b) => a[0].localeCompare(b[0])),
    initiatedByMe,
    initiatedByOther,
    myAvgReplySec: avgOf(mySamples),
    otherAvgReplySec: avgOf(otherSamples),
    myMedianReplySec: medianOf(mySamples),
    otherMedianReplySec: medianOf(otherSamples),
    myHourly,
    otherHourly,
    kindCounts: { ...kindCounts }, // 浅拷贝：与调用方数据脱钩，改返回值不伤原对象
    voiceCount: media.voiceCount,
    voiceTotalSec: media.voiceTotalSec,
    imageCount: media.imageCount,
    recordingCount: media.recordingCount,
    recordingTotalSec: media.recordingTotalSec,
  };
}

/** 时延自适应展示：45 秒 / 12 分钟 / 3 小时；0（无样本）显示「无样本」 */
export function formatReplySec(sec: number): string {
  if (!Number.isFinite(sec) || sec <= 0) return t('无样本');
  if (sec < 60) return t('{n} 秒', { n: Math.max(1, Math.round(sec)) });
  if (sec < 3600) return t('{n} 分钟', { n: Math.max(1, Math.round(sec / 60)) });
  return t('{n} 小时', { n: Math.max(1, Math.round(sec / 3600)) });
}

/** 大数缩写：999 → '999'，1234 → '1.2k'，12345 → '12.3k'，123456 → '123k' */
export function formatCount(n: number): string {
  if (n >= 1000) {
    const k = n / 1000;
    const s = k >= 100 ? String(Math.round(k)) : String(Math.round(k * 10) / 10);
    return `${s}k`;
  }
  return String(n);
}

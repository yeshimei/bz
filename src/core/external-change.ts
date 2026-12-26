/**
 * 跨插件联动通知（2026-12-26）：插件写动作完成后在 document 上派发一个事件，
 * 供 bz home 工作台等联动方即时刷新。只通知「某域数据变了」，不携带业务数据；
 * 无 DOM / 无 CustomEvent 的环境静默跳过，绝不影响写入本身。
 */
export const EXTERNAL_CHANGE_EVENT = 'bz:domain-changed';

export function broadcastExternalChange(plugin: string, domain: string): void {
  try {
    if (typeof document === 'undefined' || typeof CustomEvent !== 'function') return;
    document.dispatchEvent(new CustomEvent(EXTERNAL_CHANGE_EVENT, { detail: { plugin, domain } }));
  } catch {
    /* 事件广播失败不影响主流程 */
  }
}

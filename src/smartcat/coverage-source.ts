/**
 * ADR-0069 行为流全量盘点补齐——附件搬移观察文案构造层（纯函数可测）。
 *
 * issue 261 接线：attach 域（ui.runMove）emitDomainEvent 派发 attach 域事件，
 * smartcat index 订阅端调本层构造入行为流（routing：attach:moved）。
 * 密码域/加密域为 ADR-0069 隐私豁免（routing exempt，不写任何流），不设文案构造。
 */
import type { StructuredMeta } from './types';

/**
 * 附件搬移 → StructuredMeta（行为流，attach:moved 路由）；count = 搬移附件数（缺省/非正不带计数）。
 */
export function buildAttachMovedStructured(count?: number): StructuredMeta {
  return {
    entityType: 'attach', action: 'moved',
    count: typeof count === 'number' && count > 0 ? count : undefined,
    extras: typeof count === 'number' && count > 0 ? { count } : undefined,
  };
}

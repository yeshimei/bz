/**
 * 退役域开关（2026-12-11 用户要求；承接 issue 573 的「整体退役另立事项」）。
 *
 * bz 自带的「复习计划」（review 域：间隔重复 + 做题练习 + 记忆分析）整套已由独立插件
 * bz review 接管。域代码、命令表、设置 schema 一律**原样保留**，只在两个出口挡住：
 *   1. 命令注册（main.ts）：`bz-review-*` 整组不注册，命令面板里连名字都不出现；
 *   2. 设置导航（settings-panel/ui.ts）：不列「复习计划」页。
 * 启动常驻（文件树染色 / 到期轮询 / 通知）与首页旧数据回落另在 main.ts / home 两处同步停用。
 *
 * 恢复：把 REVIEW_DOMAIN_RETIRED 改回 false 即可——上面四处出口都读这一个开关，
 * 命令整组重新注册、设置页自动回列，启动常驻与首页回落也一并回来，不用再动别处。
 */
export const REVIEW_DOMAIN_RETIRED = true;

/** 复习域命令 id 前缀（bz-review-open / bz-review-quiz-open / 评级四命令等一律命中） */
export const REVIEW_COMMAND_PREFIX = 'bz-review-';

/** 该命令是否应因复习域退役而不注册（开关关闭时恒 false，便于一键恢复） */
export function isRetiredReviewCommand(id: string): boolean {
  return REVIEW_DOMAIN_RETIRED && id.startsWith(REVIEW_COMMAND_PREFIX);
}

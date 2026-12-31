/**
 * 番茄钟「界面相位」——pomodoro 域的**类型单源**（pomodoro 产出、供菜单与界面消费）。
 *
 * 为什么放 core：pomodoro 各层共用一份字面量联合，避免各写一份漂移
 * （相位是字符串，写错不报错、只表现为菜单文案不对）。本文件只出类型与纯判定函数、零依赖。
 *
 * 语义（2026-09-11 用户拍板 —— 番茄钟菜单项是**相位敏感的单个动作**，四个互斥）：
 *  - idle     没开始任何专注（含停止/重置后）  → 菜单「开始专注」
 *  - focusing 专注计时中                        → 菜单「暂停专注」（PM2 残款 2026-09-19 对齐；之后可继续）
 *  - paused   专注暂停中（即「暂停专注」之后）  → 菜单「继续专注」
 *  - break    休息阶段（短/长休，计时或暂停）    → 菜单「跳过休息」
 * 判定实现见 pomodoro/ui.ts::menuPhase（唯一产出方）。
 */
export type PomodoroPhase = 'idle' | 'focusing' | 'paused' | 'break';

/**
 * 「专注进行中」（计时中或暂停中，休息阶段不算）——**布尔口径单源**。
 * 统一从 PomodoroPhase 推导（相位的唯一产出方 = menuPhase），避免多处从原始 state 独立推导漂移。
 */
export function isFocusingPhase(p: PomodoroPhase): boolean {
  return p === 'focusing' || p === 'paused';
}

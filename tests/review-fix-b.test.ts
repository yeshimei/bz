// @vitest-environment node
/**
 * 终局 review 修复批 B（样式与图标收编）回归测试。
 * 覆盖：
 *  1) 样式库共享修饰符：.bz-btn--danger-ghost / .bz-btn--hover-accent / .bz-chip--hover-accent（项 1）；
 *  3) 触控热区收编：core .bz-touch-target（--sm/--lg/--xl 档）+ 各域挂类、域内不再复制 ::after 外扩（项 3；
 *     attach 为 padding 抬档形态维持域内块；cinema 域 ui 冻结已在走查批 C 解除并收编）；
 *  4) z-index 静态大数收口：literature/secondbrain/smartcat（项 4）；
 *  5) 图标单一事实源：DOMAIN_ICONS 补 diary-wall/settings-panel，home 磁贴/命令/写日记命令全量引用（项 5）；
 *  6) .bz-panel-mtop 补接：memo 随 mfs 开关同挂摘（项 6）。
 * 样式断言读源文件文本（jsdom 不解析 css 文件；先例 enh-sweep-c.test.ts）。
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { DOMAIN_ICONS } from '../src/core/domain-icons';
import { DOMAINS } from '../src/home/domains';

const repo = (p: string) => readFileSync(resolve(process.cwd(), p), 'utf8');
const componentsCss = () => repo('src/core/ui/components.css');

describe('批 B-1：样式库共享修饰符（hover 品牌档 / 描边 danger 档）', () => {
  it('components.css 含 .bz-btn--danger-ghost：常态透底 danger 描边，hover 转实底 on-danger', () => {
    const css = componentsCss();
    const base = css.match(/\.bz-btn--danger-ghost\s*\{[^}]*\}/);
    expect(base, '缺 .bz-btn--danger-ghost 基础规则').not.toBeNull();
    expect(base![0]).toContain('background: transparent');
    expect(base![0]).toContain('border-color: var(--bz-danger)');
    expect(base![0]).toContain('color: var(--bz-danger)');
    const hover = css.match(/\.bz-btn--danger-ghost:hover\s*\{[^}]*\}/);
    expect(hover, '缺 .bz-btn--danger-ghost:hover 规则').not.toBeNull();
    expect(hover![0]).toContain('background: var(--bz-danger)');
    expect(hover![0]).toContain('color: var(--bz-on-danger)');
  });

  it('components.css 含 .bz-btn--hover-accent / .bz-chip--hover-accent：hover 品牌软底 + 品牌描边字', () => {
    const css = componentsCss();
    for (const sel of ['.bz-btn--hover-accent:hover', '.bz-chip--hover-accent:hover']) {
      const rule = css.match(new RegExp(`${sel.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&')}\\s*\\{[^}]*\\}`));
      expect(rule, `缺 ${sel} 规则`).not.toBeNull();
      expect(rule![0]).toContain('background: var(--bz-brand-soft)');
      expect(rule![0]).toContain('border-color: var(--bz-brand)');
      expect(rule![0]).toContain('color: var(--bz-brand)');
    }
  });

  it('语义核对：实底 .bz-btn--danger 与描边 .bz-btn--danger-ghost 并存（形态不同、各司其职）', () => {
    const css = componentsCss();
    expect(css).toMatch(/\.bz-btn--danger\s*\{[^}]*background: var\(--bz-danger\)/);
    expect(css).toMatch(/\.bz-btn--danger-ghost\s*\{[^}]*background: transparent/);
  });
});

describe('批 B-3：触控热区收编 core .bz-touch-target', () => {
  it('样式库：coarse 断点内 ::after 外扩 + 默认 -6px 与三档参数化（--sm/-4 --lg/-8 --xl/-12）', () => {
    const css = componentsCss();
    const m = css.match(/@media \(pointer: coarse\) \{[\s\S]*?\n\}/);
    expect(m, '缺 pointer:coarse 断点').not.toBeNull();
    expect(m![0]).toContain('.bz-touch-target { position: relative; }');
    expect(m![0]).toContain('inset: var(--bz-touch-outset, -6px)');
    expect(m![0]).toContain('.bz-touch-target--sm { --bz-touch-outset: -4px; }');
    expect(m![0]).toContain('.bz-touch-target--lg { --bz-touch-outset: -8px; }');
    expect(m![0]).toContain('.bz-touch-target--xl { --bz-touch-outset: -12px; }');
  });

  it('收编域挂类与档位映射（外扩量与原域内 inset 一一对应）', () => {
    // 默认档（原 inset -6px）：32px 档头行图标钮（belongings ADR-0094 起同 favorites 挂 --lg 修饰符）
    expect(repo('src/belongings/layouts/poster/render.ts')).toMatch(/bz-icon-btn--lg bz-touch-target/); // issue 237 markup 单源 render.ts
    expect(repo('src/favorites/layouts/board/render.ts')).toMatch(/bz-fav-mob-close bz-touch-target/); // issue 242 markup 单源 render.ts（ADR-0101 关闭钮挂 44px 档）
    // --sm（原 -4px）：番茄钟控制钮（骨架 markup 单源已迁 render.ts，ADR-0104）、复习评级条
    expect(repo('src/pomodoro/render.ts')).toMatch(/pomodoro-btn pomodoro-btn-primary bz-touch-target--sm/);
    expect(repo('src/review/render.ts')).toContain('bz-review-bar-btn bz-touch-target--sm'); // issue 253 markup 单源 render.ts
    // --lg（原 -8px）：复习信息行（home 活动河改版后无盒装钮/迷你 chips）；
    // 加密空态钮/复制账号钮随 ADR-0158 密码视图退役（vault-pw-view 文件删除，断言一并清退）
    expect(repo('src/review/render.ts')).toContain('bz-q-fitem bz-touch-target--lg'); // issue 253 markup 单源 render.ts
    // --xl（原 -12px）：加密移动关闭/返回钮、复习三个关闭钮。
    // diary 头行图标钮已随回忆墙整域退役（ADR-0230）：书页界面没有紧凑头行图标钮，
    // 本断言改为「不得回潮」——重开一版 42×46 外扩热区两两重叠 16px 的误触不再可能。
    expect(repo('src/diary/render.ts')).not.toContain('bz-diary-icon-btn bz-touch-target--xl');
    expect(repo('src/encrypt/ui.ts')).toContain('bz-vault-mobclose bz-touch-target--xl');
    expect(repo('src/encrypt/ui.ts')).toContain('back bz-touch-target--xl');
    // 排除名单已收敛为通用 list 行：移除按钮类由组件工厂统一挂（含触控档；2026-09-12 markup/行为收归 uiSetlist）
    expect(repo('src/core/ui/setlist.ts')).toContain("remove.className = 'bz-setlist-remove bz-touch-target--xl'");
    expect(repo('src/review/stats-ui.ts')).not.toContain('bz-win-close'); // issue 271：弹窗 ✕ 退役
    expect(repo('src/review/stats-ui.ts')).not.toContain('bz-review-history-close') // issue 271;
  });

  it(' favorites 面板 UI 域内自绘（ADR-0101）：无组件库 icon-btn 依赖', () => {
    const css = repo('src/favorites/styles.css');
    expect(css).not.toContain('.bz-fav-head-btns .bz-icon-btn { width');
    expect(repo('src/favorites/ui.ts')).not.toContain('bz-icon-btn--lg');
    expect(repo('src/favorites/ui.ts')).not.toContain('uiBtn(');
  });

  it('跳过项守护：attach（padding 抬档形态）维持域内 pointer:coarse 块；cinema 已在批 C 收编 .bz-touch-target', () => {
    // cinema ui 冻结解除（走查批 C-8）：域内 ::after 外扩块撤除，改挂 core 共享类
    expect(repo('src/cinema/styles.css')).not.toMatch(/@media \(pointer: coarse\)/);
    // 2026-09-20 深审 cinema 批B 起反向收编：设计手册 §8.2 绝对下限 40px 对风格化域同约束，
    // 热区外扩不可见不涉视觉自治（原 ADR-0103 豁免理由不覆盖），头行钮/chips 挂共享类（diary/favorites 先例）
    expect(repo('src/cinema/layouts/midnight/render.ts')).toMatch(/bz-touch-target/);
    expect(repo('src/cinema/shared.ts')).not.toMatch(/bz-touch-target/);
    expect(repo('src/attach/styles.css')).toMatch(/@media \(pointer: coarse\)/);
    expect(repo('src/attach/styles.css')).not.toMatch(/\w::after\s*\{/); // attach 刻意外扩（防误触邻行，仅注释提及）
  });
});

describe('批 B-4：z-index 静态大数收口（ADR-0067）', () => {
  it('literature：遮罩/窗口/小型弹窗静态档清零（显示路径 topifyZ 发号已就位）', () => {
    const css = repo('src/knowledge/styles.css');
    expect(css).not.toMatch(/z-index:/); // 域内原本仅 3 处静态档，全清
    // .bz-kb-mask 三件套已收编 .bz-overlay-mask 单源（issue 365，挂类守卫在 overlay-glass 收编组），
    // 域 CSS 不再持有遮罩规则——存在性断言只留窗口与小型弹窗
    for (const sel of ['.bz-kb-window', '.bz-lit-dialog']) {
      const rule = css.match(new RegExp(`${sel.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&')}\\s*\\{[^}]*\\}`));
      expect(rule, sel).toBeTruthy();
    }
    // 五处显示路径均动态发号（遮罩在前本体在后）：主窗 / 处理面板（内含历史视图）/ 录入弹层 / 名词·段落弹层 /
    // 独立弹层宿主（issue 329 文献预览直达——主面板不在场时的全屏定位底座，显示时同样发号）。
    // 原「历史窗」已于 issue 310 复核并入处理面板（同面板视图切换），窗口本身删掉。
    const ui = repo('src/knowledge/ui.ts');
    for (const pair of ['this.mask, this.popup', 'this.videoMask, this.videoPopup', 'this.addMask, this.addPopup', 'this.termMask, this.termPopup']) {
      expect(ui, pair).toContain(`topifyZ(${pair})`);
    }
    expect(ui, '独立弹层宿主（issue 329）').toContain('topifyZ(host)');
    expect(ui.match(/topifyZ\(/g)!.length).toBe(5);
  });

  it('secondbrain：mini 胶囊静态档清零，collapse() 显示时 topifyZ 发号', () => {
    expect(repo('src/secondbrain/styles.css')).not.toMatch(/z-index:\s*9000/);
    const ts = repo('src/secondbrain/mobile-panel.ts');
    expect(ts).toMatch(/collapse\(\)[\s\S]{0,200}topifyZ\(this\.mini\)/);
  });

  it('smartcat：猫容器 CSS 初值清零（恒顶走 registerAlwaysOnTop），子元素降局部小档且相对次序不变', () => {
    const css = repo('src/smartcat/styles.css');
    expect(css).not.toMatch(/z-index:\s*10000\d/);
    expect(css).not.toMatch(/z-index:\s*10001\b/);
    // 指示器(3) > 气泡容器(2) > 气泡(1)，同在猫 transform 层叠上下文内
    // 2026-09-19 机制审计 M3：voice-indicator / voice-feedback 已删（DOM + 样式均无 JS 驱动），
    // 对应 z-index 断言随之移除；thinking-indicator 仍是猫层叠内的最高局部档
    expect(css).toMatch(/\.thinking-indicator\s*\{[^}]*z-index: 3;/);
    expect(css).toMatch(/\.cat-bubbles-container\s*\{[^}]*z-index: 2;/);
    expect(css).toMatch(/\.cat-bubble\s*\{[^}]*z-index: 1;/);
    // 恒顶层注册仍在挂载路径上
    expect(repo('src/smartcat/ui.ts')).toContain('registerAlwaysOnTop(container)');
  });
});

describe('批 B-5：图标单一事实源尾差', () => {
  it('DOMAIN_ICONS 补缺：diary=notebook-pen、settings-panel=settings-2（ADR-0115：回忆墙键随升格退役）', () => {
    expect(DOMAIN_ICONS.diary).toBe('notebook-pen');
    expect(DOMAIN_ICONS['settings-panel']).toBe('settings-2');
  });

  it('home 入口 icon 全量迁移：iconOf() 引 DOMAIN_ICONS，无残留字面量（issue 232b 收敛后 13 条；issue 250 补密码本 14 条；issue 251 补第二大脑 15 条；ADR-0115 回忆墙磁贴并入日记本 → 14 条；issue 368 补游戏架 → 15 条；issue 388 补菜单设置直达项 → 16 条；issue 449 补脸谱 → 17 条；ADR-0235 补工具坞 → 18 条；2026-12-01 补记账本 → 19 条；同日补读书入口 → 20 条；2026-12-11 补 bz home 入口 → 21 条）', () => {
    const src = repo('src/home/shared.ts'); // issue 243：域清单收编渲染纯层共享层，domains.ts 仅 re-export
    expect((src.match(/icon: iconOf\(/g) ?? []).length).toBe(21); // 20 磁贴 + settingsMenuAction 设置直达项（issue 388；issue 449 补脸谱磁贴；ADR-0235 补工具坞磁贴；2026-12-01 补记账本、读书磁贴）
    // 断言只作用于 DOMAINS 块：DOMAIN_MENU（入口菜单动作）用的是 lucide 字面量名，
    // 与「域图标必须走 iconOf 单一事实源」是两回事（2026-09-10 精确化）
    const domainsBlock = src.slice(src.indexOf('export const DOMAINS'), src.indexOf('export const DOMAIN_MAP'));
    expect(domainsBlock).not.toMatch(/icon: '/);
    // 异名映射：settings→settings-panel、vault→password-vault（wall 磁贴随 ADR-0115 并入 diary）
    for (const d of DOMAINS) {
      const key = d.id === 'settings' ? 'settings-panel' : d.id === 'vault' ? 'password-vault' : d.id;
      expect(d.icon, `磁贴 ${d.id}`).toBe(DOMAIN_ICONS[key]);
    }
  });

  it('命令侧迁移：main.ts 日记本两命令与设置面板引 DOMAIN_ICONS（旧 quote.ts 域内注册已收编入表）', () => {
    const main = repo('src/main.ts');
    expect(main).toContain('icon: DOMAIN_ICONS.diary');
    expect(main).toContain("icon: DOMAIN_ICONS['settings-panel']");
    // 回忆墙键随 ADR-0115 升格退役：命令表不再引用 diary-wall 图标
    expect(main).not.toContain("DOMAIN_ICONS['diary-wall']");
  });
});

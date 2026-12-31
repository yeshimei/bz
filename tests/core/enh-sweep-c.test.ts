// @vitest-environment node
/**
 * 全站收尾 C 包（enh-sweep-c：移动端与样式细节扫尾）回归测试。
 * 覆盖：
 *  1) 样式库 .bz-panel-mtop（≤768px 全屏面板顶距 44px 工具类）+ 可改域全屏面板根节点接线；
 *  2) 接入域头行不再自带 safe-area 垫顶（防双份避让）；
 *  3) 触控热区扫尾（pointer:coarse ::after 外扩 / padding 抬档）；
 *  4) 小字号扫尾（可改域 styles.css 无 9px/10px；.bz-clip-favchip.sm 8px 装饰性例外）；
 *  5) favorites/belongings 静态 z 档退役（topifyZ 动态发号，ADR-0067）；
 *  6) 杂项：review 遮罩去毛玻璃 / 滚动条隐藏收敛 core 界面级单源（issue 277）/ 死选择器删除 / favorites 计数类名对齐；
 *  7) lucide 收尾：encrypt 状态栏·抽屉头、review 对错标记·排除钮去 emoji/文本符号。
 * 样式断言读源 styles.css 文本（jsdom 不解析 css 文件）；行为断言见 favorites/belongings/encrypt 域测试。
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const css = (d: string) => readFileSync(resolve(process.cwd(), `src/${d}/styles.css`), 'utf8');
const src = (p: string) => readFileSync(resolve(process.cwd(), p), 'utf8');
const componentsCss = () => readFileSync(resolve(process.cwd(), 'src/core/ui/components.css'), 'utf8');

/** 本包可改域（其余域在跑代理地盘，不纳入断言） */
const EDITABLE = ['diary', 'home', 'cinema', 'clipbook', 'encrypt', 'favorites', 'belongings', 'pomodoro', 'review', 'attach'];

describe('enh-sweep-c：.bz-panel-mtop 移动全屏顶距', () => {
  it('样式库：≤768px 断点内 44px 顶距（max 安全区）+ 首子元素顶距归零', () => {
    const s = componentsCss();
    const m = s.match(/@media \(max-width: 768px\) \{[\s\S]*?\.bz-panel-mtop \{[^}]*\}/);
    expect(m).not.toBeNull();
    expect(m![0]).toContain('max(44px');
    expect(m![0]).toContain('!important');
    expect(s).toContain('.bz-panel-mtop > div:first-child');
  });

  it('全屏面板根节点接线：各域挂载点（markup 单源）', () => {
    expect(src('src/home/layouts/river/render.ts')).toContain('bz-home-panel bz-panel-mtop'); // issue 243 markup 单源 render.ts
    expect(src('src/favorites/layouts/board/render.ts')).toContain('bz-fav-panel bz-main-panel bz-fav-scope'); // issue 242 markup 单源 render.ts（bz-panel-mtop 随移动端挂载）
    expect(src('src/belongings/layouts/poster/render.ts')).toContain('bz-bel-panel bz-panel-frame bz-panel-mtop'); // issue 237 markup 单源 render.ts
    const clip = src('src/clipbook/render.ts'); // issue 247 markup 单源 render.ts
    expect(clip).toContain('bz-clip-frame bz-panel-mtop');
    expect(clip).toContain('bz-clip-mob-detail bz-panel-mtop'); // 移动详情屏2 overlay 自带避让
    expect(src('src/encrypt/ui.ts')).toContain("classList.add('bz-panel-mtop')");
    expect(src('src/review/ui.ts')).toContain("classList.add('bz-panel-mtop')");
    // diary 已随 ADR-0230 从 core 面板壳（.bz-diary-mob bz-panel-mtop）换成拟物全屏场景
    // （.bz-diary-scene，position:fixed;inset:0）：域根不再是任何面板帧，与 cinema 的整屏
    // 布局域同档，故不再挂 bz-panel-mtop（挂上去只会得到一份无用的顶距垫）。
    const diaryUi = src('src/diary/ui.ts');
    expect(diaryUi).toContain("root.className = 'bz-diary-scene'");
    expect(diaryUi).not.toContain('bz-panel-mtop');
    // 番茄钟原「随 mfs 开关同挂摘」接线已随「移动端默认全屏」特性全链退役
  });

  it('接入域头行不再自带 safe-area 垫顶（顶距由工具类统一接管，防双份）', () => {
    expect(css('favorites')).not.toMatch(/bz-fav-head \{[^}]*safe-area-inset-top/);
    expect(css('belongings')).not.toMatch(/bz-bel-head \{[^}]*safe-area-inset-top/);
    expect(css('cinema')).not.toMatch(/bz-cinema-head \{ padding-top: max\(12px/);
    expect(css('clipbook')).not.toMatch(/bz-clip-mob-top \{[^}]*safe-area-inset-top/);
    expect(css('clipbook')).not.toMatch(/bz-clip-mob-detail-top \{[^}]*safe-area-inset-top/);
    expect(css('diary')).not.toMatch(/bz-diary-mob \{[^}]*padding-top: max\(12px/);
    expect(css('diary')).not.toMatch(/bz-diary-mob \.bz-diary-head \{[^}]*padding-top/);
    expect(css('home')).not.toMatch(/bz-home-hero \{[^}]*env\(safe-area-inset-top/);
  });

  it('打赏弹窗手机端为底部抽屉（2026-12-31 与其余五插件统一），不再写全屏顶部硬编码留白', () => {
    const s = src('src/core/reward-dialog.css');
    const at = s.indexOf('@media (max-width: 820px)');
    expect(at).toBeGreaterThan(-1);
    const block = s.slice(at);
    expect(block).toMatch(/\.bz-overlay-mask\.bz-rw-mask \{[^}]*align-items: flex-end/);
    expect(block).toMatch(/\.bz-overlay-popup\.bz-rw-modal \{[^}]*bottom: 0/);
    expect(block).toContain('border-radius: 14px 14px 0 0');
    expect(block).toContain('safe-area-inset-bottom');
    expect(s).not.toContain('padding-top: max(44px');
    expect(s).not.toMatch(/top:\s*env\(safe-area-inset-top/);
  });
});

describe('enh-sweep-c：触控热区扫尾', () => {
  it('coarse 外扩档落位（修复批 B 收编 core .bz-touch-target：favorites/belongings/encrypt 等挂类，其余域留域内块）', () => {
    // 收编域：外扩本体在 core components.css，域内模板挂共享类（热区档位随类）
    expect(componentsCss()).toMatch(/\.bz-touch-target::after/);
    expect(src('src/favorites/layouts/board/render.ts')).toContain('bz-touch-target'); // issue 242 markup 单源 render.ts：移动 ✕ 关闭钮挂 44px 触控档
    expect(src('src/belongings/layouts/poster/render.ts')).toContain('bz-touch-target'); // issue 237 markup 单源 render.ts
    expect(src('src/encrypt/ui.ts')).toContain('bz-touch-target--xl');
    // 未收编域（attach 为 padding 抬档形态 / review·pomodoro 保留 padding·视觉抬档块；
    // cinema 走查批 C-8、home 活动河改版（issue 232）均收编/退役，不再持域内块）：域内仍持有 pointer:coarse 块
    for (const d of ['review', 'pomodoro', 'attach']) {
      expect(css(d), d).toMatch(/@media \(pointer: coarse\)/);
    }
    // 收编域不再复制 ::after 外扩（防双份外扩）
    for (const d of ['favorites', 'belongings', 'encrypt', 'diary']) {
      expect(css(d), d).not.toMatch(/inset: -(6|8|12)px/);
    }
  });

  it('clipbook 移动端动作钮已原型文字化（m3 逐字：无 icon-btn / 无 44px 抬升档）', () => {
    const c = css('clipbook');
    expect(c).not.toMatch(/\.bz-clip-mob-detail-top \.bz-icon-btn/);
    expect(c).not.toMatch(/\.bz-clip-mob-top \.bz-icon-btn/);
    expect(c).toMatch(/\.bz-clip-mob-act\s*\{/); // 顶栏「搜索/关闭」文字钮
    expect(c).toMatch(/\.bz-clip-mob-save\s*\{/); // 详情「存为剪藏」文字钮
  });

  it('横滑标签 44px 档（favorites issue 219b 磁贴行取代；cinema 午夜场走 1:1 探索稿 .m-chips 原生档、旧 .bz-cinema-panel 死段已随纯清理批退役；belongings 用户拍板缩小让位）', () => {
    expect(css('favorites')).toMatch(/pointer: coarse[\s\S]*bz-fav-tags button[^}]*min-height: 44px/);
    // belongings/cinema：均不持 44px 档（belongings 用户拍板；cinema 午夜场原型逐字档）
    expect(css('belongings')).not.toMatch(/bz-mobstrip-chip \{[^}]*min-height: 44px/);
    expect(css('cinema')).not.toMatch(/bz-mobstrip-chip \{[^}]*min-height: 44px/);
  });
});

describe('enh-sweep-c：小字号扫尾', () => {
  it('可改域 styles.css 无 9px/10px 字号（.bz-clip-favchip.sm 8px 装饰性例外）', () => {
    for (const d of EDITABLE) {
      const hits = [...css(d).matchAll(/font-size:\s*(9|10)px/g)].map((h) => `${d}: ${h[0]}`);
      expect(hits).toEqual([]);
    }
    expect(css('clipbook')).toContain('font-size: 8px'); // 14px 框 favicon 回退字 chip，装饰性
  });

  it('样式库计数同步抬档（.bz-chip-cnt 11px）', () => {
    expect(componentsCss()).toMatch(/\.bz-chip-cnt \{ margin-left: 2px; font-size: 11px;/);
  });
});

describe('enh-sweep-c：静态 z-index 退役（favorites/belongings）', () => {
  it('css 不再持有 100000/110000 静态档；面板 topifyZ 发号，弹窗壳 z 发号归 core uiModal（allocZ）', () => {
    for (const d of ['favorites', 'belongings']) {
      const s = css(d);
      expect(s).not.toContain('z-index: 100000');
      expect(s).not.toContain('110000');
      // 面板仍走 topifyZ（ADR-0067）；表单/详情自绘遮罩已随壳收编 uiModal（issue 365 第 5 项），
      // 遮罩创建即 allocZ 发号，域内不再自挂 topifyZ(mask)
      expect(src(`src/${d}/ui.ts`).match(/topifyZ\(overlay\)/)).not.toBeNull();
      expect(src(`src/${d}/ui.ts`)).toContain('uiModal(');
      expect(src(`src/${d}/ui.ts`)).not.toMatch(/topifyZ\(mask\)/);
    }
  });
});

describe('enh-sweep-c：杂项打磨', () => {
  it('review：遮罩收编 core 单源（统计/历史走 .bz-overlay-mask，quiz 保留）+ 滚动条隐藏收敛 core 界面级单源 + 死规则清理', () => {
    // issue 365：统计/历史弹窗遮罩底/blur 上收 core .bz-overlay-mask（TS 挂类，id 留作 DOM 钩子）；
    // #quiz-mask 入口休眠且刻意自绘，保留原声明
    const s = css('review');
    expect(s).not.toContain('#review-stats-mask {');
    expect(s).not.toContain('#review-history-mask {');
    expect(s, '#quiz-mask 刻意保留自绘').toMatch(
      /#quiz-mask\s*\{[^}]*backdrop-filter: blur\(var\(--bz-overlay-blur\)\)/
    );
    expect(s.match(/backdrop-filter/g)?.length).toBe(1); // 仅 quiz-mask 一处
    const ts = src('src/review/stats-ui.ts');
    expect(ts.match(/className = 'bz-overlay-mask'/g)?.length).toBe(2); // 统计 + 历史两处
    // 滚动条隐藏收敛 core 界面级单源（ADR-0122 / issue 277）：core 规则在册 + review 域内不再重复定义
    expect(componentsCss()).toMatch(/#review-entries-container[^{]*\{[^}]*scrollbar-width: none/);
    expect(s).not.toMatch(/scrollbar-width|::-webkit-scrollbar/);
    expect(s).not.toContain('#review-watch-folders'); // 监听文件夹 chip 渲染已退役
    expect(s).not.toContain('bz-review-watch-chip');
    expect(s).not.toContain('bz-sprint-block');
  });

  it('死选择器清理：diary text--locked / encrypt 旧清单卡视图', () => {
    expect(css('diary')).not.toContain('text--locked');
    expect(css('encrypt')).not.toMatch(/\.bz-encrypt-card\b/);
    expect(css('encrypt')).not.toMatch(/\.bz-encrypt-head\b/);
    expect(css('encrypt')).not.toMatch(/\.bz-encrypt-empty\b/);
  });

  it('favorites 磁贴计数=纯文本紧贴名后（issue 219c 口径延续；ADR-0101 无计数胶囊类）', () => {
    expect(css('favorites')).not.toContain('bz-fav-chip-cnt');
    expect(src('src/favorites/ui.ts')).not.toContain('bz-fav-chip-num');
    expect(src('src/favorites/layouts/board/render.ts')).not.toContain('bz-fav-chip-num'); // issue 242 markup 单源
    expect(src('src/favorites/layouts/board/render.ts')).toContain('data-fav-tag');
    expect(css('favorites')).not.toContain('bz-fav-mobchip-cnt');
  });

  it('favorites 磁贴选择器 >0,1,1 提级（issue 219f 口径延续：抗 reset button 0,1,1 基线）', () => {
    expect(css('favorites')).toContain('.bz-fav-scope .bz-fav-tags button {');
  });
});

describe('enh-sweep-c：lucide 收尾', () => {
  it('encrypt：状态栏与抽屉头锁图标换 lucide（新增 lock-open 路径）', () => {
    expect(src('src/encrypt/vault-assets-view.ts')).toContain("'lock-open'");
    expect(src('src/encrypt/index.ts')).not.toMatch(/🔒|🔓/);
    expect(src('src/encrypt/ui.ts')).not.toMatch(/🔒|🔓|🔐/);
  });

  it('review：对错标记与排除名单关闭钮去文本符号（lucide check/x）', () => {
    expect(src('src/review/render.ts')).toContain('data-lucide="check"');
    expect(src('src/review/render.ts')).toContain('data-lucide="x"');
    expect(src('src/review/render.ts')).not.toMatch(/bz-mark ok \$\{size\}">✓/);
    // 排除名单已收敛为通用 list 行（.bz-setlist-remove 文本按钮）；无文本符号 ✕ 回潮
    expect(src('src/review/settings-schema.ts')).toContain("type: 'list'");
    expect(src('src/review/settings-schema.ts')).not.toContain("✕");
  });
});

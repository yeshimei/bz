// @vitest-environment node
// D3 直写守门（可靠写契约收官）：扫描 src 下全部 .ts 中绕过 core/storage 契约的 vault/adapter
// 写类 API 直写。违规 = 白名单外命中；白名单清单制——每条豁免必须注明理由，条目失去对应
// 命中即报过期（逼清单短而准）。豁免口径见 d3-write-gate-engine.ts 头注释：
// 注释/字符串内 API 名不构成命中；enqueueFileTask/updateFileSections/mergeWriteSections
// 区域内的直写属契约队列内 IO，自动合规（D3 收编后的 diary/store.ts、bookshelf/epub-notes.ts）。
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { scanRawVaultWrites, type GateHit } from './d3-write-gate-engine';

const SRC_ROOT = fileURLToPath(new URL('../../src', import.meta.url));

/** 递归收集 src 下全部 .ts 文件（styles.css 不在扫描面；node:fs 只读不写） */
function collectTsFiles(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) out.push(...collectTsFiles(full));
    else if (name.endsWith('.ts')) out.push(full);
  }
  return out;
}

/** 白名单清单制：文件级豁免（路径正则，POSIX 斜杠，src/ 前缀）。每条必须写明豁免理由。 */
const WHITELIST: Array<{ file: RegExp; reason: string; /** 防回归哨兵：预期零命中，只参与哨兵断言不参与新鲜度检查 */ sentinel?: boolean }> = [
  {
    file: /^src\/core\/storage\.ts$/,
    reason: '契约本体：三原语（串行队列/段写/留档）的原始 vault IO 实现集中于此，是豁免的定义基准',
  },
  {
    file: /^src\/core\/json-store\.ts$/,
    reason: 'jsonStore 薄封装哨兵：现无裸写（转发 jsonFileStore）；此文件一旦出现直写即违约',
    sentinel: true,
  },
  {
    file: /^src\/core\/self-update\.ts$/,
    reason: '自更新（2026-09-26）：覆盖插件目录 main.js/styles.css/manifest.json 三件套，升级协议自有顺序，非域数据文件',
  },
  {
    file: /^src\/core\/reader-install\.ts$/,
    reason:
      'bz reader 安装器（ADR-0284）：把**另一个** Obsidian 插件的三件套写进 <configDir>/plugins/bz-reader/，' +
      '落盘顺序（manifest 最后）是升级协议的一部分，非域数据文件；同 self-update 先例',
  },
  {
    file: /^src\/core\/node-runtime-install\.ts$/,
    reason:
      '便携 Node 运行时（2026-10-28 对外分发）：把官方 node 二进制写进 downloads/tools/node-runtime/，' +
      '是插件资产而非域数据文件，不进 json 段写原语；写完立刻用 -v 验证，跑不起来就删掉',
  },
  {
    file: /^src\/core\/bundle-asset\.ts$/,
    reason:
      '目录包解包（2026-10-28）：tar 条目逐个 writeBinary 落 downloads/tools/，是插件资产而非域数据文件，' +
      '不进 json 段写原语；顺序性由「整包解完才写就绪标记」保证（半截目录无标记 = 下次重解）',
  },
  {
    file: /^src\/core\/dep-runtime\.ts$/,
    reason:
      '本地运行时依赖（2026-11-01）：Python / ffmpeg 的归档解包结果逐个 writeBinary 落 downloads/tools/，' +
      '与 node-runtime-install / bundle-asset 同类——是插件资产而非域数据文件，不进 json 段写原语；' +
      '顺序性由「整目录解完再跑探针验证，验不过整目录删掉」保证（无标记文件，判据就是能不能跑）',
  },
  {
    file: /^src\/core\/env-check\.ts$/,
    reason:
      '环境自检（2026-10-28）：写一个 .bz-write-probe 立刻删掉，只为判「这个目录能不能写」——' +
      '它不产出任何数据，走 json 段写原语反而会污染数据目录',
  },
  {
    file: /^src\/encrypt\/data\.ts$/,
    reason: 'D2 已收编域：.safe.enc/staging 密文走 adapter 自有原子写协议（tmp 写成后替换，防半截密文）；解密产出 md/附件为用户文档写',
  },
  {
    file: /^src\/smartcat\/memory\.ts$/,
    reason: 'D3 收编清单外（smartcat 记忆库 json+vec，自研串行与 .bak 留档）——遗留项，另票收编后移除本条',
  },
  {
    file: /^src\/secondbrain\/store-file\.ts$/,
    reason: '自研模块级串行链（json+vec+冲突文件全链互斥，强于 per-path 队列，拆入 enqueueFileTask 反而丢互斥）；损坏留档已对齐 core CONFIG/.CORRUPT（D3）',
  },
  {
    file: /^src\/secondbrain\/vector-store\.ts$/,
    reason: 'secondbrain.vec 二进制写，不在 json 段写原语范围；写时机受 store-file 串行链约束',
  },
  {
    file: /^src\/knowledge\/note-gen\.ts$/,
    reason: '文献/笔记类用户文档写：视频转文献笔记生成与 frontmatter 回填（md 用户笔记，非插件私有数据）',
  },
  {
    file: /^src\/knowledge\/note-edit\.ts$/,
    reason:
      '知识盒笔记 md 用户文档写（2026-10-26 列表右键菜单：添加/删除来源、改领域）——一次性读改写 frontmatter ' +
      '行级手术，无插件私有数据竞态面；口径同 note-gen 的 upgradeNoteSourceInFile 与 source-retire',
  },
  {
    file: /^src\/knowledge\/source-retire\.ts$/,
    reason: '知识盒卡片 md 用户文档写（issue 336/ADR-0149 source 退役：删除降级/摘除行级手术，同 note-gen upgradeNoteSourceInFile 口径——一次性读改写用户笔记，无插件私有数据竞态面）',
  },
  {
    file: /^src\/knowledge\/tack\.ts$/,
    reason:
      '知识盒笔记 md 用户文档写（2026-10-26「挂到笔记…」/ADR-0262：把图版/影像的媒体追加到另一篇笔记末尾）' +
      '——只动文件末尾的一次性读改写，无插件私有数据竞态面；口径同 note-edit 与 note-gen 的 upgradeNoteSourceInFile',
  },
  {
    file: /^src\/clipbook\/save\.ts$/,
    reason: '剪藏 md 用户文档写（归档/网页剪藏/*.md）；news.json/clipbook.json 数据写已 D2 收编',
  },
  {
    file: /^src\/clipbook\/ui\.ts$/,
    reason: '剪藏条目「另存为笔记」md 用户文档写（一次性建条，无读改写竞态面）+ 已保存条目划词锚定直写（issue 329，用户文档读改写，同 clipbook/save 口径）',
  },
  {
    file: /^src\/cinema\/ui\.ts$/,
    reason: '影视笔记 md 用户文档写（建《片名》.md + fileManager.processFrontMatter 写 frontmatter，Obsidian 内建语义）',
  },
  {
    file: /^src\/gameshelf\/notes\.ts$/,
    reason: '游戏笔记 md 用户文档写（issue 368：建《名》.md + fileManager.processFrontMatter 管辖键 upsert，Obsidian 内建语义，口径同 cinema/ui）',
  },
  {
    file: /^src\/gameshelf\/posters\.ts$/,
    reason: '游戏海报图片二进制附件写（issue 368 增补：adapter.writeBinary 至海报文件夹 CONFIG/游戏海报，用户附件非插件私有数据，同 cinema/douban-queue 先例）',
  },
  {
    file: /^src\/cinema\/recommend\.ts$/,
    reason: '影视笔记 md 用户文档写（AI 推荐一键想看建条，含防重名前置拦截）',
  },
  {
    file: /^src\/cinema\/douban-fetcher\.ts$/,
    reason: '影视笔记 md 用户文档写（ADR-0129 抓取回填 frontmatter + 正文海报 embed，vault.process 原子读改写，口径同 cinema/ui）',
  },
  {
    file: /^src\/cinema\/review-in-note\.ts$/,
    reason: '影视笔记 md 用户文档写（2026-11-21 影评入笔记：正文 <BZ-MOVIE> 标记区批量迁入/清除与界面↔正文同步，vault.process 原子读改写，口径同 cinema/douban-fetcher 与 bookshelf/notes）',
  },
  {
    file: /^src\/cinema\/douban-queue\.ts$/,
    reason: '海报图片二进制附件写（ADR-0129 adapter.writeBinary 至 CONFIG/MOVIE POSTER，用户附件非插件私有数据，同 vector-store 先例）',
  },
  {
    file: /^src\/bookshelf\/notes\.ts$/,
    reason: '书评/划线 md 用户笔记写，vault.process 原子读改写（audit D 已收口，Obsidian 内建单步语义）',
  },
  {
    file: /^src\/clipbook\/image-save\.ts$/,
    reason: '剪藏正文图片落盘（issue 329）：图片二进制附件写（writeUniqueBinary 范式，用户附件非插件私有数据，同 douban-queue 先例）+ 已存剪藏 md 图片换链直写（用户文档写，口径同 clipbook/save）',
  },
  {
    file: /^src\/auto-summary\/processor\.ts$/,
    reason: '剪藏 frontmatter md 写回：写前重读最新内容仅合并目标字段（P1-21 防盲写），md 文件操作不套 json 原语（D3 拍板保留）',
  },
  {
    file: /^src\/people\/me-avatar\.ts$/,
    reason: '「我」的头像图片二进制附件写（issue 529：adapter.writeBinary 至 CONFIG/FACES/我/avatar.<ext>，用户附件非插件私有数据，同 gameshelf/posters 与 cinema/douban-queue 先例）',
  },
  {
    file: /^src\/diary\/media-import\.ts$/,
    reason: '写作内页「＋ 贴一件」的媒体入库（ADR-0233）：本机挑的照片/录音/视频经 vault.createBinary 写进附件位置（落点优先 fileManager.getAvailablePathForAttachment，退回 我的/日记/附件/），用户附件非插件私有数据，同 clipbook/image-save 与 gameshelf/posters 先例。**本文件只准写二进制附件**：一旦出现 md/正文直写，须拆文件或改本条目',
  },
  {
    file: /^src\/diary\/convert\.ts$/,
    reason:
      '日记格式互转（2026-11）：用户显式触发的整库迁移，按源文件逐个创建目标/回收原文件，' +
      '每份处理独立 try + 失败回滚，不属于单条日记的日常写（日常写仍走 diary/store.ts 的 enqueueFileTask），故豁免',
  },
  {
    file: /^src\/core\/announcement-seen\.ts$/,
    reason:
      '公告共用已读（2026-12-31 六插件统一规格 §2.3）：<configDir>/bz-announcement-seen.json 是**六个插件共用**的小文件，' +
      '读写协议由规格钉死（vault.adapter.read / write / exists）；它不属于 bz 私有数据目录，不走 json 段写原语，' +
      '单个 JSON 一次覆盖写（只追加 id、最多 50 条），写失败静默不拦弹窗',
  },
  // 467：src/people/datasource.ts 的 writeBinary 豁免随「头像入库明文目录」一并退役——
  // 头像现在作为密文附件进保库记录（写路径全在 SafeManager 内，encrypt/data.ts 自有豁免）。
];

/** 读真实 src（POSIX 相对路径，src/ 前缀） */
const FILES = collectTsFiles(SRC_ROOT).map((full) => ({
  path: 'src/' + relative(SRC_ROOT, full).split('\\').join('/'),
  content: readFileSync(full, 'utf8'),
}));

const violationsOf = (hits: GateHit[]): GateHit[] => hits.filter((h) => !WHITELIST.some((w) => w.file.test(h.path)));

describe('D3 直写守门：扫描 src/**/*.ts', () => {
  it('扫描面非空（src 下 .ts 文件已收集）', () => {
    expect(FILES.length).toBeGreaterThan(50);
  });

  it('白名单外的裸直写 = 违规（当前必须为零）', () => {
    const violations = violationsOf(scanRawVaultWrites(FILES));
    if (violations.length) {
      const detail = violations.map((v) => `  ${v.path}:${v.line}  ${v.api}  ← ${v.snippet}`).join('\n');
      throw new Error(
        `发现 ${violations.length} 处契约外裸直写，请改走 core/storage 契约` +
          `（enqueueFileTask/updateFileSections/jsonFileStore）；确属例外请进 WHITELIST 并注明理由：\n${detail}`
      );
    }
  });

  it('白名单新鲜度：非哨兵条目失去对应命中即过期（清单短而准）', () => {
    const hits = scanRawVaultWrites(FILES);
    const stale = WHITELIST.filter((w) => !w.sentinel && !hits.some((h) => w.file.test(h.path)));
    if (stale.length) {
      throw new Error(
        '白名单条目已无对应直写命中（收编完成请移除条目）：\n' +
          stale.map((s) => `  ${s.file.source} — ${s.reason}`).join('\n')
      );
    }
  });

  it('哨兵：core/json-store.ts 必须保持零裸写（薄封装转发 jsonFileStore）', () => {
    const hits = scanRawVaultWrites(FILES).filter((h) => h.path === 'src/core/json-store.ts');
    expect(hits).toEqual([]);
  });
});

describe('D3 直写守门引擎自检（白名单命中/未命中）', () => {
  const scanOne = (path: string, content: string): GateHit[] => scanRawVaultWrites([{ path, content }]);

  it('未命中白名单：裸 vault.modify/adapter.write 即违规，报行号与 API', () => {
    const hits = scanOne(
      'src/fake-domain/data.ts',
      [
        'export async function save() {',
        '  await app.vault.modify(f, content);',
        '}',
        'await adapter.write(p, s);',
      ].join('\n')
    );
    expect(hits).toHaveLength(2);
    expect(hits[0]).toMatchObject({ path: 'src/fake-domain/data.ts', line: 2 });
    expect(hits[0].api).toContain('vault.modify');
    expect(hits[1].api).toContain('adapter.write');
  });

  it('命中白名单：同一内容落在白名单文件 → 扫描器报命中、清单可豁免', () => {
    const hits = scanOne('src/cinema/ui.ts', 'await app.vault.create(filePath, content);');
    expect(hits).toHaveLength(1);
    expect(WHITELIST.some((w) => w.file.test(hits[0].path))).toBe(true);
  });

  it('注释与字符串/正则字面量里的 API 名不构成命中', () => {
    const hits = scanOne(
      'src/fake-domain/a.ts',
      [
        '// 写盘收口 vault.process 原子读改写',
        '/* vault.modify(f, c) */',
        'const tip = "请勿直接 vault.create(p, c)";',
        "const re = /vault\\.modify\\(/g;",
        'const tpl = `see vault.modify(x)`;',
      ].join('\n')
    );
    expect(hits).toEqual([]);
  });

  it('契约队列内 IO 豁免：enqueueFileTask 区域内的直写自动合规（diary/epub-notes 收编形态）', () => {
    const hits = scanOne(
      'src/fake-domain/b.ts',
      [
        'export async function writeFile(p: string) {',
        '  await enqueueFileTask(p, async () => {',
        '    const f = app.vault.getAbstractFileByPath(p);',
        '    if (f) await app.vault.modify(f, c);',
        '    else await app.vault.create(p, c);',
        '  });',
        '}',
        'await updateFileSections(p, (cur) => ({ a: 1 }));',
      ].join('\n')
    );
    expect(hits).toEqual([]);
  });

  it('队列区域之外的直写仍被抓（区域豁免不外溢）', () => {
    const hits = scanOne(
      'src/fake-domain/c.ts',
      ['await enqueueFileTask(p, async () => {', '  await app.vault.modify(f, c);', '});', 'await app.vault.modify(f2, c2);'].join('\n')
    );
    expect(hits).toHaveLength(1);
    expect(hits[0].line).toBe(4);
  });

  it('API 覆盖：createBinary/process/writeBinary/modifyBinary/append 命中；createFolder/processFrontMatter 不误报', () => {
    const hits = scanOne(
      'src/fake-domain/d.ts',
      [
        'await app.vault.createFolder(dir);',
        'await app.fileManager.processFrontMatter(file, fn);',
        'await app.vault.createBinary(a.path, buf);',
        'await app.vault.process(file, fn2);',
        'await vault.writeBinary(path, buf);',
        'await vault.modifyBinary(f, buf);',
        'await adapter.append(logPath, line);',
      ].join('\n')
    );
    const apis = hits.map((h) => h.api);
    expect(apis.some((a) => a.includes('vault.createBinary'))).toBe(true);
    expect(apis.some((a) => a.includes('vault.process'))).toBe(true);
    expect(apis.some((a) => a.includes('vault.writeBinary'))).toBe(true);
    expect(apis.some((a) => a.includes('vault.modifyBinary'))).toBe(true);
    expect(apis.some((a) => a.includes('adapter.append'))).toBe(true);
    expect(apis.some((a) => a.includes('createFolder') || a.includes('processFrontMatter'))).toBe(false);
  });

  it('模板串 ${} 插值内的代码照常扫描（不因模板串整体吞掉而漏报）', () => {
    const hits = scanOne('src/fake-domain/e.ts', ['const msg = `x ${app.vault.modify(f, c)} y`;'].join('\n'));
    expect(hits).toHaveLength(1);
  });

  it('除号不误判为正则（正则启发式不吞后续代码）', () => {
    const hits = scanOne(
      'src/fake-domain/f.ts',
      ['const half = total / 2;', 'await app.vault.modify(f, c);'].join('\n')
    );
    expect(hits).toHaveLength(1);
    expect(hits[0].line).toBe(2);
  });

  it('return 后的正则字面量被整体置空（不把正则内容当代码）', () => {
    const hits = scanOne(
      'src/fake-domain/g.ts',
      ['function f() {', '  return /app\\.vault\\.modify\\(/;', '}', 'await app.vault.modify(f, c);'].join('\n')
    );
    expect(hits).toHaveLength(1);
    expect(hits[0].line).toBe(4);
  });
});

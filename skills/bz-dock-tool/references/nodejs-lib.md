# 工具坞工具调用 npm 库

工具坞只会「起一个进程 + 读四行协议」，它不认 npm 包、也不替谁装依赖。
所以「用库」这件事全部落在你怎么组织文件上。

结论先给：**有 npm 依赖就拆成两个目录 —— 库（独立 node 项目）+ 外壳（工具坞工具）**。
不要试图在工具坞目录里 `npm i` 一堆东西，也不要试图用 `file:` 把本地库引进来。

## 一、先判断走哪条

| 情况 | 形态 |
|---|---|
| 只用 `node:*` 内置模块 | 单文件 `main.mjs`，复制骨架即可（默认） |
| 要 1~2 个能内联的小函数 | 仍然单文件，抄进去 |
| 要 npm 依赖（sharp / axios / playwright / 数据库驱动 …） | 拆库 + 外壳，见下 |
| 依赖带平台二进制（sharp / canvas / esbuild） | 必须拆库：这类包体积大且绑平台。放 vault 里要确保该目录被排除（Obsidian `userIgnoreFilters`、同步工具的忽略规则），否则会被索引/同步来回搬 |

判据：**`package.json` + `node_modules` 一旦出现在工具坞工具目录里，就已经错了。**
工具目录应该只有 manifest / 主脚本 / 运行时产物 / README。

## 二、目录长什么样

```
① 库 —— 独立 node 项目，放代码区或 vault 的 CONFIG/SCRIPTS 下（只要不在工具目录里）
E:\Obsidian\<vault>\CONFIG\SCRIPTS\NodeJs\photo-frame\
├── package.json          name / version / exports / bin / dependencies
├── package-lock.json
├── index.mjs             稳定入口，只 re-export src/index.mjs
├── index.d.ts            手写类型（可选，但调用方会舒服很多）
├── src/*.mjs             业务，按职责切，别写单体
├── bin/<cli>.mjs         人类能直接跑的 CLI
├── assets/               随包资源（字体、模板）
├── test/*.test.mjs       node --test
└── node_modules/         ★ 全机唯一一份依赖

② 外壳 —— vault 里的工具坞工具，只有这些
<vault>/CONFIG/SCRIPTS/DockTools/photo-frame/
├── manifest.json         entry: { cmd:"node", args:["adapter.mjs"] }
├── adapter.mjs           参数 → 调库 → 协议行 → 记账（约 150 行）
├── state.json  runs.jsonl  heartbeat.json  data.json
└── README.md
```

库能 `cd 库目录 && npm i && node bin/x.mjs` 独立跑，也能 `npm publish`。
外壳没有一行业务、没有一个依赖。库换语言重写，外壳都不用动。

## 三、外壳怎么引库

**用真实路径 import，不要用包名。** 包名要经过 `node_modules` 解析，就得在外壳里
`npm i @scope/x`，于是 `package.json` / `node_modules` 又回来了。

```js
// adapter.mjs 顶部
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const DIR = path.dirname(fileURLToPath(import.meta.url));

// 优先按相对位置算（库和外壳都在 CONFIG/SCRIPTS 下，整包搬家不用改代码），
// 位置对不上再用环境变量指过去。
const LIB_ENTRY = process.env.PHOTO_FRAME_LIB
  ?? path.resolve(DIR, '../../NodeJs/photo-frame/index.mjs');

let lib;
try {
  lib = await import(pathToFileURL(LIB_ENTRY).href);
} catch (e) {
  step(`找不到 photo-frame 库：${LIB_ENTRY}`);
  step('改 adapter.mjs 顶部的 LIB_ENTRY，或设环境变量 PHOTO_FRAME_LIB');
  return fail('库没找到', 'config', String(e?.message ?? e));
}
```

为什么这样能行：Node 从**库的真实位置**向上找 `node_modules`，直接命中 `库目录/node_modules`。
外壳从头到尾不碰依赖。

代价三条，写在 README 里让人知道：库挪了要改一行（或设环境变量）；升级库 = 去库目录 `git pull && npm i`；
给别人要连库目录一起给。

## 四、依赖三级解析（库内部）

库的 `runtime.mjs` 负责拿依赖，顺序：**自身 → 全局 → 安装**。

| 级 | 位置 | 判据 |
|---|---|---|
| ① 自身 | `库目录/node_modules` | `createRequire(库/package.json).resolve(name)` 能解析 |
| ② 全局 | `%APPDATA%\npm\node_modules`、`dirname(execPath)/node_modules`、`dirname(execPath)/../lib/node_modules`、`NODE_PATH` 各段 | 同上，且版本满足 `dependencies` |
| ③ 安装 | `库目录/node_modules` | spawn node 跑 npm-cli，装完**再走一遍 ①** 验证 |

四条实现规则，每条都踩过：

1. **ESM 静态 `import 'sharp'` 管不到全局。** Node 只认 `node_modules` 链，绝不读 `npm root -g`。
   所以库内一律「先解析路径 → 再 `import()`」，不能写顶层静态 import。
2. **目录在 ≠ 能用。** `@img/sharp-win32-x64` 目录还在但 `package.json`/libvips 丢了，
   `require` 直接抛 `Could not load the sharp module`。必须真加载一次才算命中，失败就继续下一级。
3. **全局那份要校验版本。** 全局可能是 0.32 而 `package.json` 要 `^0.35.5`，直接用会让出图结果悄悄变。
   不满足就跳过，并在 `--check` 里写明「全局有 0.32，要求 ^0.35.5，已跳过」。
4. **调 npm 必须经 node，不能 spawn `npm`。** 见下节。
5. **装依赖要 `--include=optional`。** sharp 的平台二进制在 optionalDependencies，漏了会装出「包在但跑不起来」。
6. **装完必须同进程再 require 一次。** 装成功 ≠ 能加载。两个实例同时首跑要加 `.installing` 锁（pid + 时间戳）。

`--check` / `--doctor` 模式要输出每个依赖的**来源**：`sharp 0.35.5（libvips 8.18.7）← 自身`。

## 五、Windows 上的四个硬坑

**① `shell:false` 下 `npm` / `npx` 必然 ENOENT。**
它们是 `.cmd`，不是可执行文件。bz 只对 `cmd` 以 `.cmd`/`.bat` 结尾的自动开 shell，
所以 `cmd:"npm"` 或 `cmd:"npx"` 会直接失败。两条出路：

```js
// 推荐：node 直调 npm-cli，不过 cmd.exe，中文路径安全
const npmCli = path.join(path.dirname(process.execPath), 'node_modules', 'npm', 'bin', 'npm-cli.js');
spawnSync(process.execPath, [npmCli, 'install', '--omit=dev', '--include=optional'], { cwd: libDir });

// 兜底：确实要用 npm/npx 命令时显式开 shell
{ cmd: 'npx', args: ['--version'], shell: true }
```

**② 环境变量不继承，PATH 继承。**
bz 注入的是 `env: dockEnv(...)`（替换整个 env，不合并 `process.env`），所以只有 `BZ_DOCK_*` 可见；
但 Windows 的 PATH 照样继承，`%APPDATA%\npm` 在。推论：**不能靠 `NODE_PATH` 找库**，只能按固定候选路径查。

**③ exFAT 建不了 symlink / junction。**
工具坞常在 E 盘（vault 所在），如果是 exFAT，`npm i file:../库` 直接 `EISDIR: illegal operation on a directory, symlink`。
`npm i --install-links` 能绕过（解压复制而非链接），但那会**在外壳里生成 node_modules** —— 也就是回到第一节说的错。
所以别走 `file:` / `npm link` / junction 这三条路。

**④ `params.default` 不会自动下发。**
`buildArgs` 只传用户存过的值，不补 manifest 里的 `default`。
adapter 必须自己写兜底默认值，否则「用户没填过」和「用户填了空」分不开。

## 六、资源定位

库里的字体、模板、配置一律按自身位置找，**不碰 cwd**（三种接法下 cwd 都可能是工具坞目录）：

```js
const FONT_DIR = new URL('../assets/fonts/', import.meta.url);
```

如果资源要给 native 模块用（fontconfig 之类），环境变量必须在**加载依赖之前**设：

```js
process.env.FONTCONFIG_FILE = writeFontsConf();   // ① 先设
const sharp = await loadDep('sharp');             // ② 后 require
```

字体自检别用「渲染结果两两不同」当判据 —— fontconfig 找不到 family 会安静地拿目录里**任意**一款顶上，
撞车检测抓不到。要直接读 TTF 的 `name` 表核对 family 名。

## 七、库与外壳的边界

| 边界 | 规则 |
|---|---|
| stdout | 库内**一行都不准**往 stdout 写。进度只走 `onStep` / `onProgress` 回调，`[bz-*]` 只在外壳出现 |
| 环境变量 | 库里搜不到 `BZ_DOCK`。runId / runs.jsonl / heartbeat / 预算自退全在外壳 |
| 状态文件 | 库不写固定路径。`stateFile` 由调用方传，不传就是内存态（无副作用） |
| 资源 | 一律 `import.meta.url`，不用 cwd、不用外壳传参 |
| 预算 | 库接受 `budgetMs` / `signal`，到点留好现场（剩几件）再返回；外壳负责 8.5 分钟自退（bz 10 分钟硬杀） |

## 八、拆完怎么验收

不是看截图，是拿数字对：

1. **产物零回归**：拆前拆后各出一遍同样的输入，`sharp(...).greyscale().raw()` 逐像素比。
   同图应为 0 差异；不同版本 exifreader/sharp 之间差到几千像素、最大 3~4/255 属 JPEG 噪声，可接受。
2. **增量没坏**：拿真实数据 `--dry-run`，看「读 EXIF 0 张、0 张重出」。dry-run 不能改 state。
3. **state 未被测试污染**：测试全程用临时 `stateFile`，跑完核对真实 state 的缓存条数没变。
4. **失败路径**：库路径失效 → `error.kind: config` 且提示怎么改；源目录不存在 → 同样。
5. **字体自检**：把某个 ttf 改个名，`--check` 要明确报出「哪个文件不见了、影响哪一行」。
6. `npm test`（`node --test`）只测纯函数：格式化、边宽、文件名规则、清理护栏。别测渲染。

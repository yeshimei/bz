---
name: bz-dock-tool
description: 写 bz 工具坞外部脚本：manifest v2 + 主脚本 + runs.jsonl + 心跳，可选展示板；有 npm 依赖拆独立库+外壳。触发：「写个工具坞脚本」「dock 工具」「接入工具坞」「工具坞脚本不跑了」。
agent_created: true
---

# 工具坞外部工具（bz · 契约 v2）

**这一版不兼容 v1。** 旧的 `runs.json`、`dock-state.json`、声明里的 `schedule` 一律不再被读取。

整份契约就五件事：**目录怎么给、参数怎么收、话怎么往 stdout 说、记录怎么写、心跳怎么盖**。
不 import 任何 bz 代码，bz 也不管你脚本里是什么。

> 权威定义在 bz 仓库 `docs/dock-tool-guide.md`。契约变了要两处一起改。

## 产物

| 文件 | 谁写 | 内容 |
|---|---|---|
| `manifest.json` | 手写 | `v:2` / id / 名 / 描述 / entry / 参数表 / 默认规则 |
| 主脚本（`main.mjs`） | 手写 | 干活 + 四行协议 |
| `runs.jsonl` | 运行时**追加** | 一行一次运行，带 bz 给的 runId |
| `heartbeat.json` | 运行时每 5 秒 | 证明还活着 |
| `panel.html` ← 可选 | 手写或运行时 | 详情页里那块展示板 |

骨架：`assets/skeleton/`（manifest + 单文件 main.mjs）整份复制改名即可；
有依赖时用 `assets/adapter-skeleton.mjs` 当外壳（已含四行协议 / 参数兜底 / 心跳 / 记账 / 预算自退）。

## 有 npm 依赖就拆两层

`package.json` 一旦出现在工具坞目录里，就已经错了 —— 工具坞只起进程，不替你管依赖，
而依赖丢进 vault 会被同步工具来回搬（sharp 带平台二进制 160MB+）。

```
库      独立 node 项目，放代码区（不在 vault）：package.json + src/ + bin/ + assets/ + node_modules/
外壳    vault 里的工具坞工具：manifest.json + adapter.mjs + 运行时产物，仅此而已
```

三条不能破：

1. **外壳用真实路径 import 库**，不用包名（`await import(pathToFileURL('E:/NodeJs/x/index.mjs').href)`）。
   Node 会从库的真实位置向上找 `node_modules`，所以外壳不需要 `package.json`。
   不要走 `file:` / `npm link` / junction —— vault 常在 exFAT 上，建链接直接 `EISDIR`。
2. **库内不写顶层 `import 'sharp'`**。ESM 静态导入管不到全局，要「先解析路径 → 再动态 import」，
   顺序为 自身 → 全局 → 安装；装完必须同进程再 require 一次才算成功。
3. **stdout 是协议通道**。库内一行都不准往 stdout 写，进度只走回调；runId / runs.jsonl / 心跳全留外壳。

调 npm 用 `node <npm-cli.js> install --include=optional`，别 spawn `npm` ——
`shell:false` 下 `.cmd` 必然 ENOENT。完整实操、Windows 四个坑、验收清单见
`references/nodejs-lib.md`。

## 铁律

1. **记录是追加，不是重写。** 一行一次运行，只写终态（ok / failed / timeout / stopped）。
   不要往上写 `running` 行 —— 那会让每次心跳都重写整份文件，还会在历史里留下半条。
   进程都结束了记录还写着 `running`，bz 会判成 **`abandoned`（「没收尾」）**，面板上就是一条红字。
   记录只追加、不删除，**裁到哪一行归你**：bz 只读尾部 256 KB，自己裁到 200 行（超了从头部丢）。
2. **runId 必须用 bz 给的那个。** `BZ_DOCK_RUN_ID` 原样写进记录。bz 靠它认领结果，不靠时间。
   手跑没有这个变量就自己造一个 `local-...`。
3. **凭据走环境变量，不走命令行。** `secret` 类型读 `BZ_DOCK_SECRET_<KEY>`。
   命令行在任务管理器里人人可见，截图求助时就跟着出去了。
4. **用 `process.exitCode` 收尾，不用 `process.exit()`。** stdout 走管道是异步的，
   立刻退会把最后几行截断 —— 面板上就是你辛苦发的步骤一条都没有。
5. **心跳只决定「显示」，不决定「成败」。** bz **不拿心跳判死** —— 这次干成没有，看进程退出
   加上 `runs.jsonl` 里那条 `runId` 记录。心跳的用处只有一个：让面板敢显示「正在跑」
   （60 秒内有心跳**且**账本里还没有这一单的终态）。所以心跳里**必须带 `runId`**，
   不带这条判据不成立，卡片会一直挂着「正在跑」。`setInterval` 5 秒，`unref()`。
6. **失败也要写记录**，并且带上 `error.kind`（auth / network / config / timeout / aborted / unknown）。
   bz 靠这个字段直接告诉用户「去重填凭据」还是「网络不通」。
7. **参数名逐字。** bz 传的就是 `--<key>=值`，下划线不会变连字符。但脚本里把 `-` 与 `_` 归一化，
   两种写法都收 —— 否则「命令行自测全绿、面板一点就配置错误」。收尾必须从面板点一次运行验证。
8. **产出要原子落盘**（写入安全清单见 skills 仓 `_shared/safe-data-write.md`）。先写同目录 `.tmp`，成功后 rename 覆盖。直接写目标位置，
   中途被占用 / 断电 / 进程被杀就留下半个文件，而原来那份已经没了。
   Windows 上目标被别的程序打开时，sharp 只报 `Invalid argument`（libuv 把共享冲突折成了
   UV_UNKNOWN），看不出是占用 —— 重试 2~3 次，失败时把原因翻译成人话。
9. **增量判断要看文件有没有内容。** 只比 mtime 的话，0 字节的残缺产物会被永远当成「已是最新」。
   `size > 0 && mtime >= 源`。放一个「强制全量」开关，否则第一次跑就是 0 产出，用户以为坏了。
10. **单次运行 10 分钟封顶。** 到点整棵进程树被 `taskkill /T /F` 收掉，**强杀时写不到记录** ——
   关键中间结果早点落盘，别攒在最后一次写。预算别贴着 10 分钟，收尾（写记录、关模拟器）也要算进去。

## 声明长什么样

```jsonc
{
  "v": 2,                       // 必须是 2；写 1 整份被拒
  "id": "my-tool",              // ^[a-z0-9][a-z0-9-]*$，≤64
  "name": "我的工具",
  "description": "一句话说清它干什么",   // ≤20 字
  "icon": "zap",
  "entry": { "cmd": "node", "args": ["main.mjs"] },   // 没有 entry = 只能看不能跑
  "params": [ ... ],
  "defaultRules": [             // 可选：用户第一次打开时抄进他的规则表
    { "id": "r-daily", "trigger": { "kind": "daily", "at": "09:00" }, "action": { "kind": "run" } }
  ]
}
```

**`description` 20 字封顶。** 卡片只显示两行，多出来的是被截掉的半句话。
只写「做什么 + 留下什么」，不写实现、不写参数、不写第二用途。

## 授权：bz 只认「那一条命令」

首次运行前，用户要在面板里点一次「授权这条命令」。签的是 `entry` 的 **`cmd` + `shell` + `cwd` + `args`**。

你之后改了其中任何一项（哪怕只是加一个 `--verbose`），签名就对不上，面板会变成「命令已变，待重新确认」，
要求重新授权 —— 这不是 bug，是设计：**能执行的东西一变，就得让人再看一眼**。
授权记录只存在插件本机设置里（`dockTrust`），**不进 vault、不随库同步** —— 换个库、把库分享给别人，授权都不跟着走。

## 参数只放三类

凭据、用户偏好、因机器而异的值（模拟器路径、代理）。
判据一句话：**用户看到这个框，能凭自己填对吗？** 填不对的（接口 URL、字段名、超时）写死在脚本里。

| type | 下发 |
|---|---|
| `text` / `number` / `choice` / `path` / `multiline` / `multichoice` | `--key=value` |
| `bool` | 真时 `--key`，假时不发 |
| `secret` | 环境变量 `BZ_DOCK_SECRET_<KEY>` |

**`default` 不会自动下发。** 只传用户存过的值 —— 脚本必须自带兜底默认值，
否则「从没填过」和「填了空」分不开。

两个容易写错的细节：

- `secret` 的环境变量名是 **`BZ_DOCK_SECRET_` + key 大写 + 非字母数字换 `_`**：
  `steam_cookie` → `BZ_DOCK_SECRET_STEAM_COOKIE`，`deepseek-key` → `BZ_DOCK_SECRET_DEEPSEEK_KEY`。
- `multichoice` **重复同一个 key**，不是逗号串：选中 a b → `--tag=a --tag=b`。

### 参数可能整份缺席 —— 删东西之前先看这个

bz 每次起跑都按声明重新下发参数，所以「命令行里没有 `--某参数`」只说明**那个值现在是空的**，
不说明用户改过它。`data.json` 被误删 / 被同步工具清掉之后，脚本会退回自己的默认值 ——
如果默认值恰好更严（价上限更小、门槛更高），一个循环就能把用户攒了几天的东西删光。
（2026-10-25 真发生过：默认 10 元判据把 19 款 11–20 元的条目判成「涨价」删掉。）

所以：**破坏性动作要有「判据可信」这条前提**。判据类参数先从 `data.json` 的 `values`
兜底，两处都没有就只做增量、不删东西，并在展示板与记录里写明这一轮为什么没裁。

## 触发条件（写进 defaultRules）

| kind | 字段 | 意思 |
|---|---|---|
| `daily` | `at: "09:00"` | 每天这个点 |
| `interval` | `everyMin: 60` | 每隔多久 |
| `on-launch` | `delayMin: 5` | 启动 Obsidian 后多久 |
| `panel-open` | — | 打开工具坞时 |
| `obsidian-exit` | — | 关掉 Obsidian 之后（没装值守件就在下次打开补跑） |
| `tool-ok` / `tool-fail` | `toolId` | 别的工具成功 / 失败后 |
| `domain-event` | `channel` | 某条域事件 |
| `file-change` | `target` | vault 里某个目录有变动 |
| `value-threshold` | `path` / `key` / `op` / `value` | 某个数值达标 |

`action` 只有两种：`{ "kind": "run" }` 与 `{ "kind": "remind" }`（只提醒，不拉进程）。
`jitterMin` 可选：到点后再随机等 0~N 分钟，用来错峰。

## 摆放

默认 `<vault>/CONFIG/SCRIPTS/DockTools/<工具名>/`。放 vault 外也行 —— 登记的是绝对路径，
整个目录搬到哪都不坏。

## 展示板（可选）

`panel.html` 单文件自包含（样式图片都内联），≤512 KB，画在详情页顶部。
数字在写文件时算好写死，别让板子等你打开才加载。没有这个文件 —— 那块整块不出现，别交空白 HTML。
框里能跑脚本，但没有 `allow-top-navigation`；主题变量只灌一小撮（`--bz-surface-1` / `--bz-text-1` / `--bz-border` 这类），别指望拿到整套面板 token。

## 中途问人（可选）

跑到一半要人拍板（要写哪个目录、要不要先关掉 Steam），往 stdout 发一行：

```
[bz-ask] {"id":"a1","title":"要关掉 Steam 吗","body":"会写 12 个分类，需要先退出 Steam"}
```

bz 弹框，把答案写回 stdin 一行 `[bz-answer] {"id":"a1","ok":true}`。

三条纪律，一条都不能省：

1. **没人应答 = 取消。** 自动运行、值守拉起都没有弹窗，bz 会立刻回 `ok:false`。
   所以脚本必须有超时与 EOF 兜底 —— **别在启动时无条件读 stdin**，否则手跑没事、自动跑必卡死。
2. **等得起才问。** 从自己的 10 分钟预算里扣得出「等确认 + 写入」再问。
3. **问之前把话说全**：写几条、进哪个目录、会不会关掉别的程序。否则那个「确认」是让人盲签。

## 交活前自检

- [ ] `manifest.json` 的 `v` 是 2、id 合法、entry 指得对
- [ ] `BZ_DOCK_RUN_ID=test-1 BZ_DOCK_RUNS_FILE=./tmp.jsonl node main.mjs` 跑一次，
      记录里的 `runId` 就是 `test-1`
- [ ] 从面板点「运行」，日志一行行出来（不是跑完才一起冒）
- [ ] 失败路径也写记录，带 `error.kind`
- [ ] 记录会自己裁到 200 行（拿 201 条测一次，别等面板读卡了才发现）
- [ ] 用了 `[bz-ask]` 就测「没人应答」：`node main.mjs < /dev/null` 必须按取消走完、不卡死
- [ ] 有依赖时：工具目录里没有 `package.json` / `node_modules`；把库目录改名后跑一次，
      报错说清了「改哪一行 / 设哪个环境变量」
- [ ] 删掉 `tmp.jsonl`

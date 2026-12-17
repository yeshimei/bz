# 576 · 自动更新只更新已安装的配套插件（卸载后不装回）

- 状态：进行中（2026-12-17，worktree `bz-update-installed-only`，分支 `fix/update-installed-only`；只部署测试库）
- 来源：QQ 交流群反馈（source: `qq-group`，反馈人「睡觉时不困」，插件 `bz`）
- 用户拍板（2026-12-17）：卸载后不重复下载和更新，只有安装的插件才自动更新；保留插件联动与所有手动安装入口；增强全采纳。
- 相关：ADR-0284（配套插件安装器）、ADR-0305（自动更新 24 小时缓存）、ADR-0306（本票决策）

## 背景

QQ 交流群用户反馈：所有 bz 插件每次更新都会一起下载一遍，但有些插件自己并不需要；卸载后仍会被自动更新或手动「检查并更新」重新装回。bz 系列插件之间有联动，缺少某些插件会导致部分功能缺失，但用户仍希望卸载后的插件不再自动装回，改为只有当下已安装的插件才自动更新。

## 设计

- **准入条件**：`autoUpdatePlugin` 在开关判断后先 `readPluginInstall`，只对 `isPluginHealthy`（`installed && !broken`）的插件查最新版并更新；未安装 / 半装直接返回 `false`，不发请求、不下载、不计失败、不弹通知；`force` 不绕过。
- **整趟与手动入口同口径**：`autoUpdateCompanionPlugins` / `runUpdatePass` 只更已安装插件；关于页「检查并更新」`force: true` 同样跳过未安装且不记失败。
- **设置面板「插件」组**：`refreshLatest` 跳过未安装/半装插件（不查缓存不联网，行保持「未安装」+「安装」）；「全部更新」只对健康插件计待办，点击时逐项重读磁盘并跳过不健康插件；单行「安装 / 更新」仍走 `ensurePluginFromLatest`，可安装未装插件与修复半装。
- **不记卸载历史 / 不动残留数据**：重装后自然恢复自动更新；首页入口、引导检测屏、首装队列等手动/首装链路不变。

## 改动清单

| 文件 | 改动 |
|---|---|
| `src/core/reader-install.ts` | `autoUpdatePlugin` 增加健康安装检查（force 同口径）；注释更新 |
| `src/core/update-pass.ts` | 整趟口径注释同步（只更新已安装） |
| `src/settings-panel/plugin-resources.ts` | `EntryState.healthy`；`refreshLatest` 跳过未装/半装；`buildAllRow` 排除不健康；`runUpdateAll` 只更已安装；描述文案同步 |
| `src/core/about-group.ts` | 手动检查更新注释同步 |
| `tests/core/reader-install.test.ts` | 未装/半装跳过、force 不装回、混合清单只更已装、移动端同口径 |
| `tests/core/self-update-schedule.test.ts` | 整趟 force 不装回未装插件且 ok |
| `tests/settings-panel/plugin-resources.test.ts` | 未装不查最新版、全未装时全部更新禁用、全部更新只更已装 |
| `docs/adr/adr-0306-auto-update-installed-only.md` | 新 ADR |
| `CONTEXT.md` | 同步插件安装与外部入口词条 |

## 不在本轮

- 卸载历史记录 / 残留数据清理；
- 卸载/跳过时的通知（静默跳过）；
- 首装队列、引导检测屏、首页入口与单插件安装链路改造（保持可用）；
- bz 本体与 bz-home 的独立卸载逻辑。

## 验收

- `node scripts/test-affected.mjs --since master` 全绿；
- `node node_modules/typescript/bin/tsc --noEmit` 干净；
- 真机按 `obsidian-visual-test`（桌面 + 移动）：未装插件不查最新版且「全部更新」不亮；卸载某插件后自动更新/「全部更新」不装回；已装旧版照常更新；手动「安装」仍可用。
# skills —— 给 AI 装的技能

这里放的是**可以整目录交给 AI 安装**的技能。不是插件的运行时代码，装不装都不影响 bz 本身。

## 现在有什么

| 目录 | 干什么 | 谁用 |
|---|---|---|
| [`bz-dock-tool/`](bz-dock-tool/) | 写一个 bz 工具坞外部工具：`manifest.json` + 主脚本 + 记录 + 心跳，可选展示板与中途问人 | 想往工具坞里加自己脚本的人 |

## 怎么装（把链接丢给 AI）

把**目录链接**发给任意支持技能的 AI（Claude Code / Codex / WorkBuddy 等），说一句：

> 把这个技能装到你的 skills 目录：https://github.com/yeshimei/bz/tree/master/skills/bz-dock-tool

AI 会把目录里的 `SKILL.md`、`assets/`、`references/` 整份拷到它自己的技能目录（通常是 `~/.claude/skills/bz-dock-tool/` 或 `~/.workbuddy/skills/bz-dock-tool/`），之后遇到「写个工具坞脚本」就会自己读它。

手动装也一样：整目录复制过去即可，`SKILL.md` 是入口，`assets/skeleton/` 是可直接改名的骨架。

## 契约版本

`bz-dock-tool` 对应工具坞**契约 v2**（bz ≥ 1.20）。管道与命令以 `docs/dock-tool-guide.md` 为准；那边改了这边要跟着改。

## 这份副本的来路

`bz-dock-tool/` 是发布副本，源在作者的技能仓（`yeshimei/skills` 的 `bz-dock-tool/`）。
**不要只改这里**：改完要回源同步，否则下一次发布就会把改动覆盖掉。

# 更新日志

## ✨ 新增

- **首页** ：新增「记账本」。
- **首页** ：新增「读书」。
- **剪藏本** ：自动摘要可以关掉 AI 标题改名，剪藏的原文件名不再被换掉。 [交流群反馈 ↗](https://pd.qq.com/s/ccfj31f75e)

## ⚡ 优化

- **首页** ：首页「复习」改为指向独立的 bz review 插件。
- **知识盒** ：检索范围自动带上 bz reader 的划线想法镜像目录，不用再手动加。

## 🐛 修复

- **设置** ：从 Obsidian 设置页点进 bz 设置面板，移动端的输入框不再失效。 [交流群反馈 ↗](https://pd.qq.com/s/Nefq0b1f1r)
- **剪藏本** ：删掉的资讯条目不会再被下一轮抓取拉回来。 [交流群反馈 ↗](https://pd.qq.com/s/N5yi39b0dr)

# 安装

1. 到 [Releases](https://github.com/yeshimei/bz/releases) 下载最新的 `bz-<版本>.zip`
2. 解压到 `<你的 vault>/.obsidian/plugins/` 下，得到一个 `bz/` 文件夹
3. 重启 Obsidian → 设置 → 第三方插件 → 找到「bz」→ 启用

# 离线资源包

在线资源（皮肤、工具包、影视索引）下不动时，用 `bz-offline-<版本>.zip`。解压出的 `downloads/` 整个放进插件目录，再回插件点一次下载——本地校验通过就直接用，不联网。

```text
.obsidian/plugins/bz/
├── main.js
├── manifest.json
├── styles.css
└── downloads/
    ├── manifest.json
    ├── skins/
    └── tools/
```

# 反馈

问题与建议请提到 [Issues](https://github.com/yeshimei/bz/issues)。

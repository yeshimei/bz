# 更新日志

## ✨ 新增

- **首页** ：首页入口改由 bz home 接管，bz home 公开直接可用，不再要求激活记录。
- **配套插件** ：bz home 标为必需插件，卸载后自动装回、禁用后自动启回。

## ⚡ 优化

- **插件精简** ：移除已退役的复习、书架、阅读分析报告与内置首页界面，并清理遗留设置项。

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

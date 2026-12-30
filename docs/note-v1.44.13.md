# 更新日志

## ✨ 新增

- **备忘录到期日** ：备忘录可以设置到期日，bz home 工作台也能直接读取和修改到期信息。
- **统一联动** ：开放 bzApi 主插件命令与动作接口，番茄钟、备忘录等状态可由 bz home 工作台直接调用。

## ⚡ 优化

- **首次引导** ：首次进入设置向导时可以直接安装 bz home，完成页会补齐配套插件的安装状态。
- **启动提速** ：活动河预热时多天回顾一次采集，共享数据源只扫描一轮，打开首页更快。
- **日记本** ：收起状态下后台回写不再触发整本重排，日记保持原来的位置。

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

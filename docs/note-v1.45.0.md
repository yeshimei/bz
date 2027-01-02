# 更新日志

## ✨ 新增

- **英文界面** ：整套界面支持英文，设置面板、首次向导与日记、备忘录、番茄钟、收藏、归物、游戏架、密码本、剪藏本、知识盒、影院、人物等页面都有英文文案。
- **界面语言** ：设置里新增「界面语言」，可选跟随 Obsidian、简体中文或 English，切换后重开面板即整板换成新语言。

## 🐛 修复

- **知识盒** ：影像转写子进程自动带上设置里的 ffmpeg 目录，失败时直接显示真实报错，不再只提示未产出文本。 [GitHub #6 ↗](https://github.com/yeshimei/bz/issues/6)
- **知识盒** ：SenseVoice 解码失败时直接显示具体原因，不再只报笼统的转写失败。 [GitHub #7 ↗](https://github.com/yeshimei/bz/pull/7)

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

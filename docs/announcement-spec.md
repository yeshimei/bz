# bz 系列六插件 · 公告统一规格（2026-12-31 作者定稿）

范围：bz、bz-reader、bz-review、bz-bill、bz-home、bz-sync。
数据源：bz 主仓 `docs/bzr-data.json` 的顶层 `announcement` 字段（在线拉取 + 本地缓存）。

本规格把六处公告实现拉成一套行为。**不动现有已发布的公告内容**（`newyear-2027-sale` 保持原样），
只改解析、过滤、渲染、弹窗时机与记账。

## 1. 数据字段（唯一真相）

```json
{
  "id": "newyear-2027-sale",
  "from": "2026-12-31",
  "until": "2027-01-03",
  "plugins": ["bz-reader"],
  "tiers": ["basic", "pro", "sponsor"],
  "langs": ["zh", "non-zh"],
  "title": { "zh": "…", "en": "…" },
  "summary": { "zh": "…", "en": "…" },
  "blocks": [
    { "type": "text", "text": { "zh": "…", "en": "…" } },
    { "type": "image", "src": "https://…" },
    { "type": "link", "text": { "zh": "…", "en": "…" }, "href": "https://… | qq-group:1130883117" },
    { "type": "video", "href": "https://…" },
    { "type": "action", "action": "settings | changelog", "text": { "zh": "…", "en": "…" } }
  ]
}
```

规则（六插件解析层必须完全一致）：

- `id`：必填，`[a-z0-9._-]`，长度 ≤ 60；缺 id → 整条公告作废。
- `from` / `until`：可选，`YYYY-MM-DD`；**统一按北京时间（UTC+8）当天 00:00:00.000 起、23:59:59.999 止**。
  在 from 之前或在 until 之后 → 不弹。from 晚于 until 视为配置错误 → 不弹（不报错）。
- `plugins`：可选，字符串数组，取值 `bz` / `bz-reader` / `bz-review` / `bz-bill` / `bz-home` / `bz-sync`；缺省或空 → 所有插件都显示。
- `tiers`：可选，取值只能是 `basic`（基础用户）/ `pro`（高级版用户）/ `sponsor`（赞助人用户）；缺省或空 → 所有档位都显示。
- `langs`：可选，取值只能是 `zh`（中文界面）/ `non-zh`（非中文界面）；缺省或空 → 所有语言都显示。
- `title` / `summary`：可选，L10n；`title` 缺省用本插件 i18n 的「公告」。
- `blocks`：必需，最多 8 条；一条合法块都没有 → 整条公告作废。
  - `text`：`text.zh` 必填，`text.en` 可缺（缺了回退 zh）。
  - `image`：`src` 必须 https。
  - `link`：`href` 只收 `https://…` 或 `qq-group:<5~12 位数字>`，其他整块丢弃。
  - `video`：`href` 必须 https；`.mp4/.webm/.ogv/.ogg/.mov` 走内嵌播放器，其余走「打开视频」卡片。
  - `action`：`action` 只能是 `settings`（打开本插件设置）或 `changelog`（打开本插件更新日志）；不认识的 action → 整块丢弃。
    - 某插件若没有对应界面（比如没有独立设置层），该块不渲染，不报错。

## 2. 行为（六插件一致）

1. **语言选文**：界面语言为 `zh`（简体中文）→ 取 `zh`；**其他任何语言（含 zh-TW、en、ja…）→ 取 `en`**，`en` 为空时回退 `zh`。
2. **展示过滤顺序**：时间窗（from/until，UTC+8）→ `plugins` → `tiers` → `langs` → 是否已读过。
3. **已读共享**：同一个库内六个插件共用一份已读记录，同一条公告只弹一次。
   - 文件：`<vault.configDir>/bz-announcement-seen.json`，结构 `{ "ids": ["…"] }`，最多保留最近 50 条（先进先出裁剪）。
   - 读失败/文件不存在 → 当作空；写失败 → 仍弹（本插件自己的 `announcementSeenId` 照旧写一份兜底）。
   - 读写统一走 `vault.adapter.read / write / exists`（plugin 里 app.vault；bz-home 同）。
4. **弹窗时机**：**用户打开/进入本插件界面时**检查一次（同一会话只检查一次，不在插件 onload 定时弹）。
   - bz-reader：书库页首次渲染（现状已符合）；更新日志优先，公告顺延到下次。
   - bz：第一次打开 bz 任意界面（`noteBzUsed`，现状已符合）。
   - bz-review：打开 Review 界面（现状已符合，确认是在「打开界面」而不是 onload）。
   - bz-bill：**改成打开 bz bill 界面时**（现在启动刷新完日志就弹，要挪）。
   - bz-home：**改成打开工作台浮窗／设置层时**（现在 boot 后 1800ms 定时弹，要挪）。
   - bz-sync：打开同步中心（现状已符合）。
5. **底部按钮文案**：六个插件统一用「知道了 / Got it」（bz-reader/review/bill/sync 现有 `announce.close` 文案即此；bz 与 bz-home 补齐英文），不再出现「关闭」这种两种说法。
6. **qq-group 链接**：六个插件都能点一下复制群号（含 bz 与 bz-home，现在这两处一块被丢/变纯文字）；复制成功/失败提示沿用各自现有的群号复制提示。
7. **站内动作块 `action`**（增强 15）：`settings` 打开本插件设置，`changelog` 打开本插件更新日志/日志弹窗；点击后关闭公告。
8. **弹窗版式**：保持各插件现有公告弹窗的视觉与类名/样式（不重做 UI），只补上：summary、image、video、qq-group link、action 按钮、安全转义。

## 3. 档位判定（增强 8 / 10 口径）

每个插件按**自己的授权**判当前用户档位；赞助人码跨插件通用：

| 插件 | basic | pro | sponsor |
|---|---|---|---|
| bz-reader | 无有效授权 | `entitlement()` 付费有效 | 且 `patron === true` |
| bz-review | 未解锁 | `paid` 且非赞助人 | `paid` 且 `patron === true` |
| bz-bill | 未解锁 | `isPaid()` 且非赞助人 | `isPaid()` 且码内 `patron === true` |
| bz-sync | 未解锁 | 已解锁且非赞助人 | 已解锁且 `patron === true` |
| bz-home | 四域全 free | 任一域 pro 或 home 自身 pro | 任一域 patron 或 home 自身 patron |
| bz（主插件） | 读不到任何有效码 | 能读到的 reader/review/bill 任一 pro（沿用 `bookshelf/reader-tier.ts` 口径） | 任一 patron |

判定必须走可信时间/现有授权口径，不自己发明；拿不到授权信息一律算 `basic`。

## 4. 校验脚本（增强 16）

位置：`D:\Obsidian\bz\scripts\check-announcement.mjs`，并在 `package.json` 加 `"check:announcement": "node scripts/check-announcement.mjs"`。

检查 `docs/bzr-data.json` 的 `announcement`（为 null 直接通过）：

- id 必填且合规；`from`/`until` 为合法 `YYYY-MM-DD`，`from <= until`；
- `tiers` 只含 basic/pro/sponsor；`langs` 只含 zh/non-zh；`plugins` 只含六个插件 id；
- `title`/`summary`（若有）必须 zh、en 都有值；
- 每个 text/link/action 块必须有 `zh` 和 `en` 两份文案；
- `link.href` 必须 https 或 `qq-group:数字`；`image.src`、`video.href` 必须 https；
- `blocks` 1~8 条，`action` 只能是 settings/changelog；
- 校验不通过：打印每条问题并 `process.exit(1)`；通过打印一行 OK。

## 5. 共用对照用例（增强 4）

在 bz 主仓建 `docs/announcement-cases.json`：一组输入（公告 JSON + 当前条件：now、插件 id、tier、locale）→ 期望（是否展示、选中文/英文、过滤结果、块数、丢弃哪些块）。
每个插件在 `tests/` 里加一条测试读取这份文件（复制到各自 `tests/fixtures/announcement-cases.json`，内容保持一致），驱动自己的解析/过滤函数跑通全部用例。

必须覆盖的用例至少：until 过期前后（跨 UTC+8 边界）、from 未到、from>until、plugins 命中/不命中、
tiers 单选/多选/缺省/空数组、langs 单选/多选/缺省、zh-TW 与 en 都取 en、en 缺失回退 zh、
link 非 https 丢弃、qq-group 保留、action 白名单、block 超过 8 条截断、无合法块整条作废、
image/video 支持情况与规格一致。

## 6. 验收

- 六个仓库各自 `npm run typecheck` 与 `npm test` 通过。
- 六个仓库各自 `npm run build`（或 `once`）构建通过。
- 六处行为逐条对得上本规格第 1~3 节；对照用例在六个仓库里结果一致。
- 校验脚本对现有 `bzr-data.json` 输出 OK；故意造一份坏公告能报错退出 1。
- 视觉类改动（qq-group 卡片、action 按钮、文案）在各自现有样式体系里补齐，不新增未用样式。

## 7. 提交边界

- 只在各插件仓库做**本地 commit**，不打 tag、不 push、不发版、不碰更新日志/README/版本号。
- bz 主仓里 `docs/bzr-data.json` 的 `syncChangelog`（bz sync 更新日志数据）随 bz v1.44.14 发版提交一并入库，之后随 bz 正常发版维护。
- 不要改动已发布的公告内容与 `newyear-2027-sale`。

## 8. 对照用例契约（实现层共用）

对照用例在 `docs/announcement-cases.json`（63 条，由参考实现生成，**不要手改期望值**）。
每个插件把这份文件**原样复制**到 `tests/fixtures/announcement-cases.json`，并写一条纯逻辑测试驱动自己仓库的解析/过滤函数跑完全部用例。

### 8.1 用例形状

```jsonc
{
  "name": "until-expired-utc-boundary",
  "now": "2027-01-03T16:00:00.000Z",      // ISO 时间串，测试里 new Date(now)
  "plugin": "bz-reader",                   // 当前插件 id
  "tier": "basic",                         // basic | pro | sponsor
  "locale": "zh-CN",                       // 界面语言
  "announcement": { /* bzr-data.json 的 announcement 原始 JSON，可能为 null */ },
  "expect": { "parsed": true, "show": false }
}
```

`expect` 三种形态：

- 整条公告作废：`{ "parsed": false, "show": false }`
- 解析通过但当前不展示：`{ "parsed": true, "show": false }`
- 展示：`{ "parsed": true, "show": true, "id": "…", "lang": "zh"|"en", "title": "…"|null, "summary": "…"|null, "blocks": [ … ] }`

`blocks` 里每块是**已过滤 + 已选文**的扁平结构（不含 BzrL10n 外壳）：

| 块 | 形状 |
|---|---|
| text | `{ "type": "text", "text": "…" }` |
| image | `{ "type": "image", "src": "…" }` |
| link | `{ "type": "link", "text": "…", "href": "…" }` |
| video | `{ "type": "video", "href": "…" }` |
| action | `{ "type": "action", "action": "settings"|"changelog", "text": "…" }` |

测试写法（每个仓库按自己的导出名适配）：

```ts
const parsed = parseAnnouncement(c.announcement);
if (!parsed) expect(c.expect).toEqual({ parsed: false, show: false });
else {
  const res = resolveAnnouncement(parsed, { now: new Date(c.now), plugin: c.plugin, tier: c.tier, locale: c.locale });
  expect(res ? { parsed: true, show: true, ...res } : { parsed: true, show: false }).toEqual(c.expect);
}
```

### 8.2 归一化细节（六处必须逐字一致）

1. **clean**：控制字符换空格、连续空白压成一个、首尾 trim；公告文案截 2000 字，URL 截 2048 字。
2. **公告 L10n**（与更新日志用的 `l10n()` 分开，不要改后者）：
   - `text` / `link` / `action` 块的文案：`zh` 必须是非空字符串；`en` 可缺、可为空白（归一为 `""`）。缺 `zh` → 整块丢弃。
   - `title` / `summary`：`zh`、`en` 至少一个有内容；两者都空 → 当没写。
   - 结果统一存成 `{ zh: string, en: string }`（缺的一侧是空串）。选文：zh 界面取 `zh || en`，非 zh 界面取 `en || zh`。
3. **https 校验**：`new URL(s).protocol === 'https:'`，返回 `u.toString()`；`qq-group` 链接按 `/^qq-group:\d{5,12}$/` 原样保留（trim 后）。
4. **日期**：`YYYY-MM-DD` 且是真实日历日（`2027-02-30` / `2027-13-01` 一律忽略该字段，不当错误）。
5. **blocks**：按原始顺序扫，只把**合法块**计入上限 8 条，凑够 8 条即停；一条合法块都没有 → 整条作废。
6. **枚举字段**（`plugins` / `tiers` / `langs`）：只留白名单内的值并去重；过滤后为空 → 当没写（等于不限）。
7. **`id`**：先 trim，再校验 `/^[a-z0-9._-]{1,60}$/`；不合法 → 整条作废。
8. **时间窗**：北京时间当天 `00:00:00.000` ~ `23:59:59.999`（`Date.UTC(y, m-1, d) - 8h` 起、`+23:59:59.999` 止）；无 `from` / `until` 即该侧不设限；`from` 晚于 `until` 自然落在窗外 → 不展示。
9. **界面语言判定**：只有 `zh`、`zh-CN`、`zh-Hans`、`zh-Hans-CN`、`zh-SG`、`zh-Hans-SG`（忽略大小写，`_` 等同 `-`）算 `zh`；`zh-TW`、`zh-HK`、`en`、`ja`、空串等一律算 `non-zh` → 取英文。
10. **过滤顺序**：时间窗 → `plugins` → `tiers` → `langs` → 已读（已读在用例之外，由各插件在弹窗前判）。

### 8.3 共用已读记录

- 路径：`<vault.configDir>/bz-announcement-seen.json`（`app.vault.adapter` 读写，不自己拼绝对路径）。
- 结构：`{ "ids": ["newyear-2027-sale", "…"] }`，最多 50 条，超出丢最前面的（先进先出）。
- 读：文件不存在 / 读失败 / JSON 坏 / `ids` 不是数组 → 当空数组。
- 判已读：`ids` 含该 id，或本插件自己的 `announcementSeenId` 等于该 id → 不弹。
- 记已读：弹之前写入共享列表（去重后追加，裁剪到 50），同时照旧写本插件自己的 `announcementSeenId` 兜底。
- 写共享文件失败不拦弹窗（仍弹），本插件自己的兜底照样写。

### 8.4 弹窗接入约定（各插件按自己现有 UI 体系实现）

- 触发时机按第 2.4 节：用户打开本插件界面才查一次（同一会话只查一次）；不在 onload / 定时器里弹。
- 弹窗内容按 `resolveAnnouncement` 的结果渲染；`title` 为 null 用本插件 i18n 的「公告 / Notice」。
- `qq-group:<群号>` 链接：点击复制群号（用各插件已有的群号复制/提示路径），不打开浏览器。
- `action` 块：`settings` 打开本插件设置，`changelog` 打开本插件更新日志；点击后关闭公告；本插件没有对应界面就不渲染该块。
- 底部按钮文案统一「知道了 / Got it」。

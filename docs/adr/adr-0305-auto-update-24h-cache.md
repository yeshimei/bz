# ADR-0305：自动更新加 24 小时本地缓存，配套插件跟随整趟更新

- 状态：已采纳（2026-12-03）
- 关联：ADR-0280（自更新取消 24 小时节流）、ADR-0284（配套插件安装器）、ADR-0292（安装单飞）、ADR-0303 / ADR-0304（首页外部入口）
- 取代：ADR-0280 的「每次启动都查」；ADR-0303 / ADR-0304 的 `autoInstall: false` 例外

## 背景

1. ADR-0280 为了「发版即达」，把自更新巡检的 24 小时节流整个删了：每次启动都请求发布指针。代价是每次启动至少一次网络请求，离线/移动端还会白等一轮超时。
2. 配套插件（bz reader / bz review / bz bill）当时只在「已安装」时更新，且在移动端整段跳过；bz bill 还带 `autoInstall: false`，缺装时启动链不碰它，留给首页灰化入口点击安装。
3. 2026-12-03 用户拍板：
   - bz 本体与三个配套插件共用一趟自动更新，加本地 24 小时缓存；手动点更新绕过缓存并刷新时间。
   - 桌面端与移动端一致：移动端也更新三个插件，缺装也装。
   - 首页「读书 / 复习 / 记账本」灰化入口不再弹说明小窗，点击直接安装，给安装动效；安装通道与设置面板「插件」组一致。

## 决策

1. **新增 `core/update-cache.ts`**：`localStorage` 键 `bz-update-cache` 记两样东西——上次整趟成功的时间戳、每个配套插件最近一次查到的最新版（`rememberPluginLatest` / `cachedPluginLatest`）。TTL 24 小时；`AUTO_UPDATE_TTL_MS` 单源。
2. **新增 `core/update-pass.ts` 收口整趟**：`runUpdatePass(app, { force, applySelf, silentSelf, onStage, betweenSelfAndPlugins })` 固定顺序「查本体 → 资源维护 → 查三个配套插件」。启动入口 `scheduleUpdatePass` 仍延迟 15 秒、卸载即弃；缓存命中时 `skipped: true`，只跑资源维护，不再请求版本。
3. **只有整趟成功才盖时间戳**：本体检查失败、或任一配套插件检查/安装失败，都不 `markAutoUpdateChecked()`。这样断网一次不会把 24 小时窗口白白用掉，下次启动还能重试。
4. **手动入口一律 `force`**：关于组「检查并更新」、设置「插件」组单行/全部更新、首页灰化入口点击，全部绕过缓存现查；成功后 `markAutoUpdateChecked()` 刷新时间戳。设置面板打开时先用缓存里的最新版，缓存过期才联网；「全部更新」行描述追加「上次自动检查：X 小时前」。
5. **配套插件缺装也自动装**：删掉 `PluginSpec.autoInstall` 与三个 spec 上的 `autoInstall: false`；`autoUpdatePlugin` 不再判断「已装才更新」。ADR-0303 / ADR-0304 里为「保留灰化入口」而留的例外由本条取代——灰化入口还在，但启动链不再故意绕过它。
6. **移动端与桌面端同口径**：`autoUpdatePlugin` 删掉 `isMobileEnv()` 跳过；`auto-assets` 删掉整段移动端早退，只把 `kind === 'bundle'` 的工具包排除（手机跑不了 Node 工具），文档与皮肤照常按 sha256 补齐。移动端 SAF 写完插件目录后不是立刻对 `loadManifests` 可见：启用成功的判据从「enable 调用没抛错」收紧为「插件实例真的在 `app.plugins.plugins` 里」；第一次没加载出来就隔一拍重扫清单、再启用一次，避免「装完紧接着执行对方命令」落空。
7. **首页灰化入口直接装**：`home/ui.ts` 的 `openExternalEntry` 不再打开 `home/external-modal`，直接走 `ensurePluginFromLatest`（与设置面板同一条安装通道）；安装中/成功/失败分别加 `bz-home-entry--installing/-done/-fail` 动效（转圈、扫光、绿环 pop、抖动），成功 460ms 后关首页并执行对方命令，失败发通知并把入口文案改成「安装失败 · 点击重试」。`home/external-modal.ts` 及其样式删除。
8. **缓存只盖版本检查**：在线资源（工具包 / 皮肤 / 文档）仍按本地 sha256 每次启动补齐，不进 24 小时窗口——它们的「新不新」靠文件哈希判断，不产生版本请求。

## 取舍

- **为什么缓存是整趟共用而不是本体、插件各记各的**：用户要的是「启动时最多查一次」，分开记会出现本体刚查完、插件又各查一轮；整趟一个时间戳，失败整趟不记账，语义最简单。
- **为什么手动更新也刷新时间戳**：用户刚亲手确认过是最新，24 小时内再自动查一次没有新信息；手动动作本身就是一次「现在检查过了」。
- **为什么设置面板吃缓存**：打开设置面板是高频动作，每次现查会让「插件」组转圈；缓存里的最新版足够回答「要不要更新」，真要装时 `ensurePluginFromLatest` 还会再取一次发布（带 `alreadyLatest` 短路）。
- **为什么首页不再弹小窗**：小窗只是把「这是什么」说一遍，用户点灰入口的意图就是装；直装 + 行上动效把「正在装 / 装好了 / 失败了」放在原地，比弹窗少一步。
- **为什么移动端仍不装工具包**：工具包是 Node CLI，手机上没有运行环境；文档与皮肤是纯文件，双端一致补齐。

## 后果

- 正面：正常使用下每天最多一轮版本请求；断网不消耗窗口；三个配套插件与本体同步更新，双端一致；首页灰入口一键装完直接进对方面板。
- 代价：发版当天如果用户在 24 小时窗口内已经自动查过，要等下次启动或手动点「检查并更新」才会看到新版——这是用户明确选择的流量/即时性折中。
- 测试：`tests/core/self-update-schedule.test.ts` 钉整趟顺序、失败不盖时间戳、`force` 绕过；`tests/core/reader-install.test.ts` 钉三插件缺装/新版/已最新与移动端照装；`tests/core/auto-assets.test.ts` 钉移动端只跳过工具包；`tests/home/external-entry-ui.test.ts` 钉首页直装不弹窗与动效类；`tests/settings-panel/plugin-resources.test.ts` 钉面板吃缓存与手动更新刷新时间戳。

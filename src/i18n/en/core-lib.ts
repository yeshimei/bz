/** 英文包 · core-lib（core 共享库：AI/Jev/模型/压缩包/工具运行时/usage/companions/ui 组件等） */
export const EN_CORE_LIB: Record<string, string> = {
  // ---- AI 思考档位（core/ai.ts） ----
  '跟随模型默认': 'Follow model default',
  '关闭（省 token）': 'Off (save tokens)',
  '低': 'Low',
  '中': 'Medium',
  '高': 'High',
  '最高': 'Max',

  // ---- AI 服务商：下拉名 ----
  '智谱 Plan': 'Zhipu Plan',
  'Ollama（本地）': 'Ollama (Local)',
  '智谱 GLM': 'Zhipu GLM',
  '通义千问': 'Qwen',
  '硅基流动': 'SiliconFlow',
  '火山方舟': 'Volcano Ark',
  '阶跃星辰': 'StepFun',
  'LM Studio（本地）': 'LM Studio (Local)',
  '自定义（OpenAI 兼容）': 'Custom (OpenAI-compatible)',
  'Claude（Anthropic）': 'Claude (Anthropic)',

  // ---- AI 服务商：密钥行标题 ----
  'DeepSeek 密钥': 'DeepSeek API Key',
  '智谱 Plan 密钥': 'Zhipu Plan API Key',
  'Ollama 密钥': 'Ollama API Key',
  '智谱 GLM 密钥': 'Zhipu GLM API Key',
  '通义千问密钥': 'Qwen API Key',
  'Kimi 密钥': 'Kimi API Key',
  '硅基流动密钥': 'SiliconFlow API Key',
  '火山方舟密钥': 'Volcano Ark API Key',
  '阶跃星辰密钥': 'StepFun API Key',
  'OpenAI 密钥': 'OpenAI API Key',
  'Claude 密钥': 'Claude API Key',
  'Gemini 密钥': 'Gemini API Key',
  'xAI 密钥': 'xAI API Key',
  'Mistral 密钥': 'Mistral API Key',
  'Groq 密钥': 'Groq API Key',
  'OpenRouter 密钥': 'OpenRouter API Key',
  'LM Studio 密钥': 'LM Studio API Key',
  '自定义 API 密钥': 'Custom API Key',

  // ---- AI 服务商：密钥行描述 ----
  'DeepSeek 官方的接口密钥': 'API key for the official DeepSeek platform',
  '智谱 Coding 套餐的接口密钥': 'API key for the Zhipu Coding plan',
  '本地服务无需密钥': 'No API key required for local services',
  '智谱开放平台的接口密钥': 'API key for the Zhipu open platform',
  '阿里云百炼的接口密钥': 'API key for Alibaba Cloud Bailian',
  '月之暗面开放平台的接口密钥': 'API key for the Moonshot open platform',
  '硅基流动的接口密钥': 'API key for SiliconFlow',
  '火山引擎方舟的接口密钥': 'API key for Volcano Engine Ark',
  '阶跃星辰开放平台的接口密钥': 'API key for the StepFun open platform',
  'OpenAI 官方平台的接口密钥': 'API key for the official OpenAI platform',
  'Anthropic 官方平台的接口密钥': 'API key for the official Anthropic platform',
  'Google AI Studio 的接口密钥': 'API key for Google AI Studio',
  'xAI 控制台的接口密钥': 'API key for the xAI console',
  'Mistral 控制台的接口密钥': 'API key for the Mistral console',
  'Groq 控制台的接口密钥': 'API key for the Groq console',
  'OpenRouter 开放平台的密钥': 'API key for OpenRouter',
  '在服务官网获取后填入这里': 'Obtain one from the service website and paste it here',

  // ---- AI 错误与提示 ----
  '未配置自定义 AI 服务：请在 AI 配置的 LLM 组填写「自定义 API 地址」与「自定义 API 密钥」':
    'No custom AI service configured: fill in "Custom API URL" and "Custom API Key" under the LLM group in AI settings',
  '未填自定义模型：请在 AI 配置的 LLM 组填写「模型名称」（自定义服务商没有默认模型）':
    'Custom model not entered: enter the "Model name" under the LLM group in AI settings (custom providers have no default model)',
  '未配置 {label} API Key：插件设置 → AI 配置 → {keyLabel}':
    'The API Key for {label} is not configured: Plugin settings → AI settings → {keyLabel}',
  'AI 请求超时（{seconds} 秒无响应）': 'AI request timed out (no response for {seconds}s)',
  '未知错误': 'Unknown error',
  'API {status}: 响应缺少 content': 'API {status}: response missing content',
  '图片内容为空': 'The image is empty',
  '图片过大（{size} MiB），上限 {max} MiB': 'Image too large ({size} MiB); limit is {max} MiB',
  'AI 请求失败: {streamError}（fallback: {err}）': 'AI request failed: {streamError} (fallback: {err})',
  '{label} 连通异常：请求成功但回复为空': '{label} connectivity error: request succeeded but the reply was empty',
  '默认模型': 'Default model',

  // ---- AI 模型列表（core/ai-models.ts） ----
  '{label} 无响应（超过 {seconds}s 未应答）': '{label} did not respond (no answer after {seconds}s)',
  '{label} 拒绝访问（{status}）：请检查 API Key 是否有效': '{label} access denied ({status}): check that the API Key is valid',
  '{label} 不支持模型列表接口（404）': '{label} does not support the model list endpoint (404)',
  '未配置 API 地址：插件设置 → AI 配置 → LLM → 自定义 API 地址':
    'The custom API URL is not configured: Plugin settings → AI settings → LLM → Custom API URL',
  '{dim} 维': '{dim} dims',
  'Ollama 未返回可用的向量化模型': 'Ollama returned no usable embedding model',
  'Ollama 未返回可用的重排模型': 'Ollama returned no usable rerank model',

  // ---- Jev（core/jev.ts） ----
  '博查': 'Bocha',
  '未配置 {label} 密钥（插件设置 → AI → JEV）': 'The API Key for {label} is not configured (Plugin settings → AI → JEV)',
  '{label} 模型列表请求失败（{status}）：{brief}': '{label} model list request failed ({status}): {brief}',
  '无响应正文': 'no response body',
  '{label} 模型列表响应不是合法 JSON（HTTP {status}）': '{label} model list response is not valid JSON (HTTP {status})',
  '{label} 未返回可用模型': '{label} returned no usable model',
  'Jev 请求超时（{seconds} 秒无响应）': 'Jev request timed out (no response for {seconds}s)',
  'Jev 响应不是合法 JSON（HTTP {status}）': 'Jev response is not valid JSON (HTTP {status})',
  'Jev 响应缺少 answers 字段（HTTP {status}）{detail}': 'Jev response missing the answers field (HTTP {status}){detail}',
  '未配置 Jev 端点': 'The Jev endpoint is not configured',
  '未配置 Jev 密钥（插件设置 → AI → JEV）': 'The Jev API Key is not configured (Plugin settings → AI → JEV)',
  'Jev API {status}: {brief}': 'Jev API {status}: {brief}',
  '未知模型': 'Unknown model',

  // ---- 通用 HTTP（core/http.ts） ----
  '请求超时（{label}，{ms}ms）': 'Request timed out ({label}, {ms}ms)',
  '未命名请求': 'unnamed request',

  // ---- 归物分类表（core/category-table.ts） ----
  '归物分类表尚未登记到下载清单（可能网络不通，或插件版本过旧）':
    'The belongings category table is not registered in the download manifest (the network may be offline, or the plugin version is too old)',
  '归物分类表': 'Category table',
  '归物分类表数据拉取失败': 'Failed to download the category table',
  '归物分类表数据解析失败：': 'Failed to parse the category table data: ',
  '归物分类表数据校验失败（结构或 id/name 不唯一）': 'Category table data validation failed (structure invalid, or duplicate id/name)',

  // ---- 豆瓣影视索引（core/douban-name-index.ts） ----
  '豆瓣影视索引尚未登记到下载清单（可能网络不通，或插件版本过旧）':
    'The Douban movie index is not registered in the download manifest (the network may be offline, or the plugin version is too old)',
  '豆瓣影视索引': 'Douban movie index',
  '豆瓣影视索引数据拉取失败': 'Failed to download the Douban movie index',
  '豆瓣影视索引数据解析失败：': 'Failed to parse the Douban movie index data: ',
  '豆瓣影视索引数据校验失败（产物异常或本地文件损坏）；重装下载仍失败请反馈':
    'Douban movie index validation failed (abnormal output or corrupted local file); if reinstalling and downloading still fails, please report it',

  // ---- RSS 源库（core/rss-catalog.ts） ----
  'RSS 源库尚未登记到下载清单（可能网络不通，或插件版本过旧）':
    'The RSS catalog is not registered in the download manifest (the network may be offline, or the plugin version is too old)',
  'RSS 源库': 'RSS catalog',
  'RSS 源库数据拉取失败': 'Failed to download the RSS catalog',
  'RSS 源库数据解析失败：': 'Failed to parse the RSS catalog data: ',
  'RSS 源库数据校验失败（产物异常或本地文件损坏）；重装下载仍失败请反馈':
    'RSS catalog validation failed (abnormal output or corrupted local file); if reinstalling and downloading still fails, please report it',

  // ---- 数据存储留档通知（core/storage.ts） ----
  '数据文件 {name} 解析失败，原内容已留档到 {backupPath}，数据不会丢，已重建默认文件继续使用':
    'Data file {name} failed to parse; the original content was backed up to {backupPath}. No data was lost, and a default file has been rebuilt to continue.',
  '数据文件 {name} 写入失败，原内容已留档到 {backupPath}，数据不会丢，请稍后重试':
    'Data file {name} failed to write; the original content was backed up to {backupPath}. No data was lost; please try again later.',

  // ---- tar 解包（core/tar.ts） ----
  '不是 ustar 格式的 tar（头部 magic 不符）': 'Not a ustar tar (header magic mismatch)',
  'tar 头部 size 字段损坏': 'The tar header size field is corrupted',
  'tar 条目越界（归档被截断）': 'Tar entry out of bounds (archive truncated)',
  'tar 条目路径不安全：{path}': 'Unsafe tar entry path: {path}',
  '(空)': '(empty)',
  'tar 条目过多（>{max}）': 'Too many tar entries (>{max})',
  'tar 解包总大小超限（>{bytes} 字节）': 'Total unpacked size exceeds the limit (>{bytes} bytes)',
  'tar 里没有文件': 'No files in the tar archive',

  // ---- 工具运行时（core/tool-runtime.ts） ----
  '知识盒工具包': 'Knowledge box toolkit',
  '脸谱工具包': 'Face pack toolkit',
  '工具坞工具包': 'Dock toolkit',
  '{label}已下载，但本机没有可用的 Node 运行时：到「设置 → 通用 → 关于 → 环境自检」一键补齐后重试':
    '{label} is downloaded, but no usable Node runtime is available on this device: go to "Settings → General → About → Environment check" to install it, then retry.',
  '插件目录': 'Plugin directory',
  '(取不到 vault 路径)': '(vault path unavailable)',
  'Node 运行时': 'Node runtime',
  '未找到': 'Not found',
  '插件内': 'Bundled',
  '系统': 'System',
  '已下载': 'Downloaded',
  '未安装': 'Not installed',

  // ---- zip 解压（core/zip.ts） ----
  '不是有效的 zip（文件太小）': 'Not a valid zip (file too small)',
  '不是有效的 zip（找不到目录尾）': 'Not a valid zip (central directory end signature not found)',
  '不支持 zip64 格式的压缩包': 'Zip64 archives are not supported',
  'zip 目录越界（文件可能未下载完整）': 'Zip directory out of bounds (the file may be incomplete)',
  'zip 目录结构损坏': 'The zip central directory structure is corrupted',
  '当前环境不支持解压（zip 需要桌面端）': 'Extraction is not supported in this environment (zip requires the desktop app)',
  '当前环境不支持解压（缺少 Buffer）': 'Extraction is not supported (Buffer missing)',
  'zip 条目头损坏：{name}': 'Zip entry header corrupted: {name}',
  'zip 条目越界：{name}': 'Zip entry out of bounds: {name}',
  '不支持的压缩方式 {method}（{name}）': 'Unsupported compression method {method} ({name})',
  '{name} 解压后大小不符（期望 {size}，实际 {actual}）': '{name} unpacked size mismatch (expected {size}, got {actual})',
  '{name} 校验失败（crc32 不符）': '{name} checksum failed (crc32 mismatch)',

  // ---- 工具函数（core/utils.ts） ----
  '无效日期': 'Invalid date',
  '刚刚': 'Just now',
  '昨天 {time}': 'Yesterday {time}',
  '昨天': 'Yesterday',
  '前天 {time}': 'Day before yesterday {time}',
  '前天': 'Day before yesterday',
  '知乎日报': 'Zhihu Daily',
  '知乎专栏': 'Zhihu Column',
  '知乎': 'Zhihu',
  '果壳': 'Guokr',
  '小黑盒': 'Heybox',
  '豆瓣': 'Douban',
  '微信公众号': 'WeChat Official Account',
  '无法打开链接，请复制到浏览器打开': 'Cannot open the link; please copy it and open it in a browser',

  // ---- 相对时间（core/ui/str.ts） ----
  '{n} 分钟前': '{n} min ago',
  '{n} 小时前': '{n} hr ago',
  '{n} 天前': '{n} days ago',

  // ---- UI 组件 ----
  '取消': 'Cancel',
  '移除': 'Remove',
  '上一张': 'Previous image',
  '下一张': 'Next image',
  '无匹配项': 'No matches',
  '清除搜索': 'Clear search',
  '拖动调整两侧宽度': 'Drag to adjust the width of both panes',

  // ---- 教程弹窗（core/ui/tutorial-modal.ts） ----
  '教程视频还没发': 'The tutorial video has not been published yet',
  '去 B 站看{title}': 'Watch on Bilibili: {title}',
  '教程视频还没发布': 'Tutorial video not published yet',
  'B 站 · 视频教程': 'Bilibili · Video tutorial',
  'B 站 · 即将上线': 'Bilibili · Coming soon',
  '先自己转转': 'Explore on my own',
  '看视频教程': 'Watch the video tutorial',

  // ---- 通用全屏（core/ui/global-fullscreen.ts） ----
  '手机端本来就是满屏': 'The mobile app is already full screen',
  '当前界面没有可放大的窗口': 'There is no panel to maximize in the current view',
  '这个界面不参与全屏': 'This view does not support full screen',

  // ---- 解锁屏（core/ui/lock-screen.ts） ----
  '我已了解：主密码无法找回，遗忘将导致密文永久无法恢复':
    'I understand: the master password cannot be recovered; forgetting it will permanently lock the encrypted data.',
  '主密码': 'Master password',
  '再次输入': 'Re-enter',
  '处理中…': 'Processing…',

  // ---- 首设屏（core/ui/setup-screen.ts） ----
  '只设这一次。<b>保险库</b>、<b>加密日记</b>、<b>密码本</b>、<b>脸谱</b>共用这一把密码。':
    'Set it once. <b>Vault</b>, <b>encrypted diary</b>, <b>password vault</b> and <b>face pack</b> share this one password.',
  '密码<b>不会保存</b>，也无法找回。忘记它，加密的笔记、日记、口令与脸谱将永久打不开。':
    'The password <b>is not saved</b> and cannot be recovered. If you forget it, encrypted notes, diaries, passwords and faces will never open again.',
  '设置主密码': 'Set master password',
  '输入要设置的主密码': 'Enter the master password to set',
  '再输一遍': 'Re-enter',
  '重复输入，确认没有打错': 'Re-enter to confirm it matches',
  '我已牢记这个密码': 'I have memorized this password',
  '设置并解锁': 'Set and unlock',
  '暂不设置': 'Skip for now',
  '一致': 'Match',
  '不一致': 'Mismatch',
  '请输入主密码': 'Please enter the master password',
  '两次输入不一致': 'The two entries do not match',
  '请先勾选确认': 'Please check the confirmation box first',
  '设置失败': 'Failed to set up',

  // ---- 阅读 companion（core/companions/reader-source.ts） ----
  'bz 阅读数据文件损坏，书库 EPUB 条目暂时无法显示':
    'The bz Reader data file is corrupted; EPUB entries in the library cannot be shown for now.',
};

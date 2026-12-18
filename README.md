# Token 年报生成器 (TokenYear)

把 **CC Switch** 导出的 `.sql` 数据库文件拖进浏览器，**纯本地解析、不上传任何数据**，一键生成属于你的 AI 编程年度报告、全屏动画回顾与分享海报。

- **在线使用**：https://tianyin231.github.io/TokenYear/
- **直接体验示例**：https://tianyin231.github.io/TokenYear/#demo

## 功能亮点

- **纯本地流式解析**：零后端、零上传，浏览器端直接流式解析 SQLite `.sql` 导出文件，关掉页面数据即释放。
- **多台电脑自动合并去重**：支持同时拖入公司电脑、家里电脑等多份导出文件；同机多次导出自动按天去重，不同设备自动累加并生成「带薪 vibe coding vs 为爱发电」对比。
- **全屏动画故事模式**：9:16 沉浸式年报回顾，涵盖年度 Token 总量里程表、12 个月热力日历、巅峰日、缓存命中点阵、模型领奖台、模型「从夯到拉」榜、主力模型更替、工具箱 Dock、24 小时作息时钟、耗时双环、趣味账单换算、年度关键词印章与 3D 翻转年度人格卡，支持实时弹幕开关及触控/键盘控制。
- **完整交互式报告**：多维 KPI 卡片、支持按 Token / 请求数 / API 折算费用切换的交互式 SVG 图表、模型与工具明细排行、自定义汇率趣味换算以及项目足迹。
- **一键生成分享海报**：本地 Canvas 渲染 `1080×1920` PNG 海报，支持保存图片、复制图片以及复制文字版年度总结。

## 如何使用

1. 打开在线页面：[Token 年报生成器](https://tianyin231.github.io/TokenYear/)（或下载本仓库后直接双击打开 `index.html`）。
2. 在 **CC Switch** 中导出数据库文件（通常名为 `cc-switch-export-日期.sql`）。
3. 将一个或多个 `.sql` 文件拖入页面，等待几秒本地解析完成，即可点击「播放年报」或「直接看完整报告」。
4. 如果暂时没有导出文件，点击页面上的 **「先看看示例」** 即可体验完整功能。

## 本地运行

项目为纯静态 HTML / CSS / JS，无任何构建步骤，直接用浏览器打开 `index.html` 即可运行；也可以使用任意本地静态服务：

```bash
python -m http.server 8000
# 访问 http://localhost:8000
```

## 项目结构

```text
.
├── index.html   # 页面结构与样式（首页、故事舞台、完整报告、海报弹层）
├── engine.js    # 零依赖 SQLite 导出流式解析、多机合并去重与年度统计引擎（浏览器/Node 通用）
└── app.js       # 交互逻辑、故事动效、弹幕、SVG 图表与 Canvas 海报渲染
```

> 动效与礼花使用可选 CDN 依赖（GSAP、canvas-confetti），离线环境下核心解析与报告功能仍可完整使用。

## 隐私与安全说明

CC Switch 导出的完整 `.sql` 文件中通常包含 `providers`（含 API Key / 中转站配置）、`mcp_servers` 等敏感信息，本项目在设计和实现上采取了多层本地隔离措施：

- **浏览器级禁止外传（CSP）**：[index.html](index.html) 内置严格 `Content-Security-Policy`（`connect-src 'none'`、`form-action 'none'`、`img-src 'self' blob: data:`），由浏览器内核直接拦截任何 `fetch` / `XHR` / `WebSocket` / `sendBeacon` / 表单提交与外链图片请求。
- **零后端 & 零持久化**：不包含任何服务端代码，不使用 `localStorage` / `IndexedDB` / Cookie；关掉页面后内存中的数据即释放。
- **解析时即刻丢弃敏感表与敏感列**：[engine.js](engine.js) 会直接跳过 `mcp_servers`、`proxy_live_backup`、`prompts` 等无关表，且对 `providers` 表仅读取 `id` / `app_type` / `name` 用于计数，不留存 `settings_config` 等密钥字段。
- **第三方脚本 SRI 校验**：可选动效库（GSAP / canvas-confetti）均带有 `integrity` SHA-384 校验。
- **更稳妥的自验方式**：
  1. **断网使用**：打开网页后直接断开网络（飞行模式），再拖入 `.sql` 文件依然可以完整生成年报与海报。
  2. **抓包自查**：打开浏览器开发者工具（F12 → Network），拖入 `.sql` 文件后可验证网络请求为 0。
  3. **本地离线运行**：将本仓库下载到本地，直接双击打开 `index.html`（或本地起静态服务）使用。
  4. **提前脱敏**：若仍担心导出文件本身含密钥，也可以先删除 `.sql` 中 `providers`、`mcp_servers`、`proxy_live_backup` 相关语句后再拖入，不影响年报主体统计。

## 数据口径说明

- 解析的表：`usage_daily_rollups`（按日汇总）、`proxy_request_logs`（逐条请求明细）、`session_log_sync`（会话日志与项目路径）、`model_pricing`（模型价目表）、`providers`（供应商配置数量）。
- Token 总量 = 新输入 + 输出 + 缓存读 + 缓存写，自动识别 `input_token_semantics` 口径，避免缓存命中被重复计算。
- 费用按 CC Switch 价目表的 API 等价价格折算，仅供参考与娱乐，不代表实际订阅或中转站支出。

## License

[MIT](LICENSE)

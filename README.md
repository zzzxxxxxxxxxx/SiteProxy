# SiteProxy

SiteProxy 是一个基于 [Hono](https://hono.dev/) 的在线网页代理。访问者打开形如 `{proxy_url}{token_prefix}{protocol}/{host}/{path}` 的地址后，代理会在服务端取回目标网站的内容，改写其中的链接并注入浏览器端脚本，让页面继续留在代理域名下。项目支持 **Cloudflare Workers**，也支持在 VPS 或容器中使用开源 **workerd** 运行同一份 Worker 产物。

本仓库基于 [netptop/siteproxy](https://github.com/netptop/siteproxy) 2.7.11 重构，并选择性同步了后续上游修复和功能：

- 服务端按职责拆分到 `src/` 下的多个模块；
- 原混淆包中的浏览器端脚本 `client.js`、`service-worker.js` 已还原为可读源码并纳入版本管理；
- 使用 esbuild 生成单一 `worker.js` 产物；
- 只维护一套 Workers/workerd 运行时，不再包含 Node HTTP 服务适配、Cloudflare Pages 和 RSA/AES 登录加密逻辑。

> [!IMPORTANT]
> 3.0.0 起不再发布 `bundle.mjs`，也不再通过 Node HTTP 服务运行。原有 VPS 部署请改用 `workerd`。

> [!CAUTION]
> 请勿将本项目用于任何违法用途。通过本项目访问第三方网站时，请遵守目标网站的服务条款和当地法律法规。

## 功能概览

- **密码式访问控制**：`token_prefix` 同时充当访问路径和密码，不知道完整前缀就无法使用代理。
- **公网路径伪装**：使用非 `/default/` 的 `token_prefix` 时，站点根路径显示通用 nginx 欢迎页，token 范围外的其他路径显示 nginx 404，减少被批量扫描和攻击的暴露面。
- **完整页面代理**：服务端改写重定向地址、Refresh、HTML/CSS 中的 URL、import map 和 speculation rules，并注入客户端脚本处理 JavaScript 运行时动态生成的 URL。
- **Service Worker 接管**：浏览器端注册 `siteproxy_service_worker.js`，负责动态请求转发、请求体解码和超大响应头还原。
- **Cookie 隔离**：把上游网站的 `Set-Cookie` 作用域限制在代理前缀下，按代理是否 HTTPS 归一化 `Secure`、`SameSite=None` 和 `Partitioned`，并用内部 Cookie 记录当前目标站点；目标站点兜底 Cookie 仅在 token Cookie 匹配当前 `token_prefix` 时生效。
- **压缩与编码处理**：支持 gzip/deflate 解压；改写后的响应自动更新 `Content-Encoding` 和 `Content-Length`，未改写的 gzip/br 响应会按运行环境是否已自动解压同步移除过期的编码头。
- **大响应头支持**：超过平台限制的响应头会被编码进响应体，再由 Service Worker 解包。
- **WebSocket 代理**：Worker 直接返回上游 WebSocket 连接，支持双向消息、子协议、Cookie 和页面真实 `Origin`；浏览器端恢复原始 `WebSocket.url`，并兼容传入已代理的 WebSocket 地址。
- **运行时网络 API**：自动改写 `fetch`、XHR、EventSource、WebSocket、Worker、SharedWorker 和 `sendBeacon` 的目标地址；`fetch` 会合并 `Request` 与 `init`，保留原请求体。
- **流媒体兼容**：自动改写 HLS/DASH manifest。
- **安全目标校验**：应用层拒绝 loopback、私网、链路本地和云元数据地址；workerd 出站网络限制为仅公网，从 DNS 结果和连接层阻止 SSRF。
- **响应头清洗**：删除会在代理域名上产生作用的 CSP、HSTS、`Clear-Site-Data`、`Link`、COOP/COEP、`Accept-CH`、`Referrer-Policy`、`Permissions-Policy`、`WWW-Authenticate`、`Speculation-Rules` 等目标响应头，并移除 `Connection` 声明的逐跳头。
- **请求诊断**：每个请求返回 `X-SiteProxy-Request-Id`；页面出现网络失败时显示可展开的 SiteProxy 诊断按钮。
- **内置首页**：访问 `{proxy_url}{token_prefix}` 可以打开自动跟随浏览器明暗主题的导航页；可在浏览器中按 token 路径独立添加、删除和排序网站与分类，配置保存在本地 `localStorage`。
- **无站点特判**：不内置针对具体域名、登录流程或页面结构的兼容补丁。

## 部署

预构建产物发布在 [GitHub Releases](https://github.com/zzzxxxxxxxxxx/siteproxy/releases)：

- [worker.js](https://github.com/zzzxxxxxxxxxx/siteproxy/releases/latest/download/worker.js)：Cloudflare Workers 入口
- [workerd.capnp](https://github.com/zzzxxxxxxxxxx/siteproxy/releases/latest/download/workerd.capnp)：workerd 配置

`worker.js` 不纳入 Git 仓库；`workerd.capnp` 是版本管理的部署配置。

<details>
<summary><code><strong>「 Cloudflare Workers 部署 」</strong></code></summary>

**方式一：Dashboard 直接粘贴**

1. 获取 `worker.js`：
   - 从 Release 下载：[下载 worker.js](https://github.com/zzzxxxxxxxxxx/siteproxy/releases/latest/download/worker.js)
   - 或者本地构建：

```bash
npm ci
npm run build
```

2. 在 Cloudflare Dashboard 打开 **Workers & Pages**，新建一个 Worker。
3. 进入编辑器的代码页，把 `worker.js` 内容完整粘贴进去并部署。
4. 在 Worker 的 **Settings → Variables and Secrets** 添加 `token_prefix`，例如 `/your-password/`，首尾都要有 `/`。Workers 会从当前请求域名自动推导 `proxy_url`。
5. 保存并重新部署，然后访问 `{proxy_url}{token_prefix}`。

如果不想让 `token_prefix` 以明文显示，可以在 Variables and Secrets 中把它添加为 Secret，不会影响代码读取。
缺少 `token_prefix` 时所有请求会返回 `503`，不会退回到公开默认密码。

**方式二：连接 GitHub**

1. Fork 本仓库。
2. 在 Dashboard 打开 **Workers & Pages**，新建 Worker，选择 **Connect to Git**，授权并选择 fork 后的仓库和分支。
3. 在 Worker 的 **Settings → Variables and Secrets** 修改 `token_prefix`。无需配置 `proxy_url`。
4. 保存并部署。

仓库不提交 `worker.js`。Cloudflare Workers 构建会按照 `wrangler.jsonc` 执行 `npm run build`，生成 `main` 指定的 `worker.js`。

Workers Builds 的远程构建触发条件位于 **Workers 项目 → Settings → Build → Build watch paths**，路径使用仓库相对路径。只希望源码变化触发构建时，可设置：

```text
src/*
scripts/*
package.json
package-lock.json
wrangler.jsonc
```

Cloudflare Workers 始终从请求域名推导 `proxy_url`，不会读取 Worker 环境中的 `proxy_url`。

Cloudflare 的出口 IP 可能被部分站点限制，遇到访问异常时可改用 workerd/VPS；免费套餐对请求和响应体大小也有限制。

</details>

<details>
<summary><code><strong>「 workerd / VPS 部署 」</strong></code></summary>

workerd 是 Cloudflare Workers 的开源运行时。VPS 上运行 workerd，不运行 Node HTTP 应用，因此应用代码与 Cloudflare 部署完全一致。

1. 安装 Node.js 22+ 用于构建，并安装依赖：

```bash
npm ci
npm run build
```

2. 设置访问路径密码并启动 workerd：

```bash
SITEPROXY_TOKEN_PREFIX='/your-password/' npm run start:workerd
```

也可以直接运行已安装的 workerd 二进制：

```bash
SITEPROXY_TOKEN_PREFIX='/your-password/' \
  workerd serve workerd.capnp
```

默认监听 `127.0.0.1:5006`。`workerd.capnp` 将 `token_prefix` 作为环境变量绑定，并显式配置 `internet` 服务仅允许 `public`、拒绝 `private` 和 `local` 地址。

Release 产物可以直接用于 VPS。将 `worker.js` 与 `workerd.capnp` 放在同一目录即可，无需 Node 应用运行时或 `node_modules`。需要单文件服务程序时也可使用 `workerd compile` 生成包含配置和源码的平台相关二进制。

**使用 Nginx 终止 TLS**

把 Nginx 反向代理到本地端口：

```nginx
map $http_upgrade $connection_upgrade {
    default upgrade;
    ''      close;
}

server {
    listen 443 ssl;
    server_name proxy.example.com;

    # ssl_certificate / ssl_certificate_key ...

    location / {
        proxy_pass http://127.0.0.1:5006;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection $connection_upgrade;
        proxy_read_timeout 3600s;
    }
}
```

访问 `https://proxy.example.com/your-password/`。

workerd 默认只提供本地 HTTP，TLS 由 Nginx、Caddy 等反向代理负责。
WebSocket 使用同一个监听端口和 token 路径；反向代理需要转发 `Upgrade` 与 `Connection` 头。不要为了访问内网而把 workerd 的 `internet` 服务改为允许 `private`。

本地开发推荐直接使用：

```bash
npx wrangler dev
```

在仓库根目录创建 `.dev.vars`：

```text
token_prefix="/your-password/"
```

生产 VPS 可以直接安装 [workerd](https://github.com/cloudflare/workerd) 二进制，再运行 Release 中的 `worker.js` 与 `workerd.capnp`；Node.js 只用于构建和测试，不是线上应用运行时。

</details>

## 工作原理

```
浏览器
  │  https://proxy.example.com/your-password/https/example.com/path
  ▼
Hono 应用（workerd / Cloudflare Worker）
  │  1. 返回浏览器端脚本、首页或 Service Worker
  │  2. 删除会作用于代理域名的上游策略与传输响应头
  │  3. 把请求路径规范化为目标 URL
  │  4. 校验目标地址，清洗请求头与 Cookie，向目标站点发起请求
  │  5. 改写响应：Location、Refresh、HTML/JS/CSS、import map/speculation rules、HLS/DASH、Set-Cookie
  ▼
目标网站
```

### 请求处理流程

1. **返回客户端脚本**：所有配置都只在 `{token_prefix}` 下返回 `siteproxy-response-injected.js`，根级旧路径不再提供兼容。
2. **清理响应策略**：删除 CSP、HSTS、`Clear-Site-Data`、`Link`、COOP/COEP、报告和传输提示、要求浏览器将功能绑定到目标源的策略头等会错误地作用于代理域名的响应头，并移除 `Connection` 声明的逐跳头。
3. **首页与 Service Worker**：token 根路径返回内置首页；`{token_prefix}siteproxy_service_worker.js` 返回带有当前配置前缀的 Service Worker 脚本。
4. **规范化目标地址**：`src/proxy/normalize.mjs` 把 token 路径、Referer、代理 Cookie 等不同来源的路径统一成 `{token_prefix}{protocol}/{host}/...`。
5. **校验并转发请求**：`src/security/target.mjs` 拒绝私网和本地目标；`src/proxy/request.mjs` 过滤内部 Cookie、代理特征请求头和 `Connection` 声明的逐跳头，重写 `Referer`/`Origin`，然后用 `redirect: "manual"` 请求上游。workerd 的 `internet` 服务只允许公网地址，并在 DNS 解析和连接阶段再次执行限制。
6. **改写响应**：`src/proxy/response.mjs` 改写 `Location`、`Refresh`、HTML/JS/CSS、import map/speculation rules 和 HLS/DASH；下载、Range、206、204/205/304 及非 UTF-8 页面走安全透传路径，避免损坏响应。

### 响应改写要点

- **HTML**：改写 `src`、`href`、`action`、`formaction`、`poster`、`srcset`、`imagesrcset`、内联样式里的 `url(...)` 等 URL；重写 import map 的导入值、URL 形式的键和 scope，重写 speculation rules 的预取/预渲染 URL，并移除 import map 中失效的 `integrity`；改写 `<meta http-equiv="refresh">` 的目标地址。移除 `<script>`/`<link>` 的 SRI `integrity` 属性，并注入引导脚本。动态插入或修改的节点会由客户端 DOM Hook 继续处理。
- **JavaScript**：用一个轻量词法扫描器替换 `location` 标识符、`window.location` 赋值等，跳过字符串、注释和正则字面量，并递归处理模板字符串中的表达式；同时插入 location guard，避免脚本在注入前读取代理地址。
- **CSS**：只改写 `url(...)`，不替换标识符。
- **字符集**：UTF-8/ASCII 页面正常改写；未提供可靠转码器的传统字符集保留原字节，避免错误转码或错误标记。
- **下载与 Range**：`Content-Disposition: attachment`、HEAD、Range 和 206 响应不注入页面，保留原始字节、长度和范围头。
- **HLS/DASH**：改写绝对、协议相对和根相对的分片地址；相对地址交给浏览器自然解析。manifest 超过 2 MB 或解码失败时原样透传。
- **重定向**：`301/302/303/307/308` 的 `Location` 会被改写回代理前缀。
- **Refresh**：`Refresh` 响应头和 HTML meta refresh 中的目标地址会按当前文档 URL 解析后改写回代理前缀；非 HTTP(S) 目标会被移除，仅包含延迟的 Refresh 保持不变。
- **Cookie**：上游 `Set-Cookie` 的 `Domain` 改为代理域名、`Path` 改为对应的 token 路径，非删除类 Cookie 统一追加 `Max-Age=1800`；HTTP 代理会移除 `Secure`、`SameSite=None` 和 `Partitioned`，HTTPS 代理在 `SameSite=None`/`Partitioned` 缺少 `Secure` 时补上。响应同时下发 `proxy_real_protocol`、`proxy_real_host` 和 `proxy_real_token` 三个内部 Cookie，作为后续请求的目标站点兜底信息；只有 `proxy_real_token` 与当前 `token_prefix` 匹配时才会采信兜底 Cookie。

### 实现细节

- **超大响应头**：单个响应头超过 4096 字符时，如果请求带有 `siteproxy-sw: 1`（表示浏览器端已注册 Service Worker），该响应头会从响应头中移除，编码进响应体；否则直接丢弃。编码格式为魔数 `\0\0SITEPROXYHDR\0`、4 字节大端 JSON 长度、JSON 头、原始 body，并带上 `x-siteproxy-body-headers: 1`，由 Service Worker 解包。SSE 流式响应的超限头会被直接丢弃。
- **Cookie 超限**：Cookie 在 12 KB 以内正常转发；真正超过安全上限时，本轮请求改用匿名 Cookie 并清理该目标路径的浏览器 Cookie，避免返回 `431` 卡住页面。
- **请求头清洗**：删除 `siteproxy*`、`cf-*`、`x-forwarded*`、`forwarded`、`via`、`x-real-ip` 等代理或转发特征头，以及 `Connection` 及其他逐跳头；`Connection` 中点名的端到端头不会被删除。随后设置目标的 `Host`，并固定使用 `Accept-Encoding: gzip`。
- **目标地址防护**：应用层先拒绝私网和本地字面量；workerd 网络层只允许公网目标，并在 DNS 结果和实际连接阶段执行 CIDR 限制。
- **WebSocket**：浏览器把目标 WebSocket 改写到普通目标路径，并附加 `siteproxy_ws_origin` 标记；服务端移除标记后完成上游握手，Worker 直接返回上游 WebSocket 连接。请求头在清洗内部和代理特征头后整体转发；目标 Cookie、子协议和页面真实 `Origin` 会转发给上游。
- **响应大小**：需要改写的 HTML/JS/CSS 默认最多缓冲 8 MB；超限后改为流式透传。manifest 上限为 2 MB。
- **Service Worker**：接管 token 作用域下的请求，处理动态请求的目标主机判定、请求体中的代理 URL 解码和超大响应头还原。

## 目录结构

```text
.
├── .github/workflows/
│   └── ci.yml                 # 测试、构建和 Wrangler dry-run
├── src/
│   ├── index.mjs              # Hono 应用装配、中间件顺序、Worker 导出
│   ├── config.mjs             # Worker 环境配置与兼容站点列表
│   ├── routes/
│   │   ├── home.mjs           # token 根路径的首页
│   │   ├── service-worker.mjs # 带配置前缀的 Service Worker
│   ├── proxy/
│   │   ├── normalize.mjs      # 目标 URL 规范化
│   │   ├── request.mjs        # 上游请求、请求头/Cookie 清洗与超限恢复
│   │   ├── response.mjs       # 响应解压、注入、Range、manifest、大响应头
│   │   ├── websocket.mjs      # Workers WebSocket 直通桥接
│   │   ├── headers.mjs        # 响应策略清洗与代理页面安全头
│   │   ├── encoding.mjs       # Workers 解压工具
│   │   └── cookies.mjs        # Cookie 与请求/响应头工具
│   ├── security/target.mjs    # 私网/本地目标拦截
│   ├── rewrite/
│   │   ├── index.mjs          # HTML/JS/CSS 的 URL 与标识符改写
│   │   ├── manifest.mjs       # HLS/DASH 改写
│   │   └── search.mjs         # 搜索跳转解码
│   ├── embedded/index.mjs     # 构建期文本资产入口
│   └── assets/
│       ├── homepage.html      # 内置首页
│       ├── client.js          # 注入到目标页面的浏览器端脚本
│       └── service-worker.js  # Service Worker 源码
├── scripts/
│   ├── build.mjs              # esbuild 打包脚本
│   └── workerd-smoke.mjs      # workerd 启动冒烟测试
├── test/                      # 配置、路由、解析和改写测试
├── workerd.capnp              # workerd/VPS 部署配置
├── wrangler.jsonc              # Cloudflare Workers 配置
├── package-lock.json          # npm 依赖锁文件
├── worker.js                  # 构建产物：Workers 入口（已忽略）
└── package.json
```

`worker.js` 由 `npm run build` 生成并写入 `.gitignore`，不纳入版本控制。Cloudflare Workers 构建会自动执行项目构建命令；workerd/VPS 部署需要先构建，再启动 `workerd serve workerd.capnp`。不要手工编辑生成产物。

## 开发

### 常用命令

| 命令 | 说明 |
| --- | --- |
| `npm run build` | 用 esbuild 生成单一 Workers/workerd 产物 `worker.js` |
| `npm test` | 构建产物并运行 Node.js 测试运行器中的单元测试 |
| `npm run check` | 运行单元测试、Worker 语法检查和 workerd smoke test |
| `npm run test:workerd` | 启动 `workerd.capnp` 并验证首页、客户端脚本和私网拦截 |
| `npm start:workerd` | 使用 `workerd.capnp` 启动 VPS 服务 |

### 构建说明

`scripts/build.mjs` 使用 esbuild 文本资产插件，把 `src/assets` 下的 `.js` 和 `.html` 作为字符串嵌入 Worker，因此这些文件在源码树中仍然是可读、可审查的普通文件。构建只生成平台无关的 ESM `worker.js`，不包含 Node HTTP 适配或 Node 内置模块。

仓库包含 GitHub Actions CI，拉取请求和 `master` 更新会运行测试、workerd smoke test 和 Wrangler dry-run。Release 使用本地构建产物手动发布。

## 已知限制与注意事项

- **只有 token 保护**：没有账号体系，token 泄露等于代理被公开使用。
- **CSP 被移除**：为了注入客户端脚本，上游的 CSP 和报告类响应头不会保留，目标页面的内容安全策略不再生效。
- **只改写可识别的响应**：仅对状态码小于 500 的 HTML/JavaScript/CSS、HLS 和 DASH 做内容改写，其他类型原样转发。
- **内存占用**：需要改写的 HTML/JS/CSS 最多缓冲 8 MB，超过后流式透传；这部分内容仍可能触及平台响应体限制。
- **Cookie 有效期**：被改写的非删除类 Cookie 会统一追加 `Max-Age=1800`（约 30 分钟）。
- **导航保护依赖 Navigation API**：Firefox 和旧版 Safari 中，页面脚本直接赋值 `location` 逃逸时可能仍会离开代理。
- **WebSocket 延迟与空闲限制**：所有消息都经过代理；部署在 Cloudflare 时，免费套餐的空闲连接和运行时间限制仍然适用。
- **传统字符集页面**：非 UTF-8/ASCII 页面为了保持字节正确性会跳过内容注入，因此其链接可能无法完全代理。
- **站点兼容性**：依赖严格 CSP、复杂登录流程或特殊协议的网站可能无法正常使用；YouTube 等站点可能受反爬策略影响。
- **登录页风险**：代理页面可能被用于钓鱼，客户端会插入顶部警告条；请不要在通过代理打开的页面中输入敏感信息。
- **Service Worker 依赖 HTTPS**：非 localhost 的纯 HTTP 部署无法注册 Service Worker，动态 URL 处理和大响应头还原会失效。

## 上游与许可

- 上游项目：<https://github.com/netptop/siteproxy>
- `src/assets/client.js` 与 `src/assets/service-worker.js` 最初由 siteproxy 2.7.11 的混淆包还原而来，并非原始源码；当前文件已包含本仓库的后续修改，具体以文件头的来源说明和 Git 历史为准。
- 本项目以 MIT License 发布，详见 [LICENSE](LICENSE)。

## 致谢

- 上游作者 netptop 及社区贡献者。
- 默认主页设计：Telegram 网友 SenZyo（来自上游 README）。

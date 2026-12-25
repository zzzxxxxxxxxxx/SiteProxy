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
- **完整页面代理**：服务端改写重定向地址、Refresh、HTML/CSS 中的 URL、import map 和 speculation rules，并注入客户端脚本处理 JavaScript 运行时动态生成的 URL；注入点扫描会跳过注释和 script/style 等原始文本区域。
- **Service Worker 接管**：浏览器端注册 `siteproxy_service_worker.js`，负责动态请求转发、请求体解码和超大响应头还原。
- **Cookie 隔离**：把上游网站的 `Set-Cookie` 存成代理 token 路径下的内部 Cookie，编码保留原始 `Domain`、`Path`、`Secure`、`HttpOnly`、`SameSite` 和有效期；每次请求按目标主机、路径、协议和 SameSite 过滤后重建 `Cookie` 头，浏览器端 `document.cookie` 与 `CookieStore` 也只暴露当前目标匹配的 Cookie；`CookieStore` 的 `expires` 返回真实过期时间，并支持 `onchange`/`change` 事件。
- **Cookie 过滤**：跨协议或子域跳转不再复制 Cookie，而是根据已保存的原始属性决定目标请求携带哪些 Cookie；目标站点兜底 Cookie 仅在 token Cookie 匹配当前 `token_prefix` 时生效。
- **同源存储隔离**：浏览器端脚本按目标站点 origin 为 `localStorage`/`sessionStorage` 的键、属性访问和枚举加命名空间，并过滤 `storage` 事件中的其他目标数据；代理内部顶栏状态使用独立键。
- **传统字符集兼容**：从 HTTP `Content-Type`、HTML meta 和 CSS `@charset` 识别 GBK、Shift_JIS、windows-1252 等字符集，解码并改写后统一以 UTF-8 输出，同时更新响应头和页面内字符集声明。
- **压缩与编码处理**：支持 gzip/deflate 解压；改写后的响应自动更新 `Content-Encoding` 和 `Content-Length`，未改写的 gzip/br 响应会按运行环境是否已自动解压同步移除过期的编码头。
- **大响应头支持**：超过平台限制的响应头会被编码进响应体，再由 Service Worker 解包。
- **WebSocket 代理**：Worker 直接返回上游 WebSocket 连接，支持双向消息、子协议、Cookie 和页面真实 `Origin`；浏览器端恢复原始 `WebSocket.url`，并兼容传入已代理的 WebSocket 地址。
- **运行时网络 API**：自动改写 `fetch`、XHR、EventSource、WebSocket、Worker、SharedWorker 和 `sendBeacon` 的目标地址；相对地址按文档 `baseURI` 解析，避免单页应用修改历史地址后资源请求落到错误路径；`fetch` 会合并 `Request` 与 `init`，保留原请求体；同时覆盖 iframe/frame 的 `.src`、命名空间属性（如 SVG `xlink:href`）以及运行时写入的 CSS URL。
- **postMessage 兼容**：页面向代理窗口发送消息时，仅当目标 origin 恰好是接收窗口的目标站点 origin 时改写为代理实际 origin；跨目标站点的页面收到的 `MessageEvent.origin` 还原为发送方目标页面的 origin，同一目标站点内部消息保留代理实际 origin，避免站点按自身地址做 origin 校验时失败。通过调用栈、窗口引用提示和脚本文件 URL 识别调用方 realm，尽量以调用方 realm 调用原生 `postMessage`，保留 `MessageEvent.source`。
- **流媒体与 Web App Manifest**：自动改写 HLS/DASH manifest 以及 `application/manifest+json`/`.webmanifest` 中的启动地址、图标、截图、快捷方式等 URL。
- **静态资源缓存**：通过 Workers Cache API 缓存公开的图片、字体、音视频、CSS/JS、wasm、PDF 和 manifest 等静态 GET 响应；缓存键包含 token 和目标 URL，带 `Set-Cookie`、`private`/`no-store`、`Authorization`、`Range` 或请求 `no-cache` 的请求/响应会跳过。
- **安全目标校验**：应用层拒绝 loopback、私网、链路本地和云元数据地址；workerd 出站网络限制为仅公网，从 DNS 结果和连接层阻止 SSRF。
- **响应头清洗**：删除会在代理域名上产生作用的 CSP、HSTS、`Clear-Site-Data`、`Link`、`Accept-CH`、`Referrer-Policy`、`Permissions-Policy`、`WWW-Authenticate`、`Speculation-Rules` 等目标响应头，并移除 `Connection` 声明的逐跳头。目标的 `Cross-Origin-Opener-Policy` 和 `Cross-Origin-Embedder-Policy` 会保留，使依赖跨源隔离（如 SharedArrayBuffer/WASM 线程）的页面继续正常工作。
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
Cookie 隔离和按目标过滤自动生效，无需额外配置。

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

默认监听 `127.0.0.1:5006`。`workerd.capnp` 将 `token_prefix` 作为环境变量绑定，并显式配置 `internet` 服务仅允许 `public`、拒绝 `private` 和 `local` 地址。Cookie 过滤自动生效，无需额外配置。默认 workerd 配置没有可用的 Cache API，静态缓存会自动跳过；Cloudflare Workers 使用平台默认缓存。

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
2. **清理响应策略**：删除 CSP、HSTS、`Clear-Site-Data`、`Link`、报告和传输提示、要求浏览器将功能绑定到目标源的策略头等会错误地作用于代理域名的响应头；保留用于跨源隔离的 COOP/COEP，并移除 `Connection` 声明的逐跳头。
3. **首页与 Service Worker**：token 根路径返回内置首页；`{token_prefix}siteproxy_service_worker.js` 返回带有当前配置前缀的 Service Worker 脚本。
4. **规范化目标地址**：`src/proxy/normalize.mjs` 把 token 路径、Referer、代理 Cookie 等不同来源的路径统一成 `{token_prefix}{protocol}/{host}/...`。
5. **校验并转发请求**：`src/security/target.mjs` 拒绝私网和本地目标；`src/proxy/request.mjs` 过滤内部 Cookie、代理特征请求头和 `Connection` 声明的逐跳头，重写 `Referer`/`Origin`。客户端 fetch/XHR 附带的真实页面地址会用于生成目标 `Referer`/`Origin`、`Sec-Fetch-Site` 和 Cookie SameSite 判断。随后先尝试命中静态资源缓存，再用 `redirect: "manual"` 请求上游。workerd 的 `internet` 服务只允许公网地址，并在 DNS 解析和连接阶段再次执行限制。
6. **改写响应**：`src/proxy/response.mjs` 改写 `Location`、`Refresh`、HTML/JS/CSS、import map/speculation rules、HLS/DASH 和 Web App Manifest；下载、Range、206、204/205/304 及无法解码的字符集页面走安全透传路径，避免损坏响应。

### 响应改写要点

- **HTML**：改写 `src`、`href`、`action`、`formaction`、`poster`、`srcset`、`imagesrcset`、内联样式里的 `url(...)` 等 URL；重写 import map 的导入值、URL 形式的键和 scope，重写 speculation rules 的预取/预渲染 URL，并移除 import map 中失效的 `integrity`；改写 `<meta http-equiv="refresh">` 的目标地址。移除 `<script>`/`<link>` 的 SRI `integrity` 属性，并注入引导脚本；注入点按标签扫描并跳过注释与原始文本元素，不会把脚本字符串或注释里的 `<head>` 当作真实标签。动态插入或修改的节点会由客户端 DOM Hook 继续处理。
- **JavaScript**：用一个轻量词法扫描器替换 `location` 标识符、`window.location` 赋值等，跳过字符串、注释和正则字面量，并递归处理模板字符串中的表达式；同时插入 location guard，避免脚本在注入前读取代理地址。绝对 URL 字符串会被改写为代理地址，但若脚本本身包含 `^https?://` 形式的 origin 校验（例如 Google 的 gapi 加载器），则保留这些字面量，交给浏览器端 DOM Hook 在真正设置 URL 时改写，避免破坏脚本自己的 origin 校验。客户端 URL 改写也会识别 Trusted Types 的 `TrustedScriptURL`。
- **CSS**：改写 `url(...)` 和 `@import "..."`，不替换标识符；浏览器端还会处理 `CSSStyleDeclaration`、`CSSStyleSheet` 和 `<style>` 文本中的动态 URL。
- **字符集**：优先按 BOM 和 HTTP `Content-Type` 判断，其次读取 HTML meta 或 CSS `@charset`；支持的 GBK、Shift_JIS、windows-1252 等传统字符集会被解码、改写并统一重新编码为 UTF-8，同时更新响应头、HTML meta 和 CSS `@charset`。运行时不支持的字符集保持原字节透传，不做错误标记。
- **下载与 Range**：`Content-Disposition: attachment`、HEAD、Range 和 206 响应不注入页面，保留原始字节、长度和范围头。
- **HLS/DASH 与 Web App Manifest**：HLS/DASH 改写绝对、协议相对和根相对的分片地址；Web App Manifest 改写 `start_url`、`scope`、`id`、`icons`、`screenshots`、`shortcuts`、`file_handlers`、`protocol_handlers`、`related_applications`、`scope_extensions`、`note_taking` 和 `share_target` 中的 URL。相对地址交给浏览器自然解析；manifest 超过 2 MB、JSON 无法解析或解码失败时原样透传。
- **重定向**：`301/302/303/307/308` 的 `Location` 会被改写回代理前缀。
- **Refresh**：`Refresh` 响应头和 HTML meta refresh 中的目标地址会按当前文档 URL 解析后改写回代理前缀；非 HTTP(S) 目标会被移除，仅包含延迟的 Refresh 保持不变。
- **Cookie**：上游 `Set-Cookie` 会写入代理 token 路径下的内部 Cookie，原始名称、`Domain`、`Path`、`Secure`、`HttpOnly`、`SameSite` 和有效期编码保存在 Cookie 名称和值中；HTTP 代理不写 `Secure`，HTTPS 代理补充 `Secure`，目标 `SameSite=None` 仅在 HTTPS 代理下保留为 `None`。后续请求按目标 URL 过滤并重建 `Cookie` 头，客户端 fetch/XHR 会用真实页面地址判断 SameSite。浏览器端 `document.cookie` 与 `CookieStore` 只返回当前目标匹配的 Cookie，内部 `proxy_real_*` 等 Cookie 不暴露给目标页面；`CookieStore.get/getAll` 返回真实 `expires`（会话 Cookie 为 `null`），并支持 `onchange` 与 `change` 事件。响应还会下发 `proxy_real_protocol`、`proxy_real_host` 和 `proxy_real_token` 三个内部 Cookie 作为目标站点兜底信息；只有 `proxy_real_token` 与当前 `token_prefix` 匹配时才会采信兜底 Cookie。
- **Cookie 兼容**：旧版未编码的普通 Cookie 和 `siteproxy_h_` 前缀 Cookie 仍会在当前目标请求中转发或恢复为 `__Host-`；后续请求会逐步写入新格式。目标 Cookie 的 `__Host-`/`__Secure-` 前缀、IP 主机和公共后缀校验按目标 URL 处理。

### 实现细节

- **超大响应头**：单个响应头超过 4096 字符时，如果请求带有 `siteproxy-sw: 1`（表示浏览器端已注册 Service Worker），该响应头会从响应头中移除，编码进响应体；否则直接丢弃。编码格式为魔数 `\0\0SITEPROXYHDR\0`、4 字节大端 JSON 长度、JSON 头、原始 body，并带上 `x-siteproxy-body-headers: 1`，由 Service Worker 解包。SSE 流式响应的超限头会被直接丢弃。
- **Cookie 超限**：Cookie 在 12 KB 以内正常转发；真正超过安全上限时，本轮请求改用匿名 Cookie 并清理该目标已保存的内部 Cookie，避免返回 `431` 卡住页面。
- **静态缓存**：只缓存 GET、状态码 200、无 `Set-Cookie`、无 `private`/`no-store`/`no-cache`/`max-age=0`、`Vary` 不含 `Cookie`/`Authorization`/`*` 且内容类型属于静态资源白名单的响应；默认跳过超过 16 MB 的响应。响应没有 `max-age`/`s-maxage` 时，仅给缓存副本补充 `public, max-age=300`，不改变返回给浏览器的响应。Cache API 未配置或调用失败时会静默回退到上游请求。
- **请求头清洗**：删除 `siteproxy*`、`cf-*`、`x-forwarded*`、`forwarded`、`via`、`x-real-ip` 等代理或转发特征头，以及 `Connection` 及其他逐跳头；`Connection` 中点名的端到端头不会被删除。随后设置目标的 `Host`，并固定使用 `Accept-Encoding: gzip`。
- **目标地址防护**：应用层先拒绝私网和本地字面量；workerd 网络层只允许公网目标，并在 DNS 结果和实际连接阶段执行 CIDR 限制。
- **WebSocket**：浏览器把目标 WebSocket 改写到普通目标路径，并附加 `siteproxy_ws_origin` 标记；服务端移除标记后完成上游握手，Worker 直接返回上游 WebSocket 连接。请求头在清洗内部和代理特征头后整体转发；目标 Cookie 会按目标 URL 过滤后转发，子协议和页面真实 `Origin` 也会转发给上游。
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
│   │   ├── request.mjs        # 上游请求、请求头/Cookie 清洗、静态缓存与超限恢复
│   │   ├── response.mjs       # 响应解压、注入、Range、manifest、大响应头
│   │   ├── cache.mjs          # Workers Cache API 静态资源缓存
│   │   ├── websocket.mjs      # Workers WebSocket 直通桥接
│   │   ├── headers.mjs        # 响应策略清洗与代理页面安全头
│   │   ├── encoding.mjs       # Workers 解压工具
│   │   └── cookies.mjs        # Cookie 与请求/响应头工具
│   ├── security/target.mjs    # 私网/本地目标拦截
│   ├── rewrite/
│   │   ├── index.mjs          # HTML/JS/CSS 的 URL 与标识符改写
│   │   ├── manifest.mjs       # HLS/DASH 与 Web App Manifest 改写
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
- **只改写可识别的响应**：仅对状态码小于 500 的 HTML/JavaScript/CSS、HLS、DASH 和 Web App Manifest 做内容改写，其他类型原样转发。
- **内存占用**：需要改写的 HTML/JS/CSS 最多缓冲 8 MB，超过后流式透传；这部分内容仍可能触及平台响应体限制。
- **Cookie 有效期**：代理保留上游 `Max-Age`/`Expires`，不再统一截断为 30 分钟；代理无法完全模拟浏览器地址栏和第三方上下文中的全部 SameSite/Cookie 规则，依赖复杂跨站 Cookie 的站点可能需要调整。
- **Cookie 过滤范围**：重定向不再复制 Cookie；`document.cookie`、`CookieStore` 和服务端 `Cookie` 头都已按目标过滤，但绕过页面 API 直接读取代理 Cookie 的场景（如开发者工具、恶意扩展）不在隔离范围内。
- **静态缓存的边界**：缓存是尽力而为的；workerd 默认配置未启用 Cache API，Cloudflare Workers 之外的部署需要自行配置缓存服务。缓存不包含 HTML 和 JSON，且遇到带 `Set-Cookie`、私有缓存指令或 `Cookie`/`Authorization` `Vary` 的响应会跳过。
- **HTML 注入点扫描**：不是完整的 HTML5 解析器；能跳过常见注释、声明和原始文本元素，但遇到高度畸形的标签结构时仍可能和浏览器解析结果有差异。
- **导航保护依赖 Navigation API**：Firefox 和旧版 Safari 中，页面脚本直接赋值 `location` 逃逸时可能仍会离开代理。
- **WebSocket 延迟与空闲限制**：所有消息都经过代理；部署在 Cloudflare 时，免费套餐的空闲连接和运行时间限制仍然适用。
- **传统字符集页面**：只处理运行环境 `TextDecoder` 支持的字符集；无法识别的字符集仍会跳过内容注入，因此链接可能无法完全代理。
- **存储隔离范围**：所有目标页面仍共用代理域名源。命名空间隔离只覆盖常规 `localStorage`/`sessionStorage` 访问，`IndexedDB`、OPFS、Cache API、`BroadcastChannel` 和同源 iframe 直接访问其他窗口存储未隔离。旧版本写入的未命名空间存储不会迁移，升级后目标网站可能需要重新登录或初始化本地数据。
- **站点兼容性**：依赖严格 CSP、复杂登录流程或特殊协议的网站可能无法正常使用；YouTube 等站点可能受反爬策略影响。
- **postMessage 范围**：只能转换代理域名内已注入脚本的窗口消息；与外部非代理页面通信仍使用原生 origin 规则。无法从调用栈、窗口引用或脚本文件 URL 识别调用方 realm 的严格脚本（如 `eval`/动态脚本）可能退化为以当前代理窗口作为 `MessageEvent.source`；未注入脚本的空白 iframe 或跨域 iframe 可能仍无法通过目标站点的 origin 校验。
- **登录页风险**：代理页面可能被用于钓鱼，客户端会插入顶部警告条；请不要在通过代理打开的页面中输入敏感信息。
- **Service Worker 依赖 HTTPS**：非 localhost 的纯 HTTP 部署无法注册 Service Worker，动态 URL 处理和大响应头还原会失效。

## 上游与许可

- 上游项目：<https://github.com/netptop/siteproxy>
- `src/assets/client.js` 与 `src/assets/service-worker.js` 最初由 siteproxy 2.7.11 的混淆包还原而来，并非原始源码；当前文件已包含本仓库的后续修改，具体以文件头的来源说明和 Git 历史为准。
- 本项目以 MIT License 发布，详见 [LICENSE](LICENSE)。

## 致谢

- 上游作者 netptop 及社区贡献者。
- 默认主页设计：Telegram 网友 SenZyo（来自上游 README）。

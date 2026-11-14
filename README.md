# SiteProxy

SiteProxy 是一个基于 [Hono](https://hono.dev/) 的在线网页代理。访问者打开形如 `{proxy_url}{token_prefix}{protocol}/{host}/{path}` 的地址后，代理会在服务端取回目标网站的内容，改写其中的链接并注入浏览器端脚本，让页面继续留在代理域名下。项目同时支持 **Node.js 自托管** 和 **Cloudflare Workers** 两种运行方式。

本仓库基于 [netptop/siteproxy](https://github.com/netptop/siteproxy) 2.7.11 重构：

- 服务端按职责拆分到 `src/` 下的多个模块；
- 原混淆包中的浏览器端脚本 `client.js`、`service-worker.js` 已还原为可读源码并纳入版本管理；
- 使用 esbuild 生成 Node 与 Workers 产物；
- 仅保留 Node 与 Workers 部署方式，不再包含 Cloudflare Pages、Docker、RSA/AES 登录加密逻辑和测试套件。

> [!CAUTION]
> 请勿将本项目用于任何违法用途。通过本项目访问第三方网站时，请遵守目标网站的服务条款和当地法律法规。

## 功能概览

- **密码式访问控制**：`token_prefix` 同时充当访问路径和密码，不知道完整前缀就无法使用代理。
- **完整页面代理**：服务端改写重定向地址和 HTML/CSS 中的 URL，并注入客户端脚本处理 JavaScript 运行时动态生成的 URL。
- **Service Worker 接管**：浏览器端注册 `siteproxy_service_worker.js`，负责动态请求转发、请求体解码和超大响应头还原。
- **Cookie 隔离**：把上游网站的 `Set-Cookie` 作用域限制在代理前缀下，并用内部 Cookie 记录当前目标站点。
- **压缩与编码处理**：支持 gzip/br 的解压与重压；Node 使用 zlib，Workers 使用 CompressionStream。
- **大响应头支持**：超过平台限制的响应头会被编码进响应体，再由 Service Worker 解包。
- **内置首页**：访问 `{proxy_url}{token_prefix}` 可以打开带明暗主题和常用站点链接的静态导航页。
- **兼容规则**：内置针对 Telegram Web 登录页及个别站点的特殊处理。

## 工作原理

```
浏览器
  │  https://proxy.example.com/password/https/example.com/path
  ▼
Hono 应用（Node / Cloudflare Worker）
  │  1. 返回浏览器端脚本、首页或 Service Worker
  │  2. 删除上游 CSP 与报告类响应头
  │  3. 把请求路径规范化为目标 URL
  │  4. 清洗请求头与 Cookie，向目标站点发起请求
  │  5. 改写响应：Location、HTML/JS/CSS、Set-Cookie
  ▼
目标网站
```

### URL 规则

代理后的 URL 形如：

```text
{proxy_url}{token_prefix}{http|https}/{目标主机}/{目标路径}
```

例如：

| 用途 | 示例 |
| --- | --- |
| 代理首页 | `https://proxy.example.com/mysecret/` |
| 访问 example.com | `https://proxy.example.com/mysecret/https/example.com/` |
| 访问带端口的本地服务 | `https://proxy.example.com/mysecret/http/localhost:5007/hello` |

只有 `http` 和 `https` 两种协议会被转发。目标页面内部的相对链接、绝对链接和重定向都会由服务端或浏览器端脚本继续改写，因此进入目标站点后一般不需要手动拼接 URL。

### 使用方式

在浏览器地址栏直接打开按上面的格式拼好的 URL 即可，例如把 `https://example.com/path` 改成：

```text
https://proxy.example.com/mysecret/https/example.com/path
```

需要注意，内置首页只是静态导航页：其中的站点链接和搜索框都会直接打开目标站点，不会自动经过代理。要通过代理访问目标站点，请使用上述 URL 形式。进入代理后的页面后，页面内的跳转、表单请求和脚本发起的大部分请求会由服务端改写和客户端脚本接管。

### 请求处理流程

1. **返回客户端脚本**：任何以 `siteproxy-response-injected.js` 结尾的请求都直接返回内嵌的客户端脚本，不再当作目标 URL 处理。
2. **清理 CSP**：代理会改写页面并注入脚本，因此响应链路上会删除 `Content-Security-Policy` 及 `Content-Security-Policy-Report-Only`。
3. **首页与 Service Worker**：token 根路径返回内置首页；`{token_prefix}siteproxy_service_worker.js` 返回带有当前配置前缀的 Service Worker 脚本。
4. **规范化目标地址**：`src/proxy/normalize.mjs` 把 token 路径、Referer、代理 Cookie 等不同来源的路径统一成 `/{token}/{protocol}/{host}/...`。
5. **转发请求**：`src/proxy/request.mjs` 解析目标主机，过滤 `proxy_real_*` 等内部 Cookie 和代理特征请求头，重写 `Referer`/`Origin`，然后用 `redirect: "manual"` 请求上游。CORS 预检请求（`OPTIONS`）会被直接转发。
6. **改写响应**：`src/proxy/response.mjs` 改写 `Location`，对状态码小于 500 的 HTML/JS/CSS 解压、改写、注入脚本并重新压缩，最后处理响应头与 Cookie。

### 响应改写要点

- **HTML**：改写 `src`、`href`、`action`、`poster`、`srcset`、`imagesrcset`、内联样式里的 `url(...)` 等 URL，移除 `<script>`/`<link>` 的 SRI `integrity` 属性，并注入引导脚本。
- **JavaScript**：用一个轻量词法扫描器替换 `location` 标识符、`window.location` 赋值等，跳过字符串、注释和正则字面量，并递归处理模板字符串中的表达式；同时插入 location guard，避免脚本在注入前读取代理地址。
- **CSS**：只改写 `url(...)`，不替换标识符。
- **字符集**：根据响应头或 `<meta charset>` 解码，统一转成 UTF-8 并同步更新响应头。
- **重定向**：`301/302/303/307/308` 的 `Location` 会被改写回代理前缀。
- **Cookie**：上游 `Set-Cookie` 的 `Domain` 改为代理域名、`Path` 改为对应的 token 路径，非删除类 Cookie 统一追加 `Max-Age=1800`；响应同时下发 `proxy_real_protocol` 和 `proxy_real_host` 两个内部 Cookie，作为后续请求的目标站点兜底信息。

### 实现细节

- **超大响应头**：单个响应头超过 4096 字符时，如果请求带有 `siteproxy-sw: 1`（表示浏览器端已注册 Service Worker），该响应头会从响应头中移除，编码进响应体；否则直接丢弃。编码格式为魔数 `\0\0SITEPROXYHDR\0`、4 字节大端 JSON 长度、JSON 头、原始 body，并带上 `x-siteproxy-body-headers: 1`，由 Service Worker 解包。SSE 流式响应的超限头会被直接丢弃。
- **Cookie 超限**：转发前如果请求 Cookie 超过 4000 字节，服务端返回 `431`，并最多下发 2 条过期指令让浏览器清理超限 Cookie。
- **请求头清洗**：删除 `siteproxy*`、`cf-*`、`x-forwarded*`、`forwarded`、`via`、`x-real-ip` 等代理或转发特征头，再设置目标的 `Host`，并固定使用 `Accept-Encoding: gzip`。
- **Service Worker**：接管 token 作用域下的请求，处理动态请求的目标主机判定、请求体中的代理 URL 解码、超大响应头还原，并对 `static.cloudflareinsights.com` 返回空脚本。
- **特殊站点**：`telegram.org` 作为登录站点单独处理；`telegram.org/service_worker.js`、`elcomercio.pe`、`exchangebank.com` 会跳过普通代理路径。相关列表位于 `src/config.mjs`。

## 目录结构

```text
.
├── src/
│   ├── index.mjs              # Hono 应用装配、中间件顺序、Node 启动、Worker 导出
│   ├── config.mjs             # 配置加载、兼容站点列表、运行环境判断
│   ├── routes/
│   │   ├── home.mjs           # token 根路径的首页
│   │   └── service-worker.mjs # 带配置前缀的 Service Worker
│   ├── proxy/
│   │   ├── normalize.mjs      # 目标 URL 规范化
│   │   ├── request.mjs        # 上游请求、请求头/Cookie 清洗、431 处理
│   │   ├── response.mjs       # 响应解压/压缩、注入、超大响应头打包
│   │   └── cookies.mjs        # Cookie 与请求/响应头工具
│   ├── rewrite/index.mjs      # HTML/JS/CSS 的 URL 与标识符改写
│   ├── embedded/index.mjs     # 构建期文本资产入口
│   └── assets/
│       ├── homepage.html      # 内置首页
│       ├── client.js          # 注入到目标页面的浏览器端脚本
│       └── service-worker.js  # Service Worker 源码
├── scripts/
│   └── build.mjs              # esbuild 打包脚本
├── config.json                # Node 运行配置
├── wrangler.toml              # Cloudflare Workers 配置
├── bundle.mjs                 # 构建产物：Node 入口
├── worker.js                  # 构建产物：Workers 入口
└── package.json
```

`bundle.mjs` 和 `worker.js` 是生成文件，已提交到仓库；修改 `src/` 后需要重新构建，不要手工编辑它们。

## 快速开始

### 环境要求

- Node.js **22 或更高版本**
- npm
- 部署到 Cloudflare 时需要可用的 Cloudflare 账号

### 安装、构建与运行

```bash
npm install
npm run build   # 生成 bundle.mjs 和 worker.js
npm start       # 等价于 node bundle.mjs
```

启动后访问 <http://localhost:5006/user22334455/> 即可看到内置首页。

`npm start` 不会自动构建；修改源码后请先执行 `npm run build`。Node 进程需要在项目根目录运行，因为它会从当前工作目录读取 `config.json`。

### 配置 config.json

```json
{
    "proxy_url": "https://proxy.example.com",
    "token_prefix": "/your-password/",
    "local_listen_port": 5006,
    "description": "token_prefix 相当于网站密码，请谨慎设置。"
}
```

| 字段 | 适用环境 | 说明 |
| --- | --- | --- |
| `proxy_url` | Node / Worker | 对外访问地址，必须与浏览器实际使用的协议、域名和端口完全一致，结尾不要带斜杠。生成的重写链接、Cookie 和 Service Worker 都依赖它。 |
| `token_prefix` | Node / Worker | 访问前缀，兼作密码。必须以 `/` 开头和结尾。 |
| `local_listen_port` | Node | HTTP 监听端口，通常设为 `5006`，需要与反向代理配置一致。 |
| `description` | Node | 仅作备注，程序不读取。 |

Node 模式下 `proxy_url`、`token_prefix`、`local_listen_port` 都应显式配置。

Node 模式在启动时读取 `config.json`，修改后重启进程即可，不需要重新构建。Worker 模式从 Worker 的 Variables and Secrets 读取 `proxy_url` 和 `token_prefix`，通过 `fetch(request, env, ctx)` 的 `env` 参数传入；修改变量后重新部署即可，不需要重新构建。

安全提示：

- `token_prefix` 为空、`/` 或 `//` 时会被自动改成 `/default/`，相当于没有密码；请务必设置足够复杂的前缀。
- 知道完整代理 URL 的人都能使用你的代理，不要把带 token 的链接公开发布。
- 对外部署请使用 HTTPS。Service Worker 只在安全上下文（HTTPS 或 localhost）中可用，HTTP 部署会导致动态请求接管和大响应头还原失效。
- `proxy_url` 与实际访问地址不一致时，重定向、Cookie 和脚本注入都会指向错误的位置。

## 部署

### Node.js / VPS

1. 安装 Node.js 22+，克隆仓库并安装依赖。
2. 修改 `config.json`，把 `proxy_url` 设为最终的 `https://` 地址。
3. 执行 `npm run build`。
4. 启动服务：

```bash
node bundle.mjs
# 或使用进程管理器
npm install -g pm2
pm2 start bundle.mjs --name siteproxy
pm2 save
```

5. 使用 Nginx 终止 TLS 并反向代理到本地端口：

```nginx
server {
    listen 443 ssl;
    server_name proxy.example.com;

    # ssl_certificate / ssl_certificate_key ...

    location / {
        proxy_pass http://127.0.0.1:5006;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
    }
}
```

6. 访问 `https://proxy.example.com/your-password/`。

Node 进程本身只提供 HTTP，TLS 由 Nginx、Caddy 等反向代理负责。

### Cloudflare Workers

有两种部署方式。

#### 方式一：Dashboard 直接粘贴

1. 在 Cloudflare Dashboard 打开 **Workers & Pages**，新建一个 Worker。
2. 进入编辑器的代码页，把仓库根目录 [worker.js](worker.js) 的内容完整粘贴进去并部署。
3. 在 Worker 的 **Settings → Variables and Secrets** 添加：
   - `proxy_url`：Worker 的访问地址，例如 `https://siteproxy.your-subdomain.workers.dev`，结尾不要带 `/`
   - `token_prefix`：例如 `/your-password/`，首尾都要有 `/`
4. 在 **Settings → Runtime** 的 Compatibility flags 中加上 `nodejs_compat`。`worker.js` 依赖 Node 兼容层，不加会启动失败。
5. 保存并重新部署，然后访问 `{proxy_url}{token_prefix}`。

如果不想让 `token_prefix` 以明文显示，可以在 Variables and Secrets 中把它添加为 Secret，不会影响代码读取。

#### 方式二：连接 GitHub

1. Fork 本仓库。
   （可选）并将其设为私有。
2. 在 Dashboard 打开 **Workers & Pages**，新建 Worker，选择 **Connect to Git**，授权并选择 fork 后的仓库和分支。
3. 构建命令填 `npm run build`；如果 Dashboard 不要求构建，则直接使用仓库里已提交的 [worker.js](worker.js)。
4. 在 Worker 的 **Settings → Variables and Secrets** 添加 `proxy_url` 和 `token_prefix`，并在 **Settings → Runtime** 开启 `nodejs_compat`。
5. 保存并部署。

之后修改 `src/` 后，重新执行 `npm run build`，提交最新的 `bundle.mjs` 和 `worker.js`，再让 Cloudflare 重新部署即可。

Cloudflare 的出口 IP 可能被部分站点限制，遇到访问异常时可改用 VPS 部署；免费套餐对请求和响应体大小也有限制。

## 开发

### 常用命令

| 命令 | 说明 |
| --- | --- |
| `npm run build` | 用 esbuild 生成 Node 产物 `bundle.mjs` 与 Workers 产物 `worker.js` |
| `npm start` | 运行 Node 产物 |
| `npm run format` | 用 Prettier 格式化 `src/`、`scripts/` 与两个浏览器端脚本 |
| `npm run format:check` | 检查格式而不写入 |

### 构建说明

`scripts/build.mjs` 使用一个 esbuild 文本资产插件，把 `src/assets` 下的 `.js` 和 `.html` 作为字符串嵌入 bundle，因此这些文件在源码树中仍然是可读、可审查的普通文件。两个产物都是 ESM：

- Node 产物平台为 `node`；
- Worker 产物平台为 `neutral`，并把 `@hono/node-server`、`fs`、`http`、`zlib` 等 Node 内置模块标记为 external。

### 代码风格

Prettier 配置为 4 空格缩进、120 列宽、无尾逗号、双引号、LF 换行。

## 已知限制与注意事项

- **只有 token 保护**：没有账号体系，token 泄露等于代理被公开使用。
- **CSP 被移除**：为了注入客户端脚本，上游的 CSP 和报告类响应头不会保留，目标页面的内容安全策略不再生效。
- **只改写可识别的响应**：仅对状态码小于 500 的 HTML/JavaScript/CSS 做内容改写，其他类型原样转发。
- **内存占用**：需要改写的响应会整体读入内存，超大页面或大文件可能带来内存压力，也可能触及 Cloudflare 的响应体限制。
- **Cookie 有效期**：被改写的非删除类 Cookie 会统一追加 `Max-Age=1800`（约 30 分钟）。
- **站点兼容性**：依赖严格 CSP、复杂登录流程或特殊协议的网站可能无法正常使用；YouTube 等站点可能受反爬策略影响。
- **登录页风险**：代理页面可能被用于钓鱼，客户端会插入顶部警告条；请不要在通过代理打开的页面中输入敏感信息。
- **没有自动化测试**：当前仓库未包含测试套件，修改后请自行做基本的手工验证。
- **Service Worker 依赖 HTTPS**：非 localhost 的纯 HTTP 部署无法注册 Service Worker，动态 URL 处理和大响应头还原会失效。

## 上游与许可

- 上游项目：<https://github.com/netptop/siteproxy>
- `src/assets/client.js` 与 `src/assets/service-worker.js` 的文件头注明：它们由 siteproxy 2.7.11 的混淆包还原而来，是等价的逆向实现，并非原始源码。
- 本项目以 MIT License 发布，详见 [LICENSE](LICENSE)。

## 致谢

- 上游作者 netptop 及社区贡献者。
- 默认主页设计：Telegram 网友 SenZyo（来自上游 README）。

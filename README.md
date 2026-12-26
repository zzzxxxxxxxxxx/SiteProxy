# SiteProxy

SiteProxy 是一个运行在 **Cloudflare Workers** 和 **workerd** 上的在线网页代理。它从 [netptop/siteproxy](https://github.com/netptop/siteproxy) 2.7.11 派生，现在的代理核心改为 [Scramjet](https://github.com/MercuryWorkshop/scramjet)：Worker 负责访问控制、目标校验、静态运行时和网络传输，页面重写与请求拦截放在浏览器端的 Service Worker 中完成。

访问形如：

```text
{proxy_url}{token_prefix}{protocol}/{host}/{path}
```

的地址时，浏览器打开一个代理外壳页面，Scramjet 在外壳的 iframe 中运行目标网站。HTML、CSS、JavaScript、Cookie 和页面存储等代理行为由 Scramjet 的浏览器端运行时处理；Worker 不保存、也不改写目标页面内容，只提供 HTTP 传输和 WebSocket 桥接。

> [!IMPORTANT]
 > 本迁移不再使用旧版的 `siteproxy_service_worker.js`、`siteproxy-response-injected.js` 和服务端 HTML/JS/CSS 改写管线。升级到新版本后，请关闭旧标签页并刷新页面，让浏览器注册新的 `{token_prefix}sw.js`；如果旧 Service Worker 仍然接管页面，请在浏览器站点设置中清除该站点的 Service Worker 存储。

> [!CAUTION]
> 请勿将本项目用于任何违法用途。通过本项目访问第三方网站时，请遵守目标网站的服务条款和当地法律法规。

## 架构

```text
浏览器
  │  1. Worker 返回外壳页面（COOP/COEP 隔离）
  │  2. 外壳注册 token 作用域的 Service Worker，加载 Scramjet 运行时
  ▼
Service Worker（Scramjet 控制器）
  │  3. 在浏览器内解析并改写 HTML/CSS/JS，管理 Cookie 和页面存储
  │  4. 把上游请求打包发送到 `{token_prefix}__siteproxy/transport`
  ▼
Hono Worker（Cloudflare Workers / workerd）
  │  5. 校验 token 和目标地址，过滤头部后请求上游
  │  6. 通过 HTTP 传输信封、WebSocket 桥接和静态运行时与页面通信
  ▼
目标网站
```

不使用 Wisp、TCP 隧道或额外的 bare server。HTTP 请求使用 Worker 自带的传输端点，WebSocket 通过 Worker 的 WebSocketPair 桥接；因此只需要部署一个 Worker。

## 功能概览

- **密码式访问控制**：`token_prefix` 同时是访问路径和密码；所有新路由都在 token 作用域内，缺少 `token_prefix` 时所有请求返回 `503`。
- **公网路径伪装**：使用非 `/default/` 的 token 时，token 范围之外的根路径显示通用 nginx 欢迎页，其余路径（包括不存在或非 GET 的请求）显示 nginx 404。
- **Scramjet 浏览器端改写**：外壳加载固定版本的 Scramjet 运行时，Service Worker 在浏览器内完成页面和动态请求的代理，不依赖 Worker 修改目标页面内容。
- **无 Wisp 的 HTTP 传输**：页面把请求元数据和请求体封装成信封发送给 Worker；Service Worker 收不到浏览器自动生成的 `Accept-Language`，传输层会在缺少时用 `navigator.languages` 补齐，让目标网站按浏览器语言而不是出口 IP 选择语言。Worker 校验目标、清理逐跳请求头并把 `Accept-Encoding` 固定为 `identity` 后请求上游，返回前移除目标站点的策略/认证响应头，再把状态、响应头和响应体以流式信封返回。
- **WebSocket 桥接**：WebSocket 连接通过 `{token_prefix}__siteproxy/ws` 建立，Worker 校验目标后用上游 WebSocket 连接双向转发帧，不引入 Wisp 或额外后端。
- **安全目标校验**：应用层拒绝 loopback、私网、链路本地和云元数据地址；`workerd.capnp` 将出站网络限制为仅公网，DNS 和连接阶段再次阻止私网访问。
- **响应头与隔离**：外壳页面保持 `Cross-Origin-Opener-Policy: same-origin` 和 `Cross-Origin-Embedder-Policy: require-corp`，让依赖 SharedArrayBuffer/WASM 线程的目标页面继续工作；Worker 在目标响应离开传输端点前移除 CSP、X-Frame-Options、HSTS、权限策略、`WWW-Authenticate`、`Report-To`、`Alt-Svc` 等会作用在代理源上的头部。SiteProxy 自有页面添加 `frame-ancestors 'self'`、`nosniff`、`Referrer-Policy: same-origin` 等保护头。
- **内置首页**：token 根路径提供自动跟随明暗主题的导航页，可在浏览器中按 token 路径添加、删除和排序网站与分类，配置保存在本地 `localStorage`。
- **浏览器地址栏导航**：外壳只显示目标页面的 iframe，不再提供重复的站内地址输入栏；页面内跳转仍会把当前目标地址同步到浏览器地址栏，导航和刷新直接使用浏览器自身控件。
- **标签页标题与图标**：外壳会监听目标 iframe 的标题和 favicon 变化，把目标页面标题与改写后的图标地址同步到浏览器标签页；目标页切换或更新标题时标签页随动，目标没有图标时移除顶部图标。
- **请求诊断**：Hono 处理并正常返回的响应（包括 token 校验和传输端点）带有 `X-SiteProxy-Request-Id`；nginx 伪装页和直接升级的 WebSocket 请求不带此头。
- **单文件构建**：Scramjet 的 JavaScript、WASM、控制器和页面脚本在构建时嵌入 `worker.js`，部署时只需要一个 Worker 文件和可选的 `workerd.capnp`。

## 部署

预构建产物发布在 [GitHub Releases](https://github.com/zzzxxxxxxxxxx/siteproxy/releases)：

- [worker.js](https://github.com/zzzxxxxxxxxxx/siteproxy/releases/latest/download/worker.js)：Cloudflare Workers 入口
- [workerd.capnp](https://github.com/zzzxxxxxxxxxx/siteproxy/releases/latest/download/workerd.capnp)：workerd 配置

`worker.js` 不纳入 Git 仓库。构建需要 Node.js 22+，线上运行不需要 Node HTTP 服务。

<details>
<summary><code><strong>「 Cloudflare Workers 部署 」</strong></code></summary>

1. 获取 `worker.js`：
   - 从 Release 下载：`worker.js`；
   - 或本地构建：

```bash
npm ci
npm run build
```

2. 在 Cloudflare Dashboard 打开 **Workers & Pages**，新建一个 Worker。
3. 把 `worker.js` 内容粘贴到编辑器并部署。
4. 在 **Settings → Variables and Secrets** 添加 `token_prefix`，例如 `/your-password/`，首尾都要有 `/`。`proxy_url` 由当前请求域名自动推导。
5. 保存并重新部署，然后访问 `{proxy_url}{token_prefix}`。

 也可以连接 GitHub 部署：Fork 本仓库，新建 Worker 时选择 **Connect to Git**，构建命令使用仓库默认的 `npm run build`（`wrangler.jsonc` 已指向 `worker.js`），再配置 `token_prefix`。`wrangler.jsonc` 默认 `workers_dev: false`，需要在 Cloudflare 为 Worker 配置自定义域名或 routes，或自行调整该配置后，才能通过公网地址访问。

> [!NOTE]
> 目标站点必须通过 HTTPS 访问代理页面（`localhost` 除外），否则浏览器无法注册 Service Worker。通过 Workers Builds 部署时，构建过程需要下载 `package.json` 中固定版本的 Scramjet 包。

Cloudflare 的出口 IP 可能被部分站点限制；免费套餐对请求/响应体大小、CPU 时间和 WebSocket 空闲时间也有限制。

</details>

<details>
<summary><code><strong>「 workerd / VPS 部署 」</strong></code></summary>

1. 安装 Node.js 22+ 并构建：

```bash
npm ci
npm run build
```

2. 启动 workerd：

```bash
SITEPROXY_TOKEN_PREFIX='/your-password/' npm run start:workerd
```

或直接运行已安装的 workerd：

```bash
SITEPROXY_TOKEN_PREFIX='/your-password/' workerd serve workerd.capnp
```

默认监听 `127.0.0.1:5006`。`workerd.capnp` 将网络限制为仅公网，并把 `token_prefix` 作为环境变量传入。Release 的 `worker.js` 与 `workerd.capnp` 放在同一目录即可，不需要把 `node_modules` 带到线上。

**使用 Nginx 终止 TLS**

Service Worker 要求页面处于安全上下文，公网部署建议由 Nginx 或 Caddy 终止 TLS：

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
        proxy_buffering off;
    }
}
```

访问 `https://proxy.example.com/your-password/`。WebSocket 使用同一监听端口和 token 路径，反向代理需要转发 `Upgrade` 和 `Connection` 头。不要为了访问内网而把 workerd 的 `internet` 服务改为允许 `private`。

本地开发可直接使用 `npx wrangler dev`，在仓库根目录创建 `.dev.vars`：

```text
token_prefix="/your-password/"
```

</details>

## 运行流程

1. **token 校验**：所有请求先检查 `token_prefix`；未配置时返回 `503`。
2. **路径伪装**：非默认 token 部署中，token 范围之外的路径返回 nginx 页面。
3. **外壳页面**：`{token_prefix}http(s)/{host}/{path}` 返回固定外壳页，并校验目标地址。页面注册 `{token_prefix}sw.js`，加载 `{token_prefix}scramjet/` 下的运行时；Scramjet 使用 `{token_prefix}sj/` 作为内部 base/tab 路由前缀，由 Service Worker 拦截。
4. **浏览器端改写**：Scramjet 的 Service Worker 接管外壳 iframe 的请求，在浏览器内改写目标页面并维护 Cookie/存储状态。
5. **HTTP 传输**：Service Worker 把请求封装为二进制信封 `[4 字节 JSON 长度][JSON 元数据][请求体]` 发送到 `{token_prefix}__siteproxy/transport`。Worker 解析信封、校验目标、清理逐跳请求头并把 `Accept-Encoding` 固定为 `identity` 后请求上游；响应返回前移除目标站点的策略/认证响应头，再以同样格式的流式信封返回。
6. **WebSocket**：浏览器连接 `{token_prefix}__siteproxy/ws`，先发送一次性 JSON 握手命名目标 URL、子协议和请求头；Worker 建立上游连接后转发 `open` 事件和双向帧。
7. **自有页面安全头**：外壳、首页和运行时资源应用 SiteProxy 自有页面的 CSP、`nosniff`、`Referrer-Policy: same-origin` 和缓存策略；外壳与首页使用 `no-store`，静态资源使用路由设置的 300 秒缓存头。

## 路由

| 路径 | 作用 |
| --- | --- |
| `{token_prefix}/` 或 `{token_prefix}`（无尾斜杠） | 内置首页 |
| `{token_prefix}http(s)/{host}/{path}` | 代理外壳页面，校验目标后返回 HTML |
| `{token_prefix}sw.js` | token 作用域的 Scramjet Service Worker |
| `{token_prefix}scramjet/*` | 嵌入的 Scramjet、控制器、工具和 transport 脚本、WASM |
| `{token_prefix}sj/{id}/` | Scramjet 内部标签页前缀，由 Service Worker 拦截，不落到 Worker |
| `{token_prefix}__siteproxy/transport` | HTTP 传输端点（仅 POST，要求 `x-siteproxy-transport: 1`） |
| `{token_prefix}__siteproxy/ws` | WebSocket 桥接端点（需要 Upgrade） |

旧的 `{token_prefix}siteproxy_service_worker.js`、`{token_prefix}siteproxy-response-injected.js` 以及直接访问目标路径的旧服务端代理路径均已移除。

## 目录结构

```text
.
├── src/
│   ├── index.mjs                       # Hono 应用装配、token/伪装中间件、Worker 导出
│   ├── config.mjs                      # token 配置与公开 origin 推导
│   ├── routes/
│   │   ├── home.mjs                    # token 根路径首页
│   │   ├── disguise.mjs                # 非默认 token 的 nginx 伪装页
│   │   └── scramjet.mjs                # 外壳、Service Worker、运行时资源和路由
│   ├── proxy/
│   │   ├── scramjet-transport.mjs      # HTTP 传输信封、目标校验、上游请求
│   │   ├── scramjet-websocket.mjs      # Worker WebSocket 桥接
│   │   └── headers.mjs                 # 自有页面安全头与响应头策略
│   ├── security/target.mjs             # 私网/本地目标拦截
│   ├── embedded/
│   │   ├── index.mjs                   # 构建期首页嵌入入口
│   │   └── scramjet.mjs                # 构建期 Scramjet 运行时嵌入入口
│   └── assets/
│       ├── homepage.html               # 内置首页
│       └── scramjet/
│           ├── shell.html              # 外壳页面
│           ├── bootstrap.js            # 加载外壳与 Scramjet 控制器
│           └── transport.js            # 浏览器端 HTTP/WebSocket 传输
├── scripts/
│   ├── build.mjs                       # esbuild 打包脚本，嵌入 Scramjet 资源
│   ├── scramjet-patch.mjs              # 对 Scramjet 的构建期兼容补丁
│   └── workerd-smoke.mjs               # workerd 冒烟测试
├── test/                               # Node.js 单元/集成测试
├── workerd.capnp                       # workerd/VPS 配置
├── wrangler.jsonc                      # Cloudflare Workers 配置
├── LICENSE                             # AGPL-3.0-only
├── NOTICE                              # 第三方归属与许可证声明
└── package.json
```

`worker.js` 由 `npm run build` 生成并写入 `.gitignore`，不纳入版本控制。不要手工编辑生成产物。

## 开发

| 命令 | 说明 |
| --- | --- |
| `npm run build` | 生成单一 `worker.js`，嵌入 Scramjet JS/WASM 和页面资源 |
| `npm test` | 构建并运行 Node.js 测试 |
| `npm run check` | 运行测试、`node --check worker.js` 和 workerd smoke test |
| `npm run test:workerd` | 启动 `workerd.capnp` 并验证首页、外壳、运行时、Service Worker 和私网拦截 |
| `npm run start:workerd` | 使用 `workerd.capnp` 启动本地服务 |
| `npm run wrangler-login` | 引导 Wrangler 登录 Cloudflare |
| `npm run deploy-cf-worker` | 使用 `wrangler.jsonc` 部署 Worker |

`scripts/build.mjs` 通过 esbuild 的文本/资源插件把首页、Scramjet 运行时、控制器、工具、WASM 和传输脚本嵌入 Worker。Scramjet 相关依赖在 `package.json` 中固定为精确版本，避免 alpha 升级意外改变运行时；`scripts/scramjet-patch.mjs` 在构建时对 `scramjet.js` 应用十处兼容补丁：动态 import 的 TrustedScriptURL 取值、让 `import.meta.resolve` 查询页面 import map（GitHub 等站点依赖它把旧 hash 资源映射到新文件）、处理 `about:srcdoc` 的嵌套 iframe 时用文档基础 URL 代替不可用的 `null` origin（Duck.ai 的验证码 iframe 依赖这项修复）、只把 301/302/303/307/308 当作重定向，避免 304 Not Modified 因缺少 Location 而构造 URL 失败、让传统 `<frame>` 目标也带上 COEP/COOP、按文档改写其 HTML 并以 UTF-8 输出（Shift_JIS frameset 等旧页面依赖这项修复），以及让 Blob URL 的模块 Worker 保留 `$module=module` 标记，避免被当成经典 Worker 而报 `importScripts` 错误（vscode.dev 的扩展宿主依赖这项修复），改写旧式 `background` 属性，避免 `<body background=...>` 等背景图请求落到代理路径；以及保留空的脚本 `src` 属性，避免把 HTML 文档自身当作脚本请求。构建还会对 `controller.api.js` 打补丁，让 Worker 在 Scramjet 接管 fetch/WebSocket 之前加载 SiteProxy 传输并带上当前 Cookie 快照，使 Telegram Web 等站点在专用 Worker 中发起的 WebSocket 能正常连接。任一锚点缺失都会直接让构建失败。

## 已知限制与注意事项

- **只有 token 保护**：没有账号体系，token 泄露等于代理被公开使用。
- **Service Worker 是必需的**：浏览器必须支持 Service Worker，且页面必须运行在 HTTPS 或 localhost 安全上下文。升级后请关闭旧标签页并刷新；如果旧的 `siteproxy_service_worker.js` 或其他作用域的 Service Worker 仍留在浏览器里，请在站点设置中清除该站点的 Service Worker 存储，让新的 `{token_prefix}sw.js` 接管。
- **Scramjet 仍是 alpha**：仓库固定使用 `3.0.0-alpha.1` 及其配套控制器/工具；上游行为变化可能需要在升级时重新验证。
- **不使用 Wisp 的取舍**：HTTP 和 WebSocket 都经由 Worker，跨区延迟、Worker 请求体限制、免费套餐 CPU/WebSocket 空闲限制仍然存在。WebSocket 帧由 Worker 双向桥接，不提供 TCP 隧道。
- **范围限制**：只允许 HTTP(S) 目标；地址中的用户名/密码会被拒绝。应用层拒绝本地/私网字面量，`workerd.capnp` 的出站网络只允许公网；Cloudflare 部署依赖平台出站网络策略。
- **浏览器端内容**：目标页面在浏览器 iframe 中由 Scramjet 改写，Worker 不再注入或修改 HTML/JS/CSS。遇到 Service Worker 无法接管、浏览器禁用存储或目标站点使用特殊浏览器特性时，兼容性取决于 Scramjet 和浏览器。
- **WebSocket 握手限制**：上游连接使用 Worker 的 fetch WebSocket 能力；目标服务器拒绝握手、私有网络目标或超出平台的连接会被拒绝。客户端自定义握手头按 Scramjet 提供的内容转发。
- **Worker 内的 Cookie**：专用 Worker 获得创建时的 Cookie 快照，Worker 内 Set-Cookie 不会回写页面；普通页面请求仍由 Scramjet CookieJar 管理。
- **传输端点**：`__siteproxy/transport` 与 `__siteproxy/ws` 位于 token 作用域内，token 泄露时与代理页面具有相同的使用权限；不要绕过页面直接暴露这两个端点。
- **响应编码**：gzip/br 响应由运行时解码；deflate 在 Worker 中解码（兼容未加 zlib 头的原始 deflate），zstd 等运行时无法解码的编码返回 502。WebSocket 上游握手超时 30 秒。
- **首页与日志**：首页导航配置保存在浏览器 `localStorage`，不会同步到服务器；Worker 只记录请求级诊断错误。
- **Cloudflare 出口**：Cloudflare 出口 IP 可能被部分站点限制；遇到 403/429 或验证时，可改用 workerd/VPS 部署。

## 上游与许可

- 原始上游项目：<https://github.com/netptop/siteproxy>（MIT，派生关系与版权声明见 [NOTICE](NOTICE)）。
- 浏览器端代理与改写引擎：[Scramjet](https://github.com/MercuryWorkshop/scramjet)，版本固定为 `@mercuryworkshop/scramjet@3.0.0-alpha.1`、`@mercuryworkshop/scramjet-controller@0.2.0-alpha.1`、`@mercuryworkshop/scramjet-utils@0.2.0-alpha.1`，以 AGPL-3.0-only 发布。
- 本仓库整体以 **GNU Affero General Public License v3.0 only** 发布，详见 [LICENSE](LICENSE)。构建产物 `worker.js` 嵌入了上述 Scramjet 资源；分发或对外提供修改后的版本时，请同时提供对应的完整源代码。

## 致谢

- 上游作者 netptop 及社区贡献者。
- Scramjet 作者 Mercury Workshop 及贡献者。
- 默认主页设计：Telegram 网友 SenZyo（来自上游 README）。

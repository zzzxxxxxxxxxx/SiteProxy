# SiteProxy 2.7.11 反混淆副本

这个目录不是官方源码，也不存在对应的官方明文工程。它是对仓库里分发的混淆产物做逆向和反混淆后得到的等价代码，用于阅读、审计和小范围修改。

## 来源与结论

- 上游：`netptop/siteproxy`，版本 `v2.7.11`，MIT。
- 官方从 2.x 起只分发混淆后的 `bundle.mjs` 和 `build/worker.js`，仓库中没有 `src/`、构建脚本或 source map。
- 仓库历史从 `v2.3.0` 开始，历史里只有各个版本的混淆 bundle；npm 上没有 `siteproxy` 包。
- 因此无法恢复原始变量名、注释、TypeScript 类型、模块边界和原始文件结构。

## 代码结构

| 文件 | 行数 | 说明 |
| --- | ---: | --- |
| `bundle.mjs` | 生成 | esbuild 生成的 Node/Worker 入口，不要手改 |
| `build/worker.js` | 生成 | Cloudflare Worker 构建 |
| `build/cf_page/_worker.js` | 生成 | Cloudflare Pages 构建 |
| `src/index.mjs` | 91 | 创建 Hono、注册路由、Node 启动 |
| `src/config.mjs` | 133 | 环境判断、配置加载、登录/特殊站点 |
| `src/routes/home.mjs` | 30 | token 根路径的内置主页 |
| `src/routes/service-worker.mjs` | 46 | token 作用域下的 Service Worker |
| `src/proxy/request.mjs` | 320 | 目标解析、请求头、上游 fetch、响应头 |
| `src/proxy/normalize.mjs` | 99 | token/Referer/cookie 路径规范化 |
| `src/proxy/response.mjs` | 512 | 响应体、压缩、重定向、超大头 |
| `src/proxy/cookies.mjs` | 199 | Cookie/Header 工具 |
| `src/rewrite/index.mjs` | 503 | HTML/JS/CSS URL 重写 |
| `src/embedded/index.mjs` | 12 | 以文本方式导入主页/client/SW |
| `src/assets/*.txt` | 生成 | 构建时从源文件复制的文本资源 |
| `deobfuscated/client.js` | 1530 | 客户端源码 |
| `deobfuscated/service-worker.js` | 227 | Service Worker 源码 |
| `deobfuscated/server.mjs` | 1 | 兼容入口，re-export `../bundle.mjs` |

Hono 和 `@hono/node-server` 已改为 npm 依赖，不再内联框架代码。`npm run build` 使用 esbuild 把 `src/` 和文本资源打包成 `bundle.mjs`、`build/worker.js`、`build/cf_page/_worker.js`；这些输出是生成物，不要手改。

`src/assets/*.txt` 是构建时从 `deobfuscated/client.js`、`deobfuscated/service-worker.js` 和 `index_www.netptop.com.html` 复制的文本资源，不要直接编辑副本。

第 31 轮把原来的单文件拆成 `routes/`、`proxy/`、`rewrite/`，并移除了内联 Hono；早期轮次里提到的 Hono 内核命名现在是历史记录。

`server.mjs` 对 16 个能确定语义的顶层名字做了重命名，例如 `_0x374304` -> `defineProperty`、`_0x288f34` -> `exportGetters`、`_0x487c60` -> `nodeServerExports`、`_0x1ad5bf` -> `RequestError`、`_0x1ed26a` -> `createAdaptorServer`、`_0x513ccf` -> `getRequestListener`、`_0xe1319b` -> `serveNodeServer`、`_0x4b8fc1` -> `honoApp`、`_0x4ae65a` -> `workerEntry`。

另外按上游 `@hono/node-server` 源码把适配器的 9 个名字还原了：`_0x18d443` -> `readWithoutBlocking`、`_0x503920` -> `writeFromReadableStreamDefaultReader`、`_0x549fa6` -> `writeFromReadableStream`、`_0x784bf0` -> `GlobalRequest`、`_0x543e9c` -> `NodeRequest`、`_0x364560` -> `buildHeaders`、`_0x43eef9` -> `wrapBodyStream`、`_0x1a21d6` -> `buildRequest`、`_0x155afa` -> `getRequestCache`。上游类名是 `Request`，这里改成 `NodeRequest`，避免遮蔽全局 `Request`。其余局部变量仍然是 `_0x...`，没有逐个猜名字。

后续又按上游 Hono 和 `@hono/node-server` 的结构命名了约 53 个顶层名字，包括 `Hono`、`HonoBase`、`SmartRouter`、`RegExpRouter`、`TrieRouter`、`TrieNode`、`METHOD_NAME_ALL`、`METHODS`、`notFoundHandler`、`errorHandler`，以及 `requestCache`、`incomingKey`、`urlKey`、`headersKey`、`abortControllerKey`、`responseCache`、`writeResponse`、`writeCachedResponse`、`buildOutgoingHttpHeaders` 等。

第 2 轮又把业务层 41 个顶层名字命名了，包括 `buildProxyResponse`、`rewriteResponseBody`、`rewriteLocation`、`proxyRewriteUrl`、`proxyRequestMiddleware`、`serveServiceWorker`、`normalizeProxyRequest`、`decompressBody`、`compressBody`、`stripProxyCookies`、`rewriteSetCookie`、`decryptRsaOaep`、`decryptAesCbc`、`rsaPrivateKey`、`SITEPROXY_HEADER`、`unproxyUrlString`、`stripProxyHeaders`、`parseCookieStringSimple`、`getDefaultHomeUrl` 等。

第 3 轮把剩余的 53 个顶层名字也命名完了，包括 Hono 工具函数 `compose`、`parseBody`、`HonoRequest`、`Context`、`splitPath`、`getPattern`、`mergePath`、`getQueryParam`，RegExpRouter 内部的 `RegExpNode`、`RegExpTrie`、`matchRoute`、`buildAllMatchers`，以及 JS 重写相关的 `rewriteJavaScript`、`rewriteInlineScript`、`rewriteSrcset`、`siteSpecificReplacements`、`identifierReplacements`。现在 `server.mjs` 的顶层 `_0x` 声明为 0，剩余约 2427 个不同的 `_0x` 标识符全部是函数内部局部变量/参数和嵌入的 client/SW 字符串，后续逐函数处理局部变量。

第 4 轮开始处理局部变量，按绑定位置用 Babel 作用域重命名，命名了 15 个函数里的 153 个局部绑定：`loadConfig`、`rewriteLocation`、`parseProtocolHost`、`stripProxyHeaders`、`parseCookieStringSimple`、`encodeOversizedHeadersBody`、`rewriteRedirectLocation`、`buildProxyResponse`、`buildCookieVariants`、`rewriteSetCookie`、`decryptRsaOaep`、`decryptAesCbc`、`compose`、`getQueryParamInternal`、`resolveHtmlCallbacks`。

第 5 轮命名了 `rewriteResponseBody` 的 35 个局部绑定，以及 `matchRoute`、`checkOptionalParameter`、`findMatcher`、`splitRoutingPath`、`replaceGroupMarks`、`extractGroupsFromPath`、`parseBody`、`setNestedValue`、`formDataToObject`、`getPath`、`parseCookieHeader` 共 69 个局部绑定。

第 6 轮命名了 `buildAllMatchers` 的 37 个局部绑定，以及 `rewriteSrcset`、`getQueryParams`、`tryDecode`、`tryDecodeURI`、`tryDecodeURIComponent` 共 19 个局部绑定。

第 7 轮命名了 `rewriteJavaScript` 的 41 个局部绑定，包括 `source`、`pattern`、`replacement`、`copyIndex`、`previousToken`、`keywordSet`、`emitReplaced`、`emitRaw`、`isAfterKeyword`、`blockCommentEnd`、`regexEnd`、`lineCommentEnd`、`quote`、`stringEnd`、`templateEnd`、`exprStart`、`exprEnd` 等。

第 8 轮命名了 170 个局部绑定：7 个中等函数（`writeFromReadableStreamDefaultReader`、`normalizeProxyRequest`、`unproxyUrlString`、`serveServiceWorker`、`proxyRewriteUrl`、`compressBodyWeb`、`decompressBodyWeb`）共 93 个，30 个小函数（`stripProxyCookies`、`replaceHtmlCharset`、`getPattern`、`isLoginHost`、`compressBodyNode` 等）共 77 个。

第 9 轮命名了 `proxyRequestMiddleware` 的全部 117 个局部绑定，包括 `context`、`next`、`options`、`config`、`req`、`targetProtocol`、`targetHost`、`buildForwardHeaders`、`headerObject`、`cookieHeader`、`processResponseHeaders`、`responseHeaders`、`oversizedHeaders`、`resultHeaders`、`aesKey`、`proxyResponse`、`newResHeaders` 等。

第 10 轮开始处理类方法和嵌套回调，命名了 40 个局部绑定：`RegExpNode.insert` 13 个、`buildRequest` 17 个、`newRequestFromIncoming` 10 个，包括 `pathSegments`、`segment`、`childNode`、`paramName`、`controller`、`reader`、`incomingUrl`、`parsedUrl`、`host`、`scheme` 等。

第 11 轮命名了 6 个类方法里的 62 个局部绑定：`HonoBase.mount`（7）、`HonoBase.#r`（10）、`RegExpTrie.insert`（11）、`RegExpRouter.add`（11）、`RegExpRouter.match`（11）、`TrieNode.insert`（12）。

第 12 轮命名了 `TrieRouter.search`（27）、`TrieRouter.add`（6）、`TrieRouter.match`（2）共 35 个局部绑定，包括 `currentNodes`、`pathSegments`、`wildcardMatches`、`isLastSegment`、`staticChild`、`patternEntry`、`nodeParams`、`remainingPath`、`regexMatch` 等。

第 13 轮命名了 27 个局部绑定：`HonoBase.constructor`（3）、`HonoRequest.header`（5）、`Context.#a`（11）、`buildOutgoingHttpHeaders`（6）、`HonoRequest` 的 body 属性循环（2），包括 `options`、`strict`、`restOptions`、`headersObject`、`argHeaders`、`headerValueItem`、`cookies`、`status` 等。

第 14 轮开始处理 `rewriteInlineScript`，命名了主流程的 26 个局部绑定，包括 `body`、`proxyRealHost`、`proxyRealProtocol`、`proxyUrlPrefix`、`tokenPrefix`、`skipUrlRewrite`、`skipIdentifierRewrite`、`result`、`siteRule`、`replacementRule`、`rewriteUrlValue`、`scriptPattern`、`scriptMatch`、`openTag`、`scriptContent`、`closeTag` 等。

第 15 轮命名了 `rewriteInlineScript` 里 URL 重写流程的 38 个局部绑定，包括 `hasTokenPrefix`、`entityPrefix`、`normalizedUrl`、`findClosingQuote`、`findClosingParen`、`quotedUrlPattern`、`matchedUrl`、`suffix`、`trailing` 等。

第 16 轮命名了 `rewriteInlineScript` 的 srcset/属性重写和密钥解码分支共 65 个局部绑定，包括 `candidateUrl`、`rewrittenUrl`、`toBytes`、`toBase64`、`keyPart1`、`keyPart2`、`rewriteUrl`、`srcsetPattern`、`urlAttrPattern`、`attrName`、`quoteChar`、`urlValue`、`rewrittenAttrUrl` 等。

第 17 轮处理了 63 个名字：`rewriteInlineScript` 里 11 个未绑定全局标识符（`Buffer`、`Uint8Array`、`String`、`btoa`），以及 RSA key IIFE、`writeCachedResponse`、`writeResponse`、`NodeResponse.constructor`、`getRequestListener`、`Context.header`、`Context.html`、`HonoBase.#n`、`RegExpTrie.buildRegExp` 等 52 个局部绑定。

第 18 轮命名了 52 个局部绑定：`getRequestListener` 返回的请求处理函数（8）、`HonoRequest.param`（5）、`HonoRequest.constructor`（3）、`exportGetters`（3）、`buildHeaders`（6）、`handleResponseError`（3）、`createAdaptorServer`（3）、`serve`（3）、`Context.body`（3）、`Context.text`（3），以及几个 helper 参数。

第 19 轮命名了 47 个局部绑定：`Context.json`、`Context.redirect`、`HonoBase.route`、`HonoBase.mount` 的 mountedHandler、`HonoBase.request`、`SmartRouter.match`、`SmartRouter.add`、`RegExpTrie` 的 buildRegExp 回调、`TrieNode.constructor`、`RequestError.constructor`、`NodeRequest.constructor`。

第 20 轮先自动把 172 个纯参数作用域的绑定统一命名为 `argA`/`argB`/`argC`，再命名了 59 个非参数局部变量，并移除 5 处常量条件为假的死分支（里面是未绑定的 `_0x` 标识符）。现在 `server.mjs` 的 **AST 内 `_0x` 标识符为 0**，文件从 4592 行降到 4533 行；剩余约 1058 个 `_0x` 名字只在嵌入的 client/SW 源码字符串里，需要单独处理 `client.js` 和 `service-worker.js`。

第 21 轮处理 `service-worker.js` 和 `client.js`：`service-worker.js` 从 114 个 `_0x` 降到 **0**，并用 Node VM 加载验证注册了 message/install/activate/fetch 四个监听器；`client.js` 先自动把 102 个纯参数作用域命名为 `argA`/`argB`，标识符从 429 降到 327，剩余部分是 URL 重写主流程里的局部变量，下一轮继续。

第 22 轮命名了 `client.js` 的 58 个标识符：`rewriteUrlFallback`、`removeProxyPrefixFallback`、`rewriteUrl`、`getHostFromProxyPrefixedURL`、`getPathnameFromProxyPrefixedURL`、`getProtocolFromProxyPrefixedURL`、`setProtocolFromProxyPrefixedURL`，以及这些函数里的 `url`、`protocol`、`host`、`path`、`parsedUrl`、`rest`、`parts` 等。`client.js` 的 `_0x` 标识符从 327 降到 269，剩余集中在 Location/History 包装和 DOM 改写流程。

第 23 轮命名了 `client.js` 的 39 个标识符：`LocationWrapper`、`locationWrapper`、`originalWindowOpen`、`originalPushState`、`originalReplaceState`、`originalLocation`、`originalFetch`、`originalXhrOpen`、`originalSendBeacon`，cookie hook 的 `proxyTokenPrefix`、`proxyHost`、`proxyCookies`、`cookieDescriptor`、`originalCookieGetter`、`originalCookieSetter`，以及 `rewriteCookie` 和表单提交 hook 的局部变量。`client.js` 的 `_0x` 标识符从 269 降到 230。

第 24 轮命名了 `client.js` 的 42 个标识符：`URLMeta` 类及其 `rewrite` 方法的 `input`、`originalValue`、`value`、`parsedUrl`、`targetProtocol`、`targetHost`、`rewritten` 等；DOM 属性观察器的 `observedAttributes`、`observerOptions`、`rewriteStyleUrl`、`srcsetAttributes`、`rewriteAttributeValue`；以及 `OriginalImage`、`originalCreateElement`、`originalSetAttribute`、`innerHtmlDescriptor`、`outerHtmlDescriptor`、`originalCloneNode`、`originalInsertAdjacentHTML`。`client.js` 的 `_0x` 标识符从 230 降到 188。

第 25 轮命名了 `client.js` 的 26 个标识符：`rewriteAttributeValue`/srcset 重写的 `name`、`value`、`lowerName`、`srcset`、`isBlank`、`candidate`、`trailingCommas`、`commaStart`；`URLMeta.unrewrite` 的 `scheme`、`rest`、`absoluteUrl`、`pathStart`、`host`、`path`、`url`；fetch Proxy 的 `input`、`init`、`referer`、`headers`、`requestInput`。`client.js` 的 `_0x` 标识符从 188 降到 162。

第 26 轮命名了 `client.js` 的 27 个标识符：`URLMeta.unrewrite` 的 `originalValue`、`parsedUrl`、`path`、`absoluteUrl`、`protocolMatch`、`rootPath`；DOM 属性 hook 的 `urlAttributes`、`elementClasses`、`className`、`prototype`、`attribute`、`descriptor`、`value`、`rewritten`；`Image`/`createElement` hook 的 `args`、`image`、`tagName`、`options`、`element`；以及 `debounce` 的 `fn`、`delay`、`timer`。`client.js` 的 `_0x` 标识符从 162 降到 135。

第 27 轮命名了 `client.js` 的 25 个标识符：`cloneNode`/`insertAdjacentHTML` hook 的 `deep`、`clone`、`position`、`html`、`container`、`rewrittenHtml`；`MutationObserver` 的 `createObserver`、`callback`、`helpers`、`mutation`；元素属性点击 hook 的 `element`、`attribute`、`attributeValue`、`rewrittenValue`；表单提交 hook 的 `submitEvent`；顶部提示条的 `lastShown`、`now`、`topBar`、`closeButton`；load 事件里的 `pathname`、`search`、`hash`、`href`。`client.js` 的 `_0x` 标识符从 135 降到 110。

第 28 轮命名了 `client.js` 的 34 个标识符：`window.open` 的 `url`、`target`、`features`；`LocationWrapper` 的 `protocol`/`port` setter 局部变量；window/document `___location` setter 的 `value`、`stringValue`、`rewritten`；Service Worker 注册的 `postHostMap`、`postCurrentLocation`、`serviceWorkerRegistrations`、`hasRegistration`；cookie 过期处理的 `equalsIndex`、`cookieName`、`expiredCookie`；以及 `delay`、`showTopBar`、`restoreBingVisibility`、`checkVisibility`、`observer`。`client.js` 的 `_0x` 标识符从 110 降到 76。

第 29 轮命名了 `client.js` 最后 76 个标识符，并把 `server.mjs` 里两段嵌入的 client/SW 源码字符串替换为本目录的干净版本。现在三个代码文件的 AST 标识符和字符串里都不再包含 `_0x`：`server.mjs`、`client.js`、`service-worker.js` 均为 **0**。

## helper 对象 key 清理

`KsJmn` 这类名字不是变量，而是 `javascript-obfuscator` 生成的对象属性 key，例如 `helpers.KsJmn(a, b)`。它们没有作用域绑定，不能靠普通的 `scope.rename` 处理。后续做了一轮属性 key 清理：

- `server.mjs`：删除 12 个完全没引用的 helper 对象，给 5 个仍在使用的对象按函数体改名 19 个 key。例如 `KsJmn`（`a === b`）改成 `equals`，`VTuCj`（`a !== b`）改成 `notEquals`，加法 helper 改成 `add`。
- `client.js`：两个 helper 对象共 11 个 key 改成 `equals`、`logicalAnd`、`stringConstant` 等语义名。
- `service-worker.js`：没有这类对象。

`server.mjs` 里两个大型分发表已在后续清理中处理：277-key 的 `helpers2` 在死分支删除后失去引用，直接删除；207-key 的 `helpers` 的 197 个字符串引用和 14 个函数调用已内联，表本身删除。

## 死代码与分发表清理

- 删除 `unusedScriptTemplate`、`unusedIsGbk`、`unusedRes`、空 `for...of` 循环、未使用的 `tokenPrefix`/`port`、未引用的 helper 对象；`client.js` 删除 `removeProxyPrefixCompat`、`hookAttributeClick`、`hookFormSubmit`、`postHostMap` 和 `unusedVar`；`service-worker.js` 删除 `bytesToHex`。
- `getDefaultHomeUrl()` 的字符码数组替换为字面量 `"https/www.netptop.com"`。
- `service-worker.js` 的 `decodeProxiedUrl` 把 `while (true) { switch (...) }` 展开为按顺序执行的 8 个 `replace`，VM 测试返回 `https://example.com/a`。
- 删除 `helpers.sHtIE("fgtiA", helpers.CmGZR)` 为真时永远不会进入的 else 分支，`keyPart1`、`keyPart2` 两段大数组随之移除。
- 207-key 的 `helpers` 表完成字符串/函数内联后删除，`helpers2` 因无引用直接删除；剩余的小型 helper 对象只保留 `equals`、`notEquals`、`stringConstant` 这类 key。

## 安全修复：Service Worker token 泄露

原实现中 `/siteproxy_service_worker.js` 在鉴权之前返回脚本，脚本文本里包含 `proxy_url_prefix` 和 `config_token_prefix`，未授权请求可以直接读出 token。修复后：

- 服务端只接受 `/{token}/siteproxy_service_worker.js`，根路径 `/siteproxy_service_worker.js` 返回 404，不再返回包含 token 的脚本。
- `client.js` 把 Service Worker 注册到 token 作用域，编码 `proxy_real_protocol`/`proxy_real_host` 查询参数，并把版本升到 `v=4`。
- 客户端会尝试注销旧的根作用域 Service Worker，避免旧注册继续拦截请求。
- Service Worker 的 `isInternalRequest` 同步识别 token 作用域下的脚本路径。

验证结果：根路径 404 且响应不含 token；正确 token 路径 200；主页 302、普通 GET 200、错误 token 404 均正常。已经泄露过的 token 仍然必须轮换，不能只依赖这次修复。

## 移除自定义 RSA/AES

客户端到代理的自定义 RSA/AES 加密层已移除，Authorization 和请求体改为直接依赖 HTTPS/TLS 传输。

- 删除 Service Worker 里的 `rsaPublicKey`、`rsaEncrypt`、`generateAesKey`、`aesEncrypt` 等函数，Basic 认证和 password 请求体不再加密。
- 删除服务端的 `rsaPrivateKey`、`decryptRsaOaep`、`decryptAesCbc`，以及 `siteproxy-encrypt-aes-*`、`siteproxy-encrypted-body` 的处理。
- 用本地 echo 服务验证：`Authorization: Basic ...` 和包含 `password` 的 JSON body 都能以明文正确转发到目标站。

当前文件里已经不含 RSA 私钥，但**旧提交历史里仍然有**；如果仓库曾经公开，必须轮换密钥并清理历史。已经安装旧 Service Worker 的浏览器需要重新加载页面，让新的 Service Worker 接管。

## 内置主页

- `/{token}/` 和 `/{token}` 现在直接返回内置主页，HTTP 200，不再 302 到 `www.netptop.com`。
- 主页 HTML 从 `index_www.netptop.com.html` 嵌入 `server.mjs`，CSS、SVG 和脚本都内联；没有外部 `<script src>`、`<link rel=stylesheet>` 或 `<img src>` 资源。页面里的外站链接只是用户导航，不是加载依赖。
- 删除了 `getDefaultHomeUrl` 及 `https/www.netptop.com` 回退；旧的默认主页跳转现在指向 `/{token}/`。

验证结果：`GET /user22334455/` 返回 200、`text/html; charset=UTF-8`、15970 字节；`GET /user22334455` 和 `HEAD` 同样返回 200；普通代理 GET 仍为 200，错误 token 仍为 404。

## 生成方式

1. 用 Babel 解析混淆 bundle，定位字符串数组、解码函数和数组轮转 IIFE。
2. 按 IIFE 里的校验和暴力求出轮转偏移（服务端 153，client 388，service worker 156），把数组改写为轮转后的顺序，删除轮转 IIFE。
3. 用作用域绑定把解码函数的调用替换成字符串字面量，再删除不再被引用的字符串表、解码函数和别名声明。
4. 用 webcrack 2.15.1 做字符串合并、死代码删除、控制流还原和格式化；webcrack 需要 Node 22/24，当前环境是 Node 26，所以临时下载了 Node 22.14.0。
5. 对结果做 `node --check`，并启动 `server.mjs` 做基本 HTTP 验证。

## 已验证

在仓库根目录执行：

```bash
npm install
npm run build
node deobfuscated/server.mjs
```

`npm run build` 从 `src/` 生成 `bundle.mjs`、`build/worker.js` 和 `build/cf_page/_worker.js`。启动后使用仓库里的 `config.json`（`/user22334455/`）测试：

- `GET /user22334455/` 返回 200，直接返回内置主页。
- `GET /user22334455/https/example.com/` 返回 200。
- `GET /wrong/` 返回 404。
- `GET /{token}/siteproxy_service_worker.js?...` 返回 200。
- `GET /siteproxy_service_worker.js?...` 返回 404，不再泄露 token。

所有 `src/` 模块和构建产物都通过 `node --check`；client 和 service worker 没有做完整站点的浏览器回归。

## 限制与风险

- 变量名已全部从 `_0x...` 还原为语义名或 `argA`/`argB` 这类参数名；但控制流、字符串数组和部分死代码仍是 webcrack 处理后的形态，不是上游原始工程结构。
- webcrack 的控制流改写可能改变边界行为，目前只验证了主页跳转、普通 GET 代理和错误 token 三条路径，TRACE、WebSocket、上传、登录等路径没有覆盖。
- 服务端文件里嵌入的 client/SW 字符串已替换为本目录的干净版本，`/siteproxy_service_worker.js` 和 `/siteproxy-response-injected.js` 返回的源码也不含 `_0x`；仍建议对登录、上传、WebSocket 等路径做额外回归。
- 原始 bundle 的 TRACE 死分支里有未绑定变量（例如 `_0x102a09`），这些分支的条件恒假；转换时已连同其他死分支移除，正常路径不受影响。
- `build/worker.js` 和 `build/cf_page/_worker.js` 是另一套压缩构建，本目录没有处理；可以用同一套流程单独跑。

## 真正的明文源码选项

- **2.x 原始源码**：官方没有公开，只能联系作者；作者从 2.x 起主动混淆，基本不会提供。
- **1.x 明文源码**：2020 年前后的旧 fork 里仍有完整明文，例如 `ellondoa/siteproxy` 的 `Proxy.js`、`config.js`、`index.js` 和测试文件，版本 `1.0.0`，MIT。它是 Express + `http-proxy-middleware` 架构，和 2.7.x 的 Hono、Service Worker、Cookie 隔离、头 smuggling 等实现差别很大，只能作为原理参考；第三方 fork 未经过审计，不要直接用于生产。
- **长期维护**：如果要持续改，建议基于 1.x 明文重写需要的部分，或换一个源码可读的代理项目，不要把这份反混淆副本当作上游源码。

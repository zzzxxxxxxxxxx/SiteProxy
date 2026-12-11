# AGENTS.md

本文件适用于整个仓库。后续自动化代理和贡献者修改代码时应先阅读本文件。

## 项目介绍

SiteProxy 是一个面向 Cloudflare Workers 和 workerd 的在线网页代理。访问者通过
`{proxy_url}{token_prefix}{protocol}/{host}/{path}` 访问目标网站，服务端负责：

- 解析和校验目标 URL；
- 清洗请求头与 Cookie；
- 获取上游响应；
- 改写 HTML、CSS、JavaScript、重定向、HLS/DASH 和动态网络请求；
- 通过 token 作用域内的客户端脚本和 Service Worker 保持后续请求留在代理域名下。

`token_prefix` 同时是访问路径和密码。项目只有这一层访问控制，没有账号体系。

源代码是唯一事实来源。`worker.js` 由 `npm run build` 生成，不提交到 Git。

## 技术栈

- Node.js 22+
- ES modules
- Hono
- esbuild
- Cloudflare Workers / workerd
- Node.js 内置测试运行器

## 仓库结构

- `src/index.mjs`：Hono 应用和 Worker 入口，中间件顺序在此定义。
- `src/config.mjs`：运行时配置归一化，公开 origin 从请求推导。
- `src/routes/`：首页、Service Worker 和公网伪装路由。
- `src/proxy/normalize.mjs`：token、Referer、Cookie 和目标路径规范化。
- `src/proxy/request.mjs`：上游请求、Cookie、请求体和代理头处理。
- `src/proxy/response.mjs`：重定向、HTML/JS/CSS、manifest 和大响应头处理。
- `src/proxy/websocket.mjs`：WebSocket 双向桥接。
- `src/rewrite/`：HTML/CSS/JS 与 HLS/DASH URL 改写。
- `src/security/target.mjs`：SSRF 和私网目标拦截。
- `src/assets/client.js`：注入目标页面的浏览器端脚本源码。
- `src/assets/service-worker.js`：Service Worker 源码。
- `test/`：Node.js 单元测试和集成测试。
- `scripts/build.mjs`：生成单文件 `worker.js`。
- `scripts/workerd-smoke.mjs`：workerd 启动冒烟测试。

## 开发约束

- 使用 4 空格缩进、分号和 ES module 语法。
- 优先修改 `src/` 源代码，不要直接编辑生成的 `worker.js`。
- 保持模块职责清晰，避免把路由、目标解析和响应改写混在同一个函数。
- 添加功能或修复时，同时增加最小回归测试。
- 修改用户可见行为时同步更新 `README.md`。
- 保持现有工作区中与任务无关的修改，不要用 reset、checkout 或清理命令覆盖用户工作。
- 未得到明确要求时，不要提交、推送、打标签或创建 Release。

## 本地发布流程

Release 使用本地构建产物手动发布。发布前先按下方格式编写 `release-notes.md`。

```bash
npm ci
npm run check
git tag -a X.Y.Z -m "SiteProxy X.Y.Z"
git push origin master X.Y.Z
gh release create X.Y.Z worker.js workerd.capnp \
  --verify-tag \
  --title X.Y.Z \
  --notes-file release-notes.md \
  --latest
```

发布前应确认工作区干净，`package.json` 与 `package-lock.json` 版本一致，并停止占用
`127.0.0.1:5006` 的手动 workerd 进程。`worker.js` 不提交到 Git，只作为 Release 资产上传。

## Release 说明格式

Release 说明应基于上一版本到当前版本的实际提交和 diff，明确列出主要更新和
不兼容变化，并附比较链接。

生成依据：

```bash
git log --reverse --format='%h %s' PREVIOUS_TAG..X.Y.Z
git diff --stat PREVIOUS_TAG X.Y.Z
```

推荐中文格式：

```markdown
SiteProxy X.Y.Z 的简短总体说明。

## 主要更新

### 功能或修复分类

- 用户可感知的变化。
- 重要的兼容性变化。
- 安全、性能或部署变化。

## 不兼容变化

- 仅在有破坏性变化时保留本节。
- 明确说明旧行为、替代方式和用户需要执行的操作。

## 部署提示

- 仅在需要额外操作时保留，例如更新变量、清理 Service Worker 或更换资产。

**Full Changelog**: https://github.com/zzzxxxxxxxxxx/SiteProxy/compare/PREVIOUS_TAG...X.Y.Z
```

Release 说明应：

- 按主题分组，不要逐条复制全部 commit；
- 写清用户可感知结果；
- 明确列出破坏性变化；
- 不包含 token、Cookie、内部地址或秘密；
- 对“顺便修复”的行为保持准确，不夸大因果关系；
- 更新现有 Release 时保留正确资产，不创建重复 Release。

## 完成标准

任务完成前至少确认：

- 代码位于 `src/`，不是手工修改 `worker.js`；
- 新行为有回归测试；
- `npm run check` 通过；
- `git diff --check` 通过；
- 用户可见行为已同步 README；
- 若发版，版本号、tag、Release 资产和 Release 说明均正确；
- 工作区状态和是否已提交/推送在最终回复中说明。

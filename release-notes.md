SiteProxy 3.1.1 增强动态 DOM Hook、页面运行时兼容性和代理导航稳定性。

## 主要更新

### 动态 DOM 与页面兼容性

- 补齐 `formaction` / `formAction`，覆盖动态表单按钮和图片输入按钮的提交地址。
- 扩展 `area`、`audio`、`base`、`button`、`embed`、`input`、`track` 等元素的 URL 属性 Hook。
- 使用批次内 `Set` 和 iframe 相关 `WeakSet` 管理遍历状态，不再向页面节点写入内部标记。
- DOM observer 在改写异常后仍会恢复监听，避免后续动态节点全部漏处理。
- 绑定包装后的 window 和 document 方法到原生 receiver，并保留 Next.js flight 数据中的 XML 命名空间常量。

### 导航与 URL 处理

- 增加 Navigation API 重入保护，允许已经代理的 replace 导航正常完成。
- URL 端口只从 authority 解析，避免查询参数中的类似 `http://host:port` 内容污染目标端口。
- 修复代理非标准端口泄漏进目标主机的问题。

### 文档与发布

- 记录本地手动构建和发布流程。
- 增加反混淆并开源的说明，记录上游访问控制漏洞、混淆对安全审计的影响以及本仓库的修复。

## 部署提示

- 客户端脚本和 Service Worker 缓存版本更新为 `v50`，重新打开代理页面后会正常更新，无需额外操作。

**Full Changelog**: https://github.com/zzzxxxxxxxxxx/SiteProxy/compare/3.1.0...3.1.1

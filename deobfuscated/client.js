/*
 * Deobfuscated from siteproxy 2.7.11 (bundle.mjs).
 * Generated with Node 22.14.0 + webcrack 2.15.1 plus a local string-array prepass.
 * This is a reverse-engineered equivalent, not the original source.
 * See README.md in this directory for scope and limitations.
 */
;
(function () {
  if (!window.siteproxy_injected_flag) {
    window.siteproxy_injected_flag = true;
    try {
      console.log("[siteproxy] Injected script start");
      if (window.siteproxyLog) {
        window.siteproxyLog("[siteproxy] injected script starting");
      }
      window.addEventListener("popstate", function (argA) {
        if (window.siteproxyLog) {
          window.siteproxyLog("[siteproxy] popstate", window.location.href);
        }
      });
      window.addEventListener("hashchange", function (argA) {
        if (window.siteproxyLog) {
          window.siteproxyLog("[siteproxy] hashchange", argA.newURL);
        }
      });
      window.___URL = window.URL;
      (function () {
        if (typeof Proxy === "undefined") {
          window.Proxy = function (argA, argB) {
            console.warn("Proxy unsupported; falling back to direct overrides");
            return argA;
          };
        }
        function rewriteUrlFallback(url) {
          if (!url || url.startsWith(proxy_url_prefix)) {
            return url;
          }
          const proxyHost = config_proxy_url.substring(config_proxy_url.indexOf("//") + 2);
          let strippedProxy = false;
          if (url.startsWith(config_proxy_url)) {
            url = url.substring(config_proxy_url.length);
            strippedProxy = true;
          } else if (url.startsWith(config_proxy_url.replace("http://", "https://"))) {
            url = url.substring(config_proxy_url.replace("http://", "https://").length);
            strippedProxy = true;
          } else if (url.startsWith("//" + proxyHost)) {
            url = url.substring(("//" + proxyHost).length);
            strippedProxy = true;
          }
          if (url.match(new RegExp("^[a-z]+://", "i"))) {
            const protocol = url.split("://")[0].toLowerCase();
            if (protocol !== "http" && protocol !== "https" && protocol !== "ftp") {
              return url;
            }
          }
          if (url.startsWith("data:")) {
            return url;
          }
          if (url.match(new RegExp("ftp://", "i"))) {
            return url;
          }
          if (url.match(new RegExp("^https?://", "i"))) {
            return url;
          }
          const absoluteUrlPattern = new RegExp("()(https?://|//)([^\\s]+)", "g");
          let result = "";
          let lastIndex = 0;
          let match;
          let replaced = false;
          while ((match = absoluteUrlPattern.exec(url)) !== null) {
            replaced = true;
            const matchIndex = match.index;
            const scheme = match[2];
            const rest = match[3];
            result += url.substring(lastIndex, matchIndex);
            const normalizedProtocol = scheme === "//" ? "https" : scheme.replace("://", "").toLowerCase();
            const rewritten = proxy_url_prefix + normalizedProtocol + "/" + rest;
            result += rewritten;
            lastIndex = absoluteUrlPattern.lastIndex;
          }
          result += url.substring(lastIndex);
          url = result;
          let proxyBase = proxy_url_prefix + proxy_real_protocol + "/" + proxy_real_host;
          let proxyPrefix = proxy_url_prefix;
          if (url.startsWith("//")) {
            url = proxyPrefix + "/https/" + url.slice(2);
            url = url.replace("//https", "/https");
          } else if (url.startsWith("/") && !strippedProxy) {
            url = proxyBase + url;
          }
          if (url.match(new RegExp("^[a-z]+://", "i")) && !replaced) {
            return url;
          }
          return url;
        }
        window.siteproxyRegReplacementFallback = rewriteUrlFallback;
        function removeProxyPrefixFallback(url) {
          if (!url) {
            return url;
          }
          if (url.startsWith(proxy_url_prefix)) {
            url = url.replace(proxy_url_prefix, "");
          }
          if (url.match(new RegExp("^[a-z]+://", "i"))) {
            return url;
          }
          let tokenPrefix = config_token_prefix;
          if (tokenPrefix.startsWith("/")) {
            tokenPrefix = tokenPrefix.substring(1);
          }
          if (url.startsWith(tokenPrefix)) {
            url = url.substring(tokenPrefix.length);
          }
          let protocol = url.split("/")[0].toLowerCase();
          if (protocol === "http" || protocol === "https") {
            url = url.replace(protocol + "/", protocol + "://");
          } else {
            url = proxy_real_protocol + "://" + proxy_real_host + "/" + url;
          }
          return url;
        }
        window.removeProxyPrefixFallback = removeProxyPrefixFallback;
        window.removeProxyPrefix = argA => window.urlMeta.unrewrite(argA);
        function rewriteUrl(url, protocol, host) {
          if (!url.startsWith(config_proxy_url)) {
            return removeProxyPrefixFallback(url);
          }
          let path = url.replace(config_proxy_url, "").replace(new RegExp("^/+", ""), "");
          let prefix = "p";
          while (true) {
            if (path.startsWith(prefix)) {
              path = path.substring(prefix.length);
            } else if (path.startsWith("/" + prefix)) {
              path = path.substring(1 + prefix.length);
            } else {
              break;
            }
          }
          let tokenPrefix = config_token_prefix ? config_token_prefix.substring(1) : "";
          while (true) {
            if (path.startsWith(tokenPrefix)) {
              path = path.substring(tokenPrefix.length);
            } else if (path.startsWith("/" + tokenPrefix)) {
              path = path.substring(1 + tokenPrefix.length);
            } else {
              break;
            }
          }
          path = path.replace(new RegExp("^/+", ""), "");
          if (!path) {
            return protocol + "://" + host + "/";
          }
          const protocolMatch = path.match(new RegExp("^(http|https|ftp|file|data|javascript|mailto|tel|sms|ssh|vbscript|about|chrome|view-source|webcal|content)/", "i"));
          if (protocolMatch) {
            const scheme = protocolMatch[1].toLowerCase();
            let rest = path.substring(protocolMatch[0].length).replace(new RegExp("^/+", ""), "");
            const absoluteUrl = scheme + "://" + rest;
            try {
              const parsedUrl = new URL(absoluteUrl);
              if (parsedUrl.hostname === "localhost") {
                return url;
              }
              return parsedUrl.href;
            } catch (error) {
              console.error("URL unrewrite inner error:", error);
              const pathStart = rest.indexOf("/") !== -1 ? rest.indexOf("/") : rest.length;
              const hostPart = rest.substring(0, pathStart);
              const pathPart = pathStart < rest.length ? "/" + rest.substring(pathStart).replace(new RegExp("^/+", ""), "") : "";
              return scheme + "://" + hostPart + pathPart;
            }
          } else {
            const rootPath = "/" + path.replace(new RegExp("^/+", ""), "");
            return protocol + "://" + host + rootPath;
          }
        }
        window.getRefererFromLocation = rewriteUrl;
        class URLMeta {
          constructor(argA = window.location.href, argB = "") {
            this.baseUrl = new URL(removeProxyPrefixFallback(argA));
            this.frameName = argB;
          }
          rewrite(input) {
            const originalValue = input;
            if (input && typeof input === "object" && input.href && typeof input.href === "string") {
              input = input.href;
            } else if (input instanceof URL) {
              input = input.href;
            }
            if (typeof input !== "string") {
              return originalValue;
            }
            const value = input;
            if (window.siteproxyLog) {
              window.siteproxyLog("[URLMeta.rewrite] input:", input);
            }
            if (input.indexOf("http://localhost:5006/results?search_query=test") != -1) {}
            if (input.startsWith("data:")) {
              return input;
            }
            if (input.match(new RegExp("^data:", "i"))) {
              return input;
            }
            try {
              if (!input || input.startsWith(proxy_url_prefix)) {
                return input;
              }
              if (config_token_prefix && input.startsWith(config_token_prefix)) {
                return input;
              }
              if (input.includes(" ")) {
                return rewriteUrlFallback(input);
              }
              if (input.match(new RegExp("^[a-z]+://", "i"))) {
                const protocol = input.split("://")[0].toLowerCase();
                if (!["http", "https"].includes(protocol)) {
                  return input;
                }
              }
              if (input.startsWith("//")) {
                const proxyHost = config_proxy_url.substring(config_proxy_url.indexOf("//") + 2);
                if (input.startsWith("//" + proxyHost)) {
                  return value;
                }
                input = "https:" + input;
              }
              let host = "";
              const schemeIndex = input.indexOf("://");
              if (schemeIndex !== -1) {
                host = input.slice(schemeIndex + 3);
              } else if (input.startsWith("//")) {
                host = input.slice(2);
              }
              if (host) {
                const pathStart = host.search(new RegExp("[/?#]", ""));
                if (pathStart !== -1) {
                  host = host.slice(0, pathStart);
                }
              }
              let portMatch = host ? host.match(new RegExp(":(\\d{1,5})$", "")) : null;
              let port = portMatch ? portMatch[1] : "";
              let parsedUrl = new URL(input, this.baseUrl.href);
              let proxyHost2 = config_proxy_url.substring(config_proxy_url.indexOf("//") + 2);
              if (proxyHost2.endsWith("/")) {
                proxyHost2 = proxyHost2.slice(0, -1);
              }
              if (parsedUrl.origin === window.location.origin || parsedUrl.host === proxyHost2) {
                const tokenPrefix = config_token_prefix || "";
                if (tokenPrefix && parsedUrl.pathname.startsWith(tokenPrefix)) {
                  return value;
                }
                if (window.siteproxyLog) {
                  window.siteproxyLog("[URLMeta.rewrite] proxy origin missing token prefix", parsedUrl.href, tokenPrefix);
                }
                if (parsedUrl.protocol === "blob:") {
                  return value;
                }
                const proxyProtocol = proxy_real_protocol;
                const proxyRealHost = proxy_real_host;
                const path = parsedUrl.pathname + parsedUrl.search + parsedUrl.hash;
                const hostPath = proxyRealHost + path;
                const rewritten = proxy_url_prefix + proxyProtocol + "/" + hostPath;
                if (window.siteproxyLog) {
                  window.siteproxyLog("[URLMeta.rewrite] output:", rewritten);
                }
                return rewritten;
              }
              if (this.isSpecialScheme(parsedUrl.protocol)) {
                return value;
              }
              let targetProtocol = parsedUrl.protocol.replace(":", "");
              let targetHost = parsedUrl.hostname;
              const defaultPort = targetProtocol === "http" ? "80" : "443";
              if (port) {
                targetHost += ":" + port;
              } else if (parsedUrl.port && parsedUrl.port !== defaultPort) {
                targetHost += ":" + parsedUrl.port;
              }
              let path2 = parsedUrl.pathname + parsedUrl.search + parsedUrl.hash;
              let hostPath2 = targetHost + path2;
              const rewritten2 = proxy_url_prefix + targetProtocol + "/" + hostPath2;
              if (window.siteproxyLog) {
                window.siteproxyLog("[URLMeta.rewrite] output:", rewritten2);
              }
              return rewritten2;
            } catch (error) {
              console.error("URL rewrite error:", error);
              return rewriteUrlFallback(value);
            }
          }
          isSpecialScheme(argA) {
            return ["blob:", "javascript:", "mailto:", "#", "about:", "chrome:", "data:", "ftp:", "file:", "tel:", "sms:", "view-source:", "webcal:", "content:", "ssh:", "vbscript:"].some(prefix => argA.startsWith(prefix));
          }
          unrewrite(argA) {
            try {
              const originalValue = argA;
              if (argA && typeof argA === "object" && argA.href && typeof argA.href === "string") {
                argA = argA.href;
              } else if (argA instanceof URL) {
                argA = argA.href;
              }
              if (typeof argA !== "string") {
                return originalValue;
              }
              if (window.siteproxyLog) {
                window.siteproxyLog("[URLMeta.unrewrite] input:", argA);
              }
              if (!argA.startsWith(proxy_url_prefix)) {
                try {
                  const parsedUrl = new URL(argA);
                  if (parsedUrl.origin === window.location.origin) {
                    const path = parsedUrl.pathname + parsedUrl.search + parsedUrl.hash;
                    const absoluteUrl = proxy_real_protocol + "://" + proxy_real_host + path;
                    if (window.siteproxyLog) {
                      window.siteproxyLog("[URLMeta.unrewrite] output (base path):", absoluteUrl);
                    }
                    return absoluteUrl;
                  }
                } catch (error) {
                  console.error("URL origin check error:", error);
                }
                return argA;
              }
              let url = argA.replace(proxy_url_prefix, "");
              let tokenPrefix = config_token_prefix ? config_token_prefix.substring(1) : "";
              if (window.siteproxyLog) {
                window.siteproxyLog("[URLMeta.unrewrite] proxy_url_prefix:", proxy_url_prefix, "tokenShort:", tokenPrefix);
              }
              while (true) {
                if (url.startsWith(tokenPrefix)) {
                  url = url.substring(tokenPrefix.length);
                } else if (url.startsWith("/" + tokenPrefix)) {
                  url = url.substring(1 + tokenPrefix.length);
                } else {
                  break;
                }
              }
              url = url.replace(new RegExp("^/+", ""), "");
              if (window.siteproxyLog) {
                window.siteproxyLog("[URLMeta.unrewrite] clean after stripping:", url);
              }
              if (!url) {
                return proxy_real_protocol + "://" + proxy_real_host + "/";
              }
              const protocolMatch = url.match(new RegExp("^(http|https|ftp|file|data|javascript|mailto|tel|sms|ssh|vbscript|about|chrome|view-source|webcal|content)/", "i"));
              if (protocolMatch) {
                const scheme = protocolMatch[1].toLowerCase();
                const rest = url.substring(protocolMatch[0].length);
                const absoluteUrl = scheme + "://" + rest;
                try {
                  const parsedUrl = new URL(absoluteUrl);
                  if (parsedUrl.hostname === "localhost") {
                    return argA;
                  }
                  const href = parsedUrl.href;
                  if (window.siteproxyLog) {
                    window.siteproxyLog("[URLMeta.unrewrite] output:", href);
                  }
                  return href;
                } catch (error) {
                  console.error("URL unrewrite inner error:", error);
                  const pathStart = rest.indexOf("/") !== -1 ? rest.indexOf("/") : rest.length;
                  const host = rest.substring(0, pathStart);
                  const path = pathStart < rest.length ? "/" + rest.substring(pathStart).replace(new RegExp("^/+", ""), "") : "";
                  const url = scheme + "://" + host + path;
                  if (window.siteproxyLog) {
                    window.siteproxyLog("[URLMeta.unrewrite] output fallback:", url);
                  }
                  return url;
                }
              } else {
                const rootPath = "/" + url.replace(new RegExp("^/+", ""), "");
                const defaultUrl = proxy_real_protocol + "://" + proxy_real_host + rootPath;
                if (window.siteproxyLog) {
                  window.siteproxyLog("[URLMeta.unrewrite] output default:", defaultUrl);
                }
                return defaultUrl;
              }
            } catch (error) {
              console.error("URL unrewrite error:", error);
              return removeProxyPrefixFallback(argA);
            }
          }
        }
        window.urlMeta = new URLMeta();
        function getHostFromProxyPrefixedURL(argA) {
          return new URLMeta().unrewrite(argA).split("/")[2] || proxy_real_host;
        }
        window.getHostFromProxyPrefixedURL = getHostFromProxyPrefixedURL;
        function getPathnameFromProxyPrefixedURL(argA) {
          if (!argA || typeof argA !== "string") {
            return "/";
          }
          if (!argA.startsWith(proxy_url_prefix)) {
            return "/";
          }
          try {
            const unrewritten = window.urlMeta.unrewrite(argA);
            if (unrewritten.startsWith(proxy_url_prefix)) {
              return "/";
            }
            const parsedUrl = new URL(unrewritten);
            return parsedUrl.pathname || "/";
          } catch (error) {
            console.error("getPathnameFromProxyPrefixedURL error:", error);
            const rest = argA.substring(proxy_url_prefix.length);
            const parts = rest.split("/");
            if (parts.length > 2) {
              const path = parts.slice(2).join("/").replace(new RegExp("^/+", ""), "");
              return "/" + path;
            }
            return "/";
          }
        }
        window.getPathnameFromProxyPrefixedURL = getPathnameFromProxyPrefixedURL;
        function getProtocolFromProxyPrefixedURL(url) {
          if (!url || typeof url !== "string") {
            return proxy_real_protocol;
          }
          const unrewritten = new URLMeta().unrewrite(url);
          if (unrewritten.startsWith(proxy_url_prefix)) {
            return proxy_real_protocol;
          }
          try {
            return new URL(unrewritten).protocol.replace(":", "");
          } catch (error) {
            console.error("getProtocolFromProxyPrefixedURL error:", error);
            return proxy_real_protocol;
          }
        }
        window.getProtocolFromProxyPrefixedURL = getProtocolFromProxyPrefixedURL;
        function setProtocolFromProxyPrefixedURL(argA, argB) {
          if (!argA || typeof argA !== "string") {
            return argA;
          }
          if (!argA.startsWith(proxy_url_prefix)) {
            return argA;
          }
          try {
            const unrewritten = window.urlMeta.unrewrite(argA);
            const parsedUrl = new URL(unrewritten);
            if (argB) {
              if (argB !== "http" && argB !== "https") {
                throw new Error("Invalid protocol: " + argB);
              }
              parsedUrl.protocol = argB + ":";
            }
            const host = parsedUrl.hostname + (parsedUrl.port ? ":" + parsedUrl.port : "");
            const path = parsedUrl.pathname + parsedUrl.search + parsedUrl.hash;
            return proxy_url_prefix + parsedUrl.protocol.replace(":", "") + "/" + host + path;
          } catch (error) {
            console.error("setProtocol error:", error);
            const rest = argA.substring(proxy_url_prefix.length);
            const parts = rest.split("/");
            if (parts.length >= 1) {
              parts[0] = argB || parts[0];
              return proxy_url_prefix + parts.join("/");
            }
            return argA;
          }
        }
        window.setProtocolFromProxyPrefixedURL = setProtocolFromProxyPrefixedURL;
      })();
      (function () {
        var originalWindowOpen = window.open;
        window.open = new Proxy(originalWindowOpen, {
          apply(argA, argB, argC) {
            try {
              let [url, target, features] = argC;
              argC[0] = window.urlMeta.rewrite(url);
              return Reflect.apply(argA, argB, argC);
            } catch (error) {
              console.error("window.open trap error:", error);
              return originalWindowOpen.apply(argB, argC);
            }
          }
        });
        var originalPushState = History.prototype.pushState;
        var originalReplaceState = History.prototype.replaceState;
        if (window.siteproxyLog) {
          window.siteproxyLog("[siteproxy] Overriding History.pushState/replaceState");
        }
        console.log("[siteproxy] Overriding History.pushState/replaceState");
        if (window.self === window.top) {
          History.prototype.pushState = function (argA, argB, argC) {
            try {
              console.log("[siteproxy] pushState called", argC);
              if (window.siteproxyLog) {
                window.siteproxyLog("[pushState] original url:", argC);
              }
              argC = window.urlMeta.rewrite(argC);
              if (window.siteproxyLog) {
                window.siteproxyLog("[pushState] rewritten url:", argC);
              }
              return originalPushState.call(this, argA, argB, argC);
            } catch (error) {
              console.error("pushState trap error:", error);
              return originalPushState.call(this, argA, argB, argC);
            }
          };
          History.prototype.replaceState = function (argA, argB, argC) {
            try {
              console.log("[siteproxy] replaceState called", argC);
              if (window.siteproxyLog) {
                window.siteproxyLog("[replaceState] original url:", argC);
              }
              argC = window.urlMeta.rewrite(argC);
              if (window.siteproxyLog) {
                window.siteproxyLog("[replaceState] rewritten url:", argC);
              }
              return originalReplaceState.call(this, argA, argB, argC);
            } catch (error) {
              console.error("replaceState trap error:", error);
              return originalReplaceState.call(this, argA, argB, argC);
            }
          };
        }
        History.prototype.___pushState = originalPushState;
        History.prototype.___replaceState = originalReplaceState;
        const originalLocation = window.location;
        function isInvalidLocationValue(argA) {
          if (argA == null) {
            return true;
          }
          if (typeof argA === "object" && !(argA instanceof URL)) {
            try {
              return String(argA) === "[object Object]";
            } catch (error) {
              return true;
            }
          }
          if (typeof argA === "string" && (argA === "[object Object]" || argA === "undefined" || argA === "null")) {
            return true;
          }
          return false;
        }
        class LocationWrapper {
          constructor(argA) {
            this.originalLocation = argA;
          }
          toString() {
            return window.urlMeta.unrewrite(this.originalLocation.href);
          }
          assign(value) {
            if (isInvalidLocationValue(value)) {
              console.warn("[LocationWrapper.assign] rejecting non-URL value:", value);
              return;
            }
            if (window.siteproxyLog) {
              window.siteproxyLog("[LocationWrapper.assign] original url:", value);
            }
            const rewritten = window.urlMeta.rewrite(value);
            if (window.siteproxyLog) {
              window.siteproxyLog("[LocationWrapper.assign] rewritten url:", rewritten);
            }
            if (rewritten === this.originalLocation.href) {
              return;
            }
            this.originalLocation.assign(rewritten);
          }
          reload(argA = false) {
            this.originalLocation.reload(argA);
          }
          replace(value) {
            if (isInvalidLocationValue(value)) {
              console.warn("[LocationWrapper.replace] rejecting non-URL value:", value);
              return;
            }
            if (window.siteproxyLog) {
              window.siteproxyLog("[LocationWrapper.replace] original url:", value);
            }
            const rewritten = window.urlMeta.rewrite(value);
            if (window.siteproxyLog) {
              window.siteproxyLog("[LocationWrapper.replace] rewritten url:", rewritten);
            }
            if (rewritten === this.originalLocation.href) {
              return;
            }
            this.originalLocation.replace(rewritten);
          }
          get href() {
            const href = window.urlMeta.unrewrite(this.originalLocation.href);
            return href;
          }
          set href(value) {
            if (isInvalidLocationValue(value)) {
              console.warn("[LocationWrapper.set href] rejecting non-URL value:", value);
              return;
            }
            if (window.siteproxyLog) {
              window.siteproxyLog("[LocationWrapper.set href] original value:", value);
            }
            const rewritten = window.urlMeta.rewrite(value);
            if (window.siteproxyLog) {
              window.siteproxyLog("[LocationWrapper.set href] rewritten:", rewritten);
            }
            if (rewritten === this.originalLocation.href) {
              return;
            }
            this.originalLocation.href = rewritten;
          }
          get origin() {
            return proxy_real_protocol + "://" + proxy_real_host;
          }
          get protocol() {
            return getProtocolFromProxyPrefixedURL(this.originalLocation.href) + ":";
          }
          set protocol(value) {
            const protocol = value.replace(":", "");
            const newHref = setProtocolFromProxyPrefixedURL(this.originalLocation.href, protocol);
            if (newHref === this.originalLocation.href) {
              return;
            }
            this.originalLocation.href = newHref;
          }
          get pathname() {
            return getPathnameFromProxyPrefixedURL(this.originalLocation.href);
          }
          set pathname(argA) {}
          get host() {
            return getHostFromProxyPrefixedURL(this.originalLocation.href);
          }
          set host(argA) {}
          get search() {
            return this.originalLocation.search;
          }
          set search(argA) {}
          get hash() {
            return this.originalLocation.hash;
          }
          set hash(argA) {
            this.originalLocation.hash = argA;
          }
          get hostname() {
            let host = getHostFromProxyPrefixedURL(this.originalLocation.href);
            const colonIndex = host.indexOf(":");
            if (colonIndex !== -1) {
              host = host.substring(0, colonIndex);
            }
            return host;
          }
          set hostname(argA) {}
          get port() {
            const host = getHostFromProxyPrefixedURL(this.originalLocation.href);
            const colonIndex = host.indexOf(":");
            let port = "";
            if (colonIndex !== -1) {
              port = host.substring(colonIndex + 1);
            }
            return port;
          }
          set port(argA) {}
        }
        let locationWrapper = new LocationWrapper(originalLocation);
        if (window.siteproxyLog) {
          window.siteproxyLog("[siteproxy] Creating LocationWrapper and assigning to window.___location");
        }
        console.log("[siteproxy] Creating LocationWrapper and assigning to window.___location");
        window.___location = locationWrapper;
        document.___location = window.___location;
        Object.defineProperty(window, "___location", {
          set: function (value) {
            if (isInvalidLocationValue(value)) {
              console.warn("[window.___location setter] rejecting non-URL value:", value);
              return;
            }
            const stringValue = String(value);
            if (window.siteproxyLog) {
              window.siteproxyLog("[window.___location setter] original:", stringValue);
            }
            const rewritten = window.urlMeta.rewrite(stringValue);
            if (window.siteproxyLog) {
              window.siteproxyLog("[window.___location setter] rewritten:", rewritten);
            }
            if (rewritten === locationWrapper.originalLocation.href) {
              return;
            }
            locationWrapper.originalLocation.href = rewritten;
          },
          get: function () {
            return locationWrapper;
          },
          configurable: true
        });
        Object.defineProperty(document, "___location", {
          set: function (value) {
            if (isInvalidLocationValue(value)) {
              console.warn("[document.___location setter] rejecting non-URL value:", value);
              return;
            }
            const stringValue = String(value);
            if (window.siteproxyLog) {
              window.siteproxyLog("[document.___location setter] original:", stringValue);
            }
            const rewritten = window.urlMeta.rewrite(stringValue);
            if (window.siteproxyLog) {
              window.siteproxyLog("[document.___location setter] rewritten:", rewritten);
            }
            if (rewritten === locationWrapper.originalLocation.href) {
              return;
            }
            locationWrapper.originalLocation.href = rewritten;
          },
          get: function () {
            return locationWrapper;
          },
          configurable: true
        });
        window.___location = new Proxy(window.___location, {
          get(argA, argB) {
            if (argB in argA) {
              const property = argA[argB];
              if (typeof property === "function") {
                return property.bind(argA);
              } else {
                return property;
              }
            }
            return originalLocation[argB];
          },
          set(argA, argB, argC) {
            if (argB in argA) {
              argA[argB] = argC;
              return true;
            }
            originalLocation[argB] = argC;
            return true;
          }
        });
        Object.defineProperty(document, "URL", {
          get() {
            return window.___location.href;
          },
          set(argA) {
            window.___location.href = window.urlMeta.rewrite(argA);
          },
          configurable: true
        });
        try {
          delete document.___domain;
          Object.defineProperty(document, "___domain", {
            get: function () {
              return getHostFromProxyPrefixedURL(document.URL);
            },
            set: function (argA) {},
            configurable: true
          });
        } catch (domainError) {
          console.warn("Failed to define document.___domain:", domainError);
        }
        try {
          Object.defineProperty(document, "domain", {
            get: function () {
              return getHostFromProxyPrefixedURL(document.URL);
            },
            set: function (argA) {},
            configurable: true
          });
        } catch (domainError2) {
          console.warn("Failed to define document.domain:", domainError2);
        }
        try {
          delete navigator.___serviceWorker;
          Object.defineProperty(navigator, "___serviceWorker", {
            value: (() => {
              const blockedError = new DOMException("Service worker registration blocked by proxy", "NotAllowedError");
              const neverPromise = new Promise((argA, argB) => {});
              neverPromise.catch(() => {});
              const serviceWorkerStub = {
                controller: null,
                ready: neverPromise,
                onmessage: null,
                oncontrollerchange: null,
                register: function (argA, argB) {
                  return Promise.reject(blockedError);
                },
                getRegistrations: function () {
                  return Promise.resolve([]);
                },
                addEventListener: function (argA, argB, argC) {},
                removeEventListener: function (argA, argB, argC) {},
                dispatchEvent: function (argA) {
                  return true;
                }
              };
              Object.defineProperty(serviceWorkerStub, "controller", {
                value: null,
                writable: false,
                configurable: false
              });
              return serviceWorkerStub;
            })(),
            writable: false,
            configurable: true
          });
        } catch (serviceWorkerError) {
          console.warn("Failed to define navigator.___serviceWorker:", serviceWorkerError);
        }
        try {
          delete document.___requestStorageAccessFor;
          Object.defineProperty(document, "___requestStorageAccessFor", {
            value: function () {
              return Promise.reject(new DOMException("requestStorageAccessFor blocked by proxy", "NotAllowedError"));
            },
            writable: false,
            configurable: true
          });
        } catch (storageAccessError) {
          console.warn("Failed to define document.___requestStorageAccessFor:", storageAccessError);
        }
        ["HTMLScriptElement", "HTMLImageElement", "HTMLIFrameElement"].forEach(elementName => {
          const prototype = window[elementName]?.prototype;
          if (prototype) {
            const descriptor = Object.getOwnPropertyDescriptor(prototype, "src");
            if (descriptor && descriptor.set) {
              Object.defineProperty(prototype, "src", {
                get: descriptor.get,
                set: function (value) {
                  const rewritten = window.urlMeta.rewrite(value);
                  descriptor.set.call(this, rewritten);
                },
                configurable: true,
                enumerable: descriptor.enumerable
              });
            }
          }
        });
        if (typeof window.fetch === "function") {
          var originalFetch = window.fetch;
          window.fetch = new Proxy(originalFetch, {
            apply(argA, argB, argC) {
              try {
                let [input, init] = argC;
                const referer = getRefererFromLocation(window.location.href, proxy_real_protocol, proxy_real_host);
                const headers = init ? init.headers ? new Headers(init.headers) : new Headers() : new Headers();
                headers.set("siteproxy-target-protocol", proxy_real_protocol);
                headers.set("siteproxy-target-host", proxy_real_host);
                headers.set("siteproxy-real-referer", referer);
                headers.set("siteproxy-window-location-pathname", window.___location.pathname);
                let requestInput = input;
                try {
                  if (typeof input === "string") {
                    requestInput = window.urlMeta.rewrite(input);
                  } else if (input instanceof Request) {
                    requestInput = new Request(window.urlMeta.rewrite(input.url), init || input);
                  } else if (input instanceof URL) {
                    requestInput = window.urlMeta.rewrite(input.href);
                  }
                } catch (error) {
                  requestInput = input;
                }
                argC[0] = requestInput;
                if (init) {
                  init.headers = headers;
                } else {
                  argC[1] = {
                    headers: headers
                  };
                }
                return Reflect.apply(argA, argB, argC);
              } catch (error) {
                console.error("fetch trap error:", error);
                if (argC[1]) {
                  const headers = argC[1].headers ? new Headers(argC[1].headers) : new Headers();
                  headers.set("siteproxy-target-protocol", proxy_real_protocol);
                  headers.set("siteproxy-target-host", proxy_real_host);
                  argC[1].headers = headers;
                } else {
                  argC[1] = {
                    headers: new Headers()
                  };
                  argC[1].headers.set("siteproxy-target-protocol", proxy_real_protocol);
                  argC[1].headers.set("siteproxy-target-host", proxy_real_host);
                }
                return Reflect.apply(argA, argB, argC);
              }
            }
          });
        }
        var originalXhrOpen = XMLHttpRequest.prototype.open;
        XMLHttpRequest.prototype.open = function (argA, argB, ...argC) {
          try {
            argB = window.urlMeta.rewrite(argB);
            originalXhrOpen.call(this, argA, argB, ...argC);
            this.setRequestHeader("siteproxy-target-protocol", proxy_real_protocol);
            this.setRequestHeader("siteproxy-target-host", proxy_real_host);
            const referer = getRefererFromLocation(window.location.href, proxy_real_protocol, proxy_real_host);
            this.setRequestHeader("siteproxy-real-referer", referer);
            this.setRequestHeader("siteproxy-window-location-pathname", window.___location.pathname);
          } catch (error) {
            console.error("XHR open trap error:", error);
            originalXhrOpen.call(this, argA, argB, ...argC);
          }
        };
        if (typeof navigator.sendBeacon === "function") {
          var originalSendBeacon = navigator.sendBeacon;
          navigator.sendBeacon = function (argA, ...argB) {
            try {
              return originalSendBeacon.call(navigator, window.urlMeta.rewrite(String(argA)), ...argB);
            } catch (error) {
              console.error("sendBeacon trap error:", error);
              return originalSendBeacon.call(navigator, argA, ...argB);
            }
          };
        }
      })();
      (function () {
        const isCloudflareBeacon = argA => argA && argA.nodeType === 1 && argA.tagName === "SCRIPT" && (argA.hasAttribute("data-cf-beacon") || (argA.getAttribute("src") || "").indexOf("static.cloudflareinsights.com") !== -1);
        const removeNode = argA => {
          try {
            argA.remove();
          } catch (error) {}
        };
        document.querySelectorAll("script[data-cf-beacon], script[src*=\"cloudflareinsights\"]").forEach(removeNode);
        new MutationObserver(argA => {
          for (const mutation of argA) {
            for (const node of mutation.addedNodes) {
              if (isCloudflareBeacon(node)) {
                removeNode(node);
              }
            }
          }
        }).observe(document.documentElement, {
          childList: true,
          subtree: true
        });
      })();
      (function () {
        const observedAttributes = ["src", "href", "action", "data-url", "srcset", "imagesrcset", "data-src", "poster", "cite", "manifest", "style"];
        const observerOptions = {
          attributes: true,
          childList: true,
          subtree: true,
          attributeOldValue: true,
          characterDataOldValue: true,
          attributeFilter: observedAttributes
        };
        const rewriteStyleUrl = argA => String(argA).replace(/url\(\s*(['"]?)([^)'"]+)\1\s*\)/gi, (fullMatch, argB, argC) => "url(" + argB + window.urlMeta.rewrite(argC.trim()) + argB + ")");
        const srcsetAttributes = ["srcset", "imagesrcset"];
        const rewriteAttributeValue = (name, value) => {
          const lowerName = String(name).toLowerCase();
          if (lowerName === "style") {
            if (typeof value === "string") {
              return rewriteStyleUrl(value);
            } else {
              return value;
            }
          }
          if (srcsetAttributes.indexOf(lowerName) === -1) {
            return window.urlMeta.rewrite(value);
          }
          const srcset = String(value);
          const isBlank = argA => argA.trim() === "";
          let result = "";
          let index = 0;
          while (index < srcset.length) {
            const start = index;
            while (index < srcset.length && (isBlank(srcset[index]) || srcset[index] === ",")) {
              index++;
            }
            result += srcset.slice(start, index);
            if (index >= srcset.length) {
              break;
            }
            const tokenStart = index;
            while (index < srcset.length && !isBlank(srcset[index])) {
              index++;
            }
            let candidate = srcset.slice(tokenStart, index);
            let trailingCommas = "";
            while (candidate.endsWith(",")) {
              candidate = candidate.slice(0, -1);
              trailingCommas += ",";
            }
            result += window.urlMeta.rewrite(candidate) + trailingCommas;
            if (trailingCommas) {
              continue;
            }
            const commaStart = index;
            while (index < srcset.length && srcset[index] !== ",") {
              index++;
            }
            result += srcset.slice(commaStart, index);
          }
          return result;
        };
        (function () {
          const urlAttributes = ["src", "href", "action", "poster", "data", "cite", "srcset", "data-src", "manifest", "style"];
          const elementClasses = ["HTMLElement", "HTMLImageElement", "HTMLAnchorElement", "HTMLScriptElement", "HTMLLinkElement", "HTMLFormElement", "HTMLSourceElement", "HTMLVideoElement", "HTMLObjectElement", "HTMLQuoteElement", "HTMLModElement"];
          elementClasses.forEach(className => {
            const prototype = window[className] ? window[className].prototype : null;
            if (!prototype) {
              return;
            }
            urlAttributes.forEach(attribute => {
              const descriptor = Object.getOwnPropertyDescriptor(prototype, attribute);
              if (descriptor && descriptor.set) {
                Object.defineProperty(prototype, attribute, {
                  set(value) {
                    const rewritten = rewriteAttributeValue(attribute, value);
                    return descriptor.set.call(this, rewritten);
                  },
                  get: descriptor.get,
                  configurable: true,
                  enumerable: descriptor.enumerable
                });
              }
            });
          });
        })();
        const OriginalImage = window.Image;
        window.Image = function (...args) {
          const image = new OriginalImage(...args);
          return image;
        };
        const originalCreateElement = Document.prototype.createElement;
        Document.prototype.createElement = function (tagName, options) {
          const element = originalCreateElement.call(this, tagName, options);
          return element;
        };
        function debounce(fn, delay) {
          const unusedHelpers = {
            ycvnY: function (argA, argB, argC) {
              return argA(argB, argC);
            }
          };
          let timer;
          return (...argA) => {
            clearTimeout(timer);
            timer = unusedHelpers.ycvnY(setTimeout, () => fn(...argA), delay);
          };
        }
        var originalSetAttribute = Element.prototype.setAttribute;
        Element.prototype.setAttribute = new Proxy(originalSetAttribute, {
          apply(argA, argB, argC) {
            try {
              let [attribute, value] = argC;
              if (observedAttributes.includes(attribute) && value) {
                value = rewriteAttributeValue(attribute, value);
                if (argB.tagName.toLowerCase() === "script" && argB.hasAttribute("integrity")) {
                  argB.removeAttribute("integrity");
                }
              }
              argC[1] = value;
              return Reflect.apply(argA, argB, argC);
            } catch (error) {
              console.error("setAttribute trap error:", error);
              return originalSetAttribute.call(argB, attr, value);
            }
          }
        });
        var innerHtmlDescriptor = Object.getOwnPropertyDescriptor(Element.prototype, "innerHTML");
        if (innerHtmlDescriptor && innerHtmlDescriptor.set) {
          Object.defineProperty(Element.prototype, "innerHTML", {
            set: function (argA) {
              innerHtmlDescriptor.set.call(this, argA);
              for (let child of this.children) {
                traverseAndModifyNode(child);
              }
            },
            get: innerHtmlDescriptor.get,
            configurable: true,
            enumerable: innerHtmlDescriptor.enumerable
          });
        }
        var outerHtmlDescriptor = Object.getOwnPropertyDescriptor(Element.prototype, "outerHTML");
        if (outerHtmlDescriptor && outerHtmlDescriptor.set) {
          Object.defineProperty(Element.prototype, "outerHTML", {
            set: function (argA) {
              outerHtmlDescriptor.set.call(this, argA);
            },
            get: outerHtmlDescriptor.get,
            configurable: true,
            enumerable: outerHtmlDescriptor.enumerable
          });
        }
        var originalCloneNode = Node.prototype.cloneNode;
        Node.prototype.cloneNode = function (deep) {
          var clone = originalCloneNode.call(this, deep);
          traverseAndModifyNode(clone);
          return clone;
        };
        var originalInsertAdjacentHTML = Element.prototype.insertAdjacentHTML;
        Element.prototype.insertAdjacentHTML = function (position, html) {
          var container = document.createElement("div");
          container.innerHTML = html;
          traverseAndModifyNode(container);
          var rewrittenHtml = container.innerHTML;
          return originalInsertAdjacentHTML.call(this, position, rewrittenHtml);
        };
        function createObserver(callback) {
          const helpers = {
            equals: function (argA, argB) {
              return argA === argB;
            },
            callArgA: function (argA, argB, argC) {
              return argA(argB, argC);
            },
            stringConstant: "src",
            stringConstant2: "integrity",
            stringConstant3: "childList"
          };
          return debounce((argA, argB) => {
            argB.disconnect();
            argA.forEach(mutation => {
              if (helpers.equals(mutation.type, "attributes") && observedAttributes.includes(mutation.attributeName)) {
                let attributeValue = mutation.target.getAttribute(mutation.attributeName);
                let rewrittenValue = helpers.callArgA(rewriteAttributeValue, mutation.attributeName, attributeValue);
                if (rewrittenValue !== attributeValue) {
                  mutation.target.setAttribute(mutation.attributeName, rewrittenValue);
                }
                if (mutation.attributeName === helpers.stringConstant && mutation.target.tagName.toLowerCase() === "script") {
                  mutation.target.removeAttribute(helpers.stringConstant2);
                }
              } else if (helpers.equals(mutation.type, helpers.stringConstant3)) {
                mutation.addedNodes.forEach(node => traverseAndModifyNode(node));
              }
            });
            argB.observe(callback, observerOptions);
          }, 10);
        }
        window.debouncedAttributeChanged = createObserver(document.documentElement);
        function traverseAndModifyNode(argA) {
          if (argA._traversed) {
            return;
          }
          argA._traversed = true;
          argA.childNodes.forEach(traverseAndModifyNode);
          if (argA.nodeType === Node.ELEMENT_NODE) {
            observedAttributes.forEach(attribute => {
              if (argA.hasAttribute(attribute)) {
                let value = argA.getAttribute(attribute);
                let rewritten = rewriteAttributeValue(attribute, value);
                if (rewritten !== value) {
                  argA.setAttribute(attribute, rewritten);
                }
                if (attribute === "src" && argA.tagName.toLowerCase() === "script") {
                  argA.removeAttribute("integrity");
                }
              }
            });
          }
          if (argA.tagName && argA.tagName.toLowerCase() === "iframe" && !argA._loadListenerAdded) {
            argA._loadListenerAdded = true;
            argA.addEventListener("load", () => {
              if (argA.contentDocument && !argA.contentDocument._observerSet) {
                argA.contentDocument._observerSet = true;
                traverseAndModifyNode(argA.contentDocument);
                if (argA.contentDocument.documentElement) {
                  let observer = new MutationObserver(createObserver(argA.contentDocument.documentElement));
                  observer.observe(argA.contentDocument.documentElement, observerOptions);
                }
              }
            });
          }
          if (argA.tagName && argA.tagName.toLowerCase() === "iframe") {
            const contentDocument = argA.contentDocument;
            if (contentDocument && !contentDocument._observerSet) {
              contentDocument._observerSet = true;
              traverseAndModifyNode(contentDocument);
              if (contentDocument.documentElement) {
                let observer = new MutationObserver(createObserver(contentDocument.documentElement));
                observer.observe(contentDocument.documentElement, observerOptions);
              }
            }
          }
        }
        window.traverseAndModifyNode = traverseAndModifyNode;
      })();
      (function () {
        console.log("[siteproxy] Service Worker section starting");
        function postCurrentLocation() {
          if (!proxy_real_protocol || window.self !== window.top) {
            return;
          }
          if (window.proxy_worker_registration && window.proxy_worker_registration.active) {
            window.proxy_worker_registration.active.postMessage({
              type: "PROXY_CUR_LOCATION",
              data: {
                protocol: proxy_real_protocol,
                host: proxy_real_host
              }
            });
          }
        }
        if ("serviceWorker" in navigator) {
          console.log("[siteproxy] Service worker supported, checking registrations");
          var serviceWorkerRegistrations;
          navigator.serviceWorker.getRegistrations().then(function (registrations) {
            const helpers = {
              icdtn: "siteproxy_service_worker.js",
              stringConstant: "!!! proxy service worker already registered.",
              callArgA: function (argA) {
                return argA();
              },
              stringConstant2: "siteproxy_service_worker registration successful with scope: ",
              stringConstant3: "protocol:",
              stringConstant4: "host:"
            };
            serviceWorkerRegistrations = registrations;
            console.log("[siteproxy] Number of registrations:", serviceWorkerRegistrations.length);
            var hasRegistration = serviceWorkerRegistrations.some(function (argA) {
              if (argA.active && argA.active.scriptURL.includes(helpers.icdtn)) {
                console.log(helpers.stringConstant);
                window.proxy_worker_registration = argA;
                helpers.callArgA(postCurrentLocation);
                try {
                  argA.update();
                } catch (error) {}
                return true;
              }
              return false;
            });
            if (!hasRegistration) {
              if (window.proxy_worker_registration && window.proxy_worker_registration.active) {
                return;
              }
              navigator.serviceWorker.getRegistrations().then(function (registrations) {
                registrations.forEach(function (registration) {
                  try {
                    if (new URL(registration.scope).pathname === "/" && registration.active && registration.active.scriptURL.indexOf("siteproxy_service_worker.js") !== -1) {
                      registration.unregister();
                    }
                  } catch (error) {}
                });
              });
              const serviceWorkerPrefix = config_token_prefix.endsWith("/") ? config_token_prefix : config_token_prefix + "/";
              const serviceWorkerPath = serviceWorkerPrefix + "siteproxy_service_worker.js";
              navigator.serviceWorker.register(serviceWorkerPath + "?proxy_real_protocol=" + encodeURIComponent(proxy_real_protocol) + "&proxy_real_host=" + encodeURIComponent(proxy_real_host) + "&v=4").then(function (argA) {
                console.log(helpers.stringConstant2, argA.scope, helpers.stringConstant3, proxy_real_protocol, helpers.stringConstant4, proxy_real_host);
                window.proxy_worker_registration = argA;
                postCurrentLocation();
              }, function (argA) {
                console.error("siteproxy_service_worker registration failed: ", argA);
              });
            }
          }).catch(function (argA) {
            console.error("SW get reg error:", argA);
          });
        }
      })();
      (function () {
        window.cookieInterceptionRan = true;
        let proxyTokenPrefix = config_token_prefix;
        if (!proxyTokenPrefix.endsWith("/")) {
          proxyTokenPrefix += "/";
        }
        proxyTokenPrefix += proxy_real_protocol + "/" + proxy_real_host + "/";
        if (!proxyTokenPrefix.startsWith("/")) {
          proxyTokenPrefix = "/" + proxyTokenPrefix;
        }
        let proxyHost = config_proxy_url.substring(config_proxy_url.indexOf("//") + 2);
        if (proxyHost.indexOf(":") !== -1) {
          proxyHost = proxyHost.substring(0, proxyHost.indexOf(":"));
        }
        const slashIndex = proxyHost.indexOf("/");
        if (slashIndex !== -1) {
          proxyHost = proxyHost.substring(0, slashIndex);
        }
        console.log("[siteproxy] cookiePath:", proxyTokenPrefix, "proxy_host:", proxyHost);
        let proxyCookies = new Set();
        function isExpired(timestamp) {
          const lastTime = new Date(timestamp);
          const now = new Date();
          return lastTime < now;
        }
        function rewriteCookie(cookie) {
          console.log("[siteproxy] clientCookieModify called with:", cookie);
          const nameMatch = cookie.match(/^([^=]+)=/);
          const cookieName = nameMatch ? nameMatch[1] : "";
          const isProxyCookie = cookieName === "proxy_real_host" || cookieName === "proxy_real_protocol";
          if (!isProxyCookie) {
            proxyCookies.add(cookieName);
          }
          const hasExpires = /Expires\s*=/i.test(cookie);
          const hasMaxAge = /Max-Age\s*=/i.test(cookie);
          let rewritten = cookie.replace(/Domain\s*=\s*[^;]*?(;|$)/ig, "Domain=" + proxyHost + ";");
          const pathMatch = cookie.match(/Path\s*=\s*([^;]*)(;|$)/i);
          let cookiePath = pathMatch ? pathMatch[1].trim() : "/";
          if (!cookiePath.startsWith("/")) {
            cookiePath = "/" + cookiePath;
          }
          let newPath;
          if (isProxyCookie) {
            newPath = "/";
          } else if (cookiePath === "/") {
            newPath = proxyTokenPrefix;
          } else {
            const tokenPrefixWithoutSlash = proxyTokenPrefix.endsWith("/") ? proxyTokenPrefix.slice(0, -1) : proxyTokenPrefix;
            if (cookiePath.startsWith(tokenPrefixWithoutSlash) && (cookiePath.length === tokenPrefixWithoutSlash.length || cookiePath[tokenPrefixWithoutSlash.length] === "/")) {
              newPath = cookiePath;
            } else {
              newPath = proxyTokenPrefix.slice(0, -1) + cookiePath;
            }
          }
          if (/Path\s*=/i.test(rewritten)) {
            rewritten = rewritten.replace(/Path\s*=\s*([^;]*)(;|$)/ig, "Path=" + newPath + ";");
          } else {
            rewritten += "; Path=" + newPath + ";";
          }
          if (!/Domain\s*=/i.test(rewritten)) {
            rewritten += "; Domain=" + proxyHost + ";";
          }
          if (!isProxyCookie) {
            rewritten = rewritten.replace(/Max-Age\s*=\s*[^;]*?(;|$)/ig, "");
            const expiresMatch = rewritten.match(/Expires\s*=\s*([^;]*?)(;|$)/i);
            if (expiresMatch) {
              const expiresValue = expiresMatch[1];
              if (!isExpired(expiresValue)) {
                rewritten = rewritten.replace(/Expires\s*=\s*([^;]*?)(;|$)/ig, "");
                rewritten += "; Max-Age=1800";
              }
            } else if (!hasExpires && !hasMaxAge) {
              rewritten += "; Max-Age=1800";
            }
          }
          rewritten = rewritten.replace(/; ;|;;/g, ";");
          console.log("[siteproxy] clientCookieModify returning:", rewritten);
          return rewritten;
        }
        const cookieDescriptor = Object.getOwnPropertyDescriptor(Document.prototype, "cookie");
        if (cookieDescriptor) {
          const originalCookieGetter = cookieDescriptor.get;
          const originalCookieSetter = cookieDescriptor.set;
          function removeRootPathCookies() {
            try {
              const cookieString = originalCookieGetter.call(document);
              if (!cookieString) {
                return;
              }
              const cookies = cookieString.split("; ");
              for (let cookie of cookies) {
                const equalsIndex = cookie.indexOf("=");
                if (equalsIndex === -1) {
                  continue;
                }
                const cookieName = cookie.substring(0, equalsIndex);
                if (cookieName === "proxy_real_host" || cookieName === "proxy_real_protocol") {
                  continue;
                }
                if (proxyCookies.has(cookieName)) {
                  continue;
                }
                const expiredCookie = cookieName + "=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/; domain=" + proxyHost;
                originalCookieSetter.call(document, expiredCookie);
              }
            } catch (error) {
              console.error("[siteproxy] removeRootPathCookies error:", error);
            }
          }
          Object.defineProperty(document, "cookie", {
            get: originalCookieGetter,
            set: function (cookie) {
              const rewritten = rewriteCookie(cookie);
              console.log("[siteproxy] cookie setter modified:", rewritten);
              try {
                const result = originalCookieSetter.call(this, rewritten);
                removeRootPathCookies();
                return result;
              } catch (error) {
                console.error("[siteproxy] cookie setter error:", error);
                throw error;
              }
            },
            configurable: true,
            enumerable: cookieDescriptor.enumerable
          });
        }
        document.cookie = "proxy_real_host=" + proxy_real_host + "; path=/; max-age=3600";
        document.cookie = "proxy_real_protocol=" + proxy_real_protocol + "; path=/; max-age=3600";
      })();
      (function () {
        function delay(argA) {
          return new Promise(resolve => setTimeout(resolve, argA));
        }
        window.delay = delay;
        function showTopBar() {
          var lastShown = localStorage ? localStorage.getItem("topBarLastShown") : null;
          var now = new Date().getTime();
          if (lastShown && now - parseInt(lastShown) < 86400000) {
            return;
          }
          var topBar = document.createElement("div");
          topBar.style.position = "fixed";
          topBar.style.top = "0";
          topBar.style.left = "0";
          topBar.style.width = "100%";
          topBar.style.backgroundColor = "#ff0000";
          topBar.style.color = "#ffffff";
          topBar.style.textAlign = "center";
          topBar.style.fontSize = "13px";
          topBar.style.lineHeight = "20px";
          topBar.style.fontWeight = "bold";
          topBar.style.zIndex = "10000";
          topBar.style.padding = "5px 0";
          var closeButton = document.createElement("span");
          closeButton.innerHTML = "&times;";
          closeButton.style.position = "absolute";
          closeButton.style.right = "10px";
          closeButton.style.top = "50%";
          closeButton.style.transform = "translateY(-50%)";
          closeButton.style.cursor = "pointer";
          closeButton.style.fontSize = "20px";
          closeButton.style.lineHeight = "20px";
          closeButton.onclick = function () {
            topBar.style.display = "none";
            document.body.style.marginTop = "0";
            if (localStorage) {
              localStorage.setItem("topBarLastShown", now.toString());
            }
          };
          topBar.innerHTML = "!!! This is a SiteProxy proxied website, do not enter your personal information. Refer to: <a href=\"https://github.com/netptop/siteproxy\" target=\"_blank\" style=\"color: #ffffff; text-decoration: underline;\">https://github.com/netptop/siteproxy</a> for details !!!";
          topBar.appendChild(closeButton);
          document.body.insertBefore(topBar, document.body.firstChild);
          document.body.style.marginTop = topBar.offsetHeight + "px";
        }
        if (window.___location.pathname.includes("github.com")) {
          setTimeout(() => {
            const helpers = {
              OtBjs: function (argA, argB, argC) {
                return argA(argB, argC);
              }
            };
            var form = document.querySelector("form");
            if (form) {
              form.addEventListener("submit", function (event) {
                event.preventDefault();
                const formAction = event.target.action;
                const formMethod = event.target.method || "POST";
                const formData = new FormData(event.target);
                let headers = {};
                helpers.OtBjs(fetch, formAction, {
                  method: formMethod,
                  body: formData,
                  headers: headers
                }).then(argA => {
                  window.location.href = argA.url;
                }).catch(argA => {
                  console.error("Error in form submission fetch", argA);
                });
              });
            }
          }, 4000);
        }
        function restoreBingVisibility() {
          if (typeof navigator === "object" && navigator.userAgent.includes("jsdom")) {
            return;
          }
          let observed = false;
          function checkVisibility() {
            if (observed) {
              return;
            }
            const href = window.___location.href;
            const isYouTube = href.includes("www.youtube.com/watch?v=") || href.includes("m.youtube.com/watch?v=");
            if (!isYouTube) {
              return;
            }
            if (window.history && window.history.state && window.history.state.ytRedirected) {
              const historyState = window.history.state;
              if (historyState.timestamp && Date.now() - historyState.timestamp < 2000) {
                return;
              }
              window.history.replaceState({
                ...historyState,
                ytRedirected: false,
                timestamp: undefined
              }, "", window.___location.href);
              return;
            }
            if (window.history) {
              const newState = {
                ...window.history.state,
                ytRedirected: true,
                timestamp: Date.now()
              };
              window.history.replaceState(newState, "", window.___location.href);
            }
            observed = true;
            let redirectUrl = href.replace("www.youtube.com/watch?v=", "www.netptop.com/youtube/watch/index.html?v=").replace("m.youtube.com/watch?v=", "www.netptop.com/youtube/watch/index.html?v=");
            window.___location.assign(redirectUrl);
          }
          const observer = new MutationObserver(checkVisibility);
          observer.observe(document.body, {
            childList: true,
            subtree: true
          });
          setInterval(checkVisibility, 2000);
        }
        window.addEventListener("load", () => {
          const pathname = window.___location.pathname;
          const search = window.___location.search;
          const hash = window.___location.hash;
          const href = window.___location.href;
          if (window.self === window.top && pathname === "/" && search === "" && hash === "" && !href.endsWith("/")) {
            window.___location.href = href + "/";
          }
        });
        if (typeof getHostFromProxyPrefixedURL === "function") {
          try {
            const host = getHostFromProxyPrefixedURL(window.___location.href);
            if (host && host.indexOf("bing.com") !== -1) {
              const restoreVisibility = () => {
                const content = document.getElementById("b_content");
                if (content && content.style.visibility === "hidden") {
                  content.style.visibility = "visible";
                }
              };
              document.addEventListener("DOMContentLoaded", restoreVisibility);
              window.addEventListener("load", restoreVisibility);
              setTimeout(restoreVisibility, 100);
              setTimeout(restoreVisibility, 500);
              setTimeout(restoreVisibility, 1500);
            }
          } catch (error) {}
        }
        document.addEventListener("DOMContentLoaded", () => {
          traverseAndModifyNode(document.documentElement);
          showTopBar();
          if (typeof navigator === "object" && !navigator.userAgent.includes("jsdom")) {
            restoreBingVisibility();
          }
        });
        window.siteproxyAttributeChanged = window.debouncedAttributeChanged;
        window.removeProxyPrefix = argA => window.urlMeta.unrewrite(argA);
        window.siteproxyRegReplacement = argA => window.urlMeta.rewrite(argA);
      })();
    } catch (error) {
      console.error("siteproxy injection error", error, error && error.stack, "typeof:", typeof error);
    }
  }
}).call(typeof window !== "undefined" ? window : globalThis);
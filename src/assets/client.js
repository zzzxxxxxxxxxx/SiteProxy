/*
 * Initially deobfuscated from siteproxy 2.7.11 (bundle.mjs) with Node 22.14.0,
 * webcrack 2.15.1, and a local string-array prepass.
 * This is reverse-engineered source, not the original source, and has been
 * modified since in this fork.
 * See the repository README.md for scope and limitations.
 */
(function () {
    if (!window.siteproxy_injected_flag) {
        window.siteproxy_injected_flag = true;
        try {
            console.log("[SiteProxy] Injected script start");
            if (window.siteproxyLog) {
                window.siteproxyLog("[SiteProxy] injected script starting");
            }
            window.addEventListener("popstate", function (event) {
                if (window.siteproxyLog) {
                    window.siteproxyLog("[SiteProxy] popstate", window.location.href);
                }
            });
            window.addEventListener("hashchange", function (event) {
                if (window.siteproxyLog) {
                    window.siteproxyLog("[SiteProxy] hashchange", event.newURL);
                }
            });
            window.___URL = window.URL;
            (function () {
                if (typeof Proxy === "undefined") {
                    window.Proxy = function (target, handler) {
                        console.warn("Proxy unsupported; falling back to direct overrides");
                        return target;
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
                window.removeProxyPrefix = (url) => window.urlMeta.unrewrite(url);
                function stripRepeatedPrefix(value, prefix) {
                    if (!prefix) {
                        return value;
                    }
                    while (value.startsWith(prefix) || value.startsWith("/" + prefix)) {
                        if (value.startsWith(prefix)) {
                            value = value.substring(prefix.length);
                        } else {
                            value = value.substring(prefix.length + 1);
                        }
                    }
                    return value;
                }
                function rewriteUrl(url, protocol, host) {
                    if (!url.startsWith(config_proxy_url)) {
                        return removeProxyPrefixFallback(url);
                    }
                    let path = url.replace(config_proxy_url, "").replace(new RegExp("^/+", ""), "");
                    path = stripRepeatedPrefix(path, "p");
                    let tokenPrefix = config_token_prefix ? config_token_prefix.substring(1) : "";
                    path = stripRepeatedPrefix(path, tokenPrefix);
                    path = path.replace(new RegExp("^/+", ""), "");
                    if (!path) {
                        return protocol + "://" + host + "/";
                    }
                    const protocolMatch = path.match(
                        new RegExp(
                            "^(http|https|ftp|file|data|javascript|mailto|tel|sms|ssh|vbscript|about|chrome|view-source|webcal|content)/",
                            "i"
                        )
                    );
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
                            const pathPart =
                                pathStart < rest.length
                                    ? "/" + rest.substring(pathStart).replace(new RegExp("^/+", ""), "")
                                    : "";
                            return scheme + "://" + hostPart + pathPart;
                        }
                    } else {
                        const rootPath = "/" + path.replace(new RegExp("^/+", ""), "");
                        return protocol + "://" + host + rootPath;
                    }
                }
                window.getRefererFromLocation = rewriteUrl;
                class URLMeta {
                    constructor(href = window.location.href, frameName = "") {
                        this.baseUrl = new URL(removeProxyPrefixFallback(href));
                        this.frameName = frameName;
                    }
                    refreshBaseUrl() {
                        this.baseUrl = new URL(removeProxyPrefixFallback(window.location.href));
                        return this.baseUrl;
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
                        this.refreshBaseUrl();
                        const value = input;
                        if (window.siteproxyLog) {
                            window.siteproxyLog("[URLMeta.rewrite] input:", input);
                        }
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
                            const authorityMatch = input.match(
                                new RegExp("^(?:https?:)?//([^/?#]+)", "i")
                            );
                            const portMatch =
                                authorityMatch &&
                                authorityMatch[1].match(new RegExp(":(\\d{1,5})$", ""));
                            let port = portMatch ? portMatch[1] : "";
                            let parsedUrl = new URL(input, this.baseUrl.href);
                            let proxyUrlHost = config_proxy_url.substring(config_proxy_url.indexOf("//") + 2);
                            if (proxyUrlHost.endsWith("/")) {
                                proxyUrlHost = proxyUrlHost.slice(0, -1);
                            }
                            const proxyPort = new URL(config_proxy_url).port;
                            if (
                                proxyPort &&
                                parsedUrl.hostname === proxy_real_host &&
                                parsedUrl.port === proxyPort
                            ) {
                                parsedUrl.port = "";
                                port = "";
                            }
                            if (parsedUrl.origin === window.location.origin || parsedUrl.host === proxyUrlHost) {
                                const tokenPrefix = config_token_prefix || "";
                                if (tokenPrefix && parsedUrl.pathname.startsWith(tokenPrefix)) {
                                    return value;
                                }
                                if (window.siteproxyLog) {
                                    window.siteproxyLog(
                                        "[URLMeta.rewrite] proxy origin missing token prefix",
                                        parsedUrl.href,
                                        tokenPrefix
                                    );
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
                            const targetPath = parsedUrl.pathname + parsedUrl.search + parsedUrl.hash;
                            const targetHostAndPath = targetHost + targetPath;
                            const proxiedUrl = proxy_url_prefix + targetProtocol + "/" + targetHostAndPath;
                            if (window.siteproxyLog) {
                                window.siteproxyLog("[URLMeta.rewrite] output:", proxiedUrl);
                            }
                            return proxiedUrl;
                        } catch (error) {
                            console.error("URL rewrite error:", error);
                            return rewriteUrlFallback(value);
                        }
                    }
                    isSpecialScheme(url) {
                        return [
                            "blob:",
                            "javascript:",
                            "mailto:",
                            "#",
                            "about:",
                            "chrome:",
                            "data:",
                            "ftp:",
                            "file:",
                            "tel:",
                            "sms:",
                            "view-source:",
                            "webcal:",
                            "content:",
                            "ssh:",
                            "vbscript:"
                        ].some((prefix) => url.startsWith(prefix));
                    }
                    unrewrite(input) {
                        try {
                            const originalValue = input;
                            if (input && typeof input === "object" && input.href && typeof input.href === "string") {
                                input = input.href;
                            } else if (input instanceof URL) {
                                input = input.href;
                            }
                            if (typeof input !== "string") {
                                return originalValue;
                            }
                            if (window.siteproxyLog) {
                                window.siteproxyLog("[URLMeta.unrewrite] input:", input);
                            }
                            if (!input.startsWith(proxy_url_prefix)) {
                                if (!/^[a-z][a-z0-9+.-]*:/i.test(input)) {
                                    return input;
                                }
                                try {
                                    const parsedUrl = new URL(input);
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
                                return input;
                            }
                            let url = input.replace(proxy_url_prefix, "");
                            let tokenPrefix = config_token_prefix ? config_token_prefix.substring(1) : "";
                            if (window.siteproxyLog) {
                                window.siteproxyLog(
                                    "[URLMeta.unrewrite] proxy_url_prefix:",
                                    proxy_url_prefix,
                                    "tokenShort:",
                                    tokenPrefix
                                );
                            }
                            url = stripRepeatedPrefix(url, tokenPrefix);
                            url = url.replace(new RegExp("^/+", ""), "");
                            if (window.siteproxyLog) {
                                window.siteproxyLog("[URLMeta.unrewrite] clean after stripping:", url);
                            }
                            if (!url) {
                                return proxy_real_protocol + "://" + proxy_real_host + "/";
                            }
                            const protocolMatch = url.match(
                                new RegExp(
                                    "^(http|https|ftp|file|data|javascript|mailto|tel|sms|ssh|vbscript|about|chrome|view-source|webcal|content)/",
                                    "i"
                                )
                            );
                            if (protocolMatch) {
                                const scheme = protocolMatch[1].toLowerCase();
                                const rest = url.substring(protocolMatch[0].length);
                                const absoluteUrl = scheme + "://" + rest;
                                try {
                                    const parsedUrl = new URL(absoluteUrl);
                                    if (parsedUrl.hostname === "localhost") {
                                        return input;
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
                                    const path =
                                        pathStart < rest.length
                                            ? "/" + rest.substring(pathStart).replace(new RegExp("^/+", ""), "")
                                            : "";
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
                            return removeProxyPrefixFallback(input);
                        }
                    }
                }
                window.urlMeta = new URLMeta();
                function getHostFromProxyPrefixedURL(url) {
                    return new URLMeta().unrewrite(url).split("/")[2] || proxy_real_host;
                }
                window.getHostFromProxyPrefixedURL = getHostFromProxyPrefixedURL;
                function getPathnameFromProxyPrefixedURL(url) {
                    if (!url || typeof url !== "string") {
                        return "/";
                    }
                    if (!url.startsWith(proxy_url_prefix)) {
                        return "/";
                    }
                    try {
                        const unrewritten = window.urlMeta.unrewrite(url);
                        if (unrewritten.startsWith(proxy_url_prefix)) {
                            return "/";
                        }
                        const parsedUrl = new URL(unrewritten);
                        return parsedUrl.pathname || "/";
                    } catch (error) {
                        console.error("getPathnameFromProxyPrefixedURL error:", error);
                        const rest = url.substring(proxy_url_prefix.length);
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
                function setProtocolFromProxyPrefixedURL(url, protocol) {
                    if (!url || typeof url !== "string") {
                        return url;
                    }
                    if (!url.startsWith(proxy_url_prefix)) {
                        return url;
                    }
                    try {
                        const unrewritten = window.urlMeta.unrewrite(url);
                        const parsedUrl = new URL(unrewritten);
                        if (protocol) {
                            if (protocol !== "http" && protocol !== "https") {
                                throw new Error("Invalid protocol: " + protocol);
                            }
                            parsedUrl.protocol = protocol + ":";
                        }
                        const host = parsedUrl.hostname + (parsedUrl.port ? ":" + parsedUrl.port : "");
                        const path = parsedUrl.pathname + parsedUrl.search + parsedUrl.hash;
                        return proxy_url_prefix + parsedUrl.protocol.replace(":", "") + "/" + host + path;
                    } catch (error) {
                        console.error("setProtocol error:", error);
                        const rest = url.substring(proxy_url_prefix.length);
                        const parts = rest.split("/");
                        if (parts.length >= 1) {
                            parts[0] = protocol || parts[0];
                            return proxy_url_prefix + parts.join("/");
                        }
                        return url;
                    }
                }
                window.setProtocolFromProxyPrefixedURL = setProtocolFromProxyPrefixedURL;
            })();
            (function () {
                var originalWindowOpen = window.open;
                window.open = new Proxy(originalWindowOpen, {
                    apply(callback, thisArg, args) {
                        try {
                            let [url, target, features] = args;
                            args[0] = window.urlMeta.rewrite(url);
                            return Reflect.apply(callback, thisArg, args);
                        } catch (error) {
                            console.error("window.open trap error:", error);
                            return originalWindowOpen.apply(thisArg, args);
                        }
                    }
                });
                var originalPushState = History.prototype.pushState;
                var originalReplaceState = History.prototype.replaceState;
                function historyUrl(url) {
                    if (url === undefined || url === null) {
                        return url;
                    }
                    return window.urlMeta.rewrite(url);
                }
                if (window.siteproxyLog) {
                    window.siteproxyLog("[SiteProxy] Overriding History.pushState/replaceState");
                }
                console.log("[SiteProxy] Overriding History.pushState/replaceState");
                if (window.self === window.top) {
                    History.prototype.pushState = function (state, title, url) {
                        try {
                            console.log("[SiteProxy] pushState called", url);
                            if (window.siteproxyLog) {
                                window.siteproxyLog("[pushState] original url:", url);
                            }
                            url = historyUrl(url);
                            if (window.siteproxyLog) {
                                window.siteproxyLog("[pushState] rewritten url:", url);
                            }
                            return originalPushState.call(this, state, title, url);
                        } catch (error) {
                            console.error("pushState trap error:", error);
                            return;
                        }
                    };
                    History.prototype.replaceState = function (state, title, url) {
                        try {
                            console.log("[SiteProxy] replaceState called", url);
                            if (window.siteproxyLog) {
                                window.siteproxyLog("[replaceState] original url:", url);
                            }
                            url = historyUrl(url);
                            if (window.siteproxyLog) {
                                window.siteproxyLog("[replaceState] rewritten url:", url);
                            }
                            return originalReplaceState.call(this, state, title, url);
                        } catch (error) {
                            console.error("replaceState trap error:", error);
                            return;
                        }
                    };
                }
                History.prototype.___pushState = originalPushState;
                History.prototype.___replaceState = originalReplaceState;
                const originalLocation = window.location;
                function isInvalidLocationValue(value) {
                    if (value == null) {
                        return true;
                    }
                    if (typeof value === "object" && !(value instanceof URL)) {
                        try {
                            return String(value) === "[object Object]";
                        } catch (error) {
                            return true;
                        }
                    }
                    if (
                        typeof value === "string" &&
                        (value === "[object Object]" || value === "undefined" || value === "null")
                    ) {
                        return true;
                    }
                    return false;
                }
                class LocationWrapper {
                    constructor(location) {
                        this.originalLocation = location;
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
                    reload(force = false) {
                        this.originalLocation.reload(force);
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
                        return window.urlMeta.unrewrite(this.originalLocation.href);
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
                    set pathname(value) {}
                    get host() {
                        return getHostFromProxyPrefixedURL(this.originalLocation.href);
                    }
                    set host(value) {}
                    get search() {
                        return this.originalLocation.search;
                    }
                    set search(value) {
                        this.originalLocation.search = value;
                    }
                    get hash() {
                        return this.originalLocation.hash;
                    }
                    set hash(value) {
                        this.originalLocation.hash = value;
                    }
                    get hostname() {
                        let host = getHostFromProxyPrefixedURL(this.originalLocation.href);
                        const colonIndex = host.indexOf(":");
                        if (colonIndex !== -1) {
                            host = host.substring(0, colonIndex);
                        }
                        return host;
                    }
                    set hostname(value) {}
                    get port() {
                        const host = getHostFromProxyPrefixedURL(this.originalLocation.href);
                        const colonIndex = host.indexOf(":");
                        let port = "";
                        if (colonIndex !== -1) {
                            port = host.substring(colonIndex + 1);
                        }
                        return port;
                    }
                    set port(value) {}
                }
                let locationWrapper = new LocationWrapper(originalLocation);
                if (window.siteproxyLog) {
                    window.siteproxyLog("[SiteProxy] Creating LocationWrapper and assigning to window.___location");
                }
                console.log("[SiteProxy] Creating LocationWrapper and assigning to window.___location");
                const proxiedLocation = new Proxy(locationWrapper, {
                    get(target, property) {
                        if (property in target) {
                            const value = target[property];
                            return typeof value === "function" ? value.bind(target) : value;
                        }
                        return originalLocation[property];
                    },
                    set(target, property, value) {
                        if (property in target) {
                            target[property] = value;
                        } else {
                            originalLocation[property] = value;
                        }
                        return true;
                    }
                });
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
                        return proxiedLocation;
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
                        return proxiedLocation;
                    },
                    configurable: true
                });
                const boundWindowFunctions = new Map();
                const proxiedWindow = new Proxy(window, {
                    get(target, property) {
                        if (property === "location") {
                            return proxiedLocation;
                        }
                        if (
                            property === "window" ||
                            property === "self" ||
                            property === "globalThis" ||
                            ((property === "top" || property === "parent") &&
                                window.self === window.top)
                        ) {
                            return proxiedWindow;
                        }
                        const value = Reflect.get(target, property, target);
                        if (typeof value !== "function") {
                            return value;
                        }
                        const preserveWindowConstructor =
                            "prototype" in value &&
                            (new RegExp("^[A-Z]", "").test(String(property)) ||
                                new RegExp("^[A-Z]", "").test(String(value.name || "")));
                        if (preserveWindowConstructor) {
                            return value;
                        }
                        if (!boundWindowFunctions.has(property)) {
                            boundWindowFunctions.set(property, value.bind(target));
                        }
                        return boundWindowFunctions.get(property);
                    },
                    set(target, property, value) {
                        return Reflect.set(target, property, value, target);
                    }
                });
                Object.defineProperty(document, "defaultView", {
                    get() {
                        return proxiedWindow;
                    },
                    configurable: true
                });
                Object.defineProperty(window, "___window", {
                    value: proxiedWindow,
                    configurable: true
                });
                Object.defineProperty(document, "URL", {
                    get() {
                        return window.___location.href;
                    },
                    set(value) {
                        window.___location.href = value;
                    },
                    configurable: true
                });
                try {
                    delete document.___domain;
                    Object.defineProperty(document, "___domain", {
                        get: function () {
                            return getHostFromProxyPrefixedURL(document.URL);
                        },
                        set: function (value) {},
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
                        set: function (value) {},
                        configurable: true
                    });
                } catch (documentDomainError) {
                    console.warn("Failed to define document.domain:", documentDomainError);
                }
                try {
                    delete navigator.___serviceWorker;
                    Object.defineProperty(navigator, "___serviceWorker", {
                        value: (() => {
                            const blockedError = new DOMException(
                                "Service worker registration blocked by proxy",
                                "NotAllowedError"
                            );
                            const neverPromise = new Promise((resolve, reject) => {});
                            neverPromise.catch(() => {});
                            const serviceWorkerStub = {
                                controller: null,
                                ready: neverPromise,
                                onmessage: null,
                                oncontrollerchange: null,
                                register: function (scriptURL, options) {
                                    return Promise.reject(blockedError);
                                },
                                getRegistrations: function () {
                                    return Promise.resolve([]);
                                },
                                addEventListener: function (eventType, listener, options) {},
                                removeEventListener: function (eventType, listener, options) {},
                                dispatchEvent: function (event) {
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
                            return Promise.reject(
                                new DOMException("requestStorageAccessFor blocked by proxy", "NotAllowedError")
                            );
                        },
                        writable: false,
                        configurable: true
                    });
                } catch (storageAccessError) {
                    console.warn("Failed to define document.___requestStorageAccessFor:", storageAccessError);
                }
                ["HTMLScriptElement", "HTMLImageElement", "HTMLIFrameElement"].forEach((elementName) => {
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
                        apply(callback, thisArg, args) {
                            try {
                                let [input, init] = args;
                                const referer = getRefererFromLocation(
                                    window.location.href,
                                    proxy_real_protocol,
                                    proxy_real_host
                                );
                                const headers = new Headers();
                                if (input instanceof Request) {
                                    input.headers.forEach((value, key) => headers.append(key, value));
                                }
                                if (init && init.headers) {
                                    new Headers(init.headers).forEach((value, key) => headers.set(key, value));
                                }
                                headers.set("siteproxy-target-protocol", proxy_real_protocol);
                                headers.set("siteproxy-target-host", proxy_real_host);
                                headers.set("siteproxy-real-referer", referer);
                                headers.set("siteproxy-window-location-pathname", window.___location.pathname);
                                let requestInput = input;
                                try {
                                    if (typeof input === "string") {
                                        requestInput = window.urlMeta.rewrite(input);
                                    } else if (input instanceof Request) {
                                        const combinedInit = init
                                            ? { ...init, headers: headers }
                                            : { headers: headers };
                                        const combinedRequest = new Request(input, combinedInit);
                                        const rewrittenUrl = window.urlMeta.rewrite(combinedRequest.url);
                                        const requestInit = {
                                            method: combinedRequest.method,
                                            headers: combinedRequest.headers,
                                            mode: combinedRequest.mode,
                                            credentials: combinedRequest.credentials,
                                            cache: combinedRequest.cache,
                                            redirect: combinedRequest.redirect,
                                            referrer: combinedRequest.referrer,
                                            referrerPolicy: combinedRequest.referrerPolicy,
                                            integrity: combinedRequest.integrity,
                                            keepalive: combinedRequest.keepalive,
                                            signal: combinedRequest.signal
                                        };
                                        if (combinedRequest.body) {
                                            return combinedRequest.arrayBuffer().then((body) => {
                                                return Reflect.apply(callback, thisArg, [
                                                    rewrittenUrl,
                                                    { ...requestInit, body: body }
                                                ]);
                                            });
                                        }
                                        return Reflect.apply(callback, thisArg, [rewrittenUrl, requestInit]);
                                    } else if (input instanceof URL) {
                                        requestInput = window.urlMeta.rewrite(input.href);
                                    }
                                } catch (error) {
                                    requestInput = input;
                                }
                                args[0] = requestInput;
                                if (init) {
                                    init.headers = headers;
                                } else {
                                    args[1] = {
                                        headers: headers
                                    };
                                }
                                return Reflect.apply(callback, thisArg, args);
                            } catch (error) {
                                console.error("fetch trap error:", error);
                                if (args[1]) {
                                    const headers = args[1].headers ? new Headers(args[1].headers) : new Headers();
                                    headers.set("siteproxy-target-protocol", proxy_real_protocol);
                                    headers.set("siteproxy-target-host", proxy_real_host);
                                    args[1].headers = headers;
                                } else {
                                    args[1] = {
                                        headers: new Headers()
                                    };
                                    args[1].headers.set("siteproxy-target-protocol", proxy_real_protocol);
                                    args[1].headers.set("siteproxy-target-host", proxy_real_host);
                                }
                                return Reflect.apply(callback, thisArg, args);
                            }
                        }
                    });
                }
                var originalXhrOpen = XMLHttpRequest.prototype.open;
                XMLHttpRequest.prototype.open = function (method, url, ...args) {
                    try {
                        url = window.urlMeta.rewrite(url);
                        originalXhrOpen.call(this, method, url, ...args);
                        this.setRequestHeader("siteproxy-target-protocol", proxy_real_protocol);
                        this.setRequestHeader("siteproxy-target-host", proxy_real_host);
                        const referer = getRefererFromLocation(
                            window.location.href,
                            proxy_real_protocol,
                            proxy_real_host
                        );
                        this.setRequestHeader("siteproxy-real-referer", referer);
                        this.setRequestHeader("siteproxy-window-location-pathname", window.___location.pathname);
                    } catch (error) {
                        console.error("XHR open trap error:", error);
                        originalXhrOpen.call(this, method, url, ...args);
                    }
                };
                if (typeof navigator.sendBeacon === "function") {
                    var originalSendBeacon = navigator.sendBeacon;
                    navigator.sendBeacon = function (url, ...data) {
                        try {
                            return originalSendBeacon.call(navigator, window.urlMeta.rewrite(String(url)), ...data);
                        } catch (error) {
                            console.error("sendBeacon trap error:", error);
                            return originalSendBeacon.call(navigator, url, ...data);
                        }
                    };
                }
                if (typeof window.EventSource === "function") {
                    var OriginalEventSource = window.EventSource;
                    window.EventSource = new Proxy(OriginalEventSource, {
                        construct(target, args) {
                            try {
                                args[0] = window.urlMeta.rewrite(String(args[0]));
                            } catch (error) {
                                console.error("EventSource trap error:", error);
                            }
                            return Reflect.construct(target, args);
                        }
                    });
                }
                function rewriteWebSocketTarget(value) {
                    let target;
                    try {
                        target = new URL(String(value), document.baseURI);
                    } catch (error) {
                        return null;
                    }
                    if (!/^(?:wss?|https?):$/.test(target.protocol)) {
                        return null;
                    }
                    target.hash = "";
                    const proxyUrl = new URL(proxy_url_prefix);
                    const tokenPrefix = config_token_prefix.endsWith("/")
                        ? config_token_prefix
                        : config_token_prefix + "/";
                    if (target.host === proxyUrl.host) {
                        const path = target.pathname.startsWith(tokenPrefix)
                            ? target.pathname.substring(tokenPrefix.length)
                            : target.pathname;
                        const match = path.match(/^(https?)\/([^/]+)(.*)$/i);
                        target = new URL(
                            (match ? match[1].toLowerCase() : proxy_real_protocol) +
                                "://" +
                                (match ? match[2] : proxy_real_host) +
                                (match ? match[3] || "/" : path) +
                                target.search
                        );
                    }
                    const isSecure = target.protocol === "wss:" || target.protocol === "https:";
                    const proxyTarget =
                        proxy_url_prefix.replace(/^http/, "ws") +
                        (isSecure ? "https/" : "http/") +
                        target.host +
                        target.pathname +
                        target.search +
                        (target.search ? "&" : "?") +
                        "siteproxy_ws_origin=" +
                        encodeURIComponent(proxy_real_protocol + "://" + proxy_real_host);
                    return {
                        url: proxyTarget,
                        targetUrl:
                            (isSecure ? "wss://" : "ws://") +
                            target.host +
                            target.pathname +
                            target.search
                    };
                }
                if (typeof window.WebSocket === "function") {
                    var OriginalWebSocket = window.WebSocket;
                    window.WebSocket = new Proxy(OriginalWebSocket, {
                        construct(target, args, newTarget) {
                            let rewritten = null;
                            try {
                                rewritten = rewriteWebSocketTarget(args[0]);
                            } catch (error) {
                                console.error("WebSocket trap error:", error);
                            }
                            if (!rewritten) {
                                return Reflect.construct(target, args, newTarget);
                            }
                            args[0] = rewritten.url;
                            const socket = Reflect.construct(target, args, newTarget);
                            try {
                                Object.defineProperty(socket, "url", {
                                    value: rewritten.targetUrl,
                                    configurable: true,
                                    enumerable: true
                                });
                            } catch (error) {
                                console.error("WebSocket url trap error:", error);
                            }
                            return socket;
                        }
                    });
                }
                if (typeof window.Worker === "function") {
                    var OriginalWorker = window.Worker;
                    window.Worker = new Proxy(OriginalWorker, {
                        construct(target, args) {
                            try {
                                args[0] = window.urlMeta.rewrite(String(args[0]));
                            } catch (error) {
                                console.error("Worker trap error:", error);
                            }
                            return Reflect.construct(target, args);
                        }
                    });
                }
                if (typeof window.SharedWorker === "function") {
                    var OriginalSharedWorker = window.SharedWorker;
                    window.SharedWorker = new Proxy(OriginalSharedWorker, {
                        construct(target, args) {
                            try {
                                args[0] = window.urlMeta.rewrite(String(args[0]));
                            } catch (error) {
                                console.error("SharedWorker trap error:", error);
                            }
                            return Reflect.construct(target, args);
                        }
                    });
                }
            })();
            (function () {
                if (!window.navigation || typeof window.navigation.addEventListener !== "function") {
                    return;
                }
                const guardedNavigations = [];
                let rewritingHistoryNavigation = false;
                window.navigation.addEventListener("navigate", (event) => {
                    try {
                        if (
                            !event.cancelable ||
                            event.downloadRequest ||
                            event.navigationType === "form_submit"
                        ) {
                            return;
                        }
                        const destination = new URL(event.destination.url);
                        const keepAsHistoryUpdate =
                            !event.userInitiated &&
                            !event.sourceElement &&
                            (event.destination.sameDocument || event.navigationType === "replace");
                        if (keepAsHistoryUpdate) {
                            if (destination.href.startsWith(proxy_url_prefix)) {
                                return;
                            }
                            if (rewritingHistoryNavigation) {
                                return;
                            }
                            const rewritten = window.urlMeta.rewrite(destination.href);
                            if (
                                rewritten !== window.location.href &&
                                rewritten.startsWith(proxy_url_prefix)
                            ) {
                                event.preventDefault();
                                event.stopImmediatePropagation();
                                const historyMethod =
                                    event.navigationType === "replace"
                                        ? History.prototype.___replaceState
                                        : History.prototype.___pushState;
                                rewritingHistoryNavigation = true;
                                try {
                                    historyMethod.call(
                                        window.history,
                                        window.history.state,
                                        "",
                                        rewritten
                                    );
                                } finally {
                                    rewritingHistoryNavigation = false;
                                }
                                return;
                            }
                        }
                        if (
                            (destination.protocol !== "http:" && destination.protocol !== "https:") ||
                            destination.href === window.location.href
                        ) {
                            return;
                        }
                        const tokenPrefix = config_token_prefix.endsWith("/")
                            ? config_token_prefix
                            : config_token_prefix + "/";
                        if (
                            destination.origin === window.location.origin &&
                            destination.pathname.startsWith(tokenPrefix)
                        ) {
                            return;
                        }
                        const now = Date.now();
                        while (guardedNavigations.length && now - guardedNavigations[0] > 10000) {
                            guardedNavigations.shift();
                        }
                        event.preventDefault();
                        if (guardedNavigations.length >= 4) {
                            console.warn("[SiteProxy] navigation loop guard stopped a redirect");
                            return;
                        }
                        guardedNavigations.push(now);
                        window.___location.href = destination.href;
                    } catch (error) {
                        console.error("Navigation guard error:", error);
                    }
                });
            })();
            (function () {
                const observedAttributes = [
                    "src",
                    "href",
                    "action",
                    "formaction",
                    "data-url",
                    "srcset",
                    "imagesrcset",
                    "data-src",
                    "poster",
                    "cite",
                    "manifest",
                    "style"
                ];
                const observerOptions = {
                    attributes: true,
                    childList: true,
                    subtree: true,
                    attributeFilter: observedAttributes
                };
                const rewriteStyleUrl = (value) =>
                    String(value).replace(
                        /url\(\s*(['"]?)([^)'"]+)\1\s*\)/gi,
                        (fullMatch, quote, url) => "url(" + quote + window.urlMeta.rewrite(url.trim()) + quote + ")"
                    );
                const srcsetAttributes = ["srcset", "imagesrcset"];
                const mapSrcset = (srcset, mapper) => {
                    const isBlank = (value) => value.trim() === "";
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
                        result += mapper(candidate) + trailingCommas;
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
                const rewriteSrcset = (srcset) =>
                    mapSrcset(srcset, (candidate) => window.urlMeta.rewrite(candidate));
                const unrewriteSrcset = (srcset) =>
                    mapSrcset(srcset, (candidate) => window.urlMeta.unrewrite(candidate));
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
                    return rewriteSrcset(String(value));
                };
                (function () {
                    const urlAttributes = [
                        "src",
                        "href",
                        "action",
                        "formaction",
                        "poster",
                        "data",
                        "cite",
                        "srcset",
                        "imagesrcset",
                        "data-src",
                        "manifest",
                        "style"
                    ];
                    const elementClasses = [
                        "HTMLElement",
                        "HTMLImageElement",
                        "HTMLAnchorElement",
                        "HTMLScriptElement",
                        "HTMLLinkElement",
                        "HTMLFormElement",
                        "HTMLSourceElement",
                        "HTMLVideoElement",
                        "HTMLObjectElement",
                        "HTMLQuoteElement",
                        "HTMLModElement",
                        "HTMLAreaElement",
                        "HTMLAudioElement",
                        "HTMLBaseElement",
                        "HTMLButtonElement",
                        "HTMLEmbedElement",
                        "HTMLInputElement",
                        "HTMLTrackElement"
                    ];
                    const getPropertyDescriptor = (prototype, property) => {
                        let current = prototype;
                        while (current) {
                            const descriptor = Object.getOwnPropertyDescriptor(current, property);
                            if (descriptor) {
                                return descriptor;
                            }
                            current = Object.getPrototypeOf(current);
                        }
                        return null;
                    };
                    elementClasses.forEach((className) => {
                        const prototype = window[className] ? window[className].prototype : null;
                        if (!prototype) {
                            return;
                        }
                        urlAttributes.forEach((attribute) => {
                            const property = attribute === "formaction" ? "formAction" : attribute;
                            const descriptor = getPropertyDescriptor(prototype, property);
                            if (descriptor && descriptor.set) {
                                Object.defineProperty(prototype, property, {
                                    set(value) {
                                        const rewritten = rewriteAttributeValue(attribute, value);
                                        return descriptor.set.call(this, rewritten);
                                    },
                                    get() {
                                        const value = descriptor.get.call(this);
                                        if (
                                            typeof value === "string" &&
                                            srcsetAttributes.indexOf(attribute) !== -1
                                        ) {
                                            return unrewriteSrcset(value);
                                        }
                                        if (
                                            typeof value === "string" &&
                                            attribute !== "style" &&
                                            attribute !== "srcset"
                                        ) {
                                            return window.urlMeta.unrewrite(value);
                                        }
                                        return value;
                                    },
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
                    let timer;
                    return (...args) => {
                        clearTimeout(timer);
                        timer = setTimeout(() => fn(...args), delay);
                    };
                }
                var originalSetAttribute = Element.prototype.setAttribute;
                var originalGetAttribute = Element.prototype.getAttribute;
                var originalRemoveAttribute = Element.prototype.removeAttribute;
                const ignoredIntegrityValues = new WeakMap();
                const isIntegrityResource = (element) => {
                    const tagName = element && element.tagName
                        ? String(element.tagName).toLowerCase()
                        : "";
                    return tagName === "script" || tagName === "link";
                };
                const discardIntegrityAttribute = (element, value) => {
                    if (!isIntegrityResource(element)) {
                        return;
                    }
                    ignoredIntegrityValues.set(element, String(value == null ? "" : value));
                    if (element.hasAttribute("integrity")) {
                        originalRemoveAttribute.call(element, "integrity");
                    }
                };
                Element.prototype.removeAttribute = new Proxy(originalRemoveAttribute, {
                    apply(callback, thisArg, args) {
                        if (String(args[0]).toLowerCase() === "integrity") {
                            ignoredIntegrityValues.delete(thisArg);
                        }
                        return Reflect.apply(callback, thisArg, args);
                    }
                });
                ["HTMLScriptElement", "HTMLLinkElement"].forEach((elementName) => {
                    const prototype = window[elementName] ? window[elementName].prototype : null;
                    const descriptor = prototype
                        ? Object.getOwnPropertyDescriptor(prototype, "integrity")
                        : null;
                    if (!descriptor || !descriptor.set) {
                        return;
                    }
                    Object.defineProperty(prototype, "integrity", {
                        get() {
                            const ignoredValue = ignoredIntegrityValues.get(this);
                            return ignoredValue === undefined
                                ? descriptor.get.call(this)
                                : ignoredValue;
                        },
                        set(value) {
                            discardIntegrityAttribute(this, value);
                        },
                        configurable: true,
                        enumerable: descriptor.enumerable
                    });
                });
                Element.prototype.getAttribute = function (attribute) {
                    const value = originalGetAttribute.call(this, attribute);
                    const lowerAttribute = String(attribute).toLowerCase();
                    if (lowerAttribute === "integrity" && isIntegrityResource(this)) {
                        const ignoredValue = ignoredIntegrityValues.get(this);
                        if (ignoredValue !== undefined) {
                            return ignoredValue;
                        }
                    }
                    if (
                        typeof value === "string" &&
                        observedAttributes.includes(lowerAttribute) &&
                        lowerAttribute !== "style"
                    ) {
                        if (srcsetAttributes.indexOf(lowerAttribute) !== -1) {
                            return unrewriteSrcset(value);
                        }
                        const wasProxyUrl = value.startsWith(proxy_url_prefix);
                        const unrewritten = window.urlMeta.unrewrite(value);
                        if (wasProxyUrl) {
                            try {
                                const targetUrl = new URL(unrewritten);
                                const targetOrigin =
                                    proxy_real_protocol + "://" + proxy_real_host;
                                if (targetUrl.origin === targetOrigin) {
                                    return (
                                        targetUrl.pathname +
                                        targetUrl.search +
                                        targetUrl.hash
                                    );
                                }
                            } catch {
                                // Preserve the unrewritten value for non-URL attributes.
                            }
                        }
                        return unrewritten;
                    }
                    return value;
                };
                Element.prototype.setAttribute = new Proxy(originalSetAttribute, {
                    apply(callback, thisArg, args) {
                        const attribute = args[0];
                        const attributeName = String(attribute).toLowerCase();
                        let value = args[1];
                        if (attributeName === "integrity" && isIntegrityResource(thisArg)) {
                            discardIntegrityAttribute(thisArg, value);
                            return;
                        }
                        if (observedAttributes.includes(attributeName) && value) {
                            try {
                                value = rewriteAttributeValue(attributeName, value);
                            } catch (error) {
                                console.error("setAttribute rewrite error:", error);
                            }
                            if (
                                thisArg.tagName &&
                                thisArg.tagName.toLowerCase() === "script" &&
                                thisArg.hasAttribute("integrity")
                            ) {
                                thisArg.removeAttribute("integrity");
                            }
                        }
                        args[1] = value;
                        try {
                            return Reflect.apply(callback, thisArg, args);
                        } catch (error) {
                            if (error && error.name === "InvalidCharacterError") {
                                return;
                            }
                            throw error;
                        }
                    }
                });
                const stripIntegrityFromTag = (tag) =>
                    tag.replace(
                        /\s+integrity\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi,
                        ""
                    );
                const stripIntegrityAttributesFromMarkup = (value) => {
                    if (typeof value !== "string") {
                        return value;
                    }
                    return value.replace(/<(?:script|link)\b[^>]*>/gi, stripIntegrityFromTag);
                };
                var innerHtmlDescriptor = Object.getOwnPropertyDescriptor(Element.prototype, "innerHTML");
                if (innerHtmlDescriptor && innerHtmlDescriptor.set) {
                    Object.defineProperty(Element.prototype, "innerHTML", {
                        set: function (value) {
                            innerHtmlDescriptor.set.call(
                                this,
                                stripIntegrityAttributesFromMarkup(value)
                            );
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
                        set: function (value) {
                            outerHtmlDescriptor.set.call(
                                this,
                                stripIntegrityAttributesFromMarkup(value)
                            );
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
                    container.innerHTML = stripIntegrityAttributesFromMarkup(html);
                    traverseAndModifyNode(container);
                    var rewrittenHtml = container.innerHTML;
                    return originalInsertAdjacentHTML.call(this, position, rewrittenHtml);
                };
                if (window.DOMParser) {
                    var originalParseFromString = DOMParser.prototype.parseFromString;
                    DOMParser.prototype.parseFromString = function (markup, type) {
                        return originalParseFromString.call(
                            this,
                            /html/i.test(String(type))
                                ? stripIntegrityAttributesFromMarkup(markup)
                                : markup,
                            type
                        );
                    };
                }
                ["write", "writeln"].forEach((methodName) => {
                    var originalDocumentWrite = Document.prototype[methodName];
                    if (!originalDocumentWrite) {
                        return;
                    }
                    Document.prototype[methodName] = new Proxy(originalDocumentWrite, {
                        apply(callback, thisArg, args) {
                            return Reflect.apply(
                                callback,
                                thisArg,
                                args.map(stripIntegrityAttributesFromMarkup)
                            );
                        }
                    });
                });
                function createObserver(callback) {
                    return debounce((mutations, observer) => {
                        observer.disconnect();
                        try {
                            const traversedNodes = new Set();
                            mutations.forEach((mutation) => {
                                if (
                                    mutation.type === "attributes" &&
                                    observedAttributes.includes(mutation.attributeName)
                                ) {
                                    let attributeValue = mutation.target.getAttribute(mutation.attributeName);
                                    let rewrittenValue = rewriteAttributeValue(
                                        mutation.attributeName,
                                        attributeValue
                                    );
                                    if (rewrittenValue !== attributeValue) {
                                        mutation.target.setAttribute(
                                            mutation.attributeName,
                                            rewrittenValue
                                        );
                                    }
                                    if (
                                        mutation.attributeName === "src" &&
                                        mutation.target.tagName.toLowerCase() === "script"
                                    ) {
                                        mutation.target.removeAttribute("integrity");
                                    }
                                } else if (mutation.type === "childList") {
                                    mutation.addedNodes.forEach((node) =>
                                        traverseAndModifyNode(node, traversedNodes)
                                    );
                                }
                            });
                        } catch (error) {
                            console.error("DOM observer rewrite error:", error);
                        } finally {
                            observer.observe(callback, observerOptions);
                        }
                    }, 10);
                }
                window.debouncedAttributeChanged = createObserver(document.documentElement);
                const iframeLoadListeners = new WeakSet();
                const observedIframeDocuments = new WeakSet();
                function traverseAndModifyNode(node, traversedNodes) {
                    traversedNodes = traversedNodes || new Set();
                    if (traversedNodes.has(node)) {
                        return;
                    }
                    traversedNodes.add(node);
                    node.childNodes.forEach((child) => traverseAndModifyNode(child, traversedNodes));
                    if (node.nodeType === Node.ELEMENT_NODE) {
                        observedAttributes.forEach((attribute) => {
                            if (node.hasAttribute(attribute)) {
                                let value = node.getAttribute(attribute);
                                let rewritten = rewriteAttributeValue(attribute, value);
                                if (rewritten !== value) {
                                    node.setAttribute(attribute, rewritten);
                                }
                                if (attribute === "src" && node.tagName.toLowerCase() === "script") {
                                    node.removeAttribute("integrity");
                                }
                            }
                        });
                    }
                    if (
                        node.tagName &&
                        node.tagName.toLowerCase() === "iframe" &&
                        !iframeLoadListeners.has(node)
                    ) {
                        iframeLoadListeners.add(node);
                        node.addEventListener("load", () => {
                            if (
                                node.contentDocument &&
                                !observedIframeDocuments.has(node.contentDocument)
                            ) {
                                observedIframeDocuments.add(node.contentDocument);
                                traverseAndModifyNode(node.contentDocument);
                                if (node.contentDocument.documentElement) {
                                    let observer = new MutationObserver(
                                        createObserver(node.contentDocument.documentElement)
                                    );
                                    observer.observe(node.contentDocument.documentElement, observerOptions);
                                }
                            }
                        });
                    }
                    if (node.tagName && node.tagName.toLowerCase() === "iframe") {
                        const contentDocument = node.contentDocument;
                        if (contentDocument && !observedIframeDocuments.has(contentDocument)) {
                            observedIframeDocuments.add(contentDocument);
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
                console.log("[SiteProxy] Service Worker section starting");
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
                    const serviceWorkerPrefix = config_token_prefix.endsWith("/")
                        ? config_token_prefix
                        : config_token_prefix + "/";
                    const serviceWorkerPath = serviceWorkerPrefix + "siteproxy_service_worker.js";
                    const serviceWorkerUrl = serviceWorkerPath + "?v=50";
                    navigator.serviceWorker
                        .getRegistrations()
                        .then(function (registrations) {
                            registrations.forEach(function (registration) {
                                let registrationScope = "";
                                try {
                                    registrationScope = new URL(registration.scope).pathname;
                                } catch (error) {
                                    return;
                                }
                                const isProxyWorker =
                                    registration.active &&
                                    registration.active.scriptURL.indexOf("siteproxy_service_worker.js") !== -1;
                                if (isProxyWorker && registrationScope !== serviceWorkerPrefix) {
                                    registration.unregister().catch(function (error) {
                                        console.warn("Failed to unregister stale proxy service worker:", error);
                                    });
                                }
                            });
                            return navigator.serviceWorker.register(serviceWorkerUrl, {
                                scope: serviceWorkerPrefix
                            });
                        })
                        .then(function (registration) {
                            window.proxy_worker_registration = registration;
                            if (registration.waiting) {
                                registration.waiting.postMessage({ type: "SKIP_WAITING" });
                            }
                            postCurrentLocation();
                        })
                        .catch(function (error) {
                            console.error("siteproxy_service_worker registration failed:", error);
                        });
                    navigator.serviceWorker.addEventListener("controllerchange", postCurrentLocation);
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
                console.log("[SiteProxy] cookiePath:", proxyTokenPrefix, "proxy_host:", proxyHost);
                let proxyCookies = new Set();
                function isExpired(timestamp) {
                    const lastTime = new Date(timestamp);
                    const now = new Date();
                    return lastTime < now;
                }
                function rewriteCookie(cookie) {
                    console.log("[SiteProxy] clientCookieModify called with:", cookie);
                    const nameMatch = cookie.match(/^([^=]+)=/);
                    const cookieName = nameMatch ? nameMatch[1] : "";
                    const isProxyCookie = /^(?:proxy_real_|siteproxy_|__siteproxy_)/i.test(cookieName.trim());
                    if (isProxyCookie) {
                        return "";
                    }
                    if (!isProxyCookie) {
                        proxyCookies.add(cookieName);
                    }
                    const maxAgeMatch = cookie.match(/Max-Age\s*=\s*(-?\d+)/i);
                    const expiresMatchOriginal = cookie.match(/Expires\s*=\s*([^;]*?)(;|$)/i);
                    const isDeletion =
                        (maxAgeMatch && Number(maxAgeMatch[1]) <= 0) ||
                        (expiresMatchOriginal && isExpired(expiresMatchOriginal[1]));
                    let rewritten = cookie.replace(/Domain\s*=\s*[^;]*?(;|$)/gi, "Domain=" + proxyHost + ";");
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
                        const tokenPrefixWithoutSlash = proxyTokenPrefix.endsWith("/")
                            ? proxyTokenPrefix.slice(0, -1)
                            : proxyTokenPrefix;
                        if (
                            cookiePath.startsWith(tokenPrefixWithoutSlash) &&
                            (cookiePath.length === tokenPrefixWithoutSlash.length ||
                                cookiePath[tokenPrefixWithoutSlash.length] === "/")
                        ) {
                            newPath = cookiePath;
                        } else {
                            newPath = proxyTokenPrefix.slice(0, -1) + cookiePath;
                        }
                    }
                    if (/Path\s*=/i.test(rewritten)) {
                        rewritten = rewritten.replace(/Path\s*=\s*([^;]*)(;|$)/gi, "Path=" + newPath + ";");
                    } else {
                        rewritten += "; Path=" + newPath + ";";
                    }
                    if (!/Domain\s*=/i.test(rewritten)) {
                        rewritten += "; Domain=" + proxyHost + ";";
                    }
                    if (!isProxyCookie) {
                        rewritten = rewritten.replace(/Max-Age\s*=\s*[^;]*?(;|$)/gi, "");
                        rewritten = rewritten.replace(/Expires\s*=\s*([^;]*?)(;|$)/gi, "");
                        if (isDeletion) {
                            rewritten += "; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT";
                        } else {
                            rewritten += "; Max-Age=1800";
                        }
                    }
                    rewritten = rewritten.replace(/; ;|;;/g, ";");
                    console.log("[SiteProxy] clientCookieModify returning:", rewritten);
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
                                const expiredCookie =
                                    cookieName +
                                    "=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/; domain=" +
                                    proxyHost;
                                originalCookieSetter.call(document, expiredCookie);
                            }
                        } catch (error) {
                            console.error("[SiteProxy] removeRootPathCookies error:", error);
                        }
                    }
                    Object.defineProperty(document, "cookie", {
                        get: originalCookieGetter,
                        set: function (cookie) {
                            const rewritten = rewriteCookie(cookie);
                            console.log("[SiteProxy] cookie setter modified:", rewritten);
                            if (!rewritten) {
                                return;
                            }
                            try {
                                const result = originalCookieSetter.call(this, rewritten);
                                removeRootPathCookies();
                                return result;
                            } catch (error) {
                                console.error("[SiteProxy] cookie setter error:", error);
                                throw error;
                            }
                        },
                        configurable: true,
                        enumerable: cookieDescriptor.enumerable
                    });
                }
            })();
            (function () {
                function delay(milliseconds) {
                    return new Promise((resolve) => setTimeout(resolve, milliseconds));
                }
                window.delay = delay;
                function readLocalStorage(key) {
                    try {
                        return typeof localStorage === "undefined"
                            ? null
                            : localStorage.getItem(key);
                    } catch (error) {
                        return null;
                    }
                }
                function writeLocalStorage(key, value) {
                    try {
                        if (typeof localStorage !== "undefined") {
                            localStorage.setItem(key, value);
                        }
                    } catch (error) {
                        // Storage may be unavailable in sandboxed documents.
                    }
                }
                function showTopBar() {
                    var lastShown = readLocalStorage("topBarLastShown");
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
                        writeLocalStorage("topBarLastShown", now.toString());
                    };
                    topBar.innerHTML =
                        '!!! This is a SiteProxy proxied website, do not enter your personal information. Refer to: <a href="https://github.com/netptop/siteproxy" target="_blank" style="color: #ffffff; text-decoration: underline;">https://github.com/netptop/siteproxy</a> for details !!!';
                    topBar.appendChild(closeButton);
                    document.body.insertBefore(topBar, document.body.firstChild);
                    document.body.style.marginTop = topBar.offsetHeight + "px";
                }
                window.addEventListener("load", () => {
                    const pathname = window.___location.pathname;
                    const search = window.___location.search;
                    const hash = window.___location.hash;
                    const href = window.___location.href;
                    if (
                        window.self === window.top &&
                        pathname === "/" &&
                        search === "" &&
                        hash === "" &&
                        !href.endsWith("/")
                    ) {
                        window.___location.href = href + "/";
                    }
                });
                document.addEventListener("DOMContentLoaded", () => {
                    traverseAndModifyNode(document.documentElement);
                    showTopBar();
                });
                window.siteproxyAttributeChanged = window.debouncedAttributeChanged;
                window.removeProxyPrefix = (url) => window.urlMeta.unrewrite(url);
                window.siteproxyRegReplacement = (url) => window.urlMeta.rewrite(url);
            })();
        } catch (error) {
            console.error("siteproxy injection error", error, error && error.stack, "typeof:", typeof error);
        }
    }
}).call(typeof window !== "undefined" ? window : globalThis);

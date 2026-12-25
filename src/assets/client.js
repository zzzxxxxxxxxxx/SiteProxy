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
                        const documentBase =
                            typeof document !== "undefined" &&
                            document.baseURI &&
                            new RegExp("^https?://", "i").test(document.baseURI)
                                ? document.baseURI
                                : window.location.href;
                        this.baseUrl = new URL(removeProxyPrefixFallback(documentBase));
                        return this.baseUrl;
                    }
                    rewrite(input) {
                        const originalValue = input;
                        if (input && typeof input === "object" && input.href && typeof input.href === "string") {
                            input = input.href;
                        } else if (input instanceof URL) {
                            input = input.href;
                        } else if (
                            typeof TrustedScriptURL !== "undefined" &&
                            input instanceof TrustedScriptURL
                        ) {
                            input = String(input);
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
            // COOKIE_JAR_START
            (function () {
                window.cookieInterceptionRan = true;
                let tokenCookiePath = config_token_prefix;
                if (!tokenCookiePath.startsWith("/")) {
                    tokenCookiePath = "/" + tokenCookiePath;
                }
                if (!tokenCookiePath.endsWith("/")) {
                    tokenCookiePath += "/";
                }
                let targetPathPrefix =
                    tokenCookiePath + proxy_real_protocol + "/" + proxy_real_host + "/";
                const storedCookiePrefix = "siteproxy_c1_";
                const sameSiteCodes = { Strict: "S", Lax: "L", None: "N" };
                const sameSiteValues = { S: "Strict", L: "Lax", N: "None" };
                const twoLevelSuffixes = new Set(["co.uk", "com.cn", "com.au", "co.jp", "co.kr", "com.br"]);
                const cookieDescriptor = Object.getOwnPropertyDescriptor(Document.prototype, "cookie");
                if (!cookieDescriptor) {
                    return;
                }
                const originalCookieGetter = cookieDescriptor.get;
                const originalCookieSetter = cookieDescriptor.set;
                let nativeCookieStore = null;
                try {
                    nativeCookieStore = window.cookieStore;
                } catch (error) {
                    nativeCookieStore = null;
                }
                const useNativeCookieEvents = Boolean(
                    nativeCookieStore &&
                    typeof nativeCookieStore.addEventListener === "function"
                );
                function currentTargetPath() {
                    const pathname = window.location.pathname || "/";
                    if (pathname.startsWith(targetPathPrefix)) {
                        const rest = pathname.slice(targetPathPrefix.length);
                        return rest ? "/" + rest : "/";
                    }
                    if (pathname === targetPathPrefix.slice(0, -1)) {
                        return "/";
                    }
                    return "/";
                }
                function currentTargetUrl() {
                    return new URL(proxy_real_protocol + "://" + proxy_real_host + currentTargetPath());
                }
                function base64UrlEncode(text) {
                    const bytes = new TextEncoder().encode(String(text));
                    let binary = "";
                    for (const byte of bytes) {
                        binary += String.fromCharCode(byte);
                    }
                    return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
                }
                function base64UrlDecode(text) {
                    const input = String(text);
                    if (!/^[A-Za-z0-9_-]*$/.test(input)) {
                        return null;
                    }
                    const remainder = input.length % 4;
                    if (remainder === 1) {
                        return null;
                    }
                    const padded =
                        input.replace(/-/g, "+").replace(/_/g, "/") +
                        (remainder === 2 ? "==" : remainder === 3 ? "=" : "");
                    try {
                        const binary = atob(padded);
                        const bytes = new Uint8Array(binary.length);
                        for (let index = 0; index < binary.length; index += 1) {
                            bytes[index] = binary.charCodeAt(index);
                        }
                        return new TextDecoder().decode(bytes);
                    } catch (error) {
                        return null;
                    }
                }
                function encodeStoredCookieIdentity(name, domain, path) {
                    return storedCookiePrefix + base64UrlEncode(name + "\u0000" + domain + "\u0000" + path);
                }
                function decodeStoredCookieIdentity(storedName) {
                    if (!String(storedName).startsWith(storedCookiePrefix)) {
                        return null;
                    }
                    const decoded = base64UrlDecode(String(storedName).slice(storedCookiePrefix.length));
                    if (decoded === null) {
                        return null;
                    }
                    const parts = decoded.split("\u0000");
                    if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) {
                        return null;
                    }
                    return {
                        name: parts[0],
                        domain: parts[1],
                        path: parts[2]
                    };
                }
                function encodeStoredCookieValue(cookie, creationTime) {
                    let metadata =
                        "1" +
                        (cookie.hostOnly ? "1" : "0") +
                        (cookie.secure ? "1" : "0") +
                        (sameSiteCodes[cookie.sameSite] || "L") +
                        Number(creationTime).toString(36);
                    if (typeof cookie.expiresAt === "number" && Number.isFinite(cookie.expiresAt)) {
                        metadata += "." + cookie.expiresAt.toString(36);
                    }
                    return metadata + "!" + cookie.value;
                }
                function decodeStoredCookieValue(storedValue) {
                    const value = String(storedValue);
                    const separator = value.indexOf("!");
                    if (separator <= 0) {
                        return null;
                    }
                    const metadataParts = value.slice(0, separator).split(".");
                    if (metadataParts.length > 2) {
                        return null;
                    }
                    const metadata = metadataParts[0];
                    if (metadata.length < 5 || metadata[0] !== "1") {
                        return null;
                    }
                    const hostOnly = metadata[1] === "1";
                    const secure = metadata[2] === "1";
                    const sameSite = sameSiteValues[metadata[3]];
                    const creation = parseInt(metadata.slice(4), 36);
                    if (!sameSite || Number.isNaN(creation)) {
                        return null;
                    }
                    let expiresAt = null;
                    if (metadataParts.length === 2) {
                        if (!/^-?[0-9a-z]+$/i.test(metadataParts[1])) {
                            return null;
                        }
                        const parsedExpiresAt = parseInt(metadataParts[1], 36);
                        if (Number.isNaN(parsedExpiresAt)) {
                            return null;
                        }
                        expiresAt = parsedExpiresAt;
                    }
                    return {
                        hostOnly: hostOnly,
                        secure: secure,
                        sameSite: sameSite,
                        creation: creation,
                        expiresAt: expiresAt,
                        value: value.slice(separator + 1)
                    };
                }
                function defaultCookiePath(pathname) {
                    const path = String(pathname || "/");
                    if (path === "" || path[0] !== "/") {
                        return "/";
                    }
                    const lastSlash = path.lastIndexOf("/");
                    if (lastSlash <= 0) {
                        return "/";
                    }
                    return path.slice(0, lastSlash);
                }
                function cookiePathMatches(requestPath, cookiePath) {
                    const path = String(requestPath || "/");
                    const scope = String(cookiePath || "/");
                    if (path === scope) {
                        return true;
                    }
                    if (!path.startsWith(scope)) {
                        return false;
                    }
                    if (scope.endsWith("/")) {
                        return true;
                    }
                    return path[scope.length] === "/";
                }
                function isIpHostname(hostname) {
                    const host = String(hostname || "").replace(/^\[|\]$/g, "");
                    return /^\d{1,3}(?:\.\d{1,3}){3}$/.test(host) || host.includes(":");
                }
                function isPublicSuffixDomain(domain) {
                    const value = String(domain || "").toLowerCase();
                    if (!value.includes(".")) {
                        return true;
                    }
                    const labels = value.split(".").filter(Boolean);
                    const lastTwo = labels.slice(-2).join(".");
                    return labels.length === 2 && twoLevelSuffixes.has(lastTwo);
                }
                function hostnameMatchesCookieDomain(hostname, domain, hostOnly) {
                    const host = String(hostname || "").toLowerCase();
                    const value = String(domain || "").toLowerCase();
                    if (host === value) {
                        return true;
                    }
                    if (hostOnly || isIpHostname(host)) {
                        return false;
                    }
                    return host.endsWith("." + value);
                }
                function normalizeSameSite(value) {
                    const normalized = String(value || "").trim().toLowerCase();
                    if (normalized === "strict") {
                        return "Strict";
                    }
                    if (normalized === "none") {
                        return "None";
                    }
                    return "Lax";
                }
                function unquoteAttribute(value) {
                    const text = String(value || "").trim();
                    if (text.length >= 2 && text[0] === '"' && text[text.length - 1] === '"') {
                        return text.slice(1, -1);
                    }
                    return text;
                }
                function parseCookieForCurrentTarget(cookieString) {
                    const targetUrl = currentTargetUrl();
                    const now = Date.now();
                    const parts = String(cookieString).split(";");
                    const first = parts.shift();
                    if (!first) {
                        return null;
                    }
                    const equalsIndex = first.indexOf("=");
                    if (equalsIndex <= 0) {
                        return null;
                    }
                    const name = first.slice(0, equalsIndex).trim();
                    const value = first.slice(equalsIndex + 1).trim();
                    if (!name || !/^[!#$%&'*+\-.^_\x60|~0-9A-Za-z]+$/.test(name)) {
                        return null;
                    }
                    let domainAttribute = "";
                    let pathAttribute = "";
                    let maxAge = null;
                    let expiresRaw = null;
                    let expiresAt = null;
                    let secure = false;
                    let sameSite = "Lax";
                    for (const part of parts) {
                        const trimmed = part.trim();
                        if (!trimmed) {
                            continue;
                        }
                        const attributeEquals = trimmed.indexOf("=");
                        const key = (
                            attributeEquals === -1 ? trimmed : trimmed.slice(0, attributeEquals)
                        )
                            .trim()
                            .toLowerCase();
                        const rawValue =
                            attributeEquals === -1 ? "" : trimmed.slice(attributeEquals + 1).trim();
                        const attributeValue = unquoteAttribute(rawValue);
                        if (key === "domain") {
                            domainAttribute = attributeValue;
                        } else if (key === "path") {
                            pathAttribute = attributeValue;
                        } else if (key === "max-age") {
                            if (/^-?\d+$/.test(attributeValue)) {
                                maxAge = Number(attributeValue);
                            }
                        } else if (key === "expires") {
                            const parsed = Date.parse(attributeValue);
                            if (!Number.isNaN(parsed)) {
                                expiresAt = parsed;
                                expiresRaw = attributeValue;
                            }
                        } else if (key === "secure") {
                            secure = true;
                        } else if (key === "samesite") {
                            sameSite = normalizeSameSite(attributeValue);
                        }
                    }
                    if (secure && targetUrl.protocol !== "https:") {
                        return null;
                    }
                    const hostname = targetUrl.hostname.toLowerCase();
                    let domain = hostname;
                    let hostOnly = true;
                    if (domainAttribute) {
                        const normalizedDomain = domainAttribute.toLowerCase().replace(/^\.+/, "");
                        if (normalizedDomain) {
                            if (!hostnameMatchesCookieDomain(hostname, normalizedDomain, false)) {
                                return null;
                            }
                            if (
                                normalizedDomain !== hostname &&
                                isPublicSuffixDomain(normalizedDomain)
                            ) {
                                return null;
                            }
                            domain = normalizedDomain;
                            hostOnly = false;
                        }
                    }
                    const path = pathAttribute.startsWith("/")
                        ? pathAttribute
                        : defaultCookiePath(targetUrl.pathname);
                    if (name.startsWith("__Secure-") && !secure) {
                        return null;
                    }
                    if (
                        name.startsWith("__Host-") &&
                        (!secure || !hostOnly || path !== "/" || domainAttribute)
                    ) {
                        return null;
                    }
                    let effectiveExpiresAt = null;
                    if (maxAge !== null) {
                        effectiveExpiresAt = now + maxAge * 1000;
                    } else if (expiresAt !== null) {
                        effectiveExpiresAt = expiresAt;
                    }
                    const deletion = effectiveExpiresAt !== null && effectiveExpiresAt <= now;
                    return {
                        name: name,
                        value: value,
                        domain: domain,
                        hostOnly: hostOnly,
                        path: path,
                        secure: secure,
                        sameSite: sameSite,
                        maxAge: maxAge,
                        expires: expiresRaw,
                        expiresAt: effectiveExpiresAt,
                        deletion: deletion
                    };
                }
                function findStoredCreation(rawCookieHeader, storedName) {
                    for (const part of String(rawCookieHeader || "").split(";")) {
                        const equalsIndex = part.indexOf("=");
                        if (equalsIndex === -1) {
                            continue;
                        }
                        if (part.slice(0, equalsIndex).trim() !== storedName) {
                            continue;
                        }
                        const decoded = decodeStoredCookieValue(part.slice(equalsIndex + 1).trim());
                        if (decoded) {
                            return decoded.creation;
                        }
                    }
                    return null;
                }
                function readCookieItems(targetUrl) {
                    const rawCookieHeader = originalCookieGetter.call(document) || "";
                    targetUrl = targetUrl || currentTargetUrl();
                    const hostname = targetUrl.hostname.toLowerCase();
                    const targetPath = targetUrl.pathname || "/";
                    const targetIsHttps = targetUrl.protocol === "https:";
                    const matches = [];
                    let sequence = 0;
                    for (const part of rawCookieHeader.split(";")) {
                        const equalsIndex = part.indexOf("=");
                        if (equalsIndex === -1) {
                            continue;
                        }
                        const cookieName = part.slice(0, equalsIndex).trim();
                        const cookieValue = part.slice(equalsIndex + 1).trim();
                        if (!cookieName) {
                            continue;
                        }
                        if (cookieName.startsWith(storedCookiePrefix)) {
                            const identity = decodeStoredCookieIdentity(cookieName);
                            const stored = decodeStoredCookieValue(cookieValue);
                            if (!identity || !stored) {
                                continue;
                            }
                            if (
                                !hostnameMatchesCookieDomain(
                                    hostname,
                                    identity.domain,
                                    stored.hostOnly
                                )
                            ) {
                                continue;
                            }
                            if (!cookiePathMatches(targetPath, identity.path)) {
                                continue;
                            }
                            if (stored.secure && !targetIsHttps) {
                                continue;
                            }
                            matches.push({
                                name: identity.name,
                                value: stored.value,
                                pathLength: identity.path.length,
                                creation: stored.creation,
                                sequence: sequence++,
                                domain: identity.domain,
                                path: identity.path,
                                hostOnly: stored.hostOnly,
                                secure: stored.secure,
                                sameSite: stored.sameSite,
                                expiresAt: stored.expiresAt
                            });
                            continue;
                        }
                        if (cookieName.startsWith("siteproxy_h_")) {
                            matches.push({
                                name: "__Host-" + cookieName.slice("siteproxy_h_".length),
                                value: cookieValue,
                                pathLength: 0,
                                creation: 0,
                                sequence: sequence++,
                                domain: hostname,
                                path: "/",
                                hostOnly: true,
                                secure: targetIsHttps,
                                sameSite: "Lax",
                                expiresAt: null
                            });
                            continue;
                        }
                        if (/^(?:proxy_real_|siteproxy_|__siteproxy_)/i.test(cookieName)) {
                            continue;
                        }
                        matches.push({
                            name: cookieName,
                            value: cookieValue,
                            pathLength: 0,
                            creation: 0,
                            sequence: sequence++,
                            domain: hostname,
                            path: "/",
                            hostOnly: true,
                            secure: targetIsHttps,
                            sameSite: "Lax",
                            expiresAt: null
                        });
                    }
                    matches.sort((left, right) => {
                        return (
                            right.pathLength - left.pathLength ||
                            left.creation - right.creation ||
                            left.sequence - right.sequence
                        );
                    });
                    return matches;
                }
                function readMatchingCookies() {
                    return readCookieItems(currentTargetUrl());
                }
                function toCookieStoreItem(cookie) {
                    return {
                        name: cookie.name,
                        value: cookie.value,
                        domain: cookie.domain,
                        path: cookie.path,
                        expires: cookie.expiresAt,
                        secure: cookie.secure,
                        sameSite: String(cookie.sameSite || "Lax").toLowerCase(),
                        partitioned: false
                    };
                }
                function cookieStoreTargetUrl(urlValue) {
                    const base = currentTargetUrl();
                    if (urlValue === undefined || urlValue === null || urlValue === "") {
                        return base;
                    }
                    try {
                        const resolved = new URL(String(urlValue), base);
                        if (resolved.origin !== base.origin) {
                            return null;
                        }
                        return resolved;
                    } catch (error) {
                        return null;
                    }
                }
                function cookieStoreQuery(options) {
                    let name = "";
                    let urlValue;
                    if (typeof options === "string") {
                        name = options;
                    } else if (options && typeof options === "object") {
                        if (options.name !== undefined && options.name !== null) {
                            name = String(options.name);
                        }
                        urlValue = options.url;
                    }
                    return {
                        name: name,
                        targetUrl: cookieStoreTargetUrl(urlValue)
                    };
                }
                function cookieStoreCookieString(options, value, hasValue) {
                    if (typeof options === "string") {
                        if (!hasValue) {
                            return "";
                        }
                        return (
                            options +
                            "=" +
                            (value === undefined || value === null ? "" : String(value)) +
                            "; Path=/"
                        );
                    }
                    if (!options || typeof options !== "object" || !options.name) {
                        return "";
                    }
                    let result =
                        String(options.name) +
                        "=" +
                        (options.value === undefined || options.value === null
                            ? ""
                            : String(options.value));
                    if (options.domain) {
                        result += "; Domain=" + String(options.domain);
                    }
                    result += "; Path=" + (options.path ? String(options.path) : "/");
                    if (options.expires !== undefined && options.expires !== null) {
                        const expires =
                            options.expires instanceof Date
                                ? options.expires
                                : new Date(Number(options.expires));
                        if (!Number.isNaN(expires.getTime())) {
                            result += "; Expires=" + expires.toUTCString();
                        }
                    }
                    if (options.maxAge !== undefined && options.maxAge !== null) {
                        result += "; Max-Age=" + Math.floor(Number(options.maxAge));
                    }
                    if (options.secure) {
                        result += "; Secure";
                    }
                    if (options.sameSite) {
                        result += "; SameSite=" + String(options.sameSite);
                    }
                    return result;
                }
                function cookieStoreDeleteString(options) {
                    let name = "";
                    if (typeof options === "string") {
                        name = options;
                    } else if (options && typeof options === "object" && options.name) {
                        name = String(options.name);
                    }
                    if (!name) {
                        return "";
                    }
                    let result =
                        name + "=; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT";
                    if (options && typeof options === "object") {
                        if (options.domain) {
                            result += "; Domain=" + String(options.domain);
                        }
                        result += "; Path=" + (options.path ? String(options.path) : "/");
                        if (options.secure) {
                            result += "; Secure";
                        }
                        if (options.sameSite) {
                            result += "; SameSite=" + String(options.sameSite);
                        }
                    } else {
                        result += "; Path=/";
                    }
                    return result;
                }
                const cookieChangeListeners = [];
                function cookieChangeItem(cookie) {
                    return {
                        name: cookie.name,
                        value: cookie.value,
                        domain: cookie.domain,
                        path: cookie.path,
                        expires: cookie.expiresAt,
                        secure: cookie.secure,
                        sameSite: String(cookie.sameSite || "Lax").toLowerCase(),
                        partitioned: false
                    };
                }
                function createCookieChangeEvent(changed, deleted) {
                    let event = null;
                    try {
                        if (typeof Event === "function") {
                            event = new Event("change");
                        }
                    } catch (error) {
                        event = null;
                    }
                    if (!event) {
                        return {
                            type: "change",
                            bubbles: false,
                            cancelable: false,
                            changed: changed,
                            deleted: deleted
                        };
                    }
                    try {
                        Object.defineProperty(event, "changed", {
                            value: changed,
                            enumerable: true
                        });
                        Object.defineProperty(event, "deleted", {
                            value: deleted,
                            enumerable: true
                        });
                    } catch (error) {
                        event.changed = changed;
                        event.deleted = deleted;
                    }
                    return event;
                }
                function reportCookieChangeError(error) {
                    if (typeof reportError === "function") {
                        reportError(error);
                    } else if (typeof setTimeout === "function") {
                        setTimeout(function () {
                            throw error;
                        }, 0);
                    }
                }
                function invokeCookieChangeListener(listener, event) {
                    try {
                        if (typeof listener === "function") {
                            listener.call(siteproxyCookieStore, event);
                        } else if (listener && typeof listener.handleEvent === "function") {
                            listener.handleEvent(event);
                        }
                    } catch (error) {
                        reportCookieChangeError(error);
                    }
                }
                function dispatchCookieChangeEvent(event) {
                    if (!event || event.type !== "change") {
                        return true;
                    }
                    const handler = siteproxyCookieStore.onchange;
                    if (typeof handler === "function") {
                        invokeCookieChangeListener(handler, event);
                    }
                    const listeners = cookieChangeListeners.slice();
                    for (const entry of listeners) {
                        if (entry.once) {
                            removeCookieChangeListener("change", entry.listener);
                        }
                        invokeCookieChangeListener(entry.listener, event);
                    }
                    return true;
                }
                function dispatchCookieChange(changed, deleted) {
                    if (!changed.length && !deleted.length) {
                        return;
                    }
                    dispatchCookieChangeEvent(createCookieChangeEvent(changed, deleted));
                }
                function addCookieChangeListener(type, listener, options) {
                    if (String(type || "").toLowerCase() !== "change" || !listener) {
                        return;
                    }
                    if (cookieChangeListeners.some(function (entry) {
                        return entry.listener === listener;
                    })) {
                        return;
                    }
                    cookieChangeListeners.push({
                        listener: listener,
                        once: Boolean(options && typeof options === "object" && options.once)
                    });
                }
                function removeCookieChangeListener(type, listener) {
                    if (String(type || "").toLowerCase() !== "change") {
                        return;
                    }
                    for (let index = cookieChangeListeners.length - 1; index >= 0; index -= 1) {
                        if (cookieChangeListeners[index].listener === listener) {
                            cookieChangeListeners.splice(index, 1);
                        }
                    }
                }
                function nativeCookieChangeItem(rawCookie, deleted) {
                    const rawName = String((rawCookie && rawCookie.name) || "");
                    if (!rawName.startsWith(storedCookiePrefix)) {
                        return null;
                    }
                    const identity = decodeStoredCookieIdentity(rawName);
                    if (!identity) {
                        return null;
                    }
                    const stored = decodeStoredCookieValue(
                        rawCookie && rawCookie.value !== undefined ? rawCookie.value : ""
                    );
                    const targetUrl = currentTargetUrl();
                    const hostname = targetUrl.hostname.toLowerCase();
                    if (stored) {
                        if (
                            !hostnameMatchesCookieDomain(
                                hostname,
                                identity.domain,
                                stored.hostOnly
                            )
                        ) {
                            return null;
                        }
                        if (!cookiePathMatches(targetUrl.pathname || "/", identity.path)) {
                            return null;
                        }
                        if (stored.secure && targetUrl.protocol !== "https:") {
                            return null;
                        }
                        if (deleted) {
                            return { name: identity.name };
                        }
                        return {
                            name: identity.name,
                            value: stored.value,
                            domain: identity.domain,
                            path: identity.path,
                            expires: stored.expiresAt,
                            secure: stored.secure,
                            sameSite: String(stored.sameSite || "Lax").toLowerCase(),
                            partitioned: false
                        };
                    }
                    if (!deleted) {
                        return null;
                    }
                    if (!hostnameMatchesCookieDomain(hostname, identity.domain, false)) {
                        return null;
                    }
                    if (!cookiePathMatches(targetUrl.pathname || "/", identity.path)) {
                        return null;
                    }
                    return { name: identity.name };
                }
                function handleNativeCookieChange(event) {
                    if (!event) {
                        return;
                    }
                    const changed = [];
                    const deleted = [];
                    for (const cookie of event.changed || []) {
                        const item = nativeCookieChangeItem(cookie, false);
                        if (item) {
                            changed.push(item);
                        }
                    }
                    for (const cookie of event.deleted || []) {
                        const item = nativeCookieChangeItem(cookie, true);
                        if (item) {
                            deleted.push(item);
                        }
                    }
                    if (changed.length || deleted.length) {
                        dispatchCookieChangeEvent(createCookieChangeEvent(changed, deleted));
                    }
                }
                function writeStoredCookie(cookieString) {
                    const parsed = parseCookieForCurrentTarget(cookieString);
                    if (!parsed) {
                        return;
                    }
                    const storedName = encodeStoredCookieIdentity(
                        parsed.name,
                        parsed.domain,
                        parsed.path
                    );
                    const existingCreation = findStoredCreation(
                        originalCookieGetter.call(document) || "",
                        storedName
                    );
                    const creationTime = existingCreation === null ? Date.now() : existingCreation;
                    let output =
                        storedName +
                        "=" +
                        encodeStoredCookieValue(parsed, creationTime) +
                        "; Path=" +
                        tokenCookiePath;
                    if (parsed.deletion) {
                        output += "; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT";
                    } else if (parsed.maxAge !== null) {
                        output += "; Max-Age=" + Math.floor(parsed.maxAge);
                    } else if (parsed.expires) {
                        output += "; Expires=" + parsed.expires;
                    }
                    if (window.location.protocol === "https:") {
                        output += "; Secure";
                    }
                    if (
                        parsed.sameSite === "None" &&
                        window.location.protocol === "https:"
                    ) {
                        output += "; SameSite=None";
                    } else {
                        output += "; SameSite=Lax";
                    }
                    originalCookieSetter.call(document, output);
                    if (!useNativeCookieEvents) {
                        const changeItem = cookieChangeItem(parsed);
                        if (parsed.deletion) {
                            dispatchCookieChange([], [changeItem]);
                        } else {
                            dispatchCookieChange([changeItem], []);
                        }
                    }
                }
                const siteproxyCookieStore = {
                    onchange: null,
                    get: function (options) {
                        const query = cookieStoreQuery(options);
                        if (!query.targetUrl) {
                            return Promise.resolve(undefined);
                        }
                        const items = readCookieItems(query.targetUrl).filter(function (cookie) {
                            return !query.name || cookie.name === query.name;
                        });
                        return Promise.resolve(
                            items[0] ? toCookieStoreItem(items[0]) : undefined
                        );
                    },
                    getAll: function (options) {
                        const query = cookieStoreQuery(options);
                        if (!query.targetUrl) {
                            return Promise.resolve([]);
                        }
                        const items = readCookieItems(query.targetUrl).filter(function (cookie) {
                            return !query.name || cookie.name === query.name;
                        });
                        return Promise.resolve(items.map(toCookieStoreItem));
                    },
                    set: function (options, value) {
                        try {
                            const cookieString = cookieStoreCookieString(
                                options,
                                value,
                                arguments.length > 1
                            );
                            if (cookieString) {
                                writeStoredCookie(cookieString);
                            }
                        } catch (error) {
                            // Invalid CookieStore options are ignored like the native API.
                        }
                        return Promise.resolve();
                    },
                    delete: function (options) {
                        try {
                            const cookieString = cookieStoreDeleteString(options);
                            if (cookieString) {
                                writeStoredCookie(cookieString);
                            }
                        } catch (error) {
                            // Invalid CookieStore options are ignored like the native API.
                        }
                        return Promise.resolve();
                    },
                    addEventListener: function (type, listener, options) {
                        addCookieChangeListener(type, listener, options);
                    },
                    removeEventListener: function (type, listener) {
                        removeCookieChangeListener(type, listener);
                    },
                    dispatchEvent: function (event) {
                        return dispatchCookieChangeEvent(event);
                    }
                };
                if (useNativeCookieEvents) {
                    nativeCookieStore.addEventListener("change", handleNativeCookieChange);
                }
                try {
                    Object.defineProperty(window, "cookieStore", {
                        get: function () {
                            return siteproxyCookieStore;
                        },
                        configurable: true,
                        enumerable: true
                    });
                } catch (error) {
                    if (
                        typeof window.CookieStore === "function" &&
                        window.CookieStore.prototype
                    ) {
                        window.CookieStore.prototype.get = siteproxyCookieStore.get;
                        window.CookieStore.prototype.getAll = siteproxyCookieStore.getAll;
                        window.CookieStore.prototype.set = siteproxyCookieStore.set;
                        window.CookieStore.prototype.delete = siteproxyCookieStore.delete;
                    }
                }
                Object.defineProperty(document, "cookie", {
                    get: function () {
                        return readMatchingCookies()
                            .map(function (cookie) {
                                return cookie.name + "=" + cookie.value;
                            })
                            .join("; ");
                    },
                    set: function (cookie) {
                        writeStoredCookie(String(cookie));
                    },
                    configurable: true,
                    enumerable: cookieDescriptor.enumerable
                });
            })();
            // COOKIE_JAR_END
            // STORAGE_ISOLATION_START
            function installStorageIsolation(targetWindow, targetProtocol, targetHost) {
                if (
                    typeof Storage === "undefined" ||
                    typeof Proxy === "undefined" ||
                    !targetProtocol ||
                    !targetHost
                ) {
                    return null;
                }
                var storagePrototype = Storage.prototype;
                var lengthDescriptor = Object.getOwnPropertyDescriptor(storagePrototype, "length");
                var originalGetItem = storagePrototype.getItem;
                var originalSetItem = storagePrototype.setItem;
                var originalRemoveItem = storagePrototype.removeItem;
                var originalClear = storagePrototype.clear;
                var originalKey = storagePrototype.key;
                if (
                    !lengthDescriptor ||
                    typeof lengthDescriptor.get !== "function" ||
                    typeof originalGetItem !== "function" ||
                    typeof originalSetItem !== "function" ||
                    typeof originalRemoveItem !== "function" ||
                    typeof originalClear !== "function" ||
                    typeof originalKey !== "function"
                ) {
                    return null;
                }
                var nativeLocalStorage;
                var nativeSessionStorage;
                try {
                    nativeLocalStorage = targetWindow.localStorage;
                    nativeSessionStorage = targetWindow.sessionStorage;
                } catch (error) {
                    return null;
                }
                if (!nativeLocalStorage || !nativeSessionStorage) {
                    return null;
                }
                var targetIdentity = encodeURIComponent(
                    String(targetProtocol).toLowerCase() +
                        "://" +
                        String(targetHost).toLowerCase()
                );
                var keyPrefix = "__siteproxy_storage__:" + targetIdentity + ":";
                var storageInfo = new WeakMap();
                var storageBuiltins = new Set();
                for (
                    var prototype = storagePrototype;
                    prototype;
                    prototype = Object.getPrototypeOf(prototype)
                ) {
                    Object.getOwnPropertyNames(prototype).forEach((name) => {
                        storageBuiltins.add(name);
                    });
                }
                function physicalKey(key) {
                    return keyPrefix + String(key);
                }
                function listedKeys(nativeStorage) {
                    var keys = [];
                    var total = lengthDescriptor.get.call(nativeStorage);
                    for (var index = 0; index < total; index++) {
                        var storedKey = originalKey.call(nativeStorage, index);
                        if (typeof storedKey === "string" && storedKey.indexOf(keyPrefix) === 0) {
                            keys.push(storedKey.substring(keyPrefix.length));
                        }
                    }
                    return keys;
                }
                function matchingStorage(value) {
                    return storageInfo.get(value) || null;
                }
                function createStorageProxy(nativeStorage) {
                    var info = {
                        native: nativeStorage,
                        prefix: keyPrefix,
                        proxy: null
                    };
                    storageInfo.set(nativeStorage, info);
                    var proxy = new Proxy(nativeStorage, {
                        get: function (target, property, receiver) {
                            if (typeof property === "symbol") {
                                return Reflect.get(target, property, receiver);
                            }
                            if (property === "length") {
                                return listedKeys(target).length;
                            }
                            if (storageBuiltins.has(property)) {
                                return Reflect.get(target, property, receiver);
                            }
                            var value = originalGetItem.call(target, physicalKey(property));
                            return value === null ? undefined : value;
                        },
                        set: function (target, property, value) {
                            if (typeof property === "symbol" || storageBuiltins.has(property)) {
                                return Reflect.set(target, property, value);
                            }
                            originalSetItem.call(target, physicalKey(property), String(value));
                            return true;
                        },
                        has: function (target, property) {
                            if (typeof property === "symbol" || storageBuiltins.has(property)) {
                                return property in target;
                            }
                            return originalGetItem.call(target, physicalKey(property)) !== null;
                        },
                        deleteProperty: function (target, property) {
                            if (typeof property === "symbol" || storageBuiltins.has(property)) {
                                return Reflect.deleteProperty(target, property);
                            }
                            originalRemoveItem.call(target, physicalKey(property));
                            return true;
                        },
                        ownKeys: function (target) {
                            var keys = listedKeys(target);
                            Reflect.ownKeys(target).forEach((key) => {
                                var descriptor = Object.getOwnPropertyDescriptor(target, key);
                                if (descriptor && !descriptor.configurable && !keys.includes(key)) {
                                    keys.push(key);
                                }
                            });
                            return keys;
                        },
                        getOwnPropertyDescriptor: function (target, property) {
                            if (typeof property === "string" && !storageBuiltins.has(property)) {
                                var value = originalGetItem.call(target, physicalKey(property));
                                if (value !== null) {
                                    return {
                                        value: value,
                                        writable: true,
                                        enumerable: true,
                                        configurable: true
                                    };
                                }
                                var targetDescriptor = Object.getOwnPropertyDescriptor(target, property);
                                if (targetDescriptor && !targetDescriptor.configurable) {
                                    return targetDescriptor;
                                }
                                return undefined;
                            }
                            return Object.getOwnPropertyDescriptor(target, property);
                        },
                        defineProperty: function (target, property, descriptor) {
                            if (typeof property !== "string" || storageBuiltins.has(property)) {
                                return Reflect.defineProperty(target, property, descriptor);
                            }
                            if ("get" in descriptor || "set" in descriptor) {
                                return false;
                            }
                            originalSetItem.call(
                                target,
                                physicalKey(property),
                                "value" in descriptor ? String(descriptor.value) : "undefined"
                            );
                            return true;
                        }
                    });
                    info.proxy = proxy;
                    storageInfo.set(proxy, info);
                    return proxy;
                }
                function namespacedGetItem(key) {
                    var info = matchingStorage(this);
                    if (!info) {
                        return originalGetItem.call(this, key);
                    }
                    return originalGetItem.call(info.native, physicalKey(key));
                }
                function namespacedSetItem(key, value) {
                    var info = matchingStorage(this);
                    if (!info) {
                        return originalSetItem.call(this, key, value);
                    }
                    return originalSetItem.call(info.native, physicalKey(key), value);
                }
                function namespacedRemoveItem(key) {
                    var info = matchingStorage(this);
                    if (!info) {
                        return originalRemoveItem.call(this, key);
                    }
                    return originalRemoveItem.call(info.native, physicalKey(key));
                }
                function namespacedClear() {
                    var info = matchingStorage(this);
                    if (!info) {
                        return originalClear.call(this);
                    }
                    var keys = listedKeys(info.native);
                    for (var index = 0; index < keys.length; index++) {
                        originalRemoveItem.call(info.native, physicalKey(keys[index]));
                    }
                }
                function namespacedKey(index) {
                    var info = matchingStorage(this);
                    if (!info) {
                        return originalKey.call(this, index);
                    }
                    var numericIndex = Number(index);
                    if (!Number.isFinite(numericIndex)) {
                        return null;
                    }
                    numericIndex = Math.floor(numericIndex);
                    var keys = listedKeys(info.native);
                    if (numericIndex < 0 || numericIndex >= keys.length) {
                        return null;
                    }
                    return keys[numericIndex];
                }
                function namespacedLength() {
                    var info = matchingStorage(this);
                    if (!info) {
                        return lengthDescriptor.get.call(this);
                    }
                    return listedKeys(info.native).length;
                }
                function replaceStorageMethod(name, value) {
                    var descriptor = Object.getOwnPropertyDescriptor(storagePrototype, name);
                    if (!descriptor) {
                        return;
                    }
                    Object.defineProperty(storagePrototype, name, {
                        value: value,
                        writable: descriptor.writable !== false,
                        enumerable: descriptor.enumerable,
                        configurable: true
                    });
                }
                replaceStorageMethod("getItem", namespacedGetItem);
                replaceStorageMethod("setItem", namespacedSetItem);
                replaceStorageMethod("removeItem", namespacedRemoveItem);
                replaceStorageMethod("clear", namespacedClear);
                replaceStorageMethod("key", namespacedKey);
                Object.defineProperty(storagePrototype, "length", {
                    get: namespacedLength,
                    enumerable: lengthDescriptor.enumerable,
                    configurable: true
                });
                var localStorageProxy = createStorageProxy(nativeLocalStorage);
                var sessionStorageProxy = createStorageProxy(nativeSessionStorage);
                function lockWindowStorage(name, proxy) {
                    try {
                        Object.defineProperty(targetWindow, name, {
                            value: proxy,
                            configurable: false,
                            enumerable: true,
                            writable: false
                        });
                    } catch (error) {
                        console.error("[SiteProxy] storage override failed:", error);
                    }
                }
                lockWindowStorage("localStorage", localStorageProxy);
                lockWindowStorage("sessionStorage", sessionStorageProxy);
                function handleStorageEvent(event) {
                    try {
                        if (!event || typeof event.key !== "string") {
                            if (event) {
                                event.stopImmediatePropagation();
                            }
                            return;
                        }
                        var info = matchingStorage(event.storageArea);
                        if (!info || info.prefix !== keyPrefix) {
                            if (info) {
                                event.stopImmediatePropagation();
                            }
                            return;
                        }
                        if (event.key.indexOf(keyPrefix) !== 0) {
                            event.stopImmediatePropagation();
                            return;
                        }
                        Object.defineProperty(event, "key", {
                            value: event.key.substring(keyPrefix.length),
                            configurable: true
                        });
                        Object.defineProperty(event, "storageArea", {
                            value: info.proxy,
                            configurable: true
                        });
                    } catch (error) {
                        try {
                            event.stopImmediatePropagation();
                        } catch (ignored) {
                            // Ignore events that cannot be isolated.
                        }
                    }
                }
                if (typeof targetWindow.addEventListener === "function") {
                    targetWindow.addEventListener("storage", handleStorageEvent, true);
                }
                return {
                    read: function (key) {
                        try {
                            return originalGetItem.call(nativeLocalStorage, key);
                        } catch (error) {
                            return null;
                        }
                    },
                    write: function (key, value) {
                        try {
                            originalSetItem.call(nativeLocalStorage, key, value);
                        } catch (error) {
                            // Ignore unavailable storage.
                        }
                    }
                };
            }
            var siteproxyInternalStorage = installStorageIsolation(
                window,
                proxy_real_protocol,
                proxy_real_host
            );
            // STORAGE_ISOLATION_END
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
                // POST_MESSAGE_SHIM_START
                (function () {
                    const siteproxyLogicalOrigin = proxy_real_protocol + "://" + proxy_real_host;
                    const symbolFor = (name, fallback) =>
                        typeof Symbol === "function" && typeof Symbol.for === "function"
                            ? Symbol.for(name)
                            : fallback;
                    const siteproxyMessageOriginKey = symbolFor(
                        "siteproxy.targetOrigin",
                        "___siteproxy_target_origin"
                    );
                    const siteproxyMessageRealmKey = symbolFor(
                        "siteproxy.postMessageRealm",
                        "___siteproxy_post_message_realm"
                    );
                    const siteproxyMessageHintKey = symbolFor(
                        "siteproxy.postMessageHint",
                        "___siteproxy_post_message_hint"
                    );
                    try {
                        Object.defineProperty(window, siteproxyMessageOriginKey, {
                            value: siteproxyLogicalOrigin,
                            configurable: true
                        });
                    } catch (error) {}
                    const originalPostMessageDescriptor = Object.getOwnPropertyDescriptor(
                        window,
                        "postMessage"
                    );
                    const originalWindowPostMessage = window.postMessage;
                    if (typeof originalWindowPostMessage !== "function") {
                        return;
                    }
                    const actualProxyOrigin = window.location.origin;
                    let postMessageImplementation = originalWindowPostMessage;
                    const recipientLogicalOrigin = (recipient) => {
                        if (
                            !recipient ||
                            (typeof recipient !== "object" && typeof recipient !== "function")
                        ) {
                            return null;
                        }
                        try {
                            const origin = recipient[siteproxyMessageOriginKey];
                            if (typeof origin === "string" && origin) {
                                return origin;
                            }
                        } catch (error) {
                            return null;
                        }
                        try {
                            if (recipient.location.origin === actualProxyOrigin) {
                                return siteproxyLogicalOrigin;
                            }
                        } catch (error) {}
                        return null;
                    };
                    const rewritePostMessageTargetOrigin = (targetOrigin, recipientOrigin) => {
                        if (targetOrigin === "*" || targetOrigin == null || !recipientOrigin) {
                            return targetOrigin;
                        }
                        let rawOrigin;
                        let parsed;
                        try {
                            rawOrigin = String(targetOrigin);
                            parsed = new URL(rawOrigin);
                        } catch (error) {
                            return targetOrigin;
                        }
                        if (
                            rawOrigin !== parsed.origin ||
                            (parsed.protocol !== "http:" && parsed.protocol !== "https:")
                        ) {
                            return targetOrigin;
                        }
                        if (parsed.origin === recipientOrigin) {
                            return actualProxyOrigin;
                        }
                        return targetOrigin;
                    };
                    const rewritePostMessageArguments = (args, recipient) => {
                        if (args.length < 2) {
                            return;
                        }
                        const recipientOrigin = recipientLogicalOrigin(recipient);
                        if (!recipientOrigin) {
                            return;
                        }
                        const target = args[1];
                        if (target && typeof target === "object") {
                            try {
                                if ("targetOrigin" in target) {
                                    const original = target.targetOrigin;
                                    const rewritten = rewritePostMessageTargetOrigin(
                                        original,
                                        recipientOrigin
                                    );
                                    if (rewritten !== original) {
                                        args[1] = Object.assign({}, target, {
                                            targetOrigin: rewritten
                                        });
                                    }
                                }
                            } catch (error) {}
                            return;
                        }
                        args[1] = rewritePostMessageTargetOrigin(target, recipientOrigin);
                    };
                    const siteproxyRealmPostMessage = function (message, targetOrigin, transfer) {
                        const recipient = this == null ? window : this;
                        const args = Array.prototype.slice.call(arguments);
                        rewritePostMessageArguments(args, recipient);
                        return Reflect.apply(postMessageImplementation, recipient, args);
                    };
                    try {
                        Object.defineProperty(window, siteproxyMessageRealmKey, {
                            value: { postMessage: siteproxyRealmPostMessage },
                            configurable: true
                        });
                    } catch (error) {}
                    const markPostMessageCaller = (target) => {
                        if (
                            !target ||
                            target === window ||
                            (typeof target !== "object" && typeof target !== "function")
                        ) {
                            return target;
                        }
                        try {
                            const origin = target[siteproxyMessageOriginKey];
                            if (typeof origin !== "string" || !origin) {
                                return target;
                            }
                            const hint = { wrapper: siteproxyRealmPostMessage };
                            target[siteproxyMessageHintKey] = hint;
                            const clearHint = function () {
                                try {
                                    if (target[siteproxyMessageHintKey] === hint) {
                                        delete target[siteproxyMessageHintKey];
                                    }
                                } catch (error) {}
                            };
                            if (typeof queueMicrotask === "function") {
                                queueMicrotask(clearHint);
                            } else {
                                Promise.resolve().then(clearHint);
                            }
                        } catch (error) {}
                        return target;
                    };
                    const callerRealmCache = new WeakMap();
                    const externalRealmWrapperCache = new WeakMap();
                    const createExternalRealmPostMessage = (
                        callerConstructor,
                        recipientOrigin
                    ) => {
                        let perOrigin = externalRealmWrapperCache.get(callerConstructor);
                        if (!perOrigin) {
                            perOrigin = new Map();
                            externalRealmWrapperCache.set(callerConstructor, perOrigin);
                        }
                        if (perOrigin.has(recipientOrigin)) {
                            return perOrigin.get(recipientOrigin);
                        }
                        let wrapper = null;
                        try {
                            const factory = callerConstructor(
                                "nativePostMessage",
                                "actualProxyOrigin",
                                "recipientOrigin",
                                [
                                    "return function siteproxyPostMessage(message, targetOrigin, transfer) {",
                                    "    var args = Array.prototype.slice.call(arguments);",
                                    "    function rewrite(value) {",
                                    "        if (value === '*' || value == null) {",
                                    "            return value;",
                                    "        }",
                                    "        var raw;",
                                    "        var parsed;",
                                    "        try {",
                                    "            raw = String(value);",
                                    "            parsed = new URL(raw);",
                                    "        } catch (error) {",
                                    "            return value;",
                                    "        }",
                                    "        if (raw === '*' || raw === '/') {",
                                    "            return value;",
                                    "        }",
                                    "        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {",
                                    "            return value;",
                                    "        }",
                                    "        if (raw !== parsed.origin) {",
                                    "            return value;",
                                    "        }",
                                    "        if (parsed.origin === recipientOrigin) {",
                                    "            return actualProxyOrigin;",
                                    "        }",
                                    "        return value;",
                                    "    }",
                                    "    if (args.length > 1) {",
                                    "        if (args[1] && typeof args[1] === 'object') {",
                                    "            try {",
                                    "                if ('targetOrigin' in args[1]) {",
                                    "                    var original = args[1].targetOrigin;",
                                    "                    var rewritten = rewrite(original);",
                                    "                    if (rewritten !== original) {",
                                    "                        var copy = {};",
                                    "                        for (var key in args[1]) {",
                                    "                            copy[key] = args[1][key];",
                                    "                        }",
                                    "                        copy.targetOrigin = rewritten;",
                                    "                        args[1] = copy;",
                                    "                    }",
                                    "                }",
                                    "            } catch (error) {}",
                                    "        } else {",
                                    "            args[1] = rewrite(args[1]);",
                                    "        }",
                                    "    }",
                                    "    return Reflect.apply(nativePostMessage, this == null ? window : this, args);",
                                    "};"
                                ].join("\n")
                            );
                            wrapper = factory(
                                originalWindowPostMessage,
                                actualProxyOrigin,
                                recipientOrigin || siteproxyLogicalOrigin
                            );
                        } catch (error) {
                            wrapper = null;
                        }
                        perOrigin.set(recipientOrigin, wrapper);
                        return wrapper;
                    };
                    const findCallerRealmByFileName = (callerFrame) => {
                        let fileName = null;
                        try {
                            fileName = callerFrame.getFileName();
                        } catch (error) {
                            fileName = null;
                        }
                        if (typeof fileName !== "string" || !fileName) {
                            return null;
                        }
                        let callUrl = null;
                        try {
                            callUrl = new URL(fileName);
                        } catch (error) {
                            return null;
                        }
                        if (callUrl.origin !== actualProxyOrigin) {
                            return null;
                        }
                        let proxyBasePath = "/";
                        try {
                            proxyBasePath = new URL(proxy_url_prefix).pathname;
                        } catch (error) {}
                        const matches = [];
                        const seenWindows = [];
                        const visitWindow = (candidate, depth) => {
                            if (
                                !candidate ||
                                (typeof candidate !== "object" && typeof candidate !== "function")
                            ) {
                                return;
                            }
                            if (seenWindows.indexOf(candidate) !== -1) {
                                return;
                            }
                            seenWindows.push(candidate);
                            try {
                                const marker = candidate[siteproxyMessageOriginKey];
                                if (typeof marker === "string" && marker) {
                                    const logical = new URL(marker);
                                    const targetPrefix =
                                        proxyBasePath +
                                        logical.protocol.replace(":", "") +
                                        "/" +
                                        logical.host +
                                        "/";
                                    if (callUrl.pathname.startsWith(targetPrefix)) {
                                        let exact = false;
                                        try {
                                            exact = candidate.location.pathname === callUrl.pathname;
                                        } catch (error) {}
                                        const realm = candidate[siteproxyMessageRealmKey];
                                        if (realm && typeof realm.postMessage === "function") {
                                            matches.push({
                                                wrapper: realm.postMessage,
                                                exact: exact
                                            });
                                        }
                                    }
                                }
                            } catch (error) {}
                            if (depth >= 8) {
                                return;
                            }
                            try {
                                visitWindow(candidate.top, depth + 1);
                            } catch (error) {}
                            try {
                                visitWindow(candidate.parent, depth + 1);
                            } catch (error) {}
                            try {
                                visitWindow(candidate.opener, depth + 1);
                            } catch (error) {}
                            let childCount = 0;
                            try {
                                childCount = candidate.length;
                            } catch (error) {
                                childCount = 0;
                            }
                            for (let index = 0; index < childCount; index++) {
                                try {
                                    visitWindow(candidate[index], depth + 1);
                                } catch (error) {}
                            }
                        };
                        try {
                            visitWindow(window, 0);
                        } catch (error) {}
                        if (!matches.length) {
                            return null;
                        }
                        for (let index = 0; index < matches.length; index++) {
                            if (matches[index].exact) {
                                return matches[index].wrapper;
                            }
                        }
                        return matches[0].wrapper;
                    };
                    const findCallerRealmPostMessage = (getterFunction) => {
                        let frames = null;
                        const previousPrepareStackTrace = Error.prepareStackTrace;
                        try {
                            Error.prepareStackTrace = function (error, callSites) {
                                return callSites;
                            };
                            const stackError = new Error();
                            frames = stackError.stack;
                        } catch (error) {
                            frames = null;
                        } finally {
                            try {
                                Error.prepareStackTrace = previousPrepareStackTrace;
                            } catch (error) {}
                        }
                        if (!frames || typeof frames.length !== "number") {
                            return null;
                        }
                        let callerFrame = null;
                        for (let index = 0; index < frames.length; index++) {
                            const frame = frames[index];
                            let frameFunction = null;
                            try {
                                frameFunction = frame.getFunction();
                            } catch (error) {
                                frameFunction = null;
                            }
                            if (
                                frameFunction === findCallerRealmPostMessage ||
                                frameFunction === getterFunction
                            ) {
                                continue;
                            }
                            callerFrame = frame;
                            break;
                        }
                        if (!callerFrame) {
                            return null;
                        }
                        let callerFunction = null;
                        try {
                            callerFunction = callerFrame.getFunction();
                        } catch (error) {
                            callerFunction = null;
                        }
                        if (typeof callerFunction !== "function") {
                            return findCallerRealmByFileName(callerFrame);
                        }
                        let callerConstructor = null;
                        try {
                            const prototype = Object.getPrototypeOf(callerFunction);
                            callerConstructor = prototype && prototype.constructor;
                        } catch (error) {
                            callerConstructor = null;
                        }
                        if (typeof callerConstructor !== "function") {
                            try {
                                callerConstructor = callerFunction.constructor;
                            } catch (error) {
                                callerConstructor = null;
                            }
                        }
                        if (typeof callerConstructor !== "function") {
                            return null;
                        }
                        if (callerRealmCache.has(callerConstructor)) {
                            return callerRealmCache.get(callerConstructor);
                        }
                        let callerGlobal = null;
                        try {
                            callerGlobal = callerConstructor("return this")();
                        } catch (error) {
                            callerGlobal = null;
                        }
                        if (callerGlobal) {
                            let realm = null;
                            try {
                                realm = callerGlobal[siteproxyMessageRealmKey];
                            } catch (error) {
                                realm = null;
                            }
                            if (realm && typeof realm.postMessage === "function") {
                                callerRealmCache.set(callerConstructor, realm.postMessage);
                                return realm.postMessage;
                            }
                        }
                        const recipientOrigin = recipientLogicalOrigin(window);
                        if (!recipientOrigin) {
                            return null;
                        }
                        return createExternalRealmPostMessage(callerConstructor, recipientOrigin);
                    };
                    function getPostMessage() {
                        const callerWrapper = findCallerRealmPostMessage(getPostMessage);
                        if (typeof callerWrapper === "function") {
                            return callerWrapper;
                        }
                        let hint = null;
                        try {
                            hint = window[siteproxyMessageHintKey];
                        } catch (error) {
                            hint = null;
                        }
                        if (hint && typeof hint.wrapper === "function") {
                            return hint.wrapper;
                        }
                        return siteproxyRealmPostMessage;
                    }
                    try {
                        Object.defineProperty(window, "postMessage", {
                            get: getPostMessage,
                            set: function (value) {
                                postMessageImplementation = value;
                            },
                            configurable: true,
                            enumerable: originalPostMessageDescriptor
                                ? originalPostMessageDescriptor.enumerable
                                : true
                        });
                    } catch (error) {
                        try {
                            window.postMessage = siteproxyRealmPostMessage;
                        } catch (fallbackError) {}
                    }
                    const messageEventSourceDescriptor =
                        typeof MessageEvent === "function" && MessageEvent.prototype
                            ? Object.getOwnPropertyDescriptor(MessageEvent.prototype, "source")
                            : null;
                    const messageEventOriginDescriptor =
                        typeof MessageEvent === "function" && MessageEvent.prototype
                            ? Object.getOwnPropertyDescriptor(MessageEvent.prototype, "origin")
                            : null;
                    if (
                        messageEventSourceDescriptor &&
                        typeof messageEventSourceDescriptor.get === "function" &&
                        messageEventSourceDescriptor.configurable
                    ) {
                        Object.defineProperty(MessageEvent.prototype, "source", {
                            get: function () {
                                return markPostMessageCaller(
                                    messageEventSourceDescriptor.get.call(this)
                                );
                            },
                            configurable: true,
                            enumerable: messageEventSourceDescriptor.enumerable
                        });
                    }
                    if (
                        messageEventOriginDescriptor &&
                        typeof messageEventOriginDescriptor.get === "function" &&
                        messageEventOriginDescriptor.configurable
                    ) {
                        Object.defineProperty(MessageEvent.prototype, "origin", {
                            get: function () {
                                const origin = messageEventOriginDescriptor.get.call(this);
                                if (origin !== actualProxyOrigin) {
                                    return origin;
                                }
                                let source = null;
                                if (
                                    messageEventSourceDescriptor &&
                                    typeof messageEventSourceDescriptor.get === "function"
                                ) {
                                    try {
                                        source = messageEventSourceDescriptor.get.call(this);
                                    } catch (error) {
                                        source = null;
                                    }
                                } else {
                                    try {
                                        source = this.source;
                                    } catch (error) {
                                        source = null;
                                    }
                                }
                                if (!source) {
                                    return origin;
                                }
                                try {
                                    const sourceOrigin = source.location && source.location.origin;
                                    if (sourceOrigin !== actualProxyOrigin) {
                                        return origin;
                                    }
                                } catch (error) {
                                    return origin;
                                }
                                try {
                                    const logicalOrigin = source[siteproxyMessageOriginKey];
                                    if (
                                        typeof logicalOrigin === "string" &&
                                        logicalOrigin &&
                                        logicalOrigin !== siteproxyLogicalOrigin
                                    ) {
                                        return logicalOrigin;
                                    }
                                } catch (error) {}
                                return origin;
                            },
                            configurable: true,
                            enumerable: messageEventOriginDescriptor.enumerable
                        });
                    }
                    const wrapWindowAccessor = function (owner, property, afterGet) {
                        let descriptor = null;
                        try {
                            descriptor = Object.getOwnPropertyDescriptor(owner, property);
                        } catch (error) {
                            return;
                        }
                        if (
                            !descriptor ||
                            typeof descriptor.get !== "function" ||
                            !descriptor.configurable
                        ) {
                            return;
                        }
                        try {
                            Object.defineProperty(owner, property, {
                                get: function () {
                                    const value = descriptor.get.call(this);
                                    try {
                                        afterGet(value);
                                    } catch (error) {}
                                    return value;
                                },
                                set: descriptor.set,
                                configurable: true,
                                enumerable: descriptor.enumerable
                            });
                        } catch (error) {}
                    };
                    const markFrameChildren = function () {
                        try {
                            const frameCount = window.length;
                            for (let index = 0; index < frameCount; index++) {
                                markPostMessageCaller(window[index]);
                            }
                        } catch (error) {}
                    };
                    wrapWindowAccessor(window, "parent", markPostMessageCaller);
                    wrapWindowAccessor(window, "opener", markPostMessageCaller);
                    wrapWindowAccessor(window, "frames", markFrameChildren);
                    if (window.HTMLIFrameElement && window.HTMLIFrameElement.prototype) {
                        wrapWindowAccessor(
                            window.HTMLIFrameElement.prototype,
                            "contentWindow",
                            markPostMessageCaller
                        );
                    }
                    if (window.HTMLFrameElement && window.HTMLFrameElement.prototype) {
                        wrapWindowAccessor(
                            window.HTMLFrameElement.prototype,
                            "contentWindow",
                            markPostMessageCaller
                        );
                    }
                    if (window.Document && window.Document.prototype) {
                        wrapWindowAccessor(
                            window.Document.prototype,
                            "defaultView",
                            markPostMessageCaller
                        );
                    }
                    try {
                        const openDescriptor = Object.getOwnPropertyDescriptor(window, "open");
                        if (
                            openDescriptor &&
                            typeof openDescriptor.value === "function" &&
                            openDescriptor.configurable
                        ) {
                            const originalOpen = openDescriptor.value;
                            Object.defineProperty(window, "open", {
                                value: function () {
                                    return markPostMessageCaller(
                                        Reflect.apply(originalOpen, this, arguments)
                                    );
                                },
                                writable: openDescriptor.writable,
                                configurable: true,
                                enumerable: openDescriptor.enumerable
                            });
                        }
                    } catch (error) {}
                })();
                // POST_MESSAGE_SHIM_END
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
                const rewriteCssText = (value) =>
                    String(value)
                        .replace(
                            /@import\s+(['"])([^'"]+)\1/gi,
                            (fullMatch, quote, url) =>
                                "@import " + quote + window.urlMeta.rewrite(url.trim()) + quote
                        )
                        .replace(
                            /url\(\s*(['"]?)([^)'"]+)\1\s*\)/gi,
                            (fullMatch, quote, url) =>
                                "url(" + quote + window.urlMeta.rewrite(url.trim()) + quote + ")"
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
                            return rewriteCssText(value);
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
                        "HTMLIFrameElement",
                        "HTMLFrameElement",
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
                var originalSetAttributeNS = Element.prototype.setAttributeNS;
                Element.prototype.setAttributeNS = new Proxy(originalSetAttributeNS, {
                    apply(callback, thisArg, args) {
                        const qualifiedName = String(args[1] == null ? "" : args[1]);
                        const separatorIndex = qualifiedName.indexOf(":");
                        const localName = (
                            separatorIndex === -1
                                ? qualifiedName
                                : qualifiedName.slice(separatorIndex + 1)
                        ).toLowerCase();
                        let value = args[2];
                        if (observedAttributes.includes(localName) && value) {
                            try {
                                value = rewriteAttributeValue(localName, value);
                            } catch (error) {
                                console.error("setAttributeNS rewrite error:", error);
                            }
                        }
                        args[2] = value;
                        return Reflect.apply(callback, thisArg, args);
                    }
                });
                if (window.CSSStyleDeclaration) {
                    const cssStylePrototype = window.CSSStyleDeclaration.prototype;
                    const cssTextDescriptor = Object.getOwnPropertyDescriptor(
                        cssStylePrototype,
                        "cssText"
                    );
                    if (cssTextDescriptor && cssTextDescriptor.set) {
                        Object.defineProperty(cssStylePrototype, "cssText", {
                            set(value) {
                                return cssTextDescriptor.set.call(this, rewriteCssText(value));
                            },
                            get: cssTextDescriptor.get,
                            configurable: true,
                            enumerable: cssTextDescriptor.enumerable
                        });
                    }
                    var originalSetProperty = cssStylePrototype.setProperty;
                    if (typeof originalSetProperty === "function") {
                        cssStylePrototype.setProperty = new Proxy(originalSetProperty, {
                            apply(callback, thisArg, args) {
                                if (typeof args[1] === "string") {
                                    args[1] = rewriteCssText(args[1]);
                                }
                                return Reflect.apply(callback, thisArg, args);
                            }
                        });
                    }
                    const cssPropertyName = (property) => {
                        const kebab = property.replace(/[A-Z]/g, (ch) => "-" + ch.toLowerCase());
                        return kebab.startsWith("webkit-") ? "-" + kebab : kebab;
                    };
                    [
                        "background",
                        "backgroundImage",
                        "borderImage",
                        "borderImageSource",
                        "content",
                        "cursor",
                        "listStyle",
                        "listStyleImage",
                        "mask",
                        "maskImage",
                        "shapeOutside",
                        "webkitMask",
                        "webkitMaskImage"
                    ].forEach((property) => {
                        const descriptor = Object.getOwnPropertyDescriptor(cssStylePrototype, property);
                        if (!descriptor) {
                            if (typeof originalSetProperty !== "function") {
                                return;
                            }
                            const cssName = cssPropertyName(property);
                            Object.defineProperty(cssStylePrototype, property, {
                                set(value) {
                                    if (value === null || value === undefined || value === "") {
                                        this.removeProperty(cssName);
                                        return;
                                    }
                                    return originalSetProperty.call(
                                        this,
                                        cssName,
                                        typeof value === "string" ? rewriteCssText(value) : value
                                    );
                                },
                                get() {
                                    return this.getPropertyValue(cssName);
                                },
                                configurable: true,
                                enumerable: true
                            });
                            return;
                        }
                        if (!descriptor.set) {
                            return;
                        }
                        Object.defineProperty(cssStylePrototype, property, {
                            set(value) {
                                return descriptor.set.call(
                                    this,
                                    typeof value === "string" ? rewriteCssText(value) : value
                                );
                            },
                            get() {
                                return descriptor.get.call(this);
                            },
                            configurable: true,
                            enumerable: descriptor.enumerable
                        });
                    });
                }
                if (window.CSSStyleSheet) {
                    const cssStyleSheetPrototype = window.CSSStyleSheet.prototype;
                    var originalInsertRule = cssStyleSheetPrototype.insertRule;
                    if (typeof originalInsertRule === "function") {
                        cssStyleSheetPrototype.insertRule = new Proxy(originalInsertRule, {
                            apply(callback, thisArg, args) {
                                if (typeof args[0] === "string") {
                                    args[0] = rewriteCssText(args[0]);
                                }
                                return Reflect.apply(callback, thisArg, args);
                            }
                        });
                    }
                    var originalReplaceSync = cssStyleSheetPrototype.replaceSync;
                    if (typeof originalReplaceSync === "function") {
                        cssStyleSheetPrototype.replaceSync = new Proxy(originalReplaceSync, {
                            apply(callback, thisArg, args) {
                                if (typeof args[0] === "string") {
                                    args[0] = rewriteCssText(args[0]);
                                }
                                return Reflect.apply(callback, thisArg, args);
                            }
                        });
                    }
                    var originalReplace = cssStyleSheetPrototype.replace;
                    if (typeof originalReplace === "function") {
                        cssStyleSheetPrototype.replace = new Proxy(originalReplace, {
                            apply(callback, thisArg, args) {
                                if (typeof args[0] === "string") {
                                    args[0] = rewriteCssText(args[0]);
                                }
                                return Reflect.apply(callback, thisArg, args);
                            }
                        });
                    }
                }
                var textContentDescriptor = Object.getOwnPropertyDescriptor(
                    Node.prototype,
                    "textContent"
                );
                if (textContentDescriptor && textContentDescriptor.set) {
                    Object.defineProperty(Node.prototype, "textContent", {
                        set(value) {
                            if (
                                typeof value === "string" &&
                                this &&
                                this.nodeType === Node.ELEMENT_NODE &&
                                this.tagName &&
                                String(this.tagName).toLowerCase() === "style"
                            ) {
                                value = rewriteCssText(value);
                            }
                            return textContentDescriptor.set.call(this, value);
                        },
                        get: textContentDescriptor.get,
                        configurable: true,
                        enumerable: textContentDescriptor.enumerable
                    });
                }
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
                            let markup = stripIntegrityAttributesFromMarkup(value);
                            if (
                                typeof markup === "string" &&
                                this.tagName &&
                                String(this.tagName).toLowerCase() === "style"
                            ) {
                                markup = rewriteCssText(markup);
                            }
                            innerHtmlDescriptor.set.call(this, markup);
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
                        if (
                            node.tagName &&
                            String(node.tagName).toLowerCase() === "style" &&
                            textContentDescriptor &&
                            textContentDescriptor.set
                        ) {
                            const cssText = node.textContent;
                            const rewrittenCss = rewriteCssText(cssText);
                            if (rewrittenCss !== cssText) {
                                textContentDescriptor.set.call(node, rewrittenCss);
                            }
                        }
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
                function delay(milliseconds) {
                    return new Promise((resolve) => setTimeout(resolve, milliseconds));
                }
                window.delay = delay;
                function readInternalStorage(key) {
                    try {
                        return siteproxyInternalStorage
                            ? siteproxyInternalStorage.read(key)
                            : null;
                    } catch (error) {
                        return null;
                    }
                }
                function writeInternalStorage(key, value) {
                    try {
                        if (siteproxyInternalStorage) {
                            siteproxyInternalStorage.write(key, value);
                        }
                    } catch (error) {
                        // Storage may be unavailable in sandboxed documents.
                    }
                }
                function showTopBar() {
                    var lastShown = readInternalStorage("topBarLastShown");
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
                        writeInternalStorage("topBarLastShown", now.toString());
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

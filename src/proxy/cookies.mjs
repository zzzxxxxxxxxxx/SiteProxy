/**
 * Cookie and request/response header helpers.
 *
 * Stores upstream cookies as proxy-scoped cookies carrying their original
 * target attributes, and rebuilds the outgoing Cookie header per target URL.
 * Internal cookies are stripped before forwarding; hop-by-hop or
 * proxy-identifying request headers are also dropped.
 */

const STORED_COOKIE_PREFIX = "siteproxy_c1_";
const TWO_LEVEL_SUFFIXES = new Set(["co.uk", "com.cn", "com.au", "co.jp", "co.kr", "com.br"]);
const SAME_SITE_CODES = {
    Strict: "S",
    Lax: "L",
    None: "N"
};
const SAME_SITE_VALUES = {
    S: "Strict",
    L: "Lax",
    N: "None"
};
const INTERNAL_COOKIE_NAME_PATTERN = /^(?:proxy_real_|siteproxy_|__siteproxy_)/i;

// Parse the first two path segments of `http/host/...`.
function parseProtocolHost(path) {
    let pattern = /^([^:/?#]+)\/([^/?#]+)/;
    let match = path.match(pattern);
    let protocol;
    let host;
    if (match) {
        protocol = match[1];
        host = match[2];
    }
    return {
        protocol: protocol,
        host: host
    };
}
function isMalformedCookie(cookie) {
    let semicolonIndex = cookie.indexOf(";");
    return semicolonIndex !== -1 && cookie.substring(0, semicolonIndex).indexOf("=") === -1;
}
// Parse a Cookie header into a plain name -> value object.
function parseCookieHeader(cookieHeader) {
    let cookies = {};
    if (cookieHeader) {
        cookieHeader.split(";").forEach((part) => {
            let equalsIndex = part.indexOf("=");
            if (equalsIndex === -1) {
                return;
            }
            let name = part.slice(0, equalsIndex).trim();
            let value = part.slice(equalsIndex + 1).trim();
            if (name && value) {
                cookies[name] = value;
            }
        });
    }
    return cookies;
}
// The target fallback cookies are only trusted when the request also carries
// the token cookie issued by this proxy for the current token_prefix.
function hasValidProxyToken(cookieValues, tokenPrefix) {
    return (
        Boolean(tokenPrefix) &&
        cookieValues.proxy_real_token === encodeURIComponent(tokenPrefix)
    );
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
    const padded = input.replace(/-/g, "+").replace(/_/g, "/") + (remainder === 2 ? "==" : remainder === 3 ? "=" : "");
    try {
        const binary = atob(padded);
        const bytes = new Uint8Array(binary.length);
        for (let index = 0; index < binary.length; index += 1) {
            bytes[index] = binary.charCodeAt(index);
        }
        return new TextDecoder().decode(bytes);
    } catch {
        return null;
    }
}
function encodeStoredCookieIdentity(name, domain, path) {
    return STORED_COOKIE_PREFIX + base64UrlEncode(name + "\u0000" + domain + "\u0000" + path);
}
function decodeStoredCookieIdentity(storedName) {
    if (!String(storedName).startsWith(STORED_COOKIE_PREFIX)) {
        return null;
    }
    const decoded = base64UrlDecode(String(storedName).slice(STORED_COOKIE_PREFIX.length));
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
function encodeStoredCookieValue(cookie, creationTime = Date.now()) {
    const sameSiteCode = SAME_SITE_CODES[cookie.sameSite] || "L";
    let metadata =
        "1" +
        (cookie.hostOnly ? "1" : "0") +
        (cookie.secure ? "1" : "0") +
        sameSiteCode +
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
    const sameSite = SAME_SITE_VALUES[metadata[3]];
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
    return labels.length === 2 && TWO_LEVEL_SUFFIXES.has(lastTwo);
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
// Parse an upstream Set-Cookie (or document.cookie-style string) against the
// target URL. Returns null when the browser would reject the cookie.
function parseSetCookieForUrl(setCookie, targetUrl, now = Date.now()) {
    let url;
    try {
        url = targetUrl instanceof URL ? targetUrl : new URL(targetUrl);
    } catch {
        return null;
    }
    const parts = String(setCookie).split(";");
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
    if (!name || !/^[!#$%&'*+\-.^_`|~0-9A-Za-z]+$/.test(name)) {
        return null;
    }
    let domainAttribute = "";
    let pathAttribute = "";
    let maxAge = null;
    let expiresRaw = null;
    let expiresAt = null;
    let secure = false;
    let httpOnly = false;
    let partitioned = false;
    let sameSite = "Lax";
    for (const part of parts) {
        const trimmed = part.trim();
        if (!trimmed) {
            continue;
        }
        const attributeEquals = trimmed.indexOf("=");
        const key = (attributeEquals === -1 ? trimmed : trimmed.slice(0, attributeEquals)).trim().toLowerCase();
        const rawValue = attributeEquals === -1 ? "" : trimmed.slice(attributeEquals + 1).trim();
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
        } else if (key === "httponly") {
            httpOnly = true;
        } else if (key === "partitioned") {
            partitioned = true;
        } else if (key === "samesite") {
            sameSite = normalizeSameSite(attributeValue);
        }
    }
    const hostname = url.hostname.toLowerCase();
    let domain = hostname;
    let hostOnly = true;
    if (domainAttribute) {
        const normalizedDomain = domainAttribute.toLowerCase().replace(/^\.+/, "");
        if (normalizedDomain) {
            if (!hostnameMatchesCookieDomain(hostname, normalizedDomain, false)) {
                return null;
            }
            if (normalizedDomain !== hostname && isPublicSuffixDomain(normalizedDomain)) {
                return null;
            }
            domain = normalizedDomain;
            hostOnly = false;
        }
    }
    const path = pathAttribute.startsWith("/") ? pathAttribute : defaultCookiePath(url.pathname);
    if (name.startsWith("__Secure-") && !secure) {
        return null;
    }
    if (name.startsWith("__Host-") && (!secure || !hostOnly || path !== "/" || domainAttribute)) {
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
        httpOnly: httpOnly,
        sameSite: sameSite,
        partitioned: partitioned,
        maxAge: maxAge,
        expires: expiresRaw,
        deletion: deletion,
        expiresAt: effectiveExpiresAt
    };
}
function buildStoredSetCookie(cookie, options) {
    const commonPath = options.commonPath;
    const isHttpsProxy = Boolean(options.isHttpsProxy);
    const creationTime = options.creationTime || Date.now();
    const storedName = encodeStoredCookieIdentity(cookie.name, cookie.domain, cookie.path);
    const storedValue = encodeStoredCookieValue(cookie, creationTime);
    const parts = [
        storedName + "=" + storedValue,
        "Path=" + commonPath
    ];
    if (cookie.deletion) {
        parts.push("Max-Age=0");
        parts.push("Expires=Thu, 01 Jan 1970 00:00:00 GMT");
    } else if (cookie.maxAge !== null) {
        parts.push("Max-Age=" + Math.floor(cookie.maxAge));
    } else if (cookie.expires) {
        parts.push("Expires=" + cookie.expires);
    }
    if (cookie.httpOnly) {
        parts.push("HttpOnly");
    }
    if (isHttpsProxy) {
        parts.push("Secure");
    }
    parts.push(
        cookie.sameSite === "None" && isHttpsProxy ? "SameSite=None" : "SameSite=Lax"
    );
    return parts.join("; ");
}
function buildStoredDeletionSetCookie(storedName, options) {
    const parts = [
        storedName + "=",
        "Path=" + options.commonPath,
        "Max-Age=0",
        "Expires=Thu, 01 Jan 1970 00:00:00 GMT"
    ];
    if (options.isHttpsProxy) {
        parts.push("Secure");
    }
    parts.push("SameSite=Lax");
    return parts.join("; ");
}
function findStoredCookieCreation(rawCookieHeader, storedName) {
    for (const part of String(rawCookieHeader || "").split(";")) {
        const equalsIndex = part.indexOf("=");
        if (equalsIndex === -1) {
            continue;
        }
        const name = part.slice(0, equalsIndex).trim();
        if (name !== storedName) {
            continue;
        }
        const decoded = decodeStoredCookieValue(part.slice(equalsIndex + 1).trim());
        if (decoded) {
            return decoded.creation;
        }
    }
    return null;
}
function sameSiteHostname(hostname) {
    const labels = String(hostname || "").toLowerCase().split(".").filter(Boolean);
    if (labels.length <= 2) {
        return labels.join(".");
    }
    const suffix = labels.slice(-2).join(".");
    return TWO_LEVEL_SUFFIXES.has(suffix) ? labels.slice(-3).join(".") : suffix;
}
function headerValue(headers, name) {
    if (!headers) {
        return "";
    }
    if (typeof headers.get === "function") {
        return headers.get(name) || "";
    }
    const wanted = name.toLowerCase();
    for (const key of Object.keys(headers)) {
        if (key.toLowerCase() === wanted) {
            return String(headers[key] ?? "");
        }
    }
    return "";
}
function cookieSameSiteContext(target, headers, pageUrlValue, methodValue) {
    const method = String(methodValue || "GET").toUpperCase();
    let pageUrl = pageUrlValue || headerValue(headers, "referer") || "";
    const secFetchSite = headerValue(headers, "sec-fetch-site").toLowerCase();
    let sameSite = true;
    if (pageUrl) {
        try {
            const page = new URL(pageUrl, target);
            sameSite =
                page.protocol === target.protocol &&
                sameSiteHostname(page.hostname) === sameSiteHostname(target.hostname);
        } catch {
            sameSite = true;
        }
    } else if (secFetchSite && secFetchSite !== "none") {
        sameSite = secFetchSite === "same-origin" || secFetchSite === "same-site";
    }
    const mode = headerValue(headers, "sec-fetch-mode").toLowerCase();
    const dest = headerValue(headers, "sec-fetch-dest").toLowerCase();
    const safeMethod = method === "GET" || method === "HEAD" || method === "OPTIONS";
    const topLevelNavigation =
        safeMethod &&
        (mode === "navigate" || (dest === "document" && !mode)) &&
        (!dest || dest === "document" || dest === "iframe" || dest === "frame");
    return {
        sameSite: sameSite,
        topLevelNavigation: topLevelNavigation
    };
}
function sameSiteAllowsCookie(sameSite, context) {
    if (sameSite === "None") {
        return true;
    }
    if (sameSite === "Strict") {
        return context.sameSite;
    }
    return context.sameSite || context.topLevelNavigation;
}
// Rebuild a Cookie header for one target from the proxy cookie jar.
function buildCookieHeaderForTarget(rawCookieHeader, targetUrl, options = {}) {
    let target;
    try {
        target = targetUrl instanceof URL ? targetUrl : new URL(targetUrl);
    } catch {
        return {
            cookieHeader: "",
            matchedStoredNames: []
        };
    }
    const context = cookieSameSiteContext(target, options.headers, options.pageUrl, options.method);
    const requestContext = {
        sameSite: context.sameSite,
        topLevelNavigation: context.topLevelNavigation
    };
    const hostname = target.hostname.toLowerCase();
    const targetPath = target.pathname || "/";
    const targetIsHttps = target.protocol === "https:";
    const candidates = [];
    const matchedStoredNames = [];
    let sequence = 0;
    for (const part of String(rawCookieHeader || "").split(";")) {
        const equalsIndex = part.indexOf("=");
        if (equalsIndex === -1) {
            continue;
        }
        const cookieName = part.slice(0, equalsIndex).trim();
        const cookieValue = part.slice(equalsIndex + 1).trim();
        if (!cookieName) {
            continue;
        }
        if (cookieName.startsWith(STORED_COOKIE_PREFIX)) {
            const identity = decodeStoredCookieIdentity(cookieName);
            const stored = decodeStoredCookieValue(cookieValue);
            if (!identity || !stored) {
                continue;
            }
            if (!hostnameMatchesCookieDomain(hostname, identity.domain, stored.hostOnly)) {
                continue;
            }
            if (!cookiePathMatches(targetPath, identity.path)) {
                continue;
            }
            if (stored.secure && !targetIsHttps) {
                continue;
            }
            if (!sameSiteAllowsCookie(stored.sameSite, requestContext)) {
                continue;
            }
            candidates.push({
                name: identity.name,
                value: stored.value,
                pathLength: identity.path.length,
                creation: stored.creation,
                sequence: sequence++
            });
            matchedStoredNames.push(cookieName);
            continue;
        }
        if (cookieName.startsWith("siteproxy_h_")) {
            candidates.push({
                name: "__Host-" + cookieName.slice("siteproxy_h_".length),
                value: cookieValue,
                pathLength: 0,
                creation: 0,
                sequence: sequence++
            });
            continue;
        }
        if (INTERNAL_COOKIE_NAME_PATTERN.test(cookieName)) {
            continue;
        }
        // Legacy plain cookies from the old path-scoped storage are still
        // forwarded for the target path the browser matched them to.
        candidates.push({
            name: cookieName,
            value: cookieValue,
            pathLength: 0,
            creation: 0,
            sequence: sequence++
        });
    }
    candidates.sort((left, right) => {
        return (
            right.pathLength - left.pathLength ||
            left.creation - right.creation ||
            left.sequence - right.sequence
        );
    });
    return {
        cookieHeader: candidates.map((cookie) => cookie.name + "=" + cookie.value).join("; "),
        matchedStoredNames: matchedStoredNames
    };
}
// Remove internal proxy cookies and restore legacy __Host- names.
function stripProxyCookies(cookieHeader) {
    if (!cookieHeader) {
        return "";
    }
    let parts = cookieHeader.split(";");
    let kept = [];
    for (let part of parts) {
        let trimmed = part.trim();
        if (!trimmed) {
            continue;
        }
        let equalsIndex = trimmed.indexOf("=");
        if (equalsIndex === -1) {
            kept.push(trimmed);
            continue;
        }
        const name = trimmed.substring(0, equalsIndex).trim();
        if (name.startsWith("siteproxy_h_")) {
            kept.push("__Host-" + name.slice("siteproxy_h_".length) + trimmed.substring(equalsIndex));
        } else if (!name.startsWith("proxy_real_") && !name.startsWith("siteproxy_")) {
            kept.push(trimmed);
        }
    }
    return kept.join("; ");
}
function unproxyUrlString(url, config) {
    let tokenPrefix = config.token_prefix;
    let httpsPrefix = config.proxy_url + tokenPrefix + "https/";
    let httpPrefix = config.proxy_url + tokenPrefix + "http/";
    let result = url;
    let httpsIndex = url.indexOf(httpsPrefix);
    if (httpsIndex !== -1) {
        let httpsStart = httpsIndex + httpsPrefix.length;
        let httpsRest = url.substring(httpsStart);
        result = url.substring(0, httpsIndex) + "https://" + httpsRest;
    }
    let httpIndex = url.indexOf(httpPrefix);
    if (httpIndex !== -1 && httpsIndex === -1) {
        let httpStart = httpIndex + httpPrefix.length;
        let httpRest = url.substring(httpStart);
        result = url.substring(0, httpIndex) + "http://" + httpRest;
    }
    return result;
}
var strippedHeaderNames = new Set([
    "cdn-loop",
    "forwarded",
    "via",
    "x-real-ip",
    "true-client-ip",
    "x-client-ip",
    "x-cluster-client-ip",
    "fastly-client-ip",
    "fly-client-ip"
]);
function stripProxyHeaders(headers) {
    if (!headers) {
        return;
    }
    let namesToDelete = [];
    headers.forEach((_value, name) => {
        let lowerName = name.toLowerCase();
        let isProxyHeader =
            name.startsWith("siteproxy") ||
            lowerName.startsWith("siteproxy") ||
            lowerName.startsWith("x-siteproxy") ||
            lowerName.startsWith("cf-") ||
            lowerName.startsWith("x-forwarded") ||
            strippedHeaderNames.has(lowerName);
        if (isProxyHeader) {
            namesToDelete.push(name);
        }
    });
    namesToDelete.forEach((headerName) => {
        headers.delete(headerName);
    });
}

export {
    STORED_COOKIE_PREFIX,
    parseProtocolHost,
    parseCookieHeader,
    hasValidProxyToken,
    parseSetCookieForUrl,
    encodeStoredCookieIdentity,
    decodeStoredCookieIdentity,
    encodeStoredCookieValue,
    decodeStoredCookieValue,
    buildStoredSetCookie,
    buildStoredDeletionSetCookie,
    findStoredCookieCreation,
    buildCookieHeaderForTarget,
    stripProxyCookies,
    stripProxyHeaders,
    isMalformedCookie,
    unproxyUrlString
};

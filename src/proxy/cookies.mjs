/**
 * Cookie and request/response header helpers.
 *
 * Parses the proxy target cookies, strips internal cookies before forwarding,
 * scopes upstream Set-Cookie values to the proxy path, and drops hop-by-hop or
 * proxy-identifying request headers.
 */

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
            let [name, value] = part.trim().split("=");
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
// Remove internal proxy cookies before forwarding a request upstream.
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
function isExpiredDate(date) {
    return new Date(date) < new Date();
}
// Browsers reject Secure cookies on an HTTP proxy and require Secure for
// SameSite=None and Partitioned. Normalize those attributes for the proxy
// origin instead of forwarding the target origin's requirements unchanged.
function normalizeCookieSecurityAttributes(setCookie, isHttpsProxy) {
    if (isHttpsProxy) {
        const hasSecure = /;\s*Secure\s*(?:;|$)/i.test(setCookie);
        const needsSecure =
            /;\s*SameSite\s*=\s*None\s*(?:;|$)/i.test(setCookie) ||
            /;\s*Partitioned\s*(?:;|$)/i.test(setCookie);
        return needsSecure && !hasSecure ? setCookie + "; Secure" : setCookie;
    }
    return setCookie
        .replace(/;\s*Secure\s*(?=;|$)/gi, "")
        .replace(/;\s*SameSite\s*=\s*None\s*(?=;|$)/gi, "")
        .replace(/;\s*Partitioned\s*(?=;|$)/gi, "");
}
// Scope an upstream Set-Cookie to the proxy domain and target path.
function rewriteSetCookie(setCookie, domain, proxyTokenPrefix = "/", isHttpsProxy = false) {
    let nameMatch = setCookie.match(/^([^=]+)=/);
    let cookieName = nameMatch ? nameMatch[1] : "";
    if (cookieName.startsWith("__Host-")) {
        const rewrittenName = "siteproxy_h_" + cookieName.slice("__Host-".length);
        setCookie = setCookie.replace(/^([^=]+)=/, rewrittenName + "=");
        cookieName = rewrittenName;
    }
    let isProxyCookie = cookieName === "proxy_real_host" || cookieName === "proxy_real_protocol";
    let deleteMatch = setCookie.match(/Max-Age\s*=\s*(-?\d+)/i);
    let expiresMatchOriginal = setCookie.match(/Expires\s*=\s*([^;]*?)(;|$)/i);
    let isDeletion =
        (deleteMatch && Number(deleteMatch[1]) <= 0) ||
        (expiresMatchOriginal && isExpiredDate(expiresMatchOriginal[1]));
    let rewritten = setCookie.replace(/Domain\s*=\s*[^;]*?(;|$)/gi, "Domain=" + domain + ";");
    let pathMatch = setCookie.match(/Path\s*=\s*([^;]*)(;|$)/i);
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
        let basePath = proxyTokenPrefix.endsWith("/") ? proxyTokenPrefix.slice(0, -1) : proxyTokenPrefix;
        let isSameBasePath =
            cookiePath.startsWith(basePath) &&
            (cookiePath.length === basePath.length || cookiePath[basePath.length] === "/");
        if (isSameBasePath) {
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
        rewritten += "; Domain=" + domain + ";";
    }
    rewritten = rewritten.replace(/Max-Age\s*=\s*[^;]*?(;|$)/gi, "");
    rewritten = rewritten.replace(/Expires\s*=\s*[^;]*?(;|$)/gi, "");
    if (isDeletion) {
        rewritten += "; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT";
    } else {
        rewritten += "; Max-Age=1800";
    }
    rewritten = normalizeCookieSecurityAttributes(rewritten, isHttpsProxy);
    rewritten = rewritten.replace(/; ;|;;/g, ";");
    return rewritten;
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
    parseProtocolHost,
    parseCookieHeader,
    hasValidProxyToken,
    stripProxyCookies,
    rewriteSetCookie,
    stripProxyHeaders,
    isMalformedCookie,
    unproxyUrlString
};

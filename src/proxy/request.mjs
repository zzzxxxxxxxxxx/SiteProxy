/**
 * Proxy request middleware.
 *
 * Resolves the target URL, builds upstream headers, forwards the request, and
 * hands the upstream Response to the response builder. Token/referer/cookie
 * normalization runs before this module.
 */
import { getConfig } from "../config.mjs";
import { buildProxyResponse } from "./response.mjs";
import {
    hasValidProxyToken,
    parseProtocolHost,
    parseCookieHeader,
    parseSetCookieForUrl,
    encodeStoredCookieIdentity,
    buildStoredSetCookie,
    buildStoredDeletionSetCookie,
    findStoredCookieCreation,
    buildCookieHeaderForTarget,
    STORED_COOKIE_PREFIX,
    stripProxyHeaders,
    unproxyUrlString
} from "./cookies.mjs";
import { validateTargetUrl, BlockedTargetError } from "../security/target.mjs";
import {
    UNSAFE_RESPONSE_HEADERS,
    connectionHopByHopHeaderNames,
    stripHopByHopHeaders
} from "./headers.mjs";
import { targetFromProxyReferer } from "./referer.mjs";
import {
    buildStaticCacheKey,
    disableStaticCache,
    getDefaultCache,
    isStaticCacheRequest,
    responseFromStaticCache,
    storeStaticCacheResponse
} from "./cache.mjs";

const MAX_FORWARD_COOKIE_BYTES = 12 * 1024;
const CLOUDFLARE_RUM_PATH = "/cdn-cgi/rum";

// All target cookies live under one token-scoped browser path so the proxy
// receives them on any target request and can apply the saved target attributes.
function commonCookiePath(tokenPrefix) {
    let path = tokenPrefix.endsWith("/") ? tokenPrefix : tokenPrefix + "/";
    return path.startsWith("/") ? path : "/" + path;
}
function appendFallbackPath(prefix, pathname) {
    return pathname === "/" ? prefix + "/" : prefix + pathname;
}
function sameSiteHostname(hostname) {
    const labels = String(hostname || "").toLowerCase().split(".").filter(Boolean);
    if (labels.length <= 2) {
        return labels.join(".");
    }
    const twoLevelSuffixes = new Set(["co.uk", "com.cn", "com.au", "co.jp", "co.kr", "com.br"]);
    const suffix = labels.slice(-2).join(".");
    return twoLevelSuffixes.has(suffix) ? labels.slice(-3).join(".") : suffix;
}

function isCloudflareRumRequest(targetUrl) {
    try {
        return new URL(targetUrl).pathname === CLOUDFLARE_RUM_PATH;
    } catch {
        return false;
    }
}

function isInternalCookieName(cookieName) {
    return /^(?:proxy_real_|siteproxy_|__siteproxy_)/i.test(String(cookieName || "").trim());
}

var proxyRequestMiddleware = async (context, next, options = {}) => {
    let configProvider = options.getConfig || getConfig;
    let protocolHostParser = options.pathname2protocol_host || parseProtocolHost;
    let responseBuilder = options.responseModification || buildProxyResponse;
    let fetchImpl = options.fetch || fetch;
    let config = configProvider();
    let { req: req } = context;
    let tokenPrefix = config.token_prefix;
    let proxyPrefix = config.proxy_url + tokenPrefix;
    let proxyHost = config.proxy_url.substring(config.proxy_url.indexOf("//") + 2);
    if (proxyHost.indexOf(":") !== -1) {
        proxyHost = proxyHost.substring(0, proxyHost.indexOf(":"));
    }
    // Resolve the upstream target. The token path is authoritative; Referer and
    // proxy cookies are only compatibility fallbacks for older pages.
    let requestUrl = new URL(req.extractedUrl);
    if (!requestUrl.pathname.startsWith(tokenPrefix)) {
        let referer = context.req.header("referer");
        if (referer && referer.startsWith(proxyPrefix)) {
            const refererTarget = targetFromProxyReferer(referer, proxyPrefix);
            if (refererTarget) {
                requestUrl.pathname = appendFallbackPath(
                    tokenPrefix + refererTarget.protocol + "/" + refererTarget.host,
                    requestUrl.pathname
                );
                req.extractedUrl = requestUrl.toString();
            }
        }
    }
    if (!requestUrl.pathname.startsWith(tokenPrefix)) {
        let cookieValues = parseCookieHeader(req.raw.headers.get("cookie") || "");
        let cookieProtocol = cookieValues.proxy_real_protocol;
        let cookieHost = cookieValues.proxy_real_host;
        if (
            hasValidProxyToken(cookieValues, tokenPrefix) &&
            cookieProtocol &&
            cookieHost &&
            (cookieProtocol === "http" || cookieProtocol === "https")
        ) {
            requestUrl.pathname = appendFallbackPath(
                tokenPrefix + cookieProtocol + "/" + cookieHost,
                requestUrl.pathname
            );
            req.extractedUrl = requestUrl.toString();
        }
    }
    if (!requestUrl.pathname.startsWith(tokenPrefix)) {
        return next();
    }
    let pathAfterPrefix = requestUrl.pathname.substring(tokenPrefix.length);
    let { protocol: targetProtocol, host: targetHost } = protocolHostParser(pathAfterPrefix);
    let fallbackCookieValues = parseCookieHeader(req.raw.headers.get("cookie") || "");
    if (
        (!targetProtocol || !targetHost) &&
        hasValidProxyToken(fallbackCookieValues, tokenPrefix)
    ) {
        targetProtocol = fallbackCookieValues.proxy_real_protocol;
        targetHost = fallbackCookieValues.proxy_real_host;
    }
    if (targetProtocol !== "http" && targetProtocol !== "https") {
        return next();
    }
    let targetOrigin = targetProtocol + "://" + targetHost;
    req.proxy_real_host = targetHost;
    req.proxy_real_protocol = targetProtocol;
    let rewritePath = (pathParam) => {
        const targetBase = tokenPrefix + targetProtocol + "/";
        const withoutToken = pathParam.startsWith(targetBase) ? pathParam.slice(targetBase.length) : pathParam;
        const hostEnd = withoutToken.indexOf("/");
        let unproxiedPath = hostEnd === -1 ? "" : withoutToken.slice(hostEnd);
        unproxiedPath = unproxyUrlString(unproxiedPath, config);
        if (unproxiedPath === "") {
            return "/";
        } else {
            return unproxiedPath;
        }
    };
    let targetUrl = targetOrigin + rewritePath(requestUrl.pathname) + requestUrl.search;
    try {
        await validateTargetUrl(targetUrl, { proxyUrl: config.proxy_url });
    } catch (error) {
        if (error instanceof BlockedTargetError) {
            context.res = new Response(error.message, {
                status: error.status || 403,
                headers: { "Content-Type": "text/plain; charset=utf-8" }
            });
            return;
        }
        throw error;
    }
    // Cloudflare Web Analytics posts telemetry to /cdn-cgi/rum on the target
    // origin. Proxying it only produces target-site 404s and leaks page activity,
    // so acknowledge it locally as a successful no-content report.
    if (isCloudflareRumRequest(targetUrl)) {
        context.res = new Response(null, {
            status: 204
        });
        return;
    }
    // Forward CORS preflight directly; no body rewriting is needed.
    if (context.req.method === "OPTIONS") {
        let optionsUrl = targetOrigin + rewritePath(requestUrl.pathname) + requestUrl.search;
        let optionsHeaders = new Headers(context.req.raw.headers);
        stripProxyHeaders(optionsHeaders);
        stripHopByHopHeaders(optionsHeaders);
        const optionsCookies = buildCookieHeaderForTarget(
            optionsHeaders.get("cookie") || "",
            optionsUrl,
            {
                method: "OPTIONS",
                headers: optionsHeaders
            }
        );
        if (optionsCookies.cookieHeader) {
            optionsHeaders.set("Cookie", optionsCookies.cookieHeader);
        } else {
            optionsHeaders.delete("cookie");
        }
        optionsHeaders.set("host", targetHost);
        let optionsResponse = await fetchImpl(optionsUrl, {
            method: "OPTIONS",
            headers: optionsHeaders,
            redirect: "manual"
        });
        context.res = optionsResponse;
        return;
    }
    req.proxy_real_host = targetHost;
    // Static GET responses may come from the Workers Cache API. Any cache
    // failure falls back to the normal upstream request.
    let staticCache = getDefaultCache();
    let staticCacheKey = null;
    if (staticCache && isStaticCacheRequest(context.req.raw)) {
        staticCacheKey = buildStaticCacheKey(proxyPrefix, targetProtocol, targetHost, targetUrl);
        try {
            const cached = await staticCache.match(staticCacheKey);
            if (cached) {
                context.res = responseFromStaticCache(cached);
                return;
            }
        } catch (cacheError) {
            staticCache = null;
            disableStaticCache(cacheError);
        }
    }
    // Build the upstream request headers. Internal cookies and proxy-identifying
    // headers are removed; cookies over the limit are expired client-side.
    let buildForwardHeaders = async (requestHeaders, protocolParam, hostParam) => {
        let activeConfig = configProvider();
        let proxyBase = activeConfig.proxy_url + activeConfig.token_prefix;
        let headerObject = {};
        let rawCookieHeader = "";
        requestHeaders.forEach((headerValue, headerName) => {
            headerObject[headerName] = headerValue;
            if (headerName.toLowerCase() === "cookie") {
                rawCookieHeader = headerValue;
            }
        });
        if (headerObject["siteproxy-real-referer"]) {
            try {
                const realReferer = new URL(headerObject["siteproxy-real-referer"]);
                headerObject.referer = realReferer.origin + "/";
                if (headerObject.origin) {
                    headerObject.origin = realReferer.origin;
                }
            } catch {
                // Keep the browser's Referer when the supplied page URL is invalid.
            }
        } else if (headerObject["siteproxy-newreferer"]) {
            headerObject.referer = headerObject["siteproxy-newreferer"];
            let refererUrl = new URL(headerObject["siteproxy-newreferer"]);
            if (headerObject.origin) {
                headerObject.origin = refererUrl.origin;
            }
        } else if (headerObject.referer && headerObject.referer.startsWith(proxyBase)) {
            headerObject.referer = headerObject.referer.substring(proxyBase.length);
            if (headerObject.referer.startsWith("/")) {
                headerObject.referer = headerObject.referer.substring(1);
            }
            if (headerObject.referer.startsWith("https/")) {
                headerObject.referer = "https://" + headerObject.referer.substring(6);
            } else if (headerObject.referer.startsWith("http/")) {
                headerObject.referer = "http://" + headerObject.referer.substring(5);
            }
            if (headerObject.origin) {
                try {
                    headerObject.origin = new URL(headerObject.referer).origin;
                } catch {
                    headerObject.origin = protocolParam + "://" + hostParam;
                }
            }
        } else if (headerObject.origin === activeConfig.proxy_url) {
            headerObject.origin = protocolParam + "://" + hostParam;
        }
        const secFetchSite = headerObject["sec-fetch-site"];
        if (secFetchSite && secFetchSite !== "none") {
            try {
                const pageUrl = headerObject.referer
                    ? new URL(headerObject.referer)
                    : headerObject.origin
                      ? new URL(headerObject.origin)
                      : null;
                const targetUrl = new URL(protocolParam + "://" + hostParam);
                if (pageUrl) {
                    headerObject["sec-fetch-site"] =
                        pageUrl.origin === targetUrl.origin
                            ? "same-origin"
                            : sameSiteHostname(pageUrl.hostname) === sameSiteHostname(targetUrl.hostname)
                              ? "same-site"
                              : "cross-site";
                }
            } catch {
                // Leave the browser's value if either origin cannot be parsed.
            }
        }
        if (rawCookieHeader) {
            let filteredCookies = buildCookieHeaderForTarget(rawCookieHeader, targetUrl, {
                method: context.req.method,
                headers: headerObject,
                pageUrl:
                    headerObject["siteproxy-real-referer"] ||
                    headerObject["siteproxy-newreferer"] ||
                    headerObject.referer ||
                    ""
            });
            let cookieHeader = filteredCookies.cookieHeader;
            if (cookieHeader) {
                let cookieLength = new TextEncoder().encode(cookieHeader).byteLength;
                if (cookieLength > MAX_FORWARD_COOKIE_BYTES) {
                    console.warn(
                        "Dropping oversized Cookie header for this request",
                        "bytes=" + cookieLength,
                        "limit=" + MAX_FORWARD_COOKIE_BYTES
                    );
                    req.cookieResetNames = filteredCookies.matchedStoredNames;
                    cookieHeader = "";
                }
            }
            for (const key of Object.keys(headerObject)) {
                if (key.toLowerCase() === "cookie") {
                    delete headerObject[key];
                }
            }
            if (cookieHeader) {
                headerObject["cookie"] = cookieHeader;
            }
        }
        return headerObject;
    };
    // Filter upstream response headers and scope Set-Cookie to the proxy path.
    let processResponseHeaders = async (responseHeaders, overflowHeaderTarget) => {
        let resultHeaders = new Headers();
        let setCookieValues = [];
        let maxHeaderLength = 16 * 1024;
        let unsafeResponseHeaders = new Set(UNSAFE_RESPONSE_HEADERS);
        let hopByHopHeaderNames = connectionHopByHopHeaderNames(responseHeaders);
        let reportOnlyHeaders = new Set([
            "report-to",
            "nel",
            "reporting-endpoints",
            "cross-origin-embedder-policy-report-only",
            "cross-origin-opener-policy-report-only",
            "permissions-policy-report-only",
            "content-security-policy-report-only"
        ]);
        let hasTransferEncoding = responseHeaders.has("transfer-encoding");
        responseHeaders.forEach((responseHeaderValue, responseHeaderName) => {
            let lowerName = responseHeaderName.toLowerCase();
            if (lowerName !== "set-cookie") {
                if (
                    unsafeResponseHeaders.has(lowerName) ||
                    reportOnlyHeaders.has(lowerName) ||
                    hopByHopHeaderNames.has(lowerName) ||
                    (lowerName === "content-length" && hasTransferEncoding)
                ) {
                    return;
                }
                if (responseHeaderValue && responseHeaderValue.length > maxHeaderLength) {
                    if ((responseHeaders.get("content-type") || "").toLowerCase().includes("text/event-stream")) {
                        console.log(
                            "Dropping oversized response header (streaming response):",
                            responseHeaderName,
                            "size=",
                            responseHeaderValue.length
                        );
                        return;
                    }
                    if (!overflowHeaderTarget) {
                        console.log(
                            "Dropping oversized response header (no service worker to unwrap it):",
                            responseHeaderName,
                            "size=",
                            responseHeaderValue.length
                        );
                        return;
                    }
                    overflowHeaderTarget[responseHeaderName] = responseHeaderValue;
                    console.log(
                        "Smuggling oversized response header via body:",
                        responseHeaderName,
                        "size=",
                        responseHeaderValue.length
                    );
                    return;
                }
                resultHeaders.set(responseHeaderName, responseHeaderValue);
            } else {
                setCookieValues.push(responseHeaderValue);
            }
        });
        let cookieStoragePath = commonCookiePath(tokenPrefix);
        let isHttpsProxy = requestUrl.protocol === "https:";
        let requestCookieHeader = context.req.raw.headers.get("cookie") || "";
        setCookieValues.forEach((setCookie) => {
            setCookie.split(/,(?!(?:\s+[0-9]{2}))/).forEach((cookie) => {
                const cookieName = cookie.match(/^([^=]+)=/);
                if (cookieName && isInternalCookieName(cookieName[1])) {
                    return;
                }
                const parsedCookie = parseSetCookieForUrl(cookie, targetUrl);
                if (!parsedCookie) {
                    return;
                }
                const storedName = encodeStoredCookieIdentity(
                    parsedCookie.name,
                    parsedCookie.domain,
                    parsedCookie.path
                );
                const existingCreation = findStoredCookieCreation(requestCookieHeader, storedName);
                let rewrittenCookie = buildStoredSetCookie(parsedCookie, {
                    proxyHost,
                    commonPath: cookieStoragePath,
                    isHttpsProxy,
                    creationTime: existingCreation === null ? Date.now() : existingCreation
                });
                resultHeaders.append("Set-Cookie", rewrittenCookie);
            });
        });
        for (const resetName of req.cookieResetNames || []) {
            if (String(resetName).startsWith(STORED_COOKIE_PREFIX)) {
                resultHeaders.append(
                    "Set-Cookie",
                    buildStoredDeletionSetCookie(resetName, {
                        proxyHost,
                        commonPath: cookieStoragePath,
                        isHttpsProxy
                    })
                );
            }
        }
        return resultHeaders;
    };
    // The final upstream URL. Only http/https is allowed by the checks above.
    req.proxy_target_url = targetUrl;
    let forwardHeaders;
    try {
        forwardHeaders = await buildForwardHeaders(context.req.raw.headers, targetProtocol, targetHost);
    } catch (headerError) {
        console.error("Error in proxyHeaderProcess:", headerError);
        context.res = new Response("Internal Server Error: Header processing failed", {
            status: 500
        });
        return;
    }
    let headerEntries = forwardHeaders;
    forwardHeaders = new Headers();
    for (let forwardHeaderName in headerEntries) {
        if (headerEntries.hasOwnProperty(forwardHeaderName)) {
            forwardHeaders.append(forwardHeaderName, headerEntries[forwardHeaderName]);
        }
    }
    let body = context.req.method !== "GET" ? await context.req.arrayBuffer() : undefined;
    if (body && body.byteLength === 0) {
        body = undefined;
    }
    stripProxyHeaders(forwardHeaders);
    stripHopByHopHeaders(forwardHeaders);
    forwardHeaders.set("host", targetHost);
    forwardHeaders.set("Accept-Encoding", "gzip");
    let proxyResponse;
    try {
        proxyResponse = await fetchImpl(targetUrl, {
            method: context.req.method,
            headers: forwardHeaders,
            body: body,
            redirect: "manual",
            decompress: false
        });
        if (proxyResponse.status >= 400) {
            console.warn(
                "Upstream returned " +
                    proxyResponse.status +
                    " for " +
                    targetUrl +
                    " (request " +
                    (req.requestId || "unknown") +
                    ")"
            );
        }
    } catch (fetchError) {
        console.error(
            "Fetch error occurred (request " + (req.requestId || "unknown") + "):",
            fetchError.message,
            "Proxy URL:",
            targetUrl,
            "Method:",
            context.req.method
        );
        context.res = new Response("Proxy fetch error", {
            status: 502
        });
        return;
    }
    // The service worker opts into the body-header envelope only when present.
    let oversizedHeaders = context.req.raw.headers.get("siteproxy-sw") === "1" ? {} : null;
    let newResHeaders = await processResponseHeaders(proxyResponse.headers, oversizedHeaders);
    let finalResponse = await responseBuilder({
        proxyResponse: proxyResponse,
        newResHeaders: newResHeaders,
        req: req,
        oversizedHeaders
    });
    context.res = finalResponse;
    if (staticCache && staticCacheKey) {
        await storeStaticCacheResponse(context, staticCache, staticCacheKey, finalResponse);
    }
};

export { proxyRequestMiddleware };

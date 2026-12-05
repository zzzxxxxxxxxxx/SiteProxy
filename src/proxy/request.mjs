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
    parseProtocolHost,
    parseCookieHeader,
    stripProxyCookies,
    rewriteSetCookie,
    stripProxyHeaders,
    isMalformedCookie,
    unproxyUrlString
} from "./cookies.mjs";
import { validateTargetUrl, BlockedTargetError } from "../security/target.mjs";
import { UNSAFE_RESPONSE_HEADERS } from "./headers.mjs";
import { targetFromProxyReferer } from "./referer.mjs";

const MAX_FORWARD_COOKIE_BYTES = 12 * 1024;
const CLOUDFLARE_RUM_PATH = "/cdn-cgi/rum";
const CLOUDFLARE_SPECULATION_PATH = "/cdn-cgi/speculation";

// Build the proxy-scoped cookie path used by response Set-Cookie and overflow
// cleanup, so both paths stay identical.
function cookiePathForTarget(tokenPrefix, protocol, host) {
    let path = tokenPrefix.endsWith("/") ? tokenPrefix : tokenPrefix + "/";
    path += protocol + "/" + host + "/";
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

function isCloudflareSpeculationRequest(targetUrl) {
    try {
        return new URL(targetUrl).pathname === CLOUDFLARE_SPECULATION_PATH;
    } catch {
        return false;
    }
}

function isInternalCookieName(cookieName) {
    return /^(?:proxy_real_|siteproxy_|__siteproxy_)/i.test(String(cookieName || "").trim());
}
function isInternalBrowserCookieName(cookieName) {
    const name = String(cookieName || "").trim();
    return (
        /^proxy_real_/i.test(name) ||
        (/^siteproxy_/i.test(name) && !/^siteproxy_h_/i.test(name)) ||
        /^__siteproxy_/i.test(name)
    );
}
function browserCookieNames(cookieHeader) {
    const names = new Set();
    for (const part of String(cookieHeader || "").split(";")) {
        const equalsIndex = part.indexOf("=");
        if (equalsIndex === -1) {
            continue;
        }
        const name = part.slice(0, equalsIndex).trim();
        if (
            !name ||
            name.length > 256 ||
            isInternalBrowserCookieName(name) ||
            !/^[!#$%&'*+\-.^_`|~0-9A-Za-z]+$/.test(name)
        ) {
            continue;
        }
        names.add(name);
    }
    return [...names];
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
        let cookieValues = parseCookieHeader(req.raw.headers.cookie || "");
        let cookieProtocol = cookieValues.proxy_real_protocol;
        let cookieHost = cookieValues.proxy_real_host;
        if (cookieProtocol && cookieHost && (cookieProtocol === "http" || cookieProtocol === "https")) {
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
    let fallbackCookieValues = parseCookieHeader(req.raw.headers.cookie || "");
    if (!targetProtocol || !targetHost) {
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
    // Cloudflare may also treat /cdn-cgi/speculation differently for Worker
    // subrequests than for browser requests. Return a valid empty rule set so
    // speculative prefetching stays disabled without producing repeated 404s.
    if (isCloudflareSpeculationRequest(targetUrl)) {
        context.res = new Response('{"prefetch":[],"prerender":[]}', {
            status: 200,
            headers: {
                "Content-Type": "application/speculationrules+json",
                "Cache-Control": "no-store"
            }
        });
        return;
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
    // Build the upstream request headers. Internal cookies and proxy-identifying
    // headers are removed; cookies over the limit are expired client-side.
    let buildForwardHeaders = async (requestHeaders, protocolParam, hostParam) => {
        let activeConfig = configProvider();
        let proxyBase = activeConfig.proxy_url + activeConfig.token_prefix;
        let headerObject = {};
        requestHeaders.forEach((headerValue, headerName) => {
            headerObject[headerName] = headerValue;
        });
        let cookieHeader = "";
        let cookieName = null;
        let rawCookieHeader = "";
        for (let cookieHeaderKey in headerObject) {
            if (cookieHeaderKey.toLowerCase() === "cookie") {
                cookieHeader = headerObject[cookieHeaderKey];
                rawCookieHeader = cookieHeader;
                cookieName = cookieHeaderKey;
                break;
            }
        }
        if (cookieHeader) {
            let strippedCookie = stripProxyCookies(cookieHeader);
            if (strippedCookie) {
                headerObject[cookieName] = strippedCookie;
            } else {
                delete headerObject[cookieName];
            }
            cookieHeader = strippedCookie;
        }
        if (cookieHeader) {
            let cookieLength = new TextEncoder().encode(cookieHeader).byteLength;
            if (cookieLength > MAX_FORWARD_COOKIE_BYTES) {
                console.warn(
                    "Dropping oversized Cookie header for this request",
                    "bytes=" + cookieLength,
                    "limit=" + MAX_FORWARD_COOKIE_BYTES
                );
                req.cookieResetNames = browserCookieNames(rawCookieHeader);
                delete headerObject[cookieName];
                cookieHeader = "";
            }
        }
        if (headerObject["siteproxy-newreferer"]) {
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
        return headerObject;
    };
    // Filter upstream response headers and scope Set-Cookie to the proxy path.
    let processResponseHeaders = async (responseHeaders, overflowHeaderTarget) => {
        let resultHeaders = new Headers();
        let setCookieValues = [];
        let maxHeaderLength = 16 * 1024;
        let unsafeResponseHeaders = new Set(UNSAFE_RESPONSE_HEADERS);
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
        let cookiePath = cookiePathForTarget(tokenPrefix, targetProtocol, targetHost);
        setCookieValues.forEach((setCookie) => {
            setCookie.split(/,(?!(?:\s+[0-9]{2}))/).forEach((cookie) => {
                if (isMalformedCookie(cookie)) {
                    return;
                }
                const cookieName = cookie.match(/^([^=]+)=/);
                if (cookieName && isInternalCookieName(cookieName[1])) {
                    return;
                }
                let rewrittenCookie = rewriteSetCookie(cookie, proxyHost, cookiePath);
                resultHeaders.append("Set-Cookie", rewrittenCookie);
            });
        });
        for (const resetName of req.cookieResetNames || []) {
            const deletion =
                resetName +
                "=; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT; Path=" +
                cookiePath;
            resultHeaders.append("Set-Cookie", deletion + "; Domain=" + proxyHost);
            resultHeaders.append("Set-Cookie", deletion);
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
    context.res = await responseBuilder({
        proxyResponse: proxyResponse,
        newResHeaders: newResHeaders,
        req: req,
        oversizedHeaders
    });
};

export { proxyRequestMiddleware };

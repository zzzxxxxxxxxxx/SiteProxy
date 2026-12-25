/**
 * Static response caching through the Workers Cache API.
 *
 * Caching is best-effort: runtimes without a configured cache service simply
 * bypass lookup and storage, while Cloudflare Workers uses the zone cache.
 */

export const MAX_STATIC_CACHE_BYTES = 16 * 1024 * 1024;
export const DEFAULT_STATIC_CACHE_MAX_AGE = 300;

const STATIC_CONTENT_TYPE_PREFIXES = ["image/", "font/", "audio/", "video/"];
const STATIC_CONTENT_TYPES = new Set([
    "text/css",
    "text/javascript",
    "text/ecmascript",
    "application/javascript",
    "application/x-javascript",
    "application/ecmascript",
    "application/wasm",
    "application/pdf",
    "application/manifest+json",
    "application/vnd.apple.mpegurl",
    "application/x-mpegurl",
    "application/dash+xml",
    "application/vnd.ms-fontobject",
    "application/x-font-ttf",
    "application/x-font-opentype",
    "application/font-woff",
    "application/font-woff2"
]);

let cacheUnavailable = false;

function cacheControlDirectives(value) {
    const directives = new Map();
    for (const part of String(value || "").toLowerCase().split(",")) {
        const trimmed = part.trim();
        if (!trimmed) {
            continue;
        }
        const equalsIndex = trimmed.indexOf("=");
        const name = (equalsIndex === -1 ? trimmed : trimmed.slice(0, equalsIndex)).trim();
        const directiveValue =
            equalsIndex === -1
                ? ""
                : trimmed.slice(equalsIndex + 1).trim().replace(/^"|"$/g, "");
        if (name) {
            directives.set(name, directiveValue);
        }
    }
    return directives;
}

function isZeroMaxAge(directives) {
    return (
        (directives.has("max-age") && Number(directives.get("max-age")) === 0) ||
        (directives.has("s-maxage") && Number(directives.get("s-maxage")) === 0)
    );
}

function mediaTypeOf(contentType) {
    return String(contentType || "")
        .split(";")[0]
        .trim()
        .toLowerCase();
}

function isStaticContentType(mediaType) {
    if (!mediaType) {
        return false;
    }
    if (STATIC_CONTENT_TYPE_PREFIXES.some((prefix) => mediaType.startsWith(prefix))) {
        return true;
    }
    return STATIC_CONTENT_TYPES.has(mediaType);
}

export function disableStaticCache(error) {
    if (cacheUnavailable) {
        return;
    }
    cacheUnavailable = true;
    if (error) {
        console.warn("Static cache unavailable; bypassing:", error.message || error);
    }
}

export function getDefaultCache() {
    if (cacheUnavailable) {
        return null;
    }
    try {
        if (typeof caches === "undefined" || !caches.default) {
            return null;
        }
        const cache = caches.default;
        if (typeof cache.match !== "function" || typeof cache.put !== "function") {
            return null;
        }
        return cache;
    } catch {
        return null;
    }
}

export function isStaticCacheRequest(request) {
    if (!request || request.method !== "GET") {
        return false;
    }
    const headers = request.headers;
    if (headers.has("authorization") || headers.has("range") || headers.has("upgrade")) {
        return false;
    }
    if (headers.get("siteproxy-sw") === "1") {
        return false;
    }
    const directives = cacheControlDirectives(headers.get("cache-control"));
    if (directives.has("no-cache") || directives.has("no-store") || isZeroMaxAge(directives)) {
        return false;
    }
    const pragma = String(headers.get("pragma") || "").toLowerCase();
    if (/(?:^|,)\s*no-cache\b/.test(pragma)) {
        return false;
    }
    return true;
}

export function buildStaticCacheKey(proxyPrefix, targetProtocol, targetHost, targetUrl) {
    let targetPathAndQuery = String(targetUrl || "");
    try {
        const target = new URL(targetUrl);
        targetPathAndQuery = target.pathname + target.search;
    } catch {
        // Keep the original target URL if it cannot be parsed.
    }
    return new Request(proxyPrefix + targetProtocol + "/" + targetHost + targetPathAndQuery, {
        method: "GET"
    });
}

export function isStaticCacheResponse(response) {
    if (!response || response.status !== 200 || response.body === null) {
        return false;
    }
    const headers = response.headers;
    if (headers.has("set-cookie")) {
        return false;
    }
    const directives = cacheControlDirectives(headers.get("cache-control"));
    if (
        directives.has("private") ||
        directives.has("no-store") ||
        directives.has("no-cache") ||
        isZeroMaxAge(directives)
    ) {
        return false;
    }
    const vary = String(headers.get("vary") || "").toLowerCase();
    if (vary) {
        for (const part of vary.split(",")) {
            const name = part.trim();
            if (name === "*" || name === "cookie" || name === "authorization") {
                return false;
            }
        }
    }
    if (!isStaticContentType(mediaTypeOf(headers.get("content-type")))) {
        return false;
    }
    const contentLength = headers.get("content-length");
    if (contentLength !== null) {
        const length = Number(contentLength);
        if (!Number.isFinite(length) || length > MAX_STATIC_CACHE_BYTES) {
            return false;
        }
    }
    return true;
}

export function createCacheableResponse(response) {
    const cloned = response.clone();
    const headers = new Headers(cloned.headers);
    const directives = cacheControlDirectives(headers.get("cache-control"));
    if (!directives.has("max-age") && !directives.has("s-maxage")) {
        const existing = headers.get("cache-control");
        headers.set(
            "cache-control",
            (existing ? existing + ", " : "public, ") +
                "max-age=" +
                DEFAULT_STATIC_CACHE_MAX_AGE
        );
    }
    return new Response(cloned.body, {
        status: cloned.status,
        statusText: cloned.statusText,
        headers
    });
}

export function responseFromStaticCache(cached) {
    return new Response(cached.body, {
        status: cached.status,
        statusText: cached.statusText,
        headers: new Headers(cached.headers)
    });
}

export async function storeStaticCacheResponse(context, cache, key, response) {
    if (!cache || !isStaticCacheResponse(response)) {
        return;
    }
    let cacheable;
    try {
        cacheable = createCacheableResponse(response);
    } catch (error) {
        disableStaticCache(error);
        return;
    }
    const storePromise = Promise.resolve()
        .then(() => cache.put(key, cacheable))
        .catch((error) => {
            disableStaticCache(error);
        });
    let executionCtx = null;
    try {
        executionCtx = context?.executionCtx || null;
    } catch {
        executionCtx = null;
    }
    if (executionCtx && typeof executionCtx.waitUntil === "function") {
        executionCtx.waitUntil(storePromise);
        return;
    }
    await storePromise;
}

/**
 * Scramjet migration routes.
 *
 * The outer page is a small shell. It registers this token-scoped Service
 * Worker, loads the embedded Scramjet runtime, and lets the Service Worker
 * rewrite and route the target page. The Worker only supplies the static
 * runtime, the HTTP transport envelope, the WebSocket bridge, and target
 * validation.
 */

import { getConfig, normalizeTokenPrefix } from "../config.mjs";
import { validateTargetUrl } from "../security/target.mjs";
import { handleScramjetTransport, TRANSPORT_PATH_SUFFIX } from "../proxy/scramjet-transport.mjs";
import { WEBSOCKET_PATH_SUFFIX } from "../proxy/scramjet-websocket.mjs";
import { isScramjetShellPath } from "./paths.mjs";
import {
    scramjetScriptSource,
    scramjetWasmBase64,
    scramjetControllerApiSource,
    scramjetControllerInjectSource,
    scramjetControllerSwSource,
    scramjetUtilsSource,
    scramjetShellHtml,
    scramjetTransportSource,
    scramjetBootstrapSource
} from "../embedded/scramjet.mjs";

const JAVASCRIPT_CONTENT_TYPE = "text/javascript; charset=utf-8";
const ASSET_CACHE_CONTROL = "public, max-age=300";

let wasmBytesCache = null;
let serviceWorkerSourceCache = null;

function wasmBytes() {
    if (!wasmBytesCache) {
        const binary = atob(scramjetWasmBase64);
        const bytes = new Uint8Array(binary.length);
        for (let index = 0; index < binary.length; index++) {
            bytes[index] = binary.charCodeAt(index);
        }
        wasmBytesCache = bytes;
    }
    return wasmBytesCache;
}

function serviceWorkerSource() {
    if (!serviceWorkerSourceCache) {
        serviceWorkerSourceCache =
            scramjetControllerSwSource +
            `
self.addEventListener("fetch", (event) => {
    if (self.$scramjetController && self.$scramjetController.shouldRoute(event)) {
        event.respondWith(self.$scramjetController.route(event));
    }
});
`;
    }
    return serviceWorkerSourceCache;
}

function shellResponse(tokenPrefix) {
    const prefixJson = JSON.stringify(tokenPrefix).replace(/</g, "\\u003c");
    const html = scramjetShellHtml.replaceAll("__SITEPROXY_PREFIX_JSON__", prefixJson);
    return new Response(html, {
        status: 200,
        headers: {
            "Content-Type": "text/html; charset=utf-8",
            "Cache-Control": "no-store",
            // Keep the shell cross-origin isolated so Scramjet can preserve
            // target pages that need SharedArrayBuffer/WASM threads.
            "Cross-Origin-Opener-Policy": "same-origin",
            "Cross-Origin-Embedder-Policy": "require-corp"
        }
    });
}

function assetResponse(name) {
    const assets = {
        "scramjet.js": [scramjetScriptSource, JAVASCRIPT_CONTENT_TYPE],
        "controller.api.js": [scramjetControllerApiSource, JAVASCRIPT_CONTENT_TYPE],
        "controller.inject.js": [scramjetControllerInjectSource, JAVASCRIPT_CONTENT_TYPE],
        "scramjet-utils.js": [scramjetUtilsSource, JAVASCRIPT_CONTENT_TYPE],
        "transport.js": [scramjetTransportSource, JAVASCRIPT_CONTENT_TYPE],
        "bootstrap.js": [scramjetBootstrapSource, JAVASCRIPT_CONTENT_TYPE]
    };
    if (name === "scramjet.wasm") {
        return new Response(wasmBytes(), {
            status: 200,
            headers: {
                "Content-Type": "application/wasm",
                "Cache-Control": ASSET_CACHE_CONTROL
            }
        });
    }
    const asset = Object.hasOwn(assets, name) ? assets[name] : null;
    if (!asset) {
        return null;
    }
    return new Response(asset[0], {
        status: 200,
        headers: {
            "Content-Type": asset[1],
            "Cache-Control": ASSET_CACHE_CONTROL
        }
    });
}

function parseShellTarget(pathname, search, hash, tokenPrefix) {
    const rest = pathname.slice(tokenPrefix.length);
    const match = rest.match(/^(https?)\/([^/]+)(\/.*)?$/i);
    if (!match) {
        return null;
    }
    let target;
    try {
        target = new URL(match[1].toLowerCase() + "://" + match[2] + (match[3] || "/"));
    } catch {
        return null;
    }
    target.search = search;
    target.hash = hash;
    return target;
}

export async function serveScramjetRequests(context, next) {
    const config = getConfig();
    const tokenPrefix = normalizeTokenPrefix(config.token_prefix);
    const requestUrl = new URL(context.req.url);
    const pathname = requestUrl.pathname;
    const method = context.req.method;

    if (pathname === tokenPrefix + "sw.js") {
        if (method !== "GET" && method !== "HEAD") {
            return context.text("Method Not Allowed", 405);
        }
        return new Response(serviceWorkerSource(), {
            status: 200,
            headers: {
                "Content-Type": JAVASCRIPT_CONTENT_TYPE,
                "Cache-Control": "no-cache, no-store, must-revalidate"
            }
        });
    }

    if (pathname.startsWith(tokenPrefix + "scramjet/")) {
        if (method !== "GET" && method !== "HEAD") {
            return context.text("Method Not Allowed", 405);
        }
        const name = pathname.slice((tokenPrefix + "scramjet/").length);
        const response = assetResponse(name);
        if (!response) {
            return context.text("Not Found", 404);
        }
        return response;
    }

    if (pathname === tokenPrefix + TRANSPORT_PATH_SUFFIX) {
        return handleScramjetTransport(context.req.raw, { proxyUrl: config.proxy_url });
    }

    if (pathname === tokenPrefix + WEBSOCKET_PATH_SUFFIX) {
        return context.text("Expected WebSocket upgrade", 426);
    }

    if (isScramjetShellPath(pathname, tokenPrefix)) {
        if (method !== "GET" && method !== "HEAD") {
            return context.text("Method Not Allowed", 405);
        }
        const target = parseShellTarget(pathname, requestUrl.search, requestUrl.hash, tokenPrefix);
        if (!target) {
            return context.text("Invalid target URL", 400);
        }
        try {
            await validateTargetUrl(target, { proxyUrl: config.proxy_url });
        } catch (error) {
            return context.text(error.message || "Target address is not allowed", error.status || 400);
        }
        return shellResponse(tokenPrefix);
    }

    await next();
}

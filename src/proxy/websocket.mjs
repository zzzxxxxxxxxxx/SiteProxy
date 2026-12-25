/**
 * WebSocket proxying for the Workers/workerd runtime.
 *
 * Browser WebSockets use the normal target path with the upstream
 * `siteproxy_ws_origin` marker, so path-scoped target cookies are sent by the
 * browser. The marker is removed before the upstream handshake and the Worker
 * returns the upstream WebSocket directly.
 */

import { getConfig } from "../config.mjs";
import { buildCookieHeaderForTarget, stripProxyHeaders } from "./cookies.mjs";
import { validateTargetUrl, BlockedTargetError } from "../security/target.mjs";

const WS_ORIGIN_PARAM = "siteproxy_ws_origin";

function decodeQueryValue(pair) {
    const equalsIndex = pair.indexOf("=");
    if (equalsIndex === -1) {
        return "";
    }
    try {
        return decodeURIComponent(pair.slice(equalsIndex + 1));
    } catch {
        return "";
    }
}

function removeWebSocketParams(search) {
    const pairs = String(search || "")
        .replace(/^\?/, "")
        .split("&")
        .filter(Boolean);
    let pageOrigin = "";
    const kept = [];
    for (const pair of pairs) {
        const name = pair.split("=", 1)[0];
        if (name === WS_ORIGIN_PARAM) {
            pageOrigin = decodeQueryValue(pair);
            continue;
        }
        kept.push(pair);
    }
    return {
        search: kept.length ? "?" + kept.join("&") : "",
        pageOrigin
    };
}

function normalizePageOrigin(value, targetUrl) {
    if (!value) {
        return targetUrl.origin;
    }
    try {
        const origin = new URL(value, targetUrl).origin;
        return origin.startsWith("http://") || origin.startsWith("https://") ? origin : targetUrl.origin;
    } catch {
        return targetUrl.origin;
    }
}

export async function parseWebSocketTarget(requestUrl, config = getConfig()) {
    const url = requestUrl instanceof URL ? requestUrl : new URL(requestUrl);
    const tokenPrefix = config.token_prefix.endsWith("/") ? config.token_prefix : config.token_prefix + "/";
    if (!url.pathname.startsWith(tokenPrefix)) {
        throw new BlockedTargetError("WebSocket request is outside the configured token prefix");
    }
    const rest = url.pathname.slice(tokenPrefix.length);
    const match = rest.match(/^(https?|wss?)\/([^/]+)(\/.*)?$/i);
    if (!match) {
        throw new BlockedTargetError("Invalid WebSocket target");
    }
    const rawProtocol = match[1].toLowerCase();
    const targetProtocol = rawProtocol === "ws" || rawProtocol === "http" ? "http" : "https";
    const targetHost = match[2];
    const targetPath = match[3] || "/";
    const query = removeWebSocketParams(url.search);
    const targetUrl = new URL(targetProtocol + "://" + targetHost + targetPath + query.search);
    await validateTargetUrl(targetUrl, { proxyUrl: config.proxy_url });
    return {
        targetUrl,
        pageOrigin: normalizePageOrigin(query.pageOrigin, targetUrl)
    };
}

export function upstreamWebSocketHeaders(requestHeaders, target) {
    const headers = new Headers(requestHeaders);
    stripProxyHeaders(headers);
    headers.set("Origin", target.pageOrigin || target.targetUrl.origin);
    const cookie = buildCookieHeaderForTarget(
        headers.get("cookie") || "",
        target.targetUrl,
        {
            method: "GET",
            headers,
            pageUrl: target.pageOrigin
        }
    ).cookieHeader;
    if (cookie) {
        headers.set("Cookie", cookie);
    } else {
        headers.delete("cookie");
    }
    for (const name of ["sec-websocket-key", "sec-websocket-version", "sec-websocket-extensions"]) {
        headers.delete(name);
    }
    headers.set("Host", target.targetUrl.host);
    headers.set("Upgrade", "websocket");
    headers.set("Connection", "Upgrade");
    return headers;
}

export async function handleWorkerWebSocket(request, { proxyUrl, tokenPrefix } = {}) {
    const config = {
        ...getConfig(),
        proxy_url: proxyUrl || getConfig().proxy_url,
        token_prefix: tokenPrefix || getConfig().token_prefix
    };
    let target;
    try {
        target = await parseWebSocketTarget(new URL(request.url), config);
    } catch (error) {
        return new Response(error.message, { status: error.status || 400 });
    }
    const headers = upstreamWebSocketHeaders(request.headers, target);
    let upstream;
    try {
        upstream = await fetch(target.targetUrl.href, { headers });
    } catch (error) {
        return new Response("WebSocket upstream unreachable: " + error.message, { status: 502 });
    }
    if (!upstream.webSocket) {
        return new Response("WebSocket upstream refused the connection (HTTP " + upstream.status + ")", {
            status: upstream.status >= 400 ? upstream.status : 502
        });
    }

    const acceptedProtocol = upstream.headers.get("Sec-WebSocket-Protocol");
    return new Response(null, {
        status: 101,
        webSocket: upstream.webSocket,
        headers: acceptedProtocol ? { "Sec-WebSocket-Protocol": acceptedProtocol } : undefined
    });
}

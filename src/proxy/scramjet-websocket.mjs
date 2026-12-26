/**
 * WebSocket bridge for Scramjet.
 *
 * The shell transport opens a browser WebSocket to the Worker, sends a small
 * JSON handshake naming the target URL, protocols, and headers, and the Worker
 * opens the upstream WebSocket with fetch. Frames are forwarded in both
 * directions without involving Wisp or TCP.
 */

import { validateTargetUrl } from "../security/target.mjs";
import { isHopByHopHeaderName } from "./headers.mjs";

export const WEBSOCKET_PATH_SUFFIX = "__siteproxy/ws";
export const MAX_WEBSOCKET_HANDSHAKE_BYTES = 64 * 1024;
export const MAX_PENDING_MESSAGES = 64;
export const MAX_PENDING_BYTES = 1024 * 1024;
const UPSTREAM_HANDSHAKE_TIMEOUT_MS = 30000;
const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

const SKIPPED_UPSTREAM_HEADERS = new Set([
    "host",
    "content-length",
    "sec-websocket-key",
    "sec-websocket-version",
    "sec-websocket-extensions",
    "sec-websocket-protocol",
    "accept-encoding"
]);

function sendData(socket, data) {
    try {
        if (typeof data === "string" || data instanceof ArrayBuffer) {
            socket.send(data);
        } else if (ArrayBuffer.isView(data)) {
            socket.send(new Uint8Array(data.buffer, data.byteOffset, data.byteLength));
        } else if (data && typeof data.arrayBuffer === "function") {
            data.arrayBuffer().then((buffer) => {
                try {
                    socket.send(buffer);
                } catch {}
            }, () => {});
        } else {
            socket.send(data);
        }
    } catch {}
}

function safeClose(socket, code, reason) {
    let safeCode = 1000;
    if (
        Number.isInteger(code) &&
        ((code >= 1000 && code <= 1014 && code !== 1004 && code !== 1005 && code !== 1006 && code !== 1015) ||
            (code >= 3000 && code <= 4999))
    ) {
        safeCode = code;
    }
    const safeReason = typeof reason === "string" ? reason.slice(0, 120) : "";
    try {
        socket.close(safeCode, safeReason);
    } catch {
        try {
            socket.close(1000, "");
        } catch {}
    }
}

function sendError(server, message) {
    sendData(server, JSON.stringify({ type: "error", message }));
    safeClose(server, 1000, "");
}

function upstreamHeaders(rawHeaders, targetUrl, protocols) {
    const headers = new Headers();
    if (Array.isArray(rawHeaders)) {
        for (const pair of rawHeaders) {
            if (!Array.isArray(pair) || pair.length < 2) {
                continue;
            }
            const name = String(pair[0]);
            const lower = name.toLowerCase();
            if (SKIPPED_UPSTREAM_HEADERS.has(lower) || isHopByHopHeaderName(lower)) {
                continue;
            }
            try {
                headers.append(name, String(pair[1]));
            } catch {}
        }
    }
    const protocolList = [];
    if (Array.isArray(protocols)) {
        if (protocols.length > 16) {
            throw new Error("Too many WebSocket subprotocols");
        }
        for (const value of protocols) {
            const protocol = String(value);
            if (
                !protocol ||
                protocol.length > 128 ||
                !/^[A-Za-z0-9!#$%&'*+\-.^_|~]+$/.test(protocol)
            ) {
                throw new Error("Invalid WebSocket subprotocol");
            }
            protocolList.push(protocol);
        }
    }
    if (protocolList.length > 0) {
        headers.set("Sec-WebSocket-Protocol", protocolList.join(", "));
    }
    headers.set("Host", targetUrl.host);
    headers.set("Upgrade", "websocket");
    headers.set("Connection", "Upgrade");
    return headers;
}

function targetUrlFromHandshake(handshake) {
    if (!handshake || typeof handshake.url !== "string") {
        throw new Error("WebSocket handshake is missing the target URL");
    }
    const target = new URL(handshake.url);
    if (target.protocol === "ws:") {
        target.protocol = "http:";
    } else if (target.protocol === "wss:") {
        target.protocol = "https:";
    }
    return target;
}

function parseHandshake(data) {
    let text;
    let byteLength;
    if (typeof data === "string") {
        text = data;
        byteLength = textEncoder.encode(text).byteLength;
    } else if (data instanceof ArrayBuffer) {
        byteLength = data.byteLength;
        text = textDecoder.decode(new Uint8Array(data));
    } else if (ArrayBuffer.isView(data)) {
        byteLength = data.byteLength;
        text = textDecoder.decode(new Uint8Array(data.buffer, data.byteOffset, data.byteLength));
    } else {
        throw new Error("WebSocket handshake must be text");
    }
    if (byteLength > MAX_WEBSOCKET_HANDSHAKE_BYTES) {
        throw new Error("WebSocket handshake is too large");
    }
    let handshake;
    try {
        handshake = JSON.parse(text);
    } catch (error) {
        throw new Error("WebSocket handshake is not valid JSON: " + error.message);
    }
    if (!handshake || handshake.type !== "connect") {
        throw new Error("Invalid WebSocket handshake");
    }
    return handshake;
}

function messageByteLength(data) {
    if (typeof data === "string") {
        return data.length * 2;
    }
    if (data instanceof ArrayBuffer || ArrayBuffer.isView(data)) {
        return data.byteLength;
    }
    if (data && typeof data.size === "number") {
        return data.size;
    }
    return 0;
}

function isValidUpgrade(request) {
    return (request.headers.get("Upgrade") || "").toLowerCase() === "websocket";
}

export function isScramjetWebSocketPath(pathname, tokenPrefix) {
    return pathname === tokenPrefix + WEBSOCKET_PATH_SUFFIX;
}

export async function handleScramjetWebSocket(request, { proxyUrl = "" } = {}) {
    if (!isValidUpgrade(request)) {
        return new Response("Expected WebSocket upgrade", { status: 426 });
    }
    if (typeof WebSocketPair === "undefined") {
        return new Response("WebSocket is not available", { status: 503 });
    }
    const pair = new WebSocketPair();
    const client = pair[0];
    const server = pair[1];
    server.accept();

    let handshakeStarted = false;
    let upstreamSocket = null;
    let closed = false;
    const pending = [];
    let pendingBytes = 0;
    let handshakeTimer = null;
    let upstreamAbort = null;

    const stopHandshakeTimer = () => {
        if (handshakeTimer !== null) {
            clearTimeout(handshakeTimer);
            handshakeTimer = null;
        }
    };
    const abortUpstreamHandshake = () => {
        if (!upstreamSocket && upstreamAbort) {
            try {
                upstreamAbort.abort();
            } catch {}
            upstreamAbort = null;
        }
    };

    server.addEventListener("message", (event) => {
        if (closed) {
            return;
        }
        if (!handshakeStarted) {
            handshakeStarted = true;
            void (async () => {
                let target;
                let handshake;
                try {
                    handshake = parseHandshake(event.data);
                    target = targetUrlFromHandshake(handshake);
                    await validateTargetUrl(target, { proxyUrl });
                } catch (error) {
                    sendError(server, error.message || "Invalid WebSocket target");
                    closed = true;
                    stopHandshakeTimer();
                    return;
                }
                let headers;
                try {
                    headers = upstreamHeaders(handshake.headers, target, handshake.protocols);
                } catch (error) {
                    sendError(server, error.message || "Invalid WebSocket handshake headers");
                    closed = true;
                    stopHandshakeTimer();
                    return;
                }
                const abortController = new AbortController();
                upstreamAbort = abortController;
                let upstream;
                try {
                    upstream = await fetch(target.href, {
                        headers,
                        redirect: "manual",
                        signal: abortController.signal
                    });
                } catch (error) {
                    if (upstreamAbort === abortController) {
                        upstreamAbort = null;
                    }
                    stopHandshakeTimer();
                    console.error("Scramjet WebSocket upstream unreachable for " + target.href + ":", error);
                    if (!closed) {
                        sendError(server, "WebSocket upstream unreachable");
                        closed = true;
                    }
                    return;
                }
                if (upstreamAbort === abortController) {
                    upstreamAbort = null;
                }
                stopHandshakeTimer();
                if (closed) {
                    if (upstream.webSocket) {
                        try {
                            upstream.webSocket.accept();
                            upstream.webSocket.close(1000, "");
                        } catch {}
                    }
                    return;
                }
                if (!upstream.webSocket) {
                    sendError(server, "WebSocket upstream refused the connection (HTTP " + upstream.status + ")");
                    closed = true;
                    return;
                }
                upstreamSocket = upstream.webSocket;
                upstreamSocket.addEventListener("message", (messageEvent) => {
                    if (closed) {
                        return;
                    }
                    sendData(server, messageEvent.data);
                });
                upstreamSocket.addEventListener("close", (closeEvent) => {
                    if (closed) {
                        return;
                    }
                    closed = true;
                    safeClose(server, closeEvent.code, closeEvent.reason);
                });
                upstreamSocket.addEventListener("error", () => {
                    if (closed) {
                        return;
                    }
                    sendError(server, "WebSocket upstream error");
                    closed = true;
                });
                upstreamSocket.accept();
                sendData(server, JSON.stringify({
                    type: "open",
                    protocol: upstream.headers.get("Sec-WebSocket-Protocol") || "",
                    extensions: upstream.headers.get("Sec-WebSocket-Extensions") || ""
                }));
                while (pending.length > 0) {
                    const queued = pending.shift();
                    pendingBytes -= messageByteLength(queued);
                    sendData(upstreamSocket, queued);
                }
            })();
            return;
        }
        if (!upstreamSocket) {
            const size = messageByteLength(event.data);
            if (pending.length >= MAX_PENDING_MESSAGES || pendingBytes + size > MAX_PENDING_BYTES) {
                sendError(server, "WebSocket handshake buffered too much data");
                closed = true;
                abortUpstreamHandshake();
                stopHandshakeTimer();
                return;
            }
            pending.push(event.data);
            pendingBytes += size;
            return;
        }
        sendData(upstreamSocket, event.data);
    });
    server.addEventListener("close", (event) => {
        if (closed) {
            return;
        }
        closed = true;
        stopHandshakeTimer();
        abortUpstreamHandshake();
        if (upstreamSocket) {
            safeClose(upstreamSocket, event.code, event.reason);
        }
    });
    server.addEventListener("error", () => {
        if (closed) {
            return;
        }
        closed = true;
        stopHandshakeTimer();
        abortUpstreamHandshake();
        if (upstreamSocket) {
            safeClose(upstreamSocket, 1011, "");
        }
    });

    handshakeTimer = setTimeout(() => {
        if (closed || upstreamSocket) {
            return;
        }
        sendError(server, "WebSocket upstream handshake timed out");
        closed = true;
        abortUpstreamHandshake();
        stopHandshakeTimer();
    }, UPSTREAM_HANDSHAKE_TIMEOUT_MS);

    return new Response(null, {
        status: 101,
        webSocket: client
    });
}

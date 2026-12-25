import assert from "node:assert/strict";
import test from "node:test";
import { BlockedTargetError } from "../src/security/target.mjs";
import { handleWorkerWebSocket, parseWebSocketTarget } from "../src/proxy/websocket.mjs";

const config = {
    proxy_url: "https://proxy.example",
    token_prefix: "/default/"
};

test("WebSocket targets use the normal target path and strip bridge parameters", async () => {
    const requestUrl = new URL(
        "https://proxy.example/default/https/example.com/socket?room=1&siteproxy_ws_origin=https%3A%2F%2Fexample.com"
    );
    const target = await parseWebSocketTarget(requestUrl, config);
    assert.equal(target.targetUrl.href, "https://example.com/socket?room=1");
    assert.equal(target.pageOrigin, "https://example.com");
});

test("WebSocket targets cannot point at private addresses", async () => {
    await assert.rejects(
        parseWebSocketTarget(
            new URL("https://proxy.example/default/https/127.0.0.1/socket"),
            config
        ),
        BlockedTargetError
    );
});

test("Worker WebSocket requests forward upstream-style headers and return the upstream socket", async () => {
    const originalFetch = globalThis.fetch;
    const originalResponse = globalThis.Response;
    const upstreamSocket = { test: "socket" };
    let captured = null;
    globalThis.fetch = async (url, init) => {
        captured = {
            url: String(url),
            headers: new Headers(init.headers)
        };
        return {
            status: 101,
            headers: new Headers({ "Sec-WebSocket-Protocol": "chat" }),
            webSocket: upstreamSocket
        };
    };
    globalThis.Response = class {
        constructor(body, init = {}) {
            this.body = body;
            this.status = init.status || 200;
            this.webSocket = init.webSocket;
            this.headers = new Headers(init.headers);
        }
    };
    try {
        const response = await handleWorkerWebSocket(
            new Request(
                "https://proxy.example/default/https/example.com/socket?room=1&siteproxy_ws_origin=https%3A%2F%2Fexample.com",
                {
                    headers: {
                        Upgrade: "websocket",
                        Connection: "Upgrade",
                        "Sec-WebSocket-Key": "key",
                        "Sec-WebSocket-Version": "13",
                        "Sec-WebSocket-Extensions": "permessage-deflate",
                        "Sec-WebSocket-Protocol": "chat",
                        Origin: "https://attacker.example",
                        "User-Agent": "test-agent",
                        "X-Custom": "value",
                        Referer: "https://ref.example",
                        "X-Forwarded-For": "203.0.113.1",
                        "CF-Connecting-IP": "203.0.113.1",
                        Cookie: "session=abc; proxy_real_host=evil.example; proxy_real_token=bad; siteproxy_h_x=y"
                    }
                }
            ),
            { proxyUrl: "https://proxy.example", tokenPrefix: "/default/" }
        );
        assert.equal(captured.url, "https://example.com/socket?room=1");
        assert.equal(captured.headers.get("host"), "example.com");
        assert.equal(captured.headers.get("origin"), "https://example.com");
        assert.equal(captured.headers.get("user-agent"), "test-agent");
        assert.equal(captured.headers.get("x-custom"), "value");
        assert.equal(captured.headers.get("referer"), "https://ref.example");
        assert.equal(captured.headers.get("sec-websocket-protocol"), "chat");
        assert.equal(captured.headers.get("sec-websocket-key"), null);
        assert.equal(captured.headers.get("sec-websocket-version"), null);
        assert.equal(captured.headers.get("sec-websocket-extensions"), null);
        assert.equal(captured.headers.get("x-forwarded-for"), null);
        assert.equal(captured.headers.get("cf-connecting-ip"), null);
        assert.equal(captured.headers.get("cookie"), "session=abc; __Host-x=y");
        assert.equal(response.status, 101);
        assert.equal(response.webSocket, upstreamSocket);
        assert.equal(response.headers.get("sec-websocket-protocol"), "chat");
    } finally {
        globalThis.fetch = originalFetch;
        globalThis.Response = originalResponse;
    }
});

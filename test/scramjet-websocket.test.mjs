import assert from "node:assert/strict";
import test from "node:test";
import {
    handleScramjetWebSocket,
    isScramjetWebSocketPath,
    MAX_WEBSOCKET_HANDSHAKE_BYTES
} from "../src/proxy/scramjet-websocket.mjs";

class FakeSocket {
    constructor() {
        this.listeners = new Map();
        this.sent = [];
        this.closed = null;
        this.accepted = false;
    }

    accept() {
        this.accepted = true;
    }

    addEventListener(type, listener) {
        if (!this.listeners.has(type)) {
            this.listeners.set(type, []);
        }
        this.listeners.get(type).push(listener);
    }

    emit(type, event) {
        for (const listener of this.listeners.get(type) || []) {
            listener(event);
        }
    }

    send(data) {
        this.sent.push(data);
    }

    close(code, reason) {
        this.closed = { code, reason };
    }
}

function fakePair() {
    const pair = [new FakeSocket(), new FakeSocket()];
    globalThis.WebSocketPair = class {
        constructor() {
            return pair;
        }
    };
    return pair;
}

function fakeResponseClass() {
    return class {
        constructor(body, init = {}) {
            this.body = body;
            this.status = init.status ?? 200;
            this.headers = new Headers(init.headers || {});
            this.webSocket = init.webSocket;
        }
    };
}

async function waitFor(predicate) {
    for (let attempt = 0; attempt < 100; attempt++) {
        if (predicate()) {
            return;
        }
        await new Promise((resolve) => setTimeout(resolve, 2));
    }
    throw new Error("Timed out waiting for WebSocket handshake");
}

function upgradeRequest() {
    return new Request("https://proxy.example/secret/__siteproxy/ws", {
        headers: {
            Upgrade: "websocket",
            Connection: "Upgrade"
        }
    });
}

test("Scramjet websocket path detection requires the token prefix", () => {
    assert.equal(isScramjetWebSocketPath("/secret/__siteproxy/ws", "/secret/"), true);
    assert.equal(isScramjetWebSocketPath("/other/__siteproxy/ws", "/secret/"), false);
    assert.equal(isScramjetWebSocketPath("/secret/__siteproxy/ws/extra", "/secret/"), false);
});

test("non-upgrade requests are rejected before opening a WebSocket pair", async () => {
    const response = await handleScramjetWebSocket(
        new Request("https://proxy.example/secret/__siteproxy/ws")
    );
    assert.equal(response.status, 426);
});

test("websocket handshake validates target, forwards filtered headers, and bridges frames", async () => {
    const originalFetch = globalThis.fetch;
    const originalResponse = globalThis.Response;
    const originalWebSocketPair = globalThis.WebSocketPair;
    const [client, server] = fakePair();
    const upstream = new FakeSocket();
    let upstreamCall = null;
    try {
        globalThis.Response = fakeResponseClass();
        globalThis.fetch = async (url, init) => {
            upstreamCall = { url, init };
            return {
                status: 101,
                headers: new Headers({ "sec-websocket-protocol": "chat", "sec-websocket-extensions": "" }),
                webSocket: upstream
            };
        };

        const response = await handleScramjetWebSocket(upgradeRequest(), {
            proxyUrl: "https://proxy.example"
        });
        assert.equal(response.status, 101);
        assert.equal(response.webSocket, client);
        assert.equal(server.accepted, true);

        server.emit("message", {
            data: JSON.stringify({
                type: "connect",
                url: "wss://example.com/socket?x=1",
                protocols: ["chat"],
                headers: [
                    ["origin", "https://page.example"],
                    ["cookie", "a=1"],
                    ["x-keep", "yes"],
                    ["sec-websocket-key", "client-key"],
                    ["sec-websocket-version", "13"],
                    ["sec-websocket-extensions", "permessage-deflate"],
                    ["x-forwarded-for", "1.2.3.4"]
                ]
            })
        });
        await waitFor(() => upstreamCall && server.sent.length > 0);

        assert.equal(upstreamCall.url, "https://example.com/socket?x=1");
        assert.equal(upstreamCall.init.redirect, "manual");
        assert.ok(upstreamCall.init.signal);
        const headers = upstreamCall.init.headers;
        assert.equal(headers.get("host"), "example.com");
        assert.equal(headers.get("origin"), "https://page.example");
        assert.equal(headers.get("cookie"), "a=1");
        assert.equal(headers.get("x-keep"), "yes");
        assert.equal(headers.get("x-forwarded-for"), "1.2.3.4");
        assert.equal(headers.get("upgrade"), "websocket");
        assert.equal(headers.get("connection"), "Upgrade");
        assert.equal(headers.get("sec-websocket-protocol"), "chat");
        assert.equal(headers.get("sec-websocket-key"), null);
        assert.equal(headers.get("sec-websocket-version"), null);
        assert.equal(headers.get("sec-websocket-extensions"), null);
        assert.equal(upstream.accepted, true);

        const openMessage = JSON.parse(server.sent[0]);
        assert.deepEqual(openMessage, { type: "open", protocol: "chat", extensions: "" });

        upstream.emit("message", { data: "pong" });
        assert.ok(server.sent.includes("pong"));

        server.emit("message", { data: "ping" });
        assert.ok(upstream.sent.includes("ping"));

        upstream.emit("close", { code: 1001, reason: "bye" });
        assert.deepEqual(server.closed, { code: 1001, reason: "bye" });
    } finally {
        globalThis.fetch = originalFetch;
        globalThis.Response = originalResponse;
        globalThis.WebSocketPair = originalWebSocketPair;
    }
});

test("websocket handshake rejects private targets without contacting upstream", async () => {
    const originalFetch = globalThis.fetch;
    const originalResponse = globalThis.Response;
    const originalWebSocketPair = globalThis.WebSocketPair;
    const [, server] = fakePair();
    let fetchCalled = false;
    try {
        globalThis.Response = fakeResponseClass();
        globalThis.fetch = async () => {
            fetchCalled = true;
            throw new Error("should not be called");
        };
        await handleScramjetWebSocket(upgradeRequest(), {
            proxyUrl: "https://proxy.example"
        });
        server.emit("message", {
            data: JSON.stringify({
                type: "connect",
                url: "ws://127.0.0.1/socket",
                protocols: [],
                headers: []
            })
        });
        await waitFor(() => server.sent.length > 0);
        const errorMessage = JSON.parse(server.sent[0]);
        assert.equal(errorMessage.type, "error");
        assert.match(errorMessage.message, /not allowed/i);
        assert.equal(server.closed.code, 1000);
        assert.equal(fetchCalled, false);
    } finally {
        globalThis.fetch = originalFetch;
        globalThis.Response = originalResponse;
        globalThis.WebSocketPair = originalWebSocketPair;
    }
});

test("websocket handshake reports an upstream refusal", async () => {
    const originalFetch = globalThis.fetch;
    const originalResponse = globalThis.Response;
    const originalWebSocketPair = globalThis.WebSocketPair;
    const [, server] = fakePair();
    try {
        globalThis.Response = fakeResponseClass();
        globalThis.fetch = async () => ({
            status: 403,
            headers: new Headers(),
            webSocket: null
        });
        await handleScramjetWebSocket(upgradeRequest(), {
            proxyUrl: "https://proxy.example"
        });
        server.emit("message", {
            data: JSON.stringify({
                type: "connect",
                url: "wss://example.com/socket",
                protocols: [],
                headers: []
            })
        });
        await waitFor(() => server.sent.length > 0);
        const errorMessage = JSON.parse(server.sent[0]);
        assert.equal(errorMessage.type, "error");
        assert.match(errorMessage.message, /HTTP 403/);
        assert.equal(server.closed.code, 1000);
    } finally {
        globalThis.fetch = originalFetch;
        globalThis.Response = originalResponse;
        globalThis.WebSocketPair = originalWebSocketPair;
    }
});

test("websocket handshake rejects invalid subprotocols without contacting upstream", async () => {
    const originalFetch = globalThis.fetch;
    const originalResponse = globalThis.Response;
    const originalWebSocketPair = globalThis.WebSocketPair;
    const [, server] = fakePair();
    let fetchCalled = false;
    try {
        globalThis.Response = fakeResponseClass();
        globalThis.fetch = async () => {
            fetchCalled = true;
            throw new Error("should not be called");
        };
        await handleScramjetWebSocket(upgradeRequest(), {
            proxyUrl: "https://proxy.example"
        });
        server.emit("message", {
            data: JSON.stringify({
                type: "connect",
                url: "wss://example.com/socket",
                protocols: ["bad protocol"],
                headers: []
            })
        });
        await waitFor(() => server.sent.length > 0);
        const errorMessage = JSON.parse(server.sent[0]);
        assert.equal(errorMessage.type, "error");
        assert.match(errorMessage.message, /Invalid WebSocket subprotocol/);
        assert.equal(server.closed.code, 1000);
        assert.equal(fetchCalled, false);
    } finally {
        globalThis.fetch = originalFetch;
        globalThis.Response = originalResponse;
        globalThis.WebSocketPair = originalWebSocketPair;
    }
});

test("websocket handshake forwards long JWT-like subprotocols", async () => {
    const originalFetch = globalThis.fetch;
    const originalResponse = globalThis.Response;
    const originalWebSocketPair = globalThis.WebSocketPair;
    const [, server] = fakePair();
    const longProtocol = "xai-x-user." + "a".repeat(900);
    let upstreamCall = null;
    try {
        globalThis.Response = fakeResponseClass();
        globalThis.fetch = async (url, init) => {
            upstreamCall = { url, init };
            return {
                status: 101,
                headers: new Headers({
                    "sec-websocket-protocol": longProtocol,
                    "sec-websocket-extensions": ""
                }),
                webSocket: new FakeSocket()
            };
        };
        await handleScramjetWebSocket(upgradeRequest(), {
            proxyUrl: "https://proxy.example"
        });
        server.emit("message", {
            data: JSON.stringify({
                type: "connect",
                url: "wss://example.com/socket",
                protocols: [longProtocol],
                headers: []
            })
        });
        await waitFor(() => upstreamCall && server.sent.length > 0);

        assert.equal(
            upstreamCall.init.headers.get("sec-websocket-protocol"),
            longProtocol
        );
        assert.deepEqual(JSON.parse(server.sent[0]), {
            type: "open",
            protocol: longProtocol,
            extensions: ""
        });
    } finally {
        globalThis.fetch = originalFetch;
        globalThis.Response = originalResponse;
        globalThis.WebSocketPair = originalWebSocketPair;
    }
});

test("websocket handshake rejects oversized handshakes", async () => {
    const originalFetch = globalThis.fetch;
    const originalResponse = globalThis.Response;
    const originalWebSocketPair = globalThis.WebSocketPair;
    const [, server] = fakePair();
    let fetchCalled = false;
    try {
        globalThis.Response = fakeResponseClass();
        globalThis.fetch = async () => {
            fetchCalled = true;
            throw new Error("should not be called");
        };
        await handleScramjetWebSocket(upgradeRequest(), {
            proxyUrl: "https://proxy.example"
        });
        server.emit("message", {
            data: JSON.stringify({
                type: "connect",
                url: "wss://example.com/socket",
                protocols: [],
                headers: [],
                padding: "x".repeat(MAX_WEBSOCKET_HANDSHAKE_BYTES)
            })
        });
        await waitFor(() => server.sent.length > 0);
        const errorMessage = JSON.parse(server.sent[0]);
        assert.equal(errorMessage.type, "error");
        assert.match(errorMessage.message, /too large/);
        assert.equal(server.closed.code, 1000);
        assert.equal(fetchCalled, false);
    } finally {
        globalThis.fetch = originalFetch;
        globalThis.Response = originalResponse;
        globalThis.WebSocketPair = originalWebSocketPair;
    }
});

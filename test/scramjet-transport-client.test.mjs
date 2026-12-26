import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import vm from "node:vm";

const source = fs.readFileSync(
    new URL("../src/assets/scramjet/transport.js", import.meta.url),
    "utf8"
);

function loadTransport(navigator) {
    const captured = [];
    const window = {};
    const fetch = async (url, init) => {
        captured.push({ url, init });
        const metadata = new TextEncoder().encode(JSON.stringify({
            status: 200,
            statusText: "OK",
            headers: []
        }));
        const prefix = new Uint8Array(4 + metadata.length);
        new DataView(prefix.buffer).setUint32(0, metadata.length, false);
        prefix.set(metadata, 4);
        return new Response(prefix, { status: 200 });
    };
    const context = {
        window,
        navigator,
        fetch,
        Response,
        ReadableStream,
        TextEncoder,
        TextDecoder,
        DataView,
        URL,
        queueMicrotask,
        WebSocket: class {}
    };
    vm.runInNewContext(source, context, { filename: "transport.js" });
    return {
        Transport: window.SiteproxyTransport,
        requestMetadata() {
            const body = new Uint8Array(captured[0].init.body);
            const length = new DataView(body.buffer).getUint32(0, false);
            return JSON.parse(new TextDecoder().decode(body.subarray(4, 4 + length)));
        }
    };
}

function loadWorkerTransport() {
    const captured = [];
    const sockets = [];
    const fetch = async (url, init) => {
        captured.push({ url, init });
        const metadata = new TextEncoder().encode(JSON.stringify({
            status: 200,
            statusText: "OK",
            headers: []
        }));
        const prefix = new Uint8Array(4 + metadata.length);
        new DataView(prefix.buffer).setUint32(0, metadata.length, false);
        prefix.set(metadata, 4);
        return new Response(prefix, { status: 200 });
    };
    class FakeWebSocket {
        static OPEN = 1;

        constructor(url) {
            this.url = url;
            this.readyState = 0;
            this.listeners = new Map();
            this.sent = [];
            sockets.push(this);
        }

        addEventListener(name, listener) {
            const list = this.listeners.get(name) || [];
            list.push(listener);
            this.listeners.set(name, list);
        }

        send(data) {
            this.sent.push(data);
        }

        close() {}

        listen(name, event) {
            for (const listener of this.listeners.get(name) || []) {
                listener(event);
            }
        }
    }
    const navigator = { languages: ["en-US"], language: "en-US" };
    const self = {
        navigator,
        fetch,
        WebSocket: FakeWebSocket
    };
    const context = {
        self,
        navigator,
        fetch: async () => {
            throw new Error("worker transport used the hooked fetch");
        },
        WebSocket: class {
            constructor() {
                throw new Error("worker transport used the hooked WebSocket");
            }
        },
        Response,
        ReadableStream,
        TextEncoder,
        TextDecoder,
        DataView,
        URL,
        queueMicrotask
    };
    vm.runInNewContext(source, context, { filename: "transport.js" });
    return {
        Transport: self.SiteproxyTransport,
        sockets,
        requestMetadata() {
            const body = new Uint8Array(captured[0].init.body);
            const length = new DataView(body.buffer).getUint32(0, false);
            return JSON.parse(new TextDecoder().decode(body.subarray(4, 4 + length)));
        }
    };
}

test("client transport fills Accept-Language from browser languages", async () => {
    const { Transport, requestMetadata } = loadTransport({
        languages: ["zh-CN", "zh"],
        language: "zh-CN"
    });
    const transport = new Transport({ transportUrl: "/transport", wsUrl: "ws://proxy/ws" });
    await transport.request(new URL("https://example.com/"), "GET", null, [["accept", "text/html"]], undefined);
    assert.deepEqual(requestMetadata().headers, [
        ["accept", "text/html"],
        ["accept-language", "zh-CN,zh;q=0.9"]
    ]);
});

test("client transport keeps an explicit Accept-Language header", async () => {
    const { Transport, requestMetadata } = loadTransport({
        languages: ["zh-CN", "zh"],
        language: "zh-CN"
    });
    const transport = new Transport({ transportUrl: "/transport", wsUrl: "ws://proxy/ws" });
    await transport.request(new URL("https://example.com/"), "GET", null, [
        ["Accept-Language", "en-GB,en;q=0.9"],
        ["accept", "*/*"]
    ], undefined);
    assert.deepEqual(requestMetadata().headers, [
        ["Accept-Language", "en-GB,en;q=0.9"],
        ["accept", "*/*"]
    ]);
});

test("client transport builds quality values and falls back to navigator.language", async () => {
    const multi = loadTransport({ languages: ["en-US", "en", "fr"], language: "en-US" });
    const multiTransport = new multi.Transport({ transportUrl: "/transport", wsUrl: "ws://proxy/ws" });
    await multiTransport.request(new URL("https://example.com/"), "GET", null, [], undefined);
    assert.deepEqual(multi.requestMetadata().headers, [
        ["accept-language", "en-US,en;q=0.9,fr;q=0.8"]
    ]);

    const single = loadTransport({ languages: [], language: "ja-JP" });
    const singleTransport = new single.Transport({ transportUrl: "/transport", wsUrl: "ws://proxy/ws" });
    await singleTransport.request(new URL("https://example.com/"), "GET", null, [], undefined);
    assert.deepEqual(single.requestMetadata().headers, [
        ["accept-language", "ja-JP"]
    ]);
});

test("client transport uses worker-native fetch and WebSocket captured before Scramjet hooks them", async () => {
    const { Transport, sockets, requestMetadata } = loadWorkerTransport();
    const transport = new Transport({ transportUrl: "/transport", wsUrl: "ws://proxy/ws" });
    const response = await transport.request(new URL("https://example.com/"), "GET", null, [], undefined);
    assert.equal(response.status, 200);
    assert.deepEqual(requestMetadata().headers, [["accept-language", "en-US"]]);

    let opened = null;
    const [send] = transport.connect(new URL("https://example.com/"), [], [], (protocol) => {
        opened = protocol;
    }, () => {}, () => {}, (error) => {
        throw error;
    });
    const socket = sockets[0];
    assert.equal(socket.url, "ws://proxy/ws");
    socket.readyState = 1;
    socket.listen("open", {});
    const handshake = JSON.parse(socket.sent[0]);
    assert.equal(handshake.url, "https://example.com/");
    socket.listen("message", { data: JSON.stringify({ type: "open", protocol: "chat", extensions: "" }) });
    assert.equal(opened, "chat");
    send("hello");
    assert.equal(socket.sent.at(-1), "hello");
});

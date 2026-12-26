import assert from "node:assert/strict";
import test from "node:test";
import { deflateRawSync, deflateSync } from "node:zlib";
import {
    handleScramjetTransport,
    TRANSPORT_REQUEST_HEADER
} from "../src/proxy/scramjet-transport.mjs";

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function buildEnvelope(metadata, body = "") {
    const metadataBytes = encoder.encode(JSON.stringify(metadata));
    const bodyBytes = typeof body === "string" ? encoder.encode(body) : body;
    const envelope = new Uint8Array(4 + metadataBytes.length + bodyBytes.length);
    new DataView(envelope.buffer).setUint32(0, metadataBytes.length, false);
    envelope.set(metadataBytes, 4);
    envelope.set(bodyBytes, 4 + metadataBytes.length);
    return envelope;
}

function buildRequest(metadata, body = "", headers = {}) {
    return new Request("https://proxy.example/secret/__siteproxy/transport", {
        method: "POST",
        headers: {
            "content-type": "application/octet-stream",
            [TRANSPORT_REQUEST_HEADER]: "1",
            ...headers
        },
        body: buildEnvelope(metadata, body)
    });
}

async function readEnvelope(response) {
    const bytes = new Uint8Array(await response.arrayBuffer());
    const metadataLength = new DataView(bytes.buffer, bytes.byteOffset, 4).getUint32(0, false);
    const metadata = JSON.parse(decoder.decode(bytes.subarray(4, 4 + metadataLength)));
    const body = decoder.decode(bytes.subarray(4 + metadataLength));
    return { metadata, body };
}

async function withStubFetch(implementation, run) {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = implementation;
    try {
        return await run();
    } finally {
        globalThis.fetch = originalFetch;
    }
}

test("transport strips hop-by-hop request headers and preserves response metadata", async () => {
    let upstreamCall = null;
    const response = await withStubFetch(async (url, init) => {
        upstreamCall = { url, init };
        return new Response("ok", {
            status: 201,
            statusText: "Created",
            headers: {
                "content-type": "text/plain",
                "set-cookie": "session=abc; Path=/; HttpOnly",
                "connection": "x-hop, content-type",
                "x-hop": "drop",
                "content-length": "2",
                "content-encoding": "gzip",
                "content-security-policy": "default-src 'none'",
                "referrer-policy": "no-referrer",
                "report-to": '{"group":"default"}',
                "www-authenticate": 'Basic realm="proxy"',
                "service-worker-allowed": "/",
                "cross-origin-opener-policy": "same-origin",
                "cross-origin-embedder-policy": "require-corp",
                "x-keep": "yes"
            }
        });
    }, () => handleScramjetTransport(buildRequest({
        url: "https://example.com/path?x=1",
        method: "POST",
        hasBody: true,
        headers: [
            ["host", "evil.example"],
            ["connection", "keep-alive, x-remove"],
            ["x-remove", "gone"],
            ["accept-encoding", "gzip"],
            ["content-length", "999"],
            ["x-keep", "yes"],
            ["cookie", "a=1"]
        ]
    }, "payload")));

    assert.equal(upstreamCall.url, "https://example.com/path?x=1");
    assert.equal(upstreamCall.init.method, "POST");
    assert.equal(upstreamCall.init.redirect, "manual");
    assert.equal(upstreamCall.init.headers.get("host"), null);
    assert.equal(upstreamCall.init.headers.get("x-remove"), null);
    assert.equal(upstreamCall.init.headers.get("content-length"), null);
    assert.equal(upstreamCall.init.headers.get("accept-encoding"), "identity");
    assert.equal(upstreamCall.init.headers.get("x-keep"), "yes");
    assert.equal(upstreamCall.init.headers.get("cookie"), "a=1");
    assert.equal(decoder.decode(upstreamCall.init.body), "payload");

    assert.equal(response.status, 200);
    const { metadata, body } = await readEnvelope(response);
    assert.equal(metadata.status, 201);
    assert.equal(metadata.statusText, "Created");
    assert.equal(body, "ok");
    assert.ok(metadata.headers.some(([name, value]) => name === "set-cookie" && /session=abc/.test(value)));
    assert.ok(metadata.headers.some(([name, value]) => name === "content-type" && value === "text/plain"));
    assert.ok(metadata.headers.some(([name, value]) => name === "cross-origin-opener-policy" && value === "same-origin"));
    assert.ok(metadata.headers.some(([name, value]) => name === "cross-origin-embedder-policy" && value === "require-corp"));
    assert.ok(metadata.headers.some(([name, value]) => name === "x-keep" && value === "yes"));
    for (const removed of [
        "connection",
        "x-hop",
        "content-length",
        "content-encoding",
        "content-security-policy",
        "referrer-policy",
        "report-to",
        "www-authenticate",
        "service-worker-allowed"
    ]) {
        assert.equal(metadata.headers.some(([name]) => name === removed), false, removed);
    }
});

test("transport drops bodies for bodyless methods and when hasBody is false", async () => {
    for (const metadata of [
        { url: "https://example.com/", method: "GET", hasBody: true },
        { url: "https://example.com/", method: "POST", hasBody: false }
    ]) {
        let upstreamCall = null;
        await withStubFetch(async (url, init) => {
            upstreamCall = { url, init };
            return new Response("ok", { status: 200 });
        }, () => handleScramjetTransport(buildRequest(metadata, "ignored")));
        assert.equal(upstreamCall.init.body, undefined, metadata.method);
    }
});

test("transport sanitizes a copy of immutable upstream response headers", async () => {
    class ImmutableHeaders extends Headers {
        delete() {
            throw new TypeError("Can't modify immutable headers");
        }
    }
    const response = await withStubFetch(async () => ({
        status: 200,
        statusText: "OK",
        body: new Response("ok").body,
        headers: new ImmutableHeaders({
            "content-security-policy": "default-src 'none'",
            "set-cookie": "session=abc; Path=/",
            "x-keep": "yes"
        })
    }), () => handleScramjetTransport(buildRequest({
        url: "https://example.com/",
        method: "GET"
    })));
    const { metadata, body } = await readEnvelope(response);
    assert.equal(body, "ok");
    assert.equal(metadata.headers.some(([name]) => name === "content-security-policy"), false);
    assert.ok(metadata.headers.some(([name, value]) => name === "x-keep" && value === "yes"));
    assert.ok(metadata.headers.some(([name, value]) => name === "set-cookie" && /session=abc/.test(value)));
});

test("transport decodes deflate responses and removes the encoding header", async () => {
    const original = "deflate payload";
    const response = await withStubFetch(async () =>
        new Response(deflateSync(Buffer.from(original)), {
            status: 200,
            headers: {
                "content-encoding": "deflate",
                "content-length": "15"
            }
        }), () => handleScramjetTransport(buildRequest({
        url: "https://example.com/",
        method: "GET"
    })));
    const { metadata, body } = await readEnvelope(response);
    assert.equal(body, original);
    assert.equal(metadata.headers.some(([name]) => name === "content-encoding"), false);
    assert.equal(metadata.headers.some(([name]) => name === "content-length"), false);
});

test("transport decodes raw deflate bodies mislabeled as deflate", async () => {
    const original = "raw deflate payload";
    const response = await withStubFetch(async () =>
        new Response(deflateRawSync(Buffer.from(original)), {
            status: 200,
            headers: {
                "content-encoding": "deflate",
                "content-length": "20"
            }
        }), () => handleScramjetTransport(buildRequest({
        url: "https://example.com/",
        method: "GET"
    })));
    const { metadata, body } = await readEnvelope(response);
    assert.equal(body, original);
    assert.equal(metadata.headers.some(([name]) => name === "content-encoding"), false);
    assert.equal(metadata.headers.some(([name]) => name === "content-length"), false);
});

test("transport returns 502 for upstream encodings it cannot decode", async () => {
    const response = await withStubFetch(async () =>
        new Response("compressed", {
            status: 200,
            headers: { "content-encoding": "zstd" }
        }), () => handleScramjetTransport(buildRequest({
        url: "https://example.com/",
        method: "GET"
    })));
    const { metadata, body } = await readEnvelope(response);
    assert.equal(metadata.status, 502);
    assert.match(body, /Unsupported upstream response encoding/);
});

test("transport removes encoding headers for responses the runtime already decoded", async () => {
    const response = await withStubFetch(async () =>
        new Response("already decoded", {
            status: 200,
            headers: {
                "content-encoding": "gzip",
                "content-length": "15"
            }
        }), () => handleScramjetTransport(buildRequest({
        url: "https://example.com/",
        method: "GET"
    })));
    const { metadata, body } = await readEnvelope(response);
    assert.equal(body, "already decoded");
    assert.equal(metadata.headers.some(([name]) => name === "content-encoding"), false);
    assert.equal(metadata.headers.some(([name]) => name === "content-length"), false);
});

test("transport rejects invalid envelopes, missing headers, and disallowed targets", async () => {
    const notPost = await handleScramjetTransport(
        new Request("https://proxy.example/secret/__siteproxy/transport", { method: "GET" })
    );
    assert.equal(notPost.status, 405);

    const missingHeader = await handleScramjetTransport(
        new Request("https://proxy.example/secret/__siteproxy/transport", {
            method: "POST",
            body: buildEnvelope({ url: "https://example.com/" })
        })
    );
    assert.equal(missingHeader.status, 403);

    const shortEnvelope = await handleScramjetTransport(new Request(
        "https://proxy.example/secret/__siteproxy/transport",
        {
            method: "POST",
            headers: { [TRANSPORT_REQUEST_HEADER]: "1" },
            body: new Uint8Array([1, 2])
        }
    ));
    const shortResult = await readEnvelope(shortEnvelope);
    assert.equal(shortResult.metadata.status, 400);
    assert.match(shortResult.body, /too short/);

    let fetchCalled = false;
    await withStubFetch(async () => {
        fetchCalled = true;
        throw new Error("should not be called");
    }, async () => {
        const blocked = await handleScramjetTransport(buildRequest({
            url: "http://127.0.0.1/",
            method: "GET"
        }));
        const blockedResult = await readEnvelope(blocked);
        assert.equal(blockedResult.metadata.status, 403);
        assert.match(blockedResult.body, /not allowed/i);
    });
    assert.equal(fetchCalled, false);
});

test("transport returns an error envelope when the upstream fetch fails", async () => {
    const response = await withStubFetch(async () => {
        throw new Error("network down");
    }, () => handleScramjetTransport(buildRequest({
        url: "https://example.com/",
        method: "GET"
    })));
    const { metadata, body } = await readEnvelope(response);
    assert.equal(metadata.status, 502);
    assert.match(body, /Upstream request failed/);
});

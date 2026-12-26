import assert from "node:assert/strict";
import test from "node:test";

const { default: workerEntry } = await import("../worker.js");
const env = { token_prefix: "/secret/" };
const appFetch = (path, init) =>
    workerEntry.fetch(new Request("https://proxy.example" + path, init), env);

test("shell page is served for canonical target paths with isolation headers", async () => {
    for (const requestPath of [
        "/secret/https/example.com/",
        "/secret/https/example.com/path?x=1",
        "/secret/http/example.com"
    ]) {
        const response = await appFetch(requestPath);
        assert.equal(response.status, 200, requestPath);
        assert.match(response.headers.get("content-type"), /text\/html/);
        assert.equal(response.headers.get("cross-origin-opener-policy"), "same-origin");
        assert.equal(response.headers.get("cross-origin-embedder-policy"), "require-corp");
        assert.match(response.headers.get("content-security-policy"), /frame-ancestors 'self'/);
        assert.ok(response.headers.get("x-siteproxy-request-id"));
        const body = await response.text();
        assert.match(body, /window\.__SITEPROXY_PREFIX__ = "\/secret\/"/);
        assert.match(body, /scramjet\.js/);
        assert.match(body, /<iframe id="frame"/);
        assert.match(body, /waitForReady\(8000\)/);
        assert.equal(body.includes('id="address"'), false);
        assert.equal(body.includes('id="nav"'), false);
        assert.equal(body.includes("<form"), false);
    }
});

test("shell page rejects private, unsafe, and non-read target requests", async () => {
    const blocked = await appFetch("/secret/https/127.0.0.1/");
    assert.equal(blocked.status, 403);
    assert.match(await blocked.text(), /not allowed/i);

    const metadata = await appFetch("/secret/https/169.254.169.254/latest/meta-data/");
    assert.equal(metadata.status, 403);

    const unsupportedProtocol = await appFetch("/secret/ftp/example.com/");
    assert.equal(unsupportedProtocol.status, 404);

    const post = await appFetch("/secret/https/example.com/", { method: "POST" });
    assert.equal(post.status, 405);
});

test("token-scoped service worker routes through the Scramjet controller", async () => {
    const response = await appFetch("/secret/sw.js");
    assert.equal(response.status, 200);
    assert.match(response.headers.get("content-type"), /javascript/);
    assert.match(response.headers.get("cache-control"), /no-store/);
    const source = await response.text();
    assert.match(source, /self\.addEventListener\("fetch"/);
    assert.match(source, /self\.\$scramjetController\.shouldRoute\(event\)/);
    assert.match(source, /self\.\$scramjetController\.route\(event\)/);

    const post = await appFetch("/secret/sw.js", { method: "POST" });
    assert.equal(post.status, 405);
});

test("embedded Scramjet runtime assets are served from the token scope", async () => {
    const expectations = {
        "scramjet.js": /text\/javascript/,
        "controller.api.js": /text\/javascript/,
        "controller.inject.js": /text\/javascript/,
        "scramjet-utils.js": /text\/javascript/,
        "transport.js": /text\/javascript/,
        "bootstrap.js": /text\/javascript/,
        "scramjet.wasm": /application\/wasm/
    };
    for (const [name, contentType] of Object.entries(expectations)) {
        const response = await appFetch("/secret/scramjet/" + name);
        assert.equal(response.status, 200, name);
        assert.match(response.headers.get("content-type"), contentType, name);
        assert.match(response.headers.get("cache-control"), /public, max-age=300/, name);
    }

    const scramjet = await appFetch("/secret/scramjet/scramjet.js");
    const scramjetSource = await scramjet.text();
    assert.match(scramjetSource, /value:function\(t,a\)\{a=\(0,i\.Qf\)\(a\);let l=/);

    const transport = await appFetch("/secret/scramjet/transport.js");
    const transportSource = await transport.text();
    assert.match(transportSource, /globalObject\.SiteproxyTransport = SiteproxyTransport/);
    assert.match(transportSource, /const isWorker = typeof window === "undefined"/);

    const bootstrap = await appFetch("/secret/scramjet/bootstrap.js");
    const bootstrapSource = await bootstrap.text();
    assert.match(bootstrapSource, /new api\.Controller/);
    assert.match(bootstrapSource, /__siteproxy\/transport/);
    assert.equal(bootstrapSource.includes("serviceWorker.ready"), false);
    assert.equal(bootstrapSource.includes('getElementById("address")'), false);
    assert.equal(bootstrapSource.includes('getElementById("nav")'), false);
    assert.equal(bootstrapSource.includes("UrlWatcherPlugin"), true);
    assert.match(bootstrapSource, /frame\.go\(initialTarget\.href\)/);
    assert.match(bootstrapSource, /Symbol\.for\("scramjet client global"\)/);
    assert.match(bootstrapSource, /new MutationObserver\(syncTargetMetadata\)/);
    assert.match(bootstrapSource, /frameElement\.addEventListener\("load", observeTarget\)/);

    const wasm = await appFetch("/secret/scramjet/scramjet.wasm");
    const bytes = new Uint8Array(await wasm.arrayBuffer());
    assert.deepEqual(Array.from(bytes.subarray(0, 4)), [0x00, 0x61, 0x73, 0x6d]);

    const missing = await appFetch("/secret/scramjet/missing.js");
    assert.equal(missing.status, 404);
    for (const name of ["constructor", "__proto__", "toString"]) {
        const inherited = await appFetch("/secret/scramjet/" + name);
        assert.equal(inherited.status, 404, name);
    }
});

test("transport and websocket endpoints enforce their entry requirements", async () => {
    const transportGet = await appFetch("/secret/__siteproxy/transport");
    assert.equal(transportGet.status, 405);

    const transportWithoutHeader = await appFetch("/secret/__siteproxy/transport", {
        method: "POST",
        body: new Uint8Array(0)
    });
    assert.equal(transportWithoutHeader.status, 403);

    const websocketWithoutUpgrade = await appFetch("/secret/__siteproxy/ws");
    assert.equal(websocketWithoutUpgrade.status, 426);
});

test("websocket upgrades on unknown paths are rejected", async () => {
    const response = await appFetch("/secret/https/example.com/socket", {
        headers: {
            Upgrade: "websocket",
            Connection: "Upgrade"
        }
    });
    assert.equal(response.status, 404);
});

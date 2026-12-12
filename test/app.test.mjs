import assert from "node:assert/strict";
import test from "node:test";

const { default: workerEntry } = await import("../worker.js");
const env = { token_prefix: "/default/" };
const appFetch = (request) => workerEntry.fetch(request, env);
const appFetchWithToken = (request, token_prefix) =>
    workerEntry.fetch(request, { token_prefix });

test("health endpoint is not exposed", async () => {
    const response = await appFetch(new Request("http://localhost/healthz"));
    assert.notEqual(response.status, 200);
});

test("token homepage and client script are served", async () => {
    const home = await appFetch(new Request("http://localhost/default/"));
    assert.equal(home.status, 200);
    assert.match(home.headers.get("content-type"), /text\/html/);
    assert.match(home.headers.get("content-security-policy"), /frame-ancestors 'self'/);
    assert.equal(home.headers.get("x-content-type-options"), "nosniff");
    assert.ok(home.headers.get("x-siteproxy-request-id"));
    const homeHtml = await home.text();
    assert.match(
        homeHtml,
        /href="https:\/\/www\.google\.com\/"[^>]*>Google<\/a>/
    );
    assert.match(
        homeHtml,
        /href="https:\/\/www\.bing\.com\/"[^>]*>Bing<\/a>/
    );
    assert.match(
        homeHtml,
        /href="https:\/\/www\.google\.com\/maps\/"[^>]*>Google Maps<\/a>/
    );
    assert.match(homeHtml, /id="toggle-homepage-editor"/);
    assert.match(homeHtml, /id="homepage-editor-status"/);
    assert.match(homeHtml, /data-editor-action|createEditorButton/);
    assert.doesNotMatch(homeHtml, />Yahoo<\/a>/);
    assert.doesNotMatch(homeHtml, />Brave Search<\/a>/);

    const client = await appFetch(
        new Request("http://localhost/default/siteproxy-response-injected.js")
    );
    assert.equal(client.status, 200);
    assert.equal(client.headers.get("content-type"), "application/javascript");
});

test("malformed proxy protocol paths redirect to the canonical URL", async () => {
    for (const requestPath of [
        "/default/https://example.com/path?x=1",
        "/default/https:/example.com/path?x=1",
        "/default/http://example.com/path?x=1"
    ]) {
        const response = await appFetch(
            new Request("https://proxy.example" + requestPath)
        );
        assert.equal(response.status, 302);
        assert.equal(
            response.headers.get("location"),
            "https://proxy.example/default/" +
                (requestPath.includes("http://") ? "http" : "https") +
                "/example.com/path?x=1"
        );
    }
});

test("non-default tokens expose nginx decoy pages outside the token scope", async () => {
    const root = await appFetchWithToken(
        new Request("https://proxy.example/"),
        "/your-password/"
    );
    assert.equal(root.status, 200);
    assert.equal(root.headers.get("x-siteproxy-request-id"), null);
    assert.match(await root.text(), /Welcome to nginx!/);

    for (const requestPath of [
        "/index.html",
        "/favicon.ico",
        "/siteproxy-response-injected.js",
        "/default/"
    ]) {
        const response = await appFetchWithToken(
            new Request("https://proxy.example" + requestPath),
            "/your-password/"
        );
        assert.equal(response.status, 404);
        assert.equal(response.headers.get("x-siteproxy-request-id"), null);
        assert.match(await response.text(), /404 Not Found/);
    }
});

test("non-default tokens keep their homepage and client script working", async () => {
    for (const requestPath of [
        "/your-password",
        "/your-password/"
    ]) {
        const response = await appFetchWithToken(
            new Request("https://proxy.example" + requestPath),
            "/your-password/"
        );
        assert.equal(response.status, 200);
        assert.doesNotMatch(await response.text(), /Welcome to nginx!/);
    }

    const client = await appFetchWithToken(
        new Request(
            "https://proxy.example/your-password/siteproxy-response-injected.js?v=50"
        ),
        "/your-password/"
    );
    assert.equal(client.status, 200);
    assert.equal(client.headers.get("content-type"), "application/javascript");
});

test("default token only serves the client script inside the token scope", async () => {
    const root = await appFetch(new Request("https://proxy.example/"));
    assert.notEqual(root.status, 200);
    assert.doesNotMatch(await root.text(), /Welcome to nginx!/);

    const legacyClient = await appFetch(
        new Request("https://proxy.example/siteproxy-response-injected.js")
    );
    assert.equal(legacyClient.status, 404);

    const client = await appFetch(
        new Request(
            "https://proxy.example/default/siteproxy-response-injected.js"
        )
    );
    assert.equal(client.status, 200);
});

test("service worker uses a target-independent cache version", async () => {
    const worker = await appFetch(
        new Request("http://localhost/default/siteproxy_service_worker.js?v=50")
    );
    assert.equal(worker.status, 200);
    const source = await worker.text();
    assert.match(source, /const proxy_real_host = ""/);
    assert.match(source, /service worker upstream request failed/);
    assert.doesNotMatch(source, /service worker network fallback failed/);
    assert.match(source, /event\.request\.mode === "navigate"[\s\S]*?return;\s*\}\s*event\.respondWith/);
    assert.doesNotMatch(source, /self\.proxy_target_/);
    assert.match(source, /requestUrl\.pathname === "\/cdn-cgi\/speculation"/);
    assert.match(source, /application\/speculationrules\+json/);
    assert.match(source, /event\.request\.integrity[\s\S]*?integrity: ""/);
    assert.doesNotMatch(source, /requestUrl\.pathname === "\/siteproxy-response-injected\.js"/);
});

test("legacy service worker cleanup endpoint is removed", async () => {
    const cleanup = await appFetch(new Request("http://localhost/__siteproxy_unregister"));
    assert.notEqual(cleanup.status, 200);
    assert.doesNotMatch(await cleanup.text(), /Service Worker Cleanup|getRegistrations/);
});

test("Worker WebSocket requests reject private targets before upgrading", async () => {
    const response = await workerEntry.fetch(
        new Request("https://proxy.example/default/https/127.0.0.1/socket", {
            headers: {
                Upgrade: "websocket",
                Connection: "Upgrade"
            }
        }),
        { token_prefix: "/default/" }
    );
    assert.equal(response.status, 403);
});

test("HTTP proxy requests reject private targets", async () => {
    const response = await appFetch(
        new Request("http://localhost/default/https/169.254.169.254/latest/meta-data/")
    );
    assert.equal(response.status, 403);
    assert.match(await response.text(), /not allowed/i);
});

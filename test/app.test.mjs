import assert from "node:assert/strict";
import test from "node:test";

const { default: workerEntry } = await import("../worker.js");
const env = { token_prefix: "/secret/" };
const appFetch = (request, token_prefix = "/secret/") =>
    workerEntry.fetch(request, { token_prefix });

test("missing or empty token configuration returns 503", async () => {
    for (const bindings of [
        {},
        { token_prefix: "" },
        { token_prefix: "/" },
        { token_prefix: "secret/" }
    ]) {
        const response = await workerEntry.fetch(
            new Request("https://proxy.example/secret/"),
            bindings
        );
        assert.equal(response.status, 503);
        assert.match(await response.text(), /token_prefix is not configured/);
    }
});

test("unknown token-scoped paths return 404", async () => {
    const response = await appFetch(new Request("https://proxy.example/secret/unknown"));
    assert.equal(response.status, 404);
});

test("token homepage is served with own-page headers", async () => {
    for (const requestPath of ["/secret/", "/secret"]) {
        const home = await appFetch(new Request("https://proxy.example" + requestPath));
        assert.equal(home.status, 200);
        assert.match(home.headers.get("content-type"), /text\/html/);
        assert.match(home.headers.get("content-security-policy"), /frame-ancestors 'self'/);
        assert.equal(home.headers.get("x-content-type-options"), "nosniff");
        assert.ok(home.headers.get("x-siteproxy-request-id"));
        const homeHtml = await home.text();
        assert.match(homeHtml, /<title>SiteProxy<\/title>/);
        assert.match(
            homeHtml,
            /href="https:\/\/www\.google\.com\/"[^>]*>Google<\/a>/
        );
        assert.match(
            homeHtml,
            /href="https:\/\/www\.bing\.com\/"[^>]*>Bing<\/a>/
        );
    }
});

test("non-default tokens expose nginx decoy pages outside the token scope", async () => {
    const root = await appFetch(new Request("https://proxy.example/"));
    assert.equal(root.status, 200);
    assert.equal(root.headers.get("x-siteproxy-request-id"), null);
    assert.match(await root.text(), /Welcome to nginx!/);

    for (const requestPath of [
        "/index.html",
        "/favicon.ico",
        "/unknown.txt",
        "/default/"
    ]) {
        const response = await appFetch(new Request("https://proxy.example" + requestPath));
        assert.equal(response.status, 404, requestPath);
        assert.equal(response.headers.get("x-siteproxy-request-id"), null);
        assert.match(await response.text(), /404 Not Found/);
    }
});

test("non-default tokens keep their homepage working", async () => {
    for (const requestPath of ["/your-password", "/your-password/"]) {
        const response = await appFetch(
            new Request("https://proxy.example" + requestPath),
            "/your-password/"
        );
        assert.equal(response.status, 200);
        assert.doesNotMatch(await response.text(), /Welcome to nginx!/);
    }
});

test("default token only serves its own token-scoped pages", async () => {
    const root = await appFetch(new Request("https://proxy.example/"), "/default/");
    assert.equal(root.status, 404);
    assert.doesNotMatch(await root.text(), /Welcome to nginx!/);

    const client = await appFetch(
        new Request("https://proxy.example/default/unknown"),
        "/default/"
    );
    assert.equal(client.status, 404);

    const home = await appFetch(
        new Request("https://proxy.example/default/"),
        "/default/"
    );
    assert.equal(home.status, 200);
});

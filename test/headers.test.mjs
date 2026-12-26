import assert from "node:assert/strict";
import test from "node:test";
import {
    applyOwnPageHeaders,
    connectionHopByHopHeaderNames,
    isSiteProxyOwnPath,
    sanitizeResponseHeaders,
    stripHopByHopHeaders
} from "../src/proxy/headers.mjs";

test("target-issued origin policy and transport headers are removed while document isolation headers are preserved", () => {
    const headers = new Headers({
        "Content-Security-Policy": "default-src 'none'",
        "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
        "Clear-Site-Data": '"cookies"',
        "Link": "<https://cdn.example/app.js>; rel=preload",
        "Accept-CH": "Sec-CH-UA",
        "Critical-CH": "Sec-CH-UA",
        "Origin-Agent-Cluster": "?1",
        "Set-Login": "logged-in",
        "Service-Worker-Allowed": "/",
        "Speculation-Rules": '"/speculationrules.json"',
        "WWW-Authenticate": 'Basic realm="proxy"',
        "Authentication-Info": "nextnonce=\"abc\"",
        "Permissions-Policy": "camera=()",
        "Timing-Allow-Origin": "*",
        "Content-Location": "https://example.com/other",
        "Referrer-Policy": "no-referrer",
        "Cross-Origin-Opener-Policy": "same-origin",
        "Cross-Origin-Embedder-Policy": "credentialless",
        "Cross-Origin-Resource-Policy": "same-origin",
        "Content-Type": "text/html"
    });
    sanitizeResponseHeaders(headers);
    assert.equal(headers.has("content-security-policy"), false);
    assert.equal(headers.has("strict-transport-security"), false);
    assert.equal(headers.has("clear-site-data"), false);
    assert.equal(headers.has("link"), false);
    for (const name of [
        "accept-ch",
        "critical-ch",
        "origin-agent-cluster",
        "set-login",
        "service-worker-allowed",
        "speculation-rules",
        "www-authenticate",
        "authentication-info",
        "permissions-policy",
        "timing-allow-origin",
        "content-location",
        "referrer-policy",
        "cross-origin-resource-policy"
    ]) {
        assert.equal(headers.has(name), false, name);
    }
    assert.equal(headers.get("cross-origin-opener-policy"), "same-origin");
    assert.equal(headers.get("cross-origin-embedder-policy"), "credentialless");
    assert.equal(headers.get("content-type"), "text/html");
});

test("Connection tokens remove hop-by-hop headers without dropping protected fields", () => {
    const headers = new Headers({
        Connection: "keep-alive, X-Custom, Content-Length",
        "Keep-Alive": "timeout=5",
        "X-Custom": "remove-me",
        "Content-Length": "5",
        "X-Keep": "keep-me"
    });
    assert.equal(connectionHopByHopHeaderNames(headers).has("x-custom"), true);
    assert.equal(connectionHopByHopHeaderNames(headers).has("content-length"), false);
    stripHopByHopHeaders(headers);
    assert.equal(headers.has("connection"), false);
    assert.equal(headers.has("keep-alive"), false);
    assert.equal(headers.has("x-custom"), false);
    assert.equal(headers.get("content-length"), "5");
    assert.equal(headers.get("x-keep"), "keep-me");
});

test("own paths receive proxy security headers", () => {
    const config = { token_prefix: "/secret/" };
    assert.equal(isSiteProxyOwnPath("/secret/", config), true);
    assert.equal(isSiteProxyOwnPath("/secret/https/example.com/", config), true);
    assert.equal(isSiteProxyOwnPath("/secret/sw.js", config), true);
    assert.equal(isSiteProxyOwnPath("/secret/scramjet/scramjet.js", config), true);
    assert.equal(isSiteProxyOwnPath("/secret/__siteproxy/transport", config), false);
    assert.equal(isSiteProxyOwnPath("/secret/other.js", config), false);
    assert.equal(isSiteProxyOwnPath("/other", config), false);
    const headers = new Headers();
    applyOwnPageHeaders(headers);
    assert.match(headers.get("content-security-policy"), /frame-ancestors 'self'/);
    assert.equal(headers.get("x-content-type-options"), "nosniff");
    assert.equal(headers.get("referrer-policy"), "same-origin");
    assert.equal(headers.get("cache-control"), "no-store");
});

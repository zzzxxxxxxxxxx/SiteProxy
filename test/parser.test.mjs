import assert from "node:assert/strict";
import test from "node:test";
import {
    buildCookieHeaderForTarget,
    buildStoredDeletionSetCookie,
    buildStoredSetCookie,
    parseProtocolHost,
    parseSetCookieForUrl,
    stripProxyCookies
} from "../src/proxy/cookies.mjs";
import { applyWorkerEnv } from "../src/config.mjs";
import { normalizeProxyRequest } from "../src/proxy/normalize.mjs";

test("parseProtocolHost accepts the canonical segment format", () => {
    assert.deepEqual(parseProtocolHost("https/example.com/path"), {
        protocol: "https",
        host: "example.com"
    });
    assert.deepEqual(parseProtocolHost("http/127.0.0.1:8080/path"), {
        protocol: "http",
        host: "127.0.0.1:8080"
    });
});

test("parseProtocolHost rejects malformed protocol separators", () => {
    assert.deepEqual(parseProtocolHost("https://example.com/path"), {
        protocol: undefined,
        host: undefined
    });
    assert.deepEqual(parseProtocolHost("https:/example.com/path"), {
        protocol: undefined,
        host: undefined
    });
});

test("malformed proxy protocol separators redirect to the canonical path", async () => {
    for (const pathname of [
        "/default/https://example.com/path?x=1",
        "/default/https:/example.com/path?x=1",
        "/default/http://example.com/path?x=1",
        "/default/http:/example.com/path?x=1",
        "/default/HTTPS:///example.com/path?x=1"
    ]) {
        const request = new Request("http://localhost:5006" + pathname);
        applyWorkerEnv({ token_prefix: "/default/" }, request.url);
        let redirectedTo = "";
        let redirectStatus = 0;
        const context = {
            req: {
                url: request.url,
                raw: request,
                extractedUrl: request.url
            },
            redirect(url, status = 302) {
                redirectedTo = url;
                redirectStatus = status;
                return new Response(null, { status });
            }
        };
        await normalizeProxyRequest(context, async () => {
            throw new Error("canonical redirect should stop request processing");
        });
        const protocol = pathname.toLowerCase().includes("http:/") &&
            !pathname.toLowerCase().includes("https:/")
            ? "http"
            : "https";
        assert.equal(
            redirectedTo,
            "http://localhost:5006/default/" +
                protocol +
                "/example.com/path?x=1"
        );
        assert.equal(redirectStatus, 302);
    }
});

test("canonical redirect preserves a custom password token", async () => {
    const request = new Request(
        "http://localhost:5006/your-password/https://example.com/path?x=1"
    );
    applyWorkerEnv({ token_prefix: "/your-password/" }, request.url);
    let redirectedTo = "";
    const context = {
        req: {
            url: request.url,
            raw: request,
            extractedUrl: request.url
        },
        redirect(url) {
            redirectedTo = url;
            return new Response(null, { status: 302 });
        }
    };
    await normalizeProxyRequest(context, async () => {
        throw new Error("canonical redirect should stop request processing");
    });
    assert.equal(
        redirectedTo,
        "http://localhost:5006/your-password/https/example.com/path?x=1"
    );
});

test("a bare root path is recovered without creating a double slash", async () => {
    const request = new Request("http://localhost:5006/", {
        headers: {
            Cookie:
                "proxy_real_protocol=https; proxy_real_host=example.com; proxy_real_token=%2Fdefault%2F"
        }
    });
    applyWorkerEnv({ token_prefix: "/default/" }, request.url);
    const context = {
        req: {
            url: request.url,
            raw: request,
            extractedUrl: request.url
        },
        redirect: () => {
            throw new Error("unexpected redirect");
        }
    };
    await normalizeProxyRequest(context, async () => {});
    assert.equal(context.req.extractedUrl, "http://localhost:5006/default/https/example.com/");
});

test("cookie target fallback requires the token cookie for the current token", async () => {
    for (const tokenCookie of [
        "",
        "; proxy_real_token=%2Fother-password%2F",
        "; proxy_real_token=/your-password/"
    ]) {
        const request = new Request("http://localhost:5006/", {
            headers: {
                Cookie:
                    "proxy_real_protocol=https; proxy_real_host=example.com" +
                    tokenCookie
            }
        });
        applyWorkerEnv({ token_prefix: "/your-password/" }, request.url);
        const context = {
            req: {
                url: request.url,
                raw: request,
                extractedUrl: request.url
            }
        };
        await normalizeProxyRequest(context, async () => {});
        assert.equal(context.req.extractedUrl, request.url);
    }

    const request = new Request("http://localhost:5006/", {
        headers: {
            Cookie:
                "proxy_real_protocol=https; proxy_real_host=example.com; proxy_real_token=%2Fyour-password%2F"
        }
    });
    applyWorkerEnv({ token_prefix: "/your-password/" }, request.url);
    const context = {
        req: {
            url: request.url,
            raw: request,
            extractedUrl: request.url
        }
    };
    await normalizeProxyRequest(context, async () => {});
    assert.equal(
        context.req.extractedUrl,
        "http://localhost:5006/your-password/https/example.com/"
    );
});

test("root subresources are recovered from a Referer with any query", async () => {
    for (const query of ["?uwu", "?foo=bar", "?a=1&b=2", "?x=%2Fencoded#hash"]) {
        const request = new Request("http://localhost:5006/assets/index.js?v=123", {
            headers: {
                Referer:
                    "http://localhost:5006/default/https/example.com" + query
            }
        });
        applyWorkerEnv({ token_prefix: "/default/" }, request.url);
        const context = {
            req: {
                url: request.url,
                raw: request,
                extractedUrl: request.url
            },
            redirect: () => {
                throw new Error("unexpected redirect");
            }
        };
        await normalizeProxyRequest(context, async () => {});
        assert.equal(
            context.req.extractedUrl,
            "http://localhost:5006/default/https/example.com/assets/index.js?v=123"
        );
    }
});

test("target roots are canonicalized without dropping their query", async () => {
    for (const query of ["?uwu", "?foo=bar", "?a=1&b=2", "?x=%2Fencoded"]) {
        const request = new Request(
            "http://localhost:5006/default/https/example.com" + query
        );
        applyWorkerEnv({ token_prefix: "/default/" }, request.url);
        let redirectedTo = "";
        const context = {
            req: {
                url: request.url,
                raw: request,
                extractedUrl: request.url
            },
            redirect(url) {
                redirectedTo = url;
                return new Response(null, { status: 302 });
            }
        };
        await normalizeProxyRequest(context, async () => {});
        assert.equal(
            redirectedTo,
            "http://localhost:5006/default/https/example.com/" + query
        );
    }
});

function storedCookiePair(setCookie, targetUrl, options = {}) {
    const parsed = parseSetCookieForUrl(
        setCookie,
        new URL(targetUrl),
        options.now === undefined ? 1000 : options.now
    );
    assert.ok(parsed, "expected cookie to parse: " + setCookie);
    const header = buildStoredSetCookie(parsed, {
        commonPath: "/default/",
        isHttpsProxy: Boolean(options.isHttpsProxy),
        creationTime: options.creation === undefined ? 1000 : options.creation
    });
    return header.split(";")[0];
}

test("stored cookies keep their original lifetime and deletion markers", () => {
    const persistent = parseSetCookieForUrl(
        "session=abc; Path=/; Max-Age=86400; HttpOnly",
        new URL("https://example.com/"),
        1000
    );
    assert.equal(persistent.maxAge, 86400);
    assert.equal(persistent.httpOnly, true);
    const stored = buildStoredSetCookie(persistent, {
        commonPath: "/default/",
        isHttpsProxy: true,
        creationTime: 1000
    });
    assert.match(stored, /^siteproxy_c1_/);
    assert.match(stored, /Path=\/default\//);
    assert.doesNotMatch(stored, /Domain=/);
    assert.match(stored, /Max-Age=86400/);
    assert.match(stored, /HttpOnly/);
    assert.match(stored, /; Secure/);
    assert.match(stored, /SameSite=Lax/);

    const deleted = parseSetCookieForUrl(
        "session=; Path=/; Max-Age=0",
        new URL("https://example.com/"),
        1000
    );
    assert.equal(deleted.deletion, true);
    const deletion = buildStoredSetCookie(deleted, {
        commonPath: "/default/",
        isHttpsProxy: false,
        creationTime: 1000
    });
    assert.match(deletion, /Max-Age=0/);
    assert.match(deletion, /Expires=Thu, 01 Jan 1970/);

    const reset = buildStoredDeletionSetCookie("siteproxy_c1_abc", {
        commonPath: "/default/",
        isHttpsProxy: true
    });
    assert.match(reset, /^siteproxy_c1_abc=;/);
    assert.match(reset, /Path=\/default\//);
    assert.match(reset, /Max-Age=0/);
    assert.match(reset, /; Secure/);
});

test("internal proxy preferences are never forwarded upstream", () => {
    const cookie = stripProxyCookies(
        "proxy_real_host=example.com; siteproxy_real_path=example.com|other.test; session=abc"
    );
    assert.equal(cookie, "session=abc");
});

test("__Host- cookies keep host-only root semantics when restored upstream", () => {
    const pair = storedCookiePair(
        "__Host-GAPS=value; Path=/; Secure; HttpOnly",
        "https://accounts.google.com/"
    );
    assert.equal(
        buildCookieHeaderForTarget(pair + "; session=abc", "https://accounts.google.com/", {
            method: "GET",
            headers: {}
        }).cookieHeader,
        "__Host-GAPS=value; session=abc"
    );
    assert.equal(
        parseSetCookieForUrl(
            "__Host-GAPS=value; Path=/; HttpOnly",
            new URL("https://accounts.google.com/"),
            1000
        ),
        null
    );
    assert.equal(
        parseSetCookieForUrl(
            "__Host-GAPS=value; Path=/app; Secure",
            new URL("https://accounts.google.com/"),
            1000
        ),
        null
    );
});

test("stored cookie matching applies domain, path, secure, and SameSite rules", () => {
    const domainPair = storedCookiePair(
        "session=domain; Domain=.example.com; Path=/",
        "https://example.com/",
        { creation: 1000 }
    );
    const hostPair = storedCookiePair(
        "hostonly=host; Path=/;",
        "https://example.com/",
        { creation: 2000 }
    );
    const pathPair = storedCookiePair(
        "scoped=path; Domain=.example.com; Path=/app",
        "https://example.com/app/login",
        { creation: 3000 }
    );
    const securePair = storedCookiePair(
        "secure=yes; Domain=.example.com; Path=/; Secure",
        "https://example.com/",
        { creation: 4000 }
    );
    const strictPair = storedCookiePair(
        "strict=yes; Domain=.example.com; Path=/; SameSite=Strict",
        "https://example.com/",
        { creation: 5000 }
    );
    const nonePair = storedCookiePair(
        "none=yes; Domain=.example.com; Path=/; SameSite=None; Secure",
        "https://example.com/",
        { creation: 6000 }
    );
    const raw = [
        domainPair,
        hostPair,
        pathPair,
        securePair,
        strictPair,
        nonePair,
        "proxy_real_host=example.com; siteproxy_other=1; plain=legacy"
    ].join("; ");

    const subdomain = buildCookieHeaderForTarget(raw, "https://www.example.com/app/page", {
        method: "GET",
        headers: {}
    });
    assert.equal(
        subdomain.cookieHeader,
        "scoped=path; session=domain; secure=yes; strict=yes; none=yes; plain=legacy"
    );

    const crossSite = buildCookieHeaderForTarget(raw, "https://www.example.com/app/page", {
        method: "GET",
        headers: { referer: "https://other.example.org/" }
    });
    assert.equal(crossSite.cookieHeader, "none=yes; plain=legacy");

    const topLevel = buildCookieHeaderForTarget(raw, "https://www.example.com/app/page", {
        method: "GET",
        headers: {
            referer: "https://other.example.org/",
            "sec-fetch-mode": "navigate",
            "sec-fetch-dest": "document"
        }
    });
    assert.match(topLevel.cookieHeader, /session=domain/);
    assert.doesNotMatch(topLevel.cookieHeader, /strict=yes/);

    const insecure = buildCookieHeaderForTarget(raw, "http://www.example.com/app/page", {
        method: "GET",
        headers: {}
    });
    assert.doesNotMatch(insecure.cookieHeader, /secure=yes/);
    assert.doesNotMatch(insecure.cookieHeader, /none=yes/);

    const outsidePath = buildCookieHeaderForTarget(raw, "https://www.example.com/application", {
        method: "GET",
        headers: {}
    });
    assert.doesNotMatch(outsidePath.cookieHeader, /scoped=path/);

    const otherDomain = buildCookieHeaderForTarget(raw, "https://other.example.org/", {
        method: "GET",
        headers: {}
    });
    assert.equal(otherDomain.cookieHeader, "plain=legacy");
});

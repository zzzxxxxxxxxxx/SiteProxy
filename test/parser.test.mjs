import assert from "node:assert/strict";
import test from "node:test";
import { parseProtocolHost, rewriteSetCookie, stripProxyCookies } from "../src/proxy/cookies.mjs";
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

test("rewritten cookies preserve deletion and bound persistent lifetime", () => {
    const persistent = rewriteSetCookie(
        "session=abc; Path=/; Max-Age=86400; HttpOnly",
        "proxy.example",
        "/default/https/example.com/"
    );
    assert.match(persistent, /Max-Age=1800/);
    assert.doesNotMatch(persistent, /86400/);

    const deleted = rewriteSetCookie(
        "session=; Path=/; Max-Age=0",
        "proxy.example",
        "/default/https/example.com/"
    );
    assert.match(deleted, /Max-Age=0/);
    assert.match(deleted, /Expires=Thu, 01 Jan 1970/);
});

test("internal proxy preferences are never forwarded upstream", () => {
    const cookie = stripProxyCookies(
        "proxy_real_host=example.com; siteproxy_real_path=example.com|other.test; session=abc"
    );
    assert.equal(cookie, "session=abc");
});

test("__Host- cookies are path-scoped on the proxy and restored upstream", () => {
    const rewritten = rewriteSetCookie(
        "__Host-GAPS=value; Path=/; Secure; HttpOnly",
        "proxy.example",
        "/default/https/accounts.google.com/"
    );
    assert.match(rewritten, /^siteproxy_h_GAPS=value/);
    assert.doesNotMatch(rewritten, /^__Host-/);
    assert.match(rewritten, /Path=\/default\/https\/accounts\.google\.com\//);
    assert.equal(stripProxyCookies(rewritten.split(";")[0] + "; session=abc"), "__Host-GAPS=value; session=abc");
});

test("cookie security attributes match the proxy scheme", () => {
    const onHttp = rewriteSetCookie(
        "session=abc; Path=/; Secure; SameSite=None; Partitioned",
        "proxy.example",
        "/default/https/example.com/",
        false
    );
    assert.doesNotMatch(onHttp, /;\s*Secure\b/i);
    assert.doesNotMatch(onHttp, /SameSite\s*=\s*None/i);
    assert.doesNotMatch(onHttp, /\bPartitioned\b/i);

    const onHttps = rewriteSetCookie(
        "session=abc; Path=/; SameSite=None",
        "proxy.example",
        "/default/https/example.com/",
        true
    );
    assert.match(onHttps, /SameSite=None/);
    assert.match(onHttps, /;\s*Secure\b/i);

    const partitioned = rewriteSetCookie(
        "session=abc; Path=/; Partitioned",
        "proxy.example",
        "/default/https/example.com/",
        true
    );
    assert.match(partitioned, /\bPartitioned\b/i);
    assert.match(partitioned, /;\s*Secure\b/i);
});

import assert from "node:assert/strict";
import test from "node:test";

import { applyWorkerEnv } from "../src/config.mjs";
import { proxyRequestMiddleware } from "../src/proxy/request.mjs";
import { targetFromProxyReferer } from "../src/proxy/referer.mjs";
import {
    buildCookieHeaderForTarget,
    buildStoredSetCookie,
    parseSetCookieForUrl
} from "../src/proxy/cookies.mjs";

const tokenPrefix = "/default/";
const proxyPrefix = "https://proxy.example/default/";

function storedCookiePair(setCookie, targetUrl, creationTime = 1000) {
    const parsed = parseSetCookieForUrl(setCookie, new URL(targetUrl), 1000);
    if (!parsed) {
        throw new Error("test cookie did not parse: " + setCookie);
    }
    const header = buildStoredSetCookie(parsed, {
        commonPath: tokenPrefix,
        isHttpsProxy: true,
        creationTime
    });
    return header.split(";")[0];
}

test("proxy Referers recover the target host without consuming the query", () => {
    for (const query of ["?uwu", "?foo=bar", "?a=1&b=2", "?x=%2Fencoded#hash"]) {
        assert.deepEqual(
            targetFromProxyReferer(proxyPrefix + "https/vuejs.org" + query, proxyPrefix),
            { protocol: "https", host: "vuejs.org" }
        );
    }
});

test("root subresources use the Referer target and preserve their own query", async () => {
    const upstreamRequests = [];
    for (const refererQuery of ["?uwu", "?foo=bar", "?a=1&b=2"]) {
        const request = new Request(
            "https://proxy.example/assets/index.js?v=123",
            {
                headers: {
                    Referer: proxyPrefix + "https/vuejs.org" + refererQuery
                }
            }
        );
        applyWorkerEnv({ token_prefix: tokenPrefix }, request.url);
        const context = {
            req: {
                url: request.url,
                raw: request,
                method: request.method,
                extractedUrl: request.url,
                header(name) {
                    return request.headers.get(name);
                }
            }
        };
        await proxyRequestMiddleware(
            context,
            async () => {},
            {
                fetch: async (url) => {
                    upstreamRequests.push(url);
                    return new Response("asset", {
                        headers: { "Content-Type": "application/javascript" }
                    });
                },
                responseModification: async () => new Response("asset")
            }
        );
    }

    assert.deepEqual(upstreamRequests, [
        "https://vuejs.org/assets/index.js?v=123",
        "https://vuejs.org/assets/index.js?v=123",
        "https://vuejs.org/assets/index.js?v=123"
    ]);
});

test("large but valid Cookie headers are forwarded without rejection", async () => {
    const url = "https://proxy.example/default/https/example.com/";
    const cookie = "session=" + "x".repeat(8000);
    const request = new Request(url, { headers: { Cookie: cookie } });
    applyWorkerEnv({ token_prefix: tokenPrefix }, request.url);
    let forwardedCookie = null;
    const context = {
        req: {
            url: request.url,
            raw: request,
            method: request.method,
            extractedUrl: request.url,
            arrayBuffer() {
                return request.arrayBuffer();
            },
            header(name) {
                return request.headers.get(name);
            }
        }
    };
    await proxyRequestMiddleware(
        context,
        async () => {},
        {
            fetch: async (_url, init) => {
                forwardedCookie = init.headers.get("cookie");
                return new Response("ok");
            },
            responseModification: async () => new Response("ok")
        }
    );
    assert.equal(forwardedCookie, cookie);
    assert.equal(context.res.status, 200);
});

test("proxy cookie target fallback requires the token cookie for the current token", async () => {
    const targets = [
        {
            url: "https://proxy.example/assets/app.js",
            upstreamUrl: "https://example.com/assets/app.js"
        },
        {
            url: "https://proxy.example/default/https/",
            upstreamUrl: "https://example.com/"
        }
    ];
    for (const target of targets) {
        for (const tokenCookie of [
            "",
            "; proxy_real_token=%2Fother-password%2F"
        ]) {
            let fetchCalled = false;
            let nextCalled = false;
            const request = new Request(target.url, {
                headers: {
                    Cookie:
                        "proxy_real_protocol=https; proxy_real_host=example.com" +
                        tokenCookie
                }
            });
            applyWorkerEnv({ token_prefix: tokenPrefix }, request.url);
            const context = {
                req: {
                    url: request.url,
                    raw: request,
                    method: request.method,
                    extractedUrl: request.url,
                    header(name) {
                        return request.headers.get(name);
                    }
                }
            };
            await proxyRequestMiddleware(
                context,
                async () => {
                    nextCalled = true;
                },
                {
                    fetch: async () => {
                        fetchCalled = true;
                        return new Response("ok");
                    },
                    responseModification: async () => new Response("ok")
                }
            );
            assert.equal(fetchCalled, false);
            assert.equal(nextCalled, true);
        }

        let upstreamUrl = "";
        const request = new Request(target.url, {
            headers: {
                Cookie:
                    "proxy_real_protocol=https; proxy_real_host=example.com; proxy_real_token=%2Fdefault%2F"
            }
        });
        applyWorkerEnv({ token_prefix: tokenPrefix }, request.url);
        const context = {
            req: {
                url: request.url,
                raw: request,
                method: request.method,
                extractedUrl: request.url,
                header(name) {
                    return request.headers.get(name);
                }
            }
        };
        await proxyRequestMiddleware(
            context,
            async () => {},
            {
                fetch: async (url) => {
                    upstreamUrl = url;
                    return new Response("ok");
                },
                responseModification: async () => new Response("ok")
            }
        );
        assert.equal(upstreamUrl, target.upstreamUrl);
    }
});

test("Cloudflare RUM reports are acknowledged without reaching the upstream", async () => {
    const request = new Request(
        "https://proxy.example/default/https/soundcloud.com/cdn-cgi/rum",
        {
            method: "POST",
            body: "{}"
        }
    );
    applyWorkerEnv({ token_prefix: tokenPrefix }, request.url);
    let fetchCalled = false;
    const context = {
        req: {
            url: request.url,
            raw: request,
            method: request.method,
            extractedUrl: request.url,
            header(name) {
                return request.headers.get(name);
            }
        }
    };
    await proxyRequestMiddleware(
        context,
        async () => {},
        {
            fetch: async () => {
                fetchCalled = true;
                return new Response("unexpected");
            }
        }
    );
    assert.equal(fetchCalled, false);
    assert.equal(context.res.status, 204);
    assert.equal(await context.res.text(), "");
});

test("Cookie overflow degrades to an anonymous upstream request and clears stored browser cookies", async () => {
    const url = "https://proxy.example/default/https/example.com/";
    const firstPair = storedCookiePair(
        "first=" + "a".repeat(6800) + "; Path=/",
        "https://example.com/"
    );
    const secondPair = storedCookiePair(
        "second=" + "b".repeat(6800) + "; Path=/",
        "https://example.com/"
    );
    const cookie = [
        firstPair,
        secondPair,
        "siteproxy_h_GAPS=" + "c".repeat(400),
        "proxy_real_host=example.com"
    ].join("; ");
    const request = new Request(url, { headers: { Cookie: cookie } });
    applyWorkerEnv({ token_prefix: tokenPrefix }, request.url);
    let forwardedCookie = "not-called";
    let responseHeaders = null;
    const context = {
        req: {
            url: request.url,
            raw: request,
            method: request.method,
            extractedUrl: request.url,
            arrayBuffer() {
                return request.arrayBuffer();
            },
            header(name) {
                return request.headers.get(name);
            }
        }
    };
    await proxyRequestMiddleware(
        context,
        async () => {},
        {
            fetch: async (_url, init) => {
                forwardedCookie = init.headers.get("cookie");
                return new Response("ok");
            },
            responseModification: async ({ newResHeaders }) => {
                responseHeaders = newResHeaders;
                return new Response("ok");
            }
        }
    );

    assert.equal(forwardedCookie, null);
    assert.equal(context.res.status, 200);
    const setCookies = responseHeaders.getSetCookie();
    const resets = setCookies.filter(
        (value) => value.startsWith("siteproxy_c1_") && value.includes("Max-Age=0")
    );
    assert.equal(resets.length, 2);
    assert.ok(
        resets.some((value) => value.startsWith(firstPair.split("=")[0] + "=;"))
    );
    assert.ok(
        resets.some((value) => value.startsWith(secondPair.split("=")[0] + "=;"))
    );
    assert.equal(
        setCookies.some((value) => value.startsWith("siteproxy_h_GAPS=")),
        false
    );
    assert.equal(
        setCookies.some((value) => value.startsWith("proxy_real_host=")),
        false
    );
    assert.ok(setCookies.every((value) => value.includes("Path=/default/")));
});

test("cross-origin subresources preserve the page Origin", async () => {
    const request = new Request(
        "https://proxy.example/default/https/cdn.example/playlist.m3u8",
        {
            headers: {
                Origin: "https://proxy.example",
                Referer:
                    "https://proxy.example/default/https/www.twitch.tv/example-channel"
            }
        }
    );
    applyWorkerEnv({ token_prefix: tokenPrefix }, request.url);
    let forwardedHeaders;
    const context = {
        req: {
            url: request.url,
            raw: request,
            method: request.method,
            extractedUrl: request.url,
            arrayBuffer() {
                return request.arrayBuffer();
            },
            header(name) {
                return request.headers.get(name);
            }
        }
    };
    await proxyRequestMiddleware(
        context,
        async () => {},
        {
            fetch: async (_url, init) => {
                forwardedHeaders = init.headers;
                return new Response("#EXTM3U\n", {
                    headers: {
                        "Content-Type": "application/vnd.apple.mpegurl"
                    }
                });
            },
            responseModification: async () => new Response("#EXTM3U\n")
        }
    );
    assert.equal(forwardedHeaders.get("origin"), "https://www.twitch.tv");
    assert.equal(
        forwardedHeaders.get("referer"),
        "https://www.twitch.tv/example-channel"
    );
});

test("client real page URL drives forwarded Referer, Sec-Fetch-Site, and SameSite cookies", async () => {
    const targetUrl = "https://accounts.google.com/v3/signin/identifier";
    const pageReferer =
        targetUrl + "?continue=https%3A%2F%2Fwww.google.com%2F&flowName=GlifWebSignIn";
    const laxCookie = storedCookiePair(
        "__Host-GAPS=secret; Path=/; Secure; HttpOnly; SameSite=Lax",
        targetUrl
    );
    const noneCookie = storedCookiePair(
        "NID=value; Domain=.google.com; Path=/; Secure; SameSite=None",
        targetUrl
    );
    const request = new Request(
        "https://proxy.example/default/https/accounts.google.com/v3/signin/_/AccountsSignInUi/data/batchexecute?rpcids=dfbcSc",
        {
            method: "POST",
            headers: {
                Origin: "https://proxy.example",
                Referer: "https://proxy.example/",
                "Sec-Fetch-Site": "same-origin",
                "Sec-Fetch-Mode": "cors",
                "Sec-Fetch-Dest": "empty",
                "siteproxy-real-referer": pageReferer,
                Cookie: laxCookie + "; " + noneCookie
            }
        }
    );
    applyWorkerEnv({ token_prefix: tokenPrefix }, request.url);
    let forwardedHeaders;
    const context = {
        req: {
            url: request.url,
            raw: request,
            method: request.method,
            extractedUrl: request.url,
            arrayBuffer() {
                return request.arrayBuffer();
            },
            header(name) {
                return request.headers.get(name);
            }
        }
    };
    await proxyRequestMiddleware(
        context,
        async () => {},
        {
            fetch: async (_url, init) => {
                forwardedHeaders = init.headers;
                return new Response("ok", {
                    headers: { "Content-Type": "text/plain" }
                });
            },
            responseModification: async ({ newResHeaders }) =>
                new Response("ok", { headers: newResHeaders })
        }
    );
    assert.equal(forwardedHeaders.get("referer"), "https://accounts.google.com/");
    assert.equal(forwardedHeaders.get("origin"), "https://accounts.google.com");
    assert.equal(forwardedHeaders.get("sec-fetch-site"), "same-origin");
    assert.equal(forwardedHeaders.has("siteproxy-real-referer"), false);
    assert.match(forwardedHeaders.get("cookie"), /__Host-GAPS=secret/);
    assert.match(forwardedHeaders.get("cookie"), /NID=value/);
});

test("hop-by-hop headers named by Connection are removed in both directions", async () => {
    const request = new Request(
        "https://proxy.example/default/https/example.com/",
        {
            headers: {
                Connection: "x-hop, accept",
                "X-Hop": "1",
                "X-Keep": "1",
                Accept: "text/plain"
            }
        }
    );
    applyWorkerEnv({ token_prefix: tokenPrefix }, request.url);
    let forwardedHeaders;
    let responseHeaders;
    const context = {
        req: {
            url: request.url,
            raw: request,
            method: request.method,
            extractedUrl: request.url,
            arrayBuffer() {
                return request.arrayBuffer();
            },
            header(name) {
                return request.headers.get(name);
            }
        }
    };
    await proxyRequestMiddleware(
        context,
        async () => {},
        {
            fetch: async (_url, init) => {
                forwardedHeaders = init.headers;
                return new Response("ok", {
                    headers: {
                        Connection: "x-upstream, content-type, content-length",
                        "X-Upstream": "1",
                        "Content-Type": "text/plain",
                        "Content-Length": "2"
                    }
                });
            },
            responseModification: async ({ newResHeaders }) => {
                responseHeaders = newResHeaders;
                return new Response("ok", { headers: newResHeaders });
            }
        }
    );
    assert.equal(forwardedHeaders.has("connection"), false);
    assert.equal(forwardedHeaders.has("x-hop"), false);
    assert.equal(forwardedHeaders.get("accept"), "text/plain");
    assert.equal(forwardedHeaders.get("x-keep"), "1");
    assert.equal(responseHeaders.has("connection"), false);
    assert.equal(responseHeaders.has("x-upstream"), false);
    assert.equal(responseHeaders.get("content-type"), "text/plain");
    assert.equal(responseHeaders.get("content-length"), "2");
});

test("document isolation headers are preserved for proxied responses", async () => {
    const request = new Request(
        "https://proxy.example/default/https/earth.google.com/static/multi-threaded/versions/20261210_1201_RC01/index.html"
    );
    applyWorkerEnv({ token_prefix: tokenPrefix }, request.url);
    let responseHeaders;
    const context = {
        req: {
            url: request.url,
            raw: request,
            method: request.method,
            extractedUrl: request.url,
            arrayBuffer() {
                return request.arrayBuffer();
            },
            header(name) {
                return request.headers.get(name);
            }
        }
    };
    await proxyRequestMiddleware(
        context,
        async () => {},
        {
            fetch: async () =>
                new Response("<html></html>", {
                    headers: {
                        "Content-Type": "text/html",
                        "Cross-Origin-Opener-Policy": "same-origin",
                        "Cross-Origin-Embedder-Policy": "credentialless",
                        "Cross-Origin-Resource-Policy": "cross-origin"
                    }
                }),
            responseModification: async ({ newResHeaders }) => {
                responseHeaders = newResHeaders;
                return new Response("<html></html>", { headers: newResHeaders });
            }
        }
    );
    assert.equal(responseHeaders.get("cross-origin-opener-policy"), "same-origin");
    assert.equal(responseHeaders.get("cross-origin-embedder-policy"), "credentialless");
    assert.equal(responseHeaders.has("cross-origin-resource-policy"), false);
});

async function runProxyForResponseCookies({ url, headers, env = {}, makeUpstream }) {
    const request = new Request(url, { headers });
    applyWorkerEnv({ token_prefix: tokenPrefix, ...env }, request.url);
    const context = {
        req: {
            url: request.url,
            raw: request,
            method: request.method,
            extractedUrl: request.url,
            arrayBuffer() {
                return request.arrayBuffer();
            },
            header(name) {
                return request.headers.get(name);
            }
        }
    };
    await proxyRequestMiddleware(
        context,
        async () => {},
        {
            fetch: async () => makeUpstream(),
            responseModification: async ({ newResHeaders }) =>
                new Response("ok", { headers: newResHeaders })
        }
    );
    return context.res.headers.getSetCookie();
}

test("redirect responses store new cookies without copying existing target cookies", async () => {
    const url = "https://proxy.example/default/https/example.com/login";
    const existingSession = storedCookiePair(
        "session=abc; Domain=.example.com; Path=/",
        "https://example.com/login"
    );
    const headers = {
        Cookie:
            existingSession +
            "; proxy_real_host=example.com; proxy_real_token=%2Fdefault%2F"
    };
    const makeUpstream = () =>
        new Response(null, {
            status: 302,
            headers: {
                Location: "https://www.example.com/dashboard",
                "Set-Cookie": "fresh=1; Domain=.example.com; Path=/; HttpOnly"
            }
        });

    const setCookies = await runProxyForResponseCookies({ url, headers, makeUpstream });
    assert.equal(setCookies.length, 1);
    assert.match(setCookies[0], /^siteproxy_c1_/);
    assert.match(setCookies[0], /Path=\/default\//);
    assert.match(setCookies[0], /HttpOnly/);
    assert.equal(setCookies[0].includes("session"), false);
    const freshPair = setCookies[0].split(";")[0];
    const nextCookieHeader = buildCookieHeaderForTarget(
        existingSession + "; " + freshPair,
        "https://www.example.com/dashboard",
        { method: "GET", headers: {} }
    ).cookieHeader;
    assert.match(nextCookieHeader, /session=abc/);
    assert.match(nextCookieHeader, /fresh=1/);
});

test("redirect response cookies are not copied across registrable domains", async () => {
    const setCookies = await runProxyForResponseCookies({
        url: "https://proxy.example/default/https/example.com/login",
        headers: { Cookie: "session=abc" },
        makeUpstream: () =>
            new Response(null, {
                status: 302,
                headers: {
                    Location: "https://other.example.org/dashboard",
                    "Set-Cookie": "fresh=1; Path=/"
                }
            })
    });
    assert.equal(setCookies.length, 1);
    assert.match(setCookies[0], /^siteproxy_c1_/);
    assert.match(setCookies[0], /Path=\/default\//);
    const freshPair = setCookies[0].split(";")[0];
    assert.equal(
        buildCookieHeaderForTarget(freshPair, "https://other.example.org/dashboard", {
            method: "GET",
            headers: {}
        }).cookieHeader,
        ""
    );
});

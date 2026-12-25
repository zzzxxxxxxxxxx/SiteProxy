import assert from "node:assert/strict";
import test from "node:test";

import { applyWorkerEnv } from "../src/config.mjs";
import {
    MAX_STATIC_CACHE_BYTES,
    buildStaticCacheKey,
    createCacheableResponse,
    disableStaticCache,
    getDefaultCache,
    isStaticCacheRequest,
    isStaticCacheResponse,
    storeStaticCacheResponse
} from "../src/proxy/cache.mjs";
import { proxyRequestMiddleware } from "../src/proxy/request.mjs";

test("static cache requests require a cacheable GET", () => {
    const allowed = new Request("https://proxy.example/default/https/example.com/app.js");
    assert.equal(isStaticCacheRequest(allowed), true);
    assert.equal(
        isStaticCacheRequest(
            new Request("https://proxy.example/default/https/example.com/app.js", {
                method: "POST"
            })
        ),
        false
    );
    for (const headers of [
        { Authorization: "Bearer token" },
        { Range: "bytes=0-10" },
        { "Cache-Control": "no-cache" },
        { "Cache-Control": "no-store" },
        { "Cache-Control": "max-age=0" },
        { Pragma: "no-cache" },
        { "siteproxy-sw": "1" }
    ]) {
        assert.equal(
            isStaticCacheRequest(
                new Request("https://proxy.example/default/https/example.com/app.js", {
                    headers
                })
            ),
            false
        );
    }
});

test("static cache keys include the token and target URL", () => {
    const key = buildStaticCacheKey(
        "https://proxy.example/default/",
        "https",
        "example.com",
        "https://example.com/assets/logo.png?v=2"
    );
    assert.equal(
        key.url,
        "https://proxy.example/default/https/example.com/assets/logo.png?v=2"
    );
    assert.equal(key.method, "GET");
});

test("static cache responses reject private, dynamic, and non-static responses", () => {
    const headers = { "Content-Type": "image/png", "Content-Length": "4" };
    assert.equal(isStaticCacheResponse(new Response("data", { status: 200, headers })), true);
    assert.equal(
        isStaticCacheResponse(
            new Response("data", {
                status: 200,
                headers: { ...headers, "Set-Cookie": "session=1; Path=/" }
            })
        ),
        false
    );
    for (const control of [
        "private",
        "no-store",
        "no-cache",
        "max-age=0",
        "s-maxage=0"
    ]) {
        assert.equal(
            isStaticCacheResponse(
                new Response("data", {
                    status: 200,
                    headers: { ...headers, "Cache-Control": control }
                })
            ),
            false
        );
    }
    for (const vary of ["Cookie", "*", "Accept-Encoding, Authorization"]) {
        assert.equal(
            isStaticCacheResponse(
                new Response("data", {
                    status: 200,
                    headers: { ...headers, Vary: vary }
                })
            ),
            false
        );
    }
    assert.equal(
        isStaticCacheResponse(
            new Response("data", {
                status: 200,
                headers: { ...headers, Vary: "Accept-Encoding" }
            })
        ),
        true
    );
    assert.equal(
        isStaticCacheResponse(
            new Response("data", { status: 200, headers: { "Content-Type": "text/html" } })
        ),
        false
    );
    assert.equal(
        isStaticCacheResponse(
            new Response("data", {
                status: 200,
                headers: { "Content-Type": "application/json" }
            })
        ),
        false
    );
    assert.equal(
        isStaticCacheResponse(new Response("data", { status: 404, headers })),
        false
    );
    assert.equal(
        isStaticCacheResponse(
            new Response("data", {
                status: 200,
                headers: { ...headers, "Content-Length": String(MAX_STATIC_CACHE_BYTES + 1) }
            })
        ),
        false
    );
});

test("cacheable responses get a default lifetime without changing the served response", async () => {
    const original = new Response("data", {
        status: 200,
        headers: { "Content-Type": "image/png", "Content-Length": "4" }
    });
    const cacheable = createCacheableResponse(original);
    assert.equal(cacheable.headers.get("cache-control"), "public, max-age=300");
    assert.equal(original.headers.has("cache-control"), false);
    assert.equal(await cacheable.text(), "data");

    const withControl = new Response("data", {
        status: 200,
        headers: { "Content-Type": "image/png", "Cache-Control": "public, max-age=60" }
    });
    assert.equal(
        createCacheableResponse(withControl).headers.get("cache-control"),
        "public, max-age=60"
    );
});

test("the proxy serves a static cache hit without contacting upstream", async () => {
    const store = new Map();
    const lookups = [];
    const writes = [];
    const fakeCache = {
        async match(request) {
            lookups.push(request.url);
            const cached = store.get(request.url);
            return cached ? cached.clone() : undefined;
        },
        async put(request, response) {
            writes.push({ url: request.url, response });
            store.set(request.url, response);
        }
    };
    const originalCaches = globalThis.caches;
    globalThis.caches = { default: fakeCache };
    try {
        let fetchCount = 0;
        const fetchImpl = async () => {
            fetchCount += 1;
            return new Response("upstream", {
                status: 200,
                headers: { "Content-Type": "image/png" }
            });
        };
        const responseModification = async () =>
            new Response("binary", {
                status: 200,
                headers: { "Content-Type": "image/png", "Content-Length": "6" }
            });
        const makeContext = () => {
            const request = new Request(
                "https://proxy.example/default/https/example.com/assets/logo.png?v=1"
            );
            applyWorkerEnv({ token_prefix: "/default/" }, request.url);
            return {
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
        };

        const first = makeContext();
        await proxyRequestMiddleware(first, async () => {}, {
            fetch: fetchImpl,
            responseModification
        });
        assert.equal(await first.res.text(), "binary");
        assert.equal(fetchCount, 1);
        assert.equal(writes.length, 1);
        assert.equal(
            writes[0].url,
            "https://proxy.example/default/https/example.com/assets/logo.png?v=1"
        );

        const second = makeContext();
        await proxyRequestMiddleware(second, async () => {}, {
            fetch: async () => {
                throw new Error("upstream should not be called on a cache hit");
            },
            responseModification
        });
        assert.equal(await second.res.text(), "binary");
        assert.equal(fetchCount, 1);
        assert.equal(lookups.length, 2);
        assert.equal(second.res.headers.get("content-type"), "image/png");
    } finally {
        if (originalCaches === undefined) {
            delete globalThis.caches;
        } else {
            globalThis.caches = originalCaches;
        }
    }
});

test("static cache store skips responses that are not cacheable", async () => {
    const writes = [];
    const cache = {
        async match() {
            return undefined;
        },
        async put(request, response) {
            writes.push({ request, response });
        }
    };
    await storeStaticCacheResponse(
        {},
        cache,
        new Request("https://proxy.example/default/https/example.com/"),
        new Response("<html></html>", {
            status: 200,
            headers: { "Content-Type": "text/html" }
        })
    );
    assert.equal(writes.length, 0);
    await storeStaticCacheResponse(
        {},
        cache,
        new Request("https://proxy.example/default/https/example.com/logo.png"),
        new Response("data", {
            status: 200,
            headers: { "Content-Type": "image/png" }
        })
    );
    assert.equal(writes.length, 1);
    assert.equal(writes[0].response.headers.get("cache-control"), "public, max-age=300");
});

test("cache helpers tolerate a missing or broken Cache API", () => {
    const originalCaches = globalThis.caches;
    try {
        globalThis.caches = undefined;
        assert.equal(getDefaultCache(), null);
        globalThis.caches = {
            default: {
                match() {
                    throw new Error("No Cache was configured");
                },
                put() {}
            }
        };
        assert.ok(getDefaultCache());
        disableStaticCache(new Error("No Cache was configured"));
        assert.equal(getDefaultCache(), null);
    } finally {
        if (originalCaches === undefined) {
            delete globalThis.caches;
        } else {
            globalThis.caches = originalCaches;
        }
    }
});

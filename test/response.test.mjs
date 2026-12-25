import assert from "node:assert/strict";
import test from "node:test";
import { gzipSync } from "node:zlib";
import { buildProxyResponse } from "../src/proxy/response.mjs";

const config = {
    proxy_url: "https://proxy.example",
    token_prefix: "/default/"
};

function proxyRequest(url, method = "GET", headers = {}) {
    const request = new Request(url, { method, headers });
    return {
        method,
        raw: request,
        proxy_real_protocol: "https",
        proxy_real_host: "example.com",
        proxy_target_url: url
    };
}

test("null-body statuses never receive a rewritten body", async () => {
    const upstream = new Response(null, {
        status: 204,
        headers: {
            "Content-Type": "text/html",
            "Content-Length": "10"
        }
    });
    const response = await buildProxyResponse(
        {
            proxyResponse: upstream,
            newResHeaders: new Headers(upstream.headers),
            req: proxyRequest("https://example.com/empty"),
            oversizedHeaders: null
        },
        config
    );
    assert.equal(response.status, 204);
    assert.equal(response.body, null);
    assert.equal(response.headers.has("content-length"), false);
});

test("legacy charset bodies are passed through instead of being relabelled", async () => {
    const original = Uint8Array.from([0x82, 0xa0, 0x82, 0xa2]);
    const upstream = new Response(original, {
        status: 200,
        headers: {
            "Content-Type": "text/html; charset=shift_jis",
            "Content-Length": String(original.byteLength)
        }
    });
    const response = await buildProxyResponse(
        {
            proxyResponse: upstream,
            newResHeaders: new Headers(upstream.headers),
            req: proxyRequest("https://example.com/legacy"),
            oversizedHeaders: null
        },
        config
    );
    assert.deepEqual(new Uint8Array(await response.arrayBuffer()), original);
    assert.match(response.headers.get("content-type"), /shift_jis/);
});

test("HTML charset metadata is honoured after the first 4 KiB", async () => {
    const original = new TextEncoder().encode(
        "<html><head>" +
            " ".repeat(5 * 1024) +
            '<meta charset="shift_jis"></head><body>plain</body></html>'
    );
    const upstream = new Response(original, {
        status: 200,
        headers: {
            "Content-Type": "text/html",
            "Content-Length": String(original.byteLength)
        }
    });
    const response = await buildProxyResponse(
        {
            proxyResponse: upstream,
            newResHeaders: new Headers(upstream.headers),
            req: proxyRequest("https://example.com/legacy-meta"),
            oversizedHeaders: null
        },
        config
    );
    assert.deepEqual(new Uint8Array(await response.arrayBuffer()), original);
});

test("combined MIME types containing JSON are not rewritten as JavaScript", async () => {
    const original = '{"CookieSPAEnabled":true}';
    const upstream = new Response(original, {
        status: 200,
        headers: {
            "Content-Type": "application/x-javascript, application/json, application/json"
        }
    });
    const response = await buildProxyResponse(
        {
            proxyResponse: upstream,
            newResHeaders: new Headers(upstream.headers),
            req: proxyRequest("https://cdn.example/consent.json"),
            oversizedHeaders: null
        },
        config
    );
    const body = await response.text();
    assert.equal(body, original);
    assert.doesNotMatch(body, /if\(typeof self/);
});

test("rewritten UTF-8 HTML is labelled correctly after decompression", async () => {
    const upstream = new Response('<html><head></head><body><a href="https://example.com/next">next</a></body></html>', {
        status: 200,
        headers: {
            "Content-Type": "text/html; charset=utf-8",
            "Content-Encoding": "gzip"
        }
    });
    const response = await buildProxyResponse(
        {
            proxyResponse: upstream,
            newResHeaders: new Headers(upstream.headers),
            req: proxyRequest("https://example.com/"),
            oversizedHeaders: null
        },
        config,
        async (buffer) => buffer
    );
    const body = await response.text();
    assert.match(
        body,
        /src="\/default\/siteproxy-response-injected\.js\?v=50"/
    );
    assert.doesNotMatch(body, /src="\/siteproxy-response-injected\.js/);
    assert.match(body, /proxy\.example\/default\/https\/example\.com\/next/);
    assert.equal(response.headers.has("content-encoding"), false);
    assert.equal(Number(response.headers.get("content-length")), new TextEncoder().encode(body).byteLength);
    assert.equal(response.headers.get("cache-control"), null);
});

test("streamed 5xx responses drop stale gzip encoding after runtime decoding", async () => {
    const original = "<html><body>origin error</body></html>";
    const upstream = new Response(original, {
        status: 500,
        headers: {
            "Content-Type": "text/html; charset=utf-8",
            "Content-Encoding": "gzip",
            "Content-Length": "128"
        }
    });
    const response = await buildProxyResponse(
        {
            proxyResponse: upstream,
            newResHeaders: new Headers(upstream.headers),
            req: proxyRequest("https://example.com/server-error"),
            oversizedHeaders: null
        },
        config
    );
    assert.equal(await response.text(), original);
    assert.equal(response.headers.has("content-encoding"), false);
    assert.equal(response.headers.has("content-length"), false);
});

test("streamed JSON drops stale gzip headers and preserves compressed bodies", async () => {
    const original = '{"ok":true}';
    const decodedUpstream = new Response(original, {
        status: 200,
        headers: {
            "Content-Type": "application/json",
            "Content-Encoding": "gzip",
            "Content-Length": "999"
        }
    });
    const decodedResponse = await buildProxyResponse(
        {
            proxyResponse: decodedUpstream,
            newResHeaders: new Headers(decodedUpstream.headers),
            req: proxyRequest("https://example.com/data.json"),
            oversizedHeaders: null
        },
        config
    );
    assert.equal(await decodedResponse.text(), original);
    assert.equal(decodedResponse.headers.has("content-encoding"), false);
    assert.equal(decodedResponse.headers.has("content-length"), false);

    const compressed = gzipSync(original);
    const compressedUpstream = new Response(compressed, {
        status: 200,
        headers: {
            "Content-Type": "application/json",
            "Content-Encoding": "gzip",
            "Content-Length": String(compressed.byteLength)
        }
    });
    const compressedResponse = await buildProxyResponse(
        {
            proxyResponse: compressedUpstream,
            newResHeaders: new Headers(compressedUpstream.headers),
            req: proxyRequest("https://example.com/compressed.json"),
            oversizedHeaders: null
        },
        config
    );
    assert.equal(compressedResponse.headers.get("content-encoding"), "gzip");
    assert.equal(compressedResponse.headers.get("content-length"), String(compressed.byteLength));
    assert.deepEqual(
        new Uint8Array(await compressedResponse.arrayBuffer()),
        new Uint8Array(compressed)
    );
});

test("streamed brotli responses drop the encoding header after runtime decoding", async () => {
    const original = "<html><body>brotli error</body></html>";
    const upstream = new Response(original, {
        status: 500,
        headers: {
            "Content-Type": "text/html; charset=utf-8",
            "Content-Encoding": "br",
            "Content-Length": "128"
        }
    });
    const response = await buildProxyResponse(
        {
            proxyResponse: upstream,
            newResHeaders: new Headers(upstream.headers),
            req: proxyRequest("https://example.com/brotli-error"),
            oversizedHeaders: null
        },
        config
    );
    assert.equal(await response.text(), original);
    assert.equal(response.headers.has("content-encoding"), false);
    assert.equal(response.headers.has("content-length"), false);
});

test("custom token pages load the client script from the token scope", async () => {
    const upstream = new Response("<html><head></head><body>ok</body></html>", {
        status: 200,
        headers: { "Content-Type": "text/html; charset=utf-8" }
    });
    const response = await buildProxyResponse(
        {
            proxyResponse: upstream,
            newResHeaders: new Headers(upstream.headers),
            req: proxyRequest("https://example.com/"),
            oversizedHeaders: null
        },
        {
            proxy_url: "https://proxy.example",
            token_prefix: "/your-password/"
        }
    );
    const body = await response.text();
    assert.match(
        body,
        /src="\/your-password\/siteproxy-response-injected\.js\?v=50"/
    );
    assert.doesNotMatch(body, /src="\/siteproxy-response-injected\.js/);
});

test("HLS manifests are rewritten before the response is returned", async () => {
    const upstream = new Response("#EXTM3U\nhttps://cdn.example/segment.ts\n", {
        status: 200,
        headers: {
            "Content-Type": "application/vnd.apple.mpegurl"
        }
    });
    const response = await buildProxyResponse(
        {
            proxyResponse: upstream,
            newResHeaders: new Headers(upstream.headers),
            req: proxyRequest("https://example.com/live.m3u8"),
            oversizedHeaders: null
        },
        config
    );
    const body = await response.text();
    assert.match(body, /https:\/\/proxy\.example\/default\/https\/cdn\.example\/segment\.ts/);
});

test("rewritten CSS uses revalidation instead of cache-busting query parameters", async () => {
    const upstream = new Response(".a{background:url(/image.png)}", {
        status: 200,
        headers: {
            "Content-Type": "text/css",
            "Cache-Control": "public, max-age=31536000, immutable"
        }
    });
    const response = await buildProxyResponse(
        {
            proxyResponse: upstream,
            newResHeaders: new Headers(upstream.headers),
            req: proxyRequest("https://example.com/style.css"),
            oversizedHeaders: null
        },
        config
    );
    const body = await response.text();
    assert.match(body, /https:\/\/proxy\.example\/default\/https\/example\.com\/image\.png/);
    assert.doesNotMatch(body, /__siteproxy_asset/);
    assert.equal(response.headers.get("cache-control"), "no-cache");
});

test("scheme-relative redirects stay inside the proxy", async () => {
    const upstream = new Response(null, {
        status: 302,
        headers: { Location: "//cdn.example/path" }
    });
    const response = await buildProxyResponse(
        {
            proxyResponse: upstream,
            newResHeaders: new Headers(upstream.headers),
            req: proxyRequest("https://example.com/redirect"),
            oversizedHeaders: null
        },
        config
    );
    assert.equal(
        response.headers.get("location"),
        "https://proxy.example/default/https/cdn.example/path"
    );
});

test("subresource responses do not overwrite the document target cookie", async () => {
    const upstream = new Response("body{}", {
        status: 200,
        headers: { "Content-Type": "application/javascript" }
    });
    const headers = new Headers(upstream.headers);
    const response = await buildProxyResponse(
        {
            proxyResponse: upstream,
            newResHeaders: headers,
            req: proxyRequest("https://cdn.example/app.js", "GET", {
                "Sec-Fetch-Dest": "script"
            }),
            oversizedHeaders: null
        },
        config
    );
    assert.equal(response.headers.get("set-cookie"), null);
});

test("document responses bind target cookies to the current token", async () => {
    const upstream = new Response("<html><head></head><body>ok</body></html>", {
        status: 200,
        headers: { "Content-Type": "text/html; charset=utf-8" }
    });
    const response = await buildProxyResponse(
        {
            proxyResponse: upstream,
            newResHeaders: new Headers(upstream.headers),
            req: proxyRequest("https://example.com/"),
            oversizedHeaders: null
        },
        {
            proxy_url: "https://proxy.example",
            token_prefix: "/your-password/"
        }
    );
    const tokenCookies = response.headers
        .getSetCookie()
        .filter((value) => value.startsWith("proxy_real_token="));
    assert.equal(tokenCookies.length, 1);
    assert.match(
        tokenCookies[0],
        /^proxy_real_token=%2Fyour-password%2F; Path=\/; HttpOnly; SameSite=Lax$/
    );
});

test("JavaScript URL literals use the proxy origin without changing URL paths", async () => {
    const upstream = new Response(
        'const origin = "https://example.com:443"; const endpoint = "https://cdn.example/path?q=1";',
        {
            status: 200,
            headers: { "Content-Type": "application/javascript" }
        }
    );
    const response = await buildProxyResponse(
        {
            proxyResponse: upstream,
            newResHeaders: new Headers(upstream.headers),
            req: proxyRequest("https://example.com/app.js"),
            oversizedHeaders: null
        },
        config
    );
    const body = await response.text();
    assert.match(body, /const origin = "https:\/\/proxy\.example";/);
    assert.match(
        body,
        /const endpoint = "https:\/\/proxy\.example\/default\/https\/cdn\.example\/path\?q=1";/
    );
});

test("incomplete JavaScript URL hosts remain valid when concatenated", async () => {
    const upstream = new Response(
        'const host = "https://open." + environment + ".bbc.co.uk";',
        {
            status: 200,
            headers: { "Content-Type": "application/javascript" }
        }
    );
    const response = await buildProxyResponse(
        {
            proxyResponse: upstream,
            newResHeaders: new Headers(upstream.headers),
            req: proxyRequest("https://example.com/player.js"),
            oversizedHeaders: null
        },
        config
    );
    const body = await response.text();
    assert.match(
        body,
        /const host = "https:\/\/proxy\.example\/default\/https\/open\." \+ environment \+ "\.bbc\.co\.uk";/
    );
});

test("escaped JavaScript URL literals are rewritten", async () => {
    const upstream = new Response(
        '<html><head></head><body><script>init("[\\x22https://example.com:443\\x22,\\x22https://cdn.example/a?q=1\\x22]")</script></body></html>',
        {
            status: 200,
            headers: { "Content-Type": "text/html; charset=utf-8" }
        }
    );
    const response = await buildProxyResponse(
        {
            proxyResponse: upstream,
            newResHeaders: new Headers(upstream.headers),
            req: proxyRequest("https://example.com/"),
            oversizedHeaders: null
        },
        config
    );
    const body = await response.text();
    assert.match(body, /\\x22https:\/\/proxy\.example\\x22/);
    assert.match(
        body,
        /\\x22https:\/\/proxy\.example\/default\/https\/cdn\.example\/a\?q=1\\x22/
    );
});

test("absolute URL literals in executable inline scripts are proxied", async () => {
    const upstream = new Response(
        '<html><head><script>window.api = "https://example.com:443/recaptcha/api2/";</script></head><body></body></html>',
        {
            status: 200,
            headers: { "Content-Type": "text/html; charset=utf-8" }
        }
    );
    const response = await buildProxyResponse(
        {
            proxyResponse: upstream,
            newResHeaders: new Headers(upstream.headers),
            req: proxyRequest("https://example.com/recaptcha/api2/anchor"),
            oversizedHeaders: null
        },
        config
    );
    const body = await response.text();
    assert.match(
        body,
        /window\.api = "https:\/\/proxy\.example\/default\/https\/example\.com\/recaptcha\/api2\/";/
    );
});

test("Next.js flight data keeps XML namespace constants unchanged", async () => {
    const flightData =
        'self.__next_f.push([1,"{\\"url\\":\\"https://example.com/api\\",\\"namespace\\":\\"http://www.w3.org/2000/svg\\"}"])';
    const upstream = new Response(
        `<html><head><script>${flightData}</script></head><body></body></html>`,
        {
            status: 200,
            headers: { "Content-Type": "text/html; charset=utf-8" }
        }
    );
    const response = await buildProxyResponse(
        {
            proxyResponse: upstream,
            newResHeaders: new Headers(upstream.headers),
            req: proxyRequest("https://example.com/"),
            oversizedHeaders: null
        },
        config
    );
    const body = await response.text();
    assert.match(body, /self\.__next_f\.push\(/);
    assert.match(
        body,
        /https:\/\/proxy\.example\/default\/https\/example\.com\/api/
    );
    assert.match(body, /http:\/\/www\.w3\.org\/2000\/svg/);
    assert.doesNotMatch(body, /proxy\.example\/default\/http\/www\.w3\.org/);
});

test("other non-executable inline script types keep their contents unchanged", async () => {
    const upstream = new Response(
        [
            "<html><head>",
            '<script>const classic = "https://example.com/classic";</script>',
            '<script type="module">const moduleUrl = "https://example.com/module";</script>',
            '<script type="text/template"><a href="https://example.com/template"></a></script>',
            '<script type="importmap">{"imports":{"demo":"https://example.com/import"}}</script>',
            '<script type="application/json">{"url":"https://example.com/json"}</script>',
            "</head><body></body></html>"
        ].join(""),
        {
            status: 200,
            headers: { "Content-Type": "text/html; charset=utf-8" }
        }
    );
    const response = await buildProxyResponse(
        {
            proxyResponse: upstream,
            newResHeaders: new Headers(upstream.headers),
            req: proxyRequest("https://example.com/"),
            oversizedHeaders: null
        },
        config
    );
    const body = await response.text();
    assert.match(
        body,
        /const classic = "https:\/\/proxy\.example\/default\/https\/example\.com\/classic";/
    );
    assert.match(
        body,
        /const moduleUrl = "https:\/\/proxy\.example\/default\/https\/example\.com\/module";/
    );
    assert.match(body, /href="https:\/\/example\.com\/template"/);
    assert.match(
        body,
        /"demo":"https:\/\/proxy\.example\/default\/https\/example\.com\/import"/
    );
    assert.match(body, /"url":"https:\/\/example\.com\/json"/);
});

test("Refresh headers and meta refresh targets stay inside the proxy", async () => {
    const upstream = new Response(
        '<html><head><meta http-equiv="refresh" content="5; url=/next?x=1"></head><body></body></html>',
        {
            status: 200,
            headers: {
                "Content-Type": "text/html; charset=utf-8",
                Refresh: "0; url=https://example.org/other"
            }
        }
    );
    const response = await buildProxyResponse(
        {
            proxyResponse: upstream,
            newResHeaders: new Headers(upstream.headers),
            req: proxyRequest("https://example.com/page"),
            oversizedHeaders: null
        },
        config
    );
    assert.equal(
        response.headers.get("refresh"),
        "0; url=https://proxy.example/default/https/example.org/other"
    );
    const body = await response.text();
    assert.match(
        body,
        /<meta http-equiv="refresh" content="5; url=https:\/\/proxy\.example\/default\/https\/example\.com\/next\?x=1">/
    );
});

test("delay-only Refresh headers remain and non-http Refresh targets are removed", async () => {
    for (const [refresh, expected] of [
        ["5", "5"],
        ["0; url=javascript:alert(1)", null]
    ]) {
        const upstream = new Response("ok", {
            status: 200,
            headers: { Refresh: refresh }
        });
        const response = await buildProxyResponse(
            {
                proxyResponse: upstream,
                newResHeaders: new Headers(upstream.headers),
                req: proxyRequest("https://example.com/page"),
                oversizedHeaders: null
            },
            config
        );
        assert.equal(response.headers.get("refresh"), expected);
    }
});

test("speculation rules keep prefetch and prerender URLs inside the proxy", async () => {
    const rules = {
        prefetch: [
            {
                source: "list",
                urls: ["https://cdn.example/a.js", "/local"]
            }
        ],
        prerender: [
            {
                source: "list",
                urls: ["https://example.com/next"]
            }
        ]
    };
    const upstream = new Response(
        '<html><head><script type="speculationrules">' +
            JSON.stringify(rules) +
            "</script></head><body></body></html>",
        {
            status: 200,
            headers: { "Content-Type": "text/html; charset=utf-8" }
        }
    );
    const response = await buildProxyResponse(
        {
            proxyResponse: upstream,
            newResHeaders: new Headers(upstream.headers),
            req: proxyRequest("https://example.com/"),
            oversizedHeaders: null
        },
        config
    );
    const body = await response.text();
    assert.match(
        body,
        /"urls":\["https:\/\/proxy\.example\/default\/https\/cdn\.example\/a\.js","https:\/\/proxy\.example\/default\/https\/example\.com\/local"\]/
    );
    assert.match(
        body,
        /"urls":\["https:\/\/proxy\.example\/default\/https\/example\.com\/next"\]/
    );
});

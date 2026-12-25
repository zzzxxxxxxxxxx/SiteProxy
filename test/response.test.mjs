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

function concatBytes(...parts) {
    const total = parts.reduce((sum, part) => sum + part.byteLength, 0);
    const result = new Uint8Array(total);
    let offset = 0;
    for (const part of parts) {
        result.set(part, offset);
        offset += part.byteLength;
    }
    return result;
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

test("legacy Shift_JIS HTML bodies are decoded, rewritten, and labelled UTF-8", async () => {
    const encoder = new TextEncoder();
    const original = concatBytes(
        encoder.encode('<html><head><meta charset="shift_jis"></head><body>'),
        Uint8Array.from([0x82, 0xa0, 0x82, 0xa2]),
        encoder.encode("</body></html>")
    );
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
    const bodyBytes = new Uint8Array(await response.arrayBuffer());
    const body = new TextDecoder("utf-8").decode(bodyBytes);
    assert.match(body, /あい/);
    assert.doesNotMatch(body, /\uFFFD/);
    assert.match(body, /src="\/default\/siteproxy-response-injected\.js\?v=50"/);
    assert.match(body, /<meta charset="utf-8">/);
    assert.doesNotMatch(body, /shift_jis/i);
    assert.equal(response.headers.get("content-type"), "text/html; charset=utf-8");
    assert.equal(Number(response.headers.get("content-length")), bodyBytes.byteLength);
});

test("HTML charset metadata is honoured after the first 4 KiB", async () => {
    const encoder = new TextEncoder();
    const original = concatBytes(
        encoder.encode("<html><head>" + " ".repeat(5 * 1024) + '<meta charset="shift_jis"></head><body>'),
        Uint8Array.from([0x82, 0xa0]),
        encoder.encode("</body></html>")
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
    const body = await response.text();
    assert.match(body, /あ/);
    assert.match(body, /src="\/default\/siteproxy-response-injected\.js\?v=50"/);
    assert.match(body, /<meta charset="utf-8">/);
    assert.match(response.headers.get("content-type"), /charset=utf-8/i);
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

test("origin-pinning JavaScript keeps native URL literals", async () => {
    const upstream = new Response(
        'const check = /^https?:\\/\\/[a-z0-9_.-]+\\.google(rs)?\\.com(:\\d+)?\\//; const origin = "https://apis.google.com"; const loader = "https://apis.google.com/js/googleapis.proxy.js";',
        {
            status: 200,
            headers: { "Content-Type": "application/javascript" }
        }
    );
    const response = await buildProxyResponse(
        {
            proxyResponse: upstream,
            newResHeaders: new Headers(upstream.headers),
            req: proxyRequest("https://apis.google.com/js/client.js"),
            oversizedHeaders: null
        },
        config
    );
    const body = await response.text();
    assert.match(body, /"https:\/\/apis\.google\.com"/);
    assert.match(
        body,
        /"https:\/\/apis\.google\.com\/js\/googleapis\.proxy\.js"/
    );
    assert.equal(
        body.includes("proxy.example/default/https/apis.google.com"),
        false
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

test("GBK HTML is decoded from the HTTP charset and meta charset is normalized", async () => {
    const encoder = new TextEncoder();
    const original = concatBytes(
        encoder.encode(
            '<html><head><meta http-equiv="Content-Type" content="text/html; charset=gbk"></head><body><a href="https://example.com/next">'
        ),
        Uint8Array.from([0xd6, 0xd0, 0xce, 0xc4]),
        encoder.encode("</a></body></html>")
    );
    const upstream = new Response(original, {
        status: 200,
        headers: {
            "Content-Type": "text/html; charset=gbk",
            "Content-Length": String(original.byteLength)
        }
    });
    const response = await buildProxyResponse(
        {
            proxyResponse: upstream,
            newResHeaders: new Headers(upstream.headers),
            req: proxyRequest("https://example.com/gbk"),
            oversizedHeaders: null
        },
        config
    );
    const body = await response.text();
    assert.match(body, /中文/);
    assert.doesNotMatch(body, /\uFFFD/);
    assert.match(body, /content="text\/html; charset=utf-8"/);
    assert.doesNotMatch(body, /gbk/i);
    assert.match(body, /proxy\.example\/default\/https\/example\.com\/next/);
    assert.equal(response.headers.get("content-type"), "text/html; charset=utf-8");
});

test("HTTP charset takes precedence over a conflicting meta charset", async () => {
    const encoder = new TextEncoder();
    const original = concatBytes(
        encoder.encode('<html><head><meta charset="utf-8"></head><body>'),
        Uint8Array.from([0xd6, 0xd0, 0xce, 0xc4]),
        encoder.encode("</body></html>")
    );
    const upstream = new Response(original, {
        status: 200,
        headers: {
            "Content-Type": "text/html; charset=gbk",
            "Content-Length": String(original.byteLength)
        }
    });
    const response = await buildProxyResponse(
        {
            proxyResponse: upstream,
            newResHeaders: new Headers(upstream.headers),
            req: proxyRequest("https://example.com/gbk-header"),
            oversizedHeaders: null
        },
        config
    );
    const body = await response.text();
    assert.match(body, /中文/);
    assert.doesNotMatch(body, /\uFFFD/);
    assert.equal(response.headers.get("content-type"), "text/html; charset=utf-8");
});

test("legacy windows-1252 CSS is decoded from @charset and rewritten as UTF-8", async () => {
    const encoder = new TextEncoder();
    const original = concatBytes(
        encoder.encode('@charset "windows-1252";\nbody{font-family:"caf'),
        Uint8Array.from([0xe9]),
        encoder.encode('";background:url(https://example.com/a.png)}')
    );
    const upstream = new Response(original, {
        status: 200,
        headers: {
            "Content-Type": "text/css",
            "Content-Length": String(original.byteLength)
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
    assert.match(body, /^@charset "utf-8";/);
    assert.match(body, /café/);
    assert.doesNotMatch(body, /\uFFFD/);
    assert.match(body, /proxy\.example\/default\/https\/example\.com\/a\.png/);
    assert.equal(response.headers.get("content-type"), "text/css; charset=utf-8");
});

test("unsupported legacy charset responses pass through without relabelling", async () => {
    const original = Uint8Array.from([0x01, 0xfe, 0x02]);
    const upstream = new Response(original, {
        status: 200,
        headers: {
            "Content-Type": "text/html; charset=x-unsupported-charset",
            "Content-Length": String(original.byteLength)
        }
    });
    const response = await buildProxyResponse(
        {
            proxyResponse: upstream,
            newResHeaders: new Headers(upstream.headers),
            req: proxyRequest("https://example.com/unknown-charset"),
            oversizedHeaders: null
        },
        config
    );
    assert.deepEqual(new Uint8Array(await response.arrayBuffer()), original);
    assert.match(response.headers.get("content-type"), /x-unsupported-charset/);
});

test("UTF-16 BOM HTML is decoded and re-encoded as UTF-8", async () => {
    const html =
        '<html><head><meta charset="utf-16"></head><body><a href="https://example.com/next">hi</a></body></html>';
    const original = concatBytes(
        Uint8Array.from([0xff, 0xfe]),
        Uint8Array.from(Buffer.from(html, "utf16le"))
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
            req: proxyRequest("https://example.com/utf16"),
            oversizedHeaders: null
        },
        config
    );
    const body = await response.text();
    assert.match(body, /proxy\.example\/default\/https\/example\.com\/next/);
    assert.match(body, /src="\/default\/siteproxy-response-injected\.js\?v=50"/);
    assert.match(body, /<meta charset="utf-8">/);
    assert.equal(response.headers.get("content-type"), "text/html; charset=utf-8");
});

async function proxyHtmlResponseBody(html) {
    const upstream = new Response(html, {
        status: 200,
        headers: { "Content-Type": "text/html; charset=utf-8" }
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
    return response.text();
}

test("HTML injection ignores head tags in comments, raw text, and attributes", async () => {
    const html =
        '<!DOCTYPE html><html data-x="a>b"><!-- <head> -->' +
        '<script>const markup = "<head>";</script>' +
        '<style>.x::before{content:"<head>"}</style>' +
        "<textarea><head></textarea>" +
        '<head data-x="a>b"><title>t</title></head><body>ok</body></html>';
    const body = await proxyHtmlResponseBody(html);
    const headTag = '<head data-x="a>b">';
    const headEnd = body.indexOf(headTag) + headTag.length;
    const injection = body.indexOf("siteproxy-response-injected.js");
    assert.ok(headEnd > headTag.length);
    assert.ok(injection >= headEnd);
    assert.ok(injection < body.indexOf("</head>"));
    assert.equal(body.split("siteproxy-response-injected.js").length - 1, 1);
    assert.ok(body.includes('const markup = "<head>";'));
});

test("HTML injection falls back to the first closing tag and handles tagless fragments", async () => {
    const fragment = "<div>ok</div><p>next</p>";
    let body = await proxyHtmlResponseBody(fragment);
    const closingEnd = body.indexOf("</div>") + "</div>".length;
    assert.ok(body.indexOf("siteproxy-response-injected.js") >= closingEnd);
    assert.ok(body.indexOf("siteproxy-response-injected.js") < body.indexOf("<p>next</p>"));

    body = await proxyHtmlResponseBody("plain text");
    assert.ok(body.indexOf("siteproxy-response-injected.js") >= 0);
    assert.ok(body.endsWith("plain text"));

    body = await proxyHtmlResponseBody('<html lang="en"><body><p>ok</p></body></html>');
    assert.ok(body.indexOf("siteproxy-response-injected.js") > body.indexOf('<html lang="en">'));
    assert.ok(body.indexOf("siteproxy-response-injected.js") < body.indexOf("<body>"));
});

test("web manifest responses are rewritten through the proxy", async () => {
    const manifest = JSON.stringify({
        start_url: "/",
        icons: [{ src: "https://cdn.example/icon.png" }]
    });
    const upstream = new Response(manifest, {
        status: 200,
        headers: { "Content-Type": "application/manifest+json; charset=utf-8" }
    });
    const response = await buildProxyResponse(
        {
            proxyResponse: upstream,
            newResHeaders: new Headers(upstream.headers),
            req: proxyRequest("https://example.com/site.webmanifest"),
            oversizedHeaders: null
        },
        config
    );
    const parsed = JSON.parse(await response.text());
    assert.equal(parsed.start_url, "https://proxy.example/default/https/example.com/");
    assert.equal(
        parsed.icons[0].src,
        "https://proxy.example/default/https/cdn.example/icon.png"
    );
});

import assert from "node:assert/strict";
import test from "node:test";
import { rewriteInlineScript } from "../src/rewrite/index.mjs";

const rewriteOptions = {
    proxy_real_host: "github.com",
    proxy_real_protocol: "https",
    proxy_url_prefix: "https://proxy.example/default/",
    base_url: "https://github.com/",
    token_prefix: "/default/"
};

test("rewriteInlineScript proxies URL attributes", () => {
    const output = rewriteInlineScript({
        ...rewriteOptions,
        body: '<a href="https://example.com/path?q=1">link</a>'
    });
    assert.match(output, /href="https:\/\/proxy\.example\/default\/https\/example\.com\/path\?q=1"/);
});

test("rewriteInlineScript leaves Turbo action flags unchanged", () => {
    const output = rewriteInlineScript({
        ...rewriteOptions,
        body: '<div data-turbo-action="advance"></div>'
    });
    assert.match(output, /data-turbo-action="advance"/);
});

test("framework-bound URL attributes are not rewritten as static HTML attributes", () => {
    const output = rewriteInlineScript({
        ...rewriteOptions,
        body: [
            '<a x-bind:href="alpinePath">Alpine</a>',
            '<a v-bind:href="vuePath">Vue</a>',
            '<a :href="shorthandPath">Shorthand</a>',
            '<a [href]="angularPath">Angular</a>',
            '<svg><use xlink:href="/icons.svg#logo"></use></svg>',
            '<a href="/static-path">Static</a>'
        ].join("")
    });
    assert.match(output, /x-bind:href="alpinePath"/);
    assert.match(output, /v-bind:href="vuePath"/);
    assert.match(output, /:href="shorthandPath"/);
    assert.match(output, /\[href\]="angularPath"/);
    assert.match(output, /xlink:href="\/icons\.svg#logo"/);
    assert.match(
        output,
        /href="https:\/\/proxy\.example\/default\/https\/github\.com\/static-path"/
    );
});

test("custom data attributes and JSON scripts are not treated as navigable URLs", () => {
    const json = JSON.stringify({
        path: "/home",
        items: [{ href: "/features" }],
        location: "footer"
    });
    const output = rewriteInlineScript({
        ...rewriteOptions,
        body: [
            '<react-app initial-path="/home">',
            '<script type="application/json">' + json + "</script>",
            '<img src="/icon.png">',
            "</react-app>"
        ].join("")
    });
    assert.match(output, /initial-path="\/home"/);
    assert.match(output, /"path":"\/home"/);
    assert.match(output, /"href":"\/features"/);
    assert.match(output, /"location":"footer"/);
    assert.match(
        output,
        /src="https:\/\/proxy\.example\/default\/https\/github\.com\/icon\.png"/
    );
});

test("location rewriting leaves member names and object keys intact", () => {
    const output = rewriteInlineScript({
        ...rewriteOptions,
        body: [
            "const href = location.href;",
            "const winHref = window.location.href;",
            "const selfHref = self.location.href;",
            "const globalHref = globalThis.location.href;",
            "const docHref = document.location.href;",
            "const worker = navigator.serviceWorker;",
            "const other = analytics.location;",
            'const metadata = { location: "footer", nested: other.location };',
            "const { location: analyticsLocation } = metadata;",
            "const history = { get location() { return analytics.location; }, location() {} };"
        ].join("\n"),
        skipUrlRewrite: true
    });
    assert.match(output, /const href = ___location\.href;/);
    assert.match(output, /const winHref = window\.___location\.href;/);
    assert.match(output, /const selfHref = self\.___location\.href;/);
    assert.match(output, /const globalHref = globalThis\.___location\.href;/);
    assert.match(output, /const docHref = document\.___location\.href;/);
    assert.match(output, /const worker = navigator\.___serviceWorker;/);
    assert.match(output, /const other = analytics\.location;/);
    assert.match(output, /location: "footer"/);
    assert.match(output, /nested: other\.location/);
    assert.match(output, /\{ location: analyticsLocation \}/);
    assert.match(output, /get location\(\) \{ return analytics\.location; \}/);
    assert.match(output, /\}, location\(\) \{\}/);
});

test("router history window fallbacks retain the target location semantics", () => {
    const output = rewriteInlineScript({
        ...rewriteOptions,
        body: [
            "const browserWindow = supported ? window : fallback;",
            "const nativeWindow = window;"
        ].join("\n"),
        skipUrlRewrite: true
    });
    assert.match(output, /const browserWindow = supported \?___window : fallback;/);
    assert.match(output, /const nativeWindow = window;/);
});

test("search redirect links are proxied without site-specific decoding", () => {
    const output = rewriteInlineScript({
        ...rewriteOptions,
        body: '<a href="https://www.google.com/url?q=https%3A%2F%2Fexample.org%2Fresult">result</a>'
    });
    assert.match(
        output,
        /href="https:\/\/proxy\.example\/default\/https\/www\.google\.com\/url\?q=https%3A%2F%2Fexample\.org%2Fresult"/
    );
    assert.doesNotMatch(output, /default\/https\/example\.org/);
});

test("relative asset URLs resolve against the target document path", () => {
    const output = rewriteInlineScript({
        ...rewriteOptions,
        proxy_real_host: "hlsjs.video-dev.org",
        base_url: "https://hlsjs.video-dev.org/demo/?src=stream",
        body: '<script src="../dist/hls.js"></script><link href="style.css">'
    });
    assert.match(
        output,
        /src="https:\/\/proxy\.example\/default\/https\/hlsjs\.video-dev\.org\/dist\/hls\.js"/
    );
    assert.match(
        output,
        /href="https:\/\/proxy\.example\/default\/https\/hlsjs\.video-dev\.org\/demo\/style\.css"/
    );
});

test("srcset candidates are proxied independently", () => {
    const output = rewriteInlineScript({
        ...rewriteOptions,
        proxy_real_host: "www.reddit.com",
        body: '<img srcset="https://preview.redd.it/a.jpeg?width=320 320w, https://preview.redd.it/a.jpeg?width=640 640w">'
    });
    assert.match(
        output,
        /https:\/\/proxy\.example\/default\/https\/preview\.redd\.it\/a\.jpeg\?width=320 320w/
    );
    assert.match(
        output,
        /https:\/\/proxy\.example\/default\/https\/preview\.redd\.it\/a\.jpeg\?width=640 640w/
    );
    assert.equal(
        output.match(/https:\/\/proxy\.example\/default\//g)?.length,
        2
    );
});

test("inline SVG XML namespaces are not treated as navigable URLs", () => {
    const output = rewriteInlineScript({
        ...rewriteOptions,
        body: '<svg xmlns="http://www.w3.org/2000/svg"><use href="/icons.svg#logo"></use></svg>'
    });
    assert.match(output, /xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
    assert.match(
        output,
        /href="https:\/\/proxy\.example\/default\/https\/github\.com\/icons\.svg#logo"/
    );
});

test("CSS data SVG fragment references are not rewritten", () => {
    const css = `[data-icon]:before{content:"";--icon:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg'%3E%3Cpath fill='url(%23paint)'/%3E%3C/svg%3E")}`;
    const output = rewriteInlineScript({
        ...rewriteOptions,
        proxy_real_host: "vuejs.org",
        base_url: "https://vuejs.org/assets/style.css",
        body: css,
        skipIdentifierRewrite: true
    });
    assert.equal(output, css);
});

test("CSS content mode rewrites stylesheet URLs and preserves data URLs", () => {
    const output = rewriteInlineScript({
        ...rewriteOptions,
        content_kind: "css",
        skipIdentifierRewrite: true,
        body: [
            '@import "/theme/base.css";',
            '.plain{background:url(/image.png)}',
            '.quoted{background:url("https://cdn.example/image.png")}',
            '.icon{background:url("data:image/svg+xml,%3Csvg%3E%3C/svg%3E")}',
            `.already{background:url("${rewriteOptions.proxy_url_prefix}https/example.com/image.png")}`
        ].join("")
    });
    assert.match(
        output,
        /@import "https:\/\/proxy\.example\/default\/https\/github\.com\/theme\/base\.css";/
    );
    assert.match(
        output,
        /url\(https:\/\/proxy\.example\/default\/https\/github\.com\/image\.png\)/
    );
    assert.match(
        output,
        /url\("https:\/\/proxy\.example\/default\/https\/cdn\.example\/image\.png"\)/
    );
    assert.match(
        output,
        /url\("data:image\/svg\+xml,%3Csvg%3E%3C\/svg%3E"\)/
    );
    assert.equal(
        output.match(/https:\/\/proxy\.example\/default\/https\/example\.com\/image\.png/g)
            ?.length,
        1
    );
});

test("CSS URL fast paths preserve URL normalization fallbacks", () => {
    const output = rewriteInlineScript({
        ...rewriteOptions,
        content_kind: "css",
        skipIdentifierRewrite: true,
        body: [
            '.dot-segments{background:url("/a/../image.png")}',
            ".encoded{background:url(/image^name.png)}",
            ".default-port{background:url(https://EXAMPLE.com:443/image.png)}",
            ".custom-port{background:url(https://cdn.example.com:8443/image.png)}",
            '.quoted-relative{background:url("relative.png")}',
            ".invalid{background:url(https://999.999.999.999/image.png)}",
            ".invalid-numeric{background:url(https://foo.123/image.png)}",
            ".invalid-long-numeric{background:url(https://1.2.3.4.5/image.png)}"
        ].join("")
    });
    assert.match(
        output,
        /url\("https:\/\/proxy\.example\/default\/https\/github\.com\/image\.png"\)/
    );
    const normalizedEncodedPath = new URL(
        "/image^name.png",
        rewriteOptions.base_url
    ).pathname;
    assert.ok(
        output.includes(
            "url(https://proxy.example/default/https/github.com" +
                normalizedEncodedPath +
                ")"
        )
    );
    assert.match(
        output,
        /url\(https:\/\/proxy\.example\/default\/https\/example\.com\/image\.png\)/
    );
    assert.match(
        output,
        /url\(https:\/\/proxy\.example\/default\/https\/cdn\.example\.com:8443\/image\.png\)/
    );
    assert.match(output, /url\("relative\.png"\)/);
    assert.match(output, /url\(https:\/\/999\.999\.999\.999\/image\.png\)/);
    assert.match(output, /url\(https:\/\/foo\.123\/image\.png\)/);
    assert.match(output, /url\(https:\/\/1\.2\.3\.4\.5\/image\.png\)/);
});

test("HTML URL attributes rewrite once across quoted and unquoted forms", () => {
    const output = rewriteInlineScript({
        ...rewriteOptions,
        body: [
            '<a href="/one">one</a>',
            "<a href=/two>two</a>",
            '<img src="https://cdn.example/image.png">',
            "<img src=https://cdn.example/plain.png>",
            '<form action="/submit"></form>'
        ].join("")
    });
    assert.match(
        output,
        /href="https:\/\/proxy\.example\/default\/https\/github\.com\/one"/
    );
    assert.match(
        output,
        /href=https:\/\/proxy\.example\/default\/https\/github\.com\/two/
    );
    assert.match(
        output,
        /src="https:\/\/proxy\.example\/default\/https\/cdn\.example\/image\.png"/
    );
    assert.match(
        output,
        /src=https:\/\/proxy\.example\/default\/https\/cdn\.example\/plain\.png/
    );
    assert.match(
        output,
        /action="https:\/\/proxy\.example\/default\/https\/github\.com\/submit"/
    );
});

test("uppercase JSON scripts and data URL schemes keep protected content unchanged", () => {
    const output = rewriteInlineScript({
        ...rewriteOptions,
        body: [
            '<SCRIPT TYPE="APPLICATION/JSON">{"path":"/home"}</SCRIPT>',
            '<style>.icon{background:url("DATA:image/svg+xml,<svg xmlns=\'http://www.w3.org/2000/svg\'>")}</style>'
        ].join("")
    });
    assert.match(output, /"path":"\/home"/);
    assert.match(output, /http:\/\/www\.w3\.org\/2000\/svg/);
    assert.doesNotMatch(
        output,
        /https:\/\/proxy\.example\/default\/http\/www\.w3\.org/
    );
});

test("import maps rewrite URL values, URL-like keys and scopes, and drop integrity", () => {
    const importMap = {
        imports: {
            demo: "https://cdn.example/demo.js",
            "./local": "/lib.js",
            bare: "https://cdn.example/bare.js"
        },
        scopes: {
            "https://app.example/": {
                "scope-pkg": "https://cdn.example/scope.js"
            }
        },
        integrity: {
            "https://cdn.example/demo.js": "sha384-example"
        }
    };
    const output = rewriteInlineScript({
        ...rewriteOptions,
        body: '<script type="importmap">' + JSON.stringify(importMap) + "</script>"
    });
    assert.match(
        output,
        /"demo":"https:\/\/proxy\.example\/default\/https\/cdn\.example\/demo\.js"/
    );
    assert.match(
        output,
        /"https:\/\/proxy\.example\/default\/https\/github\.com\/local":"https:\/\/proxy\.example\/default\/https\/github\.com\/lib\.js"/
    );
    assert.match(
        output,
        /"bare":"https:\/\/proxy\.example\/default\/https\/cdn\.example\/bare\.js"/
    );
    assert.match(
        output,
        /"https:\/\/proxy\.example\/default\/https\/app\.example\/":\{"scope-pkg":"https:\/\/proxy\.example\/default\/https\/cdn\.example\/scope\.js"\}/
    );
    assert.doesNotMatch(output, /integrity/);
});

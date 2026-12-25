import assert from "node:assert/strict";
import test from "node:test";
import {
    isDashManifest,
    isHlsManifest,
    isWebManifest,
    rewriteDashManifest,
    rewriteHlsManifest,
    rewriteWebManifest
} from "../src/rewrite/manifest.mjs";

const proxyPrefix = "https://proxy.example/default/";

test("manifest types are detected by MIME and extension", () => {
    assert.equal(isHlsManifest("application/vnd.apple.mpegurl", "/play"), true);
    assert.equal(isHlsManifest("", "/play/segment.m3u8"), true);
    assert.equal(isDashManifest("application/dash+xml", "/play"), true);
    assert.equal(isDashManifest("", "/play/manifest.mpd"), true);
    assert.equal(isHlsManifest("text/plain", "/readme"), false);
});

test("absolute HLS entries are routed through the proxy and relative entries are preserved", () => {
    const playlist = [
        "#EXTM3U",
        "#EXT-X-KEY:METHOD=AES-128,URI=\"https://keys.example/key\"",
        "https://cdn.example/segment0.ts",
        "segment1.ts",
        "/segment2.ts"
    ].join("\n");
    const output = rewriteHlsManifest(playlist, "https://media.example/path/live.m3u8", proxyPrefix);
    assert.match(
        output,
        /URI="https:\/\/proxy\.example\/default\/https\/keys\.example\/key"/
    );
    assert.match(
        output,
        /https:\/\/proxy\.example\/default\/https\/cdn\.example\/segment0\.ts/
    );
    assert.match(output, /\nsegment1\.ts/);
    assert.match(output, /https:\/\/proxy\.example\/default\/https\/media\.example\/segment2\.ts/);
});

test("DASH BaseURL and media attributes are routed through the proxy", () => {
    const manifest =
        '<MPD><BaseURL>https://cdn.example/root/</BaseURL><Representation media="video.mp4" initialization="init.mp4"/></MPD>';
    const output = rewriteDashManifest(
        manifest,
        "https://media.example/manifest.mpd",
        proxyPrefix
    );
    assert.match(output, /proxy\.example\/default\/https\/cdn\.example\/root\//);
    assert.match(output, /media="video\.mp4"/);
    assert.match(output, /initialization="init\.mp4"/);
});

test("web manifest types are detected by MIME and extension", () => {
    assert.equal(isWebManifest("application/manifest+json; charset=utf-8", "/manifest.json"), true);
    assert.equal(isWebManifest("", "/site.webmanifest"), true);
    assert.equal(isWebManifest("application/json", "/manifest.json"), false);
});

test("web manifest URLs are routed through the proxy without touching relative or data URLs", () => {
    const manifest = {
        start_url: "/",
        scope: ".",
        icons: [
            { src: "/icon.png" },
            { src: "https://cdn.example/icon2.png" },
            { src: "images/relative.png" },
            { src: "data:image/png;base64,AAA" }
        ],
        screenshots: [{ src: "https://cdn.example/shot.png" }],
        shortcuts: [
            {
                url: "/shortcut",
                icons: [{ src: "/shortcut.png" }]
            }
        ],
        file_handlers: [
            {
                action: "/open",
                icons: [{ src: "/file.png" }]
            }
        ],
        protocol_handlers: [{ url: "https://app.example/search?q=%s" }],
        related_applications: [{ url: "https://app.example/store" }],
        scope_extensions: [{ origin: "https://app.example" }],
        note_taking: { new_note_url: "/new" },
        share_target: { action: "/share" }
    };
    const output = rewriteWebManifest(
        JSON.stringify(manifest),
        "https://app.example/assets/manifest.webmanifest",
        proxyPrefix
    );
    const parsed = JSON.parse(output);
    assert.equal(parsed.start_url, "https://proxy.example/default/https/app.example/");
    assert.equal(parsed.scope, ".");
    assert.equal(parsed.icons[0].src, "https://proxy.example/default/https/app.example/icon.png");
    assert.equal(parsed.icons[1].src, "https://proxy.example/default/https/cdn.example/icon2.png");
    assert.equal(parsed.icons[2].src, "images/relative.png");
    assert.equal(parsed.icons[3].src, "data:image/png;base64,AAA");
    assert.equal(parsed.screenshots[0].src, "https://proxy.example/default/https/cdn.example/shot.png");
    assert.equal(parsed.shortcuts[0].url, "https://proxy.example/default/https/app.example/shortcut");
    assert.equal(parsed.shortcuts[0].icons[0].src, "https://proxy.example/default/https/app.example/shortcut.png");
    assert.equal(parsed.file_handlers[0].action, "https://proxy.example/default/https/app.example/open");
    assert.equal(parsed.file_handlers[0].icons[0].src, "https://proxy.example/default/https/app.example/file.png");
    assert.equal(
        parsed.protocol_handlers[0].url,
        "https://proxy.example/default/https/app.example/search?q=%s"
    );
    assert.equal(
        parsed.related_applications[0].url,
        "https://proxy.example/default/https/app.example/store"
    );
    assert.equal(
        parsed.scope_extensions[0].origin,
        "https://proxy.example/default/https/app.example/"
    );
    assert.equal(parsed.note_taking.new_note_url, "https://proxy.example/default/https/app.example/new");
    assert.equal(parsed.share_target.action, "https://proxy.example/default/https/app.example/share");
});

test("unchanged or malformed web manifests pass through verbatim", () => {
    const original = '{"start_url":".","icons":[{"src":"relative.png"}]}';
    assert.equal(
        rewriteWebManifest(original, "https://app.example/manifest.json", proxyPrefix),
        original
    );
    const malformed = '{"start_url":';
    assert.equal(rewriteWebManifest(malformed, "https://app.example/manifest.json", proxyPrefix), malformed);
    const array = "[1,2,3]";
    assert.equal(rewriteWebManifest(array, "https://app.example/manifest.json", proxyPrefix), array);
});

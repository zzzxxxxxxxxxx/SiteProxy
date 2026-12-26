import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { createRequire } from "node:module";
import { patchScramjetController, patchScramjetRuntime } from "../scripts/scramjet-patch.mjs";

const require = createRequire(import.meta.url);
const scramjetBundle = path.join(path.dirname(require.resolve("@mercuryworkshop/scramjet")), "scramjet.js");
const controllerBundle = path.join(path.dirname(require.resolve("@mercuryworkshop/scramjet-controller")), "controller.api.js");

test("Scramjet dynamic import helper coerces TrustedScriptURL specifiers", () => {
    const source = fs.readFileSync(scramjetBundle, "utf8");
    const patched = patchScramjetRuntime(source);
    assert.match(patched, /value:function\(t,a\)\{a=\(0,i\.Qf\)\(a\);let l=/);
    assert.equal(patched, patchScramjetRuntime(patched));
});

test("Scramjet import.meta.resolve helper consults the document import map", () => {
    const source = fs.readFileSync(scramjetBundle, "utf8");
    const patched = patchScramjetRuntime(source);
    assert.match(patched, /e\.config\.globals\.metafn,\{value:function\(meta,base\)\{meta\.url=base;meta\.resolve=function\(spec\)\{spec=String\(spec\);/);
    assert.match(patched, /let sources=e\.text\.registeredImportMaps\(doc\);/);
    assert.match(patched, /\(0,n\.bb\)\(state,spec,base\)/);
    assert.equal(patched, patchScramjetRuntime(patched));
});

test("Scramjet srcdoc rewrite falls back to the document base for an opaque origin", () => {
    const source = fs.readFileSync(scramjetBundle, "utf8");
    const patched = patchScramjetRuntime(source);
    assert.match(
        patched,
        /origin:new a\.xP\("null"===r\.origin\.origin\?r\.base\.origin:r\.origin\.origin\),base:new a\.xP\("null"===r\.origin\.origin\?r\.base:r\.origin\.origin\)/
    );
    assert.equal(patched, patchScramjetRuntime(patched));
});

test("Scramjet only follows redirect statuses that carry a Location header", () => {
    const source = fs.readFileSync(scramjetBundle, "utf8");
    const patched = patchScramjetRuntime(source);
    assert.match(
        patched,
        /function a\(e\)\{return 301===e\.status\|\|302===e\.status\|\|303===e\.status\|\|307===e\.status\|\|308===e\.status\}/
    );
    assert.equal(patched, patchScramjetRuntime(patched));
});

test("Scramjet adds isolation headers to legacy frame destinations", () => {
    const source = fs.readFileSync(scramjetBundle, "utf8");
    const patched = patchScramjetRuntime(source);
    assert.match(
        patched,
        /\["document","iframe","frame","worker","sharedworker","style","script"\]\.includes\(r\.destination\)/
    );
    assert.equal(patched, patchScramjetRuntime(patched));
});

test("Scramjet treats legacy frame destinations as documents", () => {
    const source = fs.readFileSync(scramjetBundle, "utf8");
    const patched = patchScramjetRuntime(source);
    assert.ok(patched.includes('function l(e){return"document"===e.destination||"iframe"===e.destination||"frame"===e.destination}'));
    assert.equal(patched, patchScramjetRuntime(patched));
});

test("Scramjet rewrites HTML bodies of legacy frame destinations", () => {
    const source = fs.readFileSync(scramjetBundle, "utf8");
    const patched = patchScramjetRuntime(source);
    assert.match(patched, /switch\(r\.destination\)\{case"iframe":case"document":case"frame":/);
    assert.equal(patched, patchScramjetRuntime(patched));
});

test("Scramjet keeps module workers created from Blob URLs as modules", () => {
    const source = fs.readFileSync(scramjetBundle, "utf8");
    const patched = patchScramjetRuntime(source);
    assert.match(
        patched,
        /if\(\(0,s\.Yl\)\(e,"blob:"\)\)return t\.prefix\.href\+e\+\(o\?\.isModule\?"\?\$module=module":""\);/
    );
    assert.equal(patched, patchScramjetRuntime(patched));
});

test("Scramjet rewrites legacy background attributes", () => {
    const source = fs.readFileSync(scramjetBundle, "utf8");
    const patched = patchScramjetRuntime(source);
    assert.ok(patched.includes('poster:["video"],background:["body","table","td","th"],"xlink:href":["image"]}'));
    assert.equal(patched, patchScramjetRuntime(patched));
});

test("Scramjet leaves empty script src attributes unrewritten", () => {
    const source = fs.readFileSync(scramjetBundle, "utf8");
    const patched = patchScramjetRuntime(source);
    assert.ok(patched.includes('return e?(0,s.Oy)(e,t,r,{isModule:i}):e},src:["script"]'));
    assert.equal(patched, patchScramjetRuntime(patched));
});

test("Scramjet workers receive the SiteProxy transport and a cookie jar", () => {
    const source = fs.readFileSync(controllerBundle, "utf8");
    const patched = patchScramjetController(source);
    assert.ok(patched.includes('new URL("transport.js",new URL(this.controller.config.scramjetPath,location.href)).href'));
    assert.ok(patched.includes("cookieJar: new CookieJar(),"));
    assert.ok(patched.includes("context.cookieJar.load(${JSON.stringify(this.controller.cookieJar.dump())});"));
    assert.ok(patched.includes("new SiteproxyTransport({"));
    assert.ok(patched.includes("transport: workerTransport,"));
    assert.ok(patched.includes("sendSetCookie: async () => {},"));
    assert.equal(patched, patchScramjetController(patched));
});

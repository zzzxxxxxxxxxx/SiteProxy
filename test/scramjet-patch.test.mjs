import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { createRequire } from "node:module";
import { patchScramjetRuntime } from "../scripts/scramjet-patch.mjs";

const require = createRequire(import.meta.url);
const scramjetBundle = path.join(path.dirname(require.resolve("@mercuryworkshop/scramjet")), "scramjet.js");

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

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

/**
 * Build-time patches for the embedded Scramjet runtime.
 *
 * Scramjet's rewritten dynamic import helper expects a string specifier. A
 * page that routes the specifier through Trusted Types passes a
 * TrustedScriptURL object instead, and the helper's string operations throw
 * "a.includes is not a function". Coerce the specifier before resolving it so
 * TrustedScriptURL-based dynamic imports work (Google Earth loads CanvasKit
 * this way).
 */
const IMPORT_HELPER_ANCHOR = "{value:function(t,a){let l=(()=>{let t=e.global.document;";
const IMPORT_HELPER_PATCHED = "{value:function(t,a){a=(0,i.Qf)(a);let l=(()=>{let t=e.global.document;";

export function patchScramjetRuntime(source) {
    if (source.includes(IMPORT_HELPER_PATCHED)) {
        return source;
    }
    if (source.split(IMPORT_HELPER_ANCHOR).length !== 2) {
        throw new Error("Unsupported @mercuryworkshop/scramjet build: dynamic import helper anchor not found exactly once");
    }
    return source.replace(IMPORT_HELPER_ANCHOR, IMPORT_HELPER_PATCHED);
}

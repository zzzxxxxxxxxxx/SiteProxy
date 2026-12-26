/**
 * Build-time patches for the embedded Scramjet runtime.
 *
 * Scramjet's rewritten dynamic import helper expects a string specifier. A
 * page that routes the specifier through Trusted Types passes a
 * TrustedScriptURL object instead, and the helper's string operations throw
 * "a.includes is not a function". Coerce the specifier before resolving it so
 * TrustedScriptURL-based dynamic imports work (Google Earth loads CanvasKit
 * this way).
 *
 * The import.meta.resolve shim ignores the document's import maps. GitHub's
 * module preload helper calls import.meta.resolve for old hashed asset URLs
 * and relies on the import map to remap them to current files; without that
 * lookup the page requests dead URLs and its React error boundary takes over.
 * Resolve specifiers through the same import map state the dynamic import
 * helper uses, falling back to URL resolution exactly as before.
 *
 * Rewriting a nested about:srcdoc iframe builds its base from the document
 * origin, but an about:srcdoc document reports an opaque origin whose string
 * is "null"; constructing a URL from that string throws "Invalid URL".
 * Duck.ai runs its bot challenge in such an iframe and never gets a usable
 * challenge response. Use the document base URL, which already reflects the
 * creator document, when the origin is opaque.
 */
const IMPORT_HELPER_ANCHOR = "{value:function(t,a){let l=(()=>{let t=e.global.document;";
const IMPORT_HELPER_PATCHED = "{value:function(t,a){a=(0,i.Qf)(a);let l=(()=>{let t=e.global.document;";

const META_RESOLVE_ANCHOR = "(0,i.pS)(t,e.config.globals.metafn,{value:function(e,t){return e.url=t,e.resolve=function(e){return new i.xP(e,t).href},e},writable:!1,configurable:!1,enumerable:!1})";
const META_RESOLVE_PATCHED = "(0,i.pS)(t,e.config.globals.metafn,{value:function(meta,base){meta.url=base;meta.resolve=function(spec){spec=String(spec);let state=(()=>{let doc=e.global.document;if(!doc)return null;let sources=e.text.registeredImportMaps(doc);if(0===sources.length)return null;let b=e.meta.base,key=b.href+\"\\0\"+sources.join(\"\\0\");return key!==s&&(o=(0,n.Ic)(sources,b),s=key),o})(),match=null;if(state){let resolved=(0,n.bb)(state,spec,base);if(\"blocked\"===resolved)throw e.errors.typeError({detail:`Failed to resolve module specifier '${spec}'`});match=resolved?.url??null}return match||(match=new i.xP(spec,base)),match.href};return meta},writable:!1,configurable:!1,enumerable:!1})";

const SRCDOC_META_ANCHOR = "{origin:new a.xP(r.origin.origin),base:new a.xP(r.origin.origin)";
const SRCDOC_META_PATCHED = "{origin:new a.xP(\"null\"===r.origin.origin?r.base.origin:r.origin.origin),base:new a.xP(\"null\"===r.origin.origin?r.base:r.origin.origin)";

export function patchScramjetRuntime(source) {
    let patched = source;
    if (!patched.includes(IMPORT_HELPER_PATCHED)) {
        if (patched.split(IMPORT_HELPER_ANCHOR).length !== 2) {
            throw new Error("Unsupported @mercuryworkshop/scramjet build: dynamic import helper anchor not found exactly once");
        }
        patched = patched.replace(IMPORT_HELPER_ANCHOR, IMPORT_HELPER_PATCHED);
    }
    if (!patched.includes(META_RESOLVE_PATCHED)) {
        if (patched.split(META_RESOLVE_ANCHOR).length !== 2) {
            throw new Error("Unsupported @mercuryworkshop/scramjet build: import.meta.resolve helper anchor not found exactly once");
        }
        patched = patched.replace(META_RESOLVE_ANCHOR, META_RESOLVE_PATCHED);
    }
    if (!patched.includes(SRCDOC_META_PATCHED)) {
        if (patched.split(SRCDOC_META_ANCHOR).length !== 2) {
            throw new Error("Unsupported @mercuryworkshop/scramjet build: srcdoc metadata anchor not found exactly once");
        }
        patched = patched.replace(SRCDOC_META_ANCHOR, SRCDOC_META_PATCHED);
    }
    return patched;
}

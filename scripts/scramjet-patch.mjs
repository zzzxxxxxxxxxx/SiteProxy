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
 *
 * Scramjet treats every 3xx response as a redirect and parses its Location
 * header as a URL. A 304 Not Modified has no Location, so the parse throws
 * "Invalid URL" and the response fails. Only the actual redirect statuses
 * are followed.
 *
 * When the shell is cross-origin isolated, Scramjet adds COOP/COEP to
 * documents, iframes, workers, styles and scripts. Legacy <frame> elements
 * use the "frame" destination, which the list omits, so their responses miss
 * COEP and Chrome blocks them inside the isolated document. Its HTML body
 * rewriter likewise handles only "iframe" and "document" destinations, so
 * frame documents keep relative URLs that then fail to parse in the proxy
 * namespace. Treat "frame" like the other document destinations in both
 * places, including the document check used to normalize the rewritten
 * HTML's Content-Type charset to UTF-8.
 *
 * Rewriting a blob URL drops the caller's isModule option. A module worker
 * created from a Blob URL is then requested as a classic worker and fails
 * with "Module scripts don't support importScripts()". Keep the $module
 * marker for blob URLs too.
 *
 * Scramjet's HTML URL attribute rules omit the legacy `background` attribute.
 * Pages that still use `<body background="...">` or a table cell background
 * leave that relative URL unrewritten, and the browser requests it under the
 * proxy tab path instead of the target path. Rewrite the same URL-bearing
 * elements browsers honour for background.
 *
 * An empty script `src` is left untouched. Rewriting it resolves the empty
 * value to the document URL, so the browser requests the page itself as a
 * script and fails to parse HTML as JavaScript; native browsers do not fetch
 * an empty script source.
 *
 * Workers injected by Scramjet get a client with no cookie jar and no
 * transport, so any Worker that opens a WebSocket throws while reading
 * `cookieJar` and cannot connect. Load the SiteProxy transport before the
 * Scramjet worker client hooks the worker globals, pass it into the worker
 * client, and restore a cookie jar snapshot from the page controller. Worker
 * fetches are sent through the same Worker transport endpoint as page
 * fetches; worker Set-Cookie responses are not persisted back to the page.
 */
const IMPORT_HELPER_ANCHOR = "{value:function(t,a){let l=(()=>{let t=e.global.document;";
const IMPORT_HELPER_PATCHED = "{value:function(t,a){a=(0,i.Qf)(a);let l=(()=>{let t=e.global.document;";

const META_RESOLVE_ANCHOR = "(0,i.pS)(t,e.config.globals.metafn,{value:function(e,t){return e.url=t,e.resolve=function(e){return new i.xP(e,t).href},e},writable:!1,configurable:!1,enumerable:!1})";
const META_RESOLVE_PATCHED = "(0,i.pS)(t,e.config.globals.metafn,{value:function(meta,base){meta.url=base;meta.resolve=function(spec){spec=String(spec);let state=(()=>{let doc=e.global.document;if(!doc)return null;let sources=e.text.registeredImportMaps(doc);if(0===sources.length)return null;let b=e.meta.base,key=b.href+\"\\0\"+sources.join(\"\\0\");return key!==s&&(o=(0,n.Ic)(sources,b),s=key),o})(),match=null;if(state){let resolved=(0,n.bb)(state,spec,base);if(\"blocked\"===resolved)throw e.errors.typeError({detail:`Failed to resolve module specifier '${spec}'`});match=resolved?.url??null}return match||(match=new i.xP(spec,base)),match.href};return meta},writable:!1,configurable:!1,enumerable:!1})";

const SRCDOC_META_ANCHOR = "{origin:new a.xP(r.origin.origin),base:new a.xP(r.origin.origin)";
const SRCDOC_META_PATCHED = "{origin:new a.xP(\"null\"===r.origin.origin?r.base.origin:r.origin.origin),base:new a.xP(\"null\"===r.origin.origin?r.base:r.origin.origin)";

const REDIRECT_STATUS_ANCHOR = "function a(e){return e.status>=300&&e.status<400}";
const REDIRECT_STATUS_PATCHED = "function a(e){return 301===e.status||302===e.status||303===e.status||307===e.status||308===e.status}";

const FRAME_COEP_ANCHOR = '["document","iframe","worker","sharedworker","style","script"].includes(r.destination)';
const FRAME_COEP_PATCHED = '["document","iframe","frame","worker","sharedworker","style","script"].includes(r.destination)';

const DOCUMENT_DESTINATION_ANCHOR = 'function l(e){return"document"===e.destination||"iframe"===e.destination}';
const DOCUMENT_DESTINATION_PATCHED = 'function l(e){return"document"===e.destination||"iframe"===e.destination||"frame"===e.destination}';

const BLOB_MODULE_ANCHOR = 'if((0,s.Yl)(e,"blob:"))return t.prefix.href+e;';
const BLOB_MODULE_PATCHED = 'if((0,s.Yl)(e,"blob:"))return t.prefix.href+e+(o?.isModule?"?$module=module":"");';

const FRAME_BODY_ANCHOR = 'switch(r.destination){case"iframe":case"document":';
const FRAME_BODY_PATCHED = 'switch(r.destination){case"iframe":case"document":case"frame":';

const BACKGROUND_ATTRIBUTE_ANCHOR = 'poster:["video"],"xlink:href":["image"]}';
const BACKGROUND_ATTRIBUTE_PATCHED = 'poster:["video"],background:["body","table","td","th"],"xlink:href":["image"]}';

const EMPTY_SCRIPT_SRC_ANCHOR = '{fn:(e,t,r,n)=>{let i=n("type")?.toLowerCase()==="module"||n("rel")?.toLowerCase()==="modulepreload";return(0,s.Oy)(e,t,r,{isModule:i})},src:["script"],href:["link","script"],"xlink:href":["script"]}';
const EMPTY_SCRIPT_SRC_PATCHED = '{fn:(e,t,r,n)=>{let i=n("type")?.toLowerCase()==="module"||n("rel")?.toLowerCase()==="modulepreload";return e?(0,s.Oy)(e,t,r,{isModule:i}):e},src:["script"],href:["link","script"],"xlink:href":["script"]}';

const WORKER_TRANSPORT_SCRIPT_ANCHOR = 'getWorkerInjectScripts:(e,t,r)=>{var o;let s="";return s+=r(this.controller.config.scramjetPath),';
const WORKER_TRANSPORT_SCRIPT_PATCHED = 'getWorkerInjectScripts:(e,t,r)=>{var o;let s="";return s+=r(new URL("transport.js",new URL(this.controller.config.scramjetPath,location.href)).href),s+=r(this.controller.config.scramjetPath),';

const WORKER_CONTEXT_ANCHOR = '\t\t\t\t\t\t\tconfig: sjconfig,\n\t\t\t\t\t\t\tprefix,\n\t\t\t\t\t\t\tinterface: {';
const WORKER_CONTEXT_PATCHED = '\t\t\t\t\t\t\tconfig: sjconfig,\n\t\t\t\t\t\t\tprefix,\n\t\t\t\t\t\t\tcookieJar: new CookieJar(),\n\t\t\t\t\t\t\tinterface: {';

const WORKER_CLIENT_ANCHOR = '\t\t\t\t\t\t};\n\n\t\t\t\t\t\tconst client = new ScramjetClient(globalThis, {\n\t\t\t\t\t\t\tcontext,\n\t\t\t\t\t\t\ttransport: null,\n\t\t\t\t\t\t});';
const WORKER_CLIENT_PATCHED = '\t\t\t\t\t\t};\n\t\t\t\t\t\tcontext.cookieJar.load(${JSON.stringify(this.controller.cookieJar.dump())});\n\t\t\t\t\t\tconst workerTransport = new SiteproxyTransport({\n\t\t\t\t\t\t\ttransportUrl: ${JSON.stringify(this.controller.transport.transportUrl)},\n\t\t\t\t\t\t\twsUrl: ${JSON.stringify(this.controller.transport.wsUrl)},\n\t\t\t\t\t\t});\n\n\t\t\t\t\t\tconst client = new ScramjetClient(globalThis, {\n\t\t\t\t\t\t\tcontext,\n\t\t\t\t\t\t\ttransport: workerTransport,\n\t\t\t\t\t\t\tsendSetCookie: async () => {},\n\t\t\t\t\t\t});';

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
    if (!patched.includes(REDIRECT_STATUS_PATCHED)) {
        if (patched.split(REDIRECT_STATUS_ANCHOR).length !== 2) {
            throw new Error("Unsupported @mercuryworkshop/scramjet build: redirect status anchor not found exactly once");
        }
        patched = patched.replace(REDIRECT_STATUS_ANCHOR, REDIRECT_STATUS_PATCHED);
    }
    if (!patched.includes(FRAME_COEP_PATCHED)) {
        if (patched.split(FRAME_COEP_ANCHOR).length !== 2) {
            throw new Error("Unsupported @mercuryworkshop/scramjet build: frame destination anchor not found exactly once");
        }
        patched = patched.replace(FRAME_COEP_ANCHOR, FRAME_COEP_PATCHED);
    }
    if (!patched.includes(DOCUMENT_DESTINATION_PATCHED)) {
        if (patched.split(DOCUMENT_DESTINATION_ANCHOR).length !== 2) {
            throw new Error("Unsupported @mercuryworkshop/scramjet build: document destination anchor not found exactly once");
        }
        patched = patched.replace(DOCUMENT_DESTINATION_ANCHOR, DOCUMENT_DESTINATION_PATCHED);
    }
    if (!patched.includes(BLOB_MODULE_PATCHED)) {
        if (patched.split(BLOB_MODULE_ANCHOR).length !== 2) {
            throw new Error("Unsupported @mercuryworkshop/scramjet build: blob module anchor not found exactly once");
        }
        patched = patched.replace(BLOB_MODULE_ANCHOR, BLOB_MODULE_PATCHED);
    }
    if (!patched.includes(FRAME_BODY_PATCHED)) {
        if (patched.split(FRAME_BODY_ANCHOR).length !== 2) {
            throw new Error("Unsupported @mercuryworkshop/scramjet build: frame body anchor not found exactly once");
        }
        patched = patched.replace(FRAME_BODY_ANCHOR, FRAME_BODY_PATCHED);
    }
    if (!patched.includes(BACKGROUND_ATTRIBUTE_PATCHED)) {
        if (patched.split(BACKGROUND_ATTRIBUTE_ANCHOR).length !== 2) {
            throw new Error("Unsupported @mercuryworkshop/scramjet build: background attribute anchor not found exactly once");
        }
        patched = patched.replace(BACKGROUND_ATTRIBUTE_ANCHOR, BACKGROUND_ATTRIBUTE_PATCHED);
    }
    if (!patched.includes(EMPTY_SCRIPT_SRC_PATCHED)) {
        if (patched.split(EMPTY_SCRIPT_SRC_ANCHOR).length !== 2) {
            throw new Error("Unsupported @mercuryworkshop/scramjet build: empty script src anchor not found exactly once");
        }
        patched = patched.replace(EMPTY_SCRIPT_SRC_ANCHOR, EMPTY_SCRIPT_SRC_PATCHED);
    }
    return patched;
}

export function patchScramjetController(source) {
    let patched = source;
    if (!patched.includes(WORKER_TRANSPORT_SCRIPT_PATCHED)) {
        if (patched.split(WORKER_TRANSPORT_SCRIPT_ANCHOR).length !== 2) {
            throw new Error("Unsupported @mercuryworkshop/scramjet-controller build: worker transport script anchor not found exactly once");
        }
        patched = patched.replace(WORKER_TRANSPORT_SCRIPT_ANCHOR, WORKER_TRANSPORT_SCRIPT_PATCHED);
    }
    if (!patched.includes(WORKER_CONTEXT_PATCHED)) {
        if (patched.split(WORKER_CONTEXT_ANCHOR).length !== 2) {
            throw new Error("Unsupported @mercuryworkshop/scramjet-controller build: worker context anchor not found exactly once");
        }
        patched = patched.replace(WORKER_CONTEXT_ANCHOR, WORKER_CONTEXT_PATCHED);
    }
    if (!patched.includes(WORKER_CLIENT_PATCHED)) {
        if (patched.split(WORKER_CLIENT_ANCHOR).length !== 2) {
            throw new Error("Unsupported @mercuryworkshop/scramjet-controller build: worker client anchor not found exactly once");
        }
        patched = patched.replace(WORKER_CLIENT_ANCHOR, WORKER_CLIENT_PATCHED);
    }
    return patched;
}

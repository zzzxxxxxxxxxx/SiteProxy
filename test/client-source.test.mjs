import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const clientSource = fs.readFileSync(new URL("../src/assets/client.js", import.meta.url), "utf8");

test("history URLs are always converted through the proxy", () => {
    assert.match(
        clientSource,
        /function historyUrl\(url\) \{\s*if \(url === undefined \|\| url === null\) \{\s*return url;\s*\}\s*return window\.urlMeta\.rewrite\(url\);/
    );
    assert.doesNotMatch(clientSource, /__siteproxyRealPath/);
});

test("fetch preserves a Request body when init overrides headers", () => {
    assert.match(
        clientSource,
        /const combinedInit = init\s*\?\s*\{ \.\.\.init, headers: headers \}\s*:\s*\{ headers: headers \};/
    );
    assert.match(
        clientSource,
        /const combinedRequest = new Request\(input, combinedInit\);\s*const rewrittenUrl = window\.urlMeta\.rewrite\(combinedRequest\.url\);/
    );
    assert.match(
        clientSource,
        /if \(combinedRequest\.body\) \{\s*return combinedRequest\.arrayBuffer\(\)\.then\(\(body\) => \{\s*return Reflect\.apply\(callback, thisArg, \[\s*rewrittenUrl,\s*\{ \.\.\.requestInit, body: body \}\s*\]\);\s*\}\);\s*\}/
    );
    assert.match(
        clientSource,
        /return Reflect\.apply\(callback, thisArg, \[rewrittenUrl, requestInit\]\);/
    );
    assert.equal(clientSource.includes("new Request(window.urlMeta.rewrite(input.url), init || input)"), false);
    assert.doesNotMatch(
        clientSource,
        /new Request\(\s*window\.urlMeta\.rewrite\(combinedRequest\.url\),\s*combinedRequest\s*\)/
    );
});

test("WebSocket client restores the target URL and normalizes already-proxied URLs", () => {
    assert.match(clientSource, /target = new URL\(String\(value\), document\.baseURI\);/);
    assert.match(clientSource, /if \(target\.host === proxyUrl\.host\) \{/);
    assert.match(clientSource, /"siteproxy_ws_origin="/);
    assert.match(
        clientSource,
        /Object\.defineProperty\(socket, "url", \{\s*value: rewritten\.targetUrl,\s*configurable: true,\s*enumerable: true\s*\}\);/
    );
    assert.match(clientSource, /Reflect\.construct\(target, args, newTarget\)/);
    assert.equal(clientSource.includes("__siteproxy_ws"), false);
    assert.equal(clientSource.includes("__siteproxy_page_origin"), false);
});

test("the location proxy is created before the protected property is defined", () => {
    const proxyIndex = clientSource.indexOf("const proxiedLocation = new Proxy");
    const propertyIndex = clientSource.indexOf('Object.defineProperty(window, "___location"');
    assert.ok(proxyIndex > 0);
    assert.ok(propertyIndex > proxyIndex);
    assert.doesNotMatch(clientSource, /window\.___location = new Proxy\(window\.___location/);
});

test("service worker registration is not tied to a stale target host", () => {
    assert.match(clientSource, /serviceWorkerPath \+ "\?v=50"/);
    assert.doesNotMatch(
        clientSource,
        /serviceWorkerPath \+[\s\S]{0,300}proxy_real_host=/
    );
});

test("same-origin navigation outside the token prefix is routed back to the target", () => {
    assert.match(
        clientSource,
        /destination\.origin === window\.location\.origin &&\s*destination\.pathname\.startsWith\(tokenPrefix\)/
    );
});

test("non-user replace navigation stays an in-page history update", () => {
    assert.match(clientSource, /const guardedNavigations = \[\];/);
    assert.match(
        clientSource,
        /if \(destination\.href\.startsWith\(proxy_url_prefix\)\) \{\s*return;/
    );
    assert.match(
        clientSource,
        /!event\.userInitiated &&\s*!event\.sourceElement &&\s*\(event\.destination\.sameDocument \|\| event\.navigationType === "replace"\)/
    );
    assert.match(
        clientSource,
        /History\.prototype\.___replaceState/
    );
    assert.match(
        clientSource,
        /rewritingHistoryNavigation = true;\s*try \{\s*historyMethod\.call\([\s\S]*?window\.history\.state,[\s\S]*?rewritten\s*\);[\s\S]*?finally \{\s*rewritingHistoryNavigation = false;/
    );
});

test("relative URLs use the current proxied location instead of the initial page URL", () => {
    assert.match(
        clientSource,
        /refreshBaseUrl\(\) \{\s*const documentBase =\s*typeof document !== "undefined" &&\s*document\.baseURI &&\s*new RegExp\("\^https\?:\/\/", "i"\)\.test\(document\.baseURI\)\s*\?\s*document\.baseURI\s*:\s*window\.location\.href;\s*this\.baseUrl = new URL\(removeProxyPrefixFallback\(documentBase\)\);/
    );
    assert.match(clientSource, /this\.refreshBaseUrl\(\);\s*const value = input;/);
});

test("explicit ports are parsed only from URL authorities", () => {
    assert.match(
        clientSource,
        /\^\(\?:https\?:\)\?\/\/\(\[\^\/\?#\]\+\)/
    );
    assert.doesNotMatch(clientSource, /input\.indexOf\(":\/\/"\)/);
});

test("proxy ports do not leak into target hostnames", () => {
    assert.match(
        clientSource,
        /const proxyPort = new URL\(config_proxy_url\)\.port;\s*if \(\s*proxyPort &&\s*parsedUrl\.hostname === proxy_real_host &&\s*parsedUrl\.port === proxyPort\s*\) \{\s*parsedUrl\.port = "";\s*port = "";/
    );
});

test("assigning a new query string updates the proxied location", () => {
    assert.match(
        clientSource,
        /set search\(value\) \{\s*this\.originalLocation\.search = value;\s*\}/
    );
});

test("document.defaultView exposes the proxied location", () => {
    assert.match(
        clientSource,
        /const proxiedWindow = new Proxy\(window,[\s\S]*?property === "location"[\s\S]*?Object\.defineProperty\(document, "defaultView"/
    );
});

test("router history fallbacks can access the proxied window", () => {
    assert.match(
        clientSource,
        /Object\.defineProperty\(window, "___window", \{\s*value: proxiedWindow,/
    );
});

test("window.postMessage translates proxied target origins without a Proxy wrapper", () => {
    assert.match(clientSource, /POST_MESSAGE_SHIM_START/);
    assert.match(clientSource, /Object\.defineProperty\(window, "postMessage"/);
    assert.doesNotMatch(clientSource, /window\.postMessage\s*=\s*new Proxy/);
});

test("postMessage resolves the caller realm and preserves real sources", () => {
    assert.match(clientSource, /findCallerRealmByFileName/);
    assert.match(clientSource, /callerFrame\.getFileName\(\)/);
    assert.match(clientSource, /createExternalRealmPostMessage/);
    assert.match(clientSource, /queueMicrotask\(clearHint\)/);
    assert.match(clientSource, /wrapWindowAccessor\(window, "parent", markPostMessageCaller\)/);
    assert.match(clientSource, /Object\.defineProperty\(MessageEvent\.prototype, "origin"/);
});

test("window constructors keep their prototypes while methods remain bound", () => {
    assert.match(
        clientSource,
        /const preserveWindowConstructor =\s*"prototype" in value &&\s*\(new RegExp\("\^\[A-Z\]", ""\)\.test\(String\(property\)\) \|\|\s*new RegExp\("\^\[A-Z\]", ""\)\.test\(String\(value\.name \|\| ""\)\)\);\s*if \(preserveWindowConstructor\) \{\s*return value;\s*\}/
    );
});

test("top bar storage access uses the isolated internal helper", () => {
    assert.match(clientSource, /function readInternalStorage\(key\)/);
    assert.match(clientSource, /function writeInternalStorage\(key, value\)/);
    assert.match(clientSource, /siteproxyInternalStorage\.read\(key\)/);
    assert.match(clientSource, /siteproxyInternalStorage\.write\(key, value\)/);
    assert.doesNotMatch(clientSource, /var lastShown = localStorage \?/);
    assert.doesNotMatch(clientSource, /function readLocalStorage\(key\)/);
});

test("URL attributes read back as target URLs rather than proxy URLs", () => {
    assert.match(
        clientSource,
        /Element\.prototype\.getAttribute = function \(attribute\)[\s\S]*?window\.urlMeta\.unrewrite\(value\)/
    );
    assert.match(
        clientSource,
        /if \(wasProxyUrl\) \{\s*try \{\s*const targetUrl = new URL\(unrewritten\)[\s\S]*?return \(\s*targetUrl\.pathname \+/
    );
    assert.match(
        clientSource,
        /if \(!\/\^\[a-z\]\[a-z0-9\+\.\-\]\*:\/i\.test\(input\)\) \{\s*return input;\s*\}/
    );
    assert.match(
        clientSource,
        /get\(\) \{\s*const value = descriptor\.get\.call\(this\);[\s\S]*?return window\.urlMeta\.unrewrite\(value\);/
    );
});

test("srcset values are mapped per candidate", () => {
    assert.match(clientSource, /const mapSrcset = \(srcset, mapper\)/);
    assert.match(
        clientSource,
        /const rewriteSrcset = \(srcset\) =>\s*mapSrcset\(srcset, \(candidate\) => window\.urlMeta\.rewrite\(candidate\)\)/
    );
    assert.match(
        clientSource,
        /const unrewriteSrcset = \(srcset\) =>\s*mapSrcset\(srcset, \(candidate\) => window\.urlMeta\.unrewrite\(candidate\)\)/
    );
    assert.match(clientSource, /return rewriteSrcset\(String\(value\)\)/);
    assert.match(clientSource, /return unrewriteSrcset\(value\)/);
    assert.doesNotMatch(
        clientSource,
        /mapSrcset\([^\n]+, window\.urlMeta\.(?:rewrite|unrewrite)\)/
    );
});

test("setAttribute ignores malformed native attribute names", () => {
    assert.match(
        clientSource,
        /const attributeName = String\(attribute\)\.toLowerCase\(\)/
    );
    assert.match(
        clientSource,
        /if \(error && error\.name === "InvalidCharacterError"\) \{\s*return;\s*\}/
    );
    assert.doesNotMatch(clientSource, /setAttribute trap error/);
    assert.doesNotMatch(clientSource, /originalSetAttribute\.call\(thisArg, attr, value\)/);
});

test("runtime integrity attributes are discarded before resources load", () => {
    assert.match(clientSource, /const ignoredIntegrityValues = new WeakMap\(\)/);
    assert.match(
        clientSource,
        /attributeName === "integrity" && isIntegrityResource\(thisArg\)/
    );
    assert.match(
        clientSource,
        /Object\.defineProperty\(prototype, "integrity"[\s\S]*?discardIntegrityAttribute\(this, value\)/
    );
    assert.match(
        clientSource,
        /const stripIntegrityAttributesFromMarkup = \(value\)[\s\S]*?replace\(\/<\(\?:script\|link\)/
    );
    assert.match(
        clientSource,
        /args\.map\(stripIntegrityAttributesFromMarkup\)/
    );
});

test("dynamic DOM hooks cover form submission targets", () => {
    assert.match(clientSource, /const observedAttributes = \[[\s\S]*?"formaction"/);
    assert.match(clientSource, /const urlAttributes = \[[\s\S]*?"formaction"/);
    assert.match(clientSource, /attribute === "formaction" \? "formAction" : attribute/);
    assert.match(clientSource, /const getPropertyDescriptor = \(prototype, property\)/);
});

test("dynamic DOM traversal avoids page-visible node markers", () => {
    assert.doesNotMatch(clientSource, /\._traversed/);
    assert.doesNotMatch(clientSource, /\._loadListenerAdded/);
    assert.doesNotMatch(clientSource, /\._observerSet/);
});

test("dynamic DOM observer reattaches after a rewrite failure", () => {
    assert.match(
        clientSource,
        /observer\.disconnect\(\);\s*try \{[\s\S]*?catch \(error\) \{[\s\S]*?finally \{\s*observer\.observe\(callback, observerOptions\);/
    );
});

test("the injected client contains no site-specific behavior patches", () => {
    assert.doesNotMatch(clientSource, /decodeTrackingRedirectClient/);
    assert.doesNotMatch(clientSource, /cloudflareinsights|data-cf-beacon/);
    assert.doesNotMatch(clientSource, /netptop\.com\/youtube|ytRedirected/);
    assert.doesNotMatch(clientSource, /pathname\.includes\("github\.com"\)|b_content/);
});

test("dynamic DOM hooks rewrite frames, namespaced URLs, and injected CSS", () => {
    assert.match(clientSource, /"HTMLImageElement",\s*"HTMLIFrameElement",\s*"HTMLFrameElement",/);
    assert.match(clientSource, /Element\.prototype\.setAttributeNS = new Proxy\(originalSetAttributeNS/);
    assert.match(clientSource, /const rewriteCssText = \(value\) =>[\s\S]*?@import/);
    assert.match(clientSource, /cssStylePrototype\.setProperty = new Proxy\(originalSetProperty/);
    assert.match(clientSource, /const cssPropertyName = \(property\) =>/);
    assert.match(clientSource, /Object\.getOwnPropertyDescriptor\(cssStylePrototype, property\)[\s\S]*?originalSetProperty\.call\(/);
    assert.match(clientSource, /cssStyleSheetPrototype\.insertRule = new Proxy\(originalInsertRule/);
    assert.match(clientSource, /cssStyleSheetPrototype\.replaceSync = new Proxy\(originalReplaceSync/);
    assert.match(clientSource, /cssStyleSheetPrototype\.replace = new Proxy\(originalReplace/);
    assert.match(clientSource, /Object\.defineProperty\(Node\.prototype, "textContent"/);
    assert.match(clientSource, /String\(this\.tagName\)\.toLowerCase\(\) === "style"[\s\S]*?rewriteCssText\(markup\)/);
});

test("TrustedScriptURL values are rewritten like URL strings", () => {
    assert.match(
        clientSource,
        /typeof TrustedScriptURL !== "undefined" &&\s*input instanceof TrustedScriptURL/
    );
    assert.match(clientSource, /input = String\(input\);/);
});

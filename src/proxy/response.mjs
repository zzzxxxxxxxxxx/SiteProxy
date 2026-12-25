/**
 * Upstream response processing.
 *
 * Decompresses bodies, applies content rewriting, moves oversized
 * response headers into a service-worker envelope, and rewrites redirects.
 */

import { getConfig } from "../config.mjs";
import { decompressBody } from "./encoding.mjs";
import { rewriteInlineScript } from "../rewrite/index.mjs";
import {
    isDashManifest,
    isHlsManifest,
    isWebManifest,
    MAX_MANIFEST_BYTES,
    rewriteDashManifest,
    rewriteHlsManifest,
    rewriteWebManifest
} from "../rewrite/manifest.mjs";

const MAX_REWRITE_BODY_BYTES = 16 * 1024 * 1024;
const NULL_BODY_STATUSES = new Set([101, 204, 205, 304]);
const UTF8_DECODER = new TextDecoder("utf-8");
const UTF8_ENCODER = new TextEncoder();
const LATIN1_DECODER = new TextDecoder("iso-8859-1");
var locationGuardSnippet =
    "if(typeof self!=='undefined'&&typeof self.___location==='undefined'){try{self.___location=self.location}catch(e){}}\n";
function rewriteWindowLocation(code) {
    return code.replace(/\bwindow\.location(\.href)?\s*=/g, (match, href) =>
        href ? "window.___location.href=" : "window.___location="
    );
}
function rewriteProxyURLValue(urlValue, proxyUrlPrefix, proxyOrigin) {
    if (/^https?:\/\/www\.w3\.org(?:\/|$)/i.test(urlValue)) {
        return urlValue;
    }
    if (urlValue.startsWith(proxyOrigin)) {
        return urlValue;
    }
    let parsed;
    try {
        parsed = new URL(urlValue);
    } catch {
        return urlValue;
    }
    const isOriginOnly =
        parsed.pathname === "/" && !parsed.search && !parsed.hash;
    const isIncompleteHost = parsed.hostname.endsWith(".");
    if (isOriginOnly && isIncompleteHost) {
        return (
            proxyUrlPrefix +
            parsed.protocol.slice(0, -1) +
            "/" +
            parsed.host
        );
    }
    return isOriginOnly
        ? proxyOrigin
        : proxyUrlPrefix +
              parsed.protocol.slice(0, -1) +
              "/" +
              parsed.host +
              parsed.pathname +
              parsed.search +
              parsed.hash;
}
function rewriteJavaScriptURLStrings(
    code,
    proxyUrlPrefix,
    proxyOrigin = new URL(proxyUrlPrefix).origin
) {
    if (!code.includes("http://") && !code.includes("https://")) {
        return code;
    }
    if (hasAnchoredOriginPattern(code)) {
        return code;
    }
    return code.replace(
        /(["'])(https?:\/\/[^"'\\\s]+)\1/g,
        (match, quote, urlValue) =>
            quote +
            rewriteProxyURLValue(urlValue, proxyUrlPrefix, proxyOrigin) +
            quote
    );
}
function hasAnchoredOriginPattern(code) {
    return (
        code.includes("^https?:\\/\\/") ||
        code.includes("^https?:\\\\/\\\\/") ||
        code.includes("^https?://") ||
        code.includes("^http:\\/\\/") ||
        code.includes("^http:\\\\/\\\\/") ||
        code.includes("^http://")
    );
}
function isExecutableInlineScript(openTag) {
    if (/\bsrc\s*=/i.test(openTag)) {
        return false;
    }
    const typeMatch = openTag.match(
        /\btype\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i
    );
    if (!typeMatch) {
        return true;
    }
    const type = (typeMatch[1] || typeMatch[2] || typeMatch[3] || "")
        .trim()
        .split(";")[0]
        .trim()
        .toLowerCase();
    return (
        type === "" ||
        /^(?:module|(?:text|application)\/(?:x-)?(?:javascript|ecmascript))$/.test(
            type
        )
    );
}
function rewriteEscapedJavaScriptURLStrings(
    code,
    proxyUrlPrefix,
    proxyOrigin = new URL(proxyUrlPrefix).origin
) {
    if (!code.includes("http://") && !code.includes("https://")) {
        return code;
    }
    return code.replace(
        /(?:\\(?:x22|u0022|"))(https?:\/\/[^\\\s]+?)(?:\\(?:x22|u0022|"))/g,
        (match, urlValue) => {
            const quote = match.startsWith("\\u0022")
                ? "\\u0022"
                : match.startsWith("\\x22")
                  ? "\\x22"
                  : "\\\"";
            return (
                quote +
                rewriteProxyURLValue(urlValue, proxyUrlPrefix, proxyOrigin) +
                quote
            );
        }
    );
}
function rewriteInlineScriptURLStrings(code, proxyUrlPrefix) {
    const proxyOrigin = new URL(proxyUrlPrefix).origin;
    return code.replace(
        /(<script\b[^>]*>)([\s\S]*?)(<\/script>)/gi,
        (match, openTag, scriptBody, closeTag) => {
            if (!isExecutableInlineScript(openTag)) {
                return match;
            }
            return (
                openTag +
                rewriteJavaScriptURLStrings(
                    scriptBody,
                    proxyUrlPrefix,
                    proxyOrigin
                ) +
                closeTag
            );
        }
    );
}
var proxyRewriteUrl = ({
    location_value: locationValue,
    proxy_url_prefix: proxyUrlPrefix,
    token_prefix: tokenPrefix = ""
}) => {
    if (locationValue.startsWith(proxyUrlPrefix)) {
        return locationValue;
    }
    if (locationValue.startsWith("//")) {
        return proxyUrlPrefix + "https/" + locationValue.slice(2);
    }
    if (tokenPrefix && tokenPrefix.length < proxyUrlPrefix.length) {
        let basePrefix = proxyUrlPrefix.slice(0, -tokenPrefix.length);
        if (basePrefix && locationValue.startsWith(basePrefix)) {
            return locationValue;
        }
    }
    let replacementMap = {
        "^(http[s]?)://([-a-zA-Z0-9.]+(:[0-9]+)?)": proxyUrlPrefix + "$1/$2"
    };
    for (let pattern in replacementMap) {
        let regex = new RegExp(pattern, "g");
        locationValue = locationValue.replace(regex, replacementMap[pattern]);
    }
    return locationValue;
};
function rewriteLocation({
    location_value: locationValue,
    proxy_url_prefix: proxyUrlPrefix,
    proxy_real_protocol: proxyRealProtocol,
    proxy_real_host: proxyRealHost,
    token_prefix: tokenPrefix = ""
}) {
    if (tokenPrefix && locationValue.startsWith(tokenPrefix)) {
        return locationValue;
    }
    let rewrittenLocation = proxyRewriteUrl({
        location_value: locationValue,
        proxy_url_prefix: proxyUrlPrefix,
        proxy_real_protocol: proxyRealProtocol,
        proxy_real_host: proxyRealHost,
        token_prefix: tokenPrefix
    });
    if (locationValue.startsWith("/") && !locationValue.startsWith("//")) {
        rewrittenLocation = proxyUrlPrefix + proxyRealProtocol + "/" + proxyRealHost + rewrittenLocation;
    }
    return rewrittenLocation;
}

function parseRefreshValue(value) {
    const text = String(value || "");
    const delayMatch = text.match(/^\s*(?:\d+(?:\.\d*)?|\.\d+)\s*/);
    if (!delayMatch) {
        return null;
    }
    const delay = delayMatch[0].trim();
    let rest = text.slice(delayMatch[0].length).trimStart();
    if (!rest) {
        return { delay, url: "", quote: "" };
    }
    if (rest[0] !== ";" && rest[0] !== ",") {
        return null;
    }
    rest = rest.slice(1).trimStart();
    rest = rest.replace(/^url\s*=\s*/i, "");
    if (!rest) {
        return { delay, url: "", quote: "" };
    }
    let quote = "";
    let target = rest.trim();
    if (target[0] === '"' || target[0] === "'") {
        quote = target[0];
        const closingIndex = target.lastIndexOf(quote);
        if (closingIndex <= 0 || target.slice(closingIndex + 1).trim()) {
            return null;
        }
        target = target.slice(1, closingIndex).trim();
    }
    return { delay, url: target, quote };
}

function rewriteRefreshTarget(target, baseUrl, proxyUrlPrefix) {
    const rawTarget = String(target || "").trim();
    if (!rawTarget) {
        return null;
    }
    if (rawTarget.startsWith(proxyUrlPrefix)) {
        return rawTarget;
    }
    let resolved;
    try {
        resolved = new URL(rawTarget, baseUrl || undefined);
    } catch {
        return null;
    }
    if (resolved.protocol !== "http:" && resolved.protocol !== "https:") {
        return null;
    }
    return (
        proxyUrlPrefix +
        resolved.protocol.slice(0, -1) +
        "/" +
        resolved.host +
        resolved.pathname +
        resolved.search +
        resolved.hash
    );
}

function rewriteRefreshContent(value, baseUrl, proxyUrlPrefix) {
    const parsed = parseRefreshValue(value);
    if (!parsed) {
        return null;
    }
    if (!parsed.url) {
        return String(value);
    }
    const rewrittenTarget = rewriteRefreshTarget(parsed.url, baseUrl, proxyUrlPrefix);
    if (!rewrittenTarget) {
        return null;
    }
    return (
        parsed.delay +
        "; url=" +
        parsed.quote +
        rewrittenTarget +
        parsed.quote
    );
}

function rewriteMetaRefreshTag(tag, baseUrl, proxyUrlPrefix) {
    const httpEquivMatch = tag.match(
        /(?:^|\s)http-equiv\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i
    );
    if (!httpEquivMatch) {
        return tag;
    }
    const httpEquiv = (httpEquivMatch[1] || httpEquivMatch[2] || httpEquivMatch[3] || "")
        .trim()
        .toLowerCase();
    if (httpEquiv !== "refresh") {
        return tag;
    }
    const contentMatch = tag.match(
        /(^|\s)content\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i
    );
    if (!contentMatch) {
        return tag;
    }
    const quote =
        contentMatch[2] !== undefined ? '"' : contentMatch[3] !== undefined ? "'" : "";
    const content = contentMatch[2] || contentMatch[3] || contentMatch[4] || "";
    const rewritten = rewriteRefreshContent(content, baseUrl, proxyUrlPrefix);
    if (rewritten === null) {
        return "";
    }
    if (rewritten === content) {
        return tag;
    }
    let nextQuote = quote;
    if (!nextQuote && /[\s"'=<>`]/.test(rewritten)) {
        nextQuote = '"';
    }
    let escaped = rewritten;
    if (nextQuote === '"') {
        escaped = escaped.replace(/"/g, "&quot;");
    } else if (nextQuote === "'") {
        escaped = escaped.replace(/'/g, "&#39;");
    }
    return tag.replace(
        contentMatch[0],
        () => contentMatch[1] + "content=" + nextQuote + escaped + nextQuote
    );
}

function rewriteMetaRefresh(html, baseUrl, proxyUrlPrefix) {
    const rewriteFragment = (fragment) =>
        fragment.replace(/<meta\b[^>]*>/gi, (tag) =>
            rewriteMetaRefreshTag(tag, baseUrl, proxyUrlPrefix)
        );
    const source = String(html);
    const scriptPattern = /<script\b[^>]*>[\s\S]*?<\/script\s*>/gi;
    let output = "";
    let lastIndex = 0;
    let match;
    while ((match = scriptPattern.exec(source)) !== null) {
        output += rewriteFragment(source.slice(lastIndex, match.index));
        output += match[0];
        lastIndex = scriptPattern.lastIndex;
    }
    output += rewriteFragment(source.slice(lastIndex));
    return output;
}

function rewriteRefreshHeader(headers, baseUrl, proxyUrlPrefix) {
    const refresh = headers.get("refresh");
    if (refresh === null) {
        return;
    }
    const rewritten = rewriteRefreshContent(refresh, baseUrl, proxyUrlPrefix);
    if (rewritten === null) {
        headers.delete("refresh");
    } else if (rewritten !== refresh) {
        headers.set("Refresh", rewritten);
    }
}
var SITEPROXY_HEADER = new Uint8Array([0, 0, 83, 73, 84, 69, 80, 82, 79, 88, 89, 72, 68, 82, 0]);
// Encode headers that exceed the platform limit into a body envelope. The
// service worker removes the envelope before the page sees the response.
function encodeOversizedHeadersBody(body, headers) {
    let headersJson = JSON.stringify(headers);
    let headersBytes = UTF8_ENCODER.encode(headersJson);
    let lengthBytes = new Uint8Array(4);
    lengthBytes[0] = (headersBytes.length >>> 24) & 255;
    lengthBytes[1] = (headersBytes.length >>> 16) & 255;
    lengthBytes[2] = (headersBytes.length >>> 8) & 255;
    lengthBytes[3] = headersBytes.length & 255;
    let totalLength = SITEPROXY_HEADER.length + lengthBytes.length + headersBytes.length + body.byteLength;
    let result = new Uint8Array(totalLength);
    let offset = 0;
    result.set(SITEPROXY_HEADER, offset);
    offset += SITEPROXY_HEADER.length;
    result.set(lengthBytes, offset);
    offset += lengthBytes.length;
    result.set(headersBytes, offset);
    offset += headersBytes.length;
    let bodyView =
        body instanceof Uint8Array
            ? new Uint8Array(body.buffer, body.byteOffset, body.byteLength)
            : new Uint8Array(body);
    result.set(bodyView, offset);
    return result;
}
// Build the final response after upstream fetch: rewrite redirects and the body,
// then optionally wrap oversized response headers.
function proxyUrlPrefixFor(config) {
    let base = config.proxy_url.endsWith("/") ? config.proxy_url.slice(0, -1) : config.proxy_url;
    return base + config.token_prefix;
}

function normalizeCharset(charset) {
    return String(charset || "").toLowerCase().replace(/["']/g, "").trim();
}

function isUtf8Charset(charset) {
    const normalized = normalizeCharset(charset);
    return !normalized || normalized === "utf-8" || normalized === "utf8" || normalized === "us-ascii";
}

function detectCharset(bytes, contentType, isHtml, isCss) {
    if (
        bytes.byteLength >= 3 &&
        bytes[0] === 0xef &&
        bytes[1] === 0xbb &&
        bytes[2] === 0xbf
    ) {
        return "utf-8";
    }
    if (bytes.byteLength >= 2) {
        if (bytes[0] === 0xff && bytes[1] === 0xfe) {
            return "utf-16le";
        }
        if (bytes[0] === 0xfe && bytes[1] === 0xff) {
            return "utf-16be";
        }
    }
    const headerCharsetMatch = String(contentType || "").match(/charset\s*=\s*([^;]+)/i);
    if (headerCharsetMatch?.[1]) {
        return normalizeCharset(headerCharsetMatch[1]);
    }
    if (isHtml) {
        const metaCharsetMatch = LATIN1_DECODER.decode(bytes).match(
            /<meta\s+[^>]*charset\s*=\s*["']?([0-9a-zA-Z._-]+)["']?[^>]*>/i
        );
        if (metaCharsetMatch?.[1]) {
            return normalizeCharset(metaCharsetMatch[1]);
        }
    }
    if (isCss) {
        const cssCharsetMatch = LATIN1_DECODER.decode(bytes.subarray(0, 1024)).match(
            /^\s*@charset\s+["']([^"']+)["']/i
        );
        if (cssCharsetMatch?.[1]) {
            return normalizeCharset(cssCharsetMatch[1]);
        }
    }
    return "utf-8";
}

function withUtf8Charset(contentType) {
    const value = String(contentType || "").trim();
    if (!value) {
        return value;
    }
    if (/charset\s*=/i.test(value)) {
        return value.replace(
            /charset\s*=\s*(?:"[^"]*"|'[^']*'|[^;\s]*)/i,
            "charset=utf-8"
        );
    }
    return value + "; charset=utf-8";
}

function rewriteHtmlCharset(body) {
    return body
        .replace(
            /^(\s*<\?xml\b[^>]*?\bencoding\s*=\s*)(["'])[^"']*(["'])/i,
            "$1$2utf-8$3"
        )
        .replace(
            /(<meta\b[^>]*?\bcharset\s*=\s*)(["']?)([^"'\s;>]+)(["']?)/gi,
            (match, prefix, openQuote, label, closeQuote) =>
                prefix + openQuote + "utf-8" + closeQuote
        );
}

function rewriteCssCharset(body) {
    return body.replace(
        /^(\s*@charset\s+)(["'])[^"']*(["'])\s*;/i,
        "$1$2utf-8$3;"
    );
}

function parseMediaTypes(contentType) {
    return String(contentType || "")
        .split(",")
        .map((value) => value.split(";")[0].trim().toLowerCase())
        .filter(Boolean);
}

function isJsonMediaType(mediaType) {
    return mediaType === "application/json" || mediaType === "text/json" || mediaType.endsWith("+json");
}

function concatChunks(chunks, totalLength) {
    const result = new Uint8Array(totalLength);
    let offset = 0;
    for (const chunk of chunks) {
        result.set(chunk, offset);
        offset += chunk.byteLength;
    }
    return result;
}

function streamWithPrefix(chunks, reader) {
    return new ReadableStream({
        start(controller) {
            for (const chunk of chunks) {
                controller.enqueue(chunk);
            }
            const pump = () => {
                reader.read().then(
                    ({ done, value }) => {
                        if (done) {
                            controller.close();
                            return;
                        }
                        controller.enqueue(value);
                        pump();
                    },
                    (error) => controller.error(error)
                );
            };
            pump();
        },
        cancel(reason) {
            return reader.cancel(reason);
        }
    });
}

function hasGzipMagic(chunks) {
    let first = 0;
    let second = 0;
    let found = 0;
    for (const chunk of chunks) {
        for (let index = 0; index < chunk.byteLength && found < 2; index += 1) {
            if (found === 0) {
                first = chunk[index];
            } else {
                second = chunk[index];
            }
            found += 1;
        }
        if (found === 2) {
            break;
        }
    }
    return found === 2 && first === 0x1f && second === 0x8b;
}

function isRuntimeDecodedEncoding(encoding) {
    const normalized = String(encoding || "").toLowerCase().trim();
    return normalized === "gzip" || normalized === "x-gzip" || normalized === "br";
}

// workerd and Cloudflare decode gzip/br bodies before JavaScript sees them, but
// keep the upstream Content-Encoding and Content-Length headers. Rewritten
// bodies drop those headers explicitly; streamed bodies need the same care.
async function normalizeDecodedResponseBody(body, headers) {
    const encoding = (headers.get("content-encoding") || "").toLowerCase().trim();
    if (!body || !isRuntimeDecodedEncoding(encoding)) {
        return body;
    }
    if (encoding === "br") {
        // Brotli has no stable signature to inspect, and clients only request
        // gzip; if br arrives anyway the runtime has already decoded it.
        headers.delete("content-encoding");
        headers.delete("content-length");
        return body;
    }
    if (body instanceof Uint8Array) {
        if (!hasGzipMagic([body])) {
            headers.delete("content-encoding");
            headers.delete("content-length");
        }
        return body;
    }
    if (typeof body.getReader !== "function") {
        return body;
    }
    const reader = body.getReader();
    const first = await reader.read();
    if (first.done) {
        headers.delete("content-encoding");
        headers.delete("content-length");
        return null;
    }
    const chunks = [];
    let length = 0;
    if (first.value && first.value.byteLength > 0) {
        chunks.push(first.value);
        length += first.value.byteLength;
    }
    while (length < 2) {
        const next = await reader.read();
        if (next.done) {
            break;
        }
        if (next.value && next.value.byteLength > 0) {
            chunks.push(next.value);
            length += next.value.byteLength;
        }
    }
    if (!hasGzipMagic(chunks)) {
        headers.delete("content-encoding");
        headers.delete("content-length");
    }
    return streamWithPrefix(chunks, reader);
}

async function readBodyWithLimit(response, limit) {
    if (!response.body) {
        return { bytes: new Uint8Array(0), tooLarge: false };
    }
    const reader = response.body.getReader();
    const chunks = [];
    let totalLength = 0;
    while (true) {
        const { done, value } = await reader.read();
        if (done) {
            return { bytes: concatChunks(chunks, totalLength), tooLarge: false };
        }
        if (!value || value.byteLength === 0) {
            continue;
        }
        chunks.push(value);
        totalLength += value.byteLength;
        if (totalLength > limit) {
            return {
                body: streamWithPrefix(chunks, reader),
                tooLarge: true
            };
        }
    }
}

function stripMetaContentSecurityPolicy(html) {
    return String(html).replace(/<meta\b[^>]*\bhttp-equiv\s*=\s*(["']?)content-security-policy(?:-report-only)?\1[^>]*>/gi, "");
}

function findHtmlTagEnd(html, startIndex) {
    let quote = "";
    for (let index = startIndex; index < html.length; index++) {
        const char = html[index];
        if (quote) {
            if (char === quote) {
                quote = "";
            }
        } else if (char === '"' || char === "'") {
            quote = char;
        } else if (char === ">") {
            return index;
        }
    }
    return -1;
}
function findRawTextEnd(lowerHtml, tagName, startIndex) {
    const closingTag = "</" + tagName;
    let index = startIndex;
    while (index < lowerHtml.length) {
        const closeIndex = lowerHtml.indexOf(closingTag, index);
        if (closeIndex === -1) {
            return lowerHtml.length;
        }
        const afterName = lowerHtml[closeIndex + closingTag.length];
        if (afterName === undefined || /[\s/>]/.test(afterName)) {
            const end = findHtmlTagEnd(lowerHtml, closeIndex + 2);
            return end === -1 ? lowerHtml.length : end + 1;
        }
        index = closeIndex + 2;
    }
    return lowerHtml.length;
}
function findHtmlInjectionPoint(html) {
    const source = String(html);
    const lowerSource = source.toLowerCase();
    const rawTextTags = new Set([
        "script",
        "style",
        "textarea",
        "title",
        "xmp",
        "iframe",
        "noembed",
        "noframes",
        "noscript",
        "template",
        "plaintext"
    ]);
    const positions = { head: -1, html: -1, body: -1 };
    let firstClosingEnd = -1;
    let index = 0;
    while (index < source.length) {
        const tagStart = source.indexOf("<", index);
        if (tagStart === -1) {
            break;
        }
        if (source.startsWith("<!--", tagStart)) {
            const commentEnd = source.indexOf("-->", tagStart + 4);
            index = commentEnd === -1 ? source.length : commentEnd + 3;
            continue;
        }
        if (source.startsWith("<![CDATA[", tagStart)) {
            const cdataEnd = source.indexOf("]]>", tagStart + 9);
            index = cdataEnd === -1 ? source.length : cdataEnd + 3;
            continue;
        }
        const nextChar = source[tagStart + 1];
        if (nextChar === "!" || nextChar === "?") {
            const declarationEnd = findHtmlTagEnd(source, tagStart + 2);
            if (declarationEnd === -1) {
                break;
            }
            index = declarationEnd + 1;
            continue;
        }
        if (nextChar === "/") {
            const tagEnd = findHtmlTagEnd(source, tagStart + 2);
            if (tagEnd === -1) {
                break;
            }
            if (firstClosingEnd === -1) {
                const nameMatch = /^[a-zA-Z][a-zA-Z0-9:-]*/.exec(
                    source.slice(tagStart + 2, Math.min(tagEnd, tagStart + 130))
                );
                if (nameMatch) {
                    firstClosingEnd = tagEnd + 1;
                }
            }
            index = tagEnd + 1;
            continue;
        }
        const nameMatch = /^[a-zA-Z][a-zA-Z0-9:-]*/.exec(
            source.slice(tagStart + 1, Math.min(source.length, tagStart + 130))
        );
        if (!nameMatch) {
            index = tagStart + 1;
            continue;
        }
        const tagEnd = findHtmlTagEnd(source, tagStart + 1);
        if (tagEnd === -1) {
            break;
        }
        const tagName = nameMatch[0].toLowerCase();
        if (
            (tagName === "head" || tagName === "html" || tagName === "body") &&
            positions[tagName] === -1
        ) {
            positions[tagName] = tagEnd + 1;
        }
        if (tagName === "plaintext") {
            break;
        }
        if (rawTextTags.has(tagName)) {
            index = findRawTextEnd(lowerSource, tagName, tagEnd + 1);
            continue;
        }
        index = tagEnd + 1;
    }
    if (positions.head !== -1) {
        return positions.head;
    }
    if (positions.html !== -1) {
        return positions.html;
    }
    if (positions.body !== -1) {
        return positions.body;
    }
    return firstClosingEnd;
}
function injectHtml(html, injectedScript) {
    const source = String(html);
    const injectionPoint = findHtmlInjectionPoint(source);
    if (injectionPoint === -1) {
        return injectedScript + source;
    }
    return source.slice(0, injectionPoint) + injectedScript + source.slice(injectionPoint);
}

async function buildProxyResponse(
    { proxyResponse: proxyResponse, newResHeaders: newResHeaders, req: req, oversizedHeaders: oversizedHeaders },
    config,
    decompressFn = decompressBody
) {
    let activeConfig = config || getConfig();
    let proxyUrlPrefix = proxyUrlPrefixFor(activeConfig);
    let proxyRealProtocol = req.proxy_real_protocol;
    let proxyRealHost = req.proxy_real_host;
    const clientScriptTokenPrefix = activeConfig.token_prefix.endsWith("/")
        ? activeConfig.token_prefix
        : activeConfig.token_prefix + "/";
    const clientScriptPath =
        clientScriptTokenPrefix + "siteproxy-response-injected.js";
    let injectedScript =
        "<script>\n  if (!window.siteproxy_injected_flag) {\n    var proxy_url_prefix = '" +
        proxyUrlPrefix +
        "';\n    var proxy_real_protocol = '" +
        proxyRealProtocol +
        "';\n    var proxy_real_host = '" +
        proxyRealHost +
        "';\n    var config_proxy_url = '" +
        activeConfig.proxy_url +
        "';\n    var config_token_prefix = '" +
        activeConfig.token_prefix +
        "';\n    function proxyRewrite(url) {\n      if (typeof url !== \"string\") return url;\n      if (url.startsWith(proxy_url_prefix)) return url;\n      if (url.startsWith(\"http://\") || url.startsWith(\"https://\")) {\n        var protocol = url.split(\"://\")[0];\n        var rest = url.substring(protocol.length + 3);\n        return proxy_url_prefix + protocol + \"/\" + rest;\n      }\n      if (url.startsWith(\"//\")) {\n        return proxy_url_prefix + \"https/\" + url.substring(2);\n      }\n      if (url.startsWith(\"/\")) {\n        return proxy_url_prefix + proxy_real_protocol + \"/\" + proxy_real_host + url;\n      }\n      // relative path without leading slash\n      return proxy_url_prefix + proxy_real_protocol + \"/\" + proxy_real_host + \"/\" + url;\n    }\n    window.___location = (function() {\n      var target = window.location;\n      return {\n        get href() { return target.href; },\n        set href(v) { target.href = proxyRewrite(v); },\n        replace(v) { target.replace(proxyRewrite(v)); },\n        assign(v) { target.assign(proxyRewrite(v)); },\n        reload: target.reload.bind(target)\n      };\n    })();\n    var originalReplaceState = window.history.replaceState;\n    var originalPushState = window.history.pushState;\n    window.history.___replaceState = function(state, title, url) {\n      var rewritten = url !== undefined ? proxyRewrite(url) : url;\n      return originalReplaceState.call(this, state, title, rewritten);\n    };\n    window.history.___pushState = function(state, title, url) {\n      var rewritten = url !== undefined ? proxyRewrite(url) : url;\n      return originalPushState.call(this, state, title, rewritten);\n    };\n  } else {\n    proxy_url_prefix = '" +
        proxyUrlPrefix +
        "';\n    proxy_real_protocol = '" +
        proxyRealProtocol +
        "';\n    proxy_real_host = '" +
        proxyRealHost +
        "';\n    config_proxy_url = '" +
        activeConfig.proxy_url +
        "';\n    config_token_prefix = '" +
        activeConfig.token_prefix +
        "';\n    window.siteproxy_injected_flag = false; // reset flag to allow script re-execution\n    if (window.proxy_worker_registration && window.proxy_worker_registration.active) {\n      window.proxy_worker_registration.active.postMessage({\n        type: 'PROXY_CUR_LOCATION',\n        data: { protocol: proxy_real_protocol, host: proxy_real_host }\n      });\n    }\n  }\n</script><script src=\"" +
        clientScriptPath +
        "?v=50\"></script>";
    let tokenPrefix = activeConfig.token_prefix;
    const responseDest = (req.raw.headers.get("sec-fetch-dest") || "").toLowerCase();
    const responseContentType = (proxyResponse.headers.get("content-type") || "").toLowerCase();
    const isDocumentResponse =
        responseDest === "document" ||
        responseDest === "iframe" ||
        responseDest === "frame" ||
        (!responseDest && responseContentType.includes("text/html"));
    if (isDocumentResponse && req.proxy_real_protocol && req.proxy_real_host) {
        newResHeaders.append(
            "set-cookie",
            "proxy_real_protocol=" + req.proxy_real_protocol + "; Path=/; HttpOnly; SameSite=Lax"
        );
        newResHeaders.append(
            "set-cookie",
            "proxy_real_host=" + req.proxy_real_host + "; Path=/; HttpOnly; SameSite=Lax"
        );
        newResHeaders.append(
            "set-cookie",
            "proxy_real_token=" +
                encodeURIComponent(activeConfig.token_prefix) +
                "; Path=/; HttpOnly; SameSite=Lax"
        );
    }
    let targetUrlForRefresh = req.proxy_target_url || proxyResponse.url || "";
    rewriteRefreshHeader(newResHeaders, targetUrlForRefresh, proxyUrlPrefix);
    if (NULL_BODY_STATUSES.has(proxyResponse.status)) {
        newResHeaders.delete("content-length");
        newResHeaders.delete("content-encoding");
        newResHeaders.delete("transfer-encoding");
        return new Response(null, {
            status: proxyResponse.status,
            headers: newResHeaders
        });
    }
    rewriteRedirectLocation(
        proxyResponse,
        newResHeaders,
        proxyUrlPrefix,
        proxyRealProtocol,
        proxyRealHost,
        tokenPrefix
    );
    const contentDisposition = proxyResponse.headers.get("content-disposition") || "";
    const isDownload = /^\s*attachment\b/i.test(contentDisposition);
    const isRange = req.method === "HEAD" || proxyResponse.status === 206 || req.raw.headers.has("range");
    if (isDownload || isRange) {
        let body = req.method === "HEAD" ? null : proxyResponse.body;
        if (!isRange && body) {
            body = await normalizeDecodedResponseBody(body, newResHeaders);
        }
        return new Response(body, {
            status: proxyResponse.status,
            statusText: proxyResponse.statusText,
            headers: newResHeaders
        });
    }
    let body = await rewriteResponseBody(
        proxyResponse,
        newResHeaders,
        injectedScript,
        req,
        activeConfig,
        decompressFn
    );
    if ([301, 302, 303, 307, 308].includes(proxyResponse.status)) {
        body = undefined;
        newResHeaders.delete("content-length");
        newResHeaders.delete("content-encoding");
        newResHeaders.delete("transfer-encoding");
    }
    body = await normalizeDecodedResponseBody(body, newResHeaders);
    if (oversizedHeaders && Object.keys(oversizedHeaders).length > 0 && body !== undefined) {
        let bodyBytes;
        if (body instanceof Uint8Array || body instanceof ArrayBuffer) {
            bodyBytes = body;
        } else if (body && typeof body.getReader == "function") {
            let reader = body.getReader();
            let chunks = [];
            let totalLength = 0;
            let readResult = await reader.read();
            while (!readResult.done) {
                chunks.push(readResult.value);
                totalLength += readResult.value.byteLength;
                readResult = await reader.read();
            }
            bodyBytes = new Uint8Array(totalLength);
            let offset = 0;
            for (let chunk of chunks) {
                bodyBytes.set(chunk, offset);
                offset += chunk.byteLength;
            }
        } else if (typeof body == "string") {
            bodyBytes = UTF8_ENCODER.encode(body);
        } else {
            bodyBytes = new Uint8Array(0);
        }
        let contentEncoding = newResHeaders.get("content-encoding");
        if (contentEncoding && bodyBytes.byteLength > 0) {
            try {
                bodyBytes = await decompressFn(bodyBytes, contentEncoding);
                if (bodyBytes && !(bodyBytes instanceof Uint8Array)) {
                    bodyBytes = new Uint8Array(bodyBytes);
                }
            } catch (error) {
                console.error("Failed to decompress for oversized-header smuggling:", error);
            }
        }
        if (!(bodyBytes instanceof Uint8Array)) {
            bodyBytes = new Uint8Array(bodyBytes || 0);
        }
        body = encodeOversizedHeadersBody(bodyBytes, oversizedHeaders);
        newResHeaders.delete("content-encoding");
        newResHeaders.set("content-length", String(body.byteLength));
        newResHeaders.set("x-siteproxy-body-headers", "1");
    }
    return new Response(body, {
        status: proxyResponse.status,
        headers: newResHeaders
    });
}
// Rewrite a redirect Location so the browser stays inside the proxy prefix.
function rewriteRedirectLocation(
    response,
    headers,
    proxyUrlPrefix,
    proxyRealProtocol,
    proxyRealHost,
    tokenPrefix = ""
) {
    if ([301, 302, 303, 307, 308].includes(response.status)) {
        let location = response.headers.get("location");
        if (location) {
            let rewrittenLocation = rewriteLocation({
                location_value: location,
                proxy_url_prefix: proxyUrlPrefix,
                proxy_real_protocol: proxyRealProtocol,
                proxy_real_host: proxyRealHost,
                token_prefix: tokenPrefix
            });
            headers.set("Location", rewrittenLocation);
        }
    }
}
// Decode, rewrite, and re-encode an upstream body. Only HTML/JS/CSS below 500
// status is buffered and modified; other responses are streamed through.
async function rewriteResponseBody(
    proxyResponse,
    newResHeaders,
    injectedScript,
    req,
    config,
    decompressFn
) {
    let activeConfig = config || getConfig();
    let proxyUrlPrefix = proxyUrlPrefixFor(activeConfig);
    let proxyRealProtocol = req.proxy_real_protocol;
    let proxyRealHost = req.proxy_real_host;
    let contentEncoding = proxyResponse.headers.get("content-encoding");
    let contentType = proxyResponse.headers.get("content-type") || "";
    let mediaTypes = parseMediaTypes(contentType);
    // Duplicate or combined Content-Type values are malformed, but do occur.
    // Never treat a response as markup or script when any advertised type is
    // JSON; prepending JavaScript would corrupt data consumed by JSON.parse().
    let isJson = mediaTypes.some(isJsonMediaType);
    let isHtml = !isJson && mediaTypes.some((type) => type === "text/html" || type === "application/xhtml+xml");
    let isJavaScript =
        !isJson &&
        mediaTypes.some((type) =>
            /^(?:application|text)\/(?:x-)?(?:javascript|ecmascript)$/.test(type)
        );
    let isCss = !isJson && mediaTypes.includes("text/css");
    let targetUrl = req.proxy_target_url || proxyResponse.url;
    let targetPath = "";
    try {
        targetPath = new URL(targetUrl).pathname;
    } catch {
        // Fall back to the response URL or MIME type below.
    }
    let manifestKind = isWebManifest(contentType, targetPath)
        ? "web"
        : isHlsManifest(contentType, targetPath)
          ? "hls"
          : isDashManifest(contentType, targetPath)
            ? "dash"
            : "";
    let shouldRewrite = (manifestKind && req.method === "GET" && proxyResponse.status === 200) || isHtml || isJavaScript || isCss;
    if (!shouldRewrite || proxyResponse.status >= 500) {
        return proxyResponse.body;
    }

    const limit = manifestKind ? MAX_MANIFEST_BYTES : MAX_REWRITE_BODY_BYTES;
    const bodyResult = await readBodyWithLimit(proxyResponse, limit);
    if (bodyResult.tooLarge) {
        return bodyResult.body;
    }
    const originalBytes = bodyResult.bytes;
    let decodedBytes = originalBytes;
    if (contentEncoding) {
        try {
            decodedBytes = new Uint8Array(await decompressFn(originalBytes, contentEncoding));
        } catch (error) {
            console.error("Unable to decompress response body; passing it through:", error);
            return originalBytes;
        }
    }
    if (decodedBytes.byteLength > limit) {
        return originalBytes;
    }

    let decodedBody;
    if (manifestKind) {
        decodedBody = new TextDecoder("utf-8").decode(decodedBytes);
        let manifestBase = targetUrl;
        try {
            manifestBase = new URL(targetUrl).href;
        } catch {
            // Keep the original target string for relative URL resolution.
        }
        decodedBody =
            manifestKind === "web"
                ? rewriteWebManifest(decodedBody, manifestBase, proxyUrlPrefix)
                : manifestKind === "hls"
                  ? rewriteHlsManifest(decodedBody, manifestBase, proxyUrlPrefix)
                  : rewriteDashManifest(decodedBody, manifestBase, proxyUrlPrefix);
    } else {
        const charset = detectCharset(decodedBytes, contentType, isHtml, isCss);
        if (!isUtf8Charset(charset)) {
            try {
                decodedBody = new TextDecoder(charset).decode(decodedBytes);
            } catch (error) {
                console.error(
                    "Unsupported response charset; passing the original body through:",
                    charset
                );
                return originalBytes;
            }
        } else {
            decodedBody = UTF8_DECODER.decode(decodedBytes);
        }
        if (isHtml) {
            decodedBody = rewriteHtmlCharset(decodedBody);
        } else if (isCss) {
            decodedBody = rewriteCssCharset(decodedBody);
        }
        if (isHtml) {
            decodedBody = stripMetaContentSecurityPolicy(decodedBody);
            decodedBody = rewriteMetaRefresh(decodedBody, targetUrl, proxyUrlPrefix);
        }
        if (isJavaScript) {
            decodedBody = rewriteWindowLocation(decodedBody);
            if (!hasAnchoredOriginPattern(decodedBody)) {
                decodedBody = rewriteJavaScriptURLStrings(
                    decodedBody,
                    proxyUrlPrefix
                );
            }
        }
        if (
            isHtml ||
            (isJavaScript && !hasAnchoredOriginPattern(decodedBody))
        ) {
            decodedBody = rewriteEscapedJavaScriptURLStrings(
                decodedBody,
                proxyUrlPrefix
            );
        }
        if (isHtml) {
            decodedBody = rewriteInlineScriptURLStrings(
                decodedBody,
                proxyUrlPrefix
            );
        }
        decodedBody = rewriteInlineScript({
            body: decodedBody,
            proxy_real_host: proxyRealHost,
            proxy_real_protocol: proxyRealProtocol,
            proxy_url_prefix: proxyUrlPrefix,
            base_url: targetUrl,
            token_prefix: activeConfig.token_prefix,
            content_kind: isCss ? "css" : isJavaScript ? "javascript" : "html",
            skipUrlRewrite: isJavaScript,
            skipIdentifierRewrite: isCss
        });
        if (isJavaScript) {
            decodedBody = locationGuardSnippet + decodedBody;
        }
        if (isHtml) {
            decodedBody = injectHtml(decodedBody, injectedScript);
        }
    }

    const body = UTF8_ENCODER.encode(decodedBody);
    newResHeaders.delete("content-encoding");
    newResHeaders.delete("transfer-encoding");
    newResHeaders.delete("etag");
    newResHeaders.delete("content-md5");
    newResHeaders.delete("digest");
    if (isJavaScript || isCss) {
        newResHeaders.set("cache-control", "no-cache");
    }
    if (contentType && mediaTypes.length === 1) {
        newResHeaders.set("content-type", withUtf8Charset(contentType));
    }
    newResHeaders.set("content-length", String(body.byteLength));
    return body;
}

export { buildProxyResponse };

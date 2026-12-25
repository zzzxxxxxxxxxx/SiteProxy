/**
 * HTML/JavaScript/CSS rewriting.
 *
 * Rewrites absolute and relative URLs to the proxy prefix, removes integrity
 * attributes where content is modified, and handles srcset/style URLs. The
 * functions here treat the upstream body as untrusted text.
 */

import { DEFAULT_TOKEN_PREFIX } from "../config.mjs";

const EXPRESSION_CHARS = "(,;:!&|?=+-*~<>{}[]^%";
const JAVASCRIPT_KEYWORDS = new Set([
    "return",
    "throw",
    "typeof",
    "delete",
    "instanceof",
    "in",
    "of",
    "new",
    "void",
    "yield",
    "await",
    "case",
    "do",
    "else"
]);
const JAVASCRIPT_WHITESPACE = /\s/;

function isWordCharCode(code) {
    return (
        (code >= 48 && code <= 57) ||
        (code >= 65 && code <= 90) ||
        code === 95 ||
        (code >= 97 && code <= 122)
    );
}

function mayContainIdentifiers(source) {
    return (
        source.includes("location") ||
        source.includes("serviceWorker") ||
        source.includes("requestStorageAccessFor") ||
        (source.includes("?") && source.includes("window"))
    );
}

function matchIdentifier(source, index, length) {
    const char = source[index];
    const previous = index > 0 ? source.charCodeAt(index - 1) : -1;
    const startsWord = previous === -1 || !isWordCharCode(previous);

    if (startsWord) {
        if (source.startsWith("window.location", index)) {
            const end = index + 15;
            if (end === length || !isWordCharCode(source.charCodeAt(end))) {
                return { end: end, replacement: "window.___location" };
            }
        } else if (source.startsWith("self.location", index)) {
            const end = index + 13;
            if (end === length || !isWordCharCode(source.charCodeAt(end))) {
                return { end: end, replacement: "self.___location" };
            }
        } else if (source.startsWith("globalThis.location", index)) {
            const end = index + 19;
            if (end === length || !isWordCharCode(source.charCodeAt(end))) {
                return { end: end, replacement: "globalThis.___location" };
            }
        }
        if (source.startsWith("document.location", index)) {
            const end = index + 17;
            if (end === length || !isWordCharCode(source.charCodeAt(end))) {
                return { end: end, replacement: "document.___location" };
            }
        }
        if (source.startsWith("navigator.serviceWorker", index)) {
            const end = index + 23;
            if (end === length || !isWordCharCode(source.charCodeAt(end))) {
                return { end: end, replacement: "navigator.___serviceWorker" };
            }
        }
        if (source.startsWith("document.requestStorageAccessFor", index)) {
            const end = index + 32;
            if (end === length || !isWordCharCode(source.charCodeAt(end))) {
                return { end: end, replacement: "document.___requestStorageAccessFor" };
            }
        }
    }

    if (char === "l" && source.startsWith("location", index)) {
        const before = index > 0 ? source[index - 1] : "";
        const afterIndex = index + 8;
        const after = afterIndex < length ? source[afterIndex] : "";
        const excludedBefore =
            before === "." || before === "$" || before === "-" || (before && isWordCharCode(before.charCodeAt(0)));
        const excludedAfter = after === "-" || (after && isWordCharCode(after.charCodeAt(0)));
        if (!excludedBefore && !excludedAfter) {
            let cursor = afterIndex;
            while (cursor < length && JAVASCRIPT_WHITESPACE.test(source[cursor])) {
                cursor++;
            }
            if (source[cursor] !== ":" && source[cursor] !== "(") {
                return { end: afterIndex, replacement: "___location" };
            }
        }
    }

    if (
        (char === "w" && source[index - 1] === "?") ||
        (JAVASCRIPT_WHITESPACE.test(char) && source[index - 1] === "?")
    ) {
        let cursor = index;
        while (cursor < length && JAVASCRIPT_WHITESPACE.test(source[cursor])) {
            cursor++;
        }
        if (source.startsWith("window", cursor)) {
            const end = cursor + 6;
            if (end === length || !isWordCharCode(source.charCodeAt(end))) {
                let colon = end;
                while (colon < length && JAVASCRIPT_WHITESPACE.test(source[colon])) {
                    colon++;
                }
                if (source[colon] === ":") {
                    return { end: end, replacement: "___window" };
                }
            }
        }
    }
    return null;
}

// Replace identifiers while preserving strings, comments, regex literals, and
// template literals. This is a small tokenizer, not a full JS parser.
function rewriteJavaScript(source) {
    let length = source.length;
    let index = 0;
    let copyIndex = 0;
    let result = "";
    let previousToken = ";";
    function emitRaw(end) {
        if (copyIndex < end) {
            result += source.slice(copyIndex, end);
        }
        copyIndex = end;
    }
    function isAfterKeyword(position) {
        let cursor = position - 1;
        while (cursor >= 0 && JAVASCRIPT_WHITESPACE.test(source[cursor])) {
            cursor--;
        }
        let code = cursor >= 0 ? source.charCodeAt(cursor) : -1;
        if (cursor < 0 || (!isWordCharCode(code) && code !== 36)) {
            return false;
        }
        let wordEnd = cursor + 1;
        while (cursor >= 0) {
            code = source.charCodeAt(cursor);
            if (!isWordCharCode(code) && code !== 36) {
                break;
            }
            cursor--;
        }
        let word = source.slice(cursor + 1, wordEnd);
        return JAVASCRIPT_KEYWORDS.has(word) && (cursor < 0 || source[cursor] !== ".");
    }
    while (index < length) {
        let char = source[index];
        const charCode = source.charCodeAt(index);
        const previousCode = index > 0 ? source.charCodeAt(index - 1) : -1;
        const mayStartIdentifier =
            charCode === 100 ||
            charCode === 103 ||
            charCode === 108 ||
            charCode === 110 ||
            charCode === 115 ||
            charCode === 119 ||
            (previousCode === 63 && JAVASCRIPT_WHITESPACE.test(char));
        if (mayStartIdentifier) {
            const identifier = matchIdentifier(source, index, length);
            if (identifier) {
                emitRaw(index);
                result += identifier.replacement;
                index = identifier.end;
                copyIndex = index;
                previousToken = source[index - 1];
                continue;
            }
        }
        if (char === "/" && source[index + 1] === "*") {
            let blockCommentEnd = index + 2;
            while (blockCommentEnd < length) {
                if (source[blockCommentEnd] === "*" && source[blockCommentEnd + 1] === "/") {
                    blockCommentEnd += 2;
                    break;
                }
                blockCommentEnd++;
            }
            emitRaw(blockCommentEnd);
            index = blockCommentEnd;
            previousToken = "/";
            continue;
        }
        if (char === "/" && (EXPRESSION_CHARS.indexOf(previousToken) !== -1 || isAfterKeyword(index))) {
            let regexScanEnd = index + 1;
            let inCharClass = false;
            let regexEnd = -1;
            while (regexScanEnd < length) {
                let scanChar = source[regexScanEnd];
                if (scanChar === "\\" && regexScanEnd + 1 < length) {
                    regexScanEnd += 2;
                    continue;
                }
                if (scanChar === "\n") {
                    break;
                }
                if (scanChar === "[") {
                    inCharClass = true;
                } else if (scanChar === "]") {
                    inCharClass = false;
                } else if (scanChar === "/" && !inCharClass) {
                    regexEnd = regexScanEnd;
                    break;
                }
                regexScanEnd++;
            }
            if (regexEnd > 0) {
                let flagsEnd = regexEnd + 1;
                while (flagsEnd < length && "gimsuy".indexOf(source[flagsEnd]) !== -1) {
                    flagsEnd++;
                }
                let nextChar = source[flagsEnd];
                if (nextChar === undefined || /[\s)\],;:!&|?+\-*=<>}.]/.test(nextChar)) {
                    emitRaw(flagsEnd);
                    index = flagsEnd;
                    previousToken = "/";
                    continue;
                }
            }
        }
        if (char === "/" && source[index + 1] === "/") {
            let lineCommentEnd = index + 2;
            while (lineCommentEnd < length && source[lineCommentEnd] !== "\n") {
                lineCommentEnd++;
            }
            emitRaw(lineCommentEnd);
            index = lineCommentEnd;
            previousToken = "/";
            continue;
        }
        if (char === '"' || char === "'" || char === "`") {
            let quote = char;
            let stringEnd = index + 1;
            while (stringEnd < length) {
                let stringChar = source[stringEnd];
                if (stringChar === "\\" && stringEnd + 1 < length) {
                    stringEnd += 2;
                    continue;
                }
                if (quote === "`" && stringChar === "$" && source[stringEnd + 1] === "{") {
                    emitRaw(stringEnd + 2);
                    let braceDepth = 1;
                    let templateEnd = stringEnd + 2;
                    let exprStart = templateEnd;
                    while (templateEnd < length && braceDepth > 0) {
                        let exprChar = source[templateEnd];
                        if (exprChar === '"' || exprChar === "'" || exprChar === "`") {
                            let nestedQuote = exprChar;
                            for (templateEnd++; templateEnd < length; ) {
                                let nestedChar = source[templateEnd];
                                if (nestedChar === "\\") {
                                    templateEnd += 2;
                                    continue;
                                }
                                if (nestedQuote === "`" && nestedChar === "$" && source[templateEnd + 1] === "{") {
                                    let nestedBraceDepth = 1;
                                    let nestedEnd = templateEnd + 2;
                                    while (nestedEnd < length && nestedBraceDepth > 0) {
                                        let nestedTemplateChar = source[nestedEnd];
                                        if (nestedTemplateChar === "{") {
                                            nestedBraceDepth++;
                                        } else if (nestedTemplateChar === "}") {
                                            nestedBraceDepth--;
                                        }
                                        nestedEnd++;
                                    }
                                    templateEnd = nestedEnd;
                                    continue;
                                }
                                if (nestedChar === nestedQuote) {
                                    templateEnd++;
                                    break;
                                }
                                templateEnd++;
                            }
                            continue;
                        }
                        if (exprChar === "{") {
                            braceDepth++;
                        } else if (exprChar === "}" && (braceDepth--, braceDepth === 0)) {
                            break;
                        }
                        templateEnd++;
                    }
                    let exprEnd = templateEnd;
                    result += rewriteJavaScript(source.slice(exprStart, exprEnd));
                    copyIndex = exprEnd;
                    stringEnd = exprEnd;
                    continue;
                }
                if (stringChar === quote) {
                    stringEnd++;
                    break;
                }
                stringEnd++;
            }
            emitRaw(stringEnd);
            index = stringEnd;
            previousToken = ")";
            continue;
        }
        if (char !== " " && char !== "\t" && char !== "\n" && char !== "\r") {
            previousToken = char;
        }
        index++;
    }
    emitRaw(length);
    return result;
}
// Rewrite each URL candidate in a srcset value while preserving descriptors.
function rewriteSrcset(srcset, rewrite) {
    let isWhitespace = (char) => char === " " || char === "\t" || char === "\n" || char === "\r" || char === "\f";
    let length = srcset.length;
    let result = "";
    let index = 0;
    while (index < length) {
        let start = index;
        while (index < length && (isWhitespace(srcset[index]) || srcset[index] === ",")) {
            index++;
        }
        result += srcset.slice(start, index);
        if (index >= length) {
            break;
        }
        let tokenStart = index;
        while (index < length && !isWhitespace(srcset[index])) {
            index++;
        }
        let candidate = srcset.slice(tokenStart, index);
        let trailingCommas = "";
        while (candidate.endsWith(",")) {
            candidate = candidate.slice(0, -1);
            trailingCommas += ",";
        }
        result += rewrite(candidate) + trailingCommas;
        if (trailingCommas) {
            continue;
        }
        let commaStart = index;
        while (index < length && srcset[index] !== ",") {
            index++;
        }
        result += srcset.slice(commaStart, index);
    }
    return result;
}

function findCssStringEnd(source, startIndex, quote) {
    for (let index = startIndex; index < source.length; index++) {
        if (source[index] === "\\") {
            index++;
            continue;
        }
        if (source[index] === quote) {
            return index;
        }
    }
    return -1;
}

function isCssWhitespace(char) {
    return (
        char === " " ||
        char === "\t" ||
        char === "\n" ||
        char === "\r" ||
        char === "\f"
    );
}

function parseCssUrlFunction(source, matchIndex, matchEnd) {
    const openIndex = matchIndex + matchEnd.length - 1;
    let valueStart = openIndex + 1;
    while (valueStart < source.length && isCssWhitespace(source[valueStart])) {
        valueStart++;
    }
    const quote = source[valueStart] === '"' || source[valueStart] === "'"
        ? source[valueStart]
        : "";
    if (quote) {
        valueStart++;
        const closingQuote = findCssStringEnd(source, valueStart, quote);
        if (closingQuote === -1) {
            return null;
        }
        let cursor = closingQuote + 1;
        while (cursor < source.length && isCssWhitespace(source[cursor])) {
            cursor++;
        }
        if (source[cursor] !== ")") {
            return null;
        }
        return {
            end: cursor + 1,
            quote: quote,
            valueEnd: closingQuote,
            valueStart: valueStart
        };
    }
    let valueEnd = valueStart;
    while (
        valueEnd < source.length &&
        source[valueEnd] !== '"' &&
        source[valueEnd] !== "'" &&
        source[valueEnd] !== ")" &&
        !isCssWhitespace(source[valueEnd])
    ) {
        valueEnd++;
    }
    let cursor = valueEnd;
    while (cursor < source.length && isCssWhitespace(source[cursor])) {
        cursor++;
    }
    if (source[cursor] !== ")") {
        return null;
    }
    return {
        end: cursor + 1,
        quote: "",
        valueEnd: valueEnd,
        valueStart: valueStart
    };
}

function hasNormalizedFastUrlPath(value) {
    if (/[\\\u0080-\uffff^`{}<>"]/.test(value)) {
        return false;
    }
    const queryIndex = value.search(/[?#]/);
    const path = queryIndex === -1 ? value : value.slice(0, queryIndex);
    return !/(?:^|\/)\.{1,2}(?:\/|$)/.test(path);
}

// Avoid constructing a URL object for ordinary root-relative and ASCII
// absolute URLs. Complex candidates still use the platform URL parser so
// normalization and validation remain unchanged.
function rewriteSimpleProxyUrl(url, proxyUrlPrefix, baseProtocol, baseHost) {
    if (
        url.startsWith("/") &&
        !url.startsWith("//") &&
        hasNormalizedFastUrlPath(url)
    ) {
        return proxyUrlPrefix + baseProtocol + "/" + baseHost + url;
    }
    const absoluteMatch = /^(https?):\/\/([a-z0-9.-]+)(?::(\d{1,5}))?(.*)$/i.exec(url);
    if (
        !absoluteMatch ||
        !/^(?:[/?#]|$)/.test(absoluteMatch[4]) ||
        !hasNormalizedFastUrlPath(absoluteMatch[4])
    ) {
        return null;
    }
    const hostname = absoluteMatch[2].toLowerCase();
    const hostLabels = hostname.split(".");
    if (
        hostname.startsWith(".") ||
        hostname.endsWith(".") ||
        hostname.includes("..") ||
        /^(?:0x[0-9a-f]+|[0-9]+)(?:\.(?:0x[0-9a-f]+|[0-9]+)){0,3}$/i.test(hostname) ||
        /^(?:0x[0-9a-f]+|[0-9]+)$/i.test(hostLabels[hostLabels.length - 1]) ||
        hostLabels.some(
            (label) => !label || label.startsWith("-") || label.endsWith("-")
        )
    ) {
        return null;
    }
    const protocol = absoluteMatch[1].toLowerCase();
    let host = hostname;
    if (absoluteMatch[3]) {
        const port = Number(absoluteMatch[3]);
        if (port > 65535) {
            return null;
        }
        if (!((protocol === "http" && port === 80) || (protocol === "https" && port === 443))) {
            host += ":" + port;
        }
    }
    return proxyUrlPrefix + protocol + "/" + host + absoluteMatch[4];
}

// Stylesheet URLs do not have HTML attribute context. Scan URL functions and
// other quoted URL values once, without running HTML-only heuristics or regex
// passes over the complete stylesheet.
function rewriteCssUrls(
    body,
    {
        proxyRealHost,
        proxyRealProtocol,
        proxyUrlPrefix,
        baseUrl,
        tokenPrefix
    }
) {
    const source = String(body);
    const documentBaseUrl = baseUrl || proxyRealProtocol + "://" + proxyRealHost + "/";
    let baseProtocol = proxyRealProtocol;
    let baseHost = proxyRealHost;
    try {
        const parsedBaseUrl = new URL(documentBaseUrl);
        baseProtocol = parsedBaseUrl.protocol.slice(0, -1);
        baseHost = parsedBaseUrl.host;
    } catch {
        // URL parsing below will still attempt to resolve individual candidates.
    }
    const hasTokenPrefix =
        proxyUrlPrefix.endsWith(tokenPrefix) &&
        tokenPrefix.length > 0 &&
        proxyUrlPrefix.length > tokenPrefix.length
            ? proxyUrlPrefix.slice(0, -tokenPrefix.length)
            : "";
    const isAlreadyProxied = (url) =>
        url.startsWith("%23") ||
        url.startsWith(proxyUrlPrefix) ||
        url.startsWith(tokenPrefix) ||
        (hasTokenPrefix && url.startsWith(hasTokenPrefix));
    const resolveProxyUrl = (url) => {
        if (isAlreadyProxied(url)) {
            return url;
        }
        const simpleUrl = rewriteSimpleProxyUrl(
            url,
            proxyUrlPrefix,
            baseProtocol,
            baseHost
        );
        if (simpleUrl) {
            return simpleUrl;
        }
        const resolved = new URL(url, documentBaseUrl);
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
    };
    const rewriteCandidate = (candidate, allowRelative) => {
        if (!candidate) {
            return candidate;
        }
        const entityMatch =
            allowRelative && candidate[0] === "&"
                ? candidate.match(/^(&quot;|&#34;|&apos;|&#39;)/i)
                : null;
        let entityPrefix = "";
        let unwrappedCandidate = candidate;
        const isWrappedEntity =
            entityMatch &&
            candidate.length > entityMatch[1].length * 2 &&
            candidate
                .slice(-entityMatch[1].length)
                .toLowerCase() === entityMatch[1].toLowerCase();
        if (isWrappedEntity) {
            entityPrefix = entityMatch[1];
            unwrappedCandidate = candidate.slice(
                entityPrefix.length,
                candidate.length - entityPrefix.length
            );
        }
        if (
            (!allowRelative &&
                (/\s/.test(unwrappedCandidate) ||
                    !/^(?:https?:\/\/|\/)/i.test(unwrappedCandidate)))
        ) {
            return candidate;
        }
        try {
            const rewrittenUrl = resolveProxyUrl(unwrappedCandidate);
            return rewrittenUrl
                ? entityPrefix + rewrittenUrl + entityPrefix
                : candidate;
        } catch {
            return candidate;
        }
    };
    const tokenPattern = /(["'])|url\s*\(/g;
    let output = "";
    let copyIndex = 0;
    let tokenMatch;
    while ((tokenMatch = tokenPattern.exec(source)) !== null) {
        if (tokenMatch[1]) {
            const quoteIndex = tokenMatch.index;
            const closingQuote = findCssStringEnd(
                source,
                quoteIndex + 1,
                tokenMatch[1]
            );
            if (closingQuote === -1) {
                break;
            }
            const valueStart = quoteIndex + 1;
            const candidate = source.slice(valueStart, closingQuote);
            const rewritten = rewriteCandidate(candidate, false);
            if (rewritten !== candidate) {
                output += source.slice(copyIndex, valueStart) + rewritten;
                copyIndex = closingQuote;
            }
            tokenPattern.lastIndex = closingQuote + 1;
            continue;
        }
        const parsed = parseCssUrlFunction(
            source,
            tokenMatch.index,
            tokenMatch[0]
        );
        if (!parsed) {
            continue;
        }
        const candidate = source.slice(parsed.valueStart, parsed.valueEnd);
        const rewritten = rewriteCandidate(candidate, !parsed.quote);
        if (rewritten !== candidate) {
            output += source.slice(copyIndex, parsed.valueStart) + rewritten;
            copyIndex = parsed.valueEnd;
        }
        tokenPattern.lastIndex = parsed.end;
    }
    if (!output) {
        return source;
    }
    return output + source.slice(copyIndex);
}

function isUrlLikeImportSpecifier(value) {
    return /^(?:\.{1,2}\/|\/|[a-z][a-z0-9+.-]*:)/i.test(value);
}

function serializeInlineJson(value) {
    return JSON.stringify(value)
        .replace(/</g, "\\u003c")
        .replace(/\u2028/g, "\\u2028")
        .replace(/\u2029/g, "\\u2029");
}

function rewriteUrlWithResolver(resolveProxyUrl, value) {
    if (typeof value !== "string" || !value) {
        return value;
    }
    try {
        const rewritten = resolveProxyUrl(value);
        return typeof rewritten === "string" ? rewritten : value;
    } catch {
        return value;
    }
}

// Import maps resolve specifiers to URLs that the browser requests directly.
// Rewrite those values (and URL-like keys and scopes) so modules stay inside
// the proxy. Content integrity hashes no longer match after rewriting.
function rewriteImportMap(importMap, resolveProxyUrl) {
    if (!importMap || typeof importMap !== "object" || Array.isArray(importMap)) {
        return null;
    }
    let changed = false;
    const rewriteSpecifierMap = (specifierMap) => {
        if (!specifierMap || typeof specifierMap !== "object" || Array.isArray(specifierMap)) {
            return specifierMap;
        }
        const rewrittenMap = Object.create(null);
        for (const [specifier, target] of Object.entries(specifierMap)) {
            let nextSpecifier = specifier;
            let nextTarget = target;
            if (isUrlLikeImportSpecifier(specifier)) {
                const rewrittenSpecifier = rewriteUrlWithResolver(resolveProxyUrl, specifier);
                if (rewrittenSpecifier !== specifier) {
                    nextSpecifier = rewrittenSpecifier;
                    changed = true;
                }
            }
            if (typeof target === "string") {
                const rewrittenTarget = rewriteUrlWithResolver(resolveProxyUrl, target);
                if (rewrittenTarget !== target) {
                    nextTarget = rewrittenTarget;
                    changed = true;
                }
            }
            rewrittenMap[nextSpecifier] = nextTarget;
        }
        return rewrittenMap;
    };
    if (importMap.imports !== undefined) {
        importMap.imports = rewriteSpecifierMap(importMap.imports);
    }
    if (
        importMap.scopes !== undefined &&
        importMap.scopes &&
        typeof importMap.scopes === "object" &&
        !Array.isArray(importMap.scopes)
    ) {
        const rewrittenScopes = Object.create(null);
        for (const [scope, specifierMap] of Object.entries(importMap.scopes)) {
            let nextScope = scope;
            const rewrittenScope = rewriteUrlWithResolver(resolveProxyUrl, scope);
            if (rewrittenScope !== scope) {
                nextScope = rewrittenScope;
                changed = true;
            }
            rewrittenScopes[nextScope] = rewriteSpecifierMap(specifierMap);
        }
        importMap.scopes = rewrittenScopes;
    }
    if (Object.prototype.hasOwnProperty.call(importMap, "integrity")) {
        delete importMap.integrity;
        changed = true;
    }
    return changed ? importMap : null;
}

const SPECULATION_RULE_KEYS = [
    "prefetch",
    "prerender",
    "prefetch_with_subresources",
    "prerender_until_script"
];

// Speculation rules list URLs the browser may prefetch or prerender. Keep
// those requests in the proxy prefix as well.
function rewriteSpeculationRules(speculationRules, resolveProxyUrl) {
    if (
        !speculationRules ||
        typeof speculationRules !== "object" ||
        Array.isArray(speculationRules)
    ) {
        return null;
    }
    let changed = false;
    for (const key of SPECULATION_RULE_KEYS) {
        const rules = speculationRules[key];
        if (!Array.isArray(rules)) {
            continue;
        }
        for (const rule of rules) {
            if (!rule || typeof rule !== "object" || !Array.isArray(rule.urls)) {
                continue;
            }
            rule.urls = rule.urls.map((url) => {
                if (typeof url !== "string") {
                    return url;
                }
                const rewritten = rewriteUrlWithResolver(resolveProxyUrl, url);
                if (rewritten !== url) {
                    changed = true;
                }
                return rewritten;
            });
        }
    }
    return changed ? speculationRules : null;
}

function rewriteStructuredScripts(html, resolveProxyUrl) {
    if (!/<script\b/i.test(html)) {
        return html;
    }
    return html.replace(
        /(<script\b[^>]*>)([\s\S]*?)(<\/script\s*>)/gi,
        (match, openTag, body, closeTag) => {
            if (/(?:^|\s)src\s*=/i.test(openTag)) {
                return match;
            }
            const typeMatch = openTag.match(
                /(?:^|\s)type\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i
            );
            if (!typeMatch) {
                return match;
            }
            const type = (typeMatch[1] || typeMatch[2] || typeMatch[3] || "")
                .trim()
                .toLowerCase();
            if (type !== "importmap" && type !== "speculationrules") {
                return match;
            }
            let parsed;
            try {
                parsed = JSON.parse(body);
            } catch {
                return match;
            }
            const rewritten =
                type === "importmap"
                    ? rewriteImportMap(parsed, resolveProxyUrl)
                    : rewriteSpeculationRules(parsed, resolveProxyUrl);
            if (!rewritten) {
                return match;
            }
            return openTag + serializeInlineJson(rewritten) + closeTag;
        }
    );
}
// Rewrite URLs and identifiers in an HTML/JS/CSS body. The body is treated as
// untrusted text; regexes are intentionally conservative.
function rewriteInlineScript({
    body: body,
    proxy_real_host: proxyRealHost,
    proxy_real_protocol: proxyRealProtocol,
    proxy_url_prefix: proxyUrlPrefix,
    base_url: baseUrl = "",
    token_prefix: tokenPrefix = DEFAULT_TOKEN_PREFIX,
    content_kind: contentKind = "html",
    skipUrlRewrite = false,
    skipIdentifierRewrite = false
}) {
    if (contentKind === "css") {
        if (skipUrlRewrite) {
            return String(body);
        }
        return rewriteCssUrls(body, {
            proxyRealHost: proxyRealHost,
            proxyRealProtocol: proxyRealProtocol,
            proxyUrlPrefix: proxyUrlPrefix,
            baseUrl: baseUrl,
            tokenPrefix: tokenPrefix
        });
    }
    let result = String(body);
    const protectedDataUrls = [];
    const protectedJsonScripts = [];
    if (!skipUrlRewrite && contentKind === "html" && /<script\b/i.test(result)) {
        result = result.replace(
            /<script\b[^>]*\btype\s*=\s*["'](?:application|text)\/(?:ld\+)?json["'][^>]*>[\s\S]*?<\/script>/gi,
            (match) => {
                const token =
                    "__SITEPROXY_JSON_SCRIPT_" +
                    protectedJsonScripts.length +
                    "__";
                protectedJsonScripts.push(match);
                return token;
            }
        );
    }
    if (!skipUrlRewrite && contentKind === "html" && /data:/i.test(result)) {
        result = result.replace(/url\(\s*(["'])data:[\s\S]*?\1\s*\)/gi, (match) => {
            const token = "__SITEPROXY_DATA_URL_" + protectedDataUrls.length + "__";
            protectedDataUrls.push(match);
            return token;
        });
    }
    if (!skipIdentifierRewrite) {
        if (mayContainIdentifiers(result)) {
            result = rewriteJavaScript(result);
        }
    }
    if (!skipUrlRewrite) {
        if (contentKind === "html") {
            result = result.replace(/<script[^>]*>/gi, (scriptTag) =>
                scriptTag.replace(/\s+integrity\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/i, "")
            );
            result = result.replace(/<link[^>]*>/gi, (linkTag) =>
                linkTag.replace(/\s+integrity\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/i, "")
            );
        }
    }
    if (!skipUrlRewrite) {
        let documentBaseUrl =
            baseUrl || proxyRealProtocol + "://" + proxyRealHost + "/";
        let baseProtocol = proxyRealProtocol;
        let baseHost = proxyRealHost;
        try {
            const parsedDocumentBaseUrl = new URL(documentBaseUrl);
            baseProtocol = parsedDocumentBaseUrl.protocol.slice(0, -1);
            baseHost = parsedDocumentBaseUrl.host;
        } catch {
            // Keep the target protocol and host as the document URL fallback.
        }
        let resolveProxyUrl = (value) => {
            const targetValue = String(value);
            const simpleUrl = rewriteSimpleProxyUrl(
                targetValue,
                proxyUrlPrefix,
                baseProtocol,
                baseHost
            );
            if (simpleUrl) {
                return simpleUrl;
            }
            const resolved = new URL(targetValue, documentBaseUrl);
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
        };
        let rewriteUrlValue = (url) => {
            let hasTokenPrefix =
                proxyUrlPrefix.endsWith(tokenPrefix) &&
                tokenPrefix.length > 0 &&
                proxyUrlPrefix.length > tokenPrefix.length
                    ? proxyUrlPrefix.slice(0, -tokenPrefix.length)
                    : "";
            url = url.replace(/(url)\s*\(\s*([^)'\"\s]+)\s*\)/g, (match, quote, matchedUrl) => {
                let entityPrefix = "";
                let entityMatch = matchedUrl.match(/^(&quot;|&#34;|&apos;|&#39;)/i);
                let isWrappedEntity =
                    entityMatch &&
                    matchedUrl.length > entityMatch[1].length * 2 &&
                    matchedUrl.slice(-entityMatch[1].length).toLowerCase() === entityMatch[1].toLowerCase();
                if (isWrappedEntity) {
                    entityPrefix = entityMatch[1];
                    matchedUrl = matchedUrl.slice(entityPrefix.length, matchedUrl.length - entityPrefix.length);
                }
                let isAlreadyProxied =
                    matchedUrl.startsWith("data:") ||
                    matchedUrl.startsWith("%23") ||
                    matchedUrl.startsWith("#") ||
                    matchedUrl.startsWith(proxyUrlPrefix) ||
                    matchedUrl.startsWith(tokenPrefix) ||
                    (hasTokenPrefix && matchedUrl.startsWith(hasTokenPrefix));
                if (isAlreadyProxied) {
                    return match;
                }
                let normalizedUrl;
                try {
                    normalizedUrl = resolveProxyUrl(matchedUrl);
                } catch {
                    return match;
                }
                if (!normalizedUrl) {
                    return match;
                }
                return quote + "(" + entityPrefix + normalizedUrl + entityPrefix + ")";
            });
            function findClosingQuote(source, startIndex) {
                let cursor = startIndex - 1;
                let depth = 0;
                while (cursor >= 0 && source[cursor] === "\\") {
                    depth++;
                    cursor--;
                }
                if (
                    cursor >= 0 &&
                    source[cursor] === "/" &&
                    (source.substring(cursor + 1, startIndex).match(/\\/g) || []).length % 2 === 0
                ) {
                    let nextIndex = startIndex + 1;
                    let maxDepth = 100;
                    while (
                        nextIndex < source.length &&
                        nextIndex < startIndex + maxDepth &&
                        source[nextIndex] !== "/"
                    ) {
                        nextIndex++;
                    }
                    if (nextIndex < source.length && source[nextIndex] === "/") {
                        let afterIndex = nextIndex + 1;
                        while (afterIndex < source.length && /[gimsuy]/.test(source[afterIndex])) {
                            afterIndex++;
                        }
                        return true;
                    }
                }
                return false;
            }
            function findClosingParen(source, startIndex) {
                let depth = 0;
                for (let cursor = startIndex - 1; cursor >= Math.max(0, startIndex - 16384); cursor--) {
                    let char = source[cursor];
                    if (char === ")") {
                        depth++;
                    } else if (char === "(") {
                        if (depth === 0) {
                            let previous = cursor - 1;
                            while (previous >= 0 && /\s/.test(source[previous])) {
                                previous--;
                            }
                            if (previous >= 2 && source.substring(previous - 2, previous + 1).toLowerCase() === "url") {
                                let inner = source.substring(cursor + 1, startIndex);
                                if (/\bdata:/i.test(inner)) {
                                    return true;
                                }
                            }
                            return false;
                        }
                        depth--;
                    }
                }
                return false;
            }
            const staticUrlAttributes = new Set([
                "src",
                "href",
                "action",
                "poster",
                "cite",
                "manifest",
                "data-src",
                "data-url",
                "srcset",
                "imagesrcset",
                "style"
            ]);
            function isInsideDynamicAttribute(source, endIndex) {
                const tagStart = source.lastIndexOf("<", endIndex);
                if (tagStart === -1) {
                    return false;
                }
                const tagEnd = source.lastIndexOf(">", endIndex);
                if (tagStart < tagEnd) {
                    return false;
                }
                const fragment = source.slice(tagStart, endIndex);
                const attributePattern = /(?:^|\s)([^\s=<>]+)\s*=/g;
                let attributeName = "";
                let attributeMatch;
                while ((attributeMatch = attributePattern.exec(fragment)) !== null) {
                    attributeName = attributeMatch[1];
                }
                if (!attributeName) {
                    return false;
                }
                if (/[:\[]/.test(attributeName) || /^[@(]/.test(attributeName)) {
                    return true;
                }
                return !staticUrlAttributes.has(attributeName.toLowerCase());
            }
            let rewriteUrl = (targetUrl) => {
                if (!targetUrl) {
                    return targetUrl;
                }
                let isAlreadyProxied =
                    targetUrl.startsWith("%23") ||
                    targetUrl.startsWith(proxyUrlPrefix) ||
                    targetUrl.startsWith(tokenPrefix) ||
                    (hasTokenPrefix && targetUrl.startsWith(hasTokenPrefix));
                if (isAlreadyProxied) {
                    return targetUrl;
                }
                try {
                    return resolveProxyUrl(targetUrl) || targetUrl;
                } catch {
                    return targetUrl;
                }
            };
            // Consume static URL attributes in the same pass as generic quoted
            // URLs. This avoids matching every rewritten attribute a second time.
            let htmlUrlPattern =
                /(?<![-\w:\[])(srcset|imagesrcset)\s*=\s*(["'])([^"']*)\2|(?<![-\w:\[])(src|href|action|data-src|data-url|poster|cite|manifest)\s*=\s*(["']?)([^"'\s>]+)\5|(["'])((?:https?:\/\/|\/)[^'"\s]*)\7/gi;
            url = url.replace(
                htmlUrlPattern,
                (
                    match,
                    srcsetName,
                    srcsetQuote,
                    srcsetValue,
                    attrName,
                    attrQuote,
                    attrValue,
                    quote,
                    candidateUrl,
                    offset,
                    source
                ) => {
                    if (srcsetName) {
                        return (
                            srcsetName +
                            "=" +
                            srcsetQuote +
                            rewriteSrcset(srcsetValue, rewriteUrl) +
                            srcsetQuote
                        );
                    }
                    if (attrName) {
                        const rewrittenUrl = rewriteUrl(attrValue);
                        return rewrittenUrl === attrValue
                            ? match
                            : attrName + "=" + attrQuote + rewrittenUrl + attrQuote;
                    }
                    if (!candidateUrl) {
                        return match;
                    }
                    const isAlreadyProxied =
                        candidateUrl.startsWith("%23") ||
                        candidateUrl.startsWith(proxyUrlPrefix) ||
                        candidateUrl.startsWith(tokenPrefix) ||
                        (hasTokenPrefix && candidateUrl.startsWith(hasTokenPrefix));
                    if (isAlreadyProxied) {
                        return match;
                    }
                    const preceding = source.slice(Math.max(0, offset - 80), offset);
                    if (/\bxmlns(?::[a-z0-9_-]+)?\s*=\s*$/i.test(preceding)) {
                        return match;
                    }
                    if (isInsideDynamicAttribute(source, offset)) {
                        return match;
                    }
                    if (findClosingQuote(source, offset) || findClosingParen(source, offset)) {
                        return match;
                    }
                    let rewrittenUrl;
                    try {
                        rewrittenUrl = resolveProxyUrl(candidateUrl);
                    } catch {
                        return match;
                    }
                    return rewrittenUrl ? quote + rewrittenUrl + quote : match;
                }
            );
            return url;
        };
        if (result.includes("<script") || result.includes("<SCRIPT")) {
            result = rewriteStructuredScripts(result, resolveProxyUrl);
            let scriptPattern = /(<script[^>]*>)([\s\S]*?)(<\/script>)/gi;
            let output = "";
            let lastIndex = 0;
            let scriptMatch;
            while ((scriptMatch = scriptPattern.exec(result)) !== null) {
                let beforeScript = result.substring(lastIndex, scriptMatch.index);
                output += rewriteUrlValue(beforeScript);
                let openTag = scriptMatch[1];
                let scriptContent = scriptMatch[2];
                let closeTag = scriptMatch[3];
                output += rewriteUrlValue(openTag) + scriptContent + closeTag;
                lastIndex = scriptMatch.index + scriptMatch[0].length;
            }
            let rest = result.substring(lastIndex);
            output += rewriteUrlValue(rest);
            result = output;
        } else {
            result = rewriteUrlValue(result);
        }
    }
    if (protectedDataUrls.length > 0 || protectedJsonScripts.length > 0) {
        result = result.replace(
            /__SITEPROXY_(DATA_URL|JSON_SCRIPT)_(\d+)__/g,
            (match, kind, index) => {
                const protectedValues =
                    kind === "DATA_URL" ? protectedDataUrls : protectedJsonScripts;
                return protectedValues[Number(index)] ?? match;
            }
        );
    }
    return result;
}

export { rewriteInlineScript };

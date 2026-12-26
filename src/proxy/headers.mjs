/**
 * Response-header policy for SiteProxy's own responses and shell pages.
 * Target-issued policy and transport headers must not act on the proxy origin.
 */

import { getConfig, normalizeTokenPrefix } from "../config.mjs";
import { isScramjetShellPath } from "../routes/paths.mjs";

const UNSAFE_RESPONSE_HEADERS = [
    "content-security-policy",
    "content-security-policy-report-only",
    "cross-origin-resource-policy",
    "x-frame-options",
    "strict-transport-security",
    "clear-site-data",
    "link",
    "report-to",
    "reporting-endpoints",
    "nel",
    "alt-svc",
    "expect-ct",
    "public-key-pins",
    "public-key-pins-report-only",
    "accept-ch",
    "critical-ch",
    "origin-agent-cluster",
    "set-login",
    "service-worker-allowed",
    "speculation-rules",
    "www-authenticate",
    "authentication-info",
    "permissions-policy",
    "timing-allow-origin",
    "content-location",
    "referrer-policy"
];

const HOP_BY_HOP_HEADERS = new Set([
    "connection",
    "keep-alive",
    "proxy-authenticate",
    "proxy-authorization",
    "proxy-connection",
    "te",
    "trailer",
    "transfer-encoding",
    "upgrade"
]);

export function isHopByHopHeaderName(name) {
    return HOP_BY_HOP_HEADERS.has(String(name).toLowerCase());
}

// Connection is a comma-separated list of additional hop-by-hop fields. Do not
// let an upstream message name a protected end-to-end field and remove it.
const PROTECTED_END_TO_END_HEADERS = new Set([
    "accept",
    "accept-encoding",
    "accept-language",
    "accept-ranges",
    "authorization",
    "cache-control",
    "content-encoding",
    "content-language",
    "content-length",
    "content-location",
    "content-range",
    "content-type",
    "cookie",
    "date",
    "etag",
    "expect",
    "expires",
    "host",
    "if-match",
    "if-modified-since",
    "if-none-match",
    "if-range",
    "if-unmodified-since",
    "last-modified",
    "location",
    "max-forwards",
    "origin",
    "pragma",
    "range",
    "referer",
    "retry-after",
    "server",
    "set-cookie",
    "user-agent",
    "vary"
]);

const HEADER_NAME_PATTERN = /^[!#$%&'*+\-.^_`|~0-9a-z]+$/;

export function connectionHopByHopHeaderNames(headers) {
    const names = new Set(HOP_BY_HOP_HEADERS);
    const connection = headers?.get?.("connection") || "";
    for (const rawToken of connection.split(",")) {
        const token = rawToken.trim().toLowerCase();
        if (
            !token ||
            !HEADER_NAME_PATTERN.test(token) ||
            HOP_BY_HOP_HEADERS.has(token) ||
            PROTECTED_END_TO_END_HEADERS.has(token)
        ) {
            continue;
        }
        names.add(token);
    }
    return names;
}

export function stripHopByHopHeaders(headers) {
    if (!headers) {
        return;
    }
    for (const name of connectionHopByHopHeaderNames(headers)) {
        headers.delete(name);
    }
}

export function sanitizeResponseHeaders(headers) {
    if (!headers) {
        return;
    }
    for (const name of UNSAFE_RESPONSE_HEADERS) {
        headers.delete(name);
    }
}

export function isSiteProxyOwnPath(pathname, config = getConfig()) {
    const tokenPrefix = normalizeTokenPrefix(config.token_prefix);
    return (
        pathname === tokenPrefix ||
        pathname === tokenPrefix.slice(0, -1) ||
        pathname === tokenPrefix + "sw.js" ||
        pathname.startsWith(tokenPrefix + "scramjet/") ||
        isScramjetShellPath(pathname, tokenPrefix)
    );
}

export function applyOwnPageHeaders(headers) {
    headers.set("Content-Security-Policy", "frame-ancestors 'self'");
    headers.set("X-Content-Type-Options", "nosniff");
    headers.set("Referrer-Policy", "same-origin");
    if (!headers.has("Cache-Control")) {
        headers.set("Cache-Control", "no-store");
    }
}

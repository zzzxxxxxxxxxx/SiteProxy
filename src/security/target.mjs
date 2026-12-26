/**
 * Target validation.
 *
 * workerd's public-only outbound network (and Cloudflare Workers' platform
 * egress policy) is the primary SSRF boundary. These checks reject private
 * literals and local names before a request is attempted.
 */

const BLOCKED_HOST_SUFFIXES = [
    "localhost",
    "local",
    "internal",
    "localdomain",
    "lan",
    "home.arpa"
];

function normalizeHostname(hostname) {
    return String(hostname || "")
        .trim()
        .toLowerCase()
        .replace(/^\[|\]$/g, "")
        .replace(/\.+$/, "");
}

function parseIpv4(hostname) {
    const parts = normalizeHostname(hostname).split(".");
    if (parts.length !== 4) {
        return null;
    }
    const octets = parts.map((part) => Number(part));
    if (octets.some((octet) => !Number.isInteger(octet) || octet < 0 || octet > 255)) {
        return null;
    }
    return octets;
}

function isBlockedIpv4(hostname) {
    const octets = parseIpv4(hostname);
    if (!octets) {
        return false;
    }
    const [a, b, c] = octets;
    return (
        a === 0 ||
        a === 10 ||
        a === 127 ||
        (a === 100 && b >= 64 && b <= 127) ||
        (a === 169 && b === 254) ||
        (a === 172 && b >= 16 && b <= 31) ||
        (a === 192 && b === 0 && (c === 0 || c === 2)) ||
        (a === 192 && b === 88 && c === 99) ||
        (a === 192 && b === 168) ||
        (a === 198 && (b === 18 || b === 19)) ||
        (a === 198 && b === 51 && c === 100) ||
        (a === 203 && b === 0 && c === 113) ||
        a >= 224
    );
}

function parseIpv6(hostname) {
    let text = normalizeHostname(hostname);
    if (!text.includes(":") || text.includes("%")) {
        return null;
    }
    if (text.includes(".")) {
        const lastColon = text.lastIndexOf(":");
        if (lastColon === -1) {
            return null;
        }
        const octets = parseIpv4(text.slice(lastColon + 1));
        if (!octets) {
            return null;
        }
        const high = ((octets[0] << 8) | octets[1]).toString(16);
        const low = ((octets[2] << 8) | octets[3]).toString(16);
        text = text.slice(0, lastColon + 1) + high + ":" + low;
    }
    const doubleColon = text.indexOf("::");
    if (doubleColon !== text.lastIndexOf("::")) {
        return null;
    }
    let head;
    let tail = [];
    if (doubleColon === -1) {
        head = text.split(":");
        if (head.length !== 8) {
            return null;
        }
    } else {
        head = doubleColon === 0 ? [] : text.slice(0, doubleColon).split(":");
        tail = doubleColon + 2 === text.length ? [] : text.slice(doubleColon + 2).split(":");
        if (head.length + tail.length > 7) {
            return null;
        }
    }
    const groups = [];
    for (const part of head) {
        if (!/^[0-9a-f]{1,4}$/.test(part)) {
            return null;
        }
        groups.push(Number.parseInt(part, 16));
    }
    if (doubleColon !== -1) {
        for (let index = head.length + tail.length; index < 8; index++) {
            groups.push(0);
        }
    }
    for (const part of tail) {
        if (!/^[0-9a-f]{1,4}$/.test(part)) {
            return null;
        }
        groups.push(Number.parseInt(part, 16));
    }
    return groups.length === 8 ? groups : null;
}

function ipv4FromGroups(high, low) {
    return [high >> 8, high & 255, low >> 8, low & 255].join(".");
}

function isBlockedIpv6(hostname) {
    const normalized = normalizeHostname(hostname);
    if (!normalized.includes(":")) {
        return false;
    }
    if (normalized.includes("%")) {
        return true;
    }
    const groups = parseIpv6(normalized);
    if (!groups) {
        return true;
    }
    const [g0, g1, g2, g3, g4, g5, g6, g7] = groups;
    // IPv4-compatible ::/96 (including :: and ::1).
    if (g0 === 0 && g1 === 0 && g2 === 0 && g3 === 0 && g4 === 0 && g5 === 0) {
        return true;
    }
    // IPv4-mapped ::ffff:a.b.c.d.
    if (g0 === 0 && g1 === 0 && g2 === 0 && g3 === 0 && g4 === 0 && g5 === 0xffff) {
        return isBlockedIpv4(ipv4FromGroups(g6, g7));
    }
    // IPv4-translated ::ffff:0:a.b.c.d.
    if (g0 === 0 && g1 === 0 && g2 === 0 && g3 === 0 && g4 === 0xffff && g5 === 0) {
        return isBlockedIpv4(ipv4FromGroups(g6, g7));
    }
    // NAT64 well-known and local-use prefixes.
    if (g0 === 0x64 && g1 === 0xff9b) {
        return true;
    }
    // 6to4 embeds the IPv4 target in groups 1 and 2.
    if (g0 === 0x2002) {
        return isBlockedIpv4(ipv4FromGroups(g1, g2));
    }
    // Teredo, documentation, and discard-only ranges.
    if (g0 === 0x2001 && g1 === 0) {
        return true;
    }
    if (g0 === 0x2001 && g1 === 0x0db8) {
        return true;
    }
    if (g0 === 0x0100 && g1 === 0 && g2 === 0 && g3 === 0) {
        return true;
    }
    // ULA fc00::/7, link-local fe80::/10, and multicast ff00::/8.
    return (
        (g0 & 0xfe00) === 0xfc00 ||
        (g0 & 0xffc0) === 0xfe80 ||
        (g0 & 0xff00) === 0xff00
    );
}

export function isBlockedIpAddress(hostname) {
    return isBlockedIpv4(hostname) || isBlockedIpv6(hostname);
}

export function isBlockedTargetHostname(hostname, proxyUrl = "") {
    const normalized = normalizeHostname(hostname);
    if (!normalized) {
        return true;
    }
    if (isBlockedIpAddress(normalized)) {
        return true;
    }
    if (BLOCKED_HOST_SUFFIXES.some((suffix) => normalized === suffix || normalized.endsWith("." + suffix))) {
        return true;
    }
    if (proxyUrl) {
        try {
            if (normalized === normalizeHostname(new URL(proxyUrl).hostname)) {
                return true;
            }
        } catch {
            // Invalid proxy configuration is handled by the application.
        }
    }
    return false;
}

export class BlockedTargetError extends Error {
    constructor(message = "Target address is not allowed") {
        super(message);
        this.name = "BlockedTargetError";
        this.status = 403;
    }
}

export async function validateTargetUrl(input, { proxyUrl = "" } = {}) {
    let target;
    try {
        target = input instanceof URL ? new URL(input.href) : new URL(String(input));
    } catch {
        throw new BlockedTargetError("Invalid target URL");
    }
    if (target.protocol !== "http:" && target.protocol !== "https:") {
        throw new BlockedTargetError("Only HTTP and HTTPS targets are allowed");
    }
    if (target.username || target.password) {
        throw new BlockedTargetError("Target URLs may not contain credentials");
    }
    if (isBlockedTargetHostname(target.hostname, proxyUrl)) {
        throw new BlockedTargetError();
    }
    return target;
}

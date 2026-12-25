/**
 * HLS and DASH manifest rewriting.
 */

export const MAX_MANIFEST_BYTES = 2 * 1024 * 1024;

export function isHlsManifest(contentType, pathname) {
    return /mpegurl/i.test(String(contentType || "")) || /\.m3u8$/i.test(String(pathname || ""));
}

export function isDashManifest(contentType, pathname) {
    return /dash\+xml/i.test(String(contentType || "")) || /\.mpd$/i.test(String(pathname || ""));
}

export function isWebManifest(contentType, pathname) {
    return /application\/manifest\+json/i.test(String(contentType || "")) || /\.webmanifest$/i.test(String(pathname || ""));
}

function proxifyManifestUrl(value, baseUrl, proxyPrefix) {
    const trimmed = String(value || "").trim();
    if (!trimmed || /^(data|blob):/i.test(trimmed) || trimmed.startsWith("#")) {
        return value;
    }
    if (!/^(https?:)?\/\//i.test(trimmed) && !trimmed.startsWith("/")) {
        return value;
    }
    let absolute;
    try {
        absolute = new URL(trimmed, baseUrl);
    } catch {
        return value;
    }
    if (absolute.protocol !== "http:" && absolute.protocol !== "https:") {
        return value;
    }
    if (absolute.href.startsWith(proxyPrefix)) {
        return value;
    }
    return proxyPrefix + absolute.protocol.slice(0, -1) + "/" + absolute.host + absolute.pathname + absolute.search + absolute.hash;
}

export function rewriteHlsManifest(text, baseUrl, proxyPrefix) {
    return String(text)
        .split(/\r?\n/)
        .map((line) => {
            if (!line) {
                return line;
            }
            if (line.startsWith("#")) {
                return line.replace(/URI="([^"]*)"/g, (_match, url) => {
                    return 'URI="' + proxifyManifestUrl(url, baseUrl, proxyPrefix) + '"';
                });
            }
            return proxifyManifestUrl(line, baseUrl, proxyPrefix);
        })
        .join("\n");
}

export function rewriteDashManifest(text, baseUrl, proxyPrefix) {
    return String(text)
        .replace(/(<BaseURL\b[^>]*>)([^<]*)(<\/BaseURL>)/g, (_match, open, url, close) => {
            return open + proxifyManifestUrl(url, baseUrl, proxyPrefix) + close;
        })
        .replace(/\b(media|initialization|sourceURL|index)="([^"]*)"/g, (_match, attribute, url) => {
            return attribute + '="' + proxifyManifestUrl(url, baseUrl, proxyPrefix) + '"';
        });
}

function rewriteWebManifestEntries(entries, urlField, rewriteUrl) {
    if (!Array.isArray(entries)) {
        return;
    }
    for (const entry of entries) {
        if (entry && typeof entry === "object" && !Array.isArray(entry)) {
            if (typeof entry[urlField] === "string") {
                entry[urlField] = rewriteUrl(entry[urlField]);
            }
        }
    }
}

export function rewriteWebManifest(text, baseUrl, proxyPrefix) {
    const source = String(text);
    let manifest;
    try {
        manifest = JSON.parse(source);
    } catch {
        return source;
    }
    if (!manifest || typeof manifest !== "object" || Array.isArray(manifest)) {
        return source;
    }
    let changed = false;
    const rewriteUrl = (value) => {
        const rewritten = proxifyManifestUrl(value, baseUrl, proxyPrefix);
        if (rewritten !== value) {
            changed = true;
        }
        return rewritten;
    };
    for (const field of ["start_url", "scope", "id"]) {
        if (typeof manifest[field] === "string") {
            manifest[field] = rewriteUrl(manifest[field]);
        }
    }
    rewriteWebManifestEntries(manifest.icons, "src", rewriteUrl);
    rewriteWebManifestEntries(manifest.screenshots, "src", rewriteUrl);
    rewriteWebManifestEntries(manifest.shortcuts, "url", rewriteUrl);
    if (Array.isArray(manifest.shortcuts)) {
        for (const shortcut of manifest.shortcuts) {
            if (shortcut && typeof shortcut === "object") {
                rewriteWebManifestEntries(shortcut.icons, "src", rewriteUrl);
            }
        }
    }
    rewriteWebManifestEntries(manifest.file_handlers, "action", rewriteUrl);
    if (Array.isArray(manifest.file_handlers)) {
        for (const handler of manifest.file_handlers) {
            if (handler && typeof handler === "object") {
                rewriteWebManifestEntries(handler.icons, "src", rewriteUrl);
            }
        }
    }
    rewriteWebManifestEntries(manifest.protocol_handlers, "url", rewriteUrl);
    rewriteWebManifestEntries(manifest.related_applications, "url", rewriteUrl);
    rewriteWebManifestEntries(manifest.scope_extensions, "origin", rewriteUrl);
    if (manifest.note_taking && typeof manifest.note_taking === "object") {
        if (typeof manifest.note_taking.new_note_url === "string") {
            manifest.note_taking.new_note_url = rewriteUrl(manifest.note_taking.new_note_url);
        }
    }
    if (manifest.share_target && typeof manifest.share_target === "object") {
        if (typeof manifest.share_target.action === "string") {
            manifest.share_target.action = rewriteUrl(manifest.share_target.action);
        }
    }
    return changed ? JSON.stringify(manifest) : source;
}

/**
 * Worker-side HTTP transport for the Scramjet service-worker proxy.
 *
 * The shell page sends an envelope containing request metadata and the raw
 * request body. The Worker validates the target, performs the upstream fetch,
 * and returns a streamed envelope with the upstream response metadata and body.
 * Target cookies stay in the response metadata so Scramjet's CookieJar can
 * consume them instead of the browser storing them on the proxy origin.
 */

import { validateTargetUrl } from "../security/target.mjs";
import {
    connectionHopByHopHeaderNames,
    sanitizeResponseHeaders,
    stripHopByHopHeaders
} from "./headers.mjs";

export const TRANSPORT_PATH_SUFFIX = "__siteproxy/transport";
export const TRANSPORT_REQUEST_HEADER = "x-siteproxy-transport";

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();


function isZlibWrappedDeflate(bytes) {
    return (
        bytes.length >= 2 &&
        (bytes[0] & 0x0f) === 8 &&
        (bytes[0] >> 4) <= 7 &&
        (((bytes[0] << 8) | bytes[1]) % 31) === 0
    );
}

function streamWithPrefix(prefixChunks, reader) {
    let index = 0;
    return new ReadableStream({
        async pull(controller) {
            if (index < prefixChunks.length) {
                controller.enqueue(prefixChunks[index]);
                index += 1;
                return;
            }
            const result = await reader.read();
            if (result.done) {
                controller.close();
            } else {
                controller.enqueue(result.value);
            }
        },
        cancel(reason) {
            return reader.cancel(reason);
        }
    });
}

async function decodeDeflateStream(stream, format) {
    const reader = stream.getReader();
    const prefix = [];
    let prefixLength = 0;
    while (prefixLength < 2) {
        const result = await reader.read();
        if (result.done) {
            break;
        }
        const chunk = result.value instanceof Uint8Array ? result.value : new Uint8Array(result.value);
        prefix.push(chunk);
        prefixLength += chunk.byteLength;
    }
    let decodeFormat = format;
    if (format === "deflate") {
        const header = new Uint8Array(Math.min(2, prefixLength));
        let offset = 0;
        for (const chunk of prefix) {
            const remaining = header.length - offset;
            if (remaining <= 0) {
                break;
            }
            header.set(chunk.subarray(0, remaining), offset);
            offset += Math.min(chunk.byteLength, remaining);
        }
        decodeFormat = isZlibWrappedDeflate(header) ? "deflate" : "deflate-raw";
    }
    return streamWithPrefix(prefix, reader).pipeThrough(new DecompressionStream(decodeFormat));
}

function encodeMetadata(metadata) {
    const bytes = textEncoder.encode(JSON.stringify(metadata));
    const prefix = new Uint8Array(4 + bytes.length);
    new DataView(prefix.buffer).setUint32(0, bytes.length, false);
    prefix.set(bytes, 4);
    return prefix;
}

function envelopeResponse(metadata, body) {
    const prefix = encodeMetadata(metadata);
    let pendingBody = body || null;
    let reader = null;
    let prefixSent = false;
    const stream = new ReadableStream({
        async pull(controller) {
            if (!prefixSent) {
                prefixSent = true;
                controller.enqueue(prefix);
                return;
            }
            if (!pendingBody) {
                controller.close();
                return;
            }
            if (typeof pendingBody.getReader === "function") {
                if (!reader) {
                    reader = pendingBody.getReader();
                }
                try {
                    const result = await reader.read();
                    if (result.done) {
                        controller.close();
                    } else {
                        controller.enqueue(result.value);
                    }
                } catch (error) {
                    controller.error(error);
                }
                return;
            }
            const bytes = pendingBody;
            pendingBody = null;
            controller.enqueue(bytes);
            controller.close();
        },
        cancel(reason) {
            if (reader) {
                return reader.cancel(reason);
            }
            if (pendingBody && typeof pendingBody.cancel === "function") {
                return pendingBody.cancel(reason);
            }
            return undefined;
        }
    });
    return new Response(stream, {
        status: 200,
        headers: {
            "Content-Type": "application/octet-stream",
            "Cache-Control": "no-store"
        }
    });
}

function errorEnvelope(status, message) {
    const body = textEncoder.encode(message);
    return envelopeResponse({
        status,
        statusText: "",
        headers: [["content-type", "text/plain; charset=utf-8"]]
    }, body);
}

function contentEncodings(headers) {
    return String(headers.get("content-encoding") || "")
        .split(",")
        .map((value) => value.trim().toLowerCase())
        .filter(Boolean);
}

function responseBodyDecoder(encodings) {
    if (encodings.length === 0) {
        return { kind: "identity" };
    }
    if (encodings.every((value) => value === "gzip" || value === "x-gzip" || value === "br")) {
        return { kind: "runtime" };
    }
    if (encodings.length === 1) {
        const encoding = encodings[0];
        if (encoding === "identity") {
            return { kind: "identity" };
        }
        if (encoding === "deflate" || encoding === "deflate-raw" || encoding === "zstd") {
            try {
                new DecompressionStream(encoding);
                return { kind: "decode", format: encoding };
            } catch {
                // The runtime does not support this encoding.
            }
        }
    }
    return { kind: "unsupported", encoding: encodings.join(", ") };
}

function responseRawHeaders(headers, { dropContentEncoding = false, setCookieValues = null } = {}) {
    const connectionTokens = connectionHopByHopHeaderNames(headers);
    const pairs = [];
    if (!Array.isArray(setCookieValues)) {
        setCookieValues = [];
        if (typeof headers.getSetCookie === "function") {
            setCookieValues = headers.getSetCookie();
        }
    }
    for (const cookie of setCookieValues) {
        pairs.push(["set-cookie", cookie]);
    }
    headers.forEach((value, name) => {
        const lower = name.toLowerCase();
        if (lower === "set-cookie" && setCookieValues.length > 0) {
            return;
        }
        if (connectionTokens.has(lower)) {
            return;
        }
        if (lower === "content-length") {
            return;
        }
        if (lower === "content-encoding" && dropContentEncoding) {
            return;
        }
        pairs.push([name, value]);
    });
    return pairs;
}

async function readRequestBody(request) {
    if (!request.body) {
        return new Uint8Array(0);
    }
    return new Uint8Array(await request.arrayBuffer());
}

function buildUpstreamHeaders(rawHeaders) {
    const headers = new Headers();
    if (Array.isArray(rawHeaders)) {
        for (const pair of rawHeaders) {
            if (!Array.isArray(pair) || pair.length < 2) {
                continue;
            }
            const name = String(pair[0]);
            const value = String(pair[1]);
            try {
                headers.append(name, value);
            } catch {
                // Ignore malformed headers rather than failing the whole request.
            }
        }
    }
    stripHopByHopHeaders(headers);
    headers.delete("host");
    headers.delete("content-length");
    headers.delete("accept-encoding");
    headers.set("Accept-Encoding", "identity");
    return headers;
}

function parseRequestEnvelope(bytes) {
    if (bytes.length < 4) {
        throw new Error("Transport envelope is too short");
    }
    const metadataLength = new DataView(bytes.buffer, bytes.byteOffset, 4).getUint32(0, false);
    if (
        metadataLength === 0 ||
        metadataLength > bytes.length - 4
    ) {
        throw new Error("Transport envelope has invalid metadata length");
    }
    const metadataBytes = bytes.subarray(4, 4 + metadataLength);
    let metadata;
    try {
        metadata = JSON.parse(textDecoder.decode(metadataBytes));
    } catch (error) {
        throw new Error("Transport envelope has invalid metadata: " + error.message);
    }
    if (!metadata || typeof metadata !== "object" || typeof metadata.url !== "string") {
        throw new Error("Transport envelope is missing the target URL");
    }
    return {
        metadata,
        body: bytes.subarray(4 + metadataLength)
    };
}

export async function handleScramjetTransport(request, { proxyUrl = "" } = {}) {
    if (request.method !== "POST") {
        return new Response("Method Not Allowed", { status: 405 });
    }
    if (request.headers.get(TRANSPORT_REQUEST_HEADER) !== "1") {
        return new Response("Forbidden", { status: 403 });
    }
    let parsed;
    try {
        parsed = parseRequestEnvelope(await readRequestBody(request));
    } catch (error) {
        return errorEnvelope(400, error.message);
    }
    const { metadata, body } = parsed;
    let target;
    try {
        target = await validateTargetUrl(metadata.url, { proxyUrl });
    } catch (error) {
        return errorEnvelope(error.status || 403, error.message || "Target address is not allowed");
    }
    const method = String(metadata.method || "GET").toUpperCase();
    const headers = buildUpstreamHeaders(metadata.headers);
    const methodAllowsBody = method !== "GET" && method !== "HEAD";
    let upstream;
    try {
        upstream = await fetch(target.href, {
            method,
            headers,
            body: metadata.hasBody && methodAllowsBody ? body : undefined,
            redirect: "manual"
        });
    } catch (error) {
        console.error("Scramjet transport upstream request failed for " + target.href + ":", error);
        return errorEnvelope(502, "Upstream request failed");
    }
    const decoder = responseBodyDecoder(contentEncodings(upstream.headers));
    if (decoder.kind === "unsupported") {
        try {
            await upstream.body?.cancel();
        } catch {}
        return errorEnvelope(502, "Unsupported upstream response encoding: " + decoder.encoding);
    }
    const setCookieValues = typeof upstream.headers.getSetCookie === "function"
        ? upstream.headers.getSetCookie()
        : null;
    let responseBody = upstream.body;
    if (decoder.kind === "decode" && responseBody) {
        try {
            if (decoder.format === "deflate" || decoder.format === "deflate-raw") {
                responseBody = await decodeDeflateStream(responseBody, decoder.format);
            } else {
                responseBody = responseBody.pipeThrough(new DecompressionStream(decoder.format));
            }
        } catch (error) {
            try {
                await responseBody.cancel();
            } catch {}
            return errorEnvelope(502, "Unable to decode upstream response: " + error.message);
        }
    }
    // Fetch response headers are immutable in workerd; sanitize a copy and
    // carry the original Set-Cookie values over separately.
    const sanitizedHeaders = new Headers(upstream.headers);
    sanitizeResponseHeaders(sanitizedHeaders);
    return envelopeResponse({
        status: upstream.status,
        statusText: upstream.statusText || "",
        headers: responseRawHeaders(sanitizedHeaders, {
            dropContentEncoding: decoder.kind !== "identity",
            setCookieValues
        })
    }, responseBody);
}

/*
 * SiteProxy transport for Scramjet.
 *
 * The shell page runs Scramjet in an iframe. Network requests from the
 * Service Worker arrive here as ordinary ProxyTransport calls; this class
 * frames them for the Worker transport endpoint and unwraps the response
 * envelope back into a ReadableStream.
 */
(function () {
    "use strict";

    const isWorker = typeof window === "undefined";
    const globalObject = isWorker ? self : window;
    // Worker scripts run the transport before Scramjet hooks the worker's
    // fetch and WebSocket, so keep native references there. In a window the
    // shell does not load Scramjet's client hooks, so the globals stay native.
    const workerFetch = isWorker ? globalObject.fetch.bind(globalObject) : null;
    const workerWebSocket = isWorker ? globalObject.WebSocket : null;
    const TRANSPORT_HEADER = "x-siteproxy-transport";
    const MAX_METADATA_BYTES = 4 * 1024 * 1024;
    const textEncoder = new TextEncoder();
    const textDecoder = new TextDecoder();

    function acceptLanguageValue() {
        const languages = [];
        if (typeof navigator !== "undefined") {
            const candidates = Array.isArray(navigator.languages) && navigator.languages.length > 0
                ? navigator.languages
                : (navigator.language ? [navigator.language] : []);
            for (const candidate of candidates) {
                const language = String(candidate || "").trim();
                if (language && !languages.includes(language)) {
                    languages.push(language);
                }
            }
        }
        return languages.map(function (language, index) {
            if (index === 0) {
                return language;
            }
            return language + ";q=" + Math.max(0.1, 1 - index / 10).toFixed(1);
        }).join(",");
    }

    function withAcceptLanguage(headers) {
        const result = [];
        let hasAcceptLanguage = false;
        if (Array.isArray(headers)) {
            for (const header of headers) {
                if (!Array.isArray(header) || header.length < 2) {
                    result.push(header);
                    continue;
                }
                if (String(header[0]).toLowerCase() === "accept-language") {
                    if (String(header[1]).trim()) {
                        hasAcceptLanguage = true;
                        result.push(header);
                    }
                    continue;
                }
                result.push(header);
            }
        }
        if (!hasAcceptLanguage) {
            const value = acceptLanguageValue();
            if (value) {
                result.push(["accept-language", value]);
            }
        }
        return result;
    }

    function concatBytes(left, right) {
        if (!left || left.length === 0) {
            return right;
        }
        if (!right || right.length === 0) {
            return left;
        }
        const merged = new Uint8Array(left.length + right.length);
        merged.set(left, 0);
        merged.set(right, left.length);
        return merged;
    }

    async function toBodyBytes(body) {
        if (body === null || body === undefined) {
            return null;
        }
        if (body instanceof ArrayBuffer) {
            return new Uint8Array(body);
        }
        if (ArrayBuffer.isView(body)) {
            return new Uint8Array(body.buffer, body.byteOffset, body.byteLength);
        }
        if (typeof body === "string") {
            return textEncoder.encode(body);
        }
        if (typeof body.arrayBuffer === "function") {
            return new Uint8Array(await body.arrayBuffer());
        }
        if (typeof body.getReader === "function") {
            return new Uint8Array(await new Response(body).arrayBuffer());
        }
        return new Uint8Array(await new Response(body).arrayBuffer());
    }

    class Reader {
        constructor(stream) {
            this.reader = stream.getReader();
            this.buffer = new Uint8Array(0);
        }

        async readExactly(count) {
            while (this.buffer.length < count) {
                const result = await this.reader.read();
                if (result.done) {
                    throw new Error("SiteProxy transport response ended early");
                }
                this.buffer = concatBytes(this.buffer, result.value);
            }
            const result = this.buffer.slice(0, count);
            this.buffer = this.buffer.slice(count);
            return result;
        }

        remainingBody() {
            const state = this;
            return new ReadableStream({
                async pull(controller) {
                    if (state.buffer.length > 0) {
                        const chunk = state.buffer;
                        state.buffer = new Uint8Array(0);
                        controller.enqueue(chunk);
                        return;
                    }
                    const result = await state.reader.read();
                    if (result.done) {
                        controller.close();
                        return;
                    }
                    controller.enqueue(result.value);
                },
                cancel(reason) {
                    return state.reader.cancel(reason);
                }
            });
        }
    }

    class SiteproxyTransport {
        constructor(options) {
            this.transportUrl = options.transportUrl;
            this.wsUrl = options.wsUrl;
            this.ready = false;
        }

        async init() {
            this.ready = true;
        }

        async request(remote, method, body, headers, signal) {
            const bodyBytes = await toBodyBytes(body);
            const metadata = {
                url: remote.href,
                method: method || "GET",
                headers: withAcceptLanguage(headers),
                hasBody: bodyBytes !== null
            };
            const metadataBytes = textEncoder.encode(JSON.stringify(metadata));
            if (metadataBytes.length > MAX_METADATA_BYTES) {
                throw new Error("SiteProxy transport request metadata is too large");
            }
            const envelope = new Uint8Array(4 + metadataBytes.length + (bodyBytes ? bodyBytes.length : 0));
            new DataView(envelope.buffer).setUint32(0, metadataBytes.length, false);
            envelope.set(metadataBytes, 4);
            if (bodyBytes && bodyBytes.length > 0) {
                envelope.set(bodyBytes, 4 + metadataBytes.length);
            }

            const response = await (workerFetch || fetch)(this.transportUrl, {
                method: "POST",
                headers: {
                    "content-type": "application/octet-stream",
                    [TRANSPORT_HEADER]: "1"
                },
                body: envelope,
                signal,
                credentials: "omit",
                cache: "no-store",
                redirect: "error"
            });
            if (!response.ok) {
                throw new Error("SiteProxy transport returned HTTP " + response.status);
            }
            if (!response.body) {
                throw new Error("SiteProxy transport response has no body");
            }

            const reader = new Reader(response.body);
            const lengthBytes = await reader.readExactly(4);
            const metadataLength = new DataView(
                lengthBytes.buffer,
                lengthBytes.byteOffset,
                4
            ).getUint32(0, false);
            if (!metadataLength || metadataLength > MAX_METADATA_BYTES) {
                throw new Error("SiteProxy transport returned invalid metadata length");
            }
            const metadataBytesResponse = await reader.readExactly(metadataLength);
            let metadataResponse;
            try {
                metadataResponse = JSON.parse(textDecoder.decode(metadataBytesResponse));
            } catch (error) {
                throw new Error("SiteProxy transport returned invalid metadata: " + error.message);
            }
            const status = Number(metadataResponse.status);
            if (!Number.isInteger(status) || status < 200 || status > 599) {
                throw new Error("SiteProxy transport returned invalid HTTP status");
            }
            return {
                body: reader.remainingBody(),
                headers: Array.isArray(metadataResponse.headers) ? metadataResponse.headers : [],
                status,
                statusText: typeof metadataResponse.statusText === "string" ? metadataResponse.statusText : ""
            };
        }

        connect(url, protocols, requestHeaders, onopen, onmessage, onclose, onerror) {
            let socket;
            const WebSocketClass = workerWebSocket || WebSocket;
            try {
                socket = new WebSocketClass(this.wsUrl);
            } catch (error) {
                queueMicrotask(function () {
                    onerror(error);
                });
                return [function () {}, function () {}];
            }
            const pending = [];
            let opened = false;
            let closed = false;
            const fail = function (error) {
                if (closed) {
                    return;
                }
                onerror(error instanceof Error ? error : new Error(String(error)));
            };
            const sendWhenOpen = function (data) {
                if (socket.readyState === WebSocketClass.OPEN) {
                    socket.send(data);
                } else {
                    pending.push(data);
                }
            };
            const handshake = JSON.stringify({
                type: "connect",
                url: url.href,
                protocols: Array.isArray(protocols) ? protocols : [],
                headers: Array.isArray(requestHeaders) ? requestHeaders : []
            });

            socket.addEventListener("open", function () {
                try {
                    socket.send(handshake);
                } catch (error) {
                    fail(error);
                }
            });
            socket.addEventListener("message", function (event) {
                if (!opened) {
                    let message = null;
                    if (typeof event.data === "string") {
                        try {
                            message = JSON.parse(event.data);
                        } catch (error) {
                            fail(error);
                            return;
                        }
                    }
                    if (message && message.type === "open") {
                        opened = true;
                        onopen(String(message.protocol || ""), String(message.extensions || ""));
                        while (pending.length > 0) {
                            const item = pending.shift();
                            try {
                                socket.send(item);
                            } catch (error) {
                                fail(error);
                                return;
                            }
                        }
                    } else {
                        fail(new Error(message && message.message ? message.message : "WebSocket handshake failed"));
                    }
                    return;
                }
                onmessage(event.data);
            });
            socket.addEventListener("close", function (event) {
                if (closed) {
                    return;
                }
                closed = true;
                if (opened) {
                    onclose(event.code, event.reason);
                } else {
                    onerror(new Error("WebSocket connection closed before opening"));
                }
            });
            socket.addEventListener("error", function () {
                fail(new Error("WebSocket connection error"));
            });

            return [
                function (data) {
                    if (closed) {
                        return;
                    }
                    try {
                        sendWhenOpen(data);
                    } catch (error) {
                        fail(error);
                    }
                },
                function (code, reason) {
                    if (closed) {
                        return;
                    }
                    try {
                        socket.close(code, reason);
                    } catch (error) {
                        try {
                            socket.close();
                        } catch {}
                    }
                }
            ];
        }
    }

    globalObject.SiteproxyTransport = SiteproxyTransport;
})();

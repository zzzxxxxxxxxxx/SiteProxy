/**
 * Node HTTP adapter for the Hono application.
 *
 * Implements the @hono/node-server surface: converts IncomingMessage to a
 * Fetch Request, writes a Fetch Response to ServerResponse, and exposes
 * createAdaptorServer/serve. Node-only imports live here; the framework core
 * does not depend on this module.
 */

var defineProperty = Object.defineProperty;
var lazyModuleInit = (fn, result) => () => {
  if (fn) {
    result = fn(fn = 0);
  }
  return result;
};
var exportGetters = (target, exports) => {
  for (var key in exports) {
    defineProperty(target, key, {
      get: exports[key],
      enumerable: true
    });
  }
};
var nodeServerExports = {};
exportGetters(nodeServerExports, {
  RequestError: () => RequestError,
  createAdaptorServer: () => createAdaptorServer,
  getRequestListener: () => getRequestListener,
  serve: () => serveNodeServer
});
import { createServer as httpCreateServer } from "http";
import { Http2ServerRequest } from "http2";
import { Http2ServerRequest as Http2ServerRequest2 } from "http2";
import { Readable as StreamReadable } from "stream";
import nodeCrypto from "crypto";
async function readWithoutBlocking(readPromise) {
  return Promise.race([readPromise, Promise.resolve().then(() => Promise.resolve(undefined))]);
}
function writeFromReadableStreamDefaultReader(reader, writable, currentReadPromise) {
  let cancel = reason => {
    reader.cancel(reason).catch(() => {});
  };
  writable.on("close", cancel);
  writable.on("error", cancel);
  (currentReadPromise ?? reader.read()).then(flow, handleStreamError);
  return reader.closed.finally(() => {
    writable.off("close", cancel);
    writable.off("error", cancel);
  });
  function handleStreamError(error) {
    if (error) {
      writable.destroy(error);
    }
  }
  function onDrain() {
    reader.read().then(flow, handleStreamError);
  }
  function flow({
    done: done,
    value: value
  }) {
    try {
      if (done) {
        writable.end();
      } else if (!writable.write(value)) {
        writable.once("drain", onDrain);
      } else {
        return reader.read().then(flow, handleStreamError);
      }
    } catch (error) {
      handleStreamError(error);
    }
  }
}
function writeFromReadableStream(stream, writable) {
  if (stream.locked) {
    throw new TypeError("ReadableStream is locked.");
  }
  if (writable.destroyed) {
    return undefined;
  } else {
    return writeFromReadableStreamDefaultReader(stream.getReader(), writable);
  }
}
var RequestError;
var toRequestError;
var GlobalRequest;
var NodeRequest;
var buildHeaders;
var wrapBodyStream;
var buildRequest;
var getRequestCache;
var requestCache;
var incomingKey;
var urlKey;
var headersKey;
var abortControllerKey;
var getAbortController;
var requestPrototype;
var newRequestFromIncoming;
var responseCache;
var getResponseCache;
var cacheKey;
var GlobalResponse;
var NodeResponse;
var buildOutgoingHttpHeaders;
var alreadySentHeader;
var originalFetch;
var outgoingEnded;
var handleRequestError;
var handleFetchError;
var handleResponseError;
var flushHeaders;
var writeCachedResponse;
var isPromise;
var writeResponse;
var getRequestListener;
var createAdaptorServer;
var serveNodeServer;
// Lazily initialize the Node adapter so importing the module in a Worker does
// not immediately touch Node-only globals.
var initializeNodeServer = lazyModuleInit(() => {
  RequestError = class extends Error {
    constructor(message, options) {
      super(message, options);
      this.name = "RequestError";
    }
  };
  toRequestError = argA => argA instanceof RequestError ? argA : new RequestError(argA.message, {
    cause: argA
  });
  GlobalRequest = global.Request;
  NodeRequest = class extends GlobalRequest {
    constructor(input, init) {
      if (typeof input == "object" && getRequestCache in input) {
        input = input[getRequestCache]();
      }
      if (typeof init?.body?.getReader !== "undefined") {
        init.duplex ??= "half";
      }
      super(input, init);
    }
  };
  buildHeaders = incoming => {
    let headers = [];
    let rawHeaders = incoming.rawHeaders;
    for (let index = 0; index < rawHeaders.length; index += 2) {
      let {
        [index]: name,
        [index + 1]: value
      } = rawHeaders;
      if (name.charCodeAt(0) !== 58) {
        headers.push([name, value]);
      }
    }
    return new Headers(headers);
  };
  wrapBodyStream = Symbol("wrapBodyStream");
  buildRequest = (method, url, headers, incoming, abortController) => {
    const helpers = {
      subtract: function (argA, argB) {
        return argA - argB;
      },
      greaterThanOrEqual: function (argA, argB) {
        return argA >= argB;
      },
      equals: function (argA, argB) {
        return argA === argB;
      },
      add: function (argA, argB) {
        return argA + argB;
      },
      stringConstant: "url",
      notEquals: function (argA, argB) {
        return argA !== argB;
      },
      stringConstant2: "jklHE",
      stringConstant3: "yUqSN",
      stringConstant4: "TRACE",
      stringConstant5: "Decompression error:",
      stringConstant6: "gNNFp"
    };
    let init = {
      method: method,
      headers: headers,
      signal: abortController.signal
    };
    if (method === "TRACE") {
      init.method = "GET";
      let request = new NodeRequest(url, init);
      Object.defineProperty(request, "method", {
        get() {
          if (helpers.notEquals(helpers.stringConstant2, helpers.stringConstant3)) {
            return helpers.stringConstant4;
          }
        }
      });
      return request;
    }
    if (method !== "GET" && method !== "HEAD") {
      if ("rawBody" in incoming && incoming.rawBody instanceof Buffer) {
        init.body = new ReadableStream({
          start(controller) {
            controller.enqueue(incoming.rawBody);
            controller.close();
          }
        });
      } else {
        init.body = StreamReadable.toWeb(incoming);
      }
    }
    return new NodeRequest(url, init);
  };
  getRequestCache = Symbol("getRequestCache");
  requestCache = Symbol("requestCache");
  incomingKey = Symbol("incomingKey");
  urlKey = Symbol("urlKey");
  headersKey = Symbol("headersKey");
  abortControllerKey = Symbol("abortControllerKey");
  getAbortController = Symbol("getAbortController");
  requestPrototype = {
    get method() {
      return this[incomingKey].method || "GET";
    },
    get url() {
      return this[urlKey];
    },
    get headers() {
      return this[headersKey] ||= buildHeaders(this[incomingKey]);
    },
    [getAbortController]() {
      this[getRequestCache]();
      return this[abortControllerKey];
    },
    [getRequestCache]() {
      this[abortControllerKey] ||= new AbortController();
      return (this[requestCache] ||= buildRequest(
        this.method,
        this[urlKey],
        this.headers,
        this[incomingKey],
        this[abortControllerKey]
      ));
    }
  };
  [
    "body",
    "bodyUsed",
    "cache",
    "credentials",
    "destination",
    "integrity",
    "mode",
    "redirect",
    "referrer",
    "referrerPolicy",
    "signal",
    "keepalive"
  ].forEach(argA => {
    Object.defineProperty(requestPrototype, argA, {
      get() {
        return this[getRequestCache]()[argA];
      }
    });
  });
  ["arrayBuffer", "blob", "clone", "formData", "json", "text"].forEach(property => {
    const unusedHelpers = {
      equals: function (argA, argB) {
        return argA === argB;
      },
      greaterThan: function (argA, argB) {
        return argA > argB;
      },
      stringConstant: "content-type",
      stringConstant2: "text/event-stream",
      stringConstant3: "Dropping oversized response header (streaming response):",
      stringConstant4: "size=",
      stringConstant5: "Dropping oversized response header (no service worker to unwrap it):",
      stringConstant6: "HfAex",
      stringConstant7: "dpYYC"
    };
    Object.defineProperty(requestPrototype, property, {
      value: function () {
        if (unusedHelpers.stringConstant6 !== unusedHelpers.stringConstant7) {
          return this[getRequestCache]()[property]();
        }
      }
    });
  });
  Object.setPrototypeOf(requestPrototype, NodeRequest.prototype);
  newRequestFromIncoming = (incoming, fallbackHost) => {
    let request = Object.create(requestPrototype);
    request[incomingKey] = incoming;
    let incomingUrl = incoming.url || "";
    if (incomingUrl[0] !== "/" && (incomingUrl.startsWith("http://") || incomingUrl.startsWith("https://"))) {
      if (incoming instanceof Http2ServerRequest2) {
        throw new RequestError("Absolute URL for :path is not allowed in HTTP/2");
      }
      try {
        let parsedUrl = new URL(incomingUrl);
        request[urlKey] = parsedUrl.href;
      } catch (error) {
        throw new RequestError("Invalid absolute URL", {
          cause: error
        });
      }
      return request;
    }
    let host = (incoming instanceof Http2ServerRequest2 ? incoming.authority : incoming.headers.host) || fallbackHost;
    if (!host) {
      throw new RequestError("Missing host header");
    }
    let scheme;
    if (incoming instanceof Http2ServerRequest2) {
      scheme = incoming.scheme;
      if (scheme !== "http" && scheme !== "https") {
        throw new RequestError("Unsupported scheme");
      }
    } else {
      scheme = incoming.socket && incoming.socket.encrypted ? "https" : "http";
    }
    let parsedUrl2 = new URL(scheme + "://" + host + incomingUrl);
    if (parsedUrl2.hostname.length !== host.length && parsedUrl2.hostname !== host.replace(/:\d+$/, "")) {
      throw new RequestError("Invalid host header");
    }
    request[urlKey] = parsedUrl2.href;
    return request;
  };
  responseCache = Symbol("responseCache");
  getResponseCache = Symbol("getResponseCache");
  cacheKey = Symbol("cache");
  GlobalResponse = global.Response;
  NodeResponse = class NodeResponseClass {
    #x;
    #e;
    [getResponseCache]() {
      delete this[cacheKey];
      return this[responseCache] ||= new GlobalResponse(this.#x, this.#e);
    }
    constructor(body, init) {
      let headers;
      this.#x = body;
      if (init instanceof NodeResponseClass) {
        let cachedResponse = init[responseCache];
        if (cachedResponse) {
          this.#e = cachedResponse;
          this[getResponseCache]();
          return;
        } else {
          this.#e = init.#e;
          headers = new Headers(init.#e.headers);
        }
      } else {
        this.#e = init;
      }
      if (
        typeof body == "string" ||
        typeof body?.getReader !== "undefined" ||
        body instanceof Blob ||
        body instanceof Uint8Array
      ) {
        headers ||= init?.headers || {
          "content-type": "text/plain; charset=UTF-8"
        };
        this[cacheKey] = [init?.status || 200, body, headers];
      }
    }
    get headers() {
      let cachedResponse = this[cacheKey];
      if (cachedResponse) {
        if (!(cachedResponse[2] instanceof Headers)) {
          cachedResponse[2] = new Headers(cachedResponse[2]);
        }
        return cachedResponse[2];
      } else {
        return this[getResponseCache]().headers;
      }
    }
    get status() {
      return this[cacheKey]?.[0] ?? this[getResponseCache]().status;
    }
    get ok() {
      let status = this.status;
      return status >= 200 && status < 300;
    }
  };
  ["body", "bodyUsed", "redirected", "statusText", "trailers", "type", "url"].forEach(argA => {
    Object.defineProperty(NodeResponse.prototype, argA, {
      get() {
        return this[getResponseCache]()[argA];
      }
    });
  });
  ["arrayBuffer", "blob", "clone", "formData", "json", "text"].forEach(argA => {
    Object.defineProperty(NodeResponse.prototype, argA, {
      value: function () {
        return this[getResponseCache]()[argA]();
      }
    });
  });
  Object.setPrototypeOf(NodeResponse, GlobalResponse);
  Object.setPrototypeOf(NodeResponse.prototype, GlobalResponse.prototype);
  buildOutgoingHttpHeaders = headers => {
    let result = {};
    if (!(headers instanceof Headers)) {
      headers = new Headers(headers ?? undefined);
    }
    let cookies = [];
    for (let [name, value] of headers) {
      if (name === "set-cookie") {
        cookies.push(value);
      } else {
        result[name] = value;
      }
    }
    if (cookies.length > 0) {
      result["set-cookie"] = cookies;
    }
    result["content-type"] ??= "text/plain; charset=UTF-8";
    return result;
  };
  alreadySentHeader = "x-hono-already-sent";
  originalFetch = global.fetch;
  if (typeof global.crypto === "undefined") {
    global.crypto = nodeCrypto;
  }
  global.fetch = (argA, argB) => {
    argB = {
      compress: false,
      ...argB
    };
    return originalFetch(argA, argB);
  };
  outgoingEnded = Symbol("outgoingEnded");
  handleRequestError = () => new Response(null, {
    status: 400
  });
  handleFetchError = argA => new Response(null, {
    status:
      argA instanceof Error &&
      (argA.name === "TimeoutError" || argA.constructor.name === "TimeoutError")
        ? 504
        : 500
  });
  handleResponseError = (err, outgoing) => {
    let error = err instanceof Error ? err : new Error("unknown error", {
      cause: err
    });
    if (error.code === "ERR_STREAM_PREMATURE_CLOSE") {
      console.info("The user aborted a request.");
    } else {
      console.error(err);
      if (!outgoing.headersSent) {
        outgoing.writeHead(500, {
          "Content-Type": "text/plain"
        });
      }
      outgoing.end("Error: " + error.message);
      outgoing.destroy(error);
    }
  };
  flushHeaders = argA => {
    if ("flushHeaders" in argA && argA.writable) {
      argA.flushHeaders();
    }
  };
  writeCachedResponse = async (response, outgoing) => {
    let [status, body, headers] = response[cacheKey];
    if (headers instanceof Headers) {
      headers = buildOutgoingHttpHeaders(headers);
    }
    if (typeof body == "string") {
      headers["Content-Length"] = Buffer.byteLength(body);
    } else if (body instanceof Uint8Array) {
      headers["Content-Length"] = body.byteLength;
    } else if (body instanceof Blob) {
      headers["Content-Length"] = body.size;
    }
    outgoing.writeHead(status, headers);
    if (typeof body == "string" || body instanceof Uint8Array) {
      outgoing.end(body);
    } else if (body instanceof Blob) {
      outgoing.end(new Uint8Array(await body.arrayBuffer()));
    } else {
      flushHeaders(outgoing);
      await writeFromReadableStream(body, outgoing)?.catch(argA => handleResponseError(argA, outgoing));
    }
    outgoing[outgoingEnded]?.();
  };
  isPromise = argA => typeof argA.then == "function";
  writeResponse = async (response, outgoing, options = {}) => {
    if (isPromise(response)) {
      if (options.errorHandler) {
        try {
          response = await response;
        } catch (error) {
          let errorResponse = await options.errorHandler(error);
          if (!errorResponse) {
            return;
          }
          response = errorResponse;
        }
      } else {
        response = await response.catch(handleFetchError);
      }
    }
    if (cacheKey in response) {
      return writeCachedResponse(response, outgoing);
    }
    let headers = buildOutgoingHttpHeaders(response.headers);
    if (response.body) {
      let reader = response.body.getReader();
      let chunks = [];
      let done = false;
      let pendingRead;
      if (headers["transfer-encoding"] !== "chunked") {
        let maxAttempts = 2;
        for (let attempt = 0; attempt < maxAttempts; attempt++) {
          pendingRead ||= reader.read();
          let readResult = await readWithoutBlocking(pendingRead).catch(argA => {
            console.error(argA);
            done = true;
          });
          if (!readResult) {
            if (attempt === 1) {
              await new Promise(argA => setTimeout(argA));
              maxAttempts = 3;
              continue;
            }
            break;
          }
          pendingRead = undefined;
          if (readResult.value) {
            chunks.push(readResult.value);
          }
          if (readResult.done) {
            done = true;
            break;
          }
        }
        if (done && !("content-length" in headers)) {
          headers["content-length"] = chunks.reduce((argA, argB) => argA + argB.length, 0);
        }
      }
      outgoing.writeHead(response.status, headers);
      chunks.forEach(argA => {
        outgoing.write(argA);
      });
      if (done) {
        outgoing.end();
      } else {
        if (chunks.length === 0) {
          flushHeaders(outgoing);
        }
        await writeFromReadableStreamDefaultReader(reader, outgoing, pendingRead);
      }
    } else if (!headers[alreadySentHeader]) {
      outgoing.writeHead(response.status, headers);
      outgoing.end();
    }
    outgoing[outgoingEnded]?.();
  };
  // Build the IncomingMessage -> Fetch Request handler. The returned function
  // writes a Fetch Response back to the Node ServerResponse.
  getRequestListener = (fetchCallback, options = {}) => {
    const helpers = {
      HpuEY: function (argA, argB) {
        return argA(argB);
      },
      vxdcf: function (a, b, c) {
        return a(b, c);
      }
    };
    let autoCleanupIncoming = options.autoCleanupIncoming ?? true;
    if (options.overrideGlobalObjects !== false && global.Request !== NodeRequest) {
      Object.defineProperty(global, "Request", {
        value: NodeRequest
      });
      Object.defineProperty(global, "Response", {
        value: NodeResponse
      });
    }
    return async (incoming, outgoing) => {
      const unusedHelpers = {
        stringConstant: "jeGEB",
        stringConstant2: "rLDAu",
        TUOUO: function (argA, argB) {
          return argA(argB);
        },
        stringConstant3: "nkcFG",
        stringConstant4: "Client connection prematurely closed.",
        stringConstant5: "window.___location=$1",
        stringConstant6: "window.___location.href=$1"
      };
      let request;
      let response;
      try {
        response = newRequestFromIncoming(incoming, options.hostname);
        let skipCleanup = !autoCleanupIncoming || incoming.method === "GET" || incoming.method === "HEAD";
        if (!skipCleanup) {
          incoming[wrapBodyStream] = true;
          incoming.on("end", () => {
            skipCleanup = true;
          });
          if (incoming instanceof Http2ServerRequest) {
            outgoing[outgoingEnded] = () => {
              if (!skipCleanup) {
                helpers.HpuEY(setTimeout, () => {
                  if (!skipCleanup) {
                    unusedHelpers.TUOUO(setTimeout, () => {
                      incoming.destroy();
                      outgoing.destroy();
                    });
                  }
                });
              }
            };
          }
        }
        outgoing.on("close", () => {
          if (response[abortControllerKey]) {
            if (incoming.errored) {
              response[abortControllerKey].abort(incoming.errored.toString());
            } else if (!outgoing.writableFinished) {
              response[abortControllerKey].abort(unusedHelpers.stringConstant4);
            }
          }
          if (!skipCleanup) {
            setTimeout(() => {
              if (!skipCleanup) {
                setTimeout(() => {
                  incoming.destroy();
                });
              }
            });
          }
        });
        request = fetchCallback(response, {
          incoming: incoming,
          outgoing: outgoing
        });
        if (cacheKey in request) {
          return writeCachedResponse(request, outgoing);
        }
      } catch (error) {
        if (request) {
          return handleResponseError(error, outgoing);
        }
        if (options.errorHandler) {
          request = await options.errorHandler(response ? error : toRequestError(error));
          if (!request) {
            return;
          }
        } else if (response) {
          request = handleFetchError(error);
        } else {
          request = handleRequestError();
        }
      }
      try {
        return await writeResponse(request, outgoing, options);
      } catch (cleanupError) {
        return handleResponseError(cleanupError, outgoing);
      }
    };
  };
  // Create a Node HTTP/1.1 or HTTP/2 server around a Fetch handler.
  createAdaptorServer = options => {
    let fetch = options.fetch;
    let listener = getRequestListener(fetch, {
      hostname: options.hostname,
      overrideGlobalObjects: options.overrideGlobalObjects,
      autoCleanupIncoming: options.autoCleanupIncoming
    });
    return (options.createServer || httpCreateServer)(options.serverOptions || {}, listener);
  };
  // Convenience wrapper used by the Node entry point.
  serveNodeServer = (options, callback) => {
    let server = createAdaptorServer(options);
    server.listen(options?.port ?? 3000, options.hostname, () => {
      let address = server.address();
      if (callback) {
        callback(address);
      }
    });
    return server;
  };
});

export { initializeNodeServer, nodeServerExports };

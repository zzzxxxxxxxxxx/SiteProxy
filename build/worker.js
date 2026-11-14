/*
 * Deobfuscated from siteproxy 2.7.11 (bundle.mjs).
 * Generated with Node 22.14.0 + webcrack 2.15.1 plus a local string-array prepass.
 * This is a reverse-engineered equivalent, not the original source.
 * See README.md in this directory for scope and limitations.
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
      return this[requestCache] ||= buildRequest(this.method, this[urlKey], this.headers, this[incomingKey], this[abortControllerKey]);
    }
  };
  ["body", "bodyUsed", "cache", "credentials", "destination", "integrity", "mode", "redirect", "referrer", "referrerPolicy", "signal", "keepalive"].forEach(argA => {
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
      if (typeof body == "string" || typeof body?.getReader !== "undefined" || body instanceof Blob || body instanceof Uint8Array) {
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
    status: argA instanceof Error && (argA.name === "TimeoutError" || argA.constructor.name === "TimeoutError") ? 504 : 500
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
  createAdaptorServer = options => {
    let fetch = options.fetch;
    let listener = getRequestListener(fetch, {
      hostname: options.hostname,
      overrideGlobalObjects: options.overrideGlobalObjects,
      autoCleanupIncoming: options.autoCleanupIncoming
    });
    return (options.createServer || httpCreateServer)(options.serverOptions || {}, listener);
  };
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
var compose = (middleware, onError, onNotFound) => (context, next) => {
  let index = -1;
  return dispatch(0);
  async function dispatch(i) {
    if (i <= index) {
      throw new Error("next() called multiple times");
    }
    index = i;
    let res;
    let errorHandled = false;
    let handler;
    if (middleware[i]) {
      handler = middleware[i][0][0];
      context.req.routeIndex = i;
    } else {
      handler = i === middleware.length && next || undefined;
    }
    if (handler) {
      try {
        res = await handler(context, () => dispatch(i + 1));
      } catch (error) {
        if (error instanceof Error && onError) {
          context.error = error;
          res = await onError(error, context);
          errorHandled = true;
        } else {
          throw error;
        }
      }
    } else if (context.finalized === false && onNotFound) {
      res = await onNotFound(context);
    }
    if (res && (context.finalized === false || errorHandled)) {
      context.res = res;
    }
    return context;
  }
};
var matchedRoutesKey = Symbol();
var parseBody = async (request, options = Object.create(null)) => {
  let {
    all = false,
    dot = false
  } = options;
  if (contentType?.startsWith("multipart/form-data") || contentType?.startsWith("application/x-www-form-urlencoded")) {
    return parseFormData(request, {
      all: all,
      dot: dot
    });
  } else {
    return {};
  }
};
async function parseFormData(request, options) {
  let formData = await request.formData();
  if (formData) {
    return formDataToObject(formData, options);
  } else {
    return {};
  }
}
function formDataToObject(formData, options) {
  let result = Object.create(null);
  formData.forEach((value, key) => {
    if (options.all || key.endsWith("[]")) {
      appendFormValue(result, key, value);
    } else {
      result[key] = value;
    }
  });
  if (options.dot) {
    Object.entries(result).forEach(([entryKey, entryValue]) => {
      if (entryKey.includes(".")) {
        setNestedValue(result, entryKey, entryValue);
        delete result[entryKey];
      }
    });
  }
  return result;
}
var appendFormValue = (object, key, value) => {
  if (object[key] !== undefined) {
    if (Array.isArray(object[key])) {
      object[key].push(value);
    } else {
      object[key] = [object[key], value];
    }
  } else if (key.endsWith("[]")) {
    object[key] = [value];
  } else {
    object[key] = value;
  }
};
var setNestedValue = (object, path, value) => {
  let current = object;
  let keys = path.split(".");
  keys.forEach((key, index) => {
    if (index === keys.length - 1) {
      current[key] = value;
    } else {
      if (!current[key] || typeof current[key] != "object" || Array.isArray(current[key]) || current[key] instanceof File) {
        current[key] = Object.create(null);
      }
      current = current[key];
    }
  });
};
var splitPath = path => {
  let segments = path.split("/");
  if (segments[0] === "") {
    segments.shift();
  }
  return segments;
};
var splitRoutingPath = routePath => {
  let {
    groups: groups,
    path: path
  } = extractGroupsFromPath(routePath);
  let paths = splitPath(path);
  return replaceGroupMarks(paths, groups);
};
var extractGroupsFromPath = path => {
  let groups = [];
  path = path.replace(/\{[^}]+\}/g, (match, groupIndex) => {
    let mark = "@" + groupIndex;
    groups.push([mark, match]);
    return mark;
  });
  return {
    groups: groups,
    path: path
  };
};
var replaceGroupMarks = (paths, groups) => {
  for (let groupIndex = groups.length - 1; groupIndex >= 0; groupIndex--) {
    let [mark] = groups[groupIndex];
    for (let pathIndex = paths.length - 1; pathIndex >= 0; pathIndex--) {
      if (paths[pathIndex].includes(mark)) {
        paths[pathIndex] = paths[pathIndex].replace(mark, groups[groupIndex][1]);
        break;
      }
    }
  }
  return paths;
};
var patternCache = {};
var getPattern = (label, next) => {
  if (label === "*") {
    return "*";
  }
  let match = label.match(/^\:([^\{\}]+)(?:\{(.+)\})?$/);
  if (match) {
    let patternCacheKey = label + "#" + next;
    if (!patternCache[patternCacheKey]) {
      if (match[2]) {
        patternCache[patternCacheKey] = next && next[0] !== ":" && next[0] !== "*" ? [patternCacheKey, match[1], new RegExp("^" + match[2] + "(?=/" + next + ")")] : [label, match[1], new RegExp("^" + match[2] + "$")];
      } else {
        patternCache[patternCacheKey] = [label, match[1], true];
      }
    }
    return patternCache[patternCacheKey];
  }
  return null;
};
var tryDecode = (str, decoder) => {
  try {
    return decoder(str);
  } catch {
    return str.replace(/(?:%[0-9A-Fa-f]{2})+/g, match => {
      try {
        return decoder(match);
      } catch {
        return match;
      }
    });
  }
};
var tryDecodeURI = str => tryDecode(str, decodeURI);
var getPath = request => {
  let url = request.url;
  let pathStart = url.indexOf("/", url.indexOf(":") + 4);
  let index = pathStart;
  for (; index < url.length; index++) {
    let code = url.charCodeAt(index);
    if (code === 37) {
      let queryIndex = url.indexOf("?", index);
      let path = url.slice(pathStart, queryIndex === -1 ? undefined : queryIndex);
      return tryDecodeURI(path.includes("%25") ? path.replace(/%25/g, "%2525") : path);
    } else if (code === 63) {
      break;
    }
  }
  return url.slice(pathStart, index);
};
var getPathNoStrict = request => {
  let path = getPath(request);
  if (path.length > 1 && path.at(-1) === "/") {
    return path.slice(0, -1);
  } else {
    return path;
  }
};
var mergePath = (basePath, subPath, ...restPaths) => {
  if (restPaths.length) {
    subPath = mergePath(subPath, ...restPaths);
  }
  return "" + (basePath?.[0] === "/" ? "" : "/") + basePath + (subPath === "/" ? "" : "" + (basePath?.at(-1) === "/" ? "" : "/") + (subPath?.[0] === "/" ? subPath.slice(1) : subPath));
};
var checkOptionalParameter = path => {
  if (path.charCodeAt(path.length - 1) !== 63 || !path.includes(":")) {
    return null;
  }
  let segments = path.split("/");
  let patterns = [];
  let current = "";
  segments.forEach(segment => {
    if (segment !== "" && !/\:/.test(segment)) {
      current += "/" + segment;
    } else if (/\:/.test(segment)) {
      if (/\?/.test(segment)) {
        if (patterns.length === 0 && current === "") {
          patterns.push("/");
        } else {
          patterns.push(current);
        }
        let optionalSegment = segment.replace("?", "");
        current += "/" + optionalSegment;
        patterns.push(current);
      } else {
        current += "/" + segment;
      }
    }
  });
  return patterns.filter((pattern, index, allPatterns) => allPatterns.indexOf(pattern) === index);
};
var decodeQueryComponent = value => /[%+]/.test(value) ? (value.indexOf("+") !== -1 && (value = value.replace(/\+/g, " ")), value.indexOf("%") !== -1 ? tryDecode(value, decodeURIComponent_) : value) : value;
var getQueryParamInternal = (url, key, all) => {
  let needsDecode;
  if (!all && key && !/[%+]/.test(key)) {
    let index = url.indexOf("?", 8);
    if (index === -1) {
      return;
    }
    for (url.startsWith(key, index + 1) || (index = url.indexOf("&" + key, index + 1)); index !== -1;) {
      let code = url.charCodeAt(index + key.length + 1);
      if (code === 61) {
        let valueStart = index + key.length + 2;
        let valueEnd = url.indexOf("&", valueStart);
        return decodeQueryComponent(url.slice(valueStart, valueEnd === -1 ? undefined : valueEnd));
      } else if (code == 38 || isNaN(code)) {
        return "";
      }
      index = url.indexOf("&" + key, index + 1);
    }
    needsDecode = /[%+]/.test(url);
    if (!needsDecode) {
      return;
    }
  }
  let result = {};
  needsDecode ??= /[%+]/.test(url);
  let queryIndex = url.indexOf("?", 8);
  while (queryIndex !== -1) {
    let nextAmp = url.indexOf("&", queryIndex + 1);
    let equalsIndex = url.indexOf("=", queryIndex);
    if (equalsIndex > nextAmp && nextAmp !== -1) {
      equalsIndex = -1;
    }
    let paramName = url.slice(queryIndex + 1, equalsIndex === -1 ? nextAmp === -1 ? undefined : nextAmp : equalsIndex);
    if (needsDecode) {
      paramName = decodeQueryComponent(paramName);
    }
    queryIndex = nextAmp;
    if (paramName === "") {
      continue;
    }
    let paramValue;
    if (equalsIndex === -1) {
      paramValue = "";
    } else {
      paramValue = url.slice(equalsIndex + 1, nextAmp === -1 ? undefined : nextAmp);
      if (needsDecode) {
        paramValue = decodeQueryComponent(paramValue);
      }
    }
    if (all) {
      if (!result[paramName] || !Array.isArray(result[paramName])) {
        result[paramName] = [];
      }
      result[paramName].push(paramValue);
    } else {
      result[paramName] ??= paramValue;
    }
  }
  if (key) {
    return result[key];
  } else {
    return result;
  }
};
var getQueryParam = getQueryParamInternal;
var getQueryParams = (url, key) => getQueryParamInternal(url, key, true);
var decodeURIComponent_ = decodeURIComponent;
var tryDecodeURIComponent = str => tryDecode(str, decodeURIComponent_);
var HonoRequest = class {
  raw;
  #x;
  #e;
  routeIndex = 0;
  path;
  bodyCache = {};
  constructor(request, path = "/", matchResult = [[]]) {
    this.raw = request;
    this.path = path;
    this.#e = matchResult;
    this.#x = {};
  }
  param(argA) {
    if (argA) {
      return this.#t(argA);
    } else {
      return this.#n();
    }
  }
  #t(key) {
    let value = this.#e[0][this.routeIndex][1][key];
    let paramValue = this.#_(value);
    if (paramValue && /\%/.test(paramValue)) {
      return tryDecodeURIComponent(paramValue);
    } else {
      return paramValue;
    }
  }
  #n() {
    let params = {};
    let keys = Object.keys(this.#e[0][this.routeIndex][1]);
    for (let key of keys) {
      let value = this.#_(this.#e[0][this.routeIndex][1][key]);
      if (value !== undefined) {
        params[key] = /\%/.test(value) ? tryDecodeURIComponent(value) : value;
      }
    }
    return params;
  }
  #_(argA) {
    if (this.#e[1]) {
      return this.#e[1][argA];
    } else {
      return argA;
    }
  }
  query(argA) {
    return getQueryParam(this.url, argA);
  }
  queries(argA) {
    return getQueryParams(this.url, argA);
  }
  header(name) {
    if (name) {
      return this.raw.headers.get(name) ?? undefined;
    }
    let headersObject = {};
    this.raw.headers.forEach((value, key) => {
      headersObject[key] = value;
    });
    return headersObject;
  }
  async parseBody(argA) {
    return this.bodyCache.parsedBody ??= await parseBody(this, argA);
  }
  #r = key => {
    let {
      bodyCache: params,
      raw: value
    } = this;
    let paramValue = params[key];
    if (paramValue) {
      return paramValue;
    }
    let firstKey = Object.keys(params)[0];
    if (firstKey) {
      return params[firstKey].then(argA => {
        if (firstKey === "json") {
          argA = JSON.stringify(argA);
        }
        return new Response(argA)[key]();
      });
    } else {
      return params[key] = value[key]();
    }
  };
  json() {
    return this.#r("text").then(argA => JSON.parse(argA));
  }
  text() {
    return this.#r("text");
  }
  arrayBuffer() {
    return this.#r("arrayBuffer");
  }
  blob() {
    return this.#r("blob");
  }
  formData() {
    return this.#r("formData");
  }
  addValidatedData(argA, argB) {
    this.#x[argA] = argB;
  }
  valid(argA) {
    return this.#x[argA];
  }
  get url() {
    return this.raw.url;
  }
  get method() {
    return this.raw.method;
  }
  get [matchedRoutesKey]() {
    return this.#e;
  }
  get matchedRoutes() {
    return this.#e[0].map(([[, argA]]) => argA);
  }
  get routePath() {
    return this.#e[0].map(([[, argA]]) => argA)[this.routeIndex].path;
  }
};
var html = (str, callbacks) => {
  let result = new String(str);
  result.isEscaped = true;
  result.callbacks = callbacks;
  return result;
};
var resolveHtmlCallbacks = async (content, phase, isTopLevel, context, buffer) => {
  if (typeof content == "object" && !(content instanceof String)) {
    if (!(content instanceof Promise)) {
      content = content.toString();
    }
    if (content instanceof Promise) {
      content = await content;
    }
  }
  let callbacks = content.callbacks;
  if (!callbacks?.length) {
    return Promise.resolve(content);
  }
  if (buffer) {
    buffer[0] += content;
  } else {
    buffer = [content];
  }
  let resolved = Promise.all(callbacks.map(callback => callback({
    phase: phase,
    buffer: buffer,
    context: context
  }))).then(results => Promise.all(results.filter(Boolean).map(result => resolveHtmlCallbacks(result, phase, false, context, buffer))).then(() => buffer[0]));
  if (isTopLevel) {
    return html(await resolved, callbacks);
  } else {
    return resolved;
  }
};
var TEXT_PLAIN_CONTENT_TYPE = "text/plain; charset=UTF-8";
var contentTypeHeaders = (contentType, headers) => ({
  "Content-Type": contentType,
  ...headers
});
var Context = class {
  #x;
  #e;
  env = {};
  #t;
  finalized = false;
  error;
  #n;
  #_;
  #r;
  #i;
  #o;
  #f;
  #c;
  #s;
  #d;
  constructor(argA, argB) {
    this.#x = argA;
    if (argB) {
      this.#_ = argB.executionCtx;
      this.env = argB.env;
      this.#f = argB.notFoundHandler;
      this.#d = argB.path;
      this.#s = argB.matchResult;
    }
  }
  get req() {
    this.#e ??= new HonoRequest(this.#x, this.#d, this.#s);
    return this.#e;
  }
  get event() {
    if (this.#_ && "respondWith" in this.#_) {
      return this.#_;
    }
    throw Error("This context has no FetchEvent");
  }
  get executionCtx() {
    if (this.#_) {
      return this.#_;
    }
    throw Error("This context has no ExecutionContext");
  }
  get res() {
    return this.#r ||= new Response(null, {
      headers: this.#c ??= new Headers()
    });
  }
  set res(argA) {
    if (this.#r && argA) {
      argA = new Response(argA.body, argA);
      for (let [headerName, headerValue] of this.#r.headers.entries()) {
        if (headerName !== "content-type") {
          if (headerName === "set-cookie") {
            let setCookies = this.#r.headers.getSetCookie();
            argA.headers.delete("set-cookie");
            for (let cookie of setCookies) {
              argA.headers.append("set-cookie", cookie);
            }
          } else {
            argA.headers.set(headerName, headerValue);
          }
        }
      }
    }
    this.#r = argA;
    this.finalized = true;
  }
  render = (...argA) => {
    this.#o ??= rendered => this.html(rendered);
    return this.#o(...argA);
  };
  setLayout = argA => this.#i = argA;
  getLayout = () => this.#i;
  setRenderer = argA => {
    this.#o = argA;
  };
  header = (name, value, options) => {
    if (this.finalized) {
      this.#r = new Response(this.#r.body, this.#r);
    }
    let headers = this.#r ? this.#r.headers : this.#c ??= new Headers();
    if (value === undefined) {
      headers.delete(name);
    } else if (options?.append) {
      headers.append(name, value);
    } else {
      headers.set(name, value);
    }
  };
  status = argA => {
    this.#n = argA;
  };
  set = (argA, argB) => {
    this.#t ??= new Map();
    this.#t.set(argA, argB);
  };
  get = argA => this.#t ? this.#t.get(argA) : undefined;
  get var() {
    if (this.#t) {
      return Object.fromEntries(this.#t);
    } else {
      return {};
    }
  }
  #a(body, arg, init) {
    let headers = this.#r ? new Headers(this.#r.headers) : this.#c ?? new Headers();
    if (typeof arg == "object" && "headers" in arg) {
      let argHeaders = arg.headers instanceof Headers ? arg.headers : new Headers(arg.headers);
      for (let [name, value] of argHeaders) {
        if (name.toLowerCase() === "set-cookie") {
          headers.append(name, value);
        } else {
          headers.set(name, value);
        }
      }
    }
    if (init) {
      for (let [headerName, headerValue] of Object.entries(init)) {
        if (typeof headerValue == "string") {
          headers.set(headerName, headerValue);
        } else {
          headers.delete(headerName);
          for (let headerValueItem of headerValue) {
            headers.append(headerName, headerValueItem);
          }
        }
      }
    }
    let status = typeof arg == "number" ? arg : arg?.status ?? this.#n;
    return new Response(body, {
      status: status,
      headers: headers
    });
  }
  newResponse = (...argA) => this.#a(...argA);
  body = (body, status, headers) => this.#a(body, status, headers);
  text = (text, status, headers) => !this.#c && !this.#n && !status && !headers && !this.finalized ? new Response(text) : this.#a(text, status, contentTypeHeaders(TEXT_PLAIN_CONTENT_TYPE, headers));
  json = (object, status, headers) => this.#a(JSON.stringify(object), status, contentTypeHeaders("application/json", headers));
  html = (htmlBody, status, headers) => {
    let respond = argA => this.#a(argA, status, contentTypeHeaders("text/html; charset=UTF-8", headers));
    if (typeof htmlBody == "object") {
      return resolveHtmlCallbacks(htmlBody, 1, false, {}).then(respond);
    } else {
      return respond(htmlBody);
    }
  };
  redirect = (location, status) => {
    let url = String(location);
    this.header("Location", /[^\x00-\xFF]/.test(url) ? encodeURI(url) : url);
    return this.newResponse(null, status ?? 302);
  };
  notFound = () => {
    this.#f ??= () => new Response();
    return this.#f(this);
  };
};
var METHOD_NAME_ALL = "ALL";
var METHOD_NAME_ALL_LOWERCASE = "all";
var METHODS = ["get", "post", "put", "delete", "options", "patch"];
var ROUTER_BUILT_MESSAGE = "Can not add a route since the matcher is already built.";
var UnsupportedPathError = class extends Error {};
var COMPOSED_HANDLER = "__COMPOSED_HANDLER";
var notFoundHandler = context => context.text("404 Not Found", 404);
var errorHandler = (err, context) => {
  if ("getResponse" in err) {
    let response = err.getResponse();
    return context.newResponse(response.body, response);
  }
  console.error(err);
  return context.text("Internal Server Error", 500);
};
var HonoBase = class {
  get;
  post;
  put;
  delete;
  options;
  patch;
  all;
  on;
  use;
  router;
  getPath;
  _basePath = "/";
  #x = "/";
  routes = [];
  constructor(options = {}) {
    [...METHODS, METHOD_NAME_ALL_LOWERCASE].forEach(argA => {
      this[argA] = (firstArg, ...argB) => {
        if (typeof firstArg == "string") {
          this.#x = firstArg;
        } else {
          this.#n(argA, this.#x, firstArg);
        }
        argB.forEach(handler => {
          this.#n(argA, this.#x, handler);
        });
        return this;
      };
    });
    this.on = (argA, argB, ...argC) => {
      for (let path of [argB].flat()) {
        this.#x = path;
        for (let method of [argA].flat()) {
          argC.map(handler => {
            this.#n(method.toUpperCase(), this.#x, handler);
          });
        }
      }
      return this;
    };
    this.use = (argA, ...argB) => {
      if (typeof argA == "string") {
        this.#x = argA;
      } else {
        this.#x = "*";
        argB.unshift(argA);
      }
      argB.forEach(handler => {
        this.#n(METHOD_NAME_ALL, this.#x, handler);
      });
      return this;
    };
    let {
      strict: strict,
      ...restOptions
    } = options;
    Object.assign(this, restOptions);
    this.getPath = strict ?? true ? options.getPath ?? getPath : getPathNoStrict;
  }
  #e() {
    let clonedApp = new HonoBase({
      router: this.router,
      getPath: this.getPath
    });
    clonedApp.errorHandler = this.errorHandler;
    clonedApp.#t = this.#t;
    clonedApp.routes = this.routes;
    return clonedApp;
  }
  #t = notFoundHandler;
  errorHandler = errorHandler;
  route(path, app) {
    let subApp = this.basePath(path);
    app.routes.map(route => {
      let handler;
      if (app.errorHandler === errorHandler) {
        handler = route.handler;
      } else {
        handler = async (argA, argB) => (await compose([], app.errorHandler)(argA, () => route.handler(argA, argB))).res;
        handler[COMPOSED_HANDLER] = route.handler;
      }
      subApp.#n(route.method, route.path, handler);
    });
    return this;
  }
  basePath(path) {
    let subApp = this.#e();
    subApp._basePath = mergePath(this._basePath, path);
    return subApp;
  }
  onError = argA => {
    this.errorHandler = argA;
    return this;
  };
  notFound = argA => {
    this.#t = argA;
    return this;
  };
  mount(path, handler, options) {
    let replaceRequest;
    let optionHandler;
    if (options) {
      if (typeof options == "function") {
        optionHandler = options;
      } else {
        optionHandler = options.optionHandler;
        if (options.replaceRequest === false) {
          replaceRequest = argA => argA;
        } else {
          replaceRequest = options.replaceRequest;
        }
      }
    }
    let getOptions = optionHandler ? context => {
      let optionsResult = optionHandler(context);
      if (Array.isArray(optionsResult)) {
        return optionsResult;
      } else {
        return [optionsResult];
      }
    } : context => {
      let executionCtx;
      try {
        executionCtx = context.executionCtx;
      } catch {}
      return [context.env, executionCtx];
    };
    replaceRequest ||= (() => {
      let basePath = mergePath(this._basePath, path);
      let basePathLength = basePath === "/" ? 0 : basePath.length;
      return request => {
        let url = new URL(request.url);
        url.pathname = url.pathname.slice(basePathLength) || "/";
        return new Request(url, request);
      };
    })();
    let mountedHandler = async (context, next) => {
      let response = await handler(replaceRequest(context.req.raw), ...getOptions(context));
      if (response) {
        return response;
      }
      await next();
    };
    this.#n(METHOD_NAME_ALL, mergePath(path, "*"), mountedHandler);
    return this;
  }
  #n(method, path, handler) {
    method = method.toUpperCase();
    path = mergePath(this._basePath, path);
    let route = {
      basePath: this._basePath,
      path: path,
      method: method,
      handler: handler
    };
    this.router.add(method, path, [handler, route]);
    this.routes.push(route);
  }
  #_(argA, argB) {
    if (argA instanceof Error) {
      return this.errorHandler(argA, argB);
    }
    throw argA;
  }
  #r(request, executionCtx, env, method) {
    if (method === "HEAD") {
      return (async () => new Response(null, await this.#r(request, executionCtx, env, "GET")))();
    }
    let path = this.getPath(request, {
      env: env
    });
    let matchResult = this.router.match(method, path);
    let context = new Context(request, {
      path: path,
      matchResult: matchResult,
      env: env,
      executionCtx: executionCtx,
      notFoundHandler: this.#t
    });
    if (matchResult[0].length === 1) {
      let response;
      try {
        response = matchResult[0][0][0][0](context, async () => {
          context.res = await this.#t(context);
        });
      } catch (error) {
        return this.#_(error, context);
      }
      if (response instanceof Promise) {
        return response.then(argA => argA || (context.finalized ? context.res : this.#t(context))).catch(argA => this.#_(argA, context));
      } else {
        return response ?? this.#t(context);
      }
    }
    let composed = compose(matchResult[0], this.errorHandler, this.#t);
    return (async () => {
      try {
        let result = await composed(context);
        if (!result.finalized) {
          throw new Error("Context is not finalized. Did you forget to return a Response object or `await next()`?");
        }
        return result.res;
      } catch (error) {
        return this.#_(error, context);
      }
    })();
  }
  fetch = (argA, ...argB) => this.#r(argA, argB[1], argB[0], argA.method);
  request = (input, requestInit, env, executionCtx) => input instanceof Request ? this.fetch(requestInit ? new Request(input, requestInit) : input, env, executionCtx) : (input = input.toString(), this.fetch(new Request(/^https?:\/\//.test(input) ? input : "http://localhost" + mergePath("/", input), requestInit), env, executionCtx));
  fire = () => {
    addEventListener("fetch", argA => {
      argA.respondWith(this.#r(argA.request, argA, undefined, argA.request.method));
    });
  };
};
var EMPTY_MATCH_PARAMS = [];
function matchRoute(method, path) {
  let matchers = this.buildAllMatchers();
  let match = (requestMethod, requestPath) => {
    let matcher = matchers[requestMethod] || matchers[METHOD_NAME_ALL];
    let cachedMatch = matcher[2][requestPath];
    if (cachedMatch) {
      return cachedMatch;
    }
    let pathMatch = requestPath.match(matcher[0]);
    if (!pathMatch) {
      return [[], EMPTY_MATCH_PARAMS];
    }
    let paramIndex = pathMatch.indexOf("", 1);
    return [matcher[1][paramIndex], pathMatch];
  };
  this.match = match;
  return match(method, path);
}
var PARAM_REGEXP = "[^/]+";
var WILDCARD_REGEXP = ".*";
var OPTIONAL_WILDCARD_REGEXP = "(?:|/.*)";
var unsupportedPathSignal = Symbol();
var ESCAPE_CHARS = new Set(".\\+*[^]$()");
function comparePaths(a, b) {
  if (a.length === 1) {
    if (b.length === 1) {
      if (a < b) {
        return -1;
      } else {
        return 1;
      }
    } else {
      return -1;
    }
  } else if (b.length === 1 || a === WILDCARD_REGEXP || a === OPTIONAL_WILDCARD_REGEXP) {
    return 1;
  } else if (b === WILDCARD_REGEXP || b === OPTIONAL_WILDCARD_REGEXP) {
    return -1;
  } else if (a === PARAM_REGEXP) {
    return 1;
  } else if (b === PARAM_REGEXP) {
    return -1;
  } else if (a.length === b.length) {
    if (a < b) {
      return -1;
    } else {
      return 1;
    }
  } else {
    return b.length - a.length;
  }
}
var RegExpNode = class {
  #x;
  #e;
  #t = Object.create(null);
  insert(pathSegments, handler, params, state, isStatic) {
    if (pathSegments.length === 0) {
      if (this.#x !== undefined) {
        throw unsupportedPathSignal;
      }
      if (isStatic) {
        return;
      }
      this.#x = handler;
      return;
    }
    let [segment, ...restSegments] = pathSegments;
    let segmentMatch = segment === "*" ? restSegments.length === 0 ? ["", "", WILDCARD_REGEXP] : ["", "", PARAM_REGEXP] : segment === "/*" ? ["", "", OPTIONAL_WILDCARD_REGEXP] : segment.match(/^\:([^\{\}]+)(?:\{(.+)\})?$/);
    let childNode;
    if (segmentMatch) {
      let paramName = segmentMatch[1];
      let paramPattern = segmentMatch[2] || PARAM_REGEXP;
      if (paramName && segmentMatch[2] && (paramPattern === ".*" || (paramPattern = paramPattern.replace(/^\((?!\?:)(?=[^)]+\)$)/, "(?:"), /\((?!\?:)/.test(paramPattern)))) {
        throw unsupportedPathSignal;
      }
      childNode = this.#t[paramPattern];
      if (!childNode) {
        if (Object.keys(this.#t).some(existingPattern => existingPattern !== WILDCARD_REGEXP && existingPattern !== OPTIONAL_WILDCARD_REGEXP)) {
          throw unsupportedPathSignal;
        }
        if (isStatic) {
          return;
        }
        childNode = this.#t[paramPattern] = new RegExpNode();
        if (paramName !== "") {
          childNode.#e = state.varIndex++;
        }
      }
      if (!isStatic && paramName !== "") {
        params.push([paramName, childNode.#e]);
      }
    } else {
      childNode = this.#t[segment];
      if (!childNode) {
        if (Object.keys(this.#t).some(existingKey => existingKey.length > 1 && existingKey !== WILDCARD_REGEXP && existingKey !== OPTIONAL_WILDCARD_REGEXP)) {
          throw unsupportedPathSignal;
        }
        if (isStatic) {
          return;
        }
        childNode = this.#t[segment] = new RegExpNode();
      }
    }
    childNode.insert(restSegments, handler, params, state, isStatic);
  }
  buildRegExpStr() {
    let parts = Object.keys(this.#t).sort(comparePaths).map(key => {
      let node = this.#t[key];
      return (typeof node.#e == "number" ? "(" + key + ")@" + node.#e : ESCAPE_CHARS.has(key) ? "\\" + key : key) + node.buildRegExpStr();
    });
    if (typeof this.#x == "number") {
      parts.unshift("#" + this.#x);
    }
    if (parts.length === 0) {
      return "";
    } else if (parts.length === 1) {
      return parts[0];
    } else {
      return "(?:" + parts.join("|") + ")";
    }
  }
};
var RegExpTrie = class {
  #x = {
    varIndex: 0
  };
  #e = new RegExpNode();
  insert(path, handler, isStatic) {
    let groups = [];
    let marks = [];
    for (let groupIndex = 0;;) {
      let found = false;
      path = path.replace(/\{[^}]+\}/g, match => {
        let mark = "@\\" + groupIndex;
        marks[groupIndex] = [mark, match];
        groupIndex++;
        found = true;
        return mark;
      });
      if (!found) {
        break;
      }
    }
    let tokens = path.match(/(?::[^\/]+)|(?:\/\*$)|./g) || [];
    for (let markIndex = marks.length - 1; markIndex >= 0; markIndex--) {
      let [mark] = marks[markIndex];
      for (let tokenIndex = tokens.length - 1; tokenIndex >= 0; tokenIndex--) {
        if (tokens[tokenIndex].indexOf(mark) !== -1) {
          tokens[tokenIndex] = tokens[tokenIndex].replace(mark, marks[markIndex][1]);
          break;
        }
      }
    }
    this.#e.insert(tokens, handler, groups, this.#x, isStatic);
    return groups;
  }
  buildRegExp() {
    let regexpStr = this.#e.buildRegExpStr();
    if (regexpStr === "") {
      return [/^$/, [], []];
    }
    let index = 0;
    let params = [];
    let groups = [];
    regexpStr = regexpStr.replace(/#(\d+)|@(\d+)|\.\*\$/g, (full, hashIndex, atIndex) => hashIndex !== undefined ? (params[++index] = Number(hashIndex), "$()") : (atIndex !== undefined && (groups[Number(atIndex)] = ++index), ""));
    return [new RegExp("^" + regexpStr), params, groups];
  }
};
var emptyMatcher = [/^$/, [], Object.create(null)];
var matcherCache = Object.create(null);
function getMatcher(path) {
  return matcherCache[path] ??= new RegExp(path === "*" ? "" : "^" + path.replace(/\/\*$|([.\\+*[^\]$()])/g, (match, escaped) => escaped ? "\\" + escaped : "(?:|/.*)") + "$");
}
function clearMatcherCache() {
  matcherCache = Object.create(null);
}
function buildAllMatchers(routes) {
  let trie = new RegExpTrie();
  let handlerMaps = [];
  if (routes.length === 0) {
    return emptyMatcher;
  }
  let sortedRoutes = routes.map(route => [!/\*|\/:/.test(route[0]), ...route]).sort(([isStaticRoute, pathA], [isStaticB, pathB]) => isStaticRoute ? 1 : isStaticB ? -1 : pathA.length - pathB.length);
  let staticMatchers = Object.create(null);
  for (let routeIndex = 0, handlerIndex = -1, routesLength = sortedRoutes.length; routeIndex < routesLength; routeIndex++) {
    let [isStatic, routePath, handlers] = sortedRoutes[routeIndex];
    if (isStatic) {
      staticMatchers[routePath] = [handlers.map(([methodName]) => [methodName, Object.create(null)]), EMPTY_MATCH_PARAMS];
    } else {
      handlerIndex++;
    }
    let inserted;
    try {
      inserted = trie.insert(routePath, handlerIndex, isStatic);
    } catch (error) {
      throw error === unsupportedPathSignal ? new UnsupportedPathError(routePath) : error;
    }
    if (!isStatic) {
      handlerMaps[handlerIndex] = handlers.map(([method, valueIndex]) => {
        let params = Object.create(null);
        for (valueIndex -= 1; valueIndex >= 0; valueIndex--) {
          let [paramName, paramIndex] = inserted[valueIndex];
          params[paramName] = paramIndex;
        }
        return [method, params];
      });
    }
  }
  let [regexp, paramMap, indexMap] = trie.buildRegExp();
  for (let i = 0, handlerMapsLength = handlerMaps.length; i < handlerMapsLength; i++) {
    for (let j = 0, methodsLength = handlerMaps[i].length; j < methodsLength; j++) {
      let methodMap = handlerMaps[i][j]?.[1];
      if (!methodMap) {
        continue;
      }
      let methodNames = Object.keys(methodMap);
      for (let k = 0, methodNamesLength = methodNames.length; k < methodNamesLength; k++) {
        methodMap[methodNames[k]] = indexMap[methodMap[methodNames[k]]];
      }
    }
  }
  let result = [];
  for (let indexKey in paramMap) {
    result[indexKey] = handlerMaps[paramMap[indexKey]];
  }
  return [regexp, result, staticMatchers];
}
function findMatcher(matchers, path) {
  if (matchers) {
    for (let key of Object.keys(matchers).sort((a, b) => b.length - a.length)) {
      if (getMatcher(key).test(path)) {
        return [...matchers[key]];
      }
    }
  }
}
var RegExpRouter = class {
  name = "RegExpRouter";
  #x;
  #e;
  constructor() {
    this.#x = {
      [METHOD_NAME_ALL]: Object.create(null)
    };
    this.#e = {
      [METHOD_NAME_ALL]: Object.create(null)
    };
  }
  add(method, path, handler) {
    let matchers = this.#x;
    let methodMatchers = this.#e;
    if (!matchers || !methodMatchers) {
      throw new Error(ROUTER_BUILT_MESSAGE);
    }
    if (!matchers[method]) {
      [matchers, methodMatchers].forEach(argA => {
        argA[method] = Object.create(null);
        Object.keys(argA[METHOD_NAME_ALL]).forEach(key => {
          argA[method][key] = [...argA[METHOD_NAME_ALL][key]];
        });
      });
    }
    if (path === "/*") {
      path = "*";
    }
    let paramCount = (path.match(/\/:/g) || []).length;
    if (/\*$/.test(path)) {
      let matcher = getMatcher(path);
      if (method === METHOD_NAME_ALL) {
        Object.keys(matchers).forEach(argA => {
          matchers[argA][path] ||= findMatcher(matchers[argA], path) || findMatcher(matchers[METHOD_NAME_ALL], path) || [];
        });
      } else {
        matchers[method][path] ||= findMatcher(matchers[method], path) || findMatcher(matchers[METHOD_NAME_ALL], path) || [];
      }
      Object.keys(matchers).forEach(argA => {
        if (method === METHOD_NAME_ALL || method === argA) {
          Object.keys(matchers[argA]).forEach(key => {
            if (matcher.test(key)) {
              matchers[argA][key].push([handler, paramCount]);
            }
          });
        }
      });
      Object.keys(methodMatchers).forEach(argA => {
        if (method === METHOD_NAME_ALL || method === argA) {
          Object.keys(methodMatchers[argA]).forEach(key => matcher.test(key) && methodMatchers[argA][key].push([handler, paramCount]));
        }
      });
      return;
    }
    let patterns = checkOptionalParameter(path) || [path];
    for (let patternIndex = 0, patternsLength = patterns.length; patternIndex < patternsLength; patternIndex++) {
      let pattern = patterns[patternIndex];
      Object.keys(methodMatchers).forEach(argA => {
        if (method === METHOD_NAME_ALL || method === argA) {
          methodMatchers[argA][pattern] ||= [...(findMatcher(matchers[argA], pattern) || findMatcher(matchers[METHOD_NAME_ALL], pattern) || [])];
          methodMatchers[argA][pattern].push([handler, paramCount - patternsLength + patternIndex + 1]);
        }
      });
    }
  }
  match = matchRoute;
  buildAllMatchers() {
    let result = Object.create(null);
    Object.keys(this.#e).concat(Object.keys(this.#x)).forEach(argA => {
      result[argA] ||= this.#t(argA);
    });
    this.#x = this.#e = undefined;
    clearMatcherCache();
    return result;
  }
  #t(method) {
    let result = [];
    let isAllMethod = method === METHOD_NAME_ALL;
    [this.#x, this.#e].forEach(matchers => {
      let keys = matchers[method] ? Object.keys(matchers[method]).map(argA => [argA, matchers[method][argA]]) : [];
      if (keys.length !== 0) {
        isAllMethod ||= true;
        result.push(...keys);
      } else if (method !== METHOD_NAME_ALL) {
        result.push(...Object.keys(matchers[METHOD_NAME_ALL]).map(argA => [argA, matchers[METHOD_NAME_ALL][argA]]));
      }
    });
    if (isAllMethod) {
      return buildAllMatchers(result);
    } else {
      return null;
    }
  }
};
var SmartRouter = class {
  name = "SmartRouter";
  #x = [];
  #e = [];
  constructor(argA) {
    this.#x = argA.routers;
  }
  add(method, path, handler) {
    if (!this.#e) {
      throw new Error(ROUTER_BUILT_MESSAGE);
    }
    this.#e.push([method, path, handler]);
  }
  match(method, path) {
    if (!this.#e) {
      throw new Error("Fatal error");
    }
    let matchers = this.#x;
    let methodMatchers = this.#e;
    let length = matchers.length;
    let index = 0;
    let result;
    for (; index < length; index++) {
      let matcher = matchers[index];
      try {
        for (let j = 0, length2 = methodMatchers.length; j < length2; j++) {
          matcher.add(...methodMatchers[j]);
        }
        result = matcher.match(method, path);
      } catch (error) {
        if (error instanceof UnsupportedPathError) {
          continue;
        }
        throw error;
      }
      this.match = matcher.match.bind(matcher);
      this.#x = [matcher];
      this.#e = undefined;
      break;
    }
    if (index === length) {
      throw new Error("Fatal error");
    }
    this.name = "SmartRouter + " + this.activeRouter.name;
    return result;
  }
  get activeRouter() {
    if (this.#e || this.#x.length !== 1) {
      throw new Error("No active router has been determined yet.");
    }
    return this.#x[0];
  }
};
var EMPTY_TRIE_PARAMS = Object.create(null);
var TrieNode = class {
  #x;
  #e;
  #t;
  #n = 0;
  #_ = EMPTY_TRIE_PARAMS;
  constructor(path, handler, methods) {
    this.#e = methods || Object.create(null);
    this.#x = [];
    if (path && handler) {
      let methodsMap = Object.create(null);
      methodsMap[path] = {
        handler: handler,
        possibleKeys: [],
        score: 0
      };
      this.#x = [methodsMap];
    }
    this.#t = [];
  }
  insert(path, method, handler) {
    this.#n = ++this.#n;
    let self = this;
    let segments = splitRoutingPath(method);
    let params = [];
    for (let index = 0, length = segments.length; index < length; index++) {
      let segment = segments[index];
      let nextSegment = segments[index + 1];
      let pattern = getPattern(segment, nextSegment);
      let label = Array.isArray(pattern) ? pattern[0] : segment;
      if (label in self.#e) {
        self = self.#e[label];
        if (pattern) {
          params.push(pattern[1]);
        }
        continue;
      }
      self.#e[label] = new TrieNode();
      if (pattern) {
        self.#t.push(pattern);
        params.push(pattern[1]);
      }
      self = self.#e[label];
    }
    self.#x.push({
      [path]: {
        handler: handler,
        possibleKeys: params.filter((argA, argB, argC) => argC.indexOf(argA) === argB),
        score: this.#n
      }
    });
    return self;
  }
  #r(router, method, path, context) {
    let matched = [];
    for (let index = 0, routersLength = router.#x.length; index < routersLength; index++) {
      let candidateRouter = router.#x[index];
      let methodMatcher = candidateRouter[method] || candidateRouter[METHOD_NAME_ALL];
      let scores = {};
      if (methodMatcher !== undefined && (methodMatcher.params = Object.create(null), matched.push(methodMatcher), path !== EMPTY_TRIE_PARAMS || context && context !== EMPTY_TRIE_PARAMS)) {
        for (let keyIndex = 0, possibleKeysLength = methodMatcher.possibleKeys.length; keyIndex < possibleKeysLength; keyIndex++) {
          let possibleKey = methodMatcher.possibleKeys[keyIndex];
          let score = scores[methodMatcher.score];
          methodMatcher.params[possibleKey] = context?.[possibleKey] && !score ? context[possibleKey] : path[possibleKey] ?? context?.[possibleKey];
          scores[methodMatcher.score] = true;
        }
      }
    }
    return matched;
  }
  search(method, path) {
    let matched = [];
    this.#_ = EMPTY_TRIE_PARAMS;
    let currentNodes = [this];
    let pathSegments = splitPath(path);
    let wildcardMatches = [];
    for (let segmentIndex = 0, segmentsLength = pathSegments.length; segmentIndex < segmentsLength; segmentIndex++) {
      let segment = pathSegments[segmentIndex];
      let isLastSegment = segmentIndex === segmentsLength - 1;
      let nextNodes = [];
      for (let nodeIndex = 0, nodesLength = currentNodes.length; nodeIndex < nodesLength; nodeIndex++) {
        let node = currentNodes[nodeIndex];
        let staticChild = node.#e[segment];
        if (staticChild) {
          staticChild.#_ = node.#_;
          if (isLastSegment) {
            if (staticChild.#e["*"]) {
              matched.push(...this.#r(staticChild.#e["*"], method, node.#_));
            }
            matched.push(...this.#r(staticChild, method, node.#_));
          } else {
            nextNodes.push(staticChild);
          }
        }
        for (let patternIndex = 0, patternsLength = node.#t.length; patternIndex < patternsLength; patternIndex++) {
          let patternEntry = node.#t[patternIndex];
          let nodeParams = node.#_ === EMPTY_TRIE_PARAMS ? {} : {
            ...node.#_
          };
          if (patternEntry === "*") {
            let wildcardChild = node.#e["*"];
            if (wildcardChild) {
              matched.push(...this.#r(wildcardChild, method, node.#_));
              wildcardChild.#_ = nodeParams;
              nextNodes.push(wildcardChild);
            }
            continue;
          }
          let [label, paramKey, matcher] = patternEntry;
          if (!segment && !(matcher instanceof RegExp)) {
            continue;
          }
          let patternChild = node.#e[label];
          let remainingPath = pathSegments.slice(segmentIndex).join("/");
          if (matcher instanceof RegExp) {
            let regexMatch = matcher.exec(remainingPath);
            if (regexMatch) {
              nodeParams[paramKey] = regexMatch[0];
              matched.push(...this.#r(patternChild, method, node.#_, nodeParams));
              if (Object.keys(patternChild.#e).length) {
                patternChild.#_ = nodeParams;
                let slashCount = regexMatch[0].match(/\//)?.length ?? 0;
                (wildcardMatches[slashCount] ||= []).push(patternChild);
              }
              continue;
            }
          }
          if (matcher === true || matcher.test(segment)) {
            nodeParams[paramKey] = segment;
            if (isLastSegment) {
              matched.push(...this.#r(patternChild, method, nodeParams, node.#_));
              if (patternChild.#e["*"]) {
                matched.push(...this.#r(patternChild.#e["*"], method, nodeParams, node.#_));
              }
            } else {
              patternChild.#_ = nodeParams;
              nextNodes.push(patternChild);
            }
          }
        }
      }
      currentNodes = nextNodes.concat(wildcardMatches.shift() ?? []);
    }
    if (matched.length > 1) {
      matched.sort((argA, argB) => argA.score - argB.score);
    }
    return [matched.map(({
      handler: argA,
      params: argB
    }) => [argA, argB])];
  }
};
var TrieRouter = class {
  name = "TrieRouter";
  #x;
  constructor() {
    this.#x = new TrieNode();
  }
  add(path, method, handler) {
    let patterns = checkOptionalParameter(method);
    if (patterns) {
      for (let index = 0, length = patterns.length; index < length; index++) {
        this.#x.insert(path, patterns[index], handler);
      }
      return;
    }
    this.#x.insert(path, method, handler);
  }
  match(method, path) {
    return this.#x.search(method, path);
  }
};
var Hono = class extends HonoBase {
  constructor(argA = {}) {
    super(argA);
    this.router = argA.router ?? new SmartRouter({
      routers: [new RegExpRouter(), new TrieRouter()]
    });
  }
};
import { createRequire } from "module";
function isNodeEnvironment() {
  if (typeof globalThis.addEventListener !== "undefined") {
    return false;
  } else {
    if (typeof process !== "undefined" && process.versions) {
      process.versions.node;
    }
    return true;
  }
}
var appConfig;
var isNode = isNodeEnvironment;
function normalizeConfig(config) {
  if (config.token_prefix === "/" || config.token_prefix === "//" || config.token_prefix === "") {
    config.token_prefix = "/default/";
    config.default_password = true;
  }
  return config;
}
function loadConfig(onConfig) {
  if (!isNode()) {
    appConfig = {
      proxy_url: "http://localhost:5006",
      token_prefix: "/user22334455/",
      local_listen_port: 5006
    };
    console.log("Configuration loaded:", appConfig);
    appConfig = normalizeConfig(appConfig);
    onConfig(appConfig);
  } else {
    console.log("node environment!");
    let moduleUrl;
    if (import.meta?.url) {
      moduleUrl = import.meta.url;
    } else if (typeof __filename !== "undefined") {
      moduleUrl = "file://" + __filename;
    } else {
      moduleUrl = "file://";
    }
    let nodeRequire = createRequire(moduleUrl)("fs");
    try {
      let configText = nodeRequire.readFileSync("./config.json", "utf8");
      appConfig = JSON.parse(configText);
      console.log("Configuration loaded:", appConfig);
      appConfig = normalizeConfig(appConfig);
      onConfig(appConfig);
    } catch (error) {
      console.error("Error loading the configuration file:", error);
    }
  }
}
function getConfig() {
  if (isNode()) {
    if (appConfig === undefined) {
      return {
        proxy_url: globalThis.proxy_url || "http://localhost:5006",
        local_listen_port: globalThis.local_listen_port || 5006,
        token_prefix: globalThis.token_prefix || "/user22334455/"
      };
    } else {
      if (!("token_prefix" in appConfig)) {
        appConfig.token_prefix = globalThis.token_prefix || (process.env.NODE_ENV !== "test" ? "/user22334455/" : undefined);
      }
      return appConfig;
    }
  } else {
    appConfig = {
      proxy_url: globalThis.proxy_url,
      token_prefix: globalThis.token_prefix,
      local_listen_port: 443
    };
    appConfig = normalizeConfig(appConfig);
    return appConfig;
  }
}
var loginHosts = ["telegram.org"];
function isLoginHost(url) {
  let matched = false;
  loginHosts.forEach(host => {
    if (url.includes(host)) {
      matched = true;
    }
  });
  return matched;
}
var specialSitePatterns = ["telegram.org/service_worker.js", "elcomercio.pe", "exchangebank.com"];
function isSpecialSite(url) {
  if (!url || typeof url != "string") {
    return false;
  }
  let matched = false;
  specialSitePatterns.map(pattern => {
    if (url.includes(pattern)) {
      matched = true;
    }
  });
  return matched;
}
function rewriteJavaScript(source, pattern, replacement) {
  let length = source.length;
  let index = 0;
  let copyIndex = 0;
  let result = "";
  let previousToken = ";";
  let expressionChars = "(,;:!&|?=+-*~<>{}[]^%";
  let keywordSet = new Set(["return", "throw", "typeof", "delete", "instanceof", "in", "of", "new", "void", "yield", "await", "case", "do", "else"]);
  function emitReplaced(end) {
    if (copyIndex < end) {
      result += source.slice(copyIndex, end).replace(pattern, replacement);
    }
    copyIndex = end;
  }
  function emitRaw(end) {
    if (copyIndex < end) {
      result += source.slice(copyIndex, end);
    }
    copyIndex = end;
  }
  function isAfterKeyword(position) {
    let cursor = position - 1;
    while (cursor >= 0 && /[\s\n\r\t]/.test(source[cursor])) {
      cursor--;
    }
    if (cursor < 0 || !/[a-zA-Z_$]/.test(source[cursor])) {
      return false;
    }
    let wordEnd = cursor + 1;
    while (cursor >= 0 && /[a-zA-Z0-9_$]/.test(source[cursor])) {
      cursor--;
    }
    let word = source.slice(cursor + 1, wordEnd);
    return !!keywordSet.has(word) && (!(cursor >= 0) || source[cursor] !== ".");
  }
  while (index < length) {
    let char = source[index];
    if (char === "/" && source[index + 1] === "*") {
      emitReplaced(index);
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
    if (char === "/" && (expressionChars.indexOf(previousToken) !== -1 || isAfterKeyword(index))) {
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
        while (flagsEnd < length && /[gimsuy]/.test(source[flagsEnd])) {
          flagsEnd++;
        }
        let nextChar = source[flagsEnd];
        if (nextChar === undefined || /[\s)\],;:!&|?+\-*=<>}.]/.test(nextChar)) {
          emitReplaced(index);
          emitRaw(flagsEnd);
          index = flagsEnd;
          previousToken = "/";
          continue;
        }
      }
    }
    if (char === "/" && source[index + 1] === "/") {
      emitReplaced(index);
      let lineCommentEnd = index + 2;
      while (lineCommentEnd < length && source[lineCommentEnd] !== "\n") {
        lineCommentEnd++;
      }
      emitRaw(lineCommentEnd);
      index = lineCommentEnd;
      previousToken = "/";
      continue;
    }
    if (char === "\"" || char === "'" || char === "`") {
      emitReplaced(index);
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
            if (exprChar === "\"" || exprChar === "'" || exprChar === "`") {
              let nestedQuote = exprChar;
              for (templateEnd++; templateEnd < length;) {
                let nestedChar = source[templateEnd];
                if (nestedChar === "\\") {
                  templateEnd += 2;
                  continue;
                }
                if (nestedQuote === "`" && nestedChar === "$" && source[templateEnd + 1] === "{") {
                  let nestedBraceDepth = 1;
                  let nestedEnd = templateEnd + 2;
                  while (nestedEnd < length && nestedBraceDepth > 0) {
                    let nestedChar2 = source[nestedEnd];
                    if (nestedChar2 === "{") {
                      nestedBraceDepth++;
                    } else if (nestedChar2 === "}") {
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
          result += rewriteJavaScript(source.slice(exprStart, exprEnd), pattern, replacement);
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
  emitReplaced(length);
  return result;
}
var siteSpecificReplacements = [{
  domain: "google.com",
  replacements: [{
    regex: /;\w+?\.integrity='sha.+?';/,
    replacement: ";"
  }]
}];
var identifierReplacements = [{
  regex: /(?<![-\w])location(?![-\w])/,
  replacement: "___location"
}, {
  regex: /\bnavigator.serviceWorker\b/,
  replacement: "navigator.___serviceWorker"
}, {
  regex: /\bdocument.requestStorageAccessFor\b/,
  replacement: "document.___requestStorageAccessFor"
}];
function rewriteSrcset(srcset, rewrite) {
  let isWhitespace = char => char === " " || char === "\t" || char === "\n" || char === "\r" || char === "\f";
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
function rewriteInlineScript({
  body: body,
  proxy_real_host: proxyRealHost,
  proxy_real_protocol: proxyRealProtocol,
  proxy_url_prefix: proxyUrlPrefix,
  token_prefix: tokenPrefix = "/user22334455/",
  skipUrlRewrite = false,
  skipIdentifierRewrite = false
}) {
  let result = String(body);
  if (typeof body == "string") {
    body.indexOf("document.URL");
  }
  if (!skipUrlRewrite) {
    siteSpecificReplacements.forEach(siteRule => {
      if (proxyRealHost.includes(siteRule.domain)) {
        siteRule.replacements.forEach(replacementRule => {
          result = result.replace(new RegExp(replacementRule.regex, "g"), replacementRule.replacement);
        });
      }
    });
  }
  if (!skipIdentifierRewrite) {
    identifierReplacements.forEach(({
      regex: regex,
      replacement: replacement
    }) => {
      result = rewriteJavaScript(result, new RegExp(regex, "g"), replacement);
    });
    result = result.replace(/\bwindow\.location\.href\b/g, "window.___location.href");
  }
  if (!skipUrlRewrite) {
    result = result.replace(/<script[^>]*>/gi, scriptTag => scriptTag.replace(/\s+integrity\s*=\s*['\"][^'\"]*['\"]/i, ""));
    result = result.replace(/<link[^>]*>/gi, linkTag => linkTag.replace(/\s+integrity\s*=\s*['\"][^'\"]*['\"]/i, ""));
  }
  if (!isLoginHost(proxyRealHost) && !skipUrlRewrite) {
    let rewriteUrlValue = url => {
      let hasTokenPrefix = proxyUrlPrefix.endsWith(tokenPrefix) && tokenPrefix.length > 0 && proxyUrlPrefix.length > tokenPrefix.length ? proxyUrlPrefix.slice(0, -tokenPrefix.length) : "";
      url = url.replace(/(url)\s*\(\s*([^)'\"\s]+)\s*\)/g, (match, quote, matchedUrl) => {
        let entityPrefix = "";
        let entityMatch = matchedUrl.match(/^(&quot;|&#34;|&apos;|&#39;)/i);
        if (entityMatch && matchedUrl.length > entityMatch[1].length * 2 && matchedUrl.slice(-entityMatch[1].length).toLowerCase() === entityMatch[1].toLowerCase()) {
          entityPrefix = entityMatch[1];
          matchedUrl = matchedUrl.slice(entityPrefix.length, matchedUrl.length - entityPrefix.length);
        }
        if (matchedUrl.startsWith("data:") || matchedUrl.startsWith("#") || matchedUrl.startsWith(proxyUrlPrefix) || matchedUrl.startsWith(tokenPrefix) || hasTokenPrefix && matchedUrl.startsWith(hasTokenPrefix)) {
          return match;
        }
        let normalizedUrl = matchedUrl;
        if (normalizedUrl.match(/^https?:\/\//i)) {
          let protocol = normalizedUrl.split("://")[0];
          let rest = normalizedUrl.split("://")[1];
          normalizedUrl = proxyUrlPrefix + protocol + "/" + rest;
        } else if (!normalizedUrl.match(/^[a-z]+:/i)) {
          if (normalizedUrl.startsWith("//")) {
            normalizedUrl = proxyUrlPrefix + "https/" + normalizedUrl.slice(2);
          } else if (normalizedUrl.startsWith("/")) {
            normalizedUrl = proxyUrlPrefix + proxyRealProtocol + "/" + proxyRealHost + normalizedUrl;
          } else {
            normalizedUrl = proxyUrlPrefix + proxyRealProtocol + "/" + proxyRealHost + "/" + normalizedUrl;
          }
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
        if (cursor >= 0 && source[cursor] === "/" && (source.substring(cursor + 1, startIndex).match(/\\/g) || []).length % 2 === 0) {
          let nextIndex = startIndex + 1;
          let maxDepth = 100;
          while (nextIndex < source.length && nextIndex < startIndex + maxDepth && source[nextIndex] !== "/") {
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
      let quotedUrlPattern = /([\"'])((https?:\/\/[^'\"\s]+)|(\/[^'\"\s]*))[\"']/gi;
      url = url.replace(quotedUrlPattern, (match, quote, matchedUrl, offset, rest, suffix, trailing) => {
        {
          let candidateUrl = matchedUrl || rest;
          if (!candidateUrl || candidateUrl.startsWith(proxyUrlPrefix) || candidateUrl.startsWith(tokenPrefix) || hasTokenPrefix && candidateUrl.startsWith(hasTokenPrefix) || findClosingQuote(trailing, suffix) || findClosingParen(trailing, suffix)) {
            return match;
          }
          let rewrittenUrl = candidateUrl;
          if (candidateUrl.match(/^https?:\/\//i)) {
            let protocol = candidateUrl.split("://")[0];
            let restPart = candidateUrl.split("://")[1];
            rewrittenUrl = proxyUrlPrefix + protocol + "/" + restPart;
          } else if (!candidateUrl.match(/^[a-z]+:/i)) {
            if (candidateUrl.startsWith("//")) {
              rewrittenUrl = proxyUrlPrefix + "https/" + candidateUrl.slice(2);
            } else if (candidateUrl.startsWith("/")) {
              rewrittenUrl = proxyUrlPrefix + proxyRealProtocol + "/" + proxyRealHost + candidateUrl;
            } else {
              rewrittenUrl = proxyUrlPrefix + proxyRealProtocol + "/" + proxyRealHost + "/" + candidateUrl;
            }
          }
          return quote + rewrittenUrl + quote;
        }
      });
      let rewriteUrl = targetUrl => {
        if (!targetUrl || targetUrl.startsWith(proxyUrlPrefix) || targetUrl.startsWith(tokenPrefix) || hasTokenPrefix && targetUrl.startsWith(hasTokenPrefix)) {
          return targetUrl;
        }
        if (targetUrl.match(/^https?:\/\//i)) {
          let protocol = targetUrl.split("://")[0];
          let rest = targetUrl.split("://")[1];
          return proxyUrlPrefix + protocol + "/" + rest;
        }
        if (targetUrl.match(/^[a-z]+:/i)) {
          return targetUrl;
        } else if (targetUrl.startsWith("//")) {
          return proxyUrlPrefix + "https/" + targetUrl.slice(2);
        } else if (targetUrl.startsWith("/")) {
          return proxyUrlPrefix + proxyRealProtocol + "/" + proxyRealHost + targetUrl;
        } else {
          return proxyUrlPrefix + proxyRealProtocol + "/" + proxyRealHost + "/" + targetUrl;
        }
      };
      let srcsetPattern = /\b(srcset|imagesrcset)\s*=\s*(["'])([^"']*)\2/gi;
      url = url.replace(srcsetPattern, (fullMatch, attrName, quoteChar, srcsetValue) => attrName + "=" + quoteChar + rewriteSrcset(srcsetValue, rewriteUrl) + quoteChar);
      let urlAttrPattern = /\b(src|href|action|data-url|poster|cite|manifest)\s*=\s*(["']?)([^"'\s>]+)\2/gi;
      url = url.replace(urlAttrPattern, (fullMatch2, attrName2, quoteChar2, urlValue) => {
        let rewrittenAttrUrl = rewriteUrl(urlValue);
        if (rewrittenAttrUrl === urlValue) {
          return fullMatch2;
        } else {
          return attrName2 + "=" + quoteChar2 + rewrittenAttrUrl + quoteChar2;
        }
      });
      return url;
    };
    if (result.includes("<script") || result.includes("<SCRIPT")) {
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
  return result;
}
var zlibModule;
var locationGuardSnippet = "if(typeof self!=='undefined'&&typeof self.___location==='undefined'){try{self.___location=self.location}catch(e){}}\n";
function replaceHtmlCharset(htmlText, charset = "utf-8") {
  let result = htmlText.replace(/<meta\s+[^>]*charset\s*=\s*[\"']?([0-9a-zA-Z\-]+)[\"']?[^>]*>/gi, tag => tag.replace(/charset\s*=\s*[\"']?[0-9a-zA-Z\-]+[\"']?/i, "charset=\"" + charset + "\""));
  result = result.replace(/<meta\s+http-equiv=[\"']?Content-Type[\"']?\s+[^>]*content=[\"'][^\"']*charset=[^\"']*[\"'][^>]*>/gi, "<meta http-equiv=\"Content-Type\" content=\"text/html; charset=" + charset + "\">");
  return result;
}
function replaceHeaderCharset(headers, charset) {
  if (contentType) {
    let rewritten = contentType.replace(/charset\s*=\s*[^;]+/i, "charset=" + charset);
    if (rewritten === contentType) {
      headers.set("content-type", contentType + "; charset=" + charset);
    } else {
      headers.set("content-type", rewritten);
    }
  }
}
function rewriteWindowLocation(code) {
  code = code.replace(/\bwindow\.location\s*=(.*?)/g, "window.___location=$1");
  code = code.replace(/\bwindow\.location\.href\s*=(.*?)/g, "window.___location.href=$1");
  return code;
}
var proxyRewriteUrl = ({
  location_value: locationValue,
  proxy_url_prefix: proxyUrlPrefix,
  token_prefix: tokenPrefix = ""
}) => {
  if (locationValue.startsWith(proxyUrlPrefix)) {
    return locationValue;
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
  if (locationValue.startsWith("/")) {
    rewrittenLocation = proxyUrlPrefix + proxyRealProtocol + "/" + proxyRealHost + rewrittenLocation;
  }
  return rewrittenLocation;
}
var isNodeRuntime = isNodeEnvironment;
async function decompressBody(buffer, encoding) {
  if (isNodeRuntime()) {
    return await decompressBodyNode(buffer, encoding);
  } else {
    return await decompressBodyWeb(buffer, encoding);
  }
}
async function compressBody(buffer, encoding) {
  if (isNodeRuntime()) {
    return await compressBodyNode(buffer, encoding);
  } else {
    return await compressBodyWeb(buffer, encoding);
  }
}
async function decompressBodyNode(buffer, encoding) {
  zlibModule ||= await import("zlib");
  if (encoding === "gzip") {
    let bytes = new Uint8Array(buffer);
    if (bytes.length < 2 || bytes[0] !== 31 || bytes[1] !== 139) {
      return buffer;
    }
  }
  try {
    if (encoding === "br") {
      return zlibModule.brotliDecompressSync(buffer);
    } else if (encoding === "gzip") {
      return zlibModule.gunzipSync(buffer);
    } else {
      return buffer;
    }
  } catch (error) {
    console.error("Decompression error:", error);
    return buffer;
  }
}
async function compressBodyNode(buffer, encoding) {
  zlibModule ||= await import("zlib");
  if (!buffer || buffer.byteLength === 0 || buffer.length === 0) {
    return Buffer.alloc(0);
  }
  try {
    if (encoding === "br") {
      return zlibModule.brotliCompressSync(buffer);
    } else if (encoding === "gzip") {
      return zlibModule.gzipSync(buffer);
    } else {
      return buffer;
    }
  } catch (error) {
    console.error("Compression error:", error);
    return buffer;
  }
}
async function compressBodyWeb(body, encoding) {
  if (!body || body.byteLength === 0) {
    return new Uint8Array();
  }
  if (typeof CompressionStream !== "undefined") {
    try {
      let compressedStream;
      if (encoding === "gzip" || encoding === "br") {
        compressedStream = body.pipeThrough(new CompressionStream(encoding));
      } else {
        return body;
      }
      let reader = compressedStream.getReader();
      let chunks = [];
      let readResult;
      while (!(readResult = await reader.read()).done) {
        chunks.push(readResult.value);
      }
      return new Uint8Array(chunks.reduce((acc, chunk) => acc.concat(Array.from(chunk)), []));
    } catch (error) {
      console.error("Compression error:", error);
      return body;
    }
  } else {
    console.error("Compression not supported in this environment or for the specified format.");
    return body;
  }
}
async function decompressBodyWeb(body, encoding) {
  if (!body || body.byteLength === 0) {
    return new Uint8Array();
  }
  if (typeof DecompressionStream !== "undefined") {
    try {
      let decompressedStream;
      if (encoding === "gzip" || encoding === "br") {
        decompressedStream = body.pipeThrough(new DecompressionStream(encoding));
      } else {
        return body;
      }
      let reader = decompressedStream.getReader();
      let chunks = [];
      let readResult;
      while (!(readResult = await reader.read()).done) {
        chunks.push(readResult.value);
      }
      return new Uint8Array(chunks.reduce((acc, chunk) => acc.concat(Array.from(chunk)), []));
    } catch (error) {
      console.error("Decompression error:", error);
      return body;
    }
  } else {
    console.error("Decompression not supported in this environment or for the specified format.");
    return body;
  }
}
var SITEPROXY_HEADER = new Uint8Array([0, 0, 83, 73, 84, 69, 80, 82, 79, 88, 89, 72, 68, 82, 0]);
function encodeOversizedHeadersBody(body, headers) {
  let headersJson = JSON.stringify(headers);
  let headersBytes = new TextEncoder().encode(headersJson);
  let lengthBytes = new Uint8Array(4);
  lengthBytes[0] = headersBytes.length >>> 24 & 255;
  lengthBytes[1] = headersBytes.length >>> 16 & 255;
  lengthBytes[2] = headersBytes.length >>> 8 & 255;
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
  result.set(new Uint8Array(body instanceof Uint8Array ? body.buffer : body, body instanceof Uint8Array ? body.byteOffset : 0, body.byteLength), offset);
  return result;
}
async function buildProxyResponse({
  proxyResponse: proxyResponse,
  newResHeaders: newResHeaders,
  req: req,
  oversizedHeaders: oversizedHeaders
}, config, isLoginHostFn = isLoginHost, decompressFn = decompressBody, compressFn = compressBody) {
  let activeConfig = config || getConfig();
  let proxyUrlPrefix = (activeConfig.proxy_url.endsWith("/") ? activeConfig.proxy_url.slice(0, -1) : activeConfig.proxy_url) + activeConfig.token_prefix;
  let proxyRealProtocol = req.proxy_real_protocol;
  let proxyRealHost = req.proxy_real_host;
  let injectedScript = "<script>\n  if (!window.siteproxy_injected_flag) {\n    var proxy_url_prefix = '" + proxyUrlPrefix + "';\n    var proxy_real_protocol = '" + proxyRealProtocol + "';\n    var proxy_real_host = '" + proxyRealHost + "';\n    var config_proxy_url = '" + activeConfig.proxy_url + "';\n    var config_token_prefix = '" + activeConfig.token_prefix + "';\n    function proxyRewrite(url) {\n      if (typeof url !== \"string\") return url;\n      if (url.startsWith(proxy_url_prefix)) return url;\n      if (url.startsWith(\"http://\") || url.startsWith(\"https://\")) {\n        var protocol = url.split(\"://\")[0];\n        var rest = url.substring(protocol.length + 3);\n        return proxy_url_prefix + protocol + \"/\" + rest;\n      }\n      if (url.startsWith(\"//\")) {\n        return proxy_url_prefix + \"https/\" + url.substring(2);\n      }\n      if (url.startsWith(\"/\")) {\n        return proxy_url_prefix + proxy_real_protocol + \"/\" + proxy_real_host + url;\n      }\n      // relative path without leading slash\n      return proxy_url_prefix + proxy_real_protocol + \"/\" + proxy_real_host + \"/\" + url;\n    }\n    window.___location = (function() {\n      var target = window.location;\n      return {\n        get href() { return target.href; },\n        set href(v) { target.href = proxyRewrite(v); },\n        replace(v) { target.replace(proxyRewrite(v)); },\n        assign(v) { target.assign(proxyRewrite(v)); },\n        reload: target.reload.bind(target)\n      };\n    })();\n    var originalReplaceState = window.history.replaceState;\n    var originalPushState = window.history.pushState;\n    window.history.___replaceState = function(state, title, url) {\n      var rewritten = url !== undefined ? proxyRewrite(url) : url;\n      return originalReplaceState.call(this, state, title, rewritten);\n    };\n    window.history.___pushState = function(state, title, url) {\n      var rewritten = url !== undefined ? proxyRewrite(url) : url;\n      return originalPushState.call(this, state, title, rewritten);\n    };\n  } else {\n    proxy_url_prefix = '" + proxyUrlPrefix + "';\n    proxy_real_protocol = '" + proxyRealProtocol + "';\n    proxy_real_host = '" + proxyRealHost + "';\n    config_proxy_url = '" + activeConfig.proxy_url + "';\n    config_token_prefix = '" + activeConfig.token_prefix + "';\n    window.siteproxy_injected_flag = false; // reset flag to allow script re-execution\n    if (window.proxy_worker_registration && window.proxy_worker_registration.active) {\n      window.proxy_worker_registration.active.postMessage({\n        type: 'PROXY_CUR_LOCATION',\n        data: { protocol: proxy_real_protocol, host: proxy_real_host }\n      });\n    }\n  }\n</script><script src=\"/siteproxy-response-injected.js?v=4\"></script>";
  let tokenPrefix = activeConfig.token_prefix;
  rewriteRedirectLocation(proxyResponse, newResHeaders, proxyUrlPrefix, proxyRealProtocol, proxyRealHost, tokenPrefix);
  let body = await rewriteResponseBody(proxyResponse, newResHeaders, injectedScript, req, activeConfig, isLoginHostFn, decompressFn, compressFn);
  if (proxyResponse.status === 204 || [301, 302, 303, 304, 307, 308].includes(proxyResponse.status)) {
    body = undefined;
    newResHeaders.delete("content-length");
    newResHeaders.delete("content-encoding");
    newResHeaders.delete("transfer-encoding");
  }
  if (oversizedHeaders && Object.keys(oversizedHeaders).length > 0 && body !== undefined) {
    let bodyBytes;
    if (body instanceof Uint8Array || body instanceof ArrayBuffer) {
      bodyBytes = body;
    } else if (body && typeof body.getReader == "function") {
      let reader = body.getReader();
      let chunks = [];
      let totalLength = 0;
      while (true) {
        let {
          value: chunk,
          done: done
        } = await reader.read();
        if (done) {
          break;
        }
        chunks.push(chunk);
        totalLength += chunk.byteLength;
      }
      bodyBytes = new Uint8Array(totalLength);
      let offset = 0;
      for (let chunk of chunks) {
        bodyBytes.set(chunk, offset);
        offset += chunk.byteLength;
      }
    } else if (typeof body == "string") {
      bodyBytes = new TextEncoder().encode(body);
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
function rewriteRedirectLocation(response, headers, proxyUrlPrefix, proxyRealProtocol, proxyRealHost, tokenPrefix = "") {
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
async function rewriteResponseBody(proxyResponse, newResHeaders, injectedScript, req, config, isLoginHostFn, decompressFn, compressFn) {
  let activeConfig = config || getConfig();
  let proxyUrlPrefix = (activeConfig.proxy_url.endsWith("/") ? activeConfig.proxy_url.slice(0, -1) : activeConfig.proxy_url) + activeConfig.token_prefix;
  let proxyRealProtocol = req.proxy_real_protocol;
  let proxyRealHost = req.proxy_real_host;
  let tokenPathPrefix = activeConfig.token_prefix;
  if (!tokenPathPrefix.endsWith("/")) {
    tokenPathPrefix += "/";
  }
  tokenPathPrefix += proxyRealProtocol + "/" + proxyRealHost + "/";
  let body;
  let contentEncoding = proxyResponse.headers.get("content-encoding");
  let contentType = proxyResponse.headers.get("content-type") || "";
  let isHtml = /text\/html/i.test(contentType);
  let isJavaScript = /^(application|text)\/(x-)?(javascript|ecmascript)/i.test(contentType);
  let isCss = /^text\/css/i.test(contentType);
  let responseBody = proxyResponse.body;
  let charset = "utf-8";
  let bodyLength;
  if (contentEncoding) {
    body = await proxyResponse.arrayBuffer();
    bodyLength = body.byteLength;
    if ((isHtml || isJavaScript || isCss) && proxyResponse.status < 500) {
      body = await decompressFn(body, contentEncoding);
    }
  }
  if ((isHtml || isJavaScript || isCss) && proxyResponse.status < 500) {
    if (!contentEncoding) {
      body = await proxyResponse.arrayBuffer();
      bodyLength = body.byteLength;
    }
    if ((!bodyLength || bodyLength < 32) && (!bodyLength || proxyResponse.status === 204)) {
      body = undefined;
      return body;
    }
    let metaCharsetMatch = new TextDecoder("iso-8859-1").decode(body).match(/<meta\s+[^>]*charset\s*=\s*["']?([0-9a-zA-Z\-]+)["']?[^>]*>/i);
    if (isHtml && metaCharsetMatch && metaCharsetMatch[1]) {
      charset = metaCharsetMatch[1].toLowerCase();
    } else {
      let headerCharsetMatch = contentType.match(/charset=([^;]+)/i);
      if (headerCharsetMatch) {
        charset = headerCharsetMatch[1].toLowerCase();
      }
    }
    let textDecoder;
    try {
      textDecoder = new TextDecoder(charset);
    } catch (error) {
      console.error("Unsupported charset, falling back to utf-8", error);
      textDecoder = new TextDecoder("utf-8");
    }
    let decodedBody = textDecoder.decode(body);
    if (isLoginHostFn(proxyRealHost)) {
      if (isJavaScript) {
        body = decodedBody;
        if (charset !== "utf-8") {
          if (isHtml) {
            body = replaceHtmlCharset(body, "utf-8");
          }
          replaceHeaderCharset(newResHeaders, "utf-8");
        }
        body = rewriteWindowLocation(body);
        body = locationGuardSnippet + body;
        body = new TextEncoder("utf-8").encode(body);
      } else if (isHtml) {
        body = decodedBody;
        if (charset !== "utf-8") {
          body = replaceHtmlCharset(body, "utf-8");
          replaceHeaderCharset(newResHeaders, "utf-8");
        }
        if (body.indexOf("<head") !== -1) {
          body = body.replace(/<head(.*?)>/, "<head$1>" + injectedScript);
        } else if (body.indexOf("<html") !== -1) {
          body = body.replace(/<html(.*?)>/, "<html$1>" + injectedScript);
        } else if (body.indexOf("<body") !== -1) {
          body = body.replace(/<body(.*?)>/, "<body$1>" + injectedScript);
        } else {
          let closingTagPattern = new RegExp("</[a-zA-Z0-9]+>");
          body = body.replace(closingTagPattern, tag => tag + injectedScript);
        }
        body = new TextEncoder("utf-8").encode(body);
      }
    } else if (isHtml || isJavaScript || isCss) {
      body = decodedBody;
      if (charset !== "utf-8") {
        if (isHtml) {
          body = replaceHtmlCharset(body, "utf-8");
        }
        replaceHeaderCharset(newResHeaders, "utf-8");
      }
      if (isJavaScript) {
        body = rewriteWindowLocation(body);
      }
      body = rewriteInlineScript({
        body: body,
        proxy_real_host: proxyRealHost,
        proxy_real_protocol: proxyRealProtocol,
        proxy_url_prefix: proxyUrlPrefix,
        token_prefix: activeConfig.token_prefix,
        skipUrlRewrite: isJavaScript,
        skipIdentifierRewrite: isCss
      });
      if (isJavaScript) {
        body = locationGuardSnippet + body;
      }
      if (isHtml) {
        if (body.indexOf("<head") !== -1) {
          body = body.replace(/<head(.*?)>/, "<head$1>" + injectedScript);
        } else if (body.indexOf("<html") !== -1) {
          body = body.replace(/<html(.*?)>/, "<html$1>" + injectedScript);
        } else if (body.indexOf("<body") !== -1) {
          body = body.replace(/<body(.*?)>/, "<body$1>" + injectedScript);
        } else {
          let closingTagPattern = new RegExp("</[a-zA-Z0-9]+>");
          body = body.replace(closingTagPattern, tag => tag + injectedScript);
        }
      }
      body = new TextEncoder("utf-8").encode(body);
    }
    if (req.proxy_real_protocol) {
      let protocolCookie = "proxy_real_protocol=" + req.proxy_real_protocol + "; Path=/; HttpOnly";
      let hostCookie = "proxy_real_host=" + req.proxy_real_host + "; Path=/; HttpOnly";
      newResHeaders.append("set-cookie", protocolCookie);
      newResHeaders.append("set-cookie", hostCookie);
      newResHeaders.delete("x-frame-options");
    }
    responseBody = body;
  }
  if (contentEncoding) {
    if (isNodeRuntime() && proxyResponse.status < 500) {
      if (body == null) {
        body = new Uint8Array(0);
      }
      body = await compressFn(body, contentEncoding);
      if (body == null) {
        body = new Uint8Array(0);
      }
      newResHeaders.set("content-length", String(body.byteLength || body.length || 0));
      newResHeaders.set("content-encoding", contentEncoding);
    }
    responseBody = body;
    newResHeaders.delete("transfer-encoding");
  }
  if (responseBody != null) {
    if (responseBody?.byteLength !== undefined || responseBody?.length !== undefined) {
      newResHeaders.set("content-length", String(responseBody.byteLength || responseBody.length || 0));
    }
    newResHeaders.delete("transfer-encoding");
  }
  if (responseBody instanceof ArrayBuffer) {
    responseBody = new Uint8Array(responseBody);
  }
  return responseBody;
}
function parseProtocolHost(path) {
  let pattern = /^([^:/?#]+)\/([^/?#]+)/;
  let match = path.match(pattern);
  let protocol;
  let host;
  if (match) {
    protocol = match[1];
    host = match[2];
  }
  return {
    protocol: protocol,
    host: host
  };
}
var isNodeRuntimeCompat = isNodeEnvironment;
function isMalformedCookie(cookie) {
  let semicolonIndex = cookie.indexOf(";");
  return semicolonIndex !== -1 && cookie.substring(0, semicolonIndex).indexOf("=") === -1;
}
function parseCookieHeader(cookieHeader) {
  let cookies = {};
  if (cookieHeader) {
    cookieHeader.split(";").forEach(part => {
      let [name, value] = part.trim().split("=");
      if (name && value) {
        cookies[name] = value;
      }
    });
  }
  return cookies;
}
function stripProxyCookies(cookieHeader) {
  if (!cookieHeader) {
    return "";
  }
  let parts = cookieHeader.split(";");
  let kept = [];
  for (let part of parts) {
    let trimmed = part.trim();
    if (!trimmed) {
      continue;
    }
    let equalsIndex = trimmed.indexOf("=");
    if (equalsIndex === -1) {
      kept.push(trimmed);
      continue;
    }
    if (!trimmed.substring(0, equalsIndex).trim().startsWith("proxy_real_")) {
      kept.push(trimmed);
    }
  }
  return kept.join("; ");
}
function buildCookieVariants(cookie, domain, path = "/") {
  cookie = cookie.replace(/;?\s*Secure;?/gi, "");
  cookie = cookie.replace(/;?\s*HttpOnly;?/gi, "");
  let baseCookie = cookie.replace(/;?\s*Domain\s*=[^;]*/ig, "");
  baseCookie = baseCookie.replace(/;?\s*Path\s*=[^;]*/ig, "");
  baseCookie = baseCookie.replace(/; ;/g, ";").replace(/;;/g, ";").trim();
  baseCookie = baseCookie.replace(/^;|;$/g, "");
  let pathOnly = baseCookie + ("; Path=" + path);
  let domainPath = baseCookie + "; Domain=" + domain + "; Path=" + path;
  let dotDomainPath = baseCookie + "; Domain=." + domain + "; Path=" + path;
  let rootPath = baseCookie + "; Path=/";
  let domainRoot = baseCookie + "; Domain=" + domain + "; Path=/";
  let dotDomainRoot = baseCookie + "; Domain=." + domain + "; Path=/";
  return [pathOnly, domainPath, dotDomainPath, rootPath, domainRoot, dotDomainRoot];
}
function isExpiredDate(date) {
  return new Date(date) < new Date();
}
function rewriteSetCookie(setCookie, domain, proxyTokenPrefix = "/") {
  let nameMatch = setCookie.match(/^([^=]+)=/);
  let cookieName = nameMatch ? nameMatch[1] : "";
  let isProxyCookie = cookieName === "proxy_real_host" || cookieName === "proxy_real_protocol";
  let hasExpires = /Expires\s*=/i.test(setCookie);
  let hasMaxAge = /Max-Age\s*=/i.test(setCookie);
  let rewritten = setCookie.replace(/Domain\s*=\s*[^;]*?(;|$)/ig, "Domain=" + domain + ";");
  let pathMatch = setCookie.match(/Path\s*=\s*([^;]*)(;|$)/i);
  let cookiePath = pathMatch ? pathMatch[1].trim() : "/";
  if (!cookiePath.startsWith("/")) {
    cookiePath = "/" + cookiePath;
  }
  let newPath;
  if (isProxyCookie) {
    newPath = "/";
  } else if (cookiePath === "/") {
    newPath = proxyTokenPrefix;
  } else {
    let basePath = proxyTokenPrefix.endsWith("/") ? proxyTokenPrefix.slice(0, -1) : proxyTokenPrefix;
    if (cookiePath.startsWith(basePath) && (cookiePath.length === basePath.length || cookiePath[basePath.length] === "/")) {
      newPath = cookiePath;
    } else {
      newPath = proxyTokenPrefix.slice(0, -1) + cookiePath;
    }
  }
  if (/Path\s*=/i.test(rewritten)) {
    rewritten = rewritten.replace(/Path\s*=\s*([^;]*)(;|$)/ig, "Path=" + newPath + ";");
  } else {
    rewritten += "; Path=" + newPath + ";";
  }
  if (!/Domain\s*=/i.test(rewritten)) {
    rewritten += "; Domain=" + domain + ";";
  }
  rewritten = rewritten.replace(/Max-Age\s*=\s*[^;]*?(;|$)/ig, "");
  let expiresMatch = rewritten.match(/Expires\s*=\s*([^;]*?)(;|$)/i);
  if (expiresMatch) {
    let expiresValue = expiresMatch[1];
    if (!isExpiredDate(expiresValue)) {
      rewritten = rewritten.replace(/Expires\s*=\s*[^;]*?(;|$)/ig, "");
      rewritten += "; Max-Age=1800";
    }
  } else if (!hasExpires && !hasMaxAge) {
    rewritten += "; Max-Age=1800";
  }
  rewritten = rewritten.replace(/; ;|;;/g, ";");
  return rewritten;
}
function unproxyUrlString(url, config) {
  let tokenPrefix = config.token_prefix;
  let httpsPrefix = config.proxy_url + tokenPrefix + "https/";
  let httpPrefix = config.proxy_url + tokenPrefix + "http/";
  let result = url;
  let httpsIndex = url.indexOf(httpsPrefix);
  if (httpsIndex !== -1) {
    let httpsStart = httpsIndex + httpsPrefix.length;
    let httpsRest = url.substring(httpsStart);
    result = url.substring(0, httpsIndex) + "https://" + httpsRest;
  }
  let httpIndex = url.indexOf(httpPrefix);
  if (httpIndex !== -1 && httpsIndex === -1) {
    let httpStart = httpIndex + httpPrefix.length;
    let httpRest = url.substring(httpStart);
    result = url.substring(0, httpIndex) + "http://" + httpRest;
  }
  return result;
}
var strippedHeaderNames = new Set(["cdn-loop", "forwarded", "via", "x-real-ip", "true-client-ip", "x-client-ip", "x-cluster-client-ip", "fastly-client-ip", "fly-client-ip"]);
function stripProxyHeaders(headers) {
  if (!headers) {
    return;
  }
  let namesToDelete = [];
  headers.forEach((_value, name) => {
    let lowerName = name.toLowerCase();
    if (name.startsWith("siteproxy") || lowerName.startsWith("cf-") || lowerName.startsWith("x-forwarded") || strippedHeaderNames.has(lowerName)) {
      namesToDelete.push(name);
    }
  });
  namesToDelete.forEach(headerName => {
    headers.delete(headerName);
  });
}
var proxyRequestMiddleware = async (context, next, options = {}) => {
  let getConfigFn = options.getConfig || getConfig;
  let isSpecialSiteFn = options.need2beFiltered || isSpecialSite;
  let parseProtocolHostFn = options.pathname2protocol_host || parseProtocolHost;
  let buildProxyResponseFn = options.responseModification || buildProxyResponse;
  let fetchFn = options.fetch || fetch;
  let config = getConfigFn();
  let {
    req: req
  } = context;
  let tokenPrefix = config.token_prefix;
  let proxyPrefix = config.proxy_url + tokenPrefix;
  let proxyHost = config.proxy_url.substring(config.proxy_url.indexOf("//") + 2);
  if (proxyHost.indexOf(":") !== -1) {
    proxyHost = proxyHost.substring(0, proxyHost.indexOf(":"));
  }
  if (isSpecialSiteFn(req.extractedUrl)) {
    return next();
  }
  let requestUrl = new URL(req.extractedUrl);
  if (!requestUrl.pathname.startsWith(tokenPrefix)) {
    let referer = context.req.header("referer");
    if (referer && referer.startsWith(proxyPrefix)) {
      let refererParts = referer.substring(proxyPrefix.length).split("/");
      if (refererParts.length >= 2) {
        let refererProtocol = refererParts[0];
        let refererHost = refererParts[1];
        if (refererProtocol === "http" || refererProtocol === "https") {
          requestUrl.pathname = tokenPrefix + refererProtocol + "/" + refererHost + requestUrl.pathname;
          req.extractedUrl = requestUrl.toString();
        }
      }
    }
  }
  if (!requestUrl.pathname.startsWith(tokenPrefix)) {
    let cookieValues = parseCookieHeader(req.raw.headers.cookie || "");
    let cookieProtocol = cookieValues.proxy_real_protocol;
    let cookieHost = cookieValues.proxy_real_host;
    if (cookieProtocol && cookieHost && (cookieProtocol === "http" || cookieProtocol === "https")) {
      requestUrl.pathname = tokenPrefix + cookieProtocol + "/" + cookieHost + requestUrl.pathname;
      req.extractedUrl = requestUrl.toString();
    }
  }
  if (!requestUrl.pathname.startsWith(tokenPrefix)) {
    return next();
  }
  let pathAfterPrefix = requestUrl.pathname.substring(tokenPrefix.length);
  let {
    protocol: targetProtocol,
    host: targetHost
  } = parseProtocolHostFn(pathAfterPrefix);
  let cookieValues2 = parseCookieHeader(req.raw.headers.cookie || "");
  if (!targetProtocol || !targetHost) {
    targetProtocol = cookieValues2.proxy_real_protocol;
    targetHost = cookieValues2.proxy_real_host;
  }
  if (targetProtocol !== "http" && targetProtocol !== "https") {
    return next();
  }
  let targetOrigin = targetProtocol + "://" + targetHost;
  req.proxy_real_host = targetHost;
  req.proxy_real_protocol = targetProtocol;
  let rewritePath = pathParam => {
    let unproxiedPath = pathParam.replace(new RegExp("^" + tokenPrefix + targetProtocol + "/[^/]+"), "");
    unproxiedPath = unproxyUrlString(unproxiedPath, config);
    if (unproxiedPath === "") {
      return "/";
    } else {
      return unproxiedPath;
    }
  };
  if (context.req.method === "OPTIONS") {
    let optionsUrl = targetOrigin + rewritePath(requestUrl.pathname) + requestUrl.search;
    let optionsHeaders = new Headers(context.req.raw.headers);
    stripProxyHeaders(optionsHeaders);
    optionsHeaders.set("host", targetHost);
    let optionsResponse = await fetchFn(optionsUrl, {
      method: "OPTIONS",
      headers: optionsHeaders,
      redirect: "manual"
    });
    context.res = optionsResponse;
    return;
  }
  req.proxy_real_host = targetHost;
  let buildForwardHeaders = async (requestHeaders, protocolParam, hostParam) => {
    let activeConfig = getConfigFn();
    let proxyBase = activeConfig.proxy_url + activeConfig.token_prefix;
    let headerObject = {};
    requestHeaders.forEach((headerValue, headerName) => {
      headerObject[headerName] = headerValue;
    });
    let cookieHeader = "";
    let cookieName = null;
    for (let headerName2 in headerObject) {
      if (headerName2.toLowerCase() === "cookie") {
        cookieHeader = headerObject[headerName2];
        cookieName = headerName2;
        break;
      }
    }
    if (cookieHeader) {
      let strippedCookie = stripProxyCookies(cookieHeader);
      if (strippedCookie) {
        headerObject[cookieName] = strippedCookie;
      } else {
        delete headerObject[cookieName];
      }
      cookieHeader = strippedCookie;
    }
    if (cookieHeader) {
      let cookieLength = isNodeRuntimeCompat() ? Buffer.byteLength(cookieHeader) : new TextEncoder().encode(cookieHeader).byteLength;
      console.log("cookieHeader length:" + cookieLength);
      if (cookieLength > 4000) {
        let expireCookies = cookieHeader.split(";").map(part => part.trim().split("=", 2)).map(([cookieKey]) => cookieKey.startsWith("proxy_real_") ? null : cookieKey + "=; Expires=Thu, 01 Jan 1970 00:00:00 GMT; Path=/").filter(Boolean);
        let cookieLimit = Math.max(1, Math.floor(2));
        throw {
          type: "header_too_large",
          expireCookies: expireCookies.slice(0, cookieLimit)
        };
      }
    }
    if (headerObject["siteproxy-newreferer"]) {
      headerObject.referer = headerObject["siteproxy-newreferer"];
      let refererUrl = new URL(headerObject["siteproxy-newreferer"]);
      headerObject.origin = refererUrl.origin;
    } else if (headerObject.referer && headerObject.referer.startsWith(proxyBase)) {
      headerObject.referer = headerObject.referer.substring(proxyBase.length);
      if (headerObject.referer.startsWith("/")) {
        headerObject.referer = headerObject.referer.substring(1);
      }
      if (headerObject.referer.startsWith("https/")) {
        headerObject.referer = "https://" + headerObject.referer.substring(6);
      } else if (headerObject.referer.startsWith("http/")) {
        headerObject.referer = "http://" + headerObject.referer.substring(5);
      }
      headerObject.origin = protocolParam + "://" + hostParam;
    } else if (headerObject.origin === activeConfig.proxy_url) {
      headerObject.origin = protocolParam + "://" + hostParam;
    }
    return headerObject;
  };
  let processResponseHeaders = async (responseHeaders, oversizedHeaders) => {
    const helpers2 = {
      callA2: function (a2, b2) {
        return a2(b2);
      },
      lessThan: function (c2, d2) {
        return c2 < d2;
      },
      callE2: function (e2, f2) {
        return e2(f2);
      },
      callG2: function (g2, h2, i2, j2) {
        return g2(h2, i2, j2);
      },
      stringConstant: "Set-Cookie",
      stringConstant2: "close",
      stringConstant3: "error"
    };
    let resultHeaders = new Headers();
    let setCookieValues = [];
    let maxHeaderLength = 4096;
    let reportOnlyHeaders = new Set(["report-to", "nel", "reporting-endpoints", "cross-origin-embedder-policy-report-only", "cross-origin-opener-policy-report-only", "permissions-policy-report-only", "content-security-policy-report-only"]);
    let hasTransferEncoding = responseHeaders.has("transfer-encoding");
    responseHeaders.forEach((headerValue2, headerName3) => {
      let lowerName = headerName3.toLowerCase();
      if (lowerName !== "set-cookie") {
        if (reportOnlyHeaders.has(lowerName) || lowerName === "content-length" && hasTransferEncoding) {
          return;
        }
        if (headerValue2 && headerValue2.length > maxHeaderLength) {
          if ((responseHeaders.get("content-type") || "").toLowerCase().includes("text/event-stream")) {
            console.log("Dropping oversized response header (streaming response):", headerName3, "size=", headerValue2.length);
            return;
          }
          if (!oversizedHeaders) {
            console.log("Dropping oversized response header (no service worker to unwrap it):", headerName3, "size=", headerValue2.length);
            return;
          }
          oversizedHeaders[headerName3] = headerValue2;
          console.log("Smuggling oversized response header via body:", headerName3, "size=", headerValue2.length);
          return;
        }
        resultHeaders.set(headerName3, headerValue2);
      } else {
        setCookieValues.push(headerValue2);
      }
    });
    let cookiePath = tokenPrefix;
    if (!cookiePath.endsWith("/")) {
      cookiePath += "/";
    }
    cookiePath += targetProtocol + "/" + targetHost + "/";
    if (!cookiePath.startsWith("/")) {
      cookiePath = "/" + cookiePath;
    }
    setCookieValues.forEach(setCookie => {
      setCookie.split(/,(?!(?:\s+[0-9]{2}))/).forEach(cookie => {
        if (helpers2.callE2(isMalformedCookie, cookie)) {
          return;
        }
        let rewrittenCookie = helpers2.callG2(rewriteSetCookie, cookie, proxyHost, cookiePath);
        resultHeaders.append(helpers2.stringConstant, rewrittenCookie);
      });
    });
    return resultHeaders;
  };
  let targetUrl = targetOrigin + rewritePath(requestUrl.pathname) + requestUrl.search;
  let forwardHeaders;
  try {
    forwardHeaders = await buildForwardHeaders(context.req.raw.headers, targetProtocol, targetHost);
  } catch (headerError) {
    console.error("Error in proxyHeaderProcess:", headerError);
    if (headerError.type === "header_too_large") {
      let errorHeaders = new Headers();
      let cookiePath2 = tokenPrefix;
      if (!cookiePath2.endsWith("/")) {
        cookiePath2 += "/";
      }
      cookiePath2 += targetProtocol + "/" + targetHost + "/";
      headerError.expireCookies.forEach(expireCookie => {
        let cookieVariants = buildCookieVariants(expireCookie, proxyHost, cookiePath2);
        for (let cookieVariant of cookieVariants) {
          errorHeaders.append("Set-Cookie", cookieVariant);
        }
      });
      context.res = new Response("Request Header Fields Too Large", {
        status: 431,
        headers: errorHeaders
      });
      return;
    }
    context.res = new Response("Internal Server Error: Header processing failed", {
      status: 500
    });
    return;
  }
  let headerEntries = forwardHeaders;
  forwardHeaders = new Headers();
  for (let headerName4 in headerEntries) {
    if (headerEntries.hasOwnProperty(headerName4)) {
      forwardHeaders.append(headerName4, headerEntries[headerName4]);
    }
  }
  let body = context.req.method !== "GET" ? await context.req.arrayBuffer() : undefined;
  if (body && body.byteLength === 0) {
    body = undefined;
  }
  stripProxyHeaders(forwardHeaders);
  forwardHeaders.set("host", targetHost);
  forwardHeaders.set("Accept-Encoding", "gzip");
  let proxyResponse;
  try {
    console.log("Fetching real website:", targetUrl);
    proxyResponse = await fetchFn(targetUrl, {
      method: context.req.method,
      headers: forwardHeaders,
      body: body,
      redirect: "manual",
      decompress: false
    });
  } catch (fetchError) {
    console.error("Fetch error occurred:", fetchError.message, "Proxy URL:", targetUrl, "Method:", context.req.method);
    context.res = new Response("Proxy fetch error", {
      status: 502
    });
    return;
  }
  let oversizedHeaders2 = context.req.raw.headers.get("siteproxy-sw") === "1" ? {} : null;
  let newResHeaders = await processResponseHeaders(proxyResponse.headers, oversizedHeaders2);
  context.res = await buildProxyResponseFn({
    proxyResponse: proxyResponse,
    newResHeaders: newResHeaders,
    req: req,
    oversizedHeaders: oversizedHeaders2
  });
};
var homePageHtml = "<!DOCTYPE html>\n<html lang=\"zh-Hans\">\n\n<head>\n    <meta charset=\"UTF-8\" />\n    <meta http-equiv=\"X-UA-Compatible\" content=\"IE=edge\" />\n    <meta name=\"viewport\" content=\"width=device-width, initial-scale=1.0\" />\n    <title>Siteproxy</title>\n    <style>\n        body {\n            display: flex;\n            justify-content: center;\n            font-family: sans-serif;\n            color: #a89e84;\n            background-color: #fdf6e3;\n            transition: background-color 0.3s, color 0.3s;\n        }\n\n        body.dark-mode {\n            color: #dddddd;\n            background-color: #000000;\n        }\n\n        .container {\n            width: 80%;\n        }\n\n        h1 {\n            display: inline-block;\n            color: #a89e84;\n            margin: 100px 0 62px 0;\n        }\n\n        .dark-mode h1 {\n            color: #dddddd;\n        }\n\n        .logo {\n            display: inline-block;\n            margin-left: 10px;\n            fill: #a89e84;\n        }\n\n        .dark-mode .logo svg {\n            fill: #dddddd;\n        }\n\n        .search-box {\n            width: 100%;\n            padding: 10px;\n            margin-bottom: 40px;\n            font-size: 18px;\n            color: #a89e84;\n            border: 2px solid #a89e84;\n            background-color: #f5f5f5;\n            border-radius: 5px;\n            outline: none;\n            box-sizing: border-box;\n        }\n\n        .dark-mode .search-box {\n            color: #ffffff;\n            border-color: #777777;\n            background-color: #333333;\n        }\n\n        .dark-mode {\n            border-color: #777777;\n            background-color: #333333;\n        }\n\n        .dark-mode {\n            color: #ffffff;\n            background-color: #555555;\n        }\n\n        .theme-toggle {\n            position: fixed;\n            top: 20px;\n            right: 20px;\n            cursor: pointer;\n        }\n\n        h3 {\n            color: #a89e84;\n            margin: 20px 0 10px 0;\n        }\n\n        .dark-mode h3 {\n            color: #dddddd;\n        }\n\n        hr {\n            border: 1px solid #a89e84;\n            margin-bottom: 15px;\n        }\n\n        .dark-mode hr {\n            border-color: #777777;\n        }\n\n        .websites {\n            display: flex;\n            flex-wrap: wrap;\n        }\n\n        .website {\n            display: inline-block;\n            padding: 5px 10px;\n            margin: 10px 10px 10px 0;\n            text-decoration: none;\n            color: #a89e84;\n            border: 2px solid #a89e84;\n            background-color: #eee8d5;\n            border-radius: 3px;\n        }\n\n        .dark-mode .website {\n            color: #dddddd;\n            border-color: #777777;\n            background-color: #333333;\n        }\n\n        .footer {\n            position: relative;\n            width: 100%;\n            margin: 100px 0 38px 0;\n            text-align: center;\n        }\n\n        a {\n            color: #a89e84;\n            text-decoration: none;\n        }\n\n        .dark-mode a {\n            color: #dddddd;\n        }\n    </style>\n</head>\n\n<body>\n    <div class=\"theme-toggle\">\n        <svg viewBox=\"0 0 1024 1024\" xmlns=\"http://www.w3.org/2000/svg\" width=\"32\" height=\"32\">\n            <path\n                d=\"M736 624A399.52 399.52 0 0 1 352.48 110.944a416 416 0 1 0 599.616 449.344A397.728 397.728 0 0 1 736 624z\"\n                fill=\"#000000\"></path>\n        </svg>\n    </div>\n    <div class=\"container\">\n        <h1>Siteproxy</h1>\n        <div class=\"logo\">\n            <a href=\"https://github.com/netptop/siteproxy\" target=\"_blank\">\n                <svg role=\"img\" viewBox=\"0 0 24 24\" xmlns=\"http://www.w3.org/2000/svg\" width=\"32\" height=\"32\">\n                    <title>GitHub</title>\n                    <path\n                        d=\"M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12\" />\n                </svg>\n            </a>\n        </div>\n        <div class=\"logo\">\n            <a href=\"https://t.me/siteproxy\" target=\"_blank\">\n                <svg role=\"img\" viewBox=\"0 0 24 24\" xmlns=\"http://www.w3.org/2000/svg\" width=\"32\" height=\"32\">\n                    <title>Telegram</title>\n                    <path\n                        d=\"M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z\" />\n                </svg>\n            </a>\n        </div>\n        <div class=\"websites\">\n            <input type=\"text\" class=\"search-box\" placeholder=\"输入要访问的网址。。。\" />\n        </div>\n        <h3>搜索引擎</h3>\n        <hr>\n        <div class=\"websites\">\n            <div><a class=\"website\" href=\"https://www.google.com\" target=\"_blank\">Google IPv4</a></div>\n            <div><a class=\"website\" href=\"https://ipv6.google.com\" target=\"_blank\">Google IPv6</a></div>\n            <div><a class=\"website\" href=\"https://duckduckgo.com\" target=\"_blank\">DuckDuckGo</a></div>\n            <div><a class=\"website\" href=\"https://www.bing.com\" target=\"_blank\">Bing</a></div>\n        </div>\n        <h3>常用网站</h3>\n        <hr>\n        <div class=\"websites\">\n            <div><a class=\"website\" href=\"https://duckduckgo.com/aichat\" target=\"_blank\">DuckDuckGo AI Chat</a></div>\n            <div><a class=\"website\" href=\"https://zh.wikipedia.org/\" target=\"_blank\">Wikipedia</a></div>\n            <div><a class=\"website\" href=\"https://www.youtube.com/?gl=US\" target=\"_blank\">YouTube</a></div>\n            <div><a class=\"website\" href=\"https://x.com/\" target=\"_blank\">X / Twitter</a></div>\n            <div><a class=\"website\" href=\"https://www.apkmirror.com/\" target=\"_blank\">APKMirror</a></div>\n            <div><a class=\"website\" href=\"https://web.telegram.org/\" target=\"_blank\">Web Telegram</a></div>\n        </div>\n        <h3>新闻网站</h3>\n        <hr>\n        <div class=\"websites\">\n            <div><a class=\"website\" href=\"https://www.voachinese.com/\" target=\"_blank\">美国之音</a></div>\n            <div><a class=\"website\" href=\"https://cn.nytimes.com/\" target=\"_blank\">纽约时报</a></div>\n            <div><a class=\"website\" href=\"https://www.reuters.com/\" target=\"_blank\">路透社</a></div>\n            <div><a class=\"website\" href=\"https://cn.wsj.com/\" target=\"_blank\">华尔街日报</a></div>\n            <div><a class=\"website\" href=\"https://www.dw.com/zh/\" target=\"_blank\">德国之声</a></div>\n            <div><a class=\"website\" href=\"https://news.creaders.net/breaking/\" target=\"_blank\">万维读者</a></div>\n            <div><a class=\"website\" href=\"https://udn.com/news/breaknews/\" target=\"_blank\">聯合新聞網</a></div>\n            <div><a class=\"website\" href=\"https://www.rfi.fr/cn/\" target=\"_blank\">法国国际广播电台</a></div>\n            <div><a class=\"website\" href=\"https://cnnews.chosun.com/\" target=\"_blank\">朝鲜日报</a></div>\n            <div><a class=\"website\" href=\"https://std.stheadline.com/\" target=\"_blank\">星島日報</a></div>\n        </div>\n        <h3>海外论坛</h3>\n        <hr>\n        <div class=\"websites\">\n            <div><a class=\"website\" href=\"https://www.wenxuecity.com/\" target=\"_blank\">文学城</a></div>\n            <div><a class=\"website\" href=\"https://www.6parknews.com/\" target=\"_blank\">留园网</a></div>\n            <div><a class=\"website\" href=\"https://www.iask.ca/\" target=\"_blank\">加拿大家园</a></div>\n        </div>\n        <div class=\"footer\">\n            <p>本站内容源自互联网, 如有内容侵犯了你的权益, 请联系删除相关内容, 联系邮箱: <a href=\"mailto:netptop@gmail.com\">netptop@gmail.com</a></p>\n            <p id=\"copyright\"></p>\n        </div>\n    </div>\n    <script>\n        const currentYear = new Date().getFullYear();\n        document.getElementById(\"copyright\").innerHTML = \"Copyright 2020-\" + currentYear + \" <a href='https://github.com/netptop/siteproxy' target='_blank'>siteproxy</a> All Rights Reserved\";\n    </script>\n    <script>\n        const searchBox = document.querySelector('.search-box');\n        const themeToggle = document.querySelector('.theme-toggle');\n        window.addEventListener('load', () => {\n            const theme = localStorage.getItem('theme');\n            if (theme === 'dark-mode') {\n                document.body.classList.add('dark-mode');\n                const svg = themeToggle.querySelector('svg');\n                svg.innerHTML = `<path d=\"M511.998465 305.797661c-113.855094 0-206.190059 92.332918-206.190059 206.182896 0 113.888863 92.334965 206.145034 206.190059 206.145034 113.89398 0 206.154243-92.295056 206.154243-206.145034S625.892445 305.797661 511.998465 305.797661L511.998465 305.797661zM511.998465 202.705702c18.992563 0 34.364669-15.371082 34.364669-34.322713L546.363134 99.652628c0-18.9854-15.372106-34.362622-34.364669-34.362622-18.9854 0-34.363645 15.377222-34.363645 34.362622l0 68.730361C477.63482 187.367365 493.013065 202.705702 511.998465 202.705702L511.998465 202.705702zM511.998465 821.216527c-18.9854 0-34.363645 15.415085-34.363645 34.362622l0 68.728314c0 19.024286 15.378246 34.401508 34.363645 34.401508 18.992563 0 34.364669-15.377222 34.364669-34.401508L546.363134 855.579149C546.363134 836.631612 530.990005 821.216527 511.998465 821.216527L511.998465 821.216527zM924.306952 477.618958l-68.728314 0c-18.990516 0-34.367739 15.375176-34.367739 34.361599 0 18.989493 15.377222 34.362622 34.367739 34.362622l68.728314 0c19.024286 0 34.401508-15.373129 34.401508-34.362622C958.70846 492.995157 943.331237 477.618958 924.306952 477.618958L924.306952 477.618958zM202.71133 511.98158c0-18.986423-15.371082-34.361599-34.363645-34.361599l-68.693522 0c-18.948561 0-34.363645 15.375176-34.363645 34.361599 0 18.989493 15.415085 34.362622 34.363645 34.362622l68.732407 0C187.37197 546.344203 202.71133 530.97005 202.71133 511.98158L202.71133 511.98158zM779.289114 293.326629l48.585555-48.583508c13.443174-13.443174 13.443174-35.18536 0-48.585555-13.400195-13.405311-35.18229-13.405311-48.585555 0l-48.626487 48.585555c-13.367449 13.403265-13.367449 35.218106 0 48.583508C744.029052 306.730916 765.810125 306.730916 779.289114 293.326629L779.289114 293.326629zM244.710886 730.633463l-48.586578 48.624441c-13.404288 13.366426-13.404288 35.146475 0 48.585555 13.405311 13.44215 35.149545 13.44215 48.586578 0l48.586578-48.585555c13.404288-13.43908 13.443174-35.218106 0-48.624441C279.89727 717.270107 258.153036 717.270107 244.710886 730.633463L244.710886 730.633463zM779.289114 730.633463c-13.440104-13.364379-35.222199-13.364379-48.626487 0-13.405311 13.366426-13.367449 35.147498 0 48.624441l48.626487 48.585555c13.365402 13.44215 35.146475 13.44215 48.585555 0 13.443174-13.401218 13.443174-35.180244 0-48.585555L779.289114 730.633463 779.289114 730.633463zM244.710886 196.120726c-13.438057-13.405311-35.18229-13.405311-48.586578 0-13.404288 13.403265-13.404288 35.145451 0 48.584532l48.586578 48.584532c13.405311 13.405311 35.187407 13.443174 48.586578 0 13.443174-13.365402 13.404288-35.180244 0-48.584532L244.710886 196.120726 244.710886 196.120726zM244.710886 196.120726\" fill=\"#ffffff\"></path>`;\n            }\n        });\n\n        themeToggle.addEventListener('click', () => {\n            document.body.classList.toggle('dark-mode');\n            const svg = themeToggle.querySelector('svg');\n            if (document.body.classList.contains('dark-mode')) {\n                localStorage.setItem('theme', 'dark-mode');\n                svg.innerHTML = `<path d=\"M511.998465 305.797661c-113.855094 0-206.190059 92.332918-206.190059 206.182896 0 113.888863 92.334965 206.145034 206.190059 206.145034 113.89398 0 206.154243-92.295056 206.154243-206.145034S625.892445 305.797661 511.998465 305.797661L511.998465 305.797661zM511.998465 202.705702c18.992563 0 34.364669-15.371082 34.364669-34.322713L546.363134 99.652628c0-18.9854-15.372106-34.362622-34.364669-34.362622-18.9854 0-34.363645 15.377222-34.363645 34.362622l0 68.730361C477.63482 187.367365 493.013065 202.705702 511.998465 202.705702L511.998465 202.705702zM511.998465 821.216527c-18.9854 0-34.363645 15.415085-34.363645 34.362622l0 68.728314c0 19.024286 15.378246 34.401508 34.363645 34.401508 18.992563 0 34.364669-15.377222 34.364669-34.401508L546.363134 855.579149C546.363134 836.631612 530.990005 821.216527 511.998465 821.216527L511.998465 821.216527zM924.306952 477.618958l-68.728314 0c-18.990516 0-34.367739 15.375176-34.367739 34.361599 0 18.989493 15.377222 34.362622 34.367739 34.362622l68.728314 0c19.024286 0 34.401508-15.373129 34.401508-34.362622C958.70846 492.995157 943.331237 477.618958 924.306952 477.618958L924.306952 477.618958zM202.71133 511.98158c0-18.986423-15.371082-34.361599-34.363645-34.361599l-68.693522 0c-18.948561 0-34.363645 15.375176-34.363645 34.361599 0 18.989493 15.415085 34.362622 34.363645 34.362622l68.732407 0C187.37197 546.344203 202.71133 530.97005 202.71133 511.98158L202.71133 511.98158zM779.289114 293.326629l48.585555-48.583508c13.443174-13.443174 13.443174-35.18536 0-48.585555-13.400195-13.405311-35.18229-13.405311-48.585555 0l-48.626487 48.585555c-13.367449 13.403265-13.367449 35.218106 0 48.583508C744.029052 306.730916 765.810125 306.730916 779.289114 293.326629L779.289114 293.326629zM244.710886 730.633463l-48.586578 48.624441c-13.404288 13.366426-13.404288 35.146475 0 48.585555 13.405311 13.44215 35.149545 13.44215 48.586578 0l48.586578-48.585555c13.404288-13.43908 13.443174-35.218106 0-48.624441C279.89727 717.270107 258.153036 717.270107 244.710886 730.633463L244.710886 730.633463zM779.289114 730.633463c-13.440104-13.364379-35.222199-13.364379-48.626487 0-13.405311 13.366426-13.367449 35.147498 0 48.624441l48.626487 48.585555c13.365402 13.44215 35.146475 13.44215 48.585555 0 13.443174-13.401218 13.443174-35.180244 0-48.585555L779.289114 730.633463 779.289114 730.633463zM244.710886 196.120726c-13.438057-13.405311-35.18229-13.405311-48.586578 0-13.404288 13.403265-13.404288 35.145451 0 48.584532l48.586578 48.584532c13.405311 13.405311 35.187407 13.443174 48.586578 0 13.443174-13.365402 13.404288-35.180244 0-48.584532L244.710886 196.120726 244.710886 196.120726zM244.710886 196.120726\" fill=\"#ffffff\"></path>`;\n            } else {\n                localStorage.setItem('theme', 'light-mode');\n                svg.innerHTML = `<path d=\"M736 624A399.52 399.52 0 0 1 352.48 110.944a416 416 0 1 0 599.616 449.344A397.728 397.728 0 0 1 736 624z\" fill=\"#000000\"></path>`;\n            }\n        });\n\n        searchBox.addEventListener('keyup', (event) => {\n            if (event.key === 'Enter') {\n                navigate();\n            }\n        });\n\n        function navigate() {\n            let inputText = searchBox.value.trim();\n            if (!inputText.startsWith('http://') && !inputText.startsWith('https://')) {\n                inputText = 'https://' + inputText;\n            }\n            window.open(inputText, '_blank');\n        }\n    </script>\n</body>\n</html>\n";
var serveServiceWorker = async (context, next) => {
  let config = getConfig();
  let proxyPrefix = config.proxy_url + config.token_prefix;
  let requestUrl = new URL(context.req.url);
  if (context.req.extractedUrl) {
    requestUrl = new URL(context.req.extractedUrl);
  }
  let tokenPrefix = config.token_prefix.endsWith("/") ? config.token_prefix : config.token_prefix + "/";
  let serviceWorkerPath = tokenPrefix + "siteproxy_service_worker.js";
  let homePath = tokenPrefix;
  let homePathNoSlash = tokenPrefix.endsWith("/") ? tokenPrefix.slice(0, -1) : tokenPrefix;
  if ((requestUrl.pathname === homePath || requestUrl.pathname === homePathNoSlash) && (context.req.method === "GET" || context.req.method === "HEAD")) {
    return context.html(homePageHtml);
  }
  if (requestUrl.pathname === serviceWorkerPath) {
    let searchParams = requestUrl.searchParams;
    let proxyRealProtocol = searchParams.get("proxy_real_protocol");
    let proxyRealHost = searchParams.get("proxy_real_host");
    if (!proxyRealHost) {
      return next();
    }
    let scriptBody = "\n      const proxy_url_prefix = '" + proxyPrefix + "';\n      const proxy_real_protocol = '" + proxyRealProtocol + "';\n      const proxy_real_host = '" + proxyRealHost + "';\n      const config_proxy_url = '" + config.proxy_url + "';\n      const config_token_prefix = '" + config.token_prefix + "\n    /*\n * Deobfuscated from siteproxy 2.7.11 (bundle.mjs).\n * Generated with Node 22.14.0 + webcrack 2.15.1 plus a local string-array prepass.\n * This is a reverse-engineered equivalent, not the original source.\n * See README.md in this directory for scope and limitations.\n */\nconst proxy_url_prefix = \"http://localhost:5006/user22334455/\";\nconst proxy_real_protocol = \"https\";\nconst proxy_real_host = \"example.com\";\nconst config_proxy_url = \"http://localhost:5006\";\nconst config_token_prefix = \"/user22334455/\";\nvar hostMap = {};\nfunction stripProxyPrefix(url) {\n  if (!url.startsWith(proxy_url_prefix)) {\n    return null;\n  }\n  const path = url.substring(proxy_url_prefix.length);\n  const parts = path.split(\"/\");\n  if (parts.length >= 2) {\n    const protocol = parts[0];\n    const host = parts[1];\n    return {\n      protocol: protocol,\n      host: host\n    };\n  }\n  return null;\n}\nfunction cleanHostMap() {\n  const now = Date.now();\n  for (let key in hostMap) {\n    if (now > hostMap[key].lasttime + 30000) {\n      delete hostMap[key];\n    }\n  }\n}\nsetInterval(cleanHostMap, 2000);\nlet decodeProxiedUrl = input => {\n  input = input.replace(new RegExp(proxy_url_prefix + \"(http[s]?)/([^/]+)\", \"g\"), \"$1://$2\");\n  input = input.replace(/___location/g, \"location\");\n  input = input.replace(/___URL/g, \"URL\");\n  input = input.replace(/___domain/g, \"domain\");\n  input = input.replace(/___pushState/g, \"pushState\");\n  input = input.replace(/___replaceState/g, \"replaceState\");\n  input = input.replace(/navigator.___serviceWorker/g, \"navigator.serviceWorker\");\n  input = input.replace(/document.___requestStorageAccessFor/g, \"document.requestStorageAccessFor\");\n  return input;\n};\nself.addEventListener(\"message\", argA => {\n  if (argA.data.type === \"PROXY_CUR_LOCATION\") {\n    if (argA.data.data.protocol !== \"undefined\" && argA.data.data.host !== \"undefined\" && (argA.data.data.protocol !== self.proxy_target_protocol || argA.data.data.host !== self.proxy_target_host)) {\n      self.proxy_target_protocol = argA.data.data.protocol;\n      self.proxy_target_host = argA.data.data.host;\n    }\n  } else if (argA.data.type === \"PROXY_URL_HOST_MAP\") {\n    hostMap[argA.data.data.pathname] = {\n      real_protocol: argA.data.data.real_protocol,\n      real_host: argA.data.data.real_host,\n      lasttime: Date.now()\n    };\n  }\n});\nself.addEventListener(\"install\", argA => {\n  self.skipWaiting();\n});\nself.addEventListener(\"activate\", argA => {\n  argA.waitUntil(self.clients.claim());\n});\nconst SITEPROXY_HEADER = new Uint8Array([0, 0, 83, 73, 84, 69, 80, 82, 79, 88, 89, 72, 68, 82, 0]);\nfunction hasSiteProxyHeader(argA) {\n  if (argA.byteLength < SITEPROXY_HEADER.length) {\n    return false;\n  }\n  for (let index = 0; index < SITEPROXY_HEADER.length; index++) {\n    if (argA[index] !== SITEPROXY_HEADER[index]) {\n      return false;\n    }\n  }\n  return true;\n}\nasync function decodeOversizedHeaders(response) {\n  if (response.headers.get(\"x-siteproxy-body-headers\") !== \"1\") {\n    return response;\n  }\n  let buffer;\n  try {\n    buffer = await response.arrayBuffer();\n  } catch (error) {\n    return response;\n  }\n  const bytes = new Uint8Array(buffer);\n  if (!hasSiteProxyHeader(bytes)) {\n    return new Response(buffer, {\n      status: response.status,\n      statusText: response.statusText,\n      headers: response.headers\n    });\n  }\n  const offset = SITEPROXY_HEADER.length;\n  if (bytes.byteLength < offset + 4) {\n    return response;\n  }\n  const headerLength = bytes[offset] << 24 | bytes[offset + 1] << 16 | bytes[offset + 2] << 8 | bytes[offset + 3];\n  if (headerLength < 0 || headerLength > bytes.byteLength - offset - 4) {\n    return response;\n  }\n  const bodyStart = offset + 4;\n  const bodyEnd = bodyStart + headerLength;\n  let headerJson;\n  try {\n    headerJson = JSON.parse(new TextDecoder(\"utf-8\").decode(bytes.subarray(bodyStart, bodyEnd)));\n  } catch (parseError) {\n    return response;\n  }\n  const body = bytes.subarray(bodyEnd);\n  const headers = new Headers();\n  response.headers.forEach((value, name) => {\n    const lowerName = name.toLowerCase();\n    if (lowerName === \"x-siteproxy-body-headers\") {\n      return;\n    }\n    if (lowerName === \"content-length\") {\n      return;\n    }\n    if (lowerName === \"content-encoding\") {\n      return;\n    }\n    headers.append(name, value);\n  });\n  for (const headerPairs in headerJson) {\n    headers.set(headerPairs, headerJson[headerPairs]);\n  }\n  headers.set(\"content-length\", String(body.byteLength));\n  return new Response(body, {\n    status: response.status,\n    statusText: response.statusText,\n    headers: headers\n  });\n}\nself.addEventListener(\"fetch\", argA => {\n  argA.respondWith((async () => {\n    const requestUrl = new URL(argA.request.url);\n    if (requestUrl.hostname === \"static.cloudflareinsights.com\") {\n      return new Response(\"\", {\n        status: 200,\n        headers: {\n          \"content-type\": \"text/javascript\"\n        }\n      });\n    }\n    let targetProtocol = self.proxy_target_protocol || proxy_real_protocol;\n    let targetHost = self.proxy_target_host || proxy_real_host;\n    let hostMatch = null;\n    if (argA.clientId) {\n      hostMatch = await self.clients.get(argA.clientId);\n    }\n    if (hostMatch && hostMatch.url && hostMatch.url.startsWith(proxy_url_prefix)) {\n      const mappedUrl = stripProxyPrefix(hostMatch.url);\n      if (mappedUrl) {\n        targetProtocol = mappedUrl.protocol;\n        targetHost = mappedUrl.host;\n      }\n    } else {\n      const referer = argA.request.headers.get(\"referer\");\n      if (referer) {\n        const unproxiedReferer = stripProxyPrefix(referer);\n        if (unproxiedReferer) {\n          targetProtocol = unproxiedReferer.protocol;\n          targetHost = unproxiedReferer.host;\n        }\n      }\n    }\n    let targetOrigin = targetProtocol + \"://\" + targetHost;\n    let targetUrl = argA.request.url;\n    let headers = new Headers(argA.request.headers);\n    headers.set(\"siteproxy-newreferer\", targetOrigin);\n    headers.set(\"siteproxy-sw\", \"1\");\n    let decodedSearch = decodeProxiedUrl(requestUrl.search);\n    const serviceWorkerPrefix = config_token_prefix.endsWith(\"/\") ? config_token_prefix : config_token_prefix + \"/\";\n    const serviceWorkerPath = serviceWorkerPrefix + \"siteproxy_service_worker.js\";\n    const isInternalRequest = config_proxy_url.endsWith(requestUrl.host) && (requestUrl.pathname === \"/siteproxy-response-injected.js\" || requestUrl.pathname === serviceWorkerPath);\n    if (targetProtocol != \"undefined\" && !isInternalRequest) {\n      if (!requestUrl.pathname.startsWith(config_token_prefix)) {\n        if (targetHost !== requestUrl.host && !config_proxy_url.endsWith(requestUrl.host)) {\n          targetHost = requestUrl.host;\n        } else if (headers.get(\"siteproxy-target-host\") && config_proxy_url.endsWith(requestUrl.host) && !requestUrl.pathname.includes(config_token_prefix)) {\n          targetProtocol = headers.get(\"siteproxy-target-protocol\");\n          targetHost = headers.get(\"siteproxy-target-host\");\n          targetOrigin = headers.get(\"siteproxy-real-referer\");\n          headers.set(\"siteproxy-newreferer\", targetOrigin);\n        }\n        if (!config_proxy_url.endsWith(targetHost)) {\n          targetUrl = proxy_url_prefix + targetProtocol + \"/\" + targetHost + requestUrl.pathname + decodedSearch;\n        }\n      }\n    }\n    const requestInit = {\n      method: argA.request.method,\n      headers: headers,\n      mode: \"cors\",\n      credentials: \"include\",\n      redirect: argA.request.redirect\n    };\n    if ([\"POST\", \"PUT\", \"PATCH\"].includes(argA.request.method.toUpperCase())) {\n      const clonedRequest = argA.request.clone();\n      const contentType = clonedRequest.headers.get(\"Content-Type\");\n      const contentEncoding = clonedRequest.headers.get(\"Content-Encoding\");\n      if (!contentEncoding && contentType && (contentType.includes(\"json\") || contentType.includes(\"text\") || contentType.includes(\"form\"))) {\n        let bodyText = await clonedRequest.text();\n        bodyText = decodeProxiedUrl(bodyText);\n        requestInit.body = bodyText;\n      } else {\n        let bodyBuffer = await clonedRequest.arrayBuffer();\n        requestInit.body = bodyBuffer;\n      }\n      const requestWithBody = new Request(targetUrl, requestInit);\n      return fetch(requestWithBody).then(decodeOversizedHeaders);\n    } else {\n      const requestNoBody = new Request(targetUrl, requestInit);\n      return fetch(requestNoBody).then(bodyParam1 => {\n        if (bodyParam1.status === 404) {\n          return new Promise(bodyParam2 => setTimeout(() => bodyParam2(bodyParam1), 3000)).then(decodeOversizedHeaders);\n        }\n        return decodeOversizedHeaders(bodyParam1);\n      });\n    }\n  })());\n});";
    return context.text(scriptBody, 200, {
      "Content-Type": "application/javascript",
      "Cache-Control": "no-cache, no-store, must-revalidate"
    });
  }
  return next();
};
var parseCookieStringSimple = cookieString => {
  let cookies = {};
  cookieString.split(";").forEach(part => {
    let [name, value] = part.split("=").map(item => item.trim());
    cookies[name] = value;
  });
  return cookies;
};
var normalizeProxyRequest = async (context, next) => {
  let config = getConfig();
  let proxyPrefix = config.proxy_url + config.token_prefix;
  let requestUrl = new URL(context.req.url);
  context.req.extractedUrl = context.req.url;
  let pathname = requestUrl.pathname;
  let hadTokenPrefix = false;
  if (requestUrl.pathname.startsWith(config.token_prefix)) {
    pathname = requestUrl.pathname.substring(config.token_prefix.length);
    hadTokenPrefix = true;
  }
  let tokenIndex = pathname.indexOf(config.token_prefix);
  if (tokenIndex !== -1) {
    pathname = pathname.substring(tokenIndex + config.token_prefix.length);
    let {
      protocol: protocol,
      host: host
    } = parseProtocolHost(pathname);
    if (protocol === "http" || protocol === "https") {
      pathname = pathname.substring(pathname.indexOf(host) + host.length);
      let rewrittenUrl = "" + proxyPrefix + protocol + "/" + host + pathname + requestUrl.search;
      if (pathname) {
        context.req.extractedUrl = rewrittenUrl;
      }
      return await next();
    }
  }
  let {
    protocol: cookieProtocol,
    host: cookieHost
  } = parseProtocolHost(pathname);
  if (pathname === "") {
    let homeUrl = proxyPrefix;
    if (pathname) {
      context.req.extractedUrl = homeUrl;
    }
    if (hadTokenPrefix) {
      return context.redirect(homeUrl);
    } else {
      return await next();
    }
  } else if (cookieProtocol !== "http" && cookieProtocol !== "https") {
    if (config.default_password) {
      let defaultHomeUrl = proxyPrefix;
      if (pathname) {
        context.req.extractedUrl = defaultHomeUrl;
      }
      return context.redirect(defaultHomeUrl);
    }
    let cookieValues = parseCookieStringSimple(context.req.raw.headers.get("cookie") || "");
    cookieProtocol = cookieValues.proxy_real_protocol;
    cookieHost = cookieValues.proxy_real_host;
    if (cookieProtocol && cookieHost) {
      let cookieRewrittenUrl = "" + proxyPrefix + cookieProtocol + "/" + cookieHost + pathname + requestUrl.search;
      if (pathname) {
        context.req.extractedUrl = cookieRewrittenUrl;
      }
      return await next();
    }
  }
  let unproxiedSearch = unproxyUrl(requestUrl.search);
  if (unproxiedSearch !== requestUrl.search) {
    let searchRewrittenUrl = requestUrl.protocol + "//" + requestUrl.host + requestUrl.pathname + unproxiedSearch;
    if (pathname) {
      context.req.extractedUrl = searchRewrittenUrl;
    }
    return await next();
  }
  await next();
};
var unproxyUrl = url => {
  let config = getConfig();
  let proxyPrefix = config.proxy_url + config.token_prefix;
  let result = url.replace(new RegExp(proxyPrefix + "(http[s]?)/([^/]+)"), "$1://$2");
  result = result || "";
  return result;
};
var isNodeCompat = isNodeEnvironment;
var clientScriptSource = "/*\n * Deobfuscated from siteproxy 2.7.11 (bundle.mjs).\n * Generated with Node 22.14.0 + webcrack 2.15.1 plus a local string-array prepass.\n * This is a reverse-engineered equivalent, not the original source.\n * See README.md in this directory for scope and limitations.\n */\n;\n(function () {\n  if (!window.siteproxy_injected_flag) {\n    window.siteproxy_injected_flag = true;\n    try {\n      console.log(\"[siteproxy] Injected script start\");\n      if (window.siteproxyLog) {\n        window.siteproxyLog(\"[siteproxy] injected script starting\");\n      }\n      window.addEventListener(\"popstate\", function (argA) {\n        if (window.siteproxyLog) {\n          window.siteproxyLog(\"[siteproxy] popstate\", window.location.href);\n        }\n      });\n      window.addEventListener(\"hashchange\", function (argA) {\n        if (window.siteproxyLog) {\n          window.siteproxyLog(\"[siteproxy] hashchange\", argA.newURL);\n        }\n      });\n      window.___URL = window.URL;\n      (function () {\n        if (typeof Proxy === \"undefined\") {\n          window.Proxy = function (argA, argB) {\n            console.warn(\"Proxy unsupported; falling back to direct overrides\");\n            return argA;\n          };\n        }\n        function rewriteUrlFallback(url) {\n          if (!url || url.startsWith(proxy_url_prefix)) {\n            return url;\n          }\n          const proxyHost = config_proxy_url.substring(config_proxy_url.indexOf(\"//\") + 2);\n          let strippedProxy = false;\n          if (url.startsWith(config_proxy_url)) {\n            url = url.substring(config_proxy_url.length);\n            strippedProxy = true;\n          } else if (url.startsWith(config_proxy_url.replace(\"http://\", \"https://\"))) {\n            url = url.substring(config_proxy_url.replace(\"http://\", \"https://\").length);\n            strippedProxy = true;\n          } else if (url.startsWith(\"//\" + proxyHost)) {\n            url = url.substring((\"//\" + proxyHost).length);\n            strippedProxy = true;\n          }\n          if (url.match(new RegExp(\"^[a-z]+://\", \"i\"))) {\n            const protocol = url.split(\"://\")[0].toLowerCase();\n            if (protocol !== \"http\" && protocol !== \"https\" && protocol !== \"ftp\") {\n              return url;\n            }\n          }\n          if (url.startsWith(\"data:\")) {\n            return url;\n          }\n          if (url.match(new RegExp(\"ftp://\", \"i\"))) {\n            return url;\n          }\n          if (url.match(new RegExp(\"^https?://\", \"i\"))) {\n            return url;\n          }\n          const absoluteUrlPattern = new RegExp(\"()(https?://|//)([^\\\\s]+)\", \"g\");\n          let result = \"\";\n          let lastIndex = 0;\n          let match;\n          let replaced = false;\n          while ((match = absoluteUrlPattern.exec(url)) !== null) {\n            replaced = true;\n            const matchIndex = match.index;\n            const scheme = match[2];\n            const rest = match[3];\n            result += url.substring(lastIndex, matchIndex);\n            const normalizedProtocol = scheme === \"//\" ? \"https\" : scheme.replace(\"://\", \"\").toLowerCase();\n            const rewritten = proxy_url_prefix + normalizedProtocol + \"/\" + rest;\n            result += rewritten;\n            lastIndex = absoluteUrlPattern.lastIndex;\n          }\n          result += url.substring(lastIndex);\n          url = result;\n          let proxyBase = proxy_url_prefix + proxy_real_protocol + \"/\" + proxy_real_host;\n          let proxyPrefix = proxy_url_prefix;\n          if (url.startsWith(\"//\")) {\n            url = proxyPrefix + \"/https/\" + url.slice(2);\n            url = url.replace(\"//https\", \"/https\");\n          } else if (url.startsWith(\"/\") && !strippedProxy) {\n            url = proxyBase + url;\n          }\n          if (url.match(new RegExp(\"^[a-z]+://\", \"i\")) && !replaced) {\n            return url;\n          }\n          return url;\n        }\n        window.siteproxyRegReplacementFallback = rewriteUrlFallback;\n        function removeProxyPrefixFallback(url) {\n          if (!url) {\n            return url;\n          }\n          if (url.startsWith(proxy_url_prefix)) {\n            url = url.replace(proxy_url_prefix, \"\");\n          }\n          if (url.match(new RegExp(\"^[a-z]+://\", \"i\"))) {\n            return url;\n          }\n          let tokenPrefix = config_token_prefix;\n          if (tokenPrefix.startsWith(\"/\")) {\n            tokenPrefix = tokenPrefix.substring(1);\n          }\n          if (url.startsWith(tokenPrefix)) {\n            url = url.substring(tokenPrefix.length);\n          }\n          let protocol = url.split(\"/\")[0].toLowerCase();\n          if (protocol === \"http\" || protocol === \"https\") {\n            url = url.replace(protocol + \"/\", protocol + \"://\");\n          } else {\n            url = proxy_real_protocol + \"://\" + proxy_real_host + \"/\" + url;\n          }\n          return url;\n        }\n        window.removeProxyPrefixFallback = removeProxyPrefixFallback;\n        window.removeProxyPrefix = argA => window.urlMeta.unrewrite(argA);\n        function rewriteUrl(url, protocol, host) {\n          if (!url.startsWith(config_proxy_url)) {\n            return removeProxyPrefixFallback(url);\n          }\n          let path = url.replace(config_proxy_url, \"\").replace(new RegExp(\"^/+\", \"\"), \"\");\n          let prefix = \"p\";\n          while (true) {\n            if (path.startsWith(prefix)) {\n              path = path.substring(prefix.length);\n            } else if (path.startsWith(\"/\" + prefix)) {\n              path = path.substring(1 + prefix.length);\n            } else {\n              break;\n            }\n          }\n          let tokenPrefix = config_token_prefix ? config_token_prefix.substring(1) : \"\";\n          while (true) {\n            if (path.startsWith(tokenPrefix)) {\n              path = path.substring(tokenPrefix.length);\n            } else if (path.startsWith(\"/\" + tokenPrefix)) {\n              path = path.substring(1 + tokenPrefix.length);\n            } else {\n              break;\n            }\n          }\n          path = path.replace(new RegExp(\"^/+\", \"\"), \"\");\n          if (!path) {\n            return protocol + \"://\" + host + \"/\";\n          }\n          const protocolMatch = path.match(new RegExp(\"^(http|https|ftp|file|data|javascript|mailto|tel|sms|ssh|vbscript|about|chrome|view-source|webcal|content)/\", \"i\"));\n          if (protocolMatch) {\n            const scheme = protocolMatch[1].toLowerCase();\n            let rest = path.substring(protocolMatch[0].length).replace(new RegExp(\"^/+\", \"\"), \"\");\n            const absoluteUrl = scheme + \"://\" + rest;\n            try {\n              const parsedUrl = new URL(absoluteUrl);\n              if (parsedUrl.hostname === \"localhost\") {\n                return url;\n              }\n              return parsedUrl.href;\n            } catch (error) {\n              console.error(\"URL unrewrite inner error:\", error);\n              const pathStart = rest.indexOf(\"/\") !== -1 ? rest.indexOf(\"/\") : rest.length;\n              const hostPart = rest.substring(0, pathStart);\n              const pathPart = pathStart < rest.length ? \"/\" + rest.substring(pathStart).replace(new RegExp(\"^/+\", \"\"), \"\") : \"\";\n              return scheme + \"://\" + hostPart + pathPart;\n            }\n          } else {\n            const rootPath = \"/\" + path.replace(new RegExp(\"^/+\", \"\"), \"\");\n            return protocol + \"://\" + host + rootPath;\n          }\n        }\n        window.getRefererFromLocation = rewriteUrl;\n        class URLMeta {\n          constructor(argA = window.location.href, argB = \"\") {\n            this.baseUrl = new URL(removeProxyPrefixFallback(argA));\n            this.frameName = argB;\n          }\n          rewrite(input) {\n            const originalValue = input;\n            if (input && typeof input === \"object\" && input.href && typeof input.href === \"string\") {\n              input = input.href;\n            } else if (input instanceof URL) {\n              input = input.href;\n            }\n            if (typeof input !== \"string\") {\n              return originalValue;\n            }\n            const value = input;\n            if (window.siteproxyLog) {\n              window.siteproxyLog(\"[URLMeta.rewrite] input:\", input);\n            }\n            if (input.indexOf(\"http://localhost:5006/results?search_query=test\") != -1) {}\n            if (input.startsWith(\"data:\")) {\n              return input;\n            }\n            if (input.match(new RegExp(\"^data:\", \"i\"))) {\n              return input;\n            }\n            try {\n              if (!input || input.startsWith(proxy_url_prefix)) {\n                return input;\n              }\n              if (config_token_prefix && input.startsWith(config_token_prefix)) {\n                return input;\n              }\n              if (input.includes(\" \")) {\n                return rewriteUrlFallback(input);\n              }\n              if (input.match(new RegExp(\"^[a-z]+://\", \"i\"))) {\n                const protocol = input.split(\"://\")[0].toLowerCase();\n                if (![\"http\", \"https\"].includes(protocol)) {\n                  return input;\n                }\n              }\n              if (input.startsWith(\"//\")) {\n                const proxyHost = config_proxy_url.substring(config_proxy_url.indexOf(\"//\") + 2);\n                if (input.startsWith(\"//\" + proxyHost)) {\n                  return value;\n                }\n                input = \"https:\" + input;\n              }\n              let host = \"\";\n              const schemeIndex = input.indexOf(\"://\");\n              if (schemeIndex !== -1) {\n                host = input.slice(schemeIndex + 3);\n              } else if (input.startsWith(\"//\")) {\n                host = input.slice(2);\n              }\n              if (host) {\n                const pathStart = host.search(new RegExp(\"[/?#]\", \"\"));\n                if (pathStart !== -1) {\n                  host = host.slice(0, pathStart);\n                }\n              }\n              let portMatch = host ? host.match(new RegExp(\":(\\\\d{1,5})$\", \"\")) : null;\n              let port = portMatch ? portMatch[1] : \"\";\n              let parsedUrl = new URL(input, this.baseUrl.href);\n              let proxyHost2 = config_proxy_url.substring(config_proxy_url.indexOf(\"//\") + 2);\n              if (proxyHost2.endsWith(\"/\")) {\n                proxyHost2 = proxyHost2.slice(0, -1);\n              }\n              if (parsedUrl.origin === window.location.origin || parsedUrl.host === proxyHost2) {\n                const tokenPrefix = config_token_prefix || \"\";\n                if (tokenPrefix && parsedUrl.pathname.startsWith(tokenPrefix)) {\n                  return value;\n                }\n                if (window.siteproxyLog) {\n                  window.siteproxyLog(\"[URLMeta.rewrite] proxy origin missing token prefix\", parsedUrl.href, tokenPrefix);\n                }\n                if (parsedUrl.protocol === \"blob:\") {\n                  return value;\n                }\n                const proxyProtocol = proxy_real_protocol;\n                const proxyRealHost = proxy_real_host;\n                const path = parsedUrl.pathname + parsedUrl.search + parsedUrl.hash;\n                const hostPath = proxyRealHost + path;\n                const rewritten = proxy_url_prefix + proxyProtocol + \"/\" + hostPath;\n                if (window.siteproxyLog) {\n                  window.siteproxyLog(\"[URLMeta.rewrite] output:\", rewritten);\n                }\n                return rewritten;\n              }\n              if (this.isSpecialScheme(parsedUrl.protocol)) {\n                return value;\n              }\n              let targetProtocol = parsedUrl.protocol.replace(\":\", \"\");\n              let targetHost = parsedUrl.hostname;\n              const defaultPort = targetProtocol === \"http\" ? \"80\" : \"443\";\n              if (port) {\n                targetHost += \":\" + port;\n              } else if (parsedUrl.port && parsedUrl.port !== defaultPort) {\n                targetHost += \":\" + parsedUrl.port;\n              }\n              let path2 = parsedUrl.pathname + parsedUrl.search + parsedUrl.hash;\n              let hostPath2 = targetHost + path2;\n              const rewritten2 = proxy_url_prefix + targetProtocol + \"/\" + hostPath2;\n              if (window.siteproxyLog) {\n                window.siteproxyLog(\"[URLMeta.rewrite] output:\", rewritten2);\n              }\n              return rewritten2;\n            } catch (error) {\n              console.error(\"URL rewrite error:\", error);\n              return rewriteUrlFallback(value);\n            }\n          }\n          isSpecialScheme(argA) {\n            return [\"blob:\", \"javascript:\", \"mailto:\", \"#\", \"about:\", \"chrome:\", \"data:\", \"ftp:\", \"file:\", \"tel:\", \"sms:\", \"view-source:\", \"webcal:\", \"content:\", \"ssh:\", \"vbscript:\"].some(prefix => argA.startsWith(prefix));\n          }\n          unrewrite(argA) {\n            try {\n              const originalValue = argA;\n              if (argA && typeof argA === \"object\" && argA.href && typeof argA.href === \"string\") {\n                argA = argA.href;\n              } else if (argA instanceof URL) {\n                argA = argA.href;\n              }\n              if (typeof argA !== \"string\") {\n                return originalValue;\n              }\n              if (window.siteproxyLog) {\n                window.siteproxyLog(\"[URLMeta.unrewrite] input:\", argA);\n              }\n              if (!argA.startsWith(proxy_url_prefix)) {\n                try {\n                  const parsedUrl = new URL(argA);\n                  if (parsedUrl.origin === window.location.origin) {\n                    const path = parsedUrl.pathname + parsedUrl.search + parsedUrl.hash;\n                    const absoluteUrl = proxy_real_protocol + \"://\" + proxy_real_host + path;\n                    if (window.siteproxyLog) {\n                      window.siteproxyLog(\"[URLMeta.unrewrite] output (base path):\", absoluteUrl);\n                    }\n                    return absoluteUrl;\n                  }\n                } catch (error) {\n                  console.error(\"URL origin check error:\", error);\n                }\n                return argA;\n              }\n              let url = argA.replace(proxy_url_prefix, \"\");\n              let tokenPrefix = config_token_prefix ? config_token_prefix.substring(1) : \"\";\n              if (window.siteproxyLog) {\n                window.siteproxyLog(\"[URLMeta.unrewrite] proxy_url_prefix:\", proxy_url_prefix, \"tokenShort:\", tokenPrefix);\n              }\n              while (true) {\n                if (url.startsWith(tokenPrefix)) {\n                  url = url.substring(tokenPrefix.length);\n                } else if (url.startsWith(\"/\" + tokenPrefix)) {\n                  url = url.substring(1 + tokenPrefix.length);\n                } else {\n                  break;\n                }\n              }\n              url = url.replace(new RegExp(\"^/+\", \"\"), \"\");\n              if (window.siteproxyLog) {\n                window.siteproxyLog(\"[URLMeta.unrewrite] clean after stripping:\", url);\n              }\n              if (!url) {\n                return proxy_real_protocol + \"://\" + proxy_real_host + \"/\";\n              }\n              const protocolMatch = url.match(new RegExp(\"^(http|https|ftp|file|data|javascript|mailto|tel|sms|ssh|vbscript|about|chrome|view-source|webcal|content)/\", \"i\"));\n              if (protocolMatch) {\n                const scheme = protocolMatch[1].toLowerCase();\n                const rest = url.substring(protocolMatch[0].length);\n                const absoluteUrl = scheme + \"://\" + rest;\n                try {\n                  const parsedUrl = new URL(absoluteUrl);\n                  if (parsedUrl.hostname === \"localhost\") {\n                    return argA;\n                  }\n                  const href = parsedUrl.href;\n                  if (window.siteproxyLog) {\n                    window.siteproxyLog(\"[URLMeta.unrewrite] output:\", href);\n                  }\n                  return href;\n                } catch (error) {\n                  console.error(\"URL unrewrite inner error:\", error);\n                  const pathStart = rest.indexOf(\"/\") !== -1 ? rest.indexOf(\"/\") : rest.length;\n                  const host = rest.substring(0, pathStart);\n                  const path = pathStart < rest.length ? \"/\" + rest.substring(pathStart).replace(new RegExp(\"^/+\", \"\"), \"\") : \"\";\n                  const url = scheme + \"://\" + host + path;\n                  if (window.siteproxyLog) {\n                    window.siteproxyLog(\"[URLMeta.unrewrite] output fallback:\", url);\n                  }\n                  return url;\n                }\n              } else {\n                const rootPath = \"/\" + url.replace(new RegExp(\"^/+\", \"\"), \"\");\n                const defaultUrl = proxy_real_protocol + \"://\" + proxy_real_host + rootPath;\n                if (window.siteproxyLog) {\n                  window.siteproxyLog(\"[URLMeta.unrewrite] output default:\", defaultUrl);\n                }\n                return defaultUrl;\n              }\n            } catch (error) {\n              console.error(\"URL unrewrite error:\", error);\n              return removeProxyPrefixFallback(argA);\n            }\n          }\n        }\n        window.urlMeta = new URLMeta();\n        function getHostFromProxyPrefixedURL(argA) {\n          return new URLMeta().unrewrite(argA).split(\"/\")[2] || proxy_real_host;\n        }\n        window.getHostFromProxyPrefixedURL = getHostFromProxyPrefixedURL;\n        function getPathnameFromProxyPrefixedURL(argA) {\n          if (!argA || typeof argA !== \"string\") {\n            return \"/\";\n          }\n          if (!argA.startsWith(proxy_url_prefix)) {\n            return \"/\";\n          }\n          try {\n            const unrewritten = window.urlMeta.unrewrite(argA);\n            if (unrewritten.startsWith(proxy_url_prefix)) {\n              return \"/\";\n            }\n            const parsedUrl = new URL(unrewritten);\n            return parsedUrl.pathname || \"/\";\n          } catch (error) {\n            console.error(\"getPathnameFromProxyPrefixedURL error:\", error);\n            const rest = argA.substring(proxy_url_prefix.length);\n            const parts = rest.split(\"/\");\n            if (parts.length > 2) {\n              const path = parts.slice(2).join(\"/\").replace(new RegExp(\"^/+\", \"\"), \"\");\n              return \"/\" + path;\n            }\n            return \"/\";\n          }\n        }\n        window.getPathnameFromProxyPrefixedURL = getPathnameFromProxyPrefixedURL;\n        function getProtocolFromProxyPrefixedURL(url) {\n          if (!url || typeof url !== \"string\") {\n            return proxy_real_protocol;\n          }\n          const unrewritten = new URLMeta().unrewrite(url);\n          if (unrewritten.startsWith(proxy_url_prefix)) {\n            return proxy_real_protocol;\n          }\n          try {\n            return new URL(unrewritten).protocol.replace(\":\", \"\");\n          } catch (error) {\n            console.error(\"getProtocolFromProxyPrefixedURL error:\", error);\n            return proxy_real_protocol;\n          }\n        }\n        window.getProtocolFromProxyPrefixedURL = getProtocolFromProxyPrefixedURL;\n        function setProtocolFromProxyPrefixedURL(argA, argB) {\n          if (!argA || typeof argA !== \"string\") {\n            return argA;\n          }\n          if (!argA.startsWith(proxy_url_prefix)) {\n            return argA;\n          }\n          try {\n            const unrewritten = window.urlMeta.unrewrite(argA);\n            const parsedUrl = new URL(unrewritten);\n            if (argB) {\n              if (argB !== \"http\" && argB !== \"https\") {\n                throw new Error(\"Invalid protocol: \" + argB);\n              }\n              parsedUrl.protocol = argB + \":\";\n            }\n            const host = parsedUrl.hostname + (parsedUrl.port ? \":\" + parsedUrl.port : \"\");\n            const path = parsedUrl.pathname + parsedUrl.search + parsedUrl.hash;\n            return proxy_url_prefix + parsedUrl.protocol.replace(\":\", \"\") + \"/\" + host + path;\n          } catch (error) {\n            console.error(\"setProtocol error:\", error);\n            const rest = argA.substring(proxy_url_prefix.length);\n            const parts = rest.split(\"/\");\n            if (parts.length >= 1) {\n              parts[0] = argB || parts[0];\n              return proxy_url_prefix + parts.join(\"/\");\n            }\n            return argA;\n          }\n        }\n        window.setProtocolFromProxyPrefixedURL = setProtocolFromProxyPrefixedURL;\n      })();\n      (function () {\n        var originalWindowOpen = window.open;\n        window.open = new Proxy(originalWindowOpen, {\n          apply(argA, argB, argC) {\n            try {\n              let [url, target, features] = argC;\n              argC[0] = window.urlMeta.rewrite(url);\n              return Reflect.apply(argA, argB, argC);\n            } catch (error) {\n              console.error(\"window.open trap error:\", error);\n              return originalWindowOpen.apply(argB, argC);\n            }\n          }\n        });\n        var originalPushState = History.prototype.pushState;\n        var originalReplaceState = History.prototype.replaceState;\n        if (window.siteproxyLog) {\n          window.siteproxyLog(\"[siteproxy] Overriding History.pushState/replaceState\");\n        }\n        console.log(\"[siteproxy] Overriding History.pushState/replaceState\");\n        if (window.self === window.top) {\n          History.prototype.pushState = function (argA, argB, argC) {\n            try {\n              console.log(\"[siteproxy] pushState called\", argC);\n              if (window.siteproxyLog) {\n                window.siteproxyLog(\"[pushState] original url:\", argC);\n              }\n              argC = window.urlMeta.rewrite(argC);\n              if (window.siteproxyLog) {\n                window.siteproxyLog(\"[pushState] rewritten url:\", argC);\n              }\n              return originalPushState.call(this, argA, argB, argC);\n            } catch (error) {\n              console.error(\"pushState trap error:\", error);\n              return originalPushState.call(this, argA, argB, argC);\n            }\n          };\n          History.prototype.replaceState = function (argA, argB, argC) {\n            try {\n              console.log(\"[siteproxy] replaceState called\", argC);\n              if (window.siteproxyLog) {\n                window.siteproxyLog(\"[replaceState] original url:\", argC);\n              }\n              argC = window.urlMeta.rewrite(argC);\n              if (window.siteproxyLog) {\n                window.siteproxyLog(\"[replaceState] rewritten url:\", argC);\n              }\n              return originalReplaceState.call(this, argA, argB, argC);\n            } catch (error) {\n              console.error(\"replaceState trap error:\", error);\n              return originalReplaceState.call(this, argA, argB, argC);\n            }\n          };\n        }\n        History.prototype.___pushState = originalPushState;\n        History.prototype.___replaceState = originalReplaceState;\n        const originalLocation = window.location;\n        function isInvalidLocationValue(argA) {\n          if (argA == null) {\n            return true;\n          }\n          if (typeof argA === \"object\" && !(argA instanceof URL)) {\n            try {\n              return String(argA) === \"[object Object]\";\n            } catch (error) {\n              return true;\n            }\n          }\n          if (typeof argA === \"string\" && (argA === \"[object Object]\" || argA === \"undefined\" || argA === \"null\")) {\n            return true;\n          }\n          return false;\n        }\n        class LocationWrapper {\n          constructor(argA) {\n            this.originalLocation = argA;\n          }\n          toString() {\n            return window.urlMeta.unrewrite(this.originalLocation.href);\n          }\n          assign(value) {\n            if (isInvalidLocationValue(value)) {\n              console.warn(\"[LocationWrapper.assign] rejecting non-URL value:\", value);\n              return;\n            }\n            if (window.siteproxyLog) {\n              window.siteproxyLog(\"[LocationWrapper.assign] original url:\", value);\n            }\n            const rewritten = window.urlMeta.rewrite(value);\n            if (window.siteproxyLog) {\n              window.siteproxyLog(\"[LocationWrapper.assign] rewritten url:\", rewritten);\n            }\n            if (rewritten === this.originalLocation.href) {\n              return;\n            }\n            this.originalLocation.assign(rewritten);\n          }\n          reload(argA = false) {\n            this.originalLocation.reload(argA);\n          }\n          replace(value) {\n            if (isInvalidLocationValue(value)) {\n              console.warn(\"[LocationWrapper.replace] rejecting non-URL value:\", value);\n              return;\n            }\n            if (window.siteproxyLog) {\n              window.siteproxyLog(\"[LocationWrapper.replace] original url:\", value);\n            }\n            const rewritten = window.urlMeta.rewrite(value);\n            if (window.siteproxyLog) {\n              window.siteproxyLog(\"[LocationWrapper.replace] rewritten url:\", rewritten);\n            }\n            if (rewritten === this.originalLocation.href) {\n              return;\n            }\n            this.originalLocation.replace(rewritten);\n          }\n          get href() {\n            const href = window.urlMeta.unrewrite(this.originalLocation.href);\n            return href;\n          }\n          set href(value) {\n            if (isInvalidLocationValue(value)) {\n              console.warn(\"[LocationWrapper.set href] rejecting non-URL value:\", value);\n              return;\n            }\n            if (window.siteproxyLog) {\n              window.siteproxyLog(\"[LocationWrapper.set href] original value:\", value);\n            }\n            const rewritten = window.urlMeta.rewrite(value);\n            if (window.siteproxyLog) {\n              window.siteproxyLog(\"[LocationWrapper.set href] rewritten:\", rewritten);\n            }\n            if (rewritten === this.originalLocation.href) {\n              return;\n            }\n            this.originalLocation.href = rewritten;\n          }\n          get origin() {\n            return proxy_real_protocol + \"://\" + proxy_real_host;\n          }\n          get protocol() {\n            return getProtocolFromProxyPrefixedURL(this.originalLocation.href) + \":\";\n          }\n          set protocol(value) {\n            const protocol = value.replace(\":\", \"\");\n            const newHref = setProtocolFromProxyPrefixedURL(this.originalLocation.href, protocol);\n            if (newHref === this.originalLocation.href) {\n              return;\n            }\n            this.originalLocation.href = newHref;\n          }\n          get pathname() {\n            return getPathnameFromProxyPrefixedURL(this.originalLocation.href);\n          }\n          set pathname(argA) {}\n          get host() {\n            return getHostFromProxyPrefixedURL(this.originalLocation.href);\n          }\n          set host(argA) {}\n          get search() {\n            return this.originalLocation.search;\n          }\n          set search(argA) {}\n          get hash() {\n            return this.originalLocation.hash;\n          }\n          set hash(argA) {\n            this.originalLocation.hash = argA;\n          }\n          get hostname() {\n            let host = getHostFromProxyPrefixedURL(this.originalLocation.href);\n            const colonIndex = host.indexOf(\":\");\n            if (colonIndex !== -1) {\n              host = host.substring(0, colonIndex);\n            }\n            return host;\n          }\n          set hostname(argA) {}\n          get port() {\n            const host = getHostFromProxyPrefixedURL(this.originalLocation.href);\n            const colonIndex = host.indexOf(\":\");\n            let port = \"\";\n            if (colonIndex !== -1) {\n              port = host.substring(colonIndex + 1);\n            }\n            return port;\n          }\n          set port(argA) {}\n        }\n        let locationWrapper = new LocationWrapper(originalLocation);\n        if (window.siteproxyLog) {\n          window.siteproxyLog(\"[siteproxy] Creating LocationWrapper and assigning to window.___location\");\n        }\n        console.log(\"[siteproxy] Creating LocationWrapper and assigning to window.___location\");\n        window.___location = locationWrapper;\n        document.___location = window.___location;\n        Object.defineProperty(window, \"___location\", {\n          set: function (value) {\n            if (isInvalidLocationValue(value)) {\n              console.warn(\"[window.___location setter] rejecting non-URL value:\", value);\n              return;\n            }\n            const stringValue = String(value);\n            if (window.siteproxyLog) {\n              window.siteproxyLog(\"[window.___location setter] original:\", stringValue);\n            }\n            const rewritten = window.urlMeta.rewrite(stringValue);\n            if (window.siteproxyLog) {\n              window.siteproxyLog(\"[window.___location setter] rewritten:\", rewritten);\n            }\n            if (rewritten === locationWrapper.originalLocation.href) {\n              return;\n            }\n            locationWrapper.originalLocation.href = rewritten;\n          },\n          get: function () {\n            return locationWrapper;\n          },\n          configurable: true\n        });\n        Object.defineProperty(document, \"___location\", {\n          set: function (value) {\n            if (isInvalidLocationValue(value)) {\n              console.warn(\"[document.___location setter] rejecting non-URL value:\", value);\n              return;\n            }\n            const stringValue = String(value);\n            if (window.siteproxyLog) {\n              window.siteproxyLog(\"[document.___location setter] original:\", stringValue);\n            }\n            const rewritten = window.urlMeta.rewrite(stringValue);\n            if (window.siteproxyLog) {\n              window.siteproxyLog(\"[document.___location setter] rewritten:\", rewritten);\n            }\n            if (rewritten === locationWrapper.originalLocation.href) {\n              return;\n            }\n            locationWrapper.originalLocation.href = rewritten;\n          },\n          get: function () {\n            return locationWrapper;\n          },\n          configurable: true\n        });\n        window.___location = new Proxy(window.___location, {\n          get(argA, argB) {\n            if (argB in argA) {\n              const property = argA[argB];\n              if (typeof property === \"function\") {\n                return property.bind(argA);\n              } else {\n                return property;\n              }\n            }\n            return originalLocation[argB];\n          },\n          set(argA, argB, argC) {\n            if (argB in argA) {\n              argA[argB] = argC;\n              return true;\n            }\n            originalLocation[argB] = argC;\n            return true;\n          }\n        });\n        Object.defineProperty(document, \"URL\", {\n          get() {\n            return window.___location.href;\n          },\n          set(argA) {\n            window.___location.href = window.urlMeta.rewrite(argA);\n          },\n          configurable: true\n        });\n        try {\n          delete document.___domain;\n          Object.defineProperty(document, \"___domain\", {\n            get: function () {\n              return getHostFromProxyPrefixedURL(document.URL);\n            },\n            set: function (argA) {},\n            configurable: true\n          });\n        } catch (domainError) {\n          console.warn(\"Failed to define document.___domain:\", domainError);\n        }\n        try {\n          Object.defineProperty(document, \"domain\", {\n            get: function () {\n              return getHostFromProxyPrefixedURL(document.URL);\n            },\n            set: function (argA) {},\n            configurable: true\n          });\n        } catch (domainError2) {\n          console.warn(\"Failed to define document.domain:\", domainError2);\n        }\n        try {\n          delete navigator.___serviceWorker;\n          Object.defineProperty(navigator, \"___serviceWorker\", {\n            value: (() => {\n              const blockedError = new DOMException(\"Service worker registration blocked by proxy\", \"NotAllowedError\");\n              const neverPromise = new Promise((argA, argB) => {});\n              neverPromise.catch(() => {});\n              const serviceWorkerStub = {\n                controller: null,\n                ready: neverPromise,\n                onmessage: null,\n                oncontrollerchange: null,\n                register: function (argA, argB) {\n                  return Promise.reject(blockedError);\n                },\n                getRegistrations: function () {\n                  return Promise.resolve([]);\n                },\n                addEventListener: function (argA, argB, argC) {},\n                removeEventListener: function (argA, argB, argC) {},\n                dispatchEvent: function (argA) {\n                  return true;\n                }\n              };\n              Object.defineProperty(serviceWorkerStub, \"controller\", {\n                value: null,\n                writable: false,\n                configurable: false\n              });\n              return serviceWorkerStub;\n            })(),\n            writable: false,\n            configurable: true\n          });\n        } catch (serviceWorkerError) {\n          console.warn(\"Failed to define navigator.___serviceWorker:\", serviceWorkerError);\n        }\n        try {\n          delete document.___requestStorageAccessFor;\n          Object.defineProperty(document, \"___requestStorageAccessFor\", {\n            value: function () {\n              return Promise.reject(new DOMException(\"requestStorageAccessFor blocked by proxy\", \"NotAllowedError\"));\n            },\n            writable: false,\n            configurable: true\n          });\n        } catch (storageAccessError) {\n          console.warn(\"Failed to define document.___requestStorageAccessFor:\", storageAccessError);\n        }\n        [\"HTMLScriptElement\", \"HTMLImageElement\", \"HTMLIFrameElement\"].forEach(elementName => {\n          const prototype = window[elementName]?.prototype;\n          if (prototype) {\n            const descriptor = Object.getOwnPropertyDescriptor(prototype, \"src\");\n            if (descriptor && descriptor.set) {\n              Object.defineProperty(prototype, \"src\", {\n                get: descriptor.get,\n                set: function (value) {\n                  const rewritten = window.urlMeta.rewrite(value);\n                  descriptor.set.call(this, rewritten);\n                },\n                configurable: true,\n                enumerable: descriptor.enumerable\n              });\n            }\n          }\n        });\n        if (typeof window.fetch === \"function\") {\n          var originalFetch = window.fetch;\n          window.fetch = new Proxy(originalFetch, {\n            apply(argA, argB, argC) {\n              try {\n                let [input, init] = argC;\n                const referer = getRefererFromLocation(window.location.href, proxy_real_protocol, proxy_real_host);\n                const headers = init ? init.headers ? new Headers(init.headers) : new Headers() : new Headers();\n                headers.set(\"siteproxy-target-protocol\", proxy_real_protocol);\n                headers.set(\"siteproxy-target-host\", proxy_real_host);\n                headers.set(\"siteproxy-real-referer\", referer);\n                headers.set(\"siteproxy-window-location-pathname\", window.___location.pathname);\n                let requestInput = input;\n                try {\n                  if (typeof input === \"string\") {\n                    requestInput = window.urlMeta.rewrite(input);\n                  } else if (input instanceof Request) {\n                    requestInput = new Request(window.urlMeta.rewrite(input.url), init || input);\n                  } else if (input instanceof URL) {\n                    requestInput = window.urlMeta.rewrite(input.href);\n                  }\n                } catch (error) {\n                  requestInput = input;\n                }\n                argC[0] = requestInput;\n                if (init) {\n                  init.headers = headers;\n                } else {\n                  argC[1] = {\n                    headers: headers\n                  };\n                }\n                return Reflect.apply(argA, argB, argC);\n              } catch (error) {\n                console.error(\"fetch trap error:\", error);\n                if (argC[1]) {\n                  const headers = argC[1].headers ? new Headers(argC[1].headers) : new Headers();\n                  headers.set(\"siteproxy-target-protocol\", proxy_real_protocol);\n                  headers.set(\"siteproxy-target-host\", proxy_real_host);\n                  argC[1].headers = headers;\n                } else {\n                  argC[1] = {\n                    headers: new Headers()\n                  };\n                  argC[1].headers.set(\"siteproxy-target-protocol\", proxy_real_protocol);\n                  argC[1].headers.set(\"siteproxy-target-host\", proxy_real_host);\n                }\n                return Reflect.apply(argA, argB, argC);\n              }\n            }\n          });\n        }\n        var originalXhrOpen = XMLHttpRequest.prototype.open;\n        XMLHttpRequest.prototype.open = function (argA, argB, ...argC) {\n          try {\n            argB = window.urlMeta.rewrite(argB);\n            originalXhrOpen.call(this, argA, argB, ...argC);\n            this.setRequestHeader(\"siteproxy-target-protocol\", proxy_real_protocol);\n            this.setRequestHeader(\"siteproxy-target-host\", proxy_real_host);\n            const referer = getRefererFromLocation(window.location.href, proxy_real_protocol, proxy_real_host);\n            this.setRequestHeader(\"siteproxy-real-referer\", referer);\n            this.setRequestHeader(\"siteproxy-window-location-pathname\", window.___location.pathname);\n          } catch (error) {\n            console.error(\"XHR open trap error:\", error);\n            originalXhrOpen.call(this, argA, argB, ...argC);\n          }\n        };\n        if (typeof navigator.sendBeacon === \"function\") {\n          var originalSendBeacon = navigator.sendBeacon;\n          navigator.sendBeacon = function (argA, ...argB) {\n            try {\n              return originalSendBeacon.call(navigator, window.urlMeta.rewrite(String(argA)), ...argB);\n            } catch (error) {\n              console.error(\"sendBeacon trap error:\", error);\n              return originalSendBeacon.call(navigator, argA, ...argB);\n            }\n          };\n        }\n      })();\n      (function () {\n        const isCloudflareBeacon = argA => argA && argA.nodeType === 1 && argA.tagName === \"SCRIPT\" && (argA.hasAttribute(\"data-cf-beacon\") || (argA.getAttribute(\"src\") || \"\").indexOf(\"static.cloudflareinsights.com\") !== -1);\n        const removeNode = argA => {\n          try {\n            argA.remove();\n          } catch (error) {}\n        };\n        document.querySelectorAll(\"script[data-cf-beacon], script[src*=\\\"cloudflareinsights\\\"]\").forEach(removeNode);\n        new MutationObserver(argA => {\n          for (const mutation of argA) {\n            for (const node of mutation.addedNodes) {\n              if (isCloudflareBeacon(node)) {\n                removeNode(node);\n              }\n            }\n          }\n        }).observe(document.documentElement, {\n          childList: true,\n          subtree: true\n        });\n      })();\n      (function () {\n        const observedAttributes = [\"src\", \"href\", \"action\", \"data-url\", \"srcset\", \"imagesrcset\", \"data-src\", \"poster\", \"cite\", \"manifest\", \"style\"];\n        const observerOptions = {\n          attributes: true,\n          childList: true,\n          subtree: true,\n          attributeOldValue: true,\n          characterDataOldValue: true,\n          attributeFilter: observedAttributes\n        };\n        const rewriteStyleUrl = argA => String(argA).replace(/url\\(\\s*(['\"]?)([^)'\"]+)\\1\\s*\\)/gi, (fullMatch, argB, argC) => \"url(\" + argB + window.urlMeta.rewrite(argC.trim()) + argB + \")\");\n        const srcsetAttributes = [\"srcset\", \"imagesrcset\"];\n        const rewriteAttributeValue = (name, value) => {\n          const lowerName = String(name).toLowerCase();\n          if (lowerName === \"style\") {\n            if (typeof value === \"string\") {\n              return rewriteStyleUrl(value);\n            } else {\n              return value;\n            }\n          }\n          if (srcsetAttributes.indexOf(lowerName) === -1) {\n            return window.urlMeta.rewrite(value);\n          }\n          const srcset = String(value);\n          const isBlank = argA => argA.trim() === \"\";\n          let result = \"\";\n          let index = 0;\n          while (index < srcset.length) {\n            const start = index;\n            while (index < srcset.length && (isBlank(srcset[index]) || srcset[index] === \",\")) {\n              index++;\n            }\n            result += srcset.slice(start, index);\n            if (index >= srcset.length) {\n              break;\n            }\n            const tokenStart = index;\n            while (index < srcset.length && !isBlank(srcset[index])) {\n              index++;\n            }\n            let candidate = srcset.slice(tokenStart, index);\n            let trailingCommas = \"\";\n            while (candidate.endsWith(\",\")) {\n              candidate = candidate.slice(0, -1);\n              trailingCommas += \",\";\n            }\n            result += window.urlMeta.rewrite(candidate) + trailingCommas;\n            if (trailingCommas) {\n              continue;\n            }\n            const commaStart = index;\n            while (index < srcset.length && srcset[index] !== \",\") {\n              index++;\n            }\n            result += srcset.slice(commaStart, index);\n          }\n          return result;\n        };\n        (function () {\n          const urlAttributes = [\"src\", \"href\", \"action\", \"poster\", \"data\", \"cite\", \"srcset\", \"data-src\", \"manifest\", \"style\"];\n          const elementClasses = [\"HTMLElement\", \"HTMLImageElement\", \"HTMLAnchorElement\", \"HTMLScriptElement\", \"HTMLLinkElement\", \"HTMLFormElement\", \"HTMLSourceElement\", \"HTMLVideoElement\", \"HTMLObjectElement\", \"HTMLQuoteElement\", \"HTMLModElement\"];\n          elementClasses.forEach(className => {\n            const prototype = window[className] ? window[className].prototype : null;\n            if (!prototype) {\n              return;\n            }\n            urlAttributes.forEach(attribute => {\n              const descriptor = Object.getOwnPropertyDescriptor(prototype, attribute);\n              if (descriptor && descriptor.set) {\n                Object.defineProperty(prototype, attribute, {\n                  set(value) {\n                    const rewritten = rewriteAttributeValue(attribute, value);\n                    return descriptor.set.call(this, rewritten);\n                  },\n                  get: descriptor.get,\n                  configurable: true,\n                  enumerable: descriptor.enumerable\n                });\n              }\n            });\n          });\n        })();\n        const OriginalImage = window.Image;\n        window.Image = function (...args) {\n          const image = new OriginalImage(...args);\n          return image;\n        };\n        const originalCreateElement = Document.prototype.createElement;\n        Document.prototype.createElement = function (tagName, options) {\n          const element = originalCreateElement.call(this, tagName, options);\n          return element;\n        };\n        function debounce(fn, delay) {\n          const unusedHelpers = {\n            ycvnY: function (argA, argB, argC) {\n              return argA(argB, argC);\n            }\n          };\n          let timer;\n          return (...argA) => {\n            clearTimeout(timer);\n            timer = unusedHelpers.ycvnY(setTimeout, () => fn(...argA), delay);\n          };\n        }\n        var originalSetAttribute = Element.prototype.setAttribute;\n        Element.prototype.setAttribute = new Proxy(originalSetAttribute, {\n          apply(argA, argB, argC) {\n            try {\n              let [attribute, value] = argC;\n              if (observedAttributes.includes(attribute) && value) {\n                value = rewriteAttributeValue(attribute, value);\n                if (argB.tagName.toLowerCase() === \"script\" && argB.hasAttribute(\"integrity\")) {\n                  argB.removeAttribute(\"integrity\");\n                }\n              }\n              argC[1] = value;\n              return Reflect.apply(argA, argB, argC);\n            } catch (error) {\n              console.error(\"setAttribute trap error:\", error);\n              return originalSetAttribute.call(argB, attr, value);\n            }\n          }\n        });\n        var innerHtmlDescriptor = Object.getOwnPropertyDescriptor(Element.prototype, \"innerHTML\");\n        if (innerHtmlDescriptor && innerHtmlDescriptor.set) {\n          Object.defineProperty(Element.prototype, \"innerHTML\", {\n            set: function (argA) {\n              innerHtmlDescriptor.set.call(this, argA);\n              for (let child of this.children) {\n                traverseAndModifyNode(child);\n              }\n            },\n            get: innerHtmlDescriptor.get,\n            configurable: true,\n            enumerable: innerHtmlDescriptor.enumerable\n          });\n        }\n        var outerHtmlDescriptor = Object.getOwnPropertyDescriptor(Element.prototype, \"outerHTML\");\n        if (outerHtmlDescriptor && outerHtmlDescriptor.set) {\n          Object.defineProperty(Element.prototype, \"outerHTML\", {\n            set: function (argA) {\n              outerHtmlDescriptor.set.call(this, argA);\n            },\n            get: outerHtmlDescriptor.get,\n            configurable: true,\n            enumerable: outerHtmlDescriptor.enumerable\n          });\n        }\n        var originalCloneNode = Node.prototype.cloneNode;\n        Node.prototype.cloneNode = function (deep) {\n          var clone = originalCloneNode.call(this, deep);\n          traverseAndModifyNode(clone);\n          return clone;\n        };\n        var originalInsertAdjacentHTML = Element.prototype.insertAdjacentHTML;\n        Element.prototype.insertAdjacentHTML = function (position, html) {\n          var container = document.createElement(\"div\");\n          container.innerHTML = html;\n          traverseAndModifyNode(container);\n          var rewrittenHtml = container.innerHTML;\n          return originalInsertAdjacentHTML.call(this, position, rewrittenHtml);\n        };\n        function createObserver(callback) {\n          const helpers = {\n            equals: function (argA, argB) {\n              return argA === argB;\n            },\n            callArgA: function (argA, argB, argC) {\n              return argA(argB, argC);\n            },\n            stringConstant: \"src\",\n            stringConstant2: \"integrity\",\n            stringConstant3: \"childList\"\n          };\n          return debounce((argA, argB) => {\n            argB.disconnect();\n            argA.forEach(mutation => {\n              if (helpers.equals(mutation.type, \"attributes\") && observedAttributes.includes(mutation.attributeName)) {\n                let attributeValue = mutation.target.getAttribute(mutation.attributeName);\n                let rewrittenValue = helpers.callArgA(rewriteAttributeValue, mutation.attributeName, attributeValue);\n                if (rewrittenValue !== attributeValue) {\n                  mutation.target.setAttribute(mutation.attributeName, rewrittenValue);\n                }\n                if (mutation.attributeName === helpers.stringConstant && mutation.target.tagName.toLowerCase() === \"script\") {\n                  mutation.target.removeAttribute(helpers.stringConstant2);\n                }\n              } else if (helpers.equals(mutation.type, helpers.stringConstant3)) {\n                mutation.addedNodes.forEach(node => traverseAndModifyNode(node));\n              }\n            });\n            argB.observe(callback, observerOptions);\n          }, 10);\n        }\n        window.debouncedAttributeChanged = createObserver(document.documentElement);\n        function traverseAndModifyNode(argA) {\n          if (argA._traversed) {\n            return;\n          }\n          argA._traversed = true;\n          argA.childNodes.forEach(traverseAndModifyNode);\n          if (argA.nodeType === Node.ELEMENT_NODE) {\n            observedAttributes.forEach(attribute => {\n              if (argA.hasAttribute(attribute)) {\n                let value = argA.getAttribute(attribute);\n                let rewritten = rewriteAttributeValue(attribute, value);\n                if (rewritten !== value) {\n                  argA.setAttribute(attribute, rewritten);\n                }\n                if (attribute === \"src\" && argA.tagName.toLowerCase() === \"script\") {\n                  argA.removeAttribute(\"integrity\");\n                }\n              }\n            });\n          }\n          if (argA.tagName && argA.tagName.toLowerCase() === \"iframe\" && !argA._loadListenerAdded) {\n            argA._loadListenerAdded = true;\n            argA.addEventListener(\"load\", () => {\n              if (argA.contentDocument && !argA.contentDocument._observerSet) {\n                argA.contentDocument._observerSet = true;\n                traverseAndModifyNode(argA.contentDocument);\n                if (argA.contentDocument.documentElement) {\n                  let observer = new MutationObserver(createObserver(argA.contentDocument.documentElement));\n                  observer.observe(argA.contentDocument.documentElement, observerOptions);\n                }\n              }\n            });\n          }\n          if (argA.tagName && argA.tagName.toLowerCase() === \"iframe\") {\n            const contentDocument = argA.contentDocument;\n            if (contentDocument && !contentDocument._observerSet) {\n              contentDocument._observerSet = true;\n              traverseAndModifyNode(contentDocument);\n              if (contentDocument.documentElement) {\n                let observer = new MutationObserver(createObserver(contentDocument.documentElement));\n                observer.observe(contentDocument.documentElement, observerOptions);\n              }\n            }\n          }\n        }\n        window.traverseAndModifyNode = traverseAndModifyNode;\n      })();\n      (function () {\n        console.log(\"[siteproxy] Service Worker section starting\");\n        function postCurrentLocation() {\n          if (!proxy_real_protocol || window.self !== window.top) {\n            return;\n          }\n          if (window.proxy_worker_registration && window.proxy_worker_registration.active) {\n            window.proxy_worker_registration.active.postMessage({\n              type: \"PROXY_CUR_LOCATION\",\n              data: {\n                protocol: proxy_real_protocol,\n                host: proxy_real_host\n              }\n            });\n          }\n        }\n        if (\"serviceWorker\" in navigator) {\n          console.log(\"[siteproxy] Service worker supported, checking registrations\");\n          var serviceWorkerRegistrations;\n          navigator.serviceWorker.getRegistrations().then(function (registrations) {\n            const helpers = {\n              icdtn: \"siteproxy_service_worker.js\",\n              stringConstant: \"!!! proxy service worker already registered.\",\n              callArgA: function (argA) {\n                return argA();\n              },\n              stringConstant2: \"siteproxy_service_worker registration successful with scope: \",\n              stringConstant3: \"protocol:\",\n              stringConstant4: \"host:\"\n            };\n            serviceWorkerRegistrations = registrations;\n            console.log(\"[siteproxy] Number of registrations:\", serviceWorkerRegistrations.length);\n            var hasRegistration = serviceWorkerRegistrations.some(function (argA) {\n              if (argA.active && argA.active.scriptURL.includes(helpers.icdtn)) {\n                console.log(helpers.stringConstant);\n                window.proxy_worker_registration = argA;\n                helpers.callArgA(postCurrentLocation);\n                try {\n                  argA.update();\n                } catch (error) {}\n                return true;\n              }\n              return false;\n            });\n            if (!hasRegistration) {\n              if (window.proxy_worker_registration && window.proxy_worker_registration.active) {\n                return;\n              }\n              navigator.serviceWorker.getRegistrations().then(function (registrations) {\n                registrations.forEach(function (registration) {\n                  try {\n                    if (new URL(registration.scope).pathname === \"/\" && registration.active && registration.active.scriptURL.indexOf(\"siteproxy_service_worker.js\") !== -1) {\n                      registration.unregister();\n                    }\n                  } catch (error) {}\n                });\n              });\n              const serviceWorkerPrefix = config_token_prefix.endsWith(\"/\") ? config_token_prefix : config_token_prefix + \"/\";\n              const serviceWorkerPath = serviceWorkerPrefix + \"siteproxy_service_worker.js\";\n              navigator.serviceWorker.register(serviceWorkerPath + \"?proxy_real_protocol=\" + encodeURIComponent(proxy_real_protocol) + \"&proxy_real_host=\" + encodeURIComponent(proxy_real_host) + \"&v=4\").then(function (argA) {\n                console.log(helpers.stringConstant2, argA.scope, helpers.stringConstant3, proxy_real_protocol, helpers.stringConstant4, proxy_real_host);\n                window.proxy_worker_registration = argA;\n                postCurrentLocation();\n              }, function (argA) {\n                console.error(\"siteproxy_service_worker registration failed: \", argA);\n              });\n            }\n          }).catch(function (argA) {\n            console.error(\"SW get reg error:\", argA);\n          });\n        }\n      })();\n      (function () {\n        window.cookieInterceptionRan = true;\n        let proxyTokenPrefix = config_token_prefix;\n        if (!proxyTokenPrefix.endsWith(\"/\")) {\n          proxyTokenPrefix += \"/\";\n        }\n        proxyTokenPrefix += proxy_real_protocol + \"/\" + proxy_real_host + \"/\";\n        if (!proxyTokenPrefix.startsWith(\"/\")) {\n          proxyTokenPrefix = \"/\" + proxyTokenPrefix;\n        }\n        let proxyHost = config_proxy_url.substring(config_proxy_url.indexOf(\"//\") + 2);\n        if (proxyHost.indexOf(\":\") !== -1) {\n          proxyHost = proxyHost.substring(0, proxyHost.indexOf(\":\"));\n        }\n        const slashIndex = proxyHost.indexOf(\"/\");\n        if (slashIndex !== -1) {\n          proxyHost = proxyHost.substring(0, slashIndex);\n        }\n        console.log(\"[siteproxy] cookiePath:\", proxyTokenPrefix, \"proxy_host:\", proxyHost);\n        let proxyCookies = new Set();\n        function isExpired(timestamp) {\n          const lastTime = new Date(timestamp);\n          const now = new Date();\n          return lastTime < now;\n        }\n        function rewriteCookie(cookie) {\n          console.log(\"[siteproxy] clientCookieModify called with:\", cookie);\n          const nameMatch = cookie.match(/^([^=]+)=/);\n          const cookieName = nameMatch ? nameMatch[1] : \"\";\n          const isProxyCookie = cookieName === \"proxy_real_host\" || cookieName === \"proxy_real_protocol\";\n          if (!isProxyCookie) {\n            proxyCookies.add(cookieName);\n          }\n          const hasExpires = /Expires\\s*=/i.test(cookie);\n          const hasMaxAge = /Max-Age\\s*=/i.test(cookie);\n          let rewritten = cookie.replace(/Domain\\s*=\\s*[^;]*?(;|$)/ig, \"Domain=\" + proxyHost + \";\");\n          const pathMatch = cookie.match(/Path\\s*=\\s*([^;]*)(;|$)/i);\n          let cookiePath = pathMatch ? pathMatch[1].trim() : \"/\";\n          if (!cookiePath.startsWith(\"/\")) {\n            cookiePath = \"/\" + cookiePath;\n          }\n          let newPath;\n          if (isProxyCookie) {\n            newPath = \"/\";\n          } else if (cookiePath === \"/\") {\n            newPath = proxyTokenPrefix;\n          } else {\n            const tokenPrefixWithoutSlash = proxyTokenPrefix.endsWith(\"/\") ? proxyTokenPrefix.slice(0, -1) : proxyTokenPrefix;\n            if (cookiePath.startsWith(tokenPrefixWithoutSlash) && (cookiePath.length === tokenPrefixWithoutSlash.length || cookiePath[tokenPrefixWithoutSlash.length] === \"/\")) {\n              newPath = cookiePath;\n            } else {\n              newPath = proxyTokenPrefix.slice(0, -1) + cookiePath;\n            }\n          }\n          if (/Path\\s*=/i.test(rewritten)) {\n            rewritten = rewritten.replace(/Path\\s*=\\s*([^;]*)(;|$)/ig, \"Path=\" + newPath + \";\");\n          } else {\n            rewritten += \"; Path=\" + newPath + \";\";\n          }\n          if (!/Domain\\s*=/i.test(rewritten)) {\n            rewritten += \"; Domain=\" + proxyHost + \";\";\n          }\n          if (!isProxyCookie) {\n            rewritten = rewritten.replace(/Max-Age\\s*=\\s*[^;]*?(;|$)/ig, \"\");\n            const expiresMatch = rewritten.match(/Expires\\s*=\\s*([^;]*?)(;|$)/i);\n            if (expiresMatch) {\n              const expiresValue = expiresMatch[1];\n              if (!isExpired(expiresValue)) {\n                rewritten = rewritten.replace(/Expires\\s*=\\s*([^;]*?)(;|$)/ig, \"\");\n                rewritten += \"; Max-Age=1800\";\n              }\n            } else if (!hasExpires && !hasMaxAge) {\n              rewritten += \"; Max-Age=1800\";\n            }\n          }\n          rewritten = rewritten.replace(/; ;|;;/g, \";\");\n          console.log(\"[siteproxy] clientCookieModify returning:\", rewritten);\n          return rewritten;\n        }\n        const cookieDescriptor = Object.getOwnPropertyDescriptor(Document.prototype, \"cookie\");\n        if (cookieDescriptor) {\n          const originalCookieGetter = cookieDescriptor.get;\n          const originalCookieSetter = cookieDescriptor.set;\n          function removeRootPathCookies() {\n            try {\n              const cookieString = originalCookieGetter.call(document);\n              if (!cookieString) {\n                return;\n              }\n              const cookies = cookieString.split(\"; \");\n              for (let cookie of cookies) {\n                const equalsIndex = cookie.indexOf(\"=\");\n                if (equalsIndex === -1) {\n                  continue;\n                }\n                const cookieName = cookie.substring(0, equalsIndex);\n                if (cookieName === \"proxy_real_host\" || cookieName === \"proxy_real_protocol\") {\n                  continue;\n                }\n                if (proxyCookies.has(cookieName)) {\n                  continue;\n                }\n                const expiredCookie = cookieName + \"=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/; domain=\" + proxyHost;\n                originalCookieSetter.call(document, expiredCookie);\n              }\n            } catch (error) {\n              console.error(\"[siteproxy] removeRootPathCookies error:\", error);\n            }\n          }\n          Object.defineProperty(document, \"cookie\", {\n            get: originalCookieGetter,\n            set: function (cookie) {\n              const rewritten = rewriteCookie(cookie);\n              console.log(\"[siteproxy] cookie setter modified:\", rewritten);\n              try {\n                const result = originalCookieSetter.call(this, rewritten);\n                removeRootPathCookies();\n                return result;\n              } catch (error) {\n                console.error(\"[siteproxy] cookie setter error:\", error);\n                throw error;\n              }\n            },\n            configurable: true,\n            enumerable: cookieDescriptor.enumerable\n          });\n        }\n        document.cookie = \"proxy_real_host=\" + proxy_real_host + \"; path=/; max-age=3600\";\n        document.cookie = \"proxy_real_protocol=\" + proxy_real_protocol + \"; path=/; max-age=3600\";\n      })();\n      (function () {\n        function delay(argA) {\n          return new Promise(resolve => setTimeout(resolve, argA));\n        }\n        window.delay = delay;\n        function showTopBar() {\n          var lastShown = localStorage ? localStorage.getItem(\"topBarLastShown\") : null;\n          var now = new Date().getTime();\n          if (lastShown && now - parseInt(lastShown) < 86400000) {\n            return;\n          }\n          var topBar = document.createElement(\"div\");\n          topBar.style.position = \"fixed\";\n          topBar.style.top = \"0\";\n          topBar.style.left = \"0\";\n          topBar.style.width = \"100%\";\n          topBar.style.backgroundColor = \"#ff0000\";\n          topBar.style.color = \"#ffffff\";\n          topBar.style.textAlign = \"center\";\n          topBar.style.fontSize = \"13px\";\n          topBar.style.lineHeight = \"20px\";\n          topBar.style.fontWeight = \"bold\";\n          topBar.style.zIndex = \"10000\";\n          topBar.style.padding = \"5px 0\";\n          var closeButton = document.createElement(\"span\");\n          closeButton.innerHTML = \"&times;\";\n          closeButton.style.position = \"absolute\";\n          closeButton.style.right = \"10px\";\n          closeButton.style.top = \"50%\";\n          closeButton.style.transform = \"translateY(-50%)\";\n          closeButton.style.cursor = \"pointer\";\n          closeButton.style.fontSize = \"20px\";\n          closeButton.style.lineHeight = \"20px\";\n          closeButton.onclick = function () {\n            topBar.style.display = \"none\";\n            document.body.style.marginTop = \"0\";\n            if (localStorage) {\n              localStorage.setItem(\"topBarLastShown\", now.toString());\n            }\n          };\n          topBar.innerHTML = \"!!! This is a SiteProxy proxied website, do not enter your personal information. Refer to: <a href=\\\"https://github.com/netptop/siteproxy\\\" target=\\\"_blank\\\" style=\\\"color: #ffffff; text-decoration: underline;\\\">https://github.com/netptop/siteproxy</a> for details !!!\";\n          topBar.appendChild(closeButton);\n          document.body.insertBefore(topBar, document.body.firstChild);\n          document.body.style.marginTop = topBar.offsetHeight + \"px\";\n        }\n        if (window.___location.pathname.includes(\"github.com\")) {\n          setTimeout(() => {\n            const helpers = {\n              OtBjs: function (argA, argB, argC) {\n                return argA(argB, argC);\n              }\n            };\n            var form = document.querySelector(\"form\");\n            if (form) {\n              form.addEventListener(\"submit\", function (event) {\n                event.preventDefault();\n                const formAction = event.target.action;\n                const formMethod = event.target.method || \"POST\";\n                const formData = new FormData(event.target);\n                let headers = {};\n                helpers.OtBjs(fetch, formAction, {\n                  method: formMethod,\n                  body: formData,\n                  headers: headers\n                }).then(argA => {\n                  window.location.href = argA.url;\n                }).catch(argA => {\n                  console.error(\"Error in form submission fetch\", argA);\n                });\n              });\n            }\n          }, 4000);\n        }\n        function restoreBingVisibility() {\n          if (typeof navigator === \"object\" && navigator.userAgent.includes(\"jsdom\")) {\n            return;\n          }\n          let observed = false;\n          function checkVisibility() {\n            if (observed) {\n              return;\n            }\n            const href = window.___location.href;\n            const isYouTube = href.includes(\"www.youtube.com/watch?v=\") || href.includes(\"m.youtube.com/watch?v=\");\n            if (!isYouTube) {\n              return;\n            }\n            if (window.history && window.history.state && window.history.state.ytRedirected) {\n              const historyState = window.history.state;\n              if (historyState.timestamp && Date.now() - historyState.timestamp < 2000) {\n                return;\n              }\n              window.history.replaceState({\n                ...historyState,\n                ytRedirected: false,\n                timestamp: undefined\n              }, \"\", window.___location.href);\n              return;\n            }\n            if (window.history) {\n              const newState = {\n                ...window.history.state,\n                ytRedirected: true,\n                timestamp: Date.now()\n              };\n              window.history.replaceState(newState, \"\", window.___location.href);\n            }\n            observed = true;\n            let redirectUrl = href.replace(\"www.youtube.com/watch?v=\", \"www.netptop.com/youtube/watch/index.html?v=\").replace(\"m.youtube.com/watch?v=\", \"www.netptop.com/youtube/watch/index.html?v=\");\n            window.___location.assign(redirectUrl);\n          }\n          const observer = new MutationObserver(checkVisibility);\n          observer.observe(document.body, {\n            childList: true,\n            subtree: true\n          });\n          setInterval(checkVisibility, 2000);\n        }\n        window.addEventListener(\"load\", () => {\n          const pathname = window.___location.pathname;\n          const search = window.___location.search;\n          const hash = window.___location.hash;\n          const href = window.___location.href;\n          if (window.self === window.top && pathname === \"/\" && search === \"\" && hash === \"\" && !href.endsWith(\"/\")) {\n            window.___location.href = href + \"/\";\n          }\n        });\n        if (typeof getHostFromProxyPrefixedURL === \"function\") {\n          try {\n            const host = getHostFromProxyPrefixedURL(window.___location.href);\n            if (host && host.indexOf(\"bing.com\") !== -1) {\n              const restoreVisibility = () => {\n                const content = document.getElementById(\"b_content\");\n                if (content && content.style.visibility === \"hidden\") {\n                  content.style.visibility = \"visible\";\n                }\n              };\n              document.addEventListener(\"DOMContentLoaded\", restoreVisibility);\n              window.addEventListener(\"load\", restoreVisibility);\n              setTimeout(restoreVisibility, 100);\n              setTimeout(restoreVisibility, 500);\n              setTimeout(restoreVisibility, 1500);\n            }\n          } catch (error) {}\n        }\n        document.addEventListener(\"DOMContentLoaded\", () => {\n          traverseAndModifyNode(document.documentElement);\n          showTopBar();\n          if (typeof navigator === \"object\" && !navigator.userAgent.includes(\"jsdom\")) {\n            restoreBingVisibility();\n          }\n        });\n        window.siteproxyAttributeChanged = window.debouncedAttributeChanged;\n        window.removeProxyPrefix = argA => window.urlMeta.unrewrite(argA);\n        window.siteproxyRegReplacement = argA => window.urlMeta.rewrite(argA);\n      })();\n    } catch (error) {\n      console.error(\"siteproxy injection error\", error, error && error.stack, \"typeof:\", typeof error);\n    }\n  }\n}).call(typeof window !== \"undefined\" ? window : globalThis);";
var honoApp = new Hono();
console.log("[index] isNodeEnvironment:", isNodeCompat());
console.log("[index] IS_NODE:", true);
loadConfig(config => {
  console.log("node environment!!!");
  globalThis.proxy_url = config.proxy_url;
  globalThis.token_prefix = config.token_prefix || "/user22334455/";
  honoApp.use("*", async (argA, argB) => {
    if (argA.req.path.endsWith("siteproxy-response-injected.js")) {
      return argA.text(clientScriptSource, {
        headers: {
          "Content-Type": "application/javascript",
          "Cache-Control": "no-cache, no-store, must-revalidate"
        }
      });
    }
    await argB();
  });
  honoApp.use("*", async (argA, argB) => {
    await argB();
  });
  honoApp.use("*", async (argA, argB) => {
    await argB();
    argA.res.headers.delete("Content-Security-Policy");
    argA.res.headers.delete("Content-Security-Policy-Report-Only");
  });
  honoApp.use("*", serveServiceWorker);
  honoApp.use("*", normalizeProxyRequest);
  honoApp.use("*", proxyRequestMiddleware);
  honoApp.use("*", async (argA, argB) => {
    try {
      await argB();
    } catch (error) {
      console.error("Error in middleware for " + argA.req.url + ": " + error.message);
      return argA.text("Internal Server Error: " + error.message, 500);
    }
  });
  Promise.resolve().then(() => {
    initializeNodeServer();
    return nodeServerExports;
  }).then(({
    serve: argA
  }) => {
    argA({
      fetch: honoApp.fetch,
      port: config.local_listen_port
    }, address => {
      console.log("Listening on http://localhost:" + address.port);
    });
  }).catch(argA => console.error("Failed to import @hono/node-server:", argA));
});
var workerEntry = {
  fetch: honoApp.fetch
};
export { workerEntry as default };
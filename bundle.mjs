var __defProp = Object.defineProperty;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __esm = (fn, res, err) => function __init() {
  if (err) throw err[0];
  try {
    return fn && (res = (0, fn[__getOwnPropNames(fn)[0]])(fn = 0)), res;
  } catch (e) {
    throw err = [e], e;
  }
};
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};

// node_modules/@hono/node-server/dist/index.mjs
var dist_exports = {};
__export(dist_exports, {
  RequestError: () => RequestError,
  createAdaptorServer: () => createAdaptorServer,
  getRequestListener: () => getRequestListener,
  serve: () => serve
});
import { createServer as createServerHTTP } from "http";
import { Http2ServerRequest as Http2ServerRequest2 } from "http2";
import { Http2ServerRequest } from "http2";
import { Readable } from "stream";
import crypto from "crypto";
async function readWithoutBlocking(readPromise) {
  return Promise.race([readPromise, Promise.resolve().then(() => Promise.resolve(void 0))]);
}
function writeFromReadableStreamDefaultReader(reader, writable, currentReadPromise) {
  const handleError = () => {
  };
  writable.on("error", handleError);
  (currentReadPromise ?? reader.read()).then(flow, handleStreamError);
  return reader.closed.finally(() => {
    writable.off("error", handleError);
  });
  function handleStreamError(error) {
    if (error) {
      writable.destroy(error);
    }
  }
  function onDrain() {
    reader.read().then(flow, handleStreamError);
  }
  function flow({ done, value }) {
    try {
      if (done) {
        writable.end();
      } else if (!writable.write(value)) {
        writable.once("drain", onDrain);
      } else {
        return reader.read().then(flow, handleStreamError);
      }
    } catch (e) {
      handleStreamError(e);
    }
  }
}
function writeFromReadableStream(stream, writable) {
  if (stream.locked) {
    throw new TypeError("ReadableStream is locked.");
  } else if (writable.destroyed) {
    return;
  }
  return writeFromReadableStreamDefaultReader(stream.getReader(), writable);
}
var RequestError, toRequestError, GlobalRequest, Request2, newHeadersFromIncoming, wrapBodyStream, newRequestFromIncoming, getRequestCache, requestCache, incomingKey, urlKey, headersKey, abortControllerKey, getAbortController, requestPrototype, newRequest, responseCache, getResponseCache, cacheKey, GlobalResponse, Response2, buildOutgoingHttpHeaders, X_ALREADY_SENT, webFetch, outgoingEnded, handleRequestError, handleFetchError, handleResponseError, flushHeaders, responseViaCache, responseViaResponseObject, getRequestListener, createAdaptorServer, serve;
var init_dist = __esm({
  "node_modules/@hono/node-server/dist/index.mjs"() {
    RequestError = class extends Error {
      constructor(message, options) {
        super(message, options);
        this.name = "RequestError";
      }
    };
    toRequestError = (e) => {
      if (e instanceof RequestError) {
        return e;
      }
      return new RequestError(e.message, { cause: e });
    };
    GlobalRequest = global.Request;
    Request2 = class extends GlobalRequest {
      constructor(input, options) {
        if (typeof input === "object" && getRequestCache in input) {
          input = input[getRequestCache]();
        }
        if (typeof options?.body?.getReader !== "undefined") {
          ;
          options.duplex ??= "half";
        }
        super(input, options);
      }
    };
    newHeadersFromIncoming = (incoming) => {
      const headerRecord = [];
      const rawHeaders = incoming.rawHeaders;
      for (let i = 0; i < rawHeaders.length; i += 2) {
        const { [i]: key, [i + 1]: value } = rawHeaders;
        if (key.charCodeAt(0) !== /*:*/
        58) {
          headerRecord.push([key, value]);
        }
      }
      return new Headers(headerRecord);
    };
    wrapBodyStream = /* @__PURE__ */ Symbol("wrapBodyStream");
    newRequestFromIncoming = (method, url, headers, incoming, abortController) => {
      const init = {
        method,
        headers,
        signal: abortController.signal
      };
      if (method === "TRACE") {
        init.method = "GET";
        const req = new Request2(url, init);
        Object.defineProperty(req, "method", {
          get() {
            return "TRACE";
          }
        });
        return req;
      }
      if (!(method === "GET" || method === "HEAD")) {
        if ("rawBody" in incoming && incoming.rawBody instanceof Buffer) {
          init.body = new ReadableStream({
            start(controller) {
              controller.enqueue(incoming.rawBody);
              controller.close();
            }
          });
        } else if (incoming[wrapBodyStream]) {
          let reader;
          init.body = new ReadableStream({
            async pull(controller) {
              try {
                reader ||= Readable.toWeb(incoming).getReader();
                const { done, value } = await reader.read();
                if (done) {
                  controller.close();
                } else {
                  controller.enqueue(value);
                }
              } catch (error) {
                controller.error(error);
              }
            }
          });
        } else {
          init.body = Readable.toWeb(incoming);
        }
      }
      return new Request2(url, init);
    };
    getRequestCache = /* @__PURE__ */ Symbol("getRequestCache");
    requestCache = /* @__PURE__ */ Symbol("requestCache");
    incomingKey = /* @__PURE__ */ Symbol("incomingKey");
    urlKey = /* @__PURE__ */ Symbol("urlKey");
    headersKey = /* @__PURE__ */ Symbol("headersKey");
    abortControllerKey = /* @__PURE__ */ Symbol("abortControllerKey");
    getAbortController = /* @__PURE__ */ Symbol("getAbortController");
    requestPrototype = {
      get method() {
        return this[incomingKey].method || "GET";
      },
      get url() {
        return this[urlKey];
      },
      get headers() {
        return this[headersKey] ||= newHeadersFromIncoming(this[incomingKey]);
      },
      [getAbortController]() {
        this[getRequestCache]();
        return this[abortControllerKey];
      },
      [getRequestCache]() {
        this[abortControllerKey] ||= new AbortController();
        return this[requestCache] ||= newRequestFromIncoming(
          this.method,
          this[urlKey],
          this.headers,
          this[incomingKey],
          this[abortControllerKey]
        );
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
    ].forEach((k) => {
      Object.defineProperty(requestPrototype, k, {
        get() {
          return this[getRequestCache]()[k];
        }
      });
    });
    ["arrayBuffer", "blob", "clone", "formData", "json", "text"].forEach((k) => {
      Object.defineProperty(requestPrototype, k, {
        value: function() {
          return this[getRequestCache]()[k]();
        }
      });
    });
    Object.setPrototypeOf(requestPrototype, Request2.prototype);
    newRequest = (incoming, defaultHostname) => {
      const req = Object.create(requestPrototype);
      req[incomingKey] = incoming;
      const incomingUrl = incoming.url || "";
      if (incomingUrl[0] !== "/" && // short-circuit for performance. most requests are relative URL.
      (incomingUrl.startsWith("http://") || incomingUrl.startsWith("https://"))) {
        if (incoming instanceof Http2ServerRequest) {
          throw new RequestError("Absolute URL for :path is not allowed in HTTP/2");
        }
        try {
          const url2 = new URL(incomingUrl);
          req[urlKey] = url2.href;
        } catch (e) {
          throw new RequestError("Invalid absolute URL", { cause: e });
        }
        return req;
      }
      const host = (incoming instanceof Http2ServerRequest ? incoming.authority : incoming.headers.host) || defaultHostname;
      if (!host) {
        throw new RequestError("Missing host header");
      }
      let scheme;
      if (incoming instanceof Http2ServerRequest) {
        scheme = incoming.scheme;
        if (!(scheme === "http" || scheme === "https")) {
          throw new RequestError("Unsupported scheme");
        }
      } else {
        scheme = incoming.socket && incoming.socket.encrypted ? "https" : "http";
      }
      const url = new URL(`${scheme}://${host}${incomingUrl}`);
      if (url.hostname.length !== host.length && url.hostname !== host.replace(/:\d+$/, "")) {
        throw new RequestError("Invalid host header");
      }
      req[urlKey] = url.href;
      return req;
    };
    responseCache = /* @__PURE__ */ Symbol("responseCache");
    getResponseCache = /* @__PURE__ */ Symbol("getResponseCache");
    cacheKey = /* @__PURE__ */ Symbol("cache");
    GlobalResponse = global.Response;
    Response2 = class _Response {
      #body;
      #init;
      [getResponseCache]() {
        delete this[cacheKey];
        return this[responseCache] ||= new GlobalResponse(this.#body, this.#init);
      }
      constructor(body, init) {
        let headers;
        this.#body = body;
        if (init instanceof _Response) {
          const cachedGlobalResponse = init[responseCache];
          if (cachedGlobalResponse) {
            this.#init = cachedGlobalResponse;
            this[getResponseCache]();
            return;
          } else {
            this.#init = init.#init;
            headers = new Headers(init.#init.headers);
          }
        } else {
          this.#init = init;
        }
        if (typeof body === "string" || typeof body?.getReader !== "undefined" || body instanceof Blob || body instanceof Uint8Array) {
          headers ||= init?.headers || { "content-type": "text/plain; charset=UTF-8" };
          this[cacheKey] = [init?.status || 200, body, headers];
        }
      }
      get headers() {
        const cache = this[cacheKey];
        if (cache) {
          if (!(cache[2] instanceof Headers)) {
            cache[2] = new Headers(cache[2]);
          }
          return cache[2];
        }
        return this[getResponseCache]().headers;
      }
      get status() {
        return this[cacheKey]?.[0] ?? this[getResponseCache]().status;
      }
      get ok() {
        const status = this.status;
        return status >= 200 && status < 300;
      }
    };
    ["body", "bodyUsed", "redirected", "statusText", "trailers", "type", "url"].forEach((k) => {
      Object.defineProperty(Response2.prototype, k, {
        get() {
          return this[getResponseCache]()[k];
        }
      });
    });
    ["arrayBuffer", "blob", "clone", "formData", "json", "text"].forEach((k) => {
      Object.defineProperty(Response2.prototype, k, {
        value: function() {
          return this[getResponseCache]()[k]();
        }
      });
    });
    Object.setPrototypeOf(Response2, GlobalResponse);
    Object.setPrototypeOf(Response2.prototype, GlobalResponse.prototype);
    buildOutgoingHttpHeaders = (headers) => {
      const res = {};
      if (!(headers instanceof Headers)) {
        headers = new Headers(headers ?? void 0);
      }
      const cookies = [];
      for (const [k, v] of headers) {
        if (k === "set-cookie") {
          cookies.push(v);
        } else {
          res[k] = v;
        }
      }
      if (cookies.length > 0) {
        res["set-cookie"] = cookies;
      }
      res["content-type"] ??= "text/plain; charset=UTF-8";
      return res;
    };
    X_ALREADY_SENT = "x-hono-already-sent";
    webFetch = global.fetch;
    if (typeof global.crypto === "undefined") {
      global.crypto = crypto;
    }
    global.fetch = (info, init) => {
      init = {
        // Disable compression handling so people can return the result of a fetch
        // directly in the loader without messing with the Content-Encoding header.
        compress: false,
        ...init
      };
      return webFetch(info, init);
    };
    outgoingEnded = /* @__PURE__ */ Symbol("outgoingEnded");
    handleRequestError = () => new Response(null, {
      status: 400
    });
    handleFetchError = (e) => new Response(null, {
      status: e instanceof Error && (e.name === "TimeoutError" || e.constructor.name === "TimeoutError") ? 504 : 500
    });
    handleResponseError = (e, outgoing) => {
      const err = e instanceof Error ? e : new Error("unknown error", { cause: e });
      if (err.code === "ERR_STREAM_PREMATURE_CLOSE") {
        console.info("The user aborted a request.");
      } else {
        console.error(e);
        if (!outgoing.headersSent) {
          outgoing.writeHead(500, { "Content-Type": "text/plain" });
        }
        outgoing.end(`Error: ${err.message}`);
        outgoing.destroy(err);
      }
    };
    flushHeaders = (outgoing) => {
      if ("flushHeaders" in outgoing && outgoing.writable) {
        outgoing.flushHeaders();
      }
    };
    responseViaCache = async (res, outgoing) => {
      let [status, body, header] = res[cacheKey];
      if (header instanceof Headers) {
        header = buildOutgoingHttpHeaders(header);
      }
      if (typeof body === "string") {
        header["Content-Length"] = Buffer.byteLength(body);
      } else if (body instanceof Uint8Array) {
        header["Content-Length"] = body.byteLength;
      } else if (body instanceof Blob) {
        header["Content-Length"] = body.size;
      }
      outgoing.writeHead(status, header);
      if (typeof body === "string" || body instanceof Uint8Array) {
        outgoing.end(body);
      } else if (body instanceof Blob) {
        outgoing.end(new Uint8Array(await body.arrayBuffer()));
      } else {
        flushHeaders(outgoing);
        await writeFromReadableStream(body, outgoing)?.catch(
          (e) => handleResponseError(e, outgoing)
        );
      }
      ;
      outgoing[outgoingEnded]?.();
    };
    responseViaResponseObject = async (res, outgoing, options = {}) => {
      if (res instanceof Promise) {
        if (options.errorHandler) {
          try {
            res = await res;
          } catch (err) {
            const errRes = await options.errorHandler(err);
            if (!errRes) {
              return;
            }
            res = errRes;
          }
        } else {
          res = await res.catch(handleFetchError);
        }
      }
      if (cacheKey in res) {
        return responseViaCache(res, outgoing);
      }
      const resHeaderRecord = buildOutgoingHttpHeaders(res.headers);
      if (res.body) {
        const reader = res.body.getReader();
        const values = [];
        let done = false;
        let currentReadPromise = void 0;
        if (resHeaderRecord["transfer-encoding"] !== "chunked") {
          let maxReadCount = 2;
          for (let i = 0; i < maxReadCount; i++) {
            currentReadPromise ||= reader.read();
            const chunk = await readWithoutBlocking(currentReadPromise).catch((e) => {
              console.error(e);
              done = true;
            });
            if (!chunk) {
              if (i === 1) {
                await new Promise((resolve) => setTimeout(resolve));
                maxReadCount = 3;
                continue;
              }
              break;
            }
            currentReadPromise = void 0;
            if (chunk.value) {
              values.push(chunk.value);
            }
            if (chunk.done) {
              done = true;
              break;
            }
          }
          if (done && !("content-length" in resHeaderRecord)) {
            resHeaderRecord["content-length"] = values.reduce((acc, value) => acc + value.length, 0);
          }
        }
        outgoing.writeHead(res.status, resHeaderRecord);
        values.forEach((value) => {
          ;
          outgoing.write(value);
        });
        if (done) {
          outgoing.end();
        } else {
          if (values.length === 0) {
            flushHeaders(outgoing);
          }
          await writeFromReadableStreamDefaultReader(reader, outgoing, currentReadPromise);
        }
      } else if (resHeaderRecord[X_ALREADY_SENT]) {
      } else {
        outgoing.writeHead(res.status, resHeaderRecord);
        outgoing.end();
      }
      ;
      outgoing[outgoingEnded]?.();
    };
    getRequestListener = (fetchCallback, options = {}) => {
      const autoCleanupIncoming = options.autoCleanupIncoming ?? true;
      if (options.overrideGlobalObjects !== false && global.Request !== Request2) {
        Object.defineProperty(global, "Request", {
          value: Request2
        });
        Object.defineProperty(global, "Response", {
          value: Response2
        });
      }
      return async (incoming, outgoing) => {
        let res, req;
        try {
          req = newRequest(incoming, options.hostname);
          let incomingEnded = !autoCleanupIncoming || incoming.method === "GET" || incoming.method === "HEAD";
          if (!incomingEnded) {
            ;
            incoming[wrapBodyStream] = true;
            incoming.on("end", () => {
              incomingEnded = true;
            });
            if (incoming instanceof Http2ServerRequest2) {
              ;
              outgoing[outgoingEnded] = () => {
                if (!incomingEnded) {
                  setTimeout(() => {
                    if (!incomingEnded) {
                      setTimeout(() => {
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
            const abortController = req[abortControllerKey];
            if (abortController) {
              if (incoming.errored) {
                req[abortControllerKey].abort(incoming.errored.toString());
              } else if (!outgoing.writableFinished) {
                req[abortControllerKey].abort("Client connection prematurely closed.");
              }
            }
            if (!incomingEnded) {
              setTimeout(() => {
                if (!incomingEnded) {
                  setTimeout(() => {
                    incoming.destroy();
                  });
                }
              });
            }
          });
          res = fetchCallback(req, { incoming, outgoing });
          if (cacheKey in res) {
            return responseViaCache(res, outgoing);
          }
        } catch (e) {
          if (!res) {
            if (options.errorHandler) {
              res = await options.errorHandler(req ? e : toRequestError(e));
              if (!res) {
                return;
              }
            } else if (!req) {
              res = handleRequestError();
            } else {
              res = handleFetchError(e);
            }
          } else {
            return handleResponseError(e, outgoing);
          }
        }
        try {
          return await responseViaResponseObject(res, outgoing, options);
        } catch (e) {
          return handleResponseError(e, outgoing);
        }
      };
    };
    createAdaptorServer = (options) => {
      const fetchCallback = options.fetch;
      const requestListener = getRequestListener(fetchCallback, {
        hostname: options.hostname,
        overrideGlobalObjects: options.overrideGlobalObjects,
        autoCleanupIncoming: options.autoCleanupIncoming
      });
      const createServer = options.createServer || createServerHTTP;
      const server = createServer(options.serverOptions || {}, requestListener);
      return server;
    };
    serve = (options, listeningListener) => {
      const server = createAdaptorServer(options);
      server.listen(options?.port ?? 3e3, options.hostname, () => {
        const serverInfo = server.address();
        listeningListener && listeningListener(serverInfo);
      });
      return server;
    };
  }
});

// node_modules/hono/dist/compose.js
var compose = (middleware, onError, onNotFound) => {
  return (context, next) => {
    let index = -1;
    return dispatch(0);
    async function dispatch(i) {
      if (i <= index) {
        throw new Error("next() called multiple times");
      }
      index = i;
      let res;
      let isError = false;
      let handler;
      if (middleware[i]) {
        handler = middleware[i][0][0];
        context.req.routeIndex = i;
      } else {
        handler = i === middleware.length && next || void 0;
      }
      if (handler) {
        try {
          res = await handler(context, () => dispatch(i + 1));
        } catch (err) {
          if (err instanceof Error && onError) {
            context.error = err;
            res = await onError(err, context);
            isError = true;
          } else {
            throw err;
          }
        }
      } else {
        if (context.finalized === false && onNotFound) {
          res = await onNotFound(context);
        }
      }
      if (res && (context.finalized === false || isError)) {
        context.res = res;
      }
      return context;
    }
  };
};

// node_modules/hono/dist/request/constants.js
var GET_MATCH_RESULT = /* @__PURE__ */ Symbol();

// node_modules/hono/dist/utils/body.js
var parseBody = async (request, options = /* @__PURE__ */ Object.create(null)) => {
  const { all = false, dot = false } = options;
  const headers = request instanceof HonoRequest ? request.raw.headers : request.headers;
  const contentType = headers.get("Content-Type");
  if (contentType?.startsWith("multipart/form-data") || contentType?.startsWith("application/x-www-form-urlencoded")) {
    return parseFormData(request, { all, dot });
  }
  return {};
};
async function parseFormData(request, options) {
  const formData = await request.formData();
  if (formData) {
    return convertFormDataToBodyData(formData, options);
  }
  return {};
}
function convertFormDataToBodyData(formData, options) {
  const form = /* @__PURE__ */ Object.create(null);
  formData.forEach((value, key) => {
    const shouldParseAllValues = options.all || key.endsWith("[]");
    if (!shouldParseAllValues) {
      form[key] = value;
    } else {
      handleParsingAllValues(form, key, value);
    }
  });
  if (options.dot) {
    Object.entries(form).forEach(([key, value]) => {
      const shouldParseDotValues = key.includes(".");
      if (shouldParseDotValues) {
        handleParsingNestedValues(form, key, value);
        delete form[key];
      }
    });
  }
  return form;
}
var handleParsingAllValues = (form, key, value) => {
  if (form[key] !== void 0) {
    if (Array.isArray(form[key])) {
      ;
      form[key].push(value);
    } else {
      form[key] = [form[key], value];
    }
  } else {
    if (!key.endsWith("[]")) {
      form[key] = value;
    } else {
      form[key] = [value];
    }
  }
};
var handleParsingNestedValues = (form, key, value) => {
  let nestedForm = form;
  const keys = key.split(".");
  keys.forEach((key2, index) => {
    if (index === keys.length - 1) {
      nestedForm[key2] = value;
    } else {
      if (!nestedForm[key2] || typeof nestedForm[key2] !== "object" || Array.isArray(nestedForm[key2]) || nestedForm[key2] instanceof File) {
        nestedForm[key2] = /* @__PURE__ */ Object.create(null);
      }
      nestedForm = nestedForm[key2];
    }
  });
};

// node_modules/hono/dist/utils/url.js
var splitPath = (path) => {
  const paths = path.split("/");
  if (paths[0] === "") {
    paths.shift();
  }
  return paths;
};
var splitRoutingPath = (routePath) => {
  const { groups, path } = extractGroupsFromPath(routePath);
  const paths = splitPath(path);
  return replaceGroupMarks(paths, groups);
};
var extractGroupsFromPath = (path) => {
  const groups = [];
  path = path.replace(/\{[^}]+\}/g, (match, index) => {
    const mark = `@${index}`;
    groups.push([mark, match]);
    return mark;
  });
  return { groups, path };
};
var replaceGroupMarks = (paths, groups) => {
  for (let i = groups.length - 1; i >= 0; i--) {
    const [mark] = groups[i];
    for (let j = paths.length - 1; j >= 0; j--) {
      if (paths[j].includes(mark)) {
        paths[j] = paths[j].replace(mark, groups[i][1]);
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
  const match = label.match(/^\:([^\{\}]+)(?:\{(.+)\})?$/);
  if (match) {
    const cacheKey2 = `${label}#${next}`;
    if (!patternCache[cacheKey2]) {
      if (match[2]) {
        patternCache[cacheKey2] = next && next[0] !== ":" && next[0] !== "*" ? [cacheKey2, match[1], new RegExp(`^${match[2]}(?=/${next})`)] : [label, match[1], new RegExp(`^${match[2]}$`)];
      } else {
        patternCache[cacheKey2] = [label, match[1], true];
      }
    }
    return patternCache[cacheKey2];
  }
  return null;
};
var tryDecode = (str, decoder) => {
  try {
    return decoder(str);
  } catch {
    return str.replace(/(?:%[0-9A-Fa-f]{2})+/g, (match) => {
      try {
        return decoder(match);
      } catch {
        return match;
      }
    });
  }
};
var tryDecodeURI = (str) => tryDecode(str, decodeURI);
var getPath = (request) => {
  const url = request.url;
  const start = url.indexOf("/", url.indexOf(":") + 4);
  let i = start;
  for (; i < url.length; i++) {
    const charCode = url.charCodeAt(i);
    if (charCode === 37) {
      const queryIndex = url.indexOf("?", i);
      const path = url.slice(start, queryIndex === -1 ? void 0 : queryIndex);
      return tryDecodeURI(path.includes("%25") ? path.replace(/%25/g, "%2525") : path);
    } else if (charCode === 63) {
      break;
    }
  }
  return url.slice(start, i);
};
var getPathNoStrict = (request) => {
  const result = getPath(request);
  return result.length > 1 && result.at(-1) === "/" ? result.slice(0, -1) : result;
};
var mergePath = (base, sub, ...rest) => {
  if (rest.length) {
    sub = mergePath(sub, ...rest);
  }
  return `${base?.[0] === "/" ? "" : "/"}${base}${sub === "/" ? "" : `${base?.at(-1) === "/" ? "" : "/"}${sub?.[0] === "/" ? sub.slice(1) : sub}`}`;
};
var checkOptionalParameter = (path) => {
  if (path.charCodeAt(path.length - 1) !== 63 || !path.includes(":")) {
    return null;
  }
  const segments = path.split("/");
  const results = [];
  let basePath = "";
  segments.forEach((segment) => {
    if (segment !== "" && !/\:/.test(segment)) {
      basePath += "/" + segment;
    } else if (/\:/.test(segment)) {
      if (/\?/.test(segment)) {
        if (results.length === 0 && basePath === "") {
          results.push("/");
        } else {
          results.push(basePath);
        }
        const optionalSegment = segment.replace("?", "");
        basePath += "/" + optionalSegment;
        results.push(basePath);
      } else {
        basePath += "/" + segment;
      }
    }
  });
  return results.filter((v, i, a) => a.indexOf(v) === i);
};
var _decodeURI = (value) => {
  if (!/[%+]/.test(value)) {
    return value;
  }
  if (value.indexOf("+") !== -1) {
    value = value.replace(/\+/g, " ");
  }
  return value.indexOf("%") !== -1 ? tryDecode(value, decodeURIComponent_) : value;
};
var _getQueryParam = (url, key, multiple) => {
  let encoded;
  if (!multiple && key && !/[%+]/.test(key)) {
    let keyIndex2 = url.indexOf(`?${key}`, 8);
    if (keyIndex2 === -1) {
      keyIndex2 = url.indexOf(`&${key}`, 8);
    }
    while (keyIndex2 !== -1) {
      const trailingKeyCode = url.charCodeAt(keyIndex2 + key.length + 1);
      if (trailingKeyCode === 61) {
        const valueIndex = keyIndex2 + key.length + 2;
        const endIndex = url.indexOf("&", valueIndex);
        return _decodeURI(url.slice(valueIndex, endIndex === -1 ? void 0 : endIndex));
      } else if (trailingKeyCode == 38 || isNaN(trailingKeyCode)) {
        return "";
      }
      keyIndex2 = url.indexOf(`&${key}`, keyIndex2 + 1);
    }
    encoded = /[%+]/.test(url);
    if (!encoded) {
      return void 0;
    }
  }
  const results = {};
  encoded ??= /[%+]/.test(url);
  let keyIndex = url.indexOf("?", 8);
  while (keyIndex !== -1) {
    const nextKeyIndex = url.indexOf("&", keyIndex + 1);
    let valueIndex = url.indexOf("=", keyIndex);
    if (valueIndex > nextKeyIndex && nextKeyIndex !== -1) {
      valueIndex = -1;
    }
    let name = url.slice(
      keyIndex + 1,
      valueIndex === -1 ? nextKeyIndex === -1 ? void 0 : nextKeyIndex : valueIndex
    );
    if (encoded) {
      name = _decodeURI(name);
    }
    keyIndex = nextKeyIndex;
    if (name === "") {
      continue;
    }
    let value;
    if (valueIndex === -1) {
      value = "";
    } else {
      value = url.slice(valueIndex + 1, nextKeyIndex === -1 ? void 0 : nextKeyIndex);
      if (encoded) {
        value = _decodeURI(value);
      }
    }
    if (multiple) {
      if (!(results[name] && Array.isArray(results[name]))) {
        results[name] = [];
      }
      ;
      results[name].push(value);
    } else {
      results[name] ??= value;
    }
  }
  return key ? results[key] : results;
};
var getQueryParam = _getQueryParam;
var getQueryParams = (url, key) => {
  return _getQueryParam(url, key, true);
};
var decodeURIComponent_ = decodeURIComponent;

// node_modules/hono/dist/request.js
var tryDecodeURIComponent = (str) => tryDecode(str, decodeURIComponent_);
var HonoRequest = class {
  raw;
  #validatedData;
  #matchResult;
  routeIndex = 0;
  path;
  bodyCache = {};
  constructor(request, path = "/", matchResult = [[]]) {
    this.raw = request;
    this.path = path;
    this.#matchResult = matchResult;
    this.#validatedData = {};
  }
  param(key) {
    return key ? this.#getDecodedParam(key) : this.#getAllDecodedParams();
  }
  #getDecodedParam(key) {
    const paramKey = this.#matchResult[0][this.routeIndex][1][key];
    const param = this.#getParamValue(paramKey);
    return param ? /\%/.test(param) ? tryDecodeURIComponent(param) : param : void 0;
  }
  #getAllDecodedParams() {
    const decoded = {};
    const keys = Object.keys(this.#matchResult[0][this.routeIndex][1]);
    for (const key of keys) {
      const value = this.#getParamValue(this.#matchResult[0][this.routeIndex][1][key]);
      if (value && typeof value === "string") {
        decoded[key] = /\%/.test(value) ? tryDecodeURIComponent(value) : value;
      }
    }
    return decoded;
  }
  #getParamValue(paramKey) {
    return this.#matchResult[1] ? this.#matchResult[1][paramKey] : paramKey;
  }
  query(key) {
    return getQueryParam(this.url, key);
  }
  queries(key) {
    return getQueryParams(this.url, key);
  }
  header(name) {
    if (name) {
      return this.raw.headers.get(name) ?? void 0;
    }
    const headerData = {};
    this.raw.headers.forEach((value, key) => {
      headerData[key] = value;
    });
    return headerData;
  }
  async parseBody(options) {
    return this.bodyCache.parsedBody ??= await parseBody(this, options);
  }
  #cachedBody = (key) => {
    const { bodyCache, raw: raw2 } = this;
    const cachedBody = bodyCache[key];
    if (cachedBody) {
      return cachedBody;
    }
    const anyCachedKey = Object.keys(bodyCache)[0];
    if (anyCachedKey) {
      return bodyCache[anyCachedKey].then((body) => {
        if (anyCachedKey === "json") {
          body = JSON.stringify(body);
        }
        return new Response(body)[key]();
      });
    }
    return bodyCache[key] = raw2[key]();
  };
  json() {
    return this.#cachedBody("text").then((text) => JSON.parse(text));
  }
  text() {
    return this.#cachedBody("text");
  }
  arrayBuffer() {
    return this.#cachedBody("arrayBuffer");
  }
  blob() {
    return this.#cachedBody("blob");
  }
  formData() {
    return this.#cachedBody("formData");
  }
  addValidatedData(target, data) {
    this.#validatedData[target] = data;
  }
  valid(target) {
    return this.#validatedData[target];
  }
  get url() {
    return this.raw.url;
  }
  get method() {
    return this.raw.method;
  }
  get [GET_MATCH_RESULT]() {
    return this.#matchResult;
  }
  get matchedRoutes() {
    return this.#matchResult[0].map(([[, route]]) => route);
  }
  get routePath() {
    return this.#matchResult[0].map(([[, route]]) => route)[this.routeIndex].path;
  }
};

// node_modules/hono/dist/utils/html.js
var HtmlEscapedCallbackPhase = {
  Stringify: 1,
  BeforeStream: 2,
  Stream: 3
};
var raw = (value, callbacks) => {
  const escapedString = new String(value);
  escapedString.isEscaped = true;
  escapedString.callbacks = callbacks;
  return escapedString;
};
var resolveCallback = async (str, phase, preserveCallbacks, context, buffer) => {
  if (typeof str === "object" && !(str instanceof String)) {
    if (!(str instanceof Promise)) {
      str = str.toString();
    }
    if (str instanceof Promise) {
      str = await str;
    }
  }
  const callbacks = str.callbacks;
  if (!callbacks?.length) {
    return Promise.resolve(str);
  }
  if (buffer) {
    buffer[0] += str;
  } else {
    buffer = [str];
  }
  const resStr = Promise.all(callbacks.map((c) => c({ phase, buffer, context }))).then(
    (res) => Promise.all(
      res.filter(Boolean).map((str2) => resolveCallback(str2, phase, false, context, buffer))
    ).then(() => buffer[0])
  );
  if (preserveCallbacks) {
    return raw(await resStr, callbacks);
  } else {
    return resStr;
  }
};

// node_modules/hono/dist/context.js
var TEXT_PLAIN = "text/plain; charset=UTF-8";
var setDefaultContentType = (contentType, headers) => {
  return {
    "Content-Type": contentType,
    ...headers
  };
};
var Context = class {
  #rawRequest;
  #req;
  env = {};
  #var;
  finalized = false;
  error;
  #status;
  #executionCtx;
  #res;
  #layout;
  #renderer;
  #notFoundHandler;
  #preparedHeaders;
  #matchResult;
  #path;
  constructor(req, options) {
    this.#rawRequest = req;
    if (options) {
      this.#executionCtx = options.executionCtx;
      this.env = options.env;
      this.#notFoundHandler = options.notFoundHandler;
      this.#path = options.path;
      this.#matchResult = options.matchResult;
    }
  }
  get req() {
    this.#req ??= new HonoRequest(this.#rawRequest, this.#path, this.#matchResult);
    return this.#req;
  }
  get event() {
    if (this.#executionCtx && "respondWith" in this.#executionCtx) {
      return this.#executionCtx;
    } else {
      throw Error("This context has no FetchEvent");
    }
  }
  get executionCtx() {
    if (this.#executionCtx) {
      return this.#executionCtx;
    } else {
      throw Error("This context has no ExecutionContext");
    }
  }
  get res() {
    return this.#res ||= new Response(null, {
      headers: this.#preparedHeaders ??= new Headers()
    });
  }
  set res(_res) {
    if (this.#res && _res) {
      _res = new Response(_res.body, _res);
      for (const [k, v] of this.#res.headers.entries()) {
        if (k === "content-type") {
          continue;
        }
        if (k === "set-cookie") {
          const cookies = this.#res.headers.getSetCookie();
          _res.headers.delete("set-cookie");
          for (const cookie of cookies) {
            _res.headers.append("set-cookie", cookie);
          }
        } else {
          _res.headers.set(k, v);
        }
      }
    }
    this.#res = _res;
    this.finalized = true;
  }
  render = (...args) => {
    this.#renderer ??= (content) => this.html(content);
    return this.#renderer(...args);
  };
  setLayout = (layout) => this.#layout = layout;
  getLayout = () => this.#layout;
  setRenderer = (renderer) => {
    this.#renderer = renderer;
  };
  header = (name, value, options) => {
    if (this.finalized) {
      this.#res = new Response(this.#res.body, this.#res);
    }
    const headers = this.#res ? this.#res.headers : this.#preparedHeaders ??= new Headers();
    if (value === void 0) {
      headers.delete(name);
    } else if (options?.append) {
      headers.append(name, value);
    } else {
      headers.set(name, value);
    }
  };
  status = (status) => {
    this.#status = status;
  };
  set = (key, value) => {
    this.#var ??= /* @__PURE__ */ new Map();
    this.#var.set(key, value);
  };
  get = (key) => {
    return this.#var ? this.#var.get(key) : void 0;
  };
  get var() {
    if (!this.#var) {
      return {};
    }
    return Object.fromEntries(this.#var);
  }
  #newResponse(data, arg, headers) {
    const responseHeaders = this.#res ? new Headers(this.#res.headers) : this.#preparedHeaders ?? new Headers();
    if (typeof arg === "object" && "headers" in arg) {
      const argHeaders = arg.headers instanceof Headers ? arg.headers : new Headers(arg.headers);
      for (const [key, value] of argHeaders) {
        if (key.toLowerCase() === "set-cookie") {
          responseHeaders.append(key, value);
        } else {
          responseHeaders.set(key, value);
        }
      }
    }
    if (headers) {
      for (const [k, v] of Object.entries(headers)) {
        if (typeof v === "string") {
          responseHeaders.set(k, v);
        } else {
          responseHeaders.delete(k);
          for (const v2 of v) {
            responseHeaders.append(k, v2);
          }
        }
      }
    }
    const status = typeof arg === "number" ? arg : arg?.status ?? this.#status;
    return new Response(data, { status, headers: responseHeaders });
  }
  newResponse = (...args) => this.#newResponse(...args);
  body = (data, arg, headers) => this.#newResponse(data, arg, headers);
  text = (text, arg, headers) => {
    return !this.#preparedHeaders && !this.#status && !arg && !headers && !this.finalized ? new Response(text) : this.#newResponse(
      text,
      arg,
      setDefaultContentType(TEXT_PLAIN, headers)
    );
  };
  json = (object, arg, headers) => {
    return this.#newResponse(
      JSON.stringify(object),
      arg,
      setDefaultContentType("application/json", headers)
    );
  };
  html = (html, arg, headers) => {
    const res = (html2) => this.#newResponse(html2, arg, setDefaultContentType("text/html; charset=UTF-8", headers));
    return typeof html === "object" ? resolveCallback(html, HtmlEscapedCallbackPhase.Stringify, false, {}).then(res) : res(html);
  };
  redirect = (location, status) => {
    const locationString = String(location);
    this.header(
      "Location",
      !/[^\x00-\xFF]/.test(locationString) ? locationString : encodeURI(locationString)
    );
    return this.newResponse(null, status ?? 302);
  };
  notFound = () => {
    this.#notFoundHandler ??= () => new Response();
    return this.#notFoundHandler(this);
  };
};

// node_modules/hono/dist/router.js
var METHOD_NAME_ALL = "ALL";
var METHOD_NAME_ALL_LOWERCASE = "all";
var METHODS = ["get", "post", "put", "delete", "options", "patch"];
var MESSAGE_MATCHER_IS_ALREADY_BUILT = "Can not add a route since the matcher is already built.";
var UnsupportedPathError = class extends Error {
};

// node_modules/hono/dist/utils/constants.js
var COMPOSED_HANDLER = "__COMPOSED_HANDLER";

// node_modules/hono/dist/hono-base.js
var notFoundHandler = (c) => {
  return c.text("404 Not Found", 404);
};
var errorHandler = (err, c) => {
  if ("getResponse" in err) {
    const res = err.getResponse();
    return c.newResponse(res.body, res);
  }
  console.error(err);
  return c.text("Internal Server Error", 500);
};
var Hono = class {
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
  #path = "/";
  routes = [];
  constructor(options = {}) {
    const allMethods = [...METHODS, METHOD_NAME_ALL_LOWERCASE];
    allMethods.forEach((method) => {
      this[method] = (args1, ...args) => {
        if (typeof args1 === "string") {
          this.#path = args1;
        } else {
          this.#addRoute(method, this.#path, args1);
        }
        args.forEach((handler) => {
          this.#addRoute(method, this.#path, handler);
        });
        return this;
      };
    });
    this.on = (method, path, ...handlers) => {
      for (const p of [path].flat()) {
        this.#path = p;
        for (const m of [method].flat()) {
          handlers.map((handler) => {
            this.#addRoute(m.toUpperCase(), this.#path, handler);
          });
        }
      }
      return this;
    };
    this.use = (arg1, ...handlers) => {
      if (typeof arg1 === "string") {
        this.#path = arg1;
      } else {
        this.#path = "*";
        handlers.unshift(arg1);
      }
      handlers.forEach((handler) => {
        this.#addRoute(METHOD_NAME_ALL, this.#path, handler);
      });
      return this;
    };
    const { strict, ...optionsWithoutStrict } = options;
    Object.assign(this, optionsWithoutStrict);
    this.getPath = strict ?? true ? options.getPath ?? getPath : getPathNoStrict;
  }
  #clone() {
    const clone = new Hono({
      router: this.router,
      getPath: this.getPath
    });
    clone.errorHandler = this.errorHandler;
    clone.#notFoundHandler = this.#notFoundHandler;
    clone.routes = this.routes;
    return clone;
  }
  #notFoundHandler = notFoundHandler;
  errorHandler = errorHandler;
  route(path, app) {
    const subApp = this.basePath(path);
    app.routes.map((r) => {
      let handler;
      if (app.errorHandler === errorHandler) {
        handler = r.handler;
      } else {
        handler = async (c, next) => (await compose([], app.errorHandler)(c, () => r.handler(c, next))).res;
        handler[COMPOSED_HANDLER] = r.handler;
      }
      subApp.#addRoute(r.method, r.path, handler);
    });
    return this;
  }
  basePath(path) {
    const subApp = this.#clone();
    subApp._basePath = mergePath(this._basePath, path);
    return subApp;
  }
  onError = (handler) => {
    this.errorHandler = handler;
    return this;
  };
  notFound = (handler) => {
    this.#notFoundHandler = handler;
    return this;
  };
  mount(path, applicationHandler, options) {
    let replaceRequest;
    let optionHandler;
    if (options) {
      if (typeof options === "function") {
        optionHandler = options;
      } else {
        optionHandler = options.optionHandler;
        if (options.replaceRequest === false) {
          replaceRequest = (request) => request;
        } else {
          replaceRequest = options.replaceRequest;
        }
      }
    }
    const getOptions = optionHandler ? (c) => {
      const options2 = optionHandler(c);
      return Array.isArray(options2) ? options2 : [options2];
    } : (c) => {
      let executionContext = void 0;
      try {
        executionContext = c.executionCtx;
      } catch {
      }
      return [c.env, executionContext];
    };
    replaceRequest ||= (() => {
      const mergedPath = mergePath(this._basePath, path);
      const pathPrefixLength = mergedPath === "/" ? 0 : mergedPath.length;
      return (request) => {
        const url = new URL(request.url);
        url.pathname = url.pathname.slice(pathPrefixLength) || "/";
        return new Request(url, request);
      };
    })();
    const handler = async (c, next) => {
      const res = await applicationHandler(replaceRequest(c.req.raw), ...getOptions(c));
      if (res) {
        return res;
      }
      await next();
    };
    this.#addRoute(METHOD_NAME_ALL, mergePath(path, "*"), handler);
    return this;
  }
  #addRoute(method, path, handler) {
    method = method.toUpperCase();
    path = mergePath(this._basePath, path);
    const r = { basePath: this._basePath, path, method, handler };
    this.router.add(method, path, [handler, r]);
    this.routes.push(r);
  }
  #handleError(err, c) {
    if (err instanceof Error) {
      return this.errorHandler(err, c);
    }
    throw err;
  }
  #dispatch(request, executionCtx, env, method) {
    if (method === "HEAD") {
      return (async () => new Response(null, await this.#dispatch(request, executionCtx, env, "GET")))();
    }
    const path = this.getPath(request, { env });
    const matchResult = this.router.match(method, path);
    const c = new Context(request, {
      path,
      matchResult,
      env,
      executionCtx,
      notFoundHandler: this.#notFoundHandler
    });
    if (matchResult[0].length === 1) {
      let res;
      try {
        res = matchResult[0][0][0][0](c, async () => {
          c.res = await this.#notFoundHandler(c);
        });
      } catch (err) {
        return this.#handleError(err, c);
      }
      return res instanceof Promise ? res.then(
        (resolved) => resolved || (c.finalized ? c.res : this.#notFoundHandler(c))
      ).catch((err) => this.#handleError(err, c)) : res ?? this.#notFoundHandler(c);
    }
    const composed = compose(matchResult[0], this.errorHandler, this.#notFoundHandler);
    return (async () => {
      try {
        const context = await composed(c);
        if (!context.finalized) {
          throw new Error(
            "Context is not finalized. Did you forget to return a Response object or `await next()`?"
          );
        }
        return context.res;
      } catch (err) {
        return this.#handleError(err, c);
      }
    })();
  }
  fetch = (request, ...rest) => {
    return this.#dispatch(request, rest[1], rest[0], request.method);
  };
  request = (input, requestInit, Env, executionCtx) => {
    if (input instanceof Request) {
      return this.fetch(requestInit ? new Request(input, requestInit) : input, Env, executionCtx);
    }
    input = input.toString();
    return this.fetch(
      new Request(
        /^https?:\/\//.test(input) ? input : `http://localhost${mergePath("/", input)}`,
        requestInit
      ),
      Env,
      executionCtx
    );
  };
  fire = () => {
    addEventListener("fetch", (event) => {
      event.respondWith(this.#dispatch(event.request, event, void 0, event.request.method));
    });
  };
};

// node_modules/hono/dist/router/reg-exp-router/node.js
var LABEL_REG_EXP_STR = "[^/]+";
var ONLY_WILDCARD_REG_EXP_STR = ".*";
var TAIL_WILDCARD_REG_EXP_STR = "(?:|/.*)";
var PATH_ERROR = /* @__PURE__ */ Symbol();
var regExpMetaChars = new Set(".\\+*[^]$()");
function compareKey(a, b) {
  if (a.length === 1) {
    return b.length === 1 ? a < b ? -1 : 1 : -1;
  }
  if (b.length === 1) {
    return 1;
  }
  if (a === ONLY_WILDCARD_REG_EXP_STR || a === TAIL_WILDCARD_REG_EXP_STR) {
    return 1;
  } else if (b === ONLY_WILDCARD_REG_EXP_STR || b === TAIL_WILDCARD_REG_EXP_STR) {
    return -1;
  }
  if (a === LABEL_REG_EXP_STR) {
    return 1;
  } else if (b === LABEL_REG_EXP_STR) {
    return -1;
  }
  return a.length === b.length ? a < b ? -1 : 1 : b.length - a.length;
}
var Node = class {
  #index;
  #varIndex;
  #children = /* @__PURE__ */ Object.create(null);
  insert(tokens, index, paramMap, context, pathErrorCheckOnly) {
    if (tokens.length === 0) {
      if (this.#index !== void 0) {
        throw PATH_ERROR;
      }
      if (pathErrorCheckOnly) {
        return;
      }
      this.#index = index;
      return;
    }
    const [token, ...restTokens] = tokens;
    const pattern = token === "*" ? restTokens.length === 0 ? ["", "", ONLY_WILDCARD_REG_EXP_STR] : ["", "", LABEL_REG_EXP_STR] : token === "/*" ? ["", "", TAIL_WILDCARD_REG_EXP_STR] : token.match(/^\:([^\{\}]+)(?:\{(.+)\})?$/);
    let node;
    if (pattern) {
      const name = pattern[1];
      let regexpStr = pattern[2] || LABEL_REG_EXP_STR;
      if (name && pattern[2]) {
        if (regexpStr === ".*") {
          throw PATH_ERROR;
        }
        regexpStr = regexpStr.replace(/^\((?!\?:)(?=[^)]+\)$)/, "(?:");
        if (/\((?!\?:)/.test(regexpStr)) {
          throw PATH_ERROR;
        }
      }
      node = this.#children[regexpStr];
      if (!node) {
        if (Object.keys(this.#children).some(
          (k) => k !== ONLY_WILDCARD_REG_EXP_STR && k !== TAIL_WILDCARD_REG_EXP_STR
        )) {
          throw PATH_ERROR;
        }
        if (pathErrorCheckOnly) {
          return;
        }
        node = this.#children[regexpStr] = new Node();
        if (name !== "") {
          node.#varIndex = context.varIndex++;
        }
      }
      if (!pathErrorCheckOnly && name !== "") {
        paramMap.push([name, node.#varIndex]);
      }
    } else {
      node = this.#children[token];
      if (!node) {
        if (Object.keys(this.#children).some(
          (k) => k.length > 1 && k !== ONLY_WILDCARD_REG_EXP_STR && k !== TAIL_WILDCARD_REG_EXP_STR
        )) {
          throw PATH_ERROR;
        }
        if (pathErrorCheckOnly) {
          return;
        }
        node = this.#children[token] = new Node();
      }
    }
    node.insert(restTokens, index, paramMap, context, pathErrorCheckOnly);
  }
  buildRegExpStr() {
    const childKeys = Object.keys(this.#children).sort(compareKey);
    const strList = childKeys.map((k) => {
      const c = this.#children[k];
      return (typeof c.#varIndex === "number" ? `(${k})@${c.#varIndex}` : regExpMetaChars.has(k) ? `\\${k}` : k) + c.buildRegExpStr();
    });
    if (typeof this.#index === "number") {
      strList.unshift(`#${this.#index}`);
    }
    if (strList.length === 0) {
      return "";
    }
    if (strList.length === 1) {
      return strList[0];
    }
    return "(?:" + strList.join("|") + ")";
  }
};

// node_modules/hono/dist/router/reg-exp-router/trie.js
var Trie = class {
  #context = { varIndex: 0 };
  #root = new Node();
  insert(path, index, pathErrorCheckOnly) {
    const paramAssoc = [];
    const groups = [];
    for (let i = 0; ; ) {
      let replaced = false;
      path = path.replace(/\{[^}]+\}/g, (m) => {
        const mark = `@\\${i}`;
        groups[i] = [mark, m];
        i++;
        replaced = true;
        return mark;
      });
      if (!replaced) {
        break;
      }
    }
    const tokens = path.match(/(?::[^\/]+)|(?:\/\*$)|./g) || [];
    for (let i = groups.length - 1; i >= 0; i--) {
      const [mark] = groups[i];
      for (let j = tokens.length - 1; j >= 0; j--) {
        if (tokens[j].indexOf(mark) !== -1) {
          tokens[j] = tokens[j].replace(mark, groups[i][1]);
          break;
        }
      }
    }
    this.#root.insert(tokens, index, paramAssoc, this.#context, pathErrorCheckOnly);
    return paramAssoc;
  }
  buildRegExp() {
    let regexp = this.#root.buildRegExpStr();
    if (regexp === "") {
      return [/^$/, [], []];
    }
    let captureIndex = 0;
    const indexReplacementMap = [];
    const paramReplacementMap = [];
    regexp = regexp.replace(/#(\d+)|@(\d+)|\.\*\$/g, (_, handlerIndex, paramIndex) => {
      if (handlerIndex !== void 0) {
        indexReplacementMap[++captureIndex] = Number(handlerIndex);
        return "$()";
      }
      if (paramIndex !== void 0) {
        paramReplacementMap[Number(paramIndex)] = ++captureIndex;
        return "";
      }
      return "";
    });
    return [new RegExp(`^${regexp}`), indexReplacementMap, paramReplacementMap];
  }
};

// node_modules/hono/dist/router/reg-exp-router/router.js
var emptyParam = [];
var nullMatcher = [/^$/, [], /* @__PURE__ */ Object.create(null)];
var wildcardRegExpCache = /* @__PURE__ */ Object.create(null);
function buildWildcardRegExp(path) {
  return wildcardRegExpCache[path] ??= new RegExp(
    path === "*" ? "" : `^${path.replace(
      /\/\*$|([.\\+*[^\]$()])/g,
      (_, metaChar) => metaChar ? `\\${metaChar}` : "(?:|/.*)"
    )}$`
  );
}
function clearWildcardRegExpCache() {
  wildcardRegExpCache = /* @__PURE__ */ Object.create(null);
}
function buildMatcherFromPreprocessedRoutes(routes) {
  const trie = new Trie();
  const handlerData = [];
  if (routes.length === 0) {
    return nullMatcher;
  }
  const routesWithStaticPathFlag = routes.map(
    (route) => [!/\*|\/:/.test(route[0]), ...route]
  ).sort(
    ([isStaticA, pathA], [isStaticB, pathB]) => isStaticA ? 1 : isStaticB ? -1 : pathA.length - pathB.length
  );
  const staticMap = /* @__PURE__ */ Object.create(null);
  for (let i = 0, j = -1, len = routesWithStaticPathFlag.length; i < len; i++) {
    const [pathErrorCheckOnly, path, handlers] = routesWithStaticPathFlag[i];
    if (pathErrorCheckOnly) {
      staticMap[path] = [handlers.map(([h]) => [h, /* @__PURE__ */ Object.create(null)]), emptyParam];
    } else {
      j++;
    }
    let paramAssoc;
    try {
      paramAssoc = trie.insert(path, j, pathErrorCheckOnly);
    } catch (e) {
      throw e === PATH_ERROR ? new UnsupportedPathError(path) : e;
    }
    if (pathErrorCheckOnly) {
      continue;
    }
    handlerData[j] = handlers.map(([h, paramCount]) => {
      const paramIndexMap = /* @__PURE__ */ Object.create(null);
      paramCount -= 1;
      for (; paramCount >= 0; paramCount--) {
        const [key, value] = paramAssoc[paramCount];
        paramIndexMap[key] = value;
      }
      return [h, paramIndexMap];
    });
  }
  const [regexp, indexReplacementMap, paramReplacementMap] = trie.buildRegExp();
  for (let i = 0, len = handlerData.length; i < len; i++) {
    for (let j = 0, len2 = handlerData[i].length; j < len2; j++) {
      const map = handlerData[i][j]?.[1];
      if (!map) {
        continue;
      }
      const keys = Object.keys(map);
      for (let k = 0, len3 = keys.length; k < len3; k++) {
        map[keys[k]] = paramReplacementMap[map[keys[k]]];
      }
    }
  }
  const handlerMap = [];
  for (const i in indexReplacementMap) {
    handlerMap[i] = handlerData[indexReplacementMap[i]];
  }
  return [regexp, handlerMap, staticMap];
}
function findMiddleware(middleware, path) {
  if (!middleware) {
    return void 0;
  }
  for (const k of Object.keys(middleware).sort((a, b) => b.length - a.length)) {
    if (buildWildcardRegExp(k).test(path)) {
      return [...middleware[k]];
    }
  }
  return void 0;
}
var RegExpRouter = class {
  name = "RegExpRouter";
  #middleware;
  #routes;
  constructor() {
    this.#middleware = { [METHOD_NAME_ALL]: /* @__PURE__ */ Object.create(null) };
    this.#routes = { [METHOD_NAME_ALL]: /* @__PURE__ */ Object.create(null) };
  }
  add(method, path, handler) {
    const middleware = this.#middleware;
    const routes = this.#routes;
    if (!middleware || !routes) {
      throw new Error(MESSAGE_MATCHER_IS_ALREADY_BUILT);
    }
    if (!middleware[method]) {
      ;
      [middleware, routes].forEach((handlerMap) => {
        handlerMap[method] = /* @__PURE__ */ Object.create(null);
        Object.keys(handlerMap[METHOD_NAME_ALL]).forEach((p) => {
          handlerMap[method][p] = [...handlerMap[METHOD_NAME_ALL][p]];
        });
      });
    }
    if (path === "/*") {
      path = "*";
    }
    const paramCount = (path.match(/\/:/g) || []).length;
    if (/\*$/.test(path)) {
      const re = buildWildcardRegExp(path);
      if (method === METHOD_NAME_ALL) {
        Object.keys(middleware).forEach((m) => {
          middleware[m][path] ||= findMiddleware(middleware[m], path) || findMiddleware(middleware[METHOD_NAME_ALL], path) || [];
        });
      } else {
        middleware[method][path] ||= findMiddleware(middleware[method], path) || findMiddleware(middleware[METHOD_NAME_ALL], path) || [];
      }
      Object.keys(middleware).forEach((m) => {
        if (method === METHOD_NAME_ALL || method === m) {
          Object.keys(middleware[m]).forEach((p) => {
            re.test(p) && middleware[m][p].push([handler, paramCount]);
          });
        }
      });
      Object.keys(routes).forEach((m) => {
        if (method === METHOD_NAME_ALL || method === m) {
          Object.keys(routes[m]).forEach(
            (p) => re.test(p) && routes[m][p].push([handler, paramCount])
          );
        }
      });
      return;
    }
    const paths = checkOptionalParameter(path) || [path];
    for (let i = 0, len = paths.length; i < len; i++) {
      const path2 = paths[i];
      Object.keys(routes).forEach((m) => {
        if (method === METHOD_NAME_ALL || method === m) {
          routes[m][path2] ||= [
            ...findMiddleware(middleware[m], path2) || findMiddleware(middleware[METHOD_NAME_ALL], path2) || []
          ];
          routes[m][path2].push([handler, paramCount - len + i + 1]);
        }
      });
    }
  }
  match(method, path) {
    clearWildcardRegExpCache();
    const matchers = this.#buildAllMatchers();
    this.match = (method2, path2) => {
      const matcher = matchers[method2] || matchers[METHOD_NAME_ALL];
      const staticMatch = matcher[2][path2];
      if (staticMatch) {
        return staticMatch;
      }
      const match = path2.match(matcher[0]);
      if (!match) {
        return [[], emptyParam];
      }
      const index = match.indexOf("", 1);
      return [matcher[1][index], match];
    };
    return this.match(method, path);
  }
  #buildAllMatchers() {
    const matchers = /* @__PURE__ */ Object.create(null);
    Object.keys(this.#routes).concat(Object.keys(this.#middleware)).forEach((method) => {
      matchers[method] ||= this.#buildMatcher(method);
    });
    this.#middleware = this.#routes = void 0;
    return matchers;
  }
  #buildMatcher(method) {
    const routes = [];
    let hasOwnRoute = method === METHOD_NAME_ALL;
    [this.#middleware, this.#routes].forEach((r) => {
      const ownRoute = r[method] ? Object.keys(r[method]).map((path) => [path, r[method][path]]) : [];
      if (ownRoute.length !== 0) {
        hasOwnRoute ||= true;
        routes.push(...ownRoute);
      } else if (method !== METHOD_NAME_ALL) {
        routes.push(
          ...Object.keys(r[METHOD_NAME_ALL]).map((path) => [path, r[METHOD_NAME_ALL][path]])
        );
      }
    });
    if (!hasOwnRoute) {
      return null;
    } else {
      return buildMatcherFromPreprocessedRoutes(routes);
    }
  }
};

// node_modules/hono/dist/router/smart-router/router.js
var SmartRouter = class {
  name = "SmartRouter";
  #routers = [];
  #routes = [];
  constructor(init) {
    this.#routers = init.routers;
  }
  add(method, path, handler) {
    if (!this.#routes) {
      throw new Error(MESSAGE_MATCHER_IS_ALREADY_BUILT);
    }
    this.#routes.push([method, path, handler]);
  }
  match(method, path) {
    if (!this.#routes) {
      throw new Error("Fatal error");
    }
    const routers = this.#routers;
    const routes = this.#routes;
    const len = routers.length;
    let i = 0;
    let res;
    for (; i < len; i++) {
      const router = routers[i];
      try {
        for (let i2 = 0, len2 = routes.length; i2 < len2; i2++) {
          router.add(...routes[i2]);
        }
        res = router.match(method, path);
      } catch (e) {
        if (e instanceof UnsupportedPathError) {
          continue;
        }
        throw e;
      }
      this.match = router.match.bind(router);
      this.#routers = [router];
      this.#routes = void 0;
      break;
    }
    if (i === len) {
      throw new Error("Fatal error");
    }
    this.name = `SmartRouter + ${this.activeRouter.name}`;
    return res;
  }
  get activeRouter() {
    if (this.#routes || this.#routers.length !== 1) {
      throw new Error("No active router has been determined yet.");
    }
    return this.#routers[0];
  }
};

// node_modules/hono/dist/router/trie-router/node.js
var emptyParams = /* @__PURE__ */ Object.create(null);
var Node2 = class {
  #methods;
  #children;
  #patterns;
  #order = 0;
  #params = emptyParams;
  constructor(method, handler, children) {
    this.#children = children || /* @__PURE__ */ Object.create(null);
    this.#methods = [];
    if (method && handler) {
      const m = /* @__PURE__ */ Object.create(null);
      m[method] = { handler, possibleKeys: [], score: 0 };
      this.#methods = [m];
    }
    this.#patterns = [];
  }
  insert(method, path, handler) {
    this.#order = ++this.#order;
    let curNode = this;
    const parts = splitRoutingPath(path);
    const possibleKeys = [];
    for (let i = 0, len = parts.length; i < len; i++) {
      const p = parts[i];
      const nextP = parts[i + 1];
      const pattern = getPattern(p, nextP);
      const key = Array.isArray(pattern) ? pattern[0] : p;
      if (key in curNode.#children) {
        curNode = curNode.#children[key];
        if (pattern) {
          possibleKeys.push(pattern[1]);
        }
        continue;
      }
      curNode.#children[key] = new Node2();
      if (pattern) {
        curNode.#patterns.push(pattern);
        possibleKeys.push(pattern[1]);
      }
      curNode = curNode.#children[key];
    }
    curNode.#methods.push({
      [method]: {
        handler,
        possibleKeys: possibleKeys.filter((v, i, a) => a.indexOf(v) === i),
        score: this.#order
      }
    });
    return curNode;
  }
  #getHandlerSets(node, method, nodeParams, params) {
    const handlerSets = [];
    for (let i = 0, len = node.#methods.length; i < len; i++) {
      const m = node.#methods[i];
      const handlerSet = m[method] || m[METHOD_NAME_ALL];
      const processedSet = {};
      if (handlerSet !== void 0) {
        handlerSet.params = /* @__PURE__ */ Object.create(null);
        handlerSets.push(handlerSet);
        if (nodeParams !== emptyParams || params && params !== emptyParams) {
          for (let i2 = 0, len2 = handlerSet.possibleKeys.length; i2 < len2; i2++) {
            const key = handlerSet.possibleKeys[i2];
            const processed = processedSet[handlerSet.score];
            handlerSet.params[key] = params?.[key] && !processed ? params[key] : nodeParams[key] ?? params?.[key];
            processedSet[handlerSet.score] = true;
          }
        }
      }
    }
    return handlerSets;
  }
  search(method, path) {
    const handlerSets = [];
    this.#params = emptyParams;
    const curNode = this;
    let curNodes = [curNode];
    const parts = splitPath(path);
    const curNodesQueue = [];
    for (let i = 0, len = parts.length; i < len; i++) {
      const part = parts[i];
      const isLast = i === len - 1;
      const tempNodes = [];
      for (let j = 0, len2 = curNodes.length; j < len2; j++) {
        const node = curNodes[j];
        const nextNode = node.#children[part];
        if (nextNode) {
          nextNode.#params = node.#params;
          if (isLast) {
            if (nextNode.#children["*"]) {
              handlerSets.push(
                ...this.#getHandlerSets(nextNode.#children["*"], method, node.#params)
              );
            }
            handlerSets.push(...this.#getHandlerSets(nextNode, method, node.#params));
          } else {
            tempNodes.push(nextNode);
          }
        }
        for (let k = 0, len3 = node.#patterns.length; k < len3; k++) {
          const pattern = node.#patterns[k];
          const params = node.#params === emptyParams ? {} : { ...node.#params };
          if (pattern === "*") {
            const astNode = node.#children["*"];
            if (astNode) {
              handlerSets.push(...this.#getHandlerSets(astNode, method, node.#params));
              astNode.#params = params;
              tempNodes.push(astNode);
            }
            continue;
          }
          const [key, name, matcher] = pattern;
          if (!part && !(matcher instanceof RegExp)) {
            continue;
          }
          const child = node.#children[key];
          const restPathString = parts.slice(i).join("/");
          if (matcher instanceof RegExp) {
            const m = matcher.exec(restPathString);
            if (m) {
              params[name] = m[0];
              handlerSets.push(...this.#getHandlerSets(child, method, node.#params, params));
              if (Object.keys(child.#children).length) {
                child.#params = params;
                const componentCount = m[0].match(/\//)?.length ?? 0;
                const targetCurNodes = curNodesQueue[componentCount] ||= [];
                targetCurNodes.push(child);
              }
              continue;
            }
          }
          if (matcher === true || matcher.test(part)) {
            params[name] = part;
            if (isLast) {
              handlerSets.push(...this.#getHandlerSets(child, method, params, node.#params));
              if (child.#children["*"]) {
                handlerSets.push(
                  ...this.#getHandlerSets(child.#children["*"], method, params, node.#params)
                );
              }
            } else {
              child.#params = params;
              tempNodes.push(child);
            }
          }
        }
      }
      curNodes = tempNodes.concat(curNodesQueue.shift() ?? []);
    }
    if (handlerSets.length > 1) {
      handlerSets.sort((a, b) => {
        return a.score - b.score;
      });
    }
    return [handlerSets.map(({ handler, params }) => [handler, params])];
  }
};

// node_modules/hono/dist/router/trie-router/router.js
var TrieRouter = class {
  name = "TrieRouter";
  #node;
  constructor() {
    this.#node = new Node2();
  }
  add(method, path, handler) {
    const results = checkOptionalParameter(path);
    if (results) {
      for (let i = 0, len = results.length; i < len; i++) {
        this.#node.insert(method, results[i], handler);
      }
      return;
    }
    this.#node.insert(method, path, handler);
  }
  match(method, path) {
    return this.#node.search(method, path);
  }
};

// node_modules/hono/dist/hono.js
var Hono2 = class extends Hono {
  constructor(options = {}) {
    super(options);
    this.router = options.router ?? new SmartRouter({
      routers: [new RegExpRouter(), new TrieRouter()]
    });
  }
};

// src/config.mjs
import { createRequire } from "module";
function isNodeEnvironment() {
  if (typeof globalThis.addEventListener !== "undefined") {
    return false;
  }
  return true;
}
var appConfig;
function normalizeConfig(config) {
  if (config.token_prefix === "/" || config.token_prefix === "//" || config.token_prefix === "") {
    config.token_prefix = "/default/";
    config.default_password = true;
  }
  return config;
}
function loadConfig(onConfig) {
  if (!isNodeEnvironment()) {
    appConfig = {
      proxy_url: "http://localhost:5006",
      token_prefix: "/user22334455/",
      local_listen_port: 5006
    };
    console.log("Configuration loaded:", appConfig.proxy_url, "token configured:", Boolean(appConfig.token_prefix));
    appConfig = normalizeConfig(appConfig);
    onConfig(appConfig);
  } else {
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
      console.log(
        "Configuration loaded:",
        appConfig.proxy_url,
        "token configured:",
        Boolean(appConfig.token_prefix)
      );
      appConfig = normalizeConfig(appConfig);
      onConfig(appConfig);
    } catch (error) {
      console.error("Error loading the configuration file:", error);
    }
  }
}
function applyWorkerEnv(env) {
  if (!env) {
    return;
  }
  if (env.proxy_url) {
    globalThis.proxy_url = env.proxy_url;
  }
  if (env.token_prefix !== void 0) {
    globalThis.token_prefix = env.token_prefix;
  }
}
function getConfig() {
  if (isNodeEnvironment()) {
    if (appConfig === void 0) {
      return {
        proxy_url: globalThis.proxy_url || "http://localhost:5006",
        local_listen_port: globalThis.local_listen_port || 5006,
        token_prefix: globalThis.token_prefix || "/user22334455/"
      };
    } else {
      if (!("token_prefix" in appConfig)) {
        appConfig.token_prefix = globalThis.token_prefix || (process.env.NODE_ENV !== "test" ? "/user22334455/" : void 0);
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
  loginHosts.forEach((host) => {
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
  specialSitePatterns.map((pattern) => {
    if (url.includes(pattern)) {
      matched = true;
    }
  });
  return matched;
}

// text-asset:src/assets/homepage.html
var homepage_default = `<!DOCTYPE html>
<html lang="zh-Hans">

<head>
    <meta charset="UTF-8" />
    <meta http-equiv="X-UA-Compatible" content="IE=edge" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Siteproxy</title>
    <style>
        body {
            display: flex;
            justify-content: center;
            font-family: sans-serif;
            color: #a89e84;
            background-color: #fdf6e3;
            transition: background-color 0.3s, color 0.3s;
        }

        body.dark-mode {
            color: #dddddd;
            background-color: #000000;
        }

        .container {
            width: 80%;
        }

        h1 {
            display: inline-block;
            color: #a89e84;
            margin: 100px 0 62px 0;
        }

        .dark-mode h1 {
            color: #dddddd;
        }

        .logo {
            display: inline-block;
            margin-left: 10px;
            fill: #a89e84;
        }

        .dark-mode .logo svg {
            fill: #dddddd;
        }

        .search-box {
            width: 100%;
            padding: 10px;
            margin-bottom: 40px;
            font-size: 18px;
            color: #a89e84;
            border: 2px solid #a89e84;
            background-color: #f5f5f5;
            border-radius: 5px;
            outline: none;
            box-sizing: border-box;
        }

        .dark-mode .search-box {
            color: #ffffff;
            border-color: #777777;
            background-color: #333333;
        }

        .dark-mode {
            border-color: #777777;
            background-color: #333333;
        }

        .dark-mode {
            color: #ffffff;
            background-color: #555555;
        }

        .theme-toggle {
            position: fixed;
            top: 20px;
            right: 20px;
            cursor: pointer;
        }

        h3 {
            color: #a89e84;
            margin: 20px 0 10px 0;
        }

        .dark-mode h3 {
            color: #dddddd;
        }

        hr {
            border: 1px solid #a89e84;
            margin-bottom: 15px;
        }

        .dark-mode hr {
            border-color: #777777;
        }

        .websites {
            display: flex;
            flex-wrap: wrap;
        }

        .website {
            display: inline-block;
            padding: 5px 10px;
            margin: 10px 10px 10px 0;
            text-decoration: none;
            color: #a89e84;
            border: 2px solid #a89e84;
            background-color: #eee8d5;
            border-radius: 3px;
        }

        .dark-mode .website {
            color: #dddddd;
            border-color: #777777;
            background-color: #333333;
        }

        .footer {
            position: relative;
            width: 100%;
            margin: 100px 0 38px 0;
            text-align: center;
        }

        a {
            color: #a89e84;
            text-decoration: none;
        }

        .dark-mode a {
            color: #dddddd;
        }
    </style>
</head>

<body>
    <div class="theme-toggle">
        <svg viewBox="0 0 1024 1024" xmlns="http://www.w3.org/2000/svg" width="32" height="32">
            <path
                d="M736 624A399.52 399.52 0 0 1 352.48 110.944a416 416 0 1 0 599.616 449.344A397.728 397.728 0 0 1 736 624z"
                fill="#000000"></path>
        </svg>
    </div>
    <div class="container">
        <h1>Siteproxy</h1>
        <div class="logo">
            <a href="https://github.com/netptop/siteproxy" target="_blank">
                <svg role="img" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" width="32" height="32">
                    <title>GitHub</title>
                    <path
                        d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" />
                </svg>
            </a>
        </div>
        <div class="logo">
            <a href="https://t.me/siteproxy" target="_blank">
                <svg role="img" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" width="32" height="32">
                    <title>Telegram</title>
                    <path
                        d="M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z" />
                </svg>
            </a>
        </div>
        <div class="websites">
            <input type="text" class="search-box" placeholder="\u8F93\u5165\u8981\u8BBF\u95EE\u7684\u7F51\u5740\u3002\u3002\u3002" />
        </div>
        <h3>\u641C\u7D22\u5F15\u64CE</h3>
        <hr>
        <div class="websites">
            <div><a class="website" href="https://www.google.com" target="_blank">Google IPv4</a></div>
            <div><a class="website" href="https://ipv6.google.com" target="_blank">Google IPv6</a></div>
            <div><a class="website" href="https://duckduckgo.com" target="_blank">DuckDuckGo</a></div>
            <div><a class="website" href="https://www.bing.com" target="_blank">Bing</a></div>
        </div>
        <h3>\u5E38\u7528\u7F51\u7AD9</h3>
        <hr>
        <div class="websites">
            <div><a class="website" href="https://duckduckgo.com/aichat" target="_blank">DuckDuckGo AI Chat</a></div>
            <div><a class="website" href="https://zh.wikipedia.org/" target="_blank">Wikipedia</a></div>
            <div><a class="website" href="https://www.youtube.com/?gl=US" target="_blank">YouTube</a></div>
            <div><a class="website" href="https://x.com/" target="_blank">X / Twitter</a></div>
            <div><a class="website" href="https://www.apkmirror.com/" target="_blank">APKMirror</a></div>
            <div><a class="website" href="https://web.telegram.org/" target="_blank">Web Telegram</a></div>
        </div>
        <h3>\u65B0\u95FB\u7F51\u7AD9</h3>
        <hr>
        <div class="websites">
            <div><a class="website" href="https://www.voachinese.com/" target="_blank">\u7F8E\u56FD\u4E4B\u97F3</a></div>
            <div><a class="website" href="https://cn.nytimes.com/" target="_blank">\u7EBD\u7EA6\u65F6\u62A5</a></div>
            <div><a class="website" href="https://www.reuters.com/" target="_blank">\u8DEF\u900F\u793E</a></div>
            <div><a class="website" href="https://cn.wsj.com/" target="_blank">\u534E\u5C14\u8857\u65E5\u62A5</a></div>
            <div><a class="website" href="https://www.dw.com/zh/" target="_blank">\u5FB7\u56FD\u4E4B\u58F0</a></div>
            <div><a class="website" href="https://news.creaders.net/breaking/" target="_blank">\u4E07\u7EF4\u8BFB\u8005</a></div>
            <div><a class="website" href="https://udn.com/news/breaknews/" target="_blank">\u806F\u5408\u65B0\u805E\u7DB2</a></div>
            <div><a class="website" href="https://www.rfi.fr/cn/" target="_blank">\u6CD5\u56FD\u56FD\u9645\u5E7F\u64AD\u7535\u53F0</a></div>
            <div><a class="website" href="https://cnnews.chosun.com/" target="_blank">\u671D\u9C9C\u65E5\u62A5</a></div>
            <div><a class="website" href="https://std.stheadline.com/" target="_blank">\u661F\u5CF6\u65E5\u5831</a></div>
        </div>
        <h3>\u6D77\u5916\u8BBA\u575B</h3>
        <hr>
        <div class="websites">
            <div><a class="website" href="https://www.wenxuecity.com/" target="_blank">\u6587\u5B66\u57CE</a></div>
            <div><a class="website" href="https://www.6parknews.com/" target="_blank">\u7559\u56ED\u7F51</a></div>
            <div><a class="website" href="https://www.iask.ca/" target="_blank">\u52A0\u62FF\u5927\u5BB6\u56ED</a></div>
        </div>
        <div class="footer">
            <p>\u672C\u7AD9\u5185\u5BB9\u6E90\u81EA\u4E92\u8054\u7F51, \u5982\u6709\u5185\u5BB9\u4FB5\u72AF\u4E86\u4F60\u7684\u6743\u76CA, \u8BF7\u8054\u7CFB\u5220\u9664\u76F8\u5173\u5185\u5BB9, \u8054\u7CFB\u90AE\u7BB1: <a href="mailto:netptop@gmail.com">netptop@gmail.com</a></p>
            <p id="copyright"></p>
        </div>
    </div>
    <script>
        const currentYear = new Date().getFullYear();
        document.getElementById("copyright").innerHTML = "Copyright 2020-" + currentYear + " <a href='https://github.com/netptop/siteproxy' target='_blank'>siteproxy</a> All Rights Reserved";
    </script>
    <script>
        const searchBox = document.querySelector('.search-box');
        const themeToggle = document.querySelector('.theme-toggle');

        function getProxyRoot() {
            const path = window.location.pathname;
            return path.endsWith('/') ? path : path + '/';
        }

        function toProxyUrl(input) {
            const text = String(input).trim();
            if (!text) {
                return input;
            }

            const root = getProxyRoot();
            if (text.startsWith(root)) {
                return text;
            }

            try {
                const target = new URL(/^https?:\\/\\//i.test(text) ? text : 'https://' + text);
                if (target.protocol !== 'http:' && target.protocol !== 'https:') {
                    return input;
                }
                return root + target.protocol.slice(0, -1) + '/' + target.host + target.pathname + target.search + target.hash;
            } catch (error) {
                return input;
            }
        }

        document.querySelectorAll('.website').forEach((link) => {
            const href = link.getAttribute('href');
            if (href) {
                link.setAttribute('href', toProxyUrl(href));
            }
        });
        window.addEventListener('load', () => {
            const theme = localStorage.getItem('theme');
            if (theme === 'dark-mode') {
                document.body.classList.add('dark-mode');
                const svg = themeToggle.querySelector('svg');
                svg.innerHTML = \`<path d="M511.998465 305.797661c-113.855094 0-206.190059 92.332918-206.190059 206.182896 0 113.888863 92.334965 206.145034 206.190059 206.145034 113.89398 0 206.154243-92.295056 206.154243-206.145034S625.892445 305.797661 511.998465 305.797661L511.998465 305.797661zM511.998465 202.705702c18.992563 0 34.364669-15.371082 34.364669-34.322713L546.363134 99.652628c0-18.9854-15.372106-34.362622-34.364669-34.362622-18.9854 0-34.363645 15.377222-34.363645 34.362622l0 68.730361C477.63482 187.367365 493.013065 202.705702 511.998465 202.705702L511.998465 202.705702zM511.998465 821.216527c-18.9854 0-34.363645 15.415085-34.363645 34.362622l0 68.728314c0 19.024286 15.378246 34.401508 34.363645 34.401508 18.992563 0 34.364669-15.377222 34.364669-34.401508L546.363134 855.579149C546.363134 836.631612 530.990005 821.216527 511.998465 821.216527L511.998465 821.216527zM924.306952 477.618958l-68.728314 0c-18.990516 0-34.367739 15.375176-34.367739 34.361599 0 18.989493 15.377222 34.362622 34.367739 34.362622l68.728314 0c19.024286 0 34.401508-15.373129 34.401508-34.362622C958.70846 492.995157 943.331237 477.618958 924.306952 477.618958L924.306952 477.618958zM202.71133 511.98158c0-18.986423-15.371082-34.361599-34.363645-34.361599l-68.693522 0c-18.948561 0-34.363645 15.375176-34.363645 34.361599 0 18.989493 15.415085 34.362622 34.363645 34.362622l68.732407 0C187.37197 546.344203 202.71133 530.97005 202.71133 511.98158L202.71133 511.98158zM779.289114 293.326629l48.585555-48.583508c13.443174-13.443174 13.443174-35.18536 0-48.585555-13.400195-13.405311-35.18229-13.405311-48.585555 0l-48.626487 48.585555c-13.367449 13.403265-13.367449 35.218106 0 48.583508C744.029052 306.730916 765.810125 306.730916 779.289114 293.326629L779.289114 293.326629zM244.710886 730.633463l-48.586578 48.624441c-13.404288 13.366426-13.404288 35.146475 0 48.585555 13.405311 13.44215 35.149545 13.44215 48.586578 0l48.586578-48.585555c13.404288-13.43908 13.443174-35.218106 0-48.624441C279.89727 717.270107 258.153036 717.270107 244.710886 730.633463L244.710886 730.633463zM779.289114 730.633463c-13.440104-13.364379-35.222199-13.364379-48.626487 0-13.405311 13.366426-13.367449 35.147498 0 48.624441l48.626487 48.585555c13.365402 13.44215 35.146475 13.44215 48.585555 0 13.443174-13.401218 13.443174-35.180244 0-48.585555L779.289114 730.633463 779.289114 730.633463zM244.710886 196.120726c-13.438057-13.405311-35.18229-13.405311-48.586578 0-13.404288 13.403265-13.404288 35.145451 0 48.584532l48.586578 48.584532c13.405311 13.405311 35.187407 13.443174 48.586578 0 13.443174-13.365402 13.404288-35.180244 0-48.584532L244.710886 196.120726 244.710886 196.120726zM244.710886 196.120726" fill="#ffffff"></path>\`;
            }
        });

        themeToggle.addEventListener('click', () => {
            document.body.classList.toggle('dark-mode');
            const svg = themeToggle.querySelector('svg');
            if (document.body.classList.contains('dark-mode')) {
                localStorage.setItem('theme', 'dark-mode');
                svg.innerHTML = \`<path d="M511.998465 305.797661c-113.855094 0-206.190059 92.332918-206.190059 206.182896 0 113.888863 92.334965 206.145034 206.190059 206.145034 113.89398 0 206.154243-92.295056 206.154243-206.145034S625.892445 305.797661 511.998465 305.797661L511.998465 305.797661zM511.998465 202.705702c18.992563 0 34.364669-15.371082 34.364669-34.322713L546.363134 99.652628c0-18.9854-15.372106-34.362622-34.364669-34.362622-18.9854 0-34.363645 15.377222-34.363645 34.362622l0 68.730361C477.63482 187.367365 493.013065 202.705702 511.998465 202.705702L511.998465 202.705702zM511.998465 821.216527c-18.9854 0-34.363645 15.415085-34.363645 34.362622l0 68.728314c0 19.024286 15.378246 34.401508 34.363645 34.401508 18.992563 0 34.364669-15.377222 34.364669-34.401508L546.363134 855.579149C546.363134 836.631612 530.990005 821.216527 511.998465 821.216527L511.998465 821.216527zM924.306952 477.618958l-68.728314 0c-18.990516 0-34.367739 15.375176-34.367739 34.361599 0 18.989493 15.377222 34.362622 34.367739 34.362622l68.728314 0c19.024286 0 34.401508-15.373129 34.401508-34.362622C958.70846 492.995157 943.331237 477.618958 924.306952 477.618958L924.306952 477.618958zM202.71133 511.98158c0-18.986423-15.371082-34.361599-34.363645-34.361599l-68.693522 0c-18.948561 0-34.363645 15.375176-34.363645 34.361599 0 18.989493 15.415085 34.362622 34.363645 34.362622l68.732407 0C187.37197 546.344203 202.71133 530.97005 202.71133 511.98158L202.71133 511.98158zM779.289114 293.326629l48.585555-48.583508c13.443174-13.443174 13.443174-35.18536 0-48.585555-13.400195-13.405311-35.18229-13.405311-48.585555 0l-48.626487 48.585555c-13.367449 13.403265-13.367449 35.218106 0 48.583508C744.029052 306.730916 765.810125 306.730916 779.289114 293.326629L779.289114 293.326629zM244.710886 730.633463l-48.586578 48.624441c-13.404288 13.366426-13.404288 35.146475 0 48.585555 13.405311 13.44215 35.149545 13.44215 48.586578 0l48.586578-48.585555c13.404288-13.43908 13.443174-35.218106 0-48.624441C279.89727 717.270107 258.153036 717.270107 244.710886 730.633463L244.710886 730.633463zM779.289114 730.633463c-13.440104-13.364379-35.222199-13.364379-48.626487 0-13.405311 13.366426-13.367449 35.147498 0 48.624441l48.626487 48.585555c13.365402 13.44215 35.146475 13.44215 48.585555 0 13.443174-13.401218 13.443174-35.180244 0-48.585555L779.289114 730.633463 779.289114 730.633463zM244.710886 196.120726c-13.438057-13.405311-35.18229-13.405311-48.586578 0-13.404288 13.403265-13.404288 35.145451 0 48.584532l48.586578 48.584532c13.405311 13.405311 35.187407 13.443174 48.586578 0 13.443174-13.365402 13.404288-35.180244 0-48.584532L244.710886 196.120726 244.710886 196.120726zM244.710886 196.120726" fill="#ffffff"></path>\`;
            } else {
                localStorage.setItem('theme', 'light-mode');
                svg.innerHTML = \`<path d="M736 624A399.52 399.52 0 0 1 352.48 110.944a416 416 0 1 0 599.616 449.344A397.728 397.728 0 0 1 736 624z" fill="#000000"></path>\`;
            }
        });

        searchBox.addEventListener('keyup', (event) => {
            if (event.key === 'Enter') {
                navigate();
            }
        });

        function navigate() {
            let inputText = searchBox.value.trim();
            if (!inputText.startsWith('http://') && !inputText.startsWith('https://')) {
                inputText = 'https://' + inputText;
            }
            window.open(toProxyUrl(inputText), '_blank');
        }
    </script>
</body>
</html>
`;

// text-asset:src/assets/client.js
var client_default = `/*
 * Deobfuscated from siteproxy 2.7.11 (bundle.mjs).
 * Generated with Node 22.14.0 + webcrack 2.15.1 plus a local string-array prepass.
 * This is a reverse-engineered equivalent, not the original source.
 * See README.md in this directory for scope and limitations.
 */
(function () {
    if (!window.siteproxy_injected_flag) {
        window.siteproxy_injected_flag = true;
        try {
            console.log("[siteproxy] Injected script start");
            if (window.siteproxyLog) {
                window.siteproxyLog("[siteproxy] injected script starting");
            }
            window.addEventListener("popstate", function (event) {
                if (window.siteproxyLog) {
                    window.siteproxyLog("[siteproxy] popstate", window.location.href);
                }
            });
            window.addEventListener("hashchange", function (event) {
                if (window.siteproxyLog) {
                    window.siteproxyLog("[siteproxy] hashchange", event.newURL);
                }
            });
            window.___URL = window.URL;
            (function () {
                if (typeof Proxy === "undefined") {
                    window.Proxy = function (target, handler) {
                        console.warn("Proxy unsupported; falling back to direct overrides");
                        return target;
                    };
                }
                function rewriteUrlFallback(url) {
                    if (!url || url.startsWith(proxy_url_prefix)) {
                        return url;
                    }
                    const proxyHost = config_proxy_url.substring(config_proxy_url.indexOf("//") + 2);
                    let strippedProxy = false;
                    if (url.startsWith(config_proxy_url)) {
                        url = url.substring(config_proxy_url.length);
                        strippedProxy = true;
                    } else if (url.startsWith(config_proxy_url.replace("http://", "https://"))) {
                        url = url.substring(config_proxy_url.replace("http://", "https://").length);
                        strippedProxy = true;
                    } else if (url.startsWith("//" + proxyHost)) {
                        url = url.substring(("//" + proxyHost).length);
                        strippedProxy = true;
                    }
                    if (url.match(new RegExp("^[a-z]+://", "i"))) {
                        const protocol = url.split("://")[0].toLowerCase();
                        if (protocol !== "http" && protocol !== "https" && protocol !== "ftp") {
                            return url;
                        }
                    }
                    if (url.startsWith("data:")) {
                        return url;
                    }
                    if (url.match(new RegExp("ftp://", "i"))) {
                        return url;
                    }
                    if (url.match(new RegExp("^https?://", "i"))) {
                        return url;
                    }
                    const absoluteUrlPattern = new RegExp("()(https?://|//)([^\\\\s]+)", "g");
                    let result = "";
                    let lastIndex = 0;
                    let match;
                    let replaced = false;
                    while ((match = absoluteUrlPattern.exec(url)) !== null) {
                        replaced = true;
                        const matchIndex = match.index;
                        const scheme = match[2];
                        const rest = match[3];
                        result += url.substring(lastIndex, matchIndex);
                        const normalizedProtocol = scheme === "//" ? "https" : scheme.replace("://", "").toLowerCase();
                        const rewritten = proxy_url_prefix + normalizedProtocol + "/" + rest;
                        result += rewritten;
                        lastIndex = absoluteUrlPattern.lastIndex;
                    }
                    result += url.substring(lastIndex);
                    url = result;
                    let proxyBase = proxy_url_prefix + proxy_real_protocol + "/" + proxy_real_host;
                    let proxyPrefix = proxy_url_prefix;
                    if (url.startsWith("//")) {
                        url = proxyPrefix + "/https/" + url.slice(2);
                        url = url.replace("//https", "/https");
                    } else if (url.startsWith("/") && !strippedProxy) {
                        url = proxyBase + url;
                    }
                    if (url.match(new RegExp("^[a-z]+://", "i")) && !replaced) {
                        return url;
                    }
                    return url;
                }
                window.siteproxyRegReplacementFallback = rewriteUrlFallback;
                function removeProxyPrefixFallback(url) {
                    if (!url) {
                        return url;
                    }
                    if (url.startsWith(proxy_url_prefix)) {
                        url = url.replace(proxy_url_prefix, "");
                    }
                    if (url.match(new RegExp("^[a-z]+://", "i"))) {
                        return url;
                    }
                    let tokenPrefix = config_token_prefix;
                    if (tokenPrefix.startsWith("/")) {
                        tokenPrefix = tokenPrefix.substring(1);
                    }
                    if (url.startsWith(tokenPrefix)) {
                        url = url.substring(tokenPrefix.length);
                    }
                    let protocol = url.split("/")[0].toLowerCase();
                    if (protocol === "http" || protocol === "https") {
                        url = url.replace(protocol + "/", protocol + "://");
                    } else {
                        url = proxy_real_protocol + "://" + proxy_real_host + "/" + url;
                    }
                    return url;
                }
                window.removeProxyPrefixFallback = removeProxyPrefixFallback;
                window.removeProxyPrefix = (url) => window.urlMeta.unrewrite(url);
                function rewriteUrl(url, protocol, host) {
                    if (!url.startsWith(config_proxy_url)) {
                        return removeProxyPrefixFallback(url);
                    }
                    let path = url.replace(config_proxy_url, "").replace(new RegExp("^/+", ""), "");
                    let prefix = "p";
                    while (true) {
                        if (path.startsWith(prefix)) {
                            path = path.substring(prefix.length);
                        } else if (path.startsWith("/" + prefix)) {
                            path = path.substring(1 + prefix.length);
                        } else {
                            break;
                        }
                    }
                    let tokenPrefix = config_token_prefix ? config_token_prefix.substring(1) : "";
                    while (true) {
                        if (path.startsWith(tokenPrefix)) {
                            path = path.substring(tokenPrefix.length);
                        } else if (path.startsWith("/" + tokenPrefix)) {
                            path = path.substring(1 + tokenPrefix.length);
                        } else {
                            break;
                        }
                    }
                    path = path.replace(new RegExp("^/+", ""), "");
                    if (!path) {
                        return protocol + "://" + host + "/";
                    }
                    const protocolMatch = path.match(
                        new RegExp(
                            "^(http|https|ftp|file|data|javascript|mailto|tel|sms|ssh|vbscript|about|chrome|view-source|webcal|content)/",
                            "i"
                        )
                    );
                    if (protocolMatch) {
                        const scheme = protocolMatch[1].toLowerCase();
                        let rest = path.substring(protocolMatch[0].length).replace(new RegExp("^/+", ""), "");
                        const absoluteUrl = scheme + "://" + rest;
                        try {
                            const parsedUrl = new URL(absoluteUrl);
                            if (parsedUrl.hostname === "localhost") {
                                return url;
                            }
                            return parsedUrl.href;
                        } catch (error) {
                            console.error("URL unrewrite inner error:", error);
                            const pathStart = rest.indexOf("/") !== -1 ? rest.indexOf("/") : rest.length;
                            const hostPart = rest.substring(0, pathStart);
                            const pathPart =
                                pathStart < rest.length
                                    ? "/" + rest.substring(pathStart).replace(new RegExp("^/+", ""), "")
                                    : "";
                            return scheme + "://" + hostPart + pathPart;
                        }
                    } else {
                        const rootPath = "/" + path.replace(new RegExp("^/+", ""), "");
                        return protocol + "://" + host + rootPath;
                    }
                }
                window.getRefererFromLocation = rewriteUrl;
                class URLMeta {
                    constructor(href = window.location.href, frameName = "") {
                        this.baseUrl = new URL(removeProxyPrefixFallback(href));
                        this.frameName = frameName;
                    }
                    rewrite(input) {
                        const originalValue = input;
                        if (input && typeof input === "object" && input.href && typeof input.href === "string") {
                            input = input.href;
                        } else if (input instanceof URL) {
                            input = input.href;
                        }
                        if (typeof input !== "string") {
                            return originalValue;
                        }
                        const value = input;
                        if (window.siteproxyLog) {
                            window.siteproxyLog("[URLMeta.rewrite] input:", input);
                        }
                        if (input.indexOf("http://localhost:5006/results?search_query=test") != -1) {
                        }
                        if (input.startsWith("data:")) {
                            return input;
                        }
                        if (input.match(new RegExp("^data:", "i"))) {
                            return input;
                        }
                        try {
                            if (!input || input.startsWith(proxy_url_prefix)) {
                                return input;
                            }
                            if (config_token_prefix && input.startsWith(config_token_prefix)) {
                                return input;
                            }
                            if (input.includes(" ")) {
                                return rewriteUrlFallback(input);
                            }
                            if (input.match(new RegExp("^[a-z]+://", "i"))) {
                                const protocol = input.split("://")[0].toLowerCase();
                                if (!["http", "https"].includes(protocol)) {
                                    return input;
                                }
                            }
                            if (input.startsWith("//")) {
                                const proxyHost = config_proxy_url.substring(config_proxy_url.indexOf("//") + 2);
                                if (input.startsWith("//" + proxyHost)) {
                                    return value;
                                }
                                input = "https:" + input;
                            }
                            let host = "";
                            const schemeIndex = input.indexOf("://");
                            if (schemeIndex !== -1) {
                                host = input.slice(schemeIndex + 3);
                            } else if (input.startsWith("//")) {
                                host = input.slice(2);
                            }
                            if (host) {
                                const pathStart = host.search(new RegExp("[/?#]", ""));
                                if (pathStart !== -1) {
                                    host = host.slice(0, pathStart);
                                }
                            }
                            let portMatch = host ? host.match(new RegExp(":(\\\\d{1,5})$", "")) : null;
                            let port = portMatch ? portMatch[1] : "";
                            let parsedUrl = new URL(input, this.baseUrl.href);
                            let proxyHost2 = config_proxy_url.substring(config_proxy_url.indexOf("//") + 2);
                            if (proxyHost2.endsWith("/")) {
                                proxyHost2 = proxyHost2.slice(0, -1);
                            }
                            if (parsedUrl.origin === window.location.origin || parsedUrl.host === proxyHost2) {
                                const tokenPrefix = config_token_prefix || "";
                                if (tokenPrefix && parsedUrl.pathname.startsWith(tokenPrefix)) {
                                    return value;
                                }
                                if (window.siteproxyLog) {
                                    window.siteproxyLog(
                                        "[URLMeta.rewrite] proxy origin missing token prefix",
                                        parsedUrl.href,
                                        tokenPrefix
                                    );
                                }
                                if (parsedUrl.protocol === "blob:") {
                                    return value;
                                }
                                const proxyProtocol = proxy_real_protocol;
                                const proxyRealHost = proxy_real_host;
                                const path = parsedUrl.pathname + parsedUrl.search + parsedUrl.hash;
                                const hostPath = proxyRealHost + path;
                                const rewritten = proxy_url_prefix + proxyProtocol + "/" + hostPath;
                                if (window.siteproxyLog) {
                                    window.siteproxyLog("[URLMeta.rewrite] output:", rewritten);
                                }
                                return rewritten;
                            }
                            if (this.isSpecialScheme(parsedUrl.protocol)) {
                                return value;
                            }
                            let targetProtocol = parsedUrl.protocol.replace(":", "");
                            let targetHost = parsedUrl.hostname;
                            const defaultPort = targetProtocol === "http" ? "80" : "443";
                            if (port) {
                                targetHost += ":" + port;
                            } else if (parsedUrl.port && parsedUrl.port !== defaultPort) {
                                targetHost += ":" + parsedUrl.port;
                            }
                            let path2 = parsedUrl.pathname + parsedUrl.search + parsedUrl.hash;
                            let hostPath2 = targetHost + path2;
                            const rewritten2 = proxy_url_prefix + targetProtocol + "/" + hostPath2;
                            if (window.siteproxyLog) {
                                window.siteproxyLog("[URLMeta.rewrite] output:", rewritten2);
                            }
                            return rewritten2;
                        } catch (error) {
                            console.error("URL rewrite error:", error);
                            return rewriteUrlFallback(value);
                        }
                    }
                    isSpecialScheme(url) {
                        return [
                            "blob:",
                            "javascript:",
                            "mailto:",
                            "#",
                            "about:",
                            "chrome:",
                            "data:",
                            "ftp:",
                            "file:",
                            "tel:",
                            "sms:",
                            "view-source:",
                            "webcal:",
                            "content:",
                            "ssh:",
                            "vbscript:"
                        ].some((prefix) => url.startsWith(prefix));
                    }
                    unrewrite(input) {
                        try {
                            const originalValue = input;
                            if (input && typeof input === "object" && input.href && typeof input.href === "string") {
                                input = input.href;
                            } else if (input instanceof URL) {
                                input = input.href;
                            }
                            if (typeof input !== "string") {
                                return originalValue;
                            }
                            if (window.siteproxyLog) {
                                window.siteproxyLog("[URLMeta.unrewrite] input:", input);
                            }
                            if (!input.startsWith(proxy_url_prefix)) {
                                try {
                                    const parsedUrl = new URL(input);
                                    if (parsedUrl.origin === window.location.origin) {
                                        const path = parsedUrl.pathname + parsedUrl.search + parsedUrl.hash;
                                        const absoluteUrl = proxy_real_protocol + "://" + proxy_real_host + path;
                                        if (window.siteproxyLog) {
                                            window.siteproxyLog("[URLMeta.unrewrite] output (base path):", absoluteUrl);
                                        }
                                        return absoluteUrl;
                                    }
                                } catch (error) {
                                    console.error("URL origin check error:", error);
                                }
                                return input;
                            }
                            let url = input.replace(proxy_url_prefix, "");
                            let tokenPrefix = config_token_prefix ? config_token_prefix.substring(1) : "";
                            if (window.siteproxyLog) {
                                window.siteproxyLog(
                                    "[URLMeta.unrewrite] proxy_url_prefix:",
                                    proxy_url_prefix,
                                    "tokenShort:",
                                    tokenPrefix
                                );
                            }
                            while (true) {
                                if (url.startsWith(tokenPrefix)) {
                                    url = url.substring(tokenPrefix.length);
                                } else if (url.startsWith("/" + tokenPrefix)) {
                                    url = url.substring(1 + tokenPrefix.length);
                                } else {
                                    break;
                                }
                            }
                            url = url.replace(new RegExp("^/+", ""), "");
                            if (window.siteproxyLog) {
                                window.siteproxyLog("[URLMeta.unrewrite] clean after stripping:", url);
                            }
                            if (!url) {
                                return proxy_real_protocol + "://" + proxy_real_host + "/";
                            }
                            const protocolMatch = url.match(
                                new RegExp(
                                    "^(http|https|ftp|file|data|javascript|mailto|tel|sms|ssh|vbscript|about|chrome|view-source|webcal|content)/",
                                    "i"
                                )
                            );
                            if (protocolMatch) {
                                const scheme = protocolMatch[1].toLowerCase();
                                const rest = url.substring(protocolMatch[0].length);
                                const absoluteUrl = scheme + "://" + rest;
                                try {
                                    const parsedUrl = new URL(absoluteUrl);
                                    if (parsedUrl.hostname === "localhost") {
                                        return input;
                                    }
                                    const href = parsedUrl.href;
                                    if (window.siteproxyLog) {
                                        window.siteproxyLog("[URLMeta.unrewrite] output:", href);
                                    }
                                    return href;
                                } catch (error) {
                                    console.error("URL unrewrite inner error:", error);
                                    const pathStart = rest.indexOf("/") !== -1 ? rest.indexOf("/") : rest.length;
                                    const host = rest.substring(0, pathStart);
                                    const path =
                                        pathStart < rest.length
                                            ? "/" + rest.substring(pathStart).replace(new RegExp("^/+", ""), "")
                                            : "";
                                    const url = scheme + "://" + host + path;
                                    if (window.siteproxyLog) {
                                        window.siteproxyLog("[URLMeta.unrewrite] output fallback:", url);
                                    }
                                    return url;
                                }
                            } else {
                                const rootPath = "/" + url.replace(new RegExp("^/+", ""), "");
                                const defaultUrl = proxy_real_protocol + "://" + proxy_real_host + rootPath;
                                if (window.siteproxyLog) {
                                    window.siteproxyLog("[URLMeta.unrewrite] output default:", defaultUrl);
                                }
                                return defaultUrl;
                            }
                        } catch (error) {
                            console.error("URL unrewrite error:", error);
                            return removeProxyPrefixFallback(input);
                        }
                    }
                }
                window.urlMeta = new URLMeta();
                function getHostFromProxyPrefixedURL(url) {
                    return new URLMeta().unrewrite(url).split("/")[2] || proxy_real_host;
                }
                window.getHostFromProxyPrefixedURL = getHostFromProxyPrefixedURL;
                function getPathnameFromProxyPrefixedURL(url) {
                    if (!url || typeof url !== "string") {
                        return "/";
                    }
                    if (!url.startsWith(proxy_url_prefix)) {
                        return "/";
                    }
                    try {
                        const unrewritten = window.urlMeta.unrewrite(url);
                        if (unrewritten.startsWith(proxy_url_prefix)) {
                            return "/";
                        }
                        const parsedUrl = new URL(unrewritten);
                        return parsedUrl.pathname || "/";
                    } catch (error) {
                        console.error("getPathnameFromProxyPrefixedURL error:", error);
                        const rest = url.substring(proxy_url_prefix.length);
                        const parts = rest.split("/");
                        if (parts.length > 2) {
                            const path = parts.slice(2).join("/").replace(new RegExp("^/+", ""), "");
                            return "/" + path;
                        }
                        return "/";
                    }
                }
                window.getPathnameFromProxyPrefixedURL = getPathnameFromProxyPrefixedURL;
                function getProtocolFromProxyPrefixedURL(url) {
                    if (!url || typeof url !== "string") {
                        return proxy_real_protocol;
                    }
                    const unrewritten = new URLMeta().unrewrite(url);
                    if (unrewritten.startsWith(proxy_url_prefix)) {
                        return proxy_real_protocol;
                    }
                    try {
                        return new URL(unrewritten).protocol.replace(":", "");
                    } catch (error) {
                        console.error("getProtocolFromProxyPrefixedURL error:", error);
                        return proxy_real_protocol;
                    }
                }
                window.getProtocolFromProxyPrefixedURL = getProtocolFromProxyPrefixedURL;
                function setProtocolFromProxyPrefixedURL(url, protocol) {
                    if (!url || typeof url !== "string") {
                        return url;
                    }
                    if (!url.startsWith(proxy_url_prefix)) {
                        return url;
                    }
                    try {
                        const unrewritten = window.urlMeta.unrewrite(url);
                        const parsedUrl = new URL(unrewritten);
                        if (protocol) {
                            if (protocol !== "http" && protocol !== "https") {
                                throw new Error("Invalid protocol: " + protocol);
                            }
                            parsedUrl.protocol = protocol + ":";
                        }
                        const host = parsedUrl.hostname + (parsedUrl.port ? ":" + parsedUrl.port : "");
                        const path = parsedUrl.pathname + parsedUrl.search + parsedUrl.hash;
                        return proxy_url_prefix + parsedUrl.protocol.replace(":", "") + "/" + host + path;
                    } catch (error) {
                        console.error("setProtocol error:", error);
                        const rest = url.substring(proxy_url_prefix.length);
                        const parts = rest.split("/");
                        if (parts.length >= 1) {
                            parts[0] = protocol || parts[0];
                            return proxy_url_prefix + parts.join("/");
                        }
                        return url;
                    }
                }
                window.setProtocolFromProxyPrefixedURL = setProtocolFromProxyPrefixedURL;
            })();
            (function () {
                var originalWindowOpen = window.open;
                window.open = new Proxy(originalWindowOpen, {
                    apply(callback, thisArg, args) {
                        try {
                            let [url, target, features] = args;
                            args[0] = window.urlMeta.rewrite(url);
                            return Reflect.apply(callback, thisArg, args);
                        } catch (error) {
                            console.error("window.open trap error:", error);
                            return originalWindowOpen.apply(thisArg, args);
                        }
                    }
                });
                var originalPushState = History.prototype.pushState;
                var originalReplaceState = History.prototype.replaceState;
                if (window.siteproxyLog) {
                    window.siteproxyLog("[siteproxy] Overriding History.pushState/replaceState");
                }
                console.log("[siteproxy] Overriding History.pushState/replaceState");
                if (window.self === window.top) {
                    History.prototype.pushState = function (state, title, url) {
                        try {
                            console.log("[siteproxy] pushState called", url);
                            if (window.siteproxyLog) {
                                window.siteproxyLog("[pushState] original url:", url);
                            }
                            url = window.urlMeta.rewrite(url);
                            if (window.siteproxyLog) {
                                window.siteproxyLog("[pushState] rewritten url:", url);
                            }
                            return originalPushState.call(this, state, title, url);
                        } catch (error) {
                            console.error("pushState trap error:", error);
                            return originalPushState.call(this, state, title, url);
                        }
                    };
                    History.prototype.replaceState = function (state, title, url) {
                        try {
                            console.log("[siteproxy] replaceState called", url);
                            if (window.siteproxyLog) {
                                window.siteproxyLog("[replaceState] original url:", url);
                            }
                            url = window.urlMeta.rewrite(url);
                            if (window.siteproxyLog) {
                                window.siteproxyLog("[replaceState] rewritten url:", url);
                            }
                            return originalReplaceState.call(this, state, title, url);
                        } catch (error) {
                            console.error("replaceState trap error:", error);
                            return originalReplaceState.call(this, state, title, url);
                        }
                    };
                }
                History.prototype.___pushState = originalPushState;
                History.prototype.___replaceState = originalReplaceState;
                const originalLocation = window.location;
                function isInvalidLocationValue(value) {
                    if (value == null) {
                        return true;
                    }
                    if (typeof value === "object" && !(value instanceof URL)) {
                        try {
                            return String(value) === "[object Object]";
                        } catch (error) {
                            return true;
                        }
                    }
                    if (
                        typeof value === "string" &&
                        (value === "[object Object]" || value === "undefined" || value === "null")
                    ) {
                        return true;
                    }
                    return false;
                }
                class LocationWrapper {
                    constructor(location) {
                        this.originalLocation = location;
                    }
                    toString() {
                        return window.urlMeta.unrewrite(this.originalLocation.href);
                    }
                    assign(value) {
                        if (isInvalidLocationValue(value)) {
                            console.warn("[LocationWrapper.assign] rejecting non-URL value:", value);
                            return;
                        }
                        if (window.siteproxyLog) {
                            window.siteproxyLog("[LocationWrapper.assign] original url:", value);
                        }
                        const rewritten = window.urlMeta.rewrite(value);
                        if (window.siteproxyLog) {
                            window.siteproxyLog("[LocationWrapper.assign] rewritten url:", rewritten);
                        }
                        if (rewritten === this.originalLocation.href) {
                            return;
                        }
                        this.originalLocation.assign(rewritten);
                    }
                    reload(force = false) {
                        this.originalLocation.reload(force);
                    }
                    replace(value) {
                        if (isInvalidLocationValue(value)) {
                            console.warn("[LocationWrapper.replace] rejecting non-URL value:", value);
                            return;
                        }
                        if (window.siteproxyLog) {
                            window.siteproxyLog("[LocationWrapper.replace] original url:", value);
                        }
                        const rewritten = window.urlMeta.rewrite(value);
                        if (window.siteproxyLog) {
                            window.siteproxyLog("[LocationWrapper.replace] rewritten url:", rewritten);
                        }
                        if (rewritten === this.originalLocation.href) {
                            return;
                        }
                        this.originalLocation.replace(rewritten);
                    }
                    get href() {
                        const href = window.urlMeta.unrewrite(this.originalLocation.href);
                        return href;
                    }
                    set href(value) {
                        if (isInvalidLocationValue(value)) {
                            console.warn("[LocationWrapper.set href] rejecting non-URL value:", value);
                            return;
                        }
                        if (window.siteproxyLog) {
                            window.siteproxyLog("[LocationWrapper.set href] original value:", value);
                        }
                        const rewritten = window.urlMeta.rewrite(value);
                        if (window.siteproxyLog) {
                            window.siteproxyLog("[LocationWrapper.set href] rewritten:", rewritten);
                        }
                        if (rewritten === this.originalLocation.href) {
                            return;
                        }
                        this.originalLocation.href = rewritten;
                    }
                    get origin() {
                        return proxy_real_protocol + "://" + proxy_real_host;
                    }
                    get protocol() {
                        return getProtocolFromProxyPrefixedURL(this.originalLocation.href) + ":";
                    }
                    set protocol(value) {
                        const protocol = value.replace(":", "");
                        const newHref = setProtocolFromProxyPrefixedURL(this.originalLocation.href, protocol);
                        if (newHref === this.originalLocation.href) {
                            return;
                        }
                        this.originalLocation.href = newHref;
                    }
                    get pathname() {
                        return getPathnameFromProxyPrefixedURL(this.originalLocation.href);
                    }
                    set pathname(value) {}
                    get host() {
                        return getHostFromProxyPrefixedURL(this.originalLocation.href);
                    }
                    set host(value) {}
                    get search() {
                        return this.originalLocation.search;
                    }
                    set search(value) {}
                    get hash() {
                        return this.originalLocation.hash;
                    }
                    set hash(value) {
                        this.originalLocation.hash = value;
                    }
                    get hostname() {
                        let host = getHostFromProxyPrefixedURL(this.originalLocation.href);
                        const colonIndex = host.indexOf(":");
                        if (colonIndex !== -1) {
                            host = host.substring(0, colonIndex);
                        }
                        return host;
                    }
                    set hostname(value) {}
                    get port() {
                        const host = getHostFromProxyPrefixedURL(this.originalLocation.href);
                        const colonIndex = host.indexOf(":");
                        let port = "";
                        if (colonIndex !== -1) {
                            port = host.substring(colonIndex + 1);
                        }
                        return port;
                    }
                    set port(value) {}
                }
                let locationWrapper = new LocationWrapper(originalLocation);
                if (window.siteproxyLog) {
                    window.siteproxyLog("[siteproxy] Creating LocationWrapper and assigning to window.___location");
                }
                console.log("[siteproxy] Creating LocationWrapper and assigning to window.___location");
                window.___location = locationWrapper;
                document.___location = window.___location;
                Object.defineProperty(window, "___location", {
                    set: function (value) {
                        if (isInvalidLocationValue(value)) {
                            console.warn("[window.___location setter] rejecting non-URL value:", value);
                            return;
                        }
                        const stringValue = String(value);
                        if (window.siteproxyLog) {
                            window.siteproxyLog("[window.___location setter] original:", stringValue);
                        }
                        const rewritten = window.urlMeta.rewrite(stringValue);
                        if (window.siteproxyLog) {
                            window.siteproxyLog("[window.___location setter] rewritten:", rewritten);
                        }
                        if (rewritten === locationWrapper.originalLocation.href) {
                            return;
                        }
                        locationWrapper.originalLocation.href = rewritten;
                    },
                    get: function () {
                        return locationWrapper;
                    },
                    configurable: true
                });
                Object.defineProperty(document, "___location", {
                    set: function (value) {
                        if (isInvalidLocationValue(value)) {
                            console.warn("[document.___location setter] rejecting non-URL value:", value);
                            return;
                        }
                        const stringValue = String(value);
                        if (window.siteproxyLog) {
                            window.siteproxyLog("[document.___location setter] original:", stringValue);
                        }
                        const rewritten = window.urlMeta.rewrite(stringValue);
                        if (window.siteproxyLog) {
                            window.siteproxyLog("[document.___location setter] rewritten:", rewritten);
                        }
                        if (rewritten === locationWrapper.originalLocation.href) {
                            return;
                        }
                        locationWrapper.originalLocation.href = rewritten;
                    },
                    get: function () {
                        return locationWrapper;
                    },
                    configurable: true
                });
                window.___location = new Proxy(window.___location, {
                    get(target, property) {
                        if (property in target) {
                            const property = target[property];
                            if (typeof property === "function") {
                                return property.bind(target);
                            } else {
                                return property;
                            }
                        }
                        return originalLocation[property];
                    },
                    set(target, property, value) {
                        if (property in target) {
                            target[property] = value;
                            return true;
                        }
                        originalLocation[property] = value;
                        return true;
                    }
                });
                Object.defineProperty(document, "URL", {
                    get() {
                        return window.___location.href;
                    },
                    set(value) {
                        window.___location.href = window.urlMeta.rewrite(value);
                    },
                    configurable: true
                });
                try {
                    delete document.___domain;
                    Object.defineProperty(document, "___domain", {
                        get: function () {
                            return getHostFromProxyPrefixedURL(document.URL);
                        },
                        set: function (value) {},
                        configurable: true
                    });
                } catch (domainError) {
                    console.warn("Failed to define document.___domain:", domainError);
                }
                try {
                    Object.defineProperty(document, "domain", {
                        get: function () {
                            return getHostFromProxyPrefixedURL(document.URL);
                        },
                        set: function (value) {},
                        configurable: true
                    });
                } catch (domainError2) {
                    console.warn("Failed to define document.domain:", domainError2);
                }
                try {
                    delete navigator.___serviceWorker;
                    Object.defineProperty(navigator, "___serviceWorker", {
                        value: (() => {
                            const blockedError = new DOMException(
                                "Service worker registration blocked by proxy",
                                "NotAllowedError"
                            );
                            const neverPromise = new Promise((resolve, reject) => {});
                            neverPromise.catch(() => {});
                            const serviceWorkerStub = {
                                controller: null,
                                ready: neverPromise,
                                onmessage: null,
                                oncontrollerchange: null,
                                register: function (scriptURL, options) {
                                    return Promise.reject(blockedError);
                                },
                                getRegistrations: function () {
                                    return Promise.resolve([]);
                                },
                                addEventListener: function (eventType, listener, options) {},
                                removeEventListener: function (eventType, listener, options) {},
                                dispatchEvent: function (event) {
                                    return true;
                                }
                            };
                            Object.defineProperty(serviceWorkerStub, "controller", {
                                value: null,
                                writable: false,
                                configurable: false
                            });
                            return serviceWorkerStub;
                        })(),
                        writable: false,
                        configurable: true
                    });
                } catch (serviceWorkerError) {
                    console.warn("Failed to define navigator.___serviceWorker:", serviceWorkerError);
                }
                try {
                    delete document.___requestStorageAccessFor;
                    Object.defineProperty(document, "___requestStorageAccessFor", {
                        value: function () {
                            return Promise.reject(
                                new DOMException("requestStorageAccessFor blocked by proxy", "NotAllowedError")
                            );
                        },
                        writable: false,
                        configurable: true
                    });
                } catch (storageAccessError) {
                    console.warn("Failed to define document.___requestStorageAccessFor:", storageAccessError);
                }
                ["HTMLScriptElement", "HTMLImageElement", "HTMLIFrameElement"].forEach((elementName) => {
                    const prototype = window[elementName]?.prototype;
                    if (prototype) {
                        const descriptor = Object.getOwnPropertyDescriptor(prototype, "src");
                        if (descriptor && descriptor.set) {
                            Object.defineProperty(prototype, "src", {
                                get: descriptor.get,
                                set: function (value) {
                                    const rewritten = window.urlMeta.rewrite(value);
                                    descriptor.set.call(this, rewritten);
                                },
                                configurable: true,
                                enumerable: descriptor.enumerable
                            });
                        }
                    }
                });
                if (typeof window.fetch === "function") {
                    var originalFetch = window.fetch;
                    window.fetch = new Proxy(originalFetch, {
                        apply(callback, thisArg, args) {
                            try {
                                let [input, init] = args;
                                const referer = getRefererFromLocation(
                                    window.location.href,
                                    proxy_real_protocol,
                                    proxy_real_host
                                );
                                const headers = init
                                    ? init.headers
                                        ? new Headers(init.headers)
                                        : new Headers()
                                    : new Headers();
                                headers.set("siteproxy-target-protocol", proxy_real_protocol);
                                headers.set("siteproxy-target-host", proxy_real_host);
                                headers.set("siteproxy-real-referer", referer);
                                headers.set("siteproxy-window-location-pathname", window.___location.pathname);
                                let requestInput = input;
                                try {
                                    if (typeof input === "string") {
                                        requestInput = window.urlMeta.rewrite(input);
                                    } else if (input instanceof Request) {
                                        requestInput = new Request(window.urlMeta.rewrite(input.url), init || input);
                                    } else if (input instanceof URL) {
                                        requestInput = window.urlMeta.rewrite(input.href);
                                    }
                                } catch (error) {
                                    requestInput = input;
                                }
                                args[0] = requestInput;
                                if (init) {
                                    init.headers = headers;
                                } else {
                                    args[1] = {
                                        headers: headers
                                    };
                                }
                                return Reflect.apply(callback, thisArg, args);
                            } catch (error) {
                                console.error("fetch trap error:", error);
                                if (args[1]) {
                                    const headers = args[1].headers ? new Headers(args[1].headers) : new Headers();
                                    headers.set("siteproxy-target-protocol", proxy_real_protocol);
                                    headers.set("siteproxy-target-host", proxy_real_host);
                                    args[1].headers = headers;
                                } else {
                                    args[1] = {
                                        headers: new Headers()
                                    };
                                    args[1].headers.set("siteproxy-target-protocol", proxy_real_protocol);
                                    args[1].headers.set("siteproxy-target-host", proxy_real_host);
                                }
                                return Reflect.apply(callback, thisArg, args);
                            }
                        }
                    });
                }
                var originalXhrOpen = XMLHttpRequest.prototype.open;
                XMLHttpRequest.prototype.open = function (method, url, ...args) {
                    try {
                        url = window.urlMeta.rewrite(url);
                        originalXhrOpen.call(this, method, url, ...args);
                        this.setRequestHeader("siteproxy-target-protocol", proxy_real_protocol);
                        this.setRequestHeader("siteproxy-target-host", proxy_real_host);
                        const referer = getRefererFromLocation(
                            window.location.href,
                            proxy_real_protocol,
                            proxy_real_host
                        );
                        this.setRequestHeader("siteproxy-real-referer", referer);
                        this.setRequestHeader("siteproxy-window-location-pathname", window.___location.pathname);
                    } catch (error) {
                        console.error("XHR open trap error:", error);
                        originalXhrOpen.call(this, method, url, ...args);
                    }
                };
                if (typeof navigator.sendBeacon === "function") {
                    var originalSendBeacon = navigator.sendBeacon;
                    navigator.sendBeacon = function (url, ...data) {
                        try {
                            return originalSendBeacon.call(navigator, window.urlMeta.rewrite(String(url)), ...data);
                        } catch (error) {
                            console.error("sendBeacon trap error:", error);
                            return originalSendBeacon.call(navigator, url, ...data);
                        }
                    };
                }
            })();
            (function () {
                const isCloudflareBeacon = (node) =>
                    node &&
                    node.nodeType === 1 &&
                    node.tagName === "SCRIPT" &&
                    (node.hasAttribute("data-cf-beacon") ||
                        (node.getAttribute("src") || "").indexOf("static.cloudflareinsights.com") !== -1);
                const removeNode = (node) => {
                    try {
                        node.remove();
                    } catch (error) {}
                };
                document
                    .querySelectorAll('script[data-cf-beacon], script[src*="cloudflareinsights"]')
                    .forEach(removeNode);
                new MutationObserver((mutations) => {
                    for (const mutation of mutations) {
                        for (const node of mutation.addedNodes) {
                            if (isCloudflareBeacon(node)) {
                                removeNode(node);
                            }
                        }
                    }
                }).observe(document.documentElement, {
                    childList: true,
                    subtree: true
                });
            })();
            (function () {
                const observedAttributes = [
                    "src",
                    "href",
                    "action",
                    "data-url",
                    "srcset",
                    "imagesrcset",
                    "data-src",
                    "poster",
                    "cite",
                    "manifest",
                    "style"
                ];
                const observerOptions = {
                    attributes: true,
                    childList: true,
                    subtree: true,
                    attributeOldValue: true,
                    characterDataOldValue: true,
                    attributeFilter: observedAttributes
                };
                const rewriteStyleUrl = (value) =>
                    String(value).replace(
                        /url\\(\\s*(['"]?)([^)'"]+)\\1\\s*\\)/gi,
                        (fullMatch, quote, url) => "url(" + quote + window.urlMeta.rewrite(url.trim()) + quote + ")"
                    );
                const srcsetAttributes = ["srcset", "imagesrcset"];
                const rewriteAttributeValue = (name, value) => {
                    const lowerName = String(name).toLowerCase();
                    if (lowerName === "style") {
                        if (typeof value === "string") {
                            return rewriteStyleUrl(value);
                        } else {
                            return value;
                        }
                    }
                    if (srcsetAttributes.indexOf(lowerName) === -1) {
                        return window.urlMeta.rewrite(value);
                    }
                    const srcset = String(value);
                    const isBlank = (value) => value.trim() === "";
                    let result = "";
                    let index = 0;
                    while (index < srcset.length) {
                        const start = index;
                        while (index < srcset.length && (isBlank(srcset[index]) || srcset[index] === ",")) {
                            index++;
                        }
                        result += srcset.slice(start, index);
                        if (index >= srcset.length) {
                            break;
                        }
                        const tokenStart = index;
                        while (index < srcset.length && !isBlank(srcset[index])) {
                            index++;
                        }
                        let candidate = srcset.slice(tokenStart, index);
                        let trailingCommas = "";
                        while (candidate.endsWith(",")) {
                            candidate = candidate.slice(0, -1);
                            trailingCommas += ",";
                        }
                        result += window.urlMeta.rewrite(candidate) + trailingCommas;
                        if (trailingCommas) {
                            continue;
                        }
                        const commaStart = index;
                        while (index < srcset.length && srcset[index] !== ",") {
                            index++;
                        }
                        result += srcset.slice(commaStart, index);
                    }
                    return result;
                };
                (function () {
                    const urlAttributes = [
                        "src",
                        "href",
                        "action",
                        "poster",
                        "data",
                        "cite",
                        "srcset",
                        "data-src",
                        "manifest",
                        "style"
                    ];
                    const elementClasses = [
                        "HTMLElement",
                        "HTMLImageElement",
                        "HTMLAnchorElement",
                        "HTMLScriptElement",
                        "HTMLLinkElement",
                        "HTMLFormElement",
                        "HTMLSourceElement",
                        "HTMLVideoElement",
                        "HTMLObjectElement",
                        "HTMLQuoteElement",
                        "HTMLModElement"
                    ];
                    elementClasses.forEach((className) => {
                        const prototype = window[className] ? window[className].prototype : null;
                        if (!prototype) {
                            return;
                        }
                        urlAttributes.forEach((attribute) => {
                            const descriptor = Object.getOwnPropertyDescriptor(prototype, attribute);
                            if (descriptor && descriptor.set) {
                                Object.defineProperty(prototype, attribute, {
                                    set(value) {
                                        const rewritten = rewriteAttributeValue(attribute, value);
                                        return descriptor.set.call(this, rewritten);
                                    },
                                    get: descriptor.get,
                                    configurable: true,
                                    enumerable: descriptor.enumerable
                                });
                            }
                        });
                    });
                })();
                const OriginalImage = window.Image;
                window.Image = function (...args) {
                    const image = new OriginalImage(...args);
                    return image;
                };
                const originalCreateElement = Document.prototype.createElement;
                Document.prototype.createElement = function (tagName, options) {
                    const element = originalCreateElement.call(this, tagName, options);
                    return element;
                };
                function debounce(fn, delay) {
                    let timer;
                    return (...args) => {
                        clearTimeout(timer);
                        timer = setTimeout(() => fn(...args), delay);
                    };
                }
                var originalSetAttribute = Element.prototype.setAttribute;
                Element.prototype.setAttribute = new Proxy(originalSetAttribute, {
                    apply(callback, thisArg, args) {
                        try {
                            let [attribute, value] = args;
                            if (observedAttributes.includes(attribute) && value) {
                                value = rewriteAttributeValue(attribute, value);
                                if (thisArg.tagName.toLowerCase() === "script" && thisArg.hasAttribute("integrity")) {
                                    thisArg.removeAttribute("integrity");
                                }
                            }
                            args[1] = value;
                            return Reflect.apply(callback, thisArg, args);
                        } catch (error) {
                            console.error("setAttribute trap error:", error);
                            return originalSetAttribute.call(thisArg, attr, value);
                        }
                    }
                });
                var innerHtmlDescriptor = Object.getOwnPropertyDescriptor(Element.prototype, "innerHTML");
                if (innerHtmlDescriptor && innerHtmlDescriptor.set) {
                    Object.defineProperty(Element.prototype, "innerHTML", {
                        set: function (value) {
                            innerHtmlDescriptor.set.call(this, value);
                            for (let child of this.children) {
                                traverseAndModifyNode(child);
                            }
                        },
                        get: innerHtmlDescriptor.get,
                        configurable: true,
                        enumerable: innerHtmlDescriptor.enumerable
                    });
                }
                var outerHtmlDescriptor = Object.getOwnPropertyDescriptor(Element.prototype, "outerHTML");
                if (outerHtmlDescriptor && outerHtmlDescriptor.set) {
                    Object.defineProperty(Element.prototype, "outerHTML", {
                        set: function (value) {
                            outerHtmlDescriptor.set.call(this, value);
                        },
                        get: outerHtmlDescriptor.get,
                        configurable: true,
                        enumerable: outerHtmlDescriptor.enumerable
                    });
                }
                var originalCloneNode = Node.prototype.cloneNode;
                Node.prototype.cloneNode = function (deep) {
                    var clone = originalCloneNode.call(this, deep);
                    traverseAndModifyNode(clone);
                    return clone;
                };
                var originalInsertAdjacentHTML = Element.prototype.insertAdjacentHTML;
                Element.prototype.insertAdjacentHTML = function (position, html) {
                    var container = document.createElement("div");
                    container.innerHTML = html;
                    traverseAndModifyNode(container);
                    var rewrittenHtml = container.innerHTML;
                    return originalInsertAdjacentHTML.call(this, position, rewrittenHtml);
                };
                function createObserver(callback) {
                    return debounce((mutations, observer) => {
                        observer.disconnect();
                        mutations.forEach((mutation) => {
                            if (mutation.type === "attributes" && observedAttributes.includes(mutation.attributeName)) {
                                let attributeValue = mutation.target.getAttribute(mutation.attributeName);
                                let rewrittenValue = rewriteAttributeValue(mutation.attributeName, attributeValue);
                                if (rewrittenValue !== attributeValue) {
                                    mutation.target.setAttribute(mutation.attributeName, rewrittenValue);
                                }
                                if (
                                    mutation.attributeName === "src" &&
                                    mutation.target.tagName.toLowerCase() === "script"
                                ) {
                                    mutation.target.removeAttribute("integrity");
                                }
                            } else if (mutation.type === "childList") {
                                mutation.addedNodes.forEach((node) => traverseAndModifyNode(node));
                            }
                        });
                        observer.observe(callback, observerOptions);
                    }, 10);
                }
                window.debouncedAttributeChanged = createObserver(document.documentElement);
                function traverseAndModifyNode(node) {
                    if (node._traversed) {
                        return;
                    }
                    node._traversed = true;
                    node.childNodes.forEach(traverseAndModifyNode);
                    if (node.nodeType === Node.ELEMENT_NODE) {
                        observedAttributes.forEach((attribute) => {
                            if (node.hasAttribute(attribute)) {
                                let value = node.getAttribute(attribute);
                                let rewritten = rewriteAttributeValue(attribute, value);
                                if (rewritten !== value) {
                                    node.setAttribute(attribute, rewritten);
                                }
                                if (attribute === "src" && node.tagName.toLowerCase() === "script") {
                                    node.removeAttribute("integrity");
                                }
                            }
                        });
                    }
                    if (node.tagName && node.tagName.toLowerCase() === "iframe" && !node._loadListenerAdded) {
                        node._loadListenerAdded = true;
                        node.addEventListener("load", () => {
                            if (node.contentDocument && !node.contentDocument._observerSet) {
                                node.contentDocument._observerSet = true;
                                traverseAndModifyNode(node.contentDocument);
                                if (node.contentDocument.documentElement) {
                                    let observer = new MutationObserver(
                                        createObserver(node.contentDocument.documentElement)
                                    );
                                    observer.observe(node.contentDocument.documentElement, observerOptions);
                                }
                            }
                        });
                    }
                    if (node.tagName && node.tagName.toLowerCase() === "iframe") {
                        const contentDocument = node.contentDocument;
                        if (contentDocument && !contentDocument._observerSet) {
                            contentDocument._observerSet = true;
                            traverseAndModifyNode(contentDocument);
                            if (contentDocument.documentElement) {
                                let observer = new MutationObserver(createObserver(contentDocument.documentElement));
                                observer.observe(contentDocument.documentElement, observerOptions);
                            }
                        }
                    }
                }
                window.traverseAndModifyNode = traverseAndModifyNode;
            })();
            (function () {
                console.log("[siteproxy] Service Worker section starting");
                function postCurrentLocation() {
                    if (!proxy_real_protocol || window.self !== window.top) {
                        return;
                    }
                    if (window.proxy_worker_registration && window.proxy_worker_registration.active) {
                        window.proxy_worker_registration.active.postMessage({
                            type: "PROXY_CUR_LOCATION",
                            data: {
                                protocol: proxy_real_protocol,
                                host: proxy_real_host
                            }
                        });
                    }
                }
                if ("serviceWorker" in navigator) {
                    console.log("[siteproxy] Service worker supported, checking registrations");
                    var serviceWorkerRegistrations;
                    navigator.serviceWorker
                        .getRegistrations()
                        .then(function (registrations) {
                            serviceWorkerRegistrations = registrations;
                            console.log("[siteproxy] Number of registrations:", serviceWorkerRegistrations.length);
                            var hasRegistration = serviceWorkerRegistrations.some(function (registration) {
                                if (
                                    registration.active &&
                                    registration.active.scriptURL.includes("siteproxy_service_worker.js")
                                ) {
                                    console.log("!!! proxy service worker already registered.");
                                    window.proxy_worker_registration = registration;
                                    postCurrentLocation();
                                    try {
                                        registration.update();
                                    } catch (error) {}
                                    return true;
                                }
                                return false;
                            });
                            if (!hasRegistration) {
                                if (window.proxy_worker_registration && window.proxy_worker_registration.active) {
                                    return;
                                }
                                navigator.serviceWorker.getRegistrations().then(function (registrations) {
                                    registrations.forEach(function (registration) {
                                        try {
                                            if (
                                                new URL(registration.scope).pathname === "/" &&
                                                registration.active &&
                                                registration.active.scriptURL.indexOf("siteproxy_service_worker.js") !==
                                                    -1
                                            ) {
                                                registration.unregister();
                                            }
                                        } catch (error) {}
                                    });
                                });
                                const serviceWorkerPrefix = config_token_prefix.endsWith("/")
                                    ? config_token_prefix
                                    : config_token_prefix + "/";
                                const serviceWorkerPath = serviceWorkerPrefix + "siteproxy_service_worker.js";
                                navigator.serviceWorker
                                    .register(
                                        serviceWorkerPath +
                                            "?proxy_real_protocol=" +
                                            encodeURIComponent(proxy_real_protocol) +
                                            "&proxy_real_host=" +
                                            encodeURIComponent(proxy_real_host) +
                                            "&v=4"
                                    )
                                    .then(
                                        function (registration) {
                                            console.log(
                                                "siteproxy_service_worker registration successful with scope: ",
                                                registration.scope,
                                                "protocol:",
                                                proxy_real_protocol,
                                                "host:",
                                                proxy_real_host
                                            );
                                            window.proxy_worker_registration = registration;
                                            postCurrentLocation();
                                        },
                                        function (error) {
                                            console.error("siteproxy_service_worker registration failed: ", error);
                                        }
                                    );
                            }
                        })
                        .catch(function (error) {
                            console.error("SW get reg error:", error);
                        });
                }
            })();
            (function () {
                window.cookieInterceptionRan = true;
                let proxyTokenPrefix = config_token_prefix;
                if (!proxyTokenPrefix.endsWith("/")) {
                    proxyTokenPrefix += "/";
                }
                proxyTokenPrefix += proxy_real_protocol + "/" + proxy_real_host + "/";
                if (!proxyTokenPrefix.startsWith("/")) {
                    proxyTokenPrefix = "/" + proxyTokenPrefix;
                }
                let proxyHost = config_proxy_url.substring(config_proxy_url.indexOf("//") + 2);
                if (proxyHost.indexOf(":") !== -1) {
                    proxyHost = proxyHost.substring(0, proxyHost.indexOf(":"));
                }
                const slashIndex = proxyHost.indexOf("/");
                if (slashIndex !== -1) {
                    proxyHost = proxyHost.substring(0, slashIndex);
                }
                console.log("[siteproxy] cookiePath:", proxyTokenPrefix, "proxy_host:", proxyHost);
                let proxyCookies = new Set();
                function isExpired(timestamp) {
                    const lastTime = new Date(timestamp);
                    const now = new Date();
                    return lastTime < now;
                }
                function rewriteCookie(cookie) {
                    console.log("[siteproxy] clientCookieModify called with:", cookie);
                    const nameMatch = cookie.match(/^([^=]+)=/);
                    const cookieName = nameMatch ? nameMatch[1] : "";
                    const isProxyCookie = cookieName === "proxy_real_host" || cookieName === "proxy_real_protocol";
                    if (!isProxyCookie) {
                        proxyCookies.add(cookieName);
                    }
                    const hasExpires = /Expires\\s*=/i.test(cookie);
                    const hasMaxAge = /Max-Age\\s*=/i.test(cookie);
                    let rewritten = cookie.replace(/Domain\\s*=\\s*[^;]*?(;|$)/gi, "Domain=" + proxyHost + ";");
                    const pathMatch = cookie.match(/Path\\s*=\\s*([^;]*)(;|$)/i);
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
                        const tokenPrefixWithoutSlash = proxyTokenPrefix.endsWith("/")
                            ? proxyTokenPrefix.slice(0, -1)
                            : proxyTokenPrefix;
                        if (
                            cookiePath.startsWith(tokenPrefixWithoutSlash) &&
                            (cookiePath.length === tokenPrefixWithoutSlash.length ||
                                cookiePath[tokenPrefixWithoutSlash.length] === "/")
                        ) {
                            newPath = cookiePath;
                        } else {
                            newPath = proxyTokenPrefix.slice(0, -1) + cookiePath;
                        }
                    }
                    if (/Path\\s*=/i.test(rewritten)) {
                        rewritten = rewritten.replace(/Path\\s*=\\s*([^;]*)(;|$)/gi, "Path=" + newPath + ";");
                    } else {
                        rewritten += "; Path=" + newPath + ";";
                    }
                    if (!/Domain\\s*=/i.test(rewritten)) {
                        rewritten += "; Domain=" + proxyHost + ";";
                    }
                    if (!isProxyCookie) {
                        rewritten = rewritten.replace(/Max-Age\\s*=\\s*[^;]*?(;|$)/gi, "");
                        const expiresMatch = rewritten.match(/Expires\\s*=\\s*([^;]*?)(;|$)/i);
                        if (expiresMatch) {
                            const expiresValue = expiresMatch[1];
                            if (!isExpired(expiresValue)) {
                                rewritten = rewritten.replace(/Expires\\s*=\\s*([^;]*?)(;|$)/gi, "");
                                rewritten += "; Max-Age=1800";
                            }
                        } else if (!hasExpires && !hasMaxAge) {
                            rewritten += "; Max-Age=1800";
                        }
                    }
                    rewritten = rewritten.replace(/; ;|;;/g, ";");
                    console.log("[siteproxy] clientCookieModify returning:", rewritten);
                    return rewritten;
                }
                const cookieDescriptor = Object.getOwnPropertyDescriptor(Document.prototype, "cookie");
                if (cookieDescriptor) {
                    const originalCookieGetter = cookieDescriptor.get;
                    const originalCookieSetter = cookieDescriptor.set;
                    function removeRootPathCookies() {
                        try {
                            const cookieString = originalCookieGetter.call(document);
                            if (!cookieString) {
                                return;
                            }
                            const cookies = cookieString.split("; ");
                            for (let cookie of cookies) {
                                const equalsIndex = cookie.indexOf("=");
                                if (equalsIndex === -1) {
                                    continue;
                                }
                                const cookieName = cookie.substring(0, equalsIndex);
                                if (cookieName === "proxy_real_host" || cookieName === "proxy_real_protocol") {
                                    continue;
                                }
                                if (proxyCookies.has(cookieName)) {
                                    continue;
                                }
                                const expiredCookie =
                                    cookieName +
                                    "=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/; domain=" +
                                    proxyHost;
                                originalCookieSetter.call(document, expiredCookie);
                            }
                        } catch (error) {
                            console.error("[siteproxy] removeRootPathCookies error:", error);
                        }
                    }
                    Object.defineProperty(document, "cookie", {
                        get: originalCookieGetter,
                        set: function (cookie) {
                            const rewritten = rewriteCookie(cookie);
                            console.log("[siteproxy] cookie setter modified:", rewritten);
                            try {
                                const result = originalCookieSetter.call(this, rewritten);
                                removeRootPathCookies();
                                return result;
                            } catch (error) {
                                console.error("[siteproxy] cookie setter error:", error);
                                throw error;
                            }
                        },
                        configurable: true,
                        enumerable: cookieDescriptor.enumerable
                    });
                }
                document.cookie = "proxy_real_host=" + proxy_real_host + "; path=/; max-age=3600";
                document.cookie = "proxy_real_protocol=" + proxy_real_protocol + "; path=/; max-age=3600";
            })();
            (function () {
                function delay(milliseconds) {
                    return new Promise((resolve) => setTimeout(resolve, milliseconds));
                }
                window.delay = delay;
                function showTopBar() {
                    var lastShown = localStorage ? localStorage.getItem("topBarLastShown") : null;
                    var now = new Date().getTime();
                    if (lastShown && now - parseInt(lastShown) < 86400000) {
                        return;
                    }
                    var topBar = document.createElement("div");
                    topBar.style.position = "fixed";
                    topBar.style.top = "0";
                    topBar.style.left = "0";
                    topBar.style.width = "100%";
                    topBar.style.backgroundColor = "#ff0000";
                    topBar.style.color = "#ffffff";
                    topBar.style.textAlign = "center";
                    topBar.style.fontSize = "13px";
                    topBar.style.lineHeight = "20px";
                    topBar.style.fontWeight = "bold";
                    topBar.style.zIndex = "10000";
                    topBar.style.padding = "5px 0";
                    var closeButton = document.createElement("span");
                    closeButton.innerHTML = "&times;";
                    closeButton.style.position = "absolute";
                    closeButton.style.right = "10px";
                    closeButton.style.top = "50%";
                    closeButton.style.transform = "translateY(-50%)";
                    closeButton.style.cursor = "pointer";
                    closeButton.style.fontSize = "20px";
                    closeButton.style.lineHeight = "20px";
                    closeButton.onclick = function () {
                        topBar.style.display = "none";
                        document.body.style.marginTop = "0";
                        if (localStorage) {
                            localStorage.setItem("topBarLastShown", now.toString());
                        }
                    };
                    topBar.innerHTML =
                        '!!! This is a SiteProxy proxied website, do not enter your personal information. Refer to: <a href="https://github.com/netptop/siteproxy" target="_blank" style="color: #ffffff; text-decoration: underline;">https://github.com/netptop/siteproxy</a> for details !!!';
                    topBar.appendChild(closeButton);
                    document.body.insertBefore(topBar, document.body.firstChild);
                    document.body.style.marginTop = topBar.offsetHeight + "px";
                }
                if (window.___location.pathname.includes("github.com")) {
                    setTimeout(() => {
                        var form = document.querySelector("form");
                        if (form) {
                            form.addEventListener("submit", function (event) {
                                event.preventDefault();
                                const formAction = event.target.action;
                                const formMethod = event.target.method || "POST";
                                const formData = new FormData(event.target);
                                let headers = {};
                                fetch(formAction, {
                                    method: formMethod,
                                    body: formData,
                                    headers: headers
                                })
                                    .then((response) => {
                                        window.location.href = response.url;
                                    })
                                    .catch((error) => {
                                        console.error("Error in form submission fetch", error);
                                    });
                            });
                        }
                    }, 4000);
                }
                function restoreBingVisibility() {
                    if (typeof navigator === "object" && navigator.userAgent.includes("jsdom")) {
                        return;
                    }
                    let observed = false;
                    function checkVisibility() {
                        if (observed) {
                            return;
                        }
                        const href = window.___location.href;
                        const isYouTube =
                            href.includes("www.youtube.com/watch?v=") || href.includes("m.youtube.com/watch?v=");
                        if (!isYouTube) {
                            return;
                        }
                        if (window.history && window.history.state && window.history.state.ytRedirected) {
                            const historyState = window.history.state;
                            if (historyState.timestamp && Date.now() - historyState.timestamp < 2000) {
                                return;
                            }
                            window.history.replaceState(
                                {
                                    ...historyState,
                                    ytRedirected: false,
                                    timestamp: undefined
                                },
                                "",
                                window.___location.href
                            );
                            return;
                        }
                        if (window.history) {
                            const newState = {
                                ...window.history.state,
                                ytRedirected: true,
                                timestamp: Date.now()
                            };
                            window.history.replaceState(newState, "", window.___location.href);
                        }
                        observed = true;
                        let redirectUrl = href
                            .replace("www.youtube.com/watch?v=", "www.netptop.com/youtube/watch/index.html?v=")
                            .replace("m.youtube.com/watch?v=", "www.netptop.com/youtube/watch/index.html?v=");
                        window.___location.assign(redirectUrl);
                    }
                    const observer = new MutationObserver(checkVisibility);
                    observer.observe(document.body, {
                        childList: true,
                        subtree: true
                    });
                    setInterval(checkVisibility, 2000);
                }
                window.addEventListener("load", () => {
                    const pathname = window.___location.pathname;
                    const search = window.___location.search;
                    const hash = window.___location.hash;
                    const href = window.___location.href;
                    if (
                        window.self === window.top &&
                        pathname === "/" &&
                        search === "" &&
                        hash === "" &&
                        !href.endsWith("/")
                    ) {
                        window.___location.href = href + "/";
                    }
                });
                if (typeof getHostFromProxyPrefixedURL === "function") {
                    try {
                        const host = getHostFromProxyPrefixedURL(window.___location.href);
                        if (host && host.indexOf("bing.com") !== -1) {
                            const restoreVisibility = () => {
                                const content = document.getElementById("b_content");
                                if (content && content.style.visibility === "hidden") {
                                    content.style.visibility = "visible";
                                }
                            };
                            document.addEventListener("DOMContentLoaded", restoreVisibility);
                            window.addEventListener("load", restoreVisibility);
                            setTimeout(restoreVisibility, 100);
                            setTimeout(restoreVisibility, 500);
                            setTimeout(restoreVisibility, 1500);
                        }
                    } catch (error) {}
                }
                document.addEventListener("DOMContentLoaded", () => {
                    traverseAndModifyNode(document.documentElement);
                    showTopBar();
                    if (typeof navigator === "object" && !navigator.userAgent.includes("jsdom")) {
                        restoreBingVisibility();
                    }
                });
                window.siteproxyAttributeChanged = window.debouncedAttributeChanged;
                window.removeProxyPrefix = (url) => window.urlMeta.unrewrite(url);
                window.siteproxyRegReplacement = (url) => window.urlMeta.rewrite(url);
            })();
        } catch (error) {
            console.error("siteproxy injection error", error, error && error.stack, "typeof:", typeof error);
        }
    }
}).call(typeof window !== "undefined" ? window : globalThis);
`;

// text-asset:src/assets/service-worker.js
var service_worker_default = '/*\n * Deobfuscated from siteproxy 2.7.11 (bundle.mjs).\n * Generated with Node 22.14.0 + webcrack 2.15.1 plus a local string-array prepass.\n * This is a reverse-engineered equivalent, not the original source.\n * See README.md in this directory for scope and limitations.\n */\nvar hostMap = {};\nfunction stripProxyPrefix(url) {\n    if (!url.startsWith(proxy_url_prefix)) {\n        return null;\n    }\n    const path = url.substring(proxy_url_prefix.length);\n    const parts = path.split("/");\n    if (parts.length >= 2) {\n        const protocol = parts[0];\n        const host = parts[1];\n        return {\n            protocol: protocol,\n            host: host\n        };\n    }\n    return null;\n}\nfunction cleanHostMap() {\n    const now = Date.now();\n    for (let key in hostMap) {\n        if (now > hostMap[key].lasttime + 30000) {\n            delete hostMap[key];\n        }\n    }\n}\nsetInterval(cleanHostMap, 2000);\nlet decodeProxiedUrl = (input) => {\n    input = input.replace(new RegExp(proxy_url_prefix + "(http[s]?)/([^/]+)", "g"), "$1://$2");\n    input = input.replace(/___location/g, "location");\n    input = input.replace(/___URL/g, "URL");\n    input = input.replace(/___domain/g, "domain");\n    input = input.replace(/___pushState/g, "pushState");\n    input = input.replace(/___replaceState/g, "replaceState");\n    input = input.replace(/navigator.___serviceWorker/g, "navigator.serviceWorker");\n    input = input.replace(/document.___requestStorageAccessFor/g, "document.requestStorageAccessFor");\n    return input;\n};\nself.addEventListener("message", (event) => {\n    if (event.data.type === "PROXY_CUR_LOCATION") {\n        if (\n            event.data.data.protocol !== "undefined" &&\n            event.data.data.host !== "undefined" &&\n            (event.data.data.protocol !== self.proxy_target_protocol || event.data.data.host !== self.proxy_target_host)\n        ) {\n            self.proxy_target_protocol = event.data.data.protocol;\n            self.proxy_target_host = event.data.data.host;\n        }\n    } else if (event.data.type === "PROXY_URL_HOST_MAP") {\n        hostMap[event.data.data.pathname] = {\n            real_protocol: event.data.data.real_protocol,\n            real_host: event.data.data.real_host,\n            lasttime: Date.now()\n        };\n    }\n});\nself.addEventListener("install", (event) => {\n    self.skipWaiting();\n});\nself.addEventListener("activate", (event) => {\n    event.waitUntil(self.clients.claim());\n});\nconst SITEPROXY_HEADER = new Uint8Array([0, 0, 83, 73, 84, 69, 80, 82, 79, 88, 89, 72, 68, 82, 0]);\nfunction hasSiteProxyHeader(payload) {\n    if (payload.byteLength < SITEPROXY_HEADER.length) {\n        return false;\n    }\n    for (let index = 0; index < SITEPROXY_HEADER.length; index++) {\n        if (payload[index] !== SITEPROXY_HEADER[index]) {\n            return false;\n        }\n    }\n    return true;\n}\nasync function decodeOversizedHeaders(response) {\n    if (response.headers.get("x-siteproxy-body-headers") !== "1") {\n        return response;\n    }\n    let buffer;\n    try {\n        buffer = await response.arrayBuffer();\n    } catch (error) {\n        return response;\n    }\n    const bytes = new Uint8Array(buffer);\n    if (!hasSiteProxyHeader(bytes)) {\n        return new Response(buffer, {\n            status: response.status,\n            statusText: response.statusText,\n            headers: response.headers\n        });\n    }\n    const offset = SITEPROXY_HEADER.length;\n    if (bytes.byteLength < offset + 4) {\n        return response;\n    }\n    const headerLength =\n        (bytes[offset] << 24) | (bytes[offset + 1] << 16) | (bytes[offset + 2] << 8) | bytes[offset + 3];\n    if (headerLength < 0 || headerLength > bytes.byteLength - offset - 4) {\n        return response;\n    }\n    const bodyStart = offset + 4;\n    const bodyEnd = bodyStart + headerLength;\n    let headerJson;\n    try {\n        headerJson = JSON.parse(new TextDecoder("utf-8").decode(bytes.subarray(bodyStart, bodyEnd)));\n    } catch (parseError) {\n        return response;\n    }\n    const body = bytes.subarray(bodyEnd);\n    const headers = new Headers();\n    response.headers.forEach((value, name) => {\n        const lowerName = name.toLowerCase();\n        if (lowerName === "x-siteproxy-body-headers") {\n            return;\n        }\n        if (lowerName === "content-length") {\n            return;\n        }\n        if (lowerName === "content-encoding") {\n            return;\n        }\n        headers.append(name, value);\n    });\n    for (const headerPairs in headerJson) {\n        headers.set(headerPairs, headerJson[headerPairs]);\n    }\n    headers.set("content-length", String(body.byteLength));\n    return new Response(body, {\n        status: response.status,\n        statusText: response.statusText,\n        headers: headers\n    });\n}\nasync function stripCspFromHtml(response) {\n    const contentType = (response.headers.get("content-type") || "").toLowerCase();\n    const headers = new Headers(response.headers);\n    const hasCsp =\n        headers.has("content-security-policy") || headers.has("content-security-policy-report-only");\n    if (!hasCsp || contentType.indexOf("text/html") === -1) {\n        return response;\n    }\n    const body = await response.arrayBuffer();\n    headers.delete("content-security-policy");\n    headers.delete("content-security-policy-report-only");\n    headers.delete("content-encoding");\n    headers.delete("transfer-encoding");\n    headers.set("content-length", String(body.byteLength));\n    return new Response(body, {\n        status: response.status,\n        statusText: response.statusText,\n        headers: headers\n    });\n}\n\nself.addEventListener("fetch", (event) => {\n    event.respondWith(\n        (async () => {\n            const requestUrl = new URL(event.request.url);\n            if (requestUrl.hostname === "static.cloudflareinsights.com") {\n                return new Response("", {\n                    status: 200,\n                    headers: {\n                        "content-type": "text/javascript"\n                    }\n                });\n            }\n            let targetProtocol = self.proxy_target_protocol || proxy_real_protocol;\n            let targetHost = self.proxy_target_host || proxy_real_host;\n            let hostMatch = null;\n            if (event.clientId) {\n                hostMatch = await self.clients.get(event.clientId);\n            }\n            if (hostMatch && hostMatch.url && hostMatch.url.startsWith(proxy_url_prefix)) {\n                const mappedUrl = stripProxyPrefix(hostMatch.url);\n                if (mappedUrl) {\n                    targetProtocol = mappedUrl.protocol;\n                    targetHost = mappedUrl.host;\n                }\n            } else {\n                const referer = event.request.headers.get("referer");\n                if (referer) {\n                    const unproxiedReferer = stripProxyPrefix(referer);\n                    if (unproxiedReferer) {\n                        targetProtocol = unproxiedReferer.protocol;\n                        targetHost = unproxiedReferer.host;\n                    }\n                }\n            }\n            let targetOrigin = targetProtocol + "://" + targetHost;\n            let targetUrl = event.request.url;\n            let headers = new Headers(event.request.headers);\n            headers.set("siteproxy-newreferer", targetOrigin);\n            headers.set("siteproxy-sw", "1");\n            let decodedSearch = decodeProxiedUrl(requestUrl.search);\n            const serviceWorkerPrefix = config_token_prefix.endsWith("/")\n                ? config_token_prefix\n                : config_token_prefix + "/";\n            const serviceWorkerPath = serviceWorkerPrefix + "siteproxy_service_worker.js";\n            const isInternalRequest =\n                config_proxy_url.endsWith(requestUrl.host) &&\n                (requestUrl.pathname === "/siteproxy-response-injected.js" ||\n                    requestUrl.pathname === serviceWorkerPath);\n            if (targetProtocol != "undefined" && !isInternalRequest) {\n                if (!requestUrl.pathname.startsWith(config_token_prefix)) {\n                    if (targetHost !== requestUrl.host && !config_proxy_url.endsWith(requestUrl.host)) {\n                        targetHost = requestUrl.host;\n                    } else if (\n                        headers.get("siteproxy-target-host") &&\n                        config_proxy_url.endsWith(requestUrl.host) &&\n                        !requestUrl.pathname.includes(config_token_prefix)\n                    ) {\n                        targetProtocol = headers.get("siteproxy-target-protocol");\n                        targetHost = headers.get("siteproxy-target-host");\n                        targetOrigin = headers.get("siteproxy-real-referer");\n                        headers.set("siteproxy-newreferer", targetOrigin);\n                    }\n                    if (!config_proxy_url.endsWith(targetHost)) {\n                        targetUrl =\n                            proxy_url_prefix + targetProtocol + "/" + targetHost + requestUrl.pathname + decodedSearch;\n                    }\n                }\n            }\n            const rewrittenTargetOrigin = new URL(targetUrl).origin;\n            let requestMode =\n                rewrittenTargetOrigin === self.location.origin ? "same-origin" : event.request.mode;\n            if (requestMode === "navigate") {\n                requestMode = "same-origin";\n            }\n            const requestInit = {\n                method: event.request.method,\n                headers: headers,\n                mode: requestMode,\n                credentials: event.request.credentials,\n                redirect: event.request.redirect,\n                cache: event.request.cache\n            };\n            if (["POST", "PUT", "PATCH"].includes(event.request.method.toUpperCase())) {\n                const clonedRequest = event.request.clone();\n                const contentType = clonedRequest.headers.get("Content-Type");\n                const contentEncoding = clonedRequest.headers.get("Content-Encoding");\n                if (\n                    !contentEncoding &&\n                    contentType &&\n                    (contentType.includes("json") || contentType.includes("text") || contentType.includes("form"))\n                ) {\n                    let bodyText = await clonedRequest.text();\n                    bodyText = decodeProxiedUrl(bodyText);\n                    requestInit.body = bodyText;\n                } else {\n                    let bodyBuffer = await clonedRequest.arrayBuffer();\n                    requestInit.body = bodyBuffer;\n                }\n                const requestWithBody = new Request(targetUrl, requestInit);\n                return fetch(requestWithBody).then(decodeOversizedHeaders).then(stripCspFromHtml);\n            } else {\n                const requestNoBody = new Request(targetUrl, requestInit);\n                return fetch(requestNoBody).then((bodyParam1) => {\n                    if (bodyParam1.status === 404) {\n                        return new Promise((bodyParam2) => setTimeout(() => bodyParam2(bodyParam1), 3000))\n                            .then(decodeOversizedHeaders)\n                            .then(stripCspFromHtml);\n                    }\n                    return decodeOversizedHeaders(bodyParam1).then(stripCspFromHtml);\n                });\n            }\n        })()\n    );\n});\n';

// src/routes/home.mjs
var serveHomePage = async (context, next) => {
  const config = getConfig();
  let requestUrl = new URL(context.req.url);
  if (context.req.extractedUrl) {
    requestUrl = new URL(context.req.extractedUrl);
  }
  const tokenPrefix = config.token_prefix.endsWith("/") ? config.token_prefix : config.token_prefix + "/";
  const homePath = tokenPrefix;
  const homePathNoSlash = tokenPrefix.slice(0, -1);
  const isHomeRequest = requestUrl.pathname === homePath || requestUrl.pathname === homePathNoSlash;
  const isReadMethod = context.req.method === "GET" || context.req.method === "HEAD";
  if (isHomeRequest && isReadMethod) {
    return context.html(homepage_default);
  }
  return next();
};

// src/routes/service-worker.mjs
var serveServiceWorker = async (context, next) => {
  const config = getConfig();
  const proxyPrefix = config.proxy_url + config.token_prefix;
  let requestUrl = new URL(context.req.url);
  if (context.req.extractedUrl) {
    requestUrl = new URL(context.req.extractedUrl);
  }
  const tokenPrefix = config.token_prefix.endsWith("/") ? config.token_prefix : config.token_prefix + "/";
  const serviceWorkerPath = tokenPrefix + "siteproxy_service_worker.js";
  if (requestUrl.pathname !== serviceWorkerPath) {
    return next();
  }
  const searchParams = requestUrl.searchParams;
  const proxyRealProtocol = searchParams.get("proxy_real_protocol");
  const proxyRealHost = searchParams.get("proxy_real_host");
  if (!proxyRealHost) {
    return next();
  }
  const scriptPrelude = "\n      const proxy_url_prefix = '" + proxyPrefix + "';\n      const proxy_real_protocol = '" + proxyRealProtocol + "';\n      const proxy_real_host = '" + proxyRealHost + "';\n      const config_proxy_url = '" + config.proxy_url + "';\n      const config_token_prefix = '" + config.token_prefix + "';\n    ";
  const scriptBody = scriptPrelude + service_worker_default;
  return context.text(scriptBody, 200, {
    "Content-Type": "application/javascript",
    "Cache-Control": "no-cache, no-store, must-revalidate"
  });
};

// src/proxy/cookies.mjs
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
    protocol,
    host
  };
}
function isMalformedCookie(cookie) {
  let semicolonIndex = cookie.indexOf(";");
  return semicolonIndex !== -1 && cookie.substring(0, semicolonIndex).indexOf("=") === -1;
}
function parseCookieHeader(cookieHeader) {
  let cookies = {};
  if (cookieHeader) {
    cookieHeader.split(";").forEach((part) => {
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
  let baseCookie = cookie.replace(/;?\s*Domain\s*=[^;]*/gi, "");
  baseCookie = baseCookie.replace(/;?\s*Path\s*=[^;]*/gi, "");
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
  return new Date(date) < /* @__PURE__ */ new Date();
}
function rewriteSetCookie(setCookie, domain, proxyTokenPrefix = "/") {
  let nameMatch = setCookie.match(/^([^=]+)=/);
  let cookieName = nameMatch ? nameMatch[1] : "";
  let isProxyCookie = cookieName === "proxy_real_host" || cookieName === "proxy_real_protocol";
  let hasExpires = /Expires\s*=/i.test(setCookie);
  let hasMaxAge = /Max-Age\s*=/i.test(setCookie);
  let rewritten = setCookie.replace(/Domain\s*=\s*[^;]*?(;|$)/gi, "Domain=" + domain + ";");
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
    let isSameBasePath = cookiePath.startsWith(basePath) && (cookiePath.length === basePath.length || cookiePath[basePath.length] === "/");
    if (isSameBasePath) {
      newPath = cookiePath;
    } else {
      newPath = proxyTokenPrefix.slice(0, -1) + cookiePath;
    }
  }
  if (/Path\s*=/i.test(rewritten)) {
    rewritten = rewritten.replace(/Path\s*=\s*([^;]*)(;|$)/gi, "Path=" + newPath + ";");
  } else {
    rewritten += "; Path=" + newPath + ";";
  }
  if (!/Domain\s*=/i.test(rewritten)) {
    rewritten += "; Domain=" + domain + ";";
  }
  rewritten = rewritten.replace(/Max-Age\s*=\s*[^;]*?(;|$)/gi, "");
  let expiresMatch = rewritten.match(/Expires\s*=\s*([^;]*?)(;|$)/i);
  if (expiresMatch) {
    let expiresValue = expiresMatch[1];
    if (!isExpiredDate(expiresValue)) {
      rewritten = rewritten.replace(/Expires\s*=\s*[^;]*?(;|$)/gi, "");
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
var strippedHeaderNames = /* @__PURE__ */ new Set([
  "cdn-loop",
  "forwarded",
  "via",
  "x-real-ip",
  "true-client-ip",
  "x-client-ip",
  "x-cluster-client-ip",
  "fastly-client-ip",
  "fly-client-ip"
]);
function stripProxyHeaders(headers) {
  if (!headers) {
    return;
  }
  let namesToDelete = [];
  headers.forEach((_value, name) => {
    let lowerName = name.toLowerCase();
    let isProxyHeader = name.startsWith("siteproxy") || lowerName.startsWith("cf-") || lowerName.startsWith("x-forwarded") || strippedHeaderNames.has(lowerName);
    if (isProxyHeader) {
      namesToDelete.push(name);
    }
  });
  namesToDelete.forEach((headerName) => {
    headers.delete(headerName);
  });
}

// src/proxy/normalize.mjs
var parseCookieStringSimple = (cookieString) => {
  let cookies = {};
  cookieString.split(";").forEach((part) => {
    let [name, value] = part.split("=").map((item) => item.trim());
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
    let { protocol, host } = parseProtocolHost(pathname);
    if (protocol === "http" || protocol === "https") {
      pathname = pathname.substring(pathname.indexOf(host) + host.length);
      let rewrittenUrl = "" + proxyPrefix + protocol + "/" + host + pathname + requestUrl.search;
      if (pathname) {
        context.req.extractedUrl = rewrittenUrl;
      }
      return await next();
    }
  }
  let { protocol: cookieProtocol, host: cookieHost } = parseProtocolHost(pathname);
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
var unproxyUrl = (url) => {
  let config = getConfig();
  let proxyPrefix = config.proxy_url + config.token_prefix;
  let result = url.replace(new RegExp(proxyPrefix + "(http[s]?)/([^/]+)"), "$1://$2");
  result = result || "";
  return result;
};

// src/rewrite/index.mjs
function rewriteJavaScript(source, pattern, replacement) {
  let length = source.length;
  let index = 0;
  let copyIndex = 0;
  let result = "";
  let previousToken = ";";
  let expressionChars = "(,;:!&|?=+-*~<>{}[]^%";
  let keywordSet = /* @__PURE__ */ new Set([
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
        if (nextChar === void 0 || /[\s)\],;:!&|?+\-*=<>}.]/.test(nextChar)) {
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
    if (char === '"' || char === "'" || char === "`") {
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
    if (char !== " " && char !== "	" && char !== "\n" && char !== "\r") {
      previousToken = char;
    }
    index++;
  }
  emitReplaced(length);
  return result;
}
var siteSpecificReplacements = [
  {
    domain: "google.com",
    replacements: [
      {
        regex: /;\w+?\.integrity='sha.+?';/,
        replacement: ";"
      }
    ]
  }
];
var identifierReplacements = [
  {
    regex: /(?<![-\w])location(?![-\w])/,
    replacement: "___location"
  },
  {
    regex: /\bnavigator.serviceWorker\b/,
    replacement: "navigator.___serviceWorker"
  },
  {
    regex: /\bdocument.requestStorageAccessFor\b/,
    replacement: "document.___requestStorageAccessFor"
  }
];
function rewriteSrcset(srcset, rewrite) {
  let isWhitespace = (char) => char === " " || char === "	" || char === "\n" || char === "\r" || char === "\f";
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
  body,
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
    siteSpecificReplacements.forEach((siteRule) => {
      if (proxyRealHost.includes(siteRule.domain)) {
        siteRule.replacements.forEach((replacementRule) => {
          result = result.replace(new RegExp(replacementRule.regex, "g"), replacementRule.replacement);
        });
      }
    });
  }
  if (!skipIdentifierRewrite) {
    identifierReplacements.forEach(({ regex, replacement }) => {
      result = rewriteJavaScript(result, new RegExp(regex, "g"), replacement);
    });
    result = result.replace(/\bwindow\.location\.href\b/g, "window.___location.href");
  }
  if (!skipUrlRewrite) {
    result = result.replace(
      /<script[^>]*>/gi,
      (scriptTag) => scriptTag.replace(/\s+integrity\s*=\s*['\"][^'\"]*['\"]/i, "")
    );
    result = result.replace(
      /<link[^>]*>/gi,
      (linkTag) => linkTag.replace(/\s+integrity\s*=\s*['\"][^'\"]*['\"]/i, "")
    );
  }
  if (!isLoginHost(proxyRealHost) && !skipUrlRewrite) {
    let rewriteUrlValue = (url) => {
      let hasTokenPrefix = proxyUrlPrefix.endsWith(tokenPrefix) && tokenPrefix.length > 0 && proxyUrlPrefix.length > tokenPrefix.length ? proxyUrlPrefix.slice(0, -tokenPrefix.length) : "";
      url = url.replace(/(url)\s*\(\s*([^)'\"\s]+)\s*\)/g, (match, quote, matchedUrl) => {
        let entityPrefix = "";
        let entityMatch = matchedUrl.match(/^(&quot;|&#34;|&apos;|&#39;)/i);
        let isWrappedEntity = entityMatch && matchedUrl.length > entityMatch[1].length * 2 && matchedUrl.slice(-entityMatch[1].length).toLowerCase() === entityMatch[1].toLowerCase();
        if (isWrappedEntity) {
          entityPrefix = entityMatch[1];
          matchedUrl = matchedUrl.slice(entityPrefix.length, matchedUrl.length - entityPrefix.length);
        }
        let isAlreadyProxied = matchedUrl.startsWith("data:") || matchedUrl.startsWith("#") || matchedUrl.startsWith(proxyUrlPrefix) || matchedUrl.startsWith(tokenPrefix) || hasTokenPrefix && matchedUrl.startsWith(hasTokenPrefix);
        if (isAlreadyProxied) {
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
          if (!candidateUrl) {
            return match;
          }
          let isAlreadyProxied = candidateUrl.startsWith(proxyUrlPrefix) || candidateUrl.startsWith(tokenPrefix) || hasTokenPrefix && candidateUrl.startsWith(hasTokenPrefix);
          let isInsideScript = findClosingQuote(trailing, suffix) || findClosingParen(trailing, suffix);
          if (isAlreadyProxied || isInsideScript) {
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
      let rewriteUrl = (targetUrl) => {
        if (!targetUrl) {
          return targetUrl;
        }
        let isAlreadyProxied = targetUrl.startsWith(proxyUrlPrefix) || targetUrl.startsWith(tokenPrefix) || hasTokenPrefix && targetUrl.startsWith(hasTokenPrefix);
        if (isAlreadyProxied) {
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
      url = url.replace(
        srcsetPattern,
        (fullMatch, attrName, quoteChar, srcsetValue) => attrName + "=" + quoteChar + rewriteSrcset(srcsetValue, rewriteUrl) + quoteChar
      );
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

// src/proxy/response.mjs
var zlibModule;
var locationGuardSnippet = "if(typeof self!=='undefined'&&typeof self.___location==='undefined'){try{self.___location=self.location}catch(e){}}\n";
function replaceHtmlCharset(htmlText, charset = "utf-8") {
  let result = htmlText.replace(
    /<meta\s+[^>]*charset\s*=\s*[\"']?([0-9a-zA-Z\-]+)[\"']?[^>]*>/gi,
    (tag) => tag.replace(/charset\s*=\s*[\"']?[0-9a-zA-Z\-]+[\"']?/i, 'charset="' + charset + '"')
  );
  result = result.replace(
    /<meta\s+http-equiv=[\"']?Content-Type[\"']?\s+[^>]*content=[\"'][^\"']*charset=[^\"']*[\"'][^>]*>/gi,
    '<meta http-equiv="Content-Type" content="text/html; charset=' + charset + '">'
  );
  return result;
}
function replaceHeaderCharset(headers, charset) {
  let contentType = headers.get("content-type");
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
async function decompressBody(buffer, encoding) {
  if (isNodeEnvironment()) {
    return await decompressBodyNode(buffer, encoding);
  } else {
    return await decompressBodyWeb(buffer, encoding);
  }
}
async function compressBody(buffer, encoding) {
  if (isNodeEnvironment()) {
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
  let bodyView = body instanceof Uint8Array ? new Uint8Array(body.buffer, body.byteOffset, body.byteLength) : new Uint8Array(body);
  result.set(bodyView, offset);
  return result;
}
function proxyUrlPrefixFor(config) {
  let base = config.proxy_url.endsWith("/") ? config.proxy_url.slice(0, -1) : config.proxy_url;
  return base + config.token_prefix;
}
async function buildProxyResponse({ proxyResponse, newResHeaders, req, oversizedHeaders }, config, isLoginHostFn = isLoginHost, decompressFn = decompressBody, compressFn = compressBody) {
  let activeConfig = config || getConfig();
  let proxyUrlPrefix = proxyUrlPrefixFor(activeConfig);
  let proxyRealProtocol = req.proxy_real_protocol;
  let proxyRealHost = req.proxy_real_host;
  let injectedScript = "<script>\n  if (!window.siteproxy_injected_flag) {\n    var proxy_url_prefix = '" + proxyUrlPrefix + "';\n    var proxy_real_protocol = '" + proxyRealProtocol + "';\n    var proxy_real_host = '" + proxyRealHost + "';\n    var config_proxy_url = '" + activeConfig.proxy_url + "';\n    var config_token_prefix = '" + activeConfig.token_prefix + `';
    function proxyRewrite(url) {
      if (typeof url !== "string") return url;
      if (url.startsWith(proxy_url_prefix)) return url;
      if (url.startsWith("http://") || url.startsWith("https://")) {
        var protocol = url.split("://")[0];
        var rest = url.substring(protocol.length + 3);
        return proxy_url_prefix + protocol + "/" + rest;
      }
      if (url.startsWith("//")) {
        return proxy_url_prefix + "https/" + url.substring(2);
      }
      if (url.startsWith("/")) {
        return proxy_url_prefix + proxy_real_protocol + "/" + proxy_real_host + url;
      }
      // relative path without leading slash
      return proxy_url_prefix + proxy_real_protocol + "/" + proxy_real_host + "/" + url;
    }
    window.___location = (function() {
      var target = window.location;
      return {
        get href() { return target.href; },
        set href(v) { target.href = proxyRewrite(v); },
        replace(v) { target.replace(proxyRewrite(v)); },
        assign(v) { target.assign(proxyRewrite(v)); },
        reload: target.reload.bind(target)
      };
    })();
    var originalReplaceState = window.history.replaceState;
    var originalPushState = window.history.pushState;
    window.history.___replaceState = function(state, title, url) {
      var rewritten = url !== undefined ? proxyRewrite(url) : url;
      return originalReplaceState.call(this, state, title, rewritten);
    };
    window.history.___pushState = function(state, title, url) {
      var rewritten = url !== undefined ? proxyRewrite(url) : url;
      return originalPushState.call(this, state, title, rewritten);
    };
  } else {
    proxy_url_prefix = '` + proxyUrlPrefix + "';\n    proxy_real_protocol = '" + proxyRealProtocol + "';\n    proxy_real_host = '" + proxyRealHost + "';\n    config_proxy_url = '" + activeConfig.proxy_url + "';\n    config_token_prefix = '" + activeConfig.token_prefix + `';
    window.siteproxy_injected_flag = false; // reset flag to allow script re-execution
    if (window.proxy_worker_registration && window.proxy_worker_registration.active) {
      window.proxy_worker_registration.active.postMessage({
        type: 'PROXY_CUR_LOCATION',
        data: { protocol: proxy_real_protocol, host: proxy_real_host }
      });
    }
  }
</script><script src="/siteproxy-response-injected.js?v=4"></script>`;
  let tokenPrefix = activeConfig.token_prefix;
  rewriteRedirectLocation(
    proxyResponse,
    newResHeaders,
    proxyUrlPrefix,
    proxyRealProtocol,
    proxyRealHost,
    tokenPrefix
  );
  let body = await rewriteResponseBody(
    proxyResponse,
    newResHeaders,
    injectedScript,
    req,
    activeConfig,
    isLoginHostFn,
    decompressFn,
    compressFn
  );
  if (proxyResponse.status === 204 || [301, 302, 303, 304, 307, 308].includes(proxyResponse.status)) {
    body = void 0;
    newResHeaders.delete("content-length");
    newResHeaders.delete("content-encoding");
    newResHeaders.delete("transfer-encoding");
  }
  if (oversizedHeaders && Object.keys(oversizedHeaders).length > 0 && body !== void 0) {
    let bodyBytes;
    if (body instanceof Uint8Array || body instanceof ArrayBuffer) {
      bodyBytes = body;
    } else if (body && typeof body.getReader == "function") {
      let reader = body.getReader();
      let chunks = [];
      let totalLength = 0;
      while (true) {
        let { value: chunk, done } = await reader.read();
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
function isGithubHomeRequest(req) {
  try {
    const path = new URL(req.url).pathname;
    return path.endsWith("/https/github.com/") || path.endsWith("/https/github.com");
  } catch (error) {
    return false;
  }
}
async function rewriteResponseBody(proxyResponse, newResHeaders, injectedScript, req, config, isLoginHostFn, decompressFn, compressFn) {
  let activeConfig = config || getConfig();
  let proxyUrlPrefix = proxyUrlPrefixFor(activeConfig);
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
      body = void 0;
      return body;
    }
    let metaCharsetText = new TextDecoder("iso-8859-1").decode(body);
    let metaCharsetMatch = metaCharsetText.match(/<meta\s+[^>]*charset\s*=\s*["']?([0-9a-zA-Z\-]+)["']?[^>]*>/i);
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
          body = body.replace(closingTagPattern, (tag) => tag + injectedScript);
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
        body,
        proxy_real_host: proxyRealHost,
        proxy_real_protocol: proxyRealProtocol,
        proxy_url_prefix: proxyUrlPrefix,
        token_prefix: activeConfig.token_prefix,
        skipUrlRewrite: isJavaScript || isHtml && proxyRealHost === "github.com" && isGithubHomeRequest(req),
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
          body = body.replace(closingTagPattern, (tag) => tag + injectedScript);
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
    if (isNodeEnvironment() && proxyResponse.status < 500) {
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
    if (responseBody?.byteLength !== void 0 || responseBody?.length !== void 0) {
      newResHeaders.set("content-length", String(responseBody.byteLength || responseBody.length || 0));
    }
    newResHeaders.delete("transfer-encoding");
  }
  if (responseBody instanceof ArrayBuffer) {
    responseBody = new Uint8Array(responseBody);
  }
  return responseBody;
}

// src/proxy/request.mjs
function cookiePathForTarget(tokenPrefix, protocol, host) {
  let path = tokenPrefix.endsWith("/") ? tokenPrefix : tokenPrefix + "/";
  path += protocol + "/" + host + "/";
  return path.startsWith("/") ? path : "/" + path;
}
var proxyRequestMiddleware = async (context, next, options = {}) => {
  let configProvider = options.getConfig || getConfig;
  let specialSiteFilter = options.need2beFiltered || isSpecialSite;
  let protocolHostParser = options.pathname2protocol_host || parseProtocolHost;
  let responseBuilder = options.responseModification || buildProxyResponse;
  let fetchImpl = options.fetch || fetch;
  let config = configProvider();
  let { req } = context;
  let tokenPrefix = config.token_prefix;
  let proxyPrefix = config.proxy_url + tokenPrefix;
  let proxyHost = config.proxy_url.substring(config.proxy_url.indexOf("//") + 2);
  if (proxyHost.indexOf(":") !== -1) {
    proxyHost = proxyHost.substring(0, proxyHost.indexOf(":"));
  }
  if (specialSiteFilter(req.extractedUrl)) {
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
  let { protocol: targetProtocol, host: targetHost } = protocolHostParser(pathAfterPrefix);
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
  let rewritePath = (pathParam) => {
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
    let optionsResponse = await fetchImpl(optionsUrl, {
      method: "OPTIONS",
      headers: optionsHeaders,
      redirect: "manual"
    });
    context.res = optionsResponse;
    return;
  }
  req.proxy_real_host = targetHost;
  let buildForwardHeaders = async (requestHeaders, protocolParam, hostParam) => {
    let activeConfig = configProvider();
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
      let cookieLength = isNodeEnvironment() ? Buffer.byteLength(cookieHeader) : new TextEncoder().encode(cookieHeader).byteLength;
      console.log("cookieHeader length:" + cookieLength);
      if (cookieLength > 4e3) {
        let expireCookies = cookieHeader.split(";").map((part) => part.trim().split("=", 2)).map(
          ([cookieKey]) => cookieKey.startsWith("proxy_real_") ? null : cookieKey + "=; Expires=Thu, 01 Jan 1970 00:00:00 GMT; Path=/"
        ).filter(Boolean);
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
    let resultHeaders = new Headers();
    let setCookieValues = [];
    let maxHeaderLength = 4096;
    let reportOnlyHeaders = /* @__PURE__ */ new Set([
      "report-to",
      "nel",
      "reporting-endpoints",
      "cross-origin-embedder-policy-report-only",
      "cross-origin-opener-policy-report-only",
      "permissions-policy-report-only",
      "content-security-policy-report-only"
    ]);
    let hasTransferEncoding = responseHeaders.has("transfer-encoding");
    responseHeaders.forEach((headerValue2, headerName3) => {
      let lowerName = headerName3.toLowerCase();
      if (lowerName !== "set-cookie") {
        if (reportOnlyHeaders.has(lowerName) || lowerName === "content-length" && hasTransferEncoding) {
          return;
        }
        if (headerValue2 && headerValue2.length > maxHeaderLength) {
          if ((responseHeaders.get("content-type") || "").toLowerCase().includes("text/event-stream")) {
            console.log(
              "Dropping oversized response header (streaming response):",
              headerName3,
              "size=",
              headerValue2.length
            );
            return;
          }
          if (!oversizedHeaders) {
            console.log(
              "Dropping oversized response header (no service worker to unwrap it):",
              headerName3,
              "size=",
              headerValue2.length
            );
            return;
          }
          oversizedHeaders[headerName3] = headerValue2;
          console.log(
            "Smuggling oversized response header via body:",
            headerName3,
            "size=",
            headerValue2.length
          );
          return;
        }
        resultHeaders.set(headerName3, headerValue2);
      } else {
        setCookieValues.push(headerValue2);
      }
    });
    let cookiePath = cookiePathForTarget(tokenPrefix, targetProtocol, targetHost);
    setCookieValues.forEach((setCookie) => {
      setCookie.split(/,(?!(?:\s+[0-9]{2}))/).forEach((cookie) => {
        if (isMalformedCookie(cookie)) {
          return;
        }
        let rewrittenCookie = rewriteSetCookie(cookie, proxyHost, cookiePath);
        resultHeaders.append("Set-Cookie", rewrittenCookie);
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
      let cookiePath = cookiePathForTarget(tokenPrefix, targetProtocol, targetHost);
      headerError.expireCookies.forEach((expireCookie) => {
        let cookieVariants = buildCookieVariants(expireCookie, proxyHost, cookiePath);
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
  let body = context.req.method !== "GET" ? await context.req.arrayBuffer() : void 0;
  if (body && body.byteLength === 0) {
    body = void 0;
  }
  stripProxyHeaders(forwardHeaders);
  forwardHeaders.set("host", targetHost);
  forwardHeaders.set("Accept-Encoding", "gzip");
  let proxyResponse;
  try {
    console.log("Fetching real website:", targetUrl);
    proxyResponse = await fetchImpl(targetUrl, {
      method: context.req.method,
      headers: forwardHeaders,
      body,
      redirect: "manual",
      decompress: false
    });
  } catch (fetchError) {
    console.error(
      "Fetch error occurred:",
      fetchError.message,
      "Proxy URL:",
      targetUrl,
      "Method:",
      context.req.method
    );
    context.res = new Response("Proxy fetch error", {
      status: 502
    });
    return;
  }
  let oversizedHeaders2 = context.req.raw.headers.get("siteproxy-sw") === "1" ? {} : null;
  let newResHeaders = await processResponseHeaders(proxyResponse.headers, oversizedHeaders2);
  context.res = await responseBuilder({
    proxyResponse,
    newResHeaders,
    req,
    oversizedHeaders: oversizedHeaders2
  });
};

// src/index.mjs
var honoApp = new Hono2();
loadConfig((config) => {
  globalThis.proxy_url = config.proxy_url;
  globalThis.token_prefix = config.token_prefix || "/user22334455/";
  honoApp.use("*", async (context, next) => {
    if (context.req.path.endsWith("siteproxy-response-injected.js")) {
      return context.text(client_default, {
        headers: {
          "Content-Type": "application/javascript",
          "Cache-Control": "no-cache, no-store, must-revalidate"
        }
      });
    }
    await next();
  });
  honoApp.use("*", async (context, next) => {
    await next();
    const response = context.res;
    const headers = new Headers(response.headers);
    const hasCsp = headers.has("Content-Security-Policy") || headers.has("Content-Security-Policy-Report-Only");
    if (!hasCsp) {
      return;
    }
    headers.delete("Content-Security-Policy");
    headers.delete("Content-Security-Policy-Report-Only");
    context.res = new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers
    });
  });
  honoApp.use("*", serveHomePage);
  honoApp.use("*", serveServiceWorker);
  honoApp.use("*", normalizeProxyRequest);
  honoApp.use("*", proxyRequestMiddleware);
  honoApp.use("*", async (context, next) => {
    try {
      await next();
    } catch (error) {
      console.error("Error in middleware for " + context.req.url + ": " + error.message);
      return context.text("Internal Server Error: " + error.message, 500);
    }
  });
  if (isNodeEnvironment()) {
    Promise.resolve().then(() => (init_dist(), dist_exports)).then(({ serve: serve2 }) => {
      serve2(
        {
          fetch: honoApp.fetch,
          port: config.local_listen_port
        },
        (address) => {
          console.log("Listening on http://localhost:" + address.port);
        }
      );
    }).catch((error) => console.error("Failed to import @hono/node-server:", error));
  }
});
var workerEntry = {
  fetch(request, env, executionCtx) {
    applyWorkerEnv(env);
    return honoApp.fetch(request, env, executionCtx);
  }
};
var index_default = workerEntry;
export {
  index_default as default
};

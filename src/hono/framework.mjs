/**
 * Minimal Hono-compatible framework core.
 *
 * Contains the request/response wrappers, Context, HonoBase, and the regex/trie
 * routers. This module has no SiteProxy-specific dependencies so it can be read
 * or replaced independently from the proxy pipeline.
 */

// Compose middleware into a single handler with error/not-found hooks.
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
// Request body parsing helpers.
var matchedRoutesKey = Symbol();
var parseBody = async (request, options = Object.create(null)) => {
  let {
    all = false,
    dot = false
  } = options;
  let contentType = request.headers.get("content-type") || "";
  if (contentType.startsWith("multipart/form-data") || contentType?.startsWith("application/x-www-form-urlencoded")) {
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
// Path/query helpers shared by the routers and HonoBase.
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
// Join base paths without producing duplicate slashes.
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
// Decode query parameters lazily; the + sign is treated as a space.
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
// Thin wrapper around a Fetch Request, with cached body/query/header views.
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
// Per-request Context passed to middleware and handlers. It owns the response
// state and the not-found/error hooks.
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
// Base application: route registration, matching, and middleware composition.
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
// RegExpRouter: match one method/path pair against the compiled table.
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
// Build method/path matcher tables for RegExpRouter.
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
// Compile route patterns into one regular expression per HTTP method.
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
// Select the best available router and rebuild when routes change.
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
// TrieRouter node. Each node stores handlers by method and a param name.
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
// Trie-based router used as a fallback/alternative to RegExpRouter.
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
// Public Hono class: HonoBase with the default SmartRouter wiring.
var Hono = class extends HonoBase {
  constructor(argA = {}) {
    super(argA);
    this.router = argA.router ?? new SmartRouter({
      routers: [new RegExpRouter(), new TrieRouter()]
    });
  }
};


export { Hono };

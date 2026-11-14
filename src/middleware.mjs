/**
 * Proxy request pipeline.
 *
 * Ordering is security-sensitive:
 *   1. serve the token-scoped service worker or built-in homepage;
 *   2. normalize token/referer/cookie into a target URL;
 *   3. forward the request and rewrite the upstream response.
 * The token in the URL path is the only authentication gate; do not move the
 * service-worker route ahead of the token check.
 */

import { getConfig, isSpecialSite } from "./config.mjs";
import { buildProxyResponse } from "./response.mjs";
import {
  parseProtocolHost,
  parseCookieHeader,
  stripProxyCookies,
  rewriteSetCookie,
  buildCookieVariants,
  stripProxyHeaders,
  isMalformedCookie,
  unproxyUrlString,
  isNodeRuntimeCompat
} from "./cookies.mjs";
import { homePageHtml, serviceWorkerSource } from "./embedded/index.mjs";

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
  // Resolve the upstream target. The token path is authoritative; Referer and
  // proxy cookies are only compatibility fallbacks for older pages.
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
  // Forward CORS preflight directly; no body rewriting is needed.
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
  // Build the upstream request headers. Internal cookies and proxy-identifying
  // headers are removed; cookies over the limit are expired client-side.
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
      let cookieLength = isNodeRuntimeCompat()
        ? Buffer.byteLength(cookieHeader)
        : new TextEncoder().encode(cookieHeader).byteLength;
      console.log("cookieHeader length:" + cookieLength);
      if (cookieLength > 4000) {
        let expireCookies = cookieHeader
          .split(";")
          .map(part => part.trim().split("=", 2))
          .map(([cookieKey]) =>
            cookieKey.startsWith("proxy_real_")
              ? null
              : cookieKey + "=; Expires=Thu, 01 Jan 1970 00:00:00 GMT; Path=/"
          )
          .filter(Boolean);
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
  // Filter upstream response headers and scope Set-Cookie to the proxy path.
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
    let reportOnlyHeaders = new Set([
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
  // The final upstream URL. Only http/https is allowed by the checks above.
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
  // The service worker opts into the body-header envelope only when present.
  let oversizedHeaders2 = context.req.raw.headers.get("siteproxy-sw") === "1" ? {} : null;
  let newResHeaders = await processResponseHeaders(proxyResponse.headers, oversizedHeaders2);
  context.res = await buildProxyResponseFn({
    proxyResponse: proxyResponse,
    newResHeaders: newResHeaders,
    req: req,
    oversizedHeaders: oversizedHeaders2
  });
};
// Serve the homepage and the token-scoped service worker. Keep this before
// normalizeProxyRequest so these paths are not treated as upstream URLs.
var serveServiceWorker = async (context, next) => {
  let config = getConfig();
  let proxyPrefix = config.proxy_url + config.token_prefix;
  let requestUrl = new URL(context.req.url);
  if (context.req.extractedUrl) {
    requestUrl = new URL(context.req.extractedUrl);
  }
  let tokenPrefix = config.token_prefix.endsWith("/") ? config.token_prefix : config.token_prefix + "/";
  let serviceWorkerPath = tokenPrefix + "siteproxy_service_worker.js";
  // The homepage is served directly, so opening the token root is a 200
  // instead of a redirect to an external site.
  let homePath = tokenPrefix;
  let homePathNoSlash = tokenPrefix.endsWith("/") ? tokenPrefix.slice(0, -1) : tokenPrefix;
  let isHomeRequest = requestUrl.pathname === homePath || requestUrl.pathname === homePathNoSlash;
  let isReadMethod = context.req.method === "GET" || context.req.method === "HEAD";
  if (isHomeRequest && isReadMethod) {
    return context.html(homePageHtml);
  }
  if (requestUrl.pathname === serviceWorkerPath) {
    let searchParams = requestUrl.searchParams;
    let proxyRealProtocol = searchParams.get("proxy_real_protocol");
    let proxyRealHost = searchParams.get("proxy_real_host");
    if (!proxyRealHost) {
      return next();
    }
    // The service worker needs the deployment prefix and target in its
    // generated prelude. This route is token-gated by its path above.
    const scriptPrelude =
      "\n      const proxy_url_prefix = '" + proxyPrefix + "';\n" +
      "      const proxy_real_protocol = '" + proxyRealProtocol + "';\n" +
      "      const proxy_real_host = '" + proxyRealHost + "';\n" +
      "      const config_proxy_url = '" + config.proxy_url + "';\n" +
      "      const config_token_prefix = '" + config.token_prefix + "';\n    ";
    let scriptBody = scriptPrelude + serviceWorkerSource;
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
// Normalize token/referer/cookie-derived paths into a proxied target URL.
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


export { serveServiceWorker, normalizeProxyRequest, proxyRequestMiddleware };

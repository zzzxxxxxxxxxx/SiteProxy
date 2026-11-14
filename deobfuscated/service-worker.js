/*
 * Deobfuscated from siteproxy 2.7.11 (bundle.mjs).
 * Generated with Node 22.14.0 + webcrack 2.15.1 plus a local string-array prepass.
 * This is a reverse-engineered equivalent, not the original source.
 * See README.md in this directory for scope and limitations.
 */
const proxy_url_prefix = "http://localhost:5006/user22334455/";
const proxy_real_protocol = "https";
const proxy_real_host = "example.com";
const config_proxy_url = "http://localhost:5006";
const config_token_prefix = "/user22334455/";
const rsaPublicKey = "-----BEGIN PUBLIC KEY-----MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAwEJP4gVNBL/GHwMP6o4CSWsQeT22KLYDgJqlVXrUKw78iPI/t/a7kom235C6/sHEhC40oLLjdczIINLGs0gLicwDnXNhOEu3RfpJFg4SOomjIEpXPYIC4pdTi/2dRHFqWwU9u3FUUxX261VfDabUD9ab5kgyhqMNTwIN86TdsZUG6Lz9K/Bv6H+55wkE+5pTj/w0IigZCS1UmwUWLF81mXQ4fw3p86qzGrRbB+ri4gEHUTIol+NPJB22SN+Q4PD91LfOW/P5X0mg7SuHJTBoELhGKwqVnWlpz4V158BLakdmedo63zS+LsmxL2OgjFecpclIgb1jyX5ic84EUjHviwIDAQAB-----END PUBLIC KEY-----";
function charsToBytes(text) {
  const buffer = new ArrayBuffer(text.length);
  const bytes = new Uint8Array(buffer);
  for (let index = 0, length = text.length; index < length; index++) {
    bytes[index] = text.charCodeAt(index);
  }
  return buffer;
}
async function importRsaPublicKey(publicKey) {
  const beginMarker = "-----BEGIN PUBLIC KEY-----";
  const endMarker = "-----END PUBLIC KEY-----";
  let keyBody = publicKey.replace(beginMarker, "").replace(endMarker, "");
  const der = atob(keyBody.trim());
  const buffer = charsToBytes(der);
  return await self.crypto.subtle.importKey("spki", buffer, {
    name: "RSA-OAEP",
    hash: "SHA-256"
  }, true, ["encrypt"]);
}
async function rsaEncrypt(text) {
  const cryptoKey = await importRsaPublicKey(rsaPublicKey);
  const encoder = new TextEncoder();
  const data = encoder.encode(text);
  const encrypted = await self.crypto.subtle.encrypt({
    name: "RSA-OAEP"
  }, cryptoKey, data);
  const encryptedBytes = new Uint8Array(encrypted);
  return arrayBufferToBase64(encryptedBytes);
}
function arrayBufferToBase64(buffer) {
  const binary = String.fromCharCode.apply(null, buffer);
  const base64 = btoa(binary);
  return base64;
}
async function generateAesKey() {
  const cryptoKey = await self.crypto.subtle.generateKey({
    name: "AES-CBC",
    length: 256
  }, true, ["encrypt", "decrypt"]);
  const rawKey = await self.crypto.subtle.exportKey("raw", cryptoKey);
  const base64Key = bytesToBase64(new Uint8Array(rawKey));
  return {
    key: cryptoKey,
    base64Key: base64Key
  };
}
async function aesEncrypt(text, cryptoKey) {
  const encoder = new TextEncoder();
  const data = encoder.encode(text);
  const iv = self.crypto.getRandomValues(new Uint8Array(16));
  const encrypted = await self.crypto.subtle.encrypt({
    name: "AES-CBC",
    iv: iv
  }, cryptoKey, data);
  const result = new Uint8Array(iv.length + encrypted.byteLength);
  result.set(iv);
  result.set(new Uint8Array(encrypted), iv.length);
  return bytesToBase64(result);
}
function bytesToBase64(bytes) {
  const binary = String.fromCharCode.apply(null, bytes);
  return btoa(binary);
}
var hostMap = {};
function stripProxyPrefix(url) {
  if (!url.startsWith(proxy_url_prefix)) {
    return null;
  }
  const path = url.substring(proxy_url_prefix.length);
  const parts = path.split("/");
  if (parts.length >= 2) {
    const protocol = parts[0];
    const host = parts[1];
    return {
      protocol: protocol,
      host: host
    };
  }
  return null;
}
function cleanHostMap() {
  const now = Date.now();
  for (let key in hostMap) {
    if (now > hostMap[key].lasttime + 30000) {
      delete hostMap[key];
    }
  }
}
setInterval(cleanHostMap, 2000);
let decodeProxiedUrl = input => {
  input = input.replace(new RegExp(proxy_url_prefix + "(http[s]?)/([^/]+)", "g"), "$1://$2");
  input = input.replace(/___location/g, "location");
  input = input.replace(/___URL/g, "URL");
  input = input.replace(/___domain/g, "domain");
  input = input.replace(/___pushState/g, "pushState");
  input = input.replace(/___replaceState/g, "replaceState");
  input = input.replace(/navigator.___serviceWorker/g, "navigator.serviceWorker");
  input = input.replace(/document.___requestStorageAccessFor/g, "document.requestStorageAccessFor");
  return input;
};
self.addEventListener("message", argA => {
  if (argA.data.type === "PROXY_CUR_LOCATION") {
    if (argA.data.data.protocol !== "undefined" && argA.data.data.host !== "undefined" && (argA.data.data.protocol !== self.proxy_target_protocol || argA.data.data.host !== self.proxy_target_host)) {
      self.proxy_target_protocol = argA.data.data.protocol;
      self.proxy_target_host = argA.data.data.host;
    }
  } else if (argA.data.type === "PROXY_URL_HOST_MAP") {
    hostMap[argA.data.data.pathname] = {
      real_protocol: argA.data.data.real_protocol,
      real_host: argA.data.data.real_host,
      lasttime: Date.now()
    };
  }
});
self.addEventListener("install", argA => {
  self.skipWaiting();
});
self.addEventListener("activate", argA => {
  argA.waitUntil(self.clients.claim());
});
const SITEPROXY_HEADER = new Uint8Array([0, 0, 83, 73, 84, 69, 80, 82, 79, 88, 89, 72, 68, 82, 0]);
function hasSiteProxyHeader(argA) {
  if (argA.byteLength < SITEPROXY_HEADER.length) {
    return false;
  }
  for (let index = 0; index < SITEPROXY_HEADER.length; index++) {
    if (argA[index] !== SITEPROXY_HEADER[index]) {
      return false;
    }
  }
  return true;
}
async function decodeOversizedHeaders(response) {
  if (response.headers.get("x-siteproxy-body-headers") !== "1") {
    return response;
  }
  let buffer;
  try {
    buffer = await response.arrayBuffer();
  } catch (error) {
    return response;
  }
  const bytes = new Uint8Array(buffer);
  if (!hasSiteProxyHeader(bytes)) {
    return new Response(buffer, {
      status: response.status,
      statusText: response.statusText,
      headers: response.headers
    });
  }
  const offset = SITEPROXY_HEADER.length;
  if (bytes.byteLength < offset + 4) {
    return response;
  }
  const headerLength = bytes[offset] << 24 | bytes[offset + 1] << 16 | bytes[offset + 2] << 8 | bytes[offset + 3];
  if (headerLength < 0 || headerLength > bytes.byteLength - offset - 4) {
    return response;
  }
  const bodyStart = offset + 4;
  const bodyEnd = bodyStart + headerLength;
  let headerJson;
  try {
    headerJson = JSON.parse(new TextDecoder("utf-8").decode(bytes.subarray(bodyStart, bodyEnd)));
  } catch (parseError) {
    return response;
  }
  const body = bytes.subarray(bodyEnd);
  const headers = new Headers();
  response.headers.forEach((value, name) => {
    const lowerName = name.toLowerCase();
    if (lowerName === "x-siteproxy-body-headers") {
      return;
    }
    if (lowerName === "content-length") {
      return;
    }
    if (lowerName === "content-encoding") {
      return;
    }
    headers.append(name, value);
  });
  for (const headerPairs in headerJson) {
    headers.set(headerPairs, headerJson[headerPairs]);
  }
  headers.set("content-length", String(body.byteLength));
  return new Response(body, {
    status: response.status,
    statusText: response.statusText,
    headers: headers
  });
}
self.addEventListener("fetch", argA => {
  argA.respondWith((async () => {
    const requestUrl = new URL(argA.request.url);
    if (requestUrl.hostname === "static.cloudflareinsights.com") {
      return new Response("", {
        status: 200,
        headers: {
          "content-type": "text/javascript"
        }
      });
    }
    let targetProtocol = self.proxy_target_protocol || proxy_real_protocol;
    let targetHost = self.proxy_target_host || proxy_real_host;
    let hostMatch = null;
    if (argA.clientId) {
      hostMatch = await self.clients.get(argA.clientId);
    }
    if (hostMatch && hostMatch.url && hostMatch.url.startsWith(proxy_url_prefix)) {
      const mappedUrl = stripProxyPrefix(hostMatch.url);
      if (mappedUrl) {
        targetProtocol = mappedUrl.protocol;
        targetHost = mappedUrl.host;
      }
    } else {
      const referer = argA.request.headers.get("referer");
      if (referer) {
        const unproxiedReferer = stripProxyPrefix(referer);
        if (unproxiedReferer) {
          targetProtocol = unproxiedReferer.protocol;
          targetHost = unproxiedReferer.host;
        }
      }
    }
    let targetOrigin = targetProtocol + "://" + targetHost;
    let targetUrl = argA.request.url;
    let headers = new Headers(argA.request.headers);
    headers.set("siteproxy-newreferer", targetOrigin);
    headers.set("siteproxy-sw", "1");
    let decodedSearch = decodeProxiedUrl(requestUrl.search);
    const serviceWorkerPrefix = config_token_prefix.endsWith("/") ? config_token_prefix : config_token_prefix + "/";
    const serviceWorkerPath = serviceWorkerPrefix + "siteproxy_service_worker.js";
    const isInternalRequest = config_proxy_url.endsWith(requestUrl.host) && (requestUrl.pathname === "/siteproxy-response-injected.js" || requestUrl.pathname === serviceWorkerPath);
    if (targetProtocol != "undefined" && !isInternalRequest) {
      if (!requestUrl.pathname.startsWith(config_token_prefix)) {
        if (targetHost !== requestUrl.host && !config_proxy_url.endsWith(requestUrl.host)) {
          targetHost = requestUrl.host;
        } else if (headers.get("siteproxy-target-host") && config_proxy_url.endsWith(requestUrl.host) && !requestUrl.pathname.includes(config_token_prefix)) {
          targetProtocol = headers.get("siteproxy-target-protocol");
          targetHost = headers.get("siteproxy-target-host");
          targetOrigin = headers.get("siteproxy-real-referer");
          headers.set("siteproxy-newreferer", targetOrigin);
        }
        if (!config_proxy_url.endsWith(targetHost)) {
          targetUrl = proxy_url_prefix + targetProtocol + "/" + targetHost + requestUrl.pathname + decodedSearch;
        }
      }
    }
    const authorization = headers.get("authorization");
    if (authorization && authorization.startsWith("Basic ")) {
      const {
        key: aesKey,
        base64Key: aesKey2
      } = await generateAesKey();
      let encryptedKey = await rsaEncrypt(aesKey2);
      headers.set("siteproxy-encrypt-aes-base64key", encryptedKey);
      let encryptedAuth = await aesEncrypt(authorization, aesKey);
      headers.set("siteproxy-encrypt-aes-authorization", encryptedAuth);
      headers.delete("authorization");
    }
    const requestInit = {
      method: argA.request.method,
      headers: headers,
      mode: "cors",
      credentials: "include",
      redirect: argA.request.redirect
    };
    if (["POST", "PUT", "PATCH"].includes(argA.request.method.toUpperCase())) {
      const clonedRequest = argA.request.clone();
      const contentType = clonedRequest.headers.get("Content-Type");
      const contentEncoding = clonedRequest.headers.get("Content-Encoding");
      if (!contentEncoding && contentType && (contentType.includes("json") || contentType.includes("text") || contentType.includes("form"))) {
        let bodyText = await clonedRequest.text();
        bodyText = decodeProxiedUrl(bodyText);
        requestInit.body = bodyText;
        if (/password/i.test(bodyText)) {
          let encryptedBody;
          let bodyAesKey;
          if (!requestInit.headers["siteproxy-encrypt-aes-base64key"]) {
            ({
              key: encryptedBody,
              base64Key: bodyAesKey
            } = await generateAesKey());
            let encryptedBody2 = await rsaEncrypt(bodyAesKey);
            requestInit.headers.set("siteproxy-encrypt-aes-base64key", encryptedBody2);
          }
          requestInit.body = await aesEncrypt(bodyText, encryptedBody);
          requestInit.headers.set("siteproxy-encrypted-body", "yes");
        }
      } else {
        let bodyBuffer = await clonedRequest.arrayBuffer();
        requestInit.body = bodyBuffer;
      }
      const requestWithBody = new Request(targetUrl, requestInit);
      return fetch(requestWithBody).then(decodeOversizedHeaders);
    } else {
      const requestNoBody = new Request(targetUrl, requestInit);
      return fetch(requestNoBody).then(bodyParam1 => {
        if (bodyParam1.status === 404) {
          return new Promise(bodyParam2 => setTimeout(() => bodyParam2(bodyParam1), 3000)).then(decodeOversizedHeaders);
        }
        return decodeOversizedHeaders(bodyParam1);
      });
    }
  })());
});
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


export { isNodeEnvironment, normalizeConfig, loadConfig, getConfig, isLoginHost, isSpecialSite };

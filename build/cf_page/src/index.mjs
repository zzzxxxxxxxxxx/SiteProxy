import { Hono } from "./hono/framework.mjs";
import { loadConfig, isNodeEnvironment } from "./config.mjs";
import { initializeNodeServer, nodeServerExports } from "./hono/node-server.mjs";
import { clientScriptSource } from "./embedded/index.mjs";
import { serveServiceWorker, normalizeProxyRequest, proxyRequestMiddleware } from "./middleware.mjs";

var isNodeCompat = isNodeEnvironment;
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



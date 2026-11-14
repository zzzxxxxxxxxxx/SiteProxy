/**
 * Application entry point.
 *
 * Creates the Hono app, registers middleware in a deliberate order, starts the
 * Node HTTP server, and exports the Worker fetch entry. The client script route
 * is intentionally registered before the proxy middleware.
 */
import { Hono } from "./hono/framework.mjs";
import { loadConfig, isNodeEnvironment } from "./config.mjs";
import { initializeNodeServer, nodeServerExports } from "./hono/node-server.mjs";
import { clientScriptSource } from "./embedded/index.mjs";
import { serveServiceWorker, normalizeProxyRequest, proxyRequestMiddleware } from "./middleware.mjs";

const honoApp = new Hono();

console.log("[index] isNodeEnvironment:", isNodeEnvironment());
console.log("[index] IS_NODE:", true);

loadConfig(config => {
  console.log("node environment!!!");
  globalThis.proxy_url = config.proxy_url;
  globalThis.token_prefix = config.token_prefix || "/user22334455/";

  // 1. Browser client script. Kept before the proxy middleware so it is served
  //    directly instead of being treated as an upstream URL.
  honoApp.use("*", async (context, next) => {
    if (context.req.path.endsWith("siteproxy-response-injected.js")) {
      return context.text(clientScriptSource, {
        headers: {
          "Content-Type": "application/javascript",
          "Cache-Control": "no-cache, no-store, must-revalidate"
        }
      });
    }
    await next();
  });

  // 2. Placeholder middleware preserved from the original bundle. It currently
  //    only continues the chain.
  honoApp.use("*", async (context, next) => {
    await next();
  });

  // 3. Remove upstream CSP headers after proxying. The proxy rewrites bodies
  //    and injects its own client, so the target policy is not meaningful here.
  honoApp.use("*", async (context, next) => {
    await next();
    context.res.headers.delete("Content-Security-Policy");
    context.res.headers.delete("Content-Security-Policy-Report-Only");
  });

  // 4. Proxy pipeline: token-scoped service worker/homepage, target
  //    normalization, then the upstream fetch and response rewrite.
  honoApp.use("*", serveServiceWorker);
  honoApp.use("*", normalizeProxyRequest);
  honoApp.use("*", proxyRequestMiddleware);

  // 5. Final error mapping for the proxy chain.
  honoApp.use("*", async (context, next) => {
    try {
      await next();
    } catch (error) {
      console.error("Error in middleware for " + context.req.url + ": " + error.message);
      return context.text("Internal Server Error: " + error.message, 500);
    }
  });

  // Node-only startup. In a Worker this promise rejects and is logged; the
  // exported workerEntry below remains the active entry point.
  Promise.resolve()
    .then(() => {
      initializeNodeServer();
      return nodeServerExports;
    })
    .then(({ serve }) => {
      serve({
        fetch: honoApp.fetch,
        port: config.local_listen_port
      }, address => {
        console.log("Listening on http://localhost:" + address.port);
      });
    })
    .catch(error => console.error("Failed to import @hono/node-server:", error));
});

const workerEntry = {
  fetch: honoApp.fetch
};

export default workerEntry;

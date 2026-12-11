/**
 * Workers/workerd application entry point.
 */

import { Hono } from "hono";
import { applyWorkerEnv, getConfig } from "./config.mjs";
import { clientScriptSource } from "./embedded/index.mjs";
import { serveHomePage } from "./routes/home.mjs";
import { serveServiceWorker } from "./routes/service-worker.mjs";
import { serveNginxDisguise } from "./routes/disguise.mjs";
import { normalizeProxyRequest } from "./proxy/normalize.mjs";
import { proxyRequestMiddleware } from "./proxy/request.mjs";
import { applyOwnPageHeaders, isSiteProxyOwnPath, sanitizeResponseHeaders } from "./proxy/headers.mjs";
import { handleWorkerWebSocket } from "./proxy/websocket.mjs";

const honoApp = new Hono();

// 1. Attach a correlation ID before any request-specific work.
honoApp.use("*", async (context, next) => {
    const requestId =
        typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
            ? crypto.randomUUID()
            : Date.now().toString(36) + Math.random().toString(36).slice(2);
    context.set("requestId", requestId);
    context.req.requestId = requestId;
    context.header("X-SiteProxy-Request-Id", requestId);
    await next();
});

// 2. Reject requests when token_prefix is not configured.
honoApp.use("*", async (context, next) => {
    if (getConfig().token_configured === false) {
        return context.text("Configuration error: token_prefix is not configured", 503);
    }
    await next();
});

// 3. Browser client script is served before proxy URL normalization.
honoApp.use("*", async (context, next) => {
    const config = getConfig();
    const tokenPrefix = config.token_prefix.endsWith("/")
        ? config.token_prefix
        : config.token_prefix + "/";
    const clientScriptPath = tokenPrefix + "siteproxy-response-injected.js";
    if (
        config.default_password &&
        context.req.path === "/siteproxy-response-injected.js"
    ) {
        return context.text("Not Found", 404);
    }
    if (context.req.path === clientScriptPath) {
        return context.text(clientScriptSource, 200, {
            "Content-Type": "application/javascript",
            "Cache-Control": "no-cache, no-store, must-revalidate"
        });
    }
    await next();
});

// 4. Non-default tokens expose only generic nginx pages outside the token scope.
honoApp.use("*", serveNginxDisguise);

// 5. Strip target policies and transport hints that would otherwise act on the
//    proxy origin. SiteProxy's own pages receive a small restrictive policy.
honoApp.use("*", async (context, next) => {
    await next();
    sanitizeResponseHeaders(context.res.headers);
    if (isSiteProxyOwnPath(context.req.path, getConfig())) {
        applyOwnPageHeaders(context.res.headers);
    }
});

// 6. Proxy pipeline.
honoApp.use("*", serveHomePage);
honoApp.use("*", serveServiceWorker);
honoApp.use("*", normalizeProxyRequest);
honoApp.use("*", proxyRequestMiddleware);

honoApp.onError((error, context) => {
    console.error(
        "Error in middleware for " + context.req.url + " (request " + context.get("requestId") + "):",
        error
    );
    return context.text("Internal Server Error (request " + context.get("requestId") + ")", 500);
});

const workerEntry = {
    async fetch(request, env, executionCtx) {
        applyWorkerEnv(env, request.url);
        if (request.headers.get("Upgrade")?.toLowerCase() === "websocket") {
            if (!env?.token_prefix) {
                return new Response("Configuration error: token_prefix is not configured", { status: 503 });
            }
            return handleWorkerWebSocket(request, {
                proxyUrl: getConfig().proxy_url,
                tokenPrefix: env.token_prefix
            });
        }
        return honoApp.fetch(request, env, executionCtx);
    }
};

export { honoApp };
export default workerEntry;

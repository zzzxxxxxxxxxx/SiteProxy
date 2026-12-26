/**
 * Workers/workerd application entry point.
 */

import { Hono } from "hono";
import { applyWorkerEnv, getConfig, normalizeTokenPrefix } from "./config.mjs";
import { serveHomePage } from "./routes/home.mjs";
import { serveNginxDisguise } from "./routes/disguise.mjs";
import { applyOwnPageHeaders, isSiteProxyOwnPath } from "./proxy/headers.mjs";
import { serveScramjetRequests } from "./routes/scramjet.mjs";
import { handleScramjetWebSocket, isScramjetWebSocketPath } from "./proxy/scramjet-websocket.mjs";

const honoApp = new Hono();

// 1. Attach a correlation ID before any request-specific work.
honoApp.use("*", async (context, next) => {
    const requestId =
        typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
            ? crypto.randomUUID()
            : Date.now().toString(36) + Math.random().toString(36).slice(2);
    context.set("requestId", requestId);
    context.set("includeRequestId", true);
    await next();
    if (context.res && context.get("includeRequestId") !== false) {
        context.res.headers.set("X-SiteProxy-Request-Id", requestId);
    }
});

// 2. Reject requests when token_prefix is not configured.
honoApp.use("*", async (context, next) => {
    if (getConfig().token_configured === false) {
        return context.text("Configuration error: token_prefix is not configured", 503);
    }
    await next();
});

// 3. Non-default tokens expose only generic nginx pages outside the token scope.
honoApp.use("*", serveNginxDisguise);

// 4. SiteProxy's own pages receive a small restrictive policy.
honoApp.use("*", async (context, next) => {
    await next();
    if (isSiteProxyOwnPath(context.req.path, getConfig())) {
        applyOwnPageHeaders(context.res.headers);
    }
});

// 5. Scramjet shell, token-scoped Service Worker and runtime assets.
honoApp.use("*", serveScramjetRequests);

// 6. Token root homepage.
honoApp.use("*", serveHomePage);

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
            const config = getConfig();
            if (config.token_configured === false) {
                return new Response("Configuration error: token_prefix is not configured", { status: 503 });
            }
            const tokenPrefix = normalizeTokenPrefix(config.token_prefix);
            const pathname = new URL(request.url).pathname;
            if (isScramjetWebSocketPath(pathname, tokenPrefix)) {
                return handleScramjetWebSocket(request, { proxyUrl: config.proxy_url });
            }
            return new Response("Not Found", { status: 404 });
        }
        return honoApp.fetch(request, env, executionCtx);
    }
};

export default workerEntry;

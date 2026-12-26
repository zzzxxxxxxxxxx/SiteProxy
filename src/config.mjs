/**
 * Runtime configuration helpers for the Workers/workerd build.
 */

const DEFAULT_TOKEN_PREFIX = "/default/";

export function normalizeTokenPrefix(tokenPrefix) {
    if (tokenPrefix === undefined || tokenPrefix === null || tokenPrefix === "") {
        return DEFAULT_TOKEN_PREFIX;
    }
    const value = String(tokenPrefix);
    return value.endsWith("/") ? value : value + "/";
}

/**
 * Reject empty/root tokens and replace them with a deterministic default. The
 * application still returns 503 unless a real token was configured.
 */
export function normalizeConfig(config = {}) {
    const rawToken = config.token_prefix;
    const rawTokenString = rawToken === undefined || rawToken === null ? "" : String(rawToken);
    const tokenMissing =
        rawToken === undefined ||
        rawToken === null ||
        rawToken === "" ||
        !rawTokenString.startsWith("/") ||
        /^\/+$/.test(rawTokenString);
    const tokenPrefix = tokenMissing ? DEFAULT_TOKEN_PREFIX : normalizeTokenPrefix(rawToken);
    return {
        ...config,
        token_prefix: tokenPrefix,
        token_configured: !tokenMissing,
        default_password: tokenPrefix === DEFAULT_TOKEN_PREFIX
    };
}

/**
 * Apply a Worker invocation's hostname and bindings. The public origin always
 * comes from the current request so workers.dev and custom domains share one
 * deployment.
 */
export function applyWorkerEnv(env, requestUrl) {
    let requestOrigin = "";
    try {
        requestOrigin = requestUrl ? new URL(requestUrl).origin : "";
    } catch (error) {
        console.error("Invalid Worker request URL:", error);
    }
    globalThis.proxy_url = requestOrigin;
    globalThis.token_prefix = env?.token_prefix;
    return getConfig();
}

export function getConfig() {
    return normalizeConfig({
        proxy_url: globalThis.proxy_url || "http://localhost:5006",
        token_prefix: globalThis.token_prefix
    });
}

export { DEFAULT_TOKEN_PREFIX };

/**
 * Public-origin camouflage for deployments using a non-default token.
 *
 * The token root remains functional, while scanners only see generic nginx
 * welcome and not-found pages outside that scope.
 */
import { getConfig } from "../config.mjs";

const NGINX_WELCOME_PAGE = `<!DOCTYPE html>
<html>
<head>
<title>Welcome to nginx!</title>
<style>
html { color-scheme: light dark; }
body { width: 35em; margin: 0 auto; font-family: Tahoma, Verdana, Arial, sans-serif; }
</style>
</head>
<body>
<h1>Welcome to nginx!</h1>
<p>If you see this page, the nginx web server is successfully installed and
working. Further configuration is required.</p>

<p>For online documentation and support please refer to
<a href="http://nginx.org/">nginx.org</a>.<br/>
Commercial support is available at
<a href="http://nginx.com/">nginx.com</a>.</p>

<p><em>Thank you for using nginx.</em></p>
</body>
</html>`;

const NGINX_NOT_FOUND_PAGE = `<!DOCTYPE html>
<html>
<head>
<title>404 Not Found</title>
</head>
<body>
<center><h1>404 Not Found</h1></center>
<hr><center>nginx</center>
</body>
</html>`;

function nginxResponse(context, body, status = 200) {
    const response = context.html(body, status);
    response.headers.delete("X-SiteProxy-Request-Id");
    return response;
}

export const serveNginxDisguise = async (context, next) => {
    const config = getConfig();
    if (!config.token_configured || config.default_password) {
        return next();
    }

    const tokenPrefix = config.token_prefix.endsWith("/")
        ? config.token_prefix
        : config.token_prefix + "/";
    const pathname = context.req.path;
    if (
        pathname === tokenPrefix ||
        pathname === tokenPrefix.slice(0, -1) ||
        pathname.startsWith(tokenPrefix)
    ) {
        return next();
    }

    if (
        pathname === "/" &&
        (context.req.method === "GET" || context.req.method === "HEAD")
    ) {
        return nginxResponse(context, NGINX_WELCOME_PAGE);
    }
    return nginxResponse(context, NGINX_NOT_FOUND_PAGE, 404);
};

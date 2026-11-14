/**
 * Build the deployable bundles from src/.
 *
 * - bundle.mjs is the Node entry (Docker / local).
 * - build/worker.js and build/cf_page/_worker.js are Worker/Pages entries.
 *
 * Text assets (client, service worker, homepage) are loaded with esbuild's
 * "text" loader, so the source tree keeps them as ordinary files.
 */
import fs from "node:fs";
import path from "node:path";
import { build } from "esbuild";

// Load files under src/assets as text instead of parsing them as modules. This
// keeps the client, service worker, and homepage ordinary source files while
// still embedding their contents in the Worker bundle.
const textAssetPlugin = {
    name: "text-assets",
    setup(build) {
        build.onResolve({ filter: /^\.\.\/assets\/.*\.(js|html)$/ }, (args) => ({
            path: path.resolve(args.resolveDir, args.path),
            namespace: "text-asset"
        }));
        build.onLoad({ filter: /.*/, namespace: "text-asset" }, (args) => ({
            contents: fs.readFileSync(args.path, "utf8"),
            loader: "text"
        }));
    }
};

const common = {
    bundle: true,
    format: "esm",
    target: "es2022",
    plugins: [textAssetPlugin],
    legalComments: "none",
    logLevel: "info"
};

await build({
    ...common,
    entryPoints: ["src/index.mjs"],
    outfile: "bundle.mjs",
    platform: "node"
});

const workerExternals = [
    "@hono/node-server",
    "module",
    "node:module",
    "fs",
    "node:fs",
    "http",
    "node:http",
    "http2",
    "node:http2",
    "stream",
    "node:stream",
    "crypto",
    "node:crypto",
    "zlib",
    "node:zlib"
];

await build({
    ...common,
    entryPoints: ["src/index.mjs"],
    outfile: "build/worker.js",
    platform: "neutral",
    external: workerExternals
});

fs.copyFileSync("build/worker.js", "build/cf_page/_worker.js");
fs.rmSync("build/cf_page/src", { recursive: true, force: true });
console.log("build complete");

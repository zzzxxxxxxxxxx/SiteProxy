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
import { build } from "esbuild";

// Keep the text assets in sync with their source files before bundling.
const assets = [
    ["deobfuscated/client.js", "src/assets/client.js.txt"],
    ["deobfuscated/service-worker.js", "src/assets/service-worker.js.txt"],
    ["index_www.netptop.com.html", "src/assets/homepage.html.txt"]
];
for (const [from, to] of assets) {
    fs.copyFileSync(from, to);
}

const common = {
    bundle: true,
    format: "esm",
    target: "es2022",
    loader: { ".txt": "text" },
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

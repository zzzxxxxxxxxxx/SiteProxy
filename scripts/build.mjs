/**
 * Bundle the single Workers/workerd entry point.
 *
 * Text assets (client, service worker, homepage) are embedded at build time so
 * worker.js remains a self-contained ES module.
 */

import fs from "node:fs";
import path from "node:path";
import { build } from "esbuild";

const textAssetPlugin = {
    name: "text-assets",
    setup(build) {
        build.onResolve({ filter: /^\.\.\/assets\/.*\.(js|html)$/ }, (args) => ({
            path: path.relative(process.cwd(), path.resolve(args.resolveDir, args.path)).split(path.sep).join("/"),
            namespace: "text-asset"
        }));
        build.onLoad({ filter: /.*/, namespace: "text-asset" }, (args) => ({
            contents: fs.readFileSync(path.resolve(process.cwd(), args.path), "utf8"),
            loader: "text"
        }));
    }
};

await build({
    bundle: true,
    format: "esm",
    target: "es2022",
    platform: "neutral",
    entryPoints: ["src/index.mjs"],
    outfile: "worker.js",
    plugins: [textAssetPlugin],
    legalComments: "none",
    logLevel: "info"
});

console.log("build complete");

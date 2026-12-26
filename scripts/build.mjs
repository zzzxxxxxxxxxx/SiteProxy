/**
 * Bundle the single Workers/workerd entry point.
 *
 * Text assets (homepage, shell, bootstrap, transport) and the pinned Scramjet
 * runtime are embedded at build time so worker.js remains a self-contained ES
 * module.
 */

import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { build } from "esbuild";
import { patchScramjetController, patchScramjetRuntime } from "./scramjet-patch.mjs";

const require = createRequire(import.meta.url);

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

function packageDist(packageName) {
    return path.dirname(require.resolve(packageName));
}

const scramjetAssetPaths = {
    "scramjet.js": path.join(packageDist("@mercuryworkshop/scramjet"), "scramjet.js"),
    "scramjet.wasm": path.join(packageDist("@mercuryworkshop/scramjet"), "scramjet.wasm"),
    "controller.api.js": path.join(packageDist("@mercuryworkshop/scramjet-controller"), "controller.api.js"),
    "controller.inject.js": path.join(packageDist("@mercuryworkshop/scramjet-controller"), "controller.inject.js"),
    "controller.sw.js": path.join(packageDist("@mercuryworkshop/scramjet-controller"), "controller.sw.js"),
    "scramjet-utils.js": path.join(packageDist("@mercuryworkshop/scramjet-utils"), "scramjet-utils.js")
};

const scramjetAssetPlugin = {
    name: "scramjet-assets",
    setup(build) {
        build.onResolve({ filter: /^siteproxy-scramjet:/ }, (args) => {
            const name = args.path.slice("siteproxy-scramjet:".length);
            if (!Object.hasOwn(scramjetAssetPaths, name)) {
                return { errors: [{ text: "Unknown Scramjet asset: " + name }] };
            }
            return { path: name, namespace: "scramjet-asset" };
        });
        build.onLoad({ filter: /.*/, namespace: "scramjet-asset" }, (args) => {
            const filePath = scramjetAssetPaths[args.path];
            if (path.extname(filePath) === ".wasm") {
                const base64 = fs.readFileSync(filePath).toString("base64");
                return { contents: "export default " + JSON.stringify(base64) + ";", loader: "js" };
            }
            let contents = fs.readFileSync(filePath, "utf8");
            if (args.path === "scramjet.js") {
                contents = patchScramjetRuntime(contents);
            } else if (args.path === "controller.api.js") {
                contents = patchScramjetController(contents);
            }
            return { contents, loader: "text" };
        });
    }
};

await build({
    bundle: true,
    format: "esm",
    target: "es2022",
    platform: "neutral",
    entryPoints: ["src/index.mjs"],
    outfile: "worker.js",
    plugins: [textAssetPlugin, scramjetAssetPlugin],
    legalComments: "none",
    logLevel: "info"
});

console.log("build complete");

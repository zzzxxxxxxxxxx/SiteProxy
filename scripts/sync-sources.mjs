import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const read = p => fs.readFileSync(path.join(root, p), "utf8");
const write = (p, s) => {
  fs.mkdirSync(path.dirname(path.join(root, p)), { recursive: true });
  fs.writeFileSync(path.join(root, p), s);
};
const embedded = [
  ["homepage.mjs", "homePageHtml", "index_www.netptop.com.html"],
  ["client.mjs", "clientScriptSource", "deobfuscated/client.js"],
  ["service-worker.mjs", "serviceWorkerSource", "deobfuscated/service-worker.js"]
];
for (const [file, name, source] of embedded) {
  write("src/embedded/" + file, "// Generated from " + source + "; edit that file and re-run npm run sync-sources.\nexport const " + name + " = " + JSON.stringify(read(source)) + ";\n");
}
write("src/embedded/index.mjs", 'export { homePageHtml } from "./homepage.mjs";\nexport { clientScriptSource } from "./client.mjs";\nexport { serviceWorkerSource } from "./service-worker.mjs";\n');
write("bundle.mjs", 'export { default } from "./src/index.mjs";\n');
write("build/worker.js", 'export { default } from "../src/index.mjs";\n');
write("build/cf_page/_worker.js", 'export { default } from "./src/index.mjs";\n');
fs.rmSync(path.join(root, "build/src"), { recursive: true, force: true });
fs.rmSync(path.join(root, "build/cf_page/src"), { recursive: true, force: true });
fs.cpSync(path.join(root, "src"), path.join(root, "build/cf_page/src"), { recursive: true });
console.log("synced sources");

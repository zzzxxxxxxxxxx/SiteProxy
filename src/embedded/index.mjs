/**
 * Build-time text assets.
 *
 * esbuild loads these .txt files with the "text" loader. Keeping the client,
 * service worker, and homepage as real files makes them reviewable without
 * embedding 70KB single-line strings in JavaScript modules.
 */
import homePageHtml from "../assets/homepage.html.txt";
import clientScriptSource from "../assets/client.js.txt";
import serviceWorkerSource from "../assets/service-worker.js.txt";

export { homePageHtml, clientScriptSource, serviceWorkerSource };

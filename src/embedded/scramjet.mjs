/**
 * Build-time Scramjet assets.
 *
 * The Worker serves these browser-side files from the token-scoped asset
 * route. They are embedded so worker.js remains a self-contained Workers /
 * workerd entry point; the build resolves and embeds the npm package contents.
 */
import scramjetScriptSource from "siteproxy-scramjet:scramjet.js";
import scramjetWasmBase64 from "siteproxy-scramjet:scramjet.wasm";
import scramjetControllerApiSource from "siteproxy-scramjet:controller.api.js";
import scramjetControllerInjectSource from "siteproxy-scramjet:controller.inject.js";
import scramjetControllerSwSource from "siteproxy-scramjet:controller.sw.js";
import scramjetUtilsSource from "siteproxy-scramjet:scramjet-utils.js";
import scramjetShellHtml from "../assets/scramjet/shell.html";
import scramjetTransportSource from "../assets/scramjet/transport.js";
import scramjetBootstrapSource from "../assets/scramjet/bootstrap.js";

export {
    scramjetScriptSource,
    scramjetWasmBase64,
    scramjetControllerApiSource,
    scramjetControllerInjectSource,
    scramjetControllerSwSource,
    scramjetUtilsSource,
    scramjetShellHtml,
    scramjetTransportSource,
    scramjetBootstrapSource
};

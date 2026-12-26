/*
 * Boot the Scramjet controller inside the SiteProxy shell page.
 */
(function () {
    "use strict";

    const prefix = window.__SITEPROXY_PREFIX__;
    const status = document.getElementById("status");
    const address = document.getElementById("address");
    const form = document.getElementById("nav");
    const reloadButton = document.getElementById("reload");
    const frameElement = document.getElementById("frame");
    let frame = null;
    let currentTarget = "";

    function showError(error) {
        const message = error && error.message ? error.message : String(error);
        console.error("[SiteProxy]", error);
        if (status) {
            status.hidden = false;
            status.textContent = "SiteProxy 初始化失败: " + message;
        }
    }

    function parseTargetFromPath(pathname) {
        if (!pathname.startsWith(prefix)) {
            return null;
        }
        const rest = pathname.slice(prefix.length);
        const match = rest.match(/^(https?)\/([^/]+)(\/.*)?$/i);
        if (!match) {
            return null;
        }
        const protocol = match[1].toLowerCase();
        let target;
        try {
            target = new URL(protocol + "://" + match[2] + (match[3] || "/"));
        } catch {
            return null;
        }
        target.search = location.search;
        target.hash = location.hash;
        return target;
    }

    function normalizeAddress(value) {
        const raw = String(value || "").trim();
        if (!raw) {
            return null;
        }
        try {
            let candidate = raw;
            if (raw.startsWith(location.origin + prefix)) {
                const parsed = parseTargetFromPath(new URL(raw).pathname);
                if (parsed) {
                    const outer = new URL(raw);
                    parsed.search = outer.search;
                    parsed.hash = outer.hash;
                    candidate = parsed.href;
                }
            }
            if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(candidate)) {
                candidate = "https://" + candidate;
            }
            const target = new URL(candidate);
            if (target.protocol !== "http:" && target.protocol !== "https:") {
                return null;
            }
            return target.href;
        } catch {
            return null;
        }
    }

    function proxyPathForTarget(input) {
        const target = input instanceof URL ? input : new URL(input);
        return prefix + target.protocol.replace(/:$/, "") + "/" + target.host + target.pathname + target.search + target.hash;
    }

    async function start() {
        if (!prefix || !window.$scramjetController || !window.SiteproxyTransport) {
            throw new Error("Scramjet 资源未加载");
        }
        const initialTarget = parseTargetFromPath(location.pathname);
        if (!initialTarget) {
            throw new Error("无效的代理地址");
        }
        currentTarget = initialTarget.href;
        address.value = currentTarget;

        const api = window.$scramjetController;
        const config = api.config;
        // Keep Scramjet's base prefix separate from the shell, Service
        // Worker, runtime assets, and transport endpoints. The controller
        // rewrites its base prefix through every non-frame path before the
        // tab prefix exists, so sharing the token root would route its own
        // assets and the outer page into a missing tab.
        const scramjetPrefix = prefix + "sj/";
        config.prefix = scramjetPrefix;
        config.scramjetPath = prefix + "scramjet/scramjet.js";
        config.injectPath = prefix + "scramjet/controller.inject.js";
        config.wasmPath = prefix + "scramjet/scramjet.wasm";

        const serviceworker = navigator.serviceWorker.controller;
        if (!serviceworker) {
            throw new Error("Service Worker 不可用");
        }
        const wsUrl = new URL(prefix + "__siteproxy/ws", location.href);
        wsUrl.protocol = location.protocol === "https:" ? "wss:" : "ws:";
        const transport = new window.SiteproxyTransport({
            transportUrl: prefix + "__siteproxy/transport",
            wsUrl: wsUrl.href
        });
        const controller = new api.Controller({
            serviceworker,
            transport,
            config: {
                prefix: scramjetPrefix,
                scramjetPath: config.scramjetPath,
                injectPath: config.injectPath,
                wasmPath: config.wasmPath
            }
        });
        await controller.wait();

        const plugins = [];
        if (window.$scramjetUtils && window.$scramjetUtils.UrlWatcherPlugin) {
            plugins.push(new window.$scramjetUtils.UrlWatcherPlugin(function (url) {
                try {
                    const target = new URL(url);
                    if (target.protocol !== "http:" && target.protocol !== "https:") {
                        return;
                    }
                    currentTarget = target.href;
                    address.value = target.href;
                    const proxyPath = proxyPathForTarget(target);
                    if (proxyPath !== location.pathname + location.search + location.hash) {
                        history.replaceState(null, "", proxyPath);
                    }
                    if (status) {
                        status.hidden = true;
                    }
                } catch {}
            }));
        }

        frame = controller.createFrame(frameElement, { plugins });
        frame.go(currentTarget);
    }

    if (form) {
        form.addEventListener("submit", function (event) {
            event.preventDefault();
            const target = normalizeAddress(address.value);
            if (!target || !frame) {
                return;
            }
            frame.go(target);
            address.blur();
        });
    }
    if (reloadButton) {
        reloadButton.addEventListener("click", function () {
            if (frame && currentTarget) {
                frame.go(currentTarget);
            }
        });
    }
    start().catch(showError);
})();

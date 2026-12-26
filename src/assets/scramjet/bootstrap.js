/*
 * Boot the Scramjet controller inside the SiteProxy shell page.
 */
(function () {
    "use strict";

    const prefix = window.__SITEPROXY_PREFIX__;
    const status = document.getElementById("status");
    const frameElement = document.getElementById("frame");
    const DEFAULT_TITLE = "SiteProxy";
    const SCRAMJET_CLIENT = Symbol.for("scramjet client global");
    let frame = null;
    let targetObserver = null;
    let lastTitle = null;
    let lastIcon = null;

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

    function proxyPathForTarget(input) {
        const target = input instanceof URL ? input : new URL(input);
        return prefix + target.protocol.replace(/:$/, "") + "/" + target.host + target.pathname + target.search + target.hash;
    }

    function targetDocument() {
        try {
            return frameElement.contentDocument;
        } catch {
            return null;
        }
    }

    function findTargetIcon(doc) {
        const links = doc.querySelectorAll('link[rel~="icon"]');
        let icon = null;
        for (const link of links) {
            const href = link.getAttribute("href");
            if (href) {
                icon = href;
            }
        }
        return icon;
    }

    function syncTargetMetadata() {
        const doc = targetDocument();
        if (!doc) {
            return;
        }
        const title = doc.title && doc.title.trim() ? doc.title : DEFAULT_TITLE;
        if (title !== lastTitle) {
            lastTitle = title;
            document.title = title;
        }
        const icon = findTargetIcon(doc);
        if (icon === lastIcon) {
            return;
        }
        lastIcon = icon;
        let favicon = document.getElementById("siteproxy-favicon");
        if (!icon) {
            if (favicon) {
                favicon.remove();
            }
            return;
        }
        let href = icon;
        try {
            const client = frameElement.contentWindow[SCRAMJET_CLIENT];
            if (!client || typeof client.rewriteUrl !== "function") {
                return;
            }
            href = client.rewriteUrl(icon, { destination: "image" });
        } catch {
            return;
        }
        if (!favicon) {
            favicon = document.createElement("link");
            favicon.id = "siteproxy-favicon";
            favicon.rel = "icon";
            document.head.appendChild(favicon);
        }
        if (favicon.getAttribute("href") !== href) {
            favicon.setAttribute("href", href);
        }
    }

    function observeTarget() {
        const doc = targetDocument();
        if (!doc) {
            return;
        }
        if (targetObserver) {
            targetObserver.disconnect();
        }
        lastTitle = null;
        lastIcon = null;
        targetObserver = new MutationObserver(syncTargetMetadata);
        targetObserver.observe(doc.documentElement || doc, {
            subtree: true,
            childList: true,
            characterData: true,
            attributes: true,
            attributeFilter: ["href", "rel"]
        });
        syncTargetMetadata();
    }

    async function start() {
        if (!prefix || !window.$scramjetController || !window.SiteproxyTransport) {
            throw new Error("Scramjet 资源未加载");
        }
        const initialTarget = parseTargetFromPath(location.pathname);
        if (!initialTarget) {
            throw new Error("无效的代理地址");
        }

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
        frameElement.addEventListener("load", observeTarget);
        frame.go(initialTarget.href);
    }
    start().catch(showError);
})();

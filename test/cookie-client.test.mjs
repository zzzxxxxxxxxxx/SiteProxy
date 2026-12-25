import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import {
    STORED_COOKIE_PREFIX,
    buildStoredSetCookie,
    decodeStoredCookieIdentity,
    decodeStoredCookieValue,
    parseSetCookieForUrl
} from "../src/proxy/cookies.mjs";

const clientSource = fs.readFileSync(new URL("../src/assets/client.js", import.meta.url), "utf8");

function extractCookieJarSource() {
    const start = clientSource.indexOf("// COOKIE_JAR_START");
    const end = clientSource.indexOf("// COOKIE_JAR_END");
    assert.ok(start >= 0 && end > start, "cookie jar markers are present");
    return clientSource.slice(start + "// COOKIE_JAR_START".length, end);
}

const cookieJarSource = extractCookieJarSource();

function createRealm(options) {
    const rawCookies = options.rawCookies;
    const setCalls = options.setCalls || [];
    class FakeDocument {}
    Object.defineProperty(FakeDocument.prototype, "cookie", {
        configurable: true,
        enumerable: true,
        get() {
            return Array.from(rawCookies, ([name, value]) => name + "=" + value).join("; ");
        },
        set(value) {
            const text = String(value);
            setCalls.push(text);
            const parts = text.split(";");
            const pair = parts.shift();
            const equalsIndex = pair.indexOf("=");
            if (equalsIndex <= 0) {
                return;
            }
            const name = pair.slice(0, equalsIndex).trim();
            const cookieValue = pair.slice(equalsIndex + 1).trim();
            let deletion = false;
            for (const part of parts) {
                const trimmed = part.trim();
                const attributeEquals = trimmed.indexOf("=");
                const key = (attributeEquals === -1 ? trimmed : trimmed.slice(0, attributeEquals))
                    .trim()
                    .toLowerCase();
                const attributeValue =
                    attributeEquals === -1 ? "" : trimmed.slice(attributeEquals + 1).trim();
                if (key === "max-age" && /^-?\d+$/.test(attributeValue) && Number(attributeValue) <= 0) {
                    deletion = true;
                }
                if (key === "expires" && !Number.isNaN(Date.parse(attributeValue)) && Date.parse(attributeValue) <= Date.now()) {
                    deletion = true;
                }
            }
            if (deletion) {
                rawCookies.delete(name);
            } else {
                rawCookies.set(name, cookieValue);
            }
        }
    });
    const documentObject = new FakeDocument();
    const windowObject = {
        CookieStore: undefined,
        location: {
            protocol: options.proxyProtocol || "http:",
            pathname: options.pathname
        }
    };
    const run = new Function(
        "window",
        "document",
        "Document",
        "config_token_prefix",
        "proxy_real_protocol",
        "proxy_real_host",
        "URL",
        "TextEncoder",
        "TextDecoder",
        "btoa",
        "atob",
        cookieJarSource
    );
    run(
        windowObject,
        documentObject,
        FakeDocument,
        options.tokenPrefix || "/e2e/",
        options.targetProtocol || "https",
        options.targetHost || "example.com",
        URL,
        TextEncoder,
        TextDecoder,
        btoa,
        atob
    );
    return { rawCookies, document: documentObject, window: windowObject, setCalls };
}

function storedCookies(rawCookies) {
    return Array.from(rawCookies.entries()).filter(([name]) =>
        name.startsWith(STORED_COOKIE_PREFIX)
    );
}

test("document.cookie stores target cookies in the token path and filters per target", () => {
    const rawCookies = new Map();
    const example = createRealm({ rawCookies, pathname: "/e2e/https/example.com/app/page" });
    example.document.cookie = "session=abc; Path=/";
    assert.equal(example.document.cookie, "session=abc");
    assert.equal(rawCookies.has("session"), false);
    const stored = storedCookies(rawCookies);
    assert.equal(stored.length, 1);
    const [storedName, storedValue] = stored[0];
    assert.deepEqual(decodeStoredCookieIdentity(storedName), {
        name: "session",
        domain: "example.com",
        path: "/"
    });
    const decoded = decodeStoredCookieValue(storedValue);
    assert.equal(decoded.value, "abc");
    assert.equal(decoded.hostOnly, true);
    assert.equal(decoded.secure, false);
    assert.equal(decoded.sameSite, "Lax");
    const setCall = example.setCalls.at(-1);
    assert.ok(setCall.includes("Path=/e2e/"));
    assert.ok(setCall.includes("SameSite=Lax"));
    assert.equal(setCall.includes("Domain="), false);

    example.document.cookie = "shared=domain; Domain=.example.com; Path=/";
    const sharedStored = storedCookies(rawCookies).find(([name]) => {
        return decodeStoredCookieIdentity(name).name === "shared";
    });
    assert.ok(sharedStored);
    assert.deepEqual(decodeStoredCookieIdentity(sharedStored[0]), {
        name: "shared",
        domain: "example.com",
        path: "/"
    });
    assert.equal(decodeStoredCookieValue(sharedStored[1]).hostOnly, false);

    const countBeforeInvalid = rawCookies.size;
    example.document.cookie = "bad=1; Domain=other.org; Path=/";
    assert.equal(rawCookies.size, countBeforeInvalid);
    assert.equal(example.document.cookie.includes("bad=1"), false);

    const www = createRealm({
        rawCookies,
        pathname: "/e2e/https/www.example.com/",
        targetHost: "www.example.com"
    });
    assert.equal(www.document.cookie.includes("shared=domain"), true);
    assert.equal(www.document.cookie.includes("session=abc"), false);

    example.document.cookie = "scoped=1; Path=/app";
    assert.equal(example.document.cookie.includes("scoped=1"), true);
    const otherPath = createRealm({
        rawCookies,
        pathname: "/e2e/https/example.com/other"
    });
    assert.equal(otherPath.document.cookie.includes("scoped=1"), false);
});

test("document.cookie hides internal cookies, restores __Host-, and validates prefixes", () => {
    const rawCookies = new Map([
        ["proxy_real_host", "example.com"],
        ["proxy_real_token", "%2Fe2e%2F"],
        ["siteproxy_sw", "1"],
        ["__siteproxy_x", "1"],
        ["siteproxy_h_GAPS", "legacy"],
        ["plain", "old"]
    ]);
    const realm = createRealm({
        rawCookies,
        pathname: "/e2e/https/example.com/"
    });
    assert.equal(realm.document.cookie, "__Host-GAPS=legacy; plain=old");
    assert.equal(realm.document.cookie.includes("proxy_real_"), false);
    assert.equal(realm.document.cookie.includes("siteproxy_sw"), false);

    realm.document.cookie = "__Host-secure=1; Path=/; Secure";
    assert.equal(realm.document.cookie.includes("__Host-secure=1"), true);
    const secureStored = storedCookies(rawCookies).find(([name]) => {
        return decodeStoredCookieIdentity(name).name === "__Host-secure";
    });
    assert.ok(secureStored);
    assert.equal(decodeStoredCookieValue(secureStored[1]).secure, true);

    const countBeforeInvalid = rawCookies.size;
    realm.document.cookie = "__Host-broken=1; Path=/app; Secure";
    realm.document.cookie = "__Secure-broken=1; Path=/";
    assert.equal(rawCookies.size, countBeforeInvalid);
});

test("stored browser cookie attributes follow proxy scheme and deletion", () => {
    const httpsCookies = new Map();
    const httpsRealm = createRealm({
        rawCookies: httpsCookies,
        pathname: "/e2e/https/example.com/",
        proxyProtocol: "https:"
    });
    httpsRealm.document.cookie = "s=n; Path=/; SameSite=None; Secure";
    const httpsSet = httpsRealm.setCalls.at(-1);
    assert.ok(httpsSet.includes("; Secure"));
    assert.ok(httpsSet.includes("; SameSite=None"));
    const httpsStored = storedCookies(httpsCookies)[0];
    const httpsDecoded = decodeStoredCookieValue(httpsStored[1]);
    assert.equal(httpsDecoded.sameSite, "None");
    assert.equal(httpsDecoded.secure, true);
    assert.equal(httpsRealm.document.cookie, "s=n");

    const httpCookies = new Map();
    const httpRealm = createRealm({
        rawCookies: httpCookies,
        pathname: "/e2e/https/example.com/",
        proxyProtocol: "http:"
    });
    httpRealm.document.cookie = "s=n; Path=/; SameSite=None; Secure";
    const httpSet = httpRealm.setCalls.at(-1);
    assert.equal(httpSet.includes("; Secure"), false);
    assert.ok(httpSet.includes("; SameSite=Lax"));
    const httpStored = storedCookies(httpCookies)[0];
    assert.equal(decodeStoredCookieValue(httpStored[1]).sameSite, "None");
    assert.equal(decodeStoredCookieValue(httpStored[1]).secure, true);

    httpsRealm.document.cookie = "s=; Path=/; Max-Age=0";
    assert.equal(httpsRealm.document.cookie, "");
    assert.equal(storedCookies(httpsCookies).length, 0);
});

test("CookieStore shim filters target cookies and writes through the jar", async () => {
    const rawCookies = new Map([["proxy_real_host", "example.com"]]);
    const realm = createRealm({
        rawCookies,
        pathname: "/e2e/https/example.com/app/page",
        proxyProtocol: "https:"
    });
    realm.document.cookie = "session=abc; Path=/; SameSite=Strict";
    realm.document.cookie = "scoped=1; Path=/app";
    const store = realm.window.cookieStore;
    assert.ok(store);
    const all = await store.getAll();
    assert.deepEqual(all.map((cookie) => cookie.name), ["scoped", "session"]);
    const session = await store.get("session");
    assert.equal(session.value, "abc");
    assert.equal(session.domain, "example.com");
    assert.equal(session.path, "/");
    assert.equal(session.sameSite, "strict");
    assert.equal(session.secure, false);
    assert.equal(session.expires, null);
    assert.equal(await store.get("missing"), undefined);
    assert.equal(await store.get({ name: "session", url: "https://other.example/" }), undefined);
    assert.equal((await store.get({ name: "scoped", url: "/app/" })).value, "1");

    await store.set({ name: "viaStore", value: "v", sameSite: "none", secure: true });
    assert.equal(realm.document.cookie.includes("viaStore=v"), true);
    assert.ok(realm.setCalls.at(-1).includes("; Path=/"));
    assert.ok(realm.setCalls.at(-1).includes("; SameSite=None"));
    assert.equal(rawCookies.has("viaStore"), false);
    await store.set("plainStore", "pv");
    assert.equal(realm.document.cookie.includes("plainStore=pv"), true);
    await store.delete("viaStore");
    assert.equal(realm.document.cookie.includes("viaStore="), false);
    assert.equal(realm.document.cookie.includes("plainStore=pv"), true);
});

test("stored cookie metadata preserves expiration for document.cookie and server cookies", async () => {
    const rawCookies = new Map();
    const realm = createRealm({
        rawCookies,
        pathname: "/e2e/https/example.com/",
        proxyProtocol: "https:"
    });
    const before = Date.now();
    realm.document.cookie = "persist=1; Path=/; Max-Age=3600";
    const stored = storedCookies(rawCookies)[0];
    const decoded = decodeStoredCookieValue(stored[1]);
    assert.equal(typeof decoded.expiresAt, "number");
    assert.ok(decoded.expiresAt >= before + 3600 * 1000);
    assert.ok(decoded.expiresAt <= Date.now() + 3600 * 1000);
    const item = await realm.window.cookieStore.get("persist");
    assert.equal(item.expires, decoded.expiresAt);

    realm.document.cookie = "session=1; Path=/";
    assert.equal((await realm.window.cookieStore.get("session")).expires, null);
});

test("CookieStore change events fire for document.cookie and CookieStore writes", async () => {
    const rawCookies = new Map();
    const realm = createRealm({
        rawCookies,
        pathname: "/e2e/https/example.com/",
        proxyProtocol: "https:"
    });
    const store = realm.window.cookieStore;
    const events = [];
    function listener(event) {
        events.push({ source: "listener", event });
    }
    store.addEventListener("change", listener);
    store.onchange = function (event) {
        events.push({ source: "onchange", event });
    };

    realm.document.cookie = "manual=1; Path=/; Max-Age=3600";
    assert.equal(events.length, 2);
    assert.deepEqual(events.map((entry) => entry.source).sort(), ["listener", "onchange"]);
    const manualEvent = events[0].event;
    assert.equal(manualEvent.type, "change");
    assert.deepEqual(manualEvent.changed.map((cookie) => cookie.name), ["manual"]);
    assert.deepEqual(manualEvent.deleted, []);
    assert.equal(typeof manualEvent.changed[0].expires, "number");

    events.length = 0;
    await store.set({ name: "fromStore", value: "v", maxAge: 60 });
    assert.deepEqual(events[0].event.changed.map((cookie) => cookie.name), ["fromStore"]);

    events.length = 0;
    await store.delete("manual");
    assert.deepEqual(events[0].event.changed, []);
    assert.deepEqual(events[0].event.deleted.map((cookie) => cookie.name), ["manual"]);

    events.length = 0;
    store.removeEventListener("change", listener);
    await store.delete("fromStore");
    assert.deepEqual(events.map((entry) => entry.source), ["onchange"]);
    assert.deepEqual(events[0].event.deleted.map((cookie) => cookie.name), ["fromStore"]);
});

test("client and server stored cookie encodings are interchangeable", async () => {
    const rawCookies = new Map();
    const targetUrl = new URL("https://example.com/app/page");
    const parsed = parseSetCookieForUrl(
        "fromServer=value; Path=/app; Max-Age=3600; HttpOnly; SameSite=Strict",
        targetUrl,
        1000
    );
    assert.ok(parsed);
    const setCookie = buildStoredSetCookie(parsed, {
        commonPath: "/e2e/",
        isHttpsProxy: false,
        creationTime: 1234
    });
    const firstPart = setCookie.split(";")[0];
    const equalsIndex = firstPart.indexOf("=");
    rawCookies.set(firstPart.slice(0, equalsIndex), firstPart.slice(equalsIndex + 1));
    const realm = createRealm({ rawCookies, pathname: "/e2e/https/example.com/app/page" });
    assert.equal(realm.document.cookie, "fromServer=value");
    const item = await realm.window.cookieStore.get("fromServer");
    assert.equal(item.value, "value");
    assert.equal(item.path, "/app");
    assert.equal(item.sameSite, "strict");
    assert.equal(item.expires, 3601000);
    assert.equal(decodeStoredCookieValue(firstPart.slice(equalsIndex + 1)).expiresAt, 3601000);

    realm.document.cookie = "fromClient=other; Path=/app; SameSite=Strict";
    const fromClient = storedCookies(rawCookies).find(([name]) => {
        return decodeStoredCookieIdentity(name).name === "fromClient";
    });
    assert.ok(fromClient);
    assert.deepEqual(decodeStoredCookieIdentity(fromClient[0]), {
        name: "fromClient",
        domain: "example.com",
        path: "/app"
    });
    const decoded = decodeStoredCookieValue(fromClient[1]);
    assert.equal(decoded.value, "other");
    assert.equal(decoded.sameSite, "Strict");
    assert.ok(Number.isInteger(decoded.creation));
});

test("server stored cookies use SameSite=None only for HTTPS proxies", () => {
    const parsed = parseSetCookieForUrl(
        "x=1; Path=/; SameSite=None; Secure",
        "https://example.com/",
        1000
    );
    assert.ok(parsed);
    const httpsSetCookie = buildStoredSetCookie(parsed, {
        commonPath: "/e2e/",
        isHttpsProxy: true,
        creationTime: 1000
    });
    assert.ok(httpsSetCookie.includes("; Secure"));
    assert.ok(httpsSetCookie.includes("; SameSite=None"));
    const httpSetCookie = buildStoredSetCookie(parsed, {
        commonPath: "/e2e/",
        isHttpsProxy: false,
        creationTime: 1000
    });
    assert.equal(httpSetCookie.includes("; Secure"), false);
    assert.ok(httpSetCookie.includes("; SameSite=Lax"));
});

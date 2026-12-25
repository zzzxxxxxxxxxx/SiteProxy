import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const clientSource = fs.readFileSync(new URL("../src/assets/client.js", import.meta.url), "utf8");

function extractInstallStorageIsolation() {
    const start = clientSource.indexOf("// STORAGE_ISOLATION_START");
    const end = clientSource.indexOf("// STORAGE_ISOLATION_END");
    assert.ok(start >= 0 && end > start, "storage isolation markers are present");
    const region = clientSource.slice(start, end);
    const functionStart = region.indexOf("function installStorageIsolation");
    const functionEnd = region.indexOf("var siteproxyInternalStorage");
    assert.ok(functionStart >= 0 && functionEnd > functionStart, "storage isolation function is extractable");
    return region.slice(functionStart, functionEnd);
}

const installStorageIsolationSource = extractInstallStorageIsolation();

function createRealm(sharedMaps) {
    const maps = new WeakMap();
    class FakeStorage {
        constructor() {
            maps.set(this, new Map());
        }
        get length() {
            return maps.get(this).size;
        }
        key(index) {
            return Array.from(maps.get(this).keys())[index] ?? null;
        }
        getItem(key) {
            const map = maps.get(this);
            const normalized = String(key);
            return map.has(normalized) ? map.get(normalized) : null;
        }
        setItem(key, value) {
            maps.get(this).set(String(key), String(value));
        }
        removeItem(key) {
            maps.get(this).delete(String(key));
        }
        clear() {
            maps.get(this).clear();
        }
    }
    const nativeLocalStorage = new FakeStorage();
    const nativeSessionStorage = new FakeStorage();
    maps.set(nativeLocalStorage, sharedMaps.local);
    maps.set(nativeSessionStorage, sharedMaps.session);
    const listeners = [];
    const windowObject = {
        localStorage: nativeLocalStorage,
        sessionStorage: nativeSessionStorage,
        addEventListener(type, listener, capture) {
            listeners.push({ type, listener, capture });
        }
    };
    return {
        windowObject,
        nativeLocalStorage,
        nativeSessionStorage,
        listeners,
        Storage: FakeStorage
    };
}

function installFor(realm, protocol, host) {
    const install = new Function(
        "Storage",
        "return (" + installStorageIsolationSource + ");"
    )(realm.Storage);
    return install(realm.windowObject, protocol, host);
}

function createSharedStorages() {
    return { local: new Map(), session: new Map() };
}

test("localStorage and sessionStorage are namespaced per target origin", () => {
    const shared = createSharedStorages();
    const realmA = createRealm(shared);
    const realmB = createRealm(shared);
    installFor(realmA, "https", "a.example");
    installFor(realmB, "https", "b.example");
    const localStorageA = realmA.windowObject.localStorage;
    const localStorageB = realmB.windowObject.localStorage;
    const sessionStorageA = realmA.windowObject.sessionStorage;
    const sessionStorageB = realmB.windowObject.sessionStorage;

    localStorageA.setItem("token", "alpha");
    localStorageB.setItem("token", "beta");
    sessionStorageA.setItem("draft", "alpha-draft");
    sessionStorageB.setItem("draft", "beta-draft");

    assert.equal(localStorageA.getItem("token"), "alpha");
    assert.equal(localStorageB.getItem("token"), "beta");
    assert.equal(localStorageA.token, "alpha");
    assert.equal(localStorageB.token, "beta");
    assert.equal(localStorageB.missing, undefined);
    assert.equal(sessionStorageA.getItem("draft"), "alpha-draft");
    assert.equal(sessionStorageB.getItem("draft"), "beta-draft");
    assert.equal(shared.local.size, 2);
    assert.equal(shared.session.size, 2);
    assert.ok(Array.from(shared.local.keys()).every((key) => key.startsWith("__siteproxy_storage__:")));

    localStorageA.clear();
    assert.equal(localStorageA.length, 0);
    assert.equal(localStorageB.getItem("token"), "beta");
    localStorageB.removeItem("token");
    assert.equal(localStorageB.length, 0);
    assert.equal(sessionStorageA.getItem("draft"), "alpha-draft");
});

test("storage enumeration, length, and property access stay within the target namespace", () => {
    const shared = createSharedStorages();
    const realmA = createRealm(shared);
    const realmB = createRealm(shared);
    installFor(realmA, "https", "a.example");
    installFor(realmB, "https", "b.example");
    const localStorageA = realmA.windowObject.localStorage;
    const localStorageB = realmB.windowObject.localStorage;
    localStorageA.setItem("one", "1");
    localStorageA.setItem("two", "2");
    localStorageB.setItem("three", "3");

    assert.equal(localStorageA.length, 2);
    assert.equal(localStorageB.length, 1);
    assert.deepEqual(Object.keys(localStorageA).sort(), ["one", "two"]);
    assert.deepEqual(Object.keys(localStorageB), ["three"]);
    assert.deepEqual([localStorageA.key(0), localStorageA.key(1), localStorageA.key(2)], ["one", "two", null]);
    assert.equal(localStorageA.getItem("three"), null);
    assert.equal(localStorageA.three, undefined);
    const prefixedThree = Array.from(shared.local.keys()).find((key) => key.endsWith(":three"));
    assert.ok(prefixedThree);
    assert.equal(Object.hasOwn(localStorageA, prefixedThree), false);
    assert.equal(Object.getOwnPropertyDescriptor(localStorageA, prefixedThree), undefined);
    assert.deepEqual(Object.getOwnPropertyNames(localStorageA).sort(), ["one", "two"]);

    localStorageA.property = "value";
    assert.equal(localStorageA.getItem("property"), "value");
    assert.equal(localStorageA.property, "value");
    delete localStorageA.property;
    assert.equal(localStorageA.getItem("property"), null);

    const lengthGetter = Object.getOwnPropertyDescriptor(realmA.Storage.prototype, "length").get;
    assert.equal(lengthGetter.call(realmA.nativeLocalStorage), 2);
    assert.equal(realmA.Storage.prototype.getItem.call(localStorageA, "one"), "1");
    assert.equal(realmA.Storage.prototype.getItem.call(realmA.nativeLocalStorage, "one"), "1");
    assert.equal(realmA.Storage.prototype.getItem.call(realmA.nativeLocalStorage, "three"), null);
});

test("storage events hide other targets and translate the current target key", () => {
    const shared = createSharedStorages();
    const realmA = createRealm(shared);
    const realmB = createRealm(shared);
    installFor(realmA, "https", "a.example");
    installFor(realmB, "https", "b.example");
    const localStorageA = realmA.windowObject.localStorage;
    const localStorageB = realmB.windowObject.localStorage;
    localStorageA.setItem("token", "alpha");
    localStorageB.setItem("token", "beta");
    const storageListener = realmA.listeners.find((entry) => entry.type === "storage" && entry.capture).listener;
    const keys = Array.from(shared.local.keys());
    const keyA = keys.find((key) => key.endsWith(":token") && key.includes("a.example"));
    const keyB = keys.find((key) => key.endsWith(":token") && key.includes("b.example"));
    assert.ok(keyA && keyB);

    let stoppedA = false;
    const eventA = {
        key: keyA,
        oldValue: null,
        newValue: "alpha",
        storageArea: realmA.nativeLocalStorage,
        stopImmediatePropagation() {
            stoppedA = true;
        }
    };
    storageListener(eventA);
    assert.equal(stoppedA, false);
    assert.equal(eventA.key, "token");
    assert.equal(eventA.storageArea, localStorageA);

    let stoppedB = false;
    const eventB = {
        key: keyB,
        oldValue: null,
        newValue: "beta",
        storageArea: realmA.nativeLocalStorage,
        stopImmediatePropagation() {
            stoppedB = true;
        }
    };
    storageListener(eventB);
    assert.equal(stoppedB, true);
    assert.equal(eventB.key, keyB);

    let stoppedInternal = false;
    const internalEvent = {
        key: "topBarLastShown",
        oldValue: null,
        newValue: "1",
        storageArea: realmA.nativeLocalStorage,
        stopImmediatePropagation() {
            stoppedInternal = true;
        }
    };
    storageListener(internalEvent);
    assert.equal(stoppedInternal, true);
});

test("internal storage and window properties stay isolated from target pages", () => {
    const shared = createSharedStorages();
    const realmA = createRealm(shared);
    const internal = installFor(realmA, "https", "a.example");
    const localStorageA = realmA.windowObject.localStorage;
    const localStorageDescriptor = Object.getOwnPropertyDescriptor(realmA.windowObject, "localStorage");
    assert.equal(localStorageDescriptor.configurable, false);
    assert.equal(localStorageDescriptor.writable, false);
    assert.equal(localStorageDescriptor.value, localStorageA);
    assert.throws(() => {
        realmA.windowObject.localStorage = {};
    }, TypeError);

    internal.write("topBarLastShown", "123");
    assert.equal(internal.read("topBarLastShown"), "123");
    assert.equal(localStorageA.getItem("topBarLastShown"), null);
    assert.equal(localStorageA.length, 0);
    assert.equal(Object.hasOwn(localStorageA, "topBarLastShown"), false);
    assert.equal(Object.getOwnPropertyDescriptor(localStorageA, "topBarLastShown"), undefined);
    localStorageA.setItem("topBarLastShown", "site-value");
    assert.equal(internal.read("topBarLastShown"), "123");
    assert.equal(localStorageA.getItem("topBarLastShown"), "site-value");
});

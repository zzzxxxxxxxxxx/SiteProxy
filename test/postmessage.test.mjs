import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const clientSource = readFileSync(new URL("../src/assets/client.js", import.meta.url), "utf8");
const startMarker = "// POST_MESSAGE_SHIM_START";
const endMarker = "// POST_MESSAGE_SHIM_END";
const start = clientSource.indexOf(startMarker);
const end = clientSource.indexOf(endMarker);
assert.ok(start !== -1 && end > start, "postMessage shim block is present");
const shimSource = clientSource.slice(start, end + endMarker.length);

function installShim() {
    class FakeMessageEvent {
        constructor(origin, source) {
            this._origin = origin;
            this._source = source;
        }
    }
    Object.defineProperty(FakeMessageEvent.prototype, "origin", {
        get() {
            return this._origin;
        },
        configurable: true,
        enumerable: true
    });
    Object.defineProperty(FakeMessageEvent.prototype, "source", {
        get() {
            return this._source;
        },
        configurable: true,
        enumerable: true
    });
    const calls = [];
    const window = {
        location: { origin: "https://proxy.example" }
    };
    window.postMessage = function (...args) {
        calls.push({ recipient: this, args });
    };
    const install = new Function(
        "window",
        "MessageEvent",
        "proxy_real_protocol",
        "proxy_real_host",
        shimSource
    );
    install(window, FakeMessageEvent, "https", "www.google.com");
    return { window, FakeMessageEvent, calls };
}

test("postMessage rewrites target origins only for proxied recipients", () => {
    const { window, calls } = installShim();
    window.postMessage("hello", "https://www.google.com");
    assert.equal(calls.at(-1).recipient, window);
    assert.deepEqual(calls.at(-1).args, ["hello", "https://proxy.example"]);

    const external = { location: { origin: "https://external.example" } };
    window.postMessage.call(external, "external", "https://external.example");
    assert.equal(calls.at(-1).recipient, external);
    assert.deepEqual(calls.at(-1).args, ["external", "https://external.example"]);

    window.postMessage("wildcard", "*");
    assert.deepEqual(calls.at(-1).args, ["wildcard", "*"]);

    const options = { targetOrigin: "https://www.google.com", transfer: [] };
    window.postMessage("options", options);
    assert.deepEqual(calls.at(-1).args, [
        "options",
        { targetOrigin: "https://proxy.example", transfer: [] }
    ]);
    assert.equal(options.targetOrigin, "https://www.google.com");
});

test("MessageEvent.origin reports cross-target origins and keeps same-target proxy origins", () => {
    const { window, FakeMessageEvent } = installShim();
    const source = { location: { origin: "https://proxy.example" } };
    source[Symbol.for("siteproxy.targetOrigin")] = "https://accounts.google.com";
    assert.equal(
        new FakeMessageEvent("https://proxy.example", source).origin,
        "https://accounts.google.com"
    );
    const sameTargetSource = { location: { origin: "https://proxy.example" } };
    sameTargetSource[Symbol.for("siteproxy.targetOrigin")] = "https://www.google.com";
    assert.equal(
        new FakeMessageEvent("https://proxy.example", sameTargetSource).origin,
        "https://proxy.example"
    );
    assert.equal(
        new FakeMessageEvent("https://proxy.example", window).origin,
        "https://proxy.example"
    );
    const unmarked = { location: { origin: "https://proxy.example" } };
    assert.equal(
        new FakeMessageEvent("https://proxy.example", unmarked).origin,
        "https://proxy.example"
    );
    assert.equal(
        new FakeMessageEvent("https://external.example", source).origin,
        "https://external.example"
    );
    assert.equal(new FakeMessageEvent("https://proxy.example", null).origin, "https://proxy.example");
    const externalSource = {
        location: { origin: "https://external.example" },
        [Symbol.for("siteproxy.targetOrigin")]: "https://bogus.example"
    };
    assert.equal(
        new FakeMessageEvent("https://proxy.example", externalSource).origin,
        "https://proxy.example"
    );
});
test("postMessage getter prefers an active caller hint and falls back to the target realm wrapper", () => {
    const { window } = installShim();
    const hintKey = Symbol.for("siteproxy.postMessageHint");
    const hinted = function hintedPostMessage() {};
    window[hintKey] = { wrapper: hinted };
    assert.equal(window.postMessage, hinted);
    delete window[hintKey];
    const fallback = window.postMessage;
    assert.equal(typeof fallback, "function");
    assert.notEqual(fallback, hinted);
    assert.equal(window.postMessage, fallback);
});

test("postMessage keeps the target realm implementation when reassigned", () => {
    const { window } = installShim();
    const assigned = [];
    window.postMessage = function (message, targetOrigin) {
        assigned.push({ recipient: this, message, targetOrigin });
    };
    window.postMessage("assigned", "https://www.google.com");
    assert.deepEqual(assigned, [
        { recipient: window, message: "assigned", targetOrigin: "https://proxy.example" }
    ]);
});

test("MessageEvent.source marks the source window with the current realm hint", async () => {
    const { window, FakeMessageEvent } = installShim();
    const source = {
        location: { origin: "https://proxy.example" },
        [Symbol.for("siteproxy.targetOrigin")]: "https://accounts.google.com"
    };
    const event = new FakeMessageEvent("https://proxy.example", source);
    assert.equal(event.origin, "https://accounts.google.com");
    assert.equal(event.source, source);
    const hint = source[Symbol.for("siteproxy.postMessageHint")];
    assert.ok(hint && typeof hint.wrapper === "function");
    assert.equal(hint.wrapper, window.postMessage);
    await Promise.resolve();
    assert.equal(source[Symbol.for("siteproxy.postMessageHint")], undefined);
});

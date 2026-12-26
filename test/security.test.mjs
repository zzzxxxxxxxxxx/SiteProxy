import assert from "node:assert/strict";
import test from "node:test";
import {
    BlockedTargetError,
    isBlockedIpAddress,
    isBlockedTargetHostname,
    validateTargetUrl
} from "../src/security/target.mjs";

test("private, loopback and metadata addresses are blocked", () => {
    for (const address of [
        "127.0.0.1",
        "10.1.2.3",
        "172.16.10.1",
        "192.168.1.1",
        "169.254.169.254",
        "100.64.0.1",
        "::1",
        "fc00::1",
        "fe80::1",
        "::ffff:127.0.0.1",
        "::7f00:1",
        "::ffff:0:7f00:1",
        "64:ff9b::7f00:1",
        "64:ff9b::808:808",
        "2002:7f00:1::",
        "2001:0:4136:e378:8000:63bf:3fff:fdd2",
        "100::1",
        "2001:db8::1",
        "ff02::1"
    ]) {
        assert.equal(isBlockedIpAddress(address), true, address);
    }
    assert.equal(isBlockedIpAddress("8.8.8.8"), false);
    assert.equal(isBlockedIpAddress("2001:4860:4860::8888"), false);
    assert.equal(isBlockedIpAddress("2606:4700:4700::1111"), false);
});

test("local names and the proxy's own hostname are blocked", () => {
    assert.equal(isBlockedTargetHostname("service.internal"), true);
    assert.equal(isBlockedTargetHostname("localhost"), true);
    assert.equal(isBlockedTargetHostname("localhost.."), true);
    assert.equal(isBlockedTargetHostname("127.0.0.1..."), true);
    assert.equal(isBlockedTargetHostname("proxy.example.com", "https://proxy.example.com"), true);
    assert.equal(isBlockedTargetHostname("example.com", "https://proxy.example.com"), false);
});

test("target validation rejects credentials and unsafe literals", async () => {
    await assert.rejects(
        validateTargetUrl("https://user:pass@example.com/"),
        BlockedTargetError
    );
    await assert.rejects(validateTargetUrl("https://127.0.0.1/"), BlockedTargetError);
    await assert.rejects(validateTargetUrl("http://[64:ff9b::7f00:1]/"), BlockedTargetError);
    const target = await validateTargetUrl("https://example.com/path");
    assert.equal(target.hostname, "example.com");
});

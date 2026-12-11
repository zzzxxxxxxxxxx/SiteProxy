/**
 * Start the production workerd configuration and exercise basic routes.
 *
 * This intentionally avoids public-network dependencies so it can run in CI.
 */

import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import path from "node:path";

const workerd = path.resolve("node_modules/.bin/workerd");
const baseUrl = "http://127.0.0.1:5006";
const child = spawn(workerd, ["serve", "workerd.capnp"], {
    cwd: process.cwd(),
    env: {
        ...process.env,
        SITEPROXY_TOKEN_PREFIX: "/default/"
    },
    stdio: ["ignore", "pipe", "pipe"]
});

let output = "";
child.stdout.on("data", (chunk) => {
    output += chunk;
});
child.stderr.on("data", (chunk) => {
    output += chunk;
});

async function waitForServer() {
    const deadline = Date.now() + 15000;
    while (Date.now() < deadline) {
        if (child.exitCode !== null) {
            throw new Error("workerd exited before becoming ready:\n" + output);
        }
        try {
            const response = await fetch(baseUrl + "/default/");
            if (response.ok) {
                return response;
            }
        } catch {
            // The listener is not ready yet.
        }
        await new Promise((resolve) => setTimeout(resolve, 150));
    }
    throw new Error("Timed out waiting for workerd:\n" + output);
}

try {
    const home = await waitForServer();
    assert.equal(home.status, 200);
    assert.match(home.headers.get("content-security-policy"), /frame-ancestors 'self'/);
    assert.match(await home.text(), /<title>SiteProxy<\/title>/);

    const client = await fetch(baseUrl + "/default/siteproxy-response-injected.js");
    assert.equal(client.status, 200);
    assert.match(await client.text(), /window\.WebSocket/);

    const blocked = await fetch(baseUrl + "/default/https/127.0.0.1/");
    assert.equal(blocked.status, 403);
    assert.match(await blocked.text(), /not allowed/i);
    console.log("workerd smoke test passed");
} finally {
    child.kill("SIGTERM");
    await new Promise((resolve) => {
        const timer = setTimeout(resolve, 3000);
        child.once("exit", () => {
            clearTimeout(timer);
            resolve();
        });
    });
}

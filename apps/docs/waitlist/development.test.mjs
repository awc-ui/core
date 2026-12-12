import assert from "node:assert/strict";
import { Readable } from "node:stream";
import test from "node:test";
import developmentWaitlist from "../src/integrations/development-waitlist.mjs";

function localRoute() {
  const plugin = developmentWaitlist();
  assert.equal(plugin.apply, "serve");
  let handler;
  plugin.configureServer({ middlewares: { use(fn) { handler = fn; } } });
  return async (payload, overrides = {}) => {
    const req = Object.assign(Readable.from([Buffer.from(JSON.stringify(payload))]), {
      socket: {}, method: "POST", url: "/api/waitlist",
      headers: { host: "127.0.0.1:4321", origin: "http://127.0.0.1:4321", "content-type": "application/json" },
      ...overrides,
    });
    let result;
    await handler(req, {
      writeHead(status, headers) { result = { status, headers }; },
      end(data) { result.body = JSON.parse(data); },
    }, () => { result = "pass"; });
    return result;
  };
}

const sample = { email: "local@example.invalid", website: "" };
test("the local waitlist returns a development-only receipt without disclosing addresses", async () => {
  const post = localRoute();
  const result = await post(sample);
  assert.equal(result.status, 200);
  assert.equal(result.headers["Cache-Control"], "no-store");
  assert.deepEqual(result.body, { ok: true, development: true });
  assert.deepEqual(await post(sample), result);
  assert.equal((await post({ ...sample, email: "invalid" })).status, 400);
  assert.equal((await post({ ...sample, token: "unexpected" })).status, 400);
});

test("development signup is limited to the exact local endpoint and origin", async () => {
  const post = localRoute();
  assert.equal(await post(sample, { url: "/api/waitlist/unsubscribe" }), "pass");
  assert.equal((await post(sample, { method: "GET" })).status, 405);
  for (const host of ["127.0.0.1:4321", "awc-ui.dev"]) {
    const headers = { host, origin: "https://awc-ui.dev", "content-type": "application/json" };
    assert.equal((await post(sample, { headers })).status, 403);
  }
});

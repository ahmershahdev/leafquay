import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { once } from "node:events";
import express from "express";
test("production defaults in an isolated directory, proxy and secure cookie", async (t) => {
  const cwd = process.cwd();
  const dir = mkdtempSync(join(tmpdir(), "leaf-config-"));
  process.chdir(dir);
  delete process.env.PORT;
  delete process.env.DATA_DIR;
  Object.assign(process.env, {
    NODE_ENV: "production",
    TRUST_LOOPBACK: "1",
    RECAPTCHA_SITE_KEY: "demo",
    RECAPTCHA_SECRET_KEY: "demo",
    RESEND_API_KEY: "demo",
  });
  let listener;
  const listen = express.application.listen;
  t.mock.method(express.application, "listen", function (port, host) {
    assert.equal(port, 3000);
    assert.equal(host, "127.0.0.1");
    listener = listen.call(this, 0, host);
    return listener;
  });
  const { db } = await import("../db.js");
  t.after(async () => {
    if (listener) await new Promise((resolve) => listener.close(resolve));
    db.close();
    process.chdir(cwd);
    rmSync(dir, { recursive: true, force: true });
  });
  const { handleError } = await import("../server.js");
  const log = t.mock.method(console, "error", () => {});
  const response = {
    status(n) {
      this.code = n;
      return this;
    },
    set() {
      return this;
    },
    json(data) {
      return data;
    },
  };
  assert.deepEqual(
    handleError(new Error("sensitive details"), { is: () => true }, response),
    { error: "Something went wrong" },
  );
  assert.equal(response.code, 500);
  assert.equal(log.mock.calls[0].arguments[0], "Error");
  const interrupted = new Error("Response stream interrupted");
  assert.equal(
    handleError(interrupted, {}, { headersSent: true }, (error) => error),
    interrupted,
  );
  if (!listener.listening) await once(listener, "listening");
  const base = "http://127.0.0.1:" + listener.address().port;
  assert.equal((await fetch(base)).status, 403);
  const headers = { "x-forwarded-proto": "https" };
  assert.equal(
    (await fetch(base + "/api/store", { headers, method: "HEAD" })).status,
    200,
  );
  const missing = await fetch(base + "/llms.txt", { headers });
  assert.equal(missing.status, 500);
  assert.equal(await missing.text(), "Something went wrong");
  process.chdir(cwd);
  const account = await fetch(base + "/account", { headers });
  assert.equal(account.status, 200);
  assert.match(account.headers.get("set-cookie"), /__Host-leaf=.*Secure/);
  assert.match(account.headers.get("content-security-policy"), /google.com/);
  assert.match(await account.text(), /data-site="demo"/);
  const api = await fetch(base + "/api/store", { headers });
  assert.equal((await api.json()).account.mailbox, null);
  assert.match(
    await (await fetch(base + "/verify", { headers })).text(),
    /Check your email/,
  );
  const { normalize, catalogUrl } = await import("../browse.js");
  assert.equal(normalize(null), "");
  assert.equal(catalogUrl({ sort: "missing" }), "/books");
});

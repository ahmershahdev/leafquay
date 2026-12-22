import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { randomUUID } from "node:crypto";
test("verification provider contracts with simulated responses", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "leafquay-providers-"));
  Object.assign(process.env, {
    NODE_ENV: "production",
    DATA_DIR: dir,
    RECAPTCHA_SITE_KEY: randomUUID(),
    RECAPTCHA_SECRET_KEY: randomUUID(),
    RESEND_API_KEY: randomUUID(),
    MAIL_FROM: "demo@example.test",
  });
  const { db, run, one } = await import("../db.js");
  t.after(() => {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  });
  let payload,
    reply,
    deliveryFailure = false;
  t.mock.method(globalThis, "fetch", async (url, config) => {
    assert.equal(config.method, "POST");
    if (String(url).endsWith("/emails")) {
      payload = JSON.parse(config.body);
      if (deliveryFailure)
        return Response.json({ message: "test outage" }, { status: 503 });
      return Response.json({ id: randomUUID() });
    }
    assert.equal(
      String(url),
      "https://www.google.com/recaptcha/api/siteverify",
    );
    assert.equal(config.body.get("secret"), process.env.RECAPTCHA_SECRET_KEY);
    return reply === null
      ? new Response(null, { status: 503 })
      : Response.json(reply);
  });
  const { session, sendCode, current } = await import("../actions.js");
  const key = session(run("INSERT INTO users DEFAULT VALUES").lastInsertRowid);
  const { csrf } = current(key);
  await sendCode(key, { csrf, email: "reader@example.test" });
  assert.match(payload.text, /[a-f0-9]{12}/);
  assert.ok(one("SELECT id FROM codes"));
  deliveryFailure = true;
  const failed = session(
    run("INSERT INTO users DEFAULT VALUES").lastInsertRowid,
  );
  await assert.rejects(
    sendCode(failed, {
      csrf: current(failed).csrf,
      email: "failure@example.test",
    }),
    /delivery unavailable/,
  );
  assert.equal(one("SELECT count(*) n FROM codes").n, 1);
  for (const version of ["2", "3"]) {
    process.env.RECAPTCHA_VERSION = version;
    const { validateChallenge, protection } = await import(
      "../protection.js?v=" + version
    );
    assert.match(
      protection(csrf, "checkout"),
      new RegExp('data-version="' + version + '"'),
    );
    const validate = () =>
      validateChallenge(csrf, { captcha: "example", action: "checkout" });
    reply = {
      success: true,
      hostname: "leafquay.ahmershah.dev",
      score: 0.9,
      action: "checkout",
    };
    await validate();
    if (version === "3") {
      reply.score = 0.1;
      await assert.rejects(validate);
      reply.score = 0.9;
      reply.action = "code";
      await assert.rejects(validate);
    }
    reply.hostname = "example.test";
    await assert.rejects(validate);
    reply = null;
    await assert.rejects(validate, /unavailable/);
  }
  process.env.RECAPTCHA_SITE_KEY = "";
  const unavailable = await import("../protection.js?missing");
  assert.match(unavailable.protection(csrf, "code"), /unavailable/);
  await assert.rejects(unavailable.validateChallenge(csrf, {}), /unavailable/);
});

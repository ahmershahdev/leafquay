import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import {
  mkdtempSync,
  rmSync,
  writeFileSync,
  mkdirSync,
  readFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { chromium } from "playwright";
import { pageLinks } from "../pages.js";
import { saveBrowserCoverage } from "./browser-coverage.js";
const base = "http://127.0.0.1:3392";
const sample = {
  name: "Demo Reader",
  phone: "03001234567",
  address: "Demo House, Test Road, Karachi",
};
const json = async (r) => {
  assert.equal(r.status, 200);
  return r.json();
};
function client() {
  let cookie = "",
    state;
  async function request(path, opts = {}) {
    const r = await fetch(base + path, {
      ...opts,
      headers: { cookie, connection: "close", ...opts.headers },
    });
    cookie = r.headers.get("set-cookie")?.split(";")[0] || cookie;
    return r;
  }
  return {
    request,
    read: async () => (state = await json(await request("/api/store"))),
    post: (action, fields = {}) =>
      request("/action", {
        method: "POST",
        headers: { "content-type": "application/json", origin: base },
        body: JSON.stringify({
          csrf: state.csrf,
          rev: state.rev,
          proof: state.challenge.proof,
          solution: state.challenge.question
            .split(" + ")
            .reduce((sum, x) => sum + Number(x), 0),
          action,
          ...fields,
        }),
      }),
  };
}
async function withStore(t) {
  const dir = mkdtempSync(join(tmpdir(), "leaf-qa-"));
  const child = spawn(process.execPath, ["tests/start.js"], {
    env: {
      ...process.env,
      DATA_DIR: dir,
      PORT: "3392",
      NODE_ENV: "test",
      RECAPTCHA_SECRET_KEY: "",
      RECAPTCHA_SITE_KEY: "",
      RESEND_API_KEY: "",
    },
    stdio: ["ignore", "pipe", "inherit", "ipc"],
  });
  let db;
  t.after(async () => {
    db?.close();
    if (child.exitCode === null) {
      const stop = once(child, "exit");
      child.send("stop");
      await stop;
    }
    rmSync(dir, { recursive: true, force: true });
  });
  await Promise.race([
    once(child.stdout, "data"),
    once(child, "exit").then(() => {
      throw Error("QA store did not start");
    }),
  ]);
  db = new DatabaseSync(join(dir, "store.db"));
  db.exec("PRAGMA busy_timeout=5000");
  return { dir, db };
}
test("reader and staff scope, receipts, reviews, email changes and revocation", async (t) => {
  const { db, dir } = await withStore(t);
  const buyer = client(),
    other = client();
  const a = await buyer.read(),
    b = await other.read();
  const code = async (c) =>
    readFileSync(join(dir, c.account.mailbox), "utf8").split("\n")[1];
  for (const [c, data, email] of [
    [buyer, a, "buyer@example.test"],
    [other, b, "staff@example.test"],
  ]) {
    assert.equal((await c.request("/api/staff")).status, 403);
    await json(await c.post("code", { email }));
    await json(await c.post("verify", { code: await code(data) }));
    await c.read();
  }
  await json(await buyer.post("profile", sample));
  assert.equal((await buyer.read()).account.address, sample.address);
  await json(await buyer.post("add", { id: 2 }));
  const { key, quote } = await buyer.read();
  assert.equal(
    (await buyer.post("checkout", { ...sample, key, quote: "stale" })).status,
    409,
  );
  assert.equal(
    (await buyer.post("checkout", { ...sample, key, quote, coupon: "bad" }))
      .status,
    400,
  );
  await json(await buyer.post("checkout", { ...sample, key, quote }));
  const [order] = (await buyer.read()).orders;
  assert.equal(order.phone, "+923001234567");
  assert.equal(order.events.length, 1);
  assert.equal((await other.read()).orders.length, 0);
  assert.equal((await other.request("/orders/" + order.id)).status, 404);
  assert.equal(
    (await buyer.post("review", { id: 2, body: "Before delivery", rating: 5 }))
      .status,
    403,
  );
  const assign = (r, email = "staff@example.test") =>
    spawnSync(process.execPath, ["role.js", email, r], {
      env: { ...process.env, DATA_DIR: dir, NODE_ENV: "test" },
      encoding: "utf8",
    });
  assert.match(assign("unknown").stderr, /Use npm run role/);
  assert.match(assign("admin", "missing@example.test").stderr, /Sign in first/);
  const role = (r) => assert.equal(assign(r).status, 0);
  role("stock");
  const stock = await json(await other.request("/api/staff"));
  assert.equal(stock.inventory.length, 64);
  assert.equal(stock.orders, undefined);
  assert.equal(
    (
      await other.post("stage", {
        id: order.id,
        state: "Packed",
        from: "Placed",
      })
    ).status,
    403,
  );
  role("support");
  const support = await json(await other.request("/api/staff"));
  assert.equal(support.inventory, undefined);
  assert.equal(support.customers, undefined);
  assert.equal(support.orders[0].id, order.id);
  assert.equal((await other.post("book", { title: "Denied" })).status, 403);
  let from = "Placed";
  for (const state of ["Packed", "Shipped", "Delivered"]) {
    await json(await other.post("stage", { id: order.id, from, state }));
    from = state;
  }
  assert.deepEqual((await buyer.read()).eligible, [2]);
  const detail =
    "/books/" + db.prepare("SELECT slug FROM books WHERE id=2").get().slug;
  assert.match(await (await buyer.request(detail)).text(), /Publish review/);
  const review = { id: 2, rating: 4, body: "An enjoyable read." };
  await json(await buyer.post("review", review));
  assert.match(await (await other.request(detail)).text(), /Report/);
  assert.doesNotMatch(
    await (await buyer.request(detail)).text(),
    /Publish review/,
  );
  assert.equal((await buyer.post("review", review)).status, 400);
  const [r] = (await other.read()).reviews;
  assert.ok(r.reporterTarget);
  await json(await other.post("report", { id: 2, uid: r.reporterTarget }));
  assert.match(
    await (await other.request("/staff")).text(),
    /An enjoyable read/,
  );
  assert.equal(
    (await json(await other.request("/api/staff"))).reports.length,
    1,
  );
  await json(await other.post("keep", { id: 2, uid: r.reporterTarget }));
  await json(await other.post("report", { id: 2, uid: r.reporterTarget }));
  await json(await other.post("remove", { id: 2, uid: r.reporterTarget }));
  const profile = await buyer.read();
  assert.equal(profile.reviews.length, 0);
  await json(await buyer.post("code", { email: "updated@example.test" }));
  await json(await buyer.post("verify", { code: await code(profile) }));
  assert.equal((await buyer.read()).account.email, "updated@example.test");
  role("admin");
  const admin = await json(await other.request("/api/staff"));
  assert.equal(admin.stats.count, 1);
  const uid = admin.customers[0].id;
  await json(await other.post("block", { uid, blocked: 1 }));
  assert.equal((await buyer.post("profile", sample)).status, 403);
  await json(await other.post("block", { uid, blocked: 0 }));
  await json(await other.post("signout"));
  assert.equal((await other.request("/api/staff")).status, 403);
});
test("returning reader merges a guest bag and handles form and parser errors", async (t) => {
  const { db, dir } = await withStore(t);
  const guest = client();
  const state = await guest.read();
  const existing = db
    .prepare("INSERT INTO users(email) VALUES(?)")
    .run("returning@example.test").lastInsertRowid;
  db.prepare("INSERT INTO items VALUES(?,1,2,1)").run(existing);
  await json(await guest.post("add", { id: 1 }));
  await json(await guest.post("code", { email: "returning@example.test" }));
  const code = readFileSync(join(dir, state.account.mailbox), "utf8").split(
    "\n",
  )[1];
  await json(await guest.post("verify", { code }));
  const account = await guest.read();
  assert.equal(account.bag[0].qty, 3);
  assert.ok(account.saved.includes(1));
  const form = await guest.request("/action", {
    method: "POST",
    redirect: "manual",
    headers: { origin: base },
    body: new URLSearchParams({
      action: "add",
      id: "1",
      csrf: account.csrf,
      rev: String(account.rev),
    }),
  });
  assert.equal(form.status, 303);
  db.exec("UPDATE books SET stock=0 WHERE id=1");
  assert.match(await (await guest.request("/bag")).text(), /Unavailable/);
  const sold =
    "/books/" + db.prepare("SELECT slug FROM books WHERE id=1").get().slug;
  assert.match(await (await guest.request(sold)).text(), /OutOfStock/);
  assert.match(
    await (await guest.request("/books/search/dune")).text(),
    /1 book/,
  );
  assert.match(
    await (await guest.request("/books/search/emptyzzz")).text(),
    /No matches/,
  );
  assert.equal((await guest.request("//books")).status, 404);
  for (const [path, status] of [
    ["/books/search/%zz", 404],
    ["/api/suggest?q=a", 200],
    ["/books/sort/title", 200],
    ["/books/sort/price-descending", 200],
    ["/books/sort/newest", 200],
  ]) {
    const response = await guest.request(path);
    assert.equal(response.status, status, path);
  }
  for (const [body, status] of [
    ["{", 400],
    [JSON.stringify({ text: "a".repeat(4000000) }), 413],
  ]) {
    const r = await guest.request("/action", {
      method: "POST",
      headers: { origin: base, "content-type": "application/json" },
      body,
    });
    assert.equal(r.status, status);
  }
  assert.equal(
    (await guest.request("/covers/" + "0".repeat(64) + ".webp")).status,
    404,
  );
});
test("30 buyers compete for seven copies", async (t) => {
  const { db } = await withStore(t);
  db.exec("UPDATE books SET stock=7 WHERE id=1");
  const clients = await Promise.all(
    Array.from({ length: 30 }, async () => {
      const c = client();
      await c.read();
      await json(await c.post("add", { id: 1 }));
      const { key, quote } = await c.read();
      return async () => {
        const start = performance.now();
        const r = await c.post("checkout", { ...sample, key, quote });
        await r.text();
        return { status: r.status, ms: performance.now() - start };
      };
    }),
  );
  db.exec("UPDATE users SET email='user'||id||'@example.test'");
  const results = await Promise.all(clients.map((c) => c()));
  assert.equal(results.filter((r) => r.status === 200).length, 7);
  assert.equal(results.filter((r) => r.status === 409).length, 23);
  assert.equal(db.prepare("SELECT stock FROM books WHERE id=1").get().stock, 0);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM orders").get().n, 7);
  const latencies = results.map((r) => r.ms).sort((a, b) => a - b);
  const metrics = Object.fromEntries(
    [50, 95, 99].map((q) => [
      "p" + q,
      Math.round(latencies[Math.ceil(q * 0.3) - 1]),
    ]),
  );
  t.diagnostic("Local checkout latency (ms) " + JSON.stringify(metrics));
  assert.equal((await fetch(base + "/books")).status, 200);
});
test(
  "responsive WCAG scans and keyboard navigation",
  { skip: !process.env.E2E },
  async (t) => {
    const { db } = await withStore(t);
    const browser = await chromium.launch({ channel: "chrome" });
    t.after(() => browser.close());
    const page = await browser.newPage({ reducedMotion: "reduce" });
    if (process.env.NODE_V8_COVERAGE)
      await page.coverage.startJSCoverage({ resetOnNavigation: false });
    page.setDefaultTimeout(60000);
    // The test runner injects only the accessibility library through Playwright.
    await page.addInitScript({ path: "node_modules/axe-core/axe.min.js" });
    await page.goto(base + "/books");
    const state = await page.evaluate(() =>
      fetch("/api/store").then((r) => r.json()),
    );
    db.prepare(
      "UPDATE users SET email='admin@example.test',role='admin' WHERE id=(SELECT uid FROM sessions WHERE csrf=?)",
    ).run(state.csrf);
    db.exec("INSERT INTO items SELECT id,1,1,1 FROM users WHERE role='admin'");
    const issues = [],
      manual = [];
    const cases = [
      "/",
      "/books",
      "/books/dune",
      "/bag",
      "/checkout",
      "/wishlist",
      "/account",
      "/staff",
      "/missing",
      ...pageLinks,
    ];
    for (const width of [360, 1280]) {
      await page.setViewportSize({ width, height: 840 });
      for (const route of cases) {
        await page.goto(base + route, { waitUntil: "domcontentloaded" });
        const result = await page.evaluate(async () => {
          await document.fonts.ready;
          const { violations, incomplete } = await window.axe.run({
            runOnly: {
              type: "tag",
              values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"],
            },
          });
          return {
            overflow: document.documentElement.scrollWidth > innerWidth + 1,
            violations: violations.map((v) => [
              v.id,
              v.nodes[0].target,
              v.nodes[0].failureSummary,
            ]),
            manual: incomplete.map((i) => i.id),
          };
        });
        if (result.overflow || result.violations.length)
          issues.push({ route, width, ...result });
        manual.push(...result.manual);
      }
    }
    mkdirSync("coverage", { recursive: true });
    writeFileSync(
      "coverage/accessibility.json",
      JSON.stringify(
        { scans: cases.length * 2, issues, manual: [...new Set(manual)] },
        null,
        2,
      ),
    );
    const search = page.getByRole("combobox", { name: "Search books" });
    await search.fill("Einstein");
    await page.locator("#suggestions a").first().waitFor();
    await search.press("ArrowDown");
    await search.press("Enter");
    await page.waitForURL("**/books/einstein-his-life-and-universe");
    if (process.env.NODE_V8_COVERAGE) await saveBrowserCoverage(page);
    assert.equal(issues.length, 0, JSON.stringify(issues.slice(0, 3)));
  },
);

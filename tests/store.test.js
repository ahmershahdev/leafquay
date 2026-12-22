import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { chromium } from "playwright";
import { saveBrowserCoverage } from "./browser-coverage.js";
const base = "http://127.0.0.1:3377";
test("Leafquay store", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "leafquay-"));
  const child = spawn(process.execPath, ["tests/start.js"], {
    env: {
      ...process.env,
      RESEND_API_KEY: "",
      RECAPTCHA_SITE_KEY: "",
      RECAPTCHA_SECRET_KEY: "",
      NODE_ENV: "test",
      DATA_DIR: dir,
      PORT: 3377,
    },
    stdio: ["ignore", "pipe", "inherit", "ipc"],
  });
  let db;
  t.after(async () => {
    db?.close();
    if (child.exitCode === null) {
      child.send("stop");
      await once(child, "exit");
    }
    rmSync(dir, { recursive: true, force: true });
  });
  await Promise.race([
    once(child.stdout, "data"),
    once(child, "exit").then(() => {
      throw Error("Server failed");
    }),
  ]);
  db = new DatabaseSync(join(dir, "store.db"));
  function client() {
    let cookie = "",
      s;
    const read = async () => {
      const r = await fetch(base + "/api/store", { headers: { cookie } });
      cookie = r.headers.get("set-cookie")?.split(";")[0] || cookie;
      return (s = await r.json());
    };
    const send = async (action, fields = {}, origin = base) => {
      const r = await fetch(base + "/action", {
        method: "POST",
        headers: { cookie, origin, "content-type": "application/json" },
        body: JSON.stringify({
          csrf: s.csrf,
          rev: s.rev,
          action,
          proof: s.challenge.proof,
          solution: s.challenge.question
            .split(" + ")
            .map(Number)
            .reduce((a, b) => a + b),
          ...fields,
        }),
      });
      cookie = r.headers.get("set-cookie")?.split(";")[0] || cookie;
      return r.status;
    };
    return { read, send };
  }
  const a = client();
  await t.test(
    "64 books, clean filters, pagination, guides and suggestions",
    async () => {
      const state = await a.read();
      assert.equal(state.books.length, 64);
      assert.equal(new Set(state.books.map((b) => b.cover)).size, 64);
      for (const b of state.books)
        assert.ok(
          readFileSync("public/" + b.cover.split("/").pop()).length > 1000,
        );
      const response = await fetch(
        base + "/books?genre=Science+fiction&sort=low&q=",
      );
      assert.equal(
        response.url,
        base + "/books/genre/science-fiction/sort/price-ascending",
      );
      const urls = new Set();
      for (const suffix of ["", "/page/2", "/page/3", "/page/4"]) {
        const html = await (await fetch(base + "/books" + suffix)).text();
        const links = [...html.matchAll(/<article><a href="([^"]+)"/g)];
        assert.equal(links.length, 16);
        links.forEach((m) => urls.add(m[1]));
      }
      assert.equal(urls.size, 64);
      assert.equal((await fetch(base + "/books/page/5")).status, 404);
      for (const route of [
        "about",
        "reading-guide",
        "book-club",
        "delivery",
        "returns",
        "help",
        "privacy-policy",
        "terms",
        "cookies",
        "accessibility",
        "payment-guide",
        "review-guidelines",
      ]) {
        const r = await fetch(base + "/" + route);
        assert.equal(r.status, 200);
        assert.match(await r.text(), /class="chapters"/);
      }
      const results = await (
        await fetch(base + "/api/suggest?q=einstein")
      ).json();
      assert.equal(results[0].author, "Walter Isaacson");
      assert.equal(await a.send("checkout", { website: "bot" }), 403);
      assert.equal(await a.send("checkout", { solution: "0" }), 403);
      assert.equal(await a.send("checkout"), 403);
    },
  );
  await t.test("SEO, CSP, permissions, input and stale writes", async () => {
    const r = await fetch(base);
    assert.match(r.headers.get("cache-control"), /no-store/);
    const html = await r.text();
    const nonce = html.match(/nonce="(.*?)"/)[1];
    assert.ok(r.headers.get("content-security-policy").includes(nonce));
    assert.ok(!(await (await fetch(base)).text()).includes(nonce));
    for (const path of [
      "/books",
      "/books/dune",
      "/bag",
      "/account",
      "/wishlist",
      "/robots.txt",
      "/sitemap.xml",
      "/llms.txt",
      "/llms-full.txt",
    ])
      assert.equal((await fetch(base + path)).status, 200, path);
    assert.equal((await fetch(base + "/books/missing")).status, 404);
    assert.equal((await fetch(base + "/staff")).status, 403);
    await a.read();
    assert.equal(await a.send("add", { id: "1", csrf: "bad" }), 403);
    assert.equal(await a.send("add", { id: "1" }, "https://invalid.test"), 403);
    assert.equal(await a.send("book"), 403);
    assert.equal(await a.send("add", { id: "1 OR 1=1" }), 400);
    assert.equal(await a.send("save", { id: "1", saved: "1" }), 200);
    assert.equal(await a.send("add", { id: "1" }), 409);
    assert.deepEqual((await a.read()).saved, [1]);
  });
  const address = {
    phone: "0300 1234567",
    name: "Test Reader",
    address: "123 Demo Road Karachi",
    coupon: "READ10",
  };
  for (const n of [5, 10])
    await t.test(n + " simultaneous checkouts and replay", async () => {
      db.exec("UPDATE books SET stock=1 WHERE id=" + n);
      const clients = await Promise.all(
        Array.from({ length: n }, async () => {
          const c = client();
          await c.read();
          assert.equal(await c.send("add", { id: String(n) }), 200);
          const { key, quote, csrf } = await c.read();
          return {
            c,
            csrf,
            buy: () => c.send("checkout", { key, quote, ...address }),
          };
        }),
      );
      // Complete all session writes before seeding the verified buyer fixture.
      const verify = db.prepare(
        "UPDATE users SET email='buyer-'||id||'@example.test' WHERE id=(SELECT uid FROM sessions WHERE csrf=?)",
      );
      for (const buyer of clients)
        assert.equal(verify.run(buyer.csrf).changes, 1);
      const codes = await Promise.all(clients.map((x) => x.buy()));
      assert.equal(codes.filter((x) => x === 409).length, n - 1);
      const winner = clients[codes.indexOf(200)];
      assert.equal(await winner.buy(), 200);
      const list = (await winner.c.read()).orders;
      assert.equal(list.length, 1);
      const o = list[0];
      const stage = { id: String(o.id), from: "Placed", state: "Cancelled" };
      assert.equal(await a.send("stage", stage), 403);
      assert.equal(await winner.c.send("stage", stage), 200);
      assert.equal(await winner.c.send("stage", stage), 409);
      assert.equal(
        db.prepare("SELECT stock FROM books WHERE id=?").get(n).stock,
        1,
      );
    });
  await t.test(
    "one-time sign in, admin, delivery, review and return",
    async () => {
      assert.equal(await a.send("code", { email: "staff@example.test" }), 200);
      const uid = db.prepare("SELECT uid FROM codes").get().uid;
      const code = readFileSync(
        join(dir, "mail-" + uid + ".txt"),
        "utf8",
      ).split("\n")[1];
      assert.equal(await a.send("verify", { code }), 200);
      await a.read();
      assert.equal(await a.send("verify", { code }), 400);
      db.prepare("UPDATE users SET role='admin' WHERE id=?").run(uid);
      assert.equal(await a.send("add", { id: "3" }), 200);
      const { key, quote } = await a.read();
      assert.equal(
        await a.send("checkout", { key, quote, ...address, phone: "invalid" }),
        400,
      );
      assert.equal(await a.send("checkout", { key, quote, ...address }), 200);
      const o = (await a.read()).orders[0];
      assert.equal(o.total, 1971);
      let from = o.state;
      for (const state of [
        "Packed",
        "Shipped",
        "Delivered",
        "Return requested",
        "Returned",
      ]) {
        assert.equal(
          await a.send("stage", { id: String(o.id), from, state }),
          200,
        );
        if (state === "Delivered")
          assert.equal(
            await a.send("review", {
              id: "3",
              rating: "5",
              body: "Wonderful!",
            }),
            200,
          );
        from = state;
      }
      assert.equal(
        db.prepare("SELECT stock FROM books WHERE id=3").get().stock,
        12,
      );
    },
  );
  await t.test(
    "cover validation, inventory versions and public cache invalidation",
    async () => {
      const book = {
        title: "Test edition",
        description: "A sample catalog entry",
        author: "Demo",
        price: "1900",
        stock: "4",
        genre: "Test",
        active: "1",
      };
      assert.equal(
        await a.send("book", { ...book, image: "data:image/png;base64,WA==" }),
        400,
      );
      const image =
        "data:image/webp;base64," +
        readFileSync("public/1.webp").toString("base64");
      assert.equal(await a.send("book", { ...book, image }), 200);
      const created = (await a.read()).books.find(
        (b) => b.title === book.title,
      );
      assert.equal((await fetch(base + created.cover)).status, 200);
      const sitemap = async () =>
        (await (await fetch(base + "/sitemap.xml")).text()).includes(
          created.slug,
        );
      assert.equal(await sitemap(), true);
      const archive = {
        ...book,
        id: created.id,
        active: "0",
        version: created.version,
      };
      assert.equal(await a.send("book", archive), 200);
      assert.equal(await a.send("book", archive), 409);
      assert.equal(await sitemap(), false);
      assert.equal((await fetch(base + "/books/" + created.slug)).status, 404);
    },
  );
  async function throttle() {
    await a.read();
    for (let i = 0; i < 9; i++)
      assert.equal(await a.send("verify", { code: "invalid" }), 400);
    assert.equal(await a.send("verify", { code: "invalid" }), 429);
  }
  if (process.env.E2E)
    await t.test("Chrome mobile checkout", async () => {
      const browser = await chromium.launch({ channel: "chrome" });
      try {
        const p = await browser.newPage({
          viewport: { width: 390, height: 844 },
        });
        const errors = [];
        if (process.env.NODE_V8_COVERAGE)
          await p.coverage.startJSCoverage({ resetOnNavigation: false });
        p.on("pageerror", (e) => errors.push(e.message));
        await p.goto(base);
        const search = p.locator(".search input").first();
        await search.fill("dune");
        await p.locator("#suggestion-0").waitFor();
        await search.press("ArrowDown");
        assert.equal(
          await search.getAttribute("aria-activedescendant"),
          "suggestion-0",
        );
        await search.press("Escape");
        await search.fill("");
        await saveBrowserCoverage(p, true);
        await p.getByText("Explore books").click();
        await p.locator("article a").first().click();
        const bookUrl = p.url();
        for (const count of [1, 2]) {
          await p.getByText("Add to bag").click();
          await p
            .locator('.tools a[href="/bag"] b')
            .getByText(String(count), { exact: true })
            .waitFor();
          assert.equal(p.url(), bookUrl);
        }
        await saveBrowserCoverage(p, true);
        await p.getByRole("link", { name: "Bag, 2 items" }).click();
        await p.getByText("Checkout").click();
        const solve = async () => {
          const label = p
            .locator("label")
            .filter({ hasText: "Security check" });
          assert.ok(
            await label.evaluate((el) => {
              const submit = el.nextElementSibling;
              const rect = el.getBoundingClientRect();
              return (
                submit?.matches("button") &&
                rect.bottom <= submit.getBoundingClientRect().top &&
                rect.left >= 0 &&
                rect.right <= window.innerWidth
              );
            }),
            "Verification should fit directly above the submit button",
          );
          const [x, y] = (await label.innerText()).match(/\d+/g).map(Number);
          await label.locator("input").fill(String(x + y));
        };
        await p.getByLabel("Email address").fill("demo@example.test");
        await solve();
        await p.getByText("Get sign-in code").click();
        await p.waitForURL("**/verify/checkout");
        const file = (await p.locator(".panel p").innerText()).match(
          /mail-\d+\.txt/,
        )[0];
        await p
          .getByLabel("Verification code")
          .fill(readFileSync(join(dir, file), "utf8").split("\n")[1]);
        await p.getByText("Verify email").click();
        await p.getByLabel("Mobile number").fill(address.phone);
        await solve();
        await p.getByLabel("Full name").fill(address.name);
        await p.getByLabel("Delivery address").fill(address.address);
        await p.getByLabel("Coupon").fill(address.coupon);
        await saveBrowserCoverage(p, true);
        await p.getByText("Place order").click();
        await p.getByText("Order receipt", { exact: true }).last().waitFor();
        assert.equal(
          await p.evaluate(() => document.documentElement.scrollWidth),
          390,
        );
        assert.deepEqual(errors, []);
        if (process.env.NODE_V8_COVERAGE) await saveBrowserCoverage(p);
      } finally {
        await browser.close();
      }
    });
  await t.test("sign-in throttling", async () => {
    if (process.env.E2E) {
      await a.read();
      for (let i = 0; i < 7; i++)
        assert.equal(await a.send("verify", { code: "invalid" }), 400);
      assert.equal(await a.send("verify", { code: "invalid" }), 429);
    } else await throttle();
  });
});

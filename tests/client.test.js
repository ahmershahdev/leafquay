import test from "node:test";
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { saveBrowserCoverage } from "./browser-coverage.js";
test(
  "browser form failures, file previews, keyboard, motion and simulated Google widgets",
  { skip: !process.env.E2E },
  async (t) => {
    const browser = await chromium.launch({ channel: "chrome" });
    t.after(() => browser.close());
    const p = await browser.newPage();
    p.setDefaultTimeout(45000);
    let mode = "2",
      status = 400,
      posted;
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    await p.route("**/*", async (route) => {
      const r = route.request(),
        url = new URL(r.url());
      if (url.hostname === "www.google.com")
        return route.fulfill({
          contentType: "application/javascript",
          body: `window.grecaptcha={ready:cb=>cb(),reset:()=>window.resets=(window.resets||0)+1,render(el,c){if(location.pathname==='/broken')throw Error('test');el.textContent=c.size;return 0},getResponse:()=>window.answer,execute:async()=> 'v3-test'}`,
        });
      if (url.pathname === "/assets/app.js")
        return route.fulfill({
          path: "public/app.js",
          contentType: "application/javascript; charset=utf-8",
        });
      if (url.search === "?q=offline") return route.abort();
      if (url.pathname === "/api/suggest")
        return route.fulfill({
          json: [
            {
              title: "Dune",
              author: "Frank Herbert",
              slug: "dune",
              cover: "data:,",
            },
          ],
        });
      if (url.pathname === "/action") {
        posted = r.postDataJSON();
        return route.fulfill({
          status,
          json:
            status === 200
              ? { rev: 5, path: "/receipt" }
              : status === 409
                ? {}
                : { error: "Rejected" },
        });
      }
      return route.fulfill({
        contentType: "text/html; charset=utf-8",
        body: `<!doctype html><nav><details></details></nav>
 <div class="search"><input><div id="suggestions" hidden></div></div>
 <button data-dir="-1">Previous</button><button data-dir="1">Next</button><div class="rail" style="display:flex;width:120px;overflow:auto"><span style="min-width:200px">One</span><span>Two</span></div>
 <form method="get" id="searchForm"></form>
 <form method="post"><input name="id" value="2" type="hidden"><input name="saved" value="1" type="hidden"><button aria-label="Save Emma">Save</button></form>
 <div class="tools"><a href="/wishlist">Saved</a></div>
 <form method="post"><input name="action" value="save" type="hidden"><input name="id" value="1" type="hidden"><input name="saved" value="1" type="hidden"><button aria-label="Save Dune">Save</button></form>
 <form method="post" id="book"><input type="file"><button>Upload</button></form>
 <form method="post" id="code"><div class="captcha" data-site="fictional" data-version="${mode}" data-action="code"></div><button>Verify</button></form>
 <input name="coupon"><button data-total="100">Place</button>
 <div class="dock"><canvas style="width:280px;height:70px"></canvas></div>
 <div class="reveal" style="margin-top:1200px">Below</div>
 <script src="/assets/app.js"></script>`,
      });
    });
    if (process.env.NODE_V8_COVERAGE)
      await p.coverage.startJSCoverage({ resetOnNavigation: false });
    const click = (label) =>
      p.getByRole("button", { name: label, exact: true }).click();
    const alert = (id, msg) =>
      p
        .locator("#" + id + " [data-form-error]")
        .filter({ hasText: msg })
        .first()
        .waitFor();
    await p.addInitScript(() => {
      window.destinations = [];
      navigation.addEventListener("navigate", (e) => {
        if (
          e.destination.url.startsWith("http://leaf.test/receipt") ||
          e.navigationType === "reload"
        ) {
          e.preventDefault();
          window.destinations.push(e.destination.url);
        }
      });
    });
    await p.goto("http://leaf.test/forms");
    assert.ok(
      await p.evaluate(() =>
        document
          .querySelector("#searchForm")
          .dispatchEvent(
            new Event("submit", { bubbles: true, cancelable: true }),
          ),
      ),
    );
    await p.locator(".captcha").getByText("normal").waitFor();
    await p.setViewportSize({ width: 280, height: 720 });
    await p.locator(".captcha").getByText("compact").waitFor();
    await click("Verify");
    await alert("code", "Complete");
    await p.evaluate(() => (window.answer = "v2-test"));
    await click("Verify");
    await alert("code", "Rejected");
    assert.equal(posted.captcha, "v2-test");
    status = 409;
    await click("Verify");
    await alert("code", "Reload and try again");
    await p.locator("[name=coupon]").fill("invalid");
    assert.match(await p.locator("[data-total]").innerText(), /100/);
    const file = p.locator("[type=file]");
    await file.setInputFiles({
      name: "too-big.png",
      mimeType: "image/png",
      buffer: Buffer.alloc(1500001),
    });
    await click("Upload");
    await alert("book", "1.5 MB");
    await file.setInputFiles({
      name: "small.png",
      mimeType: "image/png",
      buffer: Buffer.from("abc"),
    });
    status = 429;
    await click("Upload");
    await alert("book", "Too many");
    assert.match(posted.image, /base64,YWJj/);
    await p.evaluate(() => {
      FileReader.prototype.readAsDataURL = function () {
        this.dispatchEvent(new Event("error"));
      };
    });
    await click("Upload");
    await alert("book", "Cannot read image");
    status = 200;
    await click("Save Dune");
    await click("Unsave Dune");
    await p.locator(".toast").filter({ hasText: "Removed" }).waitFor();
    await p.locator(".search input").fill("Dune");
    await p.locator("#suggestion-0").waitFor();
    await p.keyboard.press("ArrowUp");
    await p.evaluate(() =>
      document.querySelector("#suggestion-0").addEventListener("click", (e) => {
        e.preventDefault();
        window.selectedBook = e.currentTarget.pathname;
      }),
    );
    await p.keyboard.press("Enter");
    assert.equal(await p.evaluate(() => window.selectedBook), "/books/dune");
    await p.keyboard.press("Escape");
    await p.locator("#suggestions").waitFor({ state: "hidden" });
    await p.emulateMedia({ reducedMotion: "reduce" });
    await click("Next");
    assert.ok(
      await p.locator(".rail").evaluate((el) => el.scrollLeft > 0),
      "Next scrolls the book rail",
    );
    await p.emulateMedia({ reducedMotion: "no-preference" });
    await p.locator("canvas").dispatchEvent("pointermove", { clientX: 20 });
    await p.evaluate(() =>
      document
        .querySelector(".reveal")
        .addEventListener("animationstart", () => (window.revealed = true)),
    );
    await p.evaluate(() => {
      const original = Element.prototype.animate;
      Element.prototype.animate = function (...args) {
        if (this.matches(".reveal")) window.revealed = true;
        return original.apply(this, args);
      };
    });
    await p.locator(".reveal").scrollIntoViewIfNeeded();
    await p.waitForFunction(() => window.revealed);
    await p.context().setOffline(true);
    await p.locator(".connection").waitFor();
    await click("Upload");
    await alert("book", "offline");
    await p.context().setOffline(false);
    const failure = p.waitForEvent("requestfailed", (r) =>
      r.url().endsWith("q=offline"),
    );
    await p.locator(".search input").fill("offline");
    await failure;
    assert.ok(await p.locator("#suggestions").isHidden());
    await file.setInputFiles([]);
    await click("Upload");
    await p.waitForFunction(() =>
      window.destinations.includes("http://leaf.test/receipt"),
    );
    await p.evaluate(() => {
      delete window.grecaptcha;
    });
    await click("Verify");
    await alert("code", "loading");
    await saveBrowserCoverage(p, true);
    mode = "3";
    status = 400;
    await p.goto("http://leaf.test/invisible");
    await click("Verify");
    await alert("code", "Rejected");
    assert.equal(posted.captcha, "v3-test");
    await saveBrowserCoverage(p, true);
    await p.goto("http://leaf.test/broken");
    await click("Verify");
    await alert("code", "unavailable");
    assert.match(await p.locator(".captcha").innerText(), /unavailable/);
    await p.evaluate(() =>
      window.dispatchEvent(
        new PageTransitionEvent("pageshow", { persisted: true }),
      ),
    );
    assert.deepEqual(await p.evaluate(() => window.destinations), [
      "http://leaf.test/broken",
    ]);
    assert.deepEqual(errors, []);
    await saveBrowserCoverage(p);
  },
);

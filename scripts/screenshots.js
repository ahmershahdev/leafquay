import { fork } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, rmSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { chromium } from "playwright";
const dir = mkdtempSync(join(tmpdir(), "leafquay-gallery-"));
const server = fork("tests/start.js", [], {
  silent: true,
  env: {
    ...process.env,
    DATA_DIR: dir,
    PORT: "3399",
    NODE_ENV: "test",
    RESEND_API_KEY: "",
    RECAPTCHA_SITE_KEY: "",
    RECAPTCHA_SECRET_KEY: "",
  },
});
let browser;
try {
  await Promise.race([
    once(server.stdout, "data"),
    once(server, "exit").then(() => {
      throw Error("Gallery server failed to start");
    }),
  ]);
  browser = await chromium.launch({ channel: "chrome" });
  const page = await browser.newPage({
    viewport: { width: 1280, height: 880 },
    deviceScaleFactor: 1,
    reducedMotion: "reduce",
  });
  mkdirSync("docs/screenshots", { recursive: true });
  async function capture(name, path) {
    const response = await page.goto("http://127.0.0.1:3399" + path);
    if (!response.ok()) throw Error(path);
    await page.evaluate(async () => {
      for (const img of document.images) img.loading = "eager";
      await document.fonts.ready;
      await Promise.all(
        [...document.images]
          .filter((i) => i.getBoundingClientRect().top < innerHeight)
          .map((i) => i.decode()),
      );
    });
    await page.mouse.move(1, 1);
    await page.screenshot({
      path: "docs/screenshots/" + name + ".jpg",
      quality: 91,
      animations: "disabled",
    });
  }
  await capture("storefront", "/");
  await capture("catalog", "/books");
  await capture("detail", "/books/dune");
  await page.getByText("Add to bag", { exact: true }).first().click();
  await page.getByRole("link", { name: "Bag, 1 item", exact: true }).waitFor();
  await page.goto("http://127.0.0.1:3399/books/napoleon-a-life");
  await page.getByText("Add to bag", { exact: true }).first().click();
  await page.getByRole("link", { name: "Bag, 2 items", exact: true }).waitFor();
  await capture("bag", "/bag");
} finally {
  await browser?.close();
  if (server.exitCode === null) {
    const done = once(server, "exit");
    server.send("stop");
    await done;
  }
  rmSync(dir, { recursive: true, force: true });
}

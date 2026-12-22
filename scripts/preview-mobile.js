import { chromium, devices } from "playwright";

const url = "http://127.0.0.1:" + (process.env.PORT || 3000);
const browser = await chromium.launch({
  channel: "chrome",
  headless: false,
  args: ["--window-size=440,850", "--window-position=40,20"],
});
try {
  const page = await browser.newPage({
    ...devices["Pixel 7"],
    viewport: { width: 390, height: 740 },
    screen: { width: 390, height: 740 },
  });
  page.on("close", () => browser.close());
  await page.goto(url);
  await page.evaluate(() => document.fonts.ready);
  console.log(await page.title(), await page.evaluate(() => ({
    viewport: innerWidth,
    content: document.documentElement.scrollWidth,
    touch: navigator.maxTouchPoints,
  })));
} catch (error) {
  await browser.close();
  throw error;
}

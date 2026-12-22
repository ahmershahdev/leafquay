// Compare fully painted glyph pixels with the same image underneath them.
import { chromium } from "playwright";
import sharp from "sharp";
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage({ reducedMotion: "reduce" });
  const lum = (rgb) =>
    rgb
      .map((n) => n / 255)
      .map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4))
      .reduce((sum, x, i) => sum + x * [0.2126, 0.7152, 0.0722][i], 0);
  for (const width of [320, 390, 768, 1024, 1280, 1600]) {
    await page.setViewportSize({ width, height: 950 });
    await page.goto("http://127.0.0.1:3000");
    await page.evaluate(() => document.fonts.ready);
    const hero = page.locator(".hero");
    const snap = async () =>
      sharp(await hero.screenshot({ animations: "disabled" }))
        .removeAlpha()
        .raw()
        .toBuffer();
    const shown = await snap();
    const colors = await hero.locator("h1,em,p").evaluateAll((nodes) =>
      nodes.map((n) => {
        const rgb = getComputedStyle(n)
          .color.match(/\d+/g)
          .slice(0, 3)
          .map(Number);
        n.style.visibility = "hidden";
        return rgb;
      }),
    );
    const bg = await snap();
    const ratios = colors.map((rgb) => {
      let min = Infinity;
      for (let i = 0; i < shown.length; i += 3) {
        if (
          !rgb.every((v, k) => shown[i + k] === v) ||
          rgb.every((v, k) => bg[i + k] === v)
        )
          continue;
        const a = lum(rgb) + 0.05,
          b = lum([...bg.subarray(i, i + 3)]) + 0.05;
        min = Math.min(min, Math.max(a / b, b / a));
      }
      return min.toFixed(2);
    });
    console.log(width, ratios);
  }
} finally {
  await browser.close();
}

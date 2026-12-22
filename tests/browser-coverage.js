import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
let segment = 0;
export async function saveBrowserCoverage(page, restart = false) {
  if (!process.env.NODE_V8_COVERAGE) return;
  const rows = await page.coverage.stopJSCoverage();
  const sourceText = readFileSync("public/app.js", "utf8");
  for (const row of rows) {
    if (row.url.endsWith("/assets/app.js") && row.source !== sourceText) {
      throw Error(
        "Browser script differs from public/app.js. Check encoding and caching before merging V8 offsets.",
      );
    }
  }
  const result = rows
    .filter((r) => r.url.endsWith("/assets/app.js"))
    .map(({ functions }) => ({
      functions,
      url: pathToFileURL("public/app.js").href,
    }));
  writeFileSync(
    join(
      process.env.NODE_V8_COVERAGE,
      "chrome-" + process.pid + "-" + segment++ + ".json",
    ),
    JSON.stringify({ result }),
  );
  if (restart)
    await page.coverage.startJSCoverage({ resetOnNavigation: false });
}

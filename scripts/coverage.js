import { spawnSync } from "node:child_process";
import {
  readdirSync,
  readFileSync,
  writeFileSync,
  mkdirSync,
  mkdtempSync,
} from "node:fs";
import { fileURLToPath } from "node:url";
import { resolve, join, relative } from "node:path";
import v8 from "v8-to-istanbul";
import coverage from "istanbul-lib-coverage";
mkdirSync("coverage", { recursive: true });
const dir = mkdtempSync(resolve("coverage/run-"));
const result = spawnSync(
  process.execPath,
  ["--test", "--test-concurrency=1", "tests/*.test.js"],
  {
    stdio: "inherit",
    env: { ...process.env, E2E: "1", NODE_V8_COVERAGE: dir },
  },
);
const files = new Set(
  [...readdirSync(".").filter((s) => s.endsWith(".js")), "public/app.js"].map(
    (f) => resolve(f),
  ),
);
const map = coverage.createCoverageMap({});
async function collect(path, functions) {
  const converter = v8(path);
  await converter.load();
  converter.applyCoverage(functions);
  map.merge(converter.toIstanbul());
  converter.destroy();
}
for (const name of readdirSync(dir)) {
  const rows = JSON.parse(readFileSync(join(dir, name))).result;
  for (const row of rows) {
    if (!row.url.startsWith("file:")) continue;
    const file = fileURLToPath(row.url);
    if (files.has(file)) await collect(file, row.functions);
  }
}
for (const file of files)
  if (!map.files().includes(file))
    await collect(file, [
      {
        functionName: "(empty-report)",
        isBlockCoverage: true,
        ranges: [
          {
            startOffset: 0,
            endOffset: readFileSync(file, "utf8").length,
            count: 0,
          },
        ],
      },
    ]);
const summary = {};
for (const file of map.files()) {
  const c = map.fileCoverageFor(file);
  summary[relative(".", file)] = {
    ...c.toSummary().toJSON(),
    uncovered: c.getUncoveredLines(),
    missedBranches: Object.entries(c.b).flatMap(([id, hits]) =>
      hits.flatMap((n, i) => (n ? [] : [c.branchMap[id].locations[i].start])),
    ),
    missedFunctions: Object.entries(c.f).flatMap(([id, n]) =>
      n ? [] : [c.fnMap[id].loc.start],
    ),
  };
}
summary.total = map.getCoverageSummary().toJSON();
writeFileSync("coverage/summary.json", JSON.stringify(summary, null, 2));
console.table(
  Object.entries(summary).map(([file, s]) => ({
    file,
    lines: s.lines.pct,
    functions: s.functions.pct,
    branches: s.branches.pct,
  })),
);
process.exitCode = result.status ?? 1;
if (process.argv.includes("--strict")) {
  for (const name of ["lines", "branches", "functions"]) {
    const { covered, total } = summary.total[name];
    if (!total || covered !== total) {
      console.error(
        "Incomplete coverage for " + name + ". Inspect coverage/summary.json.",
      );
      process.exitCode = 1;
    }
  }
}

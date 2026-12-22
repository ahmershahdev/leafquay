import { readFileSync, readdirSync } from "node:fs";
const file = readFileSync("mobile/coverage/lcov.info", "utf8");
const stats = {};
for (const record of file.split("end_of_record")) {
  const name = record.match(/^SF:(.+)$/m)?.[1].replaceAll("\\", "/");
  if (!name) continue;
  const rows = (prefix) =>
    record
      .split(/\r?\n/)
      .filter((x) => x.startsWith(prefix))
      .map((x) => Number(x.split(",").at(-1)) || 0);
  const lines = rows("DA:"),
    branches = rows("BRDA:");
  stats[name] = [
    lines.filter(Boolean).length,
    lines.length,
    branches.filter(Boolean).length,
    branches.length,
  ];
}
for (const file of readdirSync("mobile/lib", { recursive: true }).filter((f) =>
  f.endsWith(".dart"),
)) {
  if (!stats["lib/" + file.replaceAll("\\", "/")])
    throw Error("Missing coverage for " + file);
}
stats.total = Object.values(stats).reduce(
  (a, b) => a.map((n, i) => n + b[i]),
  [0, 0, 0, 0],
);
console.table(
  Object.entries(stats).map(([file, [l, n, b, d]]) => ({
    file,
    lines: l + "/" + n,
    linePct: ((100 * l) / n).toFixed(2),
    branches: b + "/" + d,
    branchPct: ((100 * b) / d).toFixed(2),
  })),
);
if (!stats.total[3]) throw Error("Run Flutter with --branch-coverage");
if (process.argv.includes("--strict")) {
  const [lines, total, branches, count] = stats.total;
  if (lines !== total || branches !== count) {
    throw Error(
      "Incomplete Flutter coverage. Inspect mobile/coverage/lcov.info.",
    );
  }
}

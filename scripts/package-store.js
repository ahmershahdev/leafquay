import {
  copyFileSync,
  cpSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
const out = process.argv[2];
if (!out) throw Error("Specify a new output directory.");
const source = JSON.parse(readFileSync("package.json", "utf8"));
if (
  process.env.GITHUB_REF_TYPE === "tag" &&
  process.env.GITHUB_REF_NAME !== "v" + source.version
)
  throw Error("Tag must match package version");
mkdirSync(out);
for (const file of [
  "actions.js",
  "browse.js",
  "catalog.js",
  "db.js",
  "mobile-api.js",
  "pages.js",
  "protection.js",
  "role.js",
  "server.js",
  "views.js",
  "llms.txt",
  "llms-full.txt",
  "LICENSE",
])
  copyFileSync(file, join(out, file));
cpSync("public", join(out, "public"), { recursive: true });
copyFileSync("docs/PACKAGE.md", join(out, "README.md"));
const name = "@ahmershahdev/leafquay";
const pkg = {
  name,
  version: source.version,
  description: "Leafquay bookstore for local use with Express and SQLite",
  license: "Apache-2.0",
  type: "module",
  engines: source.engines,
  dependencies: source.dependencies,
  scripts: { start: source.scripts.start, role: source.scripts.role },
  repository: {
    type: "git",
    url: "git+https://github.com/ahmershahdev/leafquay.git",
  },
  publishConfig: { registry: "https://npm.pkg.github.com" },
};
const lock = JSON.parse(readFileSync("package-lock.json", "utf8"));
lock.name = name;
lock.packages[""].name = name;
delete lock.packages[""].devDependencies;
for (const [key, dep] of Object.entries(lock.packages))
  if (dep.dev) delete lock.packages[key];
for (const [file, data] of Object.entries({
  "package.json": pkg,
  "npm-shrinkwrap.json": lock,
}))
  writeFileSync(join(out, file), JSON.stringify(data, null, 2) + "\n");

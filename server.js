import express from "express";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import compression from "compression";
import { rateLimit } from "express-rate-limit";
import { resolve } from "node:path";
import { readFileSync } from "node:fs";
import { all, run, one, check, token, hash, dir, cart, quote } from "./db.js";
import {
  action,
  current,
  session,
  prepareCover,
  permit,
  sendCode,
} from "./actions.js";
import { render, site } from "./views.js";
import { readerData, staffData } from "./mobile-api.js";
import { pageLinks } from "./pages.js";
import { catalogUrl, browse, normalize } from "./browse.js";
import { challenge, validateChallenge, siteKey } from "./protection.js";
const app = express(),
  port = Number(process.env.PORT || 3000);
const secure = process.env.NODE_ENV === "production";
const cookie = secure ? "__Host-leaf" : "leaf";
const origins = secure
  ? [site]
  : ["http://localhost:" + port, "http://127.0.0.1:" + port];
if (process.env.TRUST_LOOPBACK === "1") app.set("trust proxy", "loopback");
app.set("etag", false);
app.use(
  helmet({
    contentSecurityPolicy: false,
    strictTransportSecurity: secure ? undefined : false,
  }),
  cookieParser(),
);
app.use((req, res, next) => {
  const nonce = (res.locals.nonce = token());
  const google = siteKey && ["/account", "/checkout"].includes(req.path);
  if (google) res.removeHeader("Cross-Origin-Embedder-Policy");
  res.set(
    "Content-Security-Policy",
    `default-src 'none'; script-src 'nonce-${nonce}'${google ? " https://www.google.com/recaptcha/ https://www.gstatic.com/recaptcha/" : ""}; style-src 'self'; img-src 'self'; font-src 'self'; connect-src 'self'${google ? " https://www.google.com/recaptcha/; frame-src https://www.google.com/recaptcha/ https://recaptcha.google.com/recaptcha/" : ""}; form-action 'self'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'`,
  );
  res.set("Cache-Control", "private, no-store");
  if (secure && !req.secure) return res.sendStatus(403);
  next();
});
app.use(
  compression({
    filter: (req, res) => !res.locals.user && compression.filter(req, res),
  }),
);
const cache = (req, res, next) => {
  res.set("Cache-Control", "public, no-cache");
  next();
};
app.use(
  "/assets",
  cache,
  express.static("public", {
    fallthrough: false,
    setHeaders(res, path) {
      if (path.endsWith(".webp"))
        res.setHeader(
          "Cache-Control",
          "public, max-age=86400, stale-while-revalidate=604800",
        );
    },
  }),
);
app.get(/^\/covers\/[a-f0-9]{64}\.webp$/, cache, (req, res) =>
  res.sendFile(resolve(dir, req.path.slice(8)), {
    headers: { "Cache-Control": "public,max-age=31536000,immutable" },
  }),
);
for (const [alias, font, weight, style] of [
  ["body", "dm-sans", 400, "normal"],
  ["bold", "dm-sans", 600, "normal"],
  ["serif", "newsreader", 500, "normal"],
  ["italic", "newsreader", 400, "italic"],
]) {
  app.get("/" + alias + ".woff2", cache, (req, res) =>
    res
      .set("Cache-Control", "public, max-age=604800")
      .sendFile(
        resolve(
          `node_modules/@fontsource/${font}/files/${font}-latin-${weight}-${style}.woff2`,
        ),
      ),
  );
}
const limit = (count, windowMs = 60000) =>
  rateLimit({
    windowMs,
    limit: count,
    standardHeaders: "draft-7",
    legacyHeaders: false,
  });
app.use(limit(240));
app.get("/books", (req, res, next) => {
  if (!req.originalUrl.includes("?")) return next();
  const { genre, q, sort } = req.query;
  const old = new Map([
    ["new", "newest"],
    ["low", "price-ascending"],
    ["high", "price-descending"],
    ["az", "title"],
  ]);
  res.redirect(
    302,
    catalogUrl({
      genre: String(genre || "").slice(0, 60),
      q: String(q || "").slice(0, 100),
      sort: old.get(sort) || sort,
    }),
  );
});
app.get("/api/suggest", (req, res) => {
  const q = normalize(req.query.q).slice(0, 100);
  const rows = browse({ q }).sort(
    (a, b) =>
      Number(normalize(b.title + " " + b.author).includes(q)) -
      Number(normalize(a.title + " " + a.author).includes(q)),
  );
  res.json(
    rows.slice(0, 5).map(({ title, author, slug, cover }) => ({
      title,
      author,
      slug,
      cover,
    })),
  );
});
app.get("/robots.txt", cache, (req, res) =>
  res
    .type("text")
    .send(
      "User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /staff\nSitemap: " +
        site +
        "/sitemap.xml\n",
    ),
);
app.get("/sitemap.xml", cache, (req, res) =>
  res
    .type("xml")
    .send(
      `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${["/", "/books", ...pageLinks, ...all("SELECT slug FROM books WHERE active=1").map((b) => "/books/" + b.slug)].map((p) => "<url><loc>" + site + p + "</loc></url>").join("")}</urlset>`,
    ),
);
app.get(["/llms.txt", "/llms-full.txt"], cache, (req, res) =>
  res.type("text").send(
    readFileSync(req.path.slice(1), "utf8") +
      (req.path.includes("full")
        ? "\n" +
          all("SELECT * FROM books WHERE active=1")
            .map(
              (b) =>
                `- [${b.title}](${site}/books/${b.slug}) by ${b.author} · ${b.genre} · PKR ${b.price} · ${b.stock ? "Available" : "Out of stock"}\n  ${b.description}`,
            )
            .join("\n")
        : ""),
  ),
);
const setCookie = (res, key) =>
  res.cookie(cookie, key, {
    httpOnly: true,
    secure,
    sameSite: "lax",
    maxAge: key ? 604800000 : 0,
  });
app.use((req, res, next) => {
  let key = typeof req.cookies[cookie] === "string" ? req.cookies[cookie] : "",
    u = current(key);
  if (!u) {
    check(
      req.method === "GET" || req.method === "HEAD",
      "Session expired. Reload the page.",
      403,
    );
    run("DELETE FROM sessions WHERE expires<=?", Date.now());
    key = session(run("INSERT INTO users DEFAULT VALUES").lastInsertRowid);
    u = current(key);
    setCookie(res, key);
  }
  permit(!u.blocked);
  res.locals.user = u;
  res.locals.key = key;
  next();
});
app.get("/api/staff", (req, res) => {
  const user = res.locals.user;
  permit(["admin", "stock", "support"].includes(user.role));
  res.json(staffData(user));
});
app.get("/api/store", (req, res) => {
  const u = res.locals.user,
    bag = cart(u.id);
  res.json({
    account: {
      email: u.email,
      name: u.name,
      address: u.address,
      mailbox:
        secure || process.env.RESEND_API_KEY ? null : "mail-" + u.id + ".txt",
    },
    csrf: u.csrf,
    challenge: challenge(u.csrf),
    rev: u.rev,
    books: browse({}),
    bag,
    quote: quote(bag),
    key: token(),
    saved: all("SELECT book FROM items WHERE uid=? AND saved=1", u.id).map(
      (r) => r.book,
    ),
    ...readerData(u),
  });
});
const authLimit = limit(12, 600000);
const accountLimit = rateLimit({
  windowMs: 60000,
  limit: 60,
  keyGenerator: (_req, res) => String(res.locals.user.id),
  legacyHeaders: false,
});
app.post(
  "/action",
  limit(75),
  express.urlencoded({ extended: false, limit: "12kb", parameterLimit: 25 }),
  express.json({ limit: "2100kb" }),
  (req, res, next) => {
    permit(
      origins.includes(req.headers.origin) ||
        (!req.headers.origin &&
          req.is("json") &&
          req.headers["x-leaf-client"] === "mobile"),
    );
    check(req.body && typeof req.body.action === "string");
    permit(req.body.csrf === res.locals.user.csrf);
    if (["code", "verify"].includes(req.body.action))
      return authLimit(req, res, next);
    next();
  },
  accountLimit,
  async (req, res) => {
    const b = req.body;
    if (["code", "checkout"].includes(b.action))
      await validateChallenge(res.locals.user.csrf, b);
    const cover = b.image ? await prepareCover(res.locals.user, b) : null;
    const result =
      b.action === "code"
        ? await sendCode(res.locals.key, b)
        : action(res.locals.key, b, cover);
    if (result.key !== undefined) setCookie(res, result.key);
    const path =
      result.path ||
      (typeof b.back === "string" &&
      /^\/(?![\/\\])[^\x00-\x20\\]*$/.test(b.back)
        ? b.back
        : "/");
    if (req.is("json"))
      return res.json({
        path,
        ...(["save", "add"].includes(b.action)
          ? {
              rev: current(res.locals.key).rev,
              count: cart(res.locals.user.id).reduce(
                (n, row) => n + row.qty,
                0,
              ),
            }
          : {}),
      });
    res.redirect(303, path);
  },
);
app.get(/.*/, (req, res) =>
  res.send(render(req, res.locals.user, res.locals.nonce)),
);
export function handleError(err, req, res, next) {
  if (res.headersSent) return next(err);
  const status =
    err.publicStatus ||
    (err.status >= 400 && err.status < 500 ? err.status : 500);
  const message = err.publicStatus
    ? err.message
    : status === 404
      ? "Page not found"
      : status === 413
        ? "File too large"
        : status === 500
          ? "Something went wrong"
          : "Invalid request";
  if (status === 500) console.error(err.code || err.name);
  res.status(status).set("Cache-Control", "private, no-store");
  if (req.is("json")) return res.json({ error: message });
  if (res.locals.user)
    return res.send(render(req, res.locals.user, res.locals.nonce, message));
  res.type("text").send(message);
}
app.use(handleError);
const server = app.listen(port, "127.0.0.1", () =>
  console.log("Leafquay http://127.0.0.1:" + port),
);
server.requestTimeout = 30000;
server.headersTimeout = 15000;

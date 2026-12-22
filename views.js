import { browse, catalogUrl, parseCatalog, sorts } from "./browse.js";
import { protection } from "./protection.js";
import { story, pages, pageLinks, footer } from "./pages.js";
import { readFileSync } from "node:fs";
import { all, one, cart, subtotal, quote, token, check, steps } from "./db.js";
import { inventory, support, permit } from "./actions.js";
export const site = "https://leafquay.ahmershah.dev";
const icons = new Map();
const icon = (name) => {
  if (!icons.has(name))
    icons.set(
      name,
      readFileSync(
        "node_modules/lucide-static/icons/" + name + ".svg",
        "utf8",
      ).replace("<svg", '<svg aria-hidden="true"'),
    );
  return icons.get(name);
};
export const e = (x) =>
  String(x ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
const money = (x) => "Rs. " + x.toLocaleString("en-US");
const link = (b) => "/books/" + b.slug;
const hidden = (name, value) =>
  `<input type="hidden" name="${name}" value="${e(value)}">`;
const field = (label, n, p = "", v = "", type = "text", extra = "required") =>
  `<label>${label}${type === "area" ? `<textarea name="${n}" placeholder="${p}" ${extra}>${e(v)}</textarea>` : `<input type="${type}" name="${n}" placeholder="${p}" value="${e(v)}" ${extra}>`}</label>`;
const select = (name, entries, value) =>
  `<select aria-label="${name}" name="${name}">${Object.entries(entries)
    .map(
      ([k, v]) =>
        `<option value="${e(k)}" ${k == value ? "selected" : ""}>${e(v)}</option>`,
    )
    .join("")}</select>`;
const logo = `<a class="brand" href="/"><img alt="" width="42" height="42" src="/assets/mark.svg">Leafquay</a>`;
export function render(req, u, nonce, error) {
  const path = req.path,
    home = path === "/" && !error;
  const bag = cart(u.id),
    count = bag.reduce((sum, b) => sum + b.qty, 0);
  const genres = all(
    "SELECT DISTINCT genre FROM books WHERE active=1 ORDER BY genre",
  ).map((x) => x.genre);
  const saves = new Set(
    all("SELECT book FROM items WHERE saved=1 AND uid=?", u.id).map(
      (x) => x.book,
    ),
  );
  const back = req.originalUrl.startsWith("//") ? "/" : req.originalUrl;
  const form = (action, data, inner, cls = "") =>
    `<form class="${cls}" action="/action" method="post">${Object.entries({
      action,
      csrf: u.csrf,
      back,
      rev: u.rev,
      ...data,
    })
      .map(([k, v]) => hidden(k, v))
      .join("")}${inner}</form>`;
  const btn = (action, data, text, cls = "", label = "") =>
    form(
      action,
      data,
      `<button class="${cls}" ${label ? `aria-label="${e(label)}"` : ""}>${text}</button>`,
    );
  const save = (b) =>
    btn(
      "save",
      { id: b.id, saved: +!saves.has(b.id) },
      icon("heart"),
      "round " + (saves.has(b.id) ? "on" : ""),
      (saves.has(b.id) ? "Unsave " : "Save ") + b.title,
    );
  const add = (b) =>
    b.stock && b.active
      ? btn("add", { id: b.id }, icon("shopping-bag") + " Add to bag")
      : "Out of stock";
  const card = (b) =>
    `<article><a href="${link(b)}"><div class="shelf"><img loading="lazy" src="${b.cover}" width="480" height="640" alt=""></div><h3>${e(b.title)}</h3><span>${e(b.author)}</span><strong>${b.stock ? money(b.price) : "Out of stock"}</strong></a>${save(b)}</article>`;
  const grid = (rows) => `<div class="grid">${rows.map(card).join("")}</div>`;
  const empty = (text) =>
    `<div class="empty"><p>${text}</p><a class="button" href="/books">Browse books ${icon("arrow-right")}</a></div>`;
  const listing =
    !error &&
    (path === "/books" || /^\/books\/(genre|sort|search|page)\//.test(path));
  const filters = listing ? parseCatalog(path, genres) : {};
  const { q = "", genre = "", sort = "", page = 1 } = filters;
  const info = !error && pageLinks.includes(path) ? pages[path.slice(1)] : null;
  const codeForm = (next) =>
    form(
      "code",
      { next },
      field(
        u.email ? "Change email" : "Email address",
        "email",
        "reader@example.com",
        "",
        "email",
      ) +
        protection(u.csrf, "code") +
        "<button>Get sign-in code</button>",
      "panel",
    );
  const search = `<form class="search" action="/books">${icon("search")}<input aria-label="Search books" name="q" type="search" autocomplete="off" role="combobox" aria-expanded="false" aria-autocomplete="list" aria-controls="suggestions" maxlength="100" value="${e(q)}" placeholder="Search books, authors…"><div id="suggestions" role="listbox" hidden></div></form>`;
  const nav = `<header><div class="wrap bar">${logo}<nav><a href="/books">All books</a><details><summary>Genres ${icon("chevron-down")}</summary><div class="drop">${genres.map((g) => `<a href="${catalogUrl({ genre: g })}">${e(g)}</a>`).join("")}</div></details><a href="/books/sort/newest">New arrivals</a></nav>${search}<div class="tools">${u.role !== "customer" ? `<a href="/staff" aria-label="Manage store">${icon("store")}</a>` : ""}<a href="/account" aria-label="Account">${icon("user-round")}</a><a href="/wishlist" aria-label="Wishlist">${icon("heart")}</a><a href="/bag" aria-label="Bag, ${count} items">${icon("shopping-bag")}<b>${count}</b></a></div></div></header>`;
  let title = "Independent online bookstore",
    description =
      "Discover fiction, classics, fantasy and more at Leafquay. Browse our handpicked paperbacks and order with cash on delivery in Pakistan.",
    content = "",
    product,
    book;
  const orders = (rows, staff = false) =>
    rows
      .map((o) => {
        const choices = (steps[o.state] || []).filter(
          (s) => staff || ["Return requested", "Cancelled"].includes(s),
        );
        return `<section class="panel"><div class="row"><h3><a href="/orders/${o.id}">Order #${o.id}</a></h3><strong>${o.state}</strong></div><p>${e(o.name)} · ${e(o.address)}${o.phone ? " · " + e(o.phone) : ""}</p>${JSON.parse(
          o.lines,
        )
          .map(
            (l) =>
              `<div class="row"><span>${l.qty} × ${e(l.title)}</span>${money(l.qty * l.price)}</div>`,
          )
          .join(
            "",
          )}${o.discount ? `<p>Discount −${money(o.discount)}</p>` : ""}<p>Cash on delivery · <b>${money(o.total)}</b> · Demo</p><details open><summary>Delivery updates</summary>${all(
          "SELECT * FROM events WHERE oid=? ORDER BY id DESC",
          o.id,
        )
          .map((v) => `<small>${v.created} UTC · ${v.state}</small>`)
          .join(
            "",
          )}</details><div class="actions">${choices.map((state) => btn("stage", { id: o.id, from: o.state, state }, { "Return requested": "Request return", "Return declined": "Decline return", Cancelled: "Cancel order", Returned: "Accept return" }[state] || "Mark " + state.toLowerCase(), "outline")).join("")}</div></section>`;
      })
      .join("") || empty("No orders yet.");
  const address = (required) =>
    field(
      "Full name",
      "name",
      "Aisha Khan",
      u.name,
      "text",
      'required minlength="2" maxlength="100" autocomplete="name"',
    ) +
    field(
      "Delivery address",
      "address",
      "House, street, city and postal code",
      u.address,
      "area",
      (required ? 'required minlength="10" ' : "") +
        'maxlength="400" autocomplete="street-address"',
    );
  if (info) {
    title = info[0];
    description = info[2];
    content = story(info);
  } else if (error) {
    title = error;
    content = `<div class="lost"><div><small>LEAFQUAY / ${req.res.statusCode}</small><h1>${req.res.statusCode === 404 ? "Adrift at sea." : e(error)}</h1><p>${req.res.statusCode === 404 ? "This page may have moved, or the book may have left our shelves. Find your way back through the catalog." : "You can return to the shop and try again."}</p><a class="button" href="/books">Browse books ${icon("arrow-right")}</a></div><div class="porthole"><img src="/assets/harbor.webp" alt=""></div></div>`;
  } else if (home) {
    const rows = browse({}).slice(0, 12);
    content = `<section class="hero"><div class="wrap"><div class="intro"><h1>Find your next<br><em>great read.</em></h1><p>Handpicked books for curious minds.</p><a class="button" href="/books">Explore books ${icon("arrow-right")}</a></div></div></section>
 <section class="wrap collection"><div class="row"><h2>Staff picks</h2><div class="controls"><a href="/books">View all ${icon("arrow-up-right")}</a><button class="round" aria-label="Previous books" data-dir="-1">${icon("arrow-left")}</button><button class="round" aria-label="Next books" data-dir="1">${icon("arrow-right")}</button></div></div><div class="rail">${rows.map(card).join("")}</div></section>
 <section class="wrap collection"><h2>New arrivals</h2>${grid(all("SELECT * FROM books WHERE active=1 ORDER BY id DESC LIMIT 5"))}</section>`;
  } else if (listing) {
    const rows = browse(filters),
      total = Math.ceil(rows.length / 16);
    check(page === 1 || page <= total, "Shelf not found", 404);
    title = q
      ? "Results for “" + q + "”"
      : genre || (sort === "newest" ? "New arrivals" : "All books");
    description =
      title +
      " at Leafquay. Browse " +
      rows.length +
      " books by author, genre and price.";
    const pagination =
      total > 1
        ? `<div class="pagination" role="navigation" aria-label="Catalog pages">${Array.from({ length: total }, (_, i) => `<a class="round" href="${catalogUrl({ ...filters, page: i + 1 })}" ${page === i + 1 ? 'aria-current="page"' : ""}>${i + 1}</a>`).join("")}</div>`
        : "";
    content = `<form class="filters" action="/books">${hidden("q", q)}${select("genre", Object.fromEntries([["", "All genres"], ...genres.map((g) => [g, g])]), genre)}${select("sort", sorts, sort)}<button>Apply</button>${q || genre || sort ? '<a href="/books">Reset</a>' : ""}<span>${rows.length} ${rows.length === 1 ? "book" : "books"}</span></form>${rows.length ? grid(rows.slice((page - 1) * 16, page * 16)) : empty("No matches. Try another title or author.")}${pagination}`;
  } else if (path.startsWith("/books/")) {
    book = one("SELECT * FROM books WHERE slug=? AND active=1", path.slice(7));
    check(book, "Book not found", 404);
    const b = book,
      id = b.id;
    title = b.title;
    description = b.description;
    product = {
      "@type": "Product",
      name: title,
      description,
      image: site + b.cover,
      offers: {
        "@type": "Offer",
        price: b.price,
        priceCurrency: "PKR",
        availability:
          "https://schema.org/" + (b.stock ? "InStock" : "OutOfStock"),
        url: site + path,
      },
    };
    const reviews = all("SELECT * FROM reviews WHERE book=?", id);
    const eligible =
      u.email &&
      one(
        "SELECT 1 FROM orders,json_each(lines) line WHERE uid=? AND state='Delivered' AND json_extract(line.value,'$.id')=?",
        u.id,
        id,
      ) &&
      !reviews.some((r) => r.uid === u.id);
    content = `<div class="split"><div class="shelf"><img src="${b.cover}" alt="${e(title)} cover"></div><div><a class="tag" href="${catalogUrl({ genre: b.genre })}">${e(b.genre)}</a><h1>${e(title)}</h1><p>by ${e(b.author)}</p><p>${e(description)}</p><h3>${money(b.price)}</h3><p>Paperback · ${b.stock ? b.stock + " in stock" : "Unavailable"}</p><div class="actions">${add(b)}${save(b)}</div></div></div><h2>Reader reviews</h2>${reviews.map((r) => `<section class="panel"><b>${r.rating} / 5 · Verified reader</b><p>${e(r.body)}</p>${u.email && u.id !== r.uid && !r.reported ? btn("report", { id, uid: r.uid }, "Report", "outline") : ""}</section>`).join("") || "<p>No reviews yet.</p>"}${eligible ? form("review", { id }, select("rating", { 5: "5 stars", 4: "4 stars", 3: "3 stars", 2: "2 stars", 1: "1 star" }, 5) + field("Review", "body", "What stayed with you?", "", "area", 'required minlength="3" maxlength="600"') + "<button>Publish review</button>", "panel") : ""}`;
  } else if (path === "/wishlist") {
    title = "Wishlist";
    const rows = all(
      "SELECT * FROM books WHERE active=1 AND id IN (SELECT book FROM items WHERE uid=? AND saved=1)",
      u.id,
    );
    content = rows.length
      ? grid(rows)
      : empty("Tap the heart on a book to save it here.");
  } else if (path === "/bag" || path === "/checkout") {
    const checkout = path === "/checkout";
    title = checkout ? "Checkout" : "Shopping bag";
    content = !bag.length
      ? empty("Your bag is empty.")
      : `<div class="split"><div>${bag.map((b) => `<div class="line"><img src="${b.cover}" alt=""><div><h3>${e(b.title)}</h3>${b.active && b.stock >= b.qty ? money(b.price) : "Unavailable · update bag"}${checkout ? " × " + b.qty : `<div class="actions">${btn("qty", { id: b.id, qty: b.qty - 1 }, icon("minus"), "round", "Decrease " + b.title)}${b.qty}${b.qty < Math.min(b.stock, 20) ? btn("qty", { id: b.id, qty: b.qty + 1 }, icon("plus"), "round", "Increase " + b.title) : ""}${btn("qty", { id: b.id, qty: 0 }, "Remove", "plain")}</div>`}</div></div>`).join("")}</div><div class="panel"><h3>${checkout ? "Subtotal" : "Total"} · ${money(subtotal(bag))}</h3><p>Free delivery within Pakistan. Cash on delivery demo. No payment or shipment.</p>${checkout ? form("checkout", { key: token(), quote: quote(bag) }, `<p>Verified email · ${e(u.email)}</p>` + address(true) + field("Mobile number", "phone", "0300 1234567", "", "tel", 'required autocomplete="tel" maxlength="22"') + field("Coupon (optional)", "coupon", "READ10 for 10% off", "", "text", 'maxlength="30"') + protection(u.csrf, "checkout") + `<button data-total="${subtotal(bag)}">Place order · ${money(subtotal(bag))}</button>`) : '<a class="button" href="/checkout">Checkout →</a>'}</div></div>`;
    if (checkout && bag.length && !u.email)
      content = `<div class="split"><div><h2>Verify your email</h2><p>Enter your email to receive a one-time sign-in code. Your bag will follow you back to checkout.</p></div>${codeForm("/checkout")}</div>`;
  } else if (path === "/account") {
    title = u.email ? "My account" : "Your account";
    content = `<div class="split"><div>${u.email ? `<p>${e(u.email)}</p>${form("profile", {}, address(false) + "<button>Save profile</button>")}${btn("signout", {}, "Sign out", "plain")}` : "<p>Sign in or create an account to keep your bag, wishlist and orders across devices.</p>"}${codeForm("")}</div><div><h2>Orders</h2>${orders(all("SELECT * FROM orders WHERE uid=? ORDER BY id DESC", u.id))}</div></div>`;
  } else if (path === "/verify" || path === "/verify/checkout") {
    title = "Enter your code";
    content = form(
      "verify",
      { next: path === "/verify/checkout" ? "/checkout" : "" },
      `<p>${process.env.RESEND_API_KEY ? "Check your email." : "Demo mailbox · Open mail-" + u.id + ".txt in the local data folder."} The code expires in 10 minutes.</p>` +
        field("Verification code", "code", "12-character code") +
        "<button>Verify email</button>",
      "panel",
    );
  } else if (/^\/orders\/\d+$/.test(path)) {
    const o = one("SELECT * FROM orders WHERE id=?", path.split("/")[2]);
    check(o && (o.uid === u.id || support(u)), "Order not found", 404);
    title = "Order receipt";
    content =
      orders([o], support(u)) + '<a href="/account">All my orders →</a>';
  } else if (path === "/staff") {
    permit(support(u) || inventory(u));
    title = "Store management";
    const edit = (b) =>
      `<details class="panel"><summary>${e(b.title || "Add a book")} ${b.id ? " · " + b.stock + " copies" + (b.active ? "" : " · Archived") : ""}</summary>${form("book", { id: b.id || "", version: b.version }, field("Title", "title", "Book title", b.title) + field("Author", "author", "Author name", b.author) + field("Genre", "genre", "Fiction", b.genre) + field("Description", "description", "Short synopsis", b.description, "area") + field("Price in PKR", "price", "1200", b.price, "number") + field("Stock", "stock", "10", b.stock, "number") + select("active", { 1: "Active", 0: "Archived" }, b.active ?? 1) + `<label>Cover up to 1.5 MB<input type="file" accept="image/png,image/jpeg,image/webp" ${b.id ? "" : "required"}></label><button>Save book</button>`)}</details>`;
    content = inventory(u)
      ? "<h2>Inventory</h2>" +
        edit({}) +
        all("SELECT * FROM books").map(edit).join("")
      : "";
    if (support(u)) {
      const stats = one(
        "SELECT count(*) AS n,coalesce(sum(total),0) AS sales FROM orders WHERE state='Delivered'",
      );
      content +=
        `<h2>Orders</h2><p>Delivered · ${stats.n} orders · ${money(stats.sales)}</p>` +
        orders(all("SELECT * FROM orders ORDER BY id DESC"), true) +
        "<h2>Reported reviews</h2>" +
        all("SELECT * FROM reviews WHERE reported=1")
          .map(
            (r) =>
              `<p>${e(r.body)}</p>` +
              ["remove", "keep"]
                .map((a) => btn(a, { uid: r.uid, id: r.book }, a))
                .join(""),
          )
          .join("");
    }
    if (u.role === "admin")
      content +=
        "<h2>Customers</h2>" +
        all("SELECT * FROM users WHERE email IS NOT NULL AND role='customer'")
          .map(
            (x) =>
              `<div class="row">${e(x.email)}${btn("block", { uid: x.id, blocked: +!x.blocked }, x.blocked ? "Restore" : "Suspend", "outline")}</div>`,
          )
          .join("");
  } else check(false, "Page not found", 404);
  const crumbs = [
    ["Home", "/"],
    ...(book ? [["All books", "/books"]] : []),
    [title, path],
  ];
  const index = !error && (home || book || info || (listing && !q && !sort));
  if (listing && page > 1) title += " · Page " + page;
  const schema = [
    { "@type": "WebSite", name: "Leafquay", url: site + "/" },
    ...(home
      ? []
      : [
          {
            "@type": "BreadcrumbList",
            itemListElement: crumbs.map(([name, url], i) => ({
              "@type": "ListItem",
              position: i + 1,
              name,
              item: site + url,
            })),
          },
        ]),
    ...(product ? [product] : []),
  ];
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${e(title)} · Leafquay</title><meta name="description" content="${e(description)}"><meta name="theme-color" content="#124939"><link rel="preload" href="/serif.woff2" as="font" type="font/woff2" crossorigin><link rel="icon" href="/assets/mark.svg"><link rel="stylesheet" href="/assets/style.css"><script nonce="${nonce}" defer src="/assets/app.js"></script>${index ? `<link rel="canonical" href="${site + path}"><meta property="og:title" content="${e(title)}"><meta property="og:image" content="${site + (book?.cover || "/assets/harbor.webp")}"><script nonce="${nonce}" type="application/ld+json">${JSON.stringify({ "@context": "https://schema.org", "@graph": schema }).replaceAll("<", "\\u003c")}</script>` : '<meta name="robots" content="noindex">'}</head><body>${nav}<main class="${home ? "" : "wrap page"}">${home ? "" : `<div class="crumb">${crumbs.map(([n, l], i) => (i === crumbs.length - 1 ? e(n) : `<a href="${l}">${e(n)}</a>`)).join(" / ")}</div>${book || info || error ? "" : `<h1>${e(title)}</h1>`}`}${content}</main>${footer(logo)}</body></html>`;
}

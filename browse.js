import { all, check } from "./db.js";
export const normalize = (s) =>
  String(s ?? "")
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-|-$/g, "");
export const sorts = {
  "": "Staff picks",
  newest: "Newest first",
  "price-ascending": "Price: low to high",
  "price-descending": "Price: high to low",
  title: "Title A–Z",
};
export function catalogUrl({ genre = "", q = "", sort = "", page = 1 } = {}) {
  const path = (key, value) =>
    value ? "/" + key + "/" + encodeURIComponent(value) : "";
  return (
    "/books" +
    path("genre", normalize(genre)) +
    path("search", normalize(q).slice(0, 100).replace(/-$/, "")) +
    path("sort", Object.hasOwn(sorts, sort) ? sort : "") +
    path("page", page > 1 ? page : "")
  );
}
export function parseCatalog(path, genres) {
  const parts = path.split("/").slice(2);
  const values = {};
  while (parts.length) {
    const key = parts.shift(),
      value = parts.shift();
    check(
      ["genre", "sort", "page", "search"].includes(key) && value,
      "Shelf not found",
      404,
    );
    try {
      values[key] = decodeURIComponent(value);
    } catch {
      check(false, "Shelf not found", 404);
    }
  }
  const genre = genres.find((g) => normalize(g) === values.genre) || "";
  const sort = values.sort || "",
    page = Number(values.page || 1),
    q = (values.search || "").replaceAll("-", " ");
  check(
    Number.isSafeInteger(page) &&
      page > 0 &&
      catalogUrl({ genre, sort, page, q }) === path,
    "Shelf not found",
    404,
  );
  return { genre, sort, page, q };
}
const feature = [
  "napoleon-a-life",
  "beyond-good-and-evil",
  "einstein-his-life-and-universe",
  "hitler-a-biography",
  "the-great-gatsby",
  "pride-and-prejudice",
  "dune",
  "the-hobbit",
  "cosmos",
  "cleopatra-a-life",
  "madame-curie",
  "moby-dick",
  "the-republic",
  "the-raven-and-other-poems",
  "the-martian",
  "the-odyssey",
];
const rank = (b) => {
  const n = feature.indexOf(b.slug);
  return n < 0 ? feature.length + b.id : n;
};
export function browse({ genre = "", q = "", sort = "" }) {
  const words = normalize(q).split("-");
  const rows = all(
    "SELECT * FROM books WHERE active=1 AND (?='' OR genre=?)",
    genre,
    genre,
  ).filter((b) => {
    if (!q) return true;
    const text = normalize(
      [b.title, b.author, b.genre, b.description].join(" "),
    );
    return words.every((word) => text.includes(word));
  });
  const compare =
    {
      newest: (a, b) => b.id - a.id,
      title: (a, b) => a.title.localeCompare(b.title),
      "price-ascending": (a, b) => a.price - b.price,
      "price-descending": (a, b) => b.price - a.price,
    }[sort] || ((a, b) => rank(a) - rank(b));
  return rows.sort(compare);
}

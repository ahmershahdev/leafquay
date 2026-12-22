import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { randomBytes, createHash } from "node:crypto";
export const dir = process.env.DATA_DIR || ".local/store";
mkdirSync(dir, { recursive: true });
export const db = new DatabaseSync(dir + "/store.db");
export const one = (sql, ...args) => db.prepare(sql).get(...args);
export const all = (sql, ...args) => db.prepare(sql).all(...args);
export const run = (sql, ...args) => db.prepare(sql).run(...args);
export const token = () => randomBytes(32).toString("hex");
export const hash = (x) => createHash("sha256").update(x).digest("hex");
export function check(ok, message = "Invalid request", status = 400) {
  if (!ok) throw Object.assign(Error(message), { publicStatus: status });
}
export function transaction(fn) {
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = fn();
    db.exec("COMMIT");
    return result;
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}
db.exec(`PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY,email TEXT UNIQUE,password TEXT,name TEXT DEFAULT '',address TEXT DEFAULT '',role TEXT DEFAULT 'customer',blocked INTEGER DEFAULT 0,rev INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS sessions(id TEXT PRIMARY KEY,uid INTEGER REFERENCES users, csrf TEXT,expires INTEGER);
CREATE TABLE IF NOT EXISTS codes(id TEXT PRIMARY KEY,email TEXT,kind TEXT,uid INTEGER,expires INTEGER);
CREATE TABLE IF NOT EXISTS books(id INTEGER PRIMARY KEY,slug TEXT UNIQUE,title TEXT,author TEXT,genre TEXT,description TEXT,price INTEGER CHECK(price>0),stock INTEGER CHECK(stock>=0),cover TEXT,active INTEGER DEFAULT 1,version INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS items(uid INTEGER REFERENCES users,book INTEGER REFERENCES books,qty INTEGER DEFAULT 0 CHECK(qty BETWEEN 0 AND 20),saved INTEGER DEFAULT 0,PRIMARY KEY(uid,book));
CREATE TABLE IF NOT EXISTS orders(id INTEGER PRIMARY KEY,uid INTEGER REFERENCES users,request TEXT,created TEXT DEFAULT CURRENT_TIMESTAMP,name TEXT,address TEXT,lines TEXT,total INTEGER,discount INTEGER,state TEXT DEFAULT 'Placed',UNIQUE(uid,request));
CREATE TABLE IF NOT EXISTS events(id INTEGER PRIMARY KEY,oid INTEGER REFERENCES orders,state TEXT,created TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS reviews(uid INTEGER REFERENCES users,book INTEGER REFERENCES books,rating INTEGER CHECK(rating BETWEEN 1 AND 5),body TEXT,reported INTEGER DEFAULT 0,PRIMARY KEY(uid,book));
CREATE TABLE IF NOT EXISTS audit(actor INTEGER,action TEXT,target TEXT,created TEXT DEFAULT CURRENT_TIMESTAMP);`);
const books = [
  [
    "The Great Gatsby",
    "F. Scott Fitzgerald",
    "Fiction",
    "Across the bay, a green light burns at the end of a dock. Nick Carraway steps into the parties and private longings of a mysterious Long Island millionaire.",
    1290,
  ],
  [
    "Pride and Prejudice",
    "Jane Austen",
    "Romance",
    "Elizabeth Bennet has a quick wit and little patience for Mr Darcy. A series of letters and unexpected visits puts both their first impressions to the test.",
    1150,
  ],
  [
    "Dune",
    "Frank Herbert",
    "Science fiction",
    "On the desert planet Arrakis, Paul Atreides inherits a struggle over the most valuable resource in the universe.",
    2190,
  ],
  [
    "The Hobbit",
    "J.R.R. Tolkien",
    "Fantasy",
    "Bilbo Baggins has a comfortable home and no desire for adventure. Then a wizard and thirteen dwarves arrive for tea.",
    1690,
  ],
  [
    "The Odyssey",
    "Homer",
    "Classics",
    "A decade after the fall of Troy, Odysseus is still trying to find his way home. In Ithaca, Penelope fights a quieter battle.",
    1450,
  ],
  [
    "Jane Eyre",
    "Charlotte BrontÃ«",
    "Romance",
    "A young governess finds independence and affection at Thornfield Hall, where a secret waits behind a locked door.",
    1190,
  ],
  [
    "Little Women",
    "Louisa May Alcott",
    "Fiction",
    "Four sisters grow up in wartime Massachusetts, sharing plays, rivalries and ambitions for their lives beyond the family home.",
    1350,
  ],
  [
    "Frankenstein",
    "Mary Shelley",
    "Horror",
    "Victor Frankenstein gives life to a creature and then abandons it. Told through letters and competing accounts, their story asks what a creator owes his creation.",
    990,
  ],
  [
    "The Time Machine",
    "H.G. Wells",
    "Science fiction",
    "An inventor travels to a distant future where humanity has split in two. His return depends on finding the machine that brought him there.",
    850,
  ],
  [
    "Dracula",
    "Bram Stoker",
    "Horror",
    "A solicitor visits a remote castle in Transylvania. Back in England, a group of friends piece together the story of a strange new arrival.",
    1250,
  ],
  [
    "The Secret Garden",
    "Frances Hodgson Burnett",
    "Fiction",
    "On the Yorkshire moors, Mary Lennox finds a buried key, a locked garden and an unexpected friendship.",
    980,
  ],
  [
    "Meditations",
    "Marcus Aurelius",
    "Philosophy",
    "Private reflections from a Roman emperor on attention, duty and living with uncertainty. A book to read a few pages at a time.",
    1100,
  ],
];
export const slug = (t) =>
  t
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || "book";
transaction(() => {
  if (!one("SELECT id FROM books"))
    books.forEach(([t, a, g, d, p], i) =>
      run(
        "INSERT INTO books(slug,title,author,genre,description,price,stock,cover) VALUES(?,?,?,?,?,?,?,?)",
        slug(t),
        t,
        a,
        g,
        d,
        p,
        12,
        "/assets/" + (i + 1) + ".webp",
      ),
    );
});
import { editions } from "./catalog.js";
transaction(() => {
  db.exec("CREATE TABLE IF NOT EXISTS migrations(name TEXT PRIMARY KEY)");
  if (!one("SELECT 1 FROM migrations WHERE name='editions'")) {
    for (const b of editions) {
      run(
        "INSERT INTO books(slug,title,author,genre,description,price,stock,cover) VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(slug) DO NOTHING",
        slug(b.title),
        b.title,
        b.author,
        b.genre,
        b.description,
        b.price,
        12,
        b.cover,
      );
    }
    run("INSERT INTO migrations VALUES('editions')");
  }
  if (!all("PRAGMA table_info(orders)").some((c) => c.name === "phone"))
    db.exec("ALTER TABLE orders ADD COLUMN phone TEXT");
});
export const cart = (uid) =>
  all(
    "SELECT b.*,i.qty FROM items i JOIN books b ON b.id=i.book WHERE uid=? AND qty>0 ORDER BY b.id",
    uid,
  );
export const quote = (rows) =>
  hash(
    JSON.stringify(
      rows.map(({ id, qty, price, title, active }) => [
        id,
        qty,
        price,
        title,
        active,
      ]),
    ),
  );
export const subtotal = (rows) => rows.reduce((s, b) => s + b.price * b.qty, 0);
export function checkout(uid, key, signature, name, address, coupon) {
  const prev = one("SELECT id FROM orders WHERE uid=? AND request=?", uid, key);
  if (prev) return prev.id;
  const rows = cart(uid);
  check(
    rows.length && quote(rows) === signature,
    "Your bag or a book changed. Review your bag again.",
    409,
  );
  check(!coupon || coupon === "READ10", "Unknown coupon. Try READ10.");
  const lines = rows.map(({ id, title, price, qty }) => ({
    id,
    title,
    price,
    qty,
  }));
  for (const b of lines)
    check(
      run(
        "UPDATE books SET stock=stock-?,version=version+1 WHERE id=? AND active=1 AND stock>=?",
        b.qty,
        b.id,
        b.qty,
      ).changes,
      "Stock changed. Please update your bag.",
      409,
    );
  const total = subtotal(rows),
    discount = coupon ? Math.floor(total / 10) : 0;
  const id = run(
    "INSERT INTO orders(uid,request,name,address,lines,total,discount) VALUES(?,?,?,?,?,?,?)",
    uid,
    key,
    name,
    address,
    JSON.stringify(lines),
    total - discount,
    discount,
  ).lastInsertRowid;
  run("INSERT INTO events(oid,state) VALUES(?,'Placed')", id);
  run("UPDATE items SET qty=0 WHERE uid=?", uid);
  return id;
}
export const steps = {
  Placed: ["Packed", "Cancelled"],
  Packed: ["Shipped", "Cancelled"],
  Shipped: ["Delivered"],
  Delivered: ["Return requested"],
  "Return requested": ["Returned", "Return declined"],
};
export function transition(user, id, state, from) {
  const order = one("SELECT * FROM orders WHERE id=?", id);
  const staff = ["admin", "support"].includes(user.role);
  check(
    order &&
      (staff ||
        (user.id === order.uid &&
          ["Cancelled", "Return requested"].includes(state))),
    "Access denied",
    403,
  );
  check(
    order.state === from && steps[from]?.includes(state),
    "Order status changed or action unavailable.",
    409,
  );
  if (state === "Return requested")
    check(
      one(
        "SELECT 1 FROM events WHERE oid=? AND state='Delivered' AND created>=datetime('now','-14 days')",
        id,
      ),
      "Return window closed.",
    );
  if (state === "Cancelled" || state === "Returned")
    for (const line of JSON.parse(order.lines))
      run(
        "UPDATE books SET stock=stock+?,version=version+1 WHERE id=?",
        line.qty,
        line.id,
      );
  run("UPDATE orders SET state=? WHERE id=?", state, id);
  run("INSERT INTO events(oid,state) VALUES(?,?)", id, state);
}

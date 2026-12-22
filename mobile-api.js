import { all, one, steps } from "./db.js";
import { inventory, support } from "./actions.js";
import { pages } from "./pages.js";

function receipts(user, staff = false) {
  const orders = staff
    ? all("SELECT * FROM orders ORDER BY id DESC")
    : all("SELECT * FROM orders WHERE uid=? ORDER BY id DESC", user.id);
  const events = staff
    ? all("SELECT * FROM events ORDER BY id DESC")
    : all(
        "SELECT e.* FROM events e JOIN orders o ON e.oid=o.id WHERE o.uid=? ORDER BY e.id DESC",
        user.id,
      );
  const history = new Map();
  for (const event of events) {
    if (!history.has(event.oid)) history.set(event.oid, []);
    history.get(event.oid).push({ state: event.state, created: event.created });
  }
  return orders.map(
    ({ id, name, address, phone, lines, total, discount, state, created }) => ({
      id,
      name,
      address,
      phone,
      lines,
      total,
      discount,
      state,
      created,
      events: history.get(id) || [],
      choices: (steps[state] || []).filter(
        (s) => staff || ["Cancelled", "Return requested"].includes(s),
      ),
    }),
  );
}
export function readerData(user) {
  const reviews = all(
    "SELECT r.uid,r.book,r.rating,r.body,r.reported FROM reviews r JOIN books b ON b.id=r.book WHERE b.active=1",
  );
  const owned = new Set();
  const orders = receipts(user);
  if (user.email)
    for (const order of orders) {
      if (order.state === "Delivered")
        for (const line of JSON.parse(order.lines)) owned.add(line.id);
    }
  for (const r of reviews) if (r.uid === user.id) owned.delete(r.book);
  return {
    orders,
    role: user.role,
    eligible: [...owned],
    reviews: reviews.map(({ book, rating, body, reported, uid }) => ({
      book,
      rating,
      body,
      ...(user.email && uid !== user.id && !reported
        ? { reporterTarget: uid }
        : {}),
    })),
    guides: Object.values(pages).map(([name, heading, lead, sections]) => ({
      name,
      heading,
      lead,
      sections,
    })),
  };
}
export function staffData(user) {
  const data = {};
  if (inventory(user))
    data.inventory = all("SELECT * FROM books ORDER BY title");
  if (support(user)) {
    data.orders = receipts(user, true);
    data.reports = all(
      "SELECT uid,book,body,title FROM reviews JOIN books ON books.id=reviews.book WHERE reported=1",
    );
    data.stats = one(
      "SELECT count(*) AS count,coalesce(sum(total),0) AS sales FROM orders WHERE state='Delivered'",
    );
  }
  if (user.role === "admin")
    data.customers = all(
      "SELECT id,email,blocked FROM users WHERE email IS NOT NULL AND role='customer'",
    );
  return data;
}

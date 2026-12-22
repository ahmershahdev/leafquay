import {
  all,
  one,
  run,
  check,
  token,
  hash,
  slug,
  transaction,
  checkout,
  transition,
  dir,
} from "./db.js";
import { writeFileSync } from "node:fs";
import { Resend } from "resend";
import sharp from "sharp";
export const inventory = (u) => ["stock", "admin"].includes(u.role);
export const support = (u) => ["support", "admin"].includes(u.role);
export const clean = (x, min = 1, max = 100) => {
  check(
    typeof x === "string" && x.trim().length >= min && x.trim().length <= max,
    "Check the required fields and their lengths.",
  );
  return x.trim();
};
const int = (x, min = 1, max = 2147483647) => {
  if (Number.isSafeInteger(x)) x = String(x);
  check(
    /^\d+$/.test(clean(x, 1, 10)) && +x >= min && +x <= max,
    "Enter a valid whole number.",
  );
  return +x;
};
export const permit = (ok) => check(ok, "Access denied", 403);
export function session(uid) {
  const key = token();
  run(
    "INSERT INTO sessions VALUES(?,?,?,?)",
    hash(key),
    uid,
    token(),
    Date.now() + 604800000,
  );
  return key;
}
export function current(key) {
  return one(
    "SELECT u.id,u.name,u.address,u.email,u.role,u.rev,u.blocked,s.csrf FROM sessions s JOIN users u ON s.uid=u.id WHERE s.id=? AND expires>?",
    hash(key),
    Date.now(),
  );
}
export async function prepareCover(user, b) {
  permit(inventory(user));
  check(
    /^data:image\/(png|jpeg|webp);base64,/.test(b.image),
    "Choose a PNG, JPEG or WebP.",
  );
  const data = Buffer.from(b.image.split(",")[1], "base64");
  check(data.length <= 1500000, "Cover exceeds 1.5 MB");
  try {
    const img = sharp(data, { limitInputPixels: 12000000, failOn: "warning" });
    const meta = await img.metadata();
    check(["png", "jpeg", "webp"].includes(meta.format) && !meta.pages);
    const bytes = await img.rotate().resize(480, 640).webp().toBuffer();
    return [hash(bytes) + ".webp", bytes];
  } catch {
    check(false, "Invalid cover image.");
  }
}
const resend = process.env.RESEND_API_KEY
  ? new Resend(process.env.RESEND_API_KEY)
  : null;
export async function sendCode(key, b) {
  const u = current(key);
  permit(u && !u.blocked && u.csrf === b.csrf);
  const email = clean(b.email, 5, 240).toLowerCase();
  check(
    /^[a-z0-9._+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(email),
    "Enter a valid email.",
  );
  const code = token().slice(0, 12);
  const id = hash(code + key);
  transaction(() => {
    run("DELETE FROM codes WHERE uid=? OR expires<=?", u.id, Date.now());
    run(
      "INSERT INTO codes VALUES(?,?,?,?,?)",
      id,
      email,
      u.email ? "change" : "login",
      u.id,
      Date.now() + 600000,
    );
  });
  try {
    if (resend && process.env.MAIL_FROM) {
      const { error } = await resend.emails.send(
        {
          from: process.env.MAIL_FROM,
          to: email,
          subject: "Leafquay verification",
          text:
            "Your one-time code is " + code + ". It expires in ten minutes.",
        },
        { idempotencyKey: id },
      );
      if (error) throw Error();
    } else if (!resend && process.env.NODE_ENV !== "production")
      writeFileSync(
        dir + "/mail-" + u.id + ".txt",
        email + "\n" + code + "\n",
        { mode: 0o600 },
      );
    else throw Error();
  } catch {
    run("DELETE FROM codes WHERE id=?", id);
    check(false, "Email delivery unavailable. Please try later.", 503);
  }
  return { path: b.next === "/checkout" ? "/verify/checkout" : "/verify" };
}
export function action(key, b, cover) {
  return transaction(() => {
    const u = current(key);
    permit(u && !u.blocked && u.csrf === b.csrf);
    const uid = u.id;
    const account = () => permit(u.email);
    const audit = (target) =>
      run(
        "INSERT INTO audit(actor,action,target) VALUES(?,?,?)",
        uid,
        b.action,
        String(target),
      );
    const change = () =>
      check(
        run(
          "UPDATE users SET rev=rev+1 WHERE id=? AND rev=?",
          uid,
          int(b.rev, 0),
        ).changes,
        "Another tab made changes. Refresh to continue.",
        409,
      );
    switch (b.action) {
      case "signout":
        run("DELETE FROM sessions WHERE id=?", hash(key));
        return { path: "/", key: "" };
      case "verify": {
        const c = one(
          "SELECT * FROM codes WHERE id=? AND uid=? AND expires>?",
          hash(clean(b.code) + key),
          uid,
          Date.now(),
        );
        check(c, "Incorrect or expired code.");
        let dest = uid;
        const existing = one(
          "SELECT id,blocked FROM users WHERE email=?",
          c.email,
        );
        if (u.email) {
          check(c.kind === "change" && !existing, "Email unavailable.");
          run("DELETE FROM sessions WHERE uid=?", uid);
        } else if (existing) {
          permit(!existing.blocked);
          dest = existing.id;
          run(
            "INSERT INTO items SELECT ?,book,qty,saved FROM items WHERE uid=? ON CONFLICT(uid,book) DO UPDATE SET qty=min(20,qty+excluded.qty),saved=max(saved,excluded.saved)",
            dest,
            uid,
          );
          run("UPDATE orders SET uid=? WHERE uid=?", dest, uid);
          run("DELETE FROM items WHERE uid=?", uid);
        }
        run("UPDATE users SET email=?,rev=rev+1 WHERE id=?", c.email, dest);
        run("DELETE FROM codes WHERE uid=?", uid);
        run("DELETE FROM sessions WHERE id=?", hash(key));
        return {
          path: b.next === "/checkout" ? "/checkout" : "/account",
          key: session(dest),
        };
      }
      case "profile":
        account();
        change();
        run(
          "UPDATE users SET name=?,address=? WHERE id=?",
          clean(b.name),
          clean(b.address, 0, 400),
          uid,
        );
        return { path: "/account" };
      case "add":
      case "qty":
      case "save": {
        change();
        const id = int(b.id),
          item = one("SELECT * FROM items WHERE uid=? AND book=?", uid, id);
        const book = one("SELECT * FROM books WHERE id=?", id);
        const save = b.action === "save",
          qty =
            b.action === "add"
              ? (item?.qty || 0) + 1
              : save
                ? item?.qty || 0
                : int(b.qty, 0, 20);
        const saved = save ? int(b.saved, 0, 1) : item?.saved || 0;
        check(
          book && (book.active || (!save && !qty) || (save && !saved)),
          "Book unavailable.",
        );
        check(
          save || qty <= Math.min(20, book.stock),
          "Not enough stock or bag limit reached.",
          409,
        );
        run(
          "INSERT OR REPLACE INTO items VALUES(?,?,?,?)",
          uid,
          id,
          qty,
          saved,
        );
        return {};
      }
      case "checkout": {
        check(u.email, "Verify your email before checkout.", 403);
        const phone = clean(b.phone, 11, 22)
          .replace(/[\s()-]/g, "")
          .replace(/^03/, "+923");
        check(
          /^\+923\d{9}$/.test(phone),
          "Enter a Pakistani mobile number, such as 0300 1234567.",
        );
        const id = checkout(
          uid,
          clean(b.key, 32),
          b.quote,
          clean(b.name, 2),
          clean(b.address, 10, 400),
          clean(b.coupon ?? "", 0, 30).toUpperCase(),
        );
        run(
          "UPDATE orders SET phone=? WHERE id=? AND phone IS NULL",
          phone,
          id,
        );
        run("UPDATE users SET rev=rev+1 WHERE id=?", uid);
        return { path: "/orders/" + id };
      }
      case "stage":
        transition(u, int(b.id), clean(b.state), clean(b.from));
        audit(b.id);
        return {};
      case "review": {
        account();
        const id = int(b.id);
        permit(
          one(
            "SELECT 1 FROM orders,json_each(lines) line WHERE uid=? AND state='Delivered' AND json_extract(line.value,'$.id')=?",
            uid,
            id,
          ),
        );
        check(
          run(
            "INSERT OR IGNORE INTO reviews(uid,book,rating,body) VALUES(?,?,?,?)",
            uid,
            id,
            int(b.rating, 1, 5),
            clean(b.body, 3, 600),
          ).changes,
          "Already reviewed.",
        );
        return {};
      }
      case "report":
        account();
        run(
          "UPDATE reviews SET reported=1 WHERE uid=? AND book=?",
          int(b.uid),
          int(b.id),
        );
        return {};
      case "remove":
      case "keep":
        permit(support(u));
        run(
          b.action === "remove"
            ? "DELETE FROM reviews WHERE uid=? AND book=?"
            : "UPDATE reviews SET reported=0 WHERE uid=? AND book=?",
          int(b.uid),
          int(b.id),
        );
        audit(b.id);
        return {};
      case "block":
        permit(u.role === "admin");
        check(
          run(
            "UPDATE users SET blocked=? WHERE id=? AND role='customer'",
            int(b.blocked, 0, 1),
            int(b.uid),
          ).changes,
        );
        run("DELETE FROM sessions WHERE uid=?", int(b.uid));
        audit(b.uid);
        return {};
      case "book": {
        permit(inventory(u));
        const fields = [
          clean(b.title),
          clean(b.author),
          clean(b.genre, 1, 40),
          clean(b.description, 10, 1400),
          int(b.price, 1, 1000000),
          int(b.stock, 0, 100000),
        ];
        const image = cover ? "/covers/" + cover[0] : null;
        if (b.id)
          check(
            run(
              "UPDATE books SET title=?,author=?,genre=?,description=?,price=?,stock=?,active=?,cover=coalesce(?,cover),version=version+1 WHERE id=? AND version=?",
              ...fields,
              int(b.active, 0, 1),
              image,
              int(b.id),
              int(b.version, 0),
            ).changes,
            "Inventory changed. Reload before saving.",
            409,
          );
        else {
          check(image, "Select a cover.");
          run(
            "INSERT INTO books(title,author,genre,description,price,stock,cover,slug) VALUES(?,?,?,?,?,?,?,?)",
            ...fields,
            image,
            slug(fields[0]) + "-" + token().slice(0, 6),
          );
        }
        if (cover) writeFileSync(dir + "/" + cover[0], cover[1]);
        audit(b.id || fields[0]);
        return { path: "/staff" };
      }
      default:
        check(false);
    }
  });
}

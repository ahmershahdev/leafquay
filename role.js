import { run } from "./db.js";
const [email, role] = process.argv.slice(2);
if (!["customer", "admin", "stock", "support"].includes(role) || !email)
  throw Error("Use npm run role -- email admin|stock|support|customer");
if (
  !run("UPDATE users SET role=? WHERE email=?", role, email.toLowerCase())
    .changes
)
  throw Error("Sign in first");
console.log("Role updated");

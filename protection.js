import { randomInt, createHmac } from "node:crypto";
import { check, token } from "./db.js";
const secret = token();
const env = process.env;
export const version = env.RECAPTCHA_VERSION || "2";
export const siteKey = env.RECAPTCHA_SITE_KEY || "";
const live =
  env.NODE_ENV === "production" || siteKey || env.RECAPTCHA_SECRET_KEY;
const sign = (csrf, value) =>
  createHmac("sha256", secret)
    .update(csrf + value)
    .digest("hex");
export function challenge(csrf) {
  if (live) return { siteKey, version };
  const a = randomInt(2, 15),
    b = randomInt(2, 9),
    expires = Date.now() + 600000;
  const proof = expires + "." + sign(csrf, expires + ":" + (a + b));
  return { question: a + " + " + b, proof };
}
export function protection(csrf, action) {
  const info = challenge(csrf);
  const trap =
    '<label class="honey" aria-hidden="true">Leave blank<input tabindex="-1" autocomplete="off" name="website"></label>';
  if (!live)
    return (
      trap +
      `<input type="hidden" name="proof" value="${info.proof}"><label class="security-check">Security check · ${info.question} =<input inputmode="numeric" name="solution" placeholder="Answer" required autocomplete="off"></label>`
    );
  if (
    !/^[\w-]+$/.test(siteKey) ||
    !["2", "3"].includes(version) ||
    !env.RECAPTCHA_SECRET_KEY
  )
    return '<p role="alert">Security verification is unavailable.</p>';
  return (
    trap +
    `<div class="captcha" data-site="${siteKey}" data-version="${version}" data-action="${action}"></div>`
  );
}
export async function validateChallenge(csrf, b) {
  check(!b.website, "Unable to accept submission.", 403);
  if (!live) {
    const [time, signature] = String(b.proof).split(".");
    check(
      Number(time) > Date.now() &&
        signature === sign(csrf, time + ":" + String(b.solution).trim()),
      "Check the sum or refresh for a new challenge.",
      403,
    );
    return;
  }
  check(
    siteKey && env.RECAPTCHA_SECRET_KEY && ["2", "3"].includes(version),
    "Security verification unavailable.",
    503,
  );
  check(
    typeof b.captcha === "string" &&
      b.captcha.length > 0 &&
      b.captcha.length < 8192,
    "Complete the security check.",
    403,
  );
  let result;
  try {
    const r = await fetch("https://www.google.com/recaptcha/api/siteverify", {
      method: "POST",
      body: new URLSearchParams({
        secret: env.RECAPTCHA_SECRET_KEY,
        response: b.captcha,
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (!r.ok) throw Error();
    result = await r.json();
  } catch {
    check(false, "Security check unavailable. Try again.", 503);
  }
  const hosts =
    env.NODE_ENV === "production"
      ? ["leafquay.ahmershah.dev"]
      : ["localhost", "127.0.0.1"];
  check(
    result?.success === true &&
      hosts.includes(result.hostname) &&
      (version === "2" ||
        (result.action === b.action &&
          typeof result.score === "number" &&
          result.score >= 0.5)),
    "Security check failed. Try again.",
    403,
  );
}

# Leafquay runtime

Run `npm ci` and `npm start` with Node.js 22.19 or later. Open http://127.0.0.1:3000. The web storefront and Flutter client use the same local service. No cloud account or payment credentials are required.

```mermaid
flowchart LR
 Browser -->|HTML forms and JSON| Express
 Flutter -->|session and JSON| Express
 Express -->|validated operations| SQLite
 Express -->|decoded WebP only| Covers
 Express -->|one-time codes| Mailbox
```

## Data and permissions

The server creates the schema and catalog from db.js. Users own items keyed by user and book, orders with immutable line snapshots, and one review per delivered title. Events reference their order. Sessions store hashed identifiers, a CSRF secret and a seven-day expiry. Verified users sign in with single-use codes. Guest bag items and saved titles follow the session into the account. Sign in before clearing cookies to retain guest data.

Stock staff edit catalog metadata, covers and stock. Support staff handle delivery, returns and reported reviews. Administrators have both sets of permissions and can suspend customer accounts. Role assignment is restricted to the local CLI. Use a separate staff account for demos. Staff screens live at /staff.

POST /action accepts form fields or JSON. The browser supplies the CSRF field and a permitted origin. Native requests use JSON, the session token, a client header and CSRF field. GET /api/store returns the current shopper's state. Only send to the configured store over HTTPS outside local development.

## Consistency and caching

SQLite uses WAL, foreign keys and immediate transactions. A user revision protects competing bag edits. Checkout compares a server-derived quote against current items and prices, then conditionally decrements each stock count. A unique request per buyer deduplicates retries. Order transitions validate the prior state before restocking. Inventory writes compare versions including purchases and returns.

HTML and API responses are private and no-store. Script nonces change on every response. Static files revalidate with the origin. Uploaded covers have content-based URLs. The sitemap and full catalog guide read active books on request. Reloading a page restored from browser history refreshes the current session. Only public responses can be compressed.

## Operating limits

- Keep the data directory outside all public roots. Stop the service before copying the entire directory for a consistent local backup. Protect the backup like the live store. Local demo mail files contain codes and addresses. Delete them after testing.
- Production mode requires an HTTPS proxy at the configured canonical host. Set TRUST_LOOPBACK only if a trusted loopback proxy overwrites forwarded client and protocol headers. Avoid real personal data in this demo.
- Throttles are per IP and per shopper in one Node process. Multiple instances require shared limits and a shared transactional store. Guest records, expired mail and orphaned images need retention housekeeping for long-running use.
- Uploads are staff-only, size and pixel limited, decoded in memory and re-encoded as WebP before publication. There is no external malware scanner. Keep the server private until upload isolation, scanning, backup restore, logging and deployment configuration are independently verified.
- The integration suite covers five and ten competing shoppers, duplicate orders, stale writes, access denial, throttling, delivery, review and return flows. See [measured results](QUALITY.md) for coverage and load tests. Accessibility and platform testing have separate limits.

## Verification configuration

Use the untracked .env file for configuration and restart the server. Set RESEND_API_KEY and MAIL_FROM to a Resend key and a sender from a verified domain. Set RECAPTCHA_SITE_KEY and RECAPTCHA_SECRET_KEY to a matching Google key pair registered for leafquay.ahmershah.dev. Select RECAPTCHA_VERSION=2 for the checkbox or 3 for score-based checks. Version 3 verifies the exact action and requires a score of at least 0.5. Only the public site key is included in HTML. Requests to issue a code or place an order must pass server verification. Checkout also requires an authenticated email and a valid Pakistani mobile format. There is no SMS verification.

With no keys outside production, development uses an arithmetic challenge and local mailbox. This challenge is a test fixture. Production rejects unconfigured verification. Native checkout currently supports the local challenge. Use the web store for Google verification. No real email or Google verification was exercised in the local tests.

## Design references

The open book doubles as a sprouting leaf with a rising sun. Newsreader and DM Sans are served locally through Fontsource. Icons use Lucide. The coastal illustration and cover concepts were generated for this demo. They do not represent published editions. The design prioritizes the book covers, keeps the shopping controls visible and collapses the search field to a separate row on narrow screens. See [Awwwards mobile image strategy](https://www.awwwards.com/brainfood-mobile-performance-vol3.pdf#page=32) and [OWASP CSRF guidance](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html).

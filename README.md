<p align="center"><img src="public/mark.svg" alt="Leafquay open book and leaf emblem" width="88"></p>
<h1 align="center">Leafquay</h1>
<p align="center"><strong>An independent bookstore for web and mobile</strong></p>
<p align="center"><a href="#run-locally">Quick start</a> · <a href="https://github.com/ahmershahdev/leafquay/wiki">Wiki</a> · <a href="docs/QUALITY.md">Test results</a> · <a href="https://github.com/ahmershahdev/leafquay/releases">Releases</a></p>

Leafquay lets readers in Pakistan browse **64 books across 15 genres**, save titles, place a simulated cash-on-delivery order and follow it through delivery or return. Staff manage stock, orders and reported reviews from the same catalog.

<table>
<tr>
<td width="50%"><a href="docs/screenshots/storefront.jpg"><img src="docs/screenshots/storefront.jpg" alt="Home page with lighthouse artwork and staff picks" width="100%"></a><br><strong>Storefront</strong> · Staff picks and discovery</td>
<td width="50%"><a href="docs/screenshots/catalog.jpg"><img src="docs/screenshots/catalog.jpg" alt="Catalog grid with genre and sorting controls" width="100%"></a><br><strong>Catalog</strong> · Filter and compare books</td>
</tr>
<tr>
<td width="50%"><a href="docs/screenshots/detail.jpg"><img src="docs/screenshots/detail.jpg" alt="Dune book details with price and stock" width="100%"></a><br><strong>Book details</strong> · Availability and reviews</td>
<td width="50%"><a href="docs/screenshots/bag.jpg"><img src="docs/screenshots/bag.jpg" alt="Bag with two selected titles and total in rupees" width="100%"></a><br><strong>Shopping bag</strong> · Quantities and subtotal</td>
</tr>
</table>

[Mobile website](docs/phone.jpg) · [Flutter client](mobile/README.md) · [Design notes](docs/DESIGN.md)

## Portfolio and walkthrough

These portfolio pages are prepared locally. The links will become available when the portfolio is published.

| Resource | What it covers |
| --- | --- |
| [Leafquay project page](https://ahmershah.dev/projects/leafquay) | Screenshots, architecture and local verification results |
| [Narrated walkthrough](https://ahmershah.dev/projects/leafquay/walkthrough-720.mp4) · 2 min 10 sec | Follow two copies of Dune from search to the receipt and updated stock. [English captions](https://ahmershah.dev/projects/leafquay/walkthrough.vtt) |
| [When Two Readers Buy the Last Book in Leafquay](https://ahmershah.dev/blogs/leafquay-when-two-readers-buy-the-last-book) · 7 min | How stock checks, request keys and transactions handle competing purchases |
| [Leafquay case study](https://ahmershah.dev/blogs/leafquay-case-study-designing-a-bookstore-that-recovers) · 7 min | What broke during checkout and testing, what changed and what still needs a device test |

## Run locally

Use Node.js 22.19 or later with npm. From the repository root run

```sh
npm ci
npm start
```

Open [the local bookstore](http://127.0.0.1:3000). The server creates its SQLite database in `.local/store`. **No Resend or Google account is needed for local use.**

1. Find *Dune*, save it and add two copies. The bag count changes while the book stays open.
2. At checkout, use a fictional email address. Solve the arithmetic question and read the one-time code in the mailbox file named on the verification screen.
3. Enter synthetic delivery details and apply `READ10`. At the seed price of Rs. 2,190 each, the two books total Rs. 3,942 after the discount. No charge or shipment occurs.
4. In a separate browser profile, sign in as `staff@example.test`. Run `npm run role -- staff@example.test admin` locally and refresh to manage the order.

For a phone-sized Chrome preview, keep the server running and use `npm run preview:mobile`. The [Flutter setup guide](mobile/README.md) covers Android and iOS source builds. Native packages and device testing remain outside this release.

## Stack

| Layer | Implementation |
| --- | --- |
| Web | Server-rendered HTML, CSS, JavaScript, Newsreader, DM Sans and Lucide |
| Mobile | Flutter, Dart, secure storage and file selection |
| Service | Node.js, Express 5, SQLite with WAL transactions and Sharp for WebP covers |
| Verification | Local mailbox and arithmetic challenge, optional Resend and Google reCAPTCHA for web |
| Testing | Node test runner, Chrome through Playwright, axe-core, V8 and Flutter LCOV |

## Architecture

The browser and Flutter client share one order service. The browser renders HTML on the server, then uses JavaScript for search suggestions and bag updates. Flutter reads JSON and uses the same mutation endpoint as the storefront.

~~~mermaid
flowchart LR
  Web["Browser"] -->|HTML and JSON| API["Express"]
  App["Flutter"] -->|JSON| API
  API --> Guard["Session, CSRF and role checks"]
  Guard --> Ops["Catalog and order operations"]
  Ops --> DB[("SQLite")]
  Ops --> Media["WebP covers"]
  Guard --> Local["Local code mailbox"]
  Guard -. optional .-> Providers["Resend and reCAPTCHA"]
~~~

### Entity relationships

~~~mermaid
erDiagram
    USERS ||--o{ SESSIONS : authenticates
    USERS ||--o{ CODES : requests
    USERS ||--o{ ITEMS : keeps
    BOOKS ||--o{ ITEMS : references
    USERS ||--o{ ORDERS : places
    ORDERS ||--|{ EVENTS : records
    USERS ||--o{ REVIEWS : writes
    BOOKS ||--o{ REVIEWS : receives
    USERS ||--o{ AUDIT : performs
    USERS {
        int id PK
        string email UK
        string role
        int rev
        int blocked
    }
    BOOKS {
        int id PK
        string slug UK
        int stock
        int price
        int version
    }
    ITEMS {
        int uid PK,FK
        int book PK,FK
        int qty
        int saved
    }
    ORDERS {
        int id PK
        int uid FK
        string request
        string lines
        int total
        string state
    }
    EVENTS {
        int id PK
        int oid FK
        string state
        string created
    }
    REVIEWS {
        int uid PK,FK
        int book PK,FK
        int rating
        int reported
    }
~~~

The diagram shows selected fields and logical associations. A single item row holds the saved flag and bag quantity independently. Each order keeps a JSON snapshot of the purchased lines, preserving the title and price that appeared at checkout. A unique buyer and request pair prevents duplicate orders.



[Checkout sequence and source map](docs/ARCHITECTURE.md) · [Runtime configuration](docs/RUNTIME.md)

## Security and discovery

- **Access**. The server checks sessions, CSRF tokens, request origin or mobile headers, ownership and role permissions. It uses nonce-based CSP, parameterized SQL, rate limits and staff-only image processing. [Security model](docs/SECURITY-ENGINEERING.md)
- **Ordering**. Checkout validates the current quote and available stock in one transaction. Replaying the same request cannot create a second order. [Order lifecycle](docs/PROJECT-REPORT.md)
- **Search**. Public pages use canonical URLs, Open Graph metadata and JSON-LD. The sitemap, robots rules and catalog summaries follow the current catalog. The configured domain is a metadata target. This release runs locally. [SEO and indexing](docs/SEO.md)

## Verification

The local v1.0.0 run passed **16 web and service checks and 13 Flutter tests**. The measured application lines and branches reached 100% in both suites. The [verification record](docs/QUALITY.md) explains the scope, including simulated device storage and provider responses.

```sh
npm test
npm run coverage -- --strict
node --test tests/load.js
```

The coverage run requires Google Chrome. Run the Flutter suite separately from `mobile` with `flutter pub get` and `flutter test --coverage --branch-coverage --concurrency=1`. Then run `node scripts/mobile-coverage.js --strict` from the repository root.

## Project resources

Aptech DISM / ACCP · Semester 5 · ADSE-I · [Academic report](docs/PROJECT-REPORT.md) · [Offline diagrams and report](docs/Leafquay-report.html) · [Presentation](docs/Leafquay.pptx)

[Distribution guide](docs/PACKAGE.md) · [Roadmap](docs/ROADMAP.md) · [Contributing](CONTRIBUTING.md) · [Security policy](SECURITY.md) · [Apache 2.0](LICENSE)

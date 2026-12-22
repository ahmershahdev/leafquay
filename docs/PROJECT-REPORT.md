# Leafquay bookstore
## Semester 5 software project report

Aptech DISM, ADSE-I. Local demonstration edition, December 2026.

![Storefront with the harbor illustration and staff selections](storefront.jpg)

## 1. Problem and scope

A reader can save a book on one device and buy it on another. While the book is in a bag, another reader may buy the last copy or a stock operator may change its price. The shop needs to keep its promise to the buyer without creating two orders for one copy. Staff also need a record of which books shipped and which returned to stock.

Leafquay implements an independent bookstore with a web storefront and a Flutter client. Both use the same local Express service. The initial collection contains 64 paperbacks in 15 genres. Prices are illustrative whole Pakistani rupees. The project simulates cash on delivery within Pakistan. There is no banking or courier connection. All assessment cases use synthetic identities and addresses.

The requirements below derive from the repository roadmap. Faculty approval and the campus marking rubric have not been supplied. The implemented database is SQLite. The original cloud design remains a proposal.

## 2. Requirements and acceptance evidence

| ID | Requirement | Observable result | Evidence |
|---|---|---|---|
| F1 | Browse by genre, author or title | Each active book appears once across four initial catalog pages. A search for Einstein finds the biography. | tests/store.test.js |
| F2 | Save titles and change bag quantities | Adding twice keeps the book open and updates the badge. A stale revision fails. | tests/store.test.js |
| F3 | Verify an email and edit a profile | A valid code works once. Changing the email requires a new code. | tests/quality.test.js |
| F4 | Check out with a verified email and a valid mobile format | Invalid numbers and changed quotes fail. READ10 discounts the order by ten percent rounded down. | tests/store.test.js |
| F5 | Reserve inventory once | Concurrent attempts cannot oversell. Replaying a successful request returns the same receipt. | tests/quality.test.js and tests/store.test.js |
| F6 | Fulfil and return orders | An order records each transition. A cancellation or accepted return restores stock once. | tests/store.test.js |
| F7 | Limit written reviews to buyers | A delivered buyer can submit one review. Support staff examine reported content. | tests/quality.test.js |
| F8 | Separate staff responsibilities | Stock staff cannot access customer orders. Support staff cannot save books. Only administrators control suspension. | tests/quality.test.js |
| F9 | Share a mobile account with the storefront | The native client signs in with the same email and receives account data and receipts from the server. | mobile/lib and mobile/test |
| Q1 | Protect sessions and private records | Private responses are not cached. The server checks session, origin or mobile request type, CSRF and record ownership. | server.js and authorization tests |
| Q2 | Make common tasks accessible | Search accepts keyboard selection. The catalog reflows on narrow screens and respects reduced motion. | tests/quality.test.js |
| Q3 | Recover from lost connectivity | The mobile store retains a local snapshot. Users reconnect and refresh before checkout. | mobile/lib/store.dart |

## 3. System architecture

The service listens on loopback. A browser receives server-rendered HTML and JavaScript. Flutter uses the JSON interface. Each client maintains an independent session. The service links both to the same verified account when they use the same email.

### Data flow diagram

~~~mermaid
flowchart LR
  C[Reader] -->|Browse and submit| W[Web or Flutter]
  S[Staff] -->|Authorized changes| W
  W -->|Cookie and form or JSON| A[Express routes]
  A -->|Check request| V[Session and verification]
  V -->|Send code| M[Development mailbox]
  V -->|Authorized action| B[Store operations]
  B <-->|Transaction| D[(SQLite)]
  B -->|Validated image| F[(WebP covers)]
  B -->|Receipt or error| A
  A -->|HTML or JSON| W
~~~

### Use cases and permissions

~~~mermaid
flowchart LR
  G[Guest] --> Browse([Browse and save])
  R[Verified reader] --> Browse
  R --> Buy([Place order and view receipts])
  R --> Review([Review delivered books])
  I[Stock operator] --> Inventory([Maintain catalog and stock])
  H[Support agent] --> Fulfil([Advance orders and moderate reviews])
  A[Administrator] --> Inventory
  A --> Fulfil
  A --> Suspend([Suspend or restore customer access])
~~~

### Entity relationships

~~~mermaid
erDiagram
  USERS ||--o{ SESSIONS : authenticates
  USERS ||--o{ CODES : requests
  USERS ||--o{ ITEMS : owns
  BOOKS ||--o{ ITEMS : appears_in
  USERS ||--o{ ORDERS : places
  ORDERS ||--|{ EVENTS : records
  USERS ||--o{ REVIEWS : writes
  BOOKS ||--o{ REVIEWS : receives
  USERS ||--o{ AUDIT : acts
~~~

Order lines are a JSON snapshot within each order. Each line records the original book ID, title, quantity and price. A later edit to a title does not change an old receipt.

### Data dictionary

| Table | Identifier | Purpose and key constraints |
|---|---|---|
| users | id | Unique normalized email for signed-in readers, profile, delivery address, role, suspension flag and edit revision. Guests start without an email. |
| sessions | id | Hash of a random cookie, user reference, CSRF value and expiration time. |
| codes | id | Hashed verification code bound to the requesting session, email, purpose and expiration. |
| books | id | Unique slug, title, author, description, genre, positive price, nonnegative stock, cover, visibility and version. |
| items | uid and book | One row per reader and book. Saved flag is independent of the quantity from 0 to 20. |
| orders | id | Unique buyer and request pair, name, address, phone, line snapshot, total, discount, stage and creation time. |
| events | id | Order reference, new state and UTC timestamp. |
| reviews | uid and book | Rating from 1 to 5, comment and moderation flag. |
| audit | actor, action, target and time | Record of sensitive staff and order actions. SQLite supplies an implicit row ID. |
| migrations | name | Records one-time schema and catalog updates. |

## 4. Transaction design

### Checkout sequence

~~~mermaid
sequenceDiagram
  actor Reader
  participant App
  participant Server
  participant DB as SQLite
  Reader->>App: Confirm bag and address
  App->>Server: Request key, quote, challenge and contact details
  Server->>Server: Verify identity and request
  Server->>DB: Begin immediate transaction
  alt Existing request from same buyer
    DB-->>Server: Existing order ID
  else New request
    Server->>DB: Read bag and compare current quote
    Server->>DB: Decrease stock when sufficient
    alt Any unavailable line or changed quote
      Server->>DB: Roll back all writes
      Server-->>App: Conflict and review instructions
    else Every line reserved
      Server->>DB: Store receipt and event, clear bag
    end
  end
  opt Successful transaction
    Server->>DB: Commit
    Server-->>App: Receipt reference
  end
~~~

For two copies of Dune at Rs. 2,190, the subtotal is Rs. 4,380. READ10 deducts Rs. 438. The receipt total is Rs. 3,942. If the second line of a multi-book order is unavailable, a rollback restores any stock reserved for the first line.

### Order state diagram

~~~mermaid
stateDiagram-v2
  [*] --> Placed
  Placed --> Packed
  Placed --> Cancelled
  Packed --> Cancelled
  Packed --> Shipped
  Shipped --> Delivered
  Delivered --> Requested: Within 14 days
  Requested --> Returned: Support accepts
  Requested --> Declined: Support declines
  Cancelled --> [*]
  Returned --> [*]
  Declined --> [*]
~~~

## 5. Quality, security and operations

The service uses bound SQL parameters, validates state changes, limits request rates and generates a fresh script nonce for HTML. An inventory edit includes the stored version. Checkout increments it so an older staff form cannot overwrite a sale. The server decodes uploaded images, limits dimensions and stores a re-encoded WebP. The project has no malware scanning service.

The development mailbox stores short-lived codes as local files. They are for test identities only. An arithmetic question exercises the form flow without external keys. Separate tests simulate provider responses. The mobile client uses secure storage for session and cache data. A platform test remains necessary to verify the actual Android key store or iOS keychain.

Use the [verification record](QUALITY.md) for measurements and limitations. Automated scans cannot establish full accessibility. Manual review should include screen reader order, focus after dialogs, text scaling, contrast over the harbor artwork and operation without a pointer. The stress figures apply to this local machine and a short burst.

## 6. Demonstration script

1. From a clean checkout run `npm ci` followed by `npm start`. Open http://127.0.0.1:3000. Keep the service running during the demonstration.
2. Search for Dune. Save it and add it twice. Verify that the book stays open. Go to the bag and check the quantity.
3. Use a synthetic address such as reader@example.test. Solve the local check and open the indicated mail file under .local/store. Enter the code, sample address and a fictional mobile number. Apply READ10 and compare the receipt to the calculation above.
4. In a separate browser profile verify staff@example.test. Run `npm run role -- staff@example.test admin` and refresh that profile. Advance the order from placed to delivered.
5. In the reader session view the timeline, write a review, then request a return. Accept the return as staff and compare stock against the opening count.
6. Show the automated run and the coverage summary. Explain why the order snapshot and the conditional stock update solve different problems.

## 7. Handover and limitations

The [runtime guide](RUNTIME.md) describes configuration and private data handling. The [mobile guide](../mobile/README.md) covers the client. Keep .local and environment files out of submission archives. Stop the service before copying its database folder for a backup. Restore a copy in a separate DATA_DIR and compare order totals and book counts before replacing any active data.

This report describes the working local build. A signed distribution package, a device test report, live external service results and a faculty assessment are outside this evidence.

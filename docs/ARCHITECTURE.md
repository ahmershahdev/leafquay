# Architecture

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

## Entity relationships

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

## Checkout

~~~mermaid
sequenceDiagram
    participant C as Client
    participant S as Express
    participant D as SQLite
    C->>S: Submit quote, request key and delivery details
    S->>S: Check identity, CSRF and challenge
    S->>D: Begin immediate transaction
    alt Request already completed
        D-->>S: Previous order
    else Price or stock changed
        S->>D: Roll back
        S-->>C: Conflict and refresh
    else Valid purchase
        S->>D: Decrement stock and save receipt
        S->>D: Record event and clear bag
    end
    opt Successful request
        S->>D: Commit
        S-->>C: Order reference
    end
~~~

## Code map

| Responsibility | Source |
| --- | --- |
| HTTP routes, security headers and limits | `server.js` |
| Schema, migrations and transactions | `db.js` |
| Catalog, filtering and clean paths | `catalog.js`, `browse.js` |
| HTML and guides | `views.js`, `pages.js` |
| Session and business rules | `actions.js`, `protection.js` |
| Reader and staff JSON | `mobile-api.js` |
| Flutter screens and HTTP client | `mobile/lib` |

## Data and recovery

The app runs as a single process with SQLite in WAL mode. Staff inventory edits require a matching version. A stale edit or a changed quote requires a refresh. Stop the service before copying the data directory. Restore into a separate directory, start with that directory as `DATA_DIR` and verify receipts, stock and uploaded covers before replacing live data.

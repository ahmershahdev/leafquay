# Proposed architecture and logical ERD

Book discovery, wishlists, shopping cart, sandbox checkout and orders, user profiles, reviews, admin catalog and delivery management.

Aptech 5th Semester (ADSE-I); planned release 2028-01-25.

## Stack

Flutter, Dart, Firebase Authentication, Firebase Realtime Database, Supabase Storage, Edge Functions, Firebase Emulator Suite

The architecture is planned, to be refined in M1 and updated to actual implementation at final review.

```mermaid
flowchart TD
    U[Student / role-based demo users] --> C[Flutter Dart mobile app]
    C --> A[Firebase rules and Supabase storage]
    A --> D[Authorization and domain services]
    D --> B[Firebase Realtime Database]
    D --> J[Controlled background work / integrations]
    J --> D
    D --> O[Redacted audit and useful metrics]
```

```mermaid
erDiagram
    USER ||--o{ CART_ITEM : holds
    BOOK ||--o{ CART_ITEM : selected
    BOOK ||--o{ REVIEW : receives
    USER ||--o{ ORDER : places
    ORDER ||--|{ ORDER_LINE : contains
    BOOK ||--o{ ORDER_LINE : references
    ORDER ||--o{ DELIVERY_EVENT : tracks
    USER ||--o{ ADDRESS : owns
```

## Engineering decisions

- Keep authentication, business policies, validation, data access and presentation boundaries explicit. Model access for Customer, bookstore administrator, stock operator, support agent. Verify all protected operations on the backend/rules independently of frontend UI.
- Maintain API/schema/contracts, migrations/fixtures or Firebase rule emulator configs, deterministic sample data, offline/error behavior and documented data invariants. Demonstrate concurrency, idempotency, input validation, secure uploads and reproducible local setup.
- Use scoped public data only at publication and no real classmates, institute records, exam grades, credentials or real payments. Use synthetic demo data and original assets.
- Document DFD, use-cases, data dictionary, module boundaries and environment/toolchain in M1. Update diagrams and technical report in M10.

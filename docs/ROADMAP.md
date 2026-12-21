# Leafquay — Aptech 5th semester roadmap

**Term:** ADSE-I. **Planned public date:** 2028-01-25. Each milestone tracks two scoped workstreams. The final milestone carries the planned date, and intermediate milestone dates depend on the campus project schedule and progress.

## M1 - Academic eProject requirements, architecture and research

- [ ] Review the assigned Aptech semester eProject brief and faculty rubric. Confirm requirements, original user journeys, roles and academic deliverables (SRS, DFD, UML/ERD, test matrix, demo and presentation). Research at least three relevant product design examples and use original design.
- [ ] Establish pinned stack toolchain, modular architecture, API and data model, threat model, local fixtures, documentation and CI. Plan public date without changing private repo access. Stack: Flutter, Dart, Firebase Authentication, Firebase Realtime Database, Supabase Storage, Edge Functions, Firebase Emulator Suite.

**Exit criteria:** Verify both workstreams with actual deliverables, applicable tests and documentation. Follow the campus assessment requirements and preserve validation evidence.

## M2 - Secure platform, data model and development foundation

- [ ] Implement authentication/verified unique email and disposable-domain policy where accounts exist, password and MFA where appropriate, role/object-level access, secure session lifecycle, typed validation, migrations and seeds.
- [ ] Initialize secure APIs and stack-specific access rules, CSRF/CSP for web surfaces, rate limits/throttling, audit trail, idempotency, safe uploads and quarantine, secure secrets, test harness and reproducible local development.

**Exit criteria:** Verify both workstreams with actual deliverables, applicable tests and documentation. Follow the campus assessment requirements and preserve validation evidence.

## M3 - Flutter foundation, catalog and account roles

- [ ] Native Flutter app navigation, design system, verified email authentication, account recovery, customer/admin access and database rules.
- [ ] Book catalog, authors/categories, cover storage, detail screens, search/filter/sort and wishlist.

**Exit criteria:** Verify both workstreams with actual deliverables, applicable tests and documentation. Follow the campus assessment requirements and preserve validation evidence.

## M4 - Cart, checkout and transactional orders

- [ ] Cart quantities, validated pricing snapshots, delivery address, coupons and checkout sandbox or cash-on-delivery demo, atomic stock/order updates.
- [ ] Orders, confirmation, delivery progress, cancellation and eligible returns, receipts, duplicate request handling.

**Exit criteria:** Verify both workstreams with actual deliverables, applicable tests and documentation. Follow the campus assessment requirements and preserve validation evidence.

## M5 - Customer account and engagement

- [ ] Profile, address management, verified email change, order history, reviews and ratings, notification inbox.
- [ ] Offline cache/drafts, reconnect and data revalidation, accessible mobile UX, secure storage and profile privacy.

**Exit criteria:** Verify both workstreams with actual deliverables, applicable tests and documentation. Follow the campus assessment requirements and preserve validation evidence.

## M6 - Store administration and inventory

- [ ] Catalog create/edit/archive, cover upload with quarantine/type checks, inventory, admin management claims and scoped rules.
- [ ] Order stage transitions, stock reconciliation, review reporting, notifications, user moderation and reporting.

**Exit criteria:** Verify both workstreams with actual deliverables, applicable tests and documentation. Follow the campus assessment requirements and preserve validation evidence.

## M7 - Native reliability and backend rule verification

- [ ] Dart state management and typed models, server-side rules/transaction tests, scoped storage tokens and edge function checks, emulator fixtures.
- [ ] Android device and supported iOS build paths, slow network, offline cart, duplicate checkout, concurrent stock reservation, upload recovery and mobile performance.

**Exit criteria:** Verify both workstreams with actual deliverables, applicable tests and documentation. Follow the campus assessment requirements and preserve validation evidence.

## M8 - Design, security and reliability

- [ ] Complete original responsive/mobile design, purposeful interaction, dark/light themes, accessibility, loading/error/404/offline and recovery states. Public-page SEO, canonical slugs, JSON-LD, breadcrumbs, cache invalidation, gzip/Brotli, safe llms files where website is applicable.
- [ ] Review ASVS/MASVS as relevant, unauthorized access, injection, replay, race, corrupt/malicious file handling and scanner fail-closed, throttling and abuse, dependency/secret/container scans, logs, recovery and domain-specific risk. Unauthorized admin role, Firebase rules and storage leaks, forged payment/checkout, stock race, malicious cover upload, exposed privileged keys, offline price stale data.

**Exit criteria:** Verify both workstreams with actual deliverables, applicable tests and documentation. Follow the campus assessment requirements and preserve validation evidence.

## M9 - Full branch coverage, E2E and concurrent stress verification

- [ ] Require 100% first-party branch coverage across authored layers, with transparent generated/vendor-only exclusions and explicit uncovered-tool limitations. Gate first-party Dart VM branch instrumentation using pinned Flutter/Dart coverage tooling and backend/Edge TypeScript branch coverage. Use Firebase Emulator Suite rules tests, Supabase local storage/function test fixtures, native Flutter integration_test and Android device checks. Maintain role/task-to-test matrix, unit/integration/property tests and Playwright for browser/native E2E for mobile.
- [ ] Run complete role-based journeys with 5 then 10 independent concurrent local users/clients, including competing writes, failures and reconnect. Run smoke, load/stress/spike/soak tests, Docker/emulator service recovery, fix defects, add regressions and rerun. Record actual results.

**Exit criteria:** Verify both workstreams with actual deliverables, applicable tests and documentation. Follow the campus assessment requirements and preserve validation evidence.

## M10 - Aptech submission, final verification and planned publication

- [ ] Complete institute-required SRS, DFD/ERD/UML, test reports, exact setup/demo guide, presentation deck and submission artifacts where specified. Re-run full CI, coverage, E2E/native, 5/10 users, security, backups and stress tests after fixes. Document measured results and final assessment date.
- [ ] Finalize original logo, actual 2x2 or 3x3 screenshot grid with captions/alt text, accurate tech stack/architecture diagrams and README/wiki, public llms files and release notes. Planned public release: 2028-01-25. Keep repo private until the owner authorizes visibility change and verifies no personal student records, faculty material or secrets are exposed. Publish only original eligible content.

**Exit criteria:** Verify both workstreams with actual deliverables, applicable tests and documentation. Follow the campus assessment requirements and preserve validation evidence.


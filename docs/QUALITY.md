# Semester project verification

## Local verification on 22 December 2026

| Check | Result |
| --- | --- |
| Node 22.19.0 with E2E enabled | 16 checks passed including the parent suite. No failures or skipped tests. All 91 measured JavaScript functions ran. |
| Chrome at 390 × 844 | Guest catalog through verified email, phone entry and discounted order receipt, no page errors or horizontal receipt overflow |
| Verification layout | Google public v2 test widget and simulated v3 badge centered above the submit button on account and checkout pages at widths of 320, 390, 768 and 1280 pixels |
| Provider-independent testing | Local mail file and arithmetic check exercise the full checkout flow. Mock responses exercise Resend and reCAPTCHA validation. Real email deliverability and real-world risk scores remain unverified. |
| Discovery | 64 unique titles and covers, 4 pages, clean filters, suggestions, guide routes and missing page checks |
| Competing requests | 5 and 10 shoppers each competed for one copy. One purchase per run, no duplicate on replay, one restock on cancellation |
| Account and staff | One-time sign-in, throttling, staff delivery stages, buyer review, return and restock passed |
| Inventory | Corrupt cover refusal, valid WebP upload, stale edit refusal, archive, sitemap removal and book 404 passed |
| Flutter 3.50.4 | All 13 tests passed. An HTTP session against temporary SQLite exercised email verification, checkout, sign-out and offline recovery using simulated platform storage. Widget tests also covered sorting, reviews, form validation, inventory, file selection, fulfillment and refresh behavior. |
| Authorization | Checked staff permissions, blocked accounts, access to another customer's receipt, review eligibility, sign-out and invalid role assignments. |
| Chrome accessibility | Axe scanned 21 routes at 360 and 1280 pixels. No reported violations or page overflow across 42 scans. Search suggestions worked by keyboard. |
| Image contrast | Axe flagged contrast for review. At six widths from 320 to 1600 pixels, the lowest sampled contrast for opaque hero text pixels against the underlying artwork was 4.98 to 1. Other image and interaction states need review. |
| Checkout burst | 30 clients competed for seven copies. Seven orders succeeded, 23 returned conflict and zero copies remained. Across all responses the median was 124 ms, p95 was 159 ms and p99 was 164 ms with coverage enabled. |
| npm audit | 0 reported vulnerabilities at test time |
| Repeated reads | Six sessions made 360 requests over 122.6 seconds, with two seconds between batches. Catalog, detail, suggestion and store endpoints returned 360 successful responses. Median latency was 9 ms, p95 was 21 ms and p99 was 98 ms. This measures a paced local workload only. |

### Measured coverage

| Runtime | Lines | Branches |
| --- | --- | --- |
| Node and Chrome V8 | 2,306 of 2,306 (100%) | 752 of 752 (100%) |
| Flutter Dart VM | 568 of 568 (100%) | 178 of 178 (100%) |

Run `npm run coverage` for the JavaScript report in `coverage/summary.json` and the page scan in `coverage/accessibility.json`. JavaScript totals cover root application modules and public/app.js. V8 records runtime ranges. Browser coverage samples selected navigation stages. Flutter counts all three files in mobile/lib. Use the commands in the mobile README to regenerate its LCOV report. These instruments count branches differently and exclude native plugins, SQL internals and third-party packages.

Run `node --test tests/load.js` on an idle port 3397. Run `node scripts/contrast.js` while the preview is running on port 3000.

Use `npm run coverage -- --strict` and `node scripts/mobile-coverage.js --strict` to check the measured totals. Regenerate Flutter coverage before checking its LCOV file. Browser fixtures intercept external provider scripts and test success, failure and unavailable states. A source comparison prevents combining browser offsets from different script encodings.

Native builds and plugins, screen reader behavior, live integrations and longer load tests still require separate verification. The Android SDK was absent on the Windows host. The security checks cover specific controls and do not constitute an independent audit. Full measured coverage only establishes that the instrumented code ran during testing. It cannot establish correctness for every input or sequence of actions.

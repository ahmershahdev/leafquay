# Security model

The Express service owns identity, price, inventory and order transitions. Clients submit requests, and the server independently checks the current database state.

| Boundary | Implemented controls |
| --- | --- |
| Identity | Random session cookies, hashed session identifiers, expiring email codes and sign-in throttling |
| Browser | Helmet headers, nonce-based Content Security Policy, HTTP-only SameSite cookies and secure cookies in production |
| Mutations | Session CSRF token, expected origin or mobile JSON header, per-account and IP limits |
| Permissions | Order ownership, suspension checks and separate stock, support and administrator roles |
| Data | Bound SQL parameters, output escaping, version checks and transactional checkout |
| Covers | Staff access, byte and pixel limits, image decoding and WebP re-encoding |
| Recovery | Order request keys, order events, inventory version checks and rollback on conflicts |

## Verification modes

Development uses synthetic email addresses, a local file mailbox, a signed arithmetic challenge and a honeypot. The mailbox contains sensitive codes. Restrict access to the store directory and exclude it from archives. Production verification requires provider credentials. The optional web integration checks the Google hostname and, for v3, the action and score. Flutter checkout supports the local challenge.

## Limits

Use one local server process. In-memory rate limits do not coordinate across multiple instances. The demo has no external malware scanner or real payment processor. Native credential storage, provider delivery, backup restoration and independent security assessment require separate checks. Keep proxy trust disabled unless a controlled loopback TLS proxy sets forwarded headers.

Report sensitive findings through the [security policy](../SECURITY.md). Do not include private keys, mailbox contents or personal records in issues.

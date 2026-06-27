# Security and privacy

Implemented controls:

- bcrypt cost-12 password hashes; no hashes returned to the client
- random opaque session tokens; only SHA-256 token hashes are stored
- HTTP-only, SameSite session cookies, secure in production, 12-hour expiry
- login throttling and success/failure activity history
- server-side owner permission checks on state-changing APIs and protected route groups
- same-origin validation for mutations; SameSite cookies provide an additional CSRF boundary
- strict Zod request validation and Prisma parameterization
- CSP, frame denial, MIME sniffing denial, referrer and permissions policies
- idempotency keys for booking, payment, and expense writes
- optimistic version columns on sensitive records
- append-only audit events for booking, invoice, payment, document, room and setting actions
- document MIME/size allow-list, randomized keys, AES-256-GCM encryption, private directory, expiring authorization, and access logs
- no password, credential, raw document, full identity number, or database URL logging

Before production:

1. Generate a 32-byte or longer session secret and store it in a secret manager.
2. Enforce HTTPS at the reverse proxy and set the canonical `APP_URL`.
3. Configure a malware scanner; reject or quarantine files until a clean result.
4. Prefer encrypted S3-compatible object storage with versioning, lifecycle rules, and short signed URLs.
5. Add Redis-backed distributed login rate limiting if using multiple app instances.
6. Review CSP after adding any third-party provider; do not weaken it globally.
7. Schedule session and idempotency-key cleanup.
8. Perform dependency, penetration, privacy-retention, and disaster-recovery reviews.
9. Enable disk encryption and restrict filesystem/database backup access.

Two-factor enrollment and password-reset data fields are architected but the notification provider and complete enrollment UI are not shipped in the first release.

# Known limitations and roadmap

Deliberately incomplete or provider-dependent areas:

- Airbnb/generic iCal provides live availability only. Booking.com, MakeMyTrip/Goibibo and Agoda remain not connected until official partner/channel-manager access is configured.
- Malware scanning, email, SMS, WhatsApp and payment-gateway providers are adapter points, not live integrations.
- Local encrypted storage is for one instance; S3-compatible storage is required for horizontal scaling.
- SQLite is a single-instance profile. PostgreSQL is required before multi-instance/high-concurrency operation.
- Calendar drag/resize interaction is not in the first release; the server-side conflict/reassignment service boundary is ready for it.
- CSV import preview/mapping UI, credit-note UI, recurring-expense scheduler and password-reset/2FA enrollment UI remain roadmap work.
- Historical room-activation periods are not yet modeled separately, so reports use current activation plus date-specific blocks.
- Forecasting is intentionally conservative with the small demo history; confidence is displayed.
- HEIC is encrypted and stored but server-side preview conversion is not enabled.

Near-term roadmap:

1. PostgreSQL migration and exclusion constraint.
2. S3/KMS and malware scanner adapters.
3. CSV import preview/validation/transactional commit.
4. Calendar drag/reassignment with rollback.
5. Official channel sandbox integrations.
6. Credit notes, recurring expense jobs, receivable ageing and reconciliation detail.
7. Password reset, TOTP enrollment and distributed rate limiting.
8. Expanded Playwright end-to-end coverage and device lab validation.

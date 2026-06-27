# OTA and channel integrations

The project never scrapes OTA sites.

`ChannelAdapter` exposes `testConnection`, `importReservations`, and `sync`. Implementations:

- Manual/offline: live and functional.
- Generic iCal: parses VEVENT reservations; production URL fetching needs an allow list, timeout, size cap, and SSRF protections.
- Airbnb, Booking.com, Agoda, MakeMyTrip: mock/sandbox only. The UI and sync log say so explicitly.

To add an official adapter:

1. Obtain partner approval and documented API credentials from the OTA.
2. Add a server-only adapter implementing the common interface.
3. Encrypt credentials through a managed KMS; never store plaintext in `ChannelConnection`.
4. Normalize external reservations into an `ExternalReservation` before creating internal occupancy.
5. Deduplicate by `(channelId, externalId)` and a content fingerprint.
6. Map cancellation, modification and room-type semantics explicitly.
7. Queue retries with bounded exponential backoff; do not retry destructive actions silently.
8. Record request correlation, counts and redacted failures in `SyncLog`.
9. Run contract tests against the provider sandbox before changing the channel label to live.

Availability export, cancellation and webhook methods can be added without rewriting the booking service. Internal conflict validation remains authoritative even when an external feed claims availability.

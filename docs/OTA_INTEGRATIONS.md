# OTA and channel integrations

The project never scrapes OTA sites.

Current implementations:

- Manual/offline: live and functional.
- Airbnb and generic iCal: fetch encrypted private HTTPS feeds, validate public DNS targets to prevent SSRF, cap redirects/response size/time, parse VEVENT occupancy, deduplicate events, and update OTA room blocks.
- Booking.com: not connected. Its Connectivity Portal states that individual properties must connect through an approved channel manager.
- MakeMyTrip/Goibibo: not connected. InGo-MMT issues the Hotel Code/access token after an approved channel manager is selected in the extranet.
- Agoda: not connected until approved provider credentials and room/rate mappings are supplied.

To add an official adapter:

1. Obtain partner approval and documented API credentials from the OTA.
2. Add a server-only provider adapter without exposing credentials to the browser.
3. Encrypt credentials through a managed KMS; never store plaintext in `ChannelConnection`.
4. Normalize external reservations into an `ExternalReservation` before creating internal occupancy.
5. Deduplicate by `(channelId, externalId)` and a content fingerprint.
6. Map cancellation, modification and room-type semantics explicitly.
7. Queue retries with bounded exponential backoff; do not retry destructive actions silently.
8. Record request correlation, counts and redacted failures in `SyncLog`.
9. Run contract tests against the provider sandbox before changing the channel label to live.

Availability export, cancellation and webhook methods can be added without rewriting the booking service. Internal conflict validation remains authoritative even when an external feed claims availability.

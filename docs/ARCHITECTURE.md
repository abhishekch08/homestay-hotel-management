# Architecture

## Runtime

The application is a Next.js App Router system with strict TypeScript. Server components perform read-heavy rendering; route handlers own state changes. Prisma provides the normalized data model and type-safe persistence. The default single-property deployment uses SQLite through Prisma’s driver adapter so a hotel operator can install it without a separate database service.

The database profile is suitable for one application instance. PostgreSQL is the planned scale profile: change the Prisma datasource/provider and adapter, convert JSON types as needed, then add a GiST exclusion constraint on `ReservationRoom(roomId, tstzrange(checkIn, checkOut, '[)'))` for active stays.

## Boundaries

- `src/lib/business.ts`: pure, tested money/date/metric rules.
- `src/lib/services/bookings.ts`: availability, atomic conflict checks, reservation creation, check-in/out.
- `src/lib/services/invoices.ts`: draft calculation, finalization lock, invoice numbering, PDF output.
- `src/lib/services/reporting.ts`: explicitly labelled stay-date/payment-date/expense-date reporting.
- `src/lib/services/channels.ts`: common channel adapter contract and implementations.
- `src/lib/storage.ts`: encrypted private-file adapter and expiring authorization tokens.
- `src/app/api`: validation, same-origin checks, permission checks, idempotency, and friendly errors.
- `src/app/(app)`: authenticated operator UI.

Replaceable interfaces are used or isolated for authentication/session storage, object storage, channel sync, PDF generation, and notifications. Production email, payment gateway, malware scanner, S3, SMS, and WhatsApp adapters are intentionally not claimed as configured.

## Booking concurrency

`ReservationRoom` is the occupancy source of truth. An active conflict exists when:

```text
newCheckIn < existingCheckOut AND newCheckOut > existingCheckIn
```

Checkout is exclusive. The application checks room blocks and active reservations inside the same write transaction. SQLite serializes writes for this deployment profile. Admin override requires the override permission plus a non-empty reason and produces an audit event. PostgreSQL deployments should additionally enforce a database exclusion constraint.

## Money and accounting

All currency is integer minor units (paise); percentages are basis points. No business value is stored in IEEE floating point. Payments and refunds form an append-only transaction ledger. Finalized invoices store their tax and complete invoice snapshot; subsequent setting changes cannot rewrite history.

Reports do not mix accounting bases silently:

- room revenue: stay date
- cash: payment date
- expenses: expense date
- invoices: invoice date when explicitly requested in future report variants

Tax collected is not operating revenue. Capital expenditure remains separate from operating expenses.

## Primary routes

| Route | Purpose |
|---|---|
| `/dashboard` | arrivals, departures, rooms, money, alerts |
| `/calendar` | daily/weekly/monthly room availability |
| `/bookings` | search, create, check-in/out |
| `/guests` | CRM, stay history, encrypted documents |
| `/invoices`, `/payments`, `/expenses` | auditable finance workflows |
| `/housekeeping`, `/maintenance`, `/tasks` | operations |
| `/reports` | occupancy, ADR, RevPAR, profit and exports |
| `/channels` | manual/iCal/mock adapters and logs |
| `/rooms`, `/settings`, `/audit-logs` | owner administration |

## Permission matrix

| Capability | Owner | Manager | Staff |
|---|:---:|:---:|:---:|
| View/create bookings | Yes | Yes | Yes |
| Edit/check in/out | Yes | Yes | Limited by permission |
| Conflict override | Yes | No | No |
| Guest/documents | Yes | Yes | Yes |
| Payments | Yes | Yes | Yes |
| Invoices/expenses | Yes | Yes | No |
| Profit reports | Yes | Yes | No |
| Rooms/settings/users/audit | Yes | No | No |
| Channels | Yes | Yes | No |

Route layouts and mutation handlers both enforce permissions. Hiding a control is never the only security boundary.

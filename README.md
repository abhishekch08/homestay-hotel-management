# Anjali’s Homestay — property operations

A responsive internal hotel-management application for bookings, availability, guests, secure documents, check-in/out, invoices, payments, expenses, housekeeping, maintenance, channels, tasks, audit logs, and operational reporting.

This is a real database-backed application, not a static dashboard. The seeded profile starts with three active rooms and three inactive rooms; an owner can operate with any one to six active rooms without changing code.

## What works

- Secure password login, opaque expiring sessions, login throttling, login history, and owner-only server authorization
- Authorized-owner workspace for Anjali Gupta, Shruti Gupta, Ishita Gupta, and Akhilesh Gupta
- Manual bookings with live room availability and idempotent submission
- Transactional overlap checks using exclusive checkout boundaries
- Daily, weekly, monthly, and mobile agenda calendar views
- Indian and international guest profiles and returning-stay context
- AES-256-GCM encrypted private document uploads with MIME/size checks, expiring links, and access audits
- Check-in and checkout workflows; checkout creates a cleaning task and changes room state
- Editable draft invoices with room charges, monthly food/extras catalogue, scooty rent, GST and discounts
- Integer-paise invoice, payment, refund, and expense ledgers
- Locked finalized invoice snapshots and A4 PDF generation
- Partial and split payments, outstanding balances, OTA commission attribution
- Stay-date reporting for occupancy, ADR, RevPAR, revenue, costs, tax, and profit; CSV and print export
- Housekeeping board, maintenance tickets, tasks, alerts, forecasts, and explainable pricing recommendations
- Manual bookings and encrypted live iCal calendar feeds with SSRF protections, size limits and sync logs
- Realistic demo data, migrations, Docker configuration, tests, and deployment/security/backup notes

## Run it locally

Use Node.js 22 LTS. Node 24 is supported by the app, but some Windows environments do not have a prebuilt `better-sqlite3` binary yet and would require C++ build tools.

```powershell
corepack enable
pnpm install
Copy-Item .env.example .env
pnpm setup
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000).

Owner login:

| Access | Email | Password |
|---|---|---|
| Owner | `admin@anjalishomestay.in` | `Anjali@2026` |

The seed is idempotent. To completely reset local demo data, stop the server, delete `prisma/dev.db`, then run `pnpm setup` again.

### Run with Docker

```bash
docker compose up --build
```

Before exposing the container to a network, replace `SESSION_SECRET` and `APP_URL` in `docker-compose.yml` or, preferably, inject them from your deployment secret manager.

## How to test

```powershell
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

For browser automation, install Playwright browsers once and run the desktop/mobile suite:

```powershell
pnpm exec playwright install chromium
pnpm test:e2e
```

Suggested manual acceptance flow:

1. Sign in as the owner.
2. Open **Rooms** and verify three active plus three inactive rooms; activate/deactivate one and confirm history remains.
3. Open **New booking**, choose dates, and confirm only available rooms appear.
4. Try the same room and overlapping dates in another booking; confirm the server rejects it.
5. Open a booking, check in, upload a guest document, record a partial payment, and create an invoice.
6. Finalize the invoice, open its PDF, record the balance, then check out.
7. Open **Housekeeping**, progress the room to Ready, and verify its room status changes.
8. Open **Reports**, change the date range, export CSV, and print the report.
9. Test at 375 px width and a normal desktop width; use the mobile bottom navigation and camera upload control.

## Important operational notes

- Airbnb and generic iCal feeds are real calendar connections. Private feed URLs are encrypted at rest and fetched only after public-network/HTTPS validation. No OTA is scraped.
- Calendar feeds carry availability, not reliable guest pricing. Booking.com does not accept direct Connectivity API access from individual properties; MakeMyTrip/Goibibo likewise requires an approved channel manager. Their API states remain **not connected** until provider-issued access is available.
- Uploaded files are encrypted locally, but malware scanning is an explicit pending adapter. Configure it before production document uploads.
- Tax and compliance workflows are configurable starting points, not legal advice. Verify Indian, state, local, GST, immigration, police-reporting, and hospitality requirements with qualified professionals.
- SQLite is deliberate for a simple, single-property, single-instance deployment. Before horizontal scaling or high write concurrency, migrate the Prisma schema to PostgreSQL and add a database exclusion constraint for room/date overlap.

## Project map

```text
src/app/(app)          authenticated screens
src/app/api            permission-checked mutations and downloads
src/lib/services       bookings, reporting, invoices, channel adapters
src/lib/business.ts    date, money, invoice, metric and pricing rules
prisma/schema.prisma   normalized data model
prisma/migrations      generated initial migration
prisma/seed.ts         realistic relative-date demo data
tests/unit             critical business logic and permission tests
tests/e2e              desktop and mobile operator flows
docs                   architecture, security, OTA, deployment and backup notes
```

See [Architecture](docs/ARCHITECTURE.md), [Security](docs/SECURITY.md), [OTA integrations](docs/OTA_INTEGRATIONS.md), [Deployment](docs/DEPLOYMENT.md), [Backups](docs/BACKUP_RESTORE.md), and [Known limitations](docs/KNOWN_LIMITATIONS.md).

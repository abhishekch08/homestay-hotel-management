# Deployment

## Single-instance profile

Use Node 22 LTS or the included Docker image. Persist both `/app/prisma` and `/app/storage/private`. Put the app behind an HTTPS reverse proxy, set `APP_URL` to the external origin, inject secrets, and restrict the service to authenticated staff.

The entrypoint applies the current Prisma schema, runs the idempotent seed on an empty database, and starts Next.js. Remove demo accounts/data or replace the seed process before a real launch.

Minimum environment variables:

```text
DATABASE_URL=file:./dev.db
SESSION_SECRET=<32+ random bytes>
CONNECTOR_ENCRYPTION_KEY=<different 32+ random bytes>
APP_URL=https://operations.example.com
PRIVATE_STORAGE_PATH=/app/storage/private
MAX_UPLOAD_BYTES=10485760
```

Health check: `GET /api/health`.

## Production checklist

- Change all demo passwords and remove sample guests/documents.
- Verify property address, invoice numbering, tax rules and compliance fields.
- Configure HTTPS, firewall, monitoring, error redaction and centralized logs.
- Configure malware scanning and production object storage.
- Test backup restoration, not merely backup creation.
- Run `pnpm check` and database migration rehearsal.
- Test Safari on current iOS/iPadOS and Chrome on supported Android devices.
- Review retention, deletion, subject export and staff offboarding procedures.

## Scale profile

For multiple application instances, move to PostgreSQL, Redis-backed rate limits/job queues and S3-compatible storage. Add a PostgreSQL exclusion constraint for reservation overlap and use transaction retry handling. Do not put SQLite on a network filesystem.

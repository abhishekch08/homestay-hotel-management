# Backup and restore

## Database

Stop writes or use SQLite’s online backup API before copying `prisma/dev.db`; copying an actively written file is not a reliable backup strategy. Keep encrypted, versioned daily backups with a tested retention schedule.

Restore rehearsal:

1. Put the app in maintenance mode and stop the process.
2. Preserve the current database as a forensic copy.
3. Restore the selected backup to `prisma/dev.db` with the same owner/permissions.
4. Run `pnpm db:generate` and the pending migration/deploy command.
5. Start the app; check `/api/health`.
6. Verify recent bookings, payment totals, finalized invoice snapshots, audit logs and document metadata.
7. Record who restored what backup and why.

PostgreSQL deployments should use encrypted `pg_dump`/physical backups plus point-in-time recovery appropriate to the hosting platform.

## Documents

Back up the entire private storage prefix independently of the database. Preserve encryption keys in a separate secret-management recovery process. A document backup without its metadata/key—or a database backup without document objects—is incomplete.

Quarterly, restore a sample database and documents into an isolated environment and verify authenticated decryption, never a public bucket.

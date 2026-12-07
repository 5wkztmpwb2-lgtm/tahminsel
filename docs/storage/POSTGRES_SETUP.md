# PostgreSQL setup gate for the BSD archive

The archive adapter is provider-neutral. Use a managed PostgreSQL service or a self-hosted PostgreSQL 15+ instance; no provider is selected by this repository.

## Provisioning checklist

1. Create a dedicated database and a dedicated application role. Do not use a provider's owner/admin account for the application.
2. Require TLS for remote connections. Keep the connection string in the deployment platform's secret manager as `DATABASE_URL`; never commit it to Git, a workflow file, or an issue.
3. Restrict network access to the application runner/runtime. Do not expose PostgreSQL to the public internet.
4. Take a backup or snapshot before applying schema changes.
5. Apply `001_bsd_archive_postgres.sql` with the provider's SQL console or `psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f docs/storage/001_bsd_archive_postgres.sql`.
6. Apply `004_bsd_api_quota_ledger.sql` before enabling parallel BSD workers.
7. For legacy JSONB deployments, back up and apply migration `003`.
8. Run the rollback-safe smoke test with `psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f docs/storage/002_bsd_archive_smoke_test.sql`. It inserts a test event and checkpoint, verifies both can be read, then rolls the transaction back.
9. Verify the application role can SELECT, INSERT and UPDATE the archive events, checkpoints, checkpoint-event ledger and API quota-window tables. Keep schema ownership and migration privileges separate from runtime privileges where practical.

## Before enabling ingestion

- Configure `DATABASE_URL` only in the runtime secret store.
- Configure the BSD API token in the same secret store; never print either secret in logs.
- Run one league-season page with a deliberately small event budget.
- Verify event rows and the checkpoint after commit, then simulate a failed page and confirm the checkpoint does not advance.
- Confirm the worker resumes from the stored checkpoint.
- Check provider rate limits and storage growth before increasing the event budget.
- Checkpoint event IDs are stored in a normalized per-season ledger table, not a growing JSONB array. Each page inserts its IDs and advances the offset in the same transaction.
- For databases created with the earlier JSONB checkpoint schema, take a backup and apply `003_bsd_checkpoint_event_ledger_migration.sql` before deploying this adapter. It copies existing IDs to the ledger and then drops the old JSONB column. Fresh databases using the updated `001` schema do not need this migration.

## Current boundary

The repository contains the schema, persistence adapter, node-postgres Pool adapter, and rollback-safe SQL smoke test. It does **not** contain a database endpoint, credentials, provisioned database, or live connection verification. Full historical ingestion must remain disabled until those checks pass.


## Shared BSD API quota protection

Every worker sharing the BSD token must use `createPostgresBsdApiQuotaGuard` with the same PostgreSQL executor and `quotaWindowKey`, and pass it as `quotaGuard`. Reservations occur before each request and are not refunded after failures. Provider remaining-quota headers reconcile into the shared ledger, so concurrent workers reserve from one atomic counter. The same atomic reservation schedules request starts at no more than 25 per second across workers.

The runtime must supply a stable `quotaWindowKey` for the provider's actual quota window and rotate it only after provider reset. Do not assume UTC midnight unless BSD documents that boundary. A new ledger cannot know quota consumed by external clients until a provider remaining-quota header is observed; make one controlled bootstrap request and persist its header before parallel workers start. Without that header, the ledger enforces its own cap but cannot detect external usage.

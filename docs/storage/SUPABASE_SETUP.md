# Supabase PostgreSQL provisioning for Tahminsel V2

Supabase is an optional managed PostgreSQL host. The Tahminsel archive code uses ordinary PostgreSQL tables and SQL; it does not depend on Supabase Auth, Storage, or Data API.

## Recommended connection for the current worker

The current worker uses Node.js `pg` (`node-postgres`) with a connection pool and explicit multi-statement transactions. In a GitHub Actions runner, start with the **Supabase shared pooler, Session mode** connection string:

1. Create a Supabase project and choose a region close to the worker/runtime.
2. In the project dashboard, open **Connect** and select **Session pooler**.
3. Copy the full URI shown by Supabase. Do not construct the hostname or username yourself.
4. Set the URI as the GitHub Actions repository secret `DATABASE_URL`. Keep the BSD token in its existing secret; never paste either secret into source files, issues, chat, or workflow YAML.
5. Use TLS. Keep the SSL requirement in the connection configuration; do not disable SSL to work around a connection error.

Session mode is selected because the current worker is a persistent Node.js process and the adapter uses PostgreSQL transactions. Do not switch to Transaction mode without reviewing its session-state limitations and validating the exact `pg` configuration. Supabase documents Direct, Session pooler, and Transaction pooler as different connection modes; use the Connect dialog's exact URI.

## Database setup

Run the SQL files from this repository in the Supabase SQL Editor, in this order:

1. `docs/storage/001_bsd_archive_postgres.sql`
2. `docs/storage/004_bsd_api_quota_ledger.sql`
3. `docs/storage/003_bsd_checkpoint_event_ledger_migration.sql` only when upgrading a database that still has the legacy JSONB checkpoint ID column. Do not run this legacy migration on a fresh database created from the current baseline schema.

Before applying migrations, confirm the project is the intended Tahminsel database. Take an export/backup first if it already contains data.

## Security rules

- Never expose the database to unrestricted public access when network restrictions are available.
- Do not use the Supabase dashboard owner password as an application credential if a dedicated least-privilege role can be used.
- Store `DATABASE_URL` only in GitHub Actions Secrets (or the deployment platform's secret manager).
- Do not put the service-role key or database password in client-side app code. The Tahminsel server/worker connects to PostgreSQL; the iPhone client must not receive database credentials.
- Keep Row Level Security and Data API exposure decisions separate from the server-side PostgreSQL connection. Do not expose archive tables directly to the public client by default.
- Enable and verify backups/exports before large historical ingestion. The Free plan has limited database capacity and projects can pause after inactivity; check current pricing and limits before relying on it for a permanent archive.

## Verification gate before enabling scheduled repair

After the project is created and the secrets are configured:

1. Run the rollback-safe smoke test: `psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f docs/storage/002_bsd_archive_smoke_test.sql`.
2. Verify the runtime role can read and write the archive, checkpoint, checkpoint-event ledger, and quota tables.
3. Run a tiny one-season/one-page ingestion or repair invocation with a strict API request budget.
4. Confirm the event row is readable after commit, a deliberately failed transaction leaves no partial writes, and the checkpoint does not advance on failure.
5. Confirm a controlled BSD response updates the shared quota ledger before any parallel provider workers are considered.

**Do not enable a production cron schedule until these checks pass.** The repository currently has no Supabase project URL, database credentials, or live database connection; provisioning and live verification are an external setup step.

-- Persistent cross-worker BSD API quota ledger.
-- quota_window_key is supplied by the operator/runtime and must identify one provider quota window.
BEGIN;

CREATE TABLE IF NOT EXISTS bsd_api_quota_windows (
  source_id TEXT NOT NULL CHECK (source_id = 'bsd'),
  quota_window_key TEXT NOT NULL,
  daily_limit INTEGER NOT NULL CHECK (daily_limit > 0),
  consumed_count INTEGER NOT NULL DEFAULT 0 CHECK (consumed_count >= 0),
  server_remaining INTEGER CHECK (server_remaining >= 0),
  blocked BOOLEAN NOT NULL DEFAULT FALSE,
  next_allowed_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (source_id, quota_window_key),
  CHECK (consumed_count <= daily_limit),
  CHECK (server_remaining IS NULL OR server_remaining <= daily_limit)
);

ALTER TABLE bsd_api_quota_windows ADD COLUMN IF NOT EXISTS next_allowed_at TIMESTAMPTZ;

COMMIT;

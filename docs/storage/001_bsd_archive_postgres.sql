-- Tahminsel BSD historical archive schema.
-- PostgreSQL-compatible baseline; no provider or credentials are assumed here.
-- Apply only after a PostgreSQL-compatible database is provisioned and reviewed.

CREATE TABLE IF NOT EXISTS bsd_archive_events (
  record_key TEXT PRIMARY KEY,
  source_id TEXT NOT NULL CHECK (source_id = 'bsd'),
  source_event_id BIGINT NOT NULL CHECK (source_event_id > 0),
  league_id BIGINT CHECK (league_id > 0),
  season_id BIGINT CHECK (season_id > 0),
  schema_version INTEGER NOT NULL CHECK (schema_version = 1),
  fetched_at TIMESTAMPTZ NOT NULL,
  match_status TEXT,
  coverage JSONB NOT NULL,
  present_sections TEXT[] NOT NULL,
  sections JSONB NOT NULL,
  raw_record JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT bsd_archive_events_source_event_unique UNIQUE (source_id, source_event_id)
);

CREATE INDEX IF NOT EXISTS bsd_archive_events_league_season_idx
  ON bsd_archive_events (league_id, season_id, source_event_id);

CREATE INDEX IF NOT EXISTS bsd_archive_events_fetched_at_idx
  ON bsd_archive_events (fetched_at DESC);

CREATE INDEX IF NOT EXISTS bsd_archive_events_match_status_idx
  ON bsd_archive_events (match_status);

CREATE INDEX IF NOT EXISTS bsd_archive_events_present_sections_gin_idx
  ON bsd_archive_events USING GIN (present_sections);

CREATE TABLE IF NOT EXISTS bsd_archive_checkpoints (
  source_id TEXT NOT NULL CHECK (source_id = 'bsd'),
  league_id BIGINT NOT NULL CHECK (league_id > 0),
  season_id BIGINT NOT NULL CHECK (season_id > 0),
  expected_finished_count BIGINT NOT NULL CHECK (expected_finished_count >= 0),
  page_size INTEGER NOT NULL CHECK (page_size BETWEEN 1 AND 200),
  next_offset BIGINT NOT NULL DEFAULT 0 CHECK (next_offset >= 0),
  completed_pages INTEGER NOT NULL DEFAULT 0 CHECK (completed_pages >= 0),
  status TEXT NOT NULL CHECK (status IN ('pending', 'complete')),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (source_id, league_id, season_id),
  CHECK (next_offset <= expected_finished_count)
);
CREATE TABLE IF NOT EXISTS bsd_archive_checkpoint_events (
  source_id TEXT NOT NULL CHECK (source_id = 'bsd'),
  league_id BIGINT NOT NULL CHECK (league_id > 0),
  season_id BIGINT NOT NULL CHECK (season_id > 0),
  event_id BIGINT NOT NULL CHECK (event_id > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (source_id, league_id, season_id, event_id),
  FOREIGN KEY (source_id, league_id, season_id)
    REFERENCES bsd_archive_checkpoints (source_id, league_id, season_id)
    ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS bsd_archive_checkpoint_events_event_idx
  ON bsd_archive_checkpoint_events (event_id);

-- Persistence adapter contract:
-- 1) Upsert each event by record_key (or source_id + source_event_id).
-- 2) Only after every event upsert succeeds, upsert the checkpoint.
-- 3) The adapter uses the executor's transaction callback when one is supplied,
--    committing the event batch and checkpoint atomically.
-- 4) Initialize a checkpoint with INSERT ... ON CONFLICT DO NOTHING, then read
--    the authoritative row. Never initialize with an unconditional upsert: two
--    workers racing to start must not reset a checkpoint already advanced by one.
-- 5) Page commits use compare-and-swap: UPDATE the checkpoint only when its
--    previous expected count, page size, offset, completed-page count and
--    processed-event list still match the worker's starting checkpoint.
--    If zero rows are updated, another worker won; abort the page. With a
--    transaction, all event upserts roll back with that conflict.
-- 6) Without transaction support, idempotent event upserts make a retry safe;
--    never advance the checkpoint before the event writes complete.

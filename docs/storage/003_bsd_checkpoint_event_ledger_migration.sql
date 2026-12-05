-- Migrate legacy JSONB checkpoint event IDs to a normalized unique-key ledger.
-- Safe for both legacy schema 001 deployments and fresh schema 001 deployments.
BEGIN;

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

DO $migration$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = current_schema()
      AND table_name = 'bsd_archive_checkpoints'
      AND column_name = 'processed_event_ids'
  ) THEN
    EXECUTE $copy$
      INSERT INTO bsd_archive_checkpoint_events (source_id, league_id, season_id, event_id)
      SELECT c.source_id, c.league_id, c.season_id, item.event_id::bigint
      FROM bsd_archive_checkpoints c
      CROSS JOIN LATERAL jsonb_array_elements_text(c.processed_event_ids) AS item(event_id)
      ON CONFLICT (source_id, league_id, season_id, event_id) DO NOTHING
    $copy$;
    ALTER TABLE bsd_archive_checkpoints DROP COLUMN processed_event_ids;
  END IF;
END
$migration$;

COMMIT;

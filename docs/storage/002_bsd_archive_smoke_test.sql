-- Safe BSD archive schema smoke test for the current normalized checkpoint ledger.
-- Apply 001_bsd_archive_postgres.sql and 004_bsd_api_quota_ledger.sql first.
-- Every inserted test row is rolled back; no persistent data is created.

BEGIN;

INSERT INTO bsd_archive_events (
  record_key, source_id, source_event_id, league_id, season_id,
  schema_version, fetched_at, match_status, coverage, present_sections,
  sections, raw_record
) VALUES (
  'bsd:event:9223372036854770000:smoke-test',
  'bsd', 9223372036854770000, 1, 1,
  1, NOW(), 'finished', '{}'::jsonb, ARRAY['event'],
  '{"event":{"id":9223372036854770000}}'::jsonb,
  '{"schemaVersion":1,"sourceId":"bsd","smokeTest":true}'::jsonb
);

INSERT INTO bsd_archive_checkpoints (
  source_id, league_id, season_id, expected_finished_count, page_size,
  next_offset, completed_pages, status
) VALUES ('bsd', 1, 1, 1, 200, 1, 1, 'complete');

INSERT INTO bsd_archive_checkpoint_events (
  source_id, league_id, season_id, event_id
) VALUES ('bsd', 1, 1, 9223372036854770000);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM bsd_archive_events
    WHERE record_key = 'bsd:event:9223372036854770000:smoke-test'
      AND source_event_id = 9223372036854770000
  ) THEN
    RAISE EXCEPTION 'BSD archive event smoke-test row was not readable';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM bsd_archive_checkpoints
    WHERE source_id = 'bsd' AND league_id = 1 AND season_id = 1
      AND next_offset = 1 AND status = 'complete'
  ) THEN
    RAISE EXCEPTION 'BSD archive checkpoint smoke-test row was not readable';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM bsd_archive_checkpoint_events
    WHERE source_id = 'bsd' AND league_id = 1 AND season_id = 1
      AND event_id = 9223372036854770000
  ) THEN
    RAISE EXCEPTION 'BSD checkpoint event ledger smoke-test row was not readable';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM bsd_api_quota_windows WHERE FALSE
  ) THEN
    -- Confirm the quota ledger relation exists without creating persistent data.
    PERFORM 1 FROM bsd_api_quota_windows LIMIT 0;
  END IF;
END $$;

ROLLBACK;

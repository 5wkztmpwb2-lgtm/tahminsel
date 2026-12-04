import type { BsdArchiveCheckpoint } from "./bsd-archive-checkpoint.js";
import type { BsdArchivePersistence } from "./bsd-archive-store.js";
import type { BsdArchivedEventRecord } from "./bsd-archive-record.js";

/** Minimal driver-neutral shape implemented by node-postgres, postgres.js wrappers, etc. */
export interface BsdPostgresExecutor {
  query(sql: string, values?: readonly unknown[]): Promise<unknown>;
}

/**
 * PostgreSQL persistence adapter.
 * The caller supplies an authenticated database executor; this module never reads
 * environment variables or handles credentials. Writes are idempotent so a retry
 * after a partial page commit safely overwrites the same BSD source/event keys.
 */
export function createPostgresBsdArchivePersistence(
  executor: BsdPostgresExecutor
): BsdArchivePersistence {
  return {
    async upsertEvent(record: BsdArchivedEventRecord): Promise<void> {
      await executor.query(
        `INSERT INTO bsd_archive_events (
          record_key, source_id, source_event_id, league_id, season_id,
          schema_version, fetched_at, match_status, coverage, present_sections,
          sections, raw_record, updated_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10, $11::jsonb, $12::jsonb, NOW())
        ON CONFLICT (record_key) DO UPDATE SET
          league_id = EXCLUDED.league_id,
          season_id = EXCLUDED.season_id,
          schema_version = EXCLUDED.schema_version,
          fetched_at = EXCLUDED.fetched_at,
          match_status = EXCLUDED.match_status,
          coverage = EXCLUDED.coverage,
          present_sections = EXCLUDED.present_sections,
          sections = EXCLUDED.sections,
          raw_record = EXCLUDED.raw_record,
          updated_at = NOW()`,
        [
          record.recordKey, record.sourceId, record.sourceEventId, record.leagueId,
          record.seasonId, record.schemaVersion, record.fetchedAt, record.matchStatus,
          JSON.stringify(record.coverage), record.presentSections,
          JSON.stringify(record.sections), JSON.stringify(record)
        ]
      );
    },

    async saveCheckpoint(checkpoint: BsdArchiveCheckpoint): Promise<void> {
      await executor.query(
        `INSERT INTO bsd_archive_checkpoints (
          source_id, league_id, season_id, expected_finished_count, page_size,
          next_offset, completed_pages, processed_event_ids, status, updated_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9, NOW())
        ON CONFLICT (source_id, league_id, season_id) DO UPDATE SET
          expected_finished_count = EXCLUDED.expected_finished_count,
          page_size = EXCLUDED.page_size,
          next_offset = EXCLUDED.next_offset,
          completed_pages = EXCLUDED.completed_pages,
          processed_event_ids = EXCLUDED.processed_event_ids,
          status = EXCLUDED.status,
          updated_at = NOW()`,
        [
          checkpoint.sourceId, checkpoint.leagueId, checkpoint.seasonId,
          checkpoint.expectedFinishedCount, checkpoint.pageSize, checkpoint.nextOffset,
          checkpoint.completedPages, JSON.stringify(checkpoint.processedEventIds),
          checkpoint.status
        ]
      );
    }
  };
}

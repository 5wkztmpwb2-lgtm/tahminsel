import { createBsdArchiveCheckpoint, type BsdArchiveCheckpoint } from "./bsd-archive-checkpoint.js";
import type { BsdArchivePersistence } from "./bsd-archive-store.js";
import type { BsdArchivedEventRecord } from "./bsd-archive-record.js";

/** Minimal driver-neutral shape implemented by node-postgres, postgres.js wrappers, etc. */
export interface BsdPostgresExecutor {
  query(sql: string, values?: readonly unknown[]): Promise<unknown>;
  /** Optional transaction boundary supplied by a pool/client adapter. */
  transaction?<T>(work: (transactionExecutor: BsdPostgresExecutor) => Promise<T>): Promise<T>;
}

interface BsdPostgresCheckpointRow {
  source_id: string;
  league_id: number | string;
  season_id: number | string;
  expected_finished_count: number | string;
  page_size: number | string;
  next_offset: number | string;
  completed_pages: number | string;
  processed_event_ids: number[] | string;
  status: "pending" | "complete";
}

function rowsFrom<T>(result: unknown): T[] {
  if (!result || typeof result !== "object" || !("rows" in result) ||
      !Array.isArray((result as { rows: unknown }).rows)) {
    throw new Error("PostgreSQL executor must return a { rows } query result");
  }
  return (result as { rows: T[] }).rows;
}

function parseCheckpoint(row: BsdPostgresCheckpointRow): BsdArchiveCheckpoint {
  const parsedIds: unknown = typeof row.processed_event_ids === "string"
    ? JSON.parse(row.processed_event_ids)
    : row.processed_event_ids;
  const checkpoint: BsdArchiveCheckpoint = {
    sourceId: "bsd",
    leagueId: Number(row.league_id),
    seasonId: Number(row.season_id),
    expectedFinishedCount: Number(row.expected_finished_count),
    pageSize: Number(row.page_size),
    nextOffset: Number(row.next_offset),
    completedPages: Number(row.completed_pages),
    processedEventIds: Array.isArray(parsedIds) ? parsedIds.map(Number) : [],
    status: row.status
  };
  if (!Number.isSafeInteger(checkpoint.leagueId) || checkpoint.leagueId <= 0 ||
      !Number.isSafeInteger(checkpoint.seasonId) || checkpoint.seasonId <= 0 ||
      !Number.isSafeInteger(checkpoint.expectedFinishedCount) || checkpoint.expectedFinishedCount < 0 ||
      !Number.isSafeInteger(checkpoint.pageSize) || checkpoint.pageSize < 1 || checkpoint.pageSize > 200 ||
      !Number.isSafeInteger(checkpoint.nextOffset) || checkpoint.nextOffset < 0 ||
      checkpoint.nextOffset > checkpoint.expectedFinishedCount ||
      !Number.isSafeInteger(checkpoint.completedPages) || checkpoint.completedPages < 0 ||
      !Array.isArray(parsedIds) ||
      checkpoint.processedEventIds.some(id => !Number.isSafeInteger(id) || id <= 0) ||
      !["pending", "complete"].includes(checkpoint.status)) {
    throw new Error("Stored BSD archive checkpoint is invalid");
  }
  return checkpoint;
}

/**
 * PostgreSQL persistence adapter.
 * The caller supplies an authenticated database executor; this module never reads
 * environment variables or handles credentials. Writes are idempotent so a retry
 * after a partial page commit safely overwrites the same BSD source/event keys.
 */
export function createPostgresBsdArchivePersistence(
  executor: BsdPostgresExecutor
): BsdArchivePersistence & {
  loadCheckpoint(leagueId: number, seasonId: number): Promise<BsdArchiveCheckpoint | null>;
  commitPage(records: BsdArchivedEventRecord[], checkpoint: BsdArchiveCheckpoint, expectedCheckpoint: BsdArchiveCheckpoint): Promise<void>;
  createCheckpointIfAbsent(checkpoint: BsdArchiveCheckpoint): Promise<BsdArchiveCheckpoint>;
} {
  const upsertEvent = async (target: BsdPostgresExecutor, record: BsdArchivedEventRecord) => {
    await target.query(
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
  };

  const saveCheckpoint = async (target: BsdPostgresExecutor, checkpoint: BsdArchiveCheckpoint) => {
    await target.query(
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
  };

  return {
    async loadCheckpoint(leagueId, seasonId) {
      if (!Number.isSafeInteger(leagueId) || leagueId <= 0 ||
          !Number.isSafeInteger(seasonId) || seasonId <= 0) {
        throw new Error("leagueId and seasonId must be positive safe integers");
      }
      const result = await executor.query(
        `SELECT source_id, league_id, season_id, expected_finished_count, page_size,
          next_offset, completed_pages, processed_event_ids, status
        FROM bsd_archive_checkpoints
        WHERE source_id = 'bsd' AND league_id = $1 AND season_id = $2`,
        [leagueId, seasonId]
      );
      const found = rowsFrom<BsdPostgresCheckpointRow>(result);
      if (found.length === 0) return null;
      if (found.length !== 1) throw new Error("Duplicate BSD archive checkpoints returned");
      return parseCheckpoint(found[0]!);
    },

    async upsertEvent(record) {
      await upsertEvent(executor, record);
    },

    async saveCheckpoint(checkpoint) {
      await saveCheckpoint(executor, checkpoint);
    },

    async createCheckpointIfAbsent(checkpoint) {
      await executor.query(
        `INSERT INTO bsd_archive_checkpoints (
          source_id, league_id, season_id, expected_finished_count, page_size,
          next_offset, completed_pages, processed_event_ids, status, updated_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9, NOW())
        ON CONFLICT (source_id, league_id, season_id) DO NOTHING`,
        [
          checkpoint.sourceId, checkpoint.leagueId, checkpoint.seasonId,
          checkpoint.expectedFinishedCount, checkpoint.pageSize, checkpoint.nextOffset,
          checkpoint.completedPages, JSON.stringify(checkpoint.processedEventIds),
          checkpoint.status
        ]
      );
      const authoritative = await this.loadCheckpoint(checkpoint.leagueId, checkpoint.seasonId);
      if (!authoritative) throw new Error("BSD archive checkpoint initialization did not create or find a row");
      return authoritative;
    },

    async commitPage(records, checkpoint, expectedCheckpoint) {
      const writePage = async (target: BsdPostgresExecutor) => {
        for (const record of records) await upsertEvent(target, record);
        const result = await target.query(
          `UPDATE bsd_archive_checkpoints SET
            expected_finished_count = $1,
            page_size = $2,
            next_offset = $3,
            completed_pages = $4,
            processed_event_ids = $5::jsonb,
            status = $6,
            updated_at = NOW()
          WHERE source_id = $7 AND league_id = $8 AND season_id = $9
            AND expected_finished_count = $10 AND page_size = $11
            AND next_offset = $12 AND completed_pages = $13
            AND processed_event_ids = $14::jsonb`,
          [
            checkpoint.expectedFinishedCount, checkpoint.pageSize, checkpoint.nextOffset,
            checkpoint.completedPages, JSON.stringify(checkpoint.processedEventIds),
            checkpoint.status, checkpoint.sourceId, checkpoint.leagueId, checkpoint.seasonId,
            expectedCheckpoint.expectedFinishedCount, expectedCheckpoint.pageSize,
            expectedCheckpoint.nextOffset, expectedCheckpoint.completedPages,
            JSON.stringify(expectedCheckpoint.processedEventIds)
          ]
        );
        const affected = result && typeof result === "object" && "rowCount" in result
          ? Number((result as { rowCount: unknown }).rowCount)
          : result && typeof result === "object" && "rows" in result && Array.isArray((result as { rows: unknown }).rows)
            ? (result as { rows: unknown[] }).rows.length
            : Number.NaN;
        if (affected !== 1) {
          throw new Error("BSD archive checkpoint conflict: another worker advanced this league-season page");
        }
      };
      if (executor.transaction) await executor.transaction(writePage);
      else await writePage(executor);
    }
  };
}


/**
 * Loads an existing durable checkpoint or creates the initial one exactly once.
 * A changed upstream finished-match count is rejected rather than silently
 * resuming against a shifted pagination catalogue.
 */
export async function loadOrCreateBsdArchiveCheckpoint(
  persistence: ReturnType<typeof createPostgresBsdArchivePersistence>,
  input: {
    leagueId: number;
    seasonId: number;
    expectedFinishedCount: number;
    pageSize?: number;
  }
): Promise<BsdArchiveCheckpoint> {
  const existing = await persistence.loadCheckpoint(input.leagueId, input.seasonId);
  if (existing) {
    if (existing.expectedFinishedCount !== input.expectedFinishedCount) {
      throw new Error("BSD finished-match count changed; reconcile the archive before resuming");
    }
    if (input.pageSize !== undefined && existing.pageSize !== input.pageSize) {
      throw new Error("Stored BSD checkpoint page size differs from the requested page size");
    }
    return existing;
  }
  const initial = createBsdArchiveCheckpoint(input);
  const authoritative = await persistence.createCheckpointIfAbsent(initial);
  if (authoritative.expectedFinishedCount !== input.expectedFinishedCount) {
    throw new Error("BSD finished-match count changed; reconcile the archive before resuming");
  }
  if (input.pageSize !== undefined && authoritative.pageSize !== input.pageSize) {
    throw new Error("Stored BSD checkpoint page size differs from the requested page size");
  }
  return authoritative;
}

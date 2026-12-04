import { createBsdArchiveCheckpoint, type BsdArchiveCheckpoint } from "./bsd-archive-checkpoint.js";
import type { BsdArchivePersistence } from "./bsd-archive-store.js";
import type { BsdArchivedEventRecord } from "./bsd-archive-record.js";
import { createBsdArchiveCoverageReport } from "./bsd-archive-coverage-report.js";
import type { BsdEventCoverageSnapshot } from "./bsd-data-coverage.js";
import type { BsdArchiveDatabaseReport } from "./bsd-archive-database-report.js";

/** Minimal driver-neutral shape implemented by node-postgres, postgres.js wrappers, etc. */
export interface BsdPostgresExecutor {
  query(sql: string, values?: readonly unknown[]): Promise<unknown>;
  /** Optional transaction boundary supplied by a pool/client adapter. */
  transaction?<T>(work: (transactionExecutor: BsdPostgresExecutor) => Promise<T>): Promise<T>;
  withAdvisoryLock?<T>(lockKey: number, work: (lockedExecutor: BsdPostgresExecutor) => Promise<T>): Promise<T>;
}

interface BsdPostgresCheckpointRow {
  source_id: string;
  league_id: number | string;
  season_id: number | string;
  expected_finished_count: number | string;
  page_size: number | string;
  next_offset: number | string;
  completed_pages: number | string;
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
  const checkpoint: BsdArchiveCheckpoint = {
    sourceId: "bsd",
    leagueId: Number(row.league_id),
    seasonId: Number(row.season_id),
    expectedFinishedCount: Number(row.expected_finished_count),
    pageSize: Number(row.page_size),
    nextOffset: Number(row.next_offset),
    completedPages: Number(row.completed_pages),
    processedEventIds: [],
    status: row.status
  };
  if (!Number.isSafeInteger(checkpoint.leagueId) || checkpoint.leagueId <= 0 ||
      !Number.isSafeInteger(checkpoint.seasonId) || checkpoint.seasonId <= 0 ||
      !Number.isSafeInteger(checkpoint.expectedFinishedCount) || checkpoint.expectedFinishedCount < 0 ||
      !Number.isSafeInteger(checkpoint.pageSize) || checkpoint.pageSize < 1 || checkpoint.pageSize > 200 ||
      !Number.isSafeInteger(checkpoint.nextOffset) || checkpoint.nextOffset < 0 ||
      checkpoint.nextOffset > checkpoint.expectedFinishedCount ||
      !Number.isSafeInteger(checkpoint.completedPages) || checkpoint.completedPages < 0 ||
      !["pending", "complete"].includes(checkpoint.status)) {
    throw new Error("Stored BSD archive checkpoint is invalid");
  }
  return checkpoint;
}

function checkpointEventInsertSql(leagueId: number, seasonId: number, eventIds: number[]): string {
  if (!Number.isSafeInteger(leagueId) || leagueId <= 0 ||
      !Number.isSafeInteger(seasonId) || seasonId <= 0 ||
      eventIds.some(id => !Number.isSafeInteger(id) || id <= 0)) {
    throw new Error("BSD checkpoint event ledger IDs must be positive safe integers");
  }
  const tuples = eventIds.map(eventId => `('bsd', ${leagueId}, ${seasonId}, ${eventId})`);
  return `INSERT INTO bsd_archive_checkpoint_events (source_id, league_id, season_id, event_id)
    VALUES ${tuples.join(", ")}
    ON CONFLICT (source_id, league_id, season_id, event_id) DO NOTHING
    RETURNING event_id`;
}

function eventIdsFrom(result: unknown): number[] {
  const rows = rowsFrom<{ event_id: number | string }>(result);
  const ids = rows.map(row => Number(row.event_id));
  if (ids.some(id => !Number.isSafeInteger(id) || id <= 0)) {
    throw new Error("Stored BSD archive checkpoint event IDs are invalid");
  }
  return ids.sort((a, b) => a - b);
}

/**
 * PostgreSQL persistence adapter.
 * The caller supplies an authenticated database executor; this module never reads
 * environment variables or handles credentials. Writes are idempotent so a retry
 * after a partial page commit safely overwrites the same BSD source/event keys.
 */
export function createPostgresBsdArchivePersistence(
  executor: BsdPostgresExecutor,
  repairLockEnabled = true
): BsdArchivePersistence & {
  loadCheckpoint(leagueId: number, seasonId: number): Promise<BsdArchiveCheckpoint | null>;
  commitPage(records: BsdArchivedEventRecord[], checkpoint: BsdArchiveCheckpoint, expectedCheckpoint: BsdArchiveCheckpoint): Promise<void>;
  createCheckpointIfAbsent(checkpoint: BsdArchiveCheckpoint): Promise<BsdArchiveCheckpoint>;
  listEventsWithFailedSections(limit: number): Promise<BsdArchivedEventRecord[]>;
  runRepairExclusive?<T>(work: (lockedPersistence: {
    listEventsWithFailedSections(limit: number): Promise<BsdArchivedEventRecord[]>;
    upsertEvent(record: BsdArchivedEventRecord): Promise<void>;
  }) => Promise<T>): Promise<T>;
  createCoverageAndIntegrityReport(leagueId: number, seasonId: number): Promise<BsdArchiveDatabaseReport>;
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
        next_offset, completed_pages, status, updated_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW())
      ON CONFLICT (source_id, league_id, season_id) DO UPDATE SET
        expected_finished_count = EXCLUDED.expected_finished_count,
        page_size = EXCLUDED.page_size,
        next_offset = EXCLUDED.next_offset,
        completed_pages = EXCLUDED.completed_pages,
        status = EXCLUDED.status,
        updated_at = NOW()`,
      [
        checkpoint.sourceId, checkpoint.leagueId, checkpoint.seasonId,
        checkpoint.expectedFinishedCount, checkpoint.pageSize, checkpoint.nextOffset,
        checkpoint.completedPages, checkpoint.status
      ]
    );
  };

  const persistence: ReturnType<typeof createPostgresBsdArchivePersistence> = {
    ...(repairLockEnabled ? {
      runRepairExclusive: async <T>(work: (lockedPersistence: {
        listEventsWithFailedSections(limit: number): Promise<BsdArchivedEventRecord[]>;
        upsertEvent(record: BsdArchivedEventRecord): Promise<void>;
      }) => Promise<T>): Promise<T> => {
        if (!executor.withAdvisoryLock) {
          throw new Error("BSD archive repair requires a session advisory-lock capable PostgreSQL executor");
        }
        return executor.withAdvisoryLock(1112757330, lockedExecutor => {
          const lockedPersistence = createPostgresBsdArchivePersistence(lockedExecutor, false);
          return work(lockedPersistence);
        });
      }
    } : {}),

    async loadCheckpoint(leagueId, seasonId) {
      if (!Number.isSafeInteger(leagueId) || leagueId <= 0 ||
          !Number.isSafeInteger(seasonId) || seasonId <= 0) {
        throw new Error("leagueId and seasonId must be positive safe integers");
      }
      const result = await executor.query(
        `SELECT source_id, league_id, season_id, expected_finished_count, page_size,
          next_offset, completed_pages, status
        FROM bsd_archive_checkpoints
        WHERE source_id = 'bsd' AND league_id = $1 AND season_id = $2`,
        [leagueId, seasonId]
      );
      const found = rowsFrom<BsdPostgresCheckpointRow>(result);
      if (found.length === 0) return null;
      if (found.length !== 1) throw new Error("Duplicate BSD archive checkpoints returned");
      const checkpoint = parseCheckpoint(found[0]!);
      const ledger = await executor.query(
        `SELECT event_id FROM bsd_archive_checkpoint_events
        WHERE source_id = 'bsd' AND league_id = $1 AND season_id = $2
        ORDER BY event_id`,
        [leagueId, seasonId]
      );
      checkpoint.processedEventIds = eventIdsFrom(ledger);
      if (checkpoint.processedEventIds.length !== checkpoint.nextOffset) {
        throw new Error("BSD checkpoint event ledger does not match its committed offset");
      }
      return checkpoint;
    },

    async upsertEvent(record) {
      await upsertEvent(executor, record);
    },

    async listEventsWithFailedSections(limit) {
      if (!Number.isSafeInteger(limit) || limit < 1 || limit > 500) {
        throw new Error("repair limit must be an integer between 1 and 500");
      }
      const result = await executor.query(
        `SELECT raw_record FROM bsd_archive_events
        WHERE source_id = 'bsd'
          AND EXISTS (
            SELECT 1 FROM jsonb_each(COALESCE(raw_record->'sectionFetchStatus', '{}'::jsonb)) AS section(key, value)
            WHERE section.value->>'state' = 'failed'
          )
        ORDER BY updated_at ASC
        LIMIT $1`,
        [limit]
      );
      return rowsFrom<{ raw_record: BsdArchivedEventRecord | string }>(result).map(row => {
        const record = typeof row.raw_record === "string" ? JSON.parse(row.raw_record) as BsdArchivedEventRecord : row.raw_record;
        if (!record || record.sourceId !== "bsd" || !Number.isSafeInteger(record.sourceEventId) ||
            !record.sectionFetchStatus || typeof record.sectionFetchStatus !== "object") {
          throw new Error("Stored BSD archive event is invalid for section repair");
        }
        return record;
      });
    },


    async createCoverageAndIntegrityReport(leagueId, seasonId) {
      if (!Number.isSafeInteger(leagueId) || leagueId <= 0 ||
          !Number.isSafeInteger(seasonId) || seasonId <= 0) {
        throw new Error("leagueId and seasonId must be positive safe integers");
      }
      const aggregateResult = await executor.query(
        `SELECT
          COUNT(*)::integer AS archived_record_count,
          COUNT(*) FILTER (WHERE match_status = 'finished')::integer AS finished_record_count,
          COUNT(*) FILTER (
            WHERE record_key IS DISTINCT FROM 'bsd:event:' || source_event_id::text
              OR raw_record->>'recordKey' IS DISTINCT FROM record_key
          )::integer AS record_key_mismatch_count,
          COUNT(*) FILTER (
            WHERE raw_record->>'sourceId' IS DISTINCT FROM source_id
          )::integer AS source_identity_mismatch_count,
          COUNT(*) FILTER (
            WHERE raw_record->>'sourceEventId' IS DISTINCT FROM source_event_id::text
          )::integer AS source_event_id_mismatch_count,
          COUNT(*) FILTER (
            WHERE jsonb_typeof(raw_record->'coverage') IS DISTINCT FROM 'object'
              OR jsonb_typeof(raw_record->'coverage'->'availability') IS DISTINCT FROM 'array'
              OR jsonb_typeof(raw_record->'coverage'->'statKeys') IS DISTINCT FROM 'array'
              OR jsonb_typeof(raw_record->'coverage'->'oddsMarkets') IS DISTINCT FROM 'array'
              OR (jsonb_typeof(raw_record->'coverage'->'completeness') IS DISTINCT FROM 'number'
                AND jsonb_typeof(raw_record->'coverage'->'completeness') IS DISTINCT FROM 'null')
          )::integer AS coverage_shape_mismatch_count,
          COUNT(*) FILTER (
            WHERE raw_record->'coverage'->>'sourceId' IS DISTINCT FROM source_id
              OR raw_record->'coverage'->>'eventId' IS DISTINCT FROM source_event_id::text
          )::integer AS coverage_identity_mismatch_count,
          COUNT(*) FILTER (
            WHERE jsonb_typeof(raw_record->'sections') IS DISTINCT FROM 'object'
          )::integer AS sections_shape_mismatch_count,
          COUNT(*) FILTER (
            WHERE jsonb_typeof(raw_record->'sectionFetchStatus') IS DISTINCT FROM 'object'
          )::integer AS section_status_shape_mismatch_count,
          COUNT(*) FILTER (
            WHERE jsonb_typeof(raw_record->'presentSections') IS DISTINCT FROM 'array'
          )::integer AS present_sections_shape_mismatch_count,
          COUNT(*) FILTER (WHERE failed.failed_count > 0)::integer AS events_with_failed_sections,
          COALESCE(SUM(failed.failed_count), 0)::integer AS failed_section_count
        FROM bsd_archive_events AS event
        CROSS JOIN LATERAL (
          SELECT COUNT(*) FILTER (WHERE section.value->>'state' = 'failed')::integer AS failed_count
          FROM jsonb_each(
            CASE WHEN jsonb_typeof(event.raw_record->'sectionFetchStatus') = 'object'
              THEN event.raw_record->'sectionFetchStatus' ELSE '{}'::jsonb END
          ) AS section(key, value)
        ) AS failed
        WHERE event.source_id = 'bsd' AND event.league_id = $1 AND event.season_id = $2`,
        [leagueId, seasonId]
      );
      const aggregateRows = rowsFrom<{
        archived_record_count: number | string;
        finished_record_count: number | string;
        record_key_mismatch_count: number | string;
        source_identity_mismatch_count: number | string;
        source_event_id_mismatch_count: number | string;
        coverage_shape_mismatch_count: number | string;
        coverage_identity_mismatch_count: number | string;
        sections_shape_mismatch_count: number | string;
        section_status_shape_mismatch_count: number | string;
        present_sections_shape_mismatch_count: number | string;
        events_with_failed_sections: number | string;
        failed_section_count: number | string;
      }>(aggregateResult);
      if (aggregateRows.length !== 1) throw new Error("BSD archive integrity aggregate did not return one row");
      const aggregate = aggregateRows[0]!;
      const count = (value: number | string): number => {
        const parsed = Number(value);
        if (!Number.isSafeInteger(parsed) || parsed < 0) throw new Error("BSD archive integrity count is invalid");
        return parsed;
      };
      const integrity = {
        archivedRecordCount: count(aggregate.archived_record_count),
        finishedRecordCount: count(aggregate.finished_record_count),
        recordKeyMismatchCount: count(aggregate.record_key_mismatch_count),
        sourceIdentityMismatchCount: count(aggregate.source_identity_mismatch_count),
        sourceEventIdMismatchCount: count(aggregate.source_event_id_mismatch_count),
        coverageShapeMismatchCount: count(aggregate.coverage_shape_mismatch_count),
        coverageIdentityMismatchCount: count(aggregate.coverage_identity_mismatch_count),
        sectionsShapeMismatchCount: count(aggregate.sections_shape_mismatch_count),
        sectionStatusShapeMismatchCount: count(aggregate.section_status_shape_mismatch_count),
        presentSectionsShapeMismatchCount: count(aggregate.present_sections_shape_mismatch_count),
        eventsWithFailedSections: count(aggregate.events_with_failed_sections),
        failedSectionCount: count(aggregate.failed_section_count)
      };
      const integrityIssueCount =
        integrity.recordKeyMismatchCount +
        integrity.sourceIdentityMismatchCount +
        integrity.sourceEventIdMismatchCount +
        integrity.coverageShapeMismatchCount +
        integrity.coverageIdentityMismatchCount +
        integrity.sectionsShapeMismatchCount +
        integrity.sectionStatusShapeMismatchCount +
        integrity.presentSectionsShapeMismatchCount;

      const coverageResult = await executor.query(
        `SELECT raw_record->'coverage' AS coverage
        FROM bsd_archive_events
        WHERE source_id = 'bsd' AND league_id = $1 AND season_id = $2
          AND match_status = 'finished'
          AND jsonb_typeof(raw_record->'coverage') = 'object'
          AND raw_record->'coverage'->>'sourceId' = 'bsd'
          AND raw_record->'coverage'->>'eventId' = source_event_id::text
          AND jsonb_typeof(raw_record->'coverage'->'availability') = 'array'
          AND jsonb_typeof(raw_record->'coverage'->'statKeys') = 'array'
          AND jsonb_typeof(raw_record->'coverage'->'oddsMarkets') = 'array'
        ORDER BY source_event_id`,
        [leagueId, seasonId]
      );
      const snapshots = rowsFrom<{ coverage: BsdEventCoverageSnapshot | string }>(coverageResult)
        .map(row => typeof row.coverage === "string"
          ? JSON.parse(row.coverage) as BsdEventCoverageSnapshot
          : row.coverage);

      return {
        coverage: createBsdArchiveCoverageReport(leagueId, seasonId, snapshots),
        integrity: { ...integrity, integrityIssueCount }
      };
    },

    async saveCheckpoint(checkpoint) {
      if (!executor.transaction) {
        throw new Error("BSD checkpoint writes require a transaction-capable PostgreSQL executor");
      }
      await executor.transaction(async target => {
        for (const eventId of checkpoint.processedEventIds) {
          const inserted = await target.query(
            checkpointEventInsertSql(checkpoint.leagueId, checkpoint.seasonId, [eventId])
          );
          if (rowsFrom<{ event_id: number | string }>(inserted).length !== 1) {
            throw new Error("BSD checkpoint event ledger contains a duplicate event ID");
          }
        }
        await saveCheckpoint(target, checkpoint);
      });
    },

    async createCheckpointIfAbsent(checkpoint) {
      await executor.query(
        `INSERT INTO bsd_archive_checkpoints (
          source_id, league_id, season_id, expected_finished_count, page_size,
          next_offset, completed_pages, status, updated_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW())
        ON CONFLICT (source_id, league_id, season_id) DO NOTHING`,
        [
          checkpoint.sourceId, checkpoint.leagueId, checkpoint.seasonId,
          checkpoint.expectedFinishedCount, checkpoint.pageSize, checkpoint.nextOffset,
          checkpoint.completedPages, checkpoint.status
        ]
      );
      const authoritative = await this.loadCheckpoint(checkpoint.leagueId, checkpoint.seasonId);
      if (!authoritative) throw new Error("BSD archive checkpoint initialization did not create or find a row");
      return authoritative;
    },

    async commitPage(records, checkpoint, expectedCheckpoint) {
      const writePage = async (target: BsdPostgresExecutor) => {
        for (const record of records) await upsertEvent(target, record);
        if (records.length > 0) {
          const ledgerResult = await target.query(
            checkpointEventInsertSql(
              checkpoint.leagueId,
              checkpoint.seasonId,
              records.map(record => record.sourceEventId)
            )
          );
          if (rowsFrom<{ event_id: number | string }>(ledgerResult).length !== records.length) {
            throw new Error("BSD archive page contains an event already committed in this league-season");
          }
        }
        const result = await target.query(
          `UPDATE bsd_archive_checkpoints SET
            expected_finished_count = $1,
            page_size = $2,
            next_offset = $3,
            completed_pages = $4,
            status = $5,
            updated_at = NOW()
          WHERE source_id = $6 AND league_id = $7 AND season_id = $8
            AND expected_finished_count = $9 AND page_size = $10
            AND next_offset = $11 AND completed_pages = $12`,
          [
            checkpoint.expectedFinishedCount, checkpoint.pageSize, checkpoint.nextOffset,
            checkpoint.completedPages, checkpoint.status,
            checkpoint.sourceId, checkpoint.leagueId, checkpoint.seasonId,
            expectedCheckpoint.expectedFinishedCount, expectedCheckpoint.pageSize,
            expectedCheckpoint.nextOffset, expectedCheckpoint.completedPages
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
      if (!executor.transaction) {
        throw new Error("BSD archive page commits require a transaction-capable PostgreSQL executor");
      }
      await executor.transaction(writePage);
    }
  };

  return persistence;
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

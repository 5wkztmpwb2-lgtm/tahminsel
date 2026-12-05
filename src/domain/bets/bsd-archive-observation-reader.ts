import type { ExpertDataObservation } from "../engines/bot-contracts.js";
import type { BsdPostgresExecutor } from "./bsd-postgres-archive-persistence.js";
import type { BsdArchivedEventRecord } from "./bsd-archive-record.js";
import { mapBsdArchiveRecordToObservations } from "./bsd-archive-observation-adapter.js";

function rowsFrom<T>(result: unknown): T[] {
  if (!result || typeof result !== "object" || !("rows" in result) ||
      !Array.isArray((result as { rows: unknown }).rows)) {
    throw new Error("BSD archive reader expected a PostgreSQL { rows } result");
  }
  return (result as { rows: T[] }).rows;
}

export interface BsdArchiveObservationPage {
  observations: ExpertDataObservation[];
  scannedRecords: number;
  mappedRecords: number;
  nextOffset: number | null;
}

/** Read-only, paged projection. It never updates archive rows or checkpoints. */
export async function readBsdArchiveObservationPage(
  executor: Pick<BsdPostgresExecutor, "query">,
  options: { limit?: number; offset?: number } = {},
): Promise<BsdArchiveObservationPage> {
  const limit = options.limit ?? 500;
  const offset = options.offset ?? 0;
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 5000 ||
      !Number.isSafeInteger(offset) || offset < 0) {
    throw new Error("BSD archive observation page requires limit 1..5000 and non-negative offset");
  }
  const result = await executor.query(
    `SELECT raw_record
     FROM bsd_archive_events
     WHERE source_id = 'bsd' AND match_status = 'finished'
       AND present_sections @> ARRAY['event']::text[]
     ORDER BY source_event_id
     LIMIT $1 OFFSET $2`,
    [limit, offset],
  );
  const rows = rowsFrom<{ raw_record: BsdArchivedEventRecord | string }>(result);
  const observations: ExpertDataObservation[] = [];
  let mappedRecords = 0;
  for (const row of rows) {
    const record = typeof row.raw_record === "string"
      ? JSON.parse(row.raw_record) as BsdArchivedEventRecord
      : row.raw_record;
    const mapped = mapBsdArchiveRecordToObservations(record);
    if (mapped.length > 0) mappedRecords += 1;
    observations.push(...mapped);
  }
  return {
    observations,
    scannedRecords: rows.length,
    mappedRecords,
    nextOffset: rows.length === limit ? offset + rows.length : null,
  };
}

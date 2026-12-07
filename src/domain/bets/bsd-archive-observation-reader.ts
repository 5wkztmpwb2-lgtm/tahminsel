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
function positiveId(value: unknown): string | null {
  const parsed = typeof value === "number" ? value :
    typeof value === "string" && /^\d+$/.test(value) ? Number(value) : NaN;
  return Number.isSafeInteger(parsed) && parsed > 0 ? String(parsed) : null;
}
function parseRecord(value: unknown): BsdArchivedEventRecord | null {
  try {
    const parsed = typeof value === "string" ? JSON.parse(value) : value;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    return parsed as BsdArchivedEventRecord;
  } catch { return null; }
}
export interface BsdArchiveObservationPage {
  observations: ExpertDataObservation[];
  scannedRecords: number;
  mappedRecords: number;
  rejectedRecords: number;
  nextOffset: number | null;
}
export interface BsdArchiveObservationReadOptions {
  leagueId: string;
  seasonId: string;
  limit?: number;
  offset?: number;
  /** Explicitly include older seasons within the same league; team/date filters remain mandatory downstream. */
  includePriorSeasons?: boolean;
}
/** Read-only, league/season-isolated projection. Never updates archive rows/checkpoints. */
export async function readBsdArchiveObservationPage(
  executor: Pick<BsdPostgresExecutor, "query">,
  options: BsdArchiveObservationReadOptions,
): Promise<BsdArchiveObservationPage> {
  const limit = options.limit ?? 500, offset = options.offset ?? 0;
  const includePriorSeasons = options.includePriorSeasons === true;
  const leagueId = positiveId(options.leagueId), seasonId = positiveId(options.seasonId);
  if (!leagueId || !seasonId)
    throw new Error("BSD archive reader requires positive target leagueId and seasonId; cross-season reads are disabled");
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 5000 ||
      !Number.isSafeInteger(offset) || offset < 0)
    throw new Error("BSD archive observation page requires limit 1..5000 and non-negative offset");

  const result = await executor.query(
    `SELECT record_key, source_id, source_event_id, league_id, season_id, match_status,
            present_sections, raw_record
     FROM bsd_archive_events
     WHERE source_id = 'bsd' AND match_status = 'finished'
       AND league_id = $1
       AND ($2::bigint IS NULL OR season_id = $2)
     ORDER BY source_event_id DESC
     LIMIT $3 OFFSET $4`,
    [Number(leagueId), includePriorSeasons ? null : Number(seasonId), limit, offset],
  );
  const rows = rowsFrom<{
    record_key: string; source_id: string; source_event_id: number | string; league_id: number | string;
    season_id: number | string | null; match_status: string; present_sections: string[];
    raw_record: BsdArchivedEventRecord | string;
  }>(result);
  const observations: ExpertDataObservation[] = [];
  const seen = new Set<string>();
  let mappedRecords = 0, rejectedRecords = 0;
  for (const row of rows) {
    const record = parseRecord(row.raw_record);
    const sourceEventId = positiveId(row.source_event_id), rowLeagueId = positiveId(row.league_id);
    const rowSeasonId = row.season_id === null ? null : positiveId(row.season_id);
    const envelopeSeasonId = record?.seasonId == null ? null : positiveId(record.seasonId);
    const seasonMatches = !!rowSeasonId && envelopeSeasonId === rowSeasonId &&
      (includePriorSeasons || rowSeasonId === seasonId);
    const envelopeLeagueId = record ? positiveId(record.leagueId) : null;
    const envelopeEventId = record ? positiveId(record.sourceEventId) : null;
    const rowSections = Array.isArray(row.present_sections) ? row.present_sections : [];
    const recordSections = record && Array.isArray(record.presentSections) ? record.presentSections : [];
    const sectionsMatch = rowSections.length === recordSections.length &&
      new Set(rowSections).size === rowSections.length && new Set(recordSections).size === recordSections.length &&
      [...rowSections].sort().every((section, index) => section === [...recordSections].sort()[index]);
    const valid = !!record && !!sourceEventId && !!rowLeagueId && row.source_id === "bsd" &&
      row.record_key === `bsd:event:${sourceEventId}` &&
      record.recordKey === row.record_key && record.sourceId === "bsd" &&
      record.sourceEventId === Number(sourceEventId) &&
      Number(rowLeagueId) === Number(leagueId) &&
      envelopeLeagueId === rowLeagueId &&
      seasonMatches &&
      row.match_status === "finished" && record.matchStatus === "finished" &&
      rowSections.includes("event") && recordSections.includes("event") && sectionsMatch;
    if (!valid || !record || !sourceEventId || seen.has(sourceEventId)) {
      rejectedRecords++;
      continue;
    }
    seen.add(sourceEventId);
    const mapped = mapBsdArchiveRecordToObservations(record);
    if (mapped.length > 0) {
      mappedRecords++;
      observations.push(...mapped);
    } else {
      rejectedRecords++;
    }
  }
  return {
    observations, scannedRecords: rows.length, mappedRecords, rejectedRecords,
    nextOffset: rows.length === limit ? offset + rows.length : null,
  };
}

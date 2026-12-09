import type {
  ImportedArchiveMatch,
  ImportedArchiveMetric,
} from "./imported-archive-observation-adapter.js";

export interface LegacyArchiveMatchLike {
  home_team: string;
  away_team: string;
  home_goals: number;
  away_goals: number;
  ht_home_goals?: number | null;
  ht_away_goals?: number | null;
  match_date?: string | null;
  stats?: Record<string, unknown>;
}

export interface LegacyArchiveImportOptions {
  sourceId: string;
  /** Exact, pre-verified team-name to stable provider/team-ID mapping. No fuzzy matching. */
  teamIdByNormalizedName: Readonly<Record<string, string>>;
}

export interface LegacyArchiveImportResult {
  records: ImportedArchiveMatch[];
  rejected: Array<{ row: number; reason: string }>;
}

const LEGACY_STAT_FIELDS: ReadonlyArray<{
  keys: readonly string[];
  metric: ImportedArchiveMetric;
}> = [
  { keys: ["korner", "corners"], metric: "corners" },
  { keys: ["sut", "şut", "shots"], metric: "shots" },
  { keys: ["isabetli_sut", "isabetli_şut", "shots_on_target"], metric: "shots_on_target" },
  { keys: ["faul", "fauller", "fouls"], metric: "fouls" },
  { keys: ["ofsayt", "offsides"], metric: "offsides" },
  { keys: ["sari_kart", "sarı_kart", "yellow_cards"], metric: "yellow_cards" },
  { keys: ["kirmizi_kart", "kırmızı_kart", "red_cards"], metric: "red_cards" },
];

function normalizedTeamKey(value: string): string {
  return value.normalize("NFKC").trim().toLocaleLowerCase("tr-TR").replace(/\s+/g, " ");
}

function validScore(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

function readTotal(value: unknown): number | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  const total = (value as Record<string, unknown>).total;
  return validScore(total) ? total : null;
}

/**
 * Bridges the ArchiveMatch shape used by the supplied Python examples into the
 * normalized imported-archive contract. Team names must resolve through an
 * exact ID map; aggregate match statistics stay match-level and are never
 * copied onto both teams. Aggregate "kart" is intentionally not guessed into
 * yellow/red counts.
 */
export function normalizeLegacyArchiveMatches(
  rows: readonly LegacyArchiveMatchLike[],
  options: LegacyArchiveImportOptions,
): LegacyArchiveImportResult {
  const records: ImportedArchiveMatch[] = [];
  const rejected: Array<{ row: number; reason: string }> = [];
  const seenEvents = new Set<string>();

  if (!Array.isArray(rows) || typeof options?.sourceId !== "string" ||
      !options.sourceId.trim() || !options.teamIdByNormalizedName) {
    return { records: [], rejected: [{ row: 0, reason: "invalid_import_options_or_rows" }] };
  }

  rows.forEach((row, index) => {
    const homeName = typeof row?.home_team === "string" ? row.home_team.trim() : "";
    const awayName = typeof row?.away_team === "string" ? row.away_team.trim() : "";
    const homeTeamId = options.teamIdByNormalizedName[normalizedTeamKey(homeName)];
    const awayTeamId = options.teamIdByNormalizedName[normalizedTeamKey(awayName)];
    const date = typeof row?.match_date === "string" ? row.match_date.trim() : "";
    const playedAt = date && Number.isFinite(Date.parse(date)) ? new Date(date).toISOString() : null;

    if (!homeName || !awayName || !homeTeamId || !awayTeamId || homeTeamId === awayTeamId ||
        !playedAt || !validScore(row.home_goals) || !validScore(row.away_goals)) {
      rejected.push({ row: index + 1, reason: "team_id_date_or_full_time_score_unresolved" });
      return;
    }

    const eventKey = [playedAt, homeTeamId, awayTeamId].join(":");
    if (seenEvents.has(eventKey)) {
      rejected.push({ row: index + 1, reason: "duplicate_fixture_identity" });
      return;
    }
    seenEvents.add(eventKey);

    const stats: NonNullable<ImportedArchiveMatch["stats"]> = {};
    const matchStats: Partial<Record<ImportedArchiveMetric, number>> = {};
    for (const mapping of LEGACY_STAT_FIELDS) {
      const key = mapping.keys.find((candidate) =>
        row.stats && Object.prototype.hasOwnProperty.call(row.stats, candidate),
      );
      if (!key) continue;
      const value = readTotal(row.stats?.[key]);
      if (value === null) {
        rejected.push({ row: index + 1, reason: `invalid_or_missing_total:${key}` });
        continue;
      }
      matchStats[mapping.metric] = value;
    }
    if (Object.keys(matchStats).length > 0) {
      stats.match = { full_time: matchStats };
    }

    const hasHalfTime = validScore(row.ht_home_goals) && validScore(row.ht_away_goals) &&
      row.ht_home_goals <= row.home_goals && row.ht_away_goals <= row.away_goals;
    if ((row.ht_home_goals !== undefined && row.ht_home_goals !== null ||
        row.ht_away_goals !== undefined && row.ht_away_goals !== null) && !hasHalfTime) {
      rejected.push({ row: index + 1, reason: "invalid_or_incomplete_half_time_score" });
      return;
    }

    records.push({
      sourceId: options.sourceId.trim(),
      sourceEventId: eventKey,
      sourceEventIdKind: "derived",
      matchId: eventKey,
      playedAt,
      homeTeamId,
      awayTeamId,
      fullTimeScore: { home: row.home_goals, away: row.away_goals },
      ...(hasHalfTime ? { halfTimeScore: { home: row.ht_home_goals!, away: row.ht_away_goals! } } : {}),
      ...(Object.keys(stats).length > 0 ? { stats } : {}),
    });
  });

  return { records, rejected };
}

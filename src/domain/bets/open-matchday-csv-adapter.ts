import type { ImportedArchiveMatch, ImportedArchiveMetric } from "./imported-archive-observation-adapter.js";
import type { ExternalMatchIdentity } from "./match-identity-registry.js";
import { mapImportedArchiveToObservations, type ImportedArchiveObservationResult } from "./imported-archive-observation-adapter.js";

export interface OpenMatchdayImportOptions {
  /** Stable dataset identity, e.g. open-matchday:ENG_1_premier-league:2627. */
  sourceId: string;
  /** Exact normalized team-name to stable Tahminsel team ID map. No fuzzy matching. */
  teamIdByNormalizedName: Readonly<Record<string, string>>;
  /** Explicit Tahminsel competition mapping; never parsed from sourceId. */
  competitionKey: string;
  /** Explicit Tahminsel season mapping; never parsed from sourceId. */
  seasonKey: string;
  /** Optional immutable dataset release/version. */
  sourceVersion?: string;
}

export interface OpenMatchdayImportResult extends ImportedArchiveObservationResult {
  records: ImportedArchiveMatch[];
  sourceIdentities: ExternalMatchIdentity[];
  rejectedRows: Array<{ row: number; reason: string }>;
}

const STAT_FIELDS: ReadonlyArray<{
  csv: string;
  metric: ImportedArchiveMetric;
  side: "home" | "away";
}> = [
  { csv: "home_shots", metric: "shots", side: "home" },
  { csv: "away_shots", metric: "shots", side: "away" },
  { csv: "home_shots_on_target", metric: "shots_on_target", side: "home" },
  { csv: "away_shots_on_target", metric: "shots_on_target", side: "away" },
  { csv: "home_fouls", metric: "fouls", side: "home" },
  { csv: "away_fouls", metric: "fouls", side: "away" },
  { csv: "home_corners", metric: "corners", side: "home" },
  { csv: "away_corners", metric: "corners", side: "away" },
  { csv: "home_yellow", metric: "yellow_cards", side: "home" },
  { csv: "away_yellow", metric: "yellow_cards", side: "away" },
  { csv: "home_red", metric: "red_cards", side: "home" },
  { csv: "away_red", metric: "red_cards", side: "away" },
];

function normalizeTeamKey(value: string): string {
  return value.normalize("NFKC").trim().toLocaleLowerCase("tr-TR").replace(/\s+/g, " ");
}

export function parseCsvRows(csv: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;

  for (let index = 0; index < csv.length; index += 1) {
    const char = csv[index];
    if (quoted) {
      if (char === '"' && csv[index + 1] === '"') {
        field += '"';
        index += 1;
      } else if (char === '"') {
        quoted = false;
      } else {
        field += char;
      }
    } else if (char === '"' && field.length === 0) {
      quoted = true;
    } else if (char === ",") {
      row.push(field);
      field = "";
    } else if (char === "\n") {
      row.push(field.replace(/\r$/, ""));
      if (row.some((cell) => cell.trim() !== "")) rows.push(row);
      row = [];
      field = "";
    } else {
      field += char;
    }
  }

  if (quoted) throw new Error("CSV contains an unterminated quoted field");
  if (field.length > 0 || row.length > 0) {
    row.push(field.replace(/\r$/, ""));
    if (row.some((cell) => cell.trim() !== "")) rows.push(row);
  }
  return rows;
}

function optionalCount(value: string | undefined): number | undefined {
  if (value === undefined || value.trim() === "") return undefined;
  if (!/^\d+$/.test(value.trim())) return undefined;
  const parsed = Number(value.trim());
  return Number.isSafeInteger(parsed) ? parsed : undefined;
}

/**
 * Imports the published Open-Matchday results CSV format.
 * No network access is performed here: callers provide the CSV bytes after
 * checking the dataset's current terms and attribution requirements.
 * Every accepted observation remains secondary; missing CSV cells stay absent.
 */
export function importOpenMatchdayResultsCsv(
  csv: string,
  options: OpenMatchdayImportOptions,
): OpenMatchdayImportResult {
  if (typeof csv !== "string" || !csv.trim() ||
      typeof options?.sourceId !== "string" || !options.sourceId.trim() ||
      !options.sourceId.startsWith("open-matchday:") ||
      !options.competitionKey?.trim() || !options.seasonKey?.trim() ||
      !options.teamIdByNormalizedName || typeof options.teamIdByNormalizedName !== "object") {
    return {
      records: [], sourceIdentities: [], observations: [], acceptedRecords: 0,
      rejectedRecords: [], rejectedRows: [{ row: 0, reason: "invalid_csv_or_import_options" }],
    };
  }

  let rows: string[][];
  try {
    rows = parseCsvRows(csv);
  } catch {
    return {
      records: [], sourceIdentities: [], observations: [], acceptedRecords: 0,
      rejectedRecords: [], rejectedRows: [{ row: 0, reason: "malformed_csv_quoting" }],
    };
  }

  if (rows.length < 2) {
    return {
      records: [], sourceIdentities: [], observations: [], acceptedRecords: 0,
      rejectedRecords: [], rejectedRows: [{ row: 0, reason: "csv_has_no_data_rows" }],
    };
  }

  const headerRow = rows[0];
  if (!headerRow) {
    return {
      records: [], sourceIdentities: [], observations: [], acceptedRecords: 0,
      rejectedRecords: [], rejectedRows: [{ row: 0, reason: "csv_header_missing" }],
    };
  }
  const headers = headerRow.map((header) => header.trim().replace(/^\uFEFF/, ""));
  const headerIndex = new Map(headers.map((header, index) => [header, index]));
  const required = ["date", "home", "away", "ft_home", "ft_away"];
  const missing = required.filter((key) => !headerIndex.has(key));
  if (missing.length > 0 || new Set(headers).size !== headers.length) {
    return {
      records: [], sourceIdentities: [], observations: [], acceptedRecords: 0,
      rejectedRecords: [], rejectedRows: [{
        row: 1,
        reason: missing.length > 0 ? `missing_required_columns:${missing.join(",")}` : "duplicate_csv_columns",
      }],
    };
  }

  const records: ImportedArchiveMatch[] = [];
  const sourceIdentities: ExternalMatchIdentity[] = [];
  const rejectedRows: OpenMatchdayImportResult["rejectedRows"] = [];
  const providerScope = options.sourceId.trim().slice("open-matchday:".length);
  if (!providerScope) {
    return {
      records: [], sourceIdentities: [], observations: [], acceptedRecords: 0,
      rejectedRecords: [], rejectedRows: [{ row: 0, reason: "open_matchday_source_scope_missing" }],
    };
  }
  const seen = new Set<string>();

  const read = (cells: string[], key: string): string =>
    cells[headerIndex.get(key) ?? -1] ?? "";

  rows.slice(1).forEach((cells, index) => {
    const rowNumber = index + 2;
    const date = read(cells, "date").trim();
    const homeName = read(cells, "home").trim();
    const awayName = read(cells, "away").trim();
    const homeTeamId = options.teamIdByNormalizedName[normalizeTeamKey(homeName)];
    const awayTeamId = options.teamIdByNormalizedName[normalizeTeamKey(awayName)];
    const homeGoals = optionalCount(read(cells, "ft_home"));
    const awayGoals = optionalCount(read(cells, "ft_away"));

    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) ||
        !Number.isFinite(Date.parse(`${date}T00:00:00Z`)) ||
        !homeName || !awayName || !homeTeamId || !awayTeamId || homeTeamId === awayTeamId ||
        homeGoals === undefined || awayGoals === undefined) {
      rejectedRows.push({ row: rowNumber, reason: "unresolved_team_date_or_final_score" });
      return;
    }

    const sourceEventId = [
      date,
      normalizeTeamKey(homeName),
      normalizeTeamKey(awayName),
    ].join("|");
    if (seen.has(sourceEventId)) {
      rejectedRows.push({ row: rowNumber, reason: "duplicate_fixture_identity" });
      return;
    }
    seen.add(sourceEventId);

    const homeStats: Record<string, number> = {};
    const awayStats: Record<string, number> = {};
    for (const mapping of STAT_FIELDS) {
      if (!headerIndex.has(mapping.csv)) continue;
      const value = optionalCount(read(cells, mapping.csv));
      if (value === undefined) continue;
      (mapping.side === "home" ? homeStats : awayStats)[mapping.metric] = value;
    }

    const homeFirstHalfCorners = optionalCount(read(cells, "home_corners_1h"));
    const awayFirstHalfCorners = optionalCount(read(cells, "away_corners_1h"));
    const homeSecondHalfCorners = optionalCount(read(cells, "home_corners_2h"));
    const awaySecondHalfCorners = optionalCount(read(cells, "away_corners_2h"));

    const homePeriods: Record<string, Record<string, number>> = {};
    const awayPeriods: Record<string, Record<string, number>> = {};
    if (Object.keys(homeStats).length > 0) homePeriods.full_time = homeStats;
    if (Object.keys(awayStats).length > 0) awayPeriods.full_time = awayStats;
    if (homeFirstHalfCorners !== undefined) homePeriods.first_half = { corners: homeFirstHalfCorners };
    if (awayFirstHalfCorners !== undefined) awayPeriods.first_half = { corners: awayFirstHalfCorners };
    if (homeSecondHalfCorners !== undefined) homePeriods.second_half = { corners: homeSecondHalfCorners };
    if (awaySecondHalfCorners !== undefined) awayPeriods.second_half = { corners: awaySecondHalfCorners };

    const halfHome = optionalCount(read(cells, "ht_home"));
    const halfAway = optionalCount(read(cells, "ht_away"));
    if ((halfHome === undefined) !== (halfAway === undefined) ||
        (halfHome !== undefined && halfHome > homeGoals) ||
        (halfAway !== undefined && halfAway > awayGoals)) {
      rejectedRows.push({ row: rowNumber, reason: "inconsistent_half_time_score" });
      return;
    }

    records.push({
      sourceId: options.sourceId.trim(),
      sourceEventId,
      sourceEventIdKind: "derived",
      matchId: sourceEventId,
      // Source provides a date-only field; do not invent a kickoff time.
      playedAt: date,
      homeTeamId,
      awayTeamId,
      fullTimeScore: { home: homeGoals, away: awayGoals },
      ...(halfHome !== undefined && halfAway !== undefined
        ? { halfTimeScore: { home: halfHome, away: halfAway } }
        : {}),
      ...((Object.keys(homePeriods).length > 0 || Object.keys(awayPeriods).length > 0)
        ? {
            stats: {
              ...(Object.keys(homePeriods).length > 0 ? { home: homePeriods } : {}),
              ...(Object.keys(awayPeriods).length > 0 ? { away: awayPeriods } : {}),
            },
          }
        : {}),
    } as ImportedArchiveMatch);
    sourceIdentities.push({
      provider: "open-matchday",
      providerMatchId: sourceEventId,
      providerMatchIdKind: "derived",
      providerScope,
      ...(options.sourceVersion ? { sourceVersion: options.sourceVersion } : {}),
      providerHomeTeamId: homeName,
      providerAwayTeamId: awayName,
      competitionKey: options.competitionKey.trim(),
      seasonKey: options.seasonKey.trim(),
      homeTeamId,
      awayTeamId,
      kickoffPrecision: "date_only",
      evidence: {
        datasetId: options.sourceId.trim(),
        sourceDate: date,
        sourceHomeTeamName: homeName,
        sourceAwayTeamName: awayName,
      },
    });
  });

  const mapped = mapImportedArchiveToObservations(records);
  return {
    records,
    sourceIdentities,
    observations: mapped.observations,
    acceptedRecords: mapped.acceptedRecords,
    rejectedRecords: mapped.rejectedRecords,
    rejectedRows,
  };
}

import type { ExpertDataObservation, ObservationPeriod } from "../engines/bot-contracts.js";

export type ImportedArchiveMetric =
  | "team_goals_scored"
  | "team_goals_conceded"
  | "corners"
  | "shots"
  | "shots_on_target"
  | "fouls"
  | "offsides"
  | "yellow_cards"
  | "red_cards"
  | "saves"
  | "throw_ins"
  | "possession";

export interface ImportedArchiveTeamStats {
  first_half?: Partial<Record<ImportedArchiveMetric, number>>;
  second_half?: Partial<Record<ImportedArchiveMetric, number>>;
  full_time?: Partial<Record<ImportedArchiveMetric, number>>;
}

export interface ImportedArchiveMatch {
  /** Stable source namespace; never itself a Tahminsel match ID. */
  sourceId: string;
  /** Provider ID or source-local row key, always scoped by sourceId. */
  sourceEventId: string;
  /** Identifies whether sourceEventId is a true provider ID or a derived row key. */
  sourceEventIdKind?: "provider" | "derived";
  /** Source-local observation grouping key; never Tahminsel's canonical UUID. */
  matchId: string;
  playedAt: string;
  homeTeamId: string;
  awayTeamId: string;
  fullTimeScore: { home: number; away: number };
  halfTimeScore?: { home: number; away: number } | null;
  stats?: {
    home?: ImportedArchiveTeamStats;
    away?: ImportedArchiveTeamStats;
    /** Match totals are retained for archive QA; specialist team models do not treat them as team observations. */
    match?: ImportedArchiveTeamStats;
  };
}

export interface ImportedArchiveRejection {
  sourceEventId?: string;
  reason: string;
}

export interface ImportedArchiveObservationResult {
  observations: ExpertDataObservation[];
  acceptedRecords: number;
  rejectedRecords: ImportedArchiveRejection[];
}

const METRIC_DEFINITIONS: Readonly<Record<ImportedArchiveMetric, { definitionId: string; unit: string }>> = {
  team_goals_scored: { definitionId: "team-goals-scored-v1", unit: "goals" },
  team_goals_conceded: { definitionId: "team-goals-conceded-v1", unit: "goals" },
  corners: { definitionId: "team-corners-v1", unit: "count" },
  shots: { definitionId: "team-shots-v1", unit: "count" },
  shots_on_target: { definitionId: "team-shots-on-target-v1", unit: "count" },
  fouls: { definitionId: "team-fouls-v1", unit: "count" },
  offsides: { definitionId: "team-offsides-v1", unit: "count" },
  yellow_cards: { definitionId: "team-yellow-cards-v1", unit: "count" },
  red_cards: { definitionId: "team-red-cards-v1", unit: "count" },
  saves: { definitionId: "team-goalkeeper-saves-v1", unit: "count" },
  throw_ins: { definitionId: "team-throw-ins-v1", unit: "count" },
  possession: { definitionId: "team-possession-v1", unit: "percent" },
};

const PERIODS: readonly ObservationPeriod[] = ["first_half", "second_half", "full_time"];
const ARCHIVE_STAT_METRICS = (Object.keys(METRIC_DEFINITIONS) as ImportedArchiveMetric[])
  .filter((metric) => metric !== "team_goals_scored" && metric !== "team_goals_conceded");

function validText(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function validCount(value: unknown, metric: ImportedArchiveMetric): value is number {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) return false;
  if (metric === "possession") return value <= 100;
  return Number.isSafeInteger(value);
}

function validScore(value: unknown): value is { home: number; away: number } {
  if (!value || typeof value !== "object") return false;
  const score = value as Record<string, unknown>;
  return Number.isSafeInteger(score.home) && Number(score.home) >= 0 &&
    Number.isSafeInteger(score.away) && Number(score.away) >= 0;
}

/**
 * Adapts normalized CSV/JSON archive rows to the shared observation contract.
 *
 * Imported records are always marked secondary: a CSV/JSON shape, a team-name
 * match, or a user-supplied source label cannot prove official data authority.
 * Missing statistics are omitted (never converted to zero). Team IDs must be
 * resolved before calling this adapter. These observations are suitable for
 * archive QA and offline research, but the production specialist bots continue
 * to require official, complete observations.
 */
export function mapImportedArchiveToObservations(
  records: readonly ImportedArchiveMatch[],
): ImportedArchiveObservationResult {
  if (!Array.isArray(records)) {
    return {
      observations: [],
      acceptedRecords: 0,
      rejectedRecords: [{ reason: "archive_input_must_be_an_array" }],
    };
  }

  const observations: ExpertDataObservation[] = [];
  const rejectedRecords: ImportedArchiveRejection[] = [];
  const seenEvents = new Set<string>();
  let acceptedRecords = 0;

  for (const record of records) {
    const eventKey = validText(record?.sourceId) && validText(record?.sourceEventId)
      ? `${record.sourceId.trim()}::${record.sourceEventIdKind ?? "unspecified"}::${record.sourceEventId.trim()}`
      : "";
    if (!eventKey || !validText(record.matchId) || !validText(record.homeTeamId) ||
        !validText(record.awayTeamId) || record.homeTeamId === record.awayTeamId ||
        !validText(record.playedAt) || !Number.isFinite(Date.parse(record.playedAt)) ||
        !validScore(record.fullTimeScore) ||
        (record.halfTimeScore !== undefined && record.halfTimeScore !== null &&
          !validScore(record.halfTimeScore)) ||
        (record.halfTimeScore !== undefined && record.halfTimeScore !== null &&
          (record.halfTimeScore.home > record.fullTimeScore.home || record.halfTimeScore.away > record.fullTimeScore.away))) {
      rejectedRecords.push({
        ...(validText(record?.sourceEventId) ? { sourceEventId: record.sourceEventId } : {}),
        reason: "archive_record_identity_date_or_score_invalid",
      });
      continue;
    }
    if (seenEvents.has(eventKey)) {
      rejectedRecords.push({ sourceEventId: record.sourceEventId, reason: "duplicate_source_event_id" });
      continue;
    }
    seenEvents.add(eventKey);

    const playedAt = new Date(record.playedAt).toISOString();
    const matchId = `archive:${eventKey}:${record.matchId.trim()}`;
    const add = (
      subjectId: string,
      teamSide: "home" | "away" | "match",
      metric: ImportedArchiveMetric,
      value: number,
      period: ObservationPeriod,
    ) => {
      const definition = METRIC_DEFINITIONS[metric];
      const observationId = `${matchId}:${metric}:${period}:${teamSide}`;
      observations.push({
        observationId,
        matchId,
        subjectId,
        ...(teamSide !== "match" ? { teamSide } : {}),
        metricDefinitionId: definition.definitionId,
        metric,
        value,
        unit: definition.unit,
        period,
        authority: "secondary",
        completeness: "complete",
        sourceId: `archive:${record.sourceId.trim()}`,
        evidenceId: observationId,
        observedAt: playedAt,
      });
    };

    const homeGoals = record.fullTimeScore.home;
    const awayGoals = record.fullTimeScore.away;
    const goalPeriods: Array<{ period: ObservationPeriod; home: number; away: number }> = [
      ...(record.halfTimeScore ? [{ period: "first_half" as const, home: record.halfTimeScore.home, away: record.halfTimeScore.away }] : []),
      ...(record.halfTimeScore ? [{
        period: "second_half" as const,
        home: homeGoals - record.halfTimeScore.home,
        away: awayGoals - record.halfTimeScore.away,
      }] : []),
      { period: "full_time", home: homeGoals, away: awayGoals },
    ];
    for (const goals of goalPeriods) {
      add(record.homeTeamId, "home", "team_goals_scored", goals.home, goals.period);
      add(record.homeTeamId, "home", "team_goals_conceded", goals.away, goals.period);
      add(record.awayTeamId, "away", "team_goals_scored", goals.away, goals.period);
      add(record.awayTeamId, "away", "team_goals_conceded", goals.home, goals.period);
    }

    const statRows = [
      { side: "home" as const, teamId: record.homeTeamId, stats: record.stats?.home },
      { side: "away" as const, teamId: record.awayTeamId, stats: record.stats?.away },
      { side: "match" as const, teamId: matchId, stats: record.stats?.match },
    ];
    for (const row of statRows) {
      if (!row.stats || typeof row.stats !== "object") continue;
      for (const period of PERIODS) {
        const values = row.stats[period];
        if (!values || typeof values !== "object") continue;
        for (const metric of ARCHIVE_STAT_METRICS) {
          const value = values[metric];
          if (value === undefined) continue;
          if (!validCount(value, metric)) {
            rejectedRecords.push({
              sourceEventId: record.sourceEventId,
              reason: `invalid_stat_value:${metric}:${period}:${row.side}`,
            });
            continue;
          }
          add(row.teamId, row.side, metric, value, period);
        }
      }
    }
    acceptedRecords += 1;
  }

  return { observations, acceptedRecords, rejectedRecords };
}

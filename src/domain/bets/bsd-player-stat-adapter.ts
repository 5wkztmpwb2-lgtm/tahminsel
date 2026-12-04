export type BsdPlayerMetric =
  | "goals" | "assists" | "yellow_cards" | "red_cards" | "shots"
  | "shots_on_target" | "passes" | "accurate_passes" | "tackles"
  | "offsides" | "fouls_committed" | "fouls_received" | "goalkeeper_saves";

export interface BsdPlayerStatMapping {
  metric: BsdPlayerMetric;
  definitionId: string;
  fieldPath: string;
  verification: "verified" | "unverified";
  evidence?: {
    sourceUrl: string;
    checkedAt: string;
    schemaVersion: string;
  };
}

export interface BsdPlayerStatObservation {
  sourceId: string;
  matchId: string;
  playerId: string;
  metric: BsdPlayerMetric;
  definitionId: string;
  fullTimeCount: number;
  minutesPlayed: number;
  periodScope: "full_time_only";
  authority: "secondary";
  completeness: "incomplete";
}

export type BsdPlayerStatNormalization =
  | { status: "accepted"; observations: BsdPlayerStatObservation[] }
  | { status: "blocked"; cause: "invalid_context" | "unverified_mapping" | "invalid_payload"; reason: string };

const METRICS: readonly BsdPlayerMetric[] = [
  "goals", "assists", "yellow_cards", "red_cards", "shots",
  "shots_on_target", "passes", "accurate_passes", "tackles",
  "offsides", "fouls_committed", "fouls_received", "goalkeeper_saves"
];

function readOwnPath(value: unknown, path: string): unknown {
  if (!path.trim() || path.split(".").some(part =>
      !part || part === "__proto__" || part === "prototype" || part === "constructor")) return undefined;
  let current: unknown = value;
  for (const part of path.split(".")) {
    if (!current || typeof current !== "object" ||
        !Object.prototype.hasOwnProperty.call(current, part)) return undefined;
    current = (current as Record<string, unknown>)[part];
  }
  return current;
}

/**
 * BSD match player-stats are normalized as secondary, full-time-only observations.
 * The public docs guarantee player_id and minutes_played, but do not establish
 * universal per-half counters. Field mappings therefore require versioned evidence.
 * This adapter never promotes BSD data to official settlement authority.
 */
export function normalizeBsdPlayerStats(
  context: { sourceId: string; matchId: string; fetchedAt: string },
  payload: unknown,
  mappings: readonly BsdPlayerStatMapping[]
): BsdPlayerStatNormalization {
  if (!context || !context.sourceId?.trim() || !context.matchId?.trim() ||
      !Number.isFinite(Date.parse(context.fetchedAt))) {
    return { status: "blocked", cause: "invalid_context", reason: "Invalid BSD player-stat context" };
  }
  if (!Array.isArray(mappings) || mappings.length === 0 ||
      mappings.some(mapping => !mapping || !METRICS.includes(mapping.metric) ||
        !mapping.definitionId?.trim() || !mapping.fieldPath?.trim() ||
        mapping.verification !== "verified" || !mapping.evidence ||
        !mapping.evidence.sourceUrl?.startsWith("https://") ||
        !Number.isFinite(Date.parse(mapping.evidence.checkedAt)) ||
        !mapping.evidence.schemaVersion?.trim())) {
    return {
      status: "blocked",
      cause: "unverified_mapping",
      reason: "Every BSD player metric mapping requires verified field documentation and schema version"
    };
  }
  if (!payload || typeof payload !== "object" ||
      !Number.isInteger((payload as Record<string, unknown>).event_id) ||
      String((payload as Record<string, unknown>).event_id) !== context.matchId ||
      !Array.isArray((payload as Record<string, unknown>).players)) {
    return {
      status: "blocked",
      cause: "invalid_payload",
      reason: "BSD player-stats event identity or player rows are invalid"
    };
  }

  const rows = (payload as { players: unknown[] }).players;
  const seenPlayers = new Set<number>();
  const observations: BsdPlayerStatObservation[] = [];
  for (const raw of rows) {
    if (!raw || typeof raw !== "object") {
      return { status: "blocked", cause: "invalid_payload", reason: "Malformed BSD player-stat row" };
    }
    const row = raw as Record<string, unknown>;
    if (!Number.isSafeInteger(row.player_id) || (row.player_id as number) <= 0 ||
        !Number.isSafeInteger(row.minutes_played) || (row.minutes_played as number) < 0 ||
        seenPlayers.has(row.player_id as number)) {
      return {
        status: "blocked",
        cause: "invalid_payload",
        reason: "Player identity, minutes played or row uniqueness is invalid"
      };
    }
    seenPlayers.add(row.player_id as number);

    for (const mapping of mappings) {
      const count = readOwnPath(row, mapping.fieldPath);
      if (!Number.isSafeInteger(count) || (count as number) < 0) {
        return {
          status: "blocked",
          cause: "invalid_payload",
          reason: `BSD player row is missing a valid count for ${mapping.metric}`
        };
      }
      observations.push({
        sourceId: context.sourceId,
        matchId: context.matchId,
        playerId: String(row.player_id),
        metric: mapping.metric,
        definitionId: mapping.definitionId,
        fullTimeCount: count as number,
        minutesPlayed: row.minutes_played as number,
        periodScope: "full_time_only",
        authority: "secondary",
        completeness: "incomplete"
      });
    }
  }

  return { status: "accepted", observations };
}

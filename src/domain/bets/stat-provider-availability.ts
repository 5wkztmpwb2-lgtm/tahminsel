import type { ReconciledStatMetric } from "./stat-count-reconciliation.js";

export interface BsdEventAvailability {
  event_id: number;
  status: string;
  available: Record<string, boolean>;
  stat_keys: string[];
  odds_markets: string[];
}

export type BsdStatAvailability =
  | { status: "available"; statKey: string }
  | { status: "unavailable"; reason: string }
  | { status: "unknown"; reason: string };

const BSD_STAT_KEY: Record<ReconciledStatMetric, string> = {
  corners: "corners",
  shots: "total_shots",
  shots_on_target: "shots_on_target",
  fouls: "fouls",
  yellow_cards: "yellow_cards",
  red_cards: "red_cards",
  offsides: "offsides",
  goal_kicks: "goal_kicks",
  woodwork: "hit_woodwork"
};

/**
 * Checks BSD's per-event availability response before requesting/normalizing a stat.
 * This is a coverage check, not a substitute for validating the actual /stats/ payload:
 * the payload's own null values remain authoritative.
 */
export function checkBsdStatAvailability(
  availability: BsdEventAvailability,
  expectedEventId: number,
  metric: ReconciledStatMetric
): BsdStatAvailability {
  if (!availability || !Number.isInteger(expectedEventId) || expectedEventId <= 0 ||
      availability.event_id !== expectedEventId ||
      typeof availability.status !== "string" ||
      !availability.available || typeof availability.available.stats !== "boolean" ||
      !Array.isArray(availability.stat_keys) ||
      !availability.stat_keys.every(key => typeof key === "string"))
    return { status: "unknown", reason: "Malformed availability response or event identity mismatch" };

  if (!availability.available.stats)
    return { status: "unavailable", reason: "BSD reports no statistics resource for this match" };

  const statKey = BSD_STAT_KEY[metric];
  if (!statKey)
    return { status: "unknown", reason: "Unsupported statistic metric" };

  if (!availability.stat_keys.includes(statKey))
    return { status: "unavailable", reason: `BSD does not report ${statKey} for this match` };

  return { status: "available", statKey };
}


export type BsdShotmapAvailability =
  | { status: "available" }
  | { status: "unavailable"; reason: string }
  | { status: "unknown"; reason: string };

/**
 * Shotmap has its own availability flag; stats availability alone does not
 * prove that the event-level shot feed exists for this match.
 */
export function checkBsdShotmapAvailability(
  availability: BsdEventAvailability,
  expectedEventId: number
): BsdShotmapAvailability {
  if (!availability || !Number.isInteger(expectedEventId) || expectedEventId <= 0 ||
      availability.event_id !== expectedEventId ||
      typeof availability.status !== "string" ||
      !availability.available || typeof availability.available.shotmap !== "boolean")
    return { status: "unknown", reason: "Malformed shotmap availability response or event identity mismatch" };

  if (!availability.available.shotmap)
    return { status: "unavailable", reason: "BSD reports no shotmap feed for this match" };

  return { status: "available" };
}

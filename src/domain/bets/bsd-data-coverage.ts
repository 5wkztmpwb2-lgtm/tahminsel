export type BsdCoverageState = "available" | "unavailable" | "unknown";

export interface BsdAvailabilityPayload {
  event_id: number;
  status?: string;
  lineup_status?: string;
  available?: Record<string, boolean | null | undefined>;
  stat_keys?: string[];
  odds_markets?: string[];
}

export interface BsdCoverageItem {
  key: string;
  state: BsdCoverageState;
}

export interface BsdEventCoverageSnapshot {
  sourceId: "bsd";
  eventId: number;
  matchStatus: string | null;
  lineupStatus: string | null;
  availability: BsdCoverageItem[];
  statKeys: string[];
  oddsMarkets: string[];
  availableCount: number;
  unavailableCount: number;
  unknownCount: number;
  completeness: number | null;
}

function toState(value: boolean | null | undefined): BsdCoverageState {
  if (value === true) return "available";
  if (value === false) return "unavailable";
  return "unknown";
}

/** Missing flags remain unknown; they are never silently counted as unavailable. */
export function createBsdEventCoverageSnapshot(
  payload: BsdAvailabilityPayload
): BsdEventCoverageSnapshot {
  if (!Number.isSafeInteger(payload.event_id) || payload.event_id <= 0) {
    throw new Error("event_id must be a positive safe integer");
  }

  const availability = Object.entries(payload.available ?? {})
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => ({ key, state: toState(value) }));

  const availableCount = availability.filter((item) => item.state === "available").length;
  const unavailableCount = availability.filter((item) => item.state === "unavailable").length;
  const unknownCount = availability.filter((item) => item.state === "unknown").length;
  const knownCount = availableCount + unavailableCount;

  return {
    sourceId: "bsd",
    eventId: payload.event_id,
    matchStatus: payload.status ?? null,
    lineupStatus: payload.lineup_status ?? null,
    availability,
    statKeys: [...new Set(payload.stat_keys ?? [])].sort(),
    oddsMarkets: [...new Set(payload.odds_markets ?? [])].sort(),
    availableCount,
    unavailableCount,
    unknownCount,
    completeness: knownCount === 0 ? null : availableCount / knownCount
  };
}

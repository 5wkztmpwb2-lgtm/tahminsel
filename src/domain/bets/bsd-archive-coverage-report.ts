import type { BsdEventCoverageSnapshot } from "./bsd-data-coverage.js";

export interface BsdArchiveCoverageReport {
  sourceId: "bsd";
  leagueId: number;
  seasonId: number;
  finishedMatchCount: number;
  uniqueMatchCount: number;
  duplicateMatchCount: number;
  availabilityTotals: Record<string, { available: number; unavailable: number; unknown: number }>;
  statKeyMatchCounts: Record<string, number>;
  oddsMarketMatchCounts: Record<string, number>;
  averageKnownCompleteness: number | null;
}

/** Aggregates per-event availability snapshots without double-counting event IDs. */
export function createBsdArchiveCoverageReport(
  leagueId: number,
  seasonId: number,
  snapshots: BsdEventCoverageSnapshot[]
): BsdArchiveCoverageReport {
  if (!Number.isSafeInteger(leagueId) || leagueId <= 0) throw new Error("leagueId must be positive");
  if (!Number.isSafeInteger(seasonId) || seasonId <= 0) throw new Error("seasonId must be positive");

  const unique = new Map<number, BsdEventCoverageSnapshot>();
  let duplicateMatchCount = 0;
  for (const snapshot of snapshots) {
    if (snapshot.matchStatus !== null && snapshot.matchStatus !== "finished") continue;
    if (unique.has(snapshot.eventId)) {
      duplicateMatchCount += 1;
      continue;
    }
    unique.set(snapshot.eventId, snapshot);
  }

  const availabilityTotals: BsdArchiveCoverageReport["availabilityTotals"] = {};
  const statKeyMatchCounts: Record<string, number> = {};
  const oddsMarketMatchCounts: Record<string, number> = {};
  const completenessValues: number[] = [];

  for (const snapshot of unique.values()) {
    if (snapshot.completeness !== null) completenessValues.push(snapshot.completeness);
    for (const item of snapshot.availability) {
      const total = availabilityTotals[item.key] ?? (availabilityTotals[item.key] = {
        available: 0, unavailable: 0, unknown: 0
      });
      total[item.state] += 1;
    }
    for (const key of snapshot.statKeys) statKeyMatchCounts[key] = (statKeyMatchCounts[key] ?? 0) + 1;
    for (const market of snapshot.oddsMarkets) oddsMarketMatchCounts[market] = (oddsMarketMatchCounts[market] ?? 0) + 1;
  }

  return {
    sourceId: "bsd",
    leagueId,
    seasonId,
    finishedMatchCount: snapshots.filter((s) => s.matchStatus === "finished").length,
    uniqueMatchCount: unique.size,
    duplicateMatchCount,
    availabilityTotals,
    statKeyMatchCounts,
    oddsMarketMatchCounts,
    averageKnownCompleteness: completenessValues.length === 0
      ? null
      : completenessValues.reduce((sum, value) => sum + value, 0) / completenessValues.length
  };
}

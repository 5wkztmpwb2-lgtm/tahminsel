export type PlayerStatMetric =
  | "goals"
  | "assists"
  | "yellow_cards"
  | "red_cards"
  | "shots"
  | "shots_on_target"
  | "passes"
  | "accurate_passes"
  | "tackles"
  | "offsides"
  | "fouls_committed"
  | "fouls_received"
  | "goalkeeper_saves";

export type PlayerStatPeriod = "first_half" | "second_half" | "full_time";

export interface PlayerStatFeed {
  sourceId: string;
  matchId: string;
  playerId: string;
  authority: "official" | "secondary";
  completeness: "complete" | "incomplete";
  fetchedAt: string;
  metric: PlayerStatMetric;
  definitionId: string;
  unit: "count";
  firstHalf: number;
  fullTime: number;
}

export type PlayerStatReconciliation =
  | {
      status: "accepted";
      metric: PlayerStatMetric;
      definitionId: string;
      playerId: string;
      firstHalf: number;
      fullTime: number;
      sourceIds: string[];
      confidence: "single_official_source" | "multi_source_agreement";
    }
  | { status: "unknown"; reason: string }
  | { status: "conflicted"; reason: string; sourceIds: string[] }
  | { status: "invalid"; reason: string };

const METRICS: readonly PlayerStatMetric[] = [
  "goals", "assists", "yellow_cards", "red_cards", "shots",
  "shots_on_target", "passes", "accurate_passes", "tackles",
  "offsides", "fouls_committed", "fouls_received", "goalkeeper_saves"
];

function validCount(value: number): boolean {
  return Number.isSafeInteger(value) && value >= 0;
}

/**
 * Reconciles one player's one metric using exact player identity, match,
 * metric definition and period-compatible cumulative counts.
 * No cross-metric or fuzzy player-name matching is allowed.
 */
export function reconcilePlayerStatFeeds(
  expected: {
    matchId: string;
    playerId: string;
    metric: PlayerStatMetric;
    definitionId: string;
  },
  feeds: readonly PlayerStatFeed[]
): PlayerStatReconciliation {
  if (!expected.matchId?.trim() || !expected.playerId?.trim() || !expected.definitionId?.trim()) {
    return { status: "invalid", reason: "Expected match, player and metric definition IDs are required" };
  }
  if (!METRICS.includes(expected.metric)) {
    return { status: "invalid", reason: "Unsupported player statistic metric" };
  }
  if (!Array.isArray(feeds)) {
    return { status: "invalid", reason: "Player statistic feeds must be an array" };
  }

  const sourceIds = new Set<string>();
  for (const feed of feeds) {
    if (!feed || !feed.sourceId?.trim() || !feed.matchId?.trim() || !feed.playerId?.trim() ||
        !Number.isFinite(Date.parse(feed.fetchedAt)) ||
        (feed.authority !== "official" && feed.authority !== "secondary") ||
        (feed.completeness !== "complete" && feed.completeness !== "incomplete") ||
        !METRICS.includes(feed.metric) || !feed.definitionId?.trim() ||
        feed.unit !== "count" || !validCount(feed.firstHalf) ||
        !validCount(feed.fullTime) || feed.fullTime < feed.firstHalf) {
      return { status: "invalid", reason: "Malformed player statistic feed or cumulative counts" };
    }
    if (feed.matchId !== expected.matchId || feed.playerId !== expected.playerId) {
      return { status: "invalid", reason: "Player statistic feed belongs to a different match or player" };
    }
    if (sourceIds.has(feed.sourceId)) {
      return { status: "invalid", reason: "Duplicate player statistic source supplied" };
    }
    sourceIds.add(feed.sourceId);
    if (feed.metric !== expected.metric) {
      return { status: "invalid", reason: "Different player statistic metrics cannot be reconciled together" };
    }
    if (feed.definitionId !== expected.definitionId) {
      return { status: "invalid", reason: "Player statistic definitions differ; provider values are not comparable" };
    }
  }

  const official = feeds.filter(feed => feed.authority === "official" && feed.completeness === "complete");
  if (official.length === 0) {
    return { status: "unknown", reason: "No complete official player statistic feed exists" };
  }

  const complete = feeds.filter(feed => feed.completeness === "complete");
  const baseline = official[0]!;
  for (const feed of complete) {
    if (feed.firstHalf !== baseline.firstHalf || feed.fullTime !== baseline.fullTime) {
      return {
        status: "conflicted",
        reason: "Complete player statistic feeds disagree; settlement is blocked",
        sourceIds: complete.map(item => item.sourceId)
      };
    }
  }

  return {
    status: "accepted",
    metric: expected.metric,
    definitionId: expected.definitionId,
    playerId: expected.playerId,
    firstHalf: baseline.firstHalf,
    fullTime: baseline.fullTime,
    sourceIds: complete.map(feed => feed.sourceId),
    confidence: complete.length > 1 ? "multi_source_agreement" : "single_official_source"
  };
}

/** Resolves a period count only after feed reconciliation has been accepted. */
export function getReconciledPlayerStatCount(
  reconciliation: PlayerStatReconciliation,
  period: PlayerStatPeriod
): { status: "accepted"; count: number } | { status: "blocked"; reason: string } {
  if (reconciliation.status !== "accepted") {
    return { status: "blocked", reason: reconciliation.status === "unknown" ||
      reconciliation.status === "conflicted" || reconciliation.status === "invalid"
      ? reconciliation.reason : "Player statistic is not accepted" };
  }
  if (period === "first_half") return { status: "accepted", count: reconciliation.firstHalf };
  if (period === "full_time") return { status: "accepted", count: reconciliation.fullTime };
  if (period === "second_half") {
    return { status: "accepted", count: reconciliation.fullTime - reconciliation.firstHalf };
  }
  return { status: "blocked", reason: "Unknown player statistic period" };
}

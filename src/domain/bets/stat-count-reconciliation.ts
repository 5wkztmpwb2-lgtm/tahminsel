export type ReconciledStatMetric = "corners" | "shots" | "shots_on_target" | "fouls" | "yellow_cards" | "red_cards" | "offsides" | "goal_kicks" | "woodwork";

export interface StatCountFeed {
  sourceId: string;
  matchId: string;
  authority: "official" | "secondary";
  completeness: "complete" | "incomplete";
  fetchedAt: string;
  metric: ReconciledStatMetric;
  definitionId: string;
  unit: "count";
  firstHalf: number;
  fullTime: number;
}

export type StatCountReconciliation =
  | {
      status: "accepted";
      metric: ReconciledStatMetric;
      definitionId: string;
      firstHalf: number;
      fullTime: number;
      sourceIds: string[];
      confidence: "single_official_source" | "multi_source_agreement";
    }
  | { status: "unknown"; reason: string }
  | { status: "conflicted"; reason: string; sourceIds: string[] }
  | { status: "invalid"; reason: string };

function validTimestamp(value: string): boolean {
  return typeof value === "string" && Number.isFinite(Date.parse(value));
}

function validCount(value: number): boolean {
  return Number.isInteger(value) && value >= 0;
}

/**
 * Reconciles one explicitly defined count metric at a time.
 * Metric and definition mismatches are rejected; complete-feed disagreements block settlement.
 */
export function reconcileStatCountFeeds(
  expectedMatchId: string,
  expectedMetric: ReconciledStatMetric,
  expectedDefinitionId: string,
  feeds: readonly StatCountFeed[]
): StatCountReconciliation {
  if (typeof expectedMatchId !== "string" || !expectedMatchId.trim() ||
      typeof expectedDefinitionId !== "string" || !expectedDefinitionId.trim())
    return { status: "invalid", reason: "Expected match ID and metric definition are required" };
  if (!["corners","shots","shots_on_target","fouls","yellow_cards","red_cards","offsides","goal_kicks","woodwork"].includes(expectedMetric))
    return { status: "invalid", reason: "Unsupported statistic metric" };
  if (!Array.isArray(feeds))
    return { status: "invalid", reason: "Statistic feeds must be an array" };

  const sourceIds = new Set<string>();
  for (const feed of feeds) {
    if (!feed || typeof feed.sourceId !== "string" || !feed.sourceId.trim() ||
        typeof feed.matchId !== "string" || !feed.matchId.trim() ||
        !validTimestamp(feed.fetchedAt) ||
        (feed.authority !== "official" && feed.authority !== "secondary") ||
        (feed.completeness !== "complete" && feed.completeness !== "incomplete") ||
        !["corners","shots","shots_on_target","fouls","yellow_cards","red_cards","offsides","goal_kicks","woodwork"].includes(feed.metric) ||
        typeof feed.definitionId !== "string" || !feed.definitionId.trim() ||
        feed.unit !== "count" || !validCount(feed.firstHalf) ||
        !validCount(feed.fullTime) || feed.fullTime < feed.firstHalf)
      return { status: "invalid", reason: "Malformed statistic feed metadata or counts" };
    if (feed.matchId !== expectedMatchId)
      return { status: "invalid", reason: "Statistic feed belongs to a different match" };
    if (sourceIds.has(feed.sourceId))
      return { status: "invalid", reason: "Duplicate statistic source supplied" };
    sourceIds.add(feed.sourceId);
    if (feed.metric !== expectedMetric)
      return { status: "invalid", reason: "Different statistic metrics cannot be reconciled together" };
    if (feed.definitionId !== expectedDefinitionId)
      return { status: "invalid", reason: "Statistic definitions differ; provider values are not comparable" };
  }

  const completeOfficial = feeds.filter(feed =>
    feed.authority === "official" && feed.completeness === "complete");
  if (completeOfficial.length === 0)
    return { status: "unknown", reason: "No complete official feed exists for this statistic" };

  const completeFeeds = feeds.filter(feed => feed.completeness === "complete");
  const baseline = completeOfficial[0]!;
  for (const feed of completeFeeds) {
    if (feed.firstHalf !== baseline.firstHalf || feed.fullTime !== baseline.fullTime)
      return {
        status: "conflicted",
        reason: "Complete statistic feeds disagree; settlement is blocked",
        sourceIds: completeFeeds.map(item => item.sourceId)
      };
  }

  return {
    status: "accepted",
    metric: expectedMetric,
    definitionId: expectedDefinitionId,
    firstHalf: baseline.firstHalf,
    fullTime: baseline.fullTime,
    sourceIds: completeFeeds.map(feed => feed.sourceId),
    confidence: completeFeeds.length > 1 ? "multi_source_agreement" : "single_official_source"
  };
}

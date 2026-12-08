export type GoalKickPeriod = "first_half" | "full_time";

export interface GoalKickCountFeed {
  sourceId: string;
  matchId: string;
  authority: "official" | "secondary";
  completeness: "complete" | "incomplete";
  fetchedAt: string;
  homeFirstHalf: number;
  awayFirstHalf: number;
  homeFullTime: number;
  awayFullTime: number;
}

export type GoalKickReconciliation =
  | { status: "accepted"; confidence: "single_official_source" | "multi_source_agreement"; counts: Pick<GoalKickCountFeed, "homeFirstHalf" | "awayFirstHalf" | "homeFullTime" | "awayFullTime">; sourceIds: string[] }
  | { status: "unknown"; reason: string }
  | { status: "conflicted"; reason: string; sourceIds: string[] }
  | { status: "invalid"; reason: string };

export type GoalKickSettlement =
  | { status: "settled"; outcome: "win" | "loss"; observedValue: number; sourceIds: string[] }
  | { status: "blocked"; cause: "unknown" | "conflicted" | "invalid"; reason: string; sourceIds?: string[] };

function validCount(value: number): boolean {
  return Number.isSafeInteger(value) && value >= 0;
}

function validFeed(feed: GoalKickCountFeed): boolean {
  return !!feed && typeof feed.sourceId === "string" && !!feed.sourceId.trim() &&
    typeof feed.matchId === "string" && !!feed.matchId.trim() &&
    Number.isFinite(Date.parse(feed.fetchedAt)) &&
    (feed.authority === "official" || feed.authority === "secondary") &&
    (feed.completeness === "complete" || feed.completeness === "incomplete") &&
    validCount(feed.homeFirstHalf) && validCount(feed.awayFirstHalf) &&
    validCount(feed.homeFullTime) && validCount(feed.awayFullTime) &&
    feed.homeFullTime >= feed.homeFirstHalf && feed.awayFullTime >= feed.awayFirstHalf;
}

/** Complete official goal-kick counts are required; complete-feed disagreement blocks settlement. */
export function reconcileGoalKickCountFeeds(
  expectedMatchId: string,
  feeds: readonly GoalKickCountFeed[],
): GoalKickReconciliation {
  if (typeof expectedMatchId !== "string" || !expectedMatchId.trim())
    return { status: "invalid", reason: "Expected match ID is required" };
  if (!Array.isArray(feeds)) return { status: "invalid", reason: "Goal-kick feeds must be an array" };

  const sourceIds = new Set<string>();
  for (const feed of feeds) {
    if (!validFeed(feed)) return { status: "invalid", reason: "Malformed goal-kick feed metadata or counts" };
    if (feed.matchId !== expectedMatchId) return { status: "invalid", reason: "Goal-kick feed belongs to a different match" };
    if (sourceIds.has(feed.sourceId)) return { status: "invalid", reason: "Duplicate goal-kick source supplied" };
    sourceIds.add(feed.sourceId);
  }

  const completeOfficial = feeds.filter(feed => feed.authority === "official" && feed.completeness === "complete");
  if (completeOfficial.length === 0)
    return { status: "unknown", reason: "No complete official goal-kick feed is available" };

  const completeFeeds = feeds.filter(feed => feed.completeness === "complete");
  const baseline = completeOfficial[0]!;
  const keys = ["homeFirstHalf", "awayFirstHalf", "homeFullTime", "awayFullTime"] as const;
  for (const feed of completeFeeds) {
    if (keys.some(key => feed[key] !== baseline[key]))
      return { status: "conflicted", reason: "Complete goal-kick feeds disagree; settlement is blocked",
        sourceIds: completeFeeds.map(item => item.sourceId) };
  }

  return {
    status: "accepted",
    confidence: completeOfficial.length > 1 ? "multi_source_agreement" : "single_official_source",
    counts: { homeFirstHalf: baseline.homeFirstHalf, awayFirstHalf: baseline.awayFirstHalf,
      homeFullTime: baseline.homeFullTime, awayFullTime: baseline.awayFullTime },
    sourceIds: completeOfficial.map(feed => feed.sourceId),
  };
}

export function settleGoalKickThreshold(
  reconciliation: GoalKickReconciliation,
  period: GoalKickPeriod,
  threshold: number,
  team?: "home" | "away",
): GoalKickSettlement {
  if (reconciliation.status !== "accepted") return {
    status: "blocked", cause: reconciliation.status, reason: reconciliation.reason,
    ...(reconciliation.status === "conflicted" ? { sourceIds: reconciliation.sourceIds } : {}),
  };
  if ((period !== "first_half" && period !== "full_time") || !Number.isSafeInteger(threshold) ||
      threshold < 1 || (team !== undefined && team !== "home" && team !== "away")) {
    return { status: "blocked", cause: "invalid",
      reason: "Invalid goal-kick period, team, or published integer threshold",
      sourceIds: reconciliation.sourceIds };
  }

  const c = reconciliation.counts;
  const observedValue = period === "first_half"
    ? team === "home" ? c.homeFirstHalf : team === "away" ? c.awayFirstHalf : c.homeFirstHalf + c.awayFirstHalf
    : team === "home" ? c.homeFullTime : team === "away" ? c.awayFullTime : c.homeFullTime + c.awayFullTime;
  return { status: "settled", outcome: observedValue >= threshold ? "win" : "loss",
    observedValue, sourceIds: reconciliation.sourceIds };
}

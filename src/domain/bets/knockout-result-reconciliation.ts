export interface KnockoutResultFeed {
  sourceId: string;
  matchId: string;
  authority: "official" | "secondary";
  completeness: "complete" | "incomplete";
  fetchedAt: string;
  extraTimePlayed: boolean;
  /** Goals scored during extra time only; regulation-time goals are excluded. */
  extraTimeHomeGoals: number;
  extraTimeAwayGoals: number;
  penaltyShootoutPlayed: boolean;
  penaltyShootoutHomeGoals?: number;
  penaltyShootoutAwayGoals?: number;
  /** Official tournament progression result; may reflect aggregate/tournament rules. */
  advancingTeam?: "home" | "away";
}

export type KnockoutResultReconciliation =
  | { status: "accepted"; confidence: "single_official_source" | "multi_source_agreement"; result: Omit<KnockoutResultFeed, "sourceId" | "matchId" | "authority" | "completeness" | "fetchedAt">; sourceIds: string[] }
  | { status: "unknown"; reason: string }
  | { status: "conflicted"; reason: string; sourceIds: string[] }
  | { status: "invalid"; reason: string };

function validTimestamp(value: string): boolean {
  return typeof value === "string" && Number.isFinite(Date.parse(value));
}

function validCount(value: number): boolean {
  return Number.isInteger(value) && value >= 0;
}

function validFeed(feed: KnockoutResultFeed): boolean {
  if (!feed || typeof feed.sourceId !== "string" || !feed.sourceId.trim() ||
    typeof feed.matchId !== "string" || !feed.matchId.trim() || !validTimestamp(feed.fetchedAt) ||
    (feed.authority !== "official" && feed.authority !== "secondary") ||
    (feed.completeness !== "complete" && feed.completeness !== "incomplete") ||
    typeof feed.extraTimePlayed !== "boolean" ||
    !validCount(feed.extraTimeHomeGoals) || !validCount(feed.extraTimeAwayGoals) ||
    typeof feed.penaltyShootoutPlayed !== "boolean" ||
    (feed.advancingTeam !== undefined && feed.advancingTeam !== "home" && feed.advancingTeam !== "away")) return false;

  if (!feed.extraTimePlayed && (feed.extraTimeHomeGoals !== 0 || feed.extraTimeAwayGoals !== 0 ||
    feed.penaltyShootoutPlayed || feed.penaltyShootoutHomeGoals !== undefined || feed.penaltyShootoutAwayGoals !== undefined)) return false;

  if (feed.penaltyShootoutPlayed) {
    if (!feed.extraTimePlayed || feed.extraTimeHomeGoals !== feed.extraTimeAwayGoals ||
      !validCount(feed.penaltyShootoutHomeGoals ?? Number.NaN) ||
      !validCount(feed.penaltyShootoutAwayGoals ?? Number.NaN) ||
      feed.penaltyShootoutHomeGoals === feed.penaltyShootoutAwayGoals) return false;
  } else if (feed.penaltyShootoutHomeGoals !== undefined || feed.penaltyShootoutAwayGoals !== undefined) {
    return false;
  }
  return true;
}

function sameResult(a: KnockoutResultFeed, b: KnockoutResultFeed): boolean {
  return a.extraTimePlayed === b.extraTimePlayed &&
    a.extraTimeHomeGoals === b.extraTimeHomeGoals &&
    a.extraTimeAwayGoals === b.extraTimeAwayGoals &&
    a.penaltyShootoutPlayed === b.penaltyShootoutPlayed &&
    a.penaltyShootoutHomeGoals === b.penaltyShootoutHomeGoals &&
    a.penaltyShootoutAwayGoals === b.penaltyShootoutAwayGoals &&
    a.advancingTeam === b.advancingTeam;
}

/** Reconciles official extra-time, shootout and tournament-advancement facts for one match. */
export function reconcileKnockoutResultFeeds(
  expectedMatchId: string,
  feeds: readonly KnockoutResultFeed[],
): KnockoutResultReconciliation {
  if (typeof expectedMatchId !== "string" || !expectedMatchId.trim())
    return { status: "invalid", reason: "Expected match ID is required" };
  if (!Array.isArray(feeds)) return { status: "invalid", reason: "Knockout result feeds must be an array" };

  const sourceIds = new Set<string>();
  for (const feed of feeds) {
    if (!validFeed(feed)) return { status: "invalid", reason: "Malformed official knockout result feed" };
    if (feed.matchId !== expectedMatchId)
      return { status: "invalid", reason: "Knockout result feed belongs to a different match" };
    if (sourceIds.has(feed.sourceId))
      return { status: "invalid", reason: "Duplicate knockout result source supplied" };
    sourceIds.add(feed.sourceId);
  }

  const completeOfficial = feeds.filter(feed => feed.authority === "official" && feed.completeness === "complete");
  if (completeOfficial.length === 0)
    return { status: "unknown", reason: "No complete official knockout result feed is available" };

  const completeFeeds = feeds.filter(feed => feed.completeness === "complete");
  const baseline = completeOfficial[0]!;
  for (const feed of completeFeeds) {
    if (!sameResult(baseline, feed))
      return { status: "conflicted", reason: "Complete knockout result feeds disagree; settlement is blocked",
        sourceIds: completeFeeds.map(item => item.sourceId) };
  }

  return {
    status: "accepted",
    confidence: completeOfficial.length > 1 ? "multi_source_agreement" : "single_official_source",
    result: {
      extraTimePlayed: baseline.extraTimePlayed,
      extraTimeHomeGoals: baseline.extraTimeHomeGoals,
      extraTimeAwayGoals: baseline.extraTimeAwayGoals,
      penaltyShootoutPlayed: baseline.penaltyShootoutPlayed,
      ...(baseline.penaltyShootoutHomeGoals !== undefined ? { penaltyShootoutHomeGoals: baseline.penaltyShootoutHomeGoals } : {}),
      ...(baseline.penaltyShootoutAwayGoals !== undefined ? { penaltyShootoutAwayGoals: baseline.penaltyShootoutAwayGoals } : {}),
      ...(baseline.advancingTeam !== undefined ? { advancingTeam: baseline.advancingTeam } : {}),
    },
    sourceIds: completeOfficial.map(feed => feed.sourceId),
  };
}

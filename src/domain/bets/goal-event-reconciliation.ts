import type { TeamGoalEvent } from "./numeric-settlement.js";

export interface GoalEventFeed {
  sourceId: string;
  matchId: string;
  authority: "official" | "secondary";
  completeness: "complete" | "incomplete";
  fetchedAt: string;
  events: readonly TeamGoalEvent[];
}

export type GoalEventReconciliation =
  | { status: "accepted"; confidence: "single_official_source" | "multi_source_agreement"; events: TeamGoalEvent[]; sourceIds: string[] }
  | { status: "unknown"; reason: string }
  | { status: "conflicted"; reason: string; sourceIds: string[] }
  | { status: "invalid"; reason: string };

function validTimestamp(value: string): boolean {
  return typeof value === "string" && Number.isFinite(Date.parse(value));
}

function sameEvent(a: TeamGoalEvent, b: TeamGoalEvent): boolean {
  return a.goalId === b.goalId && a.scoringSide === b.scoringSide &&
    a.matchMinute === b.matchMinute && (a.addedTime ?? 0) === (b.addedTime ?? 0) &&
    a.period === b.period && a.sequence === b.sequence;
}

function validEvents(events: readonly TeamGoalEvent[]): boolean {
  if (!Array.isArray(events)) return false;
  const ids = new Map<string, TeamGoalEvent>();
  for (const event of events) {
    if (!event || typeof event.goalId !== "string" || !event.goalId.trim() ||
        (event.scoringSide !== "home" && event.scoringSide !== "away") ||
        !Number.isInteger(event.matchMinute) || event.matchMinute < 1 || event.matchMinute > 90 ||
        (event.period !== "first_half" && event.period !== "second_half") ||
        (event.period === "first_half" && event.matchMinute > 45) ||
        (event.period === "second_half" && event.matchMinute < 46) ||
        (event.addedTime !== undefined && (!Number.isInteger(event.addedTime) || event.addedTime < 0 ||
          (event.matchMinute !== 45 && event.matchMinute !== 90))) ||
        !Number.isInteger(event.sequence) || event.sequence < 0) return false;
    const previous = ids.get(event.goalId);
    if (previous && !sameEvent(previous, event)) return false;
    ids.set(event.goalId, event);
  }
  return true;
}

function canonicalEvents(events: readonly TeamGoalEvent[]): TeamGoalEvent[] {
  const unique = new Map<string, TeamGoalEvent>();
  for (const event of events) unique.set(event.goalId, event);
  return [...unique.values()].sort((a, b) => a.goalId.localeCompare(b.goalId));
}

/** Only complete official feeds establish a settlement event set; any complete-feed disagreement blocks settlement. */
export function reconcileGoalEventFeeds(expectedMatchId: string, feeds: readonly GoalEventFeed[]): GoalEventReconciliation {
  if (typeof expectedMatchId !== "string" || !expectedMatchId.trim())
    return { status: "invalid", reason: "Expected match ID is required" };
  if (!Array.isArray(feeds)) return { status: "invalid", reason: "Goal-event feeds must be an array" };

  const sourceIds = new Set<string>();
  for (const feed of feeds) {
    if (!feed || typeof feed.sourceId !== "string" || !feed.sourceId.trim() ||
        typeof feed.matchId !== "string" || !feed.matchId.trim() ||
        !validTimestamp(feed.fetchedAt) ||
        (feed.authority !== "official" && feed.authority !== "secondary") ||
        (feed.completeness !== "complete" && feed.completeness !== "incomplete") ||
        !validEvents(feed.events))
      return { status: "invalid", reason: "Malformed goal-event feed metadata or events" };
    if (feed.matchId !== expectedMatchId)
      return { status: "invalid", reason: "Goal-event feed belongs to a different match" };
    if (sourceIds.has(feed.sourceId))
      return { status: "invalid", reason: "Duplicate source feed supplied" };
    sourceIds.add(feed.sourceId);
  }

  const completeOfficial = feeds.filter(f => f.authority === "official" && f.completeness === "complete");
  if (completeOfficial.length === 0)
    return { status: "unknown", reason: "No complete official goal-event feed is available" };

  const completeFeeds = feeds.filter(f => f.completeness === "complete");
  const baseline = canonicalEvents(completeOfficial[0]!.events);
  for (const feed of completeFeeds) {
    const candidate = canonicalEvents(feed.events);
    if (candidate.length !== baseline.length || candidate.some((event, i) => !sameEvent(event, baseline[i]!)))
      return { status: "conflicted", reason: "Complete goal-event feeds disagree; settlement is blocked",
        sourceIds: completeFeeds.map(f => f.sourceId) };
  }

  return { status: "accepted",
    confidence: completeOfficial.length > 1 ? "multi_source_agreement" : "single_official_source",
    events: baseline, sourceIds: completeOfficial.map(f => f.sourceId) };
}

import type { CornerEvent } from "./numeric-settlement.js";

export interface CornerEventFeed {
  sourceId: string;
  matchId: string;
  authority: "official" | "secondary";
  completeness: "complete" | "incomplete";
  fetchedAt: string;
  events: readonly CornerEvent[];
}

export type CornerEventReconciliation =
  | { status: "accepted"; confidence: "single_official_source" | "multi_source_agreement"; events: CornerEvent[]; sourceIds: string[] }
  | { status: "unknown"; reason: string }
  | { status: "conflicted"; reason: string; sourceIds: string[] }
  | { status: "invalid"; reason: string };

function validTimestamp(value: string): boolean {
  return typeof value === "string" && Number.isFinite(Date.parse(value));
}

function validEvents(events: readonly CornerEvent[]): boolean {
  if (!Array.isArray(events)) return false;
  const ids = new Set<string>();
  const sequences = new Set<number>();
  for (const event of events) {
    if (!event || typeof event.id !== "string" || !event.id.trim() || ids.has(event.id) ||
      (event.team !== "home" && event.team !== "away") ||
      (event.period !== "first_half" && event.period !== "second_half") ||
      !Number.isInteger(event.matchMinute) || event.matchMinute < 1 || event.matchMinute > 90 ||
      (event.period === "first_half" && event.matchMinute > 45) ||
      (event.period === "second_half" && event.matchMinute < 46) ||
      !Number.isInteger(event.sequence) || event.sequence < 0 || sequences.has(event.sequence) ||
      typeof event.occurredDuringMarketPeriod !== "boolean" ||
      typeof event.afterFinalWhistle !== "boolean") return false;
    ids.add(event.id);
    sequences.add(event.sequence);
  }
  return true;
}

function sameEvent(a: CornerEvent, b: CornerEvent): boolean {
  return a.id === b.id && a.team === b.team && a.period === b.period &&
    a.matchMinute === b.matchMinute && a.sequence === b.sequence &&
    a.occurredDuringMarketPeriod === b.occurredDuringMarketPeriod &&
    a.afterFinalWhistle === b.afterFinalWhistle;
}

function canonicalEvents(events: readonly CornerEvent[]): CornerEvent[] {
  return [...events].sort((a, b) =>
    a.period.localeCompare(b.period) || a.matchMinute - b.matchMinute ||
    a.sequence - b.sequence || a.id.localeCompare(b.id));
}

/** Complete official corner-event feeds are required; complete-feed disagreement blocks settlement. */
export function reconcileCornerEventFeeds(
  expectedMatchId: string,
  feeds: readonly CornerEventFeed[],
): CornerEventReconciliation {
  if (typeof expectedMatchId !== "string" || !expectedMatchId.trim())
    return { status: "invalid", reason: "Expected match ID is required" };
  if (!Array.isArray(feeds)) return { status: "invalid", reason: "Corner-event feeds must be an array" };

  const sourceIds = new Set<string>();
  for (const feed of feeds) {
    if (!feed || typeof feed.sourceId !== "string" || !feed.sourceId.trim() ||
      typeof feed.matchId !== "string" || !feed.matchId.trim() ||
      !validTimestamp(feed.fetchedAt) ||
      (feed.authority !== "official" && feed.authority !== "secondary") ||
      (feed.completeness !== "complete" && feed.completeness !== "incomplete") ||
      !validEvents(feed.events))
      return { status: "invalid", reason: "Malformed corner-event feed metadata or events" };
    if (feed.matchId !== expectedMatchId)
      return { status: "invalid", reason: "Corner-event feed belongs to a different match" };
    if (sourceIds.has(feed.sourceId))
      return { status: "invalid", reason: "Duplicate corner-event source supplied" };
    sourceIds.add(feed.sourceId);
  }

  const completeOfficial = feeds.filter(feed => feed.authority === "official" && feed.completeness === "complete");
  if (completeOfficial.length === 0)
    return { status: "unknown", reason: "No complete official corner-event feed is available" };

  const completeFeeds = feeds.filter(feed => feed.completeness === "complete");
  const baseline = canonicalEvents(completeOfficial[0]!.events);
  for (const feed of completeFeeds) {
    const candidate = canonicalEvents(feed.events);
    if (candidate.length !== baseline.length || candidate.some((event, index) => !sameEvent(event, baseline[index]!)))
      return { status: "conflicted", reason: "Complete corner-event feeds disagree; settlement is blocked",
        sourceIds: completeFeeds.map(item => item.sourceId) };
  }

  return {
    status: "accepted",
    confidence: completeOfficial.length > 1 ? "multi_source_agreement" : "single_official_source",
    events: baseline,
    sourceIds: completeOfficial.map(feed => feed.sourceId),
  };
}

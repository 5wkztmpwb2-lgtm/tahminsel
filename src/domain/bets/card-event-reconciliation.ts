import type { CardEvent } from "./numeric-settlement.js";

export interface CardEventFeed {
  sourceId: string;
  matchId: string;
  authority: "official" | "secondary";
  completeness: "complete" | "incomplete";
  fetchedAt: string;
  definitionId: string;
  events: readonly CardEvent[];
}

export type CardEventReconciliation =
  | {
      status: "accepted";
      definitionId: string;
      events: CardEvent[];
      sourceIds: string[];
      confidence: "single_official_source" | "multi_source_agreement";
    }
  | { status: "unknown"; reason: string }
  | { status: "conflicted"; reason: string; sourceIds: string[] }
  | { status: "invalid"; reason: string };

function validTimestamp(value: string): boolean {
  return typeof value === "string" && Number.isFinite(Date.parse(value));
}

function validCardEvents(events: readonly CardEvent[]): boolean {
  if (!Array.isArray(events)) return false;
  const ids = new Set<string>();
  for (const event of events) {
    if (!event || typeof event.id !== "string" || !event.id.trim() || ids.has(event.id) ||
        (event.type !== "yellow" && event.type !== "direct_red" && event.type !== "second_yellow_red") ||
        (event.period !== "first_half" && event.period !== "second_half") ||
        typeof event.isPlayingParticipant !== "boolean" ||
        typeof event.occurredDuringMarketPeriod !== "boolean" ||
        typeof event.afterFinalWhistle !== "boolean") return false;
    ids.add(event.id);
  }
  return true;
}

function canonicalEvents(events: readonly CardEvent[]): CardEvent[] {
  return [...events].map(event => ({ ...event })).sort((a, b) => a.id.localeCompare(b.id));
}

function sameEvents(a: readonly CardEvent[], b: readonly CardEvent[]): boolean {
  const left = canonicalEvents(a);
  const right = canonicalEvents(b);
  return left.length === right.length && left.every((event, index) => {
    const other = right[index]!;
    return event.id === other.id && event.type === other.type &&
      event.period === other.period &&
      event.isPlayingParticipant === other.isPlayingParticipant &&
      event.occurredDuringMarketPeriod === other.occurredDuringMarketPeriod &&
      event.afterFinalWhistle === other.afterFinalWhistle;
  });
}

/** Card events reconcile only when source definitions match and complete feeds agree event-for-event. */
export function reconcileCardEventFeeds(
  expectedMatchId: string,
  expectedDefinitionId: string,
  feeds: readonly CardEventFeed[]
): CardEventReconciliation {
  if (typeof expectedMatchId !== "string" || !expectedMatchId.trim() ||
      typeof expectedDefinitionId !== "string" || !expectedDefinitionId.trim())
    return { status: "invalid", reason: "Expected match ID and card-event definition are required" };
  if (!Array.isArray(feeds))
    return { status: "invalid", reason: "Card-event feeds must be an array" };

  const sourceIds = new Set<string>();
  for (const feed of feeds) {
    if (!feed || typeof feed.sourceId !== "string" || !feed.sourceId.trim() ||
        typeof feed.matchId !== "string" || !feed.matchId.trim() ||
        !validTimestamp(feed.fetchedAt) ||
        (feed.authority !== "official" && feed.authority !== "secondary") ||
        (feed.completeness !== "complete" && feed.completeness !== "incomplete") ||
        typeof feed.definitionId !== "string" || !feed.definitionId.trim() ||
        !validCardEvents(feed.events))
      return { status: "invalid", reason: "Malformed card-event feed metadata or events" };
    if (feed.matchId !== expectedMatchId)
      return { status: "invalid", reason: "Card-event feed belongs to a different match" };
    if (sourceIds.has(feed.sourceId))
      return { status: "invalid", reason: "Duplicate card-event source supplied" };
    sourceIds.add(feed.sourceId);
    if (feed.definitionId !== expectedDefinitionId)
      return { status: "invalid", reason: "Card-event definitions differ; provider events are not comparable" };
  }

  const completeOfficial = feeds.filter(feed =>
    feed.authority === "official" && feed.completeness === "complete");
  if (completeOfficial.length === 0)
    return { status: "unknown", reason: "No complete official card-event feed is available" };

  const completeFeeds = feeds.filter(feed => feed.completeness === "complete");
  const baseline = canonicalEvents(completeOfficial[0]!.events);
  for (const feed of completeFeeds) {
    if (!sameEvents(baseline, feed.events))
      return {
        status: "conflicted",
        reason: "Complete card-event feeds disagree; settlement is blocked",
        sourceIds: completeFeeds.map(item => item.sourceId)
      };
  }

  return {
    status: "accepted",
    definitionId: expectedDefinitionId,
    events: baseline,
    sourceIds: completeFeeds.map(feed => feed.sourceId),
    confidence: completeFeeds.length > 1 ? "multi_source_agreement" : "single_official_source"
  };
}

import type { CardEvent } from "./numeric-settlement.js";

export interface CardEventFeed {
  sourceId: string;
  matchId: string;
  authority: "official" | "secondary";
  completeness: "complete" | "incomplete";
  fetchedAt: string;
  definitionId: string;
  /** Optional for legacy aggregate feeds; required by the team-scoped observation adapter. */
  homeTeamId?: string;
  awayTeamId?: string;
  events: readonly CardEvent[];
}

export type CardEventReconciliation =
  | {
      status: "accepted";
      definitionId: string;
      events: CardEvent[];
      sourceIds: string[];
      confidence: "single_official_source" | "multi_source_agreement";
      homeTeamId?: string;
      awayTeamId?: string;
    }
  | { status: "unknown"; reason: string }
  | { status: "conflicted"; reason: string; sourceIds: string[] }
  | { status: "invalid"; reason: string };

function validTimestamp(value: string): boolean {
  return typeof value === "string" && Number.isFinite(Date.parse(value));
}

function validCardEvents(events: readonly CardEvent[], feed?: CardEventFeed): boolean {
  if (!Array.isArray(events)) return false;
  const ids = new Set<string>();
  for (const event of events) {
    if (!event || typeof event.id !== "string" || !event.id.trim() || ids.has(event.id) ||
        (event.type !== "yellow" && event.type !== "direct_red" && event.type !== "second_yellow_red") ||
        (event.period !== "first_half" && event.period !== "second_half") ||
        typeof event.isPlayingParticipant !== "boolean" ||
        typeof event.occurredDuringMarketPeriod !== "boolean" ||
        typeof event.afterFinalWhistle !== "boolean") return false;
    if (event.teamId !== undefined || event.teamSide !== undefined) {
      if (typeof event.teamId !== "string" || !event.teamId.trim() ||
          (event.teamSide !== "home" && event.teamSide !== "away") ||
          !feed?.homeTeamId || !feed.awayTeamId ||
          event.teamId !== (event.teamSide === "home" ? feed.homeTeamId : feed.awayTeamId)) return false;
    }
    ids.add(event.id);
  }
  if (feed && (feed.homeTeamId !== undefined || feed.awayTeamId !== undefined)) {
    if (typeof feed.homeTeamId !== "string" || !feed.homeTeamId.trim() ||
        typeof feed.awayTeamId !== "string" || !feed.awayTeamId.trim() ||
        feed.homeTeamId === feed.awayTeamId ||
        events.some(event => !event.teamId || !event.teamSide)) return false;
  }
  return true;
}

function eventFactKey(event: CardEvent): string {
  return JSON.stringify([
    event.type, event.period, event.isPlayingParticipant,
    event.occurredDuringMarketPeriod, event.afterFinalWhistle,
    event.teamId ?? null, event.teamSide ?? null,
  ]);
}

function canonicalEvents(events: readonly CardEvent[]): CardEvent[] {
  return [...events].map(event => ({ ...event })).sort((a, b) =>
    eventFactKey(a).localeCompare(eventFactKey(b)) || a.id.localeCompare(b.id),
  );
}

function sameEvents(a: readonly CardEvent[], b: readonly CardEvent[]): boolean {
  const left = canonicalEvents(a), right = canonicalEvents(b);
  return left.length === right.length && left.every((event, index) =>
    eventFactKey(event) === eventFactKey(right[index]!),
  );
}

/** Card events reconcile only when source definitions and complete event facts agree. */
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
        !validCardEvents(feed.events, feed))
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
  const baselineFeed = completeOfficial[0]!;
  const baseline: CardEvent[] = baselineFeed.events.map((event: CardEvent) => ({ ...event }));
  for (const feed of completeFeeds) {
    const sameTeams = feed.homeTeamId === baselineFeed.homeTeamId &&
      feed.awayTeamId === baselineFeed.awayTeamId;
    if (!sameTeams || !sameEvents(baseline, feed.events))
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
    confidence: completeFeeds.length > 1 ? "multi_source_agreement" : "single_official_source",
    ...(baselineFeed.homeTeamId ? { homeTeamId: baselineFeed.homeTeamId } : {}),
    ...(baselineFeed.awayTeamId ? { awayTeamId: baselineFeed.awayTeamId } : {}),
  };
}

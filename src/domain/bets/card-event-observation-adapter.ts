import type { ExpertDataObservation, ObservationPeriod } from "../engines/bot-contracts.js";
import { reconcileCardEventFeeds, type CardEventFeed, type CardEventReconciliation } from "./card-event-reconciliation.js";
import { isValidCardPointPolicy, type CardPointPolicy } from "./numeric-settlement.js";

export interface CardObservationBuildContext {
  matchCompletedAt: string;
  evidencePrefix: string;
  cardPointPolicy: CardPointPolicy;
}

const PERIODS = ["first_half", "second_half", "full_time"] as const;
type CardPeriod = typeof PERIODS[number];

function eligible(event: CardEventFeed["events"][number]): boolean {
  return event.isPlayingParticipant && event.occurredDuringMarketPeriod && !event.afterFinalWhistle;
}

function eventFactKey(event: CardEventFeed["events"][number]): string {
  return [event.type, event.period, event.teamId, event.teamSide,
    event.isPlayingParticipant, event.occurredDuringMarketPeriod, event.afterFinalWhistle].join("|");
}

function sameReconciliation(a: CardEventReconciliation, b: CardEventReconciliation): boolean {
  if (a.status !== "accepted" || b.status !== "accepted" ||
      a.definitionId !== b.definitionId ||
      a.homeTeamId !== b.homeTeamId || a.awayTeamId !== b.awayTeamId) return false;
  const left = a.events.map(eventFactKey), right = b.events.map(eventFactKey);
  left.sort(); right.sort();
  const leftSources = [...a.sourceIds].sort(), rightSources = [...b.sourceIds].sort();
  return left.length === right.length && left.every((key, index) => key === right[index]) &&
    leftSources.length === rightSources.length && leftSources.every((id, index) => id === rightSources[index]);
}

/**
 * Builds historical team observations only from a freshly re-reconciled,
 * complete official event set with explicit team identities.
 */
export function mapReconciledCardEventsToObservations(
  reconciliation: CardEventReconciliation,
  feeds: readonly CardEventFeed[],
  context: CardObservationBuildContext,
): ExpertDataObservation[] {
  if (!reconciliation || reconciliation.status !== "accepted" || !Array.isArray(feeds) ||
      !context || typeof context.evidencePrefix !== "string" || !context.evidencePrefix.trim() ||
      typeof context.matchCompletedAt !== "string" || !Number.isFinite(Date.parse(context.matchCompletedAt)) ||
      !isValidCardPointPolicy(context.cardPointPolicy)) return [];

  const expectedMatchId = feeds[0]?.matchId;
  if (!expectedMatchId) return [];
  const verified = reconcileCardEventFeeds(expectedMatchId, reconciliation.definitionId, feeds);
  if (!sameReconciliation(reconciliation, verified) || verified.status !== "accepted" ||
      !verified.homeTeamId || !verified.awayTeamId || verified.homeTeamId === verified.awayTeamId) return [];

  const officialFeeds = feeds.filter(feed =>
    feed.authority === "official" && feed.completeness === "complete" &&
    verified.sourceIds.includes(feed.sourceId) && feed.homeTeamId === verified.homeTeamId &&
    feed.awayTeamId === verified.awayTeamId &&
    Number.isFinite(Date.parse(feed.fetchedAt)) &&
    Date.parse(context.matchCompletedAt) <= Date.parse(feed.fetchedAt)
  );
  if (officialFeeds.length === 0) return [];
  const feed = [...officialFeeds].sort((a, b) =>
    Date.parse(b.fetchedAt) - Date.parse(a.fetchedAt) || a.sourceId.localeCompare(b.sourceId)
  )[0]!;
  const eligibleEvents = verified.events.filter(eligible);
  const teams = [
    { side: "home" as const, teamId: feed.homeTeamId },
    { side: "away" as const, teamId: feed.awayTeamId },
  ];
  const output: ExpertDataObservation[] = [];

  for (const period of PERIODS) {
    for (const team of teams) {
      const events = eligibleEvents.filter(event =>
        event.teamId === team.teamId && event.teamSide === team.side &&
        (period === "full_time" || event.period === period)
      );
      // Without player identity, do not guess whether a yellow and a
      // second-yellow dismissal represent a countable duplicate sequence.
      const ambiguousSecondYellow = events.some(event => event.type === "yellow") &&
        events.some(event => event.type === "second_yellow_red");
      const cardCount = ambiguousSecondYellow ? Number.NaN : events.reduce((sum, event) =>
        sum + (event.type === "yellow" ? context.cardPointPolicy.yellow
          : event.type === "direct_red" ? context.cardPointPolicy.directRed
          : context.cardPointPolicy.secondYellowRed), 0);
      const redEvents = events.filter(event =>
        event.type === "direct_red" || event.type === "second_yellow_red"
      ).length;
      const directRedEvents = events.filter(event => event.type === "direct_red").length;
      const base = `${context.evidencePrefix}:${feed.matchId}:${period}:${team.side}`;
      const common = {
        matchId: feed.matchId,
        teamSide: team.side,
        period: period as ObservationPeriod,
        authority: "official" as const,
        completeness: "complete" as const,
        sourceId: feed.sourceId,
        observedAt: context.matchCompletedAt,
      };
      if (Number.isFinite(cardCount)) {
        output.push({
          ...common,
          subjectId: team.teamId,
          observationId: `${base}:iddaa-card-count`,
          metricDefinitionId: "iddaa_card_count_v1",
          metric: "iddaa_card_count",
          value: cardCount,
          unit: "iddaa_card_points",
          evidenceId: `${context.evidencePrefix}:${feed.matchId}:card-count:${period}:${team.side}`,
        });
      }
      output.push({
        ...common,
        subjectId: team.side === "home" ? "h" : "a",
        observationId: `${base}:red-card-events`,
        metricDefinitionId: "red_card_events_v1",
        metric: "red_card_events",
        value: redEvents,
        unit: "events",
        evidenceId: `${context.evidencePrefix}:${feed.matchId}:red-card-events:${period}:${team.side}`,
      });
      output.push({
        ...common,
        subjectId: team.side === "home" ? "h" : "a",
        observationId: `${base}:direct-red-card-events`,
        metricDefinitionId: "direct_red_card_events_v1",
        metric: "direct_red_card_events",
        value: directRedEvents,
        unit: "events",
        evidenceId: `${context.evidencePrefix}:${feed.matchId}:direct-red-card-events:${period}:${team.side}`,
      });
    }
  }
  return output;
}

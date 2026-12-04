export type BsdCommentaryType =
  | "period_start" | "period_end" | "goal" | "penalty_goal" | "own_goal"
  | "penalty_missed" | "yellow_card" | "second_yellow_card" | "red_card"
  | "substitution" | "var" | "added_time" | "shot_saved" | "shot_missed"
  | "shot_blocked" | "shot_post" | "corner" | "offside";

export interface BsdCommentaryContext {
  sourceId: string;
  matchId: string;
  fetchedAt: string;
  completeness: "complete" | "incomplete";
}

export interface BsdCommentaryEvent {
  id: string;
  type: BsdCommentaryType;
  side: "home" | "away" | null;
  minute: number;
  addedTime: number | null;
  second: number | null;
  playerId: number | null;
  rescinded: boolean;
}

export interface BsdCommentaryFeed {
  sourceId: string;
  matchId: string;
  fetchedAt: string;
  completeness: "complete" | "incomplete";
  definitionId: "bsd-commentary-events-v1";
  hasPlayByPlay: boolean;
  events: BsdCommentaryEvent[];
  counts: {
    corners: { home: number; away: number };
    cards: { home: number | null; away: number | null };
  };
}

export type BsdCommentaryNormalization =
  | { status: "accepted"; feed: BsdCommentaryFeed }
  | { status: "blocked"; cause: "invalid_context" | "invalid_payload"; reason: string };

const TYPES = new Set<BsdCommentaryType>([
  "period_start", "period_end", "goal", "penalty_goal", "own_goal", "penalty_missed",
  "yellow_card", "second_yellow_card", "red_card", "substitution", "var", "added_time",
  "shot_saved", "shot_missed", "shot_blocked", "shot_post", "corner", "offside"
]);
const CARD_TYPES = new Set<BsdCommentaryType>(["yellow_card", "second_yellow_card", "red_card"]);

function sameEvent(a: BsdCommentaryEvent, b: BsdCommentaryEvent): boolean {
  return a.id === b.id && a.type === b.type && a.side === b.side &&
    a.minute === b.minute && a.addedTime === b.addedTime && a.second === b.second &&
    a.playerId === b.playerId && a.rescinded === b.rescinded;
}

/**
 * Normalizes BSD commentary lines. Stable provider IDs are used for refresh de-duplication.
 * Corners are only counted when has_play_by_play is true; cards remain available without
 * play-by-play coverage. Rescinded cards remain in the event timeline but are excluded
 * from active card counts. Counts here are analysis counts, not bookmaker settlement.
 */
export function normalizeBsdCommentary(
  context: BsdCommentaryContext,
  payload: unknown
): BsdCommentaryNormalization {
  if (!context || typeof context.sourceId !== "string" || !context.sourceId.trim() ||
      typeof context.matchId !== "string" || !context.matchId.trim() ||
      typeof context.fetchedAt !== "string" || !Number.isFinite(Date.parse(context.fetchedAt)) ||
      (context.completeness !== "complete" && context.completeness !== "incomplete"))
    return { status: "blocked", cause: "invalid_context", reason: "Invalid BSD commentary context" };

  if (!payload || typeof payload !== "object")
    return { status: "blocked", cause: "invalid_payload", reason: "BSD commentary payload must be an object" };
  const body = payload as Record<string, unknown>;
  if (typeof body.event_id !== "number" || !Number.isInteger(body.event_id) ||
      String(body.event_id) !== context.matchId ||
      typeof body.has_play_by_play !== "boolean" || !Array.isArray(body.commentary))
    return { status: "blocked", cause: "invalid_payload", reason: "Commentary event identity, coverage flag or rows are invalid" };

  const eventsById = new Map<string, BsdCommentaryEvent>();
  for (const raw of body.commentary) {
    if (!raw || typeof raw !== "object")
      return { status: "blocked", cause: "invalid_payload", reason: "Malformed commentary row" };
    const row = raw as Record<string, unknown>;
    if (typeof row.id !== "string" || !row.id.trim() ||
        typeof row.type !== "string" || !TYPES.has(row.type as BsdCommentaryType) ||
        !(row.team === "home" || row.team === "away" || row.team === null) ||
        !Number.isInteger(row.minute) || (row.minute as number) < 0 || (row.minute as number) > 130 ||
        !(row.added_time === undefined || row.added_time === null ||
          (Number.isInteger(row.added_time) && (row.added_time as number) >= 0)) ||
        !(row.second === undefined || row.second === null ||
          (Number.isInteger(row.second) && (row.second as number) >= 0 && (row.second as number) <= 59)) ||
        !(row.player === undefined || row.player === null || typeof row.player === "object") ||
        !(row.rescinded === undefined || typeof row.rescinded === "boolean"))
      return { status: "blocked", cause: "invalid_payload", reason: "Commentary row has invalid ID, type, side or timing" };

    const player = row.player as Record<string, unknown> | null | undefined;
    const playerId = player && player.id !== undefined ? player.id : null;
    if (!(playerId === null || (Number.isInteger(playerId) && (playerId as number) > 0)))
      return { status: "blocked", cause: "invalid_payload", reason: "Commentary player ID is invalid" };

    const event: BsdCommentaryEvent = {
      id: row.id,
      type: row.type as BsdCommentaryType,
      side: row.team,
      minute: row.minute as number,
      addedTime: (row.added_time as number | null | undefined) ?? null,
      second: (row.second as number | null | undefined) ?? null,
      playerId: playerId as number | null,
      rescinded: row.rescinded === true
    };
    const previous = eventsById.get(event.id);
    if (previous && !sameEvent(previous, event))
      return { status: "blocked", cause: "invalid_payload", reason: "Same commentary ID has conflicting event data" };
    if (!previous) eventsById.set(event.id, event);
  }

  const events = [...eventsById.values()];
  const cardEvents = events.filter(event => CARD_TYPES.has(event.type));
  const cardCoverageComplete = cardEvents.every(event => {
    const raw = (body.commentary as Record<string, unknown>[]).find(row => row.id === event.id);
    return raw?.rescinded === true || raw?.rescinded === false;
  });
  const counts = {
    corners: { home: 0, away: 0 },
    cards: { home: cardCoverageComplete ? 0 : null, away: cardCoverageComplete ? 0 : null }
  };
  for (const event of events) {
    if (event.side === null || event.rescinded) continue;
    if (event.type === "corner" && body.has_play_by_play)
      counts.corners[event.side] += 1;
    if (CARD_TYPES.has(event.type) && cardCoverageComplete)
      counts.cards[event.side] = (counts.cards[event.side] ?? 0) + 1;
  }

  return {
    status: "accepted",
    feed: {
      sourceId: context.sourceId,
      matchId: context.matchId,
      fetchedAt: context.fetchedAt,
      completeness: context.completeness,
      definitionId: "bsd-commentary-events-v1",
      hasPlayByPlay: body.has_play_by_play,
      events,
      counts
    }
  };
}

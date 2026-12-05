export type BsdIncidentType =
  | "goal" | "card" | "substitution" | "period" | "injuryTime"
  | "varDecision" | "penalty_missed";

export type BsdVarDecision =
  | "goalNotAwarded" | "goalAwarded" | "penaltyAwarded" | "penaltyNotAwarded"
  | "cardUpgrade" | "redCardGiven" | "mistakenIdentity" | "review";

export interface BsdIncidentsContext {
  sourceId: string;
  matchId: string;
  fetchedAt: string;
  completeness: "complete" | "incomplete";
}

export interface BsdIncident {
  id: string | null;
  type: BsdIncidentType;
  minute: number;
  periodSecond: number;
  isHome: boolean | null;
  rescinded: boolean | null;
  player: string | null;
  playerId: number | null;
  addedTime: number | null;
  decision: BsdVarDecision | null;
  confirmed: boolean | null;
}

export interface BsdIncidentsFeed {
  sourceId: string;
  matchId: string;
  fetchedAt: string;
  completeness: "complete" | "incomplete";
  definitionId: "bsd-incidents-v1";
  incidents: BsdIncident[];
  counts: {
    cards: { total: number | null };
    rescindedCards: { total: number | null };
  };
}

export type BsdIncidentsNormalization =
  | { status: "accepted"; feed: BsdIncidentsFeed }
  | { status: "blocked"; cause: "invalid_context" | "invalid_payload"; reason: string };

const INCIDENT_TYPES = new Set<BsdIncidentType>([
  "goal", "card", "substitution", "period", "injuryTime", "varDecision", "penalty_missed"
]);
const VAR_DECISIONS = new Set<BsdVarDecision>([
  "goalNotAwarded", "goalAwarded", "penaltyAwarded", "penaltyNotAwarded",
  "cardUpgrade", "redCardGiven", "mistakenIdentity", "review"
]);

/**
 * Normalizes BSD incidents and preserves documented VAR decision metadata.
 * Generic card incidents are counted only when the feed is complete and every
 * card explicitly carries rescinded status. No yellow/red subtype is inferred.
 */
export function normalizeBsdIncidents(
  context: BsdIncidentsContext,
  payload: unknown
): BsdIncidentsNormalization {
  if (!context || typeof context.sourceId !== "string" || !context.sourceId.trim() ||
      typeof context.matchId !== "string" || !context.matchId.trim() ||
      typeof context.fetchedAt !== "string" || !Number.isFinite(Date.parse(context.fetchedAt)) ||
      (context.completeness !== "complete" && context.completeness !== "incomplete"))
    return { status: "blocked", cause: "invalid_context", reason: "Invalid BSD incidents context" };

  if (!payload || typeof payload !== "object")
    return { status: "blocked", cause: "invalid_payload", reason: "BSD incidents payload must be an object" };
  const body = payload as Record<string, unknown>;
  if (!Number.isInteger(body.event_id) || String(body.event_id) !== context.matchId ||
      !Array.isArray(body.incidents))
    return { status: "blocked", cause: "invalid_payload", reason: "Incident event identity or rows are invalid" };

  const incidents: BsdIncident[] = [];
  for (const raw of body.incidents) {
    if (!raw || typeof raw !== "object")
      return { status: "blocked", cause: "invalid_payload", reason: "Malformed incident row" };
    const row = raw as Record<string, unknown>;
    const optionalString = (value: unknown) => value === undefined || value === null || typeof value === "string";
    if (typeof row.type !== "string" || !INCIDENT_TYPES.has(row.type as BsdIncidentType) ||
        !Number.isInteger(row.minute) || (row.minute as number) < 0 || (row.minute as number) > 150 ||
        !Number.isInteger(row.period_second) || (row.period_second as number) < 0 ||
        !(row.is_home === undefined || row.is_home === null || typeof row.is_home === "boolean") ||
        !(row.rescinded === undefined || typeof row.rescinded === "boolean") ||
        !(row.id === undefined || row.id === null || typeof row.id === "string") ||
        !optionalString(row.player) ||
        !(row.player_id === undefined || row.player_id === null ||
          (Number.isInteger(row.player_id) && (row.player_id as number) > 0)) ||
        !(row.added_time === undefined || row.added_time === null ||
          (Number.isInteger(row.added_time) && (row.added_time as number) >= 0)) ||
        !(row.confirmed === undefined || typeof row.confirmed === "boolean") ||
        !(row.decision === undefined || row.decision === null ||
          (typeof row.decision === "string" && VAR_DECISIONS.has(row.decision as BsdVarDecision))) ||
        (row.type === "varDecision" && row.decision !== undefined && row.decision !== null &&
          (typeof row.decision !== "string" || !VAR_DECISIONS.has(row.decision as BsdVarDecision))))
      return { status: "blocked", cause: "invalid_payload", reason: "Incident row has invalid type, timing or metadata" };

    incidents.push({
      id: typeof row.id === "string" ? row.id : null,
      type: row.type as BsdIncidentType,
      minute: row.minute as number,
      periodSecond: row.period_second as number,
      isHome: typeof row.is_home === "boolean" ? row.is_home : null,
      rescinded: typeof row.rescinded === "boolean" ? row.rescinded : null,
      player: typeof row.player === "string" ? row.player : null,
      playerId: Number.isInteger(row.player_id) ? row.player_id as number : null,
      addedTime: Number.isInteger(row.added_time) ? row.added_time as number : null,
      decision: typeof row.decision === "string" ? row.decision as BsdVarDecision : null,
      confirmed: typeof row.confirmed === "boolean" ? row.confirmed : null
    });
  }

  const cardIncidents = incidents.filter(incident => incident.type === "card");
  const cardEvidenceComplete = context.completeness === "complete" &&
    cardIncidents.every(incident => incident.rescinded !== null);
  const activeCards = cardIncidents.filter(incident => incident.rescinded === false).length;
  const rescindedCards = cardIncidents.filter(incident => incident.rescinded === true).length;

  return {
    status: "accepted",
    feed: {
      sourceId: context.sourceId,
      matchId: context.matchId,
      fetchedAt: context.fetchedAt,
      completeness: context.completeness,
      definitionId: "bsd-incidents-v1",
      incidents,
      counts: {
        cards: { total: cardEvidenceComplete ? activeCards : null },
        rescindedCards: { total: cardEvidenceComplete ? rescindedCards : null }
      }
    }
  };
}

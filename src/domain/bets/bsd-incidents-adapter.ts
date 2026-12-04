export type BsdIncidentType =
  | "goal" | "card" | "substitution" | "period" | "injuryTime"
  | "varDecision" | "penalty_missed";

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

/**
 * Normalizes BSD's incidents resource. Card totals are only emitted when the feed
 * is declared complete and every card explicitly states whether it was rescinded.
 * The endpoint's generic card type is intentionally not split into yellow/red
 * without a documented, validated card subtype field.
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
    if (typeof row.type !== "string" || !INCIDENT_TYPES.has(row.type as BsdIncidentType) ||
        !Number.isInteger(row.minute) || (row.minute as number) < 0 || (row.minute as number) > 150 ||
        !Number.isInteger(row.period_second) || (row.period_second as number) < 0 ||
        !(row.is_home === undefined || row.is_home === null || typeof row.is_home === "boolean") ||
        !(row.rescinded === undefined || typeof row.rescinded === "boolean") ||
        !(row.id === undefined || row.id === null || typeof row.id === "string"))
      return { status: "blocked", cause: "invalid_payload", reason: "Incident row has invalid type, timing or metadata" };

    incidents.push({
      id: typeof row.id === "string" ? row.id : null,
      type: row.type as BsdIncidentType,
      minute: row.minute as number,
      periodSecond: row.period_second as number,
      isHome: typeof row.is_home === "boolean" ? row.is_home : null,
      rescinded: typeof row.rescinded === "boolean" ? row.rescinded : null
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

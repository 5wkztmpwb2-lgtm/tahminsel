import type { BsdEventCoverageSnapshot } from "./bsd-data-coverage.js";

export type BsdArchiveSection =
  | "event"
  | "stats"
  | "playerStats"
  | "lineups"
  | "incidents"
  | "commentary"
  | "shotmap"
  | "odds"
  | "heatmaps";

export type BsdSectionFetchState = "fetched" | "unavailable" | "unknown" | "failed";

export interface BsdSectionFetchStatus {
  state: BsdSectionFetchState;
  /** Stable machine-readable reason; never stores credentials or raw provider responses. */
  reason?: string;
}

export interface BsdArchivedEventInput {
  eventId: number;
  leagueId?: number;
  seasonId?: number;
  fetchedAt: string;
  event: Record<string, unknown>;
  coverage: BsdEventCoverageSnapshot;
  sections?: Partial<Record<Exclude<BsdArchiveSection, "event">, unknown>>;
  sectionFetchStatus?: Partial<Record<Exclude<BsdArchiveSection, "event">, BsdSectionFetchStatus>>;
}

export interface BsdArchivedEventRecord {
  schemaVersion: 1;
  sourceId: "bsd";
  sourceEventId: number;
  leagueId: number | null;
  seasonId: number | null;
  recordKey: string;
  fetchedAt: string;
  matchStatus: string | null;
  coverage: BsdEventCoverageSnapshot;
  sections: Partial<Record<BsdArchiveSection, unknown>>;
  presentSections: BsdArchiveSection[];
  sectionFetchStatus: Partial<Record<Exclude<BsdArchiveSection, "event">, BsdSectionFetchStatus>>;
}

/**
 * Creates a provenance-preserving archive envelope.
 * recordKey is stable across re-fetches, so persistence can safely upsert by source + event ID.
 * Raw provider section payloads are retained without merging unlike metric definitions.
 */
export function createBsdArchivedEventRecord(input: BsdArchivedEventInput): BsdArchivedEventRecord {
  if (!Number.isSafeInteger(input.eventId) || input.eventId <= 0) {
    throw new Error("eventId must be a positive safe integer");
  }
  if (input.leagueId !== undefined && (!Number.isSafeInteger(input.leagueId) || input.leagueId <= 0)) throw new Error("leagueId must be positive");
  if (input.seasonId !== undefined && (!Number.isSafeInteger(input.seasonId) || input.seasonId <= 0)) throw new Error("seasonId must be positive");
  const fetchedAt = new Date(input.fetchedAt);
  if (!Number.isFinite(fetchedAt.getTime())) throw new Error("fetchedAt must be a valid ISO date");
  if (!input.event || typeof input.event !== "object" || Array.isArray(input.event)) {
    throw new Error("event payload must be an object");
  }
  if (input.coverage.sourceId !== "bsd" || input.coverage.eventId !== input.eventId) {
    throw new Error("coverage source and event ID must match the archived event");
  }

  const sections: BsdArchivedEventRecord["sections"] = { event: input.event };
  for (const [key, value] of Object.entries(input.sections ?? {})) {
    if (value !== undefined && value !== null) {
      sections[key as Exclude<BsdArchiveSection, "event">] = value;
    }
  }
  const presentSections = (Object.keys(sections) as BsdArchiveSection[]).sort();

  return {
    schemaVersion: 1,
    sourceId: "bsd",
    sourceEventId: input.eventId,
    leagueId: input.leagueId ?? null,
    seasonId: input.seasonId ?? null,
    recordKey: `bsd:event:${input.eventId}`,
    fetchedAt: fetchedAt.toISOString(),
    matchStatus: input.coverage.matchStatus ??
      (typeof input.event.status === "string" ? input.event.status : null),
    coverage: input.coverage,
    sections,
    presentSections,
    sectionFetchStatus: { ...(input.sectionFetchStatus ?? {}) }
  };
}

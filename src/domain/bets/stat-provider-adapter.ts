import type { StatCountFeed, ReconciledStatMetric } from "./stat-count-reconciliation.js";

export type StatProviderId =
  | "sofascore"
  | "livesport"
  | "mackolik"
  | "sports_bzzoiro"
  | "official_match_report"
  | "custom";

export interface StatProviderMapping {
  providerId: StatProviderId;
  metric: ReconciledStatMetric;
  definitionId: string;
  authority: "official" | "secondary";
  verification: "verified" | "unverified";
  fields: {
    firstHalf: string;
    fullTime: string;
  };
  evidence?: {
    sourceUrl: string;
    checkedAt: string;
    schemaVersion: string;
    notes?: string;
  };
}

export interface StatProviderSnapshotContext {
  sourceId: string;
  matchId: string;
  fetchedAt: string;
  completeness: "complete" | "incomplete";
}

export type StatProviderNormalization =
  | { status: "accepted"; feed: StatCountFeed }
  | { status: "blocked"; reason: string; cause: "unverified_mapping" | "invalid_mapping" | "invalid_payload" };

function validPath(path: string): boolean {
  return typeof path === "string" && path.trim().length > 0 &&
    path.split(".").every(part => part.length > 0 && part !== "__proto__" && part !== "prototype" && part !== "constructor");
}

function readNumericPath(payload: unknown, path: string): number | undefined {
  if (!validPath(path) || !payload || typeof payload !== "object") return undefined;
  let current: unknown = payload;
  for (const part of path.split(".")) {
    if (!current || typeof current !== "object" || !Object.prototype.hasOwnProperty.call(current, part))
      return undefined;
    current = (current as Record<string, unknown>)[part];
  }
  return typeof current === "number" && Number.isInteger(current) && current >= 0
    ? current
    : undefined;
}

function validEvidence(mapping: StatProviderMapping): boolean {
  const evidence = mapping.evidence;
  if (!evidence || typeof evidence.sourceUrl !== "string" ||
      !evidence.sourceUrl.startsWith("https://") ||
      !Number.isFinite(Date.parse(evidence.checkedAt)) ||
      typeof evidence.schemaVersion !== "string" || !evidence.schemaVersion.trim()) return false;
  return true;
}

/**
 * Converts one provider's explicitly documented field paths into the canonical count-feed shape.
 * Unverified mappings never produce settlement-ready feeds; numeric strings are not silently coerced.
 */
export function normalizeStatProviderSnapshot(
  mapping: StatProviderMapping,
  context: StatProviderSnapshotContext,
  payload: unknown
): StatProviderNormalization {
  if (!mapping || !context || typeof context.sourceId !== "string" || !context.sourceId.trim() ||
      typeof context.matchId !== "string" || !context.matchId.trim() ||
      typeof context.fetchedAt !== "string" || !Number.isFinite(Date.parse(context.fetchedAt)) ||
      (context.completeness !== "complete" && context.completeness !== "incomplete"))
    return { status: "blocked", cause: "invalid_mapping", reason: "Invalid provider snapshot context" };

  if (!["sofascore", "livesport", "mackolik", "sports_bzzoiro", "official_match_report", "custom"].includes(mapping.providerId) ||
      !["corners", "shots", "shots_on_target"].includes(mapping.metric) ||
      typeof mapping.definitionId !== "string" || !mapping.definitionId.trim() ||
      (mapping.authority !== "official" && mapping.authority !== "secondary") ||
      !mapping.fields || !validPath(mapping.fields.firstHalf) || !validPath(mapping.fields.fullTime))
    return { status: "blocked", cause: "invalid_mapping", reason: "Provider metric mapping is malformed" };

  if (mapping.verification !== "verified" || !validEvidence(mapping))
    return {
      status: "blocked",
      cause: "unverified_mapping",
      reason: "Provider field mapping requires checked source documentation and a schema version"
    };

  const firstHalf = readNumericPath(payload, mapping.fields.firstHalf);
  const fullTime = readNumericPath(payload, mapping.fields.fullTime);
  if (firstHalf === undefined || fullTime === undefined || fullTime < firstHalf)
    return {
      status: "blocked",
      cause: "invalid_payload",
      reason: "Provider payload lacks valid integer period counts or has inconsistent totals"
    };

  return {
    status: "accepted",
    feed: {
      sourceId: context.sourceId,
      matchId: context.matchId,
      authority: mapping.authority,
      completeness: context.completeness,
      fetchedAt: context.fetchedAt,
      metric: mapping.metric,
      definitionId: mapping.definitionId,
      unit: "count",
      firstHalf,
      fullTime
    }
  };
}

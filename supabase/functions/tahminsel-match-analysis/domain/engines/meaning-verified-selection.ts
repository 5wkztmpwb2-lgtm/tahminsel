import { INITIAL_MARKET_CATALOG } from "../bets/catalog.ts";
import { getCanonicalMarketSelections } from "../bets/validation.ts";
import { createProductionBettingMappingRegistry } from "../bets/production-mappings.ts";
import type { Bookmaker } from "../bets/types.ts";
import { resolveBsdOddsKey, isBsdOddsKeyCatalogCompatible } from "../bets/bsd-odds-key-adapter.ts";
import type { MeaningVerifiedSelection, ObservationPeriod } from "./bot-contracts.ts";

const issuedSelections = new WeakSet<object>();
let productionRegistry: ReturnType<typeof createProductionBettingMappingRegistry> | undefined;
const marketById = new Map(INITIAL_MARKET_CATALOG.map((market) => [market.id, market]));
const selectionsByMarketId = new Map(
  INITIAL_MARKET_CATALOG.map((market) => [
    market.id,
    new Map(getCanonicalMarketSelections(market).map((selection) => [selection.id, selection])),
  ]),
);

/** Runtime provenance check; plain objects and copied/spread objects are rejected. */
export function isRuntimeIssuedMeaningSelection(value: unknown): boolean {
  return typeof value === "object" && value !== null && issuedSelections.has(value);
}

export function mapTimeScopeToObservationPeriod(scope: string | undefined): ObservationPeriod {
  switch (scope) {
    case "first_half_plus_stoppage":
      return "first_half";
    case "second_half_plus_stoppage":
      return "second_half";
    case "regulation_90_plus_stoppage":
      return "full_time";
    default:
      return "unknown";
  }
}

export type MeaningSelectionIssueResult =
  | { status: "matched"; selection: MeaningVerifiedSelection }
  | { status: "unknown" | "conflicted"; reason: string };

/**
 * Operator-native issuer. It resolves exact bookmaker labels against the
 * production mapping registry. BSD aggregate keys use the separate, exact
 * allow-listed issuer below; the two provenance paths are never conflated.
 */
export function issueMeaningSelectionFromProductionSource(input: {
  bookmaker: Bookmaker;
  rawMarketName: string;
  rawSelectionName: string;
  line?: number;
  threshold?: number;
  halfLines?: { firstHalf: number; secondHalf: number };
}): MeaningSelectionIssueResult {
  if (!input || typeof input !== "object" ||
      typeof input.rawMarketName !== "string" || !input.rawMarketName.trim() ||
      typeof input.rawSelectionName !== "string" || !input.rawSelectionName.trim()) {
    return { status: "unknown", reason: "Operator market and selection labels are required" };
  }

  const registry = productionRegistry ??= createProductionBettingMappingRegistry();
  const resolved = registry.resolve(
    input.bookmaker,
    input.rawMarketName,
    input.rawSelectionName,
    input.line,
    input.threshold,
    input.halfLines,
  );
  if (resolved.status !== "matched" || !resolved.marketId || !resolved.selectionId) {
    return {
      status: resolved.status === "conflicted" ? "conflicted" : "unknown",
      reason: resolved.reason ?? "Production market mapping is not verified",
    };
  }

  const market = marketById.get(resolved.marketId);
  if (!market) return { status: "unknown", reason: "Canonical market is missing" };
  const canonicalSelection = selectionsByMarketId.get(market.id)?.get(resolved.selectionId);
  if (!canonicalSelection) {
    return { status: "unknown", reason: "Canonical selection is missing" };
  }

  const resolvedHalfLines = resolved.firstHalfLine !== undefined && resolved.secondHalfLine !== undefined
    ? { firstHalf: resolved.firstHalfLine, secondHalf: resolved.secondHalfLine }
    : undefined;
  const suffix = resolvedHalfLines
    ? ` (İY ${resolvedHalfLines.firstHalf} / 2Y ${resolvedHalfLines.secondHalf})`
    : resolved.line !== undefined
      ? ` (${resolved.line})`
      : resolved.threshold !== undefined
        ? ` (en az ${resolved.threshold})`
        : "";
  const selection: MeaningVerifiedSelection = {
    marketId: market.id,
    selectionId: canonicalSelection.id,
    ...(resolved.line !== undefined && !resolvedHalfLines ? { line: resolved.line } : {}),
    ...(resolved.threshold !== undefined ? { threshold: resolved.threshold } : {}),
    ...(resolvedHalfLines ? { halfLines: resolvedHalfLines } : {}),
    ...(resolved.participantName ? { participantName: resolved.participantName } : {}),
    ...(resolved.teamName ? { teamName: resolved.teamName } : {}),
    ...(resolved.scoreline ? { scoreline: resolved.scoreline } : {}),
    ...(resolved.comboConditions ? { comboConditions: resolved.comboConditions } : {}),
    marketLabelTr: market.labelTr,
    selectionLabelTr: resolved.comboConditions ? input.rawSelectionName : resolved.scoreline ?? (resolved.participantName ? resolved.participantName + suffix : resolved.teamName ? resolved.teamName + suffix : canonicalSelection.labelTr + suffix),
    semanticVersion: "canonical-catalog-v1",
    period: mapTimeScopeToObservationPeriod(market.timeScope),
  };
  issuedSelections.add(selection);
  return { status: "matched", selection };
}


/**
 * BSD aggregate odds use stable documented keys rather than bookmaker-native
 * labels. This issuer accepts only exact allow-listed keys whose canonical
 * market and selected outcome are independently verified in the catalog.
 */
export function issueMeaningSelectionFromBsdOddsKey(rawKey: string): MeaningSelectionIssueResult {
  const resolved = resolveBsdOddsKey(rawKey);
  if (resolved.status !== "matched") {
    return { status: "unknown", reason: resolved.reason };
  }
  if (!isBsdOddsKeyCatalogCompatible(resolved, INITIAL_MARKET_CATALOG)) {
    return { status: "unknown", reason: "BSD odds key does not resolve to a verified canonical market, selection, and line" };
  }
  const market = marketById.get(resolved.marketId);
  if (!market) return { status: "unknown", reason: "Canonical market is missing" };
  const canonicalSelection = selectionsByMarketId.get(market.id)?.get(resolved.selectionId);
  if (!canonicalSelection) return { status: "unknown", reason: "Canonical selection is missing" };

  const suffix = resolved.line !== undefined ? ` (${resolved.line})` : "";
  const selection: MeaningVerifiedSelection = {
    marketId: market.id,
    selectionId: canonicalSelection.id,
    ...(resolved.line !== undefined ? { line: resolved.line } : {}),
    marketLabelTr: market.labelTr,
    selectionLabelTr: canonicalSelection.labelTr + suffix,
    semanticVersion: "bsd-aggregate-keys-v1",
    period: mapTimeScopeToObservationPeriod(market.timeScope),
  };
  issuedSelections.add(selection);
  return { status: "matched", selection };
}


export interface BsdOddsMeaningBatchResult {
  accepted: readonly MeaningVerifiedSelection[];
  quarantined: readonly { rawKey: string; reason: string }[];
}

/**
 * Converts an archived BSD odds section into exact runtime meanings.
 * Only present numeric quotes above 1.0 are considered; coverage-only keys
 * never enter this function and unknown/unsupported keys remain quarantined.
 */
export function issueMeaningSelectionsFromBsdOddsPayload(payload: unknown): BsdOddsMeaningBatchResult {
  const root = payload && typeof payload === "object" && !Array.isArray(payload)
    ? (payload as Record<string, unknown>).odds
    : undefined;
  if (!root || typeof root !== "object" || Array.isArray(root)) {
    return { accepted: [], quarantined: [{ rawKey: "<odds-payload>", reason: "BSD odds payload must contain a keyed odds object" }] };
  }

  const accepted: MeaningVerifiedSelection[] = [];
  const quarantined: Array<{ rawKey: string; reason: string }> = [];
  const seen = new Set<string>();
  for (const [rawKey, quote] of Object.entries(root as Record<string, unknown>)) {
    if (typeof quote !== "number" || !Number.isFinite(quote) || quote <= 1) {
      quarantined.push({ rawKey, reason: "BSD odds quote must be a finite decimal number greater than 1" });
      continue;
    }
    const issued = issueMeaningSelectionFromBsdOddsKey(rawKey);
    if (issued.status !== "matched") {
      quarantined.push({ rawKey, reason: issued.reason });
      continue;
    }
    const selection = issued.selection;
    const identity = `${selection.marketId}::${selection.selectionId}::${selection.line ?? ""}::${selection.threshold ?? ""}::${selection.halfLines ? `${selection.halfLines.firstHalf}:${selection.halfLines.secondHalf}` : ""}`;
    if (seen.has(identity)) {
      quarantined.push({ rawKey, reason: "Duplicate BSD key resolves to an already-issued market selection and line" });
      continue;
    }
    seen.add(identity);
    accepted.push(selection);
  }
  return { accepted, quarantined };
}

/** Test-only issuer. It cannot be used by application code outside test runs. */
export function issueMeaningSelectionForTests<T extends MeaningVerifiedSelection>(selection: T): T {
  if (process.env.NODE_ENV !== "test") {
    throw new Error("Test meaning-selection issuer is unavailable outside test runs");
  }
  issuedSelections.add(selection);
  return selection;
}

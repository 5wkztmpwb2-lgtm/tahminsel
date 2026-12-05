import { INITIAL_MARKET_CATALOG } from "../bets/catalog.js";
import { createProductionBettingMappingRegistry } from "../bets/production-mappings.js";
import { getCanonicalMarketSelections } from "../bets/validation.js";
import type { Bookmaker } from "../bets/types.js";
import type { MeaningVerifiedSelection, ObservationPeriod } from "./bot-contracts.js";

const issuedSelections = new WeakSet<object>();

export interface RawMeaningCandidate {
  bookmaker: Bookmaker;
  rawMarketName: string;
  rawSelectionName: string;
  line?: number;
  threshold?: number;
}

function periodForMarket(marketId: string): ObservationPeriod {
  const market = INITIAL_MARKET_CATALOG.find((item) => item.id === marketId);
  switch (market?.timeScope) {
    case "first_half_plus_stoppage": return "first_half";
    case "regulation_90_plus_stoppage":
    case "regulation_plus_extra_time":
    case "regulation_plus_extra_time_and_shootout": return "match";
    default: return "unknown";
  }
}

/**
 * The only production issuer for bot-facing selections. It resolves raw labels
 * through the production registry and fails closed when a source mapping or
 * canonical evidence is absent. Dynamic lines/thresholds are held back because
 * the current bot contract has no fields to preserve those dimensions.
 */
export function resolveProductionMeaningSelections(
  candidates: readonly RawMeaningCandidate[],
): MeaningVerifiedSelection[] {
  const registry = createProductionBettingMappingRegistry();
  const issued: MeaningVerifiedSelection[] = [];

  for (const candidate of candidates) {
    const result = registry.resolve(
      candidate.bookmaker,
      candidate.rawMarketName,
      candidate.rawSelectionName,
      candidate.line,
      candidate.threshold,
    );
    if (result.status !== "matched" || !result.marketId || !result.selectionId ||
        result.line !== undefined || result.threshold !== undefined) continue;

    const market = INITIAL_MARKET_CATALOG.find((item) => item.id === result.marketId);
    if (!market || market.selectionModel !== undefined || market.verification !== "verified") continue;
    const selections = getCanonicalMarketSelections(market);
    const matches = selections.filter((item) =>
      item.id === result.selectionId && item.verification === "verified",
    );
    if (matches.length !== 1) continue;

    const selection: MeaningVerifiedSelection = {
      marketId: market.id,
      selectionId: matches[0]!.id,
      marketLabelTr: market.labelTr,
      selectionLabelTr: matches[0]!.labelTr,
      semanticVersion: "canonical-catalog-v1",
      period: periodForMarket(market.id),
    };
    issuedSelections.add(selection);
    issued.push(selection);
  }

  return issued;
}

/** Runtime provenance check; plain objects and copied/spread objects are rejected. */
export function isRuntimeIssuedMeaningSelection(value: unknown): value is MeaningVerifiedSelection {
  return typeof value === "object" && value !== null && issuedSelections.has(value);
}

/** Test-only issuer for isolated specialist-engine fixtures; unavailable outside Vitest. */
export function issueMeaningSelectionForTests<T extends MeaningVerifiedSelection>(selection: T): T {
  if (process.env.NODE_ENV !== "test") {
    throw new Error("Test meaning-selection issuer is unavailable outside test runs");
  }
  issuedSelections.add(selection);
  return selection;
}

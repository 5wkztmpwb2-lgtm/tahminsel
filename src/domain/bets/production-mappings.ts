import { INITIAL_MARKET_CATALOG } from "./catalog.js";
import { BettingMappingRegistry } from "./mapping-registry.js";
import { buildMarketMappingReadiness } from "./mapping-readiness.js";
import { NESINE_PRODUCTION_MAPPINGS } from "./nesine-production-mappings.js";
import type { Bookmaker, SourceMarketLabel } from "./types.js";

/**
 * Production source mappings are deliberately separate from test fixtures.
 * Only exact Nesine labels backed by bookmaker-specific canonical evidence
 * are enabled; unverified markets remain unavailable rather than guessed.
 */
export const PRODUCTION_SOURCE_MARKET_MAPPINGS: readonly SourceMarketLabel[] = [
  ...NESINE_PRODUCTION_MAPPINGS,
];

export function createProductionBettingMappingRegistry(): BettingMappingRegistry {
  return new BettingMappingRegistry(PRODUCTION_SOURCE_MARKET_MAPPINGS, INITIAL_MARKET_CATALOG);
}

export function getProductionMarketMappingReadiness(bookmakers?: readonly Bookmaker[]) {
  return buildMarketMappingReadiness(
    INITIAL_MARKET_CATALOG,
    PRODUCTION_SOURCE_MARKET_MAPPINGS,
    bookmakers,
  );
}

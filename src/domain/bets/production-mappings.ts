import { INITIAL_MARKET_CATALOG } from "./catalog.js";
import { BettingMappingRegistry } from "./mapping-registry.js";
import { buildMarketMappingReadiness } from "./mapping-readiness.js";
import type { Bookmaker, SourceMarketLabel } from "./types.js";

/**
 * Production-only source mappings.
 * Intentionally empty until exact operator-native labels are captured and
 * verified against official, bookmaker-specific evidence. Test fixtures must
 * never be imported into this production registry.
 */
export const PRODUCTION_SOURCE_MARKET_MAPPINGS: readonly SourceMarketLabel[] = [];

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

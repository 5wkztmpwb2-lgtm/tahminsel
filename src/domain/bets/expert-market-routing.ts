import { INITIAL_MARKET_CATALOG } from "./catalog.js";
import { isRuntimeIssuedMeaningSelection } from "../engines/meaning-verified-selection.js";
import type { MeaningVerifiedSelection } from "../engines/bot-contracts.js";
import { classifyBetMarketFamily } from "../../../scripts/bet-market-rules.js";

export type ExpertMarketGroup = "goals_and_result" | "match_statistics" | "player_performance";
export interface ExpertMarketClassification {
  accepted: Readonly<Record<ExpertMarketGroup, readonly MeaningVerifiedSelection[]>>;
  rejected: readonly { marketId: string; reason: string }[];
}

/**
 * Pre-bot boundary: only runtime-issued, catalog-backed meanings pass.
 * Unknown families and selections not found in the canonical catalog are
 * rejected; no labels or market meanings are inferred from provider text.
 */
export function classifyMeaningVerifiedMarkets(
  selections: readonly MeaningVerifiedSelection[],
): ExpertMarketClassification {
  const accepted: Record<ExpertMarketGroup, MeaningVerifiedSelection[]> = {
    goals_and_result: [],
    match_statistics: [],
    player_performance: [],
  };
  const rejected: Array<{ marketId: string; reason: string }> = [];
  for (const selection of selections) {
    if (!isRuntimeIssuedMeaningSelection(selection)) {
      rejected.push({ marketId: selection.marketId ?? "", reason: "selection_not_runtime_verified" });
      continue;
    }
    const market = INITIAL_MARKET_CATALOG.find(item => item.id === selection.marketId);
    if (!market || !market.selections.some(item => item.id === selection.selectionId) &&
        !market.selectionTemplates?.some(item => item.id === selection.selectionId)) {
      rejected.push({ marketId: selection.marketId, reason: "canonical_market_or_selection_missing" });
      continue;
    }
    const group = classifyBetMarketFamily(market.family);
    if (!group) {
      rejected.push({ marketId: selection.marketId, reason: "market_family_not_allowed" });
      continue;
    }
    accepted[group].push(selection);
  }
  return { accepted, rejected };
}

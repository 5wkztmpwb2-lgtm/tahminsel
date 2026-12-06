import { INITIAL_MARKET_CATALOG } from "./catalog.js";
import { isRuntimeIssuedMeaningSelection } from "../engines/meaning-verified-selection.js";
import type { MeaningVerifiedSelection } from "../engines/bot-contracts.js";
import type { MarketFamily } from "./types.js";

export type ExpertMarketGroup = "goals_and_result" | "match_statistics" | "player_performance";
export interface ExpertMarketClassification {
  accepted: Readonly<Record<ExpertMarketGroup, readonly MeaningVerifiedSelection[]>>;
  rejected: readonly { marketId: string; reason: string }[];
}

const FAMILY_GROUP: Readonly<Partial<Record<MarketFamily, ExpertMarketGroup>>> = {
  match_result: "goals_and_result",
  double_chance: "goals_and_result",
  half_time_full_time: "goals_and_result",
  half_result_and_btts: "goals_and_result",
  both_teams_to_score: "goals_and_result",
  goals: "goals_and_result",
  half_goals: "goals_and_result",
  other_score: "goals_and_result",
  goal_method: "goals_and_result",
  goal_time: "goals_and_result",
  first_last_goal: "goals_and_result",
  corners: "match_statistics",
  cards: "match_statistics",
  offsides: "match_statistics",
  shots: "match_statistics",
  throw_ins: "match_statistics",
  fouls: "match_statistics",
  passes: "match_statistics",
  possession: "match_statistics",
  team_stats: "match_statistics",
  player_stats: "player_performance",
};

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
      rejected.push({ marketId: selection?.marketId ?? "", reason: "selection_not_runtime_verified" });
      continue;
    }
    const market = INITIAL_MARKET_CATALOG.find(item => item.id === selection.marketId);
    if (!market || !market.selections.some(item => item.id === selection.selectionId) &&
        !market.selectionTemplates?.some(item => item.id === selection.selectionId)) {
      rejected.push({ marketId: selection.marketId, reason: "canonical_market_or_selection_missing" });
      continue;
    }
    const group = FAMILY_GROUP[market.family];
    if (!group) {
      rejected.push({ marketId: selection.marketId, reason: "market_family_not_allowed" });
      continue;
    }
    accepted[group].push(selection);
  }
  return { accepted, rejected };
}

import type { CanonicalMarket, MarketFamily } from "./types.js";

export type MarketUiCategory =
 | "general"
 | "new"
 | "side"
 | "over_under"
 | "goals"
 | "corners_cards"
 | "score"
 | "player_special"
 | "team";

export const MARKET_UI_CATEGORY_LABELS: Readonly<Record<MarketUiCategory,string>> = {
 general:"Genel",
 new:"Yeni",
 side:"Taraf",
 over_under:"Alt Üst",
 goals:"Goller",
 corners_cards:"Korner/Kart",
 score:"Skor",
 player_special:"Oyuncu/Özel",
 team:"Takım",
};

const TEAM_FAMILIES: readonly MarketFamily[] = [
 "team_stats","team_goals","shots","offsides","throw_ins","fouls",
 "passes","possession"
];

/** Maps canonical markets to the Nesine-style tabs. "New" is only assigned when the source explicitly flags a market as new. */
export function getMarketUiCategory(
 market: Pick<CanonicalMarket,"id"|"family">,
 isNewFromSource = false,
): MarketUiCategory {
 if(!market || typeof market.id!=="string" || typeof market.family!=="string") return "general";
 if(isNewFromSource) return "new";
 if(market.family==="player_stats") return "player_special";
 if(["match_result","double_chance","half_time_full_time"].includes(market.family)) return "side";
 if(market.family==="other_score") return "score";
 if(market.family==="team_goals" && /over-under/.test(market.id)) return "over_under";
 if(market.family==="corners" || market.family==="cards") return "corners_cards";
 if(TEAM_FAMILIES.includes(market.family)) return "team";
 if(market.family==="half_goals") return "over_under";
 if(market.family==="goals") {
  return /over-under|odd-even/.test(market.id) ? "over_under" : "goals";
 }
 if(market.family==="odd_even") {
  if(/corner|card/.test(market.id)) return "corners_cards";
  if(/^(home|away)-team/.test(market.id)) return "team";
  return "over_under";
 }
 if(market.id==="corner-time"||market.id==="card-time") return "corners_cards";
 if(["half_result_and_btts","both_teams_to_score","goal_method","goal_time","first_last_goal"].includes(market.family)) return "goals";
 return "general";
}

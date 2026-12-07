declare module "*.js" {
  export const BET_MARKET_RULES: Readonly<Record<
    "goals_and_result" | "match_statistics" | "player_performance",
    readonly string[]
  >>;
  export function classifyBetMarketFamily(
    family: unknown,
  ): "goals_and_result" | "match_statistics" | "player_performance" | null;
}

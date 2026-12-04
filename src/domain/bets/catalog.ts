import type { CanonicalMarket } from "./types.js";

/**
 * Canonical vocabulary only. No settlement condition is inferred from a display label.
 * Every selection remains unverified until bookmaker rule evidence is attached.
 */
const unverified = { verification: "unverified" as const, evidence: [] };

export const HALF_TIME_FULL_TIME_MARKET: CanonicalMarket = {
  id: "half-time-full-time",
  family: "half_time_full_time",
  labelTr: "İlk Yarı / Maç Sonucu",
  verification: "unverified",
  selections: [
    ["1-1", "1/1"], ["1-X", "1/X"], ["1-2", "1/2"],
    ["X-1", "X/1"], ["X-X", "X/X"], ["X-2", "X/2"],
    ["2-1", "2/1"], ["2-X", "2/X"], ["2-2", "2/2"]
  ].map(([id, labelTr]) => ({ id, labelTr, ...unverified }))
};

export const FIRST_HALF_RESULT_AND_BTTS: CanonicalMarket = {
  id: "first-half-result-and-btts",
  family: "half_time_full_time",
  labelTr: "İlk Yarı Sonucu ve İlk Yarı Karşılıklı Gol",
  verification: "unverified",
  selections: [
    ["1-yes", "1 ve Var"], ["1-no", "1 ve Yok"],
    ["X-yes", "X ve Var"], ["X-no", "X ve Yok"],
    ["2-yes", "2 ve Var"], ["2-no", "2 ve Yok"]
  ].map(([id, labelTr]) => ({ id, labelTr, ...unverified }))
};

export const INITIAL_MARKET_CATALOG: CanonicalMarket[] = [
  HALF_TIME_FULL_TIME_MARKET,
  FIRST_HALF_RESULT_AND_BTTS,
  {
    id: "both-teams-to-score",
    family: "both_teams_to_score",
    labelTr: "Karşılıklı Gol",
    verification: "unverified",
    selections: [
      { id: "yes", labelTr: "Var", ...unverified },
      { id: "no", labelTr: "Yok", ...unverified }
    ]
  },
  {
    id: "first-half-both-teams-to-score",
    family: "both_teams_to_score",
    labelTr: "İlk Yarı Karşılıklı Gol",
    verification: "unverified",
    selections: [
      { id: "yes", labelTr: "Var", ...unverified },
      { id: "no", labelTr: "Yok", ...unverified }
    ]
  },
  {
    id: "both-halves-both-teams-to-score",
    family: "both_teams_to_score",
    labelTr: "Her İki Yarı Karşılıklı Gol",
    verification: "unverified",
    selections: [
      { id: "yes", labelTr: "Var", ...unverified }
    ]
  },
  {
    id: "total-goals-over-6",
    family: "goals",
    labelTr: "Toplam Gol 6+",
    verification: "unverified",
    selections: [
      { id: "over-6", labelTr: "+6 Gol", ...unverified }
    ]
  }
];

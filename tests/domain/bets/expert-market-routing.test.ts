import { describe, expect, it } from "vitest";
import { classifyMeaningVerifiedMarkets } from "../../../src/domain/bets/expert-market-routing.js";
import { INITIAL_MARKET_CATALOG } from "../../../src/domain/bets/catalog.js";
import { issueMeaningSelectionForTests, issueMeaningSelectionFromBsdOddsKey } from "../../../src/domain/engines/meaning-verified-selection.js";

describe("pre-bot market classification", () => {
  it("routes only runtime-issued canonical meanings into their expert groups", () => {
    const result = classifyMeaningVerifiedMarkets([
      issueMeaningSelectionForTests({ marketId: "match-result", selectionId: "1", marketLabelTr: "Maç Sonucu", selectionLabelTr: "1", semanticVersion: "test", period: "full_time" }),
      issueMeaningSelectionForTests({ marketId: "total-corners-over-under", selectionId: "over", marketLabelTr: "Toplam Korner", selectionLabelTr: "Üst", semanticVersion: "test", period: "full_time" }),
      issueMeaningSelectionForTests({ marketId: "player-goals-and-team-win-combo", selectionId: "player", marketLabelTr: "Oyuncu gol", selectionLabelTr: "Oyuncu", semanticVersion: "test", period: "full_time" }),
    ]);
    expect(result.accepted.goals_and_result).toHaveLength(1);
    expect(result.accepted.match_statistics).toHaveLength(1);
    expect(result.accepted.player_performance).toHaveLength(0);
    expect(result.rejected).toEqual([{ marketId: "player-goals-and-team-win-combo", reason: "player_markets_disabled" }]);
  });

  it("routes fixture-level yes/no events out of the individual-player expert", () => {
    const result = classifyMeaningVerifiedMarkets([
      issueMeaningSelectionForTests({
        marketId: "three-substitutions-same-time", selectionId: "yes",
        marketLabelTr: "Aynı anda üç oyuncu değişikliği", selectionLabelTr: "Evet",
        semanticVersion: "test", period: "match",
      }),
      issueMeaningSelectionForTests({
        marketId: "goalkeepers-face-penalty", selectionId: "yes",
        marketLabelTr: "Penaltı atışında iki kaleci karşılaşır", selectionLabelTr: "Evet",
        semanticVersion: "test", period: "match",
      }),
      issueMeaningSelectionForTests({
        marketId: "player-to-score", selectionId: "player-17",
        marketLabelTr: "Oyuncu gol atar", selectionLabelTr: "Oyuncu 17",
        semanticVersion: "test", period: "full_time",
      }),
    ]);

    expect(result.accepted.match_statistics.map(item => item.marketId)).toEqual([
      "three-substitutions-same-time", "goalkeepers-face-penalty",
    ]);
    expect(result.accepted.player_performance).toEqual([]);
    expect(result.rejected).toEqual([{ marketId: "player-to-score", reason: "player_markets_disabled" }]);
  });

  it("routes every catalogued player-selection and match-event market by its selection model", () => {
    const dynamicPlayerMarkets = INITIAL_MARKET_CATALOG.filter(market =>
      market.family === "player_stats" &&
      (market.selectionModel === "player_selection" || market.selectionModel === "player_threshold") &&
      market.selectionTemplates?.length,
    );
    const fixtureEventMarkets = INITIAL_MARKET_CATALOG.filter(market =>
      market.family === "player_stats" &&
      market.selectionModel === "match_yes_no" &&
      market.selectionTemplates?.length,
    );
    const allPlayerMarkets = INITIAL_MARKET_CATALOG.filter(market => market.family === "player_stats");
    expect(dynamicPlayerMarkets.length + fixtureEventMarkets.length).toBe(allPlayerMarkets.length);
    const selections = [...dynamicPlayerMarkets, ...fixtureEventMarkets].map(market => {
      const outcome = market.selectionTemplates![0]!;
      return issueMeaningSelectionForTests({
        marketId: market.id,
        selectionId: outcome.id,
        marketLabelTr: market.labelTr,
        selectionLabelTr: outcome.labelTr,
        semanticVersion: "test",
        period: "match",
      });
    });
    const result = classifyMeaningVerifiedMarkets(selections);

    expect(result.accepted.player_performance).toEqual([]);
    expect(result.accepted.match_statistics.map(item => item.marketId).sort())
      .toEqual(fixtureEventMarkets.map(item => item.id).sort());
    expect(result.rejected.map(item => item.marketId).sort())
      .toEqual(dynamicPlayerMarkets.map(item => item.id).sort());
    expect(result.rejected.every(item => item.reason === "player_markets_disabled")).toBe(true);
  });

  it("keeps distinct BSD European goal lines distinct when routing verified meanings", () => {
    const selections = ["over_15_goals", "over_25_goals", "over_35_goals"]
      .map(key => issueMeaningSelectionFromBsdOddsKey(key))
      .flatMap(result => result.status === "matched" ? [result.selection] : []);
    const result = classifyMeaningVerifiedMarkets(selections);
    expect(result.accepted.goals_and_result.map(selection => selection.line)).toEqual([1.5, 2.5, 3.5]);
    expect(result.rejected).toHaveLength(0);
  });

  it("rejects plain objects that bypass the meaning issuer", () => {
    const result = classifyMeaningVerifiedMarkets([
      { marketId: "match-result", selectionId: "1", marketLabelTr: "Maç Sonucu", selectionLabelTr: "1", semanticVersion: "fake", period: "full_time" },
    ]);
    expect(result.accepted.goals_and_result).toHaveLength(0);
    expect(result.rejected[0]?.reason).toBe("selection_not_runtime_verified");
  });
});

import { describe, expect, it } from "vitest";
import { classifyMeaningVerifiedMarkets } from "../../../src/domain/bets/expert-market-routing.js";
import { issueMeaningSelectionForTests } from "../../../src/domain/engines/meaning-verified-selection.js";

describe("pre-bot market classification", () => {
  it("routes only runtime-issued canonical meanings into their expert groups", () => {
    const result = classifyMeaningVerifiedMarkets([
      issueMeaningSelectionForTests({ marketId: "match-result", selectionId: "1", marketLabelTr: "Maç Sonucu", selectionLabelTr: "1", semanticVersion: "test", period: "full_time" }),
      issueMeaningSelectionForTests({ marketId: "total-corners-over-under", selectionId: "over", marketLabelTr: "Toplam Korner", selectionLabelTr: "Üst", semanticVersion: "test", period: "full_time" }),
      issueMeaningSelectionForTests({ marketId: "player-goals-and-team-win-combo", selectionId: "player-1", marketLabelTr: "Oyuncu gol", selectionLabelTr: "Oyuncu", semanticVersion: "test", period: "full_time" }),
    ]);
    expect(result.accepted.goals_and_result).toHaveLength(1);
    expect(result.accepted.match_statistics).toHaveLength(1);
    expect(result.accepted.player_performance).toHaveLength(1);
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

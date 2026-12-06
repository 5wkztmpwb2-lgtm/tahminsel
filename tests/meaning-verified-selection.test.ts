import { describe, expect, it } from "vitest";
import {
  isRuntimeIssuedMeaningSelection,
  issueMeaningSelectionFromBsdOddsKey,
} from "../src/domain/engines/meaning-verified-selection.js";

describe("runtime meaning-selection provenance", () => {
  it("issues only exact BSD aggregate keys whose canonical market and outcome are verified", () => {
    const cases = [
      ["home_win", "match-result", "1", "full_time"],
      ["draw", "match-result", "X", "full_time"],
      ["away_win", "match-result", "2", "full_time"],
      ["btts_yes", "both-teams-to-score", "yes", "full_time"],
      ["btts_no", "both-teams-to-score", "no", "full_time"],
      ["over_15_goals", "total-goals-over-under", "over", "full_time"],
      ["under_15_goals", "total-goals-over-under", "under", "full_time"],
      ["over_25_goals", "total-goals-over-under", "over", "full_time"],
      ["under_25_goals", "total-goals-over-under", "under", "full_time"],
      ["over_35_goals", "total-goals-over-under", "over", "full_time"],
      ["under_35_goals", "total-goals-over-under", "under", "full_time"],
    ] as const;
    for (const [key, marketId, selectionId, period] of cases) {
      const result = issueMeaningSelectionFromBsdOddsKey(key);
      expect(result.status).toBe("matched");
      if (result.status === "matched") {
        expect(result.selection).toMatchObject({ marketId, selectionId, period, semanticVersion: "bsd-aggregate-keys-v1" });
        expect(isRuntimeIssuedMeaningSelection(result.selection)).toBe(true);
      }
    }
    expect(issueMeaningSelectionFromBsdOddsKey("over_15_goals")).toMatchObject({
      status: "matched",
      selection: { marketId: "total-goals-over-under", selectionId: "over", line: 1.5, selectionLabelTr: "Üst (1.5)" }
    });
    expect(issueMeaningSelectionFromBsdOddsKey("over_25_goals")).toMatchObject({
      status: "matched",
      selection: { marketId: "total-goals-over-under", selectionId: "over", line: 2.5, selectionLabelTr: "Üst (2.5)" }
    });
    expect(issueMeaningSelectionFromBsdOddsKey("asian_handicap").status).toBe("unknown");
    expect(issueMeaningSelectionFromBsdOddsKey("over_175_goals").status).toBe("unknown");
    expect(issueMeaningSelectionFromBsdOddsKey("unseen_market").status).toBe("unknown");
  });

  it("rejects hand-built and copied selection objects", () => {
    const fabricated = {
      marketId: "match-result",
      selectionId: "home",
      marketLabelTr: "Maç Sonucu",
      selectionLabelTr: "Ev sahibi",
      semanticVersion: "canonical-catalog-v1",
      period: "match" as const,
    };
    expect(isRuntimeIssuedMeaningSelection(fabricated)).toBe(false);
    expect(isRuntimeIssuedMeaningSelection({ ...fabricated })).toBe(false);
  });
});

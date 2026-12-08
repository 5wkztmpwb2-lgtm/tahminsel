import { describe, expect, it } from "vitest";
import {
  isRuntimeIssuedMeaningSelection,
  issueMeaningSelectionFromBsdOddsKey,
  issueMeaningSelectionsFromBsdOddsPayload,
  issueMeaningSelectionFromProductionSource,
} from "../src/domain/engines/meaning-verified-selection.js";

describe("runtime meaning-selection provenance", () => {
  it("keeps operator-native labels blocked until exact production mappings are verified", () => {
    expect(issueMeaningSelectionFromProductionSource({
      bookmaker: "iddaa",
      rawMarketName: "Maç Sonucu",
      rawSelectionName: "1"
    })).toMatchObject({ status: "unknown" });
  });

  it("issues structured Nesine meanings for scorelines, named players, team thresholds and live lines", () => {
    const fullScore = issueMeaningSelectionFromProductionSource({
      bookmaker: "nesine", rawMarketName: "Maç Skoru", rawSelectionName: "2:1",
    });
    expect(fullScore).toMatchObject({
      status: "matched",
      selection: { marketId: "match-score", selectionId: "score", scoreline: "2:1", period: "full_time" },
    });

    const halfScore = issueMeaningSelectionFromProductionSource({
      bookmaker: "nesine", rawMarketName: "1. Yarı Skoru", rawSelectionName: "0:0",
    });
    expect(halfScore).toMatchObject({
      status: "matched",
      selection: { marketId: "first-half-score", selectionId: "score", scoreline: "0:0", period: "first_half" },
    });

    const player = issueMeaningSelectionFromProductionSource({
      bookmaker: "nesine", rawMarketName: "Oyuncu Asist Yapar (Uzt. Dahil)", rawSelectionName: "Adeyemi, Karim 2+",
    });
    expect(player).toMatchObject({
      status: "matched",
      selection: { marketId: "player-to-assist", selectionId: "player", participantName: "Adeyemi, Karim", threshold: 2, period: "unknown" },
    });

    const team = issueMeaningSelectionFromProductionSource({
      bookmaker: "nesine", rawMarketName: "Takım Şut", rawSelectionName: "Aston Villa 14+",
    });
    expect(team).toMatchObject({
      status: "matched",
      selection: { marketId: "team-shots", selectionId: "at-least", teamName: "Aston Villa", threshold: 14, period: "full_time" },
    });

    const varCount = issueMeaningSelectionFromProductionSource({
      bookmaker: "nesine", rawMarketName: "Hakem VAR Monitörüne Gider {{handicap}} Alt/Üst", rawSelectionName: "Üst", line: 1.5,
    });
    expect(varCount).toMatchObject({
      status: "matched",
      selection: { marketId: "referee-var-review-count-over-under", selectionId: "over", line: 1.5, period: "full_time" },
    });
    for (const result of [fullScore, halfScore, player, team, varCount]) {
      if (result.status === "matched") expect(isRuntimeIssuedMeaningSelection(result.selection)).toBe(true);
    }
  });

  it("issues combo meanings with every parsed component preserved", () => {
    const result = issueMeaningSelectionFromProductionSource({
      bookmaker: "nesine",
      rawMarketName: "Karşılaşma Kombo Bahisleri",
      rawSelectionName: "AEK Athens 1+Gol, 5+Korner, 12+Şut",
    });
    expect(result).toMatchObject({
      status: "matched",
      selection: {
        marketId: "match-combo",
        selectionId: "combo",
        selectionLabelTr: "AEK Athens 1+Gol, 5+Korner, 12+Şut",
        period: "full_time",
        comboConditions: [
          { metric: "goals", scope: "team", teamName: "AEK Athens", threshold: 1 },
          { metric: "corners", scope: "match", threshold: 5 },
          { metric: "shots", scope: "match", threshold: 12 },
        ],
      },
    });
    if (result.status === "matched") expect(isRuntimeIssuedMeaningSelection(result.selection)).toBe(true);
  });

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

  it("converts a BSD odds section into verified meanings and quarantines unknown or invalid quotes", () => {
    const result = issueMeaningSelectionsFromBsdOddsPayload({
      odds: {
        home_win: 2.1,
        draw: 3.2,
        btts_yes: 1.9,
        over_25_goals: 1.8,
        asian_handicap: 1.95,
        over_175_goals: 1.9,
        btts_no: 1,
      }
    });
    expect(result.accepted).toHaveLength(4);
    expect(result.accepted.every(isRuntimeIssuedMeaningSelection)).toBe(true);
    expect(result.accepted.find(selection => selection.marketId === "total-goals-over-under"))
      .toMatchObject({ selectionId: "over", line: 2.5 });
    expect(result.quarantined.map(item => item.rawKey)).toEqual([
      "asian_handicap", "over_175_goals", "btts_no"
    ]);
  });

  it("rejects malformed BSD odds payloads instead of inventing selections", () => {
    expect(issueMeaningSelectionsFromBsdOddsPayload({ odds: [] }).accepted).toEqual([]);
    expect(issueMeaningSelectionsFromBsdOddsPayload({}).quarantined[0]?.rawKey).toBe("<odds-payload>");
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

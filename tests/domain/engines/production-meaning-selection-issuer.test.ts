import { describe, expect, it } from "vitest";
import {
  isRuntimeIssuedMeaningSelection,
  issueMeaningSelectionFromProductionSource,
} from "../../../src/domain/engines/meaning-verified-selection.js";

describe("production meaning-selection issuer", () => {
  it("issues only exact meaning-verified production mappings", () => {
    const result = issueMeaningSelectionFromProductionSource({
      bookmaker: "nesine",
      rawMarketName: "Maç Sonucu",
      rawSelectionName: "1",
    });

    expect(result.status).toBe("matched");
    if (result.status !== "matched") throw new Error("The verified production mapping must issue a selection");
    expect(result.selection).toMatchObject({ marketId: "match-result", selectionId: "1" });
    expect(isRuntimeIssuedMeaningSelection(result.selection)).toBe(true);
  });

  it("does not mark a rejected or hand-built object as runtime issued", () => {
    const fabricated = {
      marketId: "match-result",
      selectionId: "1",
      marketLabelTr: "Maç Sonucu",
      selectionLabelTr: "Ev Sahibi",
      semanticVersion: "canonical-catalog-v1",
      period: "full_time" as const,
    };
    expect(isRuntimeIssuedMeaningSelection(fabricated)).toBe(false);
  });
});

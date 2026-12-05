import { describe, expect, it } from "vitest";
import {
  isRuntimeIssuedMeaningSelection,
  resolveProductionMeaningSelections,
} from "../src/domain/engines/meaning-verified-selection.js";

describe("runtime meaning-selection provenance", () => {
  it("does not issue selections while production source mappings are empty", () => {
    expect(resolveProductionMeaningSelections([{
      bookmaker: "nesine",
      rawMarketName: "Maç Sonucu",
      rawSelectionName: "1",
    }])).toEqual([]);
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

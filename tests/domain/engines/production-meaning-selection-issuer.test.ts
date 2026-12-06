import { describe, expect, it } from "vitest";
import {
  isRuntimeIssuedMeaningSelection,
  issueMeaningSelectionFromProductionSource,
} from "../../../src/domain/engines/meaning-verified-selection.js";

describe("production meaning-selection issuer", () => {
  it("fails closed while the production operator mapping registry is empty", () => {
    const result = issueMeaningSelectionFromProductionSource({
      bookmaker: "nesine",
      rawMarketName: "Maç Sonucu",
      rawSelectionName: "1",
    });

    expect(result.status).toBe("unknown");
    if (result.status === "matched") {
      throw new Error("An unconfigured production mapping must never issue a selection");
    }
    expect(result.reason).toContain("No exact source-specific mapping");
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

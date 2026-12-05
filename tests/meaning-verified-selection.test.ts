import { describe, expect, it } from "vitest";
import {
  isRuntimeIssuedMeaningSelection,
} from "../src/domain/engines/meaning-verified-selection.js";

describe("runtime meaning-selection provenance", () => {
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

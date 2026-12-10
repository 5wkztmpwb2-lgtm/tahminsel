import { describe, expect, it } from "vitest";
import { extractNesineMarketPeriodLine } from "../scripts/nesine-market-reference-normalizer.mjs";

describe("Nesine period market normalization", () => {
  it("reads SOV2 as the period and SOV3 as the European line", () => {
    expect(extractNesineMarketPeriodLine({ SOV: "0", SOV2: "2", SOV3: "1.5" }))
      .toEqual({ line: "1.5", period: "2" });
  });

  it("prefers explicit period metadata over the filter placeholder", () => {
    expect(extractNesineMarketPeriodLine({ PERIOD: "second_half", SOV2: "2", SOV3: "2.5" }))
      .toEqual({ line: "2.5", period: "second_half" });
  });

  it("preserves ordinary SOV lines when SOV3 is absent", () => {
    expect(extractNesineMarketPeriodLine({ SOV: "3.5" }))
      .toEqual({ line: "3.5", period: null });
  });

  it("preserves signed SOV values for corner handicap markets", () => {
    expect(extractNesineMarketPeriodLine({ MN: "Korner Handikap", SOV: "-1.5" }))
      .toEqual({ line: "-1.5", period: null });
    expect(extractNesineMarketPeriodLine({ MN: "1. Yarı Korner Handikap", SOV: "2.5" }))
      .toEqual({ line: "2.5", period: null });
  });

  it("does not treat zero SOV3 as a usable line", () => {
    expect(extractNesineMarketPeriodLine({ SOV: "0", SOV2: "1", SOV3: "0" }))
      .toEqual({ line: "0", period: "1" });
  });

  it("extracts European decimal lines embedded in localized market labels", () => {
    expect(extractNesineMarketPeriodLine({ MN: "Toplam Gol 2,5 Üst" }))
      .toEqual({ line: "2.5", period: null });
    expect(extractNesineMarketPeriodLine({ MN: "Toplam Korner -1.5 Handikap" }))
      .toEqual({ line: "-1.5", period: null });
  });
});

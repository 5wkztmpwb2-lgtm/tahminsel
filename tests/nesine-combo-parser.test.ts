import { describe, expect, it } from "vitest";
import { parseNesineComboSelection } from "../src/domain/bets/nesine-combo-parser.js";

describe("Nesine match-combo meaning parser", () => {
  it("parses team and match conditions as an ordered conjunction", () => {
    expect(parseNesineComboSelection("AEK Athens 1+Gol, 5+Korner")).toMatchObject({
      status: "parsed",
      conditions: [
        { metric: "goals", scope: "team", teamName: "AEK Athens", threshold: 1, operator: "at_least" },
        { metric: "corners", scope: "match", threshold: 5, operator: "at_least" },
      ],
    });
  });

  it("parses every supported Nesine combo metric family", () => {
    expect(parseNesineComboSelection("4+Gol, 7+Korner, 12+Şut")).toMatchObject({
      status: "parsed",
      conditions: [
        { metric: "goals", threshold: 4 },
        { metric: "corners", threshold: 7 },
        { metric: "shots", threshold: 12 },
      ],
    });
    expect(parseNesineComboSelection("Galatasaray 14+İsb.Şut, 5+Kart")).toMatchObject({
      status: "parsed",
      conditions: [
        { metric: "shots_on_target", scope: "team", teamName: "Galatasaray", threshold: 14 },
        { metric: "cards", scope: "match", threshold: 5 },
      ],
    });
    expect(parseNesineComboSelection("3+Kale Vuruşu, 18+Taç, 28+Faul")).toMatchObject({
      status: "parsed",
      conditions: [
        { metric: "goal_kicks", threshold: 3 },
        { metric: "throw_ins", threshold: 18 },
        { metric: "fouls", threshold: 28 },
      ],
    });
  });

  it("fails closed on unknown metrics, invalid thresholds, and malformed conjunctions", () => {
    expect(parseNesineComboSelection("4+Gol, 7+Bilinmeyen")).toMatchObject({ status: "unknown" });
    expect(parseNesineComboSelection("0+Gol, 7+Korner")).toMatchObject({ status: "unknown" });
    expect(parseNesineComboSelection("4+Gol")).toMatchObject({ status: "unknown" });
  });
});

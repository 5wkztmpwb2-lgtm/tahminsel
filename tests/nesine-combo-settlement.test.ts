import { describe, expect, it } from "vitest";
import { parseNesineComboSelection } from "../src/domain/bets/nesine-combo-parser.js";
import { settleNesineComboConditions } from "../src/domain/bets/nesine-combo-settlement.js";
import type { ComboConditionEvidence } from "../src/domain/bets/nesine-combo-settlement.js";

const proof = {
  sourceUrl: "https://official.example/football/stats",
  checkedAt: "2026-12-08T20:00:00Z",
  sourceVersion: "official-match-report-v1",
  notes: "Official match report count definition and regulation-time scope",
};

const feed = (overrides: Partial<ComboConditionEvidence> = {}): ComboConditionEvidence => ({
  sourceId: "official-match-report",
  matchId: "match-combo-1",
  authority: "official",
  completeness: "complete",
  fetchedAt: "2026-12-08T20:05:00Z",
  metric: "goals",
  scope: "match",
  definitionId: "regulation-goals-count-v1",
  unit: "count",
  value: 3,
  evidence: proof,
  ...overrides,
});

describe("Nesine combo condition settlement", () => {
  it("settles team and match conjunctions using exact participant identity", () => {
    const parsed = parseNesineComboSelection("AEK Athens 1+Gol, 5+Korner");
    expect(parsed.status).toBe("parsed");
    if (parsed.status !== "parsed") return;
    const result = settleNesineComboConditions("match-combo-1", "AEK Athens", "Panathinaikos", parsed.conditions, [
      feed({ metric: "goals", scope: "team", teamSide: "home", definitionId: "team-regulation-goals-v1", value: 2 }),
      feed({ sourceId: "official-corners", metric: "corners", definitionId: "regulation-corners-count-v1", value: 8 }),
    ]);
    expect(result).toMatchObject({
      status: "settled",
      outcome: "win",
      conditionOutcomes: [
        { sourceLabel: "AEK Athens 1+Gol", outcome: "win", observedValue: 2 },
        { sourceLabel: "5+Korner", outcome: "win", observedValue: 8 },
      ],
    });
  });

  it("settles three-leg combos and marks the conjunction lost when any verified leg misses", () => {
    const parsed = parseNesineComboSelection("4+Gol, 7+Korner, 12+Şut");
    expect(parsed.status).toBe("parsed");
    if (parsed.status !== "parsed") return;
    const result = settleNesineComboConditions("match-combo-1", "AEK Athens", "Panathinaikos", parsed.conditions, [
      feed({ metric: "goals", value: 2 }),
      feed({ sourceId: "official-corners", metric: "corners", definitionId: "regulation-corners-count-v1", value: 8 }),
      feed({ sourceId: "official-shots", metric: "shots", definitionId: "regulation-shots-count-v1", value: 19 }),
    ]);
    expect(result).toMatchObject({ status: "settled", outcome: "loss" });
  });

  it("requires complete official evidence and blocks disagreement or incompatible definitions", () => {
    const parsed = parseNesineComboSelection("4+Gol, 7+Korner");
    expect(parsed.status).toBe("parsed");
    if (parsed.status !== "parsed") return;
    expect(settleNesineComboConditions("match-combo-1", "AEK Athens", "Panathinaikos", parsed.conditions, [
      feed({ authority: "secondary" }),
    ])).toMatchObject({ status: "blocked", cause: "unknown" });
    expect(settleNesineComboConditions("match-combo-1", "AEK Athens", "Panathinaikos", parsed.conditions, [
      feed({ value: 5 }),
      feed({ sourceId: "second-official", value: 4 }),
    ])).toMatchObject({ status: "blocked", cause: "conflicted" });
    const incompatible = parseNesineComboSelection("4+Gol, 5+Gol");
    expect(incompatible.status).toBe("parsed");
    if (incompatible.status !== "parsed") return;
    expect(settleNesineComboConditions("match-combo-1", "AEK Athens", "Panathinaikos", incompatible.conditions, [
      feed({ definitionId: "regulation-goals-count-v1" }),
      feed({ sourceId: "second-official", definitionId: "different-goal-definition" }),
    ])).toMatchObject({ status: "blocked", cause: "invalid" });
  });

  it("prioritizes a later metric conflict over an earlier missing condition", () => {
    const parsed = parseNesineComboSelection("4+Gol, 7+Korner");
    expect(parsed.status).toBe("parsed");
    if (parsed.status !== "parsed") return;
    const result = settleNesineComboConditions("match-combo-1", "AEK Athens", "Panathinaikos", parsed.conditions, [
      feed({ authority: "secondary" }),
      feed({ sourceId: "official-corners-a", metric: "corners", definitionId: "regulation-corners-count-v1", value: 8 }),
      feed({ sourceId: "official-corners-b", metric: "corners", definitionId: "regulation-corners-count-v1", value: 9 }),
    ]);
    expect(result).toMatchObject({ status: "blocked", cause: "conflicted",
      sourceIds: ["official-corners-a", "official-corners-b"] });
  });

  it("blocks unknown teams, wrong matches, duplicate metric feeds, and malformed evidence", () => {
    const parsed = parseNesineComboSelection("Unknown FC 1+Gol, 5+Korner");
    expect(parsed.status).toBe("parsed");
    if (parsed.status !== "parsed") return;
    expect(settleNesineComboConditions("match-combo-1", "AEK Athens", "Panathinaikos", parsed.conditions, [
      feed({ metric: "goals", scope: "team", teamSide: "home", definitionId: "team-regulation-goals-v1" }),
      feed({ sourceId: "official-corners", metric: "corners", definitionId: "regulation-corners-count-v1", value: 8 }),
    ])).toMatchObject({ status: "blocked", cause: "unknown" });
    expect(settleNesineComboConditions("match-combo-1", "AEK Athens", "Panathinaikos", parsed.conditions, [
      feed({ matchId: "another-match" }),
    ])).toMatchObject({ status: "blocked", cause: "invalid" });
    expect(settleNesineComboConditions("match-combo-1", "AEK Athens", "Panathinaikos", parsed.conditions, [
      feed(), feed(),
    ])).toMatchObject({ status: "blocked", cause: "invalid" });
    expect(settleNesineComboConditions("match-combo-1", "AEK Athens", "Panathinaikos", parsed.conditions, [
      feed({ evidence: { ...proof, sourceUrl: "http://not-secure.example" } }),
    ])).toMatchObject({ status: "blocked", cause: "invalid" });
  });
});

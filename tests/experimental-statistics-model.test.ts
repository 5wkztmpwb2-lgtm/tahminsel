import { describe, expect, it } from "vitest";
import { createExperimentalStatisticsModel } from "../src/domain/engines/experimental-statistics-model.js";
import type { ObservationBotModel } from "../src/domain/engines/observation-specialist-bots.js";
import type { ExpertDataObservation } from "../src/domain/engines/bot-contracts.js";

function makeObservations(): ExpertDataObservation[] {
  const rows: ExpertDataObservation[] = [];
  for (let i = 0; i < 10; i += 1) {
    for (const [side, value] of [["home", 5 + (i % 2)], ["away", 4]] as const) {
      rows.push({
        observationId: `obs-${i}-${side}`, matchId: `${side}-past-${i}`,
        subjectId: side,
        teamSide: side, metricDefinitionId: "bsd-corners-v2", metric: "corners",
        value, unit: "count", period: "full_time", authority: "official",
        completeness: "complete", sourceId: "verified-source",
        evidenceId: `evidence-${i}-${side}`,
        observedAt: `2026-11-${String(i + 1).padStart(2, "0")}T12:00:00Z`,
      });
    }
  }
  return rows;
}

describe("experimental historical statistics model", () => {
  it("is experimental and combines each target team’s own recent samples", () => {
    const model: ObservationBotModel = createExperimentalStatisticsModel();
    expect(model.calibrationStatus).toBe("experimental");
    const result = model.predict({
      match: { matchId: "upcoming", homeTeamId: "home", awayTeamId: "away", kickoffAt: "2026-12-10T18:00:00Z" } as never,
      selection: { marketId: "total-corners-over-under", selectionId: "over:8.5" } as never,
      observations: makeObservations(),
    });
    expect(result?.probability).toBe(1);
    expect(result?.evidenceIds).toHaveLength(20);
    expect(result?.rationaleCodes).toContain("sample_size_100");
  });

  it("refuses fewer than ten samples per team and malformed quarter lines", () => {
    const model = createExperimentalStatisticsModel();
    const context = {
      match: { matchId: "upcoming", homeTeamId: "home", awayTeamId: "away", kickoffAt: "2026-12-10T18:00:00Z" } as never,
      selection: { marketId: "total-corners-over-under", selectionId: "over:8.5" } as never,
    };
    expect(model.predict({ ...context, observations: makeObservations().slice(0, 18) })).toBeNull();
    expect(model.predict({
      ...context,
      selection: { marketId: "total-corners-over-under", selectionId: "over:8.25" } as never,
      observations: makeObservations(),
    })).toBeNull();
  });

  it("rejects duplicated team pairs instead of silently counting them", () => {
    const model = createExperimentalStatisticsModel();
    const observations = makeObservations();
    observations.push({ ...observations[0]!, observationId: "duplicate", evidenceId: "duplicate-evidence" });
    const result = model.predict({
      match: { matchId: "upcoming", homeTeamId: "home", awayTeamId: "away", kickoffAt: "2026-12-10T18:00:00Z" } as never,
      selection: { marketId: "total-corners-over-under", selectionId: "over:8.5" } as never,
      observations,
    });
    expect(result).toBeNull();
  });
});
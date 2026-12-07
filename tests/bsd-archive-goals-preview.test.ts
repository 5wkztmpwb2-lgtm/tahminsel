import { describe, expect, it } from "vitest";
import { previewBsdArchiveGoals } from "../src/domain/engines/bsd-archive-goals-preview.js";
import { createExperimentalPoissonGoalsModel } from "../src/domain/engines/experimental-poisson-goals-model.js";
import { runBsdBackedExpertPredictionPipeline } from "../src/domain/engines/bsd-backed-expert-prediction-pipeline.js";
import type { ExpertDataObservation, MeaningVerifiedSelection } from "../src/domain/engines/bot-contracts.js";
import { issueTestSelections } from "./helpers/meaning-selection-fixtures.js";

function selection(): MeaningVerifiedSelection {
  return {
    marketId: "match-result", selectionId: "1",
    marketLabelTr: "Maç Sonucu", selectionLabelTr: "1",
    semanticVersion: "bsd-score-preview-v1", period: "match",
  };
}

function history(sampleCount = 5): ExpertDataObservation[] {
  const rows: ExpertDataObservation[] = [];
  for (const [side, teamId] of [["home", "101"], ["away", "202"]] as const) {
    for (const metric of ["team_goals_scored", "team_goals_conceded"] as const) {
      for (let index = 0; index < sampleCount; index += 1) {
        const id = `bsd:${side}:${metric}:${index}`;
        rows.push({
          observationId: id, matchId: `bsd:event:${index + 1}`, subjectId: teamId,
          teamSide: side,
          metricDefinitionId: metric === "team_goals_scored" ? "team-goals-scored-v1" : "team-goals-conceded-v1",
          metric, value: metric === "team_goals_scored" ? (side === "home" ? 2 : 1) : (side === "home" ? 1 : 2),
          unit: "goals", period: "full_time", authority: "secondary", completeness: "complete",
          sourceId: "bsd-archive", evidenceId: id,
          observedAt: `2026-11-${String(index + 1).padStart(2, "0")}T12:00:00.000Z`,
        });
      }
    }
  }
  return rows;
}

describe("BSD archive goals preview", () => {
  it("interprets secondary archive scores without upgrading them to production evidence", () => {
    const selected = selection();
    issueTestSelections([selected]);
    const result = previewBsdArchiveGoals({
      matchId: "upcoming", homeTeamId: "101", awayTeamId: "202",
      kickoffAt: "2026-12-10T18:00:00.000Z",
    }, [selected], history());

    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      marketId: "match-result", selectionId: "1", status: "interpreted",
      confidence: "low", sampleSize: 5, sourceId: "bsd-archive",
      authority: "secondary", calibrationStatus: "experimental",
    });
    expect(result[0]?.probability).toBeGreaterThan(0);
    expect(result[0]?.probability).toBeLessThan(1);
    expect(result[0]?.evidenceIds).toHaveLength(20);
    expect(result[0]).not.toHaveProperty("status", "priced");
  });

  it("loads prior seasons by default in the BSD-backed pipeline without any BSD API call", async () => {
    let queryValues: readonly unknown[] | undefined;
    const result = await runBsdBackedExpertPredictionPipeline({
      executor: {
        async query(_sql, values) { queryValues = values; return { rows: [] }; },
      },
      input: {
        contractVersion: "1",
        match: {
          matchId: "upcoming", competitionId: "4", seasonId: "2026",
          competitionName: "League", homeTeamId: "101", homeTeamName: "Home",
          awayTeamId: "202", awayTeamName: "Away",
          kickoffAt: "2026-12-10T18:00:00.000Z", timezone: "UTC",
        },
        selections: [], observations: [], sources: [],
      },
      predictionOptions: {
        goalsAndResult: { generatedAt: "2026-12-07T00:00:00.000Z" },
        matchStatistics: { generatedAt: "2026-12-07T00:00:00.000Z" },
      },
    });
    expect(queryValues).toEqual([4, null, 1000, 0]);
    expect(result.archive.attachedObservations).toBe(0);
    expect(result.goalsPreview).toEqual([]);
  });

  it("keeps the default experimental model official-only", () => {
    const model = createExperimentalPoissonGoalsModel();
    const rows = history();
    const prediction = model.predict({
      match: {
        matchId: "upcoming", competitionId: "1", competitionName: "League",
        homeTeamId: "101", homeTeamName: "Home", awayTeamId: "202", awayTeamName: "Away",
        kickoffAt: "2026-12-10T18:00:00.000Z", timezone: "UTC",
      },
      observations: rows, marketId: "match-result", selectionId: "1",
    });
    expect(prediction).toBeNull();
  });

  it("keeps the preview insufficient when fewer than five prior samples exist", () => {
    const selected = selection();
    issueTestSelections([selected]);
    const result = previewBsdArchiveGoals({
      matchId: "upcoming", homeTeamId: "101", awayTeamId: "202",
      kickoffAt: "2026-12-10T18:00:00.000Z",
    }, [selected], history(4));
    expect(result[0]).toMatchObject({ status: "insufficient_data", sampleSize: 0, authority: "secondary" });
  });
});

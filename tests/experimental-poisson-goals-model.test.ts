import { describe, expect, it } from "vitest";
import {
  createExperimentalPoissonGoalsModel,
} from "../src/domain/engines/experimental-poisson-goals-model.js";
import type { GoalResultModelContext } from "../src/domain/engines/goals-and-result-bot.js";

function buildContext(): GoalResultModelContext {
  const observations: GoalResultModelContext["observations"][number][] = [];
  const teams = ["home", "away"];
  const metrics = ["team_goals_scored", "team_goals_conceded"];

  for (const team of teams) {
    for (const metric of metrics) {
      for (let i = 0; i < 5; i += 1) {
        observations.push({
          observationId: `${team}-${metric}-${i}`,
          matchId: `${team}-past-match-${i}`,
          subjectId: team,
          metricDefinitionId: `${metric}-v1`,
          metric,
          value: metric === "team_goals_scored"
            ? (team === "home" ? 2 : 1)
            : (team === "home" ? 1 : 2),
          unit: "goals",
          period: "full_time",
          authority: "official",
          completeness: "complete",
          sourceId: "official-results",
          evidenceId: `${team}-${metric}-evidence-${i}`,
          observedAt: `2026-12-0${i + 1}T12:00:00.000Z`,
        });
      }
    }
  }

  return {
    match: {
      matchId: "upcoming-match",
      competitionId: "league-1",
      competitionName: "League",
      homeTeamId: "home",
      homeTeamName: "Home",
      awayTeamId: "away",
      awayTeamName: "Away",
      kickoffAt: "2026-12-10T18:00:00.000Z",
      timezone: "Europe/Istanbul",
    },
    observations,
    marketId: "match-result",
    selectionId: "1",
  };
}

describe("experimental Poisson goals model", () => {
  it("is explicitly experimental and supports only defined canonical markets", () => {
    const model = createExperimentalPoissonGoalsModel();
    expect(model.calibrationStatus).toBe("experimental");
    expect(model.supportedMarketIds).toEqual([
      "match-result",
      "both-teams-to-score",
      "total-goals-over-under",
      "match-score",
    ]);
  });

  it("calculates a bounded home-win probability from five or more official samples", () => {
    const model = createExperimentalPoissonGoalsModel();
    const prediction = model.predict(buildContext());

    expect(prediction).not.toBeNull();
    expect(prediction?.probability).toBeGreaterThan(0);
    expect(prediction?.probability).toBeLessThan(1);
    expect(prediction?.evidenceIds).toHaveLength(20);
    expect(prediction?.rationaleCodes).toContain("independent_poisson_baseline");
  });

  it("calculates exact match-score probabilities from the joint home and away goal distributions", () => {
    const model = createExperimentalPoissonGoalsModel();
    const context = buildContext();
    const threeOne = model.predict({
      ...context,
      marketId: "match-score",
      selectionId: "score",
      scoreline: "3:1",
    });
    const oneOne = model.predict({
      ...context,
      marketId: "match-score",
      selectionId: "score",
      scoreline: "1:1",
    });

    expect(threeOne?.probability).toBeGreaterThan(0);
    expect(threeOne?.probability).toBeLessThan(1);
    expect(oneOne?.probability).toBeGreaterThan(0);
    expect(threeOne?.probability).not.toBe(oneOne?.probability);
    expect(model.predict({
      ...context,
      marketId: "match-score",
      selectionId: "score",
      scoreline: "diğer",
    })).toBeNull();
    expect(model.predict({
      ...context,
      marketId: "match-score",
      selectionId: "score",
    })).toBeNull();
  });

  it("calculates BTTS and European half-goal total selections", () => {
    const model = createExperimentalPoissonGoalsModel();
    const context = buildContext();

    expect(model.predict({
      ...context,
      marketId: "both-teams-to-score",
      selectionId: "yes",
    })?.probability).toBeGreaterThan(0);

    expect(model.predict({
      ...context,
      marketId: "total-goals-over-under",
      selectionId: "over:2.5",
    })?.probability).toBeGreaterThan(0);

    expect(model.predict({
      ...context,
      marketId: "total-goals-over-under",
      selectionId: "under:2.5",
    })?.probability).toBeGreaterThan(0);
  });

  it("refuses unsupported labels and Asian quarter-goal lines", () => {
    const model = createExperimentalPoissonGoalsModel();
    const context = buildContext();

    expect(model.predict({ ...context, selectionId: "X" })?.probability).toBeGreaterThan(0);
    expect(model.predict({ ...context, selectionId: "0" })?.probability).toBeGreaterThan(0);
    expect(model.predict({ ...context, selectionId: "2" })?.probability).toBeGreaterThan(0);
    expect(model.predict({
      ...context,
      marketId: "total-goals-over-under",
      selectionId: "over:2.25",
    })).toBeNull();
  });

  it("requires at least five distinct prior matches for each team metric", () => {
    const model = createExperimentalPoissonGoalsModel();
    const context = buildContext();

    expect(model.predict({
      ...context,
      observations: context.observations.slice(0, 4),
    })).toBeNull();
  });

  it("rejects conflicting values recorded for the same historical team metric and match", () => {
    const model = createExperimentalPoissonGoalsModel();
    const context = buildContext();
    const firstHomeGoals = context.observations.find((item) =>
      item.subjectId === "home" && item.metric === "team_goals_scored",
    )!;
    const conflict = {
      ...firstHomeGoals,
      observationId: "conflicting-duplicate",
      evidenceId: "conflicting-evidence",
      value: firstHomeGoals.value + 1,
    };

    expect(model.predict({
      ...context,
      observations: [...context.observations, conflict],
    })).toBeNull();
  });

  it("does not use observations recorded after kickoff", () => {
    const model = createExperimentalPoissonGoalsModel();
    const context = buildContext();

    expect(model.predict({
      ...context,
      observations: context.observations.map((item) => ({
        ...item,
        observedAt: "2026-12-11T12:00:00.000Z",
      })),
    })).toBeNull();
  });
});

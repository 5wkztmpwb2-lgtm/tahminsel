import { describe, expect, it, vi } from "vitest";
import { runGoalsAndResultBot, type GoalResultModel, type GoalResultModelContext } from "../src/domain/engines/goals-and-result-bot.js";
import type { SharedExpertBotInput } from "../src/domain/engines/bot-contracts.js";
import { issueTestSelections } from "./helpers/meaning-selection-fixtures.js";

const baseInput: SharedExpertBotInput = {
  contractVersion: "1",
  match: {
    matchId: "match-1",
    competitionId: "league-1",
    competitionName: "Test League",
    homeTeamId: "home",
    homeTeamName: "Home",
    awayTeamId: "away",
    awayTeamName: "Away",
    kickoffAt: "2026-12-05T18:00:00+03:00",
    timezone: "Europe/Istanbul",
  },
  selections: [
    {
      marketId: "match-result",
      selectionId: "1",
      marketLabelTr: "Maç Sonucu",
      selectionLabelTr: "Ev sahibi",
      semanticVersion: "1",
      period: "match",
    },
    {
      marketId: "both-teams-to-score",
      selectionId: "yes",
      marketLabelTr: "Karşılıklı Gol",
      selectionLabelTr: "Var",
      semanticVersion: "1",
      period: "match",
    },
    {
      marketId: "player-goals",
      selectionId: "scorer",
      marketLabelTr: "Oyuncu Golü",
      selectionLabelTr: "Gol atar",
      semanticVersion: "1",
      period: "match",
    },
  ],
  observations: [{
    observationId: "obs-1",
    matchId: "past-match-1",
    subjectId: "home",
    metricDefinitionId: "team-goals-v1",
    metric: "goals",
    value: 2,
    unit: "goals",
    period: "full_time",
    authority: "official",
    completeness: "complete",
    sourceId: "official-feed",
    evidenceId: "evidence-1",
    observedAt: "2026-12-04T10:00:00.000Z",
  }],
  sources: [{ sourceId: "official-feed", status: "available", checkedAt: "2026-12-04T11:00:00.000Z" }],
};
issueTestSelections(baseInput.selections);

const model: GoalResultModel = {
  modelId: "test-model",
  modelVersion: "1.0.0",
  calibrationStatus: "validated",
  supportedMarketIds: ["match-result", "both-teams-to-score"],
  predict: vi.fn(() => ({
    probability: 0.61,
    confidence: "medium" as const,
    rationaleCodes: ["test_signal"],
    evidenceIds: ["evidence-1"],
  })),
};

describe("goals and result bot", () => {
  it("does not call the model for a copied, unissued selection", () => {
    const predict = vi.fn(() => ({
      probability: 0.6, confidence: "medium" as const,
      rationaleCodes: ["should_not_run"], evidenceIds: ["evidence-1"],
    }));
    const copied = { ...baseInput.selections[0]! };
    const result = runGoalsAndResultBot({ ...baseInput, selections: [copied] }, {
      generatedAt: "2026-12-04T12:00:00.000Z",
      model: { ...model, supportedMarketIds: [copied.marketId], predict },
    });
    expect(predict).not.toHaveBeenCalled();
    expect(result.status).toBe("blocked");
    expect(result.forecasts[0]?.blockedReason).toBe("selection_not_runtime_issued");
  });


  it("prices only meaning-verified markets explicitly supported by a validated model", () => {
    const result = runGoalsAndResultBot(baseInput, {
      generatedAt: "2026-12-04T12:00:00.000Z",
      model,
    });

    expect(result.status).toBe("complete");
    expect(result.botId).toBe("goals-and-result");
    expect(result.forecasts).toHaveLength(2);
    expect(result.forecasts[0]).toMatchObject({
      marketId: "match-result",
      selectionId: "1",
      status: "priced",
      probability: 0.61,
      sourceIds: ["official-feed"],
      evidenceIds: ["evidence-1"],
    });
    expect(model.predict).toHaveBeenCalledTimes(2);
  });

  it("does not invent probabilities when no validated model is configured", () => {
    const result = runGoalsAndResultBot(baseInput, {
      generatedAt: "2026-12-04T12:00:00.000Z",
    });

    expect(result.status).toBe("partial");
    expect(result.forecasts).toHaveLength(2);
    expect(result.forecasts.every((item) =>
      item.status === "insufficient_data" && item.probability === undefined,
    )).toBe(true);
  });

  it("does not activate unverified team-goal markets from the catalog",()=>{
    const selection={
      marketId:"home-second_half-goals-over-under",selectionId:"over",line:0.5,
      marketLabelTr:"Ev Sahibi İkinci Yarı Gol Alt/Üst",selectionLabelTr:"Üst 0.5",
      semanticVersion:"1",period:"second_half" as const,
    };
    issueTestSelections([selection]);
    const predict=vi.fn();
    const result=runGoalsAndResultBot({...baseInput,selections:[selection]},{
      generatedAt:"2026-12-04T12:00:00.000Z",
      model:{...model,supportedMarketIds:[selection.marketId],predict},
    });
    expect(predict).not.toHaveBeenCalled();
    expect(result).toMatchObject({status:"skipped",reason:"no_complete_official_observations",forecasts:[]});
  });

  it("does not price first/last goal markets without ordered goal-event observations",()=>{
    const selection={
      marketId:"last-goal-team",selectionId:"home",
      marketLabelTr:"Son Golü Atan Takım",selectionLabelTr:"Ev Sahibi",
      semanticVersion:"1",period:"match" as const,
    };
    issueTestSelections([selection]);
    const predict=vi.fn();
    const result=runGoalsAndResultBot({...baseInput,selections:[selection]},{
      generatedAt:"2026-12-04T12:00:00.000Z",
      model:{...model,supportedMarketIds:["last-goal-team"],predict},
    });
    expect(predict).not.toHaveBeenCalled();
    expect(result).toMatchObject({status:"skipped",reason:"no_supported_goal_markets",forecasts:[]});
  });

  it("reports unsupported markets before model calibration status", () => {
    const unsupported = {
      ...model,
      calibrationStatus: "experimental" as const,
      supportedMarketIds: ["both-teams-to-score"],
      predict: vi.fn(),
    };
    const result = runGoalsAndResultBot({
      ...baseInput,
      selections: [baseInput.selections[0]!],
    }, {
      generatedAt: "2026-12-04T12:00:00.000Z",
      model: unsupported,
    });

    expect(unsupported.predict).not.toHaveBeenCalled();
    expect(result.forecasts[0]).toMatchObject({
      status: "blocked",
      blockedReason: "market_not_supported_by_model",
    });
  });

  it("blocks experimental models rather than treating them as calibrated", () => {
    const result = runGoalsAndResultBot(baseInput, {
      generatedAt: "2026-12-04T12:00:00.000Z",
      model: { ...model, calibrationStatus: "experimental" },
    });

    expect(result.forecasts.every((item) =>
      item.status === "blocked" && item.blockedReason === "model_not_calibrated",
    )).toBe(true);
  });

  it("blocks a model that cites evidence not present in the accepted input", () => {
    const result = runGoalsAndResultBot(baseInput, {
      generatedAt: "2026-12-04T12:00:00.000Z",
      model: {
        ...model,
        predict: () => ({
          probability: 0.8,
          confidence: "high",
          rationaleCodes: ["unsupported"],
          evidenceIds: ["invented-evidence"],
        }),
      },
    });

    expect(result.forecasts.every((item) =>
      item.status === "blocked" && item.blockedReason === "model_evidence_not_in_input",
    )).toBe(true);
  });

  it("does not pass secondary or incomplete observations into the model", () => {
    const predict = vi.fn(() => ({
      probability: 0.5,
      confidence: "low" as const,
      rationaleCodes: ["signal"],
      evidenceIds: ["evidence-1"],
    }));
    const result = runGoalsAndResultBot({
      ...baseInput,
      observations: baseInput.observations.map((item) => ({
        ...item,
        authority: "secondary" as const,
      })),
    }, {
      generatedAt: "2026-12-04T12:00:00.000Z",
      model: { ...model, predict },
    });

    expect(predict).not.toHaveBeenCalled();
    expect(result).toMatchObject({ status: "skipped", reason: "no_complete_official_observations", forecasts: [] });
  });


  it("does not pass same-match or post-kickoff observations to the model", () => {
    const predict = vi.fn((context: GoalResultModelContext) => {
      expect(context.observations).toHaveLength(1);
      return {
        probability: 0.5,
        confidence: "low" as const,
        rationaleCodes: ["signal"],
        evidenceIds: ["evidence-1"],
      };
    });
    const future = {
      ...baseInput.observations[0]!,
      matchId: "future-match",
      evidenceId: "future-evidence",
      observedAt: "2026-12-06T12:00:00.000Z",
    };
    const afterGeneration = {
      ...baseInput.observations[0]!,
      matchId: "later-but-before-kickoff",
      evidenceId: "after-generation-evidence",
      observedAt: "2026-12-04T12:30:00.000Z",
    };
    const sameMatch = {
      ...baseInput.observations[0]!,
      matchId: baseInput.match.matchId,
      evidenceId: "same-match-evidence",
    };
    const result = runGoalsAndResultBot({
      ...baseInput,
      observations: [...baseInput.observations, future, sameMatch, afterGeneration],
    }, {
      generatedAt: "2026-12-04T12:00:00.000Z",
      model: { ...model, predict },
    });

    expect(predict).toHaveBeenCalledTimes(2);
    expect(result.forecasts.every((item) => item.status === "priced")).toBe(true);
  });

  it("filters goal evidence to team goal metrics and the selection period", () => {
    const selection = {
      marketId: "home-team-first-half-goals-over-under", selectionId: "over", line: 0.5,
      marketLabelTr: "Ev Sahibi İlk Yarı Gol Alt/Üst", selectionLabelTr: "Üst 0.5",
      semanticVersion: "1", period: "first_half" as const,
    };
    issueTestSelections([selection]);
    const firstHalfGoal = {
      ...baseInput.observations[0]!, observationId: "obs-first-half-goal", metric: "team_goals_scored",
      metricDefinitionId: "team-goals-first-half-v1", period: "first_half" as const,
      evidenceId: "first-half-goal",
    };
    const fullTimeGoal = {
      ...baseInput.observations[0]!, observationId: "obs-full-time-goal", evidenceId: "full-time-goal",
    };
    const irrelevantCorners = {
      ...baseInput.observations[0]!, observationId: "obs-irrelevant-corners", metric: "corners",
      metricDefinitionId: "corners-v1", evidenceId: "corners-evidence",
    };
    const predict = vi.fn((context: GoalResultModelContext) => {
      expect(context.observations.map(item => item.evidenceId)).toEqual(["first-half-goal"]);
      expect(context.line).toBe(0.5);
      return {
        probability: 0.55, confidence: "low" as const,
        rationaleCodes: ["first_half_goal_history"],
        evidenceIds: ["first-half-goal"],
      };
    });
    const result = runGoalsAndResultBot({
      ...baseInput,
      selections: [selection],
      observations: [firstHalfGoal, fullTimeGoal, irrelevantCorners],
    }, {
      generatedAt: "2026-12-04T12:00:00.000Z",
      model: { ...model, supportedMarketIds: [selection.marketId], predict },
    });
    expect(result.forecasts[0]).toMatchObject({ status: "priced", line: 0.5, evidenceIds: ["first-half-goal"] });
    expect(predict).toHaveBeenCalledTimes(1);
  });

  it("passes both independent goal lines to the validated model and forecast", () => {
    const selection = {
      marketId: "both-halves-over", selectionId: "yes",
      firstHalfLine: 0.5, secondHalfLine: 1.5,
      marketLabelTr: "İki Yarı da Üst", selectionLabelTr: "İki yarı kendi çizgisinin üstünde",
      semanticVersion: "test-v1", period: "match" as const,
    };
    issueTestSelections([selection]);
    const observations = [
      { ...baseInput.observations[0]!, observationId: "obs-first-half", period: "first_half" as const, evidenceId: "first-half-goals" },
      { ...baseInput.observations[0]!, observationId: "obs-second-half", period: "second_half" as const, evidenceId: "second-half-goals" },
    ];
    const predict = vi.fn((context: GoalResultModelContext) => ({
      probability: 0.58, confidence: "medium" as const,
      rationaleCodes: ["independent_half_lines"],
      evidenceIds: context.observations.map(item => item.evidenceId),
    }));
    const result = runGoalsAndResultBot({
      ...baseInput, selections: [selection], observations,
    }, {
      generatedAt: "2026-12-04T12:00:00.000Z",
      model: { ...model, supportedMarketIds: [selection.marketId], predict },
    });
    expect(predict).toHaveBeenCalledTimes(1);
    expect(predict.mock.calls[0]?.[0]).toMatchObject({firstHalfLine:0.5,secondHalfLine:1.5});
    expect(result.forecasts[0]).toMatchObject({
      status: "priced", marketId: "both-halves-over", selectionId: "yes",
      firstHalfLine: 0.5, secondHalfLine: 1.5,
    });
  });

  it("requires evidence from both halves for both-halves markets", () => {
    const selection = {
      marketId: "both-halves-btts", selectionId: "yes",
      marketLabelTr: "Her iki yarı KG", selectionLabelTr: "Var",
      semanticVersion: "1", period: "match" as const,
    };
    issueTestSelections([selection]);
    const firstHalf = {
      ...baseInput.observations[0]!, observationId: "obs-first-half",
      period: "first_half" as const, evidenceId: "first-half-goal",
    };
    const secondHalf = {
      ...baseInput.observations[0]!, observationId: "obs-second-half",
      period: "second_half" as const, evidenceId: "second-half-goal",
    };
    const fullTime = {
      ...baseInput.observations[0]!, evidenceId: "full-time-goal",
    };
    const predict = vi.fn((context: GoalResultModelContext) => ({
      probability: 0.52, confidence: "low" as const,
      rationaleCodes: ["both_halves_history"],
      evidenceIds: context.observations.map(item => item.evidenceId),
    }));
    const result = runGoalsAndResultBot({
      ...baseInput, selections: [selection],
      observations: [firstHalf, secondHalf, fullTime],
    }, {
      generatedAt: "2026-12-04T12:00:00.000Z",
      model: { ...model, supportedMarketIds: [selection.marketId], predict },
    });
    expect(predict).toHaveBeenCalledTimes(1);
    expect(predict.mock.calls[0]?.[0].observations.map(item => item.period).sort())
      .toEqual(["first_half", "second_half"]);
    expect(result.forecasts[0]?.status).toBe("priced");
  });

  it("prices goal-time from complete first-half goal-minute evidence",()=>{
    const selection={
      marketId:"goal-time",selectionId:"minute_00_05",
      marketLabelTr:"Gol Zamanı",selectionLabelTr:"00:00-05:00 Dakika Aralığında Gol Olur",
      semanticVersion:"1",period:"match" as const,
    };
    issueTestSelections([selection]);
    const minuteThree={...baseInput.observations[0]!,observationId:"goal-minute-3",metric:"goal_minute",value:3,period:"first_half" as const,subjectId:baseInput.match.homeTeamId,evidenceId:"goal-minute-3-evidence"};
    const minuteTwelve={...baseInput.observations[0]!,observationId:"goal-minute-12",metric:"goal_minute",value:12,period:"first_half" as const,subjectId:baseInput.match.awayTeamId,evidenceId:"goal-minute-12-evidence"};
    const secondHalfMinute={...baseInput.observations[0]!,observationId:"goal-minute-55",metric:"goal_minute",value:55,period:"second_half" as const,evidenceId:"goal-minute-55-evidence"};
    const invalidMinute={...baseInput.observations[0]!,observationId:"goal-minute-invalid",metric:"goal_minute",value:120,period:"first_half" as const,evidenceId:"goal-minute-invalid-evidence"};
    const aggregateGoals={...baseInput.observations[0]!,observationId:"aggregate-goals",metric:"goals",value:4,period:"first_half" as const,evidenceId:"aggregate-goals-evidence"};
    const teamGoalCount={...baseInput.observations[0]!,observationId:"first-half-team-goals",metric:"team_goals_scored",value:1,period:"first_half" as const,subjectId:baseInput.match.homeTeamId,evidenceId:"first-half-team-goals-evidence"};
    const awayGoalCount={...baseInput.observations[0]!,observationId:"first-half-away-goals",metric:"team_goals_scored",value:0,period:"first_half" as const,subjectId:baseInput.match.awayTeamId,evidenceId:"first-half-away-goals-evidence"};
    const predict=vi.fn((context:GoalResultModelContext)=>({
      probability:0.31,confidence:"medium" as const,rationaleCodes:["goal_minute_interval"],
      evidenceIds:context.observations.map(item=>item.evidenceId),
    }));
    const result=runGoalsAndResultBot({...baseInput,selections:[selection],observations:[minuteThree,minuteTwelve,secondHalfMinute,invalidMinute,aggregateGoals,teamGoalCount,awayGoalCount]},{
      generatedAt:"2026-12-04T12:00:00.000Z",
      model:{...model,supportedMarketIds:["goal-time"],predict},
    });
    expect(predict).toHaveBeenCalledTimes(1);
    expect(predict.mock.calls[0]?.[0].observations.map(item=>item.value)).toEqual([3,1,0]);
    expect(predict.mock.calls[0]?.[0].observations.map(item=>item.metric)).toEqual(["goal_minute","team_goals_scored","team_goals_scored"]);
    expect(predict.mock.calls[0]?.[0].goalMinuteRange).toEqual({startMinute:0,endMinute:5});
    expect(result.forecasts[0]).toMatchObject({
      status:"priced",marketId:"goal-time",selectionId:"minute_00_05",
      evidenceIds:["goal-minute-3-evidence","first-half-team-goals-evidence","first-half-away-goals-evidence"],
    });
  });

  it("blocks goal-time selections outside the verified interval catalog",()=>{
    const selection={
      marketId:"goal-time",selectionId:"minute_00_99",
      marketLabelTr:"Gol Zamanı",selectionLabelTr:"Geçersiz dakika aralığı",
      semanticVersion:"1",period:"match" as const,
    };
    issueTestSelections([selection]);
    const predict=vi.fn();
    const result=runGoalsAndResultBot({...baseInput,selections:[selection]},{
      generatedAt:"2026-12-04T12:00:00.000Z",
      model:{...model,supportedMarketIds:["goal-time"],predict},
    });
    expect(predict).not.toHaveBeenCalled();
    expect(result.forecasts[0]).toMatchObject({status:"blocked",blockedReason:"goal_time_interval_not_supported"});
  });

  it("requires both halves for verified team-scores-both-halves markets",()=>{
    const selection={
      marketId:"home-team-scores-both-halves",selectionId:"yes",
      marketLabelTr:"Ev Sahibi Her İki Yarıda Gol Atar",selectionLabelTr:"Evet",
      semanticVersion:"1",period:"match" as const,
    };
    issueTestSelections([selection]);
    const firstHalf={...baseInput.observations[0]!,observationId:"team-first",metric:"team_goals_scored",period:"first_half" as const,evidenceId:"team-first-evidence"};
    const secondHalf={...baseInput.observations[0]!,observationId:"team-second",metric:"team_goals_scored",period:"second_half" as const,evidenceId:"team-second-evidence"};
    const predict=vi.fn((context:GoalResultModelContext)=>({
      probability:0.57,confidence:"medium" as const,rationaleCodes:["both_halves_team_goals"],
      evidenceIds:context.observations.map(item=>item.evidenceId),
    }));
    const options={generatedAt:"2026-12-04T12:00:00.000Z",model:{...model,supportedMarketIds:[selection.marketId],predict}};
    const incomplete=runGoalsAndResultBot({...baseInput,selections:[selection],observations:[firstHalf]},options);
    expect(predict).not.toHaveBeenCalled();
    expect(incomplete).toMatchObject({status:"skipped",reason:"both_halves_evidence_required",forecasts:[]});
    const complete=runGoalsAndResultBot({...baseInput,selections:[selection],observations:[firstHalf,secondHalf]},options);
    expect(predict).toHaveBeenCalledTimes(1);
    expect(predict.mock.calls[0]?.[0].observations.map(item=>item.period).sort()).toEqual(["first_half","second_half"]);
    expect(complete.forecasts[0]).toMatchObject({status:"priced",evidenceIds:["team-first-evidence","team-second-evidence"]});
  });

  it("refuses both-halves BTTS pricing when either half has no evidence", () => {
    const selection = {
      marketId: "both-halves-btts", selectionId: "yes",
      marketLabelTr: "Her iki yarı KG", selectionLabelTr: "Var",
      semanticVersion: "1", period: "match" as const,
    };
    issueTestSelections([selection]);
    const predict = vi.fn(() => ({
      probability: 0.52, confidence: "low" as const,
      rationaleCodes: ["both_halves_history"], evidenceIds: ["evidence-1"],
    }));
    const result = runGoalsAndResultBot({
      ...baseInput,
      selections: [selection],
      observations: [{
        ...baseInput.observations[0]!,
        period: "first_half" as const,
        evidenceId: "first-half-only",
      }],
    }, {
      generatedAt: "2026-12-04T12:00:00.000Z",
      model: { ...model, supportedMarketIds: [selection.marketId], predict },
    });

    expect(predict).not.toHaveBeenCalled();
    expect(result).toMatchObject({ status: "skipped", reason: "both_halves_evidence_required", forecasts: [] });
  });

  it("requires the model to cite evidence from both halves", () => {
    const selection = {
      marketId: "both-halves-btts", selectionId: "yes",
      marketLabelTr: "Her iki yarı KG", selectionLabelTr: "Var",
      semanticVersion: "1", period: "match" as const,
    };
    issueTestSelections([selection]);
    const observations = [
      { ...baseInput.observations[0]!, observationId: "obs-first-half", period: "first_half" as const, evidenceId: "first-half" },
      { ...baseInput.observations[0]!, observationId: "obs-second-half", period: "second_half" as const, evidenceId: "second-half" },
    ];
    const result = runGoalsAndResultBot({
      ...baseInput, selections: [selection], observations,
    }, {
      generatedAt: "2026-12-04T12:00:00.000Z",
      model: {
        ...model,
        supportedMarketIds: [selection.marketId],
        predict: () => ({
          probability: 0.52, confidence: "low",
          rationaleCodes: ["one_half_only"],
          evidenceIds: ["first-half"],
        }),
      },
    });

    expect(result.forecasts[0]).toMatchObject({
      status: "blocked",
      blockedReason: "both_halves_evidence_not_cited",
    });
  });

  it("ignores markets owned by other specialist bots", () => {
    const result = runGoalsAndResultBot(baseInput, {
      generatedAt: "2026-12-04T12:00:00.000Z",
      model,
    });

    expect(result.forecasts.some((item) => item.marketId === "player-goals")).toBe(false);
  });

  it("blocks the conflicted first-half result + BTTS outcome before the goal model is called", () => {
    const conflictedSelection = {
      marketId: "first-half-result-and-btts",
      selectionId: "2-no",
      marketLabelTr: "İlk Yarı Sonucu ve İlk Yarı Karşılıklı Gol",
      selectionLabelTr: "2 ve Yok",
      semanticVersion: "catalog-unverified",
      period: "first_half" as const,
    };
    const predict = vi.fn(() => ({
      probability: 0.7, confidence: "high" as const,
      rationaleCodes: ["must_not_run"], evidenceIds: ["evidence-1"],
    }));

    const result = runGoalsAndResultBot({
      ...baseInput,
      selections: [conflictedSelection],
    }, {
      generatedAt: "2026-12-04T12:00:00.000Z",
      model: { ...model, supportedMarketIds: [conflictedSelection.marketId], predict },
    });

    expect(predict).not.toHaveBeenCalled();
    expect(result).toMatchObject({
      status: "blocked",
      warnings: ["meaning_selection_provenance_failed"],
      forecasts: [{
        marketId: "first-half-result-and-btts",
        selectionId: "2-no",
        status: "blocked",
        blockedReason: "selection_not_runtime_issued",
      }],
    });
  });



  it("rejects unavailable sources and duplicate goal evidence before model execution", () => {
    const duplicate = { ...baseInput.observations[0]!, observationId: "obs-duplicate" };
    const predict = vi.fn(() => ({ probability: 0.6, confidence: "medium" as const,
      rationaleCodes: ["should_not_run"], evidenceIds: ["evidence-1"] }));
    const result = runGoalsAndResultBot({
      ...baseInput,
      observations: [baseInput.observations[0]!, duplicate],
      sources: [{ ...baseInput.sources[0]!, status: "unavailable" as const }],
    }, { generatedAt: "2026-12-04T12:00:00.000Z", model: { ...model, predict } });
    expect(predict).not.toHaveBeenCalled();
    expect(result.status).toBe("blocked");
    expect(result.warnings).toEqual(["engine_output_validation_failed"]);
    expect(result.forecasts.every(item => item.status === "blocked")).toBe(true);
  });
});

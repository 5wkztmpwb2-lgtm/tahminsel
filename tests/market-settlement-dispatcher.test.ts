import { describe, expect, it } from "vitest";
import { settleCanonicalMarketSelection } from "../src/domain/bets/market-settlement-dispatcher.js";
import type { CardEventReconciliation } from "../src/domain/bets/card-event-reconciliation.js";
import type { PlayerMarketSettlementInput } from "../src/domain/bets/player-market-settlement.js";
import { parseNesineComboSelection } from "../src/domain/bets/nesine-combo-parser.js";

const score = { halfTimeHome: 1, halfTimeAway: 0, fullTimeHome: 2, fullTimeAway: 1 };
const scoreEvidence = {
  matchId: "match-1",
  sourceId: "official-score-feed",
  evidenceId: "score-proof-1",
  authority: "official" as const,
  checkedAt: "2026-12-08T18:00:00Z",
};

describe("canonical market settlement dispatcher", () => {
  it("settles Nesine card-points totals, first-half points, and team-most points", () => {
    const cards: CardEventReconciliation = {
      status: "accepted",
      definitionId: "nesine-card-points-v1",
      sourceIds: ["official-card-points-feed"],
      confidence: "single_official_source",
      homeTeamId: "home",
      awayTeamId: "away",
      events: [
        { id: "home-yellow", teamId: "home", teamSide: "home", type: "yellow", period: "first_half", isPlayingParticipant: true, occurredDuringMarketPeriod: true, afterFinalWhistle: false },
        { id: "home-second-yellow-red", teamId: "home", teamSide: "home", type: "second_yellow_red", period: "first_half", isPlayingParticipant: true, occurredDuringMarketPeriod: true, afterFinalWhistle: false },
        { id: "away-direct-red", teamId: "away", teamSide: "away", type: "direct_red", period: "second_half", isPlayingParticipant: true, occurredDuringMarketPeriod: true, afterFinalWhistle: false },
        { id: "away-bench-yellow", teamId: "away", teamSide: "away", type: "yellow", period: "second_half", isPlayingParticipant: false, occurredDuringMarketPeriod: true, afterFinalWhistle: false },
        { id: "home-post-match-yellow", teamId: "home", teamSide: "home", type: "yellow", period: "second_half", isPlayingParticipant: true, occurredDuringMarketPeriod: false, afterFinalWhistle: true },
      ],
    };
    expect(settleCanonicalMarketSelection({
      marketId: "total-card-points-over-under", selectionId: "over", line: 4.5, cardPeriod: "full_time", cards,
    })).toMatchObject({ status: "won", reason: "official_settlement_rule_evaluated" });
    expect(settleCanonicalMarketSelection({
      marketId: "first-half-card-points-over-under", selectionId: "over", line: 2.5, cardPeriod: "first_half", cards,
    })).toMatchObject({ status: "won", reason: "official_settlement_rule_evaluated" });
    expect(settleCanonicalMarketSelection({
      marketId: "team-most-card-points", selectionId: "1", cardPeriod: "full_time", cards,
    })).toMatchObject({ status: "won", reason: "official_settlement_rule_evaluated" });
    const tiedCards: CardEventReconciliation = {
      ...cards,
      events: [...cards.events, {
        id: "away-equalizing-yellow", teamId: "away", teamSide: "away", type: "yellow",
        period: "first_half", isPlayingParticipant: true, occurredDuringMarketPeriod: true, afterFinalWhistle: false,
      }],
    };
    expect(settleCanonicalMarketSelection({
      marketId: "team-most-card-points", selectionId: "X", cardPeriod: "full_time", cards: tiedCards,
    })).toMatchObject({ status: "won", reason: "official_settlement_rule_evaluated" });
  });

  it("settles exact and 4+ outcomes in the first-half / match-score market", () => {
    const exact = settleCanonicalMarketSelection({
      marketId: "first-half-match-score", selectionId: "ht-1-0-ft-2-1",
      matchId: "match-1", score, scoreEvidence,
    });
    expect(exact).toMatchObject({ status: "won", reason: "official_settlement_rule_evaluated" });

    const fourPlus = settleCanonicalMarketSelection({
      marketId: "first-half-match-score", selectionId: "ht-0-0-ft-4-plus",
      matchId: "match-1",
      score: { halfTimeHome: 0, halfTimeAway: 0, fullTimeHome: 2, fullTimeAway: 2 },
      scoreEvidence,
    });
    expect(fourPlus).toMatchObject({ status: "won", reason: "official_settlement_rule_evaluated" });

    const bothPeriodsFourPlus = settleCanonicalMarketSelection({
      marketId: "first-half-match-score", selectionId: "ht-4-plus-ft-4-plus",
      matchId: "match-1",
      score: { halfTimeHome: 2, halfTimeAway: 2, fullTimeHome: 3, fullTimeAway: 2 },
      scoreEvidence,
    });
    expect(bothPeriodsFourPlus).toMatchObject({ status: "won", reason: "official_settlement_rule_evaluated" });
  });

  it("settles 1X2 from the official full-time score", () => {
    const result = settleCanonicalMarketSelection({
      marketId: "match-result", selectionId: "1", matchId: "match-1", score, scoreEvidence,
    });
    expect(result).toMatchObject({ status: "won", reason: "official_settlement_rule_evaluated" });
  });

  it("keeps score markets pending when official score evidence is missing", () => {
    const result = settleCanonicalMarketSelection({ marketId: "match-result", selectionId: "1", score });
    expect(result).toMatchObject({ status: "pending", reason: "official_match_score_evidence_missing_or_wrong_match" });
  });

  it("returns a void result for a drawn draw-no-bet selection", () => {
    const result = settleCanonicalMarketSelection({
      marketId: "draw-no-bet", selectionId: "1", matchId: "match-1",
      score: { halfTimeHome: 0, halfTimeAway: 0, fullTimeHome: 1, fullTimeAway: 1 }, scoreEvidence,
    });
    expect(result).toMatchObject({ status: "void", reason: "Draw: stake refunded" });
  });

  it("settles a verified corners total against the exact published line", () => {
    const result = settleCanonicalMarketSelection({
      marketId: "total-corners-over-under",
      selectionId: "over",
      line: 8.5,
      statisticPeriod: "full_time",
      statistics: {
        status: "accepted", metric: "corners", definitionId: "official-corners-v1",
        firstHalf: 4, fullTime: 10, sourceIds: ["official-corners"], confidence: "single_official_source",
      },
    });
    expect(result).toMatchObject({ status: "won", sourceIds: ["official-corners"] });
  });

  it("does not let a first-half market consume a full-time statistic", () => {
    const result = settleCanonicalMarketSelection({
      marketId: "first-half-corners-over-under",
      selectionId: "over",
      line: 3.5,
      statisticPeriod: "full_time",
      statistics: {
        status: "accepted", metric: "corners", definitionId: "official-corners-v1",
        firstHalf: 4, fullTime: 10, sourceIds: ["official-corners"], confidence: "single_official_source",
      },
    });
    expect(result).toMatchObject({ status: "pending", reason: "statistic_definition_period_or_line_mismatch" });
  });

  it("routes player selections to the match-specific player settlement contract", () => {
    const player: PlayerMarketSettlementInput = {
      matchId: "match-player-1",
      marketId: "player-to-score", playerId: "player-7", homeTeamId: "home", awayTeamId: "away",
      playerTeamId: "home", matchStatus: "finished",
      participation: { playerId: "player-7", appeared: true, started: true, minutesPlayed: 90 },
      goals: [{ id: "goal-1", playerId: "player-7", ownGoal: false, minute: 50, period: "second_half", sequence: 1 }],
      goalsComplete: true,
      evidence: { matchId: "match-player-1", authority: "official", sourceId: "official-player-feed", evidenceId: "player-proof-1", checkedAt: "2026-12-08T18:00:00Z" },
    };
    const result = settleCanonicalMarketSelection({
      marketId: "player-to-score", selectionId: "player-7", player,
    });
    expect(result).toMatchObject({ status: "won", reason: "player_goal_event_checked" });
  });

  it("rejects a player selection identity that does not match the requested selection", () => {
    const player: PlayerMarketSettlementInput = {
      matchId: "match-player-1",
      marketId: "player-to-score", playerId: "player-7", homeTeamId: "home", awayTeamId: "away",
      playerTeamId: "home", matchStatus: "finished",
      participation: { playerId: "player-7", appeared: true, started: true, minutesPlayed: 90 },
      goals: [], goalsComplete: true,
      evidence: { matchId: "match-player-1", authority: "official", sourceId: "official-player-feed", evidenceId: "player-proof-2", checkedAt: "2026-12-08T18:00:00Z" },
    };
    const result = settleCanonicalMarketSelection({
      marketId: "player-to-score", selectionId: "player-8", player,
    });
    expect(result).toMatchObject({ status: "unsupported", reason: "player_selection_identity_mismatch" });
  });

  it("settles first-half result plus first-half goals using the published line", () => {
    const result = settleCanonicalMarketSelection({
      marketId: "first-half-result-and-total-goals",
      selectionId: "1-under",
      matchId: "match-1",
      score,
      scoreEvidence,
      line: 1.5,
    });
    expect(result.status).toBe("won");
  });

  it("rejects a selection ID that is not part of the canonical market", () => {
    const result = settleCanonicalMarketSelection({
      marketId: "match-result",
      selectionId: "home",
      matchId: "match-1",
      score,
      scoreEvidence,
    });
    expect(result).toMatchObject({ status: "unsupported", reason: "selection_id_not_in_canonical_market_contract" });
  });


  it("routes match-level player event markets through yes/no selections", () => {
    const player: PlayerMarketSettlementInput = {
      matchId: "match-player-1", marketId: "halftime-substitution", playerId: "__match__",
      homeTeamId: "home", awayTeamId: "away", playerTeamId: "home", matchStatus: "finished",
      substitutionsComplete: true,
      substitutions: [{
        id: "half-time-sub-1", teamId: "home", minute: 45, sequence: 1, phase: "half_time",
        playerOffIds: ["h1"], playerOnIds: ["h2"],
      }],
      evidence: { matchId: "match-player-1", authority: "official", sourceId: "official-player-feed",
        evidenceId: "player-event-proof-1", checkedAt: "2026-12-08T18:00:00Z" },
    };
    const yes = settleCanonicalMarketSelection({ marketId: "halftime-substitution", selectionId: "yes", player });
    const no = settleCanonicalMarketSelection({ marketId: "halftime-substitution", selectionId: "no", player });
    expect(yes.status).toBe("won");
    expect(no.status).toBe("lost");
  });

  it("rejects a match-level player market without its explicit yes/no outcome", () => {
    const player: PlayerMarketSettlementInput = {
      matchId: "match-player-1", marketId: "halftime-substitution", playerId: "__match__",
      homeTeamId: "home", awayTeamId: "away", playerTeamId: "home", matchStatus: "finished",
      substitutionsComplete: true, substitutions: [],
      evidence: { matchId: "match-player-1", authority: "official", sourceId: "official-player-feed",
        evidenceId: "player-event-proof-2", checkedAt: "2026-12-08T18:00:00Z" },
    };
    const result = settleCanonicalMarketSelection({ marketId: "halftime-substitution", selectionId: "player-7", player });
    expect(result).toMatchObject({ status: "unsupported", reason: "player_selection_identity_mismatch" });
  });


  it("dispatches penalty-occurs yes/no using regulation-time penalty events only", () => {
    const player: PlayerMarketSettlementInput = {
      matchId: "match-player-1", marketId: "penalty-occurs", playerId: "__match__",
      homeTeamId: "home", awayTeamId: "away", playerTeamId: "home", matchStatus: "finished",
      penaltiesComplete: true,
      penalties: [{
        id: "penalty-reg", awardedToPlayerId: "attacker-away", goalkeeperId: "keeper-home",
        takenByPlayerId: "attacker-away", minute: 77, sequence: 1, period: "second_half", converted: true,
      }],
      evidence: { matchId: "match-player-1", authority: "official", sourceId: "official-player-feed",
        evidenceId: "penalty-event-proof", checkedAt: "2026-12-08T20:00:00Z" },
    };
    expect(settleCanonicalMarketSelection({ marketId: "penalty-occurs", selectionId: "yes", player }).status).toBe("won");
    expect(settleCanonicalMarketSelection({ marketId: "penalty-occurs", selectionId: "no", player }).status).toBe("lost");
  });


  const officialCornerEvents = {
    status: "accepted" as const,
    confidence: "single_official_source" as const,
    sourceIds: ["official-corner-events"],
    events: [
      { id: "c1", team: "home" as const, period: "first_half" as const, matchMinute: 12, sequence: 1, occurredDuringMarketPeriod: true, afterFinalWhistle: false },
      { id: "c2", team: "away" as const, period: "first_half" as const, matchMinute: 30, sequence: 2, occurredDuringMarketPeriod: true, afterFinalWhistle: false },
      { id: "c3", team: "away" as const, period: "second_half" as const, matchMinute: 70, sequence: 3, occurredDuringMarketPeriod: true, afterFinalWhistle: false },
    ],
  };

  it("settles signed two-way full-time and first-half corner handicaps from official events", () => {
    const fullTimeAway = settleCanonicalMarketSelection({
      marketId: "nesine-two-way-corner-handicap", selectionId: "2", line: -0.5,
      cornerEvents: officialCornerEvents,
    });
    const fullTimeHome = settleCanonicalMarketSelection({
      marketId: "nesine-two-way-corner-handicap", selectionId: "1", line: 1.5,
      cornerEvents: officialCornerEvents,
    });
    const firstHalfHome = settleCanonicalMarketSelection({
      marketId: "nesine-first-half-two-way-corner-handicap", selectionId: "1", line: 0.5,
      cornerEvents: officialCornerEvents,
    });
    expect(fullTimeAway).toMatchObject({ status: "won", sourceIds: ["official-corner-events"] });
    expect(fullTimeHome).toMatchObject({ status: "won", sourceIds: ["official-corner-events"] });
    expect(firstHalfHome).toMatchObject({ status: "won", sourceIds: ["official-corner-events"] });
  });

  it("settles full-time and first-half most-corners team from reconciled official corner events", () => {
    const fullTime = settleCanonicalMarketSelection({
      marketId: "most-corners-team", selectionId: "2", cornerEvents: officialCornerEvents,
    });
    const firstHalf = settleCanonicalMarketSelection({
      marketId: "first-half-most-corners-team", selectionId: "X", cornerEvents: officialCornerEvents,
    });
    expect(fullTime).toMatchObject({ status: "won", sourceIds: ["official-corner-events"] });
    expect(firstHalf.status).toBe("won");
  });

  it("settles first-corner team by official event chronology and supports no corner", () => {
    const first = settleCanonicalMarketSelection({
      marketId: "first-corner-team", selectionId: "1", cornerEvents: officialCornerEvents,
    });
    const noCorner = settleCanonicalMarketSelection({
      marketId: "first-corner-team", selectionId: "none",
      cornerEvents: { ...officialCornerEvents, events: [] },
    });
    expect(first.status).toBe("won");
    expect(noCorner.status).toBe("won");
  });

  it("keeps corner team markets pending when official event feeds are conflicted or missing", () => {
    const conflicted = settleCanonicalMarketSelection({
      marketId: "most-corners-team", selectionId: "1",
      cornerEvents: { status: "conflicted" as const, reason: "feeds disagree", sourceIds: ["feed-a", "feed-b"] },
    });
    const missing = settleCanonicalMarketSelection({ marketId: "first-corner-team", selectionId: "1" });
    expect(conflicted).toMatchObject({ status: "pending", reason: "feeds disagree" });
    expect(missing).toMatchObject({ status: "pending", reason: "official_corner_event_reconciliation_missing" });
  });


  const officialKnockout = {
    status: "accepted" as const,
    confidence: "single_official_source" as const,
    sourceIds: ["official-knockout-feed"],
    result: {
      extraTimePlayed: true,
      extraTimeHomeGoals: 1,
      extraTimeAwayGoals: 0,
      penaltyShootoutPlayed: false,
      advancingTeam: "home" as const,
    },
  };

  it("settles extra-time result and team advancement from official knockout facts", () => {
    const extraTime = settleCanonicalMarketSelection({
      marketId: "extra-time-result", selectionId: "1", knockout: officialKnockout,
    });
    const advances = settleCanonicalMarketSelection({
      marketId: "which-team-advances", selectionId: "home", knockout: officialKnockout,
    });
    expect(extraTime).toMatchObject({ status: "won", sourceIds: ["official-knockout-feed"] });
    expect(advances.status).toBe("won");
  });

  it("settles match-result method as regular-time or extra-time winner", () => {
    const regular = settleCanonicalMarketSelection({
      marketId: "match-result-method", selectionId: "home-regular",
      matchId: "match-1", score, scoreEvidence,
    });
    const drawnScore = { halfTimeHome: 0, halfTimeAway: 0, fullTimeHome: 1, fullTimeAway: 1 };
    const extraTimeMethod = settleCanonicalMarketSelection({
      marketId: "match-result-method", selectionId: "home-extra-time",
      matchId: "match-1", score: drawnScore, scoreEvidence,
      knockout: officialKnockout,
    });
    expect(regular.status).toBe("won");
    expect(extraTimeMethod.status).toBe("won");
  });

  it("settles penalty-shootout winner and match-result method from official shootout score", () => {
    const shootout = {
      ...officialKnockout,
      result: {
        extraTimePlayed: true, extraTimeHomeGoals: 0, extraTimeAwayGoals: 0,
        penaltyShootoutPlayed: true, penaltyShootoutHomeGoals: 5, penaltyShootoutAwayGoals: 4,
        advancingTeam: "home" as const,
      },
    };
    const winner = settleCanonicalMarketSelection({
      marketId: "penalty-shootout-winner", selectionId: "home", knockout: shootout,
    });
    const method = settleCanonicalMarketSelection({
      marketId: "match-result-method", selectionId: "home-penalties",
      matchId: "match-1",
      score: { halfTimeHome: 0, halfTimeAway: 0, fullTimeHome: 1, fullTimeAway: 1 },
      scoreEvidence, knockout: shootout,
    });
    expect(winner.status).toBe("won");
    expect(method.status).toBe("won");
  });

  it("does not settle extra-time markets without an official progression result", () => {
    const result = settleCanonicalMarketSelection({
      marketId: "penalty-shootout-winner", selectionId: "home",
      knockout: { status: "unknown" as const, reason: "no official shootout feed" },
    });
    expect(result).toMatchObject({ status: "pending", reason: "no official shootout feed" });
  });

  it("settles team and total goal-kick thresholds for full-time and first-half scopes", () => {
    const goalKicks = {
      status: "accepted" as const,
      confidence: "single_official_source" as const,
      counts: { homeFirstHalf: 4, awayFirstHalf: 3, homeFullTime: 9, awayFullTime: 7 },
      sourceIds: ["official-goal-kick-feed"],
    };
    expect(settleCanonicalMarketSelection({
      marketId: "team-goal-kicks", selectionId: "at-least", threshold: 9, team: "home", goalKicks,
    })).toMatchObject({ status: "won", observedValue: 9 });
    expect(settleCanonicalMarketSelection({
      marketId: "total-goal-kicks", selectionId: "at-least", threshold: 17, goalKicks,
    })).toMatchObject({ status: "lost", observedValue: 16 });
    expect(settleCanonicalMarketSelection({
      marketId: "first-half-team-goal-kicks", selectionId: "at-least", threshold: 3, team: "away", goalKicks,
    })).toMatchObject({ status: "won", observedValue: 3 });
    expect(settleCanonicalMarketSelection({
      marketId: "first-half-total-goal-kicks", selectionId: "at-least", threshold: 8, goalKicks,
    })).toMatchObject({ status: "lost", observedValue: 7 });
  });

  it("keeps goal-kick markets pending when source evidence, team scope, or threshold is missing", () => {
    expect(settleCanonicalMarketSelection({
      marketId: "team-goal-kicks", selectionId: "at-least", threshold: 8,
    })).toMatchObject({ status: "pending", reason: "official_goal_kick_count_reconciliation_missing" });
    expect(settleCanonicalMarketSelection({
      marketId: "team-goal-kicks", selectionId: "at-least", threshold: 8,
      goalKicks: { status: "unknown", reason: "no complete official source" },
    })).toMatchObject({ status: "pending", reason: "no complete official source" });
    expect(settleCanonicalMarketSelection({
      marketId: "team-goal-kicks", selectionId: "at-least", threshold: 8,
      goalKicks: { status: "accepted", confidence: "single_official_source",
        counts: { homeFirstHalf: 4, awayFirstHalf: 3, homeFullTime: 9, awayFullTime: 7 },
        sourceIds: ["official-goal-kick-feed"] },
    })).toMatchObject({ status: "pending", reason: "goal_kick_market_threshold_or_scope_mismatch" });
  });

  it("settles a parsed Nesine match-combo only from complete official metric evidence", () => {
    const parsed = parseNesineComboSelection("AEK Athens 1+Gol, 5+Korner");
    expect(parsed.status).toBe("parsed");
    if (parsed.status !== "parsed") return;
    const evidence = [
      { sourceId: "official-goals", matchId: "match-1", authority: "official" as const,
        completeness: "complete" as const, fetchedAt: "2026-12-08T20:00:00Z",
        metric: "goals" as const, scope: "team" as const, teamSide: "home" as const,
        definitionId: "team-regulation-goals-v1", unit: "count" as const, value: 2,
        evidence: { sourceUrl: "https://official.example/goals", checkedAt: "2026-12-08T20:00:00Z",
          sourceVersion: "official-v1", notes: "Official team goal count" } },
      { sourceId: "official-corners", matchId: "match-1", authority: "official" as const,
        completeness: "complete" as const, fetchedAt: "2026-12-08T20:00:00Z",
        metric: "corners" as const, scope: "match" as const,
        definitionId: "match-corners-v1", unit: "count" as const, value: 8,
        evidence: { sourceUrl: "https://official.example/corners", checkedAt: "2026-12-08T20:00:00Z",
          sourceVersion: "official-v1", notes: "Official match corner count" } },
    ];
    expect(settleCanonicalMarketSelection({
      marketId: "match-combo", selectionId: "combo", matchId: "match-1",
      homeTeamName: "AEK Athens", awayTeamName: "Panathinaikos",
      comboConditions: parsed.conditions, comboEvidence: evidence,
    })).toMatchObject({ status: "won", reason: "official_combo_conditions_evaluated" });
  });

  it("keeps Nesine combos pending without their parsed conditions or official evidence", () => {
    expect(settleCanonicalMarketSelection({
      marketId: "match-combo", selectionId: "combo", matchId: "match-1",
    })).toMatchObject({ status: "pending", reason: "combo_conditions_match_identity_or_official_metric_evidence_missing" });
  });

  it("settles goal-in-time-window propositions from accepted official goal events", () => {
    const goals = {
      status: "accepted" as const,
      confidence: "single_official_source" as const,
      sourceIds: ["official-goals"],
      events: [
        { goalId: "g1", scoringSide: "home" as const, matchMinute: 5, period: "first_half" as const, sequence: 0 },
        { goalId: "g2", scoringSide: "away" as const, matchMinute: 18, period: "first_half" as const, sequence: 1 },
      ],
    };
    expect(settleCanonicalMarketSelection({
      marketId: "goal-in-time-window", selectionId: "at-least", matchId: "match-1", threshold: 1,
      timeWindow: { startMinute: 0, endMinute: 5 }, goals,
    })).toMatchObject({ status: "won", observedValue: 1 });
    expect(settleCanonicalMarketSelection({
      marketId: "goal-in-time-window", selectionId: "at-least", matchId: "match-1", threshold: 1,
      timeWindow: { startMinute: 0, endMinute: 4 }, goals,
    })).toMatchObject({ status: "lost", observedValue: 0 });
  });

  it("settles corner-in-time-window propositions with the exact published count threshold", () => {
    const cornerEvents = {
      status: "accepted" as const,
      confidence: "single_official_source" as const,
      sourceIds: ["official-corners"],
      events: [
        { id: "c1", team: "home" as const, period: "first_half" as const, matchMinute: 5,
          sequence: 0, occurredDuringMarketPeriod: true, afterFinalWhistle: false },
        { id: "c2", team: "away" as const, period: "first_half" as const, matchMinute: 14,
          sequence: 1, occurredDuringMarketPeriod: true, afterFinalWhistle: false },
        { id: "c3", team: "home" as const, period: "second_half" as const, matchMinute: 65,
          sequence: 2, occurredDuringMarketPeriod: true, afterFinalWhistle: false },
      ],
    };
    expect(settleCanonicalMarketSelection({
      marketId: "corner-in-time-window", selectionId: "at-least", matchId: "match-1",
      threshold: 2, timeWindow: { startMinute: 0, endMinute: 15 }, cornerEvents,
    })).toMatchObject({ status: "won", observedValue: 2 });
    expect(settleCanonicalMarketSelection({
      marketId: "corner-in-time-window", selectionId: "at-least", matchId: "match-1",
      threshold: 3, timeWindow: { startMinute: 0, endMinute: 15 }, cornerEvents,
    })).toMatchObject({ status: "lost", observedValue: 2 });
  });

  it("keeps time-window special markets pending when the interval or official events are missing", () => {
    expect(settleCanonicalMarketSelection({
      marketId: "goal-in-time-window", selectionId: "at-least", matchId: "match-1", threshold: 1,
    })).toMatchObject({ status: "pending", reason: "published_time_window_missing_or_invalid" });
    expect(settleCanonicalMarketSelection({
      marketId: "corner-in-time-window", selectionId: "at-least", matchId: "match-1", threshold: 1,
      timeWindow: { startMinute: 0, endMinute: 15 },
      cornerEvents: { status: "unknown", reason: "No complete official corner feed" },
    })).toMatchObject({ status: "pending", reason: "No complete official corner feed" });
  });

  it("settles total woodwork thresholds from official counts and blocks unsupported team scope", () => {
    const statistics = {
      status: "accepted" as const,
      metric: "woodwork" as const,
      definitionId: "official-woodwork-count-v1",
      firstHalf: 1,
      fullTime: 3,
      sourceIds: ["official-match-stats"],
      confidence: "single_official_source" as const,
    };
    expect(settleCanonicalMarketSelection({
      marketId: "woodwork-count-threshold", selectionId: "at-least", threshold: 2, statistics,
    })).toMatchObject({ status: "won", observedValue: 3 });
    expect(settleCanonicalMarketSelection({
      marketId: "woodwork-count-threshold", selectionId: "at-least", threshold: 4, statistics,
    })).toMatchObject({ status: "lost", observedValue: 3 });
    expect(settleCanonicalMarketSelection({
      marketId: "team-woodwork-count-threshold", selectionId: "at-least", threshold: 1, team: "home",
    })).toMatchObject({ status: "pending", reason: "team_scoped_official_woodwork_count_reconciliation_missing" });
  });

  it("settles bench red and yellow cards only from accepted official card events", () => {
    const cards = {
      status: "accepted" as const,
      definitionId: "nesine-card-event-v1",
      confidence: "single_official_source" as const,
      sourceIds: ["official-card-events"],
      events: [
        { id: "bench-red", type: "direct_red" as const, period: "first_half" as const,
          isPlayingParticipant: false, occurredDuringMarketPeriod: true, afterFinalWhistle: false },
        { id: "player-yellow", type: "yellow" as const, period: "second_half" as const,
          isPlayingParticipant: true, occurredDuringMarketPeriod: true, afterFinalWhistle: false },
      ],
    };
    expect(settleCanonicalMarketSelection({
      marketId: "bench-red-card-occurs", selectionId: "yes", cards,
    })).toMatchObject({ status: "won", reason: "official_bench_card_event_evaluated" });
    expect(settleCanonicalMarketSelection({
      marketId: "bench-yellow-card-occurs", selectionId: "yes", cards,
    })).toMatchObject({ status: "lost" });
    expect(settleCanonicalMarketSelection({
      marketId: "bench-yellow-card-occurs", selectionId: "yes",
      cards: { status: "unknown", reason: "No complete official card feed" },
    })).toMatchObject({ status: "pending", reason: "No complete official card feed" });
  });

  it("settles comeback, any-half-draw, and both-teams-goals special propositions from official scores", () => {
    expect(settleCanonicalMarketSelection({
      marketId: "comeback-win", selectionId: "yes", matchId: "match-1",
      score: { halfTimeHome: 0, halfTimeAway: 1, fullTimeHome: 2, fullTimeAway: 1 }, scoreEvidence,
    })).toMatchObject({ status: "won", reason: "official_score_comeback_evaluated" });
    expect(settleCanonicalMarketSelection({
      marketId: "any-half-draw", selectionId: "yes", matchId: "match-1",
      score: { halfTimeHome: 0, halfTimeAway: 0, fullTimeHome: 2, fullTimeAway: 1 }, scoreEvidence,
    })).toMatchObject({ status: "won", reason: "official_score_any_half_draw_evaluated" });
    expect(settleCanonicalMarketSelection({
      marketId: "both-teams-goals-threshold", selectionId: "at-least", threshold: 2,
      matchId: "match-1", score: { halfTimeHome: 1, halfTimeAway: 1, fullTimeHome: 2, fullTimeAway: 2 }, scoreEvidence,
    })).toMatchObject({ status: "won", observedValue: "home=2,away=2" });
    expect(settleCanonicalMarketSelection({
      marketId: "both-teams-goals-threshold", selectionId: "at-least", threshold: 3,
      matchId: "match-1", score: { halfTimeHome: 1, halfTimeAway: 1, fullTimeHome: 2, fullTimeAway: 2 }, scoreEvidence,
    })).toMatchObject({ status: "lost" });
  });

  it("settles both-teams corner thresholds overall and in each half", () => {
    const cornerEvents = {
      status: "accepted" as const,
      confidence: "single_official_source" as const,
      sourceIds: ["official-corners"],
      events: [
        { id: "c1", team: "home" as const, period: "first_half" as const, matchMinute: 5, sequence: 0, occurredDuringMarketPeriod: true, afterFinalWhistle: false },
        { id: "c2", team: "home" as const, period: "first_half" as const, matchMinute: 10, sequence: 1, occurredDuringMarketPeriod: true, afterFinalWhistle: false },
        { id: "c3", team: "away" as const, period: "first_half" as const, matchMinute: 15, sequence: 2, occurredDuringMarketPeriod: true, afterFinalWhistle: false },
        { id: "c4", team: "away" as const, period: "first_half" as const, matchMinute: 25, sequence: 3, occurredDuringMarketPeriod: true, afterFinalWhistle: false },
        { id: "c5", team: "home" as const, period: "second_half" as const, matchMinute: 55, sequence: 4, occurredDuringMarketPeriod: true, afterFinalWhistle: false },
        { id: "c6", team: "home" as const, period: "second_half" as const, matchMinute: 70, sequence: 5, occurredDuringMarketPeriod: true, afterFinalWhistle: false },
        { id: "c7", team: "away" as const, period: "second_half" as const, matchMinute: 60, sequence: 6, occurredDuringMarketPeriod: true, afterFinalWhistle: false },
        { id: "c8", team: "away" as const, period: "second_half" as const, matchMinute: 80, sequence: 7, occurredDuringMarketPeriod: true, afterFinalWhistle: false },
      ],
    };
    expect(settleCanonicalMarketSelection({
      marketId: "both-teams-corners-threshold", selectionId: "at-least", threshold: 4, cornerEvents,
    })).toMatchObject({ status: "won", observedValue: "home=4,away=4" });
    expect(settleCanonicalMarketSelection({
      marketId: "both-teams-corners-each-half-threshold", selectionId: "at-least", threshold: 2, cornerEvents,
    })).toMatchObject({ status: "won" });
    expect(settleCanonicalMarketSelection({
      marketId: "both-teams-corners-each-half-threshold", selectionId: "at-least", threshold: 3, cornerEvents,
    })).toMatchObject({ status: "lost" });
  });

  it("keeps score and corner special propositions pending without complete official evidence", () => {
    expect(settleCanonicalMarketSelection({
      marketId: "comeback-win", selectionId: "yes", matchId: "match-1", score,
    })).toMatchObject({ status: "pending", reason: "official_match_score_evidence_missing_or_wrong_match" });
    expect(settleCanonicalMarketSelection({
      marketId: "both-teams-corners-threshold", selectionId: "at-least", threshold: 4,
      cornerEvents: { status: "unknown", reason: "No complete official corner feed" },
    })).toMatchObject({ status: "pending", reason: "No complete official corner feed" });
  });

});
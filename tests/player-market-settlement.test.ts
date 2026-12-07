import { describe, expect, it } from "vitest";
import { settlePlayerMarket, type PlayerMarketSettlementInput } from "../src/domain/bets/player-market-settlement.js";

const base: PlayerMarketSettlementInput = {
  matchId: "match-player-1",
  marketId: "player-to-score",
  playerId: "player-7",
  homeTeamId: "home",
  awayTeamId: "away",
  playerTeamId: "home",
  matchStatus: "finished",
  participation: { playerId: "player-7", appeared: true, started: true, minutesPlayed: 90 },
  goals: [],
  goalsComplete: true,
  evidence: {
    matchId: "match-player-1",
    authority: "official",
    sourceId: "official-match-feed",
    evidenceId: "match-player-settlement-1",
    checkedAt: "2026-12-08T18:00:00Z",
  },
};

describe("official player market settlement", () => {
  it("voids a player selection when the selected player did not participate", () => {
    const result = settlePlayerMarket({
      ...base,
      participation: { playerId: "player-7", appeared: false, started: false, minutesPlayed: 0 },
    });
    expect(result).toMatchObject({ status: "void", reason: "selected_player_did_not_participate" });
  });

  it("settles a scorer market for the selected player only and ignores own goals", () => {
    const result = settlePlayerMarket({
      ...base,
      goals: [
        { id: "og-1", playerId: "player-7", ownGoal: true, minute: 12, period: "first_half", sequence: 1 },
        { id: "goal-2", playerId: "player-7", ownGoal: false, minute: 61, period: "second_half", sequence: 2 },
      ],
    });
    expect(result).toMatchObject({ status: "won", observedValue: 1 });
  });

  it("settles first goalscorer after excluding own goals from the eligible event sequence", () => {
    const result = settlePlayerMarket({
      ...base,
      marketId: "player-first-goalscorer",
      goals: [
        { id: "og-1", playerId: "player-9", ownGoal: true, minute: 5, period: "first_half", sequence: 1 },
        { id: "goal-2", playerId: "player-7", ownGoal: false, minute: 18, period: "first_half", sequence: 2 },
        { id: "goal-3", playerId: "player-8", ownGoal: false, minute: 70, period: "second_half", sequence: 3 },
      ],
    });
    expect(result.status).toBe("won");
  });

  it("voids last-goalscorer selection if the selected player left before the final goal", () => {
    const result = settlePlayerMarket({
      ...base,
      marketId: "player-last-goalscorer",
      participation: { playerId: "player-7", appeared: true, started: true, minutesPlayed: 55, substitutedOffMinute: 55 },
      goals: [
        { id: "goal-1", playerId: "player-7", ownGoal: false, minute: 20, period: "first_half", sequence: 1 },
        { id: "goal-2", playerId: "player-8", ownGoal: false, minute: 78, period: "second_half", sequence: 2 },
      ],
    });
    expect(result).toMatchObject({ status: "void", reason: "selected_player_substituted_before_last_goal" });
  });

  it("uses the published integer threshold for player performance markets", () => {
    const result = settlePlayerMarket({
      ...base,
      marketId: "player-shots-on-target",
      threshold: 2,
      statisticsComplete: true,
      statistics: { shots_on_target: 2 },
    });
    expect(result).toMatchObject({ status: "won", observedValue: 2 });
  });

  it("does not infer zero when the official player statistic is missing", () => {
    const result = settlePlayerMarket({
      ...base,
      marketId: "player-passes-completed",
      threshold: 20,
      statisticsComplete: false,
      statistics: {},
    });
    expect(result).toMatchObject({ status: "pending", reason: "complete_official_selected_player_stat_missing" });
  });

  it("settles card markets from the selected player's own card events", () => {
    const result = settlePlayerMarket({
      ...base,
      marketId: "player-to-be-carded",
      cardsComplete: true,
      cards: [
        { id: "card-1", playerId: "player-8", kind: "yellow", minute: 20, period: "first_half", afterFinalWhistle: false },
        { id: "card-2", playerId: "player-7", kind: "direct_red", minute: 84, period: "second_half", afterFinalWhistle: false },
      ],
    });
    expect(result.status).toBe("won");
  });

  it("keeps missing official evidence pending instead of inventing a result", () => {
    const { evidence: _evidence, ...withoutEvidence } = base;
    const result = settlePlayerMarket(withoutEvidence);
    expect(result).toMatchObject({ status: "pending", reason: "official_player_settlement_evidence_missing" });
  });

  it("settles a player two-plus-goals threshold from that player's goal events only", () => {
    const result = settlePlayerMarket({
      ...base,
      marketId: "player-two-plus-goals",
      threshold: 2,
      goals: [
        { id: "g1", playerId: "player-7", ownGoal: false, minute: 12, period: "first_half", sequence: 1 },
        { id: "g2", playerId: "player-7", ownGoal: false, minute: 77, period: "second_half", sequence: 2 },
        { id: "g3", playerId: "player-8", ownGoal: false, minute: 88, period: "second_half", sequence: 3 },
      ],
    });
    expect(result).toMatchObject({ status: "won", observedValue: 2 });
  });


  it("settles foot-specific shots on target from official shot events", () => {
    const result = settlePlayerMarket({
      ...base,
      marketId: "player-right-foot-shot-on-target",
      shotsComplete: true,
      shots: [
        { id: "shot-1", playerId: "player-7", minute: 33, period: "first_half", onTarget: true, bodyPart: "right_foot", outsidePenaltyArea: false },
        { id: "shot-2", playerId: "player-8", minute: 60, period: "second_half", onTarget: true, bodyPart: "left_foot", outsidePenaltyArea: false },
      ],
    });
    expect(result.status).toBe("won");
  });

  it("settles player goals plus team win without requiring unrelated shot data", () => {
    const result = settlePlayerMarket({
      ...base,
      marketId: "player-goals-and-team-win-combo",
      threshold: 1,
      homeGoals: 2,
      awayGoals: 0,
      goals: [{ id: "g1", playerId: "player-7", ownGoal: false, minute: 40, period: "first_half", sequence: 1 }],
    });
    expect(result.status).toBe("won");
  });


  it("does not reuse player evidence from another match", () => {
    const result = settlePlayerMarket({
      ...base,
      evidence: { ...base.evidence!, matchId: "different-match" },
    });
    expect(result).toMatchObject({ status: "pending", reason: "official_player_settlement_evidence_missing" });
  });


  it("voids a first-goalscorer selection when the player entered after the first goal", () => {
    const result = settlePlayerMarket({
      ...base,
      marketId: "player-first-goalscorer",
      participation: { playerId: "player-7", appeared: true, started: false, minutesPlayed: 20, substitutedOnMinute: 30 },
      goals: [
        { id: "g1", playerId: "player-8", ownGoal: false, minute: 20, period: "first_half", sequence: 1 },
        { id: "g2", playerId: "player-7", ownGoal: false, minute: 75, period: "second_half", sequence: 2 },
      ],
    });
    expect(result).toMatchObject({ status: "void", reason: "selected_player_entered_after_scoring_event" });
  });

  it("allows a substitute to win the any-player-to-score market after entering", () => {
    const result = settlePlayerMarket({
      ...base,
      participation: { playerId: "player-7", appeared: true, started: false, minutesPlayed: 20, substitutedOnMinute: 70 },
      goals: [{ id: "g1", playerId: "player-7", ownGoal: false, minute: 82, period: "second_half", sequence: 1 }],
    });
    expect(result.status).toBe("won");
  });

  it("voids starting-XI-only player stat markets for substitutes", () => {
    const result = settlePlayerMarket({
      ...base,
      marketId: "player-shots-on-target",
      participation: { playerId: "player-7", appeared: true, started: false, minutesPlayed: 20, substitutedOnMinute: 70 },
      threshold: 1,
      statisticsComplete: true,
      statistics: { shots_on_target: 2 },
    });
    expect(result).toMatchObject({ status: "void", reason: "market_requires_starting_xi_player" });
  });


  it("settles a player scoring after missing their own penalty", () => {
    const result = settlePlayerMarket({
      ...base,
      marketId: "player-scores-after-missing-penalty",
      penaltiesComplete: true,
      penalties: [{
        id: "penalty-1", awardedToPlayerId: "player-7", goalkeeperId: "keeper-1",
        takenByPlayerId: "player-7", minute: 30, sequence: 1,
        period: "first_half", converted: false,
      }],
      goals: [{
        id: "goal-after-miss", playerId: "player-7", ownGoal: false,
        minute: 76, sequence: 2, period: "second_half",
      }],
    });
    expect(result).toMatchObject({ status: "won", reason: "player_scored_after_missing_penalty_checked" });
  });


  it("settles goalkeeper opponent-half touches from that goalkeeper's official touch events", () => {
    const result = settlePlayerMarket({
      ...base,
      marketId: "goalkeeper-opponent-half-touch",
      playerRole: "goalkeeper",
      touchesComplete: true,
      touches: [
        { id: "touch-1", playerId: "player-7", minute: 20, period: "first_half", fieldZone: "own_half" },
        { id: "touch-2", playerId: "player-7", minute: 85, period: "second_half", fieldZone: "opponent_half" },
      ],
    });
    expect(result.status).toBe("won");
  });


  it("settles three substitutions made in one official substitution sequence", () => {
    const result = settlePlayerMarket({
      ...base,
      marketId: "three-substitutions-same-time",
      playerId: "__match__",
      substitutionsComplete: true,
      substitutions: [{
        id: "sub-batch-1", teamId: "home", minute: 65, sequence: 8, phase: "during_play",
        playerOffIds: ["h1", "h2", "h3"], playerOnIds: ["h4", "h5", "h6"],
      }],
    });
    expect(result).toMatchObject({ status: "won", observedValue: 3 });
  });

  it("settles a substitution during the half-time interval", () => {
    const result = settlePlayerMarket({
      ...base,
      marketId: "halftime-substitution",
      playerId: "__match__",
      substitutionsComplete: true,
      substitutions: [{
        id: "sub-half-time", teamId: "away", minute: 45, sequence: 1, phase: "half_time",
        playerOffIds: ["a1"], playerOnIds: ["a2"],
      }],
    });
    expect(result.status).toBe("won");
  });

  it("settles when any player records at least two official assists", () => {
    const result = settlePlayerMarket({
      ...base,
      marketId: "any-player-two-plus-assists",
      playerId: "__match__",
      goalsComplete: true,
      goals: [
        { id: "g1", playerId: "scorer-1", ownGoal: false, minute: 20, period: "first_half", sequence: 1, assistedByPlayerId: "assist-king" },
        { id: "g2", playerId: "scorer-2", ownGoal: false, minute: 70, period: "second_half", sequence: 2, assistedByPlayerId: "assist-king" },
      ],
    });
    expect(result).toMatchObject({ status: "won", observedValue: 2 });
  });

  it("keeps substitution markets pending when official substitution feed is incomplete", () => {
    const result = settlePlayerMarket({
      ...base,
      marketId: "halftime-substitution",
      playerId: "__match__",
      substitutions: [],
      substitutionsComplete: false,
    });
    expect(result).toMatchObject({ status: "pending", reason: "complete_official_substitution_events_missing" });
  });


  it("settles player combo only when every published component condition passes", () => {
    const result = settlePlayerMarket({
      ...base,
      marketId: "player-combo",
      statisticsComplete: true,
      statistics: { shots: 3, shots_on_target: 2, fouls_committed: 1 },
      comboConditions: [
        { metric: "shots", minimum: 2 },
        { metric: "shots_on_target", minimum: 1 },
        { metric: "fouls_committed", minimum: 1 },
      ],
    });
    expect(result).toMatchObject({ status: "won", observedValue: 3 });
  });

  it("does not settle a player combo when one published condition fails", () => {
    const result = settlePlayerMarket({
      ...base,
      marketId: "player-combo",
      statisticsComplete: true,
      statistics: { shots: 3, shots_on_target: 0 },
      comboConditions: [
        { metric: "shots", minimum: 2 },
        { metric: "shots_on_target", minimum: 1 },
      ],
    });
    expect(result).toMatchObject({ status: "lost", observedValue: 1 });
  });

  it("settles a source-defined player special action only for the exact action code", () => {
    const result = settlePlayerMarket({
      ...base,
      marketId: "player-special-action",
      expectedSpecialActionCode: "clearance_block",
      threshold: 2,
      specialAction: {
        matchId: "match-player-1", playerId: "player-7", actionCode: "clearance_block",
        count: 2, sourceId: "official-match-feed", evidenceId: "special-action-1",
      },
    });
    expect(result.status).toBe("won");
  });

  it("keeps special-action settlement pending when the provider action code does not match", () => {
    const result = settlePlayerMarket({
      ...base,
      marketId: "player-special-action",
      expectedSpecialActionCode: "clearance_block",
      threshold: 1,
      specialAction: {
        matchId: "match-player-1", playerId: "player-7", actionCode: "interception",
        count: 4, sourceId: "official-match-feed", evidenceId: "special-action-2",
      },
    });
    expect(result).toMatchObject({ status: "pending", reason: "official_player_special_action_code_or_observation_missing" });
  });


  it("settles when both opposing goalkeepers face penalties, including shootout kicks", () => {
    const result = settlePlayerMarket({
      ...base,
      marketId: "goalkeepers-face-penalty",
      homeGoalkeeperId: "keeper-home",
      awayGoalkeeperId: "keeper-away",
      penaltiesComplete: true,
      penalties: [
        {
          id: "penalty-home", awardedToPlayerId: "attacker-away", goalkeeperId: "keeper-home",
          takenByPlayerId: "attacker-away", minute: 120, sequence: 1, period: "penalty_shootout", converted: true,
        },
        {
          id: "penalty-shootout-away", awardedToPlayerId: "attacker-home", goalkeeperId: "keeper-away",
          takenByPlayerId: "attacker-home", minute: 120, sequence: 2, period: "penalty_shootout", converted: false,
        },
      ],
    });
    expect(result).toMatchObject({ status: "won", observedValue: 2 });
  });

  it("does not settle goalkeeper penalty market from only one goalkeeper facing a kick", () => {
    const result = settlePlayerMarket({
      ...base,
      marketId: "goalkeepers-face-penalty",
      homeGoalkeeperId: "keeper-home",
      awayGoalkeeperId: "keeper-away",
      penaltiesComplete: true,
      penalties: [{
        id: "penalty-home", awardedToPlayerId: "attacker-away", goalkeeperId: "keeper-home",
        takenByPlayerId: "attacker-away", minute: 90, sequence: 1, period: "second_half", converted: true,
      }],
    });
    expect(result).toMatchObject({ status: "lost", observedValue: 0 });
  });


  it("settles only a direct red card, not a second-yellow dismissal, for the match-level event market", () => {
    const direct = settlePlayerMarket({
      ...base,
      marketId: "direct-red-card",
      playerId: "__match__",
      cardsComplete: true,
      cards: [{ id: "red-1", playerId: "player-9", kind: "direct_red", minute: 55, period: "second_half", afterFinalWhistle: false }],
    });
    const secondYellow = settlePlayerMarket({
      ...base,
      marketId: "direct-red-card",
      playerId: "__match__",
      cardsComplete: true,
      cards: [{ id: "red-2", playerId: "player-9", kind: "second_yellow_red", minute: 55, period: "second_half", afterFinalWhistle: false }],
    });
    expect(direct.status).toBe("won");
    expect(secondYellow.status).toBe("lost");
  });

  it("does not settle goalkeeper saves for a confirmed outfield player", () => {
    const result = settlePlayerMarket({
      ...base,
      marketId: "player-goalkeeper-saves",
      playerRole: "outfield",
      statisticsComplete: true,
      statistics: { goalkeeper_saves: 3 },
      threshold: 2,
    });
    expect(result).toMatchObject({ status: "void", reason: "selected_player_is_not_a_goalkeeper" });
  });


  it("allows a confirmed substitute in a live player-card market", () => {
    const result = settlePlayerMarket({
      ...base,
      marketId: "player-to-be-carded",
      marketPhase: "live",
      participation: { playerId: "player-7", appeared: true, started: false, minutesPlayed: 25, substitutedOnMinute: 65 },
      cardsComplete: true,
      cards: [{ id: "live-sub-card", playerId: "player-7", kind: "yellow", minute: 82, period: "second_half", afterFinalWhistle: false }],
    });
    expect(result.status).toBe("won");
  });

  it("voids a substitute in the same pre-match player-card market", () => {
    const result = settlePlayerMarket({
      ...base,
      marketId: "player-to-be-carded",
      marketPhase: "pre_match",
      participation: { playerId: "player-7", appeared: true, started: false, minutesPlayed: 25, substitutedOnMinute: 65 },
      cardsComplete: true,
      cards: [{ id: "pre-match-sub-card", playerId: "player-7", kind: "yellow", minute: 82, period: "second_half", afterFinalWhistle: false }],
    });
    expect(result).toMatchObject({ status: "void", reason: "market_requires_starting_xi_player" });
  });


  it("settles penalty-occurs only for penalties taken in regulation time", () => {
    const regulation = settlePlayerMarket({
      ...base,
      marketId: "penalty-occurs",
      playerId: "__match__",
      penaltiesComplete: true,
      penalties: [{
        id: "reg-penalty", awardedToPlayerId: "attacker-1", goalkeeperId: "keeper-1",
        takenByPlayerId: "attacker-1", minute: 42, sequence: 1, period: "first_half", converted: false,
      }],
    });
    const extraTimeOnly = settlePlayerMarket({
      ...base,
      marketId: "penalty-occurs",
      playerId: "__match__",
      penaltiesComplete: true,
      penalties: [{
        id: "extra-penalty", awardedToPlayerId: "attacker-1", goalkeeperId: "keeper-1",
        takenByPlayerId: "attacker-1", minute: 105, sequence: 1, period: "extra_time", converted: true,
      }],
    });
    expect(regulation).toMatchObject({ status: "won", observedValue: 1 });
    expect(extraTimeOnly).toMatchObject({ status: "lost", observedValue: 0 });
  });

  it("keeps penalty-occurs pending when the official penalty feed is incomplete", () => {
    const result = settlePlayerMarket({
      ...base,
      marketId: "penalty-occurs",
      playerId: "__match__",
      penalties: [],
      penaltiesComplete: false,
    });
    expect(result).toMatchObject({ status: "pending", reason: "complete_official_penalty_events_missing" });
  });


  it("does not count a regulation penalty as a goalkeeper shootout encounter", () => {
    const result = settlePlayerMarket({
      ...base,
      marketId: "goalkeepers-face-penalty",
      playerId: "__match__",
      homeGoalkeeperId: "keeper-home",
      awayGoalkeeperId: "keeper-away",
      penaltiesComplete: true,
      penalties: [
        {
          id: "reg-penalty-home", awardedToPlayerId: "attacker-away", goalkeeperId: "keeper-home",
          takenByPlayerId: "attacker-away", minute: 90, sequence: 1, period: "second_half", converted: true,
        },
        {
          id: "shootout-penalty-away", awardedToPlayerId: "attacker-home", goalkeeperId: "keeper-away",
          takenByPlayerId: "attacker-home", minute: 120, sequence: 2, period: "penalty_shootout", converted: false,
        },
      ],
    });
    expect(result).toMatchObject({ status: "lost", observedValue: 1 });
  });


  it("excludes extra-time direct reds from the 90-minute direct-red market", () => {
    const result = settlePlayerMarket({
      ...base,
      marketId: "direct-red-card",
      playerId: "__match__",
      cardsComplete: true,
      cards: [{ id: "extra-red", playerId: "player-9", kind: "direct_red", minute: 105, period: "extra_time", afterFinalWhistle: false }],
    });
    expect(result).toMatchObject({ status: "lost", observedValue: 0 });
  });

});
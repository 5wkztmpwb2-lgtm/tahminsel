import { describe, expect, it } from "vitest";
import {
  reconcileGoalEventFeeds,
  settleVerifiedFirstOrLastGoalTeam,
  settleVerifiedFirstOrLastGoalTeamAndPeriod,
  settleVerifiedTeamGoalsOverUnder,
  settleVerifiedBothHalvesGoalsOverUnder,
  settleVerifiedTeamToScore,
  settleVerifiedTeamCleanSheet,
  settleVerifiedTeamHalfGoalPattern,
  settleVerifiedTeamGoalBand,
  settleVerifiedTeamScoresBothHalves,
  settleVerifiedGoalInAddedTime,
  settleVerifiedGoalInMinuteRange
} from "../src/domain/bets/index.js";
import type { GoalEventFeed } from "../src/domain/bets/index.js";

const homeGoal = { goalId: "g1", scoringSide: "home" as const, matchMinute: 12, period: "first_half" as const, sequence: 1 };
const awayGoal = { goalId: "g2", scoringSide: "away" as const, matchMinute: 75, period: "second_half" as const, sequence: 2 };
const official: GoalEventFeed = {
  sourceId: "official-feed", matchId: "m-1", authority: "official",
  completeness: "complete", fetchedAt: "2026-12-04T00:00:00Z", events: [homeGoal, awayGoal]
};
const accepted = reconcileGoalEventFeeds("m-1", [official]);

describe("verified goal settlement gate", () => {
  it("settles first and last scorer markets only after official reconciliation", () => {
    expect(settleVerifiedFirstOrLastGoalTeam(accepted, "first", "home")).toMatchObject({ status: "settled", outcome: "win", sourceIds: ["official-feed"] });
    expect(settleVerifiedFirstOrLastGoalTeam(accepted, "last", "away").outcome).toBe("win");
  });

  it("settles scorer plus half and team-goal totals from the same verified event set", () => {
    expect(settleVerifiedFirstOrLastGoalTeamAndPeriod(accepted, "first", "home-first_half").outcome).toBe("win");
    expect(settleVerifiedFirstOrLastGoalTeamAndPeriod(accepted, "last", "away-second_half").outcome).toBe("win");
    expect(settleVerifiedTeamGoalsOverUnder(accepted, "home", "first_half", 0.5, "over").outcome).toBe("win");
    expect(settleVerifiedTeamGoalsOverUnder(accepted, "away", "first_half", 0.5, "over").outcome).toBe("loss");
    expect(settleVerifiedTeamGoalsOverUnder(accepted, "home", "full_time", 0.5, "over").outcome).toBe("win");
    expect(settleVerifiedTeamGoalsOverUnder(accepted, "away", "full_time", 0.5, "under").outcome).toBe("loss");
    expect(settleVerifiedTeamToScore(accepted, "away", "second_half", "yes").outcome).toBe("win");
    expect(settleVerifiedBothHalvesGoalsOverUnder(accepted,0.5,0.5,"over","yes")).toMatchObject({status:"settled",outcome:"win",sourceIds:["official-feed"]});
    expect(settleVerifiedBothHalvesGoalsOverUnder(accepted,0.5,0.5,"over","no").outcome).toBe("loss");
    expect(settleVerifiedBothHalvesGoalsOverUnder(accepted,1.5,0.5,"over","no").outcome).toBe("win");
    expect(settleVerifiedBothHalvesGoalsOverUnder(accepted,0.5,0.5,"under","no").outcome).toBe("win");
    expect(settleVerifiedBothHalvesGoalsOverUnder(accepted,1.75,0.5,"over","yes")).toMatchObject({status:"blocked",cause:"invalid"});
  });

  it("settles full-time clean sheets from the opponent's verified scoring events",()=>{
    expect(settleVerifiedTeamCleanSheet(accepted,"home","full_time","no")).toMatchObject({
      status:"settled",outcome:"win",sourceIds:["official-feed"],
    });
    expect(settleVerifiedTeamCleanSheet(accepted,"away","full_time","no").outcome).toBe("win");
    expect(settleVerifiedTeamCleanSheet(accepted,"home","full_time","yes").outcome).toBe("loss");
    expect(settleVerifiedTeamCleanSheet(accepted,"away","full_time","yes").outcome).toBe("loss");
    expect(settleVerifiedTeamCleanSheet(accepted,"home","first_half","yes")).toMatchObject({status:"settled",outcome:"win"});
    expect(settleVerifiedTeamCleanSheet(accepted,"away","first_half","yes")).toMatchObject({status:"settled",outcome:"loss"});
    expect(settleVerifiedTeamCleanSheet(accepted,"home","second_half","no")).toMatchObject({status:"settled",outcome:"win"});
    expect(settleVerifiedTeamCleanSheet(accepted,"away","second_half","yes")).toMatchObject({status:"settled",outcome:"win"});
  });


  it("settles team scored/conceded half patterns and exact goal bands from accepted official events", () => {
    expect(settleVerifiedTeamHalfGoalPattern(accepted,"home","scored","yes_no")).toMatchObject({status:"settled",outcome:"win"});
    expect(settleVerifiedTeamHalfGoalPattern(accepted,"away","scored","no_yes")).toMatchObject({status:"settled",outcome:"win"});
    expect(settleVerifiedTeamHalfGoalPattern(accepted,"home","conceded","no_yes")).toMatchObject({status:"settled",outcome:"win"});
    expect(settleVerifiedTeamHalfGoalPattern(accepted,"away","conceded","yes_no")).toMatchObject({status:"settled",outcome:"win"});
    expect(settleVerifiedTeamGoalBand(accepted,"home","first_half","1")).toMatchObject({status:"settled",outcome:"win"});
    expect(settleVerifiedTeamGoalBand(accepted,"away","first_half","0")).toMatchObject({status:"settled",outcome:"win"});
    expect(settleVerifiedTeamGoalBand(accepted,"home","full_time","1")).toMatchObject({status:"settled",outcome:"win"});
    expect(settleVerifiedTeamGoalBand(accepted,"away","full_time","1")).toMatchObject({status:"settled",outcome:"win"});
    const fourHomeGoals: GoalEventFeed = {
      ...official,
      events: [1,2,3,4].map((n)=>({
        goalId:`home-${n}`,scoringSide:"home" as const,matchMinute:n*10,
        period:"first_half" as const,sequence:n
      }))
    };
    const fourGoalResult = reconcileGoalEventFeeds("m-1",[fourHomeGoals]);
    expect(settleVerifiedTeamGoalBand(fourGoalResult,"home","first_half","4_plus")).toMatchObject({status:"settled",outcome:"win"});
    expect(settleVerifiedTeamGoalBand(fourGoalResult,"home","first_half","3")).toMatchObject({status:"settled",outcome:"loss"});
    const noGoalResult = reconcileGoalEventFeeds("m-1",[{...official,events:[]}]);
    expect(settleVerifiedTeamHalfGoalPattern(noGoalResult,"home","scored","no_no")).toMatchObject({status:"settled",outcome:"win"});
    expect(settleVerifiedTeamHalfGoalPattern(noGoalResult,"away","conceded","no_no")).toMatchObject({status:"settled",outcome:"win"});
  });

  it("settles the verified team-scores-both-halves yes/no market from each half independently", () => {
    expect(settleVerifiedTeamScoresBothHalves(accepted,"home","no")).toMatchObject({status:"settled",outcome:"win"});
    expect(settleVerifiedTeamScoresBothHalves(accepted,"home","yes")).toMatchObject({status:"settled",outcome:"loss"});
    const bothHalves: GoalEventFeed = {
      ...official,
      events: [
        homeGoal,
        {...awayGoal,goalId:"g3",scoringSide:"home" as const,matchMinute:80,sequence:3}
      ]
    };
    const bothAccepted = reconcileGoalEventFeeds("m-1",[bothHalves]);
    expect(settleVerifiedTeamScoresBothHalves(bothAccepted,"home","yes")).toMatchObject({status:"settled",outcome:"win"});
    expect(settleVerifiedTeamScoresBothHalves(bothAccepted,"home","no")).toMatchObject({status:"settled",outcome:"loss"});
    expect(settleVerifiedTeamScoresBothHalves(accepted,"home","maybe" as never)).toMatchObject({status:"blocked",cause:"invalid"});
  });

  it("settles bulletin-provided goal-minute intervals including the 00:00 start boundary",()=>{
    expect(settleVerifiedGoalInMinuteRange(accepted,0,5)).toMatchObject({status:"settled",outcome:"loss"});
    expect(settleVerifiedGoalInMinuteRange(accepted,0,15)).toMatchObject({status:"settled",outcome:"win"});
    expect(settleVerifiedGoalInMinuteRange(accepted,60,90)).toMatchObject({status:"settled",outcome:"win"});
    expect(settleVerifiedGoalInMinuteRange(accepted,16,30)).toMatchObject({status:"settled",outcome:"loss"});
    expect(settleVerifiedGoalInMinuteRange(accepted,0,91)).toMatchObject({status:"blocked",cause:"invalid"});
  });

  it("settles first- and second-half stoppage-time goals only from explicit 45+N and 90+N events", () => {
    expect(settleVerifiedGoalInAddedTime(accepted,"first_half","no")).toMatchObject({status:"settled",outcome:"win"});
    expect(settleVerifiedGoalInAddedTime(accepted,"second_half","no")).toMatchObject({status:"settled",outcome:"win"});
    const addedTimeFeed: GoalEventFeed = {
      ...official,
      events: [
        {...homeGoal,goalId:"added-first",matchMinute:45,addedTime:2,sequence:1},
        {...awayGoal,goalId:"added-second",matchMinute:90,addedTime:3,sequence:2}
      ]
    };
    const addedTimeAccepted = reconcileGoalEventFeeds("m-1",[addedTimeFeed]);
    expect(settleVerifiedGoalInAddedTime(addedTimeAccepted,"first_half","yes")).toMatchObject({status:"settled",outcome:"win"});
    expect(settleVerifiedGoalInAddedTime(addedTimeAccepted,"second_half","yes")).toMatchObject({status:"settled",outcome:"win"});
    expect(settleVerifiedGoalInAddedTime(addedTimeAccepted,"first_half","no")).toMatchObject({status:"settled",outcome:"loss"});
  });

  it("settles inclusive goal-minute ranges for both yes and no selections",()=>{
    expect(settleVerifiedGoalInMinuteRange(accepted,10,15,"yes")).toMatchObject({status:"settled",outcome:"win"});
    expect(settleVerifiedGoalInMinuteRange(accepted,10,15,"no")).toMatchObject({status:"settled",outcome:"loss"});
    expect(settleVerifiedGoalInMinuteRange(accepted,20,30,"yes")).toMatchObject({status:"settled",outcome:"loss"});
    expect(settleVerifiedGoalInMinuteRange(accepted,20,30,"no")).toMatchObject({status:"settled",outcome:"win"});
    expect(settleVerifiedGoalInMinuteRange(accepted,0,90,"yes")).toMatchObject({status:"settled",outcome:"win"});
  });

  it("blocks unknown, conflicted and invalid source results before settlement", () => {
    const unknown = reconcileGoalEventFeeds("m-1", []);
    const conflicted = reconcileGoalEventFeeds("m-1", [official, {
      ...official, sourceId: "other-source", authority: "secondary" as const,
      events: [{ ...homeGoal, scoringSide: "away" as const }, awayGoal]
    }]);
    const invalid = reconcileGoalEventFeeds("m-1", [{ ...official, matchId: "wrong-match" }]);
    for (const blocked of [unknown, conflicted, invalid]) {
      expect(settleVerifiedFirstOrLastGoalTeam(blocked, "first", "home").status).toBe("blocked");
      expect(settleVerifiedTeamGoalsOverUnder(blocked, "home", "full_time", 0.5, "over").status).toBe("blocked");
      expect(settleVerifiedTeamToScore(blocked, "away", "full_time", "yes").status).toBe("blocked");
      expect(settleVerifiedTeamCleanSheet(blocked, "home", "full_time", "yes").status).toBe("blocked");
      expect(settleVerifiedBothHalvesGoalsOverUnder(blocked,0.5,0.5,"over","yes").status).toBe("blocked");
      expect(settleVerifiedTeamHalfGoalPattern(blocked, "home", "scored", "yes_yes").status).toBe("blocked");
      expect(settleVerifiedTeamGoalBand(blocked, "home", "first_half", "1").status).toBe("blocked");
      expect(settleVerifiedGoalInAddedTime(blocked,"first_half","yes").status).toBe("blocked");
      expect(settleVerifiedGoalInMinuteRange(blocked,10,15,"yes").status).toBe("blocked");
      expect(settleVerifiedGoalInMinuteRange(blocked,0,5).status).toBe("blocked");
      expect(settleVerifiedTeamScoresBothHalves(blocked, "home", "yes").status).toBe("blocked");
      expect(settleVerifiedTeamHalfGoalPattern(blocked,"home","scored","yes_no").status).toBe("blocked");
      expect(settleVerifiedTeamGoalBand(blocked,"home","first_half","1").status).toBe("blocked");
    }
  });

  it("carries source identity and confidence into every settled result", () => {
    const second = { ...official, sourceId: "official-feed-2", events: [awayGoal, homeGoal] };
    const multi = reconcileGoalEventFeeds("m-1", [official, second]);
    expect(settleVerifiedFirstOrLastGoalTeam(multi, "first", "home")).toMatchObject({
      status: "settled", confidence: "multi_source_agreement", sourceIds: ["official-feed", "official-feed-2"]
    });
  });
});

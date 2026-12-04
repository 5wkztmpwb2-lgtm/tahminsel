import {describe,expect,it} from "vitest";
import {reconcilePlayerObservationsForAnalysis} from "../src/domain/bets/player-observation-reconciliation.js";
import type {BsdPlayerStatObservation} from "../src/domain/bets/bsd-player-stat-adapter.js";

const base:BsdPlayerStatObservation={
  sourceId:"bsd-primary",
  matchId:"match-22",
  playerId:"501",
  metric:"shots",
  definitionId:"bsd-player-shots-v1",
  fetchedAt:"2026-12-04T18:00:00Z",
  fullTimeCount:4,
  minutesPlayed:90,
  periodScope:"full_time_only",
  authority:"secondary",
  completeness:"incomplete"
};
const expected={matchId:"match-22",playerId:"501",metric:"shots" as const,definitionId:"bsd-player-shots-v1"};

describe("player observation reconciliation",()=>{
  it("accepts a single BSD observation for analysis only",()=>{
    const result=reconcilePlayerObservationsForAnalysis(expected,[base]);
    expect(result).toMatchObject({
      status:"accepted_for_analysis",
      fullTimeCount:4,
      minutesPlayed:90,
      settlementEligible:false,
      confidence:"single_secondary_source"
    });
  });

  it("accepts matching secondary observations without promoting settlement authority",()=>{
    const result=reconcilePlayerObservationsForAnalysis(expected,[
      base,{...base,sourceId:"bsd-secondary"}
    ]);
    expect(result).toMatchObject({
      status:"accepted_for_analysis",
      sourceIds:["bsd-primary","bsd-secondary"],
      confidence:"multi_source_agreement",
      settlementEligible:false
    });
  });

  it("withholds conflicting observations",()=>{
    const result=reconcilePlayerObservationsForAnalysis(expected,[
      base,{...base,sourceId:"bsd-secondary",fullTimeCount:5}
    ]);
    expect(result.status).toBe("conflicted");
  });

  it("blocks mismatched player, metric, definition and duplicate source",()=>{
    expect(reconcilePlayerObservationsForAnalysis(expected,[{...base,playerId:"999"}]).status).toBe("invalid");
    expect(reconcilePlayerObservationsForAnalysis(expected,[{...base,metric:"assists"}]).status).toBe("invalid");
    expect(reconcilePlayerObservationsForAnalysis(expected,[{...base,definitionId:"other"}]).status).toBe("invalid");
    expect(reconcilePlayerObservationsForAnalysis(expected,[base,base]).status).toBe("invalid");
  });

  it("does not accept official/incomplete-period claims from the BSD observation channel",()=>{
    const forgedOfficial = {...base, authority:"official"} as unknown as BsdPlayerStatObservation;
    expect(reconcilePlayerObservationsForAnalysis(expected,[forgedOfficial]).status).toBe("invalid");
    expect(reconcilePlayerObservationsForAnalysis(expected,[{...base,periodScope:"first_half_only" as "full_time_only"}]).status).toBe("invalid");
  });
});

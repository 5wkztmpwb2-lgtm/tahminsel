import {describe,expect,it} from "vitest";
import {decidePlayerMarketAssessment} from "../src/domain/bets/player-market-assessment.js";

const base={
  operator:"iddaa" as const,
  productScope:"confirmed_documented_football_player_market" as const,
  phase:"pre_match" as const,
  marketKind:"standard" as const,
  matchState:"scheduled" as const,
  participation:"starting_lineup" as const
};

describe("combined player-market assessment gate",()=>{
  it("allows a documented market only when participation is also valid",()=>{
    const result=decidePlayerMarketAssessment({...base,market:"player_assist"});
    expect(result.status).toBe("eligible");
    expect(result.timeWindow).toMatchObject({
      status:"documented",
      scope:"regulation_plus_extra_time_120",
      includesPenaltyShootout:false
    });
    expect(result.eligibility.status).toBe("eligible");
  });

  it("blocks an otherwise eligible player when the exact live market period is undocumented",()=>{
    const result=decidePlayerMarketAssessment({
      ...base,
      phase:"live",
      matchState:"in_progress",
      market:"player_passes"
    });
    expect(result.status).toBe("blocked");
    expect(result.eligibility.status).toBe("eligible");
    expect(result.timeWindow.status).toBe("unknown");
  });

  it("allows a documented Bilyoner live market with its 90-minute scope",()=>{
    const result=decidePlayerMarketAssessment({
      ...base,
      operator:"bilyoner",
      phase:"live",
      matchState:"in_progress",
      market:"player_passes"
    });
    expect(result.status).toBe("eligible");
    expect(result.timeWindow).toMatchObject({
      status:"documented",
      scope:"regulation_90",
      includesExtraTime:false,
      includesPenaltyShootout:false
    });
  });

  it("keeps unverified operators blocked even if participation data looks valid",()=>{
    const result=decidePlayerMarketAssessment({
      ...base,
      operator:"nesine",
      market:"player_goal"
    });
    expect(result.status).toBe("blocked");
    expect(result.timeWindow.status).toBe("unknown");
  });

  it("preserves pending and void participation decisions for documented markets",()=>{
    const pending=decidePlayerMarketAssessment({
      ...base,
      participation:"unknown",
      market:"player_goal"
    });
    expect(pending.status).toBe("pending");

    const voided=decidePlayerMarketAssessment({
      ...base,
      participation:"not_appeared",
      market:"player_goal"
    });
    expect(voided.status).toBe("void_at_1_00");
  });
});

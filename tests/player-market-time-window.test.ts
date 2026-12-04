import {describe,expect,it} from "vitest";
import {decidePlayerMarketTimeWindow} from "../src/domain/bets/player-market-time-window.js";

describe("operator- and market-specific player-market time windows",()=>{
  it("keeps iddaa scorer markets within 90 minutes",()=>{
    const result=decidePlayerMarketTimeWindow({operator:"iddaa",phase:"pre_match",market:"first_goal_scorer"});
    expect(result).toMatchObject({status:"documented",scope:"regulation_90",includesStoppageTime:true,includesExtraTime:false,includesPenaltyShootout:false});
  });
  it("includes extra time for documented iddaa pre-match player specials",()=>{
    const result=decidePlayerMarketTimeWindow({operator:"iddaa",phase:"pre_match",market:"player_assist"});
    expect(result).toMatchObject({status:"documented",scope:"regulation_plus_extra_time_120",includesExtraTime:true,includesPenaltyShootout:false});
  });
  it("uses 90 minutes for iddaa live assists and cards",()=>{
    expect(decidePlayerMarketTimeWindow({operator:"iddaa",phase:"live",market:"player_assist"})).toMatchObject({status:"documented",scope:"regulation_90"});
    expect(decidePlayerMarketTimeWindow({operator:"iddaa",phase:"live",market:"player_card"})).toMatchObject({status:"documented",scope:"regulation_90"});
  });
  it("does not assume an undocumented iddaa live market window",()=>{
    expect(decidePlayerMarketTimeWindow({operator:"iddaa",phase:"live",market:"player_passes"}).status).toBe("unknown");
  });
  it("distinguishes Bilyoner scorer markets from its 120-minute special markets",()=>{
    expect(decidePlayerMarketTimeWindow({operator:"bilyoner",phase:"pre_match",market:"player_goal"})).toMatchObject({status:"documented",scope:"regulation_90"});
    expect(decidePlayerMarketTimeWindow({operator:"bilyoner",phase:"pre_match",market:"player_hat_trick"})).toMatchObject({status:"documented",scope:"regulation_plus_extra_time_120"});
  });
  it("uses 90 minutes for documented Bilyoner live player markets",()=>{
    expect(decidePlayerMarketTimeWindow({operator:"bilyoner",phase:"live",market:"player_card"})).toMatchObject({status:"documented",scope:"regulation_90"});
    expect(decidePlayerMarketTimeWindow({operator:"bilyoner",phase:"live",market:"player_passes"})).toMatchObject({status:"documented",scope:"regulation_90"});
  });
  it("keeps unsupported operators and undocumented market combinations unknown",()=>{
    expect(decidePlayerMarketTimeWindow({operator:"nesine",phase:"pre_match",market:"player_goal"}).status).toBe("unknown");
    expect(decidePlayerMarketTimeWindow({operator:"bilyoner",phase:"live",market:"player_goal_and_assist"}).status).toBe("unknown");
    expect(decidePlayerMarketTimeWindow({operator:"misli",phase:"live",market:"player_special"}).status).toBe("unknown");
  });
});

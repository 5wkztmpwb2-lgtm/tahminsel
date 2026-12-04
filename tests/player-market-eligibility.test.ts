import {describe,expect,it} from "vitest";
import {decidePlayerMarketEligibility} from "../src/domain/bets/player-market-eligibility.js";

const base={
 operator:"iddaa" as const,
 productScope:"confirmed_documented_football_player_market" as const,
 phase:"pre_match" as const,
 marketKind:"standard" as const,
 matchState:"scheduled" as const,
 participation:"unknown" as const
};

describe("documented football player-market eligibility",()=>{
 it("blocks unverified operator and product scopes",()=>{
  expect(decidePlayerMarketEligibility({...base,operator:"misli"}).status).toBe("blocked");
  expect(decidePlayerMarketEligibility({...base,productScope:"unknown"}).status).toBe("blocked");
 });
 it("requires a confirmed starting XI for ordinary pre-match player markets",()=>{
  expect(decidePlayerMarketEligibility({...base,participation:"starting_lineup"}).status).toBe("eligible");
  expect(decidePlayerMarketEligibility({...base,participation:"substitute_played"}).status).toBe("void_at_1_00");
  expect(decidePlayerMarketEligibility({...base,participation:"unknown"}).status).toBe("pending");
 });
 it("does not apply a blanket starting-XI rule to first- and last-goal scorer markets",()=>{
  expect(decidePlayerMarketEligibility({...base,marketKind:"first_goal_scorer",participation:"substitute_played"}).status).toBe("pending");
  expect(decidePlayerMarketEligibility({...base,marketKind:"last_goal_scorer",participation:"not_appeared"}).status).toBe("pending");
 });
 it("allows a live substitute after participation is confirmed",()=>{
  expect(decidePlayerMarketEligibility({...base,phase:"live",matchState:"in_progress",participation:"substitute_played"}).status).toBe("eligible");
  expect(decidePlayerMarketEligibility({...base,operator:"bilyoner",phase:"live",marketKind:"special",matchState:"in_progress",participation:"substitute_played"}).status).toBe("eligible");
 });
 it("keeps live markets pending until a non-starting player appears",()=>{
  expect(decidePlayerMarketEligibility({...base,phase:"live",matchState:"in_progress",participation:"not_appeared"}).status).toBe("pending");
  expect(decidePlayerMarketEligibility({...base,phase:"live",matchState:"completed",participation:"not_appeared"}).status).toBe("void_at_1_00");
 });
 it("uses first-goal chronology for first-goal scorer markets",()=>{
  expect(decidePlayerMarketEligibility({...base,phase:"live",marketKind:"first_goal_scorer",matchState:"in_progress",participation:"substitute_played",participatedAtFirstGoal:true}).status).toBe("eligible");
  expect(decidePlayerMarketEligibility({...base,phase:"live",marketKind:"first_goal_scorer",matchState:"in_progress",participation:"substitute_played",participatedAtFirstGoal:false}).status).toBe("void_at_1_00");
  expect(decidePlayerMarketEligibility({...base,marketKind:"first_goal_scorer",matchState:"completed",participation:"substitute_played"}).status).toBe("blocked");
 });
 it("requires the player to be on the field for the last goal",()=>{
  expect(decidePlayerMarketEligibility({...base,phase:"live",marketKind:"last_goal_scorer",matchState:"in_progress",participation:"substitute_played",currentlyOnField:true}).status).toBe("eligible");
  expect(decidePlayerMarketEligibility({...base,phase:"live",marketKind:"last_goal_scorer",matchState:"in_progress",participation:"substitute_played",currentlyOnField:false}).status).toBe("void_at_1_00");
  expect(decidePlayerMarketEligibility({...base,phase:"live",marketKind:"last_goal_scorer",matchState:"completed",participation:"starting_lineup",onFieldAtLastGoal:false}).status).toBe("void_at_1_00");
  expect(decidePlayerMarketEligibility({...base,phase:"live",marketKind:"last_goal_scorer",matchState:"completed",participation:"starting_lineup",onFieldAtLastGoal:true}).status).toBe("eligible");
 });
 it("blocks unknown live participation and unsupported pre-match assessment after completion",()=>{
  expect(decidePlayerMarketEligibility({...base,phase:"live",matchState:"in_progress",participation:"unknown"}).status).toBe("blocked");
  expect(decidePlayerMarketEligibility({...base,matchState:"completed",participation:"starting_lineup"}).status).toBe("blocked");
 });
});

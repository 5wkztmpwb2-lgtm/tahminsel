import {describe,expect,it} from "vitest";
import {FIRST_HALF_RESULT_AND_BTTS,HALF_TIME_FULL_TIME_MARKET,INITIAL_MARKET_CATALOG} from "../src/domain/bets/index.js";
describe("canonical betting vocabulary",()=>{
 it("contains all nine HFT outcomes",()=>expect(HALF_TIME_FULL_TIME_MARKET.selections.map(x=>x.id)).toEqual(["1-1","1-X","1-2","X-1","X-X","X-2","2-1","2-X","2-2"]));
 it("keeps first-half result + first-half BTTS separate with six outcomes",()=>expect(FIRST_HALF_RESULT_AND_BTTS.selections).toHaveLength(6));
 it("covers documented major match and statistics families",()=>{
  const families=new Set(INITIAL_MARKET_CATALOG.map(x=>x.family));
  for(const family of ["match_result","half_time_full_time","half_result_and_btts","both_teams_to_score","goals","half_goals","other_score","corners","cards","offsides","shots","throw_ins","fouls","passes","possession","goalkeeper_saves","var","goal_method","odd_even","team_stats"]) expect(families.has(family as never)).toBe(true);
 });
 it("defines separate home and away team both-halves scoring markets",()=>{
  expect(INITIAL_MARKET_CATALOG.find(x=>x.id==="home-team-scores-both-halves")?.selections.map(x=>x.id)).toEqual(["yes","no"]);
  expect(INITIAL_MARKET_CATALOG.find(x=>x.id==="away-team-scores-both-halves")?.selections.map(x=>x.id)).toEqual(["yes","no"]);
 });
 it("preserves four distinct first-half and second-half BTTS outcomes",()=>expect(INITIAL_MARKET_CATALOG.find(x=>x.id==="first-second-half-btts-combination")?.selections.map(x=>x.id)).toEqual(["no-no","yes-no","yes-yes","no-yes"]));
 it("verifies only HFT semantics backed by official operator sources",()=>{expect(HALF_TIME_FULL_TIME_MARKET.verification).toBe("verified");expect(HALF_TIME_FULL_TIME_MARKET.selections.every(x=>x.verification==="verified" && x.evidence.length>=2)).toBe(true);for(const m of INITIAL_MARKET_CATALOG.filter(x=>!["half-time-full-time","first-half-result-and-btts"].includes(x.id))){expect(m.verification).toBe("unverified");for(const s of m.selections)expect(s.verification).toBe("unverified");} expect(FIRST_HALF_RESULT_AND_BTTS.verification).toBe("verified"); expect(FIRST_HALF_RESULT_AND_BTTS.selections.every(s=>s.verification==="verified" && s.evidence.some(e=>e.bookmaker==="iddaa" && e.sourceUrl.includes("ilk-yari-sonucu-ve-karsilikli-gol")))).toBe(true);});
 it("uses the six defined first-half result + BTTS outcomes without an unresolved duplicate",()=>{
  expect(FIRST_HALF_RESULT_AND_BTTS.selections.map(x=>x.id)).toEqual(["1-yes","1-no","X-yes","X-no","2-yes","2-no"]);
  expect(INITIAL_MARKET_CATALOG.some(x=>x.id==="first-half-team-goals-special")).toBe(false);
 });
 it("does not fabricate +6 goals semantics or fixed market lines",()=>{
  const goalsRange=INITIAL_MARKET_CATALOG.find(x=>x.id==="total-goals-range");
  expect(goalsRange?.selections.map(x=>x.id)).toEqual(["0-1","2-3","4-5","6-plus"]);
  expect(INITIAL_MARKET_CATALOG.find(x=>x.id==="total-goals-over-under")?.selections).toEqual([]);
 });
});

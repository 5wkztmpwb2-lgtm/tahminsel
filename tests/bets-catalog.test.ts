import {describe,expect,it} from "vitest";
import {FIRST_HALF_RESULT_AND_BTTS,HALF_TIME_FULL_TIME_MARKET,INITIAL_MARKET_CATALOG} from "../src/domain/bets/index.js";
describe("canonical betting vocabulary",()=>{
 it("contains all nine HFT outcomes",()=>expect(HALF_TIME_FULL_TIME_MARKET.selections.map(x=>x.id)).toEqual(["1-1","1-X","1-2","X-1","X-X","X-2","2-1","2-X","2-2"]));
 it("keeps first-half result + first-half BTTS separate with six outcomes",()=>expect(FIRST_HALF_RESULT_AND_BTTS.selections).toHaveLength(6));
 it("does not claim unverified markets are verified",()=>{for(const m of INITIAL_MARKET_CATALOG){expect(m.verification).toBe("unverified");for(const s of m.selections)expect(s.verification).toBe("unverified");}});
});

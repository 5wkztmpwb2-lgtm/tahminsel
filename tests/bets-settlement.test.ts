import {describe,expect,it} from "vitest";
import {settleBothTeamsScoreInBothHalves,settleFirstHalfExactOrOther,settleFirstHalfResultAndBtts,settleFirstAndSecondHalfBtts,settleHalfTimeFullTime} from "../src/domain/bets/index.js";
describe("score-based settlement outcomes",()=>{
 it("settles HFT from half-time and full-time results",()=>expect(settleHalfTimeFullTime({halfTimeHome:1,halfTimeAway:0,fullTimeHome:2,fullTimeAway:1})).toEqual({status:"settled",winningSelectionId:"1-1"}));
 it("settles first-half result plus BTTS",()=>expect(settleFirstHalfResultAndBtts({halfTimeHome:1,halfTimeAway:1,fullTimeHome:2,fullTimeAway:1})).toEqual({status:"settled",winningSelectionId:"1-yes"}));
 it("returns Other for unlisted first-half score",()=>expect(settleFirstHalfExactOrOther({halfTimeHome:2,halfTimeAway:2,fullTimeHome:2,fullTimeAway:2},new Set(["0-0","1-0","0-1"]))).toEqual({status:"settled",winningSelectionId:"other"}));
 it("requires both teams to score in each half",()=>expect(settleBothTeamsScoreInBothHalves({halfTimeHome:1,halfTimeAway:1,fullTimeHome:2,fullTimeAway:2})).toEqual({status:"settled",winningSelectionId:"yes"}));
 it("settles first-half and second-half BTTS as four distinct outcomes",()=>{
  expect(settleFirstAndSecondHalfBtts({halfTimeHome:1,halfTimeAway:1,fullTimeHome:2,fullTimeAway:2}).winningSelectionId).toBe("yes-yes");
  expect(settleFirstAndSecondHalfBtts({halfTimeHome:1,halfTimeAway:1,fullTimeHome:2,fullTimeAway:1}).winningSelectionId).toBe("yes-no");
  expect(settleFirstAndSecondHalfBtts({halfTimeHome:1,halfTimeAway:0,fullTimeHome:1,fullTimeAway:1}).winningSelectionId).toBe("no-yes");
  expect(settleFirstAndSecondHalfBtts({halfTimeHome:1,halfTimeAway:0,fullTimeHome:2,fullTimeAway:0}).winningSelectionId).toBe("no-no");
 });
 it("rejects inconsistent score snapshots",()=>expect(settleHalfTimeFullTime({halfTimeHome:2,halfTimeAway:0,fullTimeHome:1,fullTimeAway:0}).status).toBe("invalid"));
});

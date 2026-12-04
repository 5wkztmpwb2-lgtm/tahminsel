import {describe,expect,it} from "vitest";
import {
  getReconciledPlayerStatCount,
  reconcilePlayerStatFeeds,
  type PlayerStatFeed
} from "../src/domain/bets/player-stat-reconciliation.js";

const expected={matchId:"match-1",playerId:"player-7",metric:"shots" as const,definitionId:"provider-shots-v1"};
const official:PlayerStatFeed={
  sourceId:"bsd-player-stats",
  matchId:"match-1",
  playerId:"player-7",
  authority:"official",
  completeness:"complete",
  fetchedAt:"2026-12-04T18:00:00Z",
  metric:"shots",
  definitionId:"provider-shots-v1",
  unit:"count",
  firstHalf:2,
  fullTime:5
};

describe("player statistic reconciliation",()=>{
  it("accepts a complete official feed and resolves half-specific counts",()=>{
    const result=reconcilePlayerStatFeeds(expected,[official]);
    expect(result).toMatchObject({status:"accepted",firstHalf:2,fullTime:5,confidence:"single_official_source"});
    expect(getReconciledPlayerStatCount(result,"first_half")).toEqual({status:"accepted",count:2});
    expect(getReconciledPlayerStatCount(result,"second_half")).toEqual({status:"accepted",count:3});
    expect(getReconciledPlayerStatCount(result,"full_time")).toEqual({status:"accepted",count:5});
  });

  it("does not accept secondary-only or incomplete feeds",()=>{
    expect(reconcilePlayerStatFeeds(expected,[{...official,authority:"secondary"}]).status).toBe("unknown");
    expect(reconcilePlayerStatFeeds(expected,[{...official,completeness:"incomplete"}]).status).toBe("unknown");
  });

  it("blocks disagreements between complete feeds",()=>{
    const secondary={...official,sourceId:"secondary-feed",authority:"secondary" as const,fullTime:6};
    const result=reconcilePlayerStatFeeds(expected,[official,secondary]);
    expect(result.status).toBe("conflicted");
  });

  it("rejects mismatched player, match, metric and definition identities",()=>{
    expect(reconcilePlayerStatFeeds(expected,[{...official,playerId:"other-player"}]).status).toBe("invalid");
    expect(reconcilePlayerStatFeeds(expected,[{...official,matchId:"other-match"}]).status).toBe("invalid");
    expect(reconcilePlayerStatFeeds(expected,[{...official,metric:"passes"}]).status).toBe("invalid");
    expect(reconcilePlayerStatFeeds(expected,[{...official,definitionId:"other-definition"}]).status).toBe("invalid");
  });

  it("rejects malformed, duplicate and impossible cumulative counts",()=>{
    expect(reconcilePlayerStatFeeds(expected,[{...official,fullTime:1}]).status).toBe("invalid");
    expect(reconcilePlayerStatFeeds(expected,[official,official]).status).toBe("invalid");
    expect(reconcilePlayerStatFeeds(expected,[{...official,firstHalf:-1}]).status).toBe("invalid");
  });

  it("blocks period count access when reconciliation is not accepted",()=>{
    const result=reconcilePlayerStatFeeds(expected,[]);
    expect(getReconciledPlayerStatCount(result,"full_time").status).toBe("blocked");
  });
});

import {describe,expect,it} from "vitest";
import {normalizeBsdPlayerStats,type BsdPlayerStatMapping} from "../src/domain/bets/bsd-player-stat-adapter.js";

const context={sourceId:"bsd-player-stats",matchId:"match-22",fetchedAt:"2026-12-04T18:00:00Z"};
const mappings:BsdPlayerStatMapping[]=[{
  metric:"shots",
  definitionId:"bsd-player-shots-v1",
  fieldPath:"statistics.shots",
  verification:"verified",
  evidence:{
    sourceUrl:"https://sports.bzzoiro.com/docs/football/events/",
    checkedAt:"2026-12-04T18:00:00Z",
    schemaVersion:"caller-verified-schema-v1"
  }
}];

describe("BSD player-stat observation adapter",()=>{
  it("normalizes exact player IDs and full-time-only counts as secondary evidence",()=>{
    const result=normalizeBsdPlayerStats(context,[
      {player_id:501,minutes_played:90,statistics:{shots:4}},
      {player_id:502,minutes_played:0,statistics:{shots:0}}
    ],mappings);
    expect(result.status).toBe("accepted");
    if(result.status!=="accepted") return;
    expect(result.observations).toEqual([
      expect.objectContaining({
        playerId:"501",metric:"shots",fullTimeCount:4,minutesPlayed:90,
        periodScope:"full_time_only",authority:"secondary",completeness:"incomplete"
      }),
      expect.objectContaining({
        playerId:"502",metric:"shots",fullTimeCount:0,minutesPlayed:0,
        periodScope:"full_time_only",authority:"secondary",completeness:"incomplete"
      })
    ]);
  });

  it("blocks missing or unverified metric mappings",()=>{
    expect(normalizeBsdPlayerStats(context,[{player_id:1,minutes_played:90}],[]).status).toBe("blocked");
    expect(normalizeBsdPlayerStats(context,[{player_id:1,minutes_played:90}],[
      {...mappings[0]!,verification:"unverified"}
    ]).status).toBe("blocked");
  });

  it("blocks malformed player IDs, minutes, duplicate player rows and missing counters",()=>{
    expect(normalizeBsdPlayerStats(context,[{player_id:0,minutes_played:90,statistics:{shots:1}}],mappings).status).toBe("blocked");
    expect(normalizeBsdPlayerStats(context,[{player_id:1,minutes_played:-1,statistics:{shots:1}}],mappings).status).toBe("blocked");
    expect(normalizeBsdPlayerStats(context,[
      {player_id:1,minutes_played:90,statistics:{shots:1}},
      {player_id:1,minutes_played:90,statistics:{shots:1}}
    ],mappings).status).toBe("blocked");
    expect(normalizeBsdPlayerStats(context,[{player_id:1,minutes_played:90,statistics:{}}],mappings).status).toBe("blocked");
  });

  it("does not infer first-half or second-half values",()=>{
    const result=normalizeBsdPlayerStats(context,[
      {player_id:501,minutes_played:90,statistics:{shots:4}}
    ],mappings);
    expect(result.status).toBe("accepted");
    if(result.status!=="accepted") return;
    expect(result.observations[0]).not.toHaveProperty("firstHalf");
    expect(result.observations[0]).not.toHaveProperty("secondHalf");
    expect(result.observations[0]?.periodScope).toBe("full_time_only");
  });
});

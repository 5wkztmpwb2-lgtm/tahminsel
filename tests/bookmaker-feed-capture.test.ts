import {describe,expect,it} from "vitest";
import {BettingMappingRegistry, captureBookmakerSnapshot, createProductionBettingMappingRegistry} from "../src/domain/bets/index.js";
import type {CanonicalMarket,SourceMarketLabel} from "../src/domain/bets/index.js";

const evidence={bookmaker:"iddaa" as const,sourceUrl:"https://www.iddaa.com/yardim/futbol",checkedAt:"2026-12-04T00:00:00Z"};
const market:CanonicalMarket={id:"match-result",family:"match_result",labelTr:"Maç Sonucu",verification:"verified",evidence:[evidence],selections:[{id:"1",labelTr:"Ev Sahibi",verification:"verified",evidence:[evidence]}]};
const mapping:SourceMarketLabel={bookmaker:"iddaa",rawMarketName:"Maç Sonucu",rawSelectionName:"1",marketId:"match-result",selectionId:"1",verification:"verified",evidence:[evidence]};
const registry=new BettingMappingRegistry([mapping],[market]);
const snapshot={labelProvenance:"operator_native" as const,bookmaker:"iddaa" as const,sourceEventId:"event-42",fetchedAt:"2026-12-04T10:00:00Z",payloadVersion:"feed-v1",sourceUrl:"https://feed.example.test/v1/odds",payloadHash:"a".repeat(64),markets:[{name:"Maç Sonucu",sourceBookmakerKey:"Iddaa",sourceMarketId:"market-1x2",period:"full_time",shape:"moneyline",selections:[{name:"1",sourceSelectionId:"outcome-home",odds:"2.15"},{name:"2",sourceSelectionId:"outcome-away",odds:"3.20"},{name:"X",sourceSelectionId:"outcome-draw",odds:3.1}]}]};

describe("raw bookmaker snapshot capture",()=>{
 it("does not let callers self-assert operator-native provenance",()=>{
  const result=captureBookmakerSnapshot(snapshot,registry);
  expect(result.status).toBe("captured");
  if(result.status!=="captured")return;
  expect(result.accepted).toHaveLength(0);
  expect(result.quarantined).toHaveLength(3);
  expect(result.quarantined.every(x=>x.labelProvenance==="operator_native" && x.mappingStatus==="unknown")).toBe(true);
  expect(result.quarantined.every(x=>x.reason==="Operator-native provenance cannot be asserted at the generic capture boundary")).toBe(true);
  expect(result.quarantined.every(x=>x.sourceUrl===snapshot.sourceUrl && x.payloadHash===snapshot.payloadHash)).toBe(true);
  expect(result.quarantined[0]).toMatchObject({rawMarketName:"Maç Sonucu",rawSelectionName:"1",sourceBookmakerKey:"Iddaa",sourceMarketId:"market-1x2",sourceSelectionId:"outcome-home",period:"full_time",shape:"moneyline"});
 });
 it("preserves two independent bulletin lines in quarantined market observations",()=>{
  const result=captureBookmakerSnapshot({...snapshot,markets:[{
   name:"İki Yarı da 1,5 Üst",firstHalfLine:0.5,secondHalfLine:1.5,
   selections:[{name:"1",sourceSelectionId:"1",odds:"2.10"}]
  }]},registry);
  expect(result.status).toBe("captured");
  if(result.status!=="captured")return;
  expect(result.quarantined[0]).toMatchObject({firstHalfLine:0.5,secondHalfLine:1.5,rawSelectionName:"1"});
  expect(result.accepted).toHaveLength(0);
 });
 it("rejects a snapshot when only one independent half-goal line is present",()=>{
  const result=captureBookmakerSnapshot({...snapshot,markets:[{
   name:"İki Yarı da 1,5 Üst",firstHalfLine:0.5,
   selections:[{name:"1",odds:"2.10"}]
  }]},registry);
  expect(result).toMatchObject({status:"invalid_snapshot",accepted:[],quarantined:[]});
 });
 it("quarantines invalid prices without dropping the raw selection",()=>{
  const result=captureBookmakerSnapshot({...snapshot,labelProvenance:"aggregator_normalized",markets:[{name:"Maç Sonucu",selections:[{name:"1",odds:"suspended"}]}]},registry);
  expect(result.status).toBe("captured");
  if(result.status!=="captured")return;
  expect(result.accepted).toHaveLength(0);
  expect(result.quarantined[0]).toMatchObject({rawSelectionName:"1",rawOdds:"suspended",reason:"Aggregator-normalized labels are not operator-native evidence"});
 });

 it("preserves a listed selection with '-' as an unopened price, not an invalid or missing market",()=>{
  const result=captureBookmakerSnapshot({...snapshot,labelProvenance:"aggregator_normalized",markets:[{name:"0,5 Gol Alt/Üst",selections:[{name:"Üst",odds:"-"}]}]},registry);
  expect(result.status).toBe("captured");
  if(result.status!=="captured")return;
  expect(result.accepted).toHaveLength(0);
  expect(result.quarantined).toHaveLength(1);
  expect(result.quarantined[0]).toMatchObject({
   rawMarketName:"0,5 Gol Alt/Üst",
   rawSelectionName:"Üst",
   rawOdds:"-",
   oddsAvailability:"not_opened",
   oddsSignal:"operator_unpriced_high_likelihood",
   mappingStatus:"unknown",
   reason:"Aggregator-normalized labels are not operator-native evidence"
  });
 });

 it("rejects malformed snapshot identity before processing selections",()=>{
  const result=captureBookmakerSnapshot({...snapshot,sourceEventId:" "},registry);
  expect(result).toMatchObject({status:"invalid_snapshot",accepted:[],quarantined:[]});
 });
 it("rejects source URLs that could leak credentials or signed query parameters",()=>{
  for(const sourceUrl of ["http://feed.example.test/odds","https://user:pass@feed.example.test/odds","https://feed.example.test/odds?token=secret"]){
   const result=captureBookmakerSnapshot({...snapshot,sourceUrl},registry);
   expect(result.status).toBe("invalid_snapshot");
  }
 });
 it("rejects fetch timestamps without an explicit timezone or ISO time",()=>{
  for(const fetchedAt of ["2026-12-04","2026-12-04T10:00:00","2026-02-30T10:00:00Z","2026-12-04T25:00:00Z","2026-12-04T10:00:00+25:00","2026-12-04T10:00:00+14:01","yesterday"]){
   expect(captureBookmakerSnapshot({...snapshot,fetchedAt},registry).status).toBe("invalid_snapshot");
  }
 });
 it("requires a SHA-256 digest for the exact raw payload",()=>{
  const result=captureBookmakerSnapshot({...snapshot,payloadHash:"not-a-hash"},registry);
  expect(result.status).toBe("invalid_snapshot");
 });
 it("quarantines a selection when provider bookmaker attribution conflicts with the declared operator",()=>{
  const result=captureBookmakerSnapshot({...snapshot,markets:[{name:"Maç Sonucu",sourceBookmakerKey:"Nesine",selections:[{name:"1",odds:"2.15"}]}]},registry);
  expect(result.status).toBe("captured");
  if(result.status!=="captured")return;
  expect(result.accepted).toHaveLength(0);
  expect(result.quarantined[0]).toMatchObject({rawMarketName:"Maç Sonucu",rawSelectionName:"1",mappingStatus:"unknown",reason:"Provider bookmaker key does not match the declared bookmaker"});
 });
 it("does not leak a verified label across bookmakers",()=>{
  const result=captureBookmakerSnapshot({...snapshot,bookmaker:"bilyoner"},registry);
  expect(result.status).toBe("captured");
  if(result.status!=="captured")return;
  expect(result.accepted).toHaveLength(0);
  expect(result.quarantined).toHaveLength(3);
 });
 it("quarantines aggregator-normalized labels even when text matches a verified operator mapping",()=>{
  const result=captureBookmakerSnapshot({...snapshot,labelProvenance:"aggregator_normalized",markets:[{name:"Maç Sonucu",selections:[{name:"1",odds:"2.15"}]}]},registry);
  expect(result.status).toBe("captured");
  if(result.status!=="captured")return;
  expect(result.accepted).toHaveLength(0);
  expect(result.quarantined).toHaveLength(1);
  expect(result.quarantined[0]).toMatchObject({labelProvenance:"aggregator_normalized",rawMarketName:"Maç Sonucu",rawSelectionName:"1",mappingStatus:"unknown",reason:"Aggregator-normalized labels are not operator-native evidence"});
 });

 it("keeps BSD consensus odds quarantined instead of attributing them to Nesine",()=>{
  const bsdConsensusSnapshot={
   ...snapshot,
   labelProvenance:"aggregator_normalized" as const,
   bookmaker:"nesine" as const,
   sourceUrl:"https://sports.bzzoiro.com/api/v2/events/9081/odds/",
   payloadVersion:"bsd-football-v2",
   markets:[{name:"1X2",selections:[{name:"Home",odds:1.8},{name:"Draw",odds:3.4},{name:"Away",odds:4.2}]}]
  };
  const result=captureBookmakerSnapshot(bsdConsensusSnapshot,createProductionBettingMappingRegistry());
  expect(result.status).toBe("captured");
  if(result.status!=="captured")return;
  expect(result.accepted).toHaveLength(0);
  expect(result.quarantined).toHaveLength(3);
  expect(result.quarantined.every(item=>item.bookmaker==="nesine")).toBe(true);
  expect(result.quarantined.every(item=>item.labelProvenance==="aggregator_normalized")).toBe(true);
  expect(result.quarantined.every(item=>item.reason==="Aggregator-normalized labels are not operator-native evidence")).toBe(true);
 });

});

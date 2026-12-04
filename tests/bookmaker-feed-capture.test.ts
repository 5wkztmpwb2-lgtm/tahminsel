import {describe,expect,it} from "vitest";
import {BettingMappingRegistry, captureBookmakerSnapshot} from "../src/domain/bets/index.js";
import type {CanonicalMarket,SourceMarketLabel} from "../src/domain/bets/index.js";

const evidence={bookmaker:"iddaa" as const,sourceUrl:"https://www.iddaa.com/yardim/futbol",checkedAt:"2026-12-04T00:00:00Z"};
const market:CanonicalMarket={id:"match-result",family:"match_result",labelTr:"Maç Sonucu",verification:"verified",selections:[{id:"1",labelTr:"Ev Sahibi",verification:"verified",evidence:[evidence]}]};
const mapping:SourceMarketLabel={bookmaker:"iddaa",rawMarketName:"Maç Sonucu",rawSelectionName:"1",marketId:"match-result",selectionId:"1",verification:"verified",evidence:[evidence]};
const registry=new BettingMappingRegistry([mapping],[market]);
const snapshot={bookmaker:"iddaa" as const,sourceEventId:"event-42",fetchedAt:"2026-12-04T10:00:00Z",payloadVersion:"feed-v1",markets:[{name:"Maç Sonucu",selections:[{name:"1",odds:"2.15"},{name:"2",odds:"3.20"},{name:"X",odds:3.1}]}]};

describe("raw bookmaker snapshot capture",()=>{
 it("accepts only exact verified mappings and retains raw provenance",()=>{
  const result=captureBookmakerSnapshot(snapshot,registry);
  expect(result.status).toBe("captured");
  if(result.status!=="captured")return;
  expect(result.accepted).toHaveLength(1);
  expect(result.accepted[0]).toMatchObject({bookmaker:"iddaa",sourceEventId:"event-42",payloadVersion:"feed-v1",rawMarketName:"Maç Sonucu",rawSelectionName:"1",rawOdds:"2.15",oddsDecimal:2.15,marketId:"match-result",selectionId:"1"});
  expect(result.quarantined.map(x=>x.rawSelectionName)).toEqual(["2","X"]);
  expect(result.quarantined.every(x=>x.mappingStatus==="unknown")).toBe(true);
 });
 it("quarantines invalid prices without dropping the raw selection",()=>{
  const result=captureBookmakerSnapshot({...snapshot,markets:[{name:"Maç Sonucu",selections:[{name:"1",odds:"suspended"}]}]},registry);
  expect(result.status).toBe("captured");
  if(result.status!=="captured")return;
  expect(result.accepted).toHaveLength(0);
  expect(result.quarantined[0]).toMatchObject({rawSelectionName:"1",rawOdds:"suspended",reason:"Odds must be a finite decimal price greater than 1"});
 });
 it("rejects malformed snapshot identity before processing selections",()=>{
  const result=captureBookmakerSnapshot({...snapshot,sourceEventId:" "},registry);
  expect(result).toMatchObject({status:"invalid_snapshot",accepted:[],quarantined:[]});
 });
 it("does not leak a verified label across bookmakers",()=>{
  const result=captureBookmakerSnapshot({...snapshot,bookmaker:"bilyoner"},registry);
  expect(result.status).toBe("captured");
  if(result.status!=="captured")return;
  expect(result.accepted).toHaveLength(0);
  expect(result.quarantined).toHaveLength(3);
 });
});

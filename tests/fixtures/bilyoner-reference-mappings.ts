import type {SourceMarketLabel} from "../../src/domain/bets/types.js";

const evidence=[{
 bookmaker:"bilyoner" as const,
 sourceUrl:"https://yardim.bilyoner.com/hc/tr/articles/22942299548049-%C4%B0lk-Yar%C4%B1-Ma%C3%A7-Sonucu",
 checkedAt:"2026-12-05T00:00:00Z",
 sourceVersion:"28 Şubat 2024",
 notes:"Resmî Bilyoner yardım makalesi İY/MS marketinin dokuz kombinasyonunu 0 beraberlik koduyla açıklar."
}];
const row=(rawSelectionName:string,selectionId:string):SourceMarketLabel=>({
 bookmaker:"bilyoner",rawMarketName:"İlk Yarı Maç Sonucu",rawSelectionName,
 marketId:"half-time-full-time",selectionId,verification:"verified",evidence
});
export const BILYONER_REFERENCE_MAPPINGS:readonly SourceMarketLabel[]=[
 row("1/1","1-1"),row("1/0","1-X"),row("1/2","1-2"),
 row("0/1","X-1"),row("0/0","X-X"),row("0/2","X-2"),
 row("2/1","2-1"),row("2/0","2-X"),row("2/2","2-2")
];

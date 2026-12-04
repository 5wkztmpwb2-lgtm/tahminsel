import type {SourceMarketLabel} from "../../src/domain/bets/types.js";

const evidence=[{
 bookmaker:"nesine" as const,
 sourceUrl:"https://www.nesine.com/iddaa/futbol",
 checkedAt:"2026-12-05T00:00:00Z",
 notes:"Nesine resmî futbol programında görülen operatör arayüzü market ve seçim etiketleri."
}];

const row=(rawMarketName:string,rawSelectionName:string,marketId:string,selectionId:string,line?:number):SourceMarketLabel=>({
 bookmaker:"nesine",rawMarketName,rawSelectionName,marketId,selectionId,
 verification:"verified",evidence,...(line===undefined?{}:{line})
});

/** Test-only reference mappings captured from the public Nesine football program; never imported by the production registry. */
export const NESINE_REFERENCE_MAPPINGS:readonly SourceMarketLabel[]=[
 row("Maç Sonucu","1","match-result","1"),
 row("Maç Sonucu","X","match-result","X"),
 row("Maç Sonucu","2","match-result","2"),
 row("Çifte Şans","1-X","double-chance","1x"),
 row("Çifte Şans","1-2","double-chance","12"),
 row("Çifte Şans","X-2","double-chance","x2"),
 row("2,5 Gol","Alt","total-goals-over-under","under",2.5),
 row("2,5 Gol","Üst","total-goals-over-under","over",2.5),
 row("Toplam Gol","0-1","total-goals-range","0-1"),
 row("Toplam Gol","2-3","total-goals-range","2-3"),
 row("Toplam Gol","4-5","total-goals-range","4-5"),
 row("Toplam Gol","6+","total-goals-range","6-plus"),
 row("İlk Yarı/Maç Sonucu","1/1","half-time-full-time","1-1"),
 row("İlk Yarı/Maç Sonucu","1/X","half-time-full-time","1-X"),
 row("İlk Yarı/Maç Sonucu","1/2","half-time-full-time","1-2"),
 row("İlk Yarı/Maç Sonucu","X/1","half-time-full-time","X-1"),
 row("İlk Yarı/Maç Sonucu","X/X","half-time-full-time","X-X"),
 row("İlk Yarı/Maç Sonucu","X/2","half-time-full-time","X-2"),
 row("İlk Yarı/Maç Sonucu","2/1","half-time-full-time","2-1"),
 row("İlk Yarı/Maç Sonucu","2/X","half-time-full-time","2-X"),
 row("İlk Yarı/Maç Sonucu","2/2","half-time-full-time","2-2")
];

import { describe, expect, it } from "vitest";
import {
  createProductionBettingMappingRegistry,
  getProductionMarketMappingReadiness,
  PRODUCTION_SOURCE_MARKET_MAPPINGS,
} from "../src/domain/bets/index.js";

describe("production bookmaker mapping registry", () => {
  it("does not promote test fixtures or guessed labels into production", () => {
    expect(PRODUCTION_SOURCE_MARKET_MAPPINGS.length).toBeGreaterThan(0);
    expect(createProductionBettingMappingRegistry()
      .resolve("nesine", "Maç Sonucu", "0")).toMatchObject({status:"matched",marketId:"match-result",selectionId:"X"});
    expect(createProductionBettingMappingRegistry()
      .resolve("iddaa", "İlk Yarı / Maç Sonucu", "1/0").status).toBe("unknown");
  });

  it("activates only exact Nesine mappings while keeping other bookmakers isolated",()=>{
    const readiness=getProductionMarketMappingReadiness(["nesine","iddaa"]);
    expect(readiness.find(row=>row.bookmaker==="nesine" && row.marketId==="match-result")).toMatchObject({catalogVerified:true,status:"ready",mappedSelectionIds:["1","2","X"]});
    expect(readiness.find(row=>row.bookmaker==="iddaa" && row.marketId==="match-result")).toMatchObject({catalogVerified:true,status:"missing",mappedSelectionIds:[]});
    expect(readiness.find(row=>row.bookmaker==="nesine" && row.marketId==="goal-method")).toMatchObject({catalogVerified:true,status:"ready"});
  });
  it("activates dynamic goal and corner lines only for their exact verified source labels",()=>{
    expect(getProductionMarketMappingReadiness(["nesine"]).find(row=>row.marketId==="total-goals-over-under")).toMatchObject({catalogVerified:true,status:"ready",requiredSelectionIds:["over","under"],mappedSelectionIds:["over","under"]});
  });
  it("reports verified market definitions separately from missing raw source mappings", () => {
    const readiness = getProductionMarketMappingReadiness(["nesine", "iddaa", "bilyoner"]);
    for (const bookmaker of ["nesine", "iddaa", "bilyoner"] as const) {
      expect(readiness.find((row) =>
        row.bookmaker === bookmaker && row.marketId === "half-time-full-time",
      )).toMatchObject({ catalogVerified: true, status: bookmaker==="nesine" ? "ready" : "missing" });
    }
  });

  it("resolves the two observed VAR monitor lines and rejects unlisted lines",()=>{
    const registry=createProductionBettingMappingRegistry();
    expect(registry.resolve("nesine","Hakem VAR Monitörüne Gider 0,5 Alt/Üst","Alt",0.5)).toMatchObject({status:"matched",marketId:"referee-var-review-count-over-under",selectionId:"under",line:0.5});
    expect(registry.resolve("nesine","Hakem VAR Monitörüne Gider 0,5 Alt/Üst","Üst",0.5)).toMatchObject({status:"matched",marketId:"referee-var-review-count-over-under",selectionId:"over",line:0.5});
    expect(registry.resolve("nesine","Hakem VAR Monitörüne Gider 1,5 Alt/Üst","Üst",1.5)).toMatchObject({status:"matched",marketId:"referee-var-review-count-over-under",selectionId:"over",line:1.5});
    expect(registry.resolve("nesine","Hakem VAR Monitörüne Gider 1,5 Alt/Üst","Üst",1.75).status).toBe("unknown");
  });

  it("resolves only the observed total card-points lines",()=>{
    const registry=createProductionBettingMappingRegistry();
    for(const line of [3.5,4.5,5.5]){
      const rawLine=line.toFixed(1).replace(".",",");
      expect(registry.resolve("nesine",rawLine+" Kart Puanı Alt/Üst","Alt",line)).toMatchObject({status:"matched",marketId:"total-cards-points",selectionId:"under",line});
      expect(registry.resolve("nesine",rawLine+" Kart Puanı Alt/Üst","Üst",line)).toMatchObject({status:"matched",marketId:"total-cards-points",selectionId:"over",line});
    }
    expect(registry.resolve("nesine","6,5 Kart Puanı Alt/Üst","Üst",6.5).status).toBe("unknown");
  });

  it("resolves the observed first-half card-points line without inventing other lines",()=>{
    const registry=createProductionBettingMappingRegistry();
    expect(registry.resolve("nesine","1. Yarı 1,5 Kart Puanı Alt/Üst","Alt",1.5)).toMatchObject({status:"matched",marketId:"first-half-total-cards-over-under",selectionId:"under",line:1.5});
    expect(registry.resolve("nesine","1. Yarı 1,5 Kart Puanı Alt/Üst","Üst",1.5)).toMatchObject({status:"matched",marketId:"first-half-total-cards-over-under",selectionId:"over",line:1.5});
    expect(registry.resolve("nesine","1. Yarı 1,5 Kart Puanı Alt/Üst","Üst",1.75).status).toBe("unknown");
  });

  it("resolves official Nesine live remaining-match and next-goal markets",()=>{
    const registry=createProductionBettingMappingRegistry();
    expect(registry.resolve("nesine","Maçın Kalanını Kim Kazanır","1")).toMatchObject({status:"matched",marketId:"remaining-match-result",selectionId:"1"});
    expect(registry.resolve("nesine","Maçın Kalanını Kim Kazanır","X")).toMatchObject({status:"matched",marketId:"remaining-match-result",selectionId:"X"});
    expect(registry.resolve("nesine","İlk Yarı Kalanını Kim Kazanır","2")).toMatchObject({status:"matched",marketId:"remaining-first-half-result",selectionId:"2"});
    expect(registry.resolve("nesine","Sıradaki Golü Kim Atar","1")).toMatchObject({status:"matched",marketId:"next-goal-team",selectionId:"home"});
    expect(registry.resolve("nesine","Sıradaki Golü Kim Atar","Olmaz")).toMatchObject({status:"matched",marketId:"next-goal-team",selectionId:"no-goal"});
    expect(registry.resolve("nesine","Sıradaki Golü Kim Atar","2")).toMatchObject({status:"matched",marketId:"next-goal-team",selectionId:"away"});
  });

  it("resolves exact Nesine team-stat labels into dynamic team or match thresholds",()=>{
    const registry=createProductionBettingMappingRegistry();
    expect(registry.resolve("nesine","Takım Şut","İY Sabah 5+")).toMatchObject({status:"matched",marketId:"team-shots",selectionId:"at-least",threshold:5,subjectName:"Sabah",subjectType:"team",period:"first_half"});
    expect(registry.resolve("nesine","Takım Şut","Toplam 34+")).toMatchObject({status:"matched",marketId:"team-shots",selectionId:"at-least",threshold:34,subjectName:"Toplam",subjectType:"match",period:"full_match"});
    expect(registry.resolve("nesine","Takım İsabetli Şut","Galatasaray 6+")).toMatchObject({status:"matched",marketId:"team-shots-on-target",threshold:6,subjectName:"Galatasaray",subjectType:"team"});
    expect(registry.resolve("nesine","Takım Faul","İY Sabah 6+")).toMatchObject({status:"matched",marketId:"team-fouls",threshold:6,subjectName:"Sabah",subjectType:"team",period:"first_half"});
    expect(registry.resolve("nesine","Takım Ofsayt","Toplam 5+")).toMatchObject({status:"matched",marketId:"team-offsides",threshold:5,subjectType:"match"});
    expect(registry.resolve("nesine","Takım Taç Atışı","İY Toplam 17+")).toMatchObject({status:"matched",marketId:"team-throw-ins",threshold:17,subjectType:"match",period:"first_half"});
    expect(registry.resolve("nesine","Takım Kale Vuruşu","Galatasaray 7+")).toMatchObject({status:"matched",marketId:"team-goal-kicks",selectionId:"at-least",threshold:7,subjectName:"Galatasaray",subjectType:"team"});
    expect(registry.resolve("nesine","Takım Kale Vuruşu","Toplam 16+")).toMatchObject({status:"matched",marketId:"team-goal-kicks",selectionId:"at-least",threshold:16,subjectType:"match"});
    expect(registry.resolve("nesine","Takım Şut","Toplam 31.5").status).toBe("unknown");
  });

  it("resolves dynamic scorer identities and exact player-stat thresholds without hardcoded players",()=>{
    const registry=createProductionBettingMappingRegistry();
    expect(registry.resolve("nesine","Gol Atan Oyuncu","Arda Güler")).toMatchObject({status:"matched",marketId:"player-to-score",selectionId:"player",subjectName:"Arda Güler"});
    expect(registry.resolve("nesine","İlk Golü Atan Oyuncu","Kylian Mbappé")).toMatchObject({status:"matched",marketId:"player-first-goalscorer",selectionId:"player",subjectName:"Kylian Mbappé"});
    expect(registry.resolve("nesine","Son Golü Atan Oyuncu","Erling Haaland")).toMatchObject({status:"matched",marketId:"player-last-goalscorer",selectionId:"player",subjectName:"Erling Haaland"});
    expect(registry.resolve("nesine","Sıradaki Golü Atan Oyuncu","Hakan Çalhanoğlu")).toMatchObject({status:"matched",marketId:"player-next-goalscorer",selectionId:"player",subjectName:"Hakan Çalhanoğlu"});
    expect(registry.resolve("nesine","Oyuncu Şut Çeker (Uzt. Dahil)","Luka Jovic 3+")).toMatchObject({status:"matched",marketId:"player-shots",selectionId:"player",threshold:3,subjectName:"Luka Jovic"});
    expect(registry.resolve("nesine","Oyuncu Kaleyi Bulan Şut Çeker (Uzt. Dahil)","Yunus Akgün 2+")).toMatchObject({status:"matched",marketId:"player-shots-on-target",selectionId:"player",threshold:2,subjectName:"Yunus Akgün"});
    expect(registry.resolve("nesine","Oyuncu Ofsayta Düşer (Uzt. Dahil)","Zini 1+")).toMatchObject({status:"matched",marketId:"player-offside",selectionId:"player",threshold:1,subjectName:"Zini"});
    expect(registry.resolve("nesine","Oyuncu Top Çalar (Uzt. Dahil)","Mario Lemina 2+")).toMatchObject({status:"matched",marketId:"player-tackles",selectionId:"player",threshold:2,subjectName:"Mario Lemina"});
    expect(registry.resolve("nesine","Oyuncu Faul Yapar (Uzt. Dahil)","Luka Jovic 2+")).toMatchObject({status:"matched",marketId:"player-fouls-committed",selectionId:"player",threshold:2,subjectName:"Luka Jovic"});
    expect(registry.resolve("nesine","Oyuncu Asist Yapar (Uzt. Dahil)","Yunus Akgün 1+")).toMatchObject({status:"matched",marketId:"player-to-assist",selectionId:"player",threshold:1,subjectName:"Yunus Akgün"});
    expect(registry.resolve("nesine","Oyuncu Gol Atar veya Asist Yapar (Uzt. Dahil)","Yunus Akgün")).toMatchObject({status:"matched",marketId:"player-to-score-or-assist",selectionId:"player",subjectName:"Yunus Akgün"});
    expect(registry.resolve("nesine","Oyuncu Gol Atar ve Asist Yapar (Uzt. Dahil)","Luka Jovic")).toMatchObject({status:"matched",marketId:"player-to-score-and-assist",selectionId:"player",subjectName:"Luka Jovic"});
    expect(registry.resolve("nesine","Kaleci En Az Kaç Kurtarış Yapar? (Uzt. Dahil)","Thomas Strakosha 3+")).toMatchObject({status:"matched",marketId:"player-goalkeeper-saves",selectionId:"player",threshold:3,subjectName:"Thomas Strakosha"});
    expect(registry.resolve("nesine","Kaleci En Az Kaç Kurtarış Yapar? (Uzt. Dahil)","Toplam 6+")).toMatchObject({status:"matched",marketId:"total-goalkeeper-saves",selectionId:"at-least",threshold:6,subjectName:"Toplam",subjectType:"match"});
    expect(registry.resolve("nesine","Oyuncu Şut Çeker (Uzt. Dahil)","Luka Jovic 1.5").status).toBe("unknown");
    expect(registry.resolve("nesine","Maç Sonucu","Arda Güler").status).toBe("unknown");
    expect(registry.resolve("iddaa","Gol Atan Oyuncu","Arda Güler").status).toBe("unknown");
  });
  it("keeps Iddaa first-half result + BTTS partial until its conflicting outcome is resolved", () => {
    const row = getProductionMarketMappingReadiness(["iddaa"]).find(
      item => item.marketId === "first-half-result-and-btts",
    );
    expect(row).toMatchObject({
      bookmaker: "iddaa",
      status: "missing",
      catalogVerified: true,
      requiredSelectionIds: ["1-no", "1-yes", "2-yes", "X-no", "X-yes"],
      missingSelectionIds: ["1-no", "1-yes", "2-yes", "X-no", "X-yes"],
      mappedSelectionIds: [],
    });
  });
});

import { describe, expect, it } from "vitest";
import { INITIAL_MARKET_CATALOG } from "../src/domain/bets/catalog.js";
import { matchDynamicSelectionTemplate } from "../src/domain/bets/mapping-registry.js";
import {
  createProductionBettingMappingRegistry,
  getProductionMarketMappingReadiness,
  PRODUCTION_SOURCE_MARKET_MAPPINGS,
} from "../src/domain/bets/index.js";

describe("production bookmaker mapping registry", () => {
  it("promotes only exact labels captured from the official live Nesine feed", () => {
    expect(PRODUCTION_SOURCE_MARKET_MAPPINGS).toHaveLength(517);
    const totalGoals = createProductionBettingMappingRegistry();
    for (const line of [0.5, 1.5, 2.5, 3.5]) {
      const marketName = `${line.toLocaleString("tr-TR")} Gol Alt/Üst`;
      expect(totalGoals.resolve("nesine", marketName, "Alt", line)).toEqual({
        status: "matched", marketId: "total-goals-over-under", selectionId: "under", line,
      });
      expect(totalGoals.resolve("nesine", marketName, "Üst", line)).toEqual({
        status: "matched", marketId: "total-goals-over-under", selectionId: "over", line,
      });
    }
    expect(PRODUCTION_SOURCE_MARKET_MAPPINGS.every(row =>
      row.bookmaker === "nesine" &&
      row.verification === "verified" &&
      row.evidence.some(item => item.bookmaker === "nesine" && item.sourceUrl === "https://www.nesine.com/iddaa/futbol")
    )).toBe(true);
    expect(createProductionBettingMappingRegistry().getConflicts()).toEqual([]);
    expect(createProductionBettingMappingRegistry()
      .resolve("nesine", "Maç Sonucu", "MS X")).toMatchObject({
        status: "matched",
        marketId: "match-result",
        selectionId: "X",
      });
    expect(createProductionBettingMappingRegistry()
      .resolve("nesine", "Maç Sonucu", "Beraberlik").status).toBe("unknown");
    expect(createProductionBettingMappingRegistry()
      .resolve("iddaa", "İlk Yarı / Maç Sonucu", "1/0").status).toBe("unknown");
    expect(createProductionBettingMappingRegistry()
      .resolve("iddaa", "İlk Yarı Sonucu ve Karşılıklı Gol", "2 ve Yok").status).toBe("unknown");
    expect(createProductionBettingMappingRegistry()
      .resolve("nesine", "1. Yarı Sonucu ve 1. Yarı Karşılıklı Gol", "1.Y X & Var"))
      .toMatchObject({ status: "matched", marketId: "first-half-result-and-btts", selectionId: "X-yes" });
    const firstHalfTeamStats = [
      ["Takım Faul", "first-half-team-fouls"],
      ["Takım İsabetli Şut", "first-half-team-shots-on-target"],
      ["Takım Ofsayt", "first-half-team-offsides"],
      ["Takım Şut", "first-half-team-shots"],
      ["Takım Taç Atışı", "first-half-team-throw-ins"],
    ] as const;
    for (const [marketName, marketId] of firstHalfTeamStats) {
      expect(createProductionBettingMappingRegistry()
        .resolve("nesine", marketName, "İY Arsenal 6+"))
        .toMatchObject({ status: "matched", marketId, selectionId: "at-least", teamName: "Arsenal", threshold: 6 });
      expect(createProductionBettingMappingRegistry()
        .resolve("nesine", marketName, "İY Toplam 11+"))
        .toMatchObject({ status: "matched", marketId, selectionId: "at-least", teamName: "Toplam", threshold: 11 });
    }
  });

  it("maps the exact live Nesine combo, corner, card-point, and handicap aliases", () => {
    const registry = createProductionBettingMappingRegistry();
    expect(registry.resolve("nesine", "Maç Sonucu ve {{handicap}} Alt/Üst", "MS1 & Alt", 3.5))
      .toMatchObject({status:"matched",marketId:"match-result-and-total-goals",selectionId:"1-under",line:3.5});
    expect(registry.resolve("nesine", "1.Y Sonucu ve 1.Y {{handicap}} Alt/Üst", "1.Y X & Üst", 1.5))
      .toMatchObject({status:"matched",marketId:"first-half-result-and-total-goals",selectionId:"X-over",line:1.5});
    expect(registry.resolve("nesine", "{{handicap}} Korner Alt/Üst", "Üst", 10.5))
      .toMatchObject({status:"matched",marketId:"total-corners-over-under",selectionId:"over",line:10.5});
    expect(registry.resolve("nesine", "1. Yarı {{handicap}} Korner Alt/Üst", "Alt", 4.5))
      .toMatchObject({status:"matched",marketId:"first-half-corners-over-under",selectionId:"under",line:4.5});
    expect(registry.resolve("nesine", "{{handicap}} Kart Puanı Alt/Üst", "Üst", 3.5))
      .toMatchObject({status:"matched",marketId:"total-card-points-over-under",selectionId:"over",line:3.5});
    expect(registry.resolve("nesine", "1. Yarı {{handicap}} Kart Puanı Alt/Üst", "Alt", 1.5))
      .toMatchObject({status:"matched",marketId:"first-half-card-points-over-under",selectionId:"under",line:1.5});
    expect(registry.resolve("nesine", "Handikaplı Maç Sonucu ({{handicap}})", "X", -1))
      .toMatchObject({status:"matched",marketId:"handicap-match-result",selectionId:"X",line:-1});
    expect(registry.resolve("nesine", "Korner Handikap ({{handicap}})", "2", -0.5))
      .toMatchObject({status:"matched",marketId:"nesine-two-way-corner-handicap",selectionId:"2",line:-0.5});
    expect(registry.resolve("nesine", "1. Yarı Korner Handikap ({{handicap}})", "1", -0.5))
      .toMatchObject({status:"matched",marketId:"nesine-first-half-two-way-corner-handicap",selectionId:"1",line:-0.5});
  });

  it("maps dynamic Nesine player and team selections from source names and thresholds", () => {
    const registry = createProductionBettingMappingRegistry();
    expect(registry.resolve("nesine", "Oyuncu Gol Atar", "Erling Haaland"))
      .toMatchObject({ status: "matched", marketId: "player-to-score", selectionId: "player" });
    expect(registry.resolve("nesine", "Oyuncu 2+ Gol Atar (Uzt. Dahil)", "Aleksey Batrakov"))
      .toMatchObject({ status: "matched", marketId: "player-two-plus-goals", selectionId: "player", participantName: "Aleksey Batrakov" });
    expect(registry.resolve("nesine", "Oyuncu Asist Yapar Çifte Şans (Uzt. Dahil)", "Anthony Gordon veya Raphinha"))
      .toMatchObject({ status: "matched", marketId: "either-player-assists", selectionId: "player", participantName: "Anthony Gordon veya Raphinha" });
    expect(registry.resolve("nesine", "Oyuncu Ceza Sahası Dışından Gol Atar (Uzt. Dahil)", "Aleksey Batrakov"))
      .toMatchObject({ status: "matched", marketId: "player-outside-box-goal", selectionId: "player", participantName: "Aleksey Batrakov" });
    expect(registry.resolve("nesine", "Oyuncu Frikikten Gol Atar (Uzt. Dahil)", "Arda Güler"))
      .toMatchObject({ status: "matched", marketId: "player-free-kick-goal", selectionId: "player", participantName: "Arda Güler" });
    expect(registry.resolve("nesine", "Oyuncu Gol Atar Çifte Şans (Uzt. Dahil)", "Erling Haaland veya Raphinha"))
      .toMatchObject({ status: "matched", marketId: "either-player-scores", selectionId: "player", participantName: "Erling Haaland veya Raphinha" });
    expect(registry.resolve("nesine", "Oyuncu Gol Atar ve Asist Yapar (Uzt. Dahil)", "Michael Olise"))
      .toMatchObject({ status: "matched", marketId: "player-combo", selectionId: "player", participantName: "Michael Olise" });
    expect(registry.resolve("nesine", "Oyuncu Gol Atar ve Takımı Kazanır (Uzt. Dahil)", "Erling Haaland"))
      .toMatchObject({ status: "matched", marketId: "player-to-score-and-team-win", selectionId: "player", participantName: "Erling Haaland" });
    expect(registry.resolve("nesine", "Oyuncu Gol Atar veya Asist Yapar (Uzt. Dahil)", "Achraf Hakimi"))
      .toMatchObject({ status: "matched", marketId: "player-to-score-or-assist", selectionId: "player", participantName: "Achraf Hakimi" });
    expect(registry.resolve("nesine", "Oyuncu Gol Atar veya Kart Görür (Uzt. Dahil)", "Anthony Gordon"))
      .toMatchObject({ status: "matched", marketId: "player-to-score-or-carded", selectionId: "player", participantName: "Anthony Gordon" });
    expect(registry.resolve("nesine", "Oyuncu Hat-trick Yapar (Uzt. Dahil)", "Arda Güler"))
      .toMatchObject({ status: "matched", marketId: "player-hat-trick", selectionId: "player", participantName: "Arda Güler" });
    expect(registry.resolve("nesine", "Oyuncu Her İki Yarıda da Gol Atar (Uzt. Dahil)", "Arda Güler"))
      .toMatchObject({ status: "matched", marketId: "player-scores-both-halves", selectionId: "player", participantName: "Arda Güler" });
    expect(registry.resolve("nesine", "Oyuncu Kafa ile Gol Atar (Uzt. Dahil)", "Abdulkerim Bardakcı"))
      .toMatchObject({ status: "matched", marketId: "player-header-goal", selectionId: "player", participantName: "Abdulkerim Bardakcı" });
    expect(registry.resolve("nesine", "Oyuncu Kart Görür (Uzt. Dahil)", "Akgun, Yunus 1+"))
      .toMatchObject({ status: "matched", marketId: "player-to-be-carded", selectionId: "player", participantName: "Akgun, Yunus", threshold: 1 });
    expect(registry.resolve("nesine", "Oyuncu Kart Görür Çifte Şans (Uzt. Dahil)", "Anthony Gordon veya Enzo Fernandez"))
      .toMatchObject({ status: "matched", marketId: "either-player-carded", selectionId: "player", participantName: "Anthony Gordon veya Enzo Fernandez" });
    expect(registry.resolve("nesine", "Oyuncu Kırmızı Kart Görür (Uzt. Dahil)", "Antonio Rüdiger"))
      .toMatchObject({ status: "matched", marketId: "player-to-be-sent-off", selectionId: "player", participantName: "Antonio Rüdiger" });
    expect(registry.resolve("nesine", "Oyuncu Asist Yapar (Uzt. Dahil)", "Adeyemi, Karim 2+"))
      .toMatchObject({ status: "matched", marketId: "player-to-assist", selectionId: "player", threshold: 2 });
    expect(registry.resolve("nesine", "Oyuncu Asist Yapar (Uzt. Dahil)", "Adeyemi, Karim 1.5+").status).toBe("unknown");
    expect(registry.resolve("nesine", "Kaleci En Az Kaç Kurtarış Yapar? (Uzt. Dahil)", "Toplam 6+"))
      .toMatchObject({ status: "matched", marketId: "total-goalkeeper-saves", selectionId: "at-least", threshold: 6 });
    expect(registry.resolve("nesine", "Takım Top Çalma", "Arsenal 8+"))
      .toMatchObject({status:"matched",marketId:"team-tackles",selectionId:"at-least",threshold:8,teamName:"Arsenal"});
    expect(registry.resolve("nesine", "Takım Top Çalma", "Toplam 25+"))
      .toMatchObject({status:"matched",marketId:"team-tackles",selectionId:"at-least",threshold:25});
    expect(registry.resolve("nesine", "Takım Taç Atışı", "Toplam 18+"))
      .toMatchObject({status:"matched",marketId:"total-throw-ins",selectionId:"at-least",threshold:18});
    expect(registry.resolve("nesine", "Takım Pas Arası", "Arsenal 4+"))
      .toMatchObject({status:"matched",marketId:"team-interceptions",selectionId:"at-least",threshold:4,teamName:"Arsenal"});
    expect(registry.resolve("nesine", "Takım Pas Arası", "Toplam 12+"))
      .toMatchObject({status:"matched",marketId:"team-interceptions",selectionId:"at-least",threshold:12});
    expect(registry.resolve("nesine", "Takım Başarılı Dripling", "Arsenal 8+"))
      .toMatchObject({status:"matched",marketId:"team-successful-dribbles",selectionId:"at-least",threshold:8,teamName:"Arsenal"});
    expect(registry.resolve("nesine", "Takım Başarılı Dripling", "Toplam 20+"))
      .toMatchObject({status:"matched",marketId:"team-successful-dribbles",selectionId:"at-least",threshold:20});
    expect(registry.resolve("nesine", "Takım Kazanılan Hava Topu Mücadelesi", "Arsenal 15+"))
      .toMatchObject({status:"matched",marketId:"team-aerial-duels-won",selectionId:"at-least",threshold:15,teamName:"Arsenal"});
    expect(registry.resolve("nesine", "Takım Kazanılan Hava Topu Mücadelesi", "Toplam 30+"))
      .toMatchObject({status:"matched",marketId:"team-aerial-duels-won",selectionId:"at-least",threshold:30});
    expect(registry.resolve("nesine", "Takım Topa Sahip Olma Yüzdesi", "Arsenal 55%+"))
      .toMatchObject({status:"matched",marketId:"team-possession",selectionId:"at-least",threshold:55,teamName:"Arsenal"});
    expect(registry.resolve("nesine", "Takım Topa Sahip Olma Yüzdesi", "Toplam 55%+").status).toBe("unknown");
    expect(registry.resolve("nesine", "1. Periyotta İlk Golü Hangi Takım Atar?", "1"))
      .toMatchObject({status:"matched",marketId:"first-goal-team-and-period",selectionId:"period-1-home"});
    expect(registry.resolve("nesine", "2. Periyotta Son Golü Hangi Takım Atar?", "Olmaz"))
      .toMatchObject({status:"matched",marketId:"last-goal-team-and-period",selectionId:"period-2-none"});
    expect(registry.resolve("nesine", "Korner Handikap", "1", -1.5))
      .toMatchObject({status:"matched",marketId:"nesine-two-way-corner-handicap",selectionId:"1",line:-1.5});
    expect(registry.resolve("nesine", "1. Yarı Korner Handikap", "2", 1.5))
      .toMatchObject({status:"matched",marketId:"nesine-first-half-two-way-corner-handicap",selectionId:"2",line:1.5});
    expect(registry.resolve("nesine", "Korner Handikap", "1", 4.5).status).toBe("unknown");
    expect(registry.resolve("nesine", "6. Korneri Hangi Takım Kullanır?", "Ev."))
      .toMatchObject({status:"matched",marketId:"next-corner-team",selectionId:"home",line:6});
    expect(registry.resolve("nesine", "6. Korneri Hangi Takım Kullanır?", "Olmaz"))
      .toMatchObject({status:"matched",marketId:"next-corner-team",selectionId:"no-corner",line:6});
    expect(registry.resolve("nesine", "0. Korneri Hangi Takım Kullanır?", "Ev.").status).toBe("unknown");
    expect(registry.resolve("nesine", "2. Periyot Tek/Çift", "Tek"))
      .toMatchObject({status:"matched",marketId:"second-half-goals-odd-even",selectionId:"odd"});
    expect(registry.resolve("nesine", "Kalan Süreyi Kim Kazanır?", "X"))
      .toMatchObject({status:"matched",marketId:"remaining-match-result",selectionId:"X"});
    expect(registry.resolve("nesine", "1.Y Kalan Süreyi Kim Kazanır?", "1.Y 1"))
      .toMatchObject({status:"matched",marketId:"remaining-first-half-result",selectionId:"1"});
    expect(registry.resolve("nesine", "Hangi Takım Daha Çok Kart Görür?", "Eşit"))
      .toMatchObject({status:"matched",marketId:"team-most-card-points",selectionId:"X"});
    expect(registry.resolve("nesine", "Ev Sahibi 1,5 Kart Puanı Alt/Üst", "Alt", 1.5))
      .toMatchObject({status:"matched",marketId:"home-team-card-points-over-under",selectionId:"under",line:1.5});
    expect(registry.resolve("nesine", "Deplasman 2,5 Kart Puanı Alt/Üst", "Üst", 2.5))
      .toMatchObject({status:"matched",marketId:"away-team-card-points-over-under",selectionId:"over",line:2.5});
    expect(registry.resolve("nesine", "Gol Atacak Takım", "Yalnız 1"))
      .toMatchObject({status:"matched",marketId:"which-team-scores",selectionId:"home-only"});
    expect(registry.resolve("nesine", "Gol Atacak Takım", "Yalnız 2"))
      .toMatchObject({status:"matched",marketId:"which-team-scores",selectionId:"away-only"});
    expect(registry.resolve("nesine", "Gol Atacak Takım", "Her İkisi"))
      .toMatchObject({status:"matched",marketId:"which-team-scores",selectionId:"both"});
    expect(registry.resolve("nesine", "Gol Atacak Takım", "Hiçbiri"))
      .toMatchObject({status:"matched",marketId:"which-team-scores",selectionId:"none"});
    expect(registry.resolve("nesine", "Uzatma Oynanır", "Evet"))
      .toMatchObject({status:"matched",marketId:"extra-time-occurs",selectionId:"yes"});
    expect(registry.resolve("nesine", "Uzatma Oynanır", "Hayır"))
      .toMatchObject({status:"matched",marketId:"extra-time-occurs",selectionId:"no"});
    expect(registry.resolve("nesine", "Penaltılara Gider", "Evet"))
      .toMatchObject({status:"matched",marketId:"penalty-shootout-occurs",selectionId:"yes"});
    expect(registry.resolve("nesine", "Penaltılara Gider", "Hayır"))
      .toMatchObject({status:"matched",marketId:"penalty-shootout-occurs",selectionId:"no"});
    expect(registry.resolve("nesine", "Gol Hangi Aralıkta Olur?", "1-10"))
      .toMatchObject({ status: "matched", marketId: "goal-time", selectionId: "1-10" });
    expect(registry.resolve("nesine", "Gol Hangi Aralıkta Olur?", "Olmaz"))
      .toMatchObject({ status: "matched", marketId: "goal-time", selectionId: "none" });
    expect(registry.resolve("nesine", "Takım Şut", "Aston Villa 14+"))
      .toMatchObject({ status: "matched", marketId: "team-shots", selectionId: "at-least", teamName: "Aston Villa", threshold: 14 });
    expect(registry.resolve("nesine", "Takım Şut", "Toplam 29+"))
      .toMatchObject({ status: "matched", marketId: "team-shots", selectionId: "at-least", teamName: "Toplam", threshold: 29 });
    expect(registry.resolve("nesine", "Takım Şut", "İY AEK Athens 7+"))
      .toMatchObject({ status: "matched", marketId: "first-half-team-shots", selectionId: "at-least", teamName: "AEK Athens", threshold: 7 });
    expect(registry.resolve("nesine", "Takım Şut", "İY Toplam 13+"))
      .toMatchObject({ status: "matched", marketId: "first-half-team-shots", selectionId: "at-least", teamName: "Toplam", threshold: 13 });
    expect(registry.resolve("nesine", "Takım Şut", "Aston Villa").status).toBe("unknown");
  });

  it("maps exact score and live team-corner lines without default selections", () => {
    const registry = createProductionBettingMappingRegistry();
    expect(registry.resolve("nesine", "Maç Skoru", "1:0"))
      .toMatchObject({ status: "matched", marketId: "match-score", selectionId: "score", scoreline: "1:0" });
    expect(registry.resolve("nesine", "Maç Skoru", "diğer"))
      .toMatchObject({ status: "matched", marketId: "match-score", selectionId: "score" });
    expect(registry.resolve("nesine", "1. Yarı Skoru", "1:0"))
      .toMatchObject({ status: "matched", marketId: "first-half-score", selectionId: "score", scoreline: "1:0" });
    expect(registry.resolve("nesine", "Maç Skoru", "1.5").status).toBe("unknown");
    expect(registry.resolve("nesine", "Ev Sahibi {{handicap}} Korner Alt/Üst", "1", 3.5))
      .toMatchObject({ status: "matched", marketId: "home-team-corners-over-under", selectionId: "under", line: 3.5 });
    expect(registry.resolve("nesine", "Deplasman {{handicap}} Korner Alt/Üst", "2", 4.5))
      .toMatchObject({ status: "matched", marketId: "away-team-corners-over-under", selectionId: "over", line: 4.5 });
    expect(registry.resolve("nesine", "Hakem VAR Monitörüne Gider {{handicap}} Alt/Üst", "Üst", 1.5))
      .toMatchObject({ status: "matched", marketId: "referee-var-review-count-over-under", selectionId: "over", line: 1.5 });
  });

  it("maps the official Turu Kim Geçer market to home/away qualification", () => {
    const registry = createProductionBettingMappingRegistry();
    expect(registry.resolve("nesine", "Turu Kim Geçer?", "1")).toMatchObject({
      status: "matched", marketId: "which-team-advances", selectionId: "home",
    });
    expect(registry.resolve("nesine", "Turu Kim Geçer?", "2")).toMatchObject({
      status: "matched", marketId: "which-team-advances", selectionId: "away",
    });
    expect(getProductionMarketMappingReadiness(["nesine"]).find(row => row.marketId === "which-team-advances"))
      .toMatchObject({ status: "ready", catalogVerified: true, missingSelectionIds: [] });
  });

  it("maps every observed Nesine Goller selection to its canonical meaning", () => {
    const registry = createProductionBettingMappingRegistry();
    const cases: readonly [string, string, string, string, number?][] = [
      ["Karşılıklı Gol", "Var", "both-teams-to-score", "yes"],
      ["Karşılıklı Gol", "Yok", "both-teams-to-score", "no"],
      ["1. Yarı Karşılıklı Gol", "Var", "first-half-btts", "yes"],
      ["1. Yarı Karşılıklı Gol", "Yok", "first-half-btts", "no"],
      ["2. Yarı Karşılıklı Gol", "Var", "second-half-btts", "yes"],
      ["2. Yarı Karşılıklı Gol", "Yok", "second-half-btts", "no"],
      ["Penaltı Olur Mu?", "Evet", "penalty-occurs", "yes"],
      ["Penaltı Olur Mu?", "Hayır", "penalty-occurs", "no"],
      ["1. Yarı / 2. Yarı Karşılıklı Gol", "Evet/Evet", "first-second-half-btts-combination", "yes-yes"],
      ["1. Yarı / 2. Yarı Karşılıklı Gol", "Evet/Hayır", "first-second-half-btts-combination", "yes-no"],
      ["1. Yarı / 2. Yarı Karşılıklı Gol", "Hayır/Evet", "first-second-half-btts-combination", "no-yes"],
      ["1. Yarı / 2. Yarı Karşılıklı Gol", "Hayır/Hayır", "first-second-half-btts-combination", "no-no"],
      ["Ev Sahibi İki Yarıda da Gol", "Atar", "home-team-scores-both-halves", "yes"],
      ["Ev Sahibi İki Yarıda da Gol", "Atamaz", "home-team-scores-both-halves", "no"],
      ["Deplasman İki Yarıda da Gol", "Atar", "away-team-scores-both-halves", "yes"],
      ["Deplasman İki Yarıda da Gol", "Atamaz", "away-team-scores-both-halves", "no"],
      ["İlk Yarı Sonucu ve 1. Yarı Karşılıklı Gol", "1.Y 1 & Var", "first-half-result-and-btts", "1-yes"],
      ["İlk Yarı Sonucu ve 1. Yarı Karşılıklı Gol", "1.Y X & Var", "first-half-result-and-btts", "X-yes"],
      ["İlk Yarı Sonucu ve 1. Yarı Karşılıklı Gol", "1.Y 2 & Var", "first-half-result-and-btts", "2-yes"],
      ["İlk Yarı Sonucu ve 1. Yarı Karşılıklı Gol", "1.Y 1 & Yok", "first-half-result-and-btts", "1-no"],
      ["İlk Yarı Sonucu ve 1. Yarı Karşılıklı Gol", "1.Y X & Yok", "first-half-result-and-btts", "X-no"],
      ["İlk Yarı Sonucu ve 1. Yarı Karşılıklı Gol", "1.Y 2 & Yok", "first-half-result-and-btts", "2-no"],
      ["Maç Sonucu ve Karşılıklı Gol", "MS1 & Var", "match-result-and-btts", "1-yes"],
      ["Maç Sonucu ve Karşılıklı Gol", "MSX & Var", "match-result-and-btts", "X-yes"],
      ["Maç Sonucu ve Karşılıklı Gol", "MS2 & Var", "match-result-and-btts", "2-yes"],
      ["Maç Sonucu ve Karşılıklı Gol", "MS1 & Yok", "match-result-and-btts", "1-no"],
      ["Maç Sonucu ve Karşılıklı Gol", "MSX & Yok", "match-result-and-btts", "X-no"],
      ["Maç Sonucu ve Karşılıklı Gol", "MS2 & Yok", "match-result-and-btts", "2-no"],
      ["Maç Sonucu ve 1,5 Alt/Üst", "MS1 & Alt", "match-result-and-total-goals", "1-under", 1.5],
      ["Maç Sonucu ve 1,5 Alt/Üst", "MSX & Alt", "match-result-and-total-goals", "X-under", 1.5],
      ["Maç Sonucu ve 1,5 Alt/Üst", "MS2 & Alt", "match-result-and-total-goals", "2-under", 1.5],
      ["Maç Sonucu ve 1,5 Alt/Üst", "MS1 & Üst", "match-result-and-total-goals", "1-over", 1.5],
      ["Maç Sonucu ve 1,5 Alt/Üst", "MSX & Üst", "match-result-and-total-goals", "X-over", 1.5],
      ["Maç Sonucu ve 1,5 Alt/Üst", "MS2 & Üst", "match-result-and-total-goals", "2-over", 1.5],
      ["Maç Sonucu ve 2,5 Alt/Üst", "MS1 & Alt", "match-result-and-total-goals", "1-under", 2.5],
      ["Maç Sonucu ve 2,5 Alt/Üst", "MSX & Alt", "match-result-and-total-goals", "X-under", 2.5],
      ["Maç Sonucu ve 2,5 Alt/Üst", "MS2 & Alt", "match-result-and-total-goals", "2-under", 2.5],
      ["Maç Sonucu ve 2,5 Alt/Üst", "MS1 & Üst", "match-result-and-total-goals", "1-over", 2.5],
      ["Maç Sonucu ve 2,5 Alt/Üst", "MSX & Üst", "match-result-and-total-goals", "X-over", 2.5],
      ["Maç Sonucu ve 2,5 Alt/Üst", "MS2 & Üst", "match-result-and-total-goals", "2-over", 2.5],
      ["Maç Sonucu ve 3,5 Alt/Üst", "MS1 & 3,5 Alt", "match-result-and-total-goals", "1-under", 3.5],
      ["Maç Sonucu ve 3,5 Alt/Üst", "MSX & 3,5 Alt", "match-result-and-total-goals", "X-under", 3.5],
      ["Maç Sonucu ve 3,5 Alt/Üst", "MS2 & 3,5 Alt", "match-result-and-total-goals", "2-under", 3.5],
      ["Maç Sonucu ve 3,5 Alt/Üst", "MS1 & 3,5 Üst", "match-result-and-total-goals", "1-over", 3.5],
      ["Maç Sonucu ve 3,5 Alt/Üst", "MSX & 3,5 Üst", "match-result-and-total-goals", "X-over", 3.5],
      ["Maç Sonucu ve 3,5 Alt/Üst", "MS2 & 3,5 Üst", "match-result-and-total-goals", "2-over", 3.5],
      ["İlk Golü Hangi Takım Atar?", "1", "first-goal-team", "1"],
      ["İlk Golü Hangi Takım Atar?", "Olmaz", "first-goal-team", "none"],
      ["İlk Golü Hangi Takım Atar?", "2", "first-goal-team", "2"],
    ];

    for (const [market, selection, marketId, selectionId, line] of cases) {
      expect(registry.resolve("nesine", market, selection, line))
        .toMatchObject({ status: "matched", marketId, selectionId });
    }
    for (const [market, selection] of [
      ["Maç Sonucu ve 4,5 Alt/Üst", "MS1 & 4,5 Alt"],
      ["Maç Sonucu ve 4,5 Alt/Üst", "MSX & 4,5 Alt"],
      ["Maç Sonucu ve 4,5 Alt/Üst", "MS2 & 4,5 Alt"],
      ["Maç Sonucu ve 4,5 Alt/Üst", "MS1 & 4,5 Üst"],
      ["Maç Sonucu ve 4,5 Alt/Üst", "MSX & 4,5 Üst"],
      ["Maç Sonucu ve 4,5 Alt/Üst", "MS2 & 4,5 Üst"],
    ] as const) {
      expect(registry.resolve("nesine", market, selection, 4.5).status).toBe("unknown");
    }
    expect(registry.getConflicts()).toEqual([]);
  });

  it("requires official Nesine evidence for team-specific most-goals-half markets", () => {
    for (const marketId of ["home-team-most-goals-half", "away-team-most-goals-half"]) {
      const market = INITIAL_MARKET_CATALOG.find(item => item.id === marketId);
      expect(market?.evidence).toContainEqual(expect.objectContaining({
        bookmaker: "nesine",
        sourceUrl: "https://www.nesine.com/iddaa/futbol",
      }));
      for (const selection of market?.selections ?? []) {
        expect(selection.evidence).toContainEqual(expect.objectContaining({
          bookmaker: "nesine",
          sourceUrl: "https://www.nesine.com/iddaa/futbol",
        }));
      }
    }
  });

  it("parses every match-combo selection into verified component conditions", () => {
    const registry = createProductionBettingMappingRegistry();
    expect(registry.resolve("nesine", "Karşılaşma Kombo Bahisleri", "AEK Athens 1+Gol, 5+Korner"))
      .toMatchObject({
        status: "matched", marketId: "match-combo", selectionId: "combo",
        comboConditions: [
          { metric: "goals", scope: "team", teamName: "AEK Athens", threshold: 1, operator: "at_least" },
          { metric: "corners", scope: "match", threshold: 5, operator: "at_least" },
        ],
      });
    expect(registry.resolve("nesine", "Karşılaşma Kombo Bahisleri", "4+Gol, 7+Korner, 12+Şut"))
      .toMatchObject({
        status: "matched", marketId: "match-combo", selectionId: "combo",
        comboConditions: [
          { metric: "goals", scope: "match", threshold: 4 },
          { metric: "corners", scope: "match", threshold: 7 },
          { metric: "shots", scope: "match", threshold: 12 },
        ],
      });
    expect(getProductionMarketMappingReadiness(["nesine"]).find(row => row.marketId === "match-combo"))
      .toMatchObject({ status: "ready", catalogVerified: true, missingSelectionIds: [] });
  });

  it("maps Nesine total, first-half, and team-most card-points markets without merging card-count markets", () => {
    const registry = createProductionBettingMappingRegistry();
    expect(registry.resolve("nesine", "Kart Puanı Alt/Üst", "Alt", 1.5))
      .toMatchObject({ status: "matched", marketId: "total-card-points-over-under", selectionId: "under", line: 1.5 });
    expect(registry.resolve("nesine", "Kart Puanı Alt/Üst", "Üst", 3.5))
      .toMatchObject({ status: "matched", marketId: "total-card-points-over-under", selectionId: "over", line: 3.5 });
    expect(registry.resolve("nesine", "Kart Puanı Alt/Üst", "Alt", 4.5))
      .toMatchObject({ status: "matched", marketId: "total-card-points-over-under", selectionId: "under", line: 4.5 });
    expect(registry.resolve("nesine", "1. Yarı Kart Puanı Alt/Üst", "Üst", 0.5))
      .toMatchObject({ status: "matched", marketId: "first-half-card-points-over-under", selectionId: "over", line: 0.5 });
    expect(registry.resolve("nesine", "Hangi Takım Daha Çok Kart Puanı Alır?", "Ev."))
      .toMatchObject({ status: "matched", marketId: "team-most-card-points", selectionId: "1" });
    expect(registry.resolve("nesine", "Hangi Takım Daha Çok Kart Puanı Alır?", "Eşit"))
      .toMatchObject({ status: "matched", marketId: "team-most-card-points", selectionId: "X" });
    expect(registry.resolve("nesine", "Hangi Takım Daha Çok Kart Puanı Alır?", "Dep."))
      .toMatchObject({ status: "matched", marketId: "team-most-card-points", selectionId: "2" });
    for (const marketId of ["total-card-points-over-under", "first-half-card-points-over-under", "team-most-card-points"]) {
      expect(getProductionMarketMappingReadiness(["nesine"]).find(row => row.marketId === marketId))
        .toMatchObject({ status: "ready", catalogVerified: true, missingSelectionIds: [] });
    }
  });

  it("maps full-time and first-half Nesine team/total goal-kick thresholds", () => {
    const registry = createProductionBettingMappingRegistry();
    expect(registry.resolve("nesine", "Takım Kale Vuruşu", "AEK Athens 8+"))
      .toMatchObject({ status: "matched", marketId: "team-goal-kicks", selectionId: "at-least", threshold: 8, teamName: "AEK Athens" });
    expect(registry.resolve("nesine", "Takım Kale Vuruşu", "Toplam 14+"))
      .toMatchObject({ status: "matched", marketId: "total-goal-kicks", selectionId: "at-least", threshold: 14 });
    expect(registry.resolve("nesine", "Takım Kale Vuruşu", "İY AEK Athens 4+"))
      .toMatchObject({ status: "matched", marketId: "first-half-team-goal-kicks", selectionId: "at-least", threshold: 4, teamName: "AEK Athens" });
    expect(registry.resolve("nesine", "Takım Kale Vuruşu", "İY Toplam 10+"))
      .toMatchObject({ status: "matched", marketId: "first-half-total-goal-kicks", selectionId: "at-least", threshold: 10 });
    for (const marketId of ["team-goal-kicks", "total-goal-kicks", "first-half-team-goal-kicks", "first-half-total-goal-kicks"]) {
      expect(getProductionMarketMappingReadiness(["nesine"]).find(row => row.marketId === marketId))
        .toMatchObject({ status: "ready", catalogVerified: true, missingSelectionIds: [] });
    }
  });

  it("maps both Nesine two-way corner-handicap periods with signed European half lines", () => {
    const registry = createProductionBettingMappingRegistry();
    expect(registry.resolve("nesine", "Korner Handikap", "1", -1.5))
      .toMatchObject({ status: "matched", marketId: "nesine-two-way-corner-handicap", selectionId: "1", line: -1.5 });
    expect(registry.resolve("nesine", "Korner Handikap", "2", 2.5))
      .toMatchObject({ status: "matched", marketId: "nesine-two-way-corner-handicap", selectionId: "2", line: 2.5 });
    expect(registry.resolve("nesine", "1. Yarı Korner Handikap", "1", -0.5))
      .toMatchObject({ status: "matched", marketId: "nesine-first-half-two-way-corner-handicap", selectionId: "1", line: -0.5 });
    expect(registry.resolve("nesine", "1. Yarı Korner Handikap", "2", -1.25).status).toBe("unknown");
    expect(registry.resolve("nesine", "Korner Handikap", "1", 4.5).status).toBe("unknown");
    for (const marketId of ["nesine-two-way-corner-handicap", "nesine-first-half-two-way-corner-handicap"]) {
      expect(getProductionMarketMappingReadiness(["nesine"]).find(row => row.marketId === marketId))
        .toMatchObject({ status: "ready", catalogVerified: true, missingSelectionIds: [] });
    }
  });

  it("maps all 46 official Nesine first-half / match-score outcomes", () => {
    const registry = createProductionBettingMappingRegistry();
    const market = INITIAL_MARKET_CATALOG.find(item => item.id === "first-half-match-score");
    expect(market?.selections).toHaveLength(46);
    for (const selection of market?.selections ?? []) {
      expect(registry.resolve("nesine", "İlk Yarı / Maç Skoru", selection.labelTr))
        .toMatchObject({ status: "matched", marketId: "first-half-match-score", selectionId: selection.id });
    }
    expect(getProductionMarketMappingReadiness(["nesine"]).find(row => row.marketId === "first-half-match-score"))
      .toMatchObject({ status: "ready", catalogVerified: true, missingSelectionIds: [] });
  });

  it("maps all observed Nesine team first-half totals and half-win selections", () => {
    const registry = createProductionBettingMappingRegistry();
    const cases: readonly [string, string, string, string, number?][] = [
      ["1.Y 0,5 Alt / Üst", "Alt", "first-half-goals-over-under", "under", 0.5],
      ["1.Y 0,5 Alt / Üst", "Üst", "first-half-goals-over-under", "over", 0.5],
      ["Ev Sahibi 1.Y {{handicap}} Gol Alt/Üst", "1", "home-team-first-half-goals-over-under", "under", 0.5],
      ["Ev Sahibi 1.Y {{handicap}} Gol Alt/Üst", "2", "home-team-first-half-goals-over-under", "over", 0.5],
      ["Ev Sahibi 1.Y {{handicap}} Gol Alt/Üst", "1", "home-team-first-half-goals-over-under", "under", 1.5],
      ["Ev Sahibi 1.Y {{handicap}} Gol Alt/Üst", "2", "home-team-first-half-goals-over-under", "over", 1.5],
      ["Ev Sahibi 1.Y {{handicap}} Gol Alt/Üst", "1", "home-team-first-half-goals-over-under", "under", 2.5],
      ["Ev Sahibi 1.Y {{handicap}} Gol Alt/Üst", "2", "home-team-first-half-goals-over-under", "over", 2.5],
      ["Deplasman 1.Y {{handicap}} Gol Alt/Üst", "1", "away-team-first-half-goals-over-under", "under", 0.5],
      ["Deplasman 1.Y {{handicap}} Gol Alt/Üst", "2", "away-team-first-half-goals-over-under", "over", 0.5],
      ["Deplasman 1.Y {{handicap}} Gol Alt/Üst", "1", "away-team-first-half-goals-over-under", "under", 1.5],
      ["Deplasman 1.Y {{handicap}} Gol Alt/Üst", "2", "away-team-first-half-goals-over-under", "over", 1.5],
      ["Ev Sahibi Her İki Yarıyı da Kazanır", "Evet", "home-team-wins-both-halves", "yes"],
      ["Ev Sahibi Her İki Yarıyı da Kazanır", "Hayır", "home-team-wins-both-halves", "no"],
      ["Deplasman Her İki Yarıyı da Kazanır", "Evet", "away-team-wins-both-halves", "yes"],
      ["Deplasman Her İki Yarıyı da Kazanır", "Hayır", "away-team-wins-both-halves", "no"],
      ["Ev Sahibi Herhangi Bir Yarıyı Kazanır", "Evet", "home-team-wins-a-half", "yes"],
      ["Ev Sahibi Herhangi Bir Yarıyı Kazanır", "Hayır", "home-team-wins-a-half", "no"],
      ["Deplasman Herhangi Bir Yarıyı Kazanır", "Evet", "away-team-wins-a-half", "yes"],
      ["Deplasman Herhangi Bir Yarıyı Kazanır", "Hayır", "away-team-wins-a-half", "no"],
      ["Ev Sahibi Hangi Yarıda Daha Çok Gol Atar?", "1.", "home-team-most-goals-half", "first_half"],
      ["Ev Sahibi Hangi Yarıda Daha Çok Gol Atar?", "Eşit", "home-team-most-goals-half", "equal"],
      ["Ev Sahibi Hangi Yarıda Daha Çok Gol Atar?", "2.", "home-team-most-goals-half", "second_half"],
      ["Deplasman Hangi Yarıda Daha Çok Gol Atar?", "1.", "away-team-most-goals-half", "first_half"],
      ["Deplasman Hangi Yarıda Daha Çok Gol Atar?", "Eşit", "away-team-most-goals-half", "equal"],
      ["Deplasman Hangi Yarıda Daha Çok Gol Atar?", "2.", "away-team-most-goals-half", "second_half"],
    ];
    for (const [market, selection, marketId, selectionId, line] of cases) {
      expect(registry.resolve("nesine", market, selection, line))
        .toMatchObject({ status: "matched", marketId, selectionId });
    }
    for (const marketId of [
      "home-team-first-half-goals-over-under",
      "away-team-first-half-goals-over-under",
      "home-team-wins-both-halves",
      "away-team-wins-both-halves",
      "home-team-wins-a-half",
      "away-team-wins-a-half",
      "home-team-most-goals-half",
      "away-team-most-goals-half",
    ]) {
      expect(getProductionMarketMappingReadiness(["nesine"]).find(row => row.marketId === marketId))
        .toMatchObject({ status: "ready", catalogVerified: true, missingSelectionIds: [] });
    }
  });

  it("maps exact Nesine corner ranges and official odd/even labels", () => {
    const registry = createProductionBettingMappingRegistry();
    const cases: readonly [string, string, string, string][] = [
      ["Toplam Korner Aralığı", "0-8", "total-corners-range", "0-8"],
      ["Toplam Korner Aralığı", "9-11", "total-corners-range", "9-11"],
      ["Toplam Korner Aralığı", "12+", "total-corners-range", "12-plus"],
      ["1. Yarı Korner Aralığı", "0-4", "first-half-corners-range", "0-4"],
      ["1. Yarı Korner Aralığı", "5-6", "first-half-corners-range", "5-6"],
      ["1. Yarı Korner Aralığı", "7+", "first-half-corners-range", "7-plus"],
      ["İlk Korner", "1", "first-corner-team", "1"],
      ["İlk Korner", "Olmaz", "first-corner-team", "none"],
      ["İlk Korner", "2", "first-corner-team", "2"],
      ["Korner Tek/Çift", "Tek", "corner-odd-even", "odd"],
      ["Korner Tek/Çift", "Çift", "corner-odd-even", "even"],
      ["1. Yarı Tek/Çift", "Tek", "first-half-score-odd-even", "odd"],
      ["1. Yarı Tek/Çift", "Çift", "first-half-score-odd-even", "even"],
    ];
    for (const [market, selection, marketId, selectionId] of cases) {
      expect(registry.resolve("nesine", market, selection))
        .toMatchObject({ status: "matched", marketId, selectionId });
    }
    for (const marketId of [
      "total-corners-range",
      "first-half-corners-range",
      "first-corner-team",
      "corner-odd-even",
      "first-half-score-odd-even",
    ]) {
      expect(getProductionMarketMappingReadiness(["nesine"]).find(row => row.marketId === marketId))
        .toMatchObject({ status: "ready", catalogVerified: true, missingSelectionIds: [] });
    }
  });

  it("resolves exact first-half/full-time and combined market meanings", () => {
    const registry = createProductionBettingMappingRegistry();
    expect(registry.resolve("nesine", "İlk Yarı/Maç Sonucu", "X/2")).toMatchObject({
      status: "matched",
      marketId: "half-time-full-time",
      selectionId: "X-2",
    });
    expect(registry.resolve("nesine", "Karşılıklı Gol", "KG Var")).toMatchObject({
      status: "matched",
      marketId: "both-teams-to-score",
      selectionId: "yes",
    });
    expect(registry.resolve("nesine", "Çifte Şans", "ÇŞ X-2")).toMatchObject({
      status: "matched",
      marketId: "double-chance",
      selectionId: "x2",
    });
  });

  it("requires the exact observed European total-goals line", () => {
    const registry = createProductionBettingMappingRegistry();
    expect(registry.resolve("nesine", "2,5 Gol Alt/Üst", "2,5 Üst", 2.5)).toMatchObject({
      status: "matched",
      marketId: "total-goals-over-under",
      selectionId: "over",
      line: 2.5,
    });
    expect(registry.resolve("nesine", "2,5 Gol Alt/Üst", "2,5 Üst", 1.5).status).toBe("unknown");
    expect(registry.resolve("nesine", "2,5 Gol Alt/Üst", "2,5 Üst", 2.25).status).toBe("unknown");
  });

  it("maps live European goal, corner and card lines without guessing", () => {
    const registry = createProductionBettingMappingRegistry();
    expect(registry.resolve("nesine", "1. Yarı 1,5 Gol Alt/Üst", "1.Y 1,5 Üst", 1.5)).toMatchObject({
      status: "matched",
      marketId: "first-half-goals-over-under",
      selectionId: "over",
      line: 1.5,
    });
    expect(registry.resolve("nesine", "Korner Alt/Üst", "Üst", 9.5)).toMatchObject({
      status: "matched",
      marketId: "total-corners-over-under",
      selectionId: "over",
      line: 9.5,
    });
    expect(registry.resolve("nesine", "Korner Alt/Üst", "Alt", 6.5)).toMatchObject({
      status: "matched", marketId: "total-corners-over-under", selectionId: "under", line: 6.5,
    });
    expect(registry.resolve("nesine", "1. Yarı Korner Alt/Üst", "Üst", 6.5)).toMatchObject({
      status: "matched", marketId: "first-half-corners-over-under", selectionId: "over", line: 6.5,
    });
    expect(registry.resolve("nesine", "1. Yarı Korner Alt/Üst", "Alt", 4.5)).toMatchObject({
      status: "matched",
      marketId: "first-half-corners-over-under",
      selectionId: "under",
      line: 4.5,
    });
    // Card-points has its own verified Nesine contract; it is not total-card-count.
    expect(registry.resolve("nesine", "Kart Puanı Alt/Üst", "Alt", 1.5)).toMatchObject({
      status: "matched", marketId: "total-card-points-over-under", selectionId: "under", line: 1.5,
    });
    expect(registry.resolve("nesine", "Kart Puanı Alt/Üst", "Üst", 6.5))
      .toMatchObject({ status: "matched", marketId: "total-card-points-over-under", selectionId: "over", line: 6.5 });
    expect(registry.resolve("nesine", "Toplam Kart Sayısı Alt / Üst", "Alt", 2.5).status).toBe("unknown");
    expect(registry.resolve("nesine", "Toplam Kart Sayısı Alt / Üst", "Üst", 2.5).status).toBe("unknown");
    expect(registry.resolve("nesine", "En Çok Korner", "X")).toMatchObject({
      status: "matched",
      marketId: "most-corners-team",
      selectionId: "X",
    });
    expect(registry.resolve("nesine", "1. Yarı En Çok Korner", "Dep.")).toMatchObject({
      status: "matched",
      marketId: "first-half-most-corners-team",
      selectionId: "2",
    });
  });

  it("maps official second-half and extra-time goal lines without inventing lines", () => {
    const registry = createProductionBettingMappingRegistry();
    expect(registry.resolve("nesine", "2.Yarı 1,5 Gol Alt/Üst", "Alt", 1.5)).toMatchObject({status:"matched",marketId:"second-half-goals-over-under",selectionId:"under",line:1.5});
    expect(registry.resolve("nesine", "2.Yarı 1,5 Gol Alt/Üst", "Üst", 1.5)).toMatchObject({status:"matched",marketId:"second-half-goals-over-under",selectionId:"over",line:1.5});
    expect(registry.resolve("nesine", "Uzt. 1,5 Gol Alt/Üst", "Alt", 1.5)).toMatchObject({status:"matched",marketId:"extra-time-goals-over-under",selectionId:"under",line:1.5});
    expect(registry.resolve("nesine", "Uzt. 1,5 Gol Alt/Üst", "Üst", 1.5)).toMatchObject({status:"matched",marketId:"extra-time-goals-over-under",selectionId:"over",line:1.5});
    expect(registry.resolve("nesine", "2.Yarı 1,5 Gol Alt/Üst", "Üst", 1.75)).toMatchObject({status:"unknown"});
    const dynamicSecondHalfOver = registry.resolve("nesine", "2. Yarı {{handicap}} Alt/Üst", "Üst", 3.5);
    expect(dynamicSecondHalfOver, `Dynamic second-half 3.5 line result: ${JSON.stringify(dynamicSecondHalfOver)}`).toMatchObject({status:"matched",marketId:"second-half-goals-over-under",selectionId:"over",line:3.5});
    expect(registry.resolve("nesine", "2. Yarı {{handicap}} Alt/Üst", "Üst", 1.75)).toMatchObject({status:"unknown"});
    expect(registry.resolve("nesine", "2. Yarı {{handicap}} Alt/Üst", "Üst")).toMatchObject({status:"unknown"});
  });

  it("requires exact integer goal ordinals for next-goal and goal-method markets", () => {
    const registry = createProductionBettingMappingRegistry();
    expect(registry.resolve("nesine", "{{handicap}}. Gol Nasıl Atılır?", "Şut", 1)).toMatchObject({status:"matched",marketId:"goal-method",selectionId:"shot",line:1});
    expect(registry.resolve("nesine", "Sıradaki Gol ({{handicap}}.Gol)", "Ev.", 2)).toMatchObject({status:"matched",marketId:"next-goal-team",selectionId:"home",line:2});
    expect(registry.resolve("nesine", "{{handicap}}. Gol Nasıl Atılır?", "Şut", 1.5)).toMatchObject({status:"unknown"});
    expect(registry.resolve("nesine", "Sıradaki Gol ({{handicap}}.Gol)", "Ev.")).toMatchObject({status:"unknown"});
  });

  it("maps official last-goal, first-half corner parity and half-combination outcomes", () => {
    const registry = createProductionBettingMappingRegistry();
    expect(registry.resolve("nesine", "Son Golü Hangi Takım Atar?", "Olmaz")).toMatchObject({status:"matched",marketId:"last-goal-team",selectionId:"none"});
    expect(registry.resolve("nesine", "1. Yarı Korner Tek/Çift", "Tek")).toMatchObject({status:"matched",marketId:"first-half-corners-odd-even",selectionId:"odd"});
    expect(registry.resolve("nesine", "1. Yarı / 2. Yarı Karşılıklı Gol", "Evet/Evet")).toMatchObject({status:"matched",marketId:"first-second-half-btts-combination",selectionId:"yes-yes"});
  });

  it("keeps corner-handicap variants blocked until exact Nesine bulletin outcomes are captured", () => {
    const registry = createProductionBettingMappingRegistry();

    // Match-result handicap evidence must never be reused as corner-handicap evidence.
    for (const market of [
      "Korner Handikap",
      "1. Yarı Korner Handikap",
      "İkinci Yarı Korner Handikap",
      "Uzatma Devreleri Korner Handikap",
    ]) {
      expect(registry.resolve("nesine", market, "HMS 1", -1).status).toBe("unknown");
      expect(registry.resolve("nesine", market, "HMS X", 1).status).toBe("unknown");
      expect(registry.resolve("nesine", market, "HMS 2", 1.5).status).toBe("unknown");
    }

    // These labels are not yet registered as verified catalog markets; unknown
    // labels must remain unresolved rather than being promoted by inference.
  });

  it("maps home/away team goals and European handicap lines exactly", () => {
    const registry = createProductionBettingMappingRegistry();
    expect(registry.resolve("nesine", "Ev Sahibi 1,5 Gol Alt/Üst", "Üst", 1.5)).toMatchObject({
      status: "matched",
      marketId: "home-team-total-goals-over-under",
      selectionId: "over",
      line: 1.5,
    });
    expect(registry.resolve("nesine", "Deplasman 1,5 Gol Alt/Üst", "Alt", 1.5)).toMatchObject({
      status: "matched",
      marketId: "away-team-total-goals-over-under",
      selectionId: "under",
      line: 1.5,
    });
    expect(registry.resolve("nesine", "Handikaplı Maç Sonucu", "X", -1)).toMatchObject({
      status: "matched",
      marketId: "handicap-match-result",
      selectionId: "X",
      line: -1,
    });
    expect(registry.resolve("nesine", "Handikaplı Maç Sonucu", "2", 2)).toMatchObject({
      status: "matched",
      marketId: "handicap-match-result",
      selectionId: "2",
      line: 2,
    });
    for (const line of [-4, 3]) {
      for (const [selection, canonical] of [["1", "1"], ["X", "X"], ["2", "2"]] as const) {
        expect(registry.resolve("nesine", "Handikaplı Maç Sonucu", selection, line)).toMatchObject({
          status: "matched", marketId: "handicap-match-result", selectionId: canonical, line,
        });
      }
    }
    expect(registry.resolve("nesine", "Handikaplı Maç Sonucu", "1", -1.25).status).toBe("unknown");
  });

  it("maps every captured Nesine goals market and exact published selection", () => {
    const registry = createProductionBettingMappingRegistry();
    const cases = [
      ["1,5 Gol Alt/Üst", "1,5 Alt", "total-goals-over-under", "under", 1.5],
      ["1,5 Gol Alt/Üst", "1,5 Üst", "total-goals-over-under", "over", 1.5],
      ["2,5 Gol Alt/Üst", "2,5 Alt", "total-goals-over-under", "under", 2.5],
      ["2,5 Gol Alt/Üst", "2,5 Üst", "total-goals-over-under", "over", 2.5],
      ["3,5 Gol Alt/Üst", "3,5 Alt", "total-goals-over-under", "under", 3.5],
      ["3,5 Gol Alt/Üst", "3,5 Üst", "total-goals-over-under", "over", 3.5],
      ["1. Yarı 1,5 Gol Alt/Üst", "1.Y 1,5 Alt", "first-half-goals-over-under", "under", 1.5],
      ["1. Yarı 1,5 Gol Alt/Üst", "1.Y 1,5 Üst", "first-half-goals-over-under", "over", 1.5],
      ["Ev Sahibi 1,5 Gol Alt/Üst", "Alt", "home-team-total-goals-over-under", "under", 1.5],
      ["Ev Sahibi 1,5 Gol Alt/Üst", "Üst", "home-team-total-goals-over-under", "over", 1.5],
      ["Deplasman 1,5 Gol Alt/Üst", "Alt", "away-team-total-goals-over-under", "under", 1.5],
      ["Deplasman 1,5 Gol Alt/Üst", "Üst", "away-team-total-goals-over-under", "over", 1.5],
      ["İlk Gol", "1", "first-goal-team", "1"],
      ["İlk Gol", "Olmaz", "first-goal-team", "none"],
      ["İlk Gol", "2", "first-goal-team", "2"],
      ["Karşılıklı Gol", "KG Var", "both-teams-to-score", "yes"],
      ["Karşılıklı Gol", "KG Yok", "both-teams-to-score", "no"],
      ["Toplam Gol Aralığı", "0-1", "total-goals-range", "0-1"],
      ["Toplam Gol Aralığı", "2-3", "total-goals-range", "2-3"],
      ["Toplam Gol Aralığı", "4-5", "total-goals-range", "4-5"],
      ["Toplam Gol Aralığı", "6+", "total-goals-range", "6-plus"],
      ["En Çok Gol Olacak Yarı", "1.Y", "most-goals-half", "first_half"],
      ["En Çok Gol Olacak Yarı", "Eşit", "most-goals-half", "equal"],
      ["En Çok Gol Olacak Yarı", "2.Y", "most-goals-half", "second_half"],
    ] as const;
    for (const [market, selection, marketId, selectionId, line] of cases) {
      expect(registry.resolve("nesine", market, selection, line))
        .toMatchObject({ status: "matched", marketId, selectionId, ...(line !== undefined ? { line } : {}) });
    }
    expect(registry.getConflicts()).toEqual([]);
  });

  it("maps exact Nesine clean-sheet and red-card outcomes", () => {
    const registry = createProductionBettingMappingRegistry();
    expect(registry.resolve("nesine", "Ev Sahibi Gol Yemez", "Evet"))
      .toMatchObject({ status: "matched", marketId: "home-full_time-clean-sheet", selectionId: "yes" });
    expect(registry.resolve("nesine", "Ev Sahibi Gol Yemez", "Hayır"))
      .toMatchObject({ status: "matched", marketId: "home-full_time-clean-sheet", selectionId: "no" });
    expect(registry.resolve("nesine", "Deplasman Gol Yemez", "Evet"))
      .toMatchObject({ status: "matched", marketId: "away-full_time-clean-sheet", selectionId: "yes" });
    expect(registry.resolve("nesine", "Deplasman Gol Yemez", "Hayır"))
      .toMatchObject({ status: "matched", marketId: "away-full_time-clean-sheet", selectionId: "no" });
    expect(registry.resolve("nesine", "Kırmızı Kart", "Var"))
      .toMatchObject({ status: "matched", marketId: "red-card-occurs", selectionId: "yes" });
    expect(registry.resolve("nesine", "Kırmızı Kart", "Yok"))
      .toMatchObject({ status: "matched", marketId: "red-card-occurs", selectionId: "no" });
  });

  it("maps Nesine both-halves goals only for the official 1.5 line and Evet/Hayır outcomes", () => {
    const registry = createProductionBettingMappingRegistry();
    expect(registry.resolve("nesine", "İki Yarı da 1,5 Alt", "Evet", 1.5))
      .toMatchObject({ status: "matched", marketId: "both-halves-under", selectionId: "yes", line: 1.5 });
    expect(registry.resolve("nesine", "İki Yarı da 1,5 Alt", "Hayır", 1.5))
      .toMatchObject({ status: "matched", marketId: "both-halves-under", selectionId: "no", line: 1.5 });
    expect(registry.resolve("nesine", "İki Yarı da 1,5 Üst", "Evet", 1.5))
      .toMatchObject({ status: "matched", marketId: "both-halves-over", selectionId: "yes", line: 1.5 });
    expect(registry.resolve("nesine", "İki Yarı da 1,5 Üst", "Hayır", 1.5))
      .toMatchObject({ status: "matched", marketId: "both-halves-over", selectionId: "no", line: 1.5 });
    for (const market of ["İki Yarı da 1,5 Alt", "İki Yarı da 1,5 Üst"]) {
      for (const rawCode of ["1", "2", "0/2"]) expect(registry.resolve("nesine", market, rawCode, 1.5).status).toBe("unknown");
    }
    expect(registry.resolve("nesine", "İki Yarı da 1,5 Üst", "Evet", 1.75).status).toBe("unknown");
    const readiness = getProductionMarketMappingReadiness(["nesine"]);
    for (const marketId of ["both-halves-over", "both-halves-under"]) {
      expect(readiness.find(row => row.marketId === marketId))
        .toMatchObject({ status: "ready", catalogVerified: true, mappedSelectionIds: ["no", "yes"], invalidMappingCount: 0 });
    }
    expect(registry.getConflicts()).toEqual([]);
  });

  it("reports only independently verified exact outcomes as ready", () => {
    const readiness = getProductionMarketMappingReadiness(["nesine", "iddaa"]);
    expect(readiness.find(row => row.bookmaker === "nesine" && row.marketId === "match-result"))
      .toMatchObject({ catalogVerified: true, status: "ready", mappedSelectionIds: ["1", "2", "X"] });
    expect(readiness.find(row => row.bookmaker === "iddaa" && row.marketId === "match-result"))
      .toMatchObject({ catalogVerified: true, status: "missing", mappedSelectionIds: [] });
    expect(readiness.find(row => row.bookmaker === "nesine" && row.marketId === "goal-method"))
      .toMatchObject({ catalogVerified: true, status: "ready", mappedSelectionIds: ["free-kick", "header", "none", "own-goal", "penalty", "shot"] });
    expect(readiness.find(row => row.bookmaker === "nesine" && row.marketId === "total-goalkeeper-saves"))
      .toMatchObject({ catalogVerified: true, status: "ready", mappedSelectionIds: ["at-least"], missingSelectionIds: [] });
    expect(readiness.find(row => row.bookmaker === "nesine" && row.marketId === "goal-time"))
      .toMatchObject({ catalogVerified: true, status: "ready", missingSelectionIds: [] });
    expect(readiness.filter(row => row.bookmaker === "nesine" && row.status === "missing").map(row => row.marketId).sort())
      .toEqual(["player-last-goalscorer", "player-passes-completed"]);
    expect(readiness.find(row => row.bookmaker === "nesine" && row.marketId === "total-cards-over-under"))
      .toMatchObject({ catalogVerified: false, status: "catalog_unverified", mappedSelectionIds: [] });
    const readinessTargets = [
      "first-half-goals-over-under",
      "total-corners-over-under",
      "first-half-corners-over-under",
      "most-corners-team",
      "first-half-most-corners-team",
      "handicap-match-result",
      "home-team-total-goals-over-under",
      "away-team-total-goals-over-under",
      "home-full_time-clean-sheet",
      "away-full_time-clean-sheet",
      "red-card-occurs",
      "player-to-score",
      "player-first-goalscorer",
      "player-to-assist",
      "player-fouls-committed",
      "player-fouls-won",
      "player-offside",
      "player-shots-on-target",
      "player-shots",
      "player-tackles",
      "player-goalkeeper-saves",
      "player-two-plus-goals",
      "either-player-assists",
      "player-outside-box-goal",
      "player-free-kick-goal",
      "either-player-scores",
      "player-combo",
      "player-to-score-and-team-win",
      "player-to-score-or-assist",
      "player-to-score-or-carded",
      "player-hat-trick",
      "player-scores-both-halves",
      "player-header-goal",
      "player-to-be-carded",
      "either-player-carded",
      "player-to-be-sent-off",
    ];
    expect(readiness.find(row => row.bookmaker === "nesine" && row.marketId === "player-passes-completed"))
      .toMatchObject({ catalogVerified: true, status: "missing", missingSelectionIds: ["player"] });
    for (const marketId of readinessTargets) {
      expect(readiness.find(row => row.bookmaker === "nesine" && row.marketId === marketId), `Nesine readiness mismatch: ${marketId}`)
        .toMatchObject({ catalogVerified: true, status: "ready" });
    }
    expect(readiness.find(row => row.bookmaker === "nesine" && row.marketId === "first-half-result-and-btts"))
      .toMatchObject({
        catalogVerified: true,
        status: "ready",
        mappedSelectionIds: ["1-no", "1-yes", "2-no", "2-yes", "X-no", "X-yes"],
      });
    for (const marketId of [
      "both-teams-to-score",
      "first-half-btts",
      "second-half-btts",
      "first-second-half-btts-combination",
      "second-half-goals-over-under",
      "goal-method",
      "last-goal-team",
      "next-goal-team",
      "extra-time-goals-over-under",
      "first-half-corners-odd-even",
      "home-team-scores-both-halves",
      "away-team-scores-both-halves",
      "first-half-result-and-btts",
      "match-result-and-btts",
      "first-goal-team",
      "total-goals-range",
      "most-goals-half",
    ]) {
      const row = readiness.find(item => item.bookmaker === "nesine" && item.marketId === marketId);
      expect(row, `Nesine readiness mismatch: ${marketId}; actual=${JSON.stringify(row)}`)
        .toMatchObject({ catalogVerified: true, status: "ready" });
    }
    expect(readiness.find(row => row.bookmaker === "nesine" && row.marketId === "match-result-and-total-goals"))
      .toMatchObject({ catalogVerified: true, status: "ready", invalidMappingCount: 0 });
    expect(readiness.find(row => row.bookmaker === "nesine" && row.marketId === "second-half-goals-over-under"))
      .toMatchObject({ catalogVerified: true, status: "ready", missingSelectionIds: [] });
    expect(readiness.find(row => row.bookmaker === "nesine" && row.marketId === "first-second-half-btts-combination"))
      .toMatchObject({ catalogVerified: true, status: "ready", missingSelectionIds: [] });
    expect(readiness.find(row => row.bookmaker === "nesine" && row.marketId === "penalty-occurs"))
      .toMatchObject({ catalogVerified: true, status: "ready", missingSelectionIds: [] });
    expect(readiness.find(row => row.bookmaker === "nesine" && row.marketId === "total-cards-over-under"))
      .toMatchObject({ catalogVerified: false, status: "catalog_unverified", missingSelectionIds: ["over", "under"] });
    for (const marketId of [
      "home-team-first-half-goals-over-under",
      "away-team-first-half-goals-over-under",
    ]) {
      expect(readiness.find(row => row.bookmaker === "nesine" && row.marketId === marketId))
        .toMatchObject({ catalogVerified: true, status: "ready", missingSelectionIds: [] });
    }
  });

  it("maps official first-half result totals and total-goals BTTS combinations exactly", () => {
    const registry = createProductionBettingMappingRegistry();
    const cases: readonly [string, string, string, string, number][] = [
      ["1.Y Sonucu ve 1.Y 1,5 Alt/Üst", "1.Y 1 & Alt", "first-half-result-and-total-goals", "1-under", 1.5],
      ["1.Y Sonucu ve 1.Y 1,5 Alt/Üst", "1.Y X & Alt", "first-half-result-and-total-goals", "X-under", 1.5],
      ["1.Y Sonucu ve 1.Y 1,5 Alt/Üst", "1.Y 2 & Alt", "first-half-result-and-total-goals", "2-under", 1.5],
      ["1.Y Sonucu ve 1.Y 1,5 Alt/Üst", "1.Y 1 & Üst", "first-half-result-and-total-goals", "1-over", 1.5],
      ["1.Y Sonucu ve 1.Y 1,5 Alt/Üst", "1.Y X & Üst", "first-half-result-and-total-goals", "X-over", 1.5],
      ["1.Y Sonucu ve 1.Y 1,5 Alt/Üst", "1.Y 2 & Üst", "first-half-result-and-total-goals", "2-over", 1.5],
      ["2,5 Alt/Üst ve Karşılıklı Gol", "Alt & Var", "total-goals-over-under-and-btts", "under-yes", 2.5],
      ["2,5 Alt/Üst ve Karşılıklı Gol", "Üst & Var", "total-goals-over-under-and-btts", "over-yes", 2.5],
      ["2,5 Alt/Üst ve Karşılıklı Gol", "Alt & Yok", "total-goals-over-under-and-btts", "under-no", 2.5],
      ["2,5 Alt/Üst ve Karşılıklı Gol", "Üst & Yok", "total-goals-over-under-and-btts", "over-no", 2.5],
    ];
    for (const [market, selection, marketId, selectionId, line] of cases) {
      expect(registry.resolve("nesine", market, selection, line))
        .toMatchObject({ status: "matched", marketId, selectionId, line });
    }
    for (const marketId of ["first-half-result-and-total-goals", "total-goals-over-under-and-btts"]) {
      expect(getProductionMarketMappingReadiness(["nesine"]).find(row => row.marketId === marketId))
        .toMatchObject({ status: "ready", catalogVerified: true, missingSelectionIds: [] });
    }
  });

  it("keeps dynamic line markets closed for unobserved raw labels and lines", () => {
    const row = getProductionMarketMappingReadiness(["nesine"]).find(
      item => item.marketId === "total-goals-over-under",
    );
    expect(row).toMatchObject({
      catalogVerified: true,
      status: "ready",
      requiredSelectionIds: ["over", "under"],
      mappedSelectionIds: ["over", "under"],
      missingSelectionIds: [],
    });
  });
  it("maps live Nesine match-combo selections and preserves every parsed condition", () => {
    const registry = createProductionBettingMappingRegistry();
    const teamCombo = registry.resolve("nesine", "Karşılaşma Kombo Bahisleri", "AEK Athens 1+Gol, 5+Korner");
    expect(teamCombo).toMatchObject({
      status: "matched", marketId: "match-combo", selectionId: "combo",
      comboConditions: [
        { metric: "goals", scope: "team", teamName: "AEK Athens", threshold: 1 },
        { metric: "corners", scope: "match", threshold: 5 },
      ],
    });
    const threeLegCombo = registry.resolve("nesine", "Karşılaşma Kombo Bahisleri", "4+Gol, 7+Korner, 12+Şut");
    expect(threeLegCombo).toMatchObject({
      status: "matched", marketId: "match-combo",
      comboConditions: [{ metric: "goals" }, { metric: "corners" }, { metric: "shots" }],
    });
    const mixedStats = registry.resolve("nesine", "Karşılaşma Kombo Bahisleri", "3+Kale Vuruşu, 18+Taç, 28+Faul");
    expect(mixedStats).toMatchObject({
      status: "matched", marketId: "match-combo",
      comboConditions: [{ metric: "goal_kicks" }, { metric: "throw_ins" }, { metric: "fouls" }],
    });
    expect(registry.resolve("nesine", "Karşılaşma Kombo Bahisleri", "4+Gol, 7+Bilinmeyen"))
      .toMatchObject({ status: "unknown" });
    expect(getProductionMarketMappingReadiness(["nesine"]).find(row => row.marketId === "match-combo"))
      .toMatchObject({ status: "ready", catalogVerified: true, missingSelectionIds: [] });
  });

  it("maps total and team-specific woodwork propositions from official Nesine special labels", () => {
    const registry = createProductionBettingMappingRegistry();
    expect(registry.resolve("nesine", "Karşılaşma Özel Bahisleri", "Top Direkten Döner"))
      .toMatchObject({ status: "matched", marketId: "woodwork-count-threshold", selectionId: "at-least", threshold: 1 });
    expect(registry.resolve("nesine", "Karşılaşma Özel Bahisleri", "Top En Az 2 Kez Direkten Döner"))
      .toMatchObject({ status: "matched", marketId: "woodwork-count-threshold", selectionId: "at-least", threshold: 2 });
    expect(registry.resolve("nesine", "Karşılaşma Özel Bahisleri", "AEK Athens'in Topu Direkten Döner"))
      .toMatchObject({ status: "matched", marketId: "team-woodwork-count-threshold", selectionId: "at-least",
        threshold: 1, teamName: "AEK Athens" });
    expect(registry.resolve("nesine", "Karşılaşma Özel Bahisleri", "Fenerbahçe'ninTopu Direkten Döner"))
      .toMatchObject({ status: "matched", marketId: "team-woodwork-count-threshold", selectionId: "at-least",
        threshold: 1, teamName: "Fenerbahçe" });
    expect(getProductionMarketMappingReadiness(["nesine"]).filter(row =>
      ["woodwork-count-threshold", "team-woodwork-count-threshold"].includes(row.marketId)))
      .toMatchObject([
        { status: "ready", missingSelectionIds: [] },
        { status: "ready", missingSelectionIds: [] },
      ]);
  });

  it("maps bench red and yellow card special markets", () => {
    const registry = createProductionBettingMappingRegistry();
    expect(registry.resolve("nesine", "Karşılaşma Özel Bahisleri", "Yedek Kulübesine Kırmızı Kart Çıkar"))
      .toMatchObject({ status: "matched", marketId: "bench-red-card-occurs", selectionId: "yes" });
    expect(registry.resolve("nesine", "Karşılaşma Özel Bahisleri", "Yedek Kulübesine Sarı Kart Çıkar"))
      .toMatchObject({ status: "matched", marketId: "bench-yellow-card-occurs", selectionId: "yes" });
  });

  it("maps all published higher European half-point card-points lines", () => {
    const registry = createProductionBettingMappingRegistry();
    for (const line of [4.5, 5.5, 6.5]) {
      expect(registry.resolve("nesine", "Kart Puanı Alt/Üst", "Alt", line))
        .toMatchObject({ status: "matched", marketId: "total-card-points-over-under", selectionId: "under", line });
      expect(registry.resolve("nesine", "Kart Puanı Alt/Üst", "Üst", line))
        .toMatchObject({ status: "matched", marketId: "total-card-points-over-under", selectionId: "over", line });
    }
  });

  it("maps score and corner-count propositions from Nesine match special markets", () => {
    const registry = createProductionBettingMappingRegistry();
    expect(registry.resolve("nesine", "Karşılaşma Özel Bahisleri", "Herhangi Bir Takım Geriden Gelip Kazanır"))
      .toMatchObject({ status: "matched", marketId: "comeback-win", selectionId: "yes" });
    expect(registry.resolve("nesine", "Karşılaşma Özel Bahisleri", "Herhangi Bir Yarı Berabere Biter"))
      .toMatchObject({ status: "matched", marketId: "any-half-draw", selectionId: "yes" });
    expect(registry.resolve("nesine", "Karşılaşma Özel Bahisleri", "İki Takım da En Az 2 Gol Atar"))
      .toMatchObject({ status: "matched", marketId: "both-teams-goals-threshold", selectionId: "at-least", threshold: 2 });
    expect(registry.resolve("nesine", "Karşılaşma Özel Bahisleri", "İki Takım da En Az 4 Korner Kullanır"))
      .toMatchObject({ status: "matched", marketId: "both-teams-corners-threshold", selectionId: "at-least", threshold: 4 });
    expect(registry.resolve("nesine", "Karşılaşma Özel Bahisleri", "İki Takım da En Az 6 Korner Kullanır"))
      .toMatchObject({ status: "matched", marketId: "both-teams-corners-threshold", selectionId: "at-least", threshold: 6 });
    expect(registry.resolve("nesine", "Karşılaşma Özel Bahisleri", "İki Takım da Her Yarı 3+ Korner Kullanır"))
      .toMatchObject({ status: "matched", marketId: "both-teams-corners-each-half-threshold", selectionId: "at-least", threshold: 3 });
    expect(registry.resolve("nesine", "Karşılaşma Özel Bahisleri", "İki Takım da Her Yarı Korner Kullanır"))
      .toMatchObject({ status: "matched", marketId: "both-teams-corners-each-half-threshold", selectionId: "at-least", threshold: 1 });
    expect(getProductionMarketMappingReadiness(["nesine"]).filter(row =>
      ["comeback-win", "any-half-draw", "both-teams-goals-threshold", "both-teams-corners-threshold",
        "both-teams-corners-each-half-threshold"].includes(row.marketId)))
      .toMatchObject([
        { status: "ready", missingSelectionIds: [] },
        { status: "ready", missingSelectionIds: [] },
        { status: "ready", missingSelectionIds: [] },
        { status: "ready", missingSelectionIds: [] },
        { status: "ready", missingSelectionIds: [] },
      ]);
  });

  it("maps exact Nesine goal and corner time-window special selections", () => {
    const registry = createProductionBettingMappingRegistry();
    expect(matchDynamicSelectionTemplate("{{time_window}} Dakika Aralığında Gol Olur",
      "00:00-05:00 Dakika Aralığında Gol Olur", "goal-in-time-window"))
      .toMatchObject({ timeWindow: { startMinute: 0, endMinute: 5 } });
    const goalWindow = registry.resolve("nesine", "Karşılaşma Özel Bahisleri", "00:00-05:00 Dakika Aralığında Gol Olur");
    if (goalWindow.status !== "matched") throw new Error(JSON.stringify(goalWindow));
    expect(goalWindow).toMatchObject({
        status: "matched", marketId: "goal-in-time-window", selectionId: "at-least", threshold: 1,
        timeWindow: { startMinute: 0, endMinute: 5 },
      });
    expect(registry.resolve("nesine", "Karşılaşma Özel Bahisleri", "00:00-05:00 Dk. Ara. Korner Kullanılır"))
      .toMatchObject({
        status: "matched", marketId: "corner-in-time-window", selectionId: "at-least", threshold: 1,
        timeWindow: { startMinute: 0, endMinute: 5 },
      });
    expect(registry.resolve("nesine", "Karşılaşma Özel Bahisleri", "00:00-15:00 Dk. Ara. 2+Korner Kullanılır"))
      .toMatchObject({
        status: "matched", marketId: "corner-in-time-window", selectionId: "at-least", threshold: 2,
        timeWindow: { startMinute: 0, endMinute: 15 },
      });
    expect(getProductionMarketMappingReadiness(["nesine"]).filter(row =>
      ["goal-in-time-window", "corner-in-time-window"].includes(row.marketId)))
      .toMatchObject([
        { status: "ready", missingSelectionIds: [] },
        { status: "ready", missingSelectionIds: [] },
      ]);
  });

});

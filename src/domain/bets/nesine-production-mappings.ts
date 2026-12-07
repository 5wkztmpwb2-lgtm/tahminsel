import type { SourceMarketLabel } from "./types.js";

const nesineEvidence = [{
  bookmaker: "nesine" as const,
  sourceUrl: "https://www.nesine.com/iddaa/futbol",
  checkedAt: "2026-12-05T00:00:00Z",
  notes: "Nesine resmî futbol programındaki tam market ve seçim etiketleri; beraberlik 0/X kaynak gösterimleri aynı kanonik X kimliğine bağlanır."
}];

const row = (rawMarketName: string, rawSelectionName: string, marketId: string, selectionId: string): SourceMarketLabel => ({
  bookmaker: "nesine",
  rawMarketName,
  rawSelectionName,
  marketId,
  selectionId,
  verification: "verified",
  evidence: nesineEvidence
});

/**
 * Production mappings are intentionally limited to markets whose Nesine-specific
 * market and outcome semantics are verified in the canonical catalog.
 * Additional markets must be added only with exact source labels and evidence.
 */
export const NESINE_PRODUCTION_MAPPINGS: readonly SourceMarketLabel[] = [
  row("Maç Sonucu", "1", "match-result", "1"),
  row("Maç Sonucu", "X", "match-result", "X"),
  row("Maç Sonucu", "0", "match-result", "X"),
  row("Maç Sonucu", "2", "match-result", "2"),
  row("Karşılıklı Gol", "Var", "both-teams-to-score", "yes"),
  row("Karşılıklı Gol", "Yok", "both-teams-to-score", "no"),
  row("İlk Yarı Karşılıklı Gol", "Var", "first-half-btts", "yes"),
  row("İlk Yarı Karşılıklı Gol", "Yok", "first-half-btts", "no"),
  row("İkinci Yarı Karşılıklı Gol", "Var", "second-half-btts", "yes"),
  row("İkinci Yarı Karşılıklı Gol", "Yok", "second-half-btts", "no"),
  row("Ev Sahibi Her İki Yarıda da Gol Atar mı?", "Evet", "home-team-scores-both-halves", "yes"),
  row("Ev Sahibi Her İki Yarıda da Gol Atar mı?", "Hayır", "home-team-scores-both-halves", "no"),
  row("Deplasman Her İki Yarıda da Gol Atar mı?", "Evet", "away-team-scores-both-halves", "yes"),
  row("Deplasman Her İki Yarıda da Gol Atar mı?", "Hayır", "away-team-scores-both-halves", "no"),
  row("İlk Yarıda / İkinci Yarıda Karşılıklı Gol Olur", "Hayır / Hayır", "first-second-half-btts-combination", "no-no"),
  row("İlk Yarıda / İkinci Yarıda Karşılıklı Gol Olur", "Evet / Hayır", "first-second-half-btts-combination", "yes-no"),
  row("İlk Yarıda / İkinci Yarıda Karşılıklı Gol Olur", "Evet / Evet", "first-second-half-btts-combination", "yes-yes"),
  row("İlk Yarıda / İkinci Yarıda Karşılıklı Gol Olur", "Hayır / Evet", "first-second-half-btts-combination", "no-yes"),
  row("Maç Geneli Toplam Gol Tek/Çift", "Tek", "total-goals-odd-even", "odd"),
  row("Maç Geneli Toplam Gol Tek/Çift", "Çift", "total-goals-odd-even", "even"),
  row("İlk Yarı Toplam Gol Tek/Çift", "Tek", "first-half-score-odd-even", "odd"),
  row("İlk Yarı Toplam Gol Tek/Çift", "Çift", "first-half-score-odd-even", "even"),
  row("Korner Tek/Çift", "Tek", "corner-odd-even", "odd"),
  row("Korner Tek/Çift", "Çift", "corner-odd-even", "even"),
  row("Golün Atılış Şekli", "Serbest Vuruş (korner dahil)", "goal-method", "free-kick"),
  row("Golün Atılış Şekli", "Penaltı", "goal-method", "penalty"),
  row("Golün Atılış Şekli", "Kendi Kalesine", "goal-method", "own-goal"),
  row("Golün Atılış Şekli", "Kafa", "goal-method", "header"),
  row("Golün Atılış Şekli", "Şut", "goal-method", "shot"),
  row("Golün Atılış Şekli", "Hiçbiri", "goal-method", "none"),
  row("İlk Golü Atan Takım", "1 (Ev Sahibi)", "first-goal-team", "1"),
  row("İlk Golü Atan Takım", "Olmaz (Gol Yok)", "first-goal-team", "none"),
  row("İlk Golü Atan Takım", "2 (Deplasman)", "first-goal-team", "2"),
  row("İlk Yarı Çifte Şans", "1 veya 0", "first-half-double-chance", "1x"),
  row("İlk Yarı Çifte Şans", "0 veya 2", "first-half-double-chance", "x2"),
  row("İlk Yarı Çifte Şans", "1 veya 2", "first-half-double-chance", "12"),
  row("İkinci Yarı Çifte Şans", "1 veya 0", "second-half-double-chance", "1x"),
  row("İkinci Yarı Çifte Şans", "0 veya 2", "second-half-double-chance", "x2"),
  row("İkinci Yarı Çifte Şans", "1 veya 2", "second-half-double-chance", "12"),
  row("Beraberlikte İade", "Ev Sahibi", "draw-no-bet", "1"),
  row("Beraberlikte İade", "Deplasman", "draw-no-bet", "2"),
  row("Maç Sonucu ve Karşılıklı Gol", "1 & Var", "match-result-and-btts", "1-yes"),
  row("Maç Sonucu ve Karşılıklı Gol", "0 & Var", "match-result-and-btts", "X-yes"),
  row("Maç Sonucu ve Karşılıklı Gol", "2 & Var", "match-result-and-btts", "2-yes"),
  row("Maç Sonucu ve Karşılıklı Gol", "1 & Yok", "match-result-and-btts", "1-no"),
  row("Maç Sonucu ve Karşılıklı Gol", "0 & Yok", "match-result-and-btts", "X-no"),
  row("Maç Sonucu ve Karşılıklı Gol", "2 & Yok", "match-result-and-btts", "2-no"),
  row("Toplam Gol Alt/Üst", "Alt", "total-goals-over-under", "under"),
  row("Toplam Gol Alt/Üst", "Üst", "total-goals-over-under", "over"),
  row("Toplam Gol Sayısı", "0–1 Gol", "total-goals-range", "0-1"),
  row("Toplam Gol Sayısı", "2–3 Gol", "total-goals-range", "2-3"),
  row("Toplam Gol Sayısı", "4–5 Gol", "total-goals-range", "4-5"),
  row("Toplam Gol Sayısı", "6+ Gol", "total-goals-range", "6-plus"),

  row("Çifte Şans", "1-X", "double-chance", "1x"),
  row("Çifte Şans", "1-0", "double-chance", "1x"),
  row("Çifte Şans", "1-2", "double-chance", "12"),
  row("Çifte Şans", "X-2", "double-chance", "x2"),
  row("Çifte Şans", "0-2", "double-chance", "x2"),

  row("1. Yarı Sonucu", "1.Y 1", "first-half-result", "1"),
  row("1. Yarı Sonucu", "1.Y X", "first-half-result", "X"),
  row("1. Yarı Sonucu", "1.Y 0", "first-half-result", "X"),
  row("1. Yarı Sonucu", "1.Y 2", "first-half-result", "2"),

  row("2. Yarı Sonucu", "2.Y 1", "second-half-result", "1"),
  row("2. Yarı Sonucu", "2.Y X", "second-half-result", "X"),
  row("2. Yarı Sonucu", "2.Y 0", "second-half-result", "X"),
  row("2. Yarı Sonucu", "2.Y 2", "second-half-result", "2"),

  row("1. Yarı Sonucu ve 1. Yarı Karşılıklı Gol", "1.Y 1 & Var", "first-half-result-and-btts", "1-yes"),
  row("1. Yarı Sonucu ve 1. Yarı Karşılıklı Gol", "1.Y 1 & Yok", "first-half-result-and-btts", "1-no"),
  row("1. Yarı Sonucu ve 1. Yarı Karşılıklı Gol", "1.Y X & Var", "first-half-result-and-btts", "X-yes"),
  row("1. Yarı Sonucu ve 1. Yarı Karşılıklı Gol", "1.Y 0 & Var", "first-half-result-and-btts", "X-yes"),
  row("1. Yarı Sonucu ve 1. Yarı Karşılıklı Gol", "1.Y X & Yok", "first-half-result-and-btts", "X-no"),
  row("1. Yarı Sonucu ve 1. Yarı Karşılıklı Gol", "1.Y 0 & Yok", "first-half-result-and-btts", "X-no"),
  row("1. Yarı Sonucu ve 1. Yarı Karşılıklı Gol", "1.Y 2 & Var", "first-half-result-and-btts", "2-yes"),
  row("1. Yarı Sonucu ve 1. Yarı Karşılıklı Gol", "1.Y 2 & Yok", "first-half-result-and-btts", "2-no"),

  row("İlk Yarı/Maç Sonucu", "1/1", "half-time-full-time", "1-1"),
  row("İlk Yarı/Maç Sonucu", "1/X", "half-time-full-time", "1-X"),
  row("İlk Yarı/Maç Sonucu", "1/0", "half-time-full-time", "1-X"),
  row("İlk Yarı/Maç Sonucu", "1/2", "half-time-full-time", "1-2"),
  row("İlk Yarı/Maç Sonucu", "X/1", "half-time-full-time", "X-1"),
  row("İlk Yarı/Maç Sonucu", "0/1", "half-time-full-time", "X-1"),
  row("İlk Yarı/Maç Sonucu", "X/X", "half-time-full-time", "X-X"),
  row("İlk Yarı/Maç Sonucu", "0/0", "half-time-full-time", "X-X"),
  row("İlk Yarı/Maç Sonucu", "X/2", "half-time-full-time", "X-2"),
  row("İlk Yarı/Maç Sonucu", "0/2", "half-time-full-time", "X-2"),
  row("İlk Yarı/Maç Sonucu", "2/1", "half-time-full-time", "2-1"),
  row("İlk Yarı/Maç Sonucu", "2/X", "half-time-full-time", "2-X"),
  row("İlk Yarı/Maç Sonucu", "2/0", "half-time-full-time", "2-X"),
  row("İlk Yarı/Maç Sonucu", "2/2", "half-time-full-time", "2-2")
];

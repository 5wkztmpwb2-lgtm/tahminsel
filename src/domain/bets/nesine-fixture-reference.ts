/**
 * Stable deep-link and observed market inventory for manual Nesine fixture review.
 * This is a public-page reference, not an authenticated odds API or a live feed adapter.
 */
export interface NesineFixtureReference {
  eventCode: string;
  homeTeam: string;
  awayTeam: string;
  competition: string;
  kickoffLocal: string;
  observedAt: string;
  observedPlayerMarketLabels: readonly string[];
}

export function buildNesineFixtureUrl(eventCode: string | number): string {
  const code = String(eventCode).trim();
  if (!/^\\d{5,12}$/.test(code)) {
    throw new Error("Nesine event code must contain 5 to 12 digits");
  }
  return `https://www.nesine.com/iddaa/futbol?code=${code}`;
}

/** Publicly indexed fixture page checked on 2026-12-07; retained as a validation sample. */
export const NESINE_PLAYER_MARKET_FIXTURE_REFERENCE: NesineFixtureReference = {
  eventCode: "3359622",
  homeTeam: "Kasımpaşa",
  awayTeam: "Göztepe",
  competition: "Türkiye Süper Lig",
  kickoffLocal: "2026-12-07 20:00",
  observedAt: "2026-12-07",
  observedPlayerMarketLabels: [
    "Oyuncu Gol Atar",
    "Oyuncu 2+ Gol Atar (Uzt. Dahil)",
    "Oyuncu İlk Golü Atar",
    "Oyuncu Asist Yapar (Uzt. Dahil)",
    "Kaleci En Az Kaç Kurtarış Yapar? (Uzt. Dahil)",
    "Herhangi Bir Oyuncu Hat-Trick Yapar",
    "Herhangi Bir Oyuncu 2+ Gol Atar",
    "Herhangi Bir Oyuncu 2+ Asist Yapar",
  ],
};

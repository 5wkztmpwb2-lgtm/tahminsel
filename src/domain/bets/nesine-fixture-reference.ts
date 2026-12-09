import type { ExternalMatchIdentity, KickoffPrecision } from "./match-identity-registry.js";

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
  if (!/^\d{5,12}$/.test(code)) {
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

export interface NesineIdentityMapping {
  /** Explicit provider namespace, usually the Nesine competition/season bulletin. */
  providerScope: string;
  competitionKey: string;
  seasonKey: string;
  homeTeamId: string;
  awayTeamId: string;
  /** Supplied from the fixture source in UTC; never derived from the local display string. */
  kickoffAt: string;
  kickoffPrecision: Extract<KickoffPrecision, "exact" | "minute">;
}

/** Build an external identity only after exact team/competition/season mappings exist. */
export function createNesineSourceIdentity(
  fixture: NesineFixtureReference,
  mapping: NesineIdentityMapping,
): ExternalMatchIdentity {
  const eventId = String(fixture?.eventCode ?? "").trim();
  if (!/^\d{5,12}$/.test(eventId)) throw new Error("Invalid Nesine provider event code");
  if (!fixture?.homeTeam?.trim() || !fixture.awayTeam?.trim() || !fixture.competition?.trim() ||
      !fixture.observedAt || !Number.isFinite(Date.parse(fixture.observedAt))) {
    throw new Error("Nesine fixture source metadata is incomplete");
  }
  if (!mapping?.providerScope?.trim() || !mapping.competitionKey?.trim() ||
      !mapping.seasonKey?.trim() || !mapping.homeTeamId?.trim() ||
      !mapping.awayTeamId?.trim() || mapping.homeTeamId === mapping.awayTeamId ||
      (mapping.kickoffPrecision !== "exact" && mapping.kickoffPrecision !== "minute")) {
    throw new Error("Nesine identity requires exact competition, season and distinct team mappings");
  }
  if (!mapping.kickoffAt || !mapping.kickoffAt.endsWith("Z") || !Number.isFinite(Date.parse(mapping.kickoffAt))) {
    throw new Error("Nesine identity requires a valid source-provided UTC kickoff");
  }
  return {
    provider: "nesine",
    providerMatchId: eventId,
    providerMatchIdKind: "provider",
    providerScope: mapping.providerScope.trim(),
    providerCompetitionId: fixture.competition,
    providerHomeTeamId: fixture.homeTeam,
    providerAwayTeamId: fixture.awayTeam,
    competitionKey: mapping.competitionKey.trim(),
    seasonKey: mapping.seasonKey.trim(),
    homeTeamId: mapping.homeTeamId.trim(),
    awayTeamId: mapping.awayTeamId.trim(),
    kickoffAt: new Date(mapping.kickoffAt).toISOString(),
    kickoffPrecision: mapping.kickoffPrecision,
    sourceVersion: fixture.observedAt,
    evidence: {
      sourceUrl: buildNesineFixtureUrl(eventId),
      observedAt: fixture.observedAt,
      displayedKickoffLocal: fixture.kickoffLocal,
    },
  };
}

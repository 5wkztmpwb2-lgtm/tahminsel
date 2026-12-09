import { describe, expect, it } from "vitest";
import {
  buildNesineFixtureUrl,
  createNesineSourceIdentity,
  NESINE_PLAYER_MARKET_FIXTURE_REFERENCE,
} from "../src/domain/bets/nesine-fixture-reference.js";

describe("Nesine fixture reference", () => {
  it("builds a direct public fixture link from a numeric event code", () => {
    expect(buildNesineFixtureUrl("3359622")).toBe(
      "https://www.nesine.com/iddaa/futbol?code=3359622",
    );
    expect(buildNesineFixtureUrl(3359622)).toBe(
      "https://www.nesine.com/iddaa/futbol?code=3359622",
    );
  });

  it("rejects malformed or injected event codes", () => {
    for (const code of ["", "3359abc", "3359622&foo=bar", "-3359622", "1234"]) {
      expect(() => buildNesineFixtureUrl(code)).toThrow("Nesine event code");
    }
  });

  it("creates a provider-scoped Nesine ID only with explicit mappings and UTC kickoff", () => {
    const identity = createNesineSourceIdentity(NESINE_PLAYER_MARKET_FIXTURE_REFERENCE, {
      providerScope: "TR_1:2026-27",
      competitionKey: "TR_1",
      seasonKey: "2026-27",
      homeTeamId: "team-kasimpasa",
      awayTeamId: "team-goztepe",
      kickoffAt: "2026-12-07T17:00:00Z",
      kickoffPrecision: "exact",
    });
    expect(identity).toEqual(expect.objectContaining({
      provider: "nesine",
      providerMatchId: "3359622",
      providerMatchIdKind: "provider",
      providerScope: "TR_1:2026-27",
      homeTeamId: "team-kasimpasa",
      awayTeamId: "team-goztepe",
      kickoffPrecision: "exact",
      evidence: expect.objectContaining({ sourceUrl: "https://www.nesine.com/iddaa/futbol?code=3359622" }),
    }));
    expect(() => createNesineSourceIdentity(NESINE_PLAYER_MARKET_FIXTURE_REFERENCE, {
      providerScope: "TR_1:2026-27", competitionKey: "TR_1", seasonKey: "2026-27",
      homeTeamId: "team-kasimpasa", awayTeamId: "team-goztepe",
      kickoffAt: "2026-12-07T20:00:00+03:00", kickoffPrecision: "exact",
    })).toThrow("UTC kickoff");
  });

  it("retains a fixture-specific player-market audit sample", () => {
    expect(NESINE_PLAYER_MARKET_FIXTURE_REFERENCE).toMatchObject({
      eventCode: "3359622",
      homeTeam: "Kasımpaşa",
      awayTeam: "Göztepe",
      competition: "Türkiye Süper Lig",
    });
    expect(NESINE_PLAYER_MARKET_FIXTURE_REFERENCE.observedPlayerMarketLabels).toContain(
      "Oyuncu Asist Yapar (Uzt. Dahil)",
    );
    expect(NESINE_PLAYER_MARKET_FIXTURE_REFERENCE.observedPlayerMarketLabels.length).toBeGreaterThanOrEqual(8);
  });
});

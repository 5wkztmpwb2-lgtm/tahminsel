import { describe, expect, it } from "vitest";
import {
  buildNesineFixtureUrl,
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

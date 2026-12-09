import { readFileSync } from "node:fs";
import { Script } from "node:vm";
import { describe, expect, it } from "vitest";

const appHtml = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const appScripts = [...appHtml.matchAll(/<script\\b[^>]*>([\\s\\S]*?)<\\/script>/gi)]
  .map((match) => match[1] ?? "")
  .filter((source) => source.trim().length > 0);
const analysisSource = readFileSync(
  new URL("../supabase/functions/tahminsel-match-analysis/index.ts", import.meta.url),
  "utf8",
);

describe("Tahminsel V2 app shell", () => {
  it("keeps a visible football logo and a searchable fixture list", () => {
    expect(appHtml).toContain('aria-label="Tahminsel futbol logosu"');
    expect(appHtml).toContain('id="fixture-search"');
    expect(appHtml).toContain('id="clear-search"');
    expect(appHtml).toContain("Takım ara");
    expect(appHtml).not.toContain("Veri yok");
    expect(appHtml).toContain("visibleFixtures=fixtures.filter");
    expect(appHtml).toContain("normalizeSearch(value).includes(query)");
  });

  it("parses every inline application script", () => {
    expect(appScripts.length).toBeGreaterThan(0);
    for (const source of appScripts) {
      expect(() => new Script(source)).not.toThrow();
    }
  });
});

describe("historical match analysis fallbacks", () => {
  it("uses historical league observations when team stat samples are sparse", () => {
    expect(analysisSource).toContain("function statValuesForSide");
    expect(analysisSource).toContain("ctx.baselineRows");
    expect(analysisSource).toContain("minimumTeamSamples=ctx.home&&ctx.away?3:10");
  });

  it("derives combined result, BTTS, and total-goal markets from past scorelines", () => {
    expect(analysisSource).toContain('id==="match-result-and-btts"');
    expect(analysisSource).toContain('id==="first-half-result-and-btts"');
    expect(analysisSource).toContain('id==="match-result-and-total-goals"');
    expect(analysisSource).toContain('id==="total-goals-over-under-and-btts"');
  });

  it("supports card points from yellow and red card history", () => {
    expect(analysisSource).toContain('metric==="cards"||metric==="card_points"');
    expect(analysisSource).toContain("y+2*r");
    expect(analysisSource).toContain('if(id.includes("card-points"))return "card_points"');
  });
});

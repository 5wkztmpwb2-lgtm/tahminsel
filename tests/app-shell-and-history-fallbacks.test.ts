import { readFileSync } from "node:fs";
import { Script } from "node:vm";
import { describe, expect, it } from "vitest";

const appHtml = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const appScripts = appHtml.split("<script>").slice(1)
  .map((part) => part.split("</script>")[0] ?? "")
  .filter((source) => source.trim().length > 0);
const analysisSource = readFileSync(
  new URL("../supabase/functions/tahminsel-match-analysis/index.ts", import.meta.url),
  "utf8",
);
const leagueHistoryMigration = readFileSync(
  new URL("../supabase/migrations/20261209042448_tahminsel_league_history_stats.sql", import.meta.url),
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

  it("shows market coverage and unmapped selections instead of hiding them", () => {
    expect(appHtml).toContain('id="market-coverage"');
    expect(appHtml).toContain("coverage.unmapped");
    expect(appHtml).toContain("data.unmappedSamples");
    expect(appHtml).toContain("Eşleşmeyen seçim");
  });

  it("loads the entire selected bulletin with range pagination, not a fixed 600-row cap", () => {
    expect(appHtml).toContain("async function dbAll(path,pageSize=500)");
    expect(appHtml).toContain("'Range':offset+'-'+(offset+pageSize-1)");
    expect(appHtml).toContain("rows.length<Number(snapshot.fixture_count)");
    expect(appHtml).toContain("source_event_id.asc");
    expect(appHtml).not.toContain("&limit=600");
  });

  it("parses every inline application script", () => {
    expect(appScripts.length).toBeGreaterThan(0);
    for (const source of appScripts) {
      expect(() => new Script(source)).not.toThrow();
    }
  });
});

describe("historical match analysis fallbacks", () => {
  it("never switches to a different bulletin snapshot during match analysis", () => {
    expect(analysisSource).toContain("Supplied bulletin snapshot is missing or incomplete");
    expect(analysisSource).not.toContain("latestSnapshot");
  });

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

  it("keeps league-history statistics available to the fallback model", () => {
    expect(leagueHistoryMigration).toContain("e.stats");
    expect(leagueHistoryMigration).not.toContain("null::jsonb");
    expect(leagueHistoryMigration).toContain("tahminsel_match_history_index");
  });
});

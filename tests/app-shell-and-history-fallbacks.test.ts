import { readFileSync } from "node:fs";
import { Script } from "node:vm";
import { describe, expect, it } from "vitest";

const appHtml = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const appScripts = appHtml.split("<script>").slice(1)
  .map((part) => part.split("</script>")[0] ?? "")
  .filter((source) => source.trim().length > 0);
const appManifest = readFileSync(new URL("../manifest.webmanifest", import.meta.url), "utf8");
const appIcon = readFileSync(new URL("../tahminsel-icon.svg", import.meta.url), "utf8");
const analysisSource = readFileSync(
  new URL("../supabase/functions/tahminsel-match-analysis/index.ts", import.meta.url),
  "utf8",
);
const leagueHistoryMigration = readFileSync(
  new URL("../supabase/migrations/20261209042448_tahminsel_league_history_stats.sql", import.meta.url),
  "utf8",
);

describe("Tahminsel four-view app shell", () => {
  it("keeps the football logo, four primary views, and searchable fixture list", () => {
    expect(appHtml).toContain('aria-label="Tahminsel futbol topu"');
    expect(appHtml).toContain('id="search"');
    expect(appHtml).toContain('data-view="matches"');
    expect(appHtml).toContain('data-view="bot"');
    expect(appHtml).toContain('data-view="coupons"');
    expect(appHtml).toContain('data-view="system"');
    expect(appHtml).toContain("önümüzdeki 48 saat");
    expect(appHtml).toContain("Nesine");
    expect(appHtml).toContain('rel="apple-touch-icon"');
    expect(appHtml).toContain('rel="manifest"');
    expect(appManifest).toContain('"display": "standalone"');
    expect(appManifest).toContain("./tahminsel-icon.svg");
    expect(appIcon).toContain("#13e89a");
    expect(appHtml).toContain("Maçkolik geçmiş performans");
  });

  it("parses every inline application script", () => {
    expect(appScripts.length).toBeGreaterThan(0);
    for (const source of appScripts) {
      expect(() => new Script(source)).not.toThrow();
    }
  });

  it("keeps unsupported predictions and coupons fail-closed without verified Maçkolik evidence", () => {
    expect(appHtml).toContain("Maçkolik geçmiş veri bağlantısı kurulmadı.");
    expect(appHtml).toContain("Maçkolik bağlantısı yok");
    expect(appHtml).not.toContain("kanıt bekliyor");
    expect(appHtml).toContain("Maçkolik istatistik akışı doğrulanmadı");
    expect(appHtml).toContain("Doğrulanmış tarihsel kanıt bekleniyor");
    expect(appHtml).toContain("İzin verilen marketler: Her İki Yarı KG Var, İY/MS ve +6 Gol.");
    expect(appHtml).toContain("2’li, 3’lü ve 4’lü sistemler");
    expect(appHtml).toContain("kupon başına en fazla 10 maç");
    expect(appHtml).toContain("Manuel veya karma kupon oluşturulmaz.");
    expect(appHtml).not.toContain("Kupon kuralları");
    expect(appHtml).not.toContain("Serbest seçim");
    expect(appHtml).toContain("Tahmin motoru doğrulanmadan kupon üretilmez.");
    expect(appHtml).toContain("/(oyuncu|player)/i");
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

  it("keeps league-history statistics available to the fallback model", () => {
    expect(leagueHistoryMigration).toContain("e.stats");
    expect(leagueHistoryMigration).not.toContain("null::jsonb");
    expect(leagueHistoryMigration).toContain("tahminsel_match_history_index");
  });
});

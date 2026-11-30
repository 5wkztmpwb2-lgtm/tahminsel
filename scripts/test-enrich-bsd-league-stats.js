"use strict";

const assert = require("node:assert/strict");
const api = require("./enrich-bsd-league-stats.js");

const payload = {
  stats: {
    home: {
      total_shots: 12,
      shots_on_target: 5,
      fouls: null,
      corner_kicks: 0,
      yellow_cards: 2,
      red_cards: 0,
      ball_possession: 61,
      xg: { actual: 1.42 }
    },
    away: {
      total_shots: 7,
      shots_on_target: 2,
      fouls: 11,
      corner_kicks: 4,
      yellow_cards: 3,
      red_cards: 1,
      ball_possession: 39,
      xg: { actual: 0.68 }
    },
    first_half: {
      home: { corner_kicks: 0 },
      away: { corner_kicks: 1 }
    },
    second_half: {
      home: { corner_kicks: 0 },
      away: { corner_kicks: 3 }
    }
  }
};
const values = api.statsFields(payload);
assert.equal(values.home_shots, 12);
assert.equal(values.home_target, 5);
assert.equal(values.home_fouls, null, "BSD null değeri sıfıra çevrilmemeli.");
assert.equal(values.home_corners, 0, "Kaynağın gönderdiği gerçek sıfır korunmalı.");
assert.equal(values.home_xg, 1.42);
assert.equal(values.away_xg, 0.68);
assert.equal(values.home_corners_1h, 0);
assert.deepEqual(api.extractHalfTimeScore({ scores: { half_time: { home: 1, away: 0 } } }), { ht_home: 1, ht_away: 0 });
assert.deepEqual(api.extractHalfTimeScore({ home_score_ht: 0, away_score_ht: 2 }), { ht_home: 0, ht_away: 2 });
assert.deepEqual(api.extractHalfTimeScore({ first_half: { home: { goals: 2 }, away: { goals: 1 } } }), { ht_home: 2, ht_away: 1 });
assert.equal(api.extractHalfTimeScore({ scores: { half_time: { home: null, away: 1 } } }), null, "Eksik devre skoru tamamlanmış gibi gösterilmemeli.");
const halfTimeStats = api.statsFields({ stats: { first_half: { home: { goals: 1 }, away: { goals: 0 } } } });
assert.equal(halfTimeStats.ht_home, 1);
assert.equal(halfTimeStats.ht_away, 0);
assert.equal(values.away_corners_2h, 3);

const row = {
  date: "2026-11-22",
  home: "Odense",
  away: "Viborg",
  home_shots: 8,
  away_shots: null,
  home_target: null,
  away_target: null,
  home_fouls: null,
  away_fouls: null,
  home_corners: null,
  away_corners: null
};
const enriched = api.enrichHistoryRow(row, values, "2026-11-30T00:00:00.000Z");
assert.equal(enriched.row.home_shots, 8, "Mevcut kaynak değeri BSD yedeğiyle ezilmemeli.");
assert.equal(enriched.row.away_shots, 7);
assert.equal(enriched.row.home_fouls, null);
assert.equal(enriched.row.home_corners, 0);
assert.ok(enriched.filled > 0);
assert.equal(enriched.row.bsd_stats_source, "BSD");

const merged = api.mergeTeamStatistics(
  [{ team: "Odense", statistics: [
    { name: "total_shots", value: 8, sourceProvider: "Open Matchday" },
    { name: "fouls", value: null, sourceProvider: "Open Matchday" }
  ] }],
  [api.buildTeamStats("Odense", 10, values, "home")]
);
const odense = merged.find(team => team.team === "Odense");
assert.equal(odense.statistics.find(stat => stat.name === "total_shots").value, 8);
assert.equal(odense.statistics.find(stat => stat.name === "total_shots").sourceProvider, "Open Matchday");
assert.equal(odense.statistics.find(stat => stat.name === "fouls").value, null, "Kaynağın bilinmeyen değeri boş kalmalı.");
assert.equal(odense.statistics.find(stat => stat.name === "corner_kicks").value, 0);

assert.equal(api.providerLeagueMatch({ country: { name: "Norway" }, name: "OBOS-ligaen" }, { slug: "nor.2" }), true);
assert.equal(api.providerLeagueMatch({ country: { name: "Norway" }, name: "1. divisjon" }, { slug: "nor.2" }), true, "Norveç 1. divisjon adı da OBOS-ligaen ile eşleşmeli.");
assert.equal(api.providerLeagueMatch({ country: { name: "Norway" }, name: "2. divisjon" }, { slug: "nor.3" }), true, "Norveç 2. divisjon adı üçüncü kademe lig olarak eşleşmeli.");
assert.equal(api.providerLeagueMatch({ country: { name: "Norway" }, name: "PostNord-ligaen" }, { slug: "nor.3" }), true, "PostNord-ligaen adı da Norveç üçüncü kademeye bağlanmalı.");

assert.equal(api.providerLeagueMatch({ country: { name: "Norway" }, name: "3. Division Group 1" }, { slug: "nor.3" }), true);
assert.equal(api.providerLeagueMatch({ country: { name: "Sweden" }, name: "Superettan" }, { slug: "swe.2" }), true);
assert.equal(api.providerLeagueMatch({ country: { name: "Netherlands" }, name: "Eerste Divisie" }, { slug: "ned.2" }), true);
assert.equal(api.providerLeagueMatch({ country: { name: "Portugal" }, name: "Liga Portugal 2" }, { slug: "por.2" }), true);
assert.equal(api.hasRecentAttempt(null, Date.parse("2026-11-30T12:00:00Z"), { attemptedAt: "2026-11-30T11:00:00Z" }), true);
const archiveMatch = {
  id: "den.1-test",
  leagueSlug: "den.1",
  home: "Odense",
  away: "Viborg",
  date: "2026-11-22T16:00:00Z",
  statistics: { available: false, teamStatistics: [], playerStatistics: [], playerEvents: [] }
};
const event = {
  id: 12345,
  event_date: "2026-11-22T16:00:00Z",
  home_team: { id: 10, name: "Odense" },
  away_team: { id: 11, name: "Viborg" }
};
assert.equal(api.sameFixture(archiveMatch, event), true);
assert.deepEqual(api.extractFinalScore({ home_score: 2, away_score: 1 }), { ft_home: 2, ft_away: 1 });
assert.deepEqual(api.extractFinalScore({ scores: { full_time: { home: 0, away: 0 } } }), { ft_home: 0, ft_away: 0 }, "Gerçek 0-0 skoru korunmalı.");
assert.deepEqual(api.extractFinalScore({ final_score: { home: 2, away: 3 } }), { ft_home: 2, ft_away: 3 }, "Alternatif final skor alanı okunmalı.");
assert.equal(api.extractFinalScore({ home_score: null, away_score: 1 }), null, "Eksik skor tamamlanmış gibi yazılmamalı.");
const bootstrappedRows = [];
const bootstrapped = api.ensureHistoryRow(bootstrappedRows, {
  id: 54321,
  event_date: "2026-08-02T18:00:00Z",
  home_team: { name: "Viking FK" },
  away_team: { name: "Molde FK" },
  home_score: 3,
  away_score: 2
});
assert.equal(bootstrapped.ft_home, 3);
assert.equal(bootstrapped.ft_away, 2);
assert.equal(bootstrappedRows.length, 1, "CSV geçmişi olmayan lig için tekil BSD geçmiş satırı oluşturulmalı.");
assert.equal(api.ensureHistoryRow(bootstrappedRows, {
  id: 54322, event_date: "2026-08-02T18:00:00Z",
  home_team: { name: "Viking FK" }, away_team: { name: "Molde FK" },
  home_score: 3, away_score: 2
}), bootstrapped, "Aynı maç için ikinci geçmiş satırı açılmamalı.");

assert.equal(api.hasRecentAttempt(undefined, Date.parse("2026-11-30T12:00:00Z"), { attemptedAt: "2026-11-30T11:00:00Z" }), true, "Arşivde CSV geçmiş satırı bulunmasa da son 24 saatte sorgulanan maç atlanmalı.");
assert.equal(api.hasRecentAttempt({}, Date.parse("2026-11-30T12:00:00Z"), { attemptedAt: "2026-11-30T11:00:00Z" }), true, "Son 24 saatte sorgulanan maç tekrar çağrılmamalı.");
assert.equal(api.hasRecentAttempt({}, Date.parse("2026-11-30T12:00:00Z"), { attemptedAt: "2026-11-29T10:00:00Z" }), false, "24 saat geçince maç tekrar denenebilmeli.");
assert.equal(api.sameFixture({ ...archiveMatch, home: "Odense", away: "Viborg", date: "2026-11-22" }, { ...event, event_date: "2026-11-23T01:00:00Z", home_team: { name: "Odense Boldklub" }, away_team: { name: "Viborg FF" } }), true, "Lig içi takım adı varyantı ve bir günlük saat farkı eşleşmeli.");
assert.equal(api.hasArchiveStatsGap(archiveMatch), true, "Eksik arşiv istatistikleri yeniden zenginleştirilmeli.");
const archiveValues = { ...values, home_fouls: 9, away_fouls: 11 };
assert.equal(api.mergeArchiveStatistics(archiveMatch, event, archiveValues, "2026-11-30T00:00:00.000Z"), true);
assert.equal(api.hasArchiveStatsGap(archiveMatch), false, "BSD alanları doldurulduğunda arşiv yeniden sorgulanmamalı.");
assert.equal(archiveMatch.statistics.available, true);
assert.ok(archiveMatch.statistics.source.includes("BSD"));
assert.ok(archiveMatch.statistics.teamStatistics[0].statistics.every(stat => stat.sourceProvider === "BSD"));

console.log("BAŞARILI: BSD Danimarka/Norveç istatistik eşleştirme, null koruma ve arşiv zenginleştirme testleri geçti.");

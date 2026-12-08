import { describe, expect, it } from "vitest";
import { attachBsdArchiveObservations } from "../src/domain/bets/bsd-archive-match-observation-loader.js";
import { runBsdBackedExpertPredictionPipeline } from "../src/domain/engines/bsd-backed-expert-prediction-pipeline.js";
import { createBsdArchivedEventRecord } from "../src/domain/bets/bsd-archive-record.js";
import { createBsdEventCoverageSnapshot } from "../src/domain/bets/bsd-data-coverage.js";
import type { SharedExpertBotInput } from "../src/domain/engines/bot-contracts.js";
import { issueTestSelections } from "./helpers/meaning-selection-fixtures.js";

const archived = createBsdArchivedEventRecord({
  eventId: 7001,
  leagueId: 39,
  seasonId: 2026,
  fetchedAt: "2026-12-05T22:00:00Z",
  event: {
    id: 7001,
    status: "finished",
    event_date: "2026-12-04T18:00:00Z",
    home_team_id: 101,
    away_team_id: 202,
    home_score: 2,
    away_score: 1,
  },
  coverage: createBsdEventCoverageSnapshot({
    event_id: 7001,
    status: "finished",
    available: { stats: true },
  }),
  sections: {
    stats: {
      event_id: 7001,
      first_half: {
        home: { corner_kicks: 2, total_shots: 4, shots_on_target: 1, fouls: 3, yellow_cards: 1, red_cards: 0, offsides: 0 },
        away: { corner_kicks: 1, total_shots: 3, shots_on_target: 1, fouls: 4, yellow_cards: 0, red_cards: 0, offsides: 1 },
      },
      home: { corner_kicks: 6, total_shots: 10, shots_on_target: 4, fouls: 8, yellow_cards: 2, red_cards: 0, offsides: 1 },
      away: { corner_kicks: 3, total_shots: 7, shots_on_target: 2, fouls: 10, yellow_cards: 2, red_cards: 0, offsides: 2 },
    },
  },
  sectionFetchStatus: { stats: { state: "fetched" } },
});

const input: SharedExpertBotInput = {
  contractVersion: "1",
  match: {
    matchId: "upcoming-9001",
    competitionId: "39",
    seasonId: "2026",
    competitionName: "Test League",
    homeTeamId: "101",
    homeTeamName: "Home",
    awayTeamId: "202",
    awayTeamName: "Away",
    kickoffAt: "2026-12-06T18:00:00Z",
    timezone: "Europe/Istanbul",
  },
  selections: [],
  observations: [],
  sources: [],
};

describe("attachBsdArchiveObservations", () => {
  it("reads existing finished archive rows and attaches only target-team pre-kickoff observations", async () => {
    const calls: Array<{ sql: string; values?: readonly unknown[] }> = [];
    const executor = {
      async query(sql: string, values?: readonly unknown[]) {
        calls.push(values === undefined ? { sql } : { sql, values });
        return { rows: [{ record_key: archived.recordKey, source_id: "bsd", source_event_id: archived.sourceEventId, league_id: 39, season_id: 2026, match_status: "finished", present_sections: archived.presentSections, raw_record: archived }] };
      },
    };

    const result = await attachBsdArchiveObservations(executor, input, {
      pageSize: 50,
      maxPages: 2,
      checkedAt: "2026-12-06T10:00:00Z",
    });

    expect(calls).toHaveLength(1);
    expect(calls[0]?.sql).toContain("FROM bsd_archive_events");
    expect(calls[0]?.sql).toContain("raw_record");
    expect(calls[0]?.sql).toContain("league_id = $1");
    expect(calls[0]?.values).toEqual([39, 2026, 50, 0]);
    expect(result.scannedRecords).toBe(1);
    expect(result.mappedRecords).toBe(1);
    expect(result.attachedObservations).toBeGreaterThan(0);
    expect(result.input.observations.every(item =>
      item.subjectId === "101" || item.subjectId === "202",
    )).toBe(true);
    expect(result.input.observations.every(item => item.authority === "secondary")).toBe(true);
    expect(result.input.sources).toEqual([{
      sourceId: "bsd-archive",
      status: "available",
      checkedAt: "2026-12-06T10:00:00.000Z",
    }]);
  });

  it("attaches only the runtime-selected player history from prior league seasons", async () => {
    const playerArchive = createBsdArchivedEventRecord({
      eventId: 7002, leagueId: 39, seasonId: 2025,
      fetchedAt: "2026-12-05T22:00:00Z",
      event: {
        id: 7002, status: "finished", event_date: "2025-05-04T18:00:00Z",
        home_team_id: 303, away_team_id: 404, home_score: 1, away_score: 0,
      },
      coverage: createBsdEventCoverageSnapshot({ event_id: 7002, status: "finished", available: { playerStats: true } }),
      sections: { playerStats: { event_id: 7002, player_stats: [{
        event_id: 7002, player_id: 777, team_id: 303, minutes_played: 90,
        goals: 1, goal_assist: 0, total_shots: 3, shots_on_target: 2, saves: 0,
        total_pass: 35, accurate_pass: 31, total_tackle: 2, fouls: 1,
        was_fouled: 2, total_offside: 0,
      }] } },
      sectionFetchStatus: { playerStats: { state: "fetched" } },
    });
    const playerInput = {
      ...input,
      selections: [{ marketId: "player-to-score", selectionId: "777",
        marketLabelTr: "Oyuncu gol atar", selectionLabelTr: "Oyuncu 777",
        semanticVersion: "1", period: "match" as const }],
    };
    issueTestSelections(playerInput.selections);
    const result = await attachBsdArchiveObservations({
      async query(_sql, values) {
        expect(values).toEqual([39, null, 50, 0]);
        return { rows: [{ record_key: playerArchive.recordKey, source_id: "bsd", source_event_id: playerArchive.sourceEventId,
          league_id: 39, season_id: 2025, match_status: "finished",
          present_sections: playerArchive.presentSections, raw_record: playerArchive }] };
      },
    }, playerInput, { pageSize: 50, maxPages: 2, includePriorSeasons: true, checkedAt: "2026-12-06T10:00:00Z" });
    expect(result.attachedObservations).toBe(11);
    expect(result.input.observations.every(row => row.subjectId === "777")).toBe(true);
    expect(result.input.observations.some(row => row.metric === "player_goals" && row.value === 1)).toBe(true);
  });

  it("does not attach observations from after kickoff or unrelated teams", async () => {
    const result = await attachBsdArchiveObservations({
      async query() { return { rows: [{ record_key: archived.recordKey, source_id: "bsd", source_event_id: archived.sourceEventId, league_id: 39, season_id: 2026, match_status: "finished", present_sections: archived.presentSections, raw_record: archived }] }; },
    }, {
      ...input,
      match: { ...input.match, homeTeamId: "999", awayTeamId: "888",
        kickoffAt: "2026-12-04T12:00:00Z" },
    }, { checkedAt: "2026-12-06T10:00:00Z" });
    expect(result.attachedObservations).toBe(0);
    expect(result.input.sources).toContainEqual(expect.objectContaining({ sourceId: "bsd-archive", status: "unavailable" }));
  });

  it("rejects non-BSD or ambiguous target team identities before querying", async () => {
    let queried = false;
    const executor = { async query() { queried = true; return { rows: [] }; } };
    await expect(attachBsdArchiveObservations(executor, {
      ...input, match: { ...input.match, homeTeamId: "Home FC" },
    })).rejects.toThrow(/BSD numeric team IDs/);
    await expect(attachBsdArchiveObservations(executor, {
      ...input, match: { ...input.match, homeTeamId: "101", awayTeamId: "101" },
    })).rejects.toThrow(/distinct positive BSD numeric team IDs/);
    expect(queried).toBe(false);
  });

  it("rejects unsafe numeric season IDs before querying", async () => {
    let queried = false;
    await expect(attachBsdArchiveObservations({
      async query() { queried = true; return { rows: [] }; },
    }, {
      ...input, match: { ...input.match, seasonId: "9007199254740992" },
    })).rejects.toThrow(/seasonId must be a positive numeric BSD season ID/);
    expect(queried).toBe(false);
  });

  it("blocks archive reads when the target season is missing", async () => {
    let queried = false;
    const { seasonId: _omittedSeasonId, ...matchWithoutSeason } = input.match;
    await expect(attachBsdArchiveObservations({
      async query() { queried = true; return { rows: [] }; },
    }, {
      ...input,
      match: matchWithoutSeason,
    })).rejects.toThrow(/cross-season archive reads are disabled/);
    expect(queried).toBe(false);
  });

  it("rejects an excessive page count before querying", async () => {
    let queried = false;
    await expect(attachBsdArchiveObservations({
      async query() { queried = true; return { rows: [] }; },
    }, input, { maxPages: 26 })).rejects.toThrow();
    expect(queried).toBe(false);
  });

  it("routes verified player markets into the player bot and preserves archive observations for the goals preview", async () => {
    const selections = [
      { marketId: "both-teams-to-score", selectionId: "yes", marketLabelTr: "Karşılıklı Gol", selectionLabelTr: "Var", semanticVersion: "1", period: "full_time" as const },
      { marketId: "player-to-score", selectionId: "player", marketLabelTr: "Oyuncu Gol Atar", selectionLabelTr: "Kaynakta belirtilen oyuncu", semanticVersion: "1", period: "match" as const },
    ];
    issueTestSelections(selections);
    let queryCount = 0;
    const result = await runBsdBackedExpertPredictionPipeline({
      executor: {
        async query(_sql, values) {
          queryCount += 1;
          // Pipeline deliberately includes prior league seasons by default; NULL removes
          // the SQL season predicate while downstream league/team/date filters remain active.
          expect(values).toEqual([39, null, 1000, 0]);
          return { rows: [{
            record_key: archived.recordKey, source_id: "bsd", source_event_id: archived.sourceEventId,
            league_id: 39, season_id: 2026, match_status: "finished",
            present_sections: archived.presentSections, raw_record: archived,
          }] };
        },
      },
      input: { ...input, selections },
      predictionOptions: {
        goalsAndResult: { generatedAt: "2026-12-06T10:00:00Z" },
        matchStatistics: { generatedAt: "2026-12-06T10:00:00Z" },
      },
      archiveOptions: { checkedAt: "2026-12-06T10:00:00Z" },
    });

    expect(queryCount).toBe(1);
    expect(result.classification.accepted.goals_and_result).toHaveLength(1);
    expect(result.classification.accepted.player_performance).toHaveLength(1);
    expect(result.decision.warnings).toContain("player-performance:skipped:selected_player_not_in_verified_match_squad");
    expect(result.archive.input.selections).toEqual(selections);
    expect(result.archive.input.observations.length).toBeGreaterThan(0);
    expect(result.archive.input.observations.every(row => row.authority === "secondary")).toBe(true);
    expect(result.goalsPreview).toHaveLength(1);
    expect(result.goalsPreview[0]).toMatchObject({
      marketId: "both-teams-to-score",
      selectionId: "yes",
      sourceId: "bsd-archive",
      authority: "secondary",
      calibrationStatus: "experimental",
    });
  });

});

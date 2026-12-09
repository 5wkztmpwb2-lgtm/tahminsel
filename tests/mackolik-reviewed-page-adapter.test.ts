import { describe, expect, it } from "vitest";
import {
  mapMackolikReviewedPagesToObservations,
  type MackolikReviewedPageMatch,
} from "../src/domain/bets/mackolik-reviewed-page-adapter.js";

const reviewedPage: MackolikReviewedPageMatch = {
  sourcePageUrl: "https://www.mackolik.com/mac/example/istatistik/example-match",
  reviewedAt: "2026-12-09T12:00:00Z",
  sourceEventId: "mackolik-event-44",
  matchId: "local-match-44",
  playedAt: "2026-12-01T17:00:00Z",
  homeTeamId: "team-home",
  awayTeamId: "team-away",
  fullTimeScore: { home: 2, away: 1 },
  halfTimeScore: { home: 1, away: 0 },
  stats: {
    home: {
      first_half: { corners: 2, shots: 5, shots_on_target: 2 },
      full_time: { corners: 6, shots: 13, shots_on_target: 5, yellow_cards: 2 },
    },
    away: {
      first_half: { corners: 1, shots: 3, shots_on_target: 1 },
      full_time: { corners: 4, shots: 8, shots_on_target: 3, yellow_cards: 1 },
    },
  },
};

describe("Maçkolik manually reviewed public-page adapter", () => {
  it("maps explicitly entered page facts to secondary archive observations with source-page evidence", () => {
    const result = mapMackolikReviewedPagesToObservations([reviewedPage]);

    expect(result.acceptedRecords).toBe(1);
    expect(result.rejectedRecords).toEqual([]);
    expect(result.observations).toContainEqual(expect.objectContaining({
      subjectId: "team-home",
      metric: "corners",
      value: 2,
      period: "first_half",
      authority: "secondary",
      sourceId: "archive:mackolik-public-page-manual-review::derived",
      evidenceId: expect.stringContaining(reviewedPage.sourcePageUrl),
    }));
    expect(result.observations[0]?.evidenceId).toContain("reviewedAt=2026-12-09T12%3A00%3A00.000Z");
    expect(result.observations[0]?.authority).toBe("secondary");
  });

  it("does not invent missing first-half values or convert missing stats to zero", () => {
    const result = mapMackolikReviewedPagesToObservations([{
      ...reviewedPage,
      stats: { home: { full_time: { corners: 6 } } },
    }]);

    expect(result.observations.some((item) =>
      item.metric === "corners" && item.period === "first_half"
    )).toBe(false);
    expect(result.observations).toContainEqual(expect.objectContaining({
      metric: "corners",
      value: 6,
      period: "full_time",
      authority: "secondary",
    }));
  });

  it("rejects non-Maçkolik, non-HTTPS and malformed source URLs", () => {
    for (const sourcePageUrl of [
      "http://www.mackolik.com/match/1",
      "https://mackolik.example/match/1",
      "https://example.com/match/1",
      "https://user:pass@www.mackolik.com/match/1",
    ]) {
      const result = mapMackolikReviewedPagesToObservations([{ ...reviewedPage, sourcePageUrl }]);
      expect(result.acceptedRecords).toBe(0);
      expect(result.rejectedRecords[0]?.reason).toBe("mackolik_source_url_timestamp_or_identity_invalid");
    }
  });

  it("rejects an invalid review timestamp", () => {
    const result = mapMackolikReviewedPagesToObservations([{
      ...reviewedPage,
      reviewedAt: "not-a-date",
    }]);

    expect(result.acceptedRecords).toBe(0);
    expect(result.rejectedRecords[0]?.reason).toBe("mackolik_source_url_timestamp_or_identity_invalid");
  });

  it("rejects malformed source-event and match identities without throwing", () => {
    const malformedEvent = {
      ...reviewedPage,
      sourceEventId: 44,
    } as unknown as MackolikReviewedPageMatch;
    const malformedMatch = {
      ...reviewedPage,
      matchId: null,
    } as unknown as MackolikReviewedPageMatch;

    for (const record of [malformedEvent, malformedMatch]) {
      const result = mapMackolikReviewedPagesToObservations([record]);
      expect(result.acceptedRecords).toBe(0);
      expect(result.rejectedRecords[0]?.reason).toBe("mackolik_source_url_timestamp_or_identity_invalid");
    }
  });

  it("never promotes Maçkolik observations to official authority", () => {
    const result = mapMackolikReviewedPagesToObservations([reviewedPage]);

    expect(result.observations.length).toBeGreaterThan(0);
    expect(result.observations.every((item) => item.authority === "secondary")).toBe(true);
  });
});

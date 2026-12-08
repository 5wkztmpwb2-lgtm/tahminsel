import { describe, expect, it } from "vitest";
import {
  normalizeStatProviderSnapshot,
  type StatProviderMapping
} from "../src/domain/bets/stat-provider-adapter.js";
import { getBsdStatMapping } from "../src/domain/bets/stat-provider-catalog.js";

const mapping: StatProviderMapping = {
  providerId: "sofascore",
  metric: "corners",
  definitionId: "sofascore-corners-v1",
  authority: "secondary",
  verification: "verified",
  fields: {
    firstHalf: "statistics.corners.firstHalf",
    fullTime: "statistics.corners.total"
  },
  evidence: {
    sourceUrl: "https://example.invalid/provider-schema",
    checkedAt: "2026-12-04T12:00:00Z",
    schemaVersion: "fixture-schema-1"
  }
};

const context = {
  sourceId: "sofascore-match-statistics",
  matchId: "match-88",
  fetchedAt: "2026-12-04T12:05:00Z",
  completeness: "complete" as const
};

const payload = {
  statistics: {
    corners: {
      firstHalf: 4,
      total: 9
    }
  }
};

describe("evidence-gated statistic provider adapter", () => {
  it("normalizes a documented metric mapping without changing its source identity", () => {
    expect(normalizeStatProviderSnapshot(mapping, context, payload)).toEqual({
      status: "accepted",
      feed: {
        sourceId: "sofascore-match-statistics",
        matchId: "match-88",
        authority: "secondary",
        completeness: "complete",
        fetchedAt: "2026-12-04T12:05:00Z",
        metric: "corners",
        definitionId: "sofascore-corners-v1",
        unit: "count",
        firstHalf: 4,
        fullTime: 9
      }
    });
  });

  it("blocks unverified mappings even when the payload contains plausible values", () => {
    const { evidence: _evidence, ...mappingWithoutEvidence } = mapping;
    expect(normalizeStatProviderSnapshot(
      { ...mappingWithoutEvidence, verification: "unverified" },
      context,
      payload
    )).toMatchObject({ status: "blocked", cause: "unverified_mapping" });
  });

  it("requires checked HTTPS evidence and a schema version", () => {
    expect(normalizeStatProviderSnapshot({
      ...mapping,
      evidence: { ...mapping.evidence!, sourceUrl: "http://example.invalid/schema" }
    }, context, payload)).toMatchObject({ status: "blocked", cause: "unverified_mapping" });
    expect(normalizeStatProviderSnapshot({
      ...mapping,
      evidence: { ...mapping.evidence!, schemaVersion: "" }
    }, context, payload)).toMatchObject({ status: "blocked", cause: "unverified_mapping" });
  });

  it("does not coerce numeric strings or accept missing fields", () => {
    expect(normalizeStatProviderSnapshot(mapping, context, {
      statistics: { corners: { firstHalf: "4", total: 9 } }
    })).toMatchObject({ status: "blocked", cause: "invalid_payload" });
    expect(normalizeStatProviderSnapshot(mapping, context, {
      statistics: { corners: { firstHalf: 4 } }
    })).toMatchObject({ status: "blocked", cause: "invalid_payload" });
  });

  it("rejects inconsistent period totals and malformed field paths", () => {
    expect(normalizeStatProviderSnapshot(mapping, context, {
      statistics: { corners: { firstHalf: 5, total: 4 } }
    })).toMatchObject({ status: "blocked", cause: "invalid_payload" });
    expect(normalizeStatProviderSnapshot({
      ...mapping,
      fields: { firstHalf: "statistics..corners", fullTime: "statistics.corners.total" }
    }, context, payload)).toMatchObject({ status: "blocked", cause: "invalid_mapping" });
  });

  it("aggregates home and away values only when every mapped field is present", () => {
    const teamMapping = {
      ...mapping,
      fields: {
        firstHalf: ["stats.first_half.home.corner_kicks", "stats.first_half.away.corner_kicks"],
        fullTime: ["stats.home.corner_kicks", "stats.away.corner_kicks"]
      }
    };
    const teamPayload = {
      stats: {
        first_half: { home: { corner_kicks: 3 }, away: { corner_kicks: 2 } },
        home: { corner_kicks: 6 },
        away: { corner_kicks: 4 }
      }
    };
    expect(normalizeStatProviderSnapshot(teamMapping, context, teamPayload)).toMatchObject({
      status: "accepted",
      feed: { firstHalf: 5, fullTime: 10 }
    });
    expect(normalizeStatProviderSnapshot(teamMapping, context, {
      stats: {
        first_half: { home: { corner_kicks: 3 }, away: { corner_kicks: 2 } },
        home: { corner_kicks: 6 },
        away: { corner_kicks: null }
      }
    })).toMatchObject({ status: "blocked", cause: "invalid_payload" });
  });

  it("normalizes BSD statistics using the OpenAPI-verified field paths", () => {
    const payload = {
      stats: {
        first_half: {
          home: { corner_kicks: 3, total_shots: 5, shots_on_target: 2, fouls: 3, yellow_cards: 1, red_cards: 0, offsides: 0, goal_kicks: 3, hit_woodwork: 1 },
          away: { corner_kicks: 2, total_shots: 4, shots_on_target: 1, fouls: 2, yellow_cards: 2, red_cards: 1, offsides: 1, goal_kicks: 4, hit_woodwork: 0 }
        },
        home: { corner_kicks: 6, total_shots: 10, shots_on_target: 4, fouls: 6, yellow_cards: 2, red_cards: 1, offsides: 2, goal_kicks: 9, hit_woodwork: 3 },
        away: { corner_kicks: 4, total_shots: 8, shots_on_target: 3, fouls: 4, yellow_cards: 3, red_cards: 0, offsides: 3, goal_kicks: 7, hit_woodwork: 2 }
      }
    };
    const expected = {
      corners: { firstHalf: 5, fullTime: 10 },
      shots: { firstHalf: 9, fullTime: 18 },
      shots_on_target: { firstHalf: 3, fullTime: 7 },
      fouls: { firstHalf: 5, fullTime: 10 },
      yellow_cards: { firstHalf: 3, fullTime: 5 },
      red_cards: { firstHalf: 1, fullTime: 1 },
      offsides: { firstHalf: 1, fullTime: 5 },
      goal_kicks: { firstHalf: 7, fullTime: 16 },
      woodwork: { firstHalf: 1, fullTime: 5 }
    };
    for (const metric of ["corners", "shots", "shots_on_target", "fouls", "yellow_cards", "red_cards", "offsides", "goal_kicks", "woodwork"] as const) {
      const verified = getBsdStatMapping(metric)!;
      expect(verified.verification).toBe("verified");
      expect(normalizeStatProviderSnapshot(verified, context, payload)).toMatchObject({
        status: "accepted",
        feed: { metric, definitionId: verified.definitionId, ...expected[metric] }
      });
    }
  });

  it("blocks nullable or missing BSD counters rather than treating them as zero", () => {
    const verified = getBsdStatMapping("corners")!;
    const payload = {
      stats: {
        first_half: { home: { corner_kicks: 3 }, away: { corner_kicks: 2 } },
        home: { corner_kicks: 6 },
        away: { corner_kicks: null }
      }
    };
    expect(normalizeStatProviderSnapshot(verified, context, payload)).toMatchObject({
      status: "blocked",
      cause: "invalid_payload"
    });
  });

  it("keeps shots and shots on target as distinct metric definitions", () => {
    const shots = {
      ...mapping,
      metric: "shots" as const,
      definitionId: "sofascore-shots-v1",
      fields: { firstHalf: "statistics.shots.firstHalf", fullTime: "statistics.shots.total" }
    };
    const onTarget = {
      ...mapping,
      metric: "shots_on_target" as const,
      definitionId: "sofascore-shots-on-target-v1",
      fields: { firstHalf: "statistics.shotsOnTarget.firstHalf", fullTime: "statistics.shotsOnTarget.total" }
    };
    const shotsPayload = { statistics: { shots: { firstHalf: 8, total: 16 } } };
    const onTargetPayload = { statistics: { shotsOnTarget: { firstHalf: 3, total: 7 } } };
    expect(normalizeStatProviderSnapshot(shots, context, shotsPayload)).toMatchObject({
      status: "accepted",
      feed: { metric: "shots", definitionId: "sofascore-shots-v1", firstHalf: 8, fullTime: 16 }
    });
    expect(normalizeStatProviderSnapshot(onTarget, context, onTargetPayload)).toMatchObject({
      status: "accepted",
      feed: { metric: "shots_on_target", definitionId: "sofascore-shots-on-target-v1", firstHalf: 3, fullTime: 7 }
    });
  });
});

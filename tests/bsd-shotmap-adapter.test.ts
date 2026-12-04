import { describe, expect, it } from "vitest";
import { normalizeBsdShotmap } from "../src/domain/bets/bsd-shotmap-adapter.js";

const context = {
  sourceId: "bsd",
  matchId: "223510",
  fetchedAt: "2026-12-04T12:00:00Z",
  completeness: "complete" as const
};

const payload = {
  shotmap: [
    { player_id: 101, home: true, min: 23, type: "goal", xg: 0.34, xgot: 0.61,
      pos: { x: 88.2, y: 44.1, z: 0 }, gm: { x: 0, y: 52.1, z: 30.4 } },
    { player_id: 202, home: false, min: 41, type: "save", xg: 0.2, xgot: 0.4,
      pos: { x: 70, y: 45, z: 0 }, gm: null },
    { player_id: 303, home: true, min: 55, type: "miss", xg: 0.1, xgot: null,
      pos: { x: 80, y: 30, z: 0 }, gm: null },
    { player_id: 404, home: false, min: 76, type: "block", xg: 0.08, xgot: null,
      pos: { x: 60, y: 40, z: 0 }, gm: null },
    { player_id: 505, home: true, min: 88, type: "post", xg: 0.3, xgot: null,
      pos: { x: 92, y: 50, z: 0 }, gm: null }
  ]
};

describe("BSD shotmap adapter", () => {
  it("normalizes per-shot events and counts goals/saves as shots on target", () => {
    const result = normalizeBsdShotmap(context, payload);
    expect(result.status).toBe("accepted");
    if (result.status !== "accepted") return;
    expect(result.feed.definitionId).toBe("bsd-shotmap-shot-events-v2");
    expect(result.feed.shootoutIncluded).toBe(false);
    expect(result.feed.counts).toEqual({
      home: { shots: 3, shotsOnTarget: 1 },
      away: { shots: 2, shotsOnTarget: 1 }
    });
    expect(result.feed.shots).toHaveLength(5);
    expect(result.feed.shots.map(shot => ({ ordinal: shot.ordinal, type: shot.type, xg: shot.xg, xgot: shot.xgot }))).toEqual([
      { ordinal: 0, type: "goal", xg: 0.34, xgot: 0.61 },
      { ordinal: 1, type: "save", xg: 0.2, xgot: 0.4 },
      { ordinal: 2, type: "miss", xg: 0.1, xgot: null },
      { ordinal: 3, type: "block", xg: 0.08, xgot: null },
      { ordinal: 4, type: "post", xg: 0.3, xgot: null }
    ]);
  });

  it("excludes shoot-out attempts and preserves measured versus estimated xG provenance", () => {
    const result = normalizeBsdShotmap(context, {
      shotmap: [
        { ...payload.shotmap[0], xg_estimated: false, sit: "assisted" },
        { ...payload.shotmap[1], xg: null, xgot: null, xg_estimated: null, sit: "open-play" },
        { ...payload.shotmap[2], min: 121, sit: "shootout", xg: null, xgot: null }
      ]
    });
    expect(result.status).toBe("accepted");
    if (result.status !== "accepted") return;
    expect(result.feed.excludedShootoutAttempts).toBe(1);
    expect(result.feed.shots).toHaveLength(2);
    expect(result.feed.counts).toEqual({
      home: { shots: 1, shotsOnTarget: 1 },
      away: { shots: 1, shotsOnTarget: 1 }
    });
    expect(result.feed.shots.map(shot => shot.xgEstimated)).toEqual([false, null]);
    expect(result.feed.shots.map(shot => shot.situation)).toEqual(["assisted", "open-play"]);
  });

  it("keeps an empty shotmap as zero events only when the payload explicitly supplies an empty array", () => {
    expect(normalizeBsdShotmap(context, { shotmap: [] })).toMatchObject({
      status: "accepted",
      feed: { counts: { home: { shots: 0, shotsOnTarget: 0 }, away: { shots: 0, shotsOnTarget: 0 } } }
    });
    expect(normalizeBsdShotmap(context, {})).toMatchObject({ status: "blocked", cause: "invalid_payload" });
  });

  it("blocks unknown shot types, invalid coordinates and numeric strings", () => {
    for (const row of [
      { ...payload.shotmap[0], type: "penalty_shootout" },
      { ...payload.shotmap[0], min: "23" as unknown as number },
      { ...payload.shotmap[0], pos: { x: 101, y: 40, z: 0 } },
      { ...payload.shotmap[0], xg: "0.3" as unknown as number }
    ]) {
      expect(normalizeBsdShotmap(context, { shotmap: [row] })).toMatchObject({
        status: "blocked", cause: "invalid_payload"
      });
    }
  });

  it("preserves source and match identity", () => {
    expect(normalizeBsdShotmap(context, payload)).toMatchObject({
      status: "accepted",
      feed: { sourceId: "bsd", matchId: "223510", completeness: "complete" }
    });
    expect(normalizeBsdShotmap({ ...context, matchId: "" }, payload)).toMatchObject({
      status: "blocked", cause: "invalid_context"
    });
  });
});

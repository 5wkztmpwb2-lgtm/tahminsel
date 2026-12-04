import { describe, expect, it } from "vitest";
import { normalizeBsdIncidents } from "../src/domain/bets/bsd-incidents-adapter.js";

const context = {
  sourceId: "bsd",
  matchId: "223510",
  fetchedAt: "2026-12-04T12:00:00Z",
  completeness: "complete" as const
};
const payload = {
  event_id: 223510,
  incidents: [
    { id: "g1", type: "goal", minute: 12, period_second: 720, is_home: true },
    { id: "c1", type: "card", minute: 23, period_second: 1380, is_home: true, rescinded: false },
    { id: "c2", type: "card", minute: 67, period_second: 4020, is_home: false, rescinded: true },
    { id: "c3", type: "card", minute: 70, period_second: 4200, is_home: false, rescinded: false }
  ]
};

describe("BSD incidents adapter", () => {
  it("excludes overturned cards and counts active cards separately", () => {
    const result = normalizeBsdIncidents(context, payload);
    expect(result.status).toBe("accepted");
    if (result.status !== "accepted") return;
    expect(result.feed.counts).toEqual({
      cards: { total: 2 },
      rescindedCards: { total: 1 }
    });
    expect(result.feed.incidents).toHaveLength(4);
  });

  it("keeps card counts unknown when rescinded status is missing", () => {
    const incidents = payload.incidents.map(({ rescinded, ...row }) => row);
    const result = normalizeBsdIncidents(context, { ...payload, incidents });
    expect(result.status).toBe("accepted");
    if (result.status !== "accepted") return;
    expect(result.feed.counts).toEqual({
      cards: { total: null },
      rescindedCards: { total: null }
    });
  });

  it("keeps card counts unknown for incomplete feeds", () => {
    const result = normalizeBsdIncidents(
      { ...context, completeness: "incomplete" },
      payload
    );
    expect(result.status).toBe("accepted");
    if (result.status !== "accepted") return;
    expect(result.feed.counts.cards.total).toBeNull();
  });

  it("blocks wrong match identity and malformed incident timing", () => {
    expect(normalizeBsdIncidents(context, { ...payload, event_id: 1 })).toMatchObject({
      status: "blocked", cause: "invalid_payload"
    });
    expect(normalizeBsdIncidents(context, {
      ...payload,
      incidents: [{ type: "card", minute: 2, period_second: -1 }]
    })).toMatchObject({ status: "blocked", cause: "invalid_payload" });
  });
});

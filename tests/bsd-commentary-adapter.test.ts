import { describe, expect, it } from "vitest";
import { normalizeBsdCommentary } from "../src/domain/bets/bsd-commentary-adapter.js";

const context = {
  sourceId: "bsd",
  matchId: "223510",
  fetchedAt: "2026-12-04T12:00:00Z",
  completeness: "complete" as const
};

const payload = {
  event_id: 223510,
  status: "finished",
  has_play_by_play: true,
  commentary: [
    { id: "goal-1", type: "goal", team: "home", minute: 12, added_time: null, second: 8,
      player: { id: 101, name: "Player A" }, rescinded: false },
    { id: "card-1", type: "yellow_card", team: "home", minute: 23, added_time: null, second: null,
      player: { id: 102, name: "Player B" }, rescinded: false },
    { id: "card-2", type: "red_card", team: "away", minute: 67, added_time: null, second: null,
      player: { id: 202, name: "Player C" }, rescinded: true },
    { id: "card-3", type: "second_yellow_card", team: "away", minute: 70, added_time: null, second: null,
      player: { id: 203, name: "Player D" }, rescinded: false },
    { id: "corner-1", type: "corner", team: "home", minute: 75, added_time: null, second: 4,
      player: null },
    { id: "corner-2", type: "corner", team: "away", minute: 81, added_time: null, second: 1,
      player: null }
  ]
};

describe("BSD commentary adapter", () => {
  it("normalizes commentary events and leaves card counts to the incidents feed", () => {
    const result = normalizeBsdCommentary(context, payload);
    expect(result.status).toBe("accepted");
    if (result.status !== "accepted") return;
    expect(result.feed.counts).toEqual({
      corners: { home: 1, away: 1 },
      cards: { home: null, away: null }
    });
    expect(result.feed.events).toHaveLength(6);
    expect(result.feed.events.find(event => event.id === "card-2")?.rescinded).toBe(true);
  });

  it("does not infer zero corners without play-by-play coverage", () => {
    const result = normalizeBsdCommentary(context, {
      ...payload,
      has_play_by_play: false
    });
    expect(result.status).toBe("accepted");
    if (result.status !== "accepted") return;
    expect(result.feed.counts.corners).toEqual({ home: null, away: null });
    expect(result.feed.counts.cards).toEqual({ home: null, away: null });
    expect(result.feed.hasPlayByPlay).toBe(false);
  });

  it("keeps card counts unknown regardless of commentary card metadata", () => {
    const rows = payload.commentary.map(({ rescinded, ...row }) => row);
    const result = normalizeBsdCommentary(context, { ...payload, commentary: rows });
    expect(result.status).toBe("accepted");
    if (result.status !== "accepted") return;
    expect(result.feed.counts.cards).toEqual({ home: null, away: null });
    expect(result.feed.counts.corners).toEqual({ home: 1, away: 1 });
  });

  it("de-duplicates stable IDs and blocks conflicting duplicate IDs", () => {
    const duplicate = payload.commentary[0];
    const accepted = normalizeBsdCommentary(context, {
      ...payload, commentary: [...payload.commentary, duplicate]
    });
    expect(accepted.status).toBe("accepted");
    if (accepted.status === "accepted") expect(accepted.feed.events).toHaveLength(6);

    const conflicted = normalizeBsdCommentary(context, {
      ...payload,
      commentary: [...payload.commentary, { ...duplicate, minute: 13 }]
    });
    expect(conflicted).toMatchObject({ status: "blocked", cause: "invalid_payload" });
  });

  it("blocks wrong match identity and malformed rows", () => {
    expect(normalizeBsdCommentary(context, { ...payload, event_id: 999 })).toMatchObject({
      status: "blocked", cause: "invalid_payload"
    });
    expect(normalizeBsdCommentary(context, {
      ...payload, commentary: [{ ...payload.commentary[0], type: "unknown" }]
    })).toMatchObject({ status: "blocked", cause: "invalid_payload" });
  });
});

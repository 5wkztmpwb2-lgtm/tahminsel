import { describe, expect, it } from "vitest";
import { checkBsdShotmapAvailability, checkBsdStatAvailability } from "../src/domain/bets/stat-provider-availability.js";

const available = {
  event_id: 223510,
  status: "finished",
  available: { stats: true, shotmap: true },
  stat_keys: ["corners", "total_shots", "shots_on_target", "fouls", "yellow_cards", "red_cards", "offsides", "goal_kicks", "hit_woodwork"],
  odds_markets: ["1x2"]
};

describe("BSD per-match statistic availability", () => {
  it("recognizes each supported statistic using BSD's documented stat key", () => {
    expect(checkBsdStatAvailability(available, 223510, "corners")).toEqual({
      status: "available", statKey: "corners"
    });
    expect(checkBsdStatAvailability(available, 223510, "shots")).toEqual({
      status: "available", statKey: "total_shots"
    });
    expect(checkBsdStatAvailability(available, 223510, "shots_on_target")).toEqual({
      status: "available", statKey: "shots_on_target"
    });
    expect(checkBsdStatAvailability(available, 223510, "fouls")).toEqual({
      status: "available", statKey: "fouls"
    });
    expect(checkBsdStatAvailability(available, 223510, "yellow_cards")).toEqual({
      status: "available", statKey: "yellow_cards"
    });
    expect(checkBsdStatAvailability(available, 223510, "red_cards")).toEqual({
      status: "available", statKey: "red_cards"
    });
    expect(checkBsdStatAvailability(available, 223510, "offsides")).toEqual({
      status: "available", statKey: "offsides"
    });
    expect(checkBsdStatAvailability(available, 223510, "goal_kicks")).toEqual({
      status: "available", statKey: "goal_kicks"
    });
    expect(checkBsdStatAvailability(available, 223510, "woodwork")).toEqual({
      status: "available", statKey: "hit_woodwork"
    });
  });

  it("checks shotmap availability independently from aggregate stats", () => {
    expect(checkBsdShotmapAvailability(available, 223510)).toEqual({ status: "available" });
    expect(checkBsdShotmapAvailability({
      ...available, available: { stats: true, shotmap: false }
    }, 223510)).toMatchObject({ status: "unavailable" });
    expect(checkBsdShotmapAvailability({
      ...available, available: { stats: true }
    }, 223510)).toMatchObject({ status: "unknown" });
    expect(checkBsdShotmapAvailability(available, 999)).toMatchObject({ status: "unknown" });
  });

  it("does not confuse an unreported statistic with a zero count", () => {
    expect(checkBsdStatAvailability({
      ...available,
      stat_keys: ["total_shots"]
    }, 223510, "corners")).toMatchObject({ status: "unavailable" });
  });

  it("blocks when the statistics resource is unavailable or event identity differs", () => {
    expect(checkBsdStatAvailability({
      ...available,
      available: { stats: false }
    }, 223510, "corners")).toMatchObject({ status: "unavailable" });
    expect(checkBsdStatAvailability(available, 999, "corners")).toMatchObject({ status: "unknown" });
  });

  it("blocks malformed availability metadata", () => {
    expect(checkBsdStatAvailability({
      ...available,
      stat_keys: [null as unknown as string]
    }, 223510, "corners")).toMatchObject({ status: "unknown" });
  });
});

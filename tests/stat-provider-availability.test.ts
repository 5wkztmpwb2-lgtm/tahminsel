import { describe, expect, it } from "vitest";
import { checkBsdStatAvailability } from "../src/domain/bets/stat-provider-availability.js";

const available = {
  event_id: 223510,
  status: "finished",
  available: { stats: true },
  stat_keys: ["corners", "total_shots", "shots_on_target", "yellow_cards"],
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

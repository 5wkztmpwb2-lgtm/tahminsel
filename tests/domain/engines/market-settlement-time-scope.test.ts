import { describe, expect, it } from "vitest";
import { mapTimeScopeToObservationPeriod } from "../../../src/domain/engines/meaning-verified-selection.js";

describe("market settlement time-scope mapping", () => {
  it("maps only scopes represented exactly by the observation-period contract", () => {
    expect(mapTimeScopeToObservationPeriod("first_half_plus_stoppage")).toBe("first_half");
    expect(mapTimeScopeToObservationPeriod("second_half_plus_stoppage")).toBe("second_half");
    expect(mapTimeScopeToObservationPeriod("regulation_90_plus_stoppage")).toBe("full_time");
  });

  it("does not collapse added-time-only, half-time interval, or extra-time scopes into full periods", () => {
    for (const scope of [
      "first_half_added_time_only",
      "second_half_added_time_only",
      "half_time_interval_only",
      "regulation_plus_extra_time",
      "extra_time_only",
      "regulation_plus_extra_time_and_shootout",
      "remaining_match_only",
      "pre_match_only",
      undefined,
    ]) {
      expect(mapTimeScopeToObservationPeriod(scope)).toBe("unknown");
    }
  });
});

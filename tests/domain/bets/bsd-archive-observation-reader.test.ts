import { describe, expect, it } from "vitest";
import { readBsdArchiveObservationPage } from "../../../src/domain/bets/bsd-archive-observation-reader.js";
import type { BsdPostgresExecutor } from "../../../src/domain/bets/bsd-postgres-archive-persistence.js";

describe("readBsdArchiveObservationPage", () => {
  it("requires explicit positive league and season isolation before querying", async () => {
    let queried = false;
    const executor: Pick<BsdPostgresExecutor, "query"> = {
      async query() { queried = true; return { rows: [] }; },
    };
    await expect(readBsdArchiveObservationPage(executor, { leagueId: "39", seasonId: "2026" })).resolves.toMatchObject({
      scannedRecords: 0,
      observations: [],
    });
    expect(queried).toBe(true);
  });

  it("rejects unsafe paging limits before querying the database", async () => {
    let queried = false;
    const executor: Pick<BsdPostgresExecutor, "query"> = {
      async query() { queried = true; return { rows: [] }; },
    };
    await expect(readBsdArchiveObservationPage(executor, { leagueId: "39", seasonId: "2026", limit: 5001 })).rejects.toThrow();
    expect(queried).toBe(false);
  });
});

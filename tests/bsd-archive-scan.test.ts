import { describe, expect, it } from "vitest";
import { createBsdFinishedArchiveScanPlan } from "../src/domain/bets/bsd-archive-scan.js";

describe("BSD finished archive scan planner", () => {
  it("plans deterministic 200-row pages for a league season", () => {
    const plan = createBsdFinishedArchiveScanPlan({ leagueId: 85, seasonId: 1635, expectedFinishedCount: 450 });
    expect(plan.pages.map(({ offset, limit }) => ({ offset, limit }))).toEqual([
      { offset: 0, limit: 200 }, { offset: 200, limit: 200 }, { offset: 400, limit: 200 }
    ]);
    expect(plan.pages[0]!.url).toContain("league_id=85");
    expect(plan.pages[0]!.url).toContain("season_id=1635");
    expect(plan.pages[0]!.url).toContain("status=finished");
    expect(plan.pages[2]!.url).toContain("offset=400");
  });

  it("returns no pages for an empty season without inventing a request", () => {
    expect(createBsdFinishedArchiveScanPlan({ leagueId: 1, seasonId: 2, expectedFinishedCount: 0 }).pages).toEqual([]);
  });

  it("rejects invalid identifiers, counts and page sizes", () => {
    expect(() => createBsdFinishedArchiveScanPlan({ leagueId: 0, seasonId: 2, expectedFinishedCount: 1 })).toThrow();
    expect(() => createBsdFinishedArchiveScanPlan({ leagueId: 1, seasonId: -2, expectedFinishedCount: 1 })).toThrow();
    expect(() => createBsdFinishedArchiveScanPlan({ leagueId: 1, seasonId: 2, expectedFinishedCount: -1 })).toThrow();
    expect(() => createBsdFinishedArchiveScanPlan({ leagueId: 1, seasonId: 2, expectedFinishedCount: 1, pageSize: 201 })).toThrow();
  });
});

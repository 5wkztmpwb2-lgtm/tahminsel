import { describe, expect, it } from "vitest";
import {
  createBsdLeagueCatalogScanPlan,
  createBsdLeagueSeasonsUrl
} from "../src/domain/bets/bsd-league-catalog.js";

describe("BSD league catalogue scan planner", () => {
  it("plans deterministic pages using the API maximum page size", () => {
    const plan = createBsdLeagueCatalogScanPlan({ expectedLeagueCount: 450 });
    expect(plan.pages.map(({ offset, limit }) => ({ offset, limit }))).toEqual([
      { offset: 0, limit: 200 },
      { offset: 200, limit: 200 },
      { offset: 400, limit: 200 }
    ]);
    expect(plan.pages[0]!.url).toContain("limit=200");
    expect(plan.pages[2]!.url).toContain("offset=400");
  });

  it("does not request pages for an empty catalogue", () => {
    expect(createBsdLeagueCatalogScanPlan({ expectedLeagueCount: 0 }).pages).toEqual([]);
  });

  it("builds the all-seasons URL only for a valid league id", () => {
    expect(createBsdLeagueSeasonsUrl(85)).toBe("/api/v2/leagues/85/seasons/");
    expect(() => createBsdLeagueSeasonsUrl(0)).toThrow();
    expect(() => createBsdLeagueSeasonsUrl(1.5)).toThrow();
  });

  it("rejects invalid counts and page sizes", () => {
    expect(() => createBsdLeagueCatalogScanPlan({ expectedLeagueCount: -1 })).toThrow();
    expect(() => createBsdLeagueCatalogScanPlan({ expectedLeagueCount: 1, pageSize: 201 })).toThrow();
  });
});

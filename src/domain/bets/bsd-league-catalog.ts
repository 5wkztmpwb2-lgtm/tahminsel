export interface BsdLeagueCatalogScanInput {
  expectedLeagueCount: number;
  pageSize?: number;
}

export interface BsdLeagueCatalogPage {
  offset: number;
  limit: number;
  url: string;
}

export interface BsdLeagueCatalogScanPlan {
  sourceId: "bsd";
  expectedLeagueCount: number;
  pageSize: number;
  pages: BsdLeagueCatalogPage[];
}

/** Builds the paginated league catalogue requests; counts must come from BSD responses. */
export function createBsdLeagueCatalogScanPlan(
  input: BsdLeagueCatalogScanInput
): BsdLeagueCatalogScanPlan {
  const pageSize = input.pageSize ?? 200;
  if (!Number.isSafeInteger(input.expectedLeagueCount) || input.expectedLeagueCount < 0) {
    throw new Error("expectedLeagueCount must be a non-negative safe integer");
  }
  if (!Number.isSafeInteger(pageSize) || pageSize <= 0 || pageSize > 200) {
    throw new Error("pageSize must be an integer between 1 and 200");
  }

  const pages: BsdLeagueCatalogPage[] = [];
  for (let offset = 0; offset < input.expectedLeagueCount; offset += pageSize) {
    const params = new URLSearchParams({ limit: String(pageSize), offset: String(offset) });
    pages.push({ offset, limit: pageSize, url: `/api/v2/leagues/?${params.toString()}` });
  }
  return { sourceId: "bsd", expectedLeagueCount: input.expectedLeagueCount, pageSize, pages };
}

/** Returns the all-seasons endpoint for one validated BSD league id. */
export function createBsdLeagueSeasonsUrl(leagueId: number): string {
  if (!Number.isSafeInteger(leagueId) || leagueId <= 0) {
    throw new Error("leagueId must be a positive safe integer");
  }
  return `/api/v2/leagues/${leagueId}/seasons/`;
}

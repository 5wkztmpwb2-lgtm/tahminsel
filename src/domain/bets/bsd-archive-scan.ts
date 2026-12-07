export interface BsdFinishedArchiveScanInput {
  leagueId: number;
  seasonId: number;
  expectedFinishedCount: number;
  pageSize?: number;
}

export interface BsdFinishedArchivePage {
  offset: number;
  limit: number;
  url: string;
}

export interface BsdFinishedArchiveScanPlan {
  sourceId: "bsd";
  leagueId: number;
  seasonId: number;
  expectedFinishedCount: number;
  pageSize: number;
  pages: BsdFinishedArchivePage[];
}

/**
 * Builds a deterministic, read-only page plan for a BSD finished-match archive scan.
 * The caller obtains expectedFinishedCount from the API response count and must
 * persist each page idempotently before advancing to the next offset.
 */
export function createBsdFinishedArchiveScanPlan(
  input: BsdFinishedArchiveScanInput
): BsdFinishedArchiveScanPlan {
  const pageSize = input.pageSize ?? 200;
  if (!Number.isSafeInteger(input.leagueId) || input.leagueId <= 0) throw new Error("leagueId must be a positive safe integer");
  if (!Number.isSafeInteger(input.seasonId) || input.seasonId <= 0) throw new Error("seasonId must be a positive safe integer");
  if (!Number.isSafeInteger(input.expectedFinishedCount) || input.expectedFinishedCount < 0) throw new Error("expectedFinishedCount must be a non-negative safe integer");
  if (!Number.isSafeInteger(pageSize) || pageSize <= 0 || pageSize > 200) throw new Error("pageSize must be an integer between 1 and 200");

  const pages: BsdFinishedArchivePage[] = [];
  for (let offset = 0; offset < input.expectedFinishedCount; offset += pageSize) {
    const params = new URLSearchParams({
      league_id: String(input.leagueId),
      season_id: String(input.seasonId),
      status: "finished",
      limit: String(pageSize),
      offset: String(offset)
    });
    pages.push({ offset, limit: pageSize, url: `/api/v2/events/?${params.toString()}` });
  }
  return { sourceId: 'bsd', leagueId: input.leagueId, seasonId: input.seasonId, expectedFinishedCount: input.expectedFinishedCount, pageSize, pages };
}

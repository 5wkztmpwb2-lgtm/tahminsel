export interface BsdArchiveCheckpoint {
  sourceId: "bsd";
  leagueId: number;
  seasonId: number;
  expectedFinishedCount: number;
  pageSize: number;
  nextOffset: number;
  completedPages: number;
  processedEventIds: number[];
  status: "pending" | "complete";
}

export interface BsdArchivePageCommit {
  offset: number;
  eventIds: number[];
  reportedCount: number;
}

/** Creates a deterministic checkpoint before a league-season archive is fetched. */
export function createBsdArchiveCheckpoint(input: {
  leagueId: number;
  seasonId: number;
  expectedFinishedCount: number;
  pageSize?: number;
}): BsdArchiveCheckpoint {
  const pageSize = input.pageSize ?? 200;
  if (!Number.isSafeInteger(input.leagueId) || input.leagueId <= 0) throw new Error("leagueId must be positive");
  if (!Number.isSafeInteger(input.seasonId) || input.seasonId <= 0) throw new Error("seasonId must be positive");
  if (!Number.isSafeInteger(input.expectedFinishedCount) || input.expectedFinishedCount < 0) throw new Error("expectedFinishedCount must be non-negative");
  if (!Number.isSafeInteger(pageSize) || pageSize <= 0 || pageSize > 200) throw new Error("pageSize must be between 1 and 200");
  return {
    sourceId: "bsd",
    leagueId: input.leagueId,
    seasonId: input.seasonId,
    expectedFinishedCount: input.expectedFinishedCount,
    pageSize,
    nextOffset: 0,
    completedPages: 0,
    processedEventIds: [],
    status: input.expectedFinishedCount === 0 ? "complete" : "pending"
  };
}

/**
 * Advances only after the caller has durably upserted every event in the page.
 * Event IDs are deduplicated, while the offset advances by the actual page length.
 */
export function advanceBsdArchiveCheckpoint(
  checkpoint: BsdArchiveCheckpoint,
  page: BsdArchivePageCommit
): BsdArchiveCheckpoint {
  if (checkpoint.status === "complete") throw new Error("Archive checkpoint is already complete");
  if (page.offset !== checkpoint.nextOffset) throw new Error("Page offset does not match checkpoint");
  if (page.reportedCount !== checkpoint.expectedFinishedCount) {
    throw new Error("BSD finished-match count changed; restart or reconcile the scan");
  }
  if (page.eventIds.length > checkpoint.pageSize) throw new Error("Page contains more events than requested");
  if (page.eventIds.length === 0 && checkpoint.nextOffset < checkpoint.expectedFinishedCount) {
    throw new Error("BSD returned an empty page before the expected archive end");
  }
  for (const id of page.eventIds) {
    if (!Number.isSafeInteger(id) || id <= 0) throw new Error("Every event ID must be a positive safe integer");
  }

  const processed = new Set(checkpoint.processedEventIds);
  if (processed.size !== checkpoint.processedEventIds.length) {
    throw new Error("Checkpoint contains duplicate processed event IDs");
  }
  const pageIds = new Set<number>();
  for (const id of page.eventIds) {
    if (pageIds.has(id)) throw new Error(`Page contains duplicate event ID ${id}`);
    if (processed.has(id)) throw new Error(`Page repeats previously processed event ID ${id}`);
    pageIds.add(id);
    processed.add(id);
  }
  const nextOffset = checkpoint.nextOffset + page.eventIds.length;
  if (nextOffset > checkpoint.expectedFinishedCount) throw new Error("Page advanced beyond the expected archive count");

  return {
    ...checkpoint,
    nextOffset,
    completedPages: checkpoint.completedPages + 1,
    processedEventIds: [...processed].sort((a, b) => a - b),
    status: nextOffset >= checkpoint.expectedFinishedCount ? "complete" : "pending"
  };
}

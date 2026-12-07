import {
  advanceBsdArchiveCheckpoint,
  type BsdArchiveCheckpoint
} from "./bsd-archive-checkpoint.js";
import {
  createBsdArchivedEventRecord,
  type BsdArchivedEventInput,
  type BsdArchivedEventRecord
} from "./bsd-archive-record.js";

export interface BsdArchivePage {
  offset: number;
  reportedCount: number;
  events: BsdArchivedEventInput[];
}

export interface BsdArchivePersistence {
  /** Must upsert by record.recordKey; repeated calls for the same key must be safe. */
  upsertEvent(record: BsdArchivedEventRecord): Promise<void>;
  /** Persist the checkpoint only after every event in the page has been upserted. */
  saveCheckpoint(checkpoint: BsdArchiveCheckpoint): Promise<void>;
  /** Optional atomic page commit, implemented by transaction-capable stores. */
  commitPage?(records: BsdArchivedEventRecord[], checkpoint: BsdArchiveCheckpoint, expectedCheckpoint: BsdArchiveCheckpoint): Promise<void>;
}

export interface BsdArchivePageCommitResult {
  checkpoint: BsdArchiveCheckpoint;
  upsertedEventIds: number[];
  uniqueEventCount: number;
}

/**
 * Commits one bounded archive page.
 * Event records are durably upserted first; the resumable offset advances last.
 * If any upsert fails, the checkpoint is not advanced and the page can be retried.
 * Persistence must implement idempotent upsert on the stable BSD record key.
 */
export async function commitBsdArchivePage(
  checkpoint: BsdArchiveCheckpoint,
  page: BsdArchivePage,
  persistence: BsdArchivePersistence
): Promise<BsdArchivePageCommitResult> {
  if (page.offset !== checkpoint.nextOffset) throw new Error("Page offset does not match checkpoint");
  if (page.reportedCount !== checkpoint.expectedFinishedCount) {
    throw new Error("BSD finished-match count changed; restart or reconcile the scan");
  }
  if (page.events.length > checkpoint.pageSize) throw new Error("Page contains more events than requested");
  if (page.events.length === 0 && checkpoint.nextOffset < checkpoint.expectedFinishedCount) {
    throw new Error("BSD returned an empty page before the expected archive end");
  }

  const ids = page.events.map(event => event.eventId);
  if (ids.some(id => !Number.isSafeInteger(id) || id <= 0)) {
    throw new Error("Every event ID must be a positive safe integer");
  }
  const uniqueEvents = new Map<number, BsdArchivedEventInput>();
  const alreadyProcessed = new Set(checkpoint.processedEventIds);
  for (const event of page.events) {
    if (uniqueEvents.has(event.eventId)) {
      throw new Error(`BSD archive page contains duplicate event ID ${event.eventId}`);
    }
    if (alreadyProcessed.has(event.eventId)) {
      throw new Error(`BSD archive page repeats previously processed event ID ${event.eventId}`);
    }
    uniqueEvents.set(event.eventId, event);
  }

  const records = [...uniqueEvents.values()].map(event => createBsdArchivedEventRecord(event));
  const nextCheckpoint = advanceBsdArchiveCheckpoint(checkpoint, {
    offset: page.offset,
    eventIds: ids,
    reportedCount: page.reportedCount
  });

  if (persistence.commitPage) {
    await persistence.commitPage(records, nextCheckpoint, checkpoint);
  } else {
    for (const record of records) await persistence.upsertEvent(record);
    await persistence.saveCheckpoint(nextCheckpoint);
  }

  return {
    checkpoint: nextCheckpoint,
    upsertedEventIds: [...uniqueEvents.keys()].sort((a, b) => a - b),
    uniqueEventCount: uniqueEvents.size
  };
}

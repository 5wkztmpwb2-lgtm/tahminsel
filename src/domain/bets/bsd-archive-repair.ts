import { BsdApiError, parseBsdRateLimitRemaining, type BsdApiResponse } from "./bsd-api-client.js";
import type { BsdApiQuotaGuard } from "./bsd-api-quota-guard.js";
import type { BsdArchivedEventRecord, BsdArchiveSection } from "./bsd-archive-record.js";

export interface BsdArchiveRepairApi {
  get<T>(path: string): Promise<BsdApiResponse<T>>;
}
export interface BsdArchiveRepairPersistence {
  listEventsWithFailedSections(limit: number): Promise<BsdArchivedEventRecord[]>;
  upsertEvent(record: BsdArchivedEventRecord): Promise<void>;
  runRepairExclusive?<T>(work: (lockedPersistence: BsdArchiveRepairPersistence) => Promise<T>): Promise<T>;
}
export interface BsdArchiveRepairOptions {
  limit?: number;
  maxApiRequests?: number;
  fetchedAt?: string;
  quotaGuard?: BsdApiQuotaGuard;
}
export interface BsdArchiveRepairResult {
  inspectedEvents: number;
  repairedSections: number;
  stillFailedSections: number;
  apiRequests: number;
  repairedEventIds: number[];
}

const endpoints: Partial<Record<Exclude<BsdArchiveSection, "event">, string>> = {
  stats: "stats", lineups: "lineups", incidents: "incidents",
  commentary: "commentary", playerStats: "player-stats",
  odds: "odds", heatmaps: "heatmaps"
};

/** Re-fetches only failed sections; it never changes archive page checkpoints. */
async function repairBsdArchiveSectionsUnlocked(
  api: BsdArchiveRepairApi,
  persistence: BsdArchiveRepairPersistence,
  options: BsdArchiveRepairOptions = {}
): Promise<BsdArchiveRepairResult> {
  const limit = options.limit ?? 25;
  const maxApiRequests = options.maxApiRequests ?? 100;
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 500) throw new Error("limit must be between 1 and 500");
  if (!Number.isSafeInteger(maxApiRequests) || maxApiRequests < 1) throw new Error("maxApiRequests must be positive");
  const fetchedAt = options.fetchedAt ?? new Date().toISOString();
  if (!Number.isFinite(new Date(fetchedAt).getTime())) throw new Error("fetchedAt must be a valid date");

  const records = await persistence.listEventsWithFailedSections(limit);
  let apiRequests = 0;
  let repairedSections = 0;
  let stopAfterCurrentRecord = false;
  let stopError: unknown;
  const repairedEventIds: number[] = [];

  for (const stored of records) {
    const record: BsdArchivedEventRecord = {
      ...stored,
      sections: { ...stored.sections },
      sectionFetchStatus: { ...stored.sectionFetchStatus }
    };
    let changed = false;
    for (const [rawSection, status] of Object.entries(record.sectionFetchStatus)) {
      if (status?.state !== "failed") continue;
      const section = rawSection as Exclude<BsdArchiveSection, "event">;
      const endpoint = endpoints[section];
      if (!endpoint) continue;
      if (apiRequests >= maxApiRequests) {
        stopAfterCurrentRecord = true;
        break;
      }
      try {
        await options.quotaGuard?.reserveRequest();
      } catch (error) {
        // Persist any sections already repaired on this event before surfacing the stop condition.
        stopError = error;
        stopAfterCurrentRecord = true;
        break;
      }
      apiRequests += 1;
      let response: BsdApiResponse<unknown>;
      try {
        response = await api.get<unknown>(`/events/${record.sourceEventId}/${endpoint}/`);
      } catch (error) {
        if (error instanceof BsdApiError && error.status === 429) {
          stopError = error;
          stopAfterCurrentRecord = true;
          break;
        }
        continue;
      }
      const remaining = parseBsdRateLimitRemaining(response.rateLimit);
      let observationFailed = false;
      try {
        await options.quotaGuard?.observeResponse(response.rateLimit);
      } catch (error) {
        // The provider payload is already received: retain it even if quota-ledger
        // reconciliation fails, then stop before issuing any further requests.
        stopError = error;
        stopAfterCurrentRecord = true;
        observationFailed = true;
      }
      record.sections[section] = response.data;
      record.sectionFetchStatus[section] = { state: "fetched" };
      repairedSections += 1;
      if (section === "stats" && record.sectionFetchStatus.shotmap?.state === "failed" &&
          response.data && typeof response.data === "object" &&
          (response.data as Record<string, unknown>).shotmap !== undefined &&
          (response.data as Record<string, unknown>).shotmap !== null) {
        record.sections.shotmap = (response.data as Record<string, unknown>).shotmap;
        record.sectionFetchStatus.shotmap = { state: "fetched" };
        repairedSections += 1;
      }
      changed = true;
      if (observationFailed) break;
      if (remaining === 0) {
        stopAfterCurrentRecord = true;
        break;
      }
    }
    if (changed) {
      record.fetchedAt = fetchedAt;
      record.presentSections = Object.keys(record.sections) as BsdArchiveSection[];
      await persistence.upsertEvent(record);
      repairedEventIds.push(record.sourceEventId);
    }
    if (stopAfterCurrentRecord || apiRequests >= maxApiRequests) break;
  }

  if (stopError !== undefined) throw stopError;

  return {
    inspectedEvents: records.length,
    repairedSections,
    stillFailedSections: records.reduce((total, record) =>
      total + Object.entries(record.sectionFetchStatus).filter(([, status]) => status?.state === "failed").length, 0)
      - repairedSections,
    apiRequests,
    repairedEventIds
  };
}

/**
 * Runs repair under a PostgreSQL session advisory lock when the persistence
 * adapter supports it. This serializes independent workers across processes.
 * Test/in-memory adapters may omit the lock capability explicitly.
 */
export async function repairBsdArchiveSections(
  api: BsdArchiveRepairApi,
  persistence: BsdArchiveRepairPersistence,
  options: BsdArchiveRepairOptions = {}
): Promise<BsdArchiveRepairResult> {
  if (persistence.runRepairExclusive) {
    return persistence.runRepairExclusive(lockedPersistence =>
      repairBsdArchiveSectionsUnlocked(api, lockedPersistence, options));
  }
  return repairBsdArchiveSectionsUnlocked(api, persistence, options);
}

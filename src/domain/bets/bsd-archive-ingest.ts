import { BsdApiError, parseBsdRateLimitRemaining, type BsdApiResponse } from "./bsd-api-client.js";
import type { BsdArchiveCheckpoint } from "./bsd-archive-checkpoint.js";
import type { BsdApiQuotaGuard } from "./bsd-api-quota-guard.js";
import { createBsdEventCoverageSnapshot, type BsdAvailabilityPayload } from "./bsd-data-coverage.js";
import { commitBsdArchivePage, type BsdArchivePersistence } from "./bsd-archive-store.js";

export interface BsdArchiveIngestionApi {
  get<T>(path: string): Promise<BsdApiResponse<T>>;
}

interface BsdEventListPayload {
  count: number;
  results: Array<Record<string, unknown>>;
}

interface BsdEventDetail extends Record<string, unknown> {
  id: number;
  status?: string;
  has_play_by_play?: boolean;
}

export interface BsdArchiveIngestionOptions {
  /** Maximum events to process in one invocation; never exceeds checkpoint.pageSize. */
  maxEvents?: number;
  /** Hard upper bound including the event-list request. Budget reserves the worst-case endpoint count. */
  maxApiRequests?: number;
  /** Injected for deterministic tests; production callers should omit it. */
  fetchedAt?: string;
  /** Persistent cross-worker quota gate; use the same quota window key for every worker sharing this API key. */
  quotaGuard?: BsdApiQuotaGuard;
}

export interface BsdArchiveIngestionResult {
  checkpoint: BsdArchiveCheckpoint;
  eventCount: number;
  apiRequests: number;
  upsertedEventIds: number[];
}

/**
 * Fetches one bounded, finished-match page and every data section BSD marks available.
 * Persistence is injected and must be durable/idempotent; this function never stores
 * credentials, writes files, or advances a checkpoint before all event upserts succeed.
 */
export async function ingestBsdArchivePage(
  checkpoint: BsdArchiveCheckpoint,
  api: BsdArchiveIngestionApi,
  persistence: BsdArchivePersistence,
  options: BsdArchiveIngestionOptions = {}
): Promise<BsdArchiveIngestionResult> {
  if (checkpoint.status === "complete") throw new Error("Archive checkpoint is already complete");
  const maxEvents = options.maxEvents ?? 10;
  const maxApiRequests = options.maxApiRequests ?? 91;
  if (!Number.isSafeInteger(maxEvents) || maxEvents <= 0) throw new Error("maxEvents must be a positive safe integer");
  if (!Number.isSafeInteger(maxApiRequests) || maxApiRequests < 10) throw new Error("maxApiRequests must be at least 10");
  const boundedEvents = Math.min(maxEvents, checkpoint.pageSize, Math.floor((maxApiRequests - 1) / 9));
  if (boundedEvents <= 0) throw new Error("API request budget is too small for one event");
  const fetchedAt = options.fetchedAt ?? new Date().toISOString();
  if (!Number.isFinite(new Date(fetchedAt).getTime())) throw new Error("fetchedAt must be a valid date");

  let apiRequests = 0;
  let remainingDailyQuota: number | null = null;
  async function request<T>(path: string): Promise<BsdApiResponse<T>> {
    let lastError: unknown;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      if (remainingDailyQuota === 0) throw new Error("BSD daily API quota exhausted; archive checkpoint was not advanced");
      if (apiRequests >= maxApiRequests) throw new Error("BSD API request budget exceeded");
      await options.quotaGuard?.reserveRequest();
      apiRequests += 1;
      try {
        const response = await api.get<T>(path);
        remainingDailyQuota = parseBsdRateLimitRemaining(response.rateLimit);
        await options.quotaGuard?.observeResponse(response.rateLimit);
        return response;
      } catch (error) {
        if (error instanceof BsdApiError && error.status === 429) throw error;
        const message = error instanceof Error ? error.message : String(error);
        const retryable = error instanceof TypeError ||
          /fetch failed|ECONNRESET|ETIMEDOUT|UND_ERR|socket hang up|network timeout/i.test(message);
        if (!retryable || attempt === 2) throw error;
        lastError = error;
        await new Promise<void>(resolve => setTimeout(resolve, 500 * (2 ** attempt)));
      }
    }
    throw lastError instanceof Error ? lastError : new Error("BSD request failed after transient retries");
  }

  async function get<T>(path: string): Promise<T> {
    return (await request<T>(path)).data;
  }

  const list = await get<BsdEventListPayload>(
    `/events/?league_id=${checkpoint.leagueId}&season_id=${checkpoint.seasonId}&status=finished&limit=${boundedEvents}&offset=${checkpoint.nextOffset}`
  );
  if (!list || !Number.isSafeInteger(list.count) || !Array.isArray(list.results)) {
    throw new Error("BSD finished-event page has an invalid response shape");
  }
  if (list.count !== checkpoint.expectedFinishedCount) {
    throw new Error("BSD finished-match count changed; restart or reconcile the scan");
  }
  if (list.results.length > boundedEvents) throw new Error("BSD returned more events than the bounded request");
  if (list.results.length === 0 && checkpoint.nextOffset < checkpoint.expectedFinishedCount) {
    throw new Error("BSD returned an empty page before the expected archive end");
  }

  const archivedEvents = [];
  for (const listedEvent of list.results) {
    const eventId = Number(listedEvent.id);
    if (!Number.isSafeInteger(eventId) || eventId <= 0) throw new Error("BSD event list contains an invalid event ID");

    const [detail, availability] = await Promise.all([
      get<BsdEventDetail>(`/events/${eventId}/`),
      get<BsdAvailabilityPayload>(`/events/${eventId}/availability/`)
    ]);
    if (!detail || Number(detail.id) !== eventId || detail.status !== "finished") {
      throw new Error(`BSD event ${eventId} is not a verified finished event`);
    }
    if (!availability || Number(availability.event_id) !== eventId || !availability.available ||
        typeof availability.available !== "object") {
      throw new Error(`BSD availability response is invalid for event ${eventId}`);
    }

    const available = availability.available;
    const sections: Record<string, unknown> = {};
    const sectionFetchStatus: Record<string, { state: "fetched" | "unavailable" | "unknown" | "failed"; reason?: string }> = {};

    const optionalFetch = async (key: string, path: string, isAvailable: boolean | null | undefined) => {
      if (isAvailable === false) {
        sectionFetchStatus[key] = { state: "unavailable" };
        return;
      }
      if (isAvailable !== true) {
        sectionFetchStatus[key] = { state: "unknown", reason: "availability_not_confirmed" };
        return;
      }
      // Each retry consumes a quota reservation; quota and 429 failures remain fatal.
      let response: BsdApiResponse<unknown>;
      try {
        response = await request<unknown>(`/events/${eventId}/${path}/`);
      } catch (error) {
        if (error instanceof BsdApiError && error.status === 429) throw error;
        if (error instanceof Error && /quota exhausted|request budget exceeded|quota guard refused/i.test(error.message)) throw error;
        sectionFetchStatus[key] = { state: "failed", reason: "provider_request_failed" };
        return;
      }
      sections[key] = response.data;
      sectionFetchStatus[key] = { state: "fetched" };
    };

    // Each optional section is isolated. A transient failure is recorded and does
    // not prevent successfully fetched sections or the page checkpoint from committing.
    await optionalFetch("stats", "stats", available.stats === true || available.shotmap === true
      ? true : available.stats === false && available.shotmap === false ? false : undefined);

    if (available.shotmap === true) {
      const stats = sections.stats;
      if (stats && typeof stats === "object" &&
          (stats as Record<string, unknown>).shotmap !== undefined &&
          (stats as Record<string, unknown>).shotmap !== null) {
        sections.shotmap = (stats as Record<string, unknown>).shotmap;
        sectionFetchStatus.shotmap = { state: "fetched" };
      } else {
        sectionFetchStatus.shotmap = {
          state: "failed",
          reason: sectionFetchStatus.stats?.state === "failed" ? "dependent_stats_request_failed" : "missing_from_stats_response"
        };
      }
    } else if (available.shotmap === false) {
      sectionFetchStatus.shotmap = { state: "unavailable" };
    } else {
      sectionFetchStatus.shotmap = { state: "unknown", reason: "availability_not_confirmed" };
    }

    await optionalFetch("lineups", "lineups", available.lineups);
    await optionalFetch("incidents", "incidents", available.incidents);
    await optionalFetch("commentary", "commentary", detail.has_play_by_play === true ? true : detail.has_play_by_play === false ? false : undefined);
    await optionalFetch("playerStats", "player-stats", available.player_stats);
    await optionalFetch("odds", "odds", available.odds);
    await optionalFetch("heatmaps", "heatmaps", available.heatmaps);

    archivedEvents.push({
      eventId,
      leagueId: checkpoint.leagueId,
      seasonId: checkpoint.seasonId,
      fetchedAt,
      event: detail,
      coverage: createBsdEventCoverageSnapshot(availability),
      sections: {
        stats: sections.stats,
        lineups: sections.lineups,
        incidents: sections.incidents,
        commentary: sections.commentary,
        playerStats: sections.playerStats,
        shotmap: sections.shotmap,
        odds: sections.odds,
        heatmaps: sections.heatmaps
      },
      sectionFetchStatus
    });
  }

  const committed = await commitBsdArchivePage(checkpoint, {
    offset: checkpoint.nextOffset,
    reportedCount: list.count,
    events: archivedEvents
  }, persistence);

  return {
    checkpoint: committed.checkpoint,
    eventCount: committed.uniqueEventCount,
    apiRequests,
    upsertedEventIds: committed.upsertedEventIds
  };
}

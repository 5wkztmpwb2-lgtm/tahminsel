import { parseBsdRateLimitRemaining } from "./bsd-api-client.js";
import type { BsdApiQuotaGuard } from "./bsd-api-quota-guard.js";

export interface BsdPagedResponse<T> {
  count: number;
  next: string | null;
  previous?: string | null;
  results: T[];
}

export interface BsdPageClient {
  get<T>(path: string): Promise<{ data: T; rateLimit: string | null; rateLimitPolicy: string | null }>;
}

export interface BsdCollectionScanOptions {
  pageSize?: number;
  maxPages: number;
  startOffset?: number;
  /** Persistent cross-worker quota gate shared by every worker using this API key. */
  quotaGuard?: BsdApiQuotaGuard;
}

export interface BsdCollectionScanResult<T> {
  results: T[];
  totalCount: number;
  pagesFetched: number;
  nextOffset: number | null;
  truncated: boolean;
  lastRateLimit: string | null;
  rateLimitPolicy: string | null;
}

/**
 * Reads a bounded number of pages from a BSD list endpoint.
 * The caller controls maxPages to keep historical scans within API quota.
 * It follows BSD count/results pagination and does not fetch unbounded pages.
 */
export async function fetchBsdCollectionPages<T>(
  client: BsdPageClient,
  endpoint: string,
  options: BsdCollectionScanOptions
): Promise<BsdCollectionScanResult<T>> {
  const pageSize = options.pageSize ?? 200;
  const startOffset = options.startOffset ?? 0;
  if (!endpoint.startsWith("/") || endpoint.startsWith("//") || endpoint.includes("..") || endpoint.includes("#")) {
    throw new Error("endpoint must be a safe absolute BSD API path");
  }
  if (!Number.isSafeInteger(pageSize) || pageSize <= 0 || pageSize > 200) {
    throw new Error("pageSize must be between 1 and 200");
  }
  if (!Number.isSafeInteger(options.maxPages) || options.maxPages <= 0) {
    throw new Error("maxPages must be a positive safe integer");
  }
  if (!Number.isSafeInteger(startOffset) || startOffset < 0) {
    throw new Error("startOffset must be a non-negative safe integer");
  }

  const results: T[] = [];
  let totalCount: number | null = null;
  let pagesFetched = 0;
  let nextOffset: number | null = startOffset;
  let lastRateLimit: string | null = null;
  let rateLimitPolicy: string | null = null;
  let remainingDailyQuota: number | null = null;

  while (nextOffset !== null && pagesFetched < options.maxPages) {
    if (remainingDailyQuota === 0) throw new Error("BSD daily API quota exhausted; resume from the last committed offset");
    const requestUrl = new URL(endpoint, "https://bsd.invalid");
    requestUrl.searchParams.set("limit", String(pageSize));
    requestUrl.searchParams.set("offset", String(nextOffset));
    const requestPath: string = `${requestUrl.pathname}${requestUrl.search}`;
    await options.quotaGuard?.reserveRequest();
    const response: { data: BsdPagedResponse<T>; rateLimit: string | null; rateLimitPolicy: string | null } =
      await client.get<BsdPagedResponse<T>>(requestPath);
    const page: BsdPagedResponse<T> = response.data;
    if (!page || !Number.isSafeInteger(page.count) || page.count < 0 || !Array.isArray(page.results)) {
      throw new Error("BSD list response must contain a valid count and results array");
    }
    if (page.results.length > pageSize) throw new Error("BSD returned more results than requested");
    if (totalCount !== null && totalCount !== page.count) {
      throw new Error("BSD collection count changed during pagination; restart the scan");
    }
    totalCount = page.count;
    results.push(...page.results);
    pagesFetched += 1;
    lastRateLimit = response.rateLimit;
    rateLimitPolicy = response.rateLimitPolicy;
    remainingDailyQuota = parseBsdRateLimitRemaining(response.rateLimit);
    await options.quotaGuard?.observeResponse(response.rateLimit);

    const candidate: number = nextOffset + page.results.length;
    if (page.results.length === 0 && candidate < totalCount) {
      throw new Error("BSD returned an empty page before the reported collection end");
    }
    nextOffset = candidate >= totalCount ? null : candidate;
  }

  return {
    results,
    totalCount: totalCount ?? 0,
    pagesFetched,
    nextOffset,
    truncated: nextOffset !== null,
    lastRateLimit,
    rateLimitPolicy
  };
}

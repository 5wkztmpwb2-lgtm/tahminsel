import { describe, expect, it, vi } from "vitest";
import { fetchBsdCollectionPages } from "../src/domain/bets/bsd-api-pagination.js";

describe("BSD quota-bounded collection pagination", () => {
  it("fetches only the requested number of pages and returns a resume offset", async () => {
    const get = vi.fn()
      .mockResolvedValueOnce({
        data: { count: 450, results: Array.from({ length: 200 }, (_, id) => id) },
        rateLimit: "remaining=7000", rateLimitPolicy: "daily=7500"
      })
      .mockResolvedValueOnce({
        data: { count: 450, results: Array.from({ length: 200 }, (_, id) => id + 200) },
        rateLimit: "remaining=6999", rateLimitPolicy: "daily=7500"
      });
    const result = await fetchBsdCollectionPages({ get }, "/api/v2/events/?league_id=85", {
      maxPages: 2, pageSize: 200
    });
    expect(get).toHaveBeenCalledTimes(2);
    expect(get.mock.calls[0]![0]).toBe("/api/v2/events/?league_id=85&limit=200&offset=0");
    expect(get.mock.calls[1]![0]).toBe("/api/v2/events/?league_id=85&limit=200&offset=200");
    expect(result.results).toHaveLength(400);
    expect(result.totalCount).toBe(450);
    expect(result.nextOffset).toBe(400);
    expect(result.truncated).toBe(true);
    expect(result.lastRateLimit).toBe("remaining=6999");
  });

  it("stops when all results are fetched and handles empty collections", async () => {
    const get = vi.fn().mockResolvedValue({
      data: { count: 0, results: [] }, rateLimit: null, rateLimitPolicy: null
    });
    const result = await fetchBsdCollectionPages({ get }, "/leagues/", { maxPages: 3 });
    expect(result).toMatchObject({
      results: [], totalCount: 0, pagesFetched: 1, nextOffset: null, truncated: false
    });
  });

  it("rejects malformed pages and unsafe scan settings", async () => {
    const client = { get: vi.fn().mockResolvedValue({
      data: { count: -1, results: [] }, rateLimit: null, rateLimitPolicy: null
    }) };
    await expect(fetchBsdCollectionPages(client, "/events/", { maxPages: 1 })).rejects.toThrow();
    await expect(fetchBsdCollectionPages(client, "/../events/", { maxPages: 1 })).rejects.toThrow();
    await expect(fetchBsdCollectionPages(client, "/events/", { maxPages: 0 })).rejects.toThrow();
    await expect(fetchBsdCollectionPages(client, "/events/", { maxPages: 1, pageSize: 201 })).rejects.toThrow();
  });

  it("stops on inconsistent counts or an empty page before the reported end", async () => {
    const changedCount = vi.fn()
      .mockResolvedValueOnce({ data: { count: 3, results: [1, 2] }, rateLimit: null, rateLimitPolicy: null })
      .mockResolvedValueOnce({ data: { count: 4, results: [3, 4] }, rateLimit: null, rateLimitPolicy: null });
    await expect(fetchBsdCollectionPages({ get: changedCount }, "/events/", { maxPages: 3, pageSize: 2 })).rejects.toThrow(/count changed/);

    const earlyEmpty = vi.fn().mockResolvedValue({
      data: { count: 5, results: [] }, rateLimit: null, rateLimitPolicy: null
    });
    await expect(fetchBsdCollectionPages({ get: earlyEmpty }, "/events/", { maxPages: 1 })).rejects.toThrow(/empty page/);
  });

  it("replaces existing pagination parameters rather than duplicating them", async () => {
    const get = vi.fn().mockResolvedValue({
      data: { count: 1, results: [{ id: 1 }] }, rateLimit: null, rateLimitPolicy: null
    });
    await fetchBsdCollectionPages({ get }, "/events/?limit=10&offset=90&status=finished", { maxPages: 1 });
    expect(get.mock.calls[0]![0]).toBe("/events/?limit=200&offset=0&status=finished");
  });

  it("propagates a failed page request without changing the caller's resume offset", async () => {
    const get = vi.fn()
      .mockRejectedValueOnce(new Error("temporary upstream failure"))
      .mockResolvedValueOnce({
        data: { count: 3, results: [{ id: 3 }] },
        rateLimit: "remaining=7490", rateLimitPolicy: "daily=7500"
      });
    await expect(fetchBsdCollectionPages({ get }, "/events/", {
      maxPages: 1, pageSize: 1, startOffset: 2
    })).rejects.toThrow("temporary upstream failure");
    const resumed = await fetchBsdCollectionPages({ get }, "/events/", {
      maxPages: 1, pageSize: 1, startOffset: 2
    });
    expect(get).toHaveBeenCalledTimes(2);
    expect(get.mock.calls[1]![0]).toBe("/events/?limit=1&offset=2");
    expect(resumed.results).toEqual([{ id: 3 }]);
    expect(resumed.nextOffset).toBeNull();
  });


  it("does not issue another page request after BSD reports zero remaining quota", async () => {
    const get = vi.fn().mockResolvedValue({
      data: { count: 2, results: [{ id: 1 }] },
      rateLimit: '"football";r=0;t=600',
      rateLimitPolicy: '"football";q=7500;w=86400'
    });
    await expect(fetchBsdCollectionPages({ get }, "/events/", {
      maxPages: 2, pageSize: 1
    })).rejects.toThrow(/daily API quota exhausted/);
    expect(get).toHaveBeenCalledOnce();
  });

});

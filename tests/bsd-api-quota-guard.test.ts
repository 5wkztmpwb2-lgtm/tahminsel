import { describe, expect, it } from "vitest";
import { createPostgresBsdApiQuotaGuard } from "../src/domain/bets/bsd-api-quota-guard.js";

describe("persistent BSD API quota guard", () => {
  it("atomically limits reservations shared by concurrent workers", async () => {
    let consumed = 0;
    let remaining: number | null = null;
    let blocked = false;
    const executor = {
      async query(sql: string, values?: readonly unknown[]) {
        if (sql.includes("INSERT INTO bsd_api_quota_windows")) return { rows: [] };
        if (sql.includes("SET consumed_count = GREATEST")) {
          const limit = 2;
          if (blocked || Math.max(consumed, limit - (remaining ?? limit)) >= limit) return { rows: [] };
          consumed = Math.max(consumed, limit - (remaining ?? limit)) + 1;
          return { rows: [{ consumed_count: consumed }] };
        }
        if (sql.includes("SET server_remaining = LEAST")) {
          const value = Number(values?.[1]);
          remaining = Math.min(remaining ?? 2, value);
          consumed = Math.max(consumed, 2 - value);
          blocked ||= value === 0;
          return { rows: [] };
        }
        throw new Error("Unexpected SQL");
      }
    };
    const guard = createPostgresBsdApiQuotaGuard(executor, {
      quotaWindowKey: "provider-window-2026-12-04",
      dailyLimit: 2
    });
    const outcomes = await Promise.allSettled([
      guard.reserveRequest(), guard.reserveRequest(), guard.reserveRequest()
    ]);
    expect(outcomes.filter(item => item.status === "fulfilled")).toHaveLength(2);
    expect(outcomes.filter(item => item.status === "rejected")).toHaveLength(1);
  });

  it("reconciles provider remaining metadata and permanently blocks a depleted window", async () => {
    let consumed = 0;
    let remaining: number | null = null;
    let blocked = false;
    const executor = {
      async query(sql: string, values?: readonly unknown[]) {
        if (sql.includes("INSERT INTO bsd_api_quota_windows")) return { rows: [] };
        if (sql.includes("SET consumed_count = GREATEST")) {
          if (blocked || Math.max(consumed, 10 - (remaining ?? 10)) >= 10) return { rows: [] };
          consumed = Math.max(consumed, 10 - (remaining ?? 10)) + 1;
          return { rows: [{ consumed_count: consumed }] };
        }
        if (sql.includes("SET server_remaining = LEAST")) {
          const value = Number(values?.[1]);
          remaining = Math.min(remaining ?? 10, value);
          consumed = Math.max(consumed, 10 - value);
          blocked ||= value === 0;
          return { rows: [] };
        }
        throw new Error("Unexpected SQL");
      }
    };
    const guard = createPostgresBsdApiQuotaGuard(executor, {
      quotaWindowKey: "provider-window-1",
      dailyLimit: 10
    });
    await guard.observeResponse('"football";r=3;t=60');
    expect(consumed).toBe(7);
    await guard.reserveRequest();
    expect(consumed).toBe(8);
    await guard.observeResponse('"football";r=0;t=60');
    await expect(guard.reserveRequest()).rejects.toThrow(/quota window is exhausted or blocked/);
  });

  it("requires an explicit quota window and valid limit", () => {
    const executor = { async query() { return { rows: [] }; } };
    expect(() => createPostgresBsdApiQuotaGuard(executor, { quotaWindowKey: " " })).toThrow(/quotaWindowKey/);
    expect(() => createPostgresBsdApiQuotaGuard(executor, { quotaWindowKey: "x", dailyLimit: 0 })).toThrow(/dailyLimit/);
    expect(() => createPostgresBsdApiQuotaGuard(executor, { quotaWindowKey: "x", maxRequestsPerSecond: 26 })).toThrow(/maxRequestsPerSecond/);
  });
});

import { parseBsdRateLimitRemaining } from "./bsd-api-client.js";
import type { BsdPostgresExecutor } from "./bsd-postgres-archive-persistence.js";

/**
 * Persistent quota gate shared by every worker using the same API key and quota window.
 * A reservation is consumed before the network call; failed calls are deliberately not
 * refunded because the provider may have counted them.
 */
export interface BsdApiQuotaGuard {
  reserveRequest(): Promise<void>;
  observeResponse(rateLimit: string | null): Promise<void>;
}

export interface BsdPostgresApiQuotaGuardOptions {
  /** Stable provider quota-window identifier; rotate only when the provider resets its quota. */
  quotaWindowKey: string;
  dailyLimit?: number;
}

export function createPostgresBsdApiQuotaGuard(
  executor: BsdPostgresExecutor,
  options: BsdPostgresApiQuotaGuardOptions
): BsdApiQuotaGuard {
  const dailyLimit = options.dailyLimit ?? 7500;
  if (!options.quotaWindowKey.trim()) throw new Error("quotaWindowKey is required");
  if (!Number.isSafeInteger(dailyLimit) || dailyLimit <= 0) throw new Error("dailyLimit must be a positive safe integer");

  async function ensureRow(): Promise<void> {
    await executor.query(
      `INSERT INTO bsd_api_quota_windows (source_id, quota_window_key, daily_limit)
       VALUES ('bsd', $1, $2)
       ON CONFLICT (source_id, quota_window_key) DO NOTHING`,
      [options.quotaWindowKey, dailyLimit]
    );
  }

  return {
    async reserveRequest() {
      await ensureRow();
      const result = await executor.query(
        `UPDATE bsd_api_quota_windows
         SET consumed_count = GREATEST(
           consumed_count,
           daily_limit - COALESCE(server_remaining, daily_limit)
         ) + 1,
         updated_at = NOW()
         WHERE source_id = 'bsd' AND quota_window_key = $1
           AND blocked = FALSE
           AND GREATEST(consumed_count, daily_limit - COALESCE(server_remaining, daily_limit)) < daily_limit
         RETURNING consumed_count`,
        [options.quotaWindowKey]
      );
      if (!result || typeof result !== "object" || !("rows" in result) ||
          !Array.isArray((result as { rows: unknown }).rows) ||
          (result as { rows: unknown[] }).rows.length !== 1) {
        throw new Error("BSD API quota guard refused the request; quota window is exhausted or blocked");
      }
    },

    async observeResponse(rateLimit) {
      const remaining = parseBsdRateLimitRemaining(rateLimit);
      if (remaining === null) return;
      if (remaining > dailyLimit) throw new Error("BSD reported remaining quota above the configured daily limit");
      await ensureRow();
      await executor.query(
        `UPDATE bsd_api_quota_windows
         SET server_remaining = LEAST(COALESCE(server_remaining, daily_limit), $2),
             consumed_count = GREATEST(consumed_count, daily_limit - $2),
             blocked = blocked OR $2 = 0,
             updated_at = NOW()
         WHERE source_id = 'bsd' AND quota_window_key = $1`,
        [options.quotaWindowKey, remaining]
      );
    }
  };
}

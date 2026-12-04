import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { readFile } from "node:fs/promises";
import { Pool } from "pg";
import { createBsdNodePostgresExecutor } from "../src/domain/bets/bsd-node-postgres-executor.js";
import { createPostgresBsdArchivePersistence } from "../src/domain/bets/bsd-postgres-archive-persistence.js";
import { createPostgresBsdApiQuotaGuard } from "../src/domain/bets/bsd-api-quota-guard.js";
import { repairBsdArchiveSections } from "../src/domain/bets/bsd-archive-repair.js";
import { createBsdArchivedEventRecord } from "../src/domain/bets/bsd-archive-record.js";
import { createBsdEventCoverageSnapshot } from "../src/domain/bets/bsd-data-coverage.js";
import type { BsdNodePostgresPool } from "../src/domain/bets/bsd-node-postgres-executor.js";

const databaseUrl = process.env.DATABASE_URL;
const postgresDescribe = databaseUrl ? describe : describe.skip;

postgresDescribe("live PostgreSQL BSD archive integration", () => {
  let pool: Pool;
  let persistence: ReturnType<typeof createPostgresBsdArchivePersistence>;

  beforeAll(async () => {
    pool = new Pool({ connectionString: databaseUrl });
    await pool.query(await readFile(new URL("../docs/storage/001_bsd_archive_postgres.sql", import.meta.url), "utf8"));
    await pool.query(await readFile(new URL("../docs/storage/004_bsd_api_quota_ledger.sql", import.meta.url), "utf8"));
    const executor = createBsdNodePostgresExecutor(pool as unknown as BsdNodePostgresPool);
    persistence = createPostgresBsdArchivePersistence(executor);
  });

  afterAll(async () => {
    await pool?.end();
  });

  it("reads failed JSONB sections, repairs them, and persists the refreshed record", async () => {
    const eventId = 900001;
    const coverage = createBsdEventCoverageSnapshot({
      event_id: eventId, status: "finished", available: { stats: true, odds: true }
    });
    const original = createBsdArchivedEventRecord({
      eventId, leagueId: 10, seasonId: 2026,
      fetchedAt: "2026-12-04T00:00:00Z",
      event: { id: eventId, status: "finished" },
      coverage,
      sections: { stats: { shots: 3 } },
      sectionFetchStatus: { odds: { state: "failed", reason: "ci_integration_test" } }
    });
    await persistence.upsertEvent(original);

    const listed = await persistence.listEventsWithFailedSections(10);
    expect(listed.map(record => record.sourceEventId)).toContain(eventId);
    const beforeRepair = await persistence.createCoverageAndIntegrityReport(10, 2026);
    expect(beforeRepair.coverage.uniqueMatchCount).toBe(1);
    expect(beforeRepair.integrity.archivedRecordCount).toBe(1);
    expect(beforeRepair.integrity.eventsWithFailedSections).toBe(1);
    expect(beforeRepair.integrity.failedSectionCount).toBe(1);
    expect(beforeRepair.integrity.integrityIssueCount).toBe(0);

    const result = await repairBsdArchiveSections({
      async get<T>(path: string) {
        expect(path).toBe(`/events/${eventId}/odds/`);
        return { data: { markets: ["1X2", "btts"] } as T, rateLimit: "r=100", rateLimitPolicy: null };
      }
    }, persistence, { fetchedAt: "2026-12-04T01:00:00Z" });

    expect(result.repairedSections).toBe(1);
    expect(result.repairedEventIds).toContain(eventId);
    expect(await persistence.listEventsWithFailedSections(10)).toEqual([]);

    const stored = await pool.query(
      "SELECT raw_record, sections FROM bsd_archive_events WHERE source_id = 'bsd' AND source_event_id = $1",
      [eventId]
    );
    expect(stored.rows[0].raw_record.sectionFetchStatus.odds.state).toBe("fetched");
    expect(stored.rows[0].sections.odds.markets).toEqual(["1X2", "btts"]);
    expect(stored.rows[0].sections.stats).toEqual({ shots: 3 });
    const afterRepair = await persistence.createCoverageAndIntegrityReport(10, 2026);
    expect(afterRepair.coverage.uniqueMatchCount).toBe(1);
    expect(afterRepair.coverage.availabilityTotals.odds).toEqual({ available: 1, unavailable: 0, unknown: 0 });
    expect(afterRepair.integrity.eventsWithFailedSections).toBe(0);
    expect(afterRepair.integrity.failedSectionCount).toBe(0);
    expect(afterRepair.integrity.integrityIssueCount).toBe(0);
  });

  it("enforces the shared quota ledger with PostgreSQL atomic reservations", async () => {
    const guard = createPostgresBsdApiQuotaGuard(
      createBsdNodePostgresExecutor(pool as unknown as BsdNodePostgresPool),
      { quotaWindowKey: "ci-integration-window", dailyLimit: 2, maxRequestsPerSecond: 25 }
    );
    await guard.reserveRequest();
    await guard.observeResponse("r=1");
    await guard.reserveRequest();
    await guard.observeResponse("r=0");
    await expect(guard.reserveRequest()).rejects.toThrow("quota window is exhausted or blocked");
  });
});

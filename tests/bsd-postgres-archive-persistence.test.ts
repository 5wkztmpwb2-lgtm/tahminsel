import { describe, expect, it } from "vitest";
import { createPostgresBsdArchivePersistence, loadOrCreateBsdArchiveCheckpoint } from "../src/domain/bets/bsd-postgres-archive-persistence.js";
import { createBsdArchivedEventRecord } from "../src/domain/bets/bsd-archive-record.js";
import { createBsdArchiveCheckpoint } from "../src/domain/bets/bsd-archive-checkpoint.js";
import { createBsdEventCoverageSnapshot } from "../src/domain/bets/bsd-data-coverage.js";

const checkpointRow = (nextOffset = 2) => ({
  source_id: "bsd", league_id: "4", season_id: "2026",
  expected_finished_count: "5", page_size: 2, next_offset: String(nextOffset),
  completed_pages: nextOffset === 0 ? 0 : 1, status: nextOffset === 5 ? "complete" : "pending"
});

const record = (eventId = 77) => createBsdArchivedEventRecord({
  eventId, leagueId: 4, seasonId: 2026,
  fetchedAt: "2026-12-04T02:00:00Z",
  event: { id: eventId, status: "finished" },
  coverage: createBsdEventCoverageSnapshot({
    event_id: eventId, status: "finished", available: { stats: true }
  }),
  sections: { stats: { corners: 4 } }
});

describe("PostgreSQL BSD archive persistence", () => {
  it("routes repair reads through the dedicated advisory-lock connection", async () => {
    const lockedQueries: string[] = [];
    const persistence = createPostgresBsdArchivePersistence({
      async query() { throw new Error("pool-level query must not be used while repair lock is held"); },
      async withAdvisoryLock(lockKey, work) {
        expect(lockKey).toBe(1112757330);
        return work({
          async query(sql) {
            lockedQueries.push(sql);
            return { rows: [] };
          }
        });
      }
    });
    await persistence.runRepairExclusive!(async lockedPersistence => {
      await lockedPersistence.listEventsWithFailedSections(10);
    });
    expect(lockedQueries).toHaveLength(1);
    expect(lockedQueries[0]).toContain("FROM bsd_archive_events");
  });

  it("upserts an event with source, league-season and raw-section provenance", async () => {
    const calls: Array<{ sql: string; values: readonly unknown[] }> = [];
    const persistence = createPostgresBsdArchivePersistence({
      async query(sql, values = []) { calls.push({ sql, values }); return {}; }
    });
    await persistence.upsertEvent(record());
    expect(calls).toHaveLength(1);
    expect(calls[0]!.sql).toContain("ON CONFLICT (record_key) DO UPDATE");
    expect(calls[0]!.values[0]).toBe("bsd:event:77");
    expect(calls[0]!.values[3]).toBe(4);
    expect(calls[0]!.values[4]).toBe(2026);
  });

  it("persists processed IDs as normalized ledger rows, not checkpoint JSON", async () => {
    const calls: Array<{ sql: string; values: readonly unknown[] }> = [];
    const persistence = createPostgresBsdArchivePersistence({
      async query() { throw new Error("Checkpoint writes must use transaction client"); },
      async transaction(work) {
        return work({
          async query(sql, values = []) {
            calls.push({ sql, values });
            if (sql.includes("INSERT INTO bsd_archive_checkpoint_events")) {
              const eventId = Number(sql.match(/, (\\d+)\\)\\s*ON CONFLICT/)?.[1]);
              return { rows: [{ event_id: eventId }] };
            }
            return {};
          }
        });
      }
    });
    await persistence.saveCheckpoint({
      ...createBsdArchiveCheckpoint({ leagueId: 4, seasonId: 2026, expectedFinishedCount: 5, pageSize: 2 }),
      nextOffset: 2, completedPages: 1, processedEventIds: [77, 78]
    });
    expect(calls).toHaveLength(3);
    expect(calls[0]!.sql).toContain("INSERT INTO bsd_archive_checkpoint_events");
    expect(calls[1]!.sql).toContain("('bsd', 4, 2026, 78)");
    expect(calls[2]!.sql).toContain("ON CONFLICT (source_id, league_id, season_id) DO UPDATE");
    expect(calls[2]!.sql).not.toContain("processed_event_ids");
  });

  it("loads and validates checkpoint IDs from the normalized ledger", async () => {
    const calls: string[] = [];
    const persistence = createPostgresBsdArchivePersistence({
      async query(sql) {
        calls.push(sql);
        if (sql.includes("FROM bsd_archive_checkpoints")) return { rows: [checkpointRow()] };
        if (sql.includes("FROM bsd_archive_checkpoint_events")) return { rows: [{ event_id: 77 }, { event_id: 78 }] };
        throw new Error("Unexpected query");
      }
    });
    const loaded = await persistence.loadCheckpoint(4, 2026);
    expect(calls).toHaveLength(2);
    expect(loaded?.processedEventIds).toEqual([77, 78]);
    expect(loaded?.nextOffset).toBe(2);
  });

  it("rejects a ledger whose event count disagrees with the checkpoint offset", async () => {
    const persistence = createPostgresBsdArchivePersistence({
      async query(sql) {
        if (sql.includes("FROM bsd_archive_checkpoints")) return { rows: [checkpointRow()] };
        return { rows: [{ event_id: 77 }] };
      }
    });
    await expect(persistence.loadCheckpoint(4, 2026)).rejects.toThrow("ledger does not match");
  });

  it("returns null when no saved checkpoint exists", async () => {
    const persistence = createPostgresBsdArchivePersistence({
      async query(sql) {
        if (sql.includes("FROM bsd_archive_checkpoints")) return { rows: [] };
        throw new Error("Ledger must not be queried without a checkpoint");
      }
    });
    await expect(persistence.loadCheckpoint(4, 2026)).resolves.toBeNull();
  });

  it("creates an initial checkpoint once and reloads its empty ledger", async () => {
    const statements: string[] = [];
    let checkpointSelects = 0;
    const persistence = createPostgresBsdArchivePersistence({
      async query(sql) {
        statements.push(sql);
        if (sql.includes("FROM bsd_archive_checkpoints")) {
          checkpointSelects += 1;
          return checkpointSelects === 1 ? { rows: [] } : { rows: [{
            source_id: "bsd", league_id: 4, season_id: 2026,
            expected_finished_count: 3, page_size: 2, next_offset: 0,
            completed_pages: 0, status: "pending"
          }] };
        }
        if (sql.includes("FROM bsd_archive_checkpoint_events")) return { rows: [] };
        return {};
      }
    });
    const loaded = await loadOrCreateBsdArchiveCheckpoint(persistence, {
      leagueId: 4, seasonId: 2026, expectedFinishedCount: 3, pageSize: 2
    });
    expect(loaded.nextOffset).toBe(0);
    expect(loaded.status).toBe("pending");
    expect(statements).toHaveLength(4);
    expect(statements[1]).toContain("DO NOTHING");
  });

  it("does not overwrite a checkpoint created by a concurrent worker", async () => {
    let checkpointSelects = 0;
    const writes: string[] = [];
    const persistence = createPostgresBsdArchivePersistence({
      async query(sql) {
        if (sql.includes("FROM bsd_archive_checkpoints")) {
          checkpointSelects += 1;
          if (checkpointSelects === 1) return { rows: [] };
          return { rows: [{
            source_id: "bsd", league_id: 4, season_id: 2026,
            expected_finished_count: 3, page_size: 2, next_offset: 2,
            completed_pages: 1, status: "pending"
          }] };
        }
        if (sql.includes("FROM bsd_archive_checkpoint_events")) return { rows: [{ event_id: 77 }, { event_id: 78 }] };
        writes.push(sql);
        return {};
      }
    });
    const loaded = await loadOrCreateBsdArchiveCheckpoint(persistence, {
      leagueId: 4, seasonId: 2026, expectedFinishedCount: 3, pageSize: 2
    });
    expect(loaded.nextOffset).toBe(2);
    expect(loaded.processedEventIds).toEqual([77, 78]);
    expect(writes).toHaveLength(1);
    expect(writes[0]).toContain("ON CONFLICT (source_id, league_id, season_id) DO NOTHING");
  });

  it("commits event, ledger and checkpoint in one database transaction", async () => {
    const statements: string[] = [];
    let transactionUsed = false;
    const persistence = createPostgresBsdArchivePersistence({
      async query() { throw new Error("Page writes must use transaction client"); },
      async transaction(work) {
        transactionUsed = true;
        return work({
          async query(sql) {
            statements.push(sql);
            if (sql.includes("INSERT INTO bsd_archive_checkpoint_events")) return { rows: [{ event_id: 77 }] };
            if (sql.includes("UPDATE bsd_archive_checkpoints")) return { rowCount: 1 };
            return {};
          }
        });
      }
    });
    const cp = createBsdArchiveCheckpoint({ leagueId: 4, seasonId: 2026, expectedFinishedCount: 1 });
    await persistence.commitPage([record()], {
      ...cp, nextOffset: 1, completedPages: 1, processedEventIds: [77], status: "complete"
    }, cp);
    expect(transactionUsed).toBe(true);
    expect(statements).toHaveLength(3);
    expect(statements[0]).toContain("INSERT INTO bsd_archive_events");
    expect(statements[1]).toContain("INSERT INTO bsd_archive_checkpoint_events");
    expect(statements[2]).toContain("UPDATE bsd_archive_checkpoints");
    expect(statements[2]).toContain("AND next_offset = $11");
  });

  it("rejects stale workers and rolls back event and ledger writes", async () => {
    const statements: string[] = [];
    let rolledBack = false;
    const persistence = createPostgresBsdArchivePersistence({
      async query() { throw new Error("Page writes must use transaction client"); },
      async transaction(work) {
        try {
          return await work({
            async query(sql) {
              statements.push(sql);
              if (sql.includes("INSERT INTO bsd_archive_checkpoint_events")) return { rows: [{ event_id: 77 }] };
              if (sql.includes("UPDATE bsd_archive_checkpoints")) return { rowCount: 0 };
              return {};
            }
          });
        } catch (error) {
          rolledBack = true;
          throw error;
        }
      }
    });
    const cp = createBsdArchiveCheckpoint({ leagueId: 4, seasonId: 2026, expectedFinishedCount: 2, pageSize: 1 });
    await expect(persistence.commitPage([record()], {
      ...cp, nextOffset: 1, completedPages: 1, processedEventIds: [77]
    }, cp)).rejects.toThrow("checkpoint conflict");
    expect(rolledBack).toBe(true);
    expect(statements).toHaveLength(3);
  });

  it("refuses to resume when the upstream finished count has changed", async () => {
    const persistence = createPostgresBsdArchivePersistence({
      async query(sql) {
        if (sql.includes("FROM bsd_archive_checkpoints")) return { rows: [{
          source_id: "bsd", league_id: 4, season_id: 2026,
          expected_finished_count: 5, page_size: 2, next_offset: 2,
          completed_pages: 1, status: "pending"
        }] };
        if (sql.includes("FROM bsd_archive_checkpoint_events")) return { rows: [{ event_id: 77 }, { event_id: 78 }] };
        throw new Error("Unexpected query");
      }
    });
    await expect(loadOrCreateBsdArchiveCheckpoint(persistence, {
      leagueId: 4, seasonId: 2026, expectedFinishedCount: 6
    })).rejects.toThrow("finished-match count changed");
  });
});

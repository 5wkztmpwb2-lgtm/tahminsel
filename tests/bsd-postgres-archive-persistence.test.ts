import { describe, expect, it } from "vitest";
import { createPostgresBsdArchivePersistence, loadOrCreateBsdArchiveCheckpoint } from "../src/domain/bets/bsd-postgres-archive-persistence.js";
import { createBsdArchivedEventRecord } from "../src/domain/bets/bsd-archive-record.js";
import { createBsdArchiveCheckpoint } from "../src/domain/bets/bsd-archive-checkpoint.js";
import { createBsdEventCoverageSnapshot } from "../src/domain/bets/bsd-data-coverage.js";

describe("PostgreSQL BSD archive persistence", () => {
  it("upserts an event with its source, league-season and raw-section provenance", async () => {
    const calls: Array<{ sql: string; values: readonly unknown[] }> = [];
    const persistence = createPostgresBsdArchivePersistence({
      async query(sql, values = []) { calls.push({ sql, values }); return {}; }
    });
    const record = createBsdArchivedEventRecord({
      eventId: 77, leagueId: 4, seasonId: 2026,
      fetchedAt: "2026-12-04T02:00:00Z",
      event: { id: 77, status: "finished" },
      coverage: createBsdEventCoverageSnapshot({
        event_id: 77, status: "finished", available: { stats: true },
        stat_keys: ["corners"], odds_markets: ["1x2"]
      }),
      sections: { stats: { home: { corners: 3 } } }
    });

    await persistence.upsertEvent(record);
    expect(calls).toHaveLength(1);
    const call = calls[0]!;
    expect(call.sql).toContain("ON CONFLICT (record_key) DO UPDATE");
    expect(call.values[0]).toBe("bsd:event:77");
    expect(call.values[3]).toBe(4);
    expect(call.values[4]).toBe(2026);
    expect(JSON.parse(String(call.values[11]))).toEqual(record);
  });

  it("upserts a resumable league-season checkpoint", async () => {
    const calls: Array<{ sql: string; values: readonly unknown[] }> = [];
    const persistence = createPostgresBsdArchivePersistence({
      async query(sql, values = []) { calls.push({ sql, values }); return {}; }
    });
    const checkpoint = {
      ...createBsdArchiveCheckpoint({
        leagueId: 4, seasonId: 2026, expectedFinishedCount: 5, pageSize: 2
      }),
      nextOffset: 2, completedPages: 1, processedEventIds: [77, 78]
    };
    await persistence.saveCheckpoint(checkpoint);
    expect(calls).toHaveLength(1);
    const call = calls[0]!;
    expect(call.sql).toContain("ON CONFLICT (source_id, league_id, season_id) DO UPDATE");
    expect(call.values.slice(1, 7)).toEqual([4, 2026, 5, 2, 2, 1]);
    expect(JSON.parse(String(call.values[7]))).toEqual([77, 78]);
  });

  it("loads and validates a saved league-season checkpoint for restart", async () => {
    const calls: Array<{ sql: string; values: readonly unknown[] }> = [];
    const persistence = createPostgresBsdArchivePersistence({
      async query(sql, values = []) {
        calls.push({ sql, values });
        return { rows: [{
          source_id: "bsd", league_id: "4", season_id: "2026",
          expected_finished_count: "5", page_size: 2, next_offset: "2",
          completed_pages: 1, processed_event_ids: [77, 78], status: "pending"
        }] };
      }
    });
    const checkpoint = await persistence.loadCheckpoint(4, 2026);
    expect(calls[0]!.sql).toContain("FROM bsd_archive_checkpoints");
    expect(calls[0]!.values).toEqual([4, 2026]);
    expect(checkpoint).toEqual({
      sourceId: "bsd", leagueId: 4, seasonId: 2026,
      expectedFinishedCount: 5, pageSize: 2, nextOffset: 2,
      completedPages: 1, processedEventIds: [77, 78], status: "pending"
    });
  });

  it("returns null when no saved checkpoint exists", async () => {
    const persistence = createPostgresBsdArchivePersistence({
      async query() { return { rows: [] }; }
    });
    await expect(persistence.loadCheckpoint(4, 2026)).resolves.toBeNull();
  });

  it("creates an initial checkpoint when the database has none", async () => {
    const statements: string[] = [];
    let selectCount = 0;
    const persistence = createPostgresBsdArchivePersistence({
      async query(sql) {
        statements.push(sql);
        if (sql.includes("SELECT")) {
          selectCount += 1;
          return selectCount === 1 ? { rows: [] } : { rows: [{
            source_id: "bsd", league_id: 4, season_id: 2026,
            expected_finished_count: 3, page_size: 2, next_offset: 0,
            completed_pages: 0, processed_event_ids: [], status: "pending"
          }] };
        }
        return {};
      }
    });
    const checkpoint = await loadOrCreateBsdArchiveCheckpoint(persistence, {
      leagueId: 4, seasonId: 2026, expectedFinishedCount: 3, pageSize: 2
    });
    expect(checkpoint.nextOffset).toBe(0);
    expect(checkpoint.status).toBe("pending");
    expect(statements).toHaveLength(3);
    expect(statements[0]).toContain("SELECT");
    expect(statements[1]).toContain("UPDATE bsd_archive_checkpoints");
    expect(statements[1]).toContain("AND next_offset = $12");
    expect(statements[1]).toContain("DO NOTHING");
    expect(statements[2]).toContain("SELECT");
  });

  it("does not overwrite a checkpoint created by a concurrent worker", async () => {
    let selectCount = 0;
    const writes: string[] = [];
    const persistence = createPostgresBsdArchivePersistence({
      async query(sql) {
        if (sql.includes("SELECT")) {
          selectCount += 1;
          if (selectCount === 1) return { rows: [] };
          return { rows: [{
            source_id: "bsd", league_id: 4, season_id: 2026,
            expected_finished_count: 3, page_size: 2, next_offset: 2,
            completed_pages: 1, processed_event_ids: [77, 78], status: "pending"
          }] };
        }
        writes.push(sql);
        return {};
      }
    });

    const checkpoint = await loadOrCreateBsdArchiveCheckpoint(persistence, {
      leagueId: 4, seasonId: 2026, expectedFinishedCount: 3, pageSize: 2
    });
    expect(checkpoint.nextOffset).toBe(2);
    expect(checkpoint.processedEventIds).toEqual([77, 78]);
    expect(writes).toHaveLength(1);
    expect(writes[0]).toContain("ON CONFLICT (source_id, league_id, season_id) DO NOTHING");
    expect(writes[0]).not.toContain("DO UPDATE");
  });

  it("commits a page and checkpoint inside one supplied database transaction", async () => {
    const statements: string[] = [];
    let transactionUsed = false;
    const persistence = createPostgresBsdArchivePersistence({
      async query(sql) { statements.push(sql); return {}; },
      async transaction(work) {
        transactionUsed = true;
        return work({
          async query(sql) {
            statements.push(sql);
            return sql.includes("UPDATE bsd_archive_checkpoints") ? { rowCount: 1 } : {};
          }
        });
      }
    });
    const record = createBsdArchivedEventRecord({
      eventId: 77, leagueId: 4, seasonId: 2026,
      fetchedAt: "2026-12-04T02:00:00Z",
      event: { id: 77, status: "finished" },
      coverage: createBsdEventCoverageSnapshot({
        event_id: 77, status: "finished", available: { stats: true }
      }),
      sections: { stats: { corners: 4 } }
    });
    const checkpoint = createBsdArchiveCheckpoint({
      leagueId: 4, seasonId: 2026, expectedFinishedCount: 1
    });
    await persistence.commitPage([record], {
      ...checkpoint, nextOffset: 1, completedPages: 1,
      processedEventIds: [77], status: "complete"
    }, checkpoint);
    expect(transactionUsed).toBe(true);
    expect(statements).toHaveLength(2);
    expect(statements[0]).toContain("INSERT INTO bsd_archive_events");
    expect(statements[1]).toContain("INSERT INTO bsd_archive_checkpoints");
  });

  it("rejects a stale worker page instead of overwriting an advanced checkpoint", async () => {
    const statements: string[] = [];
    let rolledBack = false;
    const persistence = createPostgresBsdArchivePersistence({
      async query() { throw new Error("Page writes must use the transaction client"); },
      async transaction(work) {
        try {
          return await work({
            async query(sql) {
              statements.push(sql);
              return sql.includes("UPDATE bsd_archive_checkpoints") ? { rowCount: 0 } : {};
            }
          });
        } catch (error) {
          rolledBack = true;
          throw error;
        }
      }
    });
    const record = createBsdArchivedEventRecord({
      eventId: 77, leagueId: 4, seasonId: 2026,
      fetchedAt: "2026-12-04T02:00:00Z",
      event: { id: 77, status: "finished" },
      coverage: createBsdEventCoverageSnapshot({
        event_id: 77, status: "finished", available: { stats: true }
      }),
      sections: { stats: { corners: 4 } }
    });
    const expected = createBsdArchiveCheckpoint({
      leagueId: 4, seasonId: 2026, expectedFinishedCount: 2, pageSize: 1
    });
    await expect(persistence.commitPage([record], {
      ...expected, nextOffset: 1, completedPages: 1, processedEventIds: [77]
    }, expected)).rejects.toThrow("checkpoint conflict");
    expect(rolledBack).toBe(true);
    expect(statements).toHaveLength(2);
    expect(statements[0]).toContain("INSERT INTO bsd_archive_events");
    expect(statements[1]).toContain("UPDATE bsd_archive_checkpoints");
  });

  it("refuses to resume when the upstream finished count has changed", async () => {
    const persistence = createPostgresBsdArchivePersistence({
      async query(sql) {
        if (sql.includes("SELECT")) return { rows: [{
          source_id: "bsd", league_id: 4, season_id: 2026,
          expected_finished_count: 5, page_size: 2, next_offset: 2,
          completed_pages: 1, processed_event_ids: [77, 78], status: "pending"
        }] };
        throw new Error("Unexpected write");
      }
    });
    await expect(loadOrCreateBsdArchiveCheckpoint(persistence, {
      leagueId: 4, seasonId: 2026, expectedFinishedCount: 6
    })).rejects.toThrow("finished-match count changed");
  });
});

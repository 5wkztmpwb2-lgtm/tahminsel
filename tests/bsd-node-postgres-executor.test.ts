import { describe, expect, it } from "vitest";
import { createBsdNodePostgresExecutor } from "../src/domain/bets/bsd-node-postgres-executor.js";

describe("node-postgres executor adapter", () => {
  it("runs a transaction on one checked-out client and releases it after commit", async () => {
    const statements: string[] = [];
    let released = 0;
    const executor = createBsdNodePostgresExecutor({
      async query() { throw new Error("pool-level query should not be used in a transaction"); },
      async connect() {
        return {
          async query(sql) { statements.push(sql); return { rows: [] }; },
          release() { released += 1; }
        };
      }
    });

    const result = await executor.transaction!(async tx => {
      await tx.query("INSERT INTO archive_events VALUES ($1)", [7]);
      return "committed";
    });

    expect(result).toBe("committed");
    expect(statements).toEqual(["BEGIN", "INSERT INTO archive_events VALUES ($1)", "COMMIT"]);
    expect(released).toBe(1);
  });

  it("rolls back failed transactions and rethrows the original error", async () => {
    const statements: string[] = [];
    let released = 0;
    const executor = createBsdNodePostgresExecutor({
      async query() { throw new Error("pool-level query should not be used in a transaction"); },
      async connect() {
        return {
          async query(sql) { statements.push(sql); return { rows: [] }; },
          release() { released += 1; }
        };
      }
    });
    const failure = new Error("write failed");

    await expect(executor.transaction!(async tx => {
      await tx.query("INSERT INTO archive_events VALUES ($1)", [7]);
      throw failure;
    })).rejects.toBe(failure);

    expect(statements).toEqual(["BEGIN", "INSERT INTO archive_events VALUES ($1)", "ROLLBACK"]);
    expect(released).toBe(1);
  });

  it("releases the client and reports both errors when rollback fails", async () => {
    let released = 0;
    const executor = createBsdNodePostgresExecutor({
      async query() { throw new Error("pool-level query should not be used in a transaction"); },
      async connect() {
        return {
          async query(sql) {
            if (sql === "ROLLBACK") throw new Error("rollback failed");
            return { rows: [] };
          },
          release() { released += 1; }
        };
      }
    });

    await expect(executor.transaction!(async () => {
      throw new Error("write failed");
    })).rejects.toBeInstanceOf(AggregateError);
    expect(released).toBe(1);
  });

  it("holds a session advisory lock for the entire repair operation and releases it", async () => {
    const statements: string[] = [];
    let released = 0;
    const executor = createBsdNodePostgresExecutor({
      async query() { throw new Error("pool query not expected"); },
      async connect() {
        return {
          async query(sql) {
            statements.push(sql);
            if (sql.includes("pg_try_advisory_lock")) return { rows: [{ acquired: true }] };
            return { rows: [] };
          },
          release() { released++; }
        };
      }
    });
    let workRan = false;
    const result = await executor.withAdvisoryLock!(1112757330, async lockedExecutor => {
      workRan = true;
      expect(statements).toHaveLength(1);
      await lockedExecutor.query("SELECT repair_payload");
      return "exclusive";
    });
    expect(result).toBe("exclusive");
    expect(workRan).toBe(true);
    expect(statements[0]).toContain("pg_try_advisory_lock");
    expect(statements[1]).toBe("SELECT repair_payload");
    expect(statements[2]).toContain("pg_advisory_unlock");
    expect(released).toBe(1);
  });

  it("refuses a second repair worker when the advisory lock is already held", async () => {
    const statements: string[] = [];
    let released = 0;
    const executor = createBsdNodePostgresExecutor({
      async query() { throw new Error("pool query not expected"); },
      async connect() {
        return {
          async query(sql) {
            statements.push(sql);
            return { rows: [{ acquired: false }] };
          },
          release() { released++; }
        };
      }
    });
    let workRan = false;
    await expect(executor.withAdvisoryLock!(1112757330, async () => {
      workRan = true;
    })).rejects.toThrow("already running");
    expect(workRan).toBe(false);
    expect(statements).toHaveLength(1);
    expect(released).toBe(1);
  });

  it("delegates non-transaction queries to the pool", async () => {
    let receivedValues: unknown[] | undefined;
    const executor = createBsdNodePostgresExecutor({
      async query(_sql, values) { receivedValues = values; return { rows: [] }; },
      async connect() { throw new Error("unexpected connection checkout"); }
    });
    await executor.query("SELECT $1", [11]);
    expect(receivedValues).toEqual([11]);
  });
});

import type { BsdPostgresExecutor } from "./bsd-postgres-archive-persistence.js";

/** Structural subset of node-postgres PoolClient used by the archive adapter. */
export interface BsdNodePostgresClient {
  query(sql: string, values?: unknown[]): Promise<unknown>;
  release(): void;
}

/** Structural subset of node-postgres Pool; no driver dependency is required here. */
export interface BsdNodePostgresPool {
  query(sql: string, values?: unknown[]): Promise<unknown>;
  connect(): Promise<BsdNodePostgresClient>;
}

/**
 * Adapts a node-postgres Pool to the archive executor contract.
 * Every page transaction gets one checked-out client and always releases it.
 * A failed write rolls back before the original error is rethrown.
 */
export function createBsdNodePostgresExecutor(pool: BsdNodePostgresPool): BsdPostgresExecutor {
  return {
    async query(sql, values) {
      return pool.query(sql, values ? [...values] : undefined);
    },

    async transaction(work) {
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        const result = await work({
          async query(sql, values) {
            return client.query(sql, values ? [...values] : undefined);
          }
        });
        await client.query("COMMIT");
        return result;
      } catch (error) {
        try {
          await client.query("ROLLBACK");
        } catch (rollbackError) {
          throw new AggregateError(
            [error, rollbackError],
            "BSD archive transaction failed and rollback also failed"
          );
        }
        throw error;
      } finally {
        client.release();
      }
    },

    async withAdvisoryLock<T>(lockKey: number, work: (lockedExecutor: BsdPostgresExecutor) => Promise<T>) {
      if (!Number.isSafeInteger(lockKey) || lockKey < -2147483648 || lockKey > 2147483647) {
        throw new Error("PostgreSQL advisory lock key must be a signed 32-bit integer");
      }
      const client = await pool.connect();
      let acquired = false;
      try {
        const result = await client.query("SELECT pg_try_advisory_lock($1) AS acquired", [lockKey]);
        const rows = result && typeof result === "object" && "rows" in result
          ? (result as { rows?: Array<{ acquired?: boolean }> }).rows
          : undefined;
        if (!rows || rows.length !== 1 || rows[0]?.acquired !== true) {
          throw new Error("BSD archive repair is already running in another worker");
        }
        acquired = true;
        return await work({
          async query(sql, values) {
            return client.query(sql, values ? [...values] : undefined);
          }
        });
      } finally {
        try {
          if (acquired) await client.query("SELECT pg_advisory_unlock($1)", [lockKey]);
        } finally {
          client.release();
        }
      }
    }
  };
}

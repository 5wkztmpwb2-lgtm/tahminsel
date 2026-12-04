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
    }
  };
}

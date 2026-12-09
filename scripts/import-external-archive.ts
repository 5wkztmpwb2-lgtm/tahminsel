import { readFile } from "node:fs/promises";
import { Pool, type PoolClient } from "pg";
import {
  persistExternalArchiveAdapterResult,
  type ExternalArchivePostgresExecutor,
} from "../src/domain/bets/external-archive-persistence.js";
import { importElevenFootyCsv } from "../src/domain/bets/11footy-csv-adapter.js";
import { importWorldFootballDatabaseCsv } from "../src/domain/bets/world-football-database-csv-adapter.js";
import { importOpenLigaDbMatches } from "../src/domain/bets/openligadb-json-adapter.js";
import { importFootballDataOrgMatches } from "../src/domain/bets/football-data-org-json-adapter.js";
import { importStatsBombOpenDataMatches } from "../src/domain/bets/statsbomb-open-data-adapter.js";
import { importOpenMatchdayResultsCsv } from "../src/domain/bets/open-matchday-csv-adapter.js";
import { importFootballChartsOpenDataset } from "../src/domain/bets/football-charts-open-dataset-adapter.js";

type AdapterResult = {
  records: unknown[];
  sourceIdentities: unknown[];
  goalTimingRecords?: unknown[];
  rejectedRows?: Array<{ row: number; reason: string }>;
  rejectedStatsRows?: Array<{ row: number; reason: string }>;
  rejectedGoalTimingRows?: Array<{ row: number; reason: string }>;
};
function usage(): never {
  throw new Error(
    "Usage: npm run archive:import -- <11footy|wfd|openligadb|football-data-org|statsbomb|open-matchday|football-charts> <data-file> <mapping-json> [stats-file-for-11footy] [--confirm-write] [--allow-rejections]",
  );
}
async function readText(path: string): Promise<string> {
  return (await readFile(path)).toString("utf8");
}
async function readJson(path: string): Promise<unknown> {
  return JSON.parse(await readText(path)) as unknown;
}
async function loadAdapterResult(
  source: string,
  dataPath: string,
  configPath: string,
  statsPath?: string,
): Promise<AdapterResult> {
  const config = await readJson(configPath);
  switch (source) {
    case "11footy":
      return importElevenFootyCsv(await readText(dataPath), statsPath ? await readText(statsPath) : undefined, config as Parameters<typeof importElevenFootyCsv>[2]);
    case "wfd":
      return importWorldFootballDatabaseCsv(await readText(dataPath), config as Parameters<typeof importWorldFootballDatabaseCsv>[1]);
    case "openligadb":
      return importOpenLigaDbMatches(await readJson(dataPath), config as Parameters<typeof importOpenLigaDbMatches>[1]);
    case "football-data-org":
      return importFootballDataOrgMatches(await readJson(dataPath), config as Parameters<typeof importFootballDataOrgMatches>[1]);
    case "statsbomb":
      return importStatsBombOpenDataMatches(await readJson(dataPath), config as Parameters<typeof importStatsBombOpenDataMatches>[1]);
    case "open-matchday":
      return importOpenMatchdayResultsCsv(await readText(dataPath), config as Parameters<typeof importOpenMatchdayResultsCsv>[1]);
    case "football-charts":
      return importFootballChartsOpenDataset(await readText(dataPath), config as Parameters<typeof importFootballChartsOpenDataset>[1]);
    default:
      return usage();
  }
}
function createExecutor(pool: Pool): ExternalArchivePostgresExecutor {
  return {
    query: async (sql, values) => pool.query(sql, values ? [...values] : undefined),
    transaction: async <T>(work: (transactionExecutor: ExternalArchivePostgresExecutor) => Promise<T>) => {
      const client: PoolClient = await pool.connect();
      const transactionExecutor: ExternalArchivePostgresExecutor = {
        query: async (sql, values) => client.query(sql, values ? [...values] : undefined),
      };
      try {
        await client.query("begin");
        const result = await work(transactionExecutor);
        await client.query("commit");
        return result;
      } catch (error) {
        await client.query("rollback");
        throw error;
      } finally {
        client.release();
      }
    },
  };
}
async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const confirmWrite = args.includes("--confirm-write");
  const allowRejections = args.includes("--allow-rejections");
  const positional = args.filter(x => !x.startsWith("--"));
  if (positional.length < 3 || positional.length > 4) usage();
  const [source, dataPath, configPath, statsPath] = positional;
  if (!source || !dataPath || !configPath) usage();

  const result = await loadAdapterResult(source, dataPath, configPath, statsPath);
  const pairing = (await import("../src/domain/bets/external-archive-persistence.js")).pairExternalArchiveRecords(
    result.records as Parameters<typeof import("../src/domain/bets/external-archive-persistence.js").pairExternalArchiveRecords>[0],
    result.sourceIdentities as Parameters<typeof import("../src/domain/bets/external-archive-persistence.js").pairExternalArchiveRecords>[1],
    result.goalTimingRecords as Parameters<typeof import("../src/domain/bets/external-archive-persistence.js").pairExternalArchiveRecords>[2],
  );
  const adapterRejected = (result.rejectedRows?.length ?? 0) +
    (result.rejectedStatsRows?.length ?? 0) + (result.rejectedGoalTimingRows?.length ?? 0);
  const summary = {
    source,
    records: result.records.length,
    sourceIdentities: result.sourceIdentities.length,
    pairableRecords: pairing.items.length,
    pairingRejected: pairing.rejected.length,
    adapterRejected,
    dryRun: !confirmWrite,
  };
  process.stdout.write(JSON.stringify(summary, null, 2) + "\n");
  if (!confirmWrite) {
    process.stdout.write("Dry run only. No database connection or write was made.\n");
    return;
  }
  if ((pairing.rejected.length > 0 || adapterRejected > 0) && !allowRejections) {
    throw new Error("Import blocked: rejected rows exist. Review them or rerun with --allow-rejections.");
  }
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL is required only when --confirm-write is supplied");
  const pool = new Pool({
    connectionString,
    ...(process.env.PGSSLMODE === "require" ? { ssl: { rejectUnauthorized: false } } : {}),
  });
  try {
    const executor = createExecutor(pool);
    const preflight = await executor.query(`
      select
        to_regclass('public.tahminsel_source_match_identities') is not null as identities_table,
        to_regclass('public.tahminsel_external_archive_records') is not null as archive_table,
        exists (
          select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
          where n.nspname = 'public' and p.proname = 'upsert_tahminsel_source_match_identity'
        ) as identity_upsert_function
    `);
    const row = (preflight as { rows?: Array<Record<string, unknown>> }).rows?.[0];
    if (!row?.identities_table || !row?.archive_table || !row?.identity_upsert_function) {
      throw new Error("Required Tahminsel identity/archive migrations are not applied; no import was performed");
    }
    const persisted = await persistExternalArchiveAdapterResult(executor, result as Parameters<typeof persistExternalArchiveAdapterResult>[1]);
    process.stdout.write(JSON.stringify({
      persistedCount: persisted.persistence.persistedCount,
      quarantinedCount: persisted.persistence.quarantinedCount,
      pairingRejected: persisted.pairing.rejected.length,
    }, null, 2) + "\n");
  } finally {
    await pool.end();
  }
}
main().catch(error => {
  process.stderr.write((error instanceof Error ? error.message : String(error)) + "\n");
  process.exitCode = 1;
});

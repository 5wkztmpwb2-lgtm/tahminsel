import { readFileSync } from "node:fs";
import { Pool } from "pg";

const databaseUrl = process.env.DATABASE_URL?.trim();
if (!databaseUrl) throw new Error("DATABASE_URL must be configured as an Actions secret.");
const ca = readFileSync(new URL("./certs/supabase-prod-ca-2021.crt", import.meta.url), "utf8");
const connectionUrl = new URL(databaseUrl);
for (const key of ["sslmode", "sslrootcert", "sslcert", "sslkey"]) connectionUrl.searchParams.delete(key);
const pool = new Pool({
  connectionString: connectionUrl.toString(),
  ssl: { ca, rejectUnauthorized: true },
  max: 1,
  connectionTimeoutMillis: 15_000,
  idleTimeoutMillis: 10_000
});

function describeShape(value: unknown, depth = 0): unknown {
  if (Array.isArray(value)) {
    return { type: "array", length: value.length, sample: value.length && depth < 5 ? describeShape(value[0], depth + 1) : undefined };
  }
  if (value && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>);
    return {
      type: "object",
      keys: entries.map(([key]) => key),
      fields: depth < 5 ? Object.fromEntries(entries.slice(0, 30).map(([key, child]) => [key, describeShape(child, depth + 1)])) : undefined
    };
  }
  return value === null ? "null" : typeof value;
}

try {
  // Read-only check of the previously captured odds-positive event; no API requests or writes.
  const result = await pool.query(
    `SELECT source_event_id, match_status,
       coverage->'oddsMarkets' AS odds_markets,
       raw_record->'sections'->'odds' AS odds_payload,
       raw_record->'sectionFetchStatus'->'odds' AS odds_fetch_status
     FROM bsd_archive_events
     WHERE source_id = 'bsd' AND league_id = 29 AND season_id = 1900 AND source_event_id = 656535`
  );
  const row = result.rows[0];
  if (result.rowCount !== 1 || !row || row.match_status !== "finished" ||
      row.odds_fetch_status?.state !== "fetched" || !Array.isArray(row.odds_markets) ||
      row.odds_markets.length !== 10 || !row.odds_payload || typeof row.odds_payload !== "object") {
    throw new Error("Read-only odds audit could not verify the expected archived event and ten market keys.");
  }

  const oddsRoot = (row.odds_payload as Record<string, unknown>).odds;
  const oddsEntryCount = Array.isArray(oddsRoot)
    ? oddsRoot.length
    : oddsRoot && typeof oddsRoot === "object"
      ? Object.keys(oddsRoot as Record<string, unknown>).length
      : 0;
  if (oddsEntryCount === 0) {
    throw new Error("Odds endpoint payload exists but its nested odds collection is empty or missing.");
  }
  const firstEntry = Array.isArray(oddsRoot) ? oddsRoot[0] : Object.values(oddsRoot as Record<string, unknown>)[0];
  const firstEntryKeys = firstEntry && typeof firstEntry === "object"
    ? Object.keys(firstEntry as Record<string, unknown>)
    : [];

  console.log(JSON.stringify({
    status: "success",
    mode: "read-only",
    eventId: row.source_event_id,
    matchStatus: row.match_status,
    oddsFetchStatus: row.odds_fetch_status,
    marketKeys: row.odds_markets,
    marketKeyCount: row.odds_markets.length,
    oddsContainerType: Array.isArray(oddsRoot) ? "array" : typeof oddsRoot,
    oddsEntryCount,
    oddsShape: describeShape(oddsRoot),
    firstOddsEntryKeys: firstEntryKeys,
    note: "Read-only Supabase query; no BSD API calls and no database writes. Raw odds values are intentionally not printed."
  }, null, 2));
} finally {
  await pool.end();
}

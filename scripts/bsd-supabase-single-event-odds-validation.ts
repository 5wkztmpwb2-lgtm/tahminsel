import { readFileSync } from "node:fs";
import { Pool } from "pg";
import { resolveBsdCoverageMarketKey, resolveBsdOddsKey } from "../src/domain/bets/bsd-odds-key-adapter.ts";
import { issueMeaningSelectionFromBsdOddsKey } from "../src/domain/engines/meaning-verified-selection.ts";
import { classifyMeaningVerifiedMarkets } from "../src/domain/bets/expert-market-routing.ts";

const databaseUrl = process.env.DATABASE_URL?.trim();
if (!databaseUrl) throw new Error("DATABASE_URL secret is required for the read-only odds check.");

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

function parseJson(value: unknown): Record<string, unknown> {
  const parsed = typeof value === "string" ? JSON.parse(value) : value;
  return parsed && typeof parsed === "object" && !Array.isArray(parsed)
    ? parsed as Record<string, unknown> : {};
}
function describeShape(value: unknown, depth = 0): unknown {
  if (Array.isArray(value)) {
    return { type: "array", length: value.length, sample: value.length && depth < 4 ? describeShape(value[0], depth + 1) : undefined };
  }
  if (value && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>);
    return {
      type: "object",
      keys: entries.map(([key]) => key),
      fields: depth < 4 ? Object.fromEntries(entries.slice(0, 30).map(([key, child]) => [key, describeShape(child, depth + 1)])) : undefined
    };
  }
  return value === null ? "null" : typeof value;
}
function collectLabels(value: unknown, path = "$", output: Array<{path:string;value:string|number}> = [], depth = 0) {
  if (depth > 10 || output.length >= 300 || value === null || value === undefined || typeof value !== "object") return output;
  if (Array.isArray(value)) {
    value.slice(0, 100).forEach((child,index)=>collectLabels(child,`${path}[${index}]`,output,depth+1));
    return output;
  }
  for (const [key,child] of Object.entries(value as Record<string,unknown>)) {
    const childPath=`${path}.${key}`;
    const normalized=key.toLowerCase().replace(/[^a-z0-9]/g,"");
    if (/(market|selection|outcome|period|segment|name|label|title|display|type|scope|specifier|handicap|total|line)/.test(normalized) &&
        (typeof child==="string" || typeof child==="number") && String(child).trim()) {
      output.push({path:childPath,value:child});
    }
    collectLabels(child,childPath,output,depth+1);
    if(output.length>=300)break;
  }
  return output;
}

try {
  // A single known odds-positive BSD archive record; no archive scan or writes.
  const result = await pool.query(
    `SELECT source_event_id, league_id, season_id, match_status,
            coverage->'oddsMarkets' AS odds_markets,
            raw_record->'sections'->'odds' AS odds_payload,
            raw_record->'sectionFetchStatus'->'odds' AS odds_fetch_status
       FROM bsd_archive_events
      WHERE source_id = 'bsd'
        AND league_id = 29
        AND season_id = 1900
        AND source_event_id = 656535
      LIMIT 1`
  );
  const row = result.rows[0] as {
    source_event_id?: number|string; league_id?: number|string; season_id?: number|string;
    match_status?: string; odds_markets?: unknown; odds_payload?: unknown; odds_fetch_status?: {state?:string}|null;
  }|undefined;
  if (result.rowCount !== 1 || !row || row.match_status !== "finished" ||
      row.odds_fetch_status?.state !== "fetched" || !Array.isArray(row.odds_markets) ||
      !row.odds_payload || typeof row.odds_payload !== "object") {
    throw new Error("The single known odds-positive archive record did not satisfy its stored metadata checks.");
  }
  const oddsSection=parseJson(row.odds_payload);
  const oddsRoot=oddsSection.odds;
  const marketKeys=oddsRoot && typeof oddsRoot==="object"
    ? (Array.isArray(oddsRoot) ? [] : Object.keys(oddsRoot as Record<string,unknown>)) : [];
  if (marketKeys.length===0) throw new Error("The archived odds payload has no keyed odds entries.");
  const coverageKeys=row.odds_markets.filter((x):x is string=>typeof x==="string");
  const coverageResolutions=coverageKeys.map(key=>resolveBsdCoverageMarketKey(key));
  const oddsKeyResolutions=marketKeys.map(key=>resolveBsdOddsKey(key));
  const runtimeMeaningResults=marketKeys.map(key=>issueMeaningSelectionFromBsdOddsKey(key));
  const runtimeSelections=runtimeMeaningResults.flatMap(result=>result.status==="matched"?[result.selection]:[]);
  const expertRouting=classifyMeaningVerifiedMarkets(runtimeSelections);
  const routedCount=expertRouting.accepted.goals_and_result.length+
    expertRouting.accepted.match_statistics.length+expertRouting.accepted.player_performance.length;
  const strictPass=coverageResolutions.every(item=>item.status!=="unknown") &&
    oddsKeyResolutions.every(item=>item.status==="matched") &&
    runtimeMeaningResults.every(item=>item.status==="matched") &&
    routedCount===marketKeys.length && expertRouting.rejected.length===0;
  console.log(JSON.stringify({
    status:strictPass?"success":"blocked",
    mode:"read-only-single-event-odds-validation",
    recordsRead:1,
    matchStatus:row.match_status,
    oddsFetchState:row.odds_fetch_status.state,
    coverageMarketKeys:coverageKeys,
    coverageResolutions,
    oddsPayloadMarketKeys:marketKeys,
    oddsKeyResolutions,
    runtimeMeaningCount:runtimeSelections.length,
    expertRouting,
    routedCount,
    rejectedCount:expertRouting.rejected.length,
    oddsPayloadShape:describeShape(oddsRoot),
    marketLabels:collectLabels(oddsRoot),
    writesPerformed:0,
    bsdApiCalls:0,
    oddsPricesPrinted:0
  },null,2));
  if(!strictPass) process.exitCode=2;
} finally {
  await pool.end();
}

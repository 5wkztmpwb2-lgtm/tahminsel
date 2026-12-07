import { readFileSync, writeFileSync } from "node:fs";
import { Pool } from "pg";
const databaseUrl = process.env.DATABASE_URL?.trim();
if (!databaseUrl) throw new Error("DATABASE_URL secret is required.");
const ca = readFileSync("scripts/certs/supabase-prod-ca-2021.crt", "utf8");
const url = new URL(databaseUrl);
for (const key of ["sslmode", "sslrootcert", "sslcert", "sslkey"]) url.searchParams.delete(key);
const pool = new Pool({ connectionString: url.toString(), ssl: { ca, rejectUnauthorized: true }, max: 1, connectionTimeoutMillis: 15000, statement_timeout: 15000 });
const leagueNames = {11:"Türkiye · Süper Lig",1:"İngiltere · Premier League",3:"İspanya · La Liga",5:"Almanya · Bundesliga",4:"İtalya · Serie A",6:"Fransa · Ligue 1",14:"Belçika · Pro League",10:"Hollanda · Eredivisie",84:"Danimarka · Superliga",55:"Finlandiya · Veikkausliiga"};
try {
 const result=await pool.query(`
  WITH checkpoint_rows AS (
   SELECT source_id,league_id,season_id,expected_finished_count,next_offset,status
   FROM bsd_archive_checkpoints WHERE source_id='bsd'
  ), event_counts AS (
   SELECT source_id,league_id,season_id,COUNT(*)::bigint AS archived_count
   FROM bsd_archive_events WHERE source_id='bsd' GROUP BY source_id,league_id,season_id
  ), all_seasons AS (
   SELECT COALESCE(c.league_id,e.league_id) AS league_id,
    COALESCE(c.season_id,e.season_id) AS season_id,
    c.expected_finished_count,c.next_offset,c.status,e.archived_count
   FROM checkpoint_rows c FULL OUTER JOIN event_counts e
    ON e.source_id=c.source_id AND e.league_id=c.league_id AND e.season_id=c.season_id
  )
  SELECT league_id,COUNT(DISTINCT season_id)::integer AS season_count,
   COALESCE(SUM(expected_finished_count),0)::bigint AS expected_finished_matches,
   COALESCE(SUM(next_offset),0)::bigint AS checkpoint_archived_matches,
   COUNT(*) FILTER(WHERE status='complete')::integer AS completed_seasons,
   COUNT(*) FILTER(WHERE status='pending')::integer AS pending_seasons,
   COALESCE(SUM(archived_count),0)::bigint AS stored_event_rows
  FROM all_seasons GROUP BY league_id ORDER BY league_id
 `);
 const integrityResult=await pool.query(`
  WITH scoped_checkpoints AS (
   SELECT source_id,league_id,season_id,expected_finished_count,next_offset
   FROM bsd_archive_checkpoints WHERE source_id='bsd'
  ), ledger_counts AS (
   SELECT source_id,league_id,season_id,COUNT(*)::bigint AS ledger_count
   FROM bsd_archive_checkpoint_events WHERE source_id='bsd' GROUP BY source_id,league_id,season_id
  ), event_counts AS (
   SELECT source_id,league_id,season_id,COUNT(*)::bigint AS event_count
   FROM bsd_archive_events WHERE source_id='bsd' GROUP BY source_id,league_id,season_id
  ), checkpoint_health AS (
   SELECT c.*,COALESCE(l.ledger_count,0) AS ledger_count,COALESCE(e.event_count,0) AS event_count
   FROM scoped_checkpoints c LEFT JOIN ledger_counts l USING(source_id,league_id,season_id)
   LEFT JOIN event_counts e USING(source_id,league_id,season_id)
  ), ledger_event_links AS (
   SELECT l.event_id,l.league_id,l.season_id,e.source_event_id AS matched_event_id
   FROM bsd_archive_checkpoint_events l LEFT JOIN bsd_archive_events e
    ON e.source_id=l.source_id AND e.source_event_id=l.event_id
    AND e.league_id=l.league_id AND e.season_id=l.season_id
   WHERE l.source_id='bsd'
  ), duplicate_event_ids AS (
   SELECT event_id,league_id,season_id FROM bsd_archive_checkpoint_events
   WHERE source_id='bsd' GROUP BY event_id,league_id,season_id HAVING COUNT(*)>1
  ), orphan_event_seasons AS (
   SELECT e.league_id,e.season_id,COUNT(*)::bigint AS event_count
   FROM bsd_archive_events e LEFT JOIN bsd_archive_checkpoints c
    ON c.source_id=e.source_id AND c.league_id=e.league_id AND c.season_id=e.season_id
   WHERE e.source_id='bsd' AND c.league_id IS NULL GROUP BY e.league_id,e.season_id
  )
  SELECT
   (SELECT COUNT(*)::integer FROM checkpoint_health) AS checkpoint_season_count,
   (SELECT COUNT(*)::integer FROM checkpoint_health WHERE ledger_count<>next_offset) AS ledger_offset_mismatch_count,
   (SELECT COUNT(*)::integer FROM checkpoint_health WHERE event_count<>ledger_count) AS stored_event_count_mismatch_count,
   (SELECT COUNT(*)::integer FROM checkpoint_health WHERE next_offset>expected_finished_count) AS offset_beyond_expected_count,
   (SELECT COUNT(*)::integer FROM ledger_event_links WHERE matched_event_id IS NULL) AS ledger_event_link_mismatch_count,
   (SELECT COUNT(*)::integer FROM duplicate_event_ids) AS duplicate_event_id_count,
   (SELECT COUNT(*)::integer FROM orphan_event_seasons) AS orphan_event_season_count,
   (SELECT COALESCE(SUM(event_count),0)::bigint FROM orphan_event_seasons) AS orphan_event_row_count
 `);
 const r=integrityResult.rows[0]??{};
 const integrity={
  auditedSeasonCount:Number(r.checkpoint_season_count??0),
  ledgerOffsetMismatchCount:Number(r.ledger_offset_mismatch_count??0),
  storedEventCountMismatchCount:Number(r.stored_event_count_mismatch_count??0),
  offsetBeyondExpectedCount:Number(r.offset_beyond_expected_count??0),
  ledgerEventLinkMismatchCount:Number(r.ledger_event_link_mismatch_count??0),
  duplicateEventIdCount:Number(r.duplicate_event_id_count??0),
  orphanEventSeasonCount:Number(r.orphan_event_season_count??0),
  orphanEventRowCount:Number(r.orphan_event_row_count??0)
 };
 integrity.issueCount=integrity.ledgerOffsetMismatchCount+integrity.storedEventCountMismatchCount+
  integrity.offsetBeyondExpectedCount+integrity.ledgerEventLinkMismatchCount+
  integrity.duplicateEventIdCount+integrity.orphanEventSeasonCount;
 const leagues=result.rows.map(row=>({
  leagueId:Number(row.league_id),name:leagueNames[Number(row.league_id)]??`Lig ${row.league_id}`,
  seasons:Number(row.season_count),archivedMatches:Number(row.stored_event_rows),
  checkpointMatches:Number(row.checkpoint_archived_matches),expectedFinishedMatches:Number(row.expected_finished_matches),
  completedSeasons:Number(row.completed_seasons),pendingSeasons:Number(row.pending_seasons)
 }));
 const report={
  status:"success",source:"Supabase PostgreSQL read-only aggregate",updatedAt:new Date().toISOString(),
  totalArchivedMatches:leagues.reduce((sum,league)=>sum+league.archivedMatches,0),
  totalCheckpointMatches:leagues.reduce((sum,league)=>sum+league.checkpointMatches,0),
  totalExpectedFinishedMatches:leagues.reduce((sum,league)=>sum+league.expectedFinishedMatches,0),
  verifiedLeagueCount:leagues.length,integrity,leagues
 };
 writeFileSync("pool-stats.json",JSON.stringify(report,null,2)+"\n");
 console.log(JSON.stringify({status:report.status,updatedAt:report.updatedAt,totalArchivedMatches:report.totalArchivedMatches,
  totalCheckpointMatches:report.totalCheckpointMatches,totalExpectedFinishedMatches:report.totalExpectedFinishedMatches,
  verifiedLeagueCount:report.verifiedLeagueCount,integrity},null,2));
} finally { await pool.end(); }

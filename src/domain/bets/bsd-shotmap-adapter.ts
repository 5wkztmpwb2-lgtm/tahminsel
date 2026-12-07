export type BsdShotType = "goal" | "save" | "miss" | "block" | "post";

export interface BsdShotmapContext {
  sourceId: string;
  matchId: string;
  fetchedAt: string;
  completeness: "complete" | "incomplete";
}

export interface BsdShot {
  ordinal: number;
  playerId: number | null;
  isHome: boolean;
  minute: number;
  type: BsdShotType;
  situation: string | null;
  xg: number | null;
  xgEstimated: boolean | null;
  xgot: number | null;
  origin: { x: number; y: number; z: number } | null;
  goalMouth: { x: number; y: number; z: number } | null;
}

export interface BsdShotmapFeed {
  sourceId: string;
  matchId: string;
  fetchedAt: string;
  completeness: "complete" | "incomplete";
  definitionId: "bsd-shotmap-shot-events-v2";
  shootoutIncluded: false;
  excludedShootoutAttempts: number;
  shots: BsdShot[];
  counts: {
    home: { shots: number; shotsOnTarget: number };
    away: { shots: number; shotsOnTarget: number };
  };
}

export type BsdShotmapNormalization =
  | { status: "accepted"; feed: BsdShotmapFeed }
  | { status: "blocked"; cause: "invalid_context" | "invalid_payload"; reason: string };

function validNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function validNullableNumber(value: unknown): value is number | null {
  return value === null || validNumber(value);
}

function parsePosition(value: unknown): { x: number; y: number; z: number } | null | undefined {
  if (value === null) return null;
  if (!value || typeof value !== "object") return undefined;
  const pos = value as Record<string, unknown>;
  if (!validNumber(pos.x) || !validNumber(pos.y) || !validNumber(pos.z) ||
      pos.x < 0 || pos.x > 100 || pos.y < 0 || pos.y > 100)
    return undefined;
  return { x: pos.x, y: pos.y, z: pos.z };
}

/**
 * Normalizes BSD's documented shotmap array as an event feed, not as a team-stats count.
 * Shoot-out rows (sit === "shootout") are excluded from regulation shot counts and xG.
 * BSD's per-shot xG_estimated flag is retained; estimated and measured xG must not be
 * mixed in model training or evaluation. Aggregate stats are not silently reconciled.
 */
export function normalizeBsdShotmap(
  context: BsdShotmapContext,
  payload: unknown
): BsdShotmapNormalization {
  if (!context || typeof context.sourceId !== "string" || !context.sourceId.trim() ||
      typeof context.matchId !== "string" || !context.matchId.trim() ||
      typeof context.fetchedAt !== "string" || !Number.isFinite(Date.parse(context.fetchedAt)) ||
      (context.completeness !== "complete" && context.completeness !== "incomplete"))
    return { status: "blocked", cause: "invalid_context", reason: "Invalid BSD shotmap context" };

  if (!payload || typeof payload !== "object" ||
      !Array.isArray((payload as Record<string, unknown>).shotmap))
    return { status: "blocked", cause: "invalid_payload", reason: "BSD shotmap must be an array" };

  const rows = (payload as { shotmap: unknown[] }).shotmap;
  const shots: BsdShot[] = [];
  const counts = {
    home: { shots: 0, shotsOnTarget: 0 },
    away: { shots: 0, shotsOnTarget: 0 }
  };
  const validTypes = new Set<BsdShotType>(["goal", "save", "miss", "block", "post"]);
  let excludedShootoutAttempts = 0;

  for (let index = 0; index < rows.length; index++) {
    const row = rows[index];
    if (!row || typeof row !== "object")
      return { status: "blocked", cause: "invalid_payload", reason: "Malformed shotmap row" };
    const item = row as Record<string, unknown>;

    if (item.sit === "shootout") {
      excludedShootoutAttempts += 1;
      continue;
    }

    if (typeof item.home !== "boolean" || !validNumber(item.min) || item.min < 0 ||
        item.min > 130 || typeof item.type !== "string" ||
        !validTypes.has(item.type as BsdShotType) ||
        !(item.player_id === null || (Number.isInteger(item.player_id) && (item.player_id as number) > 0)) ||
        !validNullableNumber(item.xg) || !validNullableNumber(item.xgot) ||
        !(item.xg_estimated === undefined || item.xg_estimated === null || typeof item.xg_estimated === "boolean") ||
        !(item.sit === undefined || item.sit === null || typeof item.sit === "string"))
      return { status: "blocked", cause: "invalid_payload", reason: "Shotmap row has invalid side, minute, type, player or xG values" };

    const origin = parsePosition(item.pos);
    const goalMouth = parsePosition(item.gm);
    if (origin === undefined || goalMouth === undefined)
      return { status: "blocked", cause: "invalid_payload", reason: "Shotmap coordinates are malformed" };

    const type = item.type as BsdShotType;
    const side = item.home ? "home" : "away";
    counts[side].shots += 1;
    if (type === "goal" || type === "save") counts[side].shotsOnTarget += 1;

    shots.push({
      ordinal: index,
      playerId: item.player_id as number | null,
      isHome: item.home,
      minute: item.min,
      type,
      situation: typeof item.sit === "string" ? item.sit : null,
      xg: item.xg,
      xgEstimated: typeof item.xg_estimated === "boolean" ? item.xg_estimated : null,
      xgot: item.xgot,
      origin,
      goalMouth
    });
  }

  return {
    status: "accepted",
    feed: {
      sourceId: context.sourceId,
      matchId: context.matchId,
      fetchedAt: context.fetchedAt,
      completeness: context.completeness,
      definitionId: "bsd-shotmap-shot-events-v2",
      shootoutIncluded: false,
      excludedShootoutAttempts,
      shots,
      counts
    }
  };
}

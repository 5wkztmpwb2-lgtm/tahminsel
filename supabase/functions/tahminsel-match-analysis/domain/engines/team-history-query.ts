export interface TeamHistoryIdentity {
  id: string;
  date: number;
  leagueId: string;
  homeId: string;
  awayId: string;
  homeGoals: number;
  awayGoals: number;
}

const KEY_ALIASES: Readonly<Record<string, string>> = {
  agfaarhus: "agf",
  ajax: "afcajax",
  anderlecht: "rscanderlecht",
  bleverkusen: "bayer04leverkusen",
  bayerleverkusen: "bayer04leverkusen",
  besiktas: "besiktasjk",
  brighton: "brightonhovealbion",
  freiburg: "scfreiburg",
  hoffenheim: "tsghoffenheim",
  kuopion: "kuopionpalloseura",
  lyon: "olympiquelyonnais",
  marsilya: "olympiquedemarseille",
  monaco: "asmonaco",
  nordsjaelland: "fcnordsjaelland",
  rsociedad: "realsociedad",
  sttruidense: "sinttruidensevv",
  twente: "fctwente",
  usgilloise: "royaleunionsaintgilloise",
};

const NAME_ALIASES: Readonly<Record<string, readonly string[]>> = {
  agf: ["AGF"],
  afcajax: ["AFC Ajax"],
  rscanderlecht: ["RSC Anderlecht"],
  bayer04leverkusen: ["Bayer 04 Leverkusen", "Bayer Leverkusen", "B. Leverkusen"],
  besiktasjk: ["Beşiktaş JK", "Beşiktaş", "Besiktas JK"],
  brightonhovealbion: ["Brighton & Hove Albion"],
  scfreiburg: ["SC Freiburg"],
  tsghoffenheim: ["TSG Hoffenheim"],
  kuopionpalloseura: ["Kuopion Palloseura"],
  olympiquelyonnais: ["Olympique Lyonnais"],
  olympiquedemarseille: ["Olympique de Marseille"],
  asmonaco: ["AS Monaco"],
  fcnordsjaelland: ["FC Nordsjælland"],
  realsociedad: ["Real Sociedad"],
  sinttruidensevv: ["Sint-Truidense VV"],
  fctwente: ["FC Twente"],
  royaleunionsaintgilloise: ["Royale Union Saint-Gilloise"],
};

/** Normalizes provider team labels without fuzzy-merging ambiguous clubs. */
export function normalizeTeamHistoryKey(value: string): string {
  const normalized = value.toLocaleLowerCase("en")
    .replace(/æ/g, "ae")
    .replace(/ø/g, "o")
    .replace(/å/g, "a")
    .replace(/ß/g, "ss")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "");
  return KEY_ALIASES[normalized] ?? normalized;
}
/** Exact archive labels that are known aliases of a fixture label. */
export function teamHistoryNameCandidates(value: string): string[] {
  const label = value.trim();
  if (!label) return [];
  const aliases = NAME_ALIASES[normalizeTeamHistoryKey(label)] ?? [];
  return [...new Set([label, ...aliases])];
}

function postgrestQuoted(value: string): string {
  return `"${value.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
}

/** Builds an exact-name OR filter; it never uses broad substring matching. */
export function buildTeamHistoryNameFilter(home: string, away: string): string {
  const names = [...new Set([
    ...teamHistoryNameCandidates(home),
    ...teamHistoryNameCandidates(away),
  ])];
  return names.flatMap((name) => {
    const value = postgrestQuoted(name);
    return [`home_team.eq.${value}`, `away_team.eq.${value}`];
  }).join(",");
}

/**
 * Combines preferred match-scoped history with a direct exact-name fallback.
 * Conflicting rows sharing an event id are quarantined rather than averaged.
 */
export function mergeTeamHistoryRows<T extends TeamHistoryIdentity>(
  preferred: readonly T[],
  fallback: readonly T[],
): T[] {
  const byId = new Map<string, T | null>();
  for (const row of [...preferred, ...fallback]) {
    if (!row.id.trim()) continue;
    if (!byId.has(row.id)) {
      byId.set(row.id, row);
      continue;
    }
    const existing = byId.get(row.id);
    if (!existing) continue;
    const sameIdentity = existing.date === row.date &&
      existing.leagueId === row.leagueId &&
      existing.homeId === row.homeId &&
      existing.awayId === row.awayId &&
      existing.homeGoals === row.homeGoals &&
      existing.awayGoals === row.awayGoals;
    if (!sameIdentity) byId.set(row.id, null);
  }
  return [...byId.values()].filter((row): row is T => row !== null);
}

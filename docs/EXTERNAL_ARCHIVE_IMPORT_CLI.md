# External archive import CLI

The import command accepts already-downloaded source files and exact mapping JSON.
It does not fetch websites, call provider APIs, use BSD, scrape Maçkolik, or create
team/competition aliases.

## Safe default: dry run

```bash
npm run archive:import -- wfd ./data/world-football-database.csv ./config/wfd-mapping.json
```

Without `--confirm-write`, the command parses the file, validates rows, pairs each
archive record with its source identity by exact provider/scope/ID-kind/ID, prints a
summary, and exits without opening a database connection.

## Supported sources

| Source | Data file | Optional extra |
|---|---|---|
| `11footy` | VDF 1 `matches.csv` | `match_team_statistics.csv` as fourth positional argument |
| `wfd` | World Football Database CSV | — |
| `openligadb` | OpenLigaDB JSON array | — |
| `football-data-org` | football-data.org v4 JSON object containing `matches` | — |
| `statsbomb` | StatsBomb matches JSON array | — |
| `open-matchday` | Open-Matchday results CSV | — |
| `football-charts` | Football Charts results CSV | — |

The mapping file is the corresponding adapter options object. It must contain exact
source team IDs/names, competition mappings, season mappings and dataset release
metadata where required. The importers reject unknown teams, ambiguous competition
or season mappings, duplicate source IDs, missing result scores, and invalid
provenance. Missing statistics remain missing.

## Explicit write

Only after reviewing the dry-run output and confirming the source's licence:

```bash
DATABASE_URL="$DATABASE_URL" npm run archive:import -- \
  wfd ./data/world-football-database.csv ./config/wfd-mapping.json --confirm-write
```

The script requires `DATABASE_URL`, checks that the identity/archive migrations and
identity upsert function are already installed, then writes through the shared
collision-aware persistence function inside a transaction. It does not apply
migrations. It refuses to write if rejected rows exist unless
`--allow-rejections` is explicitly supplied; unpaired rows are never persisted.

Use a restricted service-role/database connection. Do not commit mapping files
containing private data or database credentials. Review attribution and source
licence requirements before importing any source.

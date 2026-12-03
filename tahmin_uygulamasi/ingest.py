#!/usr/bin/env python3
"""Leakage-safe historical football match ingestion.

Reads CSV or JSON match history and emits per-match pre-match team/league
features. A match dated D only sees completed matches dated strictly before D.
No third-party packages are required.
"""
from __future__ import annotations

import argparse
import csv
import json
import math
import re
import sys
import unicodedata
from collections import defaultdict
from datetime import date, datetime
from pathlib import Path
from typing import Any, Iterable

DATE_FIELDS = ("date", "match_date", "kickoff", "datetime", "utc_date")
HOME_FIELDS = ("home", "home_team", "homeTeam", "team_home")
AWAY_FIELDS = ("away", "away_team", "awayTeam", "team_away")
LEAGUE_FIELDS = ("league", "competition", "league_name", "tournament")
METRICS = {
    "ft_home_goals": ("ft_home", "home_goals", "home_score", "homeScore", "score_home", "home_ft"),
    "ft_away_goals": ("ft_away", "away_goals", "away_score", "awayScore", "score_away", "away_ft"),
    "ht_home_goals": ("ht_home", "home_ht", "ht_home_goals", "home_half_time", "homeHT", "halfTimeHome"),
    "ht_away_goals": ("ht_away", "away_ht", "ht_away_goals", "away_half_time", "awayHT", "halfTimeAway"),
    "home_xg": ("home_xg", "xg_home", "home_expected_goals"),
    "away_xg": ("away_xg", "xg_away", "away_expected_goals"),
}

def first(row: dict[str, Any], names: Iterable[str], default=None):
    for name in names:
        if name in row and row[name] not in (None, ""):
            return row[name]
    return default

def parse_date(value: Any) -> date:
    if isinstance(value, (int, float)):
        return datetime.fromtimestamp(value, tz=None).date()
    raw = str(value or "").strip()
    if not raw:
        raise ValueError("match date is missing")
    for fmt in ("%Y-%m-%d", "%Y-%m-%dT%H:%M:%S", "%Y-%m-%d %H:%M:%S",
                "%d/%m/%Y", "%d.%m.%Y", "%d-%m-%Y", "%m/%d/%Y"):
        try:
            return datetime.strptime(raw[:19], fmt).date()
        except ValueError:
            pass
    try:
        return datetime.fromisoformat(raw.replace("Z", "+00:00")).date()
    except ValueError as exc:
        raise ValueError(f"unsupported match date: {raw}") from exc

def normalize_team(value: Any, aliases: dict[str, str] | None = None) -> str:
    raw = str(value or "").strip()
    folded = unicodedata.normalize("NFKD", raw).encode("ascii", "ignore").decode("ascii")
    key = re.sub(r"[^a-z0-9]+", "", folded.lower())
    alias_map = {}
    for alias, canonical in (aliases or {}).items():
        alias_folded = unicodedata.normalize("NFKD", str(alias)).encode("ascii", "ignore").decode("ascii")
        alias_map[re.sub(r"[^a-z0-9]+", "", alias_folded.lower())] = str(canonical).strip()
    canonical = alias_map.get(key, raw)
    canonical_folded = unicodedata.normalize("NFKD", canonical).encode("ascii", "ignore").decode("ascii")
    return re.sub(r"[^a-z0-9]+", "", canonical_folded.lower())

def as_number(value: Any) -> float | None:
    if value in (None, ""):
        return None
    try:
        number = float(str(value).strip().replace(",", "."))
    except (TypeError, ValueError):
        return None
    return number if math.isfinite(number) and number >= 0 else None

def load_rows(path: Path) -> list[dict[str, Any]]:
    suffix = path.suffix.lower()
    if suffix == ".csv":
        with path.open("r", encoding="utf-8-sig", newline="") as handle:
            return [dict(row) for row in csv.DictReader(handle)]
    if suffix in (".json", ".jsonl"):
        text = path.read_text(encoding="utf-8")
        if suffix == ".jsonl":
            return [json.loads(line) for line in text.splitlines() if line.strip()]
        payload = json.loads(text)
        if isinstance(payload, list):
            return payload
        if isinstance(payload, dict):
            for key in ("matches", "data", "results", "fixtures", "history"):
                if isinstance(payload.get(key), list):
                    return payload[key]
        raise ValueError("JSON must be an array or contain matches/data/results/fixtures/history array")
    raise ValueError("input must be .csv, .json or .jsonl")

def canonicalize(raw: dict[str, Any], aliases: dict[str, str]) -> dict[str, Any] | None:
    match_date = first(raw, DATE_FIELDS)
    home_raw, away_raw = first(raw, HOME_FIELDS), first(raw, AWAY_FIELDS)
    if not match_date or not home_raw or not away_raw:
        return None
    try:
        day = parse_date(match_date)
    except ValueError:
        return None
    league_raw = str(first(raw, LEAGUE_FIELDS, "unknown")).strip()
    values = {name: as_number(first(raw, fields)) for name, fields in METRICS.items()}
    # A match must have a full-time score to count as completed training history.
    if values["ft_home_goals"] is None or values["ft_away_goals"] is None:
        return None
    return {
        "date": day.isoformat(),
        "date_obj": day,
        "league": league_raw,
        "home": normalize_team(home_raw, aliases),
        "away": normalize_team(away_raw, aliases),
        "home_label": str(home_raw).strip(),
        "away_label": str(away_raw).strip(),
        **values,
    }

class Aggregate:
    def __init__(self):
        self.n = 0
        self.sums = defaultdict(float)
        self.counts = defaultdict(int)

    def add(self, values: dict[str, float | None]):
        self.n += 1
        for key, value in values.items():
            if value is not None:
                self.sums[key] += value
                self.counts[key] += 1

    def snapshot(self) -> dict[str, Any]:
        averages = {
            key: round(self.sums[key] / self.counts[key], 4) if self.counts[key] else None
            for key in METRICS
        }
        return {"matches": self.n, "averages": averages,
                "coverage": dict(self.counts)}

def team_contribution(match: dict[str, Any], side: str) -> dict[str, float | None]:
    other = "away" if side == "home" else "home"
    return {
        "ft_home_goals": match[f"ft_{side}_goals"],
        "ft_away_goals": match[f"ft_{other}_goals"],
        "ht_home_goals": match[f"ht_{side}_goals"],
        "ht_away_goals": match[f"ht_{other}_goals"],
        "home_xg": match[f"{side}_xg"],
        "away_xg": match[f"{other}_xg"],
    }

def build_features(rows: list[dict[str, Any]], aliases: dict[str, str] | None = None) -> dict[str, Any]:
    clean = [item for raw in rows if (item := canonicalize(raw, aliases or {})) is not None]
    clean.sort(key=lambda item: (item["date_obj"], item["league"], item["home"], item["away"]))
    team_all: dict[str, Aggregate] = defaultdict(Aggregate)
    team_home: dict[str, Aggregate] = defaultdict(Aggregate)
    team_away: dict[str, Aggregate] = defaultdict(Aggregate)
    league_all: dict[str, Aggregate] = defaultdict(Aggregate)
    output = []
    index = 0
    while index < len(clean):
        day = clean[index]["date_obj"]
        end = index
        while end < len(clean) and clean[end]["date_obj"] == day:
            end += 1
        # Snapshot all fixtures for this date before adding ANY result from this date.
        for match in clean[index:end]:
            home, away, league = match["home"], match["away"], match["league"]
            output.append({
                "match_date": match["date"],
                "league": league,
                "home_team": home,
                "away_team": away,
                "home_team_history": team_all[home].snapshot(),
                "home_team_at_home": team_home[home].snapshot(),
                "away_team_history": team_all[away].snapshot(),
                "away_team_away": team_away[away].snapshot(),
                "league_history": league_all[league].snapshot(),
                "feature_cutoff_exclusive": match["date"],
            })
        # Update aggregates only after all same-day fixtures have been featured.
        for match in clean[index:end]:
            league_all[match["league"]].add({
                key: match[key] for key in METRICS
            })
            team_all[match["home"]].add(team_contribution(match, "home"))
            team_all[match["away"]].add(team_contribution(match, "away"))
            team_home[match["home"]].add(team_contribution(match, "home"))
            team_away[match["away"]].add(team_contribution(match, "away"))
        index = end
    return {
        "schema_version": 1,
        "source_matches_read": len(rows),
        "completed_matches_used": len(clean),
        "feature_rows": output,
        "leakage_policy": "strictly prior calendar dates; same-day results excluded",
    }

def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Build leakage-safe football history features")
    parser.add_argument("input", type=Path, help="CSV, JSON or JSONL match history")
    parser.add_argument("-o", "--output", type=Path, default=Path("historical_features.json"))
    parser.add_argument("--aliases", type=Path, help="JSON object mapping alternate team names to canonical names")
    parser.add_argument("--min-matches", type=int, default=10000,
                        help="Warn when fewer completed matches are available (default: 10000)")
    args = parser.parse_args(argv)
    try:
        rows = load_rows(args.input)
        aliases = json.loads(args.aliases.read_text(encoding="utf-8")) if args.aliases else {}
        result = build_features(rows, aliases)
        args.output.parent.mkdir(parents=True, exist_ok=True)
        args.output.write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")
        used = result["completed_matches_used"]
        print(f"OK: {used:,} completed matches -> {len(result['feature_rows']):,} pre-match feature rows")
        if used < args.min_matches:
            print(f"WARNING: {used:,} < {args.min_matches:,} minimum historical matches; provide a larger archive.",
                  file=sys.stderr)
        print(f"Output: {args.output}")
        return 0
    except (OSError, ValueError, json.JSONDecodeError) as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 2

if __name__ == "__main__":
    raise SystemExit(main())

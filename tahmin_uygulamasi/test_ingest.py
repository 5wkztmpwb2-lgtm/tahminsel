import unittest

from ingest import build_features, normalize_team


def row(day, home, away, fh, fa, hh, ha, xgh=None, xga=None, league="League A"):
    return {
        "date": day, "home": home, "away": away, "league": league,
        "ft_home": fh, "ft_away": fa, "ht_home": hh, "ht_away": ha,
        "home_xg": xgh, "away_xg": xga,
    }


class IngestionTests(unittest.TestCase):
    def test_team_aliases_collapse_to_one_canonical_key(self):
        aliases = {"Man Utd": "Manchester United", "Man. United": "Manchester United"}
        self.assertEqual(normalize_team("Man Utd", aliases), "manchesterunited")
        self.assertEqual(normalize_team("Man. United", aliases), "manchesterunited")
        self.assertEqual(normalize_team("Mánchester United", aliases), "manchesterunited")

    def test_strictly_prior_dates_only_and_no_same_day_leakage(self):
        rows = [
            row("2024-01-01", "Man Utd", "Chelsea", 2, 0, 1, 0, 1.8, 0.2),
            row("2024-01-02", "Manchester United", "Arsenal", 1, 1, 0, 1, 1.1, 1.0),
            row("2024-01-02", "Chelsea", "Arsenal", 0, 3, 0, 2, 0.3, 2.4),
            row("2024-01-03", "Arsenal", "Manchester United", 2, 2, 1, 1, 1.7, 1.5),
        ]
        result = build_features(rows, {"Man Utd": "Manchester United"})
        features = result["feature_rows"]
        # The two Jan 2 fixtures see only Jan 1, never each other.
        jan2 = [item for item in features if item["match_date"] == "2024-01-02"]
        self.assertEqual(len(jan2), 2)
        for item in jan2:
            self.assertEqual(item["league_history"]["matches"], 1)
        # Jan 3 sees all three earlier completed matches.
        jan3 = next(item for item in features if item["match_date"] == "2024-01-03")
        self.assertEqual(jan3["league_history"]["matches"], 3)
        self.assertEqual(jan3["home_team_history"]["matches"], 2)
        self.assertEqual(jan3["away_team_history"]["matches"], 1)

    def test_missing_xg_is_not_fabricated_or_counted_as_zero(self):
        result = build_features([
            row("2024-01-01", "A", "B", 1, 0, 1, 0, None, None),
            row("2024-01-02", "C", "A", 0, 2, 0, 1, 0.2, 1.9),
        ])
        feature = result["feature_rows"][1]
        self.assertIsNone(feature["away_team_history"]["averages"]["home_xg"])
        self.assertEqual(feature["away_team_history"]["coverage"]["home_xg"], 0)

    def test_unfinished_rows_are_excluded(self):
        result = build_features([
            {"date": "2024-01-01", "home": "A", "away": "B", "ft_home": "", "ft_away": 1},
            row("2024-01-02", "A", "C", 1, 1, 0, 1),
        ])
        self.assertEqual(result["completed_matches_used"], 1)
        self.assertEqual(result["feature_rows"][0]["home_team_history"]["matches"], 0)


if __name__ == "__main__":
    unittest.main()

"""Offline regressions for round-by-round tournament advancement."""

import json
import random
import unittest
from concurrent.futures import ThreadPoolExecutor
from copy import deepcopy
from itertools import combinations
from pathlib import Path
from unittest.mock import patch

from arena_rules import fight
from tournament import PLAYER_IDS, TournamentError, Tournaments

ROOT = Path(__file__).resolve().parent.parent
TEAM = ["squirtle", "caterpie", "weedle"]


class TournamentTests(unittest.TestCase):
    def setUp(self):
        self.challenge = json.loads((ROOT / "fixtures/arena-challenges.json").read_text())["water-budget"]
        self.catalog = json.loads((ROOT / "fixtures/arena-catalog.json").read_text())
        self.tournaments = Tournaments()
        self.tournaments.create({"tournament_id": "test-cup", "challenge_id": "water-budget"}, self.challenge)

    def join(self, player, team=None, catalog=None):
        payload = {"tournament_id": "test-cup", "agent_id": player, "team": TEAM if team is None else team}
        raw = json.dumps(payload).encode()
        return self.tournaments.join(payload, raw, self.challenge, self.catalog if catalog is None else catalog)

    def snapshot(self):
        return self.tournaments.snapshot("test-cup")

    def assert_first_round_only(self, joined):
        snapshot = self.snapshot()
        self.assertEqual(snapshot["accepted_entries"], len(joined))
        self.assertEqual(snapshot["status"], "running")
        self.assertIsNone(snapshot["champion"])
        for match in snapshot["rounds"][0]["matches"]:
            ready = {match["left_agent_id"], match["right_agent_id"]} <= joined
            self.assertEqual(match["status"], "judged" if ready else "waiting")
            if not ready:
                self.assertNotIn("left_team", match)
                self.assertNotIn("right_team", match)
        for round_ in snapshot["rounds"][1:]:
            for match in round_["matches"]:
                self.assertEqual(match["status"], "waiting")
                self.assertIsNone(match["winner"])
                self.assertIsNone(match["left_agent_id"])
                self.assertIsNone(match["right_agent_id"])
                self.assertNotIn("left_team", match)
                self.assertNotIn("right_team", match)

    def assert_complete(self):
        snapshot = self.snapshot()
        self.assertEqual(snapshot["accepted_entries"], 32)
        self.assertEqual(snapshot["status"], "complete")
        self.assertEqual([len(round_["matches"]) for round_ in snapshot["rounds"]], [16, 8, 4, 2, 1])
        for round_ in snapshot["rounds"]:
            for match in round_["matches"]:
                self.assertEqual(match["status"], "judged")

    def test_sequential_batches_do_not_advance_past_an_incomplete_first_round(self):
        joined = set()
        for player in PLAYER_IDS[:-1]:
            self.join(player)
            joined.add(player)
            self.assert_first_round_only(joined)
        self.join(PLAYER_IDS[-1])
        self.assert_complete()
        self.assertEqual(self.snapshot()["champion"], "player-01")
        for round_ in self.snapshot()["rounds"]:
            for match in round_["matches"]:
                self.assertEqual(match["outcome"], "draw")
                self.assertEqual(match["tiebreak"], "lower-seed")
                self.assertEqual(match["winner"], min(match["left_agent_id"], match["right_agent_id"]))

    def test_out_of_order_submissions_still_finish_the_first_round_first(self):
        shuffled = list(PLAYER_IDS)
        random.Random(42).shuffle(shuffled)
        orders = [list(reversed(PLAYER_IDS)), list(PLAYER_IDS[::2] + PLAYER_IDS[1::2]), shuffled]
        for order in orders:
            with self.subTest(order=order):
                self.setUp()
                joined = set()
                for player in order[:-1]:
                    self.join(player)
                    joined.add(player)
                    self.assert_first_round_only(joined)
                self.join(order[-1])
                self.assert_complete()

    def test_fights_are_judged_in_breadth_first_order_without_duplicates(self):
        teams = [[water, *pair]
                 for water in ("squirtle", "psyduck", "poliwag", "tentacool", "horsea", "krabby")
                 for pair in combinations(("caterpie", "weedle", "rattata", "pidgey", "spearow"), 2)]
        assigned = dict(zip(PLAYER_IDS, teams))
        players = {tuple(team): player for player, team in assigned.items()}
        judged = []

        def record_fight(challenge, left, right, catalog):
            judged.append((players[tuple(left)], players[tuple(right)]))
            return fight(challenge, left, right, catalog)

        with patch("tournament.fight", side_effect=record_fight):
            for player in PLAYER_IDS[:-1]:
                self.join(player, assigned[player])
            self.assertEqual(len(judged), 15)
            self.join(PLAYER_IDS[-1], assigned[PLAYER_IDS[-1]])
            self.assert_complete()
            expected = [(match["left_agent_id"], match["right_agent_id"])
                        for round_ in self.snapshot()["rounds"] for match in round_["matches"]]
            self.assertEqual(judged, expected)
            self.assertEqual(len(judged), 31)
            for round_ in self.snapshot()["rounds"]:
                for match in round_["matches"]:
                    result = fight(self.challenge, assigned[match["left_agent_id"]],
                                   assigned[match["right_agent_id"]], self.catalog)
                    winner = match["left_agent_id"] if result["outcome"] == "win" else match["right_agent_id"]
                    if result["outcome"] == "draw":
                        winner = min(match["left_agent_id"], match["right_agent_id"])
                    self.assertEqual(match["winner"], winner)
            before = self.snapshot()
            self.join(PLAYER_IDS[-1], assigned[PLAYER_IDS[-1]])
            self.assertEqual(self.snapshot(), before)
            self.assertEqual(len(judged), 31)

    def test_entries_remain_sealed_and_identical_retries_do_not_rejudge(self):
        self.join("player-01")
        self.assert_first_round_only({"player-01"})
        before = self.snapshot()
        self.join("player-01")
        self.assertEqual(self.snapshot(), before)
        with self.assertRaisesRegex(TournamentError, "FAIR-1"):
            self.join("player-01", ["squirtle", "caterpie", "rattata"])
        self.assertEqual(self.snapshot(), before)
        self.join("player-02")
        before = self.snapshot()
        with patch("tournament.fight") as judge:
            receipt = self.join("player-02")
            judge.assert_not_called()
        self.assertTrue(receipt["sealed"])
        self.assertEqual(self.snapshot(), before)

    def test_failed_evidence_recheck_does_not_publish_partial_advancement(self):
        for failure_call in (2, 14, 16):
            with self.subTest(failure_call=failure_call):
                self.setUp()
                for player in PLAYER_IDS[:-1]:
                    self.join(player)
                before = self.snapshot()
                calls = 0

                def fail_recheck(challenge, left, right, catalog, fail_at=failure_call):
                    nonlocal calls
                    calls += 1
                    if calls == fail_at:
                        raise ValueError("DATA-1: Evidence recheck failed")
                    return fight(challenge, left, right, catalog)

                with patch("tournament.fight", side_effect=fail_recheck), \
                        self.assertRaisesRegex(TournamentError, "DATA-1"):
                    self.join(PLAYER_IDS[-1])
                self.assertEqual(calls, failure_call)
                after = self.snapshot()
                self.assertEqual(after["accepted_entries"], 31)
                self.assertEqual(after["rounds"], before["rounds"])
                self.assertEqual(after["players"], before["players"])
                self.assertEqual(after["status"], "needs_review")
                self.assertIsNone(after["champion"])
                self.assertEqual(self.tournaments.snapshots(), [after])
                self.join(PLAYER_IDS[-1])
                self.assert_complete()
                self.assertIsNone(self.snapshot()["review"])

    def test_missing_evidence_keeps_the_entry_unaccepted(self):
        catalog = deepcopy(self.catalog)
        del catalog["squirtle"]
        with self.assertRaisesRegex(TournamentError, "DATA-1"):
            self.join("player-01", catalog=catalog)
        snapshot = self.snapshot()
        self.assertEqual(snapshot["accepted_entries"], 0)
        self.assertEqual(snapshot["status"], "needs_review")
        self.assertTrue(all(match["status"] == "waiting"
                            for round_ in snapshot["rounds"] for match in round_["matches"]))

    def test_concurrent_entries_and_retries_keep_one_result_per_match(self):
        with patch("tournament.fight", wraps=fight) as judge, ThreadPoolExecutor(max_workers=8) as pool:
            receipts = list(pool.map(self.join, PLAYER_IDS + PLAYER_IDS))
        self.assertEqual(judge.call_count, 31)
        self.assertTrue(all(receipt["sealed"] for receipt in receipts))
        self.assert_complete()
        matches = [match for round_ in self.snapshot()["rounds"] for match in round_["matches"]]
        self.assertEqual(len({match["match_id"] for match in matches}), 31)
        self.assertEqual(self.snapshot()["champion"], "player-01")


if __name__ == "__main__":
    unittest.main()

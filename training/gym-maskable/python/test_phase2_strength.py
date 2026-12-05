"""Seed aggregation for the frozen strength comparison.

These checks do not load a checkpoint and do not play a game.
"""

from __future__ import annotations

import os
import sys
from pathlib import Path

PYTHON = Path(__file__).resolve().parent
os.environ["PYTHONPATH"] = str(PYTHON) + os.pathsep + os.environ.get("PYTHONPATH", "")
sys.path.insert(0, str(PYTHON))

from eval_phase2_strength import (  # noqa: E402
    PROBE_SEEDS,
    complete_seed_rates,
    holm,
    paired_rate_difference,
    reserved_seeds,
    seed_is_reserved,
    versus_half,
)


def test_games_of_one_seed_stay_one_seed():
    rows = []
    for line in (1, 2, 3):
        for seat, first in ((0, 0), (0, 1), (1, 0), (1, 1)):
            rows.append({
                "seed": 560000, "line": line, "seat": seat, "first": first,
                "reason": "normal", "reward": 1.0 if line == 1 else -1.0,
            })
    rates, skipped = complete_seed_rates(rows, 12)
    if skipped or len(rates) != 1 or rates[0]["games"] != 12:
        raise SystemExit(f"one match seed was split: {rates} {skipped}")
    if rates[0]["wins"] != 4 or abs(rates[0]["rate"] - 4 / 12) > 1e-12:
        raise SystemExit(f"pooled rate changed: {rates[0]}")


def test_fault_is_listed_and_left_out_of_the_interval():
    rows = []
    for seed, reason in ((560000, "normal"), (560001, "timeout")):
        for index in range(4):
            rows.append({
                "seed": seed, "line": 1, "seat": index % 2, "first": index // 2,
                "reason": reason, "reward": 1.0 if reason == "normal" else None,
            })
    rates, skipped = complete_seed_rates(rows, 4)
    if [row["seed"] for row in rates] != [560000]:
        raise SystemExit(f"faulted seed entered the rate list: {rates}")
    if [row["seed"] for row in skipped] != [560001]:
        raise SystemExit(f"fault was dropped from the record: {skipped}")
    compared = versus_half(rates)
    if compared["n"] != 1 or compared["above_half"]:
        raise SystemExit(f"a single complete seed was treated as a win over v2: {compared}")


def test_paired_difference_uses_the_same_seed_against_v2():
    left = [{"seed": 560000, "rate": 0.75}, {"seed": 560001, "rate": 0.25}]
    right = [{"seed": 560000, "rate": 0.50}, {"seed": 560001, "rate": 0.25}]
    diffs, missing = paired_rate_difference(left, right)
    if missing or [row["difference"] for row in diffs] != [0.25, 0.0]:
        raise SystemExit(f"paired difference was not seed aligned: {diffs} {missing}")
    gap = [{"seed": 560002, "rate": 1.0}]
    _diffs, missing = paired_rate_difference(left, right + gap)
    if missing != [560002]:
        raise SystemExit(f"unpaired seed was filled in: {missing}")


def test_holm_family_keeps_the_smallest_adjusted():
    adjusted = holm([0.04, 0.01, 0.03])
    if [round(value, 6) for value in adjusted] != [0.06, 0.03, 0.06]:
        raise SystemExit(f"Holm adjustment changed: {adjusted}")


def test_probe_seeds_are_outside_the_reserved_record():
    ranges, points = reserved_seeds()
    for seed in list(PROBE_SEEDS) + list(range(560000, 560016)):
        if seed in PROBE_SEEDS and seed_is_reserved(seed, ranges, points):
            raise SystemExit(f"probe seed {seed} was already reserved")
        if 560000 <= seed <= 560015 and seed in PROBE_SEEDS:
            raise SystemExit("probe reused an official strength seed")
    if not seed_is_reserved(560000, ranges, points):
        raise SystemExit("official strength seeds were not reserved against the probe")
    if not seed_is_reserved(540000, ranges, points):
        raise SystemExit("round 7 seeds were not treated as reserved")


if __name__ == "__main__":
    test_games_of_one_seed_stay_one_seed()
    test_fault_is_listed_and_left_out_of_the_interval()
    test_paired_difference_uses_the_same_seed_against_v2()
    test_holm_family_keeps_the_smallest_adjusted()
    test_probe_seeds_are_outside_the_reserved_record()
    print("phase2 strength aggregation checks passed")

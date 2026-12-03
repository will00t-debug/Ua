"""The v2 acceptance rule is fixed before any new match is played."""

from __future__ import annotations

import json
import os
import sys
from pathlib import Path

PYTHON = Path(__file__).resolve().parent
REPO = PYTHON.parents[2]
os.environ["PYTHONPATH"] = str(PYTHON) + os.pathsep + os.environ.get("PYTHONPATH", "")
sys.path.insert(0, str(PYTHON))
os.chdir(REPO)

from c1_v2_accept_decision import (  # noqa: E402
    CANDIDATE_SHA256,
    DEGREES,
    PREFERRED_SEEDS,
    REQUIRED_N,
    V2_SHA256,
    WALL_S,
    choose_seeds,
    deadline_action,
    label_from_bounds,
    occupied,
    versus_half,
)


def test_preferred_block_is_free_and_the_rule_is_one_sided_bound():
    source = (PYTHON / "c1_v2_accept_decision.py").read_text(encoding="utf-8")
    player = (PYTHON / "eval_phase2_c1_v2_accept.py").read_text(encoding="utf-8")
    assert "T_CRIT" not in source
    assert "2.131450" not in source
    assert "holm" not in source.lower()
    assert CANDIDATE_SHA256 == "ece197971e3226d2e94d77c4eed9e437f4dac1e51f44d73576b9591886a81af1"
    assert V2_SHA256 == "a06d2f9fc209769741e7cb266b26e052e9326d975b392e324ab8bdcaca8c4ffa"
    assert PREFERRED_SEEDS == tuple(range(1230000, 1230064))
    assert REQUIRED_N == 64 and DEGREES == 63 and WALL_S == 2400
    lock = json.loads((REPO / "training/gym-maskable/runs/phase2-c1-v2-accept/lock.json").read_text(encoding="utf-8"))
    assert lock["seed_reason"] == "preferred"
    assert lock["eval_seeds"] == list(PREFERRED_SEEDS)
    ranges, points = occupied()
    before = set(points) - set(PREFERRED_SEEDS)
    seeds, reason = choose_seeds(ranges, before)
    assert reason == "preferred"
    assert seeds == PREFERRED_SEEDS
    spent, spent_reason = choose_seeds(ranges, points)
    assert spent_reason == "replacement"
    assert spent == tuple(range(1230080, 1230144))
    assert set(spent).isdisjoint(PREFERRED_SEEDS)
    assert "deadline_action" in player
    assert "timeout_s" in player
    assert deadline_action(10, 10, True) == "abort-active"
    assert deadline_action(10, 10, False) == "stop"
    assert deadline_action(9.9, 10, True) == "continue"


def test_unrounded_lower_bound_is_the_only_pass():
    assert label_from_bounds(0.5000001, 0.6, True) == "通過"
    assert label_from_bounds(0.5, 0.6, True) == "未定"
    assert label_from_bounds(0.4, 0.49, True) == "未通過"
    assert label_from_bounds(None, None, False) == "未完成"
    assert versus_half([0.75] * 64)["label"] == "通過"
    assert versus_half([0.75] * 64)["low"] > 0.5
    tied = versus_half([0.5] * 64)
    assert tied["label"] == "未定"
    assert tied["low"] == 0.5
    assert versus_half([0.25] * 64)["label"] == "未通過"
    short = versus_half([1.0] * 16)
    assert short["label"] == "未完成"
    assert short["low"] is None
    assert short["df"] is None


if __name__ == "__main__":
    test_preferred_block_is_free_and_the_rule_is_one_sided_bound()
    test_unrounded_lower_bound_is_the_only_pass()
    print("c1 v2 accept ok")

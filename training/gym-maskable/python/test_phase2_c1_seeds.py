"""The three-seed decision is fixed before any match is played."""

from __future__ import annotations

import os
import sys
from pathlib import Path

PYTHON = Path(__file__).resolve().parent
REPO = PYTHON.parents[2]
os.environ["PYTHONPATH"] = str(PYTHON) + os.pathsep + os.environ.get("PYTHONPATH", "")
sys.path.insert(0, str(PYTHON))
os.chdir(REPO)

from c1_seed_decision import (  # noqa: E402
    BC_SHA256,
    EVAL_SEEDS,
    PPO_SEEDS,
    check_examples,
    judge,
)


def test_locked_rule_and_seeds():
    check_examples()
    assert BC_SHA256 == "5241677ce37bd5814e36dcaef5c973642559c884638b0737ebf6d5d8d977070e"
    assert PPO_SEEDS == (194511, 194512, 194513)
    assert list(EVAL_SEEDS) == list(range(1210016, 1210032))
    mixed = judge([
        {"name": "retrain-1", "mean": 0.25, "p": 0.001, "complete": True, "n": 16},
        {"name": "retrain-2", "mean": 0.01, "p": 0.4, "complete": True, "n": 16},
        {"name": "retrain-3", "mean": 0.2, "p": 0.001, "complete": True, "n": 16},
    ])
    assert mixed["label"] == "未定"
    assert [row["label"] for row in mixed["lines"]] == ["通過", "未定", "通過"]


if __name__ == "__main__":
    test_locked_rule_and_seeds()
    print("c1 seed decision ok")

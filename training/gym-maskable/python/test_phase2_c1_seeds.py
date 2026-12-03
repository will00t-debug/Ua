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

import json

from c1_seed_decision import (  # noqa: E402
    BC_SHA256,
    EVAL_SEEDS,
    PPO_SEEDS,
    check_examples,
    judge,
)
from eval_round6 import student_p, t_stat  # noqa: E402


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


def test_saved_seed_differences_stay_undetermined():
    path = REPO / "training" / "gym-maskable" / "runs" / "phase2-c1-retrain" / "eval.json"
    document = json.loads(path.read_text(encoding="utf-8"))
    rows = []
    for name, diffs in document["diffs"].items():
        values = [float(item["difference"]) for item in diffs]
        mean, stat = t_stat(values)
        rows.append({
            "name": name, "mean": mean, "p": student_p(abs(stat), len(values) - 1),
            "complete": len(values) == 16, "n": len(values),
        })
    judged = judge(rows)
    assert judged["label"] == "未定"
    assert [row["label"] for row in judged["lines"]] == ["通過", "未定", "未定"]
    published = json.loads((path.parent / "result.json").read_text(encoding="utf-8"))
    assert published["status"] == "未定"


if __name__ == "__main__":
    test_locked_rule_and_seeds()
    test_saved_seed_differences_stay_undetermined()
    print("c1 seed decision ok")

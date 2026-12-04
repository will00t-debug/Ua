"""The continue-2 versus start rule is fixed before any new match."""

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

from continue2_v2_decision import (  # noqa: E402
    CANDIDATE_SHA256,
    CONTINUE_RESULT_SHA256,
    COST_SEED,
    EVAL_SEEDS,
    REQUIRED_N,
    START_SHA256,
    check_examples,
    conflicts,
    judge,
    paired_summary,
)
from train_round2 import sha256  # noqa: E402


def test_rule_seeds_and_frozen_records():
    check_examples()
    assert list(EVAL_SEEDS) == list(range(1410000, 1410064))
    assert COST_SEED == 1411000
    assert len(EVAL_SEEDS) == REQUIRED_N
    assert conflicts() == []
    start = REPO / "training/gym-maskable/runs/phase2-c1-retrain/retrain-1/step-32768.zip"
    candidate = REPO / "training/gym-maskable/runs/phase2-c1-continue/continue-2/step-32768.zip"
    previous = REPO / "training/gym-maskable/runs/phase2-c1-continue/result.json"
    assert sha256(start) == START_SHA256
    assert sha256(candidate) == CANDIDATE_SHA256
    assert sha256(previous) == CONTINUE_RESULT_SHA256
    assert json.loads(previous.read_text(encoding="utf-8"))["status"] == "未定"
    source = (PYTHON / "eval_continue2_v2.py").read_text(encoding="utf-8")
    decision = (PYTHON / "continue2_v2_decision.py").read_text(encoding="utf-8")
    assert ".learn(" not in source
    assert "holm(" not in decision
    diffs = [{"seed": seed, "difference": 0.25} for seed in EVAL_SEEDS]
    summary = paired_summary(diffs)
    assert summary["n"] == 64 and summary["df"] == 63
    assert summary["low"] > 0
    assert judge(summary) == "通過"
    tied = paired_summary([{"seed": seed, "difference": 0.0} for seed in EVAL_SEEDS])
    assert tied["label"] == "未定"
    assert tied["low"] == 0.0


if __name__ == "__main__":
    test_rule_seeds_and_frozen_records()
    print("continue-2 v2 checks passed")

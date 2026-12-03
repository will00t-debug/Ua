"""The 64-seed confirmation rule is fixed before any new match is played."""

from __future__ import annotations

import inspect
import os
import sys
from pathlib import Path

PYTHON = Path(__file__).resolve().parent
REPO = PYTHON.parents[2]
os.environ["PYTHONPATH"] = str(PYTHON) + os.pathsep + os.environ.get("PYTHONPATH", "")
sys.path.insert(0, str(PYTHON))
os.chdir(REPO)

from c1_confirm_decision import (  # noqa: E402
    CONFIRM_SEEDS,
    DEGREES,
    PASS_LABEL,
    REQUIRED_N,
    WEIGHTS,
    confirmation_is_unused,
    judge_confirm,
    line_from_differences,
    prior_use,
    seed_conflicts,
    student_critical,
)
from eval_phase2_strength import play  # noqa: E402
from eval_round6 import student_p  # noqa: E402


def _diffs(values):
    return [
        {"seed": CONFIRM_SEEDS[index], "difference": float(value)}
        for index, value in enumerate(values)
    ]


def test_seeds_and_weights_are_locked():
    source = (PYTHON / "c1_confirm_decision.py").read_text(encoding="utf-8")
    assert "T_CRIT" not in source
    assert "2.131450" not in source
    assert len(CONFIRM_SEEDS) == REQUIRED_N == 64
    assert CONFIRM_SEEDS == tuple(range(1220000, 1220064))
    assert DEGREES == 63
    assert [row[2] for row in WEIGHTS] == [
        "5241677ce37bd5814e36dcaef5c973642559c884638b0737ebf6d5d8d977070e",
        "ece197971e3226d2e94d77c4eed9e437f4dac1e51f44d73576b9591886a81af1",
        "9ef47fd7e513568673cf0329faa6e8fa9947a67247d4c1fbc775b715b42dc0b8",
        "03e8f6de7197d01fccd6a7966aca36a991e985b1485cec0c0ff3d050fe80acf6",
    ]
    assert confirmation_is_unused() == []
    ranges, points = prior_use()
    assert seed_conflicts([1210000], ranges, points) == [1210000]
    assert seed_conflicts(list(range(1210016, 1210032)), ranges, points) == list(range(1210016, 1210032))
    assert seed_conflicts([1100000], ranges, points) == [1100000]
    assert seed_conflicts([1180000], ranges, points) == [1180000]
    assert "deadline" in inspect.signature(play).parameters


def test_df63_interval_rejects_the_old_sample_size():
    critical = student_critical(63)
    assert abs(student_p(critical, 63) - 0.05) < 1e-6
    assert abs(critical - 2.131450) > 0.1
    try:
        student_critical(15)
    except ValueError:
        pass
    else:
        raise AssertionError("df=15 was accepted")
    short = line_from_differences("retrain-1", _diffs([0.25] * 16))
    assert short["complete"] is False
    assert short["low"] is None
    unfinished = judge_confirm([
        {"name": "retrain-1", "mean": 0.25, "p": 0.001, "n": 16, "df": 15, "complete": True},
        {"name": "retrain-2", "mean": 0.25, "p": 0.001, "n": 16, "df": 15, "complete": True},
        {"name": "retrain-3", "mean": 0.25, "p": 0.001, "n": 16, "df": 15, "complete": True},
    ])
    assert unfinished["label"] == "未完成"


def test_three_lines_are_not_averaged():
    passed = judge_confirm([
        line_from_differences(name, _diffs([0.25] * 64))
        for name in ("retrain-1", "retrain-2", "retrain-3")
    ])
    assert passed["label"] == PASS_LABEL
    assert [row["label"] for row in passed["lines"]] == ["通過", "通過", "通過"]

    mixed_values = [0.25] * 33 + [-0.25] * 31
    mixed = judge_confirm([
        line_from_differences("retrain-1", _diffs([0.25] * 64)),
        line_from_differences("retrain-2", _diffs(mixed_values)),
        line_from_differences("retrain-3", _diffs([0.25] * 64)),
    ])
    assert mixed["lines"][1]["mean"] > 0
    assert mixed["label"] == "未定"
    assert [row["label"] for row in mixed["lines"]] == ["通過", "未定", "通過"]

    failed = judge_confirm([
        line_from_differences("retrain-1", _diffs([0.25] * 64)),
        line_from_differences("retrain-2", _diffs([-0.25] * 64)),
        line_from_differences("retrain-3", _diffs([0.25] * 64)),
    ])
    assert failed["label"] == "未通過"
    assert [row["label"] for row in failed["lines"]] == ["通過", "未通過", "通過"]


if __name__ == "__main__":
    test_seeds_and_weights_are_locked()
    test_df63_interval_rejects_the_old_sample_size()
    test_three_lines_are_not_averaged()
    print("c1 confirm decision ok")

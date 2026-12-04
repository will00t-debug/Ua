"""The continue-2 versus start rule is fixed before any new match."""

from __future__ import annotations

import json
import os
import sys
import tempfile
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


def test_fake_fault_saves_a_snapshot_for_both_flows():
    from eval_continue2_v2 import SCHEDULED_PROGRAM, close_checked, execution_program

    source = (PYTHON / "eval_continue2_v2.py").read_text(encoding="utf-8")
    assert "copy_diagnostics(" not in source
    assert 'close_checked("probe"' in source
    assert 'close_checked("formal"' in source
    assert '"program": SCHEDULED_PROGRAM' not in source
    assert SCHEDULED_PROGRAM.startswith("cd2a6a3")
    try:
        execution_program(SCHEDULED_PROGRAM)
    except SystemExit:
        pass
    else:
        raise AssertionError("the scheduled version was accepted as the execution SHA")
    assert execution_program("a" * 40) == "a" * 40

    with tempfile.TemporaryDirectory() as raw:
        root = Path(raw)
        folder = root / "diagnostics"
        folder.mkdir()
        (folder / "old.json").write_text('{"reason":"historical"}', encoding="utf-8")
        fresh = folder / "new.json"
        fresh.write_text('{"reason":"representation","match_seed":11}', encoding="utf-8")
        outside_dir = root / "outside-source"
        outside_dir.mkdir()
        (outside_dir / "old.json").write_text('{"reason":"historical"}', encoding="utf-8")
        outside = root / "captured.json"
        outside.write_text('{"reason":"representation","match_seed":12}', encoding="utf-8")
        before = {"old.json"}

        for kind in ("probe", "formal"):
            dest = root / f"{kind}-string"
            saved = close_checked(kind, dest, before, [str(outside)], "representation", outside_dir)
            assert saved["status"] == "未完成"
            assert saved["flow"] == kind
            assert saved["snapshots"] == ["captured.json"]
            assert (dest / "diagnostics" / "captured.json").read_text(encoding="utf-8") == outside.read_text(encoding="utf-8")
            assert not (dest / "diagnostics" / "old.json").exists()
            stopped = json.loads((dest / "stopped.json").read_text(encoding="utf-8"))
            assert stopped["diagnostic"]["snapshot"] == "captured.json"

        for kind in ("probe", "formal"):
            dest = root / f"{kind}-name"
            saved = close_checked(kind, dest, before, ["new.json"], "representation", folder)
            assert saved["status"] == "未完成"
            assert saved["snapshots"] == ["new.json"]
            assert (dest / "diagnostics" / "new.json").is_file()
            assert not (dest / "diagnostics" / "old.json").exists()

        for kind in ("probe", "formal"):
            dest = root / f"{kind}-diff"
            saved = close_checked(kind, dest, before, [], "representation", folder)
            assert saved["status"] == "未完成"
            assert saved["snapshots"] == ["new.json"]
            assert not (dest / "diagnostics" / "old.json").exists()

        quiet = root / "quiet"
        quiet.mkdir()
        (quiet / "old.json").write_text('{"reason":"historical"}', encoding="utf-8")
        for kind in ("probe", "formal"):
            dest = root / f"{kind}-missing"
            saved = close_checked(
                kind, dest, {"old.json"}, [str(quiet / "old.json"), "old.json"], "representation", quiet,
            )
            assert saved["status"] == "未完成"
            assert saved["snapshots"] == []
            assert saved["snapshot"] == "未取得快照"
            stopped = json.loads((dest / "stopped.json").read_text(encoding="utf-8"))
            assert stopped["snapshot"] == "未取得快照"
            assert stopped["diagnostic"]["snapshot"] == "未取得快照"
            copied = list((dest / "diagnostics").glob("*.json")) if (dest / "diagnostics").is_dir() else []
            assert copied == []
            assert (quiet / "old.json").read_text(encoding="utf-8") == '{"reason":"historical"}'


if __name__ == "__main__":
    test_rule_seeds_and_frozen_records()
    test_fake_fault_saves_a_snapshot_for_both_flows()
    print("continue-2 v2 checks passed")

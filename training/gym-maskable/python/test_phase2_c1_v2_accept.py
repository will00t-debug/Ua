"""The v2 acceptance rule is fixed before any new match is played."""

from __future__ import annotations

import json
import os
import sys
import tempfile
import time
from pathlib import Path

PYTHON = Path(__file__).resolve().parent
REPO = PYTHON.parents[2]
os.environ["PYTHONPATH"] = str(PYTHON) + os.pathsep + os.environ.get("PYTHONPATH", "")
sys.path.insert(0, str(PYTHON))
os.chdir(REPO)

from gym_union_arena.env import save_round_diagnostics, select_diagnostics  # noqa: E402
from c1_v2_accept_decision import (  # noqa: E402
    ACCEPT_BLOCK,
    CANDIDATE_SHA256,
    DEGREES,
    PREFERRED_SEEDS,
    REQUIRED_N,
    V2_SHA256,
    WALL_S,
    choose_seeds,
    deadline_action,
    label_from_bounds,
    versus_half,
)


def test_seed_choice_uses_an_isolated_fixture():
    source = (PYTHON / "c1_v2_accept_decision.py").read_text(encoding="utf-8")
    player = (PYTHON / "eval_phase2_c1_v2_accept.py").read_text(encoding="utf-8")
    assert "T_CRIT" not in source
    assert "2.131450" not in source
    assert "holm" not in source.lower()
    assert CANDIDATE_SHA256 == "ece197971e3226d2e94d77c4eed9e437f4dac1e51f44d73576b9591886a81af1"
    assert V2_SHA256 == "a06d2f9fc209769741e7cb266b26e052e9326d975b392e324ab8bdcaca8c4ffa"
    assert PREFERRED_SEEDS == tuple(range(1230000, 1230064))
    assert REQUIRED_N == 64 and DEGREES == 63 and WALL_S == 2400
    free, free_reason = choose_seeds([], set())
    assert free_reason == "preferred"
    assert free == PREFERRED_SEEDS
    spent, spent_reason = choose_seeds([(1230000, 1230063)], set())
    assert spent_reason == "replacement"
    assert spent == tuple(range(1230080, 1230144))
    assert set(spent).isdisjoint(PREFERRED_SEEDS)
    assert "deadline_action" in player
    assert "timeout_s" in player
    assert deadline_action(10, 10, True) == "abort-active"
    assert deadline_action(10, 10, False) == "stop"
    assert deadline_action(9.9, 10, True) == "continue"


def test_acceptance_lock_records_the_used_block():
    lock = json.loads((REPO / "training/gym-maskable/runs/phase2-c1-v2-accept/lock.json").read_text(encoding="utf-8"))
    result = json.loads((REPO / "training/gym-maskable/runs/phase2-c1-v2-accept/result.json").read_text(encoding="utf-8"))
    assert lock["seed_reason"] == "preferred"
    assert lock["eval_seeds"] == list(PREFERRED_SEEDS)
    assert lock["program"] == "3d0b8cf2d8f154209cabb2b0151ae069876aa81c"
    assert result["status"] == "未完成"


def test_the_repeat_run_stays_out_of_the_first_acceptance_directory():
    source = (PYTHON / "eval_phase2_c1_v2_accept.py").read_text(encoding="utf-8")
    assert "phase2-c1-v2-accept-662" in source
    assert "the #661 directory stays closed" in source
    assert "entity.mjs" in source
    assert ACCEPT_BLOCK == (1230000, 1230063)
    seeds, reason = choose_seeds([ACCEPT_BLOCK], set())
    assert reason == "replacement"
    assert seeds == tuple(range(1230080, 1230144))
    assert set(seeds).isdisjoint(range(1230000, 1230064))
    result = json.loads((REPO / "training/gym-maskable/runs/phase2-c1-v2-accept/result.json").read_text(encoding="utf-8"))
    assert result["status"] == "未完成"


def test_the_repeat_record_stays_separate_from_the_unfinished_run():
    old = json.loads((REPO / "training/gym-maskable/runs/phase2-c1-v2-accept/result.json").read_text(encoding="utf-8"))
    new = json.loads((REPO / "training/gym-maskable/runs/phase2-c1-v2-accept-662/result.json").read_text(encoding="utf-8"))
    games = [
        json.loads(line)
        for line in (REPO / "training/gym-maskable/runs/phase2-c1-v2-accept-662/games.jsonl").read_text(encoding="utf-8").splitlines()
        if line.strip()
    ]
    assert old["status"] == "未完成"
    assert old["seeds"] == list(range(1230000, 1230064))
    assert new["status"] == "通過"
    assert new["seeds"] == list(range(1230080, 1230144))
    assert set(new["seeds"]).isdisjoint(old["seeds"])
    assert new["program"] == "dd4260a232a6b6fcd8557e27b6b34a7312680c00"
    assert len(games) == 512
    summary = versus_half([
        sum(float(row.get("reward") or 0) > 0 for row in games if row["model"] == "retrain-1-ppo" and row["seed"] == seed) / 4
        for seed in new["seeds"]
    ])
    assert summary["low"] > 0.5
    assert summary["label"] == "通過"
    assert summary["low"] == new["evaluation"]["summary"]["low"]
    assert new["evaluation"]["mirror"]["wins"] == 128
    assert new["evaluation"]["mirror"]["games"] == 256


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


def _write(folder: Path, name: str, body: str, mtime: float) -> Path:
    path = folder / name
    path.write_text(body, encoding="utf-8")
    os.utime(path, (mtime, mtime))
    return path


def test_an_older_name_with_a_newer_mtime_stays_out():
    player = (PYTHON / "eval_phase2_c1_v2_accept.py").read_text(encoding="utf-8")
    harvester = (PYTHON / "train_phase2_round5.py").read_text(encoding="utf-8")
    assert "st_mtime" not in player
    assert "st_mtime" not in harvester
    try:
        select_diagnostics(time.perf_counter())
    except TypeError:
        pass
    else:
        raise AssertionError("a perf_counter value must not select diagnostics")
    with tempfile.TemporaryDirectory() as raw:
        source = Path(raw) / "source"
        dest = Path(raw) / "round"
        source.mkdir()
        old = _write(source, "old.json", '{"reason":"historical"}', 5_000_000_000)
        new = _write(source, "new.json", '{"reason":"representation","match_seed":7}', 1_000)
        assert old.stat().st_mtime > new.stat().st_mtime
        saved = save_round_diagnostics({"old.json"}, dest, source=source, reason="representation")
        assert saved["snapshots"] == ["new.json"]
        assert (dest / "diagnostics" / "new.json").read_text(encoding="utf-8") == new.read_text(encoding="utf-8")
        assert not (dest / "diagnostics" / "old.json").exists()
        position = json.loads((dest / "fault-position.json").read_text(encoding="utf-8"))
        assert position["reason"] == "representation"
        assert position["match_seed"] == 7


def test_no_new_snapshot_is_recorded_and_history_is_left_alone():
    with tempfile.TemporaryDirectory() as raw:
        source = Path(raw) / "source"
        dest = Path(raw) / "round"
        source.mkdir()
        old = _write(source, "old.json", '{"reason":"historical"}', 5_000_000_000)
        saved = save_round_diagnostics(
            {"old.json"}, dest, preferred=str(old), source=source, reason="representation",
        )
        assert saved["snapshots"] == []
        assert saved["position"] is False
        assert not (dest / "fault-position.json").exists()
        copied = list((dest / "diagnostics").glob("*.json")) if (dest / "diagnostics").is_dir() else []
        assert copied == []
        stopped = json.loads((dest / "stopped.json").read_text(encoding="utf-8"))
        assert stopped["snapshot"] == "未取得快照"
        assert stopped["diagnostic"]["path"] == "unrecorded"
        assert stopped["diagnostic"]["snapshot"] == "未取得快照"
        assert old.read_text(encoding="utf-8") == '{"reason":"historical"}'


def test_four_new_diagnostics_are_saved_and_the_error_path_is_preferred():
    with tempfile.TemporaryDirectory() as raw:
        source = Path(raw) / "source"
        dest = Path(raw) / "round"
        source.mkdir()
        _write(source, "old.json", '{"reason":"historical"}', 9_000_000_000)
        written = []
        for index, mtime in enumerate((100, 50, 4_000, 20)):
            written.append(_write(
                source, f"n{index}.json",
                json.dumps({"reason": f"r{index}", "n": index}),
                mtime,
            ))
        assert (source / "old.json").stat().st_mtime > max(path.stat().st_mtime for path in written)
        saved = save_round_diagnostics(
            {"old.json"}, dest, preferred=str(written[1]), source=source, reason="representation",
        )
        assert saved["snapshots"] == ["n0.json", "n1.json", "n2.json", "n3.json"]
        for path in written:
            assert (dest / "diagnostics" / path.name).read_bytes() == path.read_bytes()
        assert not (dest / "diagnostics" / "old.json").exists()
        position = json.loads((dest / "fault-position.json").read_text(encoding="utf-8"))
        assert position["n"] == 1
        assert position["reason"] == "r1"


def test_saving_again_does_not_replace_saved_bytes():
    with tempfile.TemporaryDirectory() as raw:
        source = Path(raw) / "source"
        dest = Path(raw) / "round"
        source.mkdir()
        _write(source, "old.json", '{"reason":"historical"}', 5_000_000_000)
        new = _write(source, "new.json", '{"reason":"representation","n":1}', 1_000)
        first = save_round_diagnostics({"old.json"}, dest, preferred=str(new), source=source, reason="representation")
        assert first["snapshots"] == ["new.json"]
        copied = (dest / "diagnostics" / "new.json").read_bytes()
        position = (dest / "fault-position.json").read_bytes()
        stopped = (dest / "stopped.json").read_bytes()
        new.write_text('{"reason":"replaced","n":99}', encoding="utf-8")
        os.utime(new, (9_000_000_000, 9_000_000_000))
        second = save_round_diagnostics(
            {"old.json"}, dest, preferred=str(new), source=source, reason="replaced",
        )
        assert second["snapshots"] == ["new.json"]
        assert (dest / "diagnostics" / "new.json").read_bytes() == copied
        assert (dest / "fault-position.json").read_bytes() == position
        assert (dest / "stopped.json").read_bytes() == stopped
        assert b"replaced" not in copied


if __name__ == "__main__":
    test_seed_choice_uses_an_isolated_fixture()
    test_acceptance_lock_records_the_used_block()
    test_the_repeat_run_stays_out_of_the_first_acceptance_directory()
    test_the_repeat_record_stays_separate_from_the_unfinished_run()
    test_unrounded_lower_bound_is_the_only_pass()
    test_an_older_name_with_a_newer_mtime_stays_out()
    test_no_new_snapshot_is_recorded_and_history_is_left_alone()
    test_four_new_diagnostics_are_saved_and_the_error_path_is_preferred()
    test_saving_again_does_not_replace_saved_bytes()
    print("c1 v2 accept ok")

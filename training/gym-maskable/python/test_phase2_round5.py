"""Round-5 preflight. No 32768-step run and no official games."""

from __future__ import annotations

import os
import sys
from pathlib import Path
from types import SimpleNamespace

PYTHON = Path(__file__).resolve().parent
REPO = PYTHON.parents[2]
os.environ["PYTHONPATH"] = str(PYTHON) + os.pathsep + os.environ.get("PYTHONPATH", "")
sys.path.insert(0, str(PYTHON))
os.chdir(REPO)

from gym_union_arena.paired_data import schema_from_node  # noqa: E402
from train_phase2_ppo import Trace  # noqa: E402
from train_phase2_round5 import (  # noqa: E402
    EXPECTED_HYPER,
    MATCH_BASE,
    MATCH_END,
    OFFICIAL_SEEDS,
    ROUND,
    SCHEMA_VERSION,
    assert_seeds_free,
    confirm_hashes,
    confirm_transfer,
    locked_hyper,
    match_bases,
    schema_v3,
)


def test_round5_is_separate_and_keeps_v2_default():
    assert ROUND.name == "phase2-round5"
    assert schema_from_node(REPO)["version"] == 2
    schema = schema_v3()
    assert schema["version"] == SCHEMA_VERSION
    assert schema["outsideCap"] == 50
    assert schema["actionDim"] > 3815
    hyper = locked_hyper()
    assert int(hyper["n_envs"]) == 4 and int(hyper["n_steps"]) == 128
    assert abs(float(hyper["learning_rate"]) - EXPECTED_HYPER["learning_rate"]) < 1e-12
    bases = match_bases()
    assert bases["B-line-1"][0] == MATCH_BASE
    assert bases["C-line-3"][-1] + 7999 == MATCH_END
    assert OFFICIAL_SEEDS[0] == 580016 and OFFICIAL_SEEDS[-1] == 580031
    assert_seeds_free()
    hashes = confirm_hashes()
    assert len(hashes) == 6
    checked = confirm_transfer(schema)
    assert len(checked) == 5
    assert all(len(row["lines"]) == 6 for row in checked)


def test_game_row_records_the_learner_result():
    trace = Trace(ROUND, wall_cap_s=1)
    trace.model = SimpleNamespace(num_timesteps=12)
    trace._append_game({
        "end_reason": "normal", "seat": 0, "winner": 0, "first": 1, "match_seed": 782000,
    }, 1.0)
    trace._append_game({
        "end_reason": "normal", "seat": 0, "winner": 1, "first": 0, "match_seed": 782001,
    }, -1.0)
    trace._append_game({
        "end_reason": "step_cap", "seat": 1, "winner": None, "first": 0, "match_seed": 782002,
    }, 0.0)
    assert [row["result"] for row in trace.games] == ["win", "loss", "unscored"]
    assert trace.games[0]["seat"] == 0 and trace.games[0]["first"] == 1
    assert trace.games[2]["reward"] == 0.0


if __name__ == "__main__":
    test_game_row_records_the_learner_result()
    test_round5_is_separate_and_keeps_v2_default()
    print("phase2 round5 preflight ok")

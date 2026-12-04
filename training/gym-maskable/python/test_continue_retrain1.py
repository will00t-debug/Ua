"""The continuation rule and seed lock are fixed before any new match."""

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

from continue_retrain1 import (  # noqa: E402
    START,
    apply_ppo_seed,
    load_start,
    optimizer_digest,
    weight_digest,
)
from continue_retrain1_decision import (  # noqa: E402
    ACCEPT_RESULT_SHA256,
    CONFIRM_RESULT_SHA256,
    EVAL_N,
    EVAL_SEEDS,
    LINE_NAMES,
    PASS_LABEL,
    PPO_SEEDS,
    START_SHA256,
    check_examples,
    judge,
    reserved_seeds,
    seed_conflicts,
)
from train_phase2_ppo import close_quiet, open_vec  # noqa: E402
from train_phase2_round5 import SCHEMA_VERSION  # noqa: E402
from train_round2 import sha256  # noqa: E402


def test_rule_seeds_and_frozen_files():
    check_examples()
    assert START_SHA256 == "ece197971e3226d2e94d77c4eed9e437f4dac1e51f44d73576b9591886a81af1"
    assert sha256(START) == START_SHA256
    assert list(EVAL_SEEDS) == list(range(1400000, 1400064))
    assert len(EVAL_SEEDS) == EVAL_N
    assert PPO_SEEDS == (204511, 204512, 204513)
    ranges, points = reserved_seeds(REPO / "training" / "gym-maskable" / "runs")
    found = seed_conflicts(ranges, points)
    assert found == [], found[:8]
    confirm = json.loads((
        REPO / "training/gym-maskable/runs/phase2-c1-confirm/result.json"
    ).read_text(encoding="utf-8"))
    accept = json.loads((
        REPO / "training/gym-maskable/runs/phase2-c1-v2-accept-662/result.json"
    ).read_text(encoding="utf-8"))
    assert confirm["status"] == "未定"
    assert accept["status"] == "通過"
    assert sha256(REPO / "training/gym-maskable/runs/phase2-c1-confirm/result.json") == CONFIRM_RESULT_SHA256
    assert sha256(REPO / "training/gym-maskable/runs/phase2-c1-v2-accept-662/result.json") == ACCEPT_RESULT_SHA256
    passed = judge([
        {"name": name, "mean": 0.05, "low": 0.01, "high": 0.09, "p": 0.01, "complete": True, "n": 64}
        for name in LINE_NAMES
    ])
    assert passed["label"] == PASS_LABEL
    negative = judge([
        {"name": "continue-1", "mean": 0.05, "p": 0.01, "complete": True, "n": 64},
        {"name": "continue-2", "mean": -0.02, "p": 0.2, "complete": True, "n": 64},
        {"name": "continue-3", "mean": 0.05, "p": 0.01, "complete": True, "n": 64},
    ])
    assert negative["label"] == "未定"


def test_checkpoint_restores_optimizer_before_the_new_seed():
    envs = open_vec([1402000], SCHEMA_VERSION)
    try:
        model, captured = load_start(envs)
        assert captured["loaded_timesteps"] == 32768
        assert captured["adam_steps"] > 0
        assert captured["optimizer_tensors"] > 0
        rng = apply_ppo_seed(model, envs, 204511, [1402000], captured)
        assert rng["optimizer_unchanged_by_reseed"]
        assert optimizer_digest(model) == captured["optimizer"]
        assert weight_digest(model) == captured["weights"]
        assert int(model.num_timesteps) == 0
        assert rng["opening"][0]["match_seed"] == 1402000
    finally:
        close_quiet(envs)


if __name__ == "__main__":
    test_rule_seeds_and_frozen_files()
    test_checkpoint_restores_optimizer_before_the_new_seed()
    print("continue retrain-1 checks passed")

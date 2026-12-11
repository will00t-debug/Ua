"""Correctness for the BC-to-PPO handoff. No 32768-step run and no official games."""

from __future__ import annotations

import json
import os
import sys
from pathlib import Path

import numpy as np
import torch as th
from gymnasium import spaces
from stable_baselines3.common.buffers import RolloutBuffer

PYTHON = Path(__file__).resolve().parent
REPO = PYTHON.parents[2]
os.environ["PYTHONPATH"] = str(PYTHON) + os.pathsep + os.environ.get("PYTHONPATH", "")
os.environ.setdefault("OMP_NUM_THREADS", "1")
sys.path.insert(0, str(PYTHON))
os.chdir(REPO)
th.set_num_threads(1)

from gym_union_arena.env import (  # noqa: E402
    LegalActionGuard,
    TrainingAbort,
    UnionArenaSingleDeckEnv,
    sample_disposition,
)
from gym_union_arena.monitor import DecisionTally  # noqa: E402
from gym_union_arena.paired_data import schema_from_node  # noqa: E402
from sb3_contrib import MaskablePPO  # noqa: E402
from train_phase2_bc import make_policy  # noqa: E402
from train_phase2_ppo import (  # noqa: E402
    BC_SHA256,
    actor_view,
    bc_path,
    install_bc,
    load_bc,
    value_is_trained,
    views_match,
)
from train_round2 import sha256  # noqa: E402


def test_block_tally_splits_assign_and_pass():
    tally = DecisionTally()
    window = {"types": {"chooseBlock": 2}, "block": {"opportunity": True, "legalBlockers": 1, "legalPasses": 1}}
    tally.add({"learner_choice": "chooseBlock", "learner_block": "assign", "opportunity": window})
    tally.add({"learner_choice": "chooseBlock", "learner_block": "pass", "opportunity": window})
    tally.add({"learner_choice": "chooseBlock", "opportunity": window})
    block = tally.snapshot()["block"]
    assert block["legal_blocker_opportunities"] == 3
    assert block["assigned"] == 1
    assert block["passed"] == 1
    assert block["unrecorded"] == 1
    empty = {"types": {"chooseBlock": 1}, "block": {"opportunity": False, "legalBlockers": 0, "legalPasses": 1}}
    before = tally.block_opportunities
    tally.add({"learner_choice": "chooseBlock", "learner_block": "pass", "opportunity": empty})
    assert tally.block_opportunities == before


def test_round3_block_rate_is_unrecorded():
    path = REPO / "training/gym-maskable/runs/phase2-round3/games.jsonl"
    row = json.loads(path.open(encoding="utf-8").readline())
    assert "learner_block" not in row
    assert "block" not in row
    assert row["opportunities"]["chooseBlock"] == row["chosen"]["chooseBlock"]


def test_faults_are_excluded_and_gae_uses_the_return():
    assert sample_disposition("illegal", False) == "exclude"
    assert sample_disposition("timeout", False) == "exclude"
    assert sample_disposition("engine_error", False) == "exclude"
    assert sample_disposition("communication", True) == "exclude"
    assert sample_disposition("normal", False) == "terminal"
    assert sample_disposition("step_cap", False) == "bootstrap"
    assert sample_disposition("repeated_position", False) == "bootstrap"
    assert sample_disposition("representation_cap", False) == "exclude"
    assert sample_disposition("representation", False) == "exclude"
    buffer = RolloutBuffer(
        2, spaces.Box(-1, 1, (4,), np.float32), spaces.Discrete(3),
        device="cpu", gamma=0.5, gae_lambda=1.0, n_envs=1,
    )
    obs = np.zeros((1, 4), np.float32)
    buffer.add(obs, np.array([[0]]), np.array([0.0]), np.array([True]), th.zeros(1), th.zeros(1))
    buffer.add(obs, np.array([[1]]), np.array([1.0]), np.array([False]), th.zeros(1), th.zeros(1))
    buffer.compute_returns_and_advantage(last_values=th.zeros(1), dones=np.array([True]))
    returns = np.asarray(buffer.returns).reshape(-1)
    assert abs(float(returns[1]) - 1.0) < 1e-5
    assert abs(float(returns[0]) - 0.5) < 1e-5


def _one_env(seed: int):
    return LegalActionGuard(UnionArenaSingleDeckEnv(
        opponent="rule", representation="entity", randomize_first=False,
        randomize_seat=False, max_steps=40, timeout_s=60, seed_base=seed,
    ))


def test_zero_step_actor_value_and_reload():
    schema = schema_from_node(REPO)
    last = None
    try:
        for index, (kind, line) in enumerate((("B", 1), ("C", 1))):
            env = _one_env(579850 + index)
            last = env
            path = bc_path(kind, line)
            assert sha256(path) == BC_SHA256[f"{kind}-line-{line}"]
            blob = load_bc(path)
            reference = make_policy(kind, schema, int(blob["seed"]))
            reference.load_state_dict(blob["state"])
            model = MaskablePPO(
                type(reference), env, policy_kwargs={
                    "schema": schema,
                    "backbone": "mlp" if kind == "B" else "transformer",
                },
                n_steps=8, batch_size=8, n_epochs=1, learning_rate=1e-4,
                gamma=0.995, gae_lambda=0.95, clip_range=0.2, ent_coef=0.01,
                vf_coef=0.5, seed=194499, verbose=0, device="cpu",
            )
            for name, param in model.policy.named_parameters():
                if "value" in name:
                    param.requires_grad_(False)
            install_bc(model.policy, blob["state"])
            check = value_is_trained(model.policy)
            assert check["requires_grad"] and check["in_optimizer"]
            reset = model.env.reset()
            obs = np.asarray(reset[0] if isinstance(reset, tuple) else reset)[0]
            mask = np.asarray(model.env.env_method("action_masks")[0])
            assert mask.shape == (3815,) and int(mask.sum()) > 0
            current = actor_view(model.policy, obs, mask)
            original = actor_view(reference, obs, mask)
            assert views_match(current, original)
            held = REPO / "training/gym-maskable/runs/phase2-round4/probe-test.zip"
            held.parent.mkdir(parents=True, exist_ok=True)
            model.save(str(held))
            loaded = MaskablePPO.load(str(held), device="cpu")
            assert views_match(current, actor_view(loaded.policy, obs, mask))
            held.unlink()
            del loaded
            model.env.close()
            del model
            last = None
        env = _one_env(579852)
        last = env
        env.reset()
        illegal = int(np.flatnonzero(~env.action_masks())[0])
        try:
            env.step(illegal)
            raise AssertionError("a masked action became a transition")
        except TrainingAbort as error:
            assert error.reason == "illegal"
            diagnostic = Path(error.path)
            if diagnostic.exists():
                diagnostic.unlink()
        base = env.env
        base._view = {"endReason": "normal", "winner": base.seat}
        assert base._reward() == 1.0 and base._terminated() and not base._truncated()
        base._view = {"endReason": "normal", "winner": 1 - base.seat}
        assert base._reward() == -1.0
        base._view = {"endReason": "step_cap", "winner": None}
        assert base._reward() == 0.0 and base._truncated() and not base._terminated()
        try:
            base._require_clean({"fault": True, "endReason": "engine_error", "error": "test"})
            raise AssertionError("an engine fault became a transition")
        except TrainingAbort as error:
            assert error.reason == "engine_error"
            diagnostic = Path(error.path)
            if diagnostic.exists():
                diagnostic.unlink()
    finally:
        if last is not None:
            last.close()


if __name__ == "__main__":
    test_block_tally_splits_assign_and_pass()
    test_round3_block_rate_is_unrecorded()
    test_faults_are_excluded_and_gae_uses_the_return()
    test_zero_step_actor_value_and_reload()
    print("phase2 ppo correctness ok")

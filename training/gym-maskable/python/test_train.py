"""Small MaskablePPO learn() on a real SubprocVecEnv.

This is the training smoke test. It is not the 32,768-step run.
"""

from __future__ import annotations

import os
import sys
from pathlib import Path

import numpy as np
import torch

PYTHON = Path(__file__).resolve().parent
os.environ["PYTHONPATH"] = str(PYTHON) + os.pathsep + os.environ.get("PYTHONPATH", "")
sys.path.insert(0, str(PYTHON))

from gym_union_arena import LegalActionGuard, TrainingAbort, UnionArenaSingleDeckEnv
from sb3_contrib import MaskablePPO
from stable_baselines3.common.vec_env import SubprocVecEnv


def make_env(seed_base, max_steps, debug=False):
    def _init():
        return LegalActionGuard(UnionArenaSingleDeckEnv(
            opponent="rule", randomize_first=False, max_steps=max_steps,
            seed_base=seed_base, debug=debug, timeout_s=60,
        ))
    return _init


def test_envs_are_independent():
    envs = SubprocVecEnv(
        [make_env(194500, 40, debug=True), make_env(194520, 40, debug=True)],
        start_method="spawn",
    )
    try:
        envs.reset()
        left, right = envs.reset_infos
        assert left["digest"] != right["digest"]
        assert left["match_seed"] != right["match_seed"]
        assert left["fault"] is False and right["fault"] is False
    finally:
        envs.close()


def test_short_episode_truncates_and_a_full_game_can_finish():
    env = UnionArenaSingleDeckEnv(opponent="rule", randomize_first=False, max_steps=3)
    env.reset(options={"match_seed": 194540, "first": 0, "seat": 0, "policy_seed": 1})
    done = False
    for _ in range(6):
        action = int(np.flatnonzero(env.action_masks())[0])
        _obs, reward, terminated, truncated, info = env.step(action)
        if terminated or truncated:
            done = True
            assert reward == 0.0
            assert terminated is False
            assert truncated is True
            assert info["end_reason"] == "step_cap"
            assert not env.action_masks().any()
            break
    env.close()
    assert done

    env = UnionArenaSingleDeckEnv(opponent="rule", randomize_first=False, max_steps=600, timeout_s=30)
    obs, info = env.reset(options={"match_seed": 194560, "first": 0, "seat": 0, "policy_seed": 2})
    assert info["end_reason"] is None
    finished = None
    for _ in range(400):
        action = int(np.flatnonzero(env.action_masks())[0])
        obs, reward, terminated, truncated, info = env.step(action)
        assert np.isfinite(obs).all()
        if terminated or truncated:
            finished = (terminated, truncated, reward, info["end_reason"])
            break
    env.close()
    assert finished is not None, "game did not end"
    terminated, truncated, reward, reason = finished
    assert reason in ("normal", "step_cap", "repeated_position")
    if reason == "normal":
        assert terminated is True and truncated is False
        assert reward in (1.0, -1.0)
    else:
        assert truncated is True and reward == 0.0


def test_illegal_action_aborts():
    env = UnionArenaSingleDeckEnv(opponent="rule", randomize_first=False, debug=True)
    _obs, before = env.reset(options={"match_seed": 194580, "first": 0, "seat": 0, "policy_seed": 3})
    illegal = int(np.flatnonzero(~env.action_masks())[0])
    try:
        env.step(illegal)
    except TrainingAbort as error:
        assert error.reason == "illegal"
        assert Path(error.path).is_file()
    else:
        raise AssertionError("illegal action became a sample")
    assert env._view.get("digest") == before["digest"]
    env.close()


def test_one_rollout_updates_weights():
    n_envs = int(os.environ.get("UA_SMOKE_ENVS", "2"))
    n_steps = int(os.environ.get("UA_SMOKE_STEPS", "32"))
    envs = SubprocVecEnv(
        [make_env(194600 + rank * 20, 30) for rank in range(n_envs)],
        start_method="spawn",
    )
    try:
        model = MaskablePPO(
            "MlpPolicy", envs, n_steps=n_steps, batch_size=n_steps,
            learning_rate=1e-4, gamma=0.995, gae_lambda=0.95, clip_range=0.2,
            n_epochs=2, ent_coef=0.01, target_kl=0.02, seed=194601, verbose=0,
        )
        before = [p.detach().clone() for p in model.policy.parameters()]
        model.learn(total_timesteps=n_envs * n_steps, progress_bar=False)
        changed = False
        for old, new in zip(before, model.policy.parameters()):
            if not torch.equal(old, new.detach()):
                changed = True
            assert torch.isfinite(new.detach()).all()
        assert changed, "weights did not move"
        values = model.rollout_buffer.values
        assert values is not None and np.isfinite(values).all()
        obs = torch.as_tensor(envs.reset()[0]).unsqueeze(0)
        predicted = model.policy.predict_values(obs)
        assert torch.isfinite(predicted).all()
        model.policy.optimizer.zero_grad(set_to_none=True)
        predicted.sum().backward()
        saw_grad = False
        for parameter in model.policy.parameters():
            if parameter.grad is None:
                continue
            saw_grad = True
            assert torch.isfinite(parameter.grad).all()
        assert saw_grad
        logged = model.logger.name_to_value
        for key in ("train/policy_gradient_loss", "train/value_loss", "train/entropy_loss",
                    "train/approx_kl", "train/clip_fraction"):
            assert key in logged, key
            assert np.isfinite(logged[key])
        used = envs.get_attr("seeds_used")
        assert any(len(seeds) > 1 for seeds in used), used
        flat = [seed for seeds in used for seed in seeds]
        assert len(flat) == len(set(flat))
        path = Path("/tmp/ua-smoke-maskable.zip")
        model.save(path)
        obs = envs.reset()
        masks = np.vstack(envs.env_method("action_masks"))
        first, _ = model.predict(obs, action_masks=masks, deterministic=True)
        loaded = MaskablePPO.load(path)
        second, _ = loaded.predict(obs, action_masks=masks, deterministic=True)
        assert np.array_equal(first, second)
        assert masks[np.arange(n_envs), first].all()
    finally:
        envs.close()


def test_subproc_frozen_opponent_is_not_updated():
    endpoint = PYTHON.parents[2] / "training" / "gym-maskable" / "runs" / "round2" / "step-32768.zip"

    def make(seed):
        def _init():
            return LegalActionGuard(UnionArenaSingleDeckEnv(
                opponent="rule", opponent_model=str(endpoint), randomize_first=False,
                max_steps=40, seed_base=seed, timeout_s=60,
            ))
        return _init

    envs = SubprocVecEnv([make(194730), make(194750)], start_method="spawn")
    try:
        envs.reset()
        model = MaskablePPO(
            "MlpPolicy", envs, n_steps=8, batch_size=8, learning_rate=1e-4,
            gamma=0.995, n_epochs=1, seed=194731, verbose=0,
        )
        start = [parameter.detach().clone() for parameter in model.policy.parameters()]
        model.learn(total_timesteps=16, progress_bar=False)
        moved = any(
            not torch.equal(old, new.detach())
            for old, new in zip(start, model.policy.parameters())
        )
        assert moved, "learner weights did not move"
        after = envs.env_method("opponent_report")
        prints = [row["fingerprint"] for row in after]
        assert all(row["unchanged"] is True for row in after)
        assert len(set(prints)) == 1
        assert all(isinstance(item, str) and len(item) == 64 for item in prints)
        assert all(row["decisions"] > 0 for row in after)
    finally:
        envs.close()


if __name__ == "__main__":
    test_envs_are_independent()
    test_short_episode_truncates_and_a_full_game_can_finish()
    test_illegal_action_aborts()
    test_one_rollout_updates_weights()
    test_subproc_frozen_opponent_is_not_updated()
    print("train smoke passed")

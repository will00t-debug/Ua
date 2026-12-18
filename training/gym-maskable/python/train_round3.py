"""Two fresh MaskablePPO lines. Round 2's checkpoints are not loaded or overwritten.

Same architecture, observation, mask, reward and hyperparameters as round 2.
Each line has its own initialization seed and its own match-seed block.
"""

from __future__ import annotations

import json
import os
import sys
import time
from pathlib import Path

import torch
from sb3_contrib import MaskablePPO

PYTHON = Path(__file__).resolve().parent
REPO = PYTHON.parents[2]
os.environ["PYTHONPATH"] = str(PYTHON) + os.pathsep + os.environ.get("PYTHONPATH", "")
sys.path.insert(0, str(PYTHON))
os.chdir(REPO)

from train_round2 import (  # noqa: E402
    HYPER, N_ENVS, Trace, build, losses, open_envs, plain, resources, sha256, write_json,
)

FROZEN_ENDPOINT = REPO / "training" / "gym-maskable" / "runs" / "round2" / "step-32768.zip"
FROZEN_HASH = "bab947bdeec16e52b2172bee195614b9334495b9120fe75dd72e2f7e3e0a3c2f"
OBS_DIM = 4982
ACTION_DIM = 3815
ROLLOUTS = 4
SPAN = 5000
LINES = {
    2: {"algo_seed": 194481, "match_base": 240000},
    3: {"algo_seed": 194482, "match_base": 260000},
}


def assert_round2_frozen() -> None:
    digest = sha256(FROZEN_ENDPOINT)
    if digest != FROZEN_HASH:
        raise SystemExit("round 2 endpoint hash changed: " + digest)


def train_line(line: int) -> None:
    assert_round2_frozen()
    spec_line = LINES[line]
    out = REPO / "training" / "gym-maskable" / "runs" / "round3" / f"line-{line}"
    if out.resolve().is_relative_to((REPO / "training" / "gym-maskable" / "runs" / "round2").resolve()):
        raise SystemExit("refusing to write inside the frozen round 2 directory")
    out.mkdir(parents=True, exist_ok=True)
    envs = open_envs(spec_line["match_base"], SPAN)
    trace = Trace()
    started = time.perf_counter()
    before = resources(envs)
    per_rollout = []
    try:
        obs_dim = int(envs.observation_space.shape[0])
        action_dim = int(envs.action_space.n)
        if obs_dim != OBS_DIM or action_dim != ACTION_DIM:
            raise SystemExit(f"dimensions moved: {obs_dim} {action_dim}")
        if HYPER != {
            "learning_rate": 1e-4, "n_steps": 2048, "batch_size": 1024,
            "gamma": 0.995, "gae_lambda": 0.95, "clip_range": 0.2,
            "n_epochs": 4, "ent_coef": 0.01, "target_kl": 0.02,
        }:
            raise SystemExit("hyperparameters are no longer the round 2 freeze")
        model = build(envs, spec_line["algo_seed"])
        frozen = MaskablePPO.load(FROZEN_ENDPOINT)
        fresh = list(model.policy.parameters())
        previous = list(frozen.policy.parameters())
        same = len(fresh) == len(previous) and all(
            torch.equal(left.detach().cpu(), right.detach().cpu())
            for left, right in zip(fresh, previous)
        )
        del frozen
        if same:
            raise SystemExit("new line copied the round 2 weights")
        config = {
            "line": line,
            "obs_dim": obs_dim,
            "action_dim": action_dim,
            "hyper": HYPER,
            "n_envs": N_ENVS,
            "algo_seed": spec_line["algo_seed"],
            "opponent": "rule",
            "reward": "terminal +1/-1",
            "init": "random",
            "copied_round2_weights": False,
            "match_seed_base": spec_line["match_base"],
            "match_seed_span": SPAN,
            "rollouts": ROLLOUTS,
            "frozen_round2_sha256": FROZEN_HASH,
        }
        write_json(out / "config.json", config)
        path = out / "step-0.zip"
        model.save(path)
        checkpoints = [{"steps": 0, "sha256": sha256(path), "file": path.name}]
        rollout_steps = HYPER["n_steps"] * N_ENVS
        for index in range(ROLLOUTS):
            tick = time.perf_counter()
            model.learn(
                total_timesteps=rollout_steps, reset_num_timesteps=False,
                callback=trace, progress_bar=False,
            )
            row = losses(model)
            if "train/policy_gradient_loss" not in row:
                raise RuntimeError("missing policy loss")
            row["rollout"] = index + 1
            row["wall_s"] = round(time.perf_counter() - tick, 3)
            row["timesteps"] = int(model.num_timesteps)
            per_rollout.append(row)
            path = out / f"step-{int(model.num_timesteps)}.zip"
            model.save(path)
            checkpoints.append({"steps": int(model.num_timesteps), "sha256": sha256(path), "file": path.name})
            print(json.dumps(plain(row)), flush=True)
        if int(model.num_timesteps) != rollout_steps * ROLLOUTS:
            raise SystemExit("stopped before 32768 steps")
        seeds = envs.get_attr("seeds_used")
        flat = [seed for block in seeds for seed in block]
        if len(flat) != len(set(flat)):
            raise SystemExit("a match seed was reused inside the line")
        if any(196000 <= seed <= 196031 for seed in flat):
            raise SystemExit("training used a round 2 evaluation seed")
        after = resources(envs)
        wall = time.perf_counter() - started
        snap = trace.snapshot()
        share = snap["action_share"]
        snap["collapse_flags"] = {
            "mostly_pass": share.get("next", 0) >= 0.85,
            "no_attack": share.get("attack", 0) < 0.01,
            "no_play": share.get("play", 0) + share.get("raid", 0) < 0.01,
        }
        detail = snap["decisions_detail"]
        for name in ("raid", "event"):
            row = detail["by_type"].get(name, {"opportunities": 0, "chosen": 0, "take_when_legal": None})
            detail["by_type"][name] = row
        report = {
            "config": config,
            "checkpoints": checkpoints,
            "rollouts": per_rollout,
            "trace": snap,
            "seeds": seeds,
            "wall_s": round(wall, 3),
            "steps_per_s": round(int(model.num_timesteps) / wall, 3),
            "rss_mb": after["rss_mb"],
            "cpu_s": round((after["cpu_jiffies"] - before["cpu_jiffies"]) / 100, 3),
            "timesteps": int(model.num_timesteps),
        }
        write_json(out / "train.json", report)
        if sha256(FROZEN_ENDPOINT) != FROZEN_HASH:
            raise SystemExit("round 2 endpoint was modified during training")
    finally:
        envs.close()


def main():
    line = int(sys.argv[1])
    if line not in LINES:
        raise SystemExit("line must be 2 or 3")
    train_line(line)


if __name__ == "__main__":
    main()

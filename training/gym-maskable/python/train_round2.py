"""First MaskablePPO run for the white-sword mirror.

Frozen starting settings, not a tuned result. Terminal reward only.
The opponent is the fixed rule bot. No shaping, no imitation, no opponent pool.
"""

from __future__ import annotations

import hashlib
import json
import os
import sys
import time
from collections import Counter
from pathlib import Path

import numpy as np
import torch
from sb3_contrib import MaskablePPO
from stable_baselines3.common.callbacks import BaseCallback
from stable_baselines3.common.vec_env import SubprocVecEnv

PYTHON = Path(__file__).resolve().parent
REPO = PYTHON.parents[2]
os.environ["PYTHONPATH"] = str(PYTHON) + os.pathsep + os.environ.get("PYTHONPATH", "")
sys.path.insert(0, str(PYTHON))
os.chdir(REPO)

from gym_union_arena import LegalActionGuard, UnionArenaSingleDeckEnv
from gym_union_arena.monitor import DecisionTally

OUT = REPO / "training" / "gym-maskable" / "runs" / "round2"
HYPER = {
    "learning_rate": 1e-4,
    "n_steps": 2048,
    "batch_size": 1024,
    "gamma": 0.995,
    "gae_lambda": 0.95,
    "clip_range": 0.2,
    "n_epochs": 4,
    "ent_coef": 0.01,
    "target_kl": 0.02,
}
N_ENVS = 4
# One rollout is n_steps * n_envs. Four of those is the planned run.
PLANNED_ROLLOUTS = 4
ALGO_SEED = 194490
TIME_BASE = 210000
TIME_SPAN = 2000
FORMAL_BASE = 220000
FORMAL_SPAN = 5000
# A rollout slower than this locks a shorter whole-rollout count first.
SLOW_SECONDS = 12 * 60
VERY_SLOW_SECONDS = 20 * 60


def make_env(seed_base):
    def _init():
        return LegalActionGuard(UnionArenaSingleDeckEnv(
            opponent="rule", randomize_first=True, max_steps=600,
            seed_base=seed_base, timeout_s=60,
        ))
    return _init


def rss_kb(pid):
    try:
        for line in open(f"/proc/{pid}/status", encoding="utf-8"):
            if line.startswith("VmRSS:"):
                return int(line.split()[1])
    except OSError:
        return 0
    return 0


def cpu_jiffies(pid):
    try:
        fields = open(f"/proc/{pid}/stat", encoding="utf-8").read().split()
        return int(fields[13]) + int(fields[14])
    except OSError:
        return 0


class Trace(BaseCallback):
    def __init__(self):
        super().__init__()
        self.actions = Counter()
        self.decisions = Counter()
        self.lines = Counter()
        self.ends = Counter()
        self.wins = {"first": 0, "second": 0}
        self.losses = {"first": 0, "second": 0}
        self.finished = 0
        self.turns = []
        self.engine_steps = []
        self.gym_lengths = []
        self.tally = DecisionTally()
        self._gym = None

    def _on_training_start(self):
        if self._gym is None:
            self._gym = [0 for _ in range(self.training_env.num_envs)]

    def _on_step(self) -> bool:
        infos = self.locals.get("infos") or []
        for index, info in enumerate(infos):
            self._gym[index] += 1
            self.tally.add(info)
            kind = info.get("learner_choice") or ""
            if kind:
                self.actions[kind] += 1
            line = info.get("learner_line") or ""
            if line:
                self.lines[line] += 1
            decision = info.get("learner_decision") or ""
            if decision:
                self.decisions[decision] += 1
            reason = info.get("end_reason")
            if not reason:
                continue
            self.ends[reason] += 1
            self.gym_lengths.append(self._gym[index])
            self._gym[index] = 0
            # engine_total is every engine action in the episode, not the last command.
            self.engine_steps.append(int(info.get("engine_total") or info.get("steps") or 0))
            if info.get("turn") is not None:
                self.turns.append(int(info["turn"]))
            if reason != "normal":
                continue
            self.finished += 1
            won = info.get("winner") == info.get("seat")
            side = "first" if info.get("first") == info.get("seat") else "second"
            if won:
                self.wins[side] += 1
            else:
                self.losses[side] += 1
        return True

    def snapshot(self):
        total = sum(self.actions.values()) or 1
        return {
            "actions": dict(self.actions),
            "action_share": {key: round(value / total, 4) for key, value in self.actions.items()},
            "lines": dict(self.lines),
            "decisions": dict(self.decisions),
            "ends": dict(self.ends),
            "finished_games": self.finished,
            "wins": dict(self.wins),
            "losses": dict(self.losses),
            "mean_turn": round(float(np.mean(self.turns)), 3) if self.turns else None,
            "mean_engine_steps": round(float(np.mean(self.engine_steps)), 3) if self.engine_steps else None,
            "mean_gym_steps": round(float(np.mean(self.gym_lengths)), 3) if self.gym_lengths else None,
            "decisions_detail": self.tally.snapshot(),
        }


def resources(envs):
    pids = [os.getpid()]
    pids.extend(process.pid for process in getattr(envs, "processes", []) if process.pid)
    try:
        pids.extend(int(pid) for pid in envs.get_attr("node_pid"))
    except Exception:
        pass
    return {
        "rss_mb": round(sum(rss_kb(pid) for pid in pids) / 1024, 1),
        "cpu_jiffies": sum(cpu_jiffies(pid) for pid in pids),
    }


def plain(value):
    if isinstance(value, dict):
        return {key: plain(item) for key, item in value.items()}
    if isinstance(value, (list, tuple)):
        return [plain(item) for item in value]
    if isinstance(value, (np.floating, np.integer)):
        return value.item()
    if isinstance(value, np.ndarray):
        return value.tolist()
    return value


def write_json(path: Path, payload) -> None:
    path.write_text(json.dumps(plain(payload), indent=2), encoding="utf-8")


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1 << 20), b""):
            digest.update(chunk)
    return digest.hexdigest()


def build(envs, algo_seed=ALGO_SEED):
    return MaskablePPO("MlpPolicy", envs, seed=algo_seed, verbose=0, **HYPER)


def losses(model):
    logged = model.logger.name_to_value
    keys = (
        "train/policy_gradient_loss", "train/value_loss", "train/entropy_loss",
        "train/approx_kl", "train/clip_fraction", "train/explained_variance",
        "train/loss",
    )
    found = {key: float(logged[key]) for key in keys if key in logged}
    for value in found.values():
        if not np.isfinite(value):
            raise RuntimeError("non-finite training loss")
    return found


def open_envs(base, span):
    return SubprocVecEnv(
        [make_env(base + rank * span) for rank in range(N_ENVS)],
        start_method="spawn",
    )


def time_one_rollout():
    envs = open_envs(TIME_BASE, TIME_SPAN)
    started = time.perf_counter()
    before = resources(envs)
    try:
        model = build(envs)
        rollout = HYPER["n_steps"] * N_ENVS
        model.learn(total_timesteps=rollout, progress_bar=False)
        wall = time.perf_counter() - started
        after = resources(envs)
        finite = losses(model)
    finally:
        envs.close()
    return {
        "rollout_steps": HYPER["n_steps"] * N_ENVS,
        "wall_s": round(wall, 3),
        "steps_per_s": round((HYPER["n_steps"] * N_ENVS) / wall, 3),
        "rss_mb": after["rss_mb"],
        "cpu_s": round((after["cpu_jiffies"] - before["cpu_jiffies"]) / 100, 3),
        "losses": finite,
    }


def lock_rollouts(seconds):
    if seconds > VERY_SLOW_SECONDS:
        return 1
    if seconds > SLOW_SECONDS:
        return 2
    return PLANNED_ROLLOUTS


def train(rollouts, timing):
    OUT.mkdir(parents=True, exist_ok=True)
    envs = open_envs(FORMAL_BASE, FORMAL_SPAN)
    trace = Trace()
    started = time.perf_counter()
    before = resources(envs)
    per_rollout = []
    try:
        model = build(envs)
        spec = {
            "obs_dim": int(np.prod(envs.observation_space.shape)),
            "action_dim": int(envs.action_space.n),
            "hyper": HYPER,
            "n_envs": N_ENVS,
            "algo_seed": ALGO_SEED,
            "opponent": "rule",
            "reward": "terminal +1/-1",
            "init": "random",
            "match_seed_base": FORMAL_BASE,
            "match_seed_span": FORMAL_SPAN,
            "planned_rollouts": rollouts,
            "timing": timing,
        }
        write_json(OUT / "config.json", spec)
        path = OUT / "step-0.zip"
        model.save(path)
        checkpoints = [{"steps": 0, "sha256": sha256(path), "file": path.name}]
        rollout_steps = HYPER["n_steps"] * N_ENVS
        for index in range(rollouts):
            tick = time.perf_counter()
            model.learn(total_timesteps=rollout_steps, reset_num_timesteps=False, callback=trace, progress_bar=False)
            row = losses(model)
            if "train/policy_gradient_loss" not in row:
                raise RuntimeError("missing policy loss")
            row["rollout"] = index + 1
            row["wall_s"] = round(time.perf_counter() - tick, 3)
            row["timesteps"] = int(model.num_timesteps)
            per_rollout.append(row)
            path = OUT / f"step-{int(model.num_timesteps)}.zip"
            model.save(path)
            checkpoints.append({"steps": int(model.num_timesteps), "sha256": sha256(path), "file": path.name})
            print(json.dumps(row), flush=True)
        seeds = envs.get_attr("seeds_used")
        after = resources(envs)
        wall = time.perf_counter() - started
        snap = trace.snapshot()
        share = snap["action_share"]
        snap["collapse_flags"] = {
            "mostly_pass": share.get("next", 0) >= 0.85,
            "no_attack": share.get("attack", 0) < 0.01,
            "no_play": share.get("play", 0) + share.get("raid", 0) < 0.01,
        }
        report = {
            "config": spec,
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
        write_json(OUT / "train.json", report)
        return report
    finally:
        envs.close()


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    print("timing one rollout", flush=True)
    timing = time_one_rollout()
    rollouts = lock_rollouts(timing["wall_s"])
    timing["locked_rollouts"] = rollouts
    print(json.dumps(plain(timing)), flush=True)
    write_json(OUT / "timing.json", timing)
    train(rollouts, timing)


if __name__ == "__main__":
    main()

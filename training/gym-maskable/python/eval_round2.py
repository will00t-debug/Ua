"""Paired evaluation of the untrained checkpoint and the run's endpoint.

Seeds 196000-196031 are not used by the smoke test or the training run.
Each seed is played in all four seat and first-player combinations.
Inference is deterministic and always receives the action mask.
"""

from __future__ import annotations

import json
import math
import os
import sys
from pathlib import Path

import numpy as np
from sb3_contrib import MaskablePPO

PYTHON = Path(__file__).resolve().parent
REPO = PYTHON.parents[2]
os.environ["PYTHONPATH"] = str(PYTHON) + os.pathsep + os.environ.get("PYTHONPATH", "")
sys.path.insert(0, str(PYTHON))
os.chdir(REPO)

from gym_union_arena import UnionArenaSingleDeckEnv

OUT = REPO / "training" / "gym-maskable" / "runs" / "round2"
SEEDS = list(range(196000, 196032))
CELLS = ((0, 0), (0, 1), (1, 0), (1, 1))
OPPONENTS = ("rule", "frozen-a")
T_31 = 2.039513


def play(env, model, seed, seat, first):
    obs, _info = env.reset(options={
        "match_seed": seed, "seat": seat, "first": first,
        "policy_seed": (seed ^ 0xA5A5A5A5) & 0xFFFFFFFF,
    })
    steps = 0
    while True:
        mask = env.action_masks()
        action, _state = model.predict(obs, action_masks=mask, deterministic=True)
        action = int(action)
        if not bool(mask[action]):
            raise RuntimeError(f"illegal deterministic action {action}")
        obs, reward, terminated, truncated, info = env.step(action)
        steps += 1
        if not (terminated or truncated):
            continue
        return {
            "seed": seed, "seat": seat, "first": first,
            "reward": float(reward), "reason": info.get("end_reason"),
            "winner": info.get("winner"), "turn": info.get("turn"),
            "gym_steps": steps, "engine_steps": info.get("steps"),
        }


def ci(values):
    n = len(values)
    if n < 2:
        return {"n": n, "mean": None, "low": None, "high": None}
    mean = float(np.mean(values))
    se = float(np.std(values, ddof=1) / math.sqrt(n))
    return {"n": n, "mean": round(mean, 4), "low": round(mean - T_31 * se, 4),
            "high": round(mean + T_31 * se, 4)}


def summarize(rows, other):
    by_key = {(row["seed"], row["seat"], row["first"]): row for row in other}
    deltas = []
    used = 0
    dropped = 0
    for row in rows:
        pair = by_key.get((row["seed"], row["seat"], row["first"]))
        if pair is None or row["reason"] != "normal" or pair["reason"] != "normal":
            dropped += 1
            continue
        used += 1
        deltas.append((row["seed"], row["reward"] - pair["reward"]))
    per_seed = {}
    for seed, delta in deltas:
        per_seed.setdefault(seed, []).append(delta)
    seed_means = [float(np.mean(values)) for values in per_seed.values()]
    finished = [row for row in rows if row["reason"] == "normal"]
    wins = sum(1 for row in finished if row["reward"] > 0)
    return {
        "games": len(rows),
        "finished": len(finished),
        "wins": wins,
        "win_rate": round(wins / len(finished), 4) if finished else None,
        "paired_cells": used,
        "unpaired_cells": dropped,
        "seed_paired_difference": ci(seed_means),
        "ends": dict(__import__("collections").Counter(row["reason"] for row in rows)),
    }


def main():
    train = json.loads((OUT / "train.json").read_text(encoding="utf-8"))
    steps = [item["steps"] for item in train["checkpoints"]]
    endpoint = max(steps)
    start = MaskablePPO.load(OUT / "step-0.zip")
    final = MaskablePPO.load(OUT / f"step-{endpoint}.zip")
    games = []
    for opponent in OPPONENTS:
        env = UnionArenaSingleDeckEnv(
            opponent=opponent, randomize_first=False, max_steps=600, timeout_s=60,
        )
        try:
            for seed in SEEDS:
                for seat, first in CELLS:
                    for name, model in (("step-0", start), (f"step-{endpoint}", final)):
                        row = play(env, model, seed, seat, first)
                        row["opponent"] = opponent
                        row["model"] = name
                        games.append(row)
                        print(json.dumps(row), flush=True)
        finally:
            env.close()
    summary = {}
    for opponent in OPPONENTS:
        summary[opponent] = {}
        for name in ("step-0", f"step-{endpoint}"):
            rows = [row for row in games if row["opponent"] == opponent and row["model"] == name]
            other_name = f"step-{endpoint}" if name == "step-0" else "step-0"
            other = [row for row in games if row["opponent"] == opponent and row["model"] == other_name]
            # Difference is this model minus the other, so the endpoint block is trained minus untrained.
            summary[opponent][name] = summarize(rows, other)
    report = {
        "seeds": SEEDS,
        "cells": [list(cell) for cell in CELLS],
        "endpoint": endpoint,
        "summary": summary,
        "games": games,
    }
    (OUT / "eval.json").write_text(json.dumps(report), encoding="utf-8")
    print(json.dumps(summary, indent=2), flush=True)


if __name__ == "__main__":
    main()

"""Parallel, offline replication of the white-sword comparison from #669.

Reuse GymSession, its actor view and legal masks, and the two unmodified
MaskablePPO policies. Keep all output outside earlier experiments.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import multiprocessing as mp
import os
import platform
import subprocess
import time
from concurrent.futures import ProcessPoolExecutor
from itertools import product
from pathlib import Path

import numpy as np
import torch
from sb3_contrib import MaskablePPO

from gym_union_arena.env import UnionArenaSingleDeckEnv

ROOT = Path(__file__).resolve().parents[3]
GYM = ROOT / "training/gym-maskable"
LOCK = GYM / "runs/phase2-c1-continue2-v2/lock.json"
LOCK_DIGEST = "5f74d6f9375aaaef00b7a7309eac47e655dd2cc1e6278d3c1f551b5aff313299"
NAMES = ("start", "continue-2", "mirror")


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def check_plan():
    if sha(LOCK) != LOCK_DIGEST:
        raise ValueError("Unexpected plan")
    plan = json.loads(LOCK.read_text())
    for key, path in (("engine_blob", ROOT / "dist/universal-v2/engine.mjs"),
                      ("session_blob", GYM / "session.mjs")):
        data = path.read_bytes()
        if hashlib.sha1(f"blob {len(data)}\0".encode() + data).hexdigest() != plan["engine"][key]:
            raise ValueError(f"Unexpected engine file {path.name}")
    files = {ROOT / plan[k]["path"]: plan[k]["sha256"] for k in ("start", "candidate")}
    files[ROOT / "training/white-sword-ai/weights/v2-capped.json"] = plan["opponent_sha256"]
    for path, expected in files.items():
        if sha(path) != expected:
            raise ValueError(f"Unexpected weight {path.name}")
    return plan


def init_worker():
    global env, policies
    torch.set_num_threads(1)
    plan = check_plan()
    policies = {}
    for name, spec in (("start", "start"), ("continue-2", "candidate")):
        policy = MaskablePPO.load(str(ROOT / plan[spec]["path"]), device="cpu").policy
        policy.set_training_mode(False)
        policies[name] = policy
    env = UnionArenaSingleDeckEnv(
        opponent="official-v2", coverage=True, randomize_first=False,
        max_steps=600, timeout_s=180, debug=True, representation="entity", entity_version=3)
    from multiprocessing.util import Finalize
    Finalize(None, env.close, exitpriority=10)


@torch.no_grad()
def decide(policy, obs, mask):
    dist = policy.get_distribution(torch.as_tensor(obs, dtype=torch.float32).unsqueeze(0),
                                   torch.as_tensor(mask, dtype=torch.bool).unsqueeze(0))
    return int(dist.get_actions(deterministic=True).item())


def one_game(task):
    name, seed, seat, first = task
    t0 = time.monotonic()
    obs, info = env.reset(options={"match_seed": seed, "seat": seat, "first": first,
                                   "policy_seed": (seed ^ 0xA5A5A5A5) & 0xFFFFFFFF})
    opening = info["digest"]
    trajectory = hashlib.sha256()
    decisions = 0
    while True:
        mask = env.action_masks()
        if info["actor"] != seat or not mask.any():
            raise RuntimeError(f"Bad seat or mask {task}")
        index = (env.advise("official-v2") if name == "mirror"
                 else decide(policies[name], obs, mask))
        if not 0 <= index < len(mask) or not mask[index]:
            raise RuntimeError(f"Illegal action {task}")
        trajectory.update(f'{info["digest"]}/{index}\n'.encode())
        decisions += 1
        obs, reward, ended, truncated, info = env.step(index)
        if ended or truncated:
            break
    winner = info["winner"]
    if truncated or info["fault"] or info["end_reason"] != "normal" or winner not in (0, 1):
        raise RuntimeError(f'Unfinished match {task}: {info["end_reason"]}')
    if reward != (1 if winner == seat else -1):
        raise RuntimeError(f"Wrong reward {task}")
    return dict(model=name, seed=seed, seat=seat, first=first, winner=winner,
                reason="normal", decisions=decisions, steps=info["steps"],
                opening=opening, final=info["digest"], actions=trajectory.hexdigest(),
                seconds=round(time.monotonic() - t0, 4))


def schedule(seeds):
    return [(m, seed, seat, first) for seed, (seat, first), m in
            product(seeds, product(range(2), repeat=2), NAMES)]


def run(pool, tasks, path, limit):
    start = time.monotonic()
    with path.open("x") as stream:
        for n, row in enumerate(pool.map(one_game, tasks, chunksize=1), 1):
            print(json.dumps(row, separators=(",", ":")), file=stream, flush=True)
            if n % 12 == 0:
                print(f"{n}/{len(tasks)} in {time.monotonic()-start:.1f} s", flush=True)
            if time.monotonic() - start > limit:
                raise TimeoutError("Evaluation budget exceeded")
    return time.monotonic() - start


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    parser.add_argument("--workers", type=int, default=min(os.cpu_count() or 1, 9))
    args = parser.parse_args()
    plan = check_plan()
    directory = args.output
    directory.mkdir(parents=True, exist_ok=False)
    clock = dict(workers=args.workers, python=platform.python_version(), torch=torch.__version__,
                 numpy=np.__version__, node=subprocess.check_output(["node", "-v"], text=True).strip(),
                 plan_sha256=LOCK_DIGEST, runner_sha256=sha(Path(__file__)))
    method = "fork" if "fork" in mp.get_all_start_methods() else "spawn"
    with ProcessPoolExecutor(max_workers=args.workers, initializer=init_worker,
                             mp_context=mp.get_context(method)) as pool:
        probe = schedule([plan["cost_seed"]])
        tasks = schedule(plan["eval_seeds"])
        clock["probe_s"] = run(pool, probe, directory/"probe.jsonl", plan["probe_wall_s"])
        clock["projection_s"] = clock["probe_s"] * len(tasks) / len(probe)
        (directory/"timing.json").write_text(json.dumps(clock, indent=2) + "\n")
        print(clock, flush=True)
        if clock["projection_s"] >= plan["formal_wall_s"]:
            raise TimeoutError("Parallel probe too slow")
        clock["elapsed_s"] = run(pool, tasks, directory/"games.jsonl", plan["formal_wall_s"])
    (directory/"timing.json").write_text(json.dumps(clock, indent=2) + "\n")


if __name__ == "__main__":
    main()

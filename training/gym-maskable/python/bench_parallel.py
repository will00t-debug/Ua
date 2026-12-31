"""Throughput for 1, 2 and 4 resident engines. Does not start 16 processes."""

import os
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
os.chdir(Path(__file__).resolve().parents[3])

from gym_union_arena import UnionArenaSingleDeckEnv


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


def run(width, gym_steps):
    envs = [
        UnionArenaSingleDeckEnv(opponent="rule", randomize_first=False, debug=False)
        for _ in range(width)
    ]
    # Each env draws from its own block. A finished episode takes the next
    # seed in that block, so two episodes never share a match seed.
    next_seed = [194200 + index * 50 for index in range(width)]
    for index, env in enumerate(envs):
        seed = next_seed[index]
        next_seed[index] += 1
        env.reset(seed=seed, options={
            "first": index % 2, "match_seed": seed, "policy_seed": 40 + index,
        })
    pids = [os.getpid(), *[env.proc.pid for env in envs]]
    cpu0 = sum(cpu_jiffies(pid) for pid in pids)
    wall0 = time.perf_counter()
    engine_steps = 0
    engine_ms = 0.0
    wire = 0
    games = 0
    normal_ends = 0
    truncations = 0
    gym_done = 0

    def one(env):
        nonlocal_holder = {}
        if env._done:
            index = envs.index(env)
            seed = next_seed[index]
            next_seed[index] += 1
            env.reset(seed=seed, options={
                "first": index % 2, "match_seed": seed, "policy_seed": 40 + index,
            })
            nonlocal_holder["reset"] = True
        mask = env.action_masks()
        action = int(np.flatnonzero(mask)[0])
        _obs, reward, terminated, truncated, info = env.step(action)
        nonlocal_holder.update(reward=reward, terminated=terminated, truncated=truncated, info=info)
        return nonlocal_holder

    with ThreadPoolExecutor(max_workers=width) as pool:
        while gym_done < gym_steps:
            rows = list(pool.map(one, envs))
            for row in rows:
                info = row["info"]
                engine_steps += int(info.get("engine_steps") or 0)
                engine_ms += float(info.get("engine_ms") or 0.0)
                wire += int(info.get("wire_bytes") or 0)
                gym_done += 1
                if info.get("fault"):
                    raise RuntimeError(info.get("error") or info.get("end_reason"))
                if row["terminated"]:
                    games += 1
                    normal_ends += 1
                elif row["truncated"]:
                    games += 1
                    truncations += 1
    wall = time.perf_counter() - wall0
    cpu1 = sum(cpu_jiffies(pid) for pid in pids)
    rss = sum(rss_kb(pid) for pid in pids)
    for env in envs:
        env.close()
    return {
        "envs": width,
        "gym_steps": gym_done,
        "engine_steps": engine_steps,
        "games_marked": games,
        "normal_ends": normal_ends,
        "truncations": truncations,
        "wall_s": round(wall, 3),
        "gym_steps_per_s": round(gym_done / wall, 2),
        "engine_steps_per_s": round(engine_steps / wall, 2),
        "engine_ms": round(engine_ms, 1),
        "engine_share": round(engine_ms / (wall * 1000) / width, 3),
        "wire_bytes": wire,
        "rss_mb": round(rss / 1024, 1),
        "cpu_s": round((cpu1 - cpu0) / 100, 3),
    }


if __name__ == "__main__":
    steps = int(sys.argv[1]) if len(sys.argv) > 1 else 48
    for width in (1, 2, 4):
        print(run(width, steps), flush=True)

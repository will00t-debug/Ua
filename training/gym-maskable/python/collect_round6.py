"""Collect official-v2 mirror decisions for behavior cloning.

The game count is locked from wall clock before the training set is written.
Probe winners are not recorded and are not used to choose the count.
"""

from __future__ import annotations

import json
import os
import shutil
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np

PYTHON = Path(__file__).resolve().parent
REPO = PYTHON.parents[2]
os.environ["PYTHONPATH"] = str(PYTHON) + os.pathsep + os.environ.get("PYTHONPATH", "")
sys.path.insert(0, str(PYTHON))
os.chdir(REPO)

from gym_union_arena import UnionArenaSingleDeckEnv
from train_round2 import sha256

ROUND6 = REPO / "training" / "gym-maskable" / "runs" / "round6"
PLAN_PATH = ROUND6 / "seed-plan.json"
LOCK = ROUND6 / "collect-lock.json"
RAW = ROUND6 / "raw"
DATA = ROUND6 / "data"
REQUIRED = ("play", "move", "attack", "raid", "event", "next", "chooseBlock", "chooseTrigger")


def plan():
    return json.loads(PLAN_PATH.read_text(encoding="utf-8"))


def check_v2(document):
    relative, expected = document["hashes"]["official-v2"]
    digest = sha256(REPO / relative)
    if digest != expected:
        raise SystemExit("official v2 hash changed")
    return digest


def wave(envs, tasks, store):
    def one(slot, task):
        seed, first = task
        file = str(RAW / f"game-{seed}.bin") if store else ""
        view = envs[slot].collect_mirror(seed, first, file=file, store=store, timeout=180)
        if view.get("fault") or view.get("endReason") != "normal":
            raise SystemExit(f"teacher game {seed} ended {view.get('endReason')} {view.get('error')}")
        count = int(view.get("decisionCount") or 0)
        if count < 1:
            raise SystemExit(f"teacher game {seed} had no decisions")
        return {"seed": seed, "first": first, "decisions": count, "types": view.get("types") or {}}

    rows = []
    for offset in range(0, len(tasks), len(envs)):
        group = tasks[offset:offset + len(envs)]
        with ThreadPoolExecutor(max_workers=len(group)) as pool:
            futures = [pool.submit(one, slot, task) for slot, task in enumerate(group)]
            for future in futures:
                rows.append(future.result())
    return rows


def open_envs():
    return [
        UnionArenaSingleDeckEnv(
            opponent="official-v2", randomize_first=False, max_steps=600, timeout_s=180,
        )
        for _ in range(4)
    ]


def lock_budget():
    if LOCK.is_file():
        raise SystemExit("collect lock already exists")
    document = plan()
    check_v2(document)
    probes = list(document["data"]["probe_seeds"])
    tasks = [(int(seed), int(seed) % 2) for seed in probes]
    RAW.mkdir(parents=True, exist_ok=True)
    envs = open_envs()
    started = time.perf_counter()
    try:
        wave(envs, tasks, store=False)
    finally:
        for env in envs:
            env.close()
    elapsed = time.perf_counter() - started
    per_wave = elapsed / max(1, len(tasks) / 4)
    projected = {}
    for count in (240, 120, 60):
        waves = count / 4
        projected[str(count)] = round(waves * per_wave / 60, 2)
    budget = float(document["data"]["budget_minutes"])
    chosen = 60
    for count in (240, 120, 60):
        if projected[str(count)] <= budget:
            chosen = count
            break
    if RAW.exists():
        shutil.rmtree(RAW)
    body = {
        "games": chosen,
        "seed_start": int(document["data"]["seed_start"]),
        "budget_minutes": budget,
        "projected_minutes": projected,
        "projection_exceeds_budget": projected[str(chosen)] > budget,
        "probe_seeds": probes,
        "probe_wall_s": round(elapsed, 3),
        "includes_winners": False,
        "locked_before_collection": True,
    }
    LOCK.write_text(json.dumps(body, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(body), flush=True)


def write_split(name, columns):
    """Keep each archive under GitHub's 100MB limit."""
    limit = 90_000_000
    count = len(columns["action"])
    parts = 1
    while True:
        paths = []
        step = (count + parts - 1) // parts
        for index in range(parts):
            start = index * step
            end = min(count, start + step)
            if start >= end:
                continue
            path = DATA / (f"{name}.npz" if parts == 1 else f"{name}-{index}.npz")
            piece = {key: value[start:end] for key, value in columns.items()}
            np.savez_compressed(path, **piece)
            paths.append(path)
        if all(path.stat().st_size <= limit for path in paths) or parts >= 8:
            if any(path.stat().st_size > 100_000_000 for path in paths):
                raise SystemExit(f"{name} archive exceeds 100MB")
            return paths
        for path in paths:
            path.unlink()
        parts *= 2


def pack(games):
    document = plan()
    count = len(games)
    if count % 6:
        raise SystemExit("game count does not divide into 4:1:1")
    train_n = count * 4 // 6
    val_n = count // 6
    groups = {"train": games[:train_n], "val": games[train_n:train_n + val_n], "test": games[train_n + val_n:]}
    DATA.mkdir(parents=True, exist_ok=True)
    manifest = {"games": count, "splits": {}, "v2": check_v2(document)}
    obs_dim = 4982
    action_dim = 3815
    width = obs_dim * 4 + action_dim + 4
    for name, group in groups.items():
        obs_rows = []
        mask_rows = []
        actions = []
        meta_rows = []
        for game in group:
            blob = np.fromfile(RAW / f"game-{game['seed']}.bin", dtype=np.uint8)
            if blob.size % width:
                raise SystemExit(f"record width mismatch for {game['seed']}")
            records = blob.reshape(-1, width)
            meta = json.loads((RAW / f"game-{game['seed']}.json").read_text(encoding="utf-8"))
            if len(meta["decisions"]) != records.shape[0]:
                raise SystemExit(f"meta length mismatch for {game['seed']}")
            if any(row["seed"] != game["seed"] for row in meta["decisions"]):
                raise SystemExit("a decision escaped its game")
            obs = np.frombuffer(records[:, :obs_dim * 4].tobytes(), dtype="<f4").reshape(-1, obs_dim)
            mask = records[:, obs_dim * 4:obs_dim * 4 + action_dim].astype(np.uint8)
            action = np.frombuffer(records[:, -4:].tobytes(), dtype="<i4")
            if np.any(mask[np.arange(len(action)), action] != 1):
                raise SystemExit("teacher action was outside its mask")
            obs_rows.append(obs)
            mask_rows.append(mask)
            actions.append(action)
            meta_rows.extend(meta["decisions"])
        obs = np.concatenate(obs_rows)
        mask = np.concatenate(mask_rows)
        action = np.concatenate(actions)
        columns = {
            "obs": obs, "mask": mask, "action": action,
            "seed": np.array([row["seed"] for row in meta_rows], dtype=np.int32),
            "actor": np.array([row["actor"] for row in meta_rows], dtype=np.int8),
            "first": np.array([row["first"] for row in meta_rows], dtype=np.int8),
            "early": np.array([row["early"] for row in meta_rows], dtype=np.int8),
            "legal": np.array([row["legalCount"] for row in meta_rows], dtype=np.int16),
            "green": np.array([row["green"] for row in meta_rows], dtype=np.float32),
            "ap": np.array([row["apReady"] for row in meta_rows], dtype=np.float32),
            "card_gen": np.array([row["cardGen"] for row in meta_rows], dtype=np.int8),
            "move_legal": np.array([row["moveLegal"] for row in meta_rows], dtype=np.uint8),
            "raid_legal": np.array([row["raidLegal"] for row in meta_rows], dtype=np.uint8),
            "event_legal": np.array([row["eventLegal"] for row in meta_rows], dtype=np.uint8),
            "type": np.array([row["type"] for row in meta_rows]),
            "mode": np.array([row["mode"] for row in meta_rows]),
            "line": np.array([row["line"] for row in meta_rows]),
            "card_id": np.array([row["cardId"] for row in meta_rows]),
        }
        paths = write_split(name, columns)
        manifest["splits"][name] = {
            "games": [row["seed"] for row in group],
            "decisions": int(len(action)),
            "files": [path.name for path in paths],
            "sha256": [sha256(path) for path in paths],
        }
    types = {}
    train_paths = sorted(DATA.glob("train.npz")) + sorted(DATA.glob("train-*.npz"))
    type_parts = []
    legal_parts = []
    for path in train_paths:
        with np.load(path, allow_pickle=False) as train:
            type_parts.append(np.array(train["type"]))
            legal_parts.append(np.array(train["legal"]))
    train_type = np.concatenate(type_parts)
    train_legal = np.concatenate(legal_parts)
    for kind in REQUIRED:
        types[kind] = int(np.sum(train_type == kind))
        if types[kind] == 0:
            raise SystemExit(f"training split has no {kind} decisions")
    voluntary = int(np.sum((train_type == "next") & (train_legal > 1)))
    if voluntary == 0:
        raise SystemExit("training split has no voluntary end")
    manifest["train_types"] = types
    manifest["train_voluntary_end"] = voluntary
    (DATA / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    shutil.rmtree(RAW)
    print(json.dumps({"games": count, "types": types, "voluntary": voluntary}, indent=2), flush=True)


def collect():
    if not LOCK.is_file():
        raise SystemExit("collect-lock.json is missing")
    document = plan()
    lock = json.loads(LOCK.read_text(encoding="utf-8"))
    count = int(lock["games"])
    start = int(lock["seed_start"])
    if count not in (240, 120, 60) or start != int(document["data"]["seed_start"]):
        raise SystemExit("refusing an unlocked collection")
    check_v2(document)
    if (DATA / "manifest.json").is_file():
        raise SystemExit("teacher data already exists")
    tasks = [(start + offset, (start + offset) % 2) for offset in range(count)]
    RAW.mkdir(parents=True, exist_ok=True)
    envs = open_envs()
    try:
        games = wave(envs, tasks, store=True)
    finally:
        for env in envs:
            env.close()
    games.sort(key=lambda row: row["seed"])
    if [row["seed"] for row in games] != [task[0] for task in tasks]:
        raise SystemExit("teacher games did not match the locked seeds")
    if check_v2(document) != sha256(REPO / document["hashes"]["official-v2"][0]):
        raise SystemExit("official v2 changed during collection")
    pack(games)


if __name__ == "__main__":
    if len(sys.argv) > 1 and sys.argv[1] == "--time":
        lock_budget()
    else:
        collect()

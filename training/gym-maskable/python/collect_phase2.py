"""Probe four official-v2 games, lock the budget, then rebuild seeds 500000-500239.

The 70 minute collection cap is the round-6 cap and is written down before the
probe wall clock is read. Probe games are not part of the training set.
"""

from __future__ import annotations

import json
import os
import shutil
import subprocess
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
import torch
from gymnasium import spaces
from sb3_contrib.common.maskable.policies import MaskableActorCriticPolicy
from torch import nn

PYTHON = Path(__file__).resolve().parent
REPO = PYTHON.parents[2]
os.environ["PYTHONPATH"] = str(PYTHON) + os.pathsep + os.environ.get("PYTHONPATH", "")
sys.path.insert(0, str(PYTHON))
os.chdir(REPO)

from gym_union_arena import UnionArenaSingleDeckEnv
from gym_union_arena.entity_policy import EntityCandidatePolicy
from gym_union_arena.paired_data import pack_entity_batch, read_pair, schema_from_node
from train_round2 import sha256

ROUND = REPO / "training" / "gym-maskable" / "runs" / "phase2-round2"
RAW = ROUND / "raw"
DATA = ROUND / "data"
LOCK = ROUND / "collect-lock.json"
PLAN = REPO / "training" / "gym-maskable" / "runs" / "round6" / "seed-plan.json"
OLD = REPO / "training" / "gym-maskable" / "runs" / "round6" / "data"
COLLECTION_BUDGET_MIN = 70.0
PROBE_SEEDS = [499900, 499901, 499902, 499903]
TRAIN_END = 500159
VAL_END = 500199
TEST_END = 500239


def plan():
    return json.loads(PLAN.read_text(encoding="utf-8"))


def check_v2(document):
    relative, expected = document["hashes"]["official-v2"]
    digest = sha256(REPO / relative)
    if digest != expected:
        raise SystemExit("official v2 hash changed")
    return digest


def rss_mb() -> float:
    own = 0
    for line in Path("/proc/self/status").read_text().splitlines():
        if line.startswith("VmRSS:"):
            own = int(line.split()[1])
    kids = subprocess.check_output(["ps", "-o", "rss=", "--ppid", str(os.getpid())], text=True)
    child = sum(int(item) for item in kids.split() if item.strip())
    return round((own + child) / 1024, 1)


def open_envs():
    return [
        UnionArenaSingleDeckEnv(
            opponent="official-v2", randomize_first=False, max_steps=600, timeout_s=180,
        )
        for _ in range(4)
    ]


def play_one(env, seed, first):
    file = str(RAW / f"game-{seed}.bin")
    view = env.collect_mirror(seed, first, file=file, store=True, paired=True, timeout=180)
    if view.get("fault") or view.get("endReason") != "normal":
        raise SystemExit(f"teacher game {seed} ended {view.get('endReason')} {view.get('error')}")
    return {"seed": int(seed), "first": int(first), "decisions": int(view["decisionCount"])}


def wave(envs, tasks):
    rows = []
    peak = rss_mb()
    for offset in range(0, len(tasks), len(envs)):
        group = tasks[offset:offset + len(envs)]
        with ThreadPoolExecutor(max_workers=len(group)) as pool:
            futures = [pool.submit(play_one, envs[slot], seed, first) for slot, (seed, first) in enumerate(group)]
            for future in futures:
                rows.append(future.result())
        peak = max(peak, rss_mb())
    return rows, peak


def parameter_counts(schema):
    flat = spaces.Box(low=-np.inf, high=np.inf, shape=(4982,), dtype=np.float32)
    action = spaces.Discrete(int(schema["actionDim"]))
    entity = spaces.Box(low=-np.inf, high=np.inf, shape=(int(schema["obsDim"]),), dtype=np.float32)
    models = {
        "A": MaskableActorCriticPolicy(
            flat, action, lambda _progress: 1e-4, net_arch=[64, 64], activation_fn=nn.Tanh,
        ),
        "B": EntityCandidatePolicy(
            entity, action, lambda _progress: 1e-4, schema=schema, backbone="mlp",
        ),
        "C": EntityCandidatePolicy(
            entity, action, lambda _progress: 1e-4, schema=schema, backbone="transformer",
        ),
    }
    report = {}
    for name, policy in models.items():
        actor = value = 0
        for label, param in policy.named_parameters():
            count = int(param.numel())
            if "value" in label:
                value += count
            else:
                actor += count
        report[name] = {"actor": actor, "value": value, "total": actor + value, "bc_updated": actor}
    return report


def time_batch(schema, table):
    count = min(256, len(table["action"]))
    pick = np.arange(count)
    obs = pack_entity_batch(table, pick, schema)
    mask = table["mask"][pick].astype(bool)
    action = table["action"][pick]
    space = spaces.Box(low=-np.inf, high=np.inf, shape=(int(schema["obsDim"]),), dtype=np.float32)
    policy = EntityCandidatePolicy(
        space, spaces.Discrete(int(schema["actionDim"])), lambda _progress: 1e-4,
        schema=schema, backbone="transformer",
    )
    parameters = [param for name, param in policy.named_parameters() if "value" not in name]
    opt = torch.optim.Adam(parameters, lr=0.001)
    obs_t = torch.as_tensor(obs, dtype=torch.float32)
    mask_t = torch.as_tensor(mask)
    action_t = torch.as_tensor(action, dtype=torch.int64)
    started = time.perf_counter()
    opt.zero_grad()
    loss = -policy.get_distribution(obs_t, mask_t).log_prob(action_t).mean()
    if not torch.isfinite(loss):
        raise SystemExit("probe batch loss was not finite")
    loss.backward()
    opt.step()
    return {
        "rows": int(count),
        "wall_s": round(time.perf_counter() - started, 4),
        "loss": round(float(loss.detach()), 6),
        "rss_mb": rss_mb(),
    }


def load_games(schema, games):
    tables = []
    for game in games:
        table = read_pair(RAW / f"game-{game['seed']}.pair", schema)
        meta = json.loads((RAW / f"game-{game['seed']}.json").read_text(encoding="utf-8"))
        if len(meta["decisions"]) != len(table["action"]):
            raise SystemExit(f"meta length mismatch for {game['seed']}")
        if meta["endReason"] != "normal":
            raise SystemExit(f"game {game['seed']} did not finish")
        table["meta"] = meta["decisions"]
        tables.append(table)
    return tables


def concat_tables(tables):
    entity_parts, feature_parts, pointer_parts, index_parts = [], [], [], []
    entity_offset = [0]
    candidate_offset = [0]
    columns = {key: [] for key in (
        "flat", "mask", "action", "entity_count", "candidate_count",
        "seed", "actor", "first", "early", "legal", "type", "mode", "line", "card_id",
        "raid_legal", "event_legal", "move_legal",
    )}
    for table in tables:
        columns["flat"].append(table["flat"])
        columns["mask"].append(table["mask"])
        columns["action"].append(table["action"])
        columns["entity_count"].append(table["entity_count"])
        columns["candidate_count"].append(table["candidate_count"])
        entity_parts.append(table["entities"])
        feature_parts.append(table["features"])
        pointer_parts.append(table["pointers"])
        index_parts.append(table["action_index"])
        entity_offset.extend((table["entity_offset"][1:] + entity_offset[-1]).tolist())
        candidate_offset.extend((table["candidate_offset"][1:] + candidate_offset[-1]).tolist())
        meta = table["meta"]
        columns["seed"].append(np.array([row["seed"] for row in meta], dtype=np.int32))
        columns["actor"].append(np.array([row["actor"] for row in meta], dtype=np.int8))
        columns["first"].append(np.array([row["first"] for row in meta], dtype=np.int8))
        columns["early"].append(np.array([row["early"] for row in meta], dtype=np.int8))
        columns["legal"].append(np.array([row["legalCount"] for row in meta], dtype=np.int16))
        columns["type"].append(np.array([row["type"] for row in meta], dtype="U32"))
        columns["mode"].append(np.array([row["mode"] for row in meta], dtype="U32"))
        columns["line"].append(np.array([row["line"] for row in meta], dtype="U16"))
        columns["card_id"].append(np.array([row["cardId"] for row in meta], dtype="U16"))
        columns["raid_legal"].append(np.array([int(bool(row["raidLegal"])) for row in meta], dtype=np.uint8))
        columns["event_legal"].append(np.array([int(bool(row["eventLegal"])) for row in meta], dtype=np.uint8))
        columns["move_legal"].append(np.array([int(bool(row["moveLegal"])) for row in meta], dtype=np.uint8))
    out = {key: np.concatenate(value) for key, value in columns.items()}
    out["entities"] = np.concatenate(entity_parts)
    out["features"] = np.concatenate(feature_parts)
    out["pointers"] = np.concatenate(pointer_parts)
    out["action_index"] = np.concatenate(index_parts)
    out["entity_offset"] = np.array(entity_offset, dtype=np.int64)
    out["candidate_offset"] = np.array(candidate_offset, dtype=np.int64)
    return out


def slice_table(table, start, end):
    entity_from = int(table["entity_offset"][start])
    entity_to = int(table["entity_offset"][end])
    candidate_from = int(table["candidate_offset"][start])
    candidate_to = int(table["candidate_offset"][end])
    out = {}
    for key in (
        "flat", "mask", "action", "entity_count", "candidate_count",
        "seed", "actor", "first", "early", "legal", "type", "mode", "line", "card_id",
        "raid_legal", "event_legal", "move_legal",
    ):
        out[key] = table[key][start:end]
    out["entities"] = table["entities"][entity_from:entity_to]
    out["features"] = table["features"][candidate_from:candidate_to]
    out["pointers"] = table["pointers"][candidate_from:candidate_to]
    out["action_index"] = table["action_index"][candidate_from:candidate_to]
    out["entity_offset"] = table["entity_offset"][start:end + 1] - entity_from
    out["candidate_offset"] = table["candidate_offset"][start:end + 1] - candidate_from
    return out


def write_split(name, table):
    limit = 90_000_000
    count = len(table["action"])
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
            np.savez_compressed(path, **slice_table(table, start, end))
            paths.append(path)
        if all(path.stat().st_size <= limit for path in paths) or parts >= 16:
            if any(path.stat().st_size > 100_000_000 for path in paths):
                raise SystemExit(f"{name} archive exceeds 100MB")
            return paths
        for path in paths:
            path.unlink()
        parts *= 2


def old_by_seed():
    grouped = {}
    for name in ("train", "val", "test"):
        paths = sorted(OLD.glob(f"{name}.npz")) + sorted(OLD.glob(f"{name}-*.npz"))
        for path in paths:
            with np.load(path, allow_pickle=False) as table:
                seeds = np.array(table["seed"])
                actions = np.array(table["action"])
                flat = np.array(table["obs"])
            start = 0
            for index in range(1, len(seeds) + 1):
                if index == len(seeds) or seeds[index] != seeds[start]:
                    seed = int(seeds[start])
                    if seed in grouped:
                        raise SystemExit(f"round-6 seed {seed} is not contiguous")
                    grouped[seed] = {"action": actions[start:index], "flat": flat[start:index]}
                    start = index
    return grouped


def compare_trajectory(games, schema):
    previous = old_by_seed()
    mismatched = []
    flat_mismatched = []
    for game in games:
        table = read_pair(RAW / f"game-{game['seed']}.pair", schema)
        old = previous.get(int(game["seed"]))
        actions = table["action"]
        if old is None or len(old["action"]) != len(actions) or np.any(old["action"].astype(np.int32) != actions):
            mismatched.append(int(game["seed"]))
            continue
        if old["flat"].shape != table["flat"].shape or not np.allclose(old["flat"], table["flat"], atol=0, rtol=0):
            flat_mismatched.append(int(game["seed"]))
    return {
        "compared_seeds": len(games),
        "action_mismatches": mismatched,
        "flat_mismatches": flat_mismatched,
        "same_teacher_actions": not mismatched,
        "same_flat_observations": not mismatched and not flat_mismatched,
        "dataset": "phase2-round2-paired" if mismatched or flat_mismatched else "phase2-round2-paired-same-trajectory",
        "mixed_with_round6_npz": False,
    }


def probe(schema, counts):
    tasks = [(seed, seed % 2) for seed in PROBE_SEEDS]
    RAW.mkdir(parents=True, exist_ok=True)
    envs = open_envs()
    started = time.perf_counter()
    try:
        games, peak = wave(envs, tasks)
    finally:
        for env in envs:
            env.close()
    elapsed = time.perf_counter() - started
    tables = load_games(schema, games)
    merged = concat_tables(tables)
    batch = time_batch(schema, merged)
    pair_bytes = sum((RAW / f"game-{game['seed']}.pair").stat().st_size for game in games)
    meta_bytes = sum((RAW / f"game-{game['seed']}.json").stat().st_size for game in games)
    decisions = sum(game["decisions"] for game in games)
    per_game_s = elapsed / len(games)
    projected_minutes = round(per_game_s * 240 / 60, 2)
    projected_bytes = int((pair_bytes + meta_bytes) / len(games) * 240)
    free = shutil.disk_usage(ROUND).free
    train_rows = int(decisions / len(games) * 160)
    batches = max(1, (train_rows + 255) // 256)
    scale = 256 / batch["rows"]
    epoch_s = round(batch["wall_s"] * scale * batches, 2)
    body = {
        "collection_budget_min": COLLECTION_BUDGET_MIN,
        "budget_declared_before_probe": True,
        "probe_seeds": PROBE_SEEDS,
        "probe_wall_s": round(elapsed, 3),
        "probe_decisions": decisions,
        "probe_pair_bytes": pair_bytes,
        "probe_meta_bytes": meta_bytes,
        "probe_peak_rss_mb": peak,
        "batch_256": batch,
        "projected_240_minutes": projected_minutes,
        "projected_240_bytes": projected_bytes,
        "projected_train_rows": train_rows,
        "projected_C_epoch_s": epoch_s,
        "free_bytes": free,
        "run_240": projected_minutes <= COLLECTION_BUDGET_MIN and projected_bytes < free - 2_000_000_000,
        "parameters": counts,
        "parameters_before_global_pool": {"A": 894184, "B": 60034, "C": 122818},
        "status": "probed",
    }
    LOCK.write_text(json.dumps(body, indent=2) + "\n", encoding="utf-8")
    for game in games:
        (RAW / f"game-{game['seed']}.pair").unlink()
        (RAW / f"game-{game['seed']}.json").unlink()
    print(json.dumps({key: body[key] for key in (
        "probe_wall_s", "probe_decisions", "projected_240_minutes", "projected_C_epoch_s", "run_240",
    )}), flush=True)
    return body


def collect_all(schema):
    seeds = list(range(500000, TEST_END + 1))
    pending = []
    for seed in seeds:
        meta = RAW / f"game-{seed}.json"
        pair = RAW / f"game-{seed}.pair"
        if meta.is_file() and pair.is_file():
            document = json.loads(meta.read_text(encoding="utf-8"))
            if document.get("endReason") == "normal" and document.get("decisions"):
                continue
        pending.append((seed, seed % 2))
    if not pending:
        return [{"seed": seed, "first": seed % 2} for seed in seeds]
    envs = open_envs()
    started = time.perf_counter()
    try:
        wave(envs, pending)
    finally:
        for env in envs:
            env.close()
    print(json.dumps({"collected": len(pending), "wall_s": round(time.perf_counter() - started, 3)}), flush=True)
    return [{"seed": seed, "first": seed % 2} for seed in seeds]


def pack(schema, games, v2):
    DATA.mkdir(parents=True, exist_ok=True)
    identity = compare_trajectory(games, schema)
    groups = {
        "train": [game for game in games if game["seed"] <= TRAIN_END],
        "val": [game for game in games if TRAIN_END < game["seed"] <= VAL_END],
        "test": [game for game in games if VAL_END < game["seed"] <= TEST_END],
    }
    if [len(groups["train"]), len(groups["val"]), len(groups["test"])] != [160, 40, 40]:
        raise SystemExit("split sizes are not 160/40/40")
    manifest = {
        "games": 240,
        "first": "seed % 2",
        "seeds": {"train": [500000, TRAIN_END], "val": [TRAIN_END + 1, VAL_END], "test": [VAL_END + 1, TEST_END]},
        "v2": v2,
        "trajectory": identity,
        "splits": {},
    }
    for name, group in groups.items():
        table = concat_tables(load_games(schema, group))
        paths = write_split(name, table)
        manifest["splits"][name] = {
            "games": [game["seed"] for game in group],
            "decisions": int(len(table["action"])),
            "files": [path.name for path in paths],
            "sha256": [sha256(path) for path in paths],
            "bytes": [path.stat().st_size for path in paths],
        }
        print(json.dumps({"split": name, "decisions": int(len(table["action"]))}), flush=True)
    (DATA / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    shutil.rmtree(RAW)
    return manifest


def main():
    document = plan()
    v2 = check_v2(document)
    schema = schema_from_node(REPO)
    ROUND.mkdir(parents=True, exist_ok=True)
    counts = parameter_counts(schema)
    if LOCK.is_file():
        lock = json.loads(LOCK.read_text(encoding="utf-8"))
    else:
        lock = probe(schema, counts)
    if not lock["run_240"]:
        print("collection budget or disk does not fit 240 games", flush=True)
        return
    games = collect_all(schema)
    pack(schema, games, v2)
    lock["status"] = "packed"
    LOCK.write_text(json.dumps(lock, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()

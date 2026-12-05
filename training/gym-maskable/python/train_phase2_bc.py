"""Behavior cloning for A, B, and C on the paired phase-2 records.

The first epoch of C is stopped at 180 seconds. A poor loss or agreement
does not add epochs. The test split is scored only after validation selects
the checkpoint. Official v2 is not updated.
"""

from __future__ import annotations

import json
import os
import sys
import time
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

from gym_union_arena.entity_policy import EntityCandidatePolicy
from gym_union_arena.paired_data import pack_entity_batch, schema_from_node
from train_round2 import sha256

ROUND = REPO / "training" / "gym-maskable" / "runs" / "phase2-round2"
DATA = ROUND / "data"
PLAN = REPO / "training" / "gym-maskable" / "runs" / "round6" / "seed-plan.json"
EPOCH_CAP_S = 180
AGREEMENT_MARGIN = 0.02
RAGGED = ("entities", "features", "pointers", "action_index", "entity_offset", "candidate_offset")


def plan():
    return json.loads(PLAN.read_text(encoding="utf-8"))


def load_split(name):
    paths = sorted(DATA.glob(f"{name}.npz")) + sorted(DATA.glob(f"{name}-*.npz"))
    if not paths:
        raise SystemExit(f"missing {name}")
    tables = []
    for path in paths:
        with np.load(path, allow_pickle=False) as table:
            tables.append({key: np.array(table[key]) for key in table.files})
    if len(tables) == 1:
        return tables[0]
    out = {}
    for key in tables[0]:
        if key in RAGGED:
            continue
        out[key] = np.concatenate([table[key] for table in tables])
    entity_offset = [0]
    candidate_offset = [0]
    entities, features, pointers, indices = [], [], [], []
    for table in tables:
        entities.append(table["entities"])
        features.append(table["features"])
        pointers.append(table["pointers"])
        indices.append(table["action_index"])
        entity_offset.extend((table["entity_offset"][1:] + entity_offset[-1]).tolist())
        candidate_offset.extend((table["candidate_offset"][1:] + candidate_offset[-1]).tolist())
    out["entities"] = np.concatenate(entities)
    out["features"] = np.concatenate(features)
    out["pointers"] = np.concatenate(pointers)
    out["action_index"] = np.concatenate(indices)
    out["entity_offset"] = np.array(entity_offset, dtype=np.int64)
    out["candidate_offset"] = np.array(candidate_offset, dtype=np.int64)
    return out


def make_policy(kind, schema, seed):
    torch.manual_seed(seed)
    action = spaces.Discrete(int(schema["actionDim"]))
    if kind == "A":
        space = spaces.Box(low=-np.inf, high=np.inf, shape=(4982,), dtype=np.float32)
        return MaskableActorCriticPolicy(
            space, action, lambda _progress: 1e-4, net_arch=[64, 64], activation_fn=nn.Tanh,
        )
    space = spaces.Box(low=-np.inf, high=np.inf, shape=(int(schema["obsDim"]),), dtype=np.float32)
    return EntityCandidatePolicy(
        space, action, lambda _progress: 1e-4, schema=schema,
        backbone="mlp" if kind == "B" else "transformer",
    )


def actor_parameters(policy):
    chosen = []
    for name, param in policy.named_parameters():
        if "value" in name:
            param.requires_grad_(False)
            continue
        chosen.append(param)
    if not chosen:
        raise SystemExit("actor parameters were not found")
    return chosen


def observations(kind, table, pick, schema):
    if kind == "A":
        return table["flat"][pick]
    return pack_entity_batch(table, pick, schema)


def loss_and_match(policy, kind, table, pick, schema):
    obs = torch.as_tensor(observations(kind, table, pick, schema), dtype=torch.float32)
    mask = torch.as_tensor(table["mask"][pick].astype(bool))
    action = torch.as_tensor(table["action"][pick], dtype=torch.int64)
    if torch.any(~mask[torch.arange(len(action)), action]):
        raise SystemExit("a teacher action is outside the mask")
    dist = policy.get_distribution(obs, mask)
    log_prob = dist.log_prob(action)
    if not torch.isfinite(log_prob).all():
        raise SystemExit("cross entropy was not finite")
    chosen = dist.get_actions(deterministic=True)
    return -log_prob.mean(), chosen.detach().cpu().numpy()


def batches(count, size, rng):
    order = rng.permutation(count)
    for start in range(0, count, size):
        yield order[start:start + size]


def score(policy, kind, table, schema):
    policy.set_training_mode(False)
    chosen_parts = []
    total = 0.0
    count = len(table["action"])
    with torch.no_grad():
        for start in range(0, count, 256):
            end = min(count, start + 256)
            pick = np.arange(start, end)
            loss, chosen = loss_and_match(policy, kind, table, pick, schema)
            chosen_parts.append(np.asarray(chosen).reshape(-1))
            total += float(loss) * (end - start)
    chosen = np.concatenate(chosen_parts).astype(np.int32)
    kind_name = table["type"].astype(str)
    legal = table["legal"]
    choice = legal > 1
    match = chosen == table["action"]
    next_legal = table["mask"][:, 0] == 1
    subsets = {
        "choice": choice,
        "raid": choice & (kind_name == "raid"),
        "event": choice & (kind_name == "event"),
        "block": choice & (kind_name == "chooseBlock"),
        "mulligan": choice & (kind_name == "openingMulligan"),
        "end": choice & (kind_name == "next"),
        "continue": choice & next_legal & (kind_name != "next"),
    }
    rates = {}
    for name, mask in subsets.items():
        taken = int(np.sum(mask))
        hits = int(np.sum(match & mask)) if taken else 0
        rates[name] = {
            "decisions": taken,
            "matches": hits,
            "agreement": None if taken == 0 else round(hits / taken, 4),
        }
    return {"cross_entropy": round(total / count, 6), "rates": rates}


def run_epoch(policy, kind, table, schema, opt, rng, size, cap_s):
    started = time.perf_counter()
    losses = []
    seen = 0
    for pick in batches(len(table["action"]), size, rng):
        if cap_s is not None and time.perf_counter() - started >= cap_s:
            return {"aborted": True, "elapsed_s": round(time.perf_counter() - started, 3), "rows": seen, "losses": losses}
        opt.zero_grad()
        loss, _chosen = loss_and_match(policy, kind, table, pick, schema)
        loss.backward()
        opt.step()
        losses.append(float(loss.detach()))
        seen += len(pick)
        if cap_s is not None and time.perf_counter() - started >= cap_s:
            return {"aborted": True, "elapsed_s": round(time.perf_counter() - started, 3), "rows": seen, "losses": losses}
    if not np.isfinite(losses).all():
        raise SystemExit("a training loss was not finite")
    return {
        "aborted": False,
        "elapsed_s": round(time.perf_counter() - started, 3),
        "rows": seen,
        "train_cross_entropy": round(float(np.mean(losses)), 6),
    }


def train_line(kind, line, seed, train, val, schema, hyper, watch_first):
    policy = make_policy(kind, schema, seed)
    opt = torch.optim.Adam(actor_parameters(policy), lr=float(hyper["learning_rate"]), weight_decay=0.0)
    rng = np.random.default_rng(seed)
    history = []
    best = None
    best_key = None
    best_epoch = None
    for epoch in range(1, int(hyper["max_epochs"]) + 1):
        cap = EPOCH_CAP_S if watch_first and epoch == 1 else None
        ran = run_epoch(policy, kind, train, schema, opt, rng, int(hyper["batch_size"]), cap)
        if ran["aborted"]:
            return {
                "aborted": True,
                "reason": "C first epoch exceeded 180s",
                "elapsed_s": ran["elapsed_s"],
                "rows": ran["rows"],
                "epoch": epoch,
                "history": history,
            }
        val_score = score(policy, kind, val, schema)
        choice = val_score["rates"]["choice"]["agreement"]
        key = (choice if choice is not None else -1, -val_score["cross_entropy"])
        history.append({
            "epoch": epoch,
            "wall_s": ran["elapsed_s"],
            "train_cross_entropy": ran["train_cross_entropy"],
            "val_cross_entropy": val_score["cross_entropy"],
            "val_choice_agreement": choice,
        })
        if best_key is None or key > best_key:
            best_key = key
            best_epoch = epoch
            best = {name: value.detach().cpu().clone() for name, value in policy.state_dict().items()}
        print(f"{kind} line {line} epoch {epoch} choice {choice} ce {val_score['cross_entropy']} wall {ran['elapsed_s']}", flush=True)
    policy.load_state_dict(best)
    path = ROUND / "bc" / f"{kind}-line-{line}.pt"
    path.parent.mkdir(parents=True, exist_ok=True)
    torch.save({"kind": kind, "seed": seed, "epoch": best_epoch, "state": best}, path)
    return {
        "aborted": False,
        "epoch": best_epoch,
        "history": history,
        "path": str(path.relative_to(REPO)),
        "sha256": sha256(path),
        "policy": policy,
    }


def median(values):
    ordered = sorted(values)
    return ordered[len(ordered) // 2]


def main():
    document = plan()
    if document.get("learns_ppo"):
        raise SystemExit("this round must not run PPO")
    manifest = json.loads((DATA / "manifest.json").read_text(encoding="utf-8"))
    if manifest["v2"] != document["hashes"]["official-v2"][1]:
        raise SystemExit("teacher data was not built from the frozen v2 file")
    if manifest["trajectory"]["mixed_with_round6_npz"]:
        raise SystemExit("paired data was mixed with the old npz")
    schema = schema_from_node(REPO)
    train = load_split("train")
    val = load_split("val")
    test = load_split("test")
    hyper = document["bc"]
    lines = []
    aborted = None
    for kind in ("C", "B", "A"):
        for index, seed in enumerate(hyper["algo_seeds"], start=1):
            watch = kind == "C" and index == 1 and not lines
            print(f"train {kind} line {index}", flush=True)
            saved = train_line(kind, index, int(seed), train, val, schema, hyper, watch)
            if saved["aborted"]:
                aborted = {"kind": kind, "line": index, "seed": int(seed), **{key: saved[key] for key in ("reason", "elapsed_s", "rows", "epoch")}}
                break
            policy = saved.pop("policy")
            tested = score(policy, kind, test, schema)
            saved["val"] = score(policy, kind, val, schema)
            saved["test"] = tested
            saved["seed"] = int(seed)
            saved["kind"] = kind
            lines.append(saved)
            del policy
        if aborted:
            break
    summary = {"lines": []}
    for line in lines:
        summary["lines"].append({key: line[key] for key in line if key != "history"} | {"history": line["history"]})
    groups = {}
    for kind in ("A", "B", "C"):
        owned = [line for line in lines if line["kind"] == kind]
        if len(owned) != 3:
            continue
        groups[kind] = {}
        for split in ("val", "test"):
            groups[kind][split] = {}
            for label in owned[0][split]["rates"]:
                groups[kind][split][label] = median([line[split]["rates"][label]["agreement"] for line in owned])
    beats = {}
    if set(groups) == {"A", "B", "C"}:
        for kind in ("B", "C"):
            val_gap = groups[kind]["val"]["choice"] - groups["A"]["val"]["choice"]
            test_gap = groups[kind]["test"]["choice"] - groups["A"]["test"]["choice"]
            beats[kind] = {
                "val_gap": round(val_gap, 4),
                "test_gap": round(test_gap, 4),
                "meets_registered_agreement": val_gap >= AGREEMENT_MARGIN and test_gap > 0,
            }
    body = {
        "aborted": aborted,
        "margin": AGREEMENT_MARGIN,
        "margin_source": "phase2 round 1 abc-config agreement_criterion.margin",
        "capacity_note": "A, B, and C have different parameter counts. These are results of those configs, not an attribution to the transformer.",
        "groups": groups,
        "beats_A_on_agreement": beats,
        "lines": summary["lines"],
        "dataset": manifest["trajectory"]["dataset"],
        "trajectory": manifest["trajectory"],
    }
    (ROUND / "bc-result.json").write_text(json.dumps(body, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({"aborted": aborted, "groups": groups, "beats": beats}, indent=2), flush=True)


if __name__ == "__main__":
    main()

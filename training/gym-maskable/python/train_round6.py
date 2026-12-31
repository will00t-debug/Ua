"""Behavior cloning from official v2. No PPO learn() call.

Three independent initializations. The checkpoint is the validation
choice-agreement maximum. The held-out test split is scored after that choice.
"""

from __future__ import annotations

import json
import os
import sys
from pathlib import Path

import numpy as np
import torch
from sb3_contrib import MaskablePPO

PYTHON = Path(__file__).resolve().parent
REPO = PYTHON.parents[2]
os.environ["PYTHONPATH"] = str(PYTHON) + os.pathsep + os.environ.get("PYTHONPATH", "")
sys.path.insert(0, str(PYTHON))
os.chdir(REPO)

from gym_union_arena import UnionArenaSingleDeckEnv
from train_round2 import sha256

ROUND6 = REPO / "training" / "gym-maskable" / "runs" / "round6"
DATA = ROUND6 / "data"
PLAN_PATH = ROUND6 / "seed-plan.json"


def plan():
    return json.loads(PLAN_PATH.read_text(encoding="utf-8"))


def load_split(name):
    paths = sorted(DATA.glob(f"{name}.npz")) + sorted(DATA.glob(f"{name}-*.npz"))
    if not paths:
        raise SystemExit(f"missing {name} split")
    tables = []
    for path in paths:
        with np.load(path, allow_pickle=False) as table:
            tables.append({key: table[key] for key in table.files})
    if len(tables) == 1:
        return tables[0]
    return {key: np.concatenate([table[key] for table in tables]) for key in tables[0]}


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


def batches(count, size, rng):
    order = rng.permutation(count)
    for start in range(0, count, size):
        yield order[start:start + size]


def loss_and_match(policy, obs, mask, action):
    obs_t = torch.as_tensor(obs, dtype=torch.float32)
    mask_t = torch.as_tensor(mask.astype(bool))
    action_t = torch.as_tensor(action, dtype=torch.int64)
    if torch.any(~mask_t[torch.arange(len(action_t)), action_t]):
        raise SystemExit("a teacher action is outside the mask")
    dist = policy.get_distribution(obs_t, mask_t)
    log_prob = dist.log_prob(action_t)
    if not torch.isfinite(log_prob).all():
        raise SystemExit("cross entropy was not finite")
    chosen = dist.get_actions(deterministic=True)
    return -log_prob.mean(), chosen.detach().cpu().numpy()


def score(policy, table):
    policy.set_training_mode(False)
    parts = []
    total = 0.0
    with torch.no_grad():
        count = len(table["action"])
        for start in range(0, count, 1024):
            end = min(count, start + 1024)
            loss, chosen = loss_and_match(
                policy, table["obs"][start:end], table["mask"][start:end], table["action"][start:end],
            )
            parts.append(np.asarray(chosen).reshape(-1))
            total += float(loss) * (end - start)
    chosen = np.concatenate(parts)
    loss = total / len(table["action"])
    legal = table["legal"]
    forced = legal <= 1
    choice = ~forced
    match = chosen == table["action"]
    kind = table["type"].astype(str)
    mode = table["mode"].astype(str)
    line = table["line"].astype(str)
    subsets = {
        "forced": forced,
        "choice": choice,
        "early_energy_play": choice & (table["early"] > 0) & (kind == "play") & (line == "energy") & (table["card_gen"] > 0),
        "keep_energy": choice & (table["move_legal"] == 1) & (kind != "move"),
        "move_when_legal": choice & (table["move_legal"] == 1),
        "voluntary_end": choice & (kind == "next"),
        "raid": choice & (kind == "raid"),
        "event": choice & (kind == "event"),
        "attack": choice & (kind == "attack"),
        "effect": choice & ((kind == "activate") | ((kind == "chooseTrigger") & (mode != "skip"))),
    }
    rates = {}
    for name, mask in subsets.items():
        taken = int(np.sum(mask))
        hits = int(np.sum(match & mask)) if taken else 0
        rates[name] = {
            "decisions": taken,
            "matches": hits,
            "agreement": round(hits / taken, 4) if taken else None,
        }
    move_rows = subsets["move_when_legal"]
    teacher_move = int(np.sum(move_rows & (kind == "move")))
    # Move indices are the fixed family laid out in encode.mjs: start 1004, width 32.
    student_move = int(np.sum(move_rows & (chosen >= 1004) & (chosen < 1036)))
    kept = subsets["keep_energy"]
    student_moved_anyway = int(np.sum(kept & (chosen >= 1004) & (chosen < 1036)))
    rates["move_behavior"] = {
        "move_legal": int(np.sum(move_rows)),
        "teacher_moves": teacher_move,
        "student_moves": student_move,
        "teacher_kept_energy": int(np.sum(kept)),
        "student_moved_when_teacher_kept": student_moved_anyway,
    }
    return {"cross_entropy": round(float(loss), 6), "rates": rates, "predicted": chosen}


def train_line(line, seed, table, val, hyper):
    env = UnionArenaSingleDeckEnv(opponent="rule", randomize_first=False, max_steps=20, timeout_s=30)
    try:
        model = MaskablePPO(
            "MlpPolicy", env, seed=seed, verbose=0, device="cpu",
            learning_rate=1e-4, n_steps=2048, batch_size=1024,
            gamma=0.995, gae_lambda=0.95, clip_range=0.2,
            n_epochs=4, ent_coef=0.01, target_kl=0.02,
        )
    finally:
        env.close()
    policy = model.policy
    parameters = actor_parameters(policy)
    opt = torch.optim.Adam(parameters, lr=float(hyper["learning_rate"]), weight_decay=float(hyper["weight_decay"]))
    rng = np.random.default_rng(seed)
    history = []
    best = None
    best_key = None
    epochs = int(hyper["max_epochs"])
    size = int(hyper["batch_size"])
    for epoch in range(1, epochs + 1):
        policy.set_training_mode(True)
        losses = []
        for pick in batches(len(table["action"]), size, rng):
            opt.zero_grad()
            loss, _chosen = loss_and_match(
                policy, table["obs"][pick], table["mask"][pick], table["action"][pick],
            )
            loss.backward()
            opt.step()
            losses.append(float(loss.detach()))
        if not np.isfinite(losses).all():
            raise SystemExit("a training loss was not finite")
        val_score = score(policy, val)
        choice = val_score["rates"]["choice"]["agreement"]
        key = (choice if choice is not None else -1, -val_score["cross_entropy"])
        history.append({
            "epoch": epoch,
            "train_cross_entropy": round(float(np.mean(losses)), 6),
            "val_cross_entropy": val_score["cross_entropy"],
            "val_choice_agreement": choice,
            "val_forced_agreement": val_score["rates"]["forced"]["agreement"],
        })
        if best_key is None or key > best_key:
            best_key = key
            best = {name: value.detach().cpu().clone() for name, value in policy.state_dict().items()}
            best_epoch = epoch
        print(f"line {line} epoch {epoch} choice {choice} ce {val_score['cross_entropy']}", flush=True)
    policy.load_state_dict(best)
    path = ROUND6 / f"line-{line}" / "bc.zip"
    path.parent.mkdir(parents=True, exist_ok=True)
    model.save(str(path))
    del model
    return {"epoch": best_epoch, "history": history, "path": str(path.relative_to(REPO)), "sha256": sha256(path)}


def main():
    document = plan()
    if document.get("learns_ppo"):
        raise SystemExit("this round must not run PPO")
    causal = json.loads((ROUND6 / "causal.json").read_text(encoding="utf-8"))
    if causal.get("mapping_faults") or causal.get("observation_mismatches"):
        raise SystemExit("diagnostic failed; refusing to train")
    manifest = json.loads((DATA / "manifest.json").read_text(encoding="utf-8"))
    if manifest["v2"] != document["hashes"]["official-v2"][1]:
        raise SystemExit("teacher data was not built from the frozen v2 file")
    train = load_split("train")
    val = load_split("val")
    overlap = set(manifest["splits"]["train"]["games"]) & set(manifest["splits"]["val"]["games"])
    overlap |= set(manifest["splits"]["train"]["games"]) & set(manifest["splits"]["test"]["games"])
    overlap |= set(manifest["splits"]["val"]["games"]) & set(manifest["splits"]["test"]["games"])
    if overlap:
        raise SystemExit("a game crossed splits")
    lines = []
    for index, seed in enumerate(document["bc"]["algo_seeds"], start=1):
        print(f"train line {index}", flush=True)
        saved = train_line(index, int(seed), train, val, document["bc"])
        # Score the held-out split only after the checkpoint is chosen.
        env = UnionArenaSingleDeckEnv(opponent="rule", randomize_first=False, max_steps=20, timeout_s=30)
        try:
            model = MaskablePPO.load(str(REPO / saved["path"]), device="cpu")
        finally:
            env.close()
        test = load_split("test")
        test_score = score(model.policy, test)
        val_score = score(model.policy, val)
        del test_score["predicted"]
        del val_score["predicted"]
        body = {
            "line": index, "algo_seed": int(seed), "selected": saved,
            "validation": val_score, "test": test_score,
        }
        (ROUND6 / f"line-{index}" / "bc.json").write_text(json.dumps(body, indent=2) + "\n", encoding="utf-8")
        lines.append({"line": index, "sha256": saved["sha256"], "epoch": saved["epoch"]})
        del model
    print(json.dumps(lines, indent=2), flush=True)


if __name__ == "__main__":
    main()

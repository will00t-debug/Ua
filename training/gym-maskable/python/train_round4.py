"""Continue the three frozen endpoints for 32768 steps, twice.

Group A keeps playing the rule bot. Group B plays its own frozen endpoint.
Both groups load the checkpoint the same way. The opponent file is not updated.
"""

from __future__ import annotations

import json
import os
import sys
import time
from pathlib import Path

import numpy as np
from sb3_contrib import MaskablePPO
from stable_baselines3.common.vec_env import SubprocVecEnv

PYTHON = Path(__file__).resolve().parent
REPO = PYTHON.parents[2]
os.environ["PYTHONPATH"] = str(PYTHON) + os.pathsep + os.environ.get("PYTHONPATH", "")
sys.path.insert(0, str(PYTHON))
os.chdir(REPO)

from gym_union_arena import LegalActionGuard, UnionArenaSingleDeckEnv
from train_round2 import HYPER, N_ENVS, Trace, losses, plain, resources, sha256, write_json

PLAN_PATH = REPO / "training" / "gym-maskable" / "runs" / "round4" / "seed-plan.json"
ROUND4 = PLAN_PATH.parent
HISTORICAL_B = REPO / "training" / "white-sword-nn" / "weights" / "round6" / "line-2" / "actor-after-96.json"
HISTORICAL_B_HASH = "a81631278ebd030fd4755369efe7da91add338459cfd0bd8b8e0c7b1e67da236"


def plan():
    return json.loads(PLAN_PATH.read_text(encoding="utf-8"))


def excluded(seed: int, rows) -> bool:
    return any(low <= seed <= high for low, high in rows)


def make_env(seed_base, opponent_model):
    def _init():
        return LegalActionGuard(UnionArenaSingleDeckEnv(
            opponent="rule",
            opponent_model=opponent_model,
            randomize_first=True,
            max_steps=600,
            seed_base=seed_base,
            timeout_s=90,
        ))
    return _init


def open_line(spec, opponent_model):
    base = int(spec["match_base"])
    span = int(plan()["span"])
    return SubprocVecEnv(
        [make_env(base + rank * span, opponent_model) for rank in range(N_ENVS)],
        start_method="spawn",
    )


def learning_rate_now(model) -> float:
    rate = model.learning_rate
    if callable(rate):
        return float(rate(1.0))
    return float(rate)


def assert_same_load(model) -> dict:
    if int(model.num_timesteps) != 32768:
        raise SystemExit("continuation did not start from 32768 steps")
    if abs(learning_rate_now(model) - HYPER["learning_rate"]) > 1e-12:
        raise SystemExit("learning rate is not the frozen 0.0001")
    optimizer = model.policy.optimizer
    if abs(float(optimizer.param_groups[0]["lr"]) - HYPER["learning_rate"]) > 1e-12:
        raise SystemExit("optimizer learning rate changed at load")
    state = optimizer.state_dict().get("state") or {}
    tensors = [
        value for group in state.values() for value in group.values()
        if hasattr(value, "numel")
    ]
    if not tensors:
        raise SystemExit("Adam state was not restored")
    expected = {
        "n_steps": HYPER["n_steps"], "batch_size": HYPER["batch_size"],
        "n_epochs": HYPER["n_epochs"], "ent_coef": HYPER["ent_coef"],
        "gamma": HYPER["gamma"], "gae_lambda": HYPER["gae_lambda"], "target_kl": HYPER["target_kl"],
    }
    for key, value in expected.items():
        if getattr(model, key) != value:
            raise SystemExit(f"loaded {key} does not match the freeze")
    return {
        "num_timesteps": int(model.num_timesteps),
        "learning_rate": learning_rate_now(model),
        "optimizer": type(optimizer).__name__,
        "optimizer_lr": float(optimizer.param_groups[0]["lr"]),
        "adam_tensors": len(tensors),
    }


def watch_gradients(model):
    seen = []
    original = model.policy.optimizer.step

    def step(*args, **kwargs):
        policy = 0.0
        value = 0.0
        for name, parameter in model.policy.named_parameters():
            if parameter.grad is None:
                continue
            square = float(parameter.grad.detach().float().pow(2).sum().item())
            if not np.isfinite(square):
                raise RuntimeError("non-finite gradient")
            if "value" in name:
                value += square
            else:
                policy += square
        seen.append({
            "grad_norm": (policy + value) ** 0.5,
            "policy_grad_norm": policy ** 0.5,
            "value_grad_norm": value ** 0.5,
        })
        return original(*args, **kwargs)

    model.policy.optimizer.step = step
    return seen


def grad_summary(rows) -> dict:
    if not rows:
        raise RuntimeError("no gradient was recorded")
    def mean(key):
        return round(float(np.mean([row[key] for row in rows])), 6)
    return {
        "updates": len(rows),
        "grad_norm": mean("grad_norm"),
        "policy_grad_norm": mean("policy_grad_norm"),
        "value_grad_norm": mean("value_grad_norm"),
    }


def check_sources(document) -> None:
    if sha256(HISTORICAL_B) != HISTORICAL_B_HASH:
        raise SystemExit("historical model B changed")
    for spec in document["lines"]:
        path = REPO / spec["source"]
        digest = sha256(path)
        if digest != spec["sha256"]:
            raise SystemExit(f"{spec['id']} source hash changed: {digest}")


def train_line(line_id: str) -> None:
    document = plan()
    spec = next(row for row in document["lines"] if row["id"] == line_id)
    check_sources(document)
    source = REPO / spec["source"]
    out = ROUND4 / f"line-{line_id}"
    frozen_roots = [
        REPO / "training" / "gym-maskable" / "runs" / "round2",
        REPO / "training" / "gym-maskable" / "runs" / "round3",
    ]
    if any(out.resolve().is_relative_to(root.resolve()) for root in frozen_roots):
        raise SystemExit("refusing to write inside a frozen run")
    out.mkdir(parents=True, exist_ok=True)
    opponent_model = str(source) if spec["group"] == "B" else None
    envs = open_line(spec, opponent_model)
    trace = Trace()
    started = time.perf_counter()
    before = resources(envs)
    per_rollout = []
    try:
        model = MaskablePPO.load(str(source), env=envs, device="cpu")
        loaded = assert_same_load(model)
        gradients = watch_gradients(model)
        start_steps = int(model.num_timesteps)
        config = {
            "id": line_id,
            "line": spec["line"],
            "group": spec["group"],
            "source": spec["source"],
            "source_sha256": spec["sha256"],
            "opponent": spec["opponent"],
            "load": loaded,
            "hyper": HYPER,
            "algo_seed": spec["algo_seed"],
            "match_seed_base": spec["match_base"],
            "match_seed_span": document["span"],
            "reward": document["reward"],
        }
        # The loaded object keeps the source network seed. Re-seed only the
        # continuation's action sampling so A and B do not share one stream.
        model.set_random_seed(int(spec["algo_seed"]))
        if abs(learning_rate_now(model) - HYPER["learning_rate"]) > 1e-12:
            raise SystemExit("reseeding changed the learning rate")
        write_json(out / "config.json", config)
        rollout_steps = HYPER["n_steps"] * N_ENVS
        grad_cursor = 0
        for index in range(int(document["rollouts"])):
            tick = time.perf_counter()
            model.learn(
                total_timesteps=rollout_steps, reset_num_timesteps=False,
                callback=trace, progress_bar=False,
            )
            row = losses(model)
            if "train/policy_gradient_loss" not in row or "train/approx_kl" not in row:
                raise RuntimeError("missing training log")
            fresh = gradients[grad_cursor:]
            grad_cursor = len(gradients)
            row["grad"] = grad_summary(fresh)
            row["learning_rate"] = learning_rate_now(model)
            row["learning_rate_at_end"] = float(model.learning_rate(0.0)) if callable(model.learning_rate) else float(model.learning_rate)
            row["optimizer_lr"] = float(model.policy.optimizer.param_groups[0]["lr"])
            if abs(row["learning_rate"] - HYPER["learning_rate"]) > 1e-12:
                raise SystemExit("learning rate moved during the rollout")
            if abs(row["learning_rate_at_end"] - HYPER["learning_rate"]) > 1e-12:
                raise SystemExit("learning rate is no longer constant")
            row["rollout"] = index + 1
            row["wall_s"] = round(time.perf_counter() - tick, 3)
            row["timesteps"] = int(model.num_timesteps) - start_steps
            reports = envs.env_method("opponent_report")
            if opponent_model:
                if not all(item["unchanged"] is True for item in reports):
                    raise SystemExit("frozen opponent weights changed")
                fingerprints = {item["fingerprint"] for item in reports}
                if len(fingerprints) != 1:
                    raise SystemExit("opponent processes diverged")
            row["opponent_unchanged"] = all(item["unchanged"] is True for item in reports) if opponent_model else None
            per_rollout.append(row)
            path = out / f"step-{row['timesteps']}.zip"
            model.save(path)
            print(json.dumps(plain(row)), flush=True)
        if int(model.num_timesteps) - start_steps != rollout_steps * int(document["rollouts"]):
            raise SystemExit("stopped before 32768 added steps")
        seeds = envs.get_attr("seeds_used")
        flat = [seed for block in seeds for seed in block]
        if len(flat) != len(set(flat)):
            raise SystemExit("a match seed was reused inside the line")
        if any(excluded(seed, document["excluded_match_seeds"]) for seed in flat):
            raise SystemExit("training used a reserved seed")
        reports = envs.env_method("opponent_report")
        after = resources(envs)
        wall = time.perf_counter() - started
        snap = trace.snapshot()
        detail = snap["decisions_detail"]
        for name in ("raid", "event", "move", "chooseBlock", "attack", "play"):
            detail["by_type"].setdefault(name, {"opportunities": 0, "chosen": 0, "take_when_legal": None})
        report = {
            "config": config,
            "rollouts": per_rollout,
            "trace": snap,
            "opponent": reports,
            "seeds": seeds,
            "wall_s": round(wall, 3),
            "steps_per_s": round((int(model.num_timesteps) - start_steps) / wall, 3),
            "rss_mb": after["rss_mb"],
            "cpu_s": round((after["cpu_jiffies"] - before["cpu_jiffies"]) / 100, 3),
            "added_timesteps": int(model.num_timesteps) - start_steps,
        }
        write_json(out / "train.json", report)
        check_sources(document)
    finally:
        envs.close()


def bench() -> None:
    document = plan()
    check_sources(document)
    source = str(REPO / document["lines"][0]["source"])
    rows = {}
    for name, opponent_model in (("rule", None), ("frozen-self", source)):
        envs = SubprocVecEnv(
            [make_env(300000 + rank * 2000, opponent_model) for rank in range(N_ENVS)],
            start_method="spawn",
        )
        started = time.perf_counter()
        before = resources(envs)
        try:
            envs.reset()
            for _ in range(64):
                masks = np.vstack(envs.env_method("action_masks"))
                actions = [int(np.flatnonzero(row)[0]) for row in masks]
                envs.step(np.asarray(actions))
            after = resources(envs)
            reports = envs.env_method("opponent_report")
        finally:
            envs.close()
        wall = time.perf_counter() - started
        steps = 64 * N_ENVS
        rows[name] = {
            "steps": steps,
            "wall_s": round(wall, 3),
            "steps_per_s": round(steps / wall, 3),
            "rss_mb": after["rss_mb"],
            "opponent_decisions": sum(item["decisions"] for item in reports),
            "opponent_unchanged": all(item["unchanged"] is True for item in reports) if opponent_model else None,
        }
        if opponent_model and rows[name]["opponent_unchanged"] is not True:
            raise SystemExit("bench changed the frozen opponent")
    payload = {"includes_rewards": False, "opponents": rows}
    write_json(ROUND4 / "opponent-cost.json", payload)
    print(json.dumps(payload), flush=True)


def main():
    if len(sys.argv) < 2:
        raise SystemExit("usage: train_round4.py --bench | <line-id>")
    if sys.argv[1] == "--bench":
        bench()
        return
    known = {row["id"] for row in plan()["lines"]}
    if sys.argv[1] not in known:
        raise SystemExit("unknown line")
    train_line(sys.argv[1])


if __name__ == "__main__":
    main()

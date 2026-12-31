"""Locked smoke and cost measurement for the entity candidate prototype.

The step count and the wall-clock cap are written before learn(). A poor loss
does not add steps. Official v2, Hard Search 2, and historical weights are not
written.
"""

from __future__ import annotations

import json
import os
import subprocess
import sys
import time
from pathlib import Path

import numpy as np
import torch as th
from gymnasium import spaces
from sb3_contrib import MaskablePPO
from sb3_contrib.common.maskable.policies import MaskableActorCriticPolicy
from torch import nn

PYTHON = Path(__file__).resolve().parent
REPO = PYTHON.parents[2]
os.environ["PYTHONPATH"] = str(PYTHON) + os.pathsep + os.environ.get("PYTHONPATH", "")
sys.path.insert(0, str(PYTHON))
os.chdir(REPO)

from gym_union_arena import LegalActionGuard, UnionArenaSingleDeckEnv
from gym_union_arena.entity_policy import EntityCandidatePolicy
from stable_baselines3.common.vec_env import SubprocVecEnv

ROUND = REPO / "training" / "gym-maskable" / "runs" / "phase2-round1"
DATA = REPO / "training" / "gym-maskable" / "runs" / "round6" / "data" / "train.npz"
SMOKE_ENVS = 2
SMOKE_STEPS = 16
SMOKE_EPOCHS = 2
SMOKE_BATCH = SMOKE_ENVS * SMOKE_STEPS
SMOKE_WALL_S = 180
SMOKE_TOTAL = SMOKE_ENVS * SMOKE_STEPS
PROBE_DECISIONS = 40


def rss_kb() -> int:
    own = 0
    for line in Path("/proc/self/status").read_text().splitlines():
        if line.startswith("VmRSS:"):
            own = int(line.split()[1])
    children = subprocess.check_output(["ps", "-o", "rss=", "--ppid", str(os.getpid())], text=True)
    child = sum(int(item) for item in children.split() if item.strip())
    return own + child


def percentile(values, fraction):
    arr = np.sort(np.asarray(values, dtype=np.float64))
    if arr.size == 0:
        return None
    index = int(round((arr.size - 1) * fraction))
    return round(float(arr[index]), 4)


def summary(values):
    return {
        "n": len(values),
        "p50": percentile(values, 0.50),
        "p95": percentile(values, 0.95),
    }


def schema_from_env(env):
    return env.schema


def count_parameters(module) -> int:
    return int(sum(parameter.numel() for parameter in module.parameters()))


def build_a():
    space = spaces.Box(low=-np.inf, high=np.inf, shape=(4982,), dtype=np.float32)
    action = spaces.Discrete(3815)
    return MaskableActorCriticPolicy(
        space, action, lambda _progress: 1e-4, net_arch=[64, 64], activation_fn=nn.Tanh,
    )


def audit():
    with np.load(DATA, allow_pickle=False) as table:
        keys = list(table.files)
        legal_max = int(table["legal"].max())
        rows = int(table["action"].shape[0])
    missing = [
        "ordered removed-zone cards (the flat observation stores id counts only)",
        "ordered face-up life and public life (counts only, not slots)",
        "history target, raid base, replaced card, and multi-select payload",
        "legal action objects other than the chosen index and the 3815-wide mask",
        "discard-pair order (the stable index sorts the two hand slots)",
        "per-candidate source, base, target, destination, and replaced pointers",
    ]
    present = [
        "flat 4982 observation, including own hand order, board slots, and up to three raid and under layers",
        "legal mask and the chosen stable action index",
        "chosen action type, mode, line, and one card id",
        "game seed, actor, and first-player bit",
    ]
    return {
        "reusable_for_entity_training": False,
        "reason": "The stored rows do not contain every entity and every legal candidate. Missing fields were not filled from hidden state.",
        "rows": rows,
        "columns": keys,
        "max_legal_in_train": legal_max,
        "present": present,
        "missing": missing,
        "regeneration": "Manifest seeds 500000-500239 with first = seed % 2 can be replayed later. This round does not replay them.",
    }


def probe(env, model):
    encode, comm, infer, e2e, wires = [], [], [], [], []
    obs, _info = env.reset(options={"match_seed": 195700, "first": 0, "seat": 0, "policy_seed": 7})
    model.policy.set_training_mode(False)
    for _ in range(PROBE_DECISIONS):
        mask = env.action_masks()
        started = time.perf_counter()
        with th.no_grad():
            action, _state = model.predict(obs, action_masks=mask, deterministic=True)
        infer.append((time.perf_counter() - started) * 1000)
        started = time.perf_counter()
        obs, _reward, terminated, truncated, info = env.step(int(np.asarray(action).reshape(-1)[0]))
        step_ms = (time.perf_counter() - started) * 1000
        e2e.append(step_ms + infer[-1])
        engine = float(info.get("engine_ms") or 0)
        comm.append(max(0.0, step_ms - engine))
        encode.append(float(info.get("entity_ms") or 0))
        wires.append(int(info.get("wire_bytes") or 0))
        if terminated or truncated:
            obs, _info = env.reset()
    return {
        "decisions": PROBE_DECISIONS,
        "encode_ms": summary(encode),
        "communication_ms": summary(comm),
        "inference_ms": summary(infer),
        "end_to_end_ms": summary(e2e),
        "wire_bytes_p50": percentile(wires, 0.50),
        "rss_mb": round(rss_kb() / 1024, 1),
    }


def smoke(schema):
    lock = {
        "envs": SMOKE_ENVS,
        "n_steps": SMOKE_STEPS,
        "epochs": SMOKE_EPOCHS,
        "batch_size": SMOKE_BATCH,
        "timesteps": SMOKE_TOTAL,
        "wall_cap_s": SMOKE_WALL_S,
        "extend_if_unhappy": False,
        "seeds": [195800, 195820],
    }
    ROUND.mkdir(parents=True, exist_ok=True)
    (ROUND / "smoke-lock.json").write_text(json.dumps(lock, indent=2) + "\n", encoding="utf-8")

    def make(seed):
        def _init():
            return LegalActionGuard(UnionArenaSingleDeckEnv(
                opponent="rule", representation="entity", randomize_first=False,
                max_steps=80, seed_base=seed, timeout_s=60,
            ))
        return _init

    envs = SubprocVecEnv([make(seed) for seed in lock["seeds"]], start_method="spawn")
    try:
        model = MaskablePPO(
            EntityCandidatePolicy, envs, policy_kwargs={"schema": schema, "backbone": "transformer"},
            n_steps=SMOKE_STEPS, batch_size=SMOKE_BATCH, n_epochs=SMOKE_EPOCHS,
            learning_rate=1e-4, gamma=0.995, gae_lambda=0.95, clip_range=0.2,
            ent_coef=0.01, seed=195801, verbose=0, device="cpu",
        )
        before = [parameter.detach().clone() for parameter in model.policy.parameters()]
        started = time.perf_counter()
        model.learn(total_timesteps=SMOKE_TOTAL, progress_bar=False)
        elapsed = time.perf_counter() - started
        changed = 0
        finite = True
        for old, new in zip(before, model.policy.parameters()):
            if not th.isfinite(new.detach()).all():
                finite = False
            if not th.equal(old, new.detach()):
                changed += 1
        wanted = (
            "train/policy_gradient_loss", "train/value_loss", "train/entropy_loss",
            "train/approx_kl", "train/clip_fraction",
        )
        raw = dict(model.logger.name_to_value)
        logged = {key: raw.get(key) for key in wanted}
        losses_finite = all(value is not None and np.isfinite(value) for value in logged.values())
        path = ROUND / "smoke-step-32.zip"
        obs = envs.reset()
        masks = np.vstack(envs.env_method("action_masks"))
        first, _ = model.predict(obs, action_masks=masks, deterministic=True)
        model.save(path)
        loaded = MaskablePPO.load(path, device="cpu")
        second, _ = loaded.predict(obs, action_masks=masks, deterministic=True)
        return {
            "lock": lock,
            "wall_s": round(elapsed, 3),
            "over_cap": elapsed > SMOKE_WALL_S,
            "extended": False,
            "timesteps": SMOKE_TOTAL,
            "steps_per_s": round(SMOKE_TOTAL / elapsed, 3) if elapsed else None,
            "parameters_changed": changed,
            "weights_finite": finite,
            "losses_finite": losses_finite,
            "losses": {key: None if value is None else round(float(value), 6) for key, value in logged.items()},
            "logger_keys": sorted(raw),
            "save_load_match": bool(np.array_equal(first, second)),
            "rss_mb": round(rss_kb() / 1024, 1),
            "checkpoint": str(path.relative_to(REPO)),
        }
    finally:
        envs.close()


def main():
    ROUND.mkdir(parents=True, exist_ok=True)
    env = UnionArenaSingleDeckEnv(
        opponent="rule", representation="entity", randomize_first=False,
        max_steps=80, timeout_s=60,
    )
    try:
        schema = schema_from_env(env)
        actor_c = EntityCandidatePolicy(
            env.observation_space, env.action_space, lambda _progress: 1e-4,
            schema=schema, backbone="transformer",
        )
        costs = probe(env, type("Box", (), {"policy": actor_c, "predict": actor_c.predict})())
    finally:
        env.close()
    flat = spaces.Box(low=-np.inf, high=np.inf, shape=(4982,), dtype=np.float32)
    action = spaces.Discrete(3815)
    entity_space = spaces.Box(low=-np.inf, high=np.inf, shape=(int(schema["obsDim"]),), dtype=np.float32)
    policy_a = build_a()
    policy_b = EntityCandidatePolicy(
        entity_space, action, lambda _progress: 1e-4, schema=schema, backbone="mlp",
    )
    policy_c = EntityCandidatePolicy(
        entity_space, action, lambda _progress: 1e-4, schema=schema, backbone="transformer",
    )
    parameters = {
        "A_mlp_fixed_head": count_parameters(policy_a),
        "B_mlp_shared_head": count_parameters(policy_b),
        "C_transformer_shared_head": count_parameters(policy_c),
    }
    trained = smoke(schema)
    inventory = json.loads(subprocess.check_output(
        ["node", "--input-type=module", "-e",
         "import {SEARCH_INVENTORY} from './training/gym-maskable/search-inventory.mjs'; process.stdout.write(JSON.stringify(SEARCH_INVENTORY))"],
        cwd=str(REPO), text=True,
    ))
    report = {
        "audit": audit(),
        "parameters": parameters,
        "cost": costs,
        "smoke": trained,
        "search": inventory,
        "not_compared_to_old_mlp_speed": True,
    }
    (ROUND / "cost.json").write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({"parameters": parameters, "cost": costs, "smoke": trained}, indent=2))


if __name__ == "__main__":
    main()

"""Continue the accepted retrain-1 checkpoint for three new PPO seeds.

The PyTorch zip is loaded with its actor, value head, and optimizer state.
Each line then draws a new PPO seed. The match sequence, seats, and first-player
rule stay shared. The original zip and the ONNX graph are only read.
"""

from __future__ import annotations

import gc
import hashlib
import json
import subprocess
import time
from pathlib import Path

import numpy as np
import torch as th

from c1_seed_decision import sequence_mismatches, sequence_table
from continue_retrain1_decision import (
    ACTOR_CHECK_SEED,
    CONFIRM_RESULT_SHA256,
    ACCEPT_RESULT_SHA256,
    COST_GAMES,
    COST_SEEDS,
    COST_WALL_S,
    EVAL_GAMES,
    EVAL_N,
    EVAL_SEEDS,
    EVAL_WALL_S,
    LINE_NAMES,
    LINE_WALL_S,
    MANIFEST_SHA256,
    MATCH_BASES,
    MATCH_SPAN,
    MIRROR_GAMES,
    ONNX_SHA256,
    PASS_LABEL,
    PPO_SEEDS,
    PROBE_ALGO_SEED,
    PROBE_BASES,
    PROBE_SAMPLES,
    PROBE_SPAN,
    PROBE_WALL_S,
    RETRAIN_LOCK_SHA256,
    RETRAIN_RESULT_SHA256,
    START_SHA256,
    STEPS,
    TOTAL_WALL_S,
    eval_accepted,
    interval95,
    judge,
    probe_accepted,
    reserved_seeds,
    seed_conflicts,
)
from eval_phase2_round5 import load_policy
from eval_phase2_strength import (
    make_env,
    paired_rate_difference,
    play,
    reset_options,
    taipei_now,
    tasks_for,
    value_leaves_the_action,
)
from eval_round6 import student_p, t_stat
from gym_union_arena.env import (
    FAULTS,
    copy_diagnostics,
    diagnostic_names,
    select_diagnostics,
)
from train_phase2_c1_seeds import (
    REPO,
    count_lines,
    engine_lock,
    file_blob,
    opening_of,
    read_jsonl,
    records_ready,
    schema_v3,
    write_json,
)
from train_phase2_ppo import close_quiet, open_vec, value_is_trained
from train_phase2_round5 import SCHEMA_VERSION, locked_hyper, optimizer_tensors, stop_line
from train_round2 import sha256
from sb3_contrib import MaskablePPO

ROUND = REPO / "training" / "gym-maskable" / "runs" / "phase2-c1-continue"
LOCK = ROUND / "lock.json"
START = REPO / "training/gym-maskable/runs/phase2-c1-retrain/retrain-1/step-32768.zip"
ONNX = REPO / "training/gym-maskable/prototype/retrain1-32768.onnx"
MANIFEST = REPO / "training/gym-maskable/prototype/manifest.json"
FROZEN = {
    "start": (START, START_SHA256),
    "onnx": (ONNX, ONNX_SHA256),
    "manifest": (MANIFEST, MANIFEST_SHA256),
    "confirm-result": (
        REPO / "training/gym-maskable/runs/phase2-c1-confirm/result.json",
        CONFIRM_RESULT_SHA256,
    ),
    "accept-result": (
        REPO / "training/gym-maskable/runs/phase2-c1-v2-accept-662/result.json",
        ACCEPT_RESULT_SHA256,
    ),
    "retrain-result": (
        REPO / "training/gym-maskable/runs/phase2-c1-retrain/result.json",
        RETRAIN_RESULT_SHA256,
    ),
    "retrain-lock": (
        REPO / "training/gym-maskable/runs/phase2-c1-retrain/lock.json",
        RETRAIN_LOCK_SHA256,
    ),
}
SEATS = ((0, 0), (0, 1), (1, 0), (1, 1))
STOP_REASONS = set(FAULTS) | {"communication", "missing_digest", "unscored"}
HYPER_KEYS = (
    "learning_rate", "gamma", "gae_lambda", "clip_range", "n_epochs", "ent_coef",
    "vf_coef", "max_grad_norm", "target_kl", "n_envs", "n_steps", "batch_size",
)


def frozen_drift() -> list[str]:
    found = []
    for name, (path, expected) in FROZEN.items():
        if not path.is_file() or sha256(path) != expected:
            found.append(name)
    confirm = json.loads(FROZEN["confirm-result"][0].read_text(encoding="utf-8"))
    accept = json.loads(FROZEN["accept-result"][0].read_text(encoding="utf-8"))
    if confirm.get("status") != "未定":
        found.append("confirm-status")
    if accept.get("status") != "通過":
        found.append("accept-status")
    return found


def require_execution_tree() -> str:
    status = subprocess.check_output(["git", "status", "--porcelain"], cwd=REPO, text=True)
    if status.strip():
        raise SystemExit("the work tree is dirty; the execution SHA is not locked")
    return subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=REPO, text=True).strip()


def tensor_digest(rows) -> str:
    digest = hashlib.sha256()
    for name, value in rows:
        digest.update(str(name).encode())
        if th.is_tensor(value):
            array = value.detach().cpu().contiguous()
            digest.update(str(array.dtype).encode())
            digest.update(array.numpy().tobytes())
        else:
            digest.update(repr(value).encode())
    return digest.hexdigest()


def weight_digest(model) -> str:
    return tensor_digest(list(model.policy.state_dict().items()))


def optimizer_digest(model) -> str:
    state = model.policy.optimizer.state_dict()
    rows = []
    for index, group in state["state"].items():
        for key, value in group.items():
            rows.append((f"{index}:{key}", value))
    if not rows:
        raise RuntimeError("the optimizer state is empty")
    rows.sort(key=lambda item: item[0])
    return tensor_digest(rows)


def adam_steps(model) -> int:
    largest = 0
    for state in model.policy.optimizer.state.values():
        step = state.get("step")
        if step is None:
            continue
        value = int(step.detach().cpu().item() if th.is_tensor(step) else step)
        largest = max(largest, value)
    return largest


def rng_fingerprint() -> str:
    state = th.random.get_rng_state().cpu().numpy().tobytes()
    return hashlib.sha256(state).hexdigest()


def capture_model(model) -> dict:
    check = value_is_trained(model.policy)
    tensors = optimizer_tensors(model.policy)
    steps = adam_steps(model)
    if not check["requires_grad"] or not check["in_optimizer"] or tensors <= 0 or steps <= 0:
        raise RuntimeError(
            f"actor, value, and optimizer were not all restored: {check} tensors={tensors} steps={steps}"
        )
    if int(model.num_timesteps) != STEPS:
        raise RuntimeError(f"the checkpoint step count is {model.num_timesteps}")
    return {
        "weights": weight_digest(model),
        "optimizer": optimizer_digest(model),
        "optimizer_tensors": int(tensors),
        "adam_steps": int(steps),
        "loaded_timesteps": int(model.num_timesteps),
        "loaded_seed": None if model.seed is None else int(model.seed),
        "value": check,
    }


def load_start(envs):
    model = MaskablePPO.load(str(START), env=envs, device="cpu")
    # The class that records updates is installed by swapping the type. The
    # loaded object is already a MaskablePPO; RecordingPPO.train is bound by
    # reclassing after the weights and optimizer are in place.
    from train_phase2_c1_seeds import RecordingPPO
    model.__class__ = RecordingPPO
    model.log_dir = None
    model.measured_before = False
    model.effective_samples = 0
    model.pre_update_s = 0.0
    model.last_update_s = 0.0
    return model, capture_model(model)


def apply_ppo_seed(model, envs, algo_seed: int, bases, reference: dict) -> dict:
    before_weights = weight_digest(model)
    before_optimizer = optimizer_digest(model)
    before_rng = rng_fingerprint()
    if before_weights != reference["weights"] or before_optimizer != reference["optimizer"]:
        raise RuntimeError("this load does not match the frozen actor, value, and optimizer")
    model.set_random_seed(int(algo_seed))
    model.seed = int(algo_seed)
    after_rng = rng_fingerprint()
    if weight_digest(model) != before_weights or optimizer_digest(model) != before_optimizer:
        raise RuntimeError("setting the PPO seed changed the actor, value, or optimizer")
    if after_rng == before_rng:
        raise RuntimeError("the new PPO seed left the torch generator unchanged")
    model.num_timesteps = 0
    model.effective_samples = 0
    model.measured_before = False
    envs._seeds = list(bases)
    obs = np.asarray(envs.reset())
    model._last_obs = obs
    model._last_episode_starts = np.ones((len(bases),), dtype=bool)
    opening = opening_of(envs)
    for row, base in zip(opening, bases):
        if row["match_seed"] != int(base) or row["seat"] not in (0, 1) or row["first"] not in (0, 1):
            raise RuntimeError("the first reset did not use the shared match base")
    return {
        "loaded_seed": reference["loaded_seed"],
        "ppo_seed": int(algo_seed),
        "method": "MaskablePPO.set_random_seed after the checkpoint load",
        "optimizer_digest": before_optimizer,
        "weight_digest": before_weights,
        "optimizer_unchanged_by_reseed": True,
        "weights_unchanged_by_reseed": True,
        "torch_rng_sha256": after_rng,
        "counter": {
            "loaded_timesteps": STEPS,
            "round_counter_start": 0,
            "note": "this round counts only the new samples",
        },
        "opening": opening,
    }


def hyper_value(model, key: str) -> float:
    value = getattr(model, key)
    if key == "learning_rate":
        schedule = getattr(model, "lr_schedule", None)
        if schedule is not None:
            return float(schedule(1.0))
    if key == "clip_range" and callable(value):
        return float(value(1.0))
    return float(value)


def assert_hyper(model, hyper: dict) -> None:
    for key in HYPER_KEYS:
        if key == "n_envs":
            continue
        if abs(hyper_value(model, key) - float(hyper[key])) > 1e-12:
            raise RuntimeError(f"loaded {key} is not the locked hyperparameter")
    if int(hyper["n_envs"]) != 4:
        raise RuntimeError("the locked environment count is not 4")


def discard_zips(directory: Path) -> None:
    for path in directory.glob("*.zip"):
        path.unlink()


def _invalidate(record: dict, reason: str) -> None:
    record["complete"] = False
    record["stopped"] = reason
    record["endpoint_sha256"] = None
    directory = ROUND / str(record.get("name"))
    endpoint = directory / f"step-{STEPS}.zip"
    if endpoint.is_file():
        endpoint.unlink()
    if directory.is_dir():
        write_json(directory / "endpoint.json", {
            "endpoint": False,
            "reason": "not the fixed 32768-step endpoint",
        })


def run_segment(name, bases, span, algo_seed, samples, wall_s, hyper, schema, identity, reference, keep_weights: bool):
    from train_phase2_c1_seeds import LearnLog
    directory = ROUND / name
    if directory.exists():
        raise SystemExit(f"{name} already exists; it will not be resumed")
    directory.mkdir(parents=True)
    started = time.perf_counter()
    started_at = taipei_now()
    unix_start = time.time()
    before_diagnostics = diagnostic_names()
    envs = None
    log = None
    fault = None
    model = None
    rng = None
    try:
        envs = open_vec(list(bases), SCHEMA_VERSION)
        model, captured = load_start(envs)
        if captured["weights"] != reference["weights"] or captured["optimizer"] != reference["optimizer"]:
            raise RuntimeError("the checkpoint identity changed between loads")
        assert_hyper(model, hyper)
        rng = apply_ppo_seed(model, envs, algo_seed, bases, captured)
        write_json(directory / "rng.json", rng)
        model.log_dir = directory
        log = LearnLog(directory, list(bases), span, wall_s, started)
        try:
            model.learn(
                total_timesteps=int(samples), callback=log, progress_bar=False, reset_num_timesteps=False,
            )
        except Exception as error:
            fault = error
        table = None
        if log is not None:
            table, sequence_error = sequence_table(read_jsonl(directory / "games.jsonl"), bases, span)
            if sequence_error and fault is None:
                fault = RuntimeError(sequence_error)
        logged_steps = count_lines(directory / "steps.jsonl")
        updates = read_jsonl(directory / "updates.jsonl")
        update_count = sum(row.get("phase") == "update" for row in updates)
        before_count = sum(row.get("phase") == "before_first_update" for row in updates)
        optimizer_steps = sum(int(row.get("optimizer_steps") or 0) for row in updates if row.get("phase") == "update")
        expected_updates = int(samples) // PROBE_SAMPLES
        complete = (
            fault is None and log is not None and log.stopped is None and model is not None
            and int(model.effective_samples) == int(samples)
            and int(model.num_timesteps) == int(samples)
            and logged_steps == int(samples)
            and update_count == expected_updates
            and before_count == 1
            and optimizer_steps > 0
            and count_lines(directory / "legal.jsonl") >= int(samples) // 64
        )
        endpoint = directory / f"step-{samples}.zip"
        saved = False
        if complete and keep_weights:
            model.save(str(endpoint), exclude=["log_dir"])
            saved = endpoint.is_file() and sha256(endpoint) != START_SHA256
            complete = saved
        if keep_weights and not saved and model is not None:
            try:
                model.save(str(directory / "incomplete-snapshot.zip"), exclude=["log_dir"])
            except Exception:
                pass
            write_json(directory / "endpoint.json", {
                "endpoint": False,
                "reason": "not the fixed 32768-step endpoint",
            })
        reason = None
        if fault is not None:
            reason = getattr(fault, "reason", None) or str(fault)
        elif log is not None and log.stopped:
            reason = log.stopped
        elif not complete:
            reason = "short"
        if not complete:
            selected = select_diagnostics(
                before_diagnostics, getattr(fault, "path", None) if fault is not None else None,
            )
            copy_diagnostics(selected["paths"], directory / "diagnostics")
            stop_line(directory, reason or "incomplete", selected["record"])
        record = {
            "name": name,
            "ppo_seed": int(algo_seed),
            "optimizer": "restored-adam",
            "optimizer_tensors_at_start": reference["optimizer_tensors"],
            "adam_steps_at_start": reference["adam_steps"],
            "loaded_timesteps": STEPS,
            "new_samples": None if model is None else int(model.num_timesteps),
            "effective_samples": None if model is None else int(model.effective_samples),
            "interaction_steps": None if log is None else int(log.interaction),
            "games": None if log is None else int(log.games),
            "wins": None if log is None else int(log.wins),
            "losses": None if log is None else int(log.losses),
            "endings": {} if log is None else log.endings,
            "optimizer_steps": optimizer_steps,
            "rollout_s": None if log is None else round(float(np.sum(log.rollout_s)), 3),
            "update_s": None if model is None else round(float(model.last_update_s), 3),
            "pre_update_s": None if model is None else round(float(model.pre_update_s), 3),
            "complete": bool(complete),
            "stopped": reason,
            "monotonic_s": round(time.perf_counter() - started, 3),
            "started_at": started_at,
            "finished_at": taipei_now(),
            "unix_start": unix_start,
            "unix_end": time.time(),
            "program": identity["program"],
            "endpoint_sha256": sha256(endpoint) if saved else None,
            "rng": rng,
            "rss_mb": None if log is None else round(log.peak_kb / 1024, 1),
        }
        write_json(directory / "train.json", record)
        return record, rng["opening"] if rng else None, table
    except Exception as error:
        if model is not None and keep_weights and not (directory / "incomplete-snapshot.zip").is_file():
            try:
                model.save(str(directory / "incomplete-snapshot.zip"), exclude=["log_dir"])
            except Exception:
                pass
            write_json(directory / "endpoint.json", {
                "endpoint": False, "reason": "not the fixed 32768-step endpoint",
            })
        record = {
            "name": name,
            "ppo_seed": int(algo_seed),
            "complete": False,
            "stopped": str(error),
            "monotonic_s": round(time.perf_counter() - started, 3),
            "started_at": started_at,
            "finished_at": taipei_now(),
            "program": identity["program"],
            "endpoint_sha256": None,
            "rng": rng,
        }
        write_json(directory / "train.json", record)
        if not (directory / "stopped.json").is_file():
            write_json(directory / "stopped.json", {"reason": str(error), "resumable": False, "endpoint": False})
        return record, None, None
    finally:
        if log is not None:
            log.close()
        if envs is not None:
            close_quiet(envs)
        if not keep_weights:
            discard_zips(directory)
        gc.collect()


def reference_capture(hyper) -> dict:
    envs = open_vec([ACTOR_CHECK_SEED], SCHEMA_VERSION)
    try:
        model, captured = load_start(envs)
        assert_hyper(model, hyper)
        return captured
    finally:
        close_quiet(envs)
        gc.collect()


def rates_for(rows: list[dict], seeds) -> tuple[list | None, str | None]:
    grouped = {}
    for row in rows:
        grouped.setdefault(int(row["seed"]), []).append(row)
    if set(grouped) != set(int(seed) for seed in seeds):
        return None, "seeds differ from the locked eval seeds"
    rates = []
    for seed in seeds:
        group = grouped[int(seed)]
        if len(group) != 4:
            return None, f"seed {seed} does not have 4 games"
        if any(row.get("reason") != "normal" for row in group):
            return None, f"seed {seed} is not four normal endings"
        wins = sum(float(row.get("reward") or 0) > 0 for row in group)
        rates.append({"seed": int(seed), "wins": wins, "games": 4, "rate": wins / 4})
    return rates, None


def comparison_of(later, earlier, name: str) -> dict:
    diffs, missing = paired_rate_difference(later, earlier)
    if missing or len(diffs) != EVAL_N:
        return {"name": name, "complete": False, "n": len(diffs), "missing": missing, "mean": None, "p": None}
    values = [float(row["difference"]) for row in diffs]
    block = interval95(values)
    _mean, stat = t_stat(values)
    if stat is None or not np.isfinite(stat):
        probability = 1.0 if block["mean"] == 0 else 0.0
    else:
        probability = float(student_p(abs(stat), len(values) - 1))
    return {
        "name": name,
        "complete": True,
        "n": EVAL_N,
        "mean": block["mean"],
        "low": block["low"],
        "high": block["high"],
        "p": probability,
        "seeds_higher": sum(value > 0 for value in values),
        "seeds_lower": sum(value < 0 for value in values),
        "seeds_tie": sum(value == 0 for value in values),
        "diffs": diffs,
    }


def spec_of(name: str, path: Path | None) -> dict:
    return {"id": name, "kind": "C", "line": 1, "path": path, "stage": "ppo"}


def play_spec(spec, policy, seeds, deadline, handle) -> dict:
    def on_game(row, model_id=spec["id"]):
        row["model"] = model_id
        handle.write(json.dumps(row, ensure_ascii=False) + "\n")
        handle.flush()

    return play(
        tasks_for(spec, seeds), policy, "entity", SCHEMA_VERSION,
        deadline=deadline, on_game=on_game, stop_reasons=STOP_REASONS,
    )


def evaluate(schema, endpoints: list[dict], identity: dict) -> dict:
    started = time.perf_counter()
    started_at = taipei_now()
    unix_start = time.time()
    directory = ROUND / "eval"
    directory.mkdir(parents=True, exist_ok=True)
    check = make_env("entity", SCHEMA_VERSION)
    try:
        obs, _info = check.reset(options=reset_options(ACTOR_CHECK_SEED, 0, 0))
        policy = load_policy(spec_of("start", START), schema, {})
        value_leaves_the_action(policy, obs, check.action_masks())
        del policy
    finally:
        check.close()
    cost_started = time.perf_counter()
    cost_handle = (directory / "cost-games.jsonl").open("w", encoding="utf-8")
    try:
        policy = load_policy(spec_of("start", START), schema, {})
        policy.set_training_mode(False)
        cost = play_spec(
            spec_of("cost", START), policy, COST_SEEDS, cost_started + COST_WALL_S, cost_handle,
        )
    finally:
        cost_handle.close()
        gc.collect()
    cost_elapsed = time.perf_counter() - cost_started
    cost_games = [row for row in cost["games"] if row.get("reason") == "normal"]
    accepted, projected = eval_accepted(cost_elapsed, len(cost["games"]), len(cost_games) == COST_GAMES)
    cost_record = {
        "games": len(cost["games"]),
        "normal": len(cost_games),
        "monotonic_s": round(cost_elapsed, 3),
        "projected_s": None if projected is None else round(projected, 3),
        "accepted": bool(accepted),
        "weights": "not saved",
    }
    write_json(directory / "cost.json", cost_record)
    if not accepted:
        return {
            "complete": False,
            "reason": "eval projection exceeds 90 minutes" if projected is not None else "eval cost probe did not finish",
            "cost": cost_record,
            "games": 0,
            "started_at": started_at,
            "finished_at": taipei_now(),
            "monotonic_s": round(time.perf_counter() - started, 3),
            "unix_start": unix_start,
            "unix_end": time.time(),
            "program": identity["program"],
        }
    deadline = time.perf_counter() + EVAL_WALL_S
    handle = (directory / "games.jsonl").open("w", encoding="utf-8")
    played = []
    fault = None
    snapshots = []
    try:
        blocks = [("start", START)] + [(item["name"], Path(item["path"])) for item in endpoints]
        blocks.append(("mirror", None))
        for name, path in blocks:
            if time.perf_counter() >= deadline:
                fault = "wall"
                break
            policy = None
            if path is not None:
                policy = load_policy(spec_of(name, path), schema, {})
                policy.set_training_mode(False)
            print(f"eval {name}", flush=True)
            outcome = play_spec(spec_of(name, path), policy, EVAL_SEEDS, deadline, handle)
            del policy
            played.append({"id": name, "games": len(outcome["games"])})
            snapshots.extend(outcome.get("snapshots") or [])
            reasons = {row.get("reason") for row in outcome["games"]}
            if len(outcome["games"]) != EVAL_N * 4 or reasons != {"normal"}:
                fault = "short" if "wall" not in reasons and not (STOP_REASONS & reasons) else (
                    "fault" if (STOP_REASONS & reasons) else "short"
                )
                if any(row.get("reason") == "deadline" for row in outcome["games"]):
                    fault = "wall"
                break
        games = read_jsonl(directory / "games.jsonl")
    finally:
        handle.close()
        if snapshots:
            copy_diagnostics(snapshots, directory / "diagnostics")
        gc.collect()
    by_model = {}
    for row in games:
        by_model.setdefault(row.get("model"), []).append(row)
    start_rates, start_error = rates_for(by_model.get("start", []), EVAL_SEEDS)
    comparisons = []
    if start_rates is None:
        fault = fault or start_error
    else:
        for item in endpoints:
            later, error = rates_for(by_model.get(item["name"], []), EVAL_SEEDS)
            if later is None:
                comparisons.append({
                    "name": item["name"], "complete": False, "n": 0, "mean": None, "p": None, "reason": error,
                })
                fault = fault or error
            else:
                comparisons.append(comparison_of(later, start_rates, item["name"]))
    mirror_rows = by_model.get("mirror", [])
    mirror_ok = (
        len(mirror_rows) == MIRROR_GAMES and all(row.get("reason") == "normal" for row in mirror_rows)
    )
    if not mirror_ok:
        fault = fault or "mirror"
    complete = fault is None and len(comparisons) == 3 and all(row.get("complete") for row in comparisons) and mirror_ok
    return {
        "complete": complete,
        "reason": None if complete else fault,
        "cost": cost_record,
        "played": played,
        "games": len(games),
        "comparison_games": sum(len(by_model.get(item["name"], [])) for item in endpoints) + len(by_model.get("start", [])),
        "mirror_games": len(mirror_rows),
        "comparisons": comparisons,
        "started_at": started_at,
        "finished_at": taipei_now(),
        "monotonic_s": round(time.perf_counter() - started, 3),
        "unix_start": unix_start,
        "unix_end": time.time(),
        "program": identity["program"],
        "snapshots": [str(path) for path in snapshots],
    }


def segment_row(identity: dict, phase: str) -> dict:
    return {
        "phase": phase,
        "program": identity["program"],
        "engine_blob": file_blob("dist/universal-v2/engine.mjs"),
        "session_blob": file_blob("training/gym-maskable/session.mjs"),
        "start_sha256": sha256(START),
        "onnx_sha256": sha256(ONNX),
        "wall": taipei_now(),
        "unix_s": time.time(),
    }


def append_segment(row: dict) -> None:
    path = ROUND / "segments.jsonl"
    with path.open("a", encoding="utf-8") as handle:
        handle.write(json.dumps(row, ensure_ascii=False) + "\n")


def same_segment(identity: dict, baseline: dict) -> bool:
    current = segment_row(identity, "check")
    keys = ("program", "engine_blob", "session_blob", "start_sha256", "onnx_sha256")
    return all(current[key] == baseline[key] for key in keys)


def preflight(program: str) -> dict:
    drift = frozen_drift()
    if drift:
        raise SystemExit("frozen files changed before the run: " + ", ".join(drift))
    if sha256(START) != START_SHA256:
        raise SystemExit("the start checkpoint hash changed")
    ranges, points = reserved_seeds(REPO / "training" / "gym-maskable" / "runs")
    found = seed_conflicts(ranges, points)
    if found:
        raise SystemExit("locked seeds are already used: " + ", ".join(found[:12]))
    identity = engine_lock()
    if identity["program"] != program:
        raise SystemExit("the engine lock recorded a different program SHA")
    schema = schema_v3()
    hyper = locked_hyper()
    for key in HYPER_KEYS:
        if abs(float(hyper[key]) - float({
            "learning_rate": 0.0001, "gamma": 0.995, "gae_lambda": 0.95, "clip_range": 0.2,
            "n_epochs": 4, "ent_coef": 0.01, "vf_coef": 0.5, "max_grad_norm": 0.5,
            "target_kl": 0.02, "n_envs": 4, "n_steps": 128, "batch_size": 128,
        }[key])) > 1e-12:
            raise SystemExit(f"hyperparameter {key} is not the #659 value")
    with START.open("rb") as handle:
        import zipfile
        names = zipfile.ZipFile(handle).namelist()
    if "policy.pth" not in names or "policy.optimizer.pth" not in names:
        raise SystemExit("the start zip is missing the policy or the optimizer")
    return {"program": program, "engine": identity, "schema": schema, "hyper": hyper, "ranges": len(ranges), "points": len(points)}


def write_lock(ready: dict) -> None:
    ROUND.mkdir(parents=True, exist_ok=True)
    payload = {
        "round": "phase2-c1-continue",
        "accepted_for_probe": True,
        "training_started": False,
        "program": ready["program"],
        "engine": ready["engine"],
        "start": {
            "path": "training/gym-maskable/runs/phase2-c1-retrain/retrain-1/step-32768.zip",
            "sha256": START_SHA256,
            "onnx_sha256": ONNX_SHA256,
            "manifest_sha256": MANIFEST_SHA256,
            "frozen": True,
        },
        "schema_version": 3,
        "opponent": "official-v2",
        "reward": "learner-seat normal terminal +1/-1; step_cap and repeated_position bootstrap",
        "hyper": {key: ready["hyper"][key] for key in HYPER_KEYS},
        "new_samples_per_line": STEPS,
        "new_samples_total": STEPS * 3,
        "loaded_timesteps_not_counted": STEPS,
        "ppo_seeds": list(PPO_SEEDS),
        "probe_algo_seed": PROBE_ALGO_SEED,
        "match_bases": list(MATCH_BASES),
        "match_span": MATCH_SPAN,
        "match_rule": "match_seed = base + episode; the same sequence, seats, and first player for every PPO seed",
        "probe_bases": list(PROBE_BASES),
        "probe_span": PROBE_SPAN,
        "eval_seeds": list(EVAL_SEEDS),
        "cost_seeds": list(COST_SEEDS),
        "actor_check_seed": ACTOR_CHECK_SEED,
        "seats": [list(pair) for pair in SEATS],
        "games": {
            "start": 256, "continue-1": 256, "continue-2": 256, "continue-3": 256,
            "mirror": 256, "total": EVAL_GAMES,
        },
        "probe_wall_s": PROBE_WALL_S,
        "line_wall_s": LINE_WALL_S,
        "total_wall_s": TOTAL_WALL_S,
        "eval_wall_s": EVAL_WALL_S,
        "clock": "monotonic",
        "wall_clock": "recorded separately",
        "criterion": "three continuation-minus-start paired differences are positive and every Holm p is below 0.05",
        "pass_label": PASS_LABEL,
        "inventory": {"ranges": ready["ranges"], "points": ready["points"]},
        "started": taipei_now(),
        "unix_start": time.time(),
    }
    write_json(LOCK, payload)


def mark_training_started() -> None:
    payload = json.loads(LOCK.read_text(encoding="utf-8"))
    payload["training_started"] = True
    write_json(LOCK, payload)


def fmt(value) -> str:
    if value is None:
        return "—"
    return f"{float(value):.6f}"


def write_report(result: dict) -> None:
    lines = [
        "# retrain-1 續訓",
        "",
        f"判定：{result.get('status')}",
        "",
        f"執行 SHA：`{result.get('program')}`",
        f"起點：`{result.get('start_sha256')}`",
        "",
        "本輪只計算新增的 32768 筆有效樣本。起點原本的 32768 不計入。三條線載入同一份 actor、value 與 optimizer，再各自設定新的 PPO 亂數。",
        "",
        "## 探針",
        "",
    ]
    probe = result.get("probe") or {}
    lines.append(
        f"有效樣本 {probe.get('samples')}，單調時間 {probe.get('elapsed_s')} 秒，投影單線 {probe.get('projected_line_s')} 秒。"
    )
    lines.append(f"探針權重：{probe.get('weights', '—')}。")
    lines.extend(["", "## 訓練", ""])
    for row in result.get("lines") or []:
        lines.append(
            f"- {row.get('name')}：新增樣本 {row.get('new_samples')}，互動步 {row.get('interaction_steps')}，"
            f"完成場次 {row.get('games')}，停止 {row.get('stopped') or '無'}，單調時間 {row.get('monotonic_s')} 秒，"
            f"牆鐘 {row.get('started_at')} → {row.get('finished_at')}。"
        )
    lines.extend(["", "## 評估", ""])
    evaluation = result.get("evaluation") or {}
    cost = evaluation.get("cost") or {}
    lines.append(
        f"成本探針 {cost.get('games')} 局，單調時間 {cost.get('monotonic_s')} 秒，投影 {cost.get('projected_s')} 秒。"
    )
    lines.append(
        f"正式對局 {evaluation.get('games')}，其中比較 {evaluation.get('comparison_games')}，鏡像 {evaluation.get('mirror_games')}。"
    )
    lines.extend(["", "## 配對差（續訓後 − 續訓前）", ""])
    decision = result.get("decision") or {}
    for row in decision.get("lines") or []:
        lines.append(
            f"- {row.get('name')}：平均差 {fmt(row.get('mean'))}，95% 區間 [{fmt(row.get('low'))}, {fmt(row.get('high'))}]，"
            f"雙側 p {fmt(row.get('p'))}，Holm p {fmt(row.get('holm'))}。"
        )
    lines.extend([
        "",
        "三條差都為正，而且三個 Holm p 都低於 0.05，才標示三條均通過。完整但未達條件為未定。資料不完整為未完成。",
        "",
        f"#660 確認結果維持 {result.get('confirm_status')}。#663 驗收結果維持 {result.get('accept_status')}。",
        "本輪不合併，也不部署。",
        "",
    ])
    (ROUND / "REPORT.md").write_text("\n".join(lines), encoding="utf-8")


def execute(ready: dict) -> dict:
    identity = {"program": ready["program"]}
    baseline = segment_row(identity, "start")
    append_segment(baseline)
    reference = reference_capture(ready["hyper"])
    probe_record, _opening, _table = run_segment(
        "probe", PROBE_BASES, PROBE_SPAN, PROBE_ALGO_SEED, PROBE_SAMPLES, PROBE_WALL_S,
        ready["hyper"], ready["schema"], identity, reference, False,
    )
    probe_dir = ROUND / "probe"
    records_ok = records_ready(probe_dir, PROBE_SAMPLES) and probe_record.get("complete")
    accepted, projected = probe_accepted(
        probe_record.get("monotonic_s") if probe_record.get("monotonic_s") is not None else 1e9,
        probe_record.get("new_samples") or 0,
        probe_record.get("rollout_s") if probe_record.get("rollout_s") is not None else -1,
        probe_record.get("update_s") if probe_record.get("update_s") is not None else -1,
        probe_record.get("pre_update_s") if probe_record.get("pre_update_s") is not None else -1,
        bool(records_ok),
    )
    probe_public = {
        "samples": probe_record.get("new_samples"),
        "elapsed_s": probe_record.get("monotonic_s"),
        "projected_line_s": None if projected is None else round(float(projected), 3),
        "accepted": bool(accepted),
        "weights": "discarded",
        "stopped": probe_record.get("stopped"),
        "started_at": probe_record.get("started_at"),
        "finished_at": probe_record.get("finished_at"),
    }
    write_json(probe_dir / "probe.json", probe_public)
    result = {
        "status": "未完成",
        "program": ready["program"],
        "start_sha256": START_SHA256,
        "probe": probe_public,
        "lines": [],
        "evaluation": None,
        "decision": None,
    }
    if not accepted:
        result["reason"] = "the probe projection exceeds the formal budget"
        return result
    if not same_segment(identity, baseline):
        result["reason"] = "the program or engine changed after the probe"
        return result
    mark_training_started()
    train_origin = time.perf_counter()
    reference_opening = None
    reference_table = None
    fingerprints = []
    lines = []
    for name, algo_seed in zip(LINE_NAMES, PPO_SEEDS):
        if not same_segment(identity, baseline):
            lines.append({"name": name, "complete": False, "stopped": "version"})
            break
        remaining = TOTAL_WALL_S - (time.perf_counter() - train_origin)
        if remaining < float(projected):
            lines.append({
                "name": name, "complete": False, "stopped": "budget",
                "new_samples": 0, "note": "remaining monotonic budget is below the projection",
            })
            break
        append_segment(segment_row(identity, name))
        record, opening, table = run_segment(
            name, MATCH_BASES, MATCH_SPAN, algo_seed, STEPS, min(LINE_WALL_S, remaining),
            ready["hyper"], ready["schema"], identity, reference, True,
        )
        if reference_opening is None:
            reference_opening = opening
        elif opening != reference_opening:
            _invalidate(record, "opening seat sequence differs across PPO seeds")
        if table is not None and reference_table is not None:
            mismatch = sequence_mismatches(reference_table, table)
            if mismatch:
                _invalidate(record, "a later match seed changed seat or first")
        elif table is not None:
            reference_table = table
        fingerprint = (record.get("rng") or {}).get("torch_rng_sha256")
        if fingerprint in fingerprints:
            _invalidate(record, "two lines share a PPO generator state")
        if fingerprint:
            fingerprints.append(fingerprint)
        lines.append(record)
        write_json(ROUND / name / "train.json", record)
        if record.get("stopped") in {
            "opening seat sequence differs across PPO seeds",
            "a later match seed changed seat or first",
            "two lines share a PPO generator state",
        }:
            break
    result["lines"] = lines
    if len(lines) != 3 or any(not row.get("complete") for row in lines):
        result["reason"] = "a continuation line did not reach the fixed endpoint"
        return result
    endpoints = []
    for row in lines:
        path = ROUND / row["name"] / f"step-{STEPS}.zip"
        if sha256(path) != row.get("endpoint_sha256"):
            result["reason"] = "an endpoint hash changed before evaluation"
            return result
        endpoints.append({"name": row["name"], "path": path})
    evaluation = evaluate(ready["schema"], endpoints, identity)
    result["evaluation"] = {
        key: value for key, value in evaluation.items() if key != "comparisons"
    }
    if not evaluation.get("complete"):
        result["reason"] = evaluation.get("reason") or "evaluation incomplete"
        result["decision"] = judge([
            {"name": name, "complete": False, "n": 0, "mean": None, "p": None}
            for name in LINE_NAMES
        ])
        return result
    decision = judge(evaluation["comparisons"])
    result["decision"] = decision
    result["status"] = decision["label"]
    return result


def main() -> None:
    if LOCK.is_file():
        raise SystemExit("continuation lock exists; this round will not be resumed or overwritten")
    program = require_execution_tree()
    ready = preflight(program)
    write_lock(ready)
    try:
        result = execute(ready)
    except Exception as error:
        result = {
            "status": "未完成",
            "program": program,
            "start_sha256": START_SHA256,
            "reason": str(error),
            "probe": None,
            "lines": [],
            "evaluation": None,
            "decision": {"label": "未完成", "lines": []},
        }
    drift = frozen_drift()
    if drift:
        result["status"] = "未完成"
        result["frozen_drift"] = drift
    confirm = json.loads(FROZEN["confirm-result"][0].read_text(encoding="utf-8"))
    accept = json.loads(FROZEN["accept-result"][0].read_text(encoding="utf-8"))
    result["confirm_status"] = confirm.get("status")
    result["accept_status"] = accept.get("status")
    result["finished_at"] = taipei_now()
    write_json(ROUND / "result.json", result)
    write_report(result)
    print(json.dumps({"status": result.get("status"), "reason": result.get("reason")}, ensure_ascii=False), flush=True)


if __name__ == "__main__":
    main()

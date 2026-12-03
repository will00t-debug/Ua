"""Round 5: the same locked MaskablePPO hyperparameters on schema v3.

Each line starts from its phase-2 BC snapshot. Round 4 PPO weights and their
optimizer state are not loaded. A representation fault stops that line.
The historical default schema remains version 2, and phase2-round4 is only read.
"""

from __future__ import annotations

import json
import time
from pathlib import Path

import numpy as np
import torch as th

from eval_phase2_strength import seed_is_reserved
from gym_union_arena.env import (
    TrainingAbort,
    copy_diagnostics,
    copy_once,
    diagnostic_names,
    select_diagnostics,
)
from gym_union_arena.paired_data import schema_from_node
from gym_union_arena.segment_journal import (
    SegmentJournal,
    discard_record,
    program_version,
    resume_record,
    start_record,
)
from train_phase2_bc import make_policy
from train_phase2_ppo import (
    BC_SHA256,
    LINES,
    REPO,
    STEPS,
    Trace,
    actor_view,
    bc_path,
    close_quiet,
    install_bc,
    latest_snapshot,
    load_bc,
    make_model,
    open_vec,
    project_seconds,
    run_rollout,
    sha256,
    value_is_trained,
    views_match,
)
from train_round2 import sha256 as file_sha

ROUND = REPO / "training" / "gym-maskable" / "runs" / "phase2-round5"
ROUND4_LOCK = REPO / "training" / "gym-maskable" / "runs" / "phase2-round4" / "train-lock.json"
SCHEMA_VERSION = 3
MATCH_BASE = 782000
MATCH_SPAN = 8000
MATCH_END = 973999
OFFICIAL_SEEDS = list(range(580016, 580032))
EVAL_PROBE = 580032
TRANSFER = (
    (580033, 0, 0),
    (580033, 1, 0),
    (580034, 0, 0),
    (580034, 1, 0),
    (580035, 0, 1),
)
PROBE_B = (580400, 580650, 580900, 581150)
PROBE_C = (581200, 581450, 581700, 581950)
FEASIBLE_S = 4 * 60 * 60
RSS_CAP_MB = 8192
EXPECTED_HYPER = {
    "learning_rate": 0.0001,
    "gamma": 0.995,
    "gae_lambda": 0.95,
    "clip_range": 0.2,
    "n_epochs": 4,
    "ent_coef": 0.01,
    "vf_coef": 0.5,
    "max_grad_norm": 0.5,
    "target_kl": 0.02,
    "n_envs": 4,
    "n_steps": 128,
    "batch_size": 128,
}


def locked_hyper() -> dict:
    if not ROUND4_LOCK.is_file():
        raise SystemExit("phase2-round4 train-lock.json is missing")
    lock = json.loads(ROUND4_LOCK.read_text(encoding="utf-8"))
    hyper = dict(lock["hyper"])
    for key, value in EXPECTED_HYPER.items():
        if abs(float(hyper[key]) - float(value)) > 1e-12:
            raise SystemExit(f"locked hyper {key} is {hyper[key]}, expected {value}")
    return hyper


def match_bases() -> dict:
    found = {}
    slot = 0
    for kind, line in LINES:
        chosen = []
        for _env in range(4):
            base = MATCH_BASE + slot * MATCH_SPAN
            if base + MATCH_SPAN - 1 > MATCH_END:
                raise SystemExit("match seeds leave 782000-973999")
            chosen.append(base)
            slot += 1
        found[f"{kind}-line-{line}"] = chosen
    last = found["C-line-3"][-1]
    if last + MATCH_SPAN - 1 != MATCH_END:
        raise SystemExit(f"match span ends at {last + MATCH_SPAN - 1}")
    return found


def occupied_points() -> list[int]:
    points = [EVAL_PROBE]
    for seed, _seat, _first in TRANSFER:
        points.append(seed)
    for base in PROBE_B + PROBE_C:
        points.extend((base, base + 1, base + 2))
    return points


def historical_reservation():
    from eval_phase2_strength import reserved_seeds
    return reserved_seeds(("phase2-round3", "phase2-round5"))


def assert_seeds_free() -> None:
    ranges, points = historical_reservation()
    for seed in OFFICIAL_SEEDS + occupied_points() + [MATCH_BASE, MATCH_END]:
        if seed_is_reserved(seed, ranges, points):
            raise SystemExit(f"seed {seed} is already reserved")
    if any(not (MATCH_END < low or MATCH_BASE > high) for low, high in ranges):
        raise SystemExit("782000-973999 overlaps a reserved range")
    if any(not (580031 < low or 580016 > high) for low, high in ranges):
        raise SystemExit("580016-580031 overlaps a reserved range")


def write_seed_plan() -> None:
    payload = {
        "round": "phase2-round5",
        "schema_version": SCHEMA_VERSION,
        "excluded_match_seeds": [[MATCH_BASE, MATCH_END]],
        "probe_seeds": occupied_points(),
        "seeds": [OFFICIAL_SEEDS[0], OFFICIAL_SEEDS[-1]],
        "note": "Eval is 580016-580031. Training matches are 782000-973999. Probe seeds are points.",
    }
    ROUND.mkdir(parents=True, exist_ok=True)
    (ROUND / "seed-plan.json").write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8")


def schema_v3() -> dict:
    schema = schema_from_node(REPO, SCHEMA_VERSION)
    if int(schema["version"]) != 3 or int(schema["outsideCap"]) != 50:
        raise SystemExit("round 5 requires schema v3 with a 50-card outside zone")
    if int(schema["actionDim"]) <= 3815 or int(schema["obsDim"]) != schema_from_node(REPO, 2)["obsDim"]:
        raise SystemExit("schema v3 did not keep the version 2 observation width")
    return schema


def confirm_hashes() -> dict:
    found = {}
    for kind, line in LINES:
        path = bc_path(kind, line)
        digest = sha256(path)
        name = f"{kind}-line-{line}"
        if digest != BC_SHA256[name]:
            raise SystemExit(f"{name} hash changed")
        found[name] = digest
    return found


def confirm_transfer(schema3: dict) -> list:
    schema2 = schema_from_node(REPO, 2)
    blobs = {}
    policies2 = {}
    policies3 = {}
    for kind, line in LINES:
        name = f"{kind}-line-{line}"
        blob = load_bc(bc_path(kind, line))
        blobs[name] = blob
        left = make_policy(kind, schema2, int(blob["seed"]))
        right = make_policy(kind, schema3, int(blob["seed"]))
        left.load_state_dict(blob["state"])
        right.load_state_dict(blob["state"])
        policies2[name] = left
        policies3[name] = right
    from gym_union_arena.env import LegalActionGuard, UnionArenaSingleDeckEnv
    checked = []
    for seed, seat, first in TRANSFER:
        env2 = LegalActionGuard(UnionArenaSingleDeckEnv(
            opponent="rule", representation="entity", entity_version=2,
            randomize_first=False, randomize_seat=False, seat=seat,
            max_steps=8, timeout_s=60, seed_base=seed,
        ))
        env3 = LegalActionGuard(UnionArenaSingleDeckEnv(
            opponent="rule", representation="entity", entity_version=3,
            randomize_first=False, randomize_seat=False, seat=seat,
            max_steps=8, timeout_s=60, seed_base=seed,
        ))
        try:
            options = {"match_seed": seed, "seat": seat, "first": first}
            obs2, _info2 = env2.reset(options=options)
            obs3, _info3 = env3.reset(options=options)
            if not np.array_equal(obs2, obs3):
                raise SystemExit(f"old-range observation changed at {seed},{seat},{first}")
            mask2 = env2.action_masks()
            mask3 = env3.action_masks()
            if mask2.shape != (3815,) or not np.array_equal(mask3[:3815], mask2):
                raise SystemExit(f"old-range legal actions changed at {seed},{seat},{first}")
            wide = np.zeros(mask3.shape, dtype=bool)
            wide[:3815] = mask2
            for name, blob in blobs.items():
                kind = name.split("-")[0]
                left = actor_view(policies2[name], obs2, mask2)
                right = actor_view(policies3[name], obs3, wide)
                if left["action"] != right["action"]:
                    raise SystemExit(f"{name} deterministic action changed at {seed}")
                if not np.allclose(left["logits"], right["logits"][:3815], rtol=0, atol=1e-5):
                    raise SystemExit(f"{name} logits changed at {seed}")
                if not np.allclose(right["logits"][3815:], -1e8):
                    raise SystemExit(f"{name} extra logits were written at {seed}")
                del kind
            checked.append({"seed": seed, "seat": seat, "first": first, "lines": list(blobs)})
        finally:
            env2.close()
            env3.close()
    return checked


def journal_totals(rows: list) -> tuple[int, int, int, float | None]:
    segment = 0
    valid = 0
    discarded = 0
    elapsed = None
    for row in rows:
        if isinstance(row.get("segment_id"), int):
            segment = max(segment, int(row["segment_id"]))
        block = row.get("cumulative") or {}
        if isinstance(block.get("valid_samples"), int):
            valid = int(block["valid_samples"])
        if isinstance(block.get("discarded_steps"), int):
            discarded = int(block["discarded_steps"])
        if isinstance(block.get("elapsed_s"), (int, float)):
            elapsed = float(block["elapsed_s"])
    return segment, valid, discarded, elapsed


def optimizer_tensors(policy) -> int:
    total = 0
    for state in policy.optimizer.state.values():
        total += len(state)
    return total


def harvest_diagnostic(before: set[str], preferred: str | None = None, directory: Path | None = None) -> dict:
    """This round's snapshot. New names only; the error path wins when it is one of them."""
    return select_diagnostics(before, preferred, directory)["record"]


def stop_line(line_dir: Path, reason: str, diagnostic: dict) -> None:
    kept = "unrecorded"
    source = diagnostic.get("path")
    allowed = set(diagnostic.get("snapshots") or [])
    position = line_dir / "fault-position.json"
    if source and source != "unrecorded" and Path(source).name in allowed:
        copy_once(Path(source), position)
        if position.is_file():
            try:
                kept = str(position.relative_to(REPO))
            except ValueError:
                kept = str(position)
    payload = {
        "reason": reason,
        "diagnostic": kept,
        "match_seed": diagnostic.get("match_seed", "unrecorded"),
        "seat": diagnostic.get("seat", "unrecorded"),
        "first": diagnostic.get("first", "unrecorded"),
        "error": diagnostic.get("error", "unrecorded"),
        "snapshots": list(diagnostic.get("snapshots") or []),
        "resumable": False,
    }
    if kept == "unrecorded":
        payload["snapshot"] = diagnostic.get("snapshot") or "未取得快照"
    stopped = line_dir / "stopped.json"
    if not stopped.exists():
        stopped.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def probe(schema: dict, hyper: dict) -> dict:
    rows = []
    for kind, bases in (("B", PROBE_B), ("C", PROBE_C)):
        print(f"probe {kind} schema v3", flush=True)
        measured = run_rollout(
            schema, kind, 1, hyper, list(bases), 194499,
            entity_version=SCHEMA_VERSION, probe_root=ROUND / "probe",
        )
        rollout = int(hyper["n_steps"]) * int(hyper["n_envs"])
        row = {"kind": kind, "bases": list(bases), **measured}
        if not measured.get("fault"):
            per_line = project_seconds(measured["rollout_s"], measured["update_s"], rollout)
            row["projected_line_s"] = round(per_line, 1)
        rows.append(row)
        print(json.dumps({key: row[key] for key in row if key != "updates"}, ensure_ascii=False), flush=True)
    return {"measurements": rows}


def write_lock(schema: dict, hyper: dict, measured: dict, hashes: dict) -> dict:
    usable = [row for row in measured["measurements"] if not row.get("fault") and row.get("projected_line_s")]
    if len(usable) != 2:
        payload = {"accepted": False, "measurements": measured["measurements"]}
        (ROUND / "probe.json").write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8")
        raise SystemExit("the v3 cost probe did not finish both backbones")
    by_kind = {row["kind"]: row for row in usable}
    six = 3 * by_kind["B"]["projected_line_s"] + 3 * by_kind["C"]["projected_line_s"]
    rss = max(float(by_kind["B"]["rss_mb"]), float(by_kind["C"]["rss_mb"]))
    fits = six <= FEASIBLE_S and rss <= RSS_CAP_MB
    slower = max(by_kind["B"]["projected_line_s"], by_kind["C"]["projected_line_s"])
    lock = {
        "accepted": bool(fits),
        "round": "phase2-round5",
        "schema_version": int(schema["version"]),
        "action_dim": int(schema["actionDim"]),
        "obs_dim": int(schema["obsDim"]),
        "outside_cap": int(schema["outsideCap"]),
        "steps": STEPS,
        "hyper": hyper,
        "hyper_source": "training/gym-maskable/runs/phase2-round4/train-lock.json",
        "projected_line_s": round(six / 6, 1),
        "projected_six_s": round(six, 1),
        "line_wall_cap_s": round(slower * 1.75 + 180, 1),
        "rss_mb": rss,
        "rss_cap_mb": RSS_CAP_MB,
        "feasible_s": FEASIBLE_S,
        "ppo_seeds": {"1": 194491, "2": 194492, "3": 194493},
        "match_bases": match_bases(),
        "official_seeds": [OFFICIAL_SEEDS[0], OFFICIAL_SEEDS[-1]],
        "opponent": "official-v2",
        "reward": "learner-seat normal terminal +1/-1; step_cap and repeated_position bootstrap; representation faults stop the line",
        "bc_sha256": hashes,
        "started_from": "phase2-round2 BC snapshots",
        "continuation": "none; round 4 PPO weights and optimizer are not loaded",
        "stop": "Stop at 32768. A representation fault stops that line and keeps the fault position. Do not change truncation, capacity, or reward to fill the remaining steps.",
    }
    (ROUND / "probe.json").write_text(json.dumps({
        "accepted": lock["accepted"], "measurements": measured["measurements"],
    }, indent=2) + "\n", encoding="utf-8")
    if not fits:
        (ROUND / "train-lock.json").write_text(json.dumps(lock, indent=2) + "\n", encoding="utf-8")
        raise SystemExit("v3 projection does not fit the time or memory budget")
    (ROUND / "train-lock.json").write_text(json.dumps(lock, indent=2) + "\n", encoding="utf-8")
    return lock


def train_lines(schema: dict, lock: dict) -> None:
    hyper = lock["hyper"]
    program = program_version(REPO)
    bases_of = lock["match_bases"]
    for kind, line in LINES:
        name = f"{kind}-line-{line}"
        line_dir = ROUND / "ppo" / name
        final = line_dir / f"step-{STEPS}.zip"
        if final.is_file():
            print(f"skip {name}; endpoint already exists", flush=True)
            continue
        if (line_dir / "stopped.json").is_file():
            print(f"skip {name}; a fault already stopped this line", flush=True)
            continue
        line_dir.mkdir(parents=True, exist_ok=True)
        source = bc_path(kind, line)
        blob = load_bc(source)
        bases = [int(item) for item in bases_of[name]]
        journal = SegmentJournal(line_dir / "segments.jsonl")
        prior = journal.read()
        segment, valid_total, discarded_total, elapsed_base = journal_totals(prior)
        interaction_base = 0
        for row in reversed(prior):
            block = row.get("cumulative") or {}
            if isinstance(block.get("interaction_steps"), int):
                interaction_base = int(block["interaction_steps"])
                break
        before_diagnostics = diagnostic_names()
        envs = open_vec(bases, SCHEMA_VERSION)
        if int(envs.action_space.n) != int(schema["actionDim"]):
            close_quiet(envs)
            raise SystemExit(f"{name} action width is not schema v3")
        started = time.perf_counter()
        snapshot = latest_snapshot(line_dir)
        try:
            if snapshot is None:
                valid_total = 0
                discarded_total = 0
                interaction_base = 0
                model = make_model(envs, schema, kind, int(lock["ppo_seeds"][str(line)]), hyper)
                install_bc(model.policy, blob["state"])
                check = value_is_trained(model.policy)
                if not check["requires_grad"] or not check["in_optimizer"] or optimizer_tensors(model.policy) != 0:
                    raise SystemExit(f"{name} did not start from a new optimizer")
                if int(model.num_timesteps) != 0:
                    raise SystemExit(f"{name} did not start at step 0")
                envs._seeds = list(bases)
                obs_batch = np.asarray(envs.reset())
                model._last_obs = obs_batch
                model._last_episode_starts = np.ones((len(bases),), dtype=bool)
                mask = np.asarray(envs.env_method("action_masks")[0])
                reference = make_policy(kind, schema, int(blob["seed"]))
                reference.load_state_dict(blob["state"])
                if not views_match(actor_view(model.policy, obs_batch[0], mask), actor_view(reference, obs_batch[0], mask)):
                    raise SystemExit(f"{name} 0-step actor does not match its BC snapshot")
                segment = max(segment + 1, 1)
                journal.append(start_record(
                    seeds=bases, program=program, schema_version=SCHEMA_VERSION,
                    bc_sha256=file_sha(source), segment_id=segment,
                ))
                history_complete = True
                origin = started
            else:
                if ROUND not in snapshot[1].resolve().parents:
                    raise SystemExit(f"{name} refused a snapshot outside phase2-round5")
                model = th_load_model(snapshot[1], envs)
                model.num_timesteps = int(snapshot[0])
                envs._seeds = list(bases)
                obs_batch = np.asarray(envs.reset())
                model._last_obs = obs_batch
                model._last_episode_starts = np.ones((len(bases),), dtype=bool)
                journal.append(resume_record(
                    int(snapshot[0]), bases, program, process_s=0.0, segment_id=segment + 1,
                ))
                segment += 1
                history_complete = elapsed_base is not None
                origin = started if elapsed_base is None else started - float(elapsed_base)
                print(f"resume {name} from this round's step {snapshot[0]}", flush=True)
            trace = Trace(
                line_dir, float(lock["line_wall_cap_s"]), journal, bases, program,
                int(hyper["n_steps"]) * int(hyper["n_envs"]),
                origin=origin, history_complete=history_complete,
                games_path=line_dir / "games.jsonl", segment_id=segment,
                valid_total=valid_total, discarded_total=discarded_total,
                interaction_base=interaction_base,
            )
            fault = None
            try:
                model.learn(
                    total_timesteps=STEPS - int(model.num_timesteps),
                    callback=trace, progress_bar=False, reset_num_timesteps=False,
                )
            except (TrainingAbort, EOFError, BrokenPipeError) as error:
                fault = error
            if fault is not None or trace.stopped:
                preferred = getattr(fault, "path", None) if fault is not None else None
                selected = select_diagnostics(before_diagnostics, preferred)
                diagnostic = selected["record"]
                copy_diagnostics(selected["paths"], line_dir / "diagnostics")
                reason = getattr(fault, "reason", None) or diagnostic["reason"] or trace.stopped or "worker-exit"
                view = trace.discard_view()
                journal.append(discard_record(
                    interaction_steps=view["interaction_delta"],
                    fault=str(reason),
                    seeds=bases,
                    program=program,
                    cumulative_s=(time.perf_counter() - origin) if history_complete else "unrecorded",
                    process_s=time.perf_counter() - started,
                    segment_id=view["segment_id"],
                    discarded_steps_delta=view["discarded_steps_delta"],
                    interaction_delta=view["interaction_delta"],
                    valid_samples_total=view["valid_samples_total"],
                    model_steps_total=view["model_steps_total"],
                    discarded_steps_total=view["discarded_steps_total"],
                    interaction_total=view["interaction_total"],
                    diagnostic=diagnostic.get("path", "unrecorded"),
                ))
                stop_line(line_dir, str(reason), diagnostic)
                write_train_record(
                    line_dir, name, kind, line, source, blob, lock, model, trace, started, False, reason,
                )
                print(f"{name} stopped: {reason}", flush=True)
                continue
            if int(model.num_timesteps) != STEPS:
                write_train_record(
                    line_dir, name, kind, line, source, blob, lock, model, trace, started, False, "short",
                )
                print(f"{name} ended at {model.num_timesteps}", flush=True)
                continue
            model.save(str(final))
            write_train_record(
                line_dir, name, kind, line, source, blob, lock, model, trace, started, True, None,
            )
            print(f"done {name}", flush=True)
        finally:
            close_quiet(envs)


def th_load_model(path: Path, envs):
    from sb3_contrib import MaskablePPO
    return MaskablePPO.load(str(path), env=envs, device="cpu")


def read_jsonl(path: Path) -> list:
    if not path.is_file():
        return []
    return [json.loads(line) for line in path.read_text(encoding="utf-8").splitlines() if line.strip()]


def write_train_record(line_dir, name, kind, line, source, blob, lock, model, trace, started, complete, stopped):
    games = read_jsonl(line_dir / "games.jsonl")
    wins = sum(row.get("result") == "win" for row in games)
    losses = sum(row.get("result") == "loss" for row in games)
    rows = read_jsonl(line_dir / "segments.jsonl")
    _segment, valid_total, discarded_total, _elapsed = journal_totals(rows)
    interaction = "unrecorded"
    for row in reversed(rows):
        block = row.get("cumulative") or {}
        if isinstance(block.get("interaction_steps"), int):
            interaction = int(block["interaction_steps"])
            break
    record = {
        "name": name,
        "kind": kind,
        "line": line,
        "round": "phase2-round5",
        "schema_version": SCHEMA_VERSION,
        "bc": str(source.relative_to(REPO)),
        "bc_sha256": file_sha(source),
        "bc_epoch": int(blob["epoch"]),
        "bc_algo_seed": int(blob["seed"]),
        "ppo_seed": int(lock["ppo_seeds"][str(line)]),
        "optimizer": "see-segments",
        "steps": int(model.num_timesteps),
        "complete": bool(complete),
        "stopped": stopped,
        "wall_s": round(time.perf_counter() - started, 1),
        "endings": dict(trace.endings),
        "games_file": str((line_dir / "games.jsonl").relative_to(REPO)),
        "games": len(games),
        "wins": wins,
        "losses": losses,
        "unscored": sum(row.get("result") == "unscored" for row in games),
        "valid_samples": valid_total,
        "discarded_steps": discarded_total,
        "interaction_steps": interaction,
        "updates": trace.updates,
        "rollout_s": [round(value, 3) for value in trace.rollout_s],
        "update_s": [round(value, 3) for value in trace.update_s],
        "rss_mb": round(trace.peak_kb / 1024, 1),
        "segments": str((line_dir / "segments.jsonl").relative_to(REPO)),
        "program": program_version(REPO),
        "endpoint_sha256": file_sha(line_dir / f"step-{STEPS}.zip") if complete else None,
    }
    (line_dir / "train.json").write_text(json.dumps(record, indent=2) + "\n", encoding="utf-8")


def main() -> None:
    command = __import__("sys").argv[1] if len(__import__("sys").argv) > 1 else "probe"
    schema = schema_v3()
    hashes = confirm_hashes()
    if command == "preflight":
        assert_seeds_free()
        checked = confirm_transfer(schema)
        print(json.dumps({"hashes": hashes, "positions": len(checked)}, ensure_ascii=False), flush=True)
        return
    if command == "probe":
        assert_seeds_free()
        confirm_transfer(schema)
        write_seed_plan()
        hyper = locked_hyper()
        measured = probe(schema, hyper)
        write_lock(schema, hyper, measured, hashes)
        print("locked", flush=True)
        return
    if command == "train":
        lock_path = ROUND / "train-lock.json"
        if not lock_path.is_file():
            raise SystemExit("train-lock.json is missing")
        lock = json.loads(lock_path.read_text(encoding="utf-8"))
        if not lock.get("accepted") or int(lock.get("schema_version")) != 3:
            raise SystemExit("the lock is not an accepted schema v3 run")
        train_lines(schema, lock)
        return
    raise SystemExit("use preflight, probe, or train")


if __name__ == "__main__":
    main()

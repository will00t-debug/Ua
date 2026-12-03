"""Frozen A/B/C lines from the phase-2 BC run, against official v2.

No weight is updated. Value does not choose the action. The actor is the
deterministic legal action. Official v2, its weights, and the rules stay as
they are. The seed count is locked from wall clock before any official win
rate is written.
"""

from __future__ import annotations

import json
import math
import os
import re
import resource
import subprocess
import sys
import time
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

import numpy as np
import torch

PYTHON = Path(__file__).resolve().parent
REPO = PYTHON.parents[2]
os.environ["PYTHONPATH"] = str(PYTHON) + os.pathsep + os.environ.get("PYTHONPATH", "")
sys.path.insert(0, str(PYTHON))
os.chdir(REPO)

from eval_round5 import (  # noqa: E402
    CELLS,
    T_CRIT,
    GameCover,
    decision_summary,
    interval,
    merge_cover,
    side_name,
    slice_rate,
)
from eval_round6 import holm, student_p, t_stat  # noqa: E402
from gym_union_arena.env import TrainingAbort, UnionArenaSingleDeckEnv  # noqa: E402
from gym_union_arena.monitor import DecisionTally  # noqa: E402
from gym_union_arena.paired_data import schema_from_node  # noqa: E402
from train_phase2_bc import make_policy  # noqa: E402
from train_round2 import sha256  # noqa: E402

ROUND = REPO / "training" / "gym-maskable" / "runs" / "phase2-round3"
SOURCE = REPO / "training" / "gym-maskable" / "runs" / "phase2-round2"
LOCK = ROUND / "eval-lock.json"
TEACHER = REPO / "training" / "white-sword-ai" / "weights" / "v2-capped.json"
TEACHER_SHA = "a06d2f9fc209769741e7cb266b26e052e9326d975b392e324ab8bdcaca8c4ffa"
PROBE_SEEDS = (559900, 559901, 559902, 559903)
OFFICIAL_START = 560000
OFFICIAL_COUNT = 16
BUDGET_MINUTES = 70.0
WIDTH = 4
ALPHA = 0.05
TZ = ZoneInfo("Asia/Taipei")
PLAN_NAMES = {"seed-plan.json", "eval-lock.json", "collect-lock.json", "probe.json", "abc-config.json"}


class StepFault(RuntimeError):
    def __init__(self, reason: str, detail: str):
        super().__init__(detail)
        self.reason = reason
        self.detail = detail


def taipei_now() -> str:
    return datetime.now(TZ).strftime("%Y-%m-%d %H:%M 台北時間")


def git_sha() -> str:
    return subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=REPO, text=True).strip()


def clean(text: str) -> str:
    return re.sub(r"[01]-\d+", "#", text or "")


def tree_rss_kb() -> int:
    by_parent = {}
    rss = {}
    for entry in os.listdir("/proc"):
        if not entry.isdigit():
            continue
        pid = int(entry)
        try:
            stat = Path(f"/proc/{pid}/stat").read_text()
            status = Path(f"/proc/{pid}/status").read_text()
        except OSError:
            continue
        ppid = int(stat.rsplit(")", 1)[1].split()[1])
        by_parent.setdefault(ppid, []).append(pid)
        for line in status.splitlines():
            if line.startswith("VmRSS:"):
                rss[pid] = int(line.split()[1])
                break
    total = 0
    stack = [os.getpid()]
    seen = set()
    while stack:
        pid = stack.pop()
        if pid in seen:
            continue
        seen.add(pid)
        total += rss.get(pid, 0)
        stack.extend(by_parent.get(pid, ()))
    return total


def fault_bucket(reason: str) -> str:
    return {
        "normal": "complete",
        "step_cap": "limit",
        "timeout": "limit",
        "repeated_position": "truncated",
        "communication": "communication",
        "engine_error": "engine",
        "illegal": "illegal",
        "mask_mismatch": "illegal",
        "missing_digest": "other",
    }.get(reason or "", "other")


def absorb_reserved(node, ranges: list, points: set) -> None:
    if isinstance(node, dict):
        if "seed_start" in node:
            start = int(node["seed_start"])
            for key in ("n_seeds", "planned_seeds", "fallback_seeds"):
                if key in node:
                    count = int(node[key])
                    if count > 0:
                        ranges.append((start, start + count - 1))
        excluded = node.get("excluded_match_seeds")
        if isinstance(excluded, list):
            for pair in excluded:
                if isinstance(pair, list) and len(pair) == 2:
                    ranges.append((int(pair[0]), int(pair[1])))
        probes = node.get("probe_seeds")
        if isinstance(probes, list) and probes and all(isinstance(item, int) for item in probes):
            points.update(int(item) for item in probes)
        seeds = node.get("seeds")
        if isinstance(seeds, list) and seeds and all(isinstance(item, int) for item in seeds):
            if len(seeds) == 2 and int(seeds[1]) > int(seeds[0]) + 1 and int(seeds[1]) - int(seeds[0]) <= 64:
                ranges.append((int(seeds[0]), int(seeds[1])))
            else:
                points.update(int(item) for item in seeds)
        for value in node.values():
            if isinstance(value, (dict, list)):
                absorb_reserved(value, ranges, points)
    elif isinstance(node, list):
        for value in node:
            if isinstance(value, (dict, list)):
                absorb_reserved(value, ranges, points)


def reserved_seeds(skip_parts=("phase2-round3",)):
    ranges = []
    points = set()
    root = REPO / "training" / "gym-maskable" / "runs"
    for path in root.rglob("*.json"):
        if path.name not in PLAN_NAMES or any(part in path.parts for part in skip_parts):
            continue
        if path.stat().st_size > 1_000_000:
            continue
        absorb_reserved(json.loads(path.read_text(encoding="utf-8")), ranges, points)
    return ranges, points


def seed_is_reserved(seed: int, ranges, points) -> bool:
    seed = int(seed)
    if seed in points:
        return True
    return any(low <= seed <= high for low, high in ranges)


def assert_probe_available() -> dict:
    ranges, points = reserved_seeds()
    official = set(range(OFFICIAL_START, OFFICIAL_START + OFFICIAL_COUNT))
    for seed in PROBE_SEEDS:
        if seed in official or seed_is_reserved(seed, ranges, points):
            raise SystemExit(f"probe seed {seed} is already reserved")
    for seed in official:
        if not seed_is_reserved(seed, ranges, points):
            raise SystemExit(f"official seed {seed} is missing from the reserved record")
    return {"ranges": len(ranges), "points": len(points), "probe_seeds": list(PROBE_SEEDS)}


def complete_seed_rates(rows, games_per_seed: int):
    grouped = {}
    for row in rows:
        grouped.setdefault(int(row["seed"]), []).append(row)
    rates = []
    skipped = []
    for seed in sorted(grouped):
        group = grouped[seed]
        reasons = Counter(row["reason"] for row in group)
        if len(group) != games_per_seed or any(row["reason"] != "normal" for row in group):
            skipped.append({"seed": seed, "games": len(group), "reasons": dict(reasons)})
            continue
        wins = sum(float(row["reward"]) > 0 for row in group)
        rates.append({
            "seed": seed, "wins": wins, "games": len(group), "rate": wins / len(group),
        })
    return rates, skipped


def paired_rate_difference(left, right):
    right_map = {int(row["seed"]): row for row in right}
    seen = set()
    diffs = []
    missing = []
    for row in left:
        seed = int(row["seed"])
        seen.add(seed)
        other = right_map.get(seed)
        if other is None:
            missing.append(seed)
            continue
        diffs.append({"seed": seed, "difference": float(row["rate"]) - float(other["rate"])})
    for seed in right_map:
        if seed not in seen:
            missing.append(seed)
    return diffs, sorted(set(missing))


def versus_half(rates):
    values = [float(row["rate"]) for row in rates]
    block = interval(values)
    probability = None
    if len(values) >= 2:
        mean, stat = t_stat([value - 0.5 for value in values])
        if stat is None or not math.isfinite(stat):
            probability = 1.0 if mean == 0 else 0.0
        else:
            probability = student_p(abs(stat), len(values) - 1)
    return {
        "n": block["n"],
        "mean": block["mean"],
        "low": block["low"],
        "high": block["high"],
        "p": None if probability is None else round(float(probability), 6),
        "p_raw": probability,
        "above_half": bool(block["low"] is not None and block["low"] > 0.5),
        "below_half": bool(block["high"] is not None and block["high"] < 0.5),
    }


def versus_zero(diffs):
    values = [float(row["difference"]) for row in diffs]
    block = interval(values)
    probability = None
    if len(values) >= 2:
        mean, stat = t_stat(values)
        if stat is None or not math.isfinite(stat):
            probability = 1.0 if mean == 0 else 0.0
        else:
            probability = student_p(abs(stat), len(values) - 1)
    return {
        "n": block["n"],
        "mean": block["mean"],
        "low": block["low"],
        "high": block["high"],
        "p": None if probability is None else round(float(probability), 6),
        "excludes_zero": bool(
            block["low"] is not None and (block["low"] > 0 or block["high"] < 0)
        ),
        "seeds_higher": sum(value > 0 for value in values),
        "seeds_lower": sum(value < 0 for value in values),
        "seeds_tie": sum(value == 0 for value in values),
    }


def percentiles(samples) -> dict:
    if not samples:
        return {"n": 0, "p50": None, "p95": None}
    values = np.asarray(samples, dtype=np.float64)
    return {
        "n": int(values.size),
        "p50": round(float(np.percentile(values, 50)), 3),
        "p95": round(float(np.percentile(values, 95)), 3),
    }


def parameter_counts(policy) -> dict:
    actor = value = 0
    for name, param in policy.named_parameters():
        count = int(param.numel())
        if "value" in name:
            value += count
        else:
            actor += count
    return {"actor": actor, "value": value, "total": actor + value, "bc_updated": actor, "strength_updated": 0}


def registered_lines() -> dict:
    document = json.loads((SOURCE / "bc-result.json").read_text(encoding="utf-8"))
    found = {}
    for line in document["lines"]:
        found[line["path"]] = line
    if len(found) != 9:
        raise SystemExit(f"expected 9 registered endpoints, found {len(found)}")
    return found


def load_checked(path: Path, schema: dict, registered: dict):
    relative = path.relative_to(REPO).as_posix()
    record = registered[relative]
    digest = sha256(path)
    if digest != record["sha256"]:
        raise SystemExit(f"{relative} hash changed")
    try:
        blob = torch.load(path, map_location="cpu", weights_only=True)
    except Exception:
        blob = torch.load(path, map_location="cpu", weights_only=False)
    if blob.get("kind") != record["kind"] or int(blob.get("seed")) != int(record["seed"]):
        raise SystemExit(f"{relative} kind or algo seed changed")
    if int(blob.get("epoch")) != int(record["epoch"]):
        raise SystemExit(f"{relative} selected epoch changed")
    first = make_policy(blob["kind"], schema, int(blob["seed"]))
    second = make_policy(blob["kind"], schema, int(blob["seed"]))
    first.load_state_dict(blob["state"])
    second.load_state_dict(blob["state"])
    left_names = []
    for (left_name, left), (right_name, right) in zip(first.named_parameters(), second.named_parameters()):
        left_names.append(left_name)
        if left_name != right_name or not torch.equal(left.detach(), right.detach()):
            raise SystemExit(f"{relative} reloaded weights differ at {left_name}")
    if not any("value" in name for name in left_names):
        raise SystemExit(f"{relative} has no value parameters")
    first.set_training_mode(False)
    second.set_training_mode(False)
    del second
    return first, {
        "path": relative,
        "sha256": digest,
        "kind": blob["kind"],
        "line": int(relative.rsplit("-", 1)[1].removesuffix(".pt").rsplit("-", 1)[-1]) if False else int(record["path"].split("line-")[1].split(".")[0]),
        "algo_seed": int(blob["seed"]),
        "selected_epoch": int(blob["epoch"]),
        "parameters": parameter_counts(first),
    }


def freeze(schema: dict) -> tuple[dict, dict]:
    registered = registered_lines()
    teacher = json.loads(TEACHER.read_text(encoding="utf-8"))
    teacher_sha = sha256(TEACHER)
    if teacher_sha != TEACHER_SHA:
        raise SystemExit("official v2 weights changed")
    if int(schema["version"]) != 2:
        raise SystemExit(f"schema version is {schema['version']}")
    catalog = {}
    for kind in ("A", "B", "C"):
        for line in (1, 2, 3):
            relative = f"training/gym-maskable/runs/phase2-round2/bc/{kind}-line-{line}.pt"
            path = REPO / relative
            policy, meta = load_checked(path, schema, registered)
            meta["schema_version"] = int(schema["version"])
            meta["teacher"] = teacher.get("version")
            meta["teacher_sha256"] = teacher_sha
            catalog[f"{kind}-line-{line}"] = {"policy": policy, "meta": meta}
            del policy
            catalog[f"{kind}-line-{line}"].pop("policy")
    return catalog, {
        "version": teacher.get("version"),
        "format": teacher.get("format"),
        "sha256": teacher_sha,
        "path": TEACHER.relative_to(REPO).as_posix(),
    }


def make_env(representation: str, entity_version: int = 2) -> UnionArenaSingleDeckEnv:
    version = int(entity_version) if representation == "entity" else 2
    return UnionArenaSingleDeckEnv(
        opponent="official-v2", coverage=True, randomize_first=False,
        max_steps=600, timeout_s=180, debug=True, representation=representation,
        entity_version=version,
    )


def reset_options(seed: int, seat: int, first: int) -> dict:
    return {
        "match_seed": int(seed),
        "seat": int(seat),
        "first": int(first),
        "policy_seed": (int(seed) ^ 0xA5A5A5A5) & 0xFFFFFFFF,
    }


def act_one(policy, obs: np.ndarray, mask: np.ndarray) -> int:
    """Deterministic legal actor. The value head is not an input to this choice."""
    with torch.no_grad():
        distribution = policy.get_distribution(
            torch.as_tensor(obs, dtype=torch.float32).unsqueeze(0),
            torch.as_tensor(mask, dtype=torch.bool).unsqueeze(0),
        )
        chosen = distribution.get_actions(deterministic=True)
    action = int(np.asarray(chosen).reshape(-1)[0])
    if not bool(mask[action]):
        raise StepFault("illegal", "deterministic actor left the legal mask")
    return action


def value_leaves_the_action(policy, obs: np.ndarray, mask: np.ndarray) -> None:
    before = act_one(policy, obs, mask)
    backup = {
        name: param.detach().clone()
        for name, param in policy.named_parameters() if "value" in name
    }
    if not backup:
        raise SystemExit("value parameters were not found")
    try:
        with torch.no_grad():
            for name, param in policy.named_parameters():
                if name in backup:
                    param.zero_()
        after = act_one(policy, obs, mask)
    finally:
        with torch.no_grad():
            for name, param in policy.named_parameters():
                if name in backup:
                    param.copy_(backup[name])
    if before != after:
        raise SystemExit("zeroing the value head changed the deterministic action")


def check_opening(schema: dict) -> dict:
    registered = registered_lines()
    digests = {}
    checked = []
    seed, seat, first = PROBE_SEEDS[0], 0, 0
    for kind, representation in (("A", "flat"), ("B", "entity"), ("C", "entity"), ("mirror", "flat")):
        env = make_env(representation)
        policy = None
        try:
            if kind != "mirror":
                policy, _meta = load_checked(
                    REPO / f"training/gym-maskable/runs/phase2-round2/bc/{kind}-line-1.pt",
                    schema, registered,
                )
            obs, info = env.reset(options=reset_options(seed, seat, first))
            digest = info.get("digest")
            if not digest:
                raise SystemExit(f"{kind} opening digest missing")
            mask = env.action_masks()
            if not bool(mask.any()):
                raise SystemExit(f"{kind} opening has an empty legal mask")
            if policy is not None:
                value_leaves_the_action(policy, obs, mask)
                _action = act_one(policy, obs, mask)
            digests[kind] = digest
            checked.append(kind)
        finally:
            env.close()
            del policy
    unique = set(digests.values())
    if len(unique) != 1:
        raise SystemExit(f"opening position diverged across representations: {digests}")
    return {"seed": seed, "seat": seat, "first": first, "digest": unique.pop(), "checked": checked}


def record_game(task, reason, reward, info, tally, cover, steps, digest, infer, e2e) -> dict:
    info = info or {}
    return {
        "model": task["id"],
        "kind": task["kind"],
        "line": task["line"],
        "seed": int(task["seed"]),
        "seat": int(task["seat"]),
        "first": int(task["first"]),
        "reason": reason,
        "bucket": fault_bucket(reason),
        "reward": None if reason != "normal" else float(reward),
        "winner": info.get("winner") if reason == "normal" else None,
        "turn": info.get("turn"),
        "gym_steps": steps,
        "engine_total": info.get("engine_total"),
        "opening_digest": digest,
        "decisions": tally.decisions,
        "forced_phase": tally.forced_phase,
        "choice_pass_decisions": tally.choice_pass_decisions,
        "choice_pass_chosen": tally.choice_pass_chosen,
        "block": {
            "legal_blocker_opportunities": tally.block_opportunities,
            "assigned": tally.block_assign,
            "passed": tally.block_pass,
            "other": tally.block_other,
            "unrecorded": tally.block_unrecorded,
        },
        "opportunities": dict(tally.opportunities),
        "chosen": dict(tally.chosen),
        "coverage": cover.snapshot(),
        "infer_ms": percentiles(infer),
        "e2e_ms": percentiles(e2e),
        "error": clean(str(info.get("error") or ""))[:300],
    }


def play(tasks, policy, representation: str, entity_version: int = 2, deadline: float | None = None, on_game=None, stop_reasons=None):
    def spawn():
        return make_env(representation, entity_version)

    envs = [spawn() for _ in range(WIDTH)]
    results = []
    infer_all = []
    e2e_all = []
    entity_all = []
    engine_all = []
    peak_kb = tree_rss_kb()
    mask_checks = 0
    pending = list(tasks)
    active = [None] * WIDTH
    snapshots = []

    def note(error) -> None:
        path = getattr(error, "path", None)
        if isinstance(path, str) and path and path not in snapshots:
            snapshots.append(path)

    def keep(row):
        results.append(row)
        if on_game is not None:
            on_game(row)
        if stop_reasons and row.get("reason") in stop_reasons:
            pending.clear()
        return row

    try:
        while pending or any(item is not None for item in active):
            if deadline is not None and time.perf_counter() >= deadline:
                pending.clear()
            for slot in range(WIDTH):
                if active[slot] is not None or not pending:
                    continue
                task = pending.pop(0)
                try:
                    obs, info = envs[slot].reset(options=reset_options(task["seed"], task["seat"], task["first"]))
                except TrainingAbort as error:
                    note(error)
                    keep(record_game(
                        task, error.reason or "communication", None, {"error": str(error)},
                        DecisionTally(), GameCover(), 0, None, [], [],
                    ))
                    envs[slot].close()
                    envs[slot] = spawn()
                    continue
                digest = (info or {}).get("digest")
                if not digest:
                    keep(record_game(
                        task, "missing_digest", None, info, DecisionTally(), GameCover(), 0, None, [], [],
                    ))
                    continue
                active[slot] = {
                    "task": task, "obs": obs, "info": info, "digest": digest,
                    "tally": DecisionTally(), "cover": GameCover(), "steps": 0,
                    "infer": [], "e2e": [],
                }
            slots = [slot for slot, item in enumerate(active) if item is not None]
            if not slots:
                break
            actions = {}
            failed = {}
            dead = set()
            for slot in slots:
                item = active[slot]
                mask = envs[slot].action_masks()
                started = time.perf_counter()
                try:
                    if policy is None:
                        action = int(envs[slot].advise("official-v2"))
                        if not bool(mask[action]):
                            raise StepFault("illegal", "mirror advice left the legal mask")
                    else:
                        action = act_one(policy, item["obs"], mask)
                    actions[slot] = action
                    item["infer"].append((time.perf_counter() - started) * 1000)
                    mask_checks += 1
                except StepFault as error:
                    failed[slot] = error.reason
                except TrainingAbort as error:
                    note(error)
                    failed[slot] = error.reason or "communication"
                    dead.add(slot)
            ready = [slot for slot in slots if slot in actions]

            def step_slot(slot):
                started = time.perf_counter()
                try:
                    outcome = envs[slot].step(actions[slot])
                    return slot, True, outcome, (time.perf_counter() - started) * 1000, None
                except TrainingAbort as error:
                    note(error)
                    return slot, False, error, (time.perf_counter() - started) * 1000, error.reason or "communication"

            stepped = {}
            if ready:
                with ThreadPoolExecutor(max_workers=len(ready)) as pool:
                    for slot, ok, outcome, wall_ms, reason in pool.map(step_slot, ready):
                        stepped[slot] = (ok, outcome, wall_ms, reason)
            for slot in slots:
                item = active[slot]
                if slot in failed:
                    keep(record_game(
                        item["task"], failed[slot], None, item["info"], item["tally"], item["cover"],
                        item["steps"], item["digest"], item["infer"], item["e2e"],
                    ))
                    if slot in dead:
                        envs[slot].close()
                        envs[slot] = spawn()
                    active[slot] = None
                    continue
                ok, outcome, wall_ms, reason = stepped[slot]
                infer_ms = item["infer"][-1]
                item["e2e"].append(infer_ms + wall_ms)
                if not ok:
                    keep(record_game(
                        item["task"], reason, None, {"error": str(outcome)}, item["tally"], item["cover"],
                        item["steps"], item["digest"], item["infer"], item["e2e"],
                    ))
                    envs[slot].close()
                    envs[slot] = spawn()
                    active[slot] = None
                    continue
                obs, reward, terminated, truncated, info = outcome
                item["tally"].add(info)
                item["cover"].add(info)
                item["steps"] += 1
                item["obs"] = obs
                item["info"] = info
                if info.get("entity_ms") is not None:
                    entity_all.append(float(info["entity_ms"]))
                if info.get("engine_ms") is not None:
                    engine_all.append(float(info["engine_ms"]))
                if not (terminated or truncated):
                    continue
                reason = info.get("end_reason") or ("truncated" if truncated else "normal")
                if reason == "normal" and info.get("winner") not in (0, 1):
                    reason = "unscored"
                keep(record_game(
                    item["task"], reason, reward, info, item["tally"], item["cover"],
                    item["steps"], item["digest"], item["infer"], item["e2e"],
                ))
                infer_all.extend(item["infer"])
                e2e_all.extend(item["e2e"])
                active[slot] = None
            peak_kb = max(peak_kb, tree_rss_kb())
        return {
            "games": results,
            "latency": {
                "inference_ms": percentiles(infer_all),
                "end_to_end_ms": percentiles(e2e_all),
                "entity_encode_ms": percentiles(entity_all),
                "engine_ms": percentiles(engine_all),
            },
            "peak_tree_rss_mb": round(peak_kb / 1024, 1),
            "python_max_rss_mb": round(resource.getrusage(resource.RUSAGE_SELF).ru_maxrss / 1024, 1),
            "mask_checks": mask_checks,
            "infer_samples": infer_all,
            "e2e_samples": e2e_all,
            "snapshots": list(snapshots),
        }
    finally:
        for env in envs:
            env.close()


def tasks_for(spec, seeds):
    built = []
    for seed in seeds:
        for seat, first in CELLS:
            built.append({
                "id": spec["id"], "kind": spec["kind"], "line": spec["line"],
                "seed": int(seed), "seat": int(seat), "first": int(first),
            })
    return built


def load_one(spec, schema, registered):
    if spec["path"] is None:
        return None
    policy, _meta = load_checked(spec["path"], schema, registered)
    return policy


def spec_table():
    rows = []
    for kind in ("A", "B", "C"):
        for line in (1, 2, 3):
            rows.append({
                "id": f"{kind}-line-{line}",
                "kind": kind,
                "line": line,
                "representation": "flat" if kind == "A" else "entity",
                "path": REPO / f"training/gym-maskable/runs/phase2-round2/bc/{kind}-line-{line}.pt",
            })
    rows.append({
        "id": "v2-mirror", "kind": "mirror", "line": None,
        "representation": "flat", "path": None,
    })
    return rows


def opening_conflicts(games) -> int:
    grouped = {}
    for row in games:
        if not row.get("opening_digest"):
            return -1
        key = (row["seed"], row["seat"], row["first"])
        grouped.setdefault(key, set()).add(row["opening_digest"])
    return sum(len(values) != 1 for values in grouped.values())


def run_labeled(spec, seeds, schema, registered):
    policy = load_one(spec, schema, registered)
    started = time.perf_counter()
    try:
        outcome = play(tasks_for(spec, seeds), policy, spec["representation"])
    finally:
        del policy
    outcome["wall_s"] = time.perf_counter() - started
    outcome["id"] = spec["id"]
    return outcome


def project_minutes(walls: dict, seeds: int) -> float:
    per_seed = {name: wall / len(PROBE_SEEDS) for name, wall in walls.items()}
    seconds = seeds * (
        3 * per_seed["A-line-1"]
        + 3 * per_seed["B-line-1"]
        + 3 * per_seed["C-line-1"]
        + per_seed["v2-mirror"]
    )
    return round(seconds / 60, 2)


def time_probe(schema, catalog, teacher, reserved) -> dict:
    if LOCK.is_file():
        raise SystemExit("eval lock already exists")
    registered = registered_lines()
    before = {name: meta["sha256"] for name, meta in ((key, catalog[key]["meta"]) for key in catalog)}
    walls = {}
    peaks = []
    probe_games = []
    for name in ("A-line-1", "B-line-1", "C-line-1", "v2-mirror"):
        spec = next(row for row in spec_table() if row["id"] == name)
        print(f"probe {name}", flush=True)
        outcome = run_labeled(spec, PROBE_SEEDS, schema, registered)
        walls[name] = outcome["wall_s"]
        peaks.append(outcome["peak_tree_rss_mb"])
        if len(outcome["games"]) != len(PROBE_SEEDS) * 4:
            raise SystemExit(f"probe {name} did not return every cell")
        faults = [row["reason"] for row in outcome["games"] if row["reason"] != "normal"]
        if faults:
            raise SystemExit(f"probe {name} faulted: {Counter(faults)}")
        probe_games.extend(outcome["games"])
        print(f"probe {name} wall {outcome['wall_s']:.1f}s rss {outcome['peak_tree_rss_mb']}MB", flush=True)
        conflicts = opening_conflicts(probe_games)
        if conflicts != 0:
            raise SystemExit(f"probe openings diverged on {conflicts} cells")
    after = {row["id"]: sha256(row["path"]) for row in spec_table() if row["path"] is not None}
    if any(after[name] != before[name] for name in after if name in before):
        raise SystemExit("a frozen file changed during the probe")
    projected = project_minutes(walls, OFFICIAL_COUNT)
    per_seed_seconds = projected * 60 / OFFICIAL_COUNT
    feasible = int(math.floor(BUDGET_MINUTES * 60 / per_seed_seconds)) if per_seed_seconds else 0
    body = {
        "n_seeds": OFFICIAL_COUNT,
        "seed_start": OFFICIAL_START,
        "official_seeds": [OFFICIAL_START, OFFICIAL_START + OFFICIAL_COUNT - 1],
        "budget_minutes": BUDGET_MINUTES,
        "projected_minutes": projected,
        "projection_exceeds_budget": projected > BUDGET_MINUTES,
        "feasible_seeds_inside_budget": feasible,
        "minutes_for_registered_16": projected,
        "probe_seeds": list(PROBE_SEEDS),
        "probe_reserved_check": reserved,
        "probe_wall_s": {name: round(wall, 3) for name, wall in walls.items()},
        "probe_peak_tree_rss_mb": max(peaks),
        "parallel_envs": WIDTH,
        "inference": "batch-1 deterministic actor; four engine processes step together",
        "includes_rewards": False,
        "includes_winners": False,
        "locked_before_results": True,
        "torch_threads": 1,
        "hashes": before,
        "teacher": teacher,
        "schema_version": int(schema["version"]),
        "models": {key: catalog[key]["meta"] for key in catalog},
        "git_sha": git_sha(),
        "locked_at": taipei_now(),
    }
    ROUND.mkdir(parents=True, exist_ok=True)
    LOCK.write_text(json.dumps(body, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({
        "projected_minutes": projected,
        "exceeds": body["projection_exceeds_budget"],
        "feasible_seeds_inside_budget": feasible,
    }), flush=True)
    return body


def summarize_rows(rows, games_per_seed: int) -> dict:
    rates, skipped = complete_seed_rates(rows, games_per_seed)
    compared = versus_half(rates)
    ends = Counter(row["reason"] for row in rows)
    buckets = Counter(row["bucket"] for row in rows)
    return {
        "games": len(rows),
        "finished": sum(row["reason"] == "normal" for row in rows),
        "wins": sum(row["reason"] == "normal" and float(row["reward"]) > 0 for row in rows),
        "game_win_rate": round(
            sum(row["reason"] == "normal" and float(row["reward"]) > 0 for row in rows)
            / max(1, sum(row["reason"] == "normal" for row in rows)),
            4,
        ) if any(row["reason"] == "normal" for row in rows) else None,
        "seed_win_rate": {key: compared[key] for key in ("n", "mean", "low", "high", "p", "above_half", "below_half")},
        "skipped_seeds": skipped,
        "first": slice_rate(rows, lambda row: side_name(row) == "first"),
        "second": slice_rate(rows, lambda row: side_name(row) == "second"),
        "seat0": slice_rate(rows, lambda row: row["seat"] == 0),
        "seat1": slice_rate(rows, lambda row: row["seat"] == 1),
        "ends": dict(ends),
        "buckets": dict(buckets),
        "decisions": decision_summary(rows),
        "coverage": merge_cover(rows),
    }


def holm_family(primary: dict) -> list:
    order = ["A", "B", "C"]
    raw = []
    for kind in order:
        probability = primary[kind]["seed_win_rate"].get("p_raw", primary[kind]["seed_win_rate"].get("p"))
        raw.append(1.0 if probability is None else float(probability))
    adjusted = holm(raw)
    rows = []
    for kind, probability, corrected in zip(order, raw, adjusted):
        rate = primary[kind]["seed_win_rate"]
        complete = rate["n"] == OFFICIAL_COUNT and not primary[kind]["skipped_seeds"]
        beats = bool(complete and rate["above_half"] and corrected < ALPHA)
        rows.append({
            "kind": kind,
            "n": rate["n"],
            "mean": rate["mean"],
            "low": rate["low"],
            "high": rate["high"],
            "p": None if probability is None else round(probability, 6),
            "holm": round(float(corrected), 6),
            "above_half": rate["above_half"],
            "below_half": rate["below_half"],
            "complete_sample": complete,
            "beats_v2": beats,
        })
    return rows


def line_block(rows) -> dict:
    summary = summarize_rows(rows, 4)
    summary["seed_win_rate"].pop("p_raw", None)
    return summary


def pooled_block(rows) -> dict:
    return summarize_rows(rows, 12)


def write_games(path: Path, games) -> None:
    with path.open("w", encoding="utf-8") as handle:
        for row in games:
            public = dict(row)
            public.pop("coverage", None)
            handle.write(json.dumps(public, ensure_ascii=False) + "\n")


def fmt_rate(block) -> str:
    if block.get("mean") is None:
        return "無"
    return f"{block['mean']:.4f}（{block['low']:.4f}–{block['high']:.4f}）"


def fmt_gap(block) -> str:
    if block.get("mean") is None or block.get("low") is None:
        return "無"
    return (
        f"{block['mean']:+.4f}（{block['low']:+.4f}–{block['high']:+.4f}，"
        f"{block['seeds_higher']}/{block['seeds_lower']}/{block['seeds_tie']}，p {block['p']:.6f}）"
    )


def gap_phrase(block) -> str:
    if block.get("n") != OFFICIAL_COUNT or block.get("low") is None:
        return "尚無法區分。"
    if block["low"] > 0:
        return "區間整個高於 0。"
    if block["high"] < 0:
        return "區間整個低於 0。"
    return "尚無法區分。"


def decision_line(summary, key) -> str:
    row = (summary.get("decisions") or {}).get("by_type", {}).get(key)
    if not row:
        return "0 次機會"
    return f"機會 {row['opportunities']}，選了 {row['chosen']}，機會內採取率 {row['take_when_legal']}"


def write_report(lock, result) -> None:
    lines = []
    add = lines.append
    add("# 白劍第二階段：凍結 A／B／C 對正式 v2")
    add("")
    add("這一輪沒有更新權重，沒有加 epoch，沒有跑 PPO、Value 訓練或搜尋，也沒有合併或部署。正式 v2、Hard Search 2、規則、歷史權重與網站維持原狀。")
    add("")
    add("A 是 #649 驗證集選出的 A-line-1～3。決策是合法遮罩下的確定性 actor。Value 參數在載入後被整段清成 0，動作沒有改變，正式對局也不讀 Value。模型路徑沒有呼叫官方 v2 的搜索，也沒有套 Hard cap 7。對手仍是引擎裡原本的 `official-v2`。")
    add("")
    add("## 凍結終點")
    add("")
    add("| 終點 | 演算法種子 | 選中 epoch | sha256 | actor | value | 總參數 |")
    add("| --- | ---: | ---: | --- | ---: | ---: | ---: |")
    for key in sorted(lock["models"]):
        meta = lock["models"][key]
        counts = meta["parameters"]
        add(
            f"| {key} | {meta['algo_seed']} | {meta['selected_epoch']} | `{meta['sha256']}` | "
            f"{counts['actor']} | {counts['value']} | {counts['total']} |"
        )
    add("")
    teacher = lock["teacher"]
    add(f"教師是 `{teacher['version']}`，檔案 `{teacher['path']}`，sha256 `{teacher['sha256']}`。schema 版本 {lock['schema_version']}。三條線全部保留，沒有用測試一致率挑線，也沒有做集成。")
    add("")
    add("## 成本鎖定")
    add("")
    add(f"探針種子 {PROBE_SEEDS[0]}–{PROBE_SEEDS[-1]} 先對過既有種子紀錄，共 {lock['probe_reserved_check']['ranges']} 段區間、{lock['probe_reserved_check']['points']} 個單點，與正式種子 560000–560015 都不重疊。探針只留下牆鐘與記憶體。")
    add("")
    add("| 探針 | 16 局牆鐘秒 |")
    add("| --- | ---: |")
    for name, wall in lock["probe_wall_s"].items():
        add(f"| {name} | {wall} |")
    add("")
    add(f"四個引擎同時走子，推論一次只看一個局面。峰值進程樹 RSS {lock['probe_peak_tree_rss_mb']} MB。16 個正式種子的投影是 {lock['projected_minutes']} 分鐘，上限 {lock['budget_minutes']:.0f} 分鐘。")
    if lock["projection_exceeds_budget"]:
        add("")
        add(f"投影超過上限。16 個種子要 {lock['minutes_for_registered_16']} 分鐘；以這次速度，70 分鐘裡放得下 {lock['feasible_seeds_inside_budget']} 個種子。正式勝率沒有開跑，樣本沒有事後縮小。")
    else:
        add("")
        add(f"投影沒有超過上限，所以在看勝率之前鎖定 560000–560015。實際評估 {result.get('started')} 到 {result.get('finished')}，牆鐘 {result.get('wall_minutes')} 分鐘。")
    add("")
    if lock["projection_exceeds_budget"]:
        add("## 四個問題")
        add("")
        add("正式 640 局沒有跑，下面四題這次沒有勝率可以回答。")
        add("")
        add("1. 教師一致率有沒有轉成實戰收益：這次沒有正式對局。")
        add("2. B、C 是否比本輪 A 更好：這次沒有正式對局。")
        add("3. 有沒有配置達到勝過正式 v2 的原訂標準：沒有評估。")
        add("4. C 的額外計算有沒有對應收益：探針牆鐘見上表，沒有配對勝率。")
        add("")
        (ROUND / "REPORT.md").write_text("\n".join(lines) + "\n", encoding="utf-8")
        return
    add("## 主結果")
    add("")
    add("每個配置先在同一個對局種子裡彙總三條線與四種座位，再對 16 個種子做 95% t 區間。df = 15，臨界值 2.131450。A、B、C 對 v2 的三個雙尾檢定做 Holm 校正，家族 alpha 0.05。區間要整個高於 0.5，而且校正後 p 低於 0.05，才算勝過 v2。")
    add("")
    add("| 配置 | 種子勝率 | 未校正 p | Holm p | 勝過 v2 |")
    add("| --- | --- | ---: | ---: | --- |")
    for row in result["holm"]:
        add(
            f"| {row['kind']} | {row['mean']:.4f}（{row['low']:.4f}–{row['high']:.4f}） | "
            f"{row['p']:.6f} | {row['holm']:.6f} | {'是' if row['beats_v2'] else '否'} |"
        )
    add("")
    add("各條線另外列出。這些線共用對局種子，不把 12 場對局當成 12 個獨立種子。")
    add("")
    add("| 終點 | 種子勝率 | 先手勝場 | 後手勝場 |")
    add("| --- | --- | ---: | ---: |")
    for key, block in result["lines"].items():
        rate = block["seed_win_rate"]
        add(
            f"| {key} | {rate['mean']:.4f}（{rate['low']:.4f}–{rate['high']:.4f}） | "
            f"{block['first']['wins']}/{block['first']['finished']} | {block['second']['wins']}/{block['second']['finished']} |"
        )
    add("")
    mirror = result["mirror"]["seed_win_rate"]
    add(f"正式 v2 鏡像的種子勝率是 {mirror['mean']:.4f}（{mirror['low']:.4f}–{mirror['high']:.4f}）。這是座位與流程對照，不進 Holm 家族。")
    add("")
    add("## 相對本輪 A")
    add("")
    add("配對差是同一對局種子上，該配置對正式 v2 的勝率減去 A 對正式 v2 的勝率。對局沒有讓 B 或 C 坐到 A 的對面。教師一致率的 +0.02 不是棋力門檻。")
    add("")
    add("| 比較 | 種子配對差 | 判定 |")
    add("| --- | --- | --- |")
    for name, block in result["paired"].items():
        add(f"| {name} | {fmt_gap(block)} | {gap_phrase(block)} |")
    add("")
    add("C 減 B 是次要探索，不拿來宣稱架構優劣。")
    add("")
    add("## 診斷")
    add("")
    add("| 配置 | 突襲 | 事件 | 阻擋 | 有選擇時結束 | 能源出牌占比 | 推論 p50／p95 ms | 端到端 p50／p95 ms |")
    add("| --- | --- | --- | --- | --- | ---: | --- | --- |")
    for key, block in list(result["pooled"].items()) + [("mirror", result["mirror"])]:
        cover = block["coverage"]
        latency = block["latency"]
        infer = latency["inference_ms"]
        e2e = latency["end_to_end_ms"]
        add(
            f"| {key} | {decision_line(block, 'raid')} | {decision_line(block, 'event')} | "
            f"{decision_line(block, 'chooseBlock')} | {block['decisions']['choice_pass_rate']} | "
            f"{cover.get('play_energy_share')} | {infer['p50']}／{infer['p95']} | {e2e['p50']}／{e2e['p95']} |"
        )
    add("")
    add("能源、先後手與座位的場次數字在 `eval.json`。它們用來解釋，這輪沒有拿來改權重或規則。")
    add("")
    buckets = result["buckets"]
    add(
        f"終局紀錄：完整 {buckets.get('complete', 0)}，截斷 {buckets.get('truncated', 0)}，"
        f"通訊 {buckets.get('communication', 0)}，上限 {buckets.get('limit', 0)}，"
        f"引擎 {buckets.get('engine', 0)}，非法 {buckets.get('illegal', 0)}，其他 {buckets.get('other', 0)}。"
        "故障沒有改記成勝敗，也沒有換種子。"
    )
    add("")
    add("## 四個問題")
    add("")
    if result.get("opening_conflicts"):
        add("同一種子與座位的開局摘要不一致，這次不把勝率拿來回答下面四題。")
        add("")
        add("1. 教師一致率有沒有轉成實戰收益：開局不一致，這次不判定。")
        add("2. B、C 是否比本輪 A 更好：開局不一致，這次不判定。")
        add("3. 是否有配置達到勝過正式 v2 的原訂標準：沒有判定。")
        add("4. C 的額外計算有沒有對應收益：延遲見上表，勝率不拿來對照。")
        add("")
        add("本輪到此停止。搜尋與長 PPO 另行評估。")
        add("")
        (ROUND / "REPORT.md").write_text("\n".join(lines) + "\n", encoding="utf-8")
        return
    add("")
    paired = result["paired"]
    beats = [row["kind"] for row in result["holm"] if row["beats_v2"]]
    add("1. 教師一致率有沒有轉成實戰收益？")
    add("")
    b_phrase = gap_phrase(paired["B-A"])
    c_phrase = gap_phrase(paired["C-A"])
    if b_phrase == "區間整個高於 0。" or c_phrase == "區間整個高於 0。":
        add(f"B 相對 A：{b_phrase} C 相對 A：{c_phrase} 對同一個正式 v2，較高的教師一致率在這 16 個種子上對應到較高的種子勝率。")
    elif b_phrase == "尚無法區分。" and c_phrase == "尚無法區分。":
        add("B 相對 A、C 相對 A 的種子配對差都尚無法區分。這次看不出 #649 的一致率差距轉成對正式 v2 的勝率差距。")
    else:
        add(f"B 相對 A：{b_phrase} C 相對 A：{c_phrase}")
    add("")
    add("2. B、C 是否比本輪 A 更好？")
    add("")
    add(f"B 對同一個 v2 的配對差{b_phrase} C 對同一個 v2 的配對差{c_phrase}")
    add("")
    add("3. 是否有配置達到勝過正式 v2 的原訂標準？")
    add("")
    if beats:
        add("達到標準的配置：" + "、".join(beats) + "。")
    else:
        add("沒有。三個配置都沒有同時滿足「16 個種子的 95% 區間整個高於 0.5」和「Holm p 低於 0.05」。總勝率超過一半也不會另計。")
    add("")
    add("4. C 的額外計算成本是否得到相應收益？")
    add("")
    b_latency = result["pooled"]["B"]["latency"]["inference_ms"]
    c_latency = result["pooled"]["C"]["latency"]["inference_ms"]
    explore = gap_phrase(paired["C-B"])
    add(
        f"C 的單步推論 p50 是 {c_latency['p50']} ms，p95 是 {c_latency['p95']} ms。"
        f"B 的 p50 是 {b_latency['p50']} ms，p95 是 {b_latency['p95']} ms。"
        f"C 減 B 的種子勝率配對差{explore}"
        "這是這兩個具體配置的比較。A 的參數比 C 多，差額不單獨歸因於 Transformer。"
    )
    if explore == "尚無法區分。":
        add("")
        add("C 比 B 多出來的推論時間，在這 16 個種子上沒有對應到分得出來的勝率差。")
    add("")
    add("本輪到此停止。搜尋與長 PPO 另行評估。")
    add("")
    (ROUND / "REPORT.md").write_text("\n".join(lines) + "\n", encoding="utf-8")


def evaluate(schema, lock) -> dict:
    if lock["projection_exceeds_budget"] or int(lock["n_seeds"]) != OFFICIAL_COUNT:
        raise SystemExit("refusing to run outside the locked budget")
    if int(lock["seed_start"]) != OFFICIAL_START:
        raise SystemExit("refusing an unlocked seed plan")
    registered = registered_lines()
    seeds = list(range(OFFICIAL_START, OFFICIAL_START + OFFICIAL_COUNT))
    ranges, points = reserved_seeds()
    allowed = (OFFICIAL_START, OFFICIAL_START + OFFICIAL_COUNT - 1)
    for seed in seeds:
        if seed in points or any(
            low <= seed <= high and (low, high) != allowed for low, high in ranges
        ):
            raise SystemExit(f"official seed {seed} collides with another reserved seed")
    before = {row["id"]: sha256(row["path"]) for row in spec_table() if row["path"] is not None}
    if before != {key: lock["hashes"][key] for key in before}:
        raise SystemExit("frozen weights changed after the lock")
    started = time.perf_counter()
    started_label = taipei_now()
    games = []
    latency = {}
    samples = {}
    peaks = []
    mask_checks = 0
    for spec in spec_table():
        print(f"start {spec['id']}", flush=True)
        outcome = run_labeled(spec, seeds, schema, registered)
        if len(outcome["games"]) != OFFICIAL_COUNT * 4:
            raise SystemExit(f"{spec['id']} did not return every cell")
        games.extend(outcome["games"])
        latency[spec["id"]] = outcome["latency"]
        samples[spec["id"]] = {
            "infer": outcome["infer_samples"],
            "e2e": outcome["e2e_samples"],
        }
        peaks.append(outcome["peak_tree_rss_mb"])
        mask_checks += outcome["mask_checks"]
        print(f"done {spec['id']} wall {outcome['wall_s']:.1f}s", flush=True)
    after = {row["id"]: sha256(row["path"]) for row in spec_table() if row["path"] is not None}
    if after != before:
        raise SystemExit("a frozen file changed during eval")
    conflicts = opening_conflicts(games)
    by_id = {}
    for spec in spec_table():
        by_id[spec["id"]] = [row for row in games if row["model"] == spec["id"]]
    pooled = {}
    for kind in ("A", "B", "C"):
        rows = [row for row in games if row["kind"] == kind]
        block = pooled_block(rows)
        block["seed_win_rate"]["p_raw"] = versus_half(complete_seed_rates(rows, 12)[0])["p_raw"]
        infer = []
        e2e = []
        for line in (1, 2, 3):
            infer.extend(samples[f"{kind}-line-{line}"]["infer"])
            e2e.extend(samples[f"{kind}-line-{line}"]["e2e"])
        block["latency"] = {
            "inference_ms": percentiles(infer),
            "end_to_end_ms": percentiles(e2e),
            "by_line": {str(line): latency[f"{kind}-line-{line}"] for line in (1, 2, 3)},
        }
        pooled[kind] = block
    family = holm_family(pooled)
    for row in family:
        pooled[row["kind"]]["seed_win_rate"].pop("p_raw", None)
    lines = {}
    for spec in spec_table():
        if spec["kind"] == "mirror":
            continue
        block = line_block(by_id[spec["id"]])
        block["latency"] = latency[spec["id"]]
        lines[spec["id"]] = block
    mirror_rows = by_id["v2-mirror"]
    mirror = line_block(mirror_rows)
    mirror["latency"] = latency["v2-mirror"]
    paired = {}
    a_rates = complete_seed_rates([row for row in games if row["kind"] == "A"], 12)[0]
    b_rates = complete_seed_rates([row for row in games if row["kind"] == "B"], 12)[0]
    c_rates = complete_seed_rates([row for row in games if row["kind"] == "C"], 12)[0]
    for name, left, right in (("B-A", b_rates, a_rates), ("C-A", c_rates, a_rates), ("C-B", c_rates, b_rates)):
        diffs, missing = paired_rate_difference(left, right)
        block = versus_zero(diffs)
        block["missing_seeds"] = missing
        paired[name] = block
    buckets = Counter(row["bucket"] for row in games)
    finished = taipei_now()
    wall = round((time.perf_counter() - started) / 60, 2)
    for row in games:
        row.pop("coverage_raw", None)
    write_games(ROUND / "games.jsonl", games)
    result = {
        "started": started_label,
        "finished": finished,
        "wall_minutes": wall,
        "peak_tree_rss_mb": max(peaks) if peaks else None,
        "mask_checks": mask_checks,
        "holm": family,
        "pooled": pooled,
        "lines": lines,
        "mirror": mirror,
        "paired": paired,
        "buckets": dict(buckets),
        "games": OFFICIAL_COUNT * 4 * 10,
        "opening_conflicts": conflicts,
    }
    if conflicts:
        for row in result["holm"]:
            row["beats_v2"] = False
    # Coverage was merged from the in-memory rows before games.jsonl dropped it.
    public = json.loads(json.dumps(result))
    (ROUND / "eval.json").write_text(json.dumps(public, indent=2) + "\n", encoding="utf-8")
    write_report(lock, result)
    print(json.dumps({"holm": family, "paired": paired, "wall_minutes": wall}, indent=2), flush=True)
    return result


def main() -> None:
    torch.set_num_threads(1)
    try:
        torch.set_num_interop_threads(1)
    except RuntimeError:
        pass
    from eval_round6 import check_student
    check_student()
    if T_CRIT[15] != 2.131450:
        raise SystemExit("t critical value changed")
    if len(sys.argv) > 1 and sys.argv[1] == "--smoke":
        schema = schema_from_node(REPO)
        registered = registered_lines()
        spec = spec_table()[0]
        outcome = run_labeled(spec, [PROBE_SEEDS[0]], schema, registered)
        row = outcome["games"][0]
        print(json.dumps({
            "games": len(outcome["games"]),
            "reason": row["reason"],
            "bucket": row["bucket"],
            "digest": (row.get("opening_digest") or "")[:12],
            "decisions": row["decisions"],
            "mask_checks": outcome["mask_checks"],
            "infer_p50": outcome["latency"]["inference_ms"]["p50"],
            "wall_s": round(outcome["wall_s"], 1),
        }), flush=True)
        if row["reason"] != "normal" or outcome["mask_checks"] < 1:
            raise SystemExit("smoke game did not finish on the legal actor")
        return
    reserved = assert_probe_available()
    schema = schema_from_node(REPO)
    print("freeze endpoints", flush=True)
    catalog, teacher = freeze(schema)
    print("check opening and value", flush=True)
    opening = check_opening(schema)
    print(json.dumps({"opening": opening["digest"][:12]}), flush=True)
    lock = time_probe(schema, catalog, teacher, reserved)
    lock["opening_check"] = {"digest_prefix": opening["digest"][:16], "checked": opening["checked"]}
    LOCK.write_text(json.dumps(lock, indent=2) + "\n", encoding="utf-8")
    if lock["projection_exceeds_budget"]:
        write_report(lock, {})
        print("projection exceeds 70 minutes; official games were not started", flush=True)
        return
    evaluate(schema, lock)


if __name__ == "__main__":
    main()

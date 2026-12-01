"""Shared-seed evaluation of the three from-scratch lines.

Line 1 is the frozen round 2 run. Lines 2 and 3 are the new runs.
The seed list is locked in eval-lock.json before this comparison starts.
196000-196031 stay out of this file.
"""

from __future__ import annotations

import json
import math
import os
import sys
import time
from collections import Counter
from pathlib import Path

import numpy as np
from sb3_contrib import MaskablePPO

PYTHON = Path(__file__).resolve().parent
REPO = PYTHON.parents[2]
os.environ["PYTHONPATH"] = str(PYTHON) + os.pathsep + os.environ.get("PYTHONPATH", "")
sys.path.insert(0, str(PYTHON))
os.chdir(REPO)

from gym_union_arena import UnionArenaSingleDeckEnv
from gym_union_arena.monitor import DecisionTally
from train_round2 import sha256

RUNS = REPO / "training" / "gym-maskable" / "runs"
ROUND3 = RUNS / "round3"
LOCK = ROUND3 / "eval-lock.json"
PROBE = ROUND3 / "probe.json"
FROZEN_HASH = "bab947bdeec16e52b2172bee195614b9334495b9120fe75dd72e2f7e3e0a3c2f"
CELLS = ((0, 0), (0, 1), (1, 0), (1, 1))
T_CRIT = {31: 2.039513, 63: 1.998341}
PROBE_SEEDS = list(range(279900, 279904))


def models():
    return (
        ("line-1", "step-0", RUNS / "round2" / "step-0.zip", False),
        ("line-1", "step-32768", RUNS / "round2" / "step-32768.zip", True),
        ("line-2", "step-0", ROUND3 / "line-2" / "step-0.zip", False),
        ("line-2", "step-32768", ROUND3 / "line-2" / "step-32768.zip", True),
        ("line-3", "step-0", ROUND3 / "line-3" / "step-0.zip", False),
        ("line-3", "step-32768", ROUND3 / "line-3" / "step-32768.zip", True),
    )


def play_tasks(opponent, model, tasks, width=4):
    envs = [
        UnionArenaSingleDeckEnv(opponent=opponent, randomize_first=False, max_steps=600, timeout_s=90)
        for _ in range(width)
    ]
    results = []
    pending = list(tasks)
    active = [None] * width
    try:
        def start(slot, task):
            seed, seat, first, meta = task
            obs, _info = envs[slot].reset(options={
                "match_seed": int(seed), "seat": int(seat), "first": int(first),
                "policy_seed": (int(seed) ^ 0xA5A5A5A5) & 0xFFFFFFFF,
            })
            active[slot] = {"task": task, "obs": obs, "tally": DecisionTally(), "steps": 0}

        while pending or any(item is not None for item in active):
            for slot in range(width):
                if active[slot] is None and pending:
                    start(slot, pending.pop())
            slots = [slot for slot, item in enumerate(active) if item is not None]
            if not slots:
                break
            obs = np.stack([active[slot]["obs"] for slot in slots])
            masks = np.stack([envs[slot].action_masks() for slot in slots])
            actions, _state = model.predict(obs, action_masks=masks, deterministic=True)
            for column, slot in enumerate(slots):
                action = int(actions[column])
                if not bool(masks[column, action]):
                    raise RuntimeError("deterministic action was illegal")
                obs_i, reward, terminated, truncated, info = envs[slot].step(action)
                item = active[slot]
                item["tally"].add(info)
                item["steps"] += 1
                item["obs"] = obs_i
                if not (terminated or truncated):
                    continue
                seed, seat, first, meta = item["task"]
                tally = item["tally"]
                results.append({
                    **meta, "seed": int(seed), "seat": int(seat), "first": int(first),
                    "opponent": opponent, "reward": float(reward),
                    "reason": info.get("end_reason"), "winner": info.get("winner"),
                    "turn": info.get("turn"), "gym_steps": item["steps"],
                    "engine_total": info.get("engine_total"),
                    "decisions": tally.decisions, "forced_phase": tally.forced_phase,
                    "choice_pass_decisions": tally.choice_pass_decisions,
                    "choice_pass_chosen": tally.choice_pass_chosen,
                    "opportunities": dict(tally.opportunities), "chosen": dict(tally.chosen),
                })
                active[slot] = None
        return results
    finally:
        for env in envs:
            env.close()


def tasks_for(seeds, meta):
    built = []
    for seed in seeds:
        for seat, first in CELLS:
            built.append((seed, seat, first, meta))
    return built


def interval(values):
    count = len(values)
    if count == 0:
        return {"n": 0, "mean": None, "low": None, "high": None}
    mean = float(np.mean(values))
    if count < 2 or (count - 1) not in T_CRIT:
        return {"n": count, "mean": round(mean, 4), "low": None, "high": None}
    spread = float(np.std(values, ddof=1) / math.sqrt(count))
    width = T_CRIT[count - 1] * spread
    return {
        "n": count, "mean": round(mean, 4),
        "low": round(mean - width, 4), "high": round(mean + width, 4),
    }


def half(block):
    if block["mean"] is None:
        return block
    return {
        "n": block["n"],
        "mean": round(block["mean"] / 2, 4),
        "low": None if block["low"] is None else round(block["low"] / 2, 4),
        "high": None if block["high"] is None else round(block["high"] / 2, 4),
    }


def finished(rows):
    return [row for row in rows if row["reason"] == "normal"]


def by_seed(rows):
    grouped = {}
    for row in rows:
        grouped.setdefault(row["seed"], []).append(row)
    return grouped


def paired(endpoint_rows, zero_rows):
    zeros = {(row["seed"], row["seat"], row["first"]): row for row in zero_rows}
    deltas = {}
    dropped = 0
    for row in endpoint_rows:
        other = zeros.get((row["seed"], row["seat"], row["first"]))
        if other is None or row["reason"] != "normal" or other["reason"] != "normal":
            dropped += 1
            continue
        deltas.setdefault(row["seed"], []).append(row["reward"] - other["reward"])
    seed_means = [float(np.mean(values)) for values in deltas.values()]
    reward = interval(seed_means)
    return {
        "paired_seeds": len(seed_means),
        "unpaired_cells": dropped,
        "reward_difference": reward,
        "win_rate_difference": half(reward),
        "seeds_better": sum(value > 0 for value in seed_means),
        "seeds_worse": sum(value < 0 for value in seed_means),
        "seeds_tie": sum(value == 0 for value in seed_means),
    }


def side_name(row):
    return "first" if row["first"] == row["seat"] else "second"


def slice_rate(rows, predicate):
    chosen = [row for row in rows if predicate(row)]
    done = finished(chosen)
    wins = sum(row["reward"] > 0 for row in done)
    return {"games": len(chosen), "finished": len(done), "wins": wins,
            "rate": round(wins / len(done), 4) if done else None}


def decision_summary(rows):
    opportunities = Counter()
    chosen = Counter()
    decisions = forced = choice_decisions = choice_taken = 0
    for row in rows:
        decisions += int(row["decisions"])
        forced += int(row["forced_phase"])
        choice_decisions += int(row["choice_pass_decisions"])
        choice_taken += int(row["choice_pass_chosen"])
        opportunities.update(row["opportunities"])
        chosen.update(row["chosen"])
    by_type = {}
    for key in sorted(set(opportunities) | set(chosen)):
        seen = int(opportunities[key])
        took = int(chosen[key])
        by_type[key] = {
            "opportunities": seen, "chosen": took,
            "opportunity_rate": round(seen / decisions, 4) if decisions else None,
            "take_when_legal": round(took / seen, 4) if seen else None,
        }
    return {
        "learner_decisions": decisions,
        "forced_phase": forced,
        "forced_phase_rate": round(forced / decisions, 4) if decisions else None,
        "choice_pass_decisions": choice_decisions,
        "choice_pass_chosen": choice_taken,
        "choice_pass_rate": round(choice_taken / choice_decisions, 4) if choice_decisions else None,
        "by_type": by_type,
    }


def absolute(rows):
    done = finished(rows)
    wins = sum(row["reward"] > 0 for row in done)
    seed_rates = []
    for _seed, group in by_seed(done).items():
        seed_rates.append(sum(row["reward"] > 0 for row in group) / len(group))
    win = interval(seed_rates)
    turns = [row["turn"] for row in done if row["turn"] is not None]
    engines = [row["engine_total"] for row in done if row["engine_total"] is not None]
    gyms = [row["gym_steps"] for row in done]
    return {
        "games": len(rows),
        "finished": len(done),
        "wins": wins,
        "game_win_rate": round(wins / len(done), 4) if done else None,
        "seed_win_rate": win,
        "above_half": bool(win["low"] is not None and win["low"] > 0.5),
        "first": slice_rate(rows, lambda row: side_name(row) == "first"),
        "second": slice_rate(rows, lambda row: side_name(row) == "second"),
        "seat_0": slice_rate(rows, lambda row: row["seat"] == 0),
        "seat_1": slice_rate(rows, lambda row: row["seat"] == 1),
        "ends": dict(Counter(row["reason"] for row in rows)),
        "mean_turn": round(float(np.mean(turns)), 3) if turns else None,
        "mean_engine_total": round(float(np.mean(engines)), 3) if engines else None,
        "mean_gym_steps": round(float(np.mean(gyms)), 3) if gyms else None,
        "decisions": decision_summary(rows),
    }


def summarize(games):
    report = {"lines": {}}
    for line in ("line-1", "line-2", "line-3"):
        report["lines"][line] = {}
        for opponent in ("frozen-a", "rule", "ppo-b"):
            block = {}
            for name in ("step-0", "step-32768"):
                rows = [row for row in games if row["line"] == line and row["opponent"] == opponent and row["model"] == name]
                if rows:
                    block[name] = absolute(rows)
            zero = [row for row in games if row["line"] == line and row["opponent"] == opponent and row["model"] == "step-0"]
            final = [row for row in games if row["line"] == line and row["opponent"] == opponent and row["model"] == "step-32768"]
            if zero and final:
                block["paired"] = paired(final, zero)
            if block:
                report["lines"][line][opponent] = block
    report["shared_seeds_are_not_extra_samples"] = True
    return report


def run(opponent, path, seeds, meta, width):
    model = MaskablePPO.load(path)
    try:
        return play_tasks(opponent, model, tasks_for(seeds, meta), width=width)
    finally:
        del model


def time_probe():
    ROUND3.mkdir(parents=True, exist_ok=True)
    if sha256(RUNS / "round2" / "step-32768.zip") != FROZEN_HASH:
        raise SystemExit("frozen endpoint hash mismatch")
    started = time.perf_counter()
    games = run("frozen-a", RUNS / "round2" / "step-0.zip", PROBE_SEEDS, {"line": "probe", "model": "step-0"}, 4)
    wall = time.perf_counter() - started
    if len(games) != len(PROBE_SEEDS) * len(CELLS):
        raise SystemExit("probe did not finish every cell")
    per_game = wall / len(games)
    projected = {}
    for count in (32, 64):
        full_games = 60 * count
        projected[str(count)] = round(full_games * per_game / 60, 2)
    payload = {
        "probe_games": len(games), "probe_seeds": PROBE_SEEDS, "parallel_envs": 4,
        "opponent": "frozen-a", "wall_s": round(wall, 3),
        "seconds_per_game": round(per_game, 3),
        "projected_full_eval_minutes": projected,
        "includes_rewards": False,
    }
    PROBE.write_text(json.dumps(payload, indent=2), encoding="utf-8")
    print(json.dumps(payload), flush=True)


def evaluate():
    if not LOCK.is_file():
        raise SystemExit("eval-lock.json is missing; lock the seed count before evaluating")
    lock = json.loads(LOCK.read_text(encoding="utf-8"))
    count = int(lock["n_seeds"])
    start = int(lock["seed_start"])
    if count not in (32, 64) or start != 280000:
        raise SystemExit("refusing an unlocked seed plan")
    seeds = list(range(start, start + count))
    if any(196000 <= seed <= 196031 for seed in seeds):
        raise SystemExit("locked seeds overlap round 2")
    if sha256(RUNS / "round2" / "step-32768.zip") != FROZEN_HASH:
        raise SystemExit("frozen endpoint hash mismatch")
    games = []
    plan = (
        ("frozen-a", False),
        ("rule", False),
        ("ppo-b", True),
    )
    for opponent, endpoint_only in plan:
        for line, name, path, is_endpoint in models():
            if endpoint_only and not is_endpoint:
                continue
            print(f"start {line} {name} vs {opponent}", flush=True)
            batch = run(opponent, path, seeds, {"line": line, "model": name}, 4)
            games.extend(batch)
            print(f"done {line} {name} vs {opponent} {len(batch)}", flush=True)
    report = {
        "lock": lock, "seeds": seeds, "cells": [list(cell) for cell in CELLS],
        "frozen_round2_sha256": FROZEN_HASH,
        "summary": summarize(games), "games": games,
    }
    (ROUND3 / "eval.json").write_text(json.dumps(report), encoding="utf-8")
    print(json.dumps(report["summary"], indent=2), flush=True)


if __name__ == "__main__":
    if len(sys.argv) > 1 and sys.argv[1] == "--time":
        time_probe()
    else:
        evaluate()

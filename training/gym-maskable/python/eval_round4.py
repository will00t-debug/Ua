"""Evaluate the six continuations on one locked seed list.

Each continuation plays its own frozen start. The three starts and six
continuations also play historical model B. Shared seeds stay paired.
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
from train_round4 import HISTORICAL_B, HISTORICAL_B_HASH, plan

ROUND4 = REPO / "training" / "gym-maskable" / "runs" / "round4"
LOCK = ROUND4 / "eval-lock.json"
CELLS = ((0, 0), (0, 1), (1, 0), (1, 1))
T_CRIT = {15: 2.131450, 31: 2.039513}


def sources():
    rows = {}
    for spec in plan()["lines"]:
        rows[spec["line"]] = REPO / spec["source"]
    return rows


def continuation(line, group):
    return ROUND4 / f"line-{line}-{group.lower()}" / "step-32768.zip"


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
        "n": block["n"], "mean": round(block["mean"] / 2, 4),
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


def paired(later_rows, earlier_rows):
    earlier = {(row["seed"], row["seat"], row["first"]): row for row in earlier_rows}
    deltas = {}
    dropped = 0
    for row in later_rows:
        other = earlier.get((row["seed"], row["seat"], row["first"]))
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
    return {
        "games": len(chosen), "finished": len(done), "wins": wins,
        "rate": round(wins / len(done), 4) if done else None,
    }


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
        "forced_phase_rate": round(forced / decisions, 4) if decisions else None,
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
    return {
        "games": len(rows),
        "finished": len(done),
        "wins": wins,
        "game_win_rate": round(wins / len(done), 4) if done else None,
        "seed_win_rate": win,
        "above_half": bool(win["low"] is not None and win["low"] > 0.5),
        "below_half": bool(win["high"] is not None and win["high"] < 0.5),
        "first": slice_rate(rows, lambda row: side_name(row) == "first"),
        "second": slice_rate(rows, lambda row: side_name(row) == "second"),
        "ends": dict(Counter(row["reason"] for row in rows)),
        "mean_turn": round(float(np.mean(turns)), 3) if turns else None,
        "mean_engine_total": round(float(np.mean(engines)), 3) if engines else None,
        "decisions": decision_summary(rows),
    }


def play_tasks(opponent, opponent_model, model, tasks, width=4):
    envs = [
        UnionArenaSingleDeckEnv(
            opponent=opponent, opponent_model=opponent_model,
            randomize_first=False, max_steps=600, timeout_s=90,
        )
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
                action = int(np.asarray(actions).reshape(-1)[column])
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
                    "reward": float(reward), "reason": info.get("end_reason"),
                    "winner": info.get("winner"), "turn": info.get("turn"),
                    "gym_steps": item["steps"], "engine_total": info.get("engine_total"),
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


def run(opponent, opponent_model, path, seeds, meta):
    model = MaskablePPO.load(path, device="cpu")
    try:
        return play_tasks(opponent, opponent_model, model, tasks_for(seeds, meta))
    finally:
        del model


def time_probe():
    document = plan()
    if sha256(HISTORICAL_B) != HISTORICAL_B_HASH:
        raise SystemExit("historical model B changed")
    source = REPO / document["lines"][0]["source"]
    if sha256(source) != document["lines"][0]["sha256"]:
        raise SystemExit("probe source hash changed")
    seeds = list(document["eval"]["probe_seeds"])
    meta = {"line": "probe", "model": "step-32768"}
    started = time.perf_counter()
    self_games = run("rule", str(source), source, seeds, meta)
    self_wall = time.perf_counter() - started
    started = time.perf_counter()
    external_games = run("ppo-b", None, source, seeds, meta)
    external_wall = time.perf_counter() - started
    if len(self_games) != len(seeds) * 4 or len(external_games) != len(seeds) * 4:
        raise SystemExit("probe did not finish every cell")
    self_per = self_wall / len(self_games)
    external_per = external_wall / len(external_games)
    projected = {}
    for count in (16, 32):
        games = 6 * count * 4 + 9 * count * 4
        # Six self-snapshot matches and nine historical-B matches, four cells each.
        seconds = (6 * count * 4) * self_per + (9 * count * 4) * external_per
        projected[str(count)] = round(seconds / 60, 2)
    budget = float(document["eval"]["budget_minutes"])
    chosen = 32 if projected["32"] <= budget else 16
    lock = {
        "n_seeds": chosen,
        "seed_start": int(document["eval"]["seed_start"]),
        "budget_minutes": budget,
        "projected_minutes": projected,
        "probe_seeds": seeds,
        "probe_self_wall_s": round(self_wall, 3),
        "probe_external_wall_s": round(external_wall, 3),
        "probe_games_each": len(seeds) * 4,
        "full_games_at_32": 1920,
        "includes_rewards": False,
        "locked_before_results": True,
    }
    if LOCK.is_file():
        raise SystemExit("eval lock already exists")
    LOCK.write_text(json.dumps(lock, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(lock), flush=True)


def select(games, line, model, opponent):
    return [
        row for row in games
        if row["line"] == line and row["model"] == model and row["opponent"] == opponent
    ]


def summarize(games):
    report = {"lines": {}, "shared_seeds_are_not_extra_samples": True}
    for line in (1, 2, 3):
        own_a = select(games, line, "A", "frozen-self")
        own_b = select(games, line, "B", "frozen-self")
        ext_s = select(games, line, "start", "ppo-b")
        ext_a = select(games, line, "A", "ppo-b")
        ext_b = select(games, line, "B", "ppo-b")
        report["lines"][str(line)] = {
            "against_own_start": {
                "A": absolute(own_a),
                "B": absolute(own_b),
                "B_minus_A": paired(own_b, own_a),
            },
            "against_historical_b": {
                "start": absolute(ext_s),
                "A": absolute(ext_a),
                "B": absolute(ext_b),
                "A_minus_start": paired(ext_a, ext_s),
                "B_minus_start": paired(ext_b, ext_s),
                "B_minus_A": paired(ext_b, ext_a),
            },
        }
    return report


def evaluate():
    if not LOCK.is_file():
        raise SystemExit("eval-lock.json is missing")
    document = plan()
    lock = json.loads(LOCK.read_text(encoding="utf-8"))
    count = int(lock["n_seeds"])
    start = int(lock["seed_start"])
    if count not in (16, 32) or start != int(document["eval"]["seed_start"]):
        raise SystemExit("refusing an unlocked seed plan")
    if sha256(HISTORICAL_B) != HISTORICAL_B_HASH:
        raise SystemExit("historical model B changed")
    seeds = list(range(start, start + count))
    forbidden = [196000, 196031]
    if any(forbidden[0] <= seed <= forbidden[1] for seed in seeds):
        raise SystemExit("eval reused round 2 seeds")
    if any(280000 <= seed <= 280031 for seed in seeds):
        raise SystemExit("eval reused round 3 seeds")
    games = []
    frozen = sources()
    for line in (1, 2, 3):
        source = frozen[line]
        if sha256(source) != next(row["sha256"] for row in document["lines"] if row["line"] == line):
            raise SystemExit("frozen start hash changed")
        for group in ("A", "B"):
            path = continuation(line, group)
            print(f"start line {line} {group} vs own start", flush=True)
            games.extend(run(
                "rule", str(source), path, seeds,
                {"line": line, "model": group, "opponent": "frozen-self"},
            ))
        for model_name, path in (
            ("start", source),
            ("A", continuation(line, "A")),
            ("B", continuation(line, "B")),
        ):
            print(f"start line {line} {model_name} vs historical B", flush=True)
            games.extend(run(
                "ppo-b", None, path, seeds,
                {"line": line, "model": model_name, "opponent": "ppo-b"},
            ))
    if sha256(HISTORICAL_B) != HISTORICAL_B_HASH:
        raise SystemExit("historical model B changed during eval")
    report = {
        "lock": lock,
        "seeds": seeds,
        "summary": summarize(games),
        "games": games,
    }
    (ROUND4 / "eval.json").write_text(json.dumps(report), encoding="utf-8")
    print(json.dumps(report["summary"], indent=2), flush=True)


if __name__ == "__main__":
    if len(sys.argv) > 1 and sys.argv[1] == "--time":
        time_probe()
    else:
        evaluate()

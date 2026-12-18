"""Frozen strength of every round-3 start and round-4 continuation against v2.

No learn() call. The seed count is locked from wall clock before any win rate
is written. PPO does not receive the v2 hard cap.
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

ROUND5 = REPO / "training" / "gym-maskable" / "runs" / "round5"
PLAN_PATH = ROUND5 / "seed-plan.json"
LOCK = ROUND5 / "eval-lock.json"
CELLS = ((0, 0), (0, 1), (1, 0), (1, 1))
T_CRIT = {7: 2.364624, 15: 2.131450, 31: 2.039513}
WIDTH = 4
BUCKETS = ("legal", "not_window", "no_base", "energy", "ap", "other", "unmet")


def plan():
    return json.loads(PLAN_PATH.read_text(encoding="utf-8"))


def check_hashes(document) -> dict:
    found = {}
    for name, (relative, expected) in document["hashes"].items():
        path = REPO / relative
        digest = sha256(path)
        if digest != expected:
            raise SystemExit(f"{name} hash changed")
        found[name] = {"path": relative, "sha256": digest}
    return found


def models(document):
    rows = []
    for name, (relative, _expected) in document["hashes"].items():
        if name in ("frozen-a", "ppo-b", "official-v2"):
            continue
        line = int(name[0])
        role = "start" if name.endswith("start") else name[-1]
        rows.append({
            "id": name, "kind": "ppo", "line": line, "role": role,
            "path": REPO / relative,
        })
    rows.extend([
        {"id": "frozen-a", "kind": "named", "policy": "frozen-a", "line": None, "role": "external"},
        {"id": "ppo-b", "kind": "named", "policy": "ppo-b", "line": None, "role": "external"},
        {"id": "v2-mirror", "kind": "named", "policy": "official-v2", "line": None, "role": "mirror"},
    ])
    return rows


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
    done = [row for row in chosen if row["reason"] == "normal"]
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
            "take_when_legal": round(took / seen, 4) if seen else None,
        }
    return {
        "learner_decisions": decisions,
        "forced_phase_rate": round(forced / decisions, 4) if decisions else None,
        "choice_pass_rate": round(choice_taken / choice_decisions, 4) if choice_decisions else None,
        "by_type": by_type,
    }


def fresh_bucket():
    return {key: 0 for key in ("seen", *BUCKETS)}


def add_family(total, piece):
    if not piece:
        return
    for key in ("seen", *BUCKETS):
        total[key] += int(piece.get(key) or 0)
    by_id = total.setdefault("by_id", {})
    for card_id, row in (piece.get("by_id") or {}).items():
        dest = by_id.setdefault(card_id, fresh_bucket())
        for key in ("seen", *BUCKETS):
            dest[key] += int(row.get(key) or 0)


def rate_family(total):
    seen = total.get("seen") or 0
    out = {"seen": seen}
    for key in BUCKETS:
        count = int(total.get(key) or 0)
        out[key] = count
        out[key + "_share"] = round(count / seen, 4) if seen else None
    by_id = {}
    for card_id, row in (total.get("by_id") or {}).items():
        by_id[card_id] = rate_family({**row, "by_id": {}})
    if by_id:
        out["by_id"] = by_id
    return out


class GameCover:
    def __init__(self):
        self.raid = fresh_bucket()
        self.raid["by_id"] = {}
        self.event = fresh_bucket()
        self.event["by_id"] = {}
        self.early = []
        self.play_front = 0
        self.play_energy = 0
        self.play_both = 0
        self.play_front_when_both = 0
        self.play_energy_when_both = 0
        self.activate = 0
        self.window = 0
        self.green_sum = 0.0
        self.ap_sum = 0
        self.decisions = 0
        self.raid_decisions = 0
        self.event_decisions = 0
        self.ever_raid = set()
        self.ever_event = set()

    def add(self, info):
        cover = info.get("coverage")
        if not cover:
            return
        self.decisions += 1
        add_family(self.raid, cover.get("raid"))
        add_family(self.event, cover.get("event"))
        if (cover.get("raid") or {}).get("seen"):
            self.raid_decisions += 1
        if (cover.get("event") or {}).get("seen"):
            self.event_decisions += 1
        for card_id, row in ((cover.get("raid") or {}).get("by_id") or {}).items():
            if row.get("seen"):
                self.ever_raid.add(card_id)
        for card_id, row in ((cover.get("event") or {}).get("by_id") or {}).items():
            if row.get("seen"):
                self.ever_event.add(card_id)
        if cover.get("window"):
            self.window += 1
            self.green_sum += float(cover.get("green") or 0)
            self.ap_sum += int(cover.get("apReady") or 0)
        early = cover.get("early")
        if early:
            self.early.append(early)
        choice = info.get("learner_choice") or ""
        if choice == "play":
            both = int(cover.get("playFront") or 0) > 0 and int(cover.get("playEnergy") or 0) > 0
            line = info.get("learner_line") or ""
            if line == "front":
                self.play_front += 1
                if both:
                    self.play_front_when_both += 1
            elif line == "energy":
                self.play_energy += 1
                if both:
                    self.play_energy_when_both += 1
            if both:
                self.play_both += 1
        if choice.startswith("activate") or choice.startswith("handActivate"):
            self.activate += 1

    def snapshot(self):
        return {
            "decisions": self.decisions,
            "raid_decisions": self.raid_decisions,
            "event_decisions": self.event_decisions,
            "window": self.window,
            "green_sum": self.green_sum,
            "ap_sum": self.ap_sum,
            "play_front": self.play_front,
            "play_energy": self.play_energy,
            "play_both": self.play_both,
            "play_front_when_both": self.play_front_when_both,
            "play_energy_when_both": self.play_energy_when_both,
            "activate": self.activate,
            "raid": self.raid,
            "event": self.event,
            "early": self.early,
            "ever_raid": sorted(self.ever_raid),
            "ever_event": sorted(self.ever_event),
        }


def merge_cover(rows):
    total = GameCover()
    early = {1: [], 2: [], 3: []}
    ever_raid = Counter()
    ever_event = Counter()
    games = len(rows)
    for row in rows:
        cover = row.get("coverage") or {}
        total.decisions += int(cover.get("decisions") or 0)
        total.raid_decisions += int(cover.get("raid_decisions") or 0)
        total.event_decisions += int(cover.get("event_decisions") or 0)
        total.window += int(cover.get("window") or 0)
        total.green_sum += float(cover.get("green_sum") or 0)
        total.ap_sum += int(cover.get("ap_sum") or 0)
        total.play_front += int(cover.get("play_front") or 0)
        total.play_energy += int(cover.get("play_energy") or 0)
        total.play_both += int(cover.get("play_both") or 0)
        total.play_front_when_both += int(cover.get("play_front_when_both") or 0)
        total.play_energy_when_both += int(cover.get("play_energy_when_both") or 0)
        total.activate += int(cover.get("activate") or 0)
        add_family(total.raid, cover.get("raid"))
        add_family(total.event, cover.get("event"))
        for item in cover.get("early") or []:
            early.setdefault(int(item["index"]), []).append(item)
        for card_id in cover.get("ever_raid") or []:
            ever_raid[card_id] += 1
        for card_id in cover.get("ever_event") or []:
            ever_event[card_id] += 1
    plays = total.play_front + total.play_energy
    both = total.play_both
    early_out = {}
    for index, items in early.items():
        if not items:
            continue
        ids = Counter()
        for item in items:
            ids.update(item.get("energyIds") or [])
        early_out[str(index)] = {
            "games": len(items),
            "mean_energy": round(float(np.mean([item["energy"] for item in items])), 3),
            "mean_front": round(float(np.mean([item["front"] for item in items])), 3),
            "mean_green": round(float(np.mean([item["green"] for item in items])), 3),
            "mean_ap": round(float(np.mean([item["ap"] for item in items])), 3),
            "energy_ids": dict(ids),
        }
    return {
        "games": games,
        "decisions": total.decisions,
        "raid_in_hand_decision_rate": round(total.raid_decisions / total.decisions, 4) if total.decisions else None,
        "event_in_hand_decision_rate": round(total.event_decisions / total.decisions, 4) if total.decisions else None,
        "mean_green_on_main": round(total.green_sum / total.window, 3) if total.window else None,
        "mean_ap_on_main": round(total.ap_sum / total.window, 3) if total.window else None,
        "plays": plays,
        "play_energy_share": round(total.play_energy / plays, 4) if plays else None,
        "play_front_share": round(total.play_front / plays, 4) if plays else None,
        "both_lines_legal": both,
        "energy_when_both_lines": round(total.play_energy_when_both / both, 4) if both else None,
        "activate": total.activate,
        "raid": rate_family(total.raid),
        "event": rate_family(total.event),
        "games_ever_holding": {
            "raid": {key: {"games": value, "rate": round(value / games, 4)} for key, value in sorted(ever_raid.items())},
            "event": {key: {"games": value, "rate": round(value / games, 4)} for key, value in sorted(ever_event.items())},
        },
        "early_main": early_out,
    }


def absolute(rows):
    done = [row for row in rows if row["reason"] == "normal"]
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
        "coverage": merge_cover(rows),
    }


def tasks_for(seeds, meta):
    built = []
    for seed in seeds:
        for seat, first in CELLS:
            built.append((seed, seat, first, meta))
    return built


def open_envs():
    return [
        UnionArenaSingleDeckEnv(
            opponent="official-v2", coverage=True, randomize_first=False,
            max_steps=600, timeout_s=120,
        )
        for _ in range(WIDTH)
    ]


def play(envs, tasks, select):
    results = []
    pending = list(tasks)
    active = [None] * len(envs)
    try:
        def start(slot, task):
            seed, seat, first, meta = task
            obs, _info = envs[slot].reset(options={
                "match_seed": int(seed), "seat": int(seat), "first": int(first),
                "policy_seed": (int(seed) ^ 0xA5A5A5A5) & 0xFFFFFFFF,
            })
            active[slot] = {"task": task, "obs": obs, "tally": DecisionTally(), "cover": GameCover(), "steps": 0}

        while pending or any(item is not None for item in active):
            for slot in range(len(envs)):
                if active[slot] is None and pending:
                    start(slot, pending.pop())
            slots = [slot for slot, item in enumerate(active) if item is not None]
            if not slots:
                break
            obs = np.stack([active[slot]["obs"] for slot in slots])
            actions = select(slots, obs)
            for column, slot in enumerate(slots):
                action = int(actions[column])
                if not bool(envs[slot].action_masks()[action]):
                    raise RuntimeError("learner action was illegal")
                obs_i, reward, terminated, truncated, info = envs[slot].step(action)
                item = active[slot]
                item["tally"].add(info)
                item["cover"].add(info)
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
                    "coverage": item["cover"].snapshot(),
                })
                active[slot] = None
        return results
    finally:
        pass


def run_spec(spec, seeds):
    meta = {"model": spec["id"], "line": spec["line"], "role": spec["role"]}
    envs = open_envs()
    tasks = tasks_for(seeds, meta)
    try:
        if spec["kind"] == "ppo":
            model = MaskablePPO.load(str(spec["path"]), device="cpu")

            def select(_slots, obs, model=model):
                masks = np.stack([envs[slot].action_masks() for slot in _slots])
                actions, _state = model.predict(obs, action_masks=masks, deterministic=True)
                return np.asarray(actions).reshape(-1)

            try:
                return play(envs, tasks, select)
            finally:
                del model
        def select(slots, _obs, policy=spec["policy"]):
            return [envs[slot].advise(policy) for slot in slots]
        return play(envs, tasks, select)
    finally:
        for env in envs:
            env.close()


def time_probe():
    document = plan()
    if LOCK.is_file():
        raise SystemExit("eval lock already exists")
    check_hashes(document)
    seeds = list(document["eval"]["probe_seeds"])
    ppo = next(row for row in models(document) if row["id"] == "1-start")
    mirror = next(row for row in models(document) if row["id"] == "v2-mirror")
    started = time.perf_counter()
    ppo_games = run_spec(ppo, seeds)
    ppo_wall = time.perf_counter() - started
    started = time.perf_counter()
    mirror_games = run_spec(mirror, seeds)
    mirror_wall = time.perf_counter() - started
    expected = len(seeds) * 4
    if len(ppo_games) != expected or len(mirror_games) != expected:
        raise SystemExit("probe did not finish every cell")
    if any(row["reason"] != "normal" for row in ppo_games + mirror_games):
        raise SystemExit("probe did not finish normally")
    ppo_per = ppo_wall / len(ppo_games)
    mirror_per = mirror_wall / len(mirror_games)
    # Nine PPO learners and three named learners. The mirror probe stands in
    # for frozen A, historical B, and the v2 mirror.
    projected = {}
    for count in (8, 16, 32):
        seconds = (9 * count * 4) * ppo_per + (3 * count * 4) * mirror_per
        projected[str(count)] = round(seconds / 60, 2)
    budget = float(document["budget_minutes"])
    chosen = 8
    for count in (32, 16, 8):
        if projected[str(count)] <= budget:
            chosen = count
            break
    del ppo_games, mirror_games
    lock = {
        "n_seeds": chosen,
        "seed_start": int(document["eval"]["seed_start"]),
        "budget_minutes": budget,
        "projected_minutes": projected,
        "projection_exceeds_budget": projected[str(chosen)] > budget,
        "probe_seeds": seeds,
        "probe_ppo_wall_s": round(ppo_wall, 3),
        "probe_mirror_wall_s": round(mirror_wall, 3),
        "probe_games_each": expected,
        "full_games_at_32": 1536,
        "includes_rewards": False,
        "locked_before_results": True,
    }
    LOCK.write_text(json.dumps(lock, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(lock), flush=True)


def select_rows(games, model_id):
    return [row for row in games if row["model"] == model_id]


def training_sampling():
    rows = {}
    root = REPO / "training" / "gym-maskable" / "runs" / "round4"
    for name in ("1-a", "1-b", "2-a", "2-b", "3-a", "3-b"):
        document = json.loads((root / f"line-{name}" / "train.json").read_text(encoding="utf-8"))
        detail = document["trace"]["decisions_detail"]
        by_type = detail["by_type"]
        rows[name] = {
            "opponent": document["config"]["opponent"],
            "choice_pass_rate": detail["choice_pass_rate"],
            "forced_phase_rate": detail["forced_phase_rate"],
            "raid": by_type.get("raid"),
            "event": by_type.get("event"),
        }
    return {
        "note": "Round 4 sampling was stochastic and the opponent was the rule bot or the frozen self. It is not another sample of this v2 evaluation.",
        "lines": rows,
    }


def evaluate():
    if not LOCK.is_file():
        raise SystemExit("eval-lock.json is missing")
    document = plan()
    lock = json.loads(LOCK.read_text(encoding="utf-8"))
    count = int(lock["n_seeds"])
    start = int(lock["seed_start"])
    if count not in (8, 16, 32) or start != int(document["eval"]["seed_start"]):
        raise SystemExit("refusing an unlocked seed plan")
    hashes = check_hashes(document)
    seeds = list(range(start, start + count))
    forbidden = [(196000, 196031), (280000, 280031), (460000, 460031), (479900, 479903)]
    for low, high in forbidden:
        if any(low <= seed <= high for seed in seeds):
            raise SystemExit("eval reused a reserved seed")
    games = []
    for spec in models(document):
        print(f"start {spec['id']}", flush=True)
        games.extend(run_spec(spec, seeds))
    if check_hashes(document) != hashes:
        raise SystemExit("a frozen file changed during eval")
    expected = len(models(document)) * count * 4
    if len(games) != expected:
        raise SystemExit("eval did not finish every cell")
    summary = {}
    for spec in models(document):
        summary[spec["id"]] = absolute(select_rows(games, spec["id"]))
    paired_rows = {}
    for line in (1, 2, 3):
        start_rows = select_rows(games, f"{line}-start")
        group_a = select_rows(games, f"{line}-A")
        group_b = select_rows(games, f"{line}-B")
        paired_rows[str(line)] = {
            "A_minus_start": paired(group_a, start_rows),
            "B_minus_start": paired(group_b, start_rows),
            "B_minus_A": paired(group_b, group_a),
        }
    report = {
        "lock": lock,
        "seeds": seeds,
        "hashes": hashes,
        "summary": summary,
        "paired": paired_rows,
        "training_sampling": training_sampling(),
        "games": games,
    }
    (ROUND5 / "eval.json").write_text(json.dumps(report), encoding="utf-8")
    public = {"summary": {
        key: {field: value[field] for field in (
            "games", "finished", "wins", "game_win_rate", "seed_win_rate",
            "above_half", "below_half", "first", "second", "ends",
            "mean_turn", "mean_engine_total",
        )} for key, value in summary.items()}, "paired": paired_rows}
    print(json.dumps(public, indent=2), flush=True)


if __name__ == "__main__":
    if len(sys.argv) > 1 and sys.argv[1] == "--time":
        time_probe()
    else:
        evaluate()

"""Where the imitation gap sits: the opening, or the rest of the game.

No weight is updated. The seed count is locked from wall clock before any
win rate is kept. The switch turn is the one written in the seed plan.
"""

from __future__ import annotations

import json
import os
import sys
import time
from pathlib import Path

import numpy as np
from sb3_contrib import MaskablePPO

PYTHON = Path(__file__).resolve().parent
REPO = PYTHON.parents[2]
os.environ["PYTHONPATH"] = str(PYTHON) + os.pathsep + os.environ.get("PYTHONPATH", "")
sys.path.insert(0, str(PYTHON))
os.chdir(REPO)

from eval_round5 import CELLS, GameCover, absolute, paired
from eval_round6 import check_student, holm, student_p, t_stat
from gym_union_arena import UnionArenaSingleDeckEnv
from gym_union_arena.monitor import DecisionTally
from train_round2 import sha256

ROUND7 = REPO / "training" / "gym-maskable" / "runs" / "round7"
PLAN_PATH = ROUND7 / "seed-plan.json"
LOCK = ROUND7 / "eval-lock.json"
WIDTH = 4


def plan():
    return json.loads(PLAN_PATH.read_text(encoding="utf-8"))


class SwitchTracker:
    """Opening side until the fourth own turn. Pending latches the side."""

    def __init__(self, seat, mode):
        self.seat = int(seat)
        self.mode = mode
        self.own_turns = 0
        self.seen_turn = None
        self.latch = None
        self.v2 = 0
        self.ppo = 0

    def _count(self, active, turn, phase):
        # Setup and the opening mulligan are turn 0. They are not own turns.
        if phase == "setup" or turn in (None, 0):
            return
        if active == self.seat and turn != self.seen_turn:
            self.own_turns += 1
            self.seen_turn = turn

    def _side(self):
        opening = self.own_turns < 4
        if self.mode == "baseline":
            return "ppo"
        if self.mode == "mirror":
            return "v2"
        if self.mode == "opening":
            return "v2" if opening else "ppo"
        if self.mode == "midlate":
            return "ppo" if opening else "v2"
        raise RuntimeError(f"unknown switch mode {self.mode}")

    def policy(self, info):
        pending = info.get("pending_kind") or ""
        active = info.get("active")
        turn = info.get("turn")
        phase = info.get("phase") or ""
        if pending:
            if self.latch is None:
                self._count(active, turn, phase)
                self.latch = self._side()
            side = self.latch
        else:
            self.latch = None
            self._count(active, turn, phase)
            side = self._side()
        if side == "v2":
            self.v2 += 1
        else:
            self.ppo += 1
        return side


def check_switch_rules():
    def run(seat, mode, rows):
        tracker = SwitchTracker(seat, mode)
        return [
            tracker.policy({
                "active": active, "turn": turn, "pending_kind": pending, "phase": phase,
            })
            for active, turn, pending, phase in rows
        ]

    opening = run(0, "opening", [
        (0, 0, "opening-mulligan", "setup"),
        (0, 1, "", "start"), (0, 1, "", "main"),
        (1, 2, "chooseBlock", "attack"), (1, 2, "chooseTrigger", "attack"),
        (0, 3, "", "main"), (1, 4, "", "attack"),
        (0, 5, "", "main"), (1, 6, "chooseBlock", "attack"),
        (0, 7, "", "start"), (0, 7, "effect", "main"),
    ])
    if opening != ["v2", "v2", "v2", "v2", "v2", "v2", "v2", "v2", "v2", "ppo", "ppo"]:
        raise SystemExit(f"opening switch sequence {opening}")
    second = run(0, "midlate", [
        (1, 1, "chooseBlock", "attack"), (0, 2, "", "start"), (1, 3, "", "attack"),
        (0, 4, "", "main"), (1, 5, "", "attack"), (0, 6, "", "main"),
        (1, 7, "", "attack"), (0, 8, "", "start"),
    ])
    if second != ["ppo", "ppo", "ppo", "ppo", "ppo", "ppo", "ppo", "v2"]:
        raise SystemExit(f"midlate switch sequence {second}")
    held = run(0, "opening", [
        (0, 1, "", "main"), (0, 3, "", "main"),
        (0, 5, "effect", "main"), (0, 7, "effect", "main"),
        (0, 7, "", "main"),
    ])
    if held != ["v2", "v2", "v2", "v2", "ppo"]:
        raise SystemExit(f"pending latch sequence {held}")


def hashes(document):
    found = {}
    for name, (relative, expected) in document["hashes"].items():
        digest = sha256(REPO / relative)
        if digest != expected:
            raise SystemExit(f"{name} hash changed")
        found[name] = digest
    return found


def specs(document):
    rows = []
    for line in (1, 2, 3):
        relative, _expected = document["hashes"][f"bc-{line}"]
        for mode in ("baseline", "opening", "midlate"):
            rows.append({
                "id": f"bc-{line}-{mode}", "line": line, "mode": mode,
                "path": REPO / relative,
            })
    rows.append({"id": "v2-mirror", "line": None, "mode": "mirror", "path": None})
    return rows


def open_envs():
    return [
        UnionArenaSingleDeckEnv(
            opponent="official-v2", coverage=True, randomize_first=False,
            max_steps=600, timeout_s=180,
        )
        for _ in range(WIDTH)
    ]


def play(envs, tasks, models):
    results = []
    pending = list(tasks)
    active = [None] * len(envs)
    try:
        def start(slot, task):
            seed, seat, first, spec = task
            obs, info = envs[slot].reset(options={
                "match_seed": int(seed), "seat": int(seat), "first": int(first),
                "policy_seed": (int(seed) ^ 0xA5A5A5A5) & 0xFFFFFFFF,
            })
            active[slot] = {
                "task": task, "obs": obs, "info": info,
                "tracker": SwitchTracker(seat, spec["mode"]),
                "tally": DecisionTally(), "cover": GameCover(), "steps": 0,
            }

        while pending or any(item is not None for item in active):
            for slot in range(len(envs)):
                if active[slot] is None and pending:
                    start(slot, pending.pop())
            slots = [slot for slot, item in enumerate(active) if item is not None]
            if not slots:
                break
            actions = {}
            ppo_slots = []
            for slot in slots:
                item = active[slot]
                side = item["tracker"].policy(item["info"])
                if side == "ppo":
                    ppo_slots.append(slot)
                else:
                    actions[slot] = envs[slot].advise("official-v2")
            if ppo_slots:
                spec = active[ppo_slots[0]]["task"][3]
                model = models[spec["id"]]
                obs = np.stack([active[slot]["obs"] for slot in ppo_slots])
                masks = np.stack([envs[slot].action_masks() for slot in ppo_slots])
                chosen, _state = model.predict(obs, action_masks=masks, deterministic=True)
                chosen = np.asarray(chosen).reshape(-1)
                for column, slot in enumerate(ppo_slots):
                    actions[slot] = int(chosen[column])
            for slot in slots:
                action = int(actions[slot])
                if not bool(envs[slot].action_masks()[action]):
                    raise SystemExit("learner action was outside the mask")
                obs_i, reward, terminated, truncated, info = envs[slot].step(action)
                item = active[slot]
                item["tally"].add(info)
                item["cover"].add(info)
                item["steps"] += 1
                item["obs"] = obs_i
                item["info"] = info
                if not (terminated or truncated):
                    continue
                seed, seat, first, spec = item["task"]
                tally = item["tally"]
                results.append({
                    "model": spec["id"], "line": spec["line"], "mode": spec["mode"],
                    "seed": int(seed), "seat": int(seat), "first": int(first),
                    "reward": float(reward), "reason": info.get("end_reason"),
                    "winner": info.get("winner"), "turn": info.get("turn"),
                    "gym_steps": item["steps"], "engine_total": info.get("engine_total"),
                    "decisions": tally.decisions, "forced_phase": tally.forced_phase,
                    "choice_pass_decisions": tally.choice_pass_decisions,
                    "choice_pass_chosen": tally.choice_pass_chosen,
                    "opportunities": dict(tally.opportunities), "chosen": dict(tally.chosen),
                    "coverage": item["cover"].snapshot(),
                    "v2_decisions": item["tracker"].v2,
                    "ppo_decisions": item["tracker"].ppo,
                    "own_turns": item["tracker"].own_turns,
                })
                active[slot] = None
        return results
    finally:
        pass


def run_spec(spec, seeds, model):
    envs = open_envs()
    tasks = [(seed, seat, first, spec) for seed in seeds for seat, first in CELLS]
    models = {spec["id"]: model}
    try:
        return play(envs, tasks, models)
    finally:
        for env in envs:
            env.close()


def require_switch(rows):
    for mode in ("opening", "midlate"):
        chosen = [row for row in rows if row["mode"] == mode]
        if not chosen:
            continue
        if sum(row["v2_decisions"] for row in chosen) < 1 or sum(row["ppo_decisions"] for row in chosen) < 1:
            raise SystemExit(f"{mode} never used both policies")
        if max(row["own_turns"] for row in chosen) < 4:
            raise SystemExit(f"{mode} never reached the fourth own turn")


def time_probe():
    if LOCK.is_file():
        raise SystemExit("eval lock already exists")
    document = plan()
    check_switch_rules()
    check_student()
    digest = hashes(document)
    seeds = list(document["eval"]["probe_seeds"])
    by_id = {row["id"]: row for row in specs(document)}
    walls = {}
    checked = []
    for name in document["eval"]["probe_specs"]:
        spec = by_id[name]
        model = None if spec["path"] is None else MaskablePPO.load(str(spec["path"]), device="cpu")
        started = time.perf_counter()
        games = run_spec(spec, seeds, model)
        walls[name] = time.perf_counter() - started
        if len(games) != len(seeds) * 4 or any(row["reason"] != "normal" for row in games):
            raise SystemExit(f"probe {name} did not finish normally")
        checked.extend(games)
        del model
        del games
    require_switch(checked)
    per_seed = {name: wall / len(seeds) for name, wall in walls.items()}
    def project(count):
        seconds = count * (
            3 * per_seed["bc-1-baseline"]
            + 3 * per_seed["bc-1-opening"]
            + 3 * per_seed["bc-1-midlate"]
            + per_seed["v2-mirror"]
        )
        return round(seconds / 60, 2)
    projected = {str(count): project(count) for count in (16, 32)}
    budget = float(document["eval"]["budget_minutes"])
    chosen = 32 if projected["32"] <= budget else 16
    body = {
        "n_seeds": chosen,
        "seed_start": int(document["eval"]["seed_start"]),
        "budget_minutes": budget,
        "projected_minutes": projected,
        "projection_exceeds_budget": projected[str(chosen)] > budget,
        "probe_seeds": seeds,
        "probe_wall_s": {name: round(wall, 3) for name, wall in walls.items()},
        "includes_rewards": False,
        "locked_before_results": True,
        "hashes": digest,
    }
    LOCK.write_text(json.dumps(body, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(body), flush=True)


def evaluate():
    if not LOCK.is_file():
        raise SystemExit("eval-lock.json is missing")
    document = plan()
    check_switch_rules()
    check_student()
    lock = json.loads(LOCK.read_text(encoding="utf-8"))
    count = int(lock["n_seeds"])
    start = int(lock["seed_start"])
    if count not in (16, 32) or start != int(document["eval"]["seed_start"]):
        raise SystemExit("refusing an unlocked seed plan")
    before = hashes(document)
    seeds = list(range(start, start + count))
    forbidden = [
        (196000, 196031), (280000, 280031), (460000, 460031), (480000, 480031),
        (499900, 500239), (519900, 520031), (530000, 530001), (539900, 539903),
    ]
    for low, high in forbidden:
        if any(low <= seed <= high for seed in seeds):
            raise SystemExit("eval reused a reserved seed")
    rows = []
    loaded = {}
    for spec in specs(document):
        if spec["path"] is not None and spec["line"] not in loaded:
            loaded[spec["line"]] = MaskablePPO.load(str(spec["path"]), device="cpu")
        print(f"start {spec['id']}", flush=True)
        model = None if spec["line"] is None else loaded[spec["line"]]
        rows.extend(run_spec(spec, seeds, model))
    if hashes(document) != before:
        raise SystemExit("a frozen file changed during eval")
    expected = len(specs(document)) * count * 4
    if len(rows) != expected or any(row["reason"] != "normal" for row in rows):
        raise SystemExit("eval did not finish every cell normally")
    require_switch(rows)
    summary = {}
    by_model = {}
    for spec in specs(document):
        chosen = [row for row in rows if row["model"] == spec["id"]]
        by_model[spec["id"]] = chosen
        block = absolute(chosen)
        block["policy_decisions"] = {
            "v2": sum(row["v2_decisions"] for row in chosen),
            "ppo": sum(row["ppo_decisions"] for row in chosen),
            "reached_fourth_own_turn": sum(row["own_turns"] >= 4 for row in chosen),
        }
        summary[spec["id"]] = block
    contrasts = []
    paired_rows = {}
    for line in (1, 2, 3):
        paired_rows[str(line)] = {}
        base = by_model[f"bc-{line}-baseline"]
        for mode in ("opening", "midlate"):
            block = paired(by_model[f"bc-{line}-{mode}"], base)
            paired_rows[str(line)][f"{mode}_minus_baseline"] = block
            deltas = seed_deltas(by_model[f"bc-{line}-{mode}"], base)
            mean, stat = t_stat(deltas)
            if stat is None or not np.isfinite(stat):
                prob = 1.0 if mean == 0 else 0.0
            else:
                prob = student_p(abs(stat), len(deltas) - 1)
            contrasts.append({
                "line": line, "correction": mode,
                "mean_win_rate": round(mean / 2, 6),
                "p": None if prob is None else round(prob, 6),
                "positive": mean > 0,
            })
    adjusted = holm([row["p"] if row["p"] is not None else 1.0 for row in contrasts])
    for row, value in zip(contrasts, adjusted):
        row["holm"] = round(value, 6)
        row["reliable"] = bool(row["positive"] and value < 0.05)
    reliable = {
        mode: [row["line"] for row in contrasts if row["correction"] == mode and row["reliable"]]
        for mode in ("opening", "midlate")
    }
    opening_benefit = len(reliable["opening"]) >= 2
    midlate_benefit = len(reliable["midlate"]) >= 2
    report = {
        "lock": lock,
        "seeds": seeds,
        "hashes": before,
        "summary": summary,
        "paired": paired_rows,
        "contrasts": contrasts,
        "reliable_lines": reliable,
        "opening_benefit": opening_benefit,
        "midlate_benefit": midlate_benefit,
        "games": rows,
    }
    (ROUND7 / "eval.json").write_text(json.dumps(report), encoding="utf-8")
    public = {
        "opening_benefit": opening_benefit,
        "midlate_benefit": midlate_benefit,
        "reliable_lines": reliable,
        "contrasts": contrasts,
        "win": {
            key: {
                "wins": value["wins"], "rate": value["game_win_rate"],
                "low": value["seed_win_rate"]["low"], "high": value["seed_win_rate"]["high"],
                "first": value["first"]["wins"], "second": value["second"]["wins"],
            }
            for key, value in summary.items()
        },
    }
    print(json.dumps(public, indent=2), flush=True)


def seed_deltas(later, earlier):
    other = {(row["seed"], row["seat"], row["first"]): row for row in earlier}
    grouped = {}
    for row in later:
        match = other.get((row["seed"], row["seat"], row["first"]))
        if match is None or row["reason"] != "normal" or match["reason"] != "normal":
            continue
        grouped.setdefault(row["seed"], []).append(row["reward"] - match["reward"])
    return [float(np.mean(values)) for values in grouped.values()]


if __name__ == "__main__":
    check_switch_rules()
    if len(sys.argv) > 1 and sys.argv[1] == "--time":
        time_probe()
    else:
        evaluate()

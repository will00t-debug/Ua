"""Replay round-5 positions before any imitation training.

Confirms whether BLC-1-083 and BLC-4-066 lose their energy because they are
moved off the energy line, and whether the vector matches that live state.
A failed observation check or an unmapped v2 action stops the round.
"""

from __future__ import annotations

import json
import os
import sys
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
from sb3_contrib import MaskablePPO

PYTHON = Path(__file__).resolve().parent
REPO = PYTHON.parents[2]
os.environ["PYTHONPATH"] = str(PYTHON) + os.pathsep + os.environ.get("PYTHONPATH", "")
sys.path.insert(0, str(PYTHON))
os.chdir(REPO)

from gym_union_arena import UnionArenaSingleDeckEnv
from train_round2 import sha256

OUT = REPO / "training" / "gym-maskable" / "runs" / "round6"
CELLS = ((0, 0), (0, 1), (1, 0), (1, 1))
SEEDS = list(range(480000, 480004))
GENERATORS = ("BLC-1-083", "BLC-4-066")
MODELS = {
    "1-start": (
        "training/gym-maskable/runs/round2/step-32768.zip",
        "bab947bdeec16e52b2172bee195614b9334495b9120fe75dd72e2f7e3e0a3c2f",
    ),
    "3-B": (
        "training/gym-maskable/runs/round4/line-3-b/step-32768.zip",
        "302ba2d572a7e3c5f203a42613cc0e150035d4d2e5ad2a19827e6b00dd0d2348",
    ),
}
V2 = (
    "training/white-sword-ai/weights/v2-capped.json",
    "a06d2f9fc209769741e7cb266b26e052e9326d975b392e324ab8bdcaca8c4ffa",
)


def check_hashes():
    for name, (relative, expected) in {**MODELS, "official-v2": V2}.items():
        digest = sha256(REPO / relative)
        if digest != expected:
            raise SystemExit(f"{name} hash changed")


def check_vector(obs, trace):
    if not trace or not trace.get("observationOk"):
        raise SystemExit("observation check did not run")
    layout = trace["layout"]
    green = float(obs[int(layout["green"])]) * 16
    ap = float(obs[int(layout["apReady"])]) * 8
    if abs(green - float(trace["green"])) > 1e-3:
        raise SystemExit("observation energy does not match the live total")
    if abs(ap - float(trace["apReady"])) > 1e-3:
        raise SystemExit("observation AP does not match the live total")
    text = json.dumps(trace)
    if "uid" in text or any(isinstance(item, str) and len(item) > 2 and item[1] == "-" and item[0] in "01" for item in _strings(trace)):
        raise SystemExit("trace leaked a private id")


def _strings(value):
    if isinstance(value, str):
        yield value
    elif isinstance(value, dict):
        yield from value.keys()
        for item in value.values():
            yield from _strings(item)
    elif isinstance(value, list):
        for item in value:
            yield from _strings(item)


def play_ppo(model_name):
    relative, _expected = MODELS[model_name]
    envs = [
        UnionArenaSingleDeckEnv(
            opponent="official-v2", trace=True, randomize_first=False,
            max_steps=600, timeout_s=120,
        )
        for _ in range(4)
    ]
    model = MaskablePPO.load(str(REPO / relative), device="cpu")
    tasks = [(seed, seat, first) for seed in SEEDS for seat, first in CELLS]
    games = []
    try:
        pending = list(tasks)
        active = [None] * len(envs)

        def start(slot, task):
            seed, seat, first = task
            obs, _info = envs[slot].reset(options={
                "match_seed": int(seed), "seat": int(seat), "first": int(first),
            })
            active[slot] = {"task": task, "obs": obs, "steps": []}

        while pending or any(item is not None for item in active):
            for slot in range(len(envs)):
                if active[slot] is None and pending:
                    start(slot, pending.pop())
            slots = [slot for slot, item in enumerate(active) if item is not None]
            if not slots:
                break
            obs = np.stack([active[slot]["obs"] for slot in slots])
            masks = np.stack([envs[slot].action_masks() for slot in slots])
            actions, _state = model.predict(obs, action_masks=masks, deterministic=True)
            actions = np.asarray(actions).reshape(-1)
            for column, slot in enumerate(slots):
                action = int(actions[column])
                if not bool(envs[slot].action_masks()[action]):
                    raise SystemExit("ppo action was outside the mask")
                before = active[slot]["obs"]
                obs_i, _reward, terminated, truncated, info = envs[slot].step(action)
                trace = info.get("trace")
                check_vector(before, trace)
                active[slot]["steps"].append({
                    "type": trace["type"], "mode": trace["mode"], "line": trace["line"],
                    "cardId": trace["cardId"], "cardGen": trace["cardGen"],
                    "turn": trace["turn"], "early": trace["early"], "phase": trace["phase"],
                    "green": trace["green"], "apReady": trace["apReady"],
                    "legalCount": trace["legalCount"],
                    "moveLegal": trace["moveLegal"], "extraDrawLegal": trace["extraDrawLegal"],
                    "raidLegal": trace["raidLegal"], "eventLegal": trace["eventLegal"],
                    "playEnergyLegal": trace["playEnergyLegal"],
                    "energy": trace["energy"], "hand": trace["hand"],
                })
                active[slot]["obs"] = obs_i
                if terminated or truncated:
                    if info.get("end_reason") != "normal":
                        raise SystemExit(f"ppo replay ended {info.get('end_reason')}")
                    seed, seat, first = active[slot]["task"]
                    games.append({
                        "model": model_name, "seed": seed, "seat": seat, "first": first,
                        "actor": seat, "steps": active[slot]["steps"],
                    })
                    active[slot] = None
        return games
    finally:
        del model
        for env in envs:
            env.close()


def play_v2():
    envs = [
        UnionArenaSingleDeckEnv(
            opponent="official-v2", randomize_first=False, max_steps=600, timeout_s=180,
        )
        for _ in range(4)
    ]
    tasks = [(seed, first) for seed in SEEDS for first in (0, 1)]

    def one(slot, task):
        seed, first = task
        view = envs[slot].collect_mirror(seed, first, store=False, timeout=180)
        if view.get("endReason") != "normal" or view.get("fault"):
            raise SystemExit(f"v2 replay ended {view.get('endReason')} {view.get('error')}")
        rows = view.get("decisions")
        if not isinstance(rows, list) or not rows:
            raise SystemExit("v2 replay returned no decisions")
        if any(not row.get("observationOk") for row in rows):
            raise SystemExit("v2 observation check failed")
        if "uid" in json.dumps(rows):
            raise SystemExit("v2 trace leaked a private id")
        return {"model": "v2-mirror", "seed": seed, "first": first, "steps": rows}

    try:
        games = []
        for offset in range(0, len(tasks), 4):
            wave = tasks[offset:offset + 4]
            with ThreadPoolExecutor(max_workers=len(wave)) as pool:
                futures = [pool.submit(one, slot, task) for slot, task in enumerate(wave)]
                for future in futures:
                    games.append(future.result())
        return games
    finally:
        for env in envs:
            env.close()


def actor_streams(game):
    if game["model"] == "v2-mirror":
        grouped = {}
        for row in game["steps"]:
            grouped.setdefault(row["actor"], []).append(row)
        return list(grouped.values())
    return [game["steps"]]


def opening(steps):
    windows = {1: [], 2: [], 3: []}
    for row in steps:
        early = int(row.get("early") or 0)
        if early in windows:
            windows[early].append(row)
    first = {}
    for index, rows in windows.items():
        if rows:
            first[index] = rows[0]
    return windows, first


def happened(rows, predicate):
    return [row for row in rows if predicate(row)]


def summarize_actor(steps):
    windows, first = opening(steps)
    early = windows[1]
    hand = set((early[0].get("hand") or []) if early else [])
    held = [card for card in GENERATORS if card in hand]

    def played(line):
        return happened(early, lambda row: row["type"] == "play" and row["line"] == line and row["cardId"] in GENERATORS)

    energy_plays = played("energy")
    front_plays = played("front")
    moves = happened(early, lambda row: row["type"] == "move" and row["cardId"] in GENERATORS)
    draws = happened(early, lambda row: row["type"] == "extraDraw")
    order = [row["type"] + (("/" + row["cardId"]) if row["cardId"] in GENERATORS else "") + ((":" + row["line"]) if row["type"] == "play" else "") for row in early]
    draw_before_energy = False
    seen_draw = False
    for row in early:
        if row["type"] == "extraDraw":
            seen_draw = True
        if row["type"] == "play" and row["line"] == "energy" and row["cardId"] in GENERATORS and seen_draw:
            draw_before_energy = True
    next_green = first.get(2, {}).get("green")
    still = []
    if energy_plays and first.get(2):
        present = {item["id"] for item in first[2].get("energy") or []}
        still = [row["cardId"] for row in energy_plays if row["cardId"] in present]
    return {
        "held": held,
        "energy_plays": [row["cardId"] for row in energy_plays],
        "front_plays": [row["cardId"] for row in front_plays],
        "moved_same_window": [row["cardId"] for row in moves],
        "still_on_energy_next_window": still,
        "extra_draws": len(draws),
        "draw_before_energy_play": draw_before_energy,
        "green_at_window": {str(index): first[index]["green"] for index in first},
        "order": order,
        "raid_legal": sum(1 for row in steps if row.get("raidLegal")),
        "event_legal": sum(1 for row in steps if row.get("eventLegal")),
        "raid_chosen": sum(1 for row in steps if row["type"] == "raid"),
        "event_chosen": sum(1 for row in steps if row["type"] == "event"),
    }


def aggregate(games):
    rows = []
    for game in games:
        for steps in actor_streams(game):
            rows.append(summarize_actor(steps))
    tally = Counter()
    for row in rows:
        if row["held"]:
            tally["held_generator"] += 1
        if row["energy_plays"]:
            tally["played_generator_to_energy"] += 1
        if row["front_plays"]:
            tally["played_generator_to_front"] += 1
        if row["energy_plays"] and row["moved_same_window"]:
            tally["played_energy_then_moved"] += 1
        if row["energy_plays"] and row["still_on_energy_next_window"]:
            tally["generator_survived_to_next_window"] += 1
        if row["energy_plays"] and not row["still_on_energy_next_window"]:
            tally["generator_gone_next_window"] += 1
        if row["draw_before_energy_play"]:
            tally["extra_draw_before_energy_play"] += 1
        green2 = row["green_at_window"].get("2")
        if green2 == 0:
            tally["window2_green_zero"] += 1
        elif green2 is not None:
            tally["window2_green_positive"] += 1
    greens = {index: [] for index in ("1", "2", "3")}
    for row in rows:
        for index, value in row["green_at_window"].items():
            greens[index].append(value)
    return {
        "actors": len(rows),
        "tally": dict(tally),
        "mean_green_at_window": {
            index: (round(float(np.mean(values)), 3) if values else None)
            for index, values in greens.items()
        },
        "raid_legal_decisions": sum(row["raid_legal"] for row in rows),
        "raid_chosen": sum(row["raid_chosen"] for row in rows),
        "event_legal_decisions": sum(row["event_legal"] for row in rows),
        "event_chosen": sum(row["event_chosen"] for row in rows),
        "examples": rows[:8],
    }


def main():
    check_hashes()
    OUT.mkdir(parents=True, exist_ok=True)
    report = {"seeds": SEEDS, "generators": list(GENERATORS), "models": {}}
    for name in MODELS:
        print(f"replay {name}", flush=True)
        games = play_ppo(name)
        report["models"][name] = aggregate(games)
        report["models"][name]["games"] = len(games)
    print("replay v2-mirror", flush=True)
    games = play_v2()
    report["models"]["v2-mirror"] = aggregate(games)
    report["models"]["v2-mirror"]["games"] = len(games)
    report["mapping_faults"] = 0
    report["observation_mismatches"] = 0
    (OUT / "causal.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
    print(json.dumps({key: value["tally"] | {"mean_green": value["mean_green_at_window"], "games": value["games"]} for key, value in report["models"].items()}, indent=2), flush=True)


if __name__ == "__main__":
    main()

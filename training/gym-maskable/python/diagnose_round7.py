"""Teacher reference on frozen positions. The reference is not applied.

Autonomous games follow the imitation model. Teacher-state games follow
official v2. Both ask v2 for the reference action before the live step.
"""

from __future__ import annotations

import json
import os
import sys
from collections import Counter
from pathlib import Path

import numpy as np
from sb3_contrib import MaskablePPO

PYTHON = Path(__file__).resolve().parent
REPO = PYTHON.parents[2]
os.environ["PYTHONPATH"] = str(PYTHON) + os.pathsep + os.environ.get("PYTHONPATH", "")
sys.path.insert(0, str(PYTHON))
os.chdir(REPO)

from eval_round7 import SwitchTracker, hashes, open_envs, plan
from train_round2 import sha256

ROUND7 = REPO / "training" / "gym-maskable" / "runs" / "round7"
CELLS = ((0, 0), (0, 1), (1, 0), (1, 1))
LABELS = (
    "agree", "equivalent", "end_vs_continue", "different_type",
    "different_card", "different_line", "different_target", "other",
)


def architecture(document):
    relative, expected = document["hashes"]["bc-1"]
    if sha256(REPO / relative) != expected:
        raise SystemExit("bc-1 hash changed")
    model = MaskablePPO.load(str(REPO / relative), device="cpu")
    rows = []
    total = 0
    for name, tensor in model.policy.named_parameters():
        count = int(tensor.numel())
        total += count
        rows.append({"name": name, "shape": list(tensor.shape), "params": count})
    actor = sum(row["params"] for row in rows if "value" not in row["name"])
    body = {
        "policy": "MaskableActorCriticPolicy",
        "actor": "4982 to 64, tanh, 64, tanh, linear 3815",
        "value": "4982 to 64, tanh, 64, tanh, linear 1, left at initialization and unused for these decisions",
        "parameters": total,
        "actor_parameters": actor,
        "tensors": rows,
        "action_dim": 3815,
        "play_index": "((handSlot * 2 + line) * 4 + cell) * 2 + replace",
        "sharing": "The action layer has one independent row of 64 weights for each of the 3815 indexes. A card in a different hand slot, line, or cell is a different output. Nothing in the layer ties those rows together.",
    }
    (ROUND7 / "architecture.json").write_text(json.dumps(body, indent=2) + "\n", encoding="utf-8")
    del model
    return body


def classify(student_index, teacher_index, student, teacher, equivalent, legal):
    if student_index == teacher_index:
        return "agree"
    if equivalent:
        return "equivalent"
    student_end = student.get("type") == "next"
    teacher_end = teacher.get("type") == "next"
    if student_end != teacher_end and legal > 1:
        return "end_vs_continue"
    if student.get("type") != teacher.get("type") or student.get("mode") != teacher.get("mode"):
        return "different_type"
    if student.get("cardId") != teacher.get("cardId"):
        return "different_card"
    if (student.get("line") or teacher.get("line")) and student.get("line") != teacher.get("line"):
        return "different_line"
    if student.get("slot") != teacher.get("slot") or student.get("baseId") != teacher.get("baseId") or student.get("targetId") != teacher.get("targetId"):
        return "different_target"
    return "other"


def blank():
    return {
        "decisions": 0, "choice": 0, "choice_match": 0, "forced": 0, "forced_match": 0,
        "labels": Counter(), "same_card_other_hand": 0,
        "opening_choice": 0, "opening_match": 0, "later_choice": 0, "later_match": 0,
        "examples": {label: [] for label in LABELS},
    }


def add(bucket, row):
    bucket["decisions"] += 1
    choice = row["legal"] > 1
    match = row["label"] == "agree"
    if choice:
        bucket["choice"] += 1
        bucket["choice_match"] += int(match)
        if row["own_turns"] < 4:
            bucket["opening_choice"] += 1
            bucket["opening_match"] += int(match)
        else:
            bucket["later_choice"] += 1
            bucket["later_match"] += int(match)
    else:
        bucket["forced"] += 1
        bucket["forced_match"] += int(match)
    bucket["labels"][row["label"]] += 1
    if row["same_card_other_hand"]:
        bucket["same_card_other_hand"] += 1
    examples = bucket["examples"][row["label"]]
    if len(examples) < 3:
        examples.append({
            "seed": row["seed"], "own_turns": row["own_turns"],
            "student": row["student"], "teacher": row["teacher"],
        })


def rate(hits, total):
    return round(hits / total, 4) if total else None


def finish(bucket):
    return {
        "decisions": bucket["decisions"],
        "choice_agreement": rate(bucket["choice_match"], bucket["choice"]),
        "choice": bucket["choice"],
        "choice_match": bucket["choice_match"],
        "forced_agreement": rate(bucket["forced_match"], bucket["forced"]),
        "forced": bucket["forced"],
        "opening_choice_agreement": rate(bucket["opening_match"], bucket["opening_choice"]),
        "opening_choice": bucket["opening_choice"],
        "later_choice_agreement": rate(bucket["later_match"], bucket["later_choice"]),
        "later_choice": bucket["later_choice"],
        "labels": {label: int(bucket["labels"][label]) for label in LABELS},
        "same_card_other_hand": bucket["same_card_other_hand"],
        "examples": bucket["examples"],
    }


def play_distribution(model, seeds, line, follow):
    envs = open_envs()
    tasks = [(seed, seat, first) for seed in seeds for seat, first in CELLS]
    rows = []
    pending = list(tasks)
    active = [None] * len(envs)
    try:
        def start(slot, task):
            seed, seat, first = task
            obs, info = envs[slot].reset(options={
                "match_seed": int(seed), "seat": int(seat), "first": int(first),
                "policy_seed": (int(seed) ^ 0xA5A5A5A5) & 0xFFFFFFFF,
            })
            active[slot] = {"task": task, "obs": obs, "info": info, "tracker": SwitchTracker(seat, "baseline")}

        while pending or any(item is not None for item in active):
            for slot in range(len(envs)):
                if active[slot] is None and pending:
                    start(slot, pending.pop())
            slots = [slot for slot, item in enumerate(active) if item is not None]
            if not slots:
                break
            obs = np.stack([active[slot]["obs"] for slot in slots])
            masks = np.stack([envs[slot].action_masks() for slot in slots])
            chosen, _state = model.predict(obs, action_masks=masks, deterministic=True)
            chosen = np.asarray(chosen).reshape(-1)
            for column, slot in enumerate(slots):
                student = int(chosen[column])
                if not bool(envs[slot].action_masks()[student]):
                    raise SystemExit("imitation action was outside the mask")
                item = active[slot]
                own_turns = item["tracker"].own_turns
                item["tracker"].policy(item["info"])
                own_turns = item["tracker"].own_turns
                ref = envs[slot].reference(student)
                teacher = int(ref["teacherIndex"])
                legal = int(ref["legalCount"])
                if legal <= 1 and student != teacher:
                    raise SystemExit("a forced position produced two actions")
                name = classify(student, teacher, ref["student"], ref["teacher"], bool(ref["equivalent"]), legal)
                same_hand = (
                    name != "agree"
                    and ref["student"].get("cardId")
                    and ref["student"].get("cardId") == ref["teacher"].get("cardId")
                    and ref["student"].get("handSlot") != ref["teacher"].get("handSlot")
                )
                rows.append({
                    "seed": item["task"][0], "line": line, "follow": follow,
                    "legal": legal, "label": name, "own_turns": own_turns,
                    "same_card_other_hand": bool(same_hand),
                    "student": ref["student"], "teacher": ref["teacher"],
                })
                action = teacher if follow == "teacher" else student
                obs_i, _reward, terminated, truncated, info = envs[slot].step(action)
                item["obs"] = obs_i
                item["info"] = info
                if terminated or truncated:
                    if info.get("end_reason") != "normal":
                        raise SystemExit(f"diagnosis game ended {info.get('end_reason')}")
                    active[slot] = None
        return rows
    finally:
        for env in envs:
            env.close()


def main():
    document = plan()
    if document.get("learns_ppo") or document.get("fits_weights"):
        raise SystemExit("this round must not fit weights")
    hashes(document)
    arch = architecture(document)
    seeds = list(document["diagnosis"]["seeds"])
    pooled = {"teacher": blank(), "autonomous": blank()}
    by_line = {}
    for line in document["diagnosis"]["lines"]:
        relative, _expected = document["hashes"][f"bc-{line}"]
        model = MaskablePPO.load(str(REPO / relative), device="cpu")
        print(f"diagnose line {line}", flush=True)
        teacher_rows = play_distribution(model, seeds, line, "teacher")
        auto_rows = play_distribution(model, seeds, line, "student")
        line_bucket = {"teacher": blank(), "autonomous": blank()}
        for row in teacher_rows:
            add(line_bucket["teacher"], row)
            add(pooled["teacher"], row)
        for row in auto_rows:
            add(line_bucket["autonomous"], row)
            add(pooled["autonomous"], row)
        by_line[str(line)] = {key: finish(value) for key, value in line_bucket.items()}
        del model
    teacher = finish(pooled["teacher"])
    autonomous = finish(pooled["autonomous"])
    drop = None
    if teacher["choice_agreement"] is not None and autonomous["choice_agreement"] is not None:
        drop = round(teacher["choice_agreement"] - autonomous["choice_agreement"], 4)
    body = {
        "seeds": seeds,
        "architecture": {
            "actor": arch["actor"], "parameters": arch["parameters"],
            "actor_parameters": arch["actor_parameters"], "sharing": arch["sharing"],
        },
        "teacher": teacher,
        "autonomous": autonomous,
        "choice_agreement_drop": drop,
        "drop_threshold": document["diagnosis"]["agreement_drop"],
        "agreement_dropped": bool(drop is not None and drop >= document["diagnosis"]["agreement_drop"]),
        "lines": by_line,
    }
    (ROUND7 / "agreement.json").write_text(json.dumps(body, indent=2) + "\n", encoding="utf-8")
    public = {
        "teacher_choice": teacher["choice_agreement"],
        "autonomous_choice": autonomous["choice_agreement"],
        "drop": drop,
        "agreement_dropped": body["agreement_dropped"],
        "teacher_labels": teacher["labels"],
        "autonomous_labels": autonomous["labels"],
        "same_card_other_hand": {
            "teacher": teacher["same_card_other_hand"],
            "autonomous": autonomous["same_card_other_hand"],
        },
    }
    print(json.dumps(public, indent=2), flush=True)


if __name__ == "__main__":
    main()

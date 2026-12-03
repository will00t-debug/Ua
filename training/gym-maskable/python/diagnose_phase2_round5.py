"""Read-only diagnosis of the recorded round-5 PPO lines.

It does not load weights, resume training, or rewrite eval.json or REPORT.md.
A metric that is not in the saved logs is printed as unrecorded.
"""

from __future__ import annotations

import json
from collections import Counter
from pathlib import Path

REPO = Path(__file__).resolve().parents[3]
ROUND = REPO / "training" / "gym-maskable" / "runs" / "phase2-round5"
LINES = ("B-line-1", "B-line-2", "B-line-3", "C-line-1", "C-line-2", "C-line-3")
COMPLETE = ("B-line-2", "B-line-3", "C-line-1", "C-line-2", "C-line-3")
METRICS = (
    "train/approx_kl",
    "train/entropy_loss",
    "train/value_loss",
    "train/explained_variance",
)
ACTIONS = ("raid", "event", "attack", "play", "extraDraw", "step", "activate")
TARGET_KL = 0.02


def mean(values):
    if not values:
        return None
    return sum(values) / len(values)


def round4(value):
    if value is None:
        return None
    return round(float(value), 4)


def load_train(name):
    path = ROUND / "ppo" / name / "train.json"
    return json.loads(path.read_text(encoding="utf-8"))


def median(values):
    ordered = sorted(values)
    count = len(ordered)
    if count == 0:
        return None
    if count % 2:
        return ordered[count // 2]
    return (ordered[count // 2 - 1] + ordered[count // 2]) / 2


def kl_updates(updates):
    values = [row["train/approx_kl"] for row in updates if row.get("train/approx_kl") is not None]
    above = [
        {"timesteps": row["timesteps"], "train/approx_kl": row["train/approx_kl"]}
        for row in updates
        if row.get("train/approx_kl") is not None and row["train/approx_kl"] > TARGET_KL
    ]
    return {
        "updates": len(values),
        "min": round4(min(values) if values else None),
        "median": round4(median(values)),
        "max": round4(max(values) if values else None),
        "above_0_02": above,
        "bin_mean_hides_the_maximum": True,
    }


def window(updates, predicate):
    rows = [row for row in updates if predicate(row)]
    out = {}
    for key in METRICS:
        values = [row[key] for row in rows if row.get(key) is not None]
        out[key] = round4(mean(values))
    logged = out["train/entropy_loss"]
    # SB3 writes entropy_loss as the negative of policy entropy.
    out["entropy"] = None if logged is None else round4(-logged)
    out["updates"] = len(rows)
    if rows:
        out["from_step"] = rows[0]["timesteps"]
        out["to_step"] = rows[-1]["timesteps"]
    return out


def training_view(name):
    row = load_train(name)
    updates = row["updates"]
    last = updates[-1]["timesteps"]
    early = window(updates, lambda item: item["timesteps"] <= 8192)
    middle = window(updates, lambda item: 8192 < item["timesteps"] <= 24576)
    late = window(updates, lambda item: item["timesteps"] > 24576)
    bins = {}
    for low, high in ((1, 8192), (8193, 16384), (16385, 24576), (24577, 32768)):
        piece = window(updates, lambda item, low=low, high=high: low <= item["timesteps"] <= high)
        bins[f"{low}-{high}"] = piece if piece["updates"] else "unrecorded"
    negative_ev = sum(item["train/explained_variance"] < 0 for item in updates)
    over_target = sum(item["train/approx_kl"] > TARGET_KL for item in updates)
    return {
        "complete": bool(row.get("complete")),
        "steps": row.get("steps"),
        "valid_samples": row.get("valid_samples"),
        "discarded_steps": row.get("discarded_steps"),
        "stopped": row.get("stopped"),
        "updates_recorded": len(updates),
        "first_logged_step": updates[0]["timesteps"],
        "last_logged_step": last,
        "before_any_update": "unrecorded",
        "first": {key: updates[0].get(key) for key in ("timesteps", *METRICS)},
        "last": {key: updates[-1].get(key) for key in ("timesteps", *METRICS)},
        "early_through_8192": early,
        "middle_8192_to_24576": middle,
        "after_24576": late if late["updates"] else "unrecorded",
        "bins_8192": bins,
        "explained_variance_negative_updates": negative_ev,
        "approx_kl_above_0_02": over_target,
        "approx_kl_per_update": kl_updates(updates),
        "advantage": "unrecorded",
        "value_prediction": "unrecorded",
        "action_probabilities": "unrecorded",
    }


def add_counter(total, row, key):
    total[key].update(row.get(key) or {})


def rate(chosen, opportunities):
    if not opportunities:
        return None
    return chosen / opportunities


def behavior(rows):
    opportunities = Counter()
    chosen = Counter()
    block = Counter()
    choice_decisions = 0
    choice_taken = 0
    play_both = 0
    play_front_both = 0
    play_energy_both = 0
    early = {1: {"energy": [], "front": [], "turn": []}, 2: {"energy": [], "front": [], "turn": []}, 3: {"energy": [], "front": [], "turn": []}}
    for row in rows:
        add_counter({"opportunities": opportunities, "chosen": chosen}, row, "opportunities")
        add_counter({"opportunities": opportunities, "chosen": chosen}, row, "chosen")
        item = row.get("block") or {}
        for key in ("legal_blocker_opportunities", "assigned", "passed", "other", "unrecorded"):
            block[key] += int(item.get(key) or 0)
        choice_decisions += int(row.get("choice_pass_decisions") or 0)
        choice_taken += int(row.get("choice_pass_chosen") or 0)
        cover = row.get("coverage") or {}
        play_both += int(cover.get("play_both") or 0)
        play_front_both += int(cover.get("play_front_when_both") or 0)
        play_energy_both += int(cover.get("play_energy_when_both") or 0)
        for shot in cover.get("early") or []:
            index = int(shot.get("index") or 0)
            if index not in early:
                continue
            early[index]["energy"].append(int(shot.get("energy") or 0))
            early[index]["front"].append(int(shot.get("front") or 0))
            early[index]["turn"].append(int(shot.get("turn") or 0))
    actions = {}
    for key in ACTIONS:
        seen = int(opportunities[key])
        took = int(chosen[key])
        actions[key] = {
            "opportunities": seen,
            "chosen": took,
            "take_when_legal": round4(rate(took, seen)),
        }
    blocker = int(block["legal_blocker_opportunities"])
    return {
        "games": len(rows),
        "block": {
            "legal_blocker_opportunities": blocker,
            "assigned": int(block["assigned"]),
            "passed": int(block["passed"]),
            "other": int(block["other"]),
            "unrecorded": int(block["unrecorded"]),
            "assign_rate": round4(rate(block["assigned"], blocker)),
            "pass_rate": round4(rate(block["passed"], blocker)),
        },
        "choice_pass": {
            "decisions": choice_decisions,
            "chosen_next": choice_taken,
            "rate": round4(rate(choice_taken, choice_decisions)),
        },
        "actions": actions,
        "play_when_both_lines_legal": {
            "plays": play_both,
            "front": play_front_both,
            "energy": play_energy_both,
            "front_share": round4(rate(play_front_both, play_both)),
            "energy_share": round4(rate(play_energy_both, play_both)),
            "decisions_where_both_were_legal_including_non_plays": "unrecorded",
        },
        "main_window_board_mean": {
            str(index): {
                "games": len(piece["energy"]),
                "turns": sorted(set(piece["turn"])),
                "energy_cards": round4(mean(piece["energy"])),
                "front_cards": round4(mean(piece["front"])),
            }
            for index, piece in early.items()
        },
    }


def seed_delta(rows, reader):
    by_seed = {}
    for row in rows:
        by_seed.setdefault(int(row["seed"]), []).append(row)
    deltas = []
    skipped = 0
    for seed, games in sorted(by_seed.items()):
        bc = [item for item in games if item["stage"] == "bc"]
        ppo = [item for item in games if item["stage"] == "ppo"]
        left = reader(bc)
        right = reader(ppo)
        if left is None or right is None:
            skipped += 1
            continue
        deltas.append(right - left)
    return {
        "seeds": len(deltas),
        "skipped_seeds": skipped,
        "mean": round4(mean(deltas)),
    }


def ratio_reader(numerator, denominator):
    def read(rows):
        num = sum(numerator(row) for row in rows)
        den = sum(denominator(row) for row in rows)
        if den <= 0:
            return None
        return num / den
    return read


def main():
    games = [
        json.loads(line)
        for line in (ROUND / "games.jsonl").read_text(encoding="utf-8").splitlines()
        if line.strip()
    ]
    models = sorted({row["model"] for row in games})
    report = {
        "source": "phase2-round5 train.json and games.jsonl",
        "weights_updated": False,
        "pre_update_metrics": "unrecorded",
        "per_step_advantage": "unrecorded",
        "per_step_value": "unrecorded",
        "full_action_probabilities": "unrecorded",
        "models_in_eval": models,
        "training": {name: training_view(name) for name in LINES},
        "behavior": {},
        "seed_paired_behavior_delta_ppo_minus_bc": {},
    }
    for name in COMPLETE:
        stages = {}
        for stage in ("bc", "ppo"):
            rows = [row for row in games if row["model"] == f"{name}-{stage}"]
            stages[stage] = behavior(rows)
        report["behavior"][name] = stages
        pair = [row for row in games if row["model"].startswith(name + "-")]
        report["seed_paired_behavior_delta_ppo_minus_bc"][name] = {
            "block_assign": seed_delta(pair, ratio_reader(
                lambda row: int((row.get("block") or {}).get("assigned") or 0),
                lambda row: int((row.get("block") or {}).get("legal_blocker_opportunities") or 0),
            )),
            "block_pass": seed_delta(pair, ratio_reader(
                lambda row: int((row.get("block") or {}).get("passed") or 0),
                lambda row: int((row.get("block") or {}).get("legal_blocker_opportunities") or 0),
            )),
            "raid": seed_delta(pair, ratio_reader(
                lambda row: int((row.get("chosen") or {}).get("raid") or 0),
                lambda row: int((row.get("opportunities") or {}).get("raid") or 0),
            )),
            "event": seed_delta(pair, ratio_reader(
                lambda row: int((row.get("chosen") or {}).get("event") or 0),
                lambda row: int((row.get("opportunities") or {}).get("event") or 0),
            )),
            "attack": seed_delta(pair, ratio_reader(
                lambda row: int((row.get("chosen") or {}).get("attack") or 0),
                lambda row: int((row.get("opportunities") or {}).get("attack") or 0),
            )),
            "play": seed_delta(pair, ratio_reader(
                lambda row: int((row.get("chosen") or {}).get("play") or 0),
                lambda row: int((row.get("opportunities") or {}).get("play") or 0),
            )),
            "choice_pass": seed_delta(pair, ratio_reader(
                lambda row: int(row.get("choice_pass_chosen") or 0),
                lambda row: int(row.get("choice_pass_decisions") or 0),
            )),
            "front_when_both": seed_delta(pair, ratio_reader(
                lambda row: int((row.get("coverage") or {}).get("play_front_when_both") or 0),
                lambda row: int((row.get("coverage") or {}).get("play_both") or 0),
            )),
        }
    b1 = [row for row in games if row["model"] == "B-line-1-bc"]
    report["b_line_1"] = {
        "ppo_eval": "unrecorded",
        "bc_games": len(b1),
        "stop": json.loads((ROUND / "ppo" / "B-line-1" / "stopped.json").read_text(encoding="utf-8")),
        "endpoint_used": False,
    }
    print(json.dumps(report, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()

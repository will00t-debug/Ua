"""Frozen imitation lines and round-4 self snapshots against official v2.

Seed count is locked from wall clock before any win rate is kept. PPO is not
updated. Holm correction covers the nine paired contrasts.
"""

from __future__ import annotations

import json
import math
import os
import sys
import time
from pathlib import Path

import numpy as np

PYTHON = Path(__file__).resolve().parent
REPO = PYTHON.parents[2]
os.environ["PYTHONPATH"] = str(PYTHON) + os.pathsep + os.environ.get("PYTHONPATH", "")
sys.path.insert(0, str(PYTHON))
os.chdir(REPO)

from eval_round5 import absolute, paired, run_spec
from train_round2 import sha256

ROUND6 = REPO / "training" / "gym-maskable" / "runs" / "round6"
PLAN_PATH = ROUND6 / "seed-plan.json"
LOCK = ROUND6 / "eval-lock.json"


def plan():
    return json.loads(PLAN_PATH.read_text(encoding="utf-8"))


def betacf(a, b, x):
    max_iter = 200
    eps = 3e-14
    tiny = 1e-300
    qab = a + b
    qap = a + 1
    qam = a - 1
    c = 1.0
    d = 1.0 - qab * x / qap
    if abs(d) < tiny:
        d = tiny
    d = 1.0 / d
    h = d
    for m in range(1, max_iter + 1):
        m2 = 2 * m
        aa = m * (b - m) * x / ((qam + m2) * (a + m2))
        d = 1.0 + aa * d
        if abs(d) < tiny:
            d = tiny
        c = 1.0 + aa / c
        if abs(c) < tiny:
            c = tiny
        d = 1.0 / d
        h *= d * c
        aa = -(a + m) * (qab + m) * x / ((a + m2) * (qap + m2))
        d = 1.0 + aa * d
        if abs(d) < tiny:
            d = tiny
        c = 1.0 + aa / c
        if abs(c) < tiny:
            c = tiny
        d = 1.0 / d
        delta = d * c
        h *= delta
        if abs(delta - 1.0) < eps:
            break
    return h


def regularized_beta(x, a, b):
    if x <= 0:
        return 0.0
    if x >= 1:
        return 1.0
    log_front = a * math.log(x) + b * math.log(1 - x) - (math.lgamma(a) + math.lgamma(b) - math.lgamma(a + b))
    if x < (a + 1) / (a + b + 2):
        return math.exp(log_front) * betacf(a, b, x) / a
    return 1 - math.exp(log_front) * betacf(b, a, 1 - x) / b


def student_p(stat, df):
    if df < 1:
        return None
    if stat == 0:
        return 1.0
    x = df / (df + stat * stat)
    return regularized_beta(x, df / 2, 0.5)


def check_student():
    # The two-sided 0.975 quantiles used in earlier rounds.
    for df, crit in ((15, 2.131450), (31, 2.039513)):
        prob = student_p(crit, df)
        if abs(prob - 0.05) > 0.001:
            raise SystemExit(f"t distribution check failed for df={df}: {prob}")


def holm(p_values):
    order = sorted(range(len(p_values)), key=lambda index: p_values[index])
    adjusted = [None] * len(p_values)
    running = 0.0
    count = len(p_values)
    for rank, index in enumerate(order):
        running = max(running, min(1.0, (count - rank) * p_values[index]))
        adjusted[index] = running
    return adjusted


def t_stat(values):
    count = len(values)
    mean = float(np.mean(values))
    spread = float(np.std(values, ddof=1) / math.sqrt(count))
    if spread == 0:
        return mean, None if mean == 0 else (math.inf if mean > 0 else -math.inf)
    return mean, mean / spread


def seed_deltas(later, earlier):
    other = {(row["seed"], row["seat"], row["first"]): row for row in earlier}
    grouped = {}
    for row in later:
        match = other.get((row["seed"], row["seat"], row["first"]))
        if match is None or row["reason"] != "normal" or match["reason"] != "normal":
            continue
        grouped.setdefault(row["seed"], []).append(row["reward"] - match["reward"])
    return [float(np.mean(values)) for values in grouped.values()]


def hashes(document):
    found = {}
    for name, (relative, expected) in document["hashes"].items():
        digest = sha256(REPO / relative)
        if digest != expected:
            raise SystemExit(f"{name} hash changed")
        found[name] = digest
    for line in (1, 2, 3):
        path = ROUND6 / f"line-{line}" / "bc.zip"
        found[f"bc-{line}"] = sha256(path)
    return found


def models(document):
    rows = []
    for line in (1, 2, 3):
        rows.append({
            "id": f"bc-{line}", "kind": "ppo", "line": line, "role": "bc",
            "path": ROUND6 / f"line-{line}" / "bc.zip",
        })
    for name, (relative, _expected) in document["hashes"].items():
        if name == "official-v2":
            continue
        rows.append({
            "id": name, "kind": "ppo", "line": int(name[0]), "role": "snapshot",
            "path": REPO / relative,
        })
    return rows


def coverage_moved(summary):
    early = ((summary.get("coverage") or {}).get("early_main") or {}).get("2") or {}
    green = early.get("mean_green") or 0
    raid = int(((summary.get("coverage") or {}).get("raid") or {}).get("legal") or 0)
    event = int(((summary.get("coverage") or {}).get("event") or {}).get("legal") or 0)
    return bool(green >= 0.5 and (raid > 0 or event > 0))


def time_probe():
    if LOCK.is_file():
        raise SystemExit("eval lock already exists")
    document = plan()
    check_student()
    digest = hashes(document)
    seeds = list(document["eval"]["probe_seeds"])
    spec = next(row for row in models(document) if row["id"] == "bc-1")
    started = time.perf_counter()
    games = run_spec(spec, seeds)
    elapsed = time.perf_counter() - started
    if len(games) != len(seeds) * 4 or any(row["reason"] != "normal" for row in games):
        raise SystemExit("probe did not finish normally")
    per = elapsed / len(games)
    projected = {}
    for count in (16, 32):
        projected[str(count)] = round((6 * count * 4) * per / 60, 2)
    budget = float(document["eval"]["budget_minutes"])
    chosen = 16
    for count in (32, 16):
        if projected[str(count)] <= budget:
            chosen = count
            break
    del games
    body = {
        "n_seeds": chosen,
        "seed_start": int(document["eval"]["seed_start"]),
        "budget_minutes": budget,
        "projected_minutes": projected,
        "projection_exceeds_budget": projected[str(chosen)] > budget,
        "probe_seeds": seeds,
        "probe_wall_s": round(elapsed, 3),
        "includes_rewards": False,
        "locked_before_results": True,
        "bc1": digest["bc-1"],
    }
    LOCK.write_text(json.dumps(body, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(body), flush=True)


def evaluate():
    if not LOCK.is_file():
        raise SystemExit("eval-lock.json is missing")
    document = plan()
    check_student()
    lock = json.loads(LOCK.read_text(encoding="utf-8"))
    count = int(lock["n_seeds"])
    start = int(lock["seed_start"])
    if count not in (16, 32) or start != int(document["eval"]["seed_start"]):
        raise SystemExit("refusing an unlocked seed plan")
    before = hashes(document)
    seeds = list(range(start, start + count))
    forbidden = [(196000, 196031), (280000, 280031), (460000, 460031), (480000, 480031), (499900, 500239), (519900, 519903)]
    for low, high in forbidden:
        if any(low <= seed <= high for seed in seeds):
            raise SystemExit("eval reused a reserved seed")
    specs = models(document)
    games = []
    for spec in specs:
        print(f"start {spec['id']}", flush=True)
        games.extend(run_spec(spec, seeds))
    if hashes(document) != before:
        raise SystemExit("a frozen file changed during eval")
    if len(games) != len(specs) * count * 4:
        raise SystemExit("eval did not finish every cell")
    if any(row["reason"] != "normal" for row in games):
        raise SystemExit("a game did not finish normally")
    summary = {}
    by_model = {}
    for spec in specs:
        rows = [row for row in games if row["model"] == spec["id"]]
        by_model[spec["id"]] = rows
        summary[spec["id"]] = absolute(rows)
    contrasts = []
    paired_rows = {}
    for line in (1, 2, 3):
        paired_rows[str(line)] = {}
        for snap in ("1-B", "2-B", "3-B"):
            block = paired(by_model[f"bc-{line}"], by_model[snap])
            paired_rows[str(line)][f"minus_{snap}"] = block
            deltas = seed_deltas(by_model[f"bc-{line}"], by_model[snap])
            mean, stat = t_stat(deltas)
            if stat is None or not math.isfinite(stat):
                prob = 1.0 if mean == 0 else 0.0
            else:
                prob = student_p(abs(stat), len(deltas) - 1)
            contrasts.append({
                "line": line, "snapshot": snap,
                "mean_reward": round(mean, 6),
                "mean_win_rate": round(mean / 2, 6),
                "p": None if prob is None else round(prob, 6), "positive": mean > 0,
            })
    adjusted = holm([row["p"] if row["p"] is not None else 1.0 for row in contrasts])
    for row, value in zip(contrasts, adjusted):
        row["holm"] = round(value, 6)
        row["reliable"] = bool(row["positive"] and value < 0.05)
    improved = []
    covered = []
    for line in (1, 2, 3):
        hits = [row for row in contrasts if row["line"] == line and row["reliable"]]
        if len(hits) >= 2:
            improved.append(line)
        if coverage_moved(summary[f"bc-{line}"]):
            covered.append(line)
    report = {
        "lock": lock,
        "seeds": seeds,
        "hashes": before,
        "summary": summary,
        "paired": paired_rows,
        "contrasts": contrasts,
        "improved_lines": improved,
        "coverage_moved_lines": covered,
        "discuss_ppo_continuation": len(improved) >= 2 and len(covered) >= 2,
        "games": games,
    }
    (ROUND6 / "eval.json").write_text(json.dumps(report), encoding="utf-8")
    public = {
        "improved_lines": improved,
        "coverage_moved_lines": covered,
        "discuss_ppo_continuation": report["discuss_ppo_continuation"],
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


if __name__ == "__main__":
    if len(sys.argv) > 1 and sys.argv[1] == "--time":
        time_probe()
    else:
        evaluate()

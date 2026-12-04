"""Decision rule for the locked confirmation of three existing PPO endpoints.

Sixty-four seeds, four seats each. The interval and the two-sided test use
63 degrees of freedom. A 16-seed critical value does not apply. The three
lines are not averaged, and the v2 mirror is not part of the label.
"""

from __future__ import annotations

import json
import math
from pathlib import Path

import numpy as np

PYTHON = Path(__file__).resolve().parent
REPO = PYTHON.parents[2]

from c1_seed_decision import (  # noqa: E402
    ACTOR_CHECK_SEED,
    BC_SHA256,
    EVAL_SEEDS,
    MATCH_BASES,
    MATCH_SPAN,
    OCCUPIED_ALGO,
    OCCUPIED_RANGES,
    PPO_SEEDS,
    PROBE_BASES,
    PROBE_SPAN,
)

CONFIRM_START = 1220000
CONFIRM_COUNT = 64
CONFIRM_SEEDS = tuple(range(CONFIRM_START, CONFIRM_START + CONFIRM_COUNT))
REQUIRED_N = 64
DEGREES = 63
WALL_S = 90 * 60
PASS_LABEL = "三份既有終點在本次獨立確認集均通過"
LINE_NAMES = ("retrain-1", "retrain-2", "retrain-3")
SKIP_PARTS = ("phase2-c1-confirm",)

WEIGHTS = (
    (
        "C-line-1-bc",
        "training/gym-maskable/runs/phase2-round2/bc/C-line-1.pt",
        BC_SHA256,
    ),
    (
        "retrain-1-ppo",
        "training/gym-maskable/runs/phase2-c1-retrain/retrain-1/step-32768.zip",
        "ece197971e3226d2e94d77c4eed9e437f4dac1e51f44d73576b9591886a81af1",
    ),
    (
        "retrain-2-ppo",
        "training/gym-maskable/runs/phase2-c1-retrain/retrain-2/step-32768.zip",
        "9ef47fd7e513568673cf0329faa6e8fa9947a67247d4c1fbc775b715b42dc0b8",
    ),
    (
        "retrain-3-ppo",
        "training/gym-maskable/runs/phase2-c1-retrain/retrain-3/step-32768.zip",
        "03e8f6de7197d01fccd6a7966aca36a991e985b1485cec0c0ff3d050fe80acf6",
    ),
)

# Blocks already spent on training, probes, diagnosis, or the 16-seed eval.
# The json scan adds every seed those records name individually.
EXPLICIT_RANGES = tuple(OCCUPIED_RANGES) + tuple(
    (int(base), int(base) + int(MATCH_SPAN) - 1) for base in MATCH_BASES
) + tuple(
    (int(base), int(base) + int(PROBE_SPAN) - 1) for base in PROBE_BASES
) + (
    (int(EVAL_SEEDS[0]), int(EVAL_SEEDS[-1])),
    (int(ACTOR_CHECK_SEED), int(ACTOR_CHECK_SEED)),
)


def student_critical(df: int, alpha: float = 0.05) -> float:
    """Two-sided Student t quantile, inverted from the shared survival function."""
    from eval_round6 import student_p

    if df != DEGREES:
        raise ValueError(f"this confirmation uses df={DEGREES}, not {df}")
    low, high = 0.0, 50.0
    for _ in range(60):
        mid = (low + high) / 2
        if student_p(mid, df) > alpha:
            low = mid
        else:
            high = mid
    return (low + high) / 2


def interval_n64(values) -> dict:
    from eval_round6 import student_p

    values = [float(item) for item in values]
    count = len(values)
    if count == 0:
        return {"n": 0, "df": None, "mean": None, "low": None, "high": None, "t_critical": None}
    mean = float(np.mean(values))
    if count != REQUIRED_N:
        return {"n": count, "df": count - 1, "mean": mean, "low": None, "high": None, "t_critical": None}
    critical = student_critical(DEGREES)
    if abs(student_p(critical, DEGREES) - 0.05) > 1e-6:
        raise RuntimeError("df=63 critical value does not sit at two-sided 0.05")
    spread = float(np.std(values, ddof=1) / math.sqrt(count))
    width = critical * spread
    return {
        "n": count,
        "df": DEGREES,
        "mean": mean,
        "low": mean - width,
        "high": mean + width,
        "t_critical": critical,
    }


def line_from_differences(name: str, diffs: list[dict]) -> dict:
    from eval_round6 import student_p, t_stat

    values = [float(item["difference"]) for item in diffs]
    block = interval_n64(values)
    if block["n"] != REQUIRED_N or block["df"] != DEGREES or block["low"] is None:
        return {
            "name": name,
            "n": block["n"],
            "df": block["df"],
            "mean": block["mean"],
            "low": None,
            "high": None,
            "p": None,
            "t_critical": None,
            "complete": False,
        }
    mean, stat = t_stat(values)
    if stat is None or not math.isfinite(stat):
        probability = 1.0 if mean == 0 else 0.0
        stat_value = None
    else:
        probability = float(student_p(abs(stat), DEGREES))
        stat_value = float(stat)
    return {
        "name": name,
        "n": REQUIRED_N,
        "df": DEGREES,
        "mean": float(mean),
        "low": block["low"],
        "high": block["high"],
        "t_critical": block["t_critical"],
        "t": stat_value,
        "p": probability,
        "complete": probability is not None,
        "seeds_higher": sum(value > 0 for value in values),
        "seeds_lower": sum(value < 0 for value in values),
        "seeds_tie": sum(value == 0 for value in values),
    }


def judge_confirm(rows: list[dict]) -> dict:
    """Label the three frozen endpoints. Incomplete rows stay unfinished."""
    if len(rows) != 3 or any(
        not row.get("complete")
        or row.get("n") != REQUIRED_N
        or row.get("df") != DEGREES
        or row.get("p") is None
        or row.get("mean") is None
        for row in rows
    ):
        return {
            "label": "未完成",
            "lines": [
                {
                    "name": row.get("name"),
                    "mean": row.get("mean"),
                    "p": row.get("p"),
                    "holm": None,
                    "label": "未完成",
                }
                for row in rows
            ],
        }
    from eval_round6 import holm

    adjusted = holm([float(row["p"]) for row in rows])
    lines = []
    for row, corrected in zip(rows, adjusted):
        mean = float(row["mean"])
        if mean > 0 and float(corrected) < 0.05:
            label = "通過"
        elif mean > 0:
            label = "未定"
        else:
            label = "未通過"
        lines.append({
            "name": row["name"],
            "mean": mean,
            "p": float(row["p"]),
            "holm": float(corrected),
            "label": label,
        })
    labels = [row["label"] for row in lines]
    if all(label == "通過" for label in labels):
        overall = PASS_LABEL
    elif any(label == "未通過" for label in labels):
        overall = "未通過"
    else:
        overall = "未定"
    return {"label": overall, "lines": lines}


def _absorb(node, ranges: list, points: set) -> None:
    if isinstance(node, dict):
        if isinstance(node.get("seed_start"), int):
            start = int(node["seed_start"])
            for key in ("n_seeds", "planned_seeds", "fallback_seeds"):
                count = node.get(key)
                if isinstance(count, int) and count > 0:
                    ranges.append((start, start + count - 1))
        for key in ("seed", "match_seed", "actor_check_seed"):
            value = node.get(key)
            if isinstance(value, int) and value >= 1000:
                points.add(value)
        for key in ("seeds", "eval_seeds", "probe_seeds", "match_bases", "probe_bases"):
            value = node.get(key)
            if isinstance(value, list) and value and all(isinstance(item, int) for item in value):
                if len(value) == 2 and value[1] > value[0] + 1 and value[1] - value[0] <= 100000:
                    ranges.append((int(value[0]), int(value[1])))
                else:
                    points.update(int(item) for item in value if isinstance(item, int) and item >= 1000)
        for value in node.values():
            if isinstance(value, (dict, list)):
                _absorb(value, ranges, points)
    elif isinstance(node, list):
        for value in node:
            if isinstance(value, (dict, list)):
                _absorb(value, ranges, points)


def prior_use(extra_skip: tuple[str, ...] = ()) -> tuple[list, set]:
    """Seeds and spans used before this confirmation. This run's own directory is excluded."""
    ranges = [tuple(item) for item in EXPLICIT_RANGES]
    points = set(int(item) for item in OCCUPIED_ALGO) | set(int(item) for item in PPO_SEEDS)
    root = REPO / "training" / "gym-maskable" / "runs"
    if not root.is_dir():
        return ranges, points
    skip = SKIP_PARTS + tuple(extra_skip)
    for path in root.rglob("*"):
        if not path.is_file() or any(part in path.parts for part in skip):
            continue
        if path.suffix == ".json" and path.stat().st_size <= 2_000_000:
            try:
                _absorb(json.loads(path.read_text(encoding="utf-8")), ranges, points)
            except json.JSONDecodeError:
                continue
        elif path.name == "games.jsonl" and path.stat().st_size <= 20_000_000:
            with path.open(encoding="utf-8") as handle:
                for line in handle:
                    if '"seed"' not in line and '"match_seed"' not in line:
                        continue
                    try:
                        row = json.loads(line)
                    except json.JSONDecodeError:
                        continue
                    for key in ("seed", "match_seed"):
                        value = row.get(key)
                        if isinstance(value, int) and value >= 1000:
                            points.add(value)
    return ranges, points


def seed_conflicts(seeds, ranges, points) -> list[int]:
    found = []
    for seed in seeds:
        seed = int(seed)
        if seed in points or any(int(low) <= seed <= int(high) for low, high in ranges):
            found.append(seed)
    return found


def confirmation_is_unused() -> list[int]:
    ranges, points = prior_use()
    return seed_conflicts(CONFIRM_SEEDS, ranges, points)

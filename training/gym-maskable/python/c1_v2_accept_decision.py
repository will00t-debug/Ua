"""One candidate against official-v2.

The seed is the unit. Four seats become one win rate, then a 64-seed Student t
interval with 63 degrees of freedom is compared with 0.5. The comparison uses
the unrounded lower bound. The v2 mirror is not part of that rate.
"""

from __future__ import annotations

import json
import math
from pathlib import Path

import numpy as np

PYTHON = Path(__file__).resolve().parent
REPO = PYTHON.parents[2]

from c1_confirm_decision import prior_use, seed_conflicts, student_critical  # noqa: E402

PREFERRED_SEEDS = tuple(range(1230000, 1230064))
REQUIRED_N = 64
DEGREES = 63
WALL_S = 40 * 60
CANDIDATE_PATH = "training/gym-maskable/runs/phase2-c1-retrain/retrain-1/step-32768.zip"
CANDIDATE_SHA256 = "ece197971e3226d2e94d77c4eed9e437f4dac1e51f44d73576b9591886a81af1"
V2_PATH = "training/white-sword-ai/weights/v2-capped.json"
V2_SHA256 = "a06d2f9fc209769741e7cb266b26e052e9326d975b392e324ab8bdcaca8c4ffa"
PACK_VERSION = "v2-pilot-20261014+bleach-reviewed-profiles-20261015"
PACK_IDS = ("bleach", "bleach")
CONFIRM_BLOCK = (1220000, 1220063)
ACCEPT_BLOCK = (1230000, 1230063)


def deadline_action(now: float, deadline: float, active: bool) -> str:
    """Stop a game that is already on the board when the monotonic clock expires."""
    if now >= deadline:
        return "abort-active" if active else "stop"
    return "continue"


def label_from_bounds(low, high, complete: bool) -> str:
    if not complete or low is None or high is None:
        return "未完成"
    low = float(low)
    high = float(high)
    if low > 0.5:
        return "通過"
    if high < 0.5:
        return "未通過"
    return "未定"


def versus_half(rates) -> dict:
    from eval_round6 import student_p, t_stat

    values = [float(item) for item in rates]
    count = len(values)
    if count != REQUIRED_N:
        return {
            "n": count, "df": None, "mean": None if count == 0 else float(np.mean(values)),
            "low": None, "high": None, "t_critical": None, "p": None,
            "complete": False, "label": "未完成",
        }
    critical = student_critical(DEGREES)
    mean = float(np.mean(values))
    spread = float(np.std(values, ddof=1) / math.sqrt(count))
    low = mean - critical * spread
    high = mean + critical * spread
    _centered, stat = t_stat([value - 0.5 for value in values])
    if stat is None or not math.isfinite(stat):
        probability = 1.0 if mean == 0.5 else 0.0
    else:
        probability = float(student_p(abs(stat), DEGREES))
    complete = True
    return {
        "n": count,
        "df": DEGREES,
        "mean": mean,
        "low": low,
        "high": high,
        "t_critical": critical,
        "p": probability,
        "complete": complete,
        "label": label_from_bounds(low, high, complete),
    }


def _absorb_points(node, points: set) -> None:
    if isinstance(node, dict):
        for key in ("seed", "match_seed", "actor_check_seed"):
            value = node.get(key)
            if isinstance(value, int) and value >= 1000:
                points.add(value)
        for key in ("seeds", "eval_seeds"):
            value = node.get(key)
            if isinstance(value, list) and value and all(isinstance(item, int) for item in value):
                points.update(int(item) for item in value if item >= 1000)
        for value in node.values():
            if isinstance(value, (dict, list)):
                _absorb_points(value, points)
    elif isinstance(node, list):
        for value in node:
            if isinstance(value, (dict, list)):
                _absorb_points(value, points)


def occupied() -> tuple[list, set]:
    ranges, points = prior_use()
    ranges = list(ranges)
    ranges.append(CONFIRM_BLOCK)
    ranges.append(ACCEPT_BLOCK)
    root = REPO / "training" / "gym-maskable" / "runs" / "phase2-c1-confirm"
    if root.is_dir():
        for path in root.rglob("*.json"):
            if path.stat().st_size > 2_000_000:
                continue
            try:
                _absorb_points(json.loads(path.read_text(encoding="utf-8")), points)
            except json.JSONDecodeError:
                continue
    return ranges, points


def choose_seeds(ranges, points) -> tuple[tuple, str]:
    """Pick the preferred block, or the next free block of 64, before any game."""
    if not seed_conflicts(PREFERRED_SEEDS, ranges, points):
        return PREFERRED_SEEDS, "preferred"
    start = PREFERRED_SEEDS[-1] + 1
    start = start + (64 - (start % 64)) % 64
    while start < 2_000_000:
        block = tuple(range(start, start + REQUIRED_N))
        if not seed_conflicts(block, ranges, points):
            return block, "replacement"
        start += REQUIRED_N
    raise RuntimeError("no unused 64-seed block")

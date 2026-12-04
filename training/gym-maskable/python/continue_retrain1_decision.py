"""Joint rule for three PPO continuations of the accepted retrain-1 checkpoint.

The label is fixed before any new win rate is known. Each line is the
32768-step continuation minus the frozen start, after the four seat layouts
of one eval seed have been merged. The three lines are not averaged, and the
best line does not stand in for the others.

Overall labels are only 「三條均通過」, 「未定」, and 「未完成」.
"""

from __future__ import annotations

import json
from pathlib import Path

import numpy as np

from c1_seed_decision import (
    ACTOR_CHECK_SEED as PRIOR_ACTOR,
    EVAL_SEEDS as PRIOR_EVAL,
    MATCH_BASES as PRIOR_MATCH,
    MATCH_SPAN as PRIOR_MATCH_SPAN,
    OCCUPIED_ALGO,
    OCCUPIED_RANGES,
    PPO_SEEDS as PRIOR_PPO,
    PROBE_ALGO_SEED as PRIOR_PROBE_ALGO,
    PROBE_BASES as PRIOR_PROBE,
    PROBE_SPAN as PRIOR_PROBE_SPAN,
    probe_accepted,
    project_line_s,
)
from eval_phase2_strength import PLAN_NAMES, absorb_reserved
from eval_round6 import student_p, t_stat

START_SHA256 = "ece197971e3226d2e94d77c4eed9e437f4dac1e51f44d73576b9591886a81af1"
ONNX_SHA256 = "5cb7b8143da31d480bed239bffe7d46ce230b8a0de10f969b365ab4abaa90c20"
MANIFEST_SHA256 = "72192bc802d3f9206e21e0e042aa067077720f14b01f778ab0575c3f39e71f07"
CONFIRM_RESULT_SHA256 = "311db6f03ea4adf42eed9bfe32889ffbf77e771aad92b7da8337bce1818a2383"
ACCEPT_RESULT_SHA256 = "8eee6b9eb20a53bd7e04682be03f6cc03ef93cad4192dc9535fe127515ab7e85"
RETRAIN_RESULT_SHA256 = "e80ed6979834261524a5a0d4056aa9c75f78bb9b24ba9cc3baf091c3f66e5912"
RETRAIN_LOCK_SHA256 = "4ccd9113a318a9c70e87237b8f70167e079df4937901d62c3b6715eacd1a83ca"

STEPS = 32768
PROBE_SAMPLES = 512
PROBE_WALL_S = 180
LINE_WALL_S = 30 * 60
TOTAL_WALL_S = 90 * 60
EVAL_WALL_S = 90 * 60
COST_WALL_S = 180
COST_GAMES = 8
EVAL_GAMES = 1280
COMPARISON_GAMES = 1024
MIRROR_GAMES = 256
EVAL_N = 64
MATCH_SPAN = 20000
PROBE_SPAN = 2000
MATCH_BASES = (1300000, 1320000, 1340000, 1360000)
PROBE_BASES = (1380000, 1382000, 1384000, 1386000)
EVAL_SEEDS = tuple(range(1400000, 1400064))
COST_SEEDS = (1401000, 1401001)
ACTOR_CHECK_SEED = 1402000
PPO_SEEDS = (204511, 204512, 204513)
PROBE_ALGO_SEED = 204510
LINE_NAMES = ("continue-1", "continue-2", "continue-3")
PASS_LABEL = "三條均通過"
ROUND_DIR_NAME = "phase2-c1-continue"

# Blocks named by the acceptance locks. The file scan is the primary source.
KNOWN_RANGES = (
    (1220000, 1220063),
    (1230000, 1230063),
    (1230080, 1230143),
)
LOCK_NAMES = set(PLAN_NAMES) | {
    "lock.json", "train-lock.json", "eval-lock.json", "collect-lock.json",
    "smoke-lock.json", "result.json",
}


def t_critical(df: int, alpha: float = 0.05) -> float:
    """Two-sided Student critical value, searched from the shared survival function."""
    low, high = 0.0, 20.0
    for _ in range(80):
        mid = (low + high) / 2
        if student_p(mid, df) > alpha:
            low = mid
        else:
            high = mid
    return (low + high) / 2


def interval95(values) -> dict:
    count = len(values)
    if count < 2:
        return {"n": count, "mean": None, "low": None, "high": None}
    mean, _stat = t_stat([float(item) for item in values])
    spread = float(np.std([float(item) for item in values], ddof=1) / (count ** 0.5))
    width = t_critical(count - 1) * spread
    return {"n": count, "mean": mean, "low": mean - width, "high": mean + width}


def project_eval_s(elapsed_s: float, games: int) -> float | None:
    if games <= 0 or elapsed_s < 0:
        return None
    return float(elapsed_s) * (EVAL_GAMES / int(games))


def eval_accepted(elapsed_s, games, records_ok: bool):
    if not records_ok or int(games) != COST_GAMES or float(elapsed_s) > COST_WALL_S:
        return False, None
    projected = project_eval_s(elapsed_s, games)
    if projected is None:
        return False, None
    return bool(projected <= EVAL_WALL_S), float(projected)


def _add_bases(node: dict, key: str, span_key: str, ranges: list, points: set) -> None:
    bases = node.get(key)
    span = node.get(span_key)
    if not isinstance(bases, list):
        return
    for base in bases:
        if not isinstance(base, int):
            continue
        if isinstance(span, int) and span > 0:
            ranges.append((int(base), int(base) + int(span) - 1))
        else:
            points.add(int(base))


def absorb_lock(node, ranges: list, points: set) -> None:
    if isinstance(node, dict):
        absorb_reserved(node, ranges, points)
        _add_bases(node, "match_bases", "match_span", ranges, points)
        _add_bases(node, "probe_bases", "probe_span", ranges, points)
        for key in ("eval_seeds", "ppo_seeds", "ppo_algo_seeds", "cost_seeds", "probe_seeds"):
            values = node.get(key)
            if isinstance(values, list):
                points.update(int(item) for item in values if isinstance(item, int))
        for key in ("actor_check_seed", "probe_algo_seed"):
            if isinstance(node.get(key), int):
                points.add(int(node[key]))
        block = node.get("excluded_block")
        if isinstance(block, list) and len(block) == 2 and all(isinstance(item, int) for item in block):
            ranges.append((int(block[0]), int(block[1])))
        for value in node.values():
            if isinstance(value, (dict, list)):
                absorb_lock(value, ranges, points)
    elif isinstance(node, list):
        for value in node:
            if isinstance(value, (dict, list)):
                absorb_lock(value, ranges, points)


def reserved_seeds(root: Path) -> tuple[list, set]:
    ranges = list(OCCUPIED_RANGES)
    ranges.extend((base, base + PRIOR_MATCH_SPAN - 1) for base in PRIOR_MATCH)
    ranges.extend((base, base + PRIOR_PROBE_SPAN - 1) for base in PRIOR_PROBE)
    ranges.append((PRIOR_EVAL[0], PRIOR_EVAL[-1]))
    ranges.extend(KNOWN_RANGES)
    points = set(OCCUPIED_ALGO)
    points.update(PRIOR_PPO)
    points.add(PRIOR_PROBE_ALGO)
    points.add(PRIOR_ACTOR)
    if not root.is_dir():
        return ranges, points
    for path in root.rglob("*.json"):
        if ROUND_DIR_NAME in path.parts:
            continue
        if path.name not in LOCK_NAMES or path.stat().st_size > 1_000_000:
            continue
        absorb_lock(json.loads(path.read_text(encoding="utf-8")), ranges, points)
    return ranges, points


def chosen_blocks() -> list[tuple[int, int]]:
    blocks = [(base, base + MATCH_SPAN - 1) for base in MATCH_BASES]
    blocks.extend((base, base + PROBE_SPAN - 1) for base in PROBE_BASES)
    blocks.append((EVAL_SEEDS[0], EVAL_SEEDS[-1]))
    blocks.append((COST_SEEDS[0], COST_SEEDS[-1]))
    blocks.append((ACTOR_CHECK_SEED, ACTOR_CHECK_SEED))
    return blocks


def chosen_points() -> list[int]:
    points = [PROBE_ALGO_SEED, ACTOR_CHECK_SEED, *PPO_SEEDS, *EVAL_SEEDS, *COST_SEEDS]
    for start, end in chosen_blocks():
        points.extend((start, end))
    return points


def _occupied(seed: int, ranges, points) -> bool:
    seed = int(seed)
    if seed in points:
        return True
    return any(int(low) <= seed <= int(high) for low, high in ranges)


def seed_conflicts(ranges, points) -> list[str]:
    found = []
    for seed in chosen_points():
        if _occupied(seed, ranges, points):
            found.append(str(seed))
    for start, end in chosen_blocks():
        for low, high in ranges:
            if not (end < int(low) or start > int(high)):
                found.append(f"{start}-{end} overlaps {low}-{high}")
    blocks = chosen_blocks()
    for index, (start, end) in enumerate(blocks):
        for other_start, other_end in blocks[index + 1:]:
            if not (end < other_start or start > other_end):
                found.append(f"{start}-{end} overlaps {other_start}-{other_end}")
    if len(MATCH_BASES) != 4 or len(set(MATCH_BASES)) != 4:
        found.append("match bases are not four distinct seeds")
    if len(PROBE_BASES) != 4 or len(set(PROBE_BASES)) != 4:
        found.append("probe bases are not four distinct seeds")
    if len(PPO_SEEDS) != 3 or len(set(PPO_SEEDS)) != 3:
        found.append("ppo seeds are not three distinct seeds")
    if len(EVAL_SEEDS) != EVAL_N or EVAL_SEEDS != tuple(range(EVAL_SEEDS[0], EVAL_SEEDS[0] + EVAL_N)):
        found.append("eval seeds are not 64 contiguous seeds")
    if len(COST_SEEDS) != 2:
        found.append("cost seeds are not two seeds")
    if MATCH_SPAN <= STEPS // 4:
        found.append("match span cannot hold one environment's episodes")
    if PROBE_SPAN <= PROBE_SAMPLES // 4:
        found.append("probe span cannot hold one environment's episodes")
    return found


def judge(rows: list[dict]) -> dict:
    """Apply the joint rule. ``p`` is the unadjusted two-sided p value."""
    if len(rows) != 3 or [row.get("name") for row in rows] != list(LINE_NAMES):
        return {"label": "未完成", "lines": [_public(row, None) for row in rows]}
    if any(
        not row.get("complete") or row.get("n") != EVAL_N or row.get("p") is None or row.get("mean") is None
        for row in rows
    ):
        return {"label": "未完成", "lines": [_public(row, None) for row in rows]}
    adjusted = _holm([float(row["p"]) for row in rows])
    lines = [_public(row, corrected) for row, corrected in zip(rows, adjusted)]
    if all(float(row["mean"]) > 0 and float(row["holm"]) < 0.05 for row in lines):
        overall = PASS_LABEL
    else:
        overall = "未定"
    return {"label": overall, "lines": lines}


def _public(row: dict, holm_p) -> dict:
    return {
        "name": row.get("name"),
        "mean": None if row.get("mean") is None else float(row["mean"]),
        "low": None if row.get("low") is None else float(row["low"]),
        "high": None if row.get("high") is None else float(row["high"]),
        "p": None if row.get("p") is None else float(row["p"]),
        "holm": None if holm_p is None else float(holm_p),
        "n": row.get("n"),
        "complete": bool(row.get("complete")),
    }


def _holm(p_values):
    from eval_round6 import holm
    return holm(p_values)


def check_examples() -> None:
    crit15 = t_critical(15)
    if abs(student_p(crit15, 15) - 0.05) > 0.001:
        raise SystemExit("df=15 critical value is not the shared two-sided 0.05 point")
    crit63 = t_critical(63)
    if abs(student_p(crit63, 63) - 0.05) > 0.001:
        raise SystemExit("df=63 critical value is not the two-sided 0.05 point")
    accepted, projected = eval_accepted(20, COST_GAMES, True)
    if not accepted or abs(projected - 20 * (EVAL_GAMES / COST_GAMES)) > 1e-6:
        raise SystemExit("eval projection example failed")
    accepted, projected = eval_accepted(40, COST_GAMES, True)
    if accepted or projected is None or projected <= EVAL_WALL_S:
        raise SystemExit("an over-budget eval projection was accepted")
    rows = [
        {"name": name, "mean": 0.1, "low": 0.02, "high": 0.18, "p": 0.01, "complete": True, "n": EVAL_N}
        for name in LINE_NAMES
    ]
    if judge(rows)["label"] != PASS_LABEL:
        raise SystemExit("three positive Holm results were not the joint pass")
    rows[2] = {**rows[2], "mean": -0.01}
    if judge(rows)["label"] != "未定":
        raise SystemExit("a negative line was not left undecided")
    rows[2] = {**rows[2], "mean": 0.2, "p": 0.04, "complete": True, "n": EVAL_N}
    rows[0] = {**rows[0], "p": 0.04}
    rows[1] = {**rows[1], "p": 0.04}
    if judge(rows)["label"] != "未定":
        raise SystemExit("a positive line with Holm at least 0.05 passed")
    short = [dict(row, n=16) for row in rows]
    if judge(short)["label"] != "未完成":
        raise SystemExit("a 16-seed comparison was treated as the 64-seed test")
    missing = [dict(row, complete=False) for row in rows]
    if judge(missing)["label"] != "未完成":
        raise SystemExit("incomplete lines were given a joint decision")

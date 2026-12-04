"""One new-seed check of continue-2 against the frozen retrain-1 start.

continue-2 was chosen after the #668 three-line result. This comparison does
not replace that round. The seed is the unit: four seats become one win rate,
then the paired difference is continue-2 versus official-v2 minus the start
versus official-v2. There is one comparison, so Holm is not applied.

The pass uses the unrounded two-sided 95% lower bound, df=63.
"""

from __future__ import annotations

import json
from pathlib import Path

import numpy as np

from c1_confirm_decision import prior_use, seed_conflicts, student_critical
from eval_phase2_strength import PLAN_NAMES

START_SHA256 = "ece197971e3226d2e94d77c4eed9e437f4dac1e51f44d73576b9591886a81af1"
CANDIDATE_SHA256 = "a8b55b10387d67a5cd84c3d9e62a4ef72b8683fb3709858e59fd6553291dcdeb"
ONNX_SHA256 = "5cb7b8143da31d480bed239bffe7d46ce230b8a0de10f969b365ab4abaa90c20"
MANIFEST_SHA256 = "72192bc802d3f9206e21e0e042aa067077720f14b01f778ab0575c3f39e71f07"
CONFIRM_RESULT_SHA256 = "311db6f03ea4adf42eed9bfe32889ffbf77e771aad92b7da8337bce1818a2383"
ACCEPT_RESULT_SHA256 = "8eee6b9eb20a53bd7e04682be03f6cc03ef93cad4192dc9535fe127515ab7e85"
RETRAIN_RESULT_SHA256 = "e80ed6979834261524a5a0d4056aa9c75f78bb9b24ba9cc3baf091c3f66e5912"
RETRAIN_LOCK_SHA256 = "4ccd9113a318a9c70e87237b8f70167e079df4937901d62c3b6715eacd1a83ca"
CONTINUE_RESULT_SHA256 = "57c86e259efd1c9a279ffa6a0ee6ed40cf4abed1f02743ac3d230756e815f048"
CONTINUE_LOCK_SHA256 = "35e6ddd641631f48a27013eb07fc1c8ba3d82ad66dcbff3b31e5b0f8a16fa921"
V2_SHA256 = "a06d2f9fc209769741e7cb266b26e052e9326d975b392e324ab8bdcaca8c4ffa"

REQUIRED_N = 64
DEGREES = 63
PROBE_GAMES = 12
PROBE_PER_CLASS = 4
FORMAL_PER_CLASS = 256
FORMAL_GAMES = 768
PROBE_WALL_S = 180
FORMAL_WALL_S = 60 * 60
EVAL_SEEDS = tuple(range(1410000, 1410064))
COST_SEED = 1411000
ACTOR_CHECK_SEED = 1412000
CLASSES = ("start", "continue-2", "mirror")
ROUND_DIR_NAME = "phase2-c1-continue2-v2"
SELECTION = (
    "continue-2 was chosen after the #668 result. "
    "This round does not replace that round's 未定 decision."
)

# Spans named by the continuation lock. The file scan is the other source.
KNOWN_RANGES = (
    (1300000, 1319999),
    (1320000, 1339999),
    (1340000, 1359999),
    (1360000, 1379999),
    (1380000, 1381999),
    (1382000, 1383999),
    (1384000, 1385999),
    (1386000, 1387999),
    (1400000, 1400063),
    (1401000, 1401001),
    (1402000, 1402000),
)
LOCK_NAMES = set(PLAN_NAMES) | {
    "lock.json", "train-lock.json", "eval-lock.json", "collect-lock.json",
    "smoke-lock.json", "result.json",
}


def project_formal(class_seconds: dict) -> float | None:
    """Project 256 games of each class from that class's four probe games."""
    total = 0.0
    for name in CLASSES:
        elapsed = class_seconds.get(name)
        if elapsed is None or float(elapsed) < 0:
            return None
        total += (float(elapsed) / PROBE_PER_CLASS) * FORMAL_PER_CLASS
    return total


def probe_accepted(elapsed_s, class_games: dict, class_seconds: dict, records_ok: bool):
    if (
        not records_ok
        or float(elapsed_s) > PROBE_WALL_S
        or any(int(class_games.get(name, 0)) != PROBE_PER_CLASS for name in CLASSES)
    ):
        return False, None
    projected = project_formal(class_seconds)
    if projected is None:
        return False, None
    return bool(projected < FORMAL_WALL_S), float(projected)


def judge(summary: dict) -> str:
    """Pass only on a positive mean, an unrounded lower bound above 0, and p below 0.05."""
    if (
        not summary.get("complete")
        or summary.get("n") != REQUIRED_N
        or summary.get("df") != DEGREES
        or summary.get("mean") is None
        or summary.get("low") is None
        or summary.get("p") is None
    ):
        return "未完成"
    mean = float(summary["mean"])
    low = float(summary["low"])
    probability = float(summary["p"])
    if mean > 0 and low > 0 and probability < 0.05:
        return "通過"
    return "未定"


def paired_summary(diffs: list[dict]) -> dict:
    from c1_confirm_decision import interval_n64
    from eval_round6 import student_p, t_stat

    values = [float(row["difference"]) for row in diffs]
    block = interval_n64(values)
    if block["n"] != REQUIRED_N or block["low"] is None:
        block.update({"p": None, "complete": False, "label": "未完成"})
        return block
    mean, stat = t_stat(values)
    if stat is None or not np.isfinite(stat):
        probability = 1.0 if mean == 0 else 0.0
    else:
        probability = float(student_p(abs(float(stat)), DEGREES))
    block.update({"p": probability, "complete": True})
    block["label"] = judge(block)
    return block


def _absorb_lock(node, ranges: list, points: set) -> None:
    if isinstance(node, dict):
        for key, span_key in (("match_bases", "match_span"), ("probe_bases", "probe_span")):
            bases = node.get(key)
            span = node.get(span_key)
            if isinstance(bases, list):
                for base in bases:
                    if not isinstance(base, int):
                        continue
                    if isinstance(span, int) and span > 0:
                        ranges.append((int(base), int(base) + int(span) - 1))
                    elif base >= 1000:
                        points.add(int(base))
        for key in ("eval_seeds", "cost_seeds", "ppo_seeds", "probe_seeds", "seeds"):
            values = node.get(key)
            if isinstance(values, list):
                points.update(int(item) for item in values if isinstance(item, int) and item >= 1000)
        for key in ("actor_check_seed", "probe_algo_seed", "cost_seed"):
            if isinstance(node.get(key), int) and int(node[key]) >= 1000:
                points.add(int(node[key]))
        block = node.get("excluded_block")
        if isinstance(block, list) and len(block) == 2 and all(isinstance(item, int) for item in block):
            ranges.append((int(block[0]), int(block[1])))
        for value in node.values():
            if isinstance(value, (dict, list)):
                _absorb_lock(value, ranges, points)
    elif isinstance(node, list):
        for value in node:
            if isinstance(value, (dict, list)):
                _absorb_lock(value, ranges, points)


def occupied(root: Path | None = None) -> tuple[list, set]:
    """Other rounds only. This round's lock and probe games are not a conflict with themselves."""
    ranges, points = prior_use(extra_skip=(ROUND_DIR_NAME,))
    ranges = list(ranges)
    ranges.extend(KNOWN_RANGES)
    if root is None:
        root = Path(__file__).resolve().parents[3] / "training" / "gym-maskable" / "runs"
    if root.is_dir():
        for path in root.rglob("*.json"):
            if ROUND_DIR_NAME in path.parts or path.name not in LOCK_NAMES:
                continue
            if path.stat().st_size > 2_000_000:
                continue
            try:
                _absorb_lock(json.loads(path.read_text(encoding="utf-8")), ranges, points)
            except json.JSONDecodeError:
                continue
    return ranges, points


def chosen_seeds() -> tuple[int, ...]:
    return (*EVAL_SEEDS, COST_SEED, ACTOR_CHECK_SEED)


def conflicts(ranges=None, points=None) -> list[int]:
    if ranges is None or points is None:
        ranges, points = occupied()
    found = list(seed_conflicts(chosen_seeds(), ranges, points))
    blocks = [
        (EVAL_SEEDS[0], EVAL_SEEDS[-1]),
        (COST_SEED, COST_SEED),
        (ACTOR_CHECK_SEED, ACTOR_CHECK_SEED),
    ]
    for index, (start, end) in enumerate(blocks):
        for other_start, other_end in blocks[index + 1:]:
            if not (end < other_start or start > other_end):
                found.append(start)
        for low, high in ranges:
            if not (end < int(low) or start > int(high)):
                found.append(start)
    return found


def check_examples() -> None:
    critical = student_critical(DEGREES)
    from eval_round6 import student_p
    if abs(student_p(critical, DEGREES) - 0.05) > 1e-6:
        raise SystemExit("df=63 critical value is not the two-sided 0.05 point")
    accepted, projected = probe_accepted(
        30, {name: 4 for name in CLASSES}, {name: 10.0 for name in CLASSES}, True,
    )
    expected = 3 * (10.0 / 4) * 256
    if not accepted or projected is None or abs(projected - expected) > 1e-6:
        raise SystemExit("class projection example failed")
    accepted, projected = probe_accepted(
        30, {name: 4 for name in CLASSES}, {name: 40.0 for name in CLASSES}, True,
    )
    if accepted or projected is None or projected < FORMAL_WALL_S:
        raise SystemExit("an over-budget projection was accepted")
    accepted, projected = probe_accepted(
        30, {name: 4 for name in CLASSES}, {name: (FORMAL_WALL_S / 3) * 4 / 256 for name in CLASSES}, True,
    )
    if accepted or projected is None or projected < FORMAL_WALL_S:
        raise SystemExit("a projection sitting on the 60-minute line was accepted")
    passed = {
        "complete": True, "n": 64, "df": 63, "mean": 0.1, "low": 0.01, "high": 0.19, "p": 0.01,
    }
    if judge(passed) != "通過":
        raise SystemExit("a positive unrounded interval with p below 0.05 did not pass")
    touching = dict(passed, low=0.0)
    if judge(touching) != "未定":
        raise SystemExit("a lower bound of exactly 0 passed")
    tiny = dict(passed, low=1e-12, p=0.04)
    if judge(tiny) != "通過":
        raise SystemExit("a tiny unrounded lower bound was rounded away")
    hidden = dict(passed, low=-1e-12, p=0.04)
    if judge(hidden) != "未定":
        raise SystemExit("a tiny negative lower bound passed")
    weak = dict(passed, p=0.05)
    if judge(weak) != "未定":
        raise SystemExit("p equal to 0.05 passed")
    short = dict(passed, n=16)
    if judge(short) != "未完成":
        raise SystemExit("a short comparison was treated as the 64-seed test")
    if judge(dict(passed, complete=False)) != "未完成":
        raise SystemExit("incomplete data received a decision")
    if len(EVAL_SEEDS) != REQUIRED_N:
        raise SystemExit("the formal block is not 64 seeds")
    if COST_SEED in EVAL_SEEDS or ACTOR_CHECK_SEED in EVAL_SEEDS:
        raise SystemExit("the probe seed overlaps the formal block")

"""Decision rule for one BC start trained under three PPO seeds.

The label is fixed before any win rate is known. A line passes only when its
seed-level PPO-minus-BC win-rate difference is positive and its Holm-adjusted
two-sided p is below 0.05. The three lines are not averaged.
"""

from __future__ import annotations

BC_SHA256 = "5241677ce37bd5814e36dcaef5c973642559c884638b0737ebf6d5d8d977070e"
STEPS = 32768
PROBE_SAMPLES = 512
PROBE_WALL_S = 180
LINE_WALL_S = 30 * 60
TOTAL_WALL_S = 90 * 60
EVAL_WALL_S = 40 * 60
MATCH_SPAN = 20000
PROBE_SPAN = 2000
MATCH_BASES = (1100000, 1120000, 1140000, 1160000)
PROBE_BASES = (1180000, 1182000, 1184000, 1186000)
EVAL_SEEDS = tuple(range(1210016, 1210032))
ACTOR_CHECK_SEED = 1210000
PPO_SEEDS = (194511, 194512, 194513)
PROBE_ALGO_SEED = 194510
PASS_LABEL = "本次三次重訓均通過"

# Match and eval blocks already used by earlier rounds. The json seed plans
# are scanned as well; this list is the backstop those plans already name.
OCCUPIED_RANGES = (
    (196000, 196031),
    (210000, 239999),
    (240000, 280031),
    (300000, 307999),
    (320000, 435126),
    (459900, 460031),
    (479900, 480031),
    (499900, 500239),
    (519900, 520031),
    (530000, 530001),
    (539900, 539903),
    (540000, 540063),
    (559900, 559903),
    (560000, 560015),
    (579800, 580063),
    (580400, 580402),
    (580650, 580652),
    (580900, 580902),
    (581150, 581152),
    (581200, 581202),
    (581450, 581452),
    (581700, 581702),
    (581950, 581952),
    (582000, 781999),
    (782000, 973999),
)
OCCUPIED_ALGO = frozenset((
    194211, 194461, 194462, 194463, 194464, 194465, 194466,
    194471, 194472, 194473, 194481, 194482,
    194490, 194491, 194492, 194493, 194499,
))


def holm(p_values):
    from eval_round6 import holm as shared
    return shared(p_values)


def project_line_s(rollout_s: float, update_s: float, pre_update_s: float):
    """Project one 32768-step line from one measured rollout.

    ``update_s`` is the optimizer portion only. The pre-update measurement
    happens once, so it is added once instead of being multiplied by 64.
    """
    if rollout_s < 0 or update_s < 0 or pre_update_s < 0:
        return None
    return (STEPS / PROBE_SAMPLES) * (float(rollout_s) + float(update_s)) + float(pre_update_s)


def probe_accepted(elapsed_s, samples, rollout_s, update_s, pre_update_s, records_ok: bool):
    if not records_ok or int(samples) != PROBE_SAMPLES or float(elapsed_s) > PROBE_WALL_S:
        return False, None
    projected = project_line_s(rollout_s, update_s, pre_update_s)
    if projected is None:
        return False, None
    fits = projected <= LINE_WALL_S and projected * 3 <= TOTAL_WALL_S
    return bool(fits), float(projected)


def _occupied(seed: int, ranges, points) -> bool:
    seed = int(seed)
    if seed in points:
        return True
    return any(int(low) <= seed <= int(high) for low, high in ranges)


def chosen_points() -> list[int]:
    points = [PROBE_ALGO_SEED, ACTOR_CHECK_SEED, *PPO_SEEDS, *EVAL_SEEDS]
    for base in MATCH_BASES:
        points.extend((base, base + MATCH_SPAN - 1))
    for base in PROBE_BASES:
        points.extend((base, base + PROBE_SPAN - 1))
    return points


def seed_conflicts(ranges=OCCUPIED_RANGES, points=OCCUPIED_ALGO) -> list[str]:
    found = []
    for seed in chosen_points():
        if _occupied(seed, ranges, points):
            found.append(str(seed))
    blocks = [(base, base + MATCH_SPAN - 1) for base in MATCH_BASES]
    blocks.extend((base, base + PROBE_SPAN - 1) for base in PROBE_BASES)
    blocks.append((EVAL_SEEDS[0], EVAL_SEEDS[-1]))
    blocks.append((ACTOR_CHECK_SEED, ACTOR_CHECK_SEED))
    for start, end in blocks:
        for low, high in ranges:
            if not (end < low or start > high):
                found.append(f"{start}-{end} overlaps {low}-{high}")
    if len(MATCH_BASES) != 4 or len(set(MATCH_BASES)) != 4:
        found.append("match bases are not four distinct seeds")
    if len(PPO_SEEDS) != 3 or len(set(PPO_SEEDS)) != 3:
        found.append("ppo seeds are not three distinct seeds")
    if len(EVAL_SEEDS) != 16:
        found.append("eval seeds are not 16")
    if MATCH_SPAN <= STEPS // 4:
        found.append("match span cannot hold one environment's episodes")
    return found


def judge(rows: list[dict]) -> dict:
    """Apply the pre-specified three-line rule. ``p`` is the unadjusted two-sided p."""
    names = [row.get("name") for row in rows]
    if len(rows) != 3 or any(
        not row.get("complete") or row.get("n") != 16 or row.get("p") is None or row.get("mean") is None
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
    if names != [row["name"] for row in lines]:
        raise RuntimeError("line order changed")
    return {"label": overall, "lines": lines}


def sequence_table(games: list[dict], bases, span: int):
    by_env = {index: [] for index in range(len(bases))}
    for row in games:
        env = int(row["env"])
        if env not in by_env:
            return None, f"env {env} is outside the shared pool"
        by_env[env].append(row)
    table = {}
    for env, rows in by_env.items():
        ordered = sorted(rows, key=lambda item: int(item["match_seed"]))
        seeds = [int(item["match_seed"]) for item in ordered]
        expected = list(range(int(bases[env]), int(bases[env]) + len(seeds)))
        if seeds != expected:
            return None, f"env {env} match seeds are not the shared sequence"
        for item in ordered:
            seed = int(item["match_seed"])
            if seed >= int(bases[env]) + int(span):
                return None, f"env {env} left its span"
            table[(env, seed)] = (int(item["seat"]), int(item["first"]))
    return table, None


def sequence_mismatches(left: dict, right: dict) -> list:
    return sorted(key for key in set(left) & set(right) if left[key] != right[key])


def check_examples() -> None:
    accepted, projected = probe_accepted(30, 512, 20, 4, 1, True)
    if not accepted or abs(projected - (64 * 24 + 1)) > 1e-9:
        raise SystemExit(f"projection example failed: {accepted} {projected}")
    accepted, projected = probe_accepted(30, 512, 28, 2, 1, True)
    if accepted or projected is None or projected <= LINE_WALL_S:
        raise SystemExit("an over-cap projection was accepted")
    if probe_accepted(181, 512, 10, 1, 1, True)[0]:
        raise SystemExit("a slow probe was accepted")
    if probe_accepted(30, 256, 10, 1, 1, True)[0]:
        raise SystemExit("a short probe was accepted")
    if probe_accepted(30, 512, 10, 1, 1, False)[0]:
        raise SystemExit("a probe without the new records was accepted")
    if seed_conflicts():
        raise SystemExit("locked seeds overlap an occupied block: " + ", ".join(seed_conflicts()))
    passed = judge([
        {"name": "retrain-1", "mean": 0.2, "p": 0.01, "complete": True, "n": 16},
        {"name": "retrain-2", "mean": 0.1, "p": 0.02, "complete": True, "n": 16},
        {"name": "retrain-3", "mean": 0.05, "p": 0.03, "complete": True, "n": 16},
    ])
    if passed["label"] != PASS_LABEL or any(row["label"] != "通過" for row in passed["lines"]):
        raise SystemExit("three positive Holm results were not accepted together")
    declined = judge([
        {"name": "retrain-1", "mean": 0.2, "p": 0.01, "complete": True, "n": 16},
        {"name": "retrain-2", "mean": 0.1, "p": 0.01, "complete": True, "n": 16},
        {"name": "retrain-3", "mean": -0.01, "p": 0.8, "complete": True, "n": 16},
    ])
    if declined["label"] != "未通過":
        raise SystemExit("a non-positive line was hidden by the other two")
    open_interval = judge([
        {"name": "retrain-1", "mean": 0.2, "p": 0.01, "complete": True, "n": 16},
        {"name": "retrain-2", "mean": 0.1, "p": 0.04, "complete": True, "n": 16},
        {"name": "retrain-3", "mean": 0.05, "p": 0.2, "complete": True, "n": 16},
    ])
    if open_interval["label"] != "未定":
        raise SystemExit("a positive but uncorrected line was labeled as a pass")
    if judge([
        {"name": "retrain-1", "mean": 0.2, "p": 0.01, "complete": False, "n": 16},
        {"name": "retrain-2", "mean": 0.2, "p": 0.01, "complete": True, "n": 16},
        {"name": "retrain-3", "mean": 0.2, "p": 0.01, "complete": True, "n": 16},
    ])["label"] != "未完成":
        raise SystemExit("incomplete data received a pass label")
    if judge([
        {"name": "retrain-1", "mean": 0.0, "p": 1.0, "complete": True, "n": 16},
        {"name": "retrain-2", "mean": 0.2, "p": 0.01, "complete": True, "n": 16},
        {"name": "retrain-3", "mean": 0.2, "p": 0.01, "complete": True, "n": 16},
    ])["label"] != "未通過":
        raise SystemExit("a zero improvement passed")
    if judge([
        {"name": "retrain-1", "mean": 0.2, "p": 0.01, "complete": True, "n": 15},
        {"name": "retrain-2", "mean": 0.2, "p": 0.01, "complete": True, "n": 16},
        {"name": "retrain-3", "mean": 0.2, "p": 0.01, "complete": True, "n": 16},
    ])["label"] != "未完成":
        raise SystemExit("a 15-seed comparison was treated as the locked 16-seed test")
    left, error = sequence_table([
        {"env": 0, "match_seed": 5, "seat": 1, "first": 0},
        {"env": 0, "match_seed": 4, "seat": 0, "first": 1},
    ], (4,), 10)
    if error or left[(0, 4)] != (0, 1):
        raise SystemExit("shared match sequence was rejected")
    right, error = sequence_table([
        {"env": 0, "match_seed": 4, "seat": 1, "first": 1},
    ], (4,), 10)
    if error or sequence_mismatches(left, right) != [(0, 4)]:
        raise SystemExit("a seat mismatch was ignored")

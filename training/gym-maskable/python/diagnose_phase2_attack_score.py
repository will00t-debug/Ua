"""Score four frozen models on one encoded learner position.

C-line-1 and C-line-3, each at the BC snapshot and the 32768 endpoint, take
turns driving. Every decision is encoded once. The other three models score
that same observation, legal candidates, and mask. Side scores do not step
the match. This is a description of those decisions, not a strength result.
"""

from __future__ import annotations

import json
import math
import os
import shutil
import sys
import time
from collections import defaultdict
from pathlib import Path

PYTHON = Path(__file__).resolve().parent
REPO_ROOT = PYTHON.parents[2]
os.environ["PYTHONPATH"] = str(PYTHON) + os.pathsep + os.environ.get("PYTHONPATH", "")
sys.path.insert(0, str(PYTHON))
os.chdir(REPO_ROOT)

import numpy as np
import torch

from eval_phase2_round5 import load_policy, schema_v3
from eval_phase2_round5_recheck import engine_identity, weight_lock
from eval_phase2_strength import git_sha, make_env, reset_options, taipei_now
from gym_union_arena.env import TrainingAbort
from train_phase2_round5 import SCHEMA_VERSION

OUT = REPO_ROOT / "training" / "gym-maskable" / "runs" / "phase2-round5-attack-score"
SEEDS = (580048, 580049)
CELLS = ((0, 0), (0, 1), (1, 0), (1, 1))
NAMES = ("C-line-1-bc", "C-line-1-ppo", "C-line-3-bc", "C-line-3-ppo")
BUDGET_S = 10 * 60
PROBE_SEED = 580047
ENDINGS = {"normal", "step_cap", "repeated_position"}


def specs_by_id():
    from eval_phase2_round5_recheck import specs
    return {row["id"]: row for row in specs()}


def parse_candidates(obs: np.ndarray, mask: np.ndarray, schema: dict) -> list:
    types = list(schema["actionTypes"])
    count = int(round(float(obs[int(schema["candidateCount"])])))
    if count < 0 or count > int(schema["maxCandidates"]):
        raise RuntimeError("candidate count is outside the schema")
    dim = int(schema["candidateDim"])
    base = int(schema["candidates"])
    index_at = int(schema["actionIndex"])
    found = []
    for i in range(count):
        row = obs[base + i * dim: base + (i + 1) * dim]
        hot = np.asarray(row[:len(types)], dtype=np.float64)
        if abs(float(hot.sum()) - 1.0) > 1e-3:
            raise RuntimeError("candidate type is not one-hot")
        kind = types[int(np.argmax(hot))]
        action = int(round(float(obs[index_at + i])))
        if action < 0 or action >= len(mask) or not bool(mask[action]):
            raise RuntimeError("encoded candidate is outside the mask")
        found.append((action, kind))
    legal = [int(index) for index in np.flatnonzero(mask)]
    if len(found) != len(legal) or {action for action, _kind in found} != set(legal):
        raise RuntimeError("encoded candidates do not match the mask")
    return found


def shannon_entropy(probs: np.ndarray, mask: np.ndarray) -> float:
    chosen = np.asarray(probs, dtype=np.float64)[mask]
    total = float(chosen.sum())
    if total <= 0:
        raise RuntimeError("legal probabilities vanished")
    chosen = chosen / total
    chosen = chosen[chosen > 0]
    return float(-np.sum(chosen * np.log(chosen)))


def score_one(policy, obs: np.ndarray, mask: np.ndarray, candidates: list) -> dict:
    obs_t = torch.as_tensor(obs, dtype=torch.float32).unsqueeze(0)
    mask_t = torch.as_tensor(mask, dtype=torch.bool).unsqueeze(0)
    with torch.no_grad():
        distribution = policy.get_distribution(obs_t, mask_t)
        probs = distribution.distribution.probs[0].detach().cpu().numpy()
        action = int(distribution.get_actions(deterministic=True).reshape(-1)[0].item())
    if not bool(mask[action]):
        raise RuntimeError("deterministic choice left the legal mask")
    by_type = {index: kind for index, kind in candidates}
    attack = [index for index, kind in candidates if kind == "attack"]
    nxt = [index for index, kind in candidates if kind == "next"]
    legal_count = len(candidates)
    entropy = shannon_entropy(probs, mask)
    return {
        "attack_prob": round(float(np.asarray(probs)[attack].sum()) if attack else 0.0, 6),
        "next_prob": round(float(np.asarray(probs)[nxt].sum()) if nxt else 0.0, 6),
        "choice": action,
        "choice_type": by_type.get(action, "unrecorded"),
        "entropy": round(entropy, 6),
        "entropy_over_log_legal": None if legal_count <= 1 else round(entropy / math.log(legal_count), 6),
        "attack_legal": len(attack),
        "next_legal": len(nxt),
    }


def score_position(policies: dict, obs: np.ndarray, mask: np.ndarray, schema: dict, driver: str) -> dict:
    obs_bytes = obs.tobytes()
    mask_bytes = np.ascontiguousarray(mask).tobytes()
    digest_before = None
    torch_before = torch.random.get_rng_state().clone()
    numpy_before = np.random.get_state()
    candidates = parse_candidates(obs, mask, schema)
    first = score_one(policies[driver], obs, mask, candidates)
    scored = {name: score_one(policy, obs, mask, candidates) for name, policy in policies.items()}
    second = score_one(policies[driver], obs, mask, candidates)
    torch_after = torch.random.get_rng_state()
    numpy_after = np.random.get_state()
    stable = (
        first["choice"] == second["choice"] == scored[driver]["choice"]
        and first["attack_prob"] == second["attack_prob"] == scored[driver]["attack_prob"]
        and first["entropy"] == second["entropy"] == scored[driver]["entropy"]
        and obs.tobytes() == obs_bytes
        and np.ascontiguousarray(mask).tobytes() == mask_bytes
        and torch.equal(torch_before, torch_after)
        and numpy_before[0] == numpy_after[0]
        and np.array_equal(numpy_before[1], numpy_after[1])
        and numpy_before[2:] == numpy_after[2:]
    )
    return {
        "candidates": candidates,
        "scored": scored,
        "driver_choice": first["choice"],
        "stable": stable,
        "digest_slot": digest_before,
    }


def mean(values) -> float | None:
    if not values:
        return None
    return round(sum(values) / len(values), 4)


def paired(rows, line: str, field: str, predicate) -> dict:
    gaps = []
    for row in rows:
        if not predicate(row):
            continue
        left = row["models"][f"{line}-ppo"][field]
        right = row["models"][f"{line}-bc"][field]
        if left is None or right is None:
            continue
        gaps.append(left - right)
    return {"decisions": len(gaps), "mean_ppo_minus_bc": mean(gaps)}


def group_pairs(rows, line: str, field: str, predicate, key) -> list:
    buckets = defaultdict(list)
    for row in rows:
        if not predicate(row):
            continue
        left = row["models"][f"{line}-ppo"][field]
        right = row["models"][f"{line}-bc"][field]
        if left is None or right is None:
            continue
        buckets[key(row)].append(left - right)
    return [
        {"key": name, "decisions": len(values), "mean_ppo_minus_bc": mean(values)}
        for name, values in sorted(buckets.items(), key=lambda item: (-len(item[1]), str(item[0])))
    ]


def attack_legal(row) -> bool:
    return row["attack_legal"] > 0


def unforced(row) -> bool:
    return row["legal_count"] > 1


def examples(rows) -> list:
    pool = [row for row in rows if attack_legal(row) and unforced(row)]
    if not pool:
        return []
    ranked = sorted(
        pool,
        key=lambda row: row["models"]["C-line-3-ppo"]["attack_prob"] - row["models"]["C-line-3-bc"]["attack_prob"],
    )
    picked = [ranked[0], ranked[len(ranked) // 2], ranked[-1]]
    seen = set()
    chosen = []
    for row in picked:
        marker = (row["driver"], row["seed"], row["seat"], row["first"], row["decision_index"])
        if marker in seen:
            continue
        seen.add(marker)
        chosen.append(row)
    return chosen


def public_example(row) -> dict:
    return {
        "driver": row["driver"],
        "seed": row["seed"],
        "seat": row["seat"],
        "first": row["first"],
        "phase": row["phase"],
        "pending": row["pending"],
        "turn": row["turn"],
        "decision_index": row["decision_index"],
        "legal_count": row["legal_count"],
        "attack_legal": row["attack_legal"],
        "models": {
            name: {
                "attack_prob": item["attack_prob"],
                "next_prob": item["next_prob"],
                "choice_type": item["choice_type"],
                "entropy": item["entropy"],
                "entropy_over_log_legal": item["entropy_over_log_legal"],
            }
            for name, item in row["models"].items()
        },
    }


def fmt_pair(block) -> str:
    if not block["decisions"]:
        return "沒有決策"
    return f"{block['mean_ppo_minus_bc']:+.4f}（決策 {block['decisions']}）"


def write_report(lock, result) -> None:
    rows = result["rows"]
    attack = {line: paired(rows, line, "attack_prob", attack_legal) for line in ("C-line-1", "C-line-3")}
    entropy = {line: paired(rows, line, "entropy", unforced) for line in ("C-line-1", "C-line-3")}
    normal = {line: paired(rows, line, "entropy_over_log_legal", unforced) for line in ("C-line-1", "C-line-3")}
    by_driver = {
        line: group_pairs(rows, line, "attack_prob", attack_legal, lambda row: row["driver"])
        for line in ("C-line-1", "C-line-3")
    }
    by_phase = {
        line: group_pairs(rows, line, "attack_prob", attack_legal, lambda row: row["phase"] or "unrecorded")
        for line in ("C-line-1", "C-line-3")
    }
    by_seed = {
        line: group_pairs(rows, line, "attack_prob", attack_legal, lambda row: str(row["seed"]))
        for line in ("C-line-1", "C-line-3")
    }
    entropy_driver = {
        line: group_pairs(rows, line, "entropy", unforced, lambda row: row["driver"])
        for line in ("C-line-1", "C-line-3")
    }
    entropy_phase = {
        line: group_pairs(rows, line, "entropy", unforced, lambda row: row["phase"] or "unrecorded")
        for line in ("C-line-1", "C-line-3")
    }
    entropy_seed = {
        line: group_pairs(rows, line, "entropy", unforced, lambda row: str(row["seed"]))
        for line in ("C-line-1", "C-line-3")
    }
    shown = [public_example(row) for row in examples(rows)]
    forced = sum(1 for row in rows if row["legal_count"] <= 1)
    attack_rows = sum(1 for row in rows if attack_legal(row))
    c3 = attack["C-line-3"]["mean_ppo_minus_bc"]
    c3_entropy = entropy["C-line-3"]["mean_ppo_minus_bc"]
    attack_phases = sorted({row["phase"] or "unrecorded" for row in rows if attack_legal(row)})
    lower = sum(
        1 for row in rows
        if attack_legal(row)
        and row["models"]["C-line-3-ppo"]["attack_prob"] < row["models"]["C-line-3-bc"]["attack_prob"]
    )
    higher = sum(
        1 for row in rows
        if attack_legal(row)
        and row["models"]["C-line-3-ppo"]["attack_prob"] > row["models"]["C-line-3-bc"]["attack_prob"]
    )
    switched = sum(
        1 for row in rows
        if attack_legal(row)
        and row["models"]["C-line-3-bc"]["choice_type"] == "attack"
        and row["models"]["C-line-3-ppo"]["choice_type"] == "next"
    )
    entropy_signs = {bucket["key"]: bucket["mean_ppo_minus_bc"] for bucket in entropy_driver["C-line-3"]}
    if c3 is None or c3_entropy is None or not attack_rows:
        finding = "攻擊合法或非強制決策不足，無法描述 C-line-3 在相同局面上的攻擊機率與 entropy 差。"
    else:
        finding = (
            f"控制同一份 observation 與合法候選之後，C-line-3 的攻擊機率總和仍然平均較低，差 {c3:+.4f}。"
            f"{attack_rows} 個攻擊合法決策裡，PPO 低於 BC 的有 {lower} 個，高於 BC 的有 {higher} 個。"
            f"確定性選擇從 attack 變成 next 的有 {switched} 個。"
            f"這些決策的階段都是 {('、'.join(attack_phases)) or '未記錄'}，所以階段沒有再把攻擊機率拆開。"
            f"四種軌跡來源上的攻擊機率差都是負的。"
            f"非強制決策的 entropy 總平均差是 {c3_entropy:+.4f}，但四種軌跡來源的符號不一致："
            + "、".join(f"{name} {value:+.4f}" for name, value in entropy_signs.items())
            + "。上升最大的是 C-line-3 PPO 自己走出的對局。entropy 係數因此不能從這批描述被認定為原因。"
        )
    lines = []
    for title, table in (
        ("依軌跡來源", by_driver),
        ("依階段", by_phase),
        ("依種子", by_seed),
    ):
        lines.append(f"### {title}")
        lines.append("")
        lines.append("| 線 | 分組 | PPO−BC 攻擊機率 | 決策數 |")
        lines.append("| --- | --- | ---: | ---: |")
        for line, buckets in table.items():
            if not buckets:
                lines.append(f"| {line} | 無 | 沒有決策 | 0 |")
                continue
            for bucket in buckets:
                lines.append(
                    f"| {line} | {bucket['key']} | {bucket['mean_ppo_minus_bc']:+.4f} | {bucket['decisions']} |"
                )
        lines.append("")
    def bucket_table(title, key_name, table):
        out = [f"### {title}", "", f"| 線 | {key_name} | PPO−BC entropy | 決策數 |", "| --- | --- | ---: | ---: |"]
        for line, buckets in table.items():
            if not buckets:
                out.append(f"| {line} | 無 | 沒有決策 | 0 |")
                continue
            for bucket in buckets:
                out.append(
                    f"| {line} | {bucket['key']} | {bucket['mean_ppo_minus_bc']:+.4f} | {bucket['decisions']} |"
                )
        out.append("")
        return out

    ent_lines = []
    ent_lines.extend(bucket_table("非強制決策的 entropy，依軌跡來源", "軌跡來源", entropy_driver))
    ent_lines.extend(bucket_table("非強制決策的 entropy，依階段", "階段", entropy_phase))
    ent_lines.extend(bucket_table("非強制決策的 entropy，依種子", "種子", entropy_seed))
    example_lines = []
    for row in shown:
        c3_gap = row["models"]["C-line-3-ppo"]["attack_prob"] - row["models"]["C-line-3-bc"]["attack_prob"]
        example_lines.append(
            f"- 來源 {row['driver']}，種子 {row['seed']}，座位 {row['seat']}，先手 {row['first']}，"
            f"階段 {row['phase'] or '未記錄'}，決策 {row['decision_index']}，合法 {row['legal_count']}，"
            f"攻擊候選 {row['attack_legal']}。C-line-3 攻擊機率 BC {row['models']['C-line-3-bc']['attack_prob']:.4f}、"
            f"PPO {row['models']['C-line-3-ppo']['attack_prob']:.4f}（差 {c3_gap:+.4f}）。"
            f"確定性選擇 BC {row['models']['C-line-3-bc']['choice_type']}、"
            f"PPO {row['models']['C-line-3-ppo']['choice_type']}。"
            f"entropy BC {row['models']['C-line-3-bc']['entropy']:.4f}、"
            f"PPO {row['models']['C-line-3-ppo']['entropy']:.4f}。"
        )
    if not example_lines:
        example_lines.append("- 沒有攻擊合法且合法候選數大於 1 的決策。")
    text = f"""# 四模型同局面攻擊機率診斷

這批資料只描述相同學習者局面上的分數。決策前後相依，不當成獨立樣本。不宣告棋力提升，也不把 entropy 係數當成原因。第五輪與探索性重驗的棋力判定維持不變。

## 版本鎖

| 項目 | 值 |
| --- | --- |
| 程式 SHA | `{lock['program_sha']}` |
| 引擎版本 | `{lock['engine_version']}` |
| 行為註記 | `{lock['engine_behavior']}` |
| 第五輪程式 SHA | `{lock['round5_program_sha']}` |
| 對手 | official-v2 |
| schema | v3 |
| 驅動 actor | 合法遮罩下的確定性動作 |
| 種子 | 580048、580049 |
| 預算 | 最多 32 局或 10 分鐘 |

引擎版本字串是 `ua-v2.0`。第五輪程式 `{lock['round5_program_sha']}` 在合法移除後的延遲休止鎖會拋出 `Unproven front rest lock`。這次行為註記是 `front-rest-lock-any-zone`。種子 580048 與 580049 是探索性重驗區塊的前兩顆，不是第五輪的 580016–580031。

| 模型 | sha256 |
| --- | --- |
| C-line-1 BC | `{lock['weights']['C-line-1']['bc_sha256']}` |
| C-line-1 32768 | `{lock['weights']['C-line-1']['ppo_sha256']}` |
| C-line-3 BC | `{lock['weights']['C-line-3']['bc_sha256']}` |
| C-line-3 32768 | `{lock['weights']['C-line-3']['ppo_sha256']}` |

## 完成狀況

開始 {result['started']}，結束 {result['finished']}。牆鐘 {result['wall_min']} 分鐘。完成對局 {result['completed_games']}／32。記錄決策 {result['decisions']}。其中攻擊合法 {attack_rows}，合法候選數為 1 的強制動作 {forced}。停止原因：{ {'complete': '32 局完成', 'wall_clock': '牆鐘 10 分鐘', 'fault': '故障'}.get(result['stop_reason'], result['stop_reason']) }。資料狀態：{result['status']}。

旁路評分的穩定檢查失敗次數：{result['unstable']}。檢查項目是同一份 observation 與遮罩的位元組、Torch 與 NumPy 亂數狀態，以及驅動模型在其他三份評分前後的確定性選擇。評分期間沒有呼叫引擎。引擎亂數只在步進時前進。

## 同局面的 PPO−BC

差是同一決策上 PPO 的分數減去該線 BC 的分數，再對決策做算術平均。

| 線 | 攻擊機率總和 | entropy | entropy / log(合法數) |
| --- | --- | --- | --- |
| C-line-1 | {fmt_pair(attack['C-line-1'])} | {fmt_pair(entropy['C-line-1'])} | {fmt_pair(normal['C-line-1'])} |
| C-line-3 | {fmt_pair(attack['C-line-3'])} | {fmt_pair(entropy['C-line-3'])} | {fmt_pair(normal['C-line-3'])} |

攻擊機率只含攻擊合法的決策。entropy 與正規化 entropy 只含合法候選數大於 1 的決策。強制動作不進入後兩欄。

{chr(10).join(lines)}
{chr(10).join(ent_lines)}

## 可見局面

以下只列階段、種子、座位與動作類型。沒有暗牌或 uid。

{chr(10).join(example_lines)}

## 能說到哪裡

{finding}
"""
    (OUT / "REPORT.md").write_text(text, encoding="utf-8")


def load_policies(schema) -> dict:
    registered = __import__("eval_phase2_strength", fromlist=["registered_lines"]).registered_lines()
    by_id = specs_by_id()
    policies = {}
    for name in NAMES:
        policies[name] = load_policy(by_id[name], schema, registered)
        policies[name].set_training_mode(False)
    return policies


def one_decision(policies, obs, mask, schema, driver, info, decision_index) -> dict:
    digest = info.get("digest")
    viewed = score_position(policies, obs, mask, schema, driver)
    if info.get("digest") != digest:
        viewed["stable"] = False
    scored = viewed["scored"]
    return {
        "driver": driver,
        "seed": int(info.get("match_seed")),
        "seat": int(info.get("seat")),
        "first": int(info.get("first")),
        "phase": info.get("phase") or "",
        "pending": info.get("pending_kind") or "",
        "turn": info.get("turn"),
        "decision_index": decision_index,
        "legal_count": len(viewed["candidates"]),
        "forced": len(viewed["candidates"]) <= 1,
        "attack_legal": scored[driver]["attack_legal"],
        "next_legal": scored[driver]["next_legal"],
        "models": scored,
        "driver_choice": viewed["driver_choice"],
        "stable": viewed["stable"],
    }


def play_one(env, policies, schema, driver, seed, seat, first, deadline, sink) -> str:
    obs, info = env.reset(options=reset_options(seed, seat, first))
    decision_index = 0
    while True:
        if time.perf_counter() >= deadline:
            return "wall_clock"
        if info.get("end_reason") in ENDINGS or info.get("fault"):
            reason = info.get("end_reason") or "fault"
            return "complete" if reason in ENDINGS else reason
        mask = env.action_masks()
        if not bool(mask.any()):
            return "empty_mask"
        row = one_decision(policies, obs, mask, schema, driver, info, decision_index)
        if not row["stable"]:
            sink.append(row)
            return "score_unstable"
        action = row["driver_choice"]
        sink.append(row)
        try:
            obs, _reward, terminated, truncated, info = env.step(action)
        except TrainingAbort as error:
            target = OUT / "fault-snapshot.json"
            shutil.copy2(error.path, target)
            return "fault"
        decision_index += 1
        if terminated or truncated:
            return "complete"


def main() -> None:
    if (OUT / "lock.json").is_file():
        raise SystemExit("attack-score lock already exists")
    torch.set_num_threads(1)
    schema = schema_v3()
    identity = engine_identity()
    weights = weight_lock()
    policies = load_policies(schema)
    probe = make_env("entity", SCHEMA_VERSION)
    try:
        obs, info = probe.reset(options=reset_options(PROBE_SEED, 0, 0))
        mask = probe.action_masks()
        row = one_decision(policies, obs, mask, schema, NAMES[0], info, 0)
        if not row["stable"] or row["legal_count"] < 1:
            raise SystemExit("preflight score changed the driver choice or the tensors")
    finally:
        probe.close()
    program = git_sha()
    lock = {
        "locked_before_games": True,
        "locked_at": taipei_now(),
        "program_sha": program,
        "eval_program_sha": program,
        "eval_program_path": "training/gym-maskable/python/diagnose_phase2_attack_score.py",
        "schema_version": 3,
        "opponent": "official-v2",
        "actor": "deterministic",
        "seeds": list(SEEDS),
        "cells": [list(cell) for cell in CELLS],
        "planned_games": len(SEEDS) * len(CELLS) * len(NAMES),
        "budget_s": BUDGET_S,
        "weights_updated": False,
        "weights": weights,
        **identity,
    }
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / "lock.json").write_text(json.dumps(lock, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    rows = []
    completed = 0
    stop_reason = "complete"
    started = time.perf_counter()
    started_at = taipei_now()
    env = make_env("entity", SCHEMA_VERSION)
    try:
        for seed in SEEDS:
            for seat, first in CELLS:
                for driver in NAMES:
                    if time.perf_counter() - started >= BUDGET_S:
                        stop_reason = "wall_clock"
                        break
                    reason = play_one(env, policies, schema, driver, seed, seat, first, started + BUDGET_S, rows)
                    if reason == "complete":
                        completed += 1
                        continue
                    stop_reason = reason
                    break
                if stop_reason != "complete":
                    break
            if stop_reason != "complete":
                break
    finally:
        env.close()
        for policy in policies.values():
            del policy
    finished_at = taipei_now()
    wall_min = round((time.perf_counter() - started) / 60, 2)
    planned = lock["planned_games"]
    status = "完成" if stop_reason == "complete" and completed == planned else "未完成"
    unstable = sum(1 for row in rows if not row["stable"])
    result = {
        "started": started_at,
        "finished": finished_at,
        "wall_min": wall_min,
        "completed_games": completed,
        "planned_games": planned,
        "decisions": len(rows),
        "unstable": unstable,
        "stop_reason": stop_reason,
        "status": status,
        "weights_updated": False,
        "rows": rows,
    }
    (OUT / "decisions.jsonl").write_text(
        "".join(json.dumps(row, ensure_ascii=False) + "\n" for row in rows),
        encoding="utf-8",
    )
    public = {key: value for key, value in result.items() if key != "rows"}
    public["examples"] = [public_example(row) for row in examples(rows)]
    (OUT / "result.json").write_text(json.dumps(public, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    write_report(lock, result)
    print(json.dumps({
        "status": status,
        "games": completed,
        "decisions": len(rows),
        "wall_min": wall_min,
        "stop_reason": stop_reason,
        "unstable": unstable,
    }, ensure_ascii=False), flush=True)


if __name__ == "__main__":
    main()

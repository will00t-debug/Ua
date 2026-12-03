"""Exploratory re-evaluation of C-line-1 and C-line-3.

The specification is commit d9d9332f. This run does not update weights, does
not start PPO, and does not rewrite the round-5 report. An interval that
contains 0 is labeled undetermined. The sampling hypothesis is not declared.
"""

from __future__ import annotations

import json
import os
import subprocess
import sys
import time
from pathlib import Path

PYTHON = Path(__file__).resolve().parent
REPO_ROOT = PYTHON.parents[2]
os.environ["PYTHONPATH"] = str(PYTHON) + os.pathsep + os.environ.get("PYTHONPATH", "")
sys.path.insert(0, str(PYTHON))
os.chdir(REPO_ROOT)

import torch

from eval_phase2_ppo import summarize_pair
from eval_phase2_round5 import load_policy, schema_v3
from eval_phase2_strength import (
    complete_seed_rates,
    git_sha,
    make_env,
    paired_rate_difference,
    registered_lines,
    taipei_now,
    tasks_for,
    value_leaves_the_action,
    versus_zero,
    play,
)
from gym_union_arena.env import copy_once
from gym_union_arena.paired_data import schema_from_node
from train_phase2_ppo import BC_SHA256, REPO, STEPS, bc_path
from train_phase2_round5 import ROUND as ROUND5
from train_phase2_round5 import SCHEMA_VERSION
from train_round2 import sha256

SPEC_SHA = "d9d9332fe9277808321ac5d16635a1991846347d"
ROUND5_SHA = "65cb4935623019c4c2c8ca4c46157e453edddd94"
OUT = REPO / "training" / "gym-maskable" / "runs" / "phase2-round5-recheck"
DIAGNOSTICS = REPO / "training" / "gym-maskable" / "diagnostics"
SEEDS = list(range(580048, 580064))
BUDGET_S = 40 * 60
CHECK_SEED = 580047
LINES = ("C-line-1", "C-line-3")
ENGINE_FILES = (
    "dist/universal-v2/engine.mjs",
    "training/gym-maskable/session.mjs",
)


def verdict(low, high, count, complete: bool) -> str:
    if not complete or count != 16 or low is None or high is None:
        return "未完成"
    if low <= 0 <= high:
        return "未定"
    return "區間不含 0"


def check_verdict() -> None:
    if verdict(-0.1, 0.1, 16, True) != "未定":
        raise SystemExit("an interval containing 0 must stay undetermined")
    if verdict(0.01, 0.2, 16, True) != "區間不含 0":
        raise SystemExit("a positive interval was labeled incorrectly")
    if verdict(-0.2, -0.01, 16, True) != "區間不含 0":
        raise SystemExit("a negative interval was labeled incorrectly")
    if verdict(None, None, 0, False) != "未完成":
        raise SystemExit("incomplete data was given an interval label")


def git_blob(commit: str, path: str) -> str:
    return subprocess.check_output(
        ["git", "rev-parse", f"{commit}:{path}"], cwd=REPO, text=True,
    ).strip()


def engine_identity() -> dict:
    current = {}
    spec = {}
    for path in ENGINE_FILES:
        current[path] = subprocess.check_output(
            ["git", "hash-object", str(REPO / path)], cwd=REPO, text=True,
        ).strip()
        spec[path] = git_blob(SPEC_SHA, path)
        if current[path] != spec[path]:
            raise SystemExit(f"{path} differs from the locked spec {SPEC_SHA}")
    shown = subprocess.check_output(
        ["git", "grep", "-n", "front-rest-lock-any-zone", SPEC_SHA, "--", "training/gym-maskable/session.mjs"],
        cwd=REPO, text=True,
    )
    if "engineBehavior:'front-rest-lock-any-zone'" not in shown:
        raise SystemExit("the spec commit does not record the rest-lock behavior")
    round5 = subprocess.run(
        ["git", "grep", "-n", "front-rest-lock-any-zone", ROUND5_SHA, "--", "training/gym-maskable/session.mjs"],
        cwd=REPO, text=True,
    )
    if round5.returncode == 0:
        raise SystemExit("round 5 already had the rest-lock behavior string")
    node = subprocess.check_output(
        ["node", "--input-type=module", "-e", (
            "import {UNIVERSAL_V2_VERSION} from './dist/universal-v2/engine.mjs';"
            "process.stdout.write(UNIVERSAL_V2_VERSION);"
        )],
        cwd=REPO, text=True,
    ).strip()
    if node != "ua-v2.0":
        raise SystemExit(f"engine version string is {node}")
    return {
        "spec_sha": SPEC_SHA,
        "round5_program_sha": ROUND5_SHA,
        "engine_version": node,
        "engine_behavior": "front-rest-lock-any-zone",
        "round5_engine_version": "ua-v2.0",
        "round5_engine_behavior": "unrecorded",
        "round5_difference": (
            "第五輪程式在合法移除後的延遲休止鎖拋出 Unproven front rest lock。"
            "這次重驗的引擎版本字串仍是 ua-v2.0，行為註記是 front-rest-lock-any-zone，來源在合法移除後仍可結算。"
            "種子區塊也從 580016–580031 改為 580048–580063。這不是只改種子的重驗。"
        ),
        "engine_blobs_match_spec": True,
        "engine_blobs": current,
    }


def weight_lock() -> dict:
    locked = {}
    for name in LINES:
        line = int(name.rsplit("-", 1)[1])
        bc = bc_path("C", line)
        ppo = ROUND5 / "ppo" / name / f"step-{STEPS}.zip"
        if not ppo.is_file():
            raise SystemExit(f"{name} has no 32768 endpoint")
        train = json.loads((ROUND5 / "ppo" / name / "train.json").read_text(encoding="utf-8"))
        ppo_sha = sha256(ppo)
        if ppo_sha != train.get("endpoint_sha256"):
            raise SystemExit(f"{name} endpoint hash does not match its train.json")
        if not train.get("complete") or int(train.get("steps") or 0) != STEPS:
            raise SystemExit(f"{name} train.json is not a 32768 endpoint")
        locked[name] = {
            "bc_sha256": sha256(bc),
            "bc_expected": BC_SHA256[name],
            "ppo_sha256": ppo_sha,
            "ppo_path": ppo.relative_to(REPO).as_posix(),
            "bc_path": bc.relative_to(REPO).as_posix(),
        }
        if locked[name]["bc_sha256"] != locked[name]["bc_expected"]:
            raise SystemExit(f"{name} BC hash changed")
    return locked


def specs() -> list:
    rows = []
    for name in LINES:
        line = int(name.rsplit("-", 1)[1])
        bc = bc_path("C", line)
        ppo = ROUND5 / "ppo" / name / f"step-{STEPS}.zip"
        rows.append({
            "id": f"{name}-bc", "name": name, "kind": "C", "line": line,
            "stage": "bc", "path": bc,
        })
        rows.append({
            "id": f"{name}-ppo", "name": name, "kind": "C", "line": line,
            "stage": "ppo", "path": ppo,
        })
    return rows


def diagnostic_names() -> set:
    if not DIAGNOSTICS.is_dir():
        return set()
    return {path.name for path in DIAGNOSTICS.iterdir()}


def save_new_diagnostics(before: set) -> list:
    """Copy names that were absent at the start. An existing copy is left as it was."""
    if not DIAGNOSTICS.is_dir():
        return []
    saved = []
    for path in sorted(DIAGNOSTICS.iterdir()):
        if not path.is_file() or path.name in before:
            continue
        target = OUT / f"fault-{path.name}"
        copy_once(path, target)
        saved.append(target.relative_to(REPO).as_posix())
    return saved


def label_block(block, complete: bool) -> dict:
    return {
        "n": block.get("n"),
        "mean": block.get("mean"),
        "low": block.get("low"),
        "high": block.get("high"),
        "p": block.get("p"),
        "seeds_higher": block.get("seeds_higher"),
        "seeds_lower": block.get("seeds_lower"),
        "seeds_tie": block.get("seeds_tie"),
        "label": verdict(block.get("low"), block.get("high"), block.get("n") or 0, complete),
        "hypothesis_declared": False,
    }


def fmt(block) -> str:
    if block["label"] == "未完成" or block["mean"] is None:
        return "未完成"
    return f"{block['mean']:+.4f}（{block['low']:+.4f}–{block['high']:+.4f}，n {block['n']}）"


def write_report(lock, result) -> None:
    gap = result["gap"]
    lines = result["lines"]
    text = f"""# 第五輪兩條線的探索性重驗

這是看過第五輪結果之後，對 C-line-1 與 C-line-3 做的探索性重驗。第五輪的棋力結論維持不變。本報告不宣告抽樣假說成立。區間包含 0 的量標為未定。

## 版本鎖

| 項目 | 值 |
| --- | --- |
| 規格 SHA | `{lock['spec_sha']}` |
| 程式 SHA | `{lock['program_sha']}` |
| 評估程式 SHA | `{lock['eval_program_sha']}` |
| 引擎版本 | `{lock['engine_version']}` |
| 行為註記 | `{lock['engine_behavior']}` |
| 第五輪程式 SHA | `{lock['round5_program_sha']}` |
| 第五輪引擎版本 | `{lock['round5_engine_version']}` |
| 對手 | official-v2 |
| schema | v3 |
| actor | 合法遮罩下的確定性動作 |
| 種子 | 580048–580063 |
| 預算 | 256 局或 40 分鐘 |

{lock['round5_difference']}

權重在開跑前鎖下，對局期間沒有改寫。

| 線 | BC sha256 | 32768 sha256 |
| --- | --- | --- |
| C-line-1 | `{lock['weights']['C-line-1']['bc_sha256']}` | `{lock['weights']['C-line-1']['ppo_sha256']}` |
| C-line-3 | `{lock['weights']['C-line-3']['bc_sha256']}` | `{lock['weights']['C-line-3']['ppo_sha256']}` |

## 完成狀況

開始 {result['started']}，結束 {result['finished']}。牆鐘 {result['wall_min']} 分鐘。完成 {result['completed_games']}／256 局，正常終局 {result['normal_games']}。停止原因：{result['stop_reason']}。

資料狀態：{result['status']}。未補局，未延長預算，未啟動新的 PPO，未改權重。

## 種子層結果

統計單位是種子。每顆種子先把四種座位合成一個勝率，再用第五輪同一套 Student t 區間。三個量都要 16 顆種子、每顆四局正常終局，否則整段標未完成。

| 量 | 估計 | 標籤 |
| --- | --- | --- |
| C-line-1 PPO−BC | {fmt(lines['C-line-1'])} | {lines['C-line-1']['label']} |
| C-line-3 PPO−BC | {fmt(lines['C-line-3'])} | {lines['C-line-3']['label']} |
| C-line-1 改善量 − C-line-3 改善量 | {fmt(gap)} | {gap['label']} |

抽樣假說：未宣告。
"""
    (OUT / "REPORT.md").write_text(text, encoding="utf-8")


def analyze(games) -> dict:
    complete = (
        len(games) == 256
        and all(row["reason"] == "normal" for row in games)
        and {row["model"] for row in games} == {spec["id"] for spec in specs()}
    )
    lines = {}
    per_seed = {}
    for name in LINES:
        summary = summarize_pair(
            [row for row in games if row["model"] == f"{name}-bc"],
            [row for row in games if row["model"] == f"{name}-ppo"],
            4,
        )
        ready = (
            complete
            and not summary["bc_skipped"]
            and not summary["ppo_skipped"]
            and not summary["missing"]
            and summary["difference"]["n"] == 16
        )
        lines[name] = label_block(summary["difference"], ready)
        bc = {int(row["seed"]): float(row["rate"]) for row in summary["bc_rates"]}
        ppo = {int(row["seed"]): float(row["rate"]) for row in summary["ppo_rates"]}
        per_seed[name] = {seed: ppo[seed] - bc[seed] for seed in ppo if seed in bc}
    shared = sorted(set(per_seed["C-line-1"]) & set(per_seed["C-line-3"]))
    diffs = [
        {"seed": seed, "difference": per_seed["C-line-1"][seed] - per_seed["C-line-3"][seed]}
        for seed in shared
    ]
    gap_ready = complete and len(diffs) == 16 and set(shared) == set(SEEDS)
    gap = label_block(versus_zero(diffs) if diffs else {"n": 0, "mean": None, "low": None, "high": None, "p": None}, gap_ready)
    return {"lines": lines, "gap": gap, "complete": complete}


def main() -> None:
    check_verdict()
    if (OUT / "lock.json").is_file():
        raise SystemExit("recheck lock already exists")
    torch.set_num_threads(1)
    schema = schema_v3()
    if int(schema_from_node(REPO, SCHEMA_VERSION)["version"]) != 3:
        raise SystemExit("schema is not v3")
    identity = engine_identity()
    weights = weight_lock()
    program = git_sha()
    lock = {
        "locked_before_games": True,
        "locked_at": taipei_now(),
        "program_sha": program,
        "eval_program_sha": program,
        "eval_program_path": "training/gym-maskable/python/eval_phase2_round5_recheck.py",
        "schema_version": 3,
        "opponent": "official-v2",
        "actor": "deterministic",
        "seeds": [SEEDS[0], SEEDS[-1]],
        "n_seeds": 16,
        "cells": 4,
        "planned_games": 256,
        "budget_s": BUDGET_S,
        "weights_updated": False,
        "weights": weights,
        **identity,
    }
    registered = registered_lines()
    for spec in specs():
        policy = load_policy(spec, schema, registered)
        env = make_env("entity", SCHEMA_VERSION)
        try:
            obs, _info = env.reset(options={
                "match_seed": CHECK_SEED, "seat": 0, "first": 0,
                "policy_seed": (CHECK_SEED ^ 0xA5A5A5A5) & 0xFFFFFFFF,
            })
            value_leaves_the_action(policy, obs, env.action_masks())
        finally:
            env.close()
            del policy
    program = git_sha()
    lock["program_sha"] = program
    lock["eval_program_sha"] = program
    lock["locked_at"] = taipei_now()
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / "lock.json").write_text(json.dumps(lock, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    games = []
    handle = (OUT / "games.jsonl").open("w", encoding="utf-8")
    started = time.perf_counter()
    started_at = taipei_now()
    stop_reason = "complete"
    fault_paths = []
    try:
        for spec in specs():
            policy = load_policy(spec, schema, registered)
            try:
                for seed in SEEDS:
                    if time.perf_counter() - started >= BUDGET_S:
                        stop_reason = "wall_clock"
                        break
                    before = diagnostic_names()
                    outcome = play(tasks_for(spec, [seed]), policy, "entity", SCHEMA_VERSION)
                    rows = outcome["games"]
                    for row in rows:
                        row["stage"] = spec["stage"]
                        row["schema_version"] = 3
                        handle.write(json.dumps(row, ensure_ascii=False) + "\n")
                        handle.flush()
                    games.extend(rows)
                    fresh = save_new_diagnostics(before)
                    fault_paths.extend(fresh)
                    failed = [row for row in rows if row["reason"] != "normal"]
                    if failed or fresh:
                        stop_reason = failed[0]["reason"] if failed else "fault"
                        break
                if stop_reason != "complete":
                    break
            finally:
                del policy
    finally:
        handle.close()
    finished_at = taipei_now()
    wall_min = round((time.perf_counter() - started) / 60, 2)
    normal = sum(row["reason"] == "normal" for row in games)
    status = "完成" if stop_reason == "complete" and len(games) == 256 and normal == 256 else "未完成"
    analyzed = analyze(games)
    result = {
        "started": started_at,
        "finished": finished_at,
        "wall_min": wall_min,
        "completed_games": len(games),
        "normal_games": normal,
        "stop_reason": stop_reason,
        "status": status,
        "fault_snapshots": fault_paths,
        "weights_updated": False,
        "hypothesis_declared": False,
        "round5_conclusion_changed": False,
        **analyzed,
    }
    (OUT / "result.json").write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    write_report(lock, result)
    print(json.dumps({
        "status": status,
        "games": len(games),
        "normal": normal,
        "wall_min": wall_min,
        "stop_reason": stop_reason,
        "labels": {
            "C-line-1": analyzed["lines"]["C-line-1"]["label"],
            "C-line-3": analyzed["lines"]["C-line-3"]["label"],
            "gap": analyzed["gap"]["label"],
        },
    }, ensure_ascii=False), flush=True)


if __name__ == "__main__":
    main()

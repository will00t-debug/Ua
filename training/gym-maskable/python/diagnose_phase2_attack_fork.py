"""Replay the recorded attack-versus-next positions and fork once.

Each fork copies the engine and the bridge, then plays the recorded BC attack
on one branch and the recorded PPO next on the other. After that action, both
branches use the frozen C-line-3 PPO endpoint. The branches are not written
back into the replay. This is a description of those dependent cases, not a
strength result.
"""

from __future__ import annotations

import json
import os
import shutil
import subprocess
import sys
import time
from collections import Counter
from pathlib import Path

PYTHON = Path(__file__).resolve().parent
REPO_ROOT = PYTHON.parents[2]
os.environ["PYTHONPATH"] = str(PYTHON) + os.pathsep + os.environ.get("PYTHONPATH", "")
sys.path.insert(0, str(PYTHON))
os.chdir(REPO_ROOT)

import torch

from diagnose_phase2_attack_score import parse_candidates, score_one
from eval_phase2_round5 import load_policy, schema_v3
from eval_phase2_round5_recheck import weight_lock
from eval_phase2_strength import act_one, git_sha, make_env, reset_options, taipei_now
from gym_union_arena.env import TrainingAbort
from train_phase2_round5 import SCHEMA_VERSION

OUT = REPO_ROOT / "training" / "gym-maskable" / "runs" / "phase2-round5-attack-fork"
SOURCE = REPO_ROOT / "training" / "gym-maskable" / "runs" / "phase2-round5-attack-score" / "decisions.jsonl"
PARENT = "33f0f299498ed4929e0ef69040eb8f192e63a598"
BUDGET_S = 10 * 60
PROBE_SEED = 580047
EXPECTED = 31


class ForkStop(RuntimeError):
    def __init__(self, reason: str):
        super().__init__(reason)
        self.reason = reason


def git_blob(commit: str, path: str) -> str:
    return subprocess.check_output(
        ["git", "rev-parse", f"{commit}:{path}"], cwd=REPO_ROOT, text=True,
    ).strip()


def file_hash(path: str) -> str:
    return subprocess.check_output(
        ["git", "hash-object", str(REPO_ROOT / path)], cwd=REPO_ROOT, text=True,
    ).strip()


def engine_lock() -> dict:
    engine = "dist/universal-v2/engine.mjs"
    bridge = "training/gym-maskable/session.mjs"
    current_engine = file_hash(engine)
    parent_engine = git_blob(PARENT, engine)
    if current_engine != parent_engine:
        raise SystemExit("the resolution engine differs from the recorded attack-score run")
    current_bridge = file_hash(bridge)
    if current_bridge == git_blob(PARENT, bridge):
        raise SystemExit("the bridge has no diagnostic capture")
    text = (REPO_ROOT / bridge).read_text(encoding="utf-8")
    if "front-rest-lock-any-zone" not in text or "capture()" not in text or "restore(snapshot)" not in text:
        raise SystemExit("the bridge does not keep the rest-lock behavior and the capture")
    version = subprocess.check_output(
        ["node", "--input-type=module", "-e",
         "import {UNIVERSAL_V2_VERSION} from './dist/universal-v2/engine.mjs';"
         "process.stdout.write(UNIVERSAL_V2_VERSION);"],
        cwd=REPO_ROOT, text=True,
    ).strip()
    if version != "ua-v2.0":
        raise SystemExit(f"engine version string is {version}")
    return {
        "engine_version": version,
        "engine_behavior": "front-rest-lock-any-zone",
        "engine_sha": current_engine,
        "bridge_sha": current_bridge,
        "parent_program_sha": PARENT,
        "resolution_engine_unchanged": True,
    }


def load_rows() -> list[dict]:
    if not SOURCE.is_file():
        raise SystemExit("recorded attack-score decisions are missing")
    return [json.loads(line) for line in SOURCE.read_text(encoding="utf-8").splitlines() if line.strip()]


def game_key(row: dict) -> tuple:
    return (row["driver"], int(row["seed"]), int(row["seat"]), int(row["first"]))


def select_cases(rows: list[dict]) -> list[dict]:
    cases = [
        row for row in rows
        if row["models"]["C-line-3-bc"]["choice_type"] == "attack"
        and row["models"]["C-line-3-ppo"]["choice_type"] == "next"
    ]
    if len(cases) != EXPECTED:
        raise SystemExit(f"expected {EXPECTED} recorded forks, found {len(cases)}")
    return cases


def rows_for(rows: list[dict], key: tuple) -> list[dict]:
    found = [row for row in rows if game_key(row) == key]
    found.sort(key=lambda row: int(row["decision_index"]))
    for index, row in enumerate(found):
        if int(row["decision_index"]) != index:
            raise SystemExit("a recorded game has a gap in its decision index")
    return found


def visible_source(row: dict) -> dict:
    seat = int(row["seat"])
    first = int(row["first"])
    return {
        "driver": row["driver"],
        "seed": int(row["seed"]),
        "seat": seat,
        "first": first,
        "learner_turn": "先手" if seat == first else "後手",
        "decision_index": int(row["decision_index"]),
        "phase": row.get("phase") or "",
        "turn": row.get("turn"),
        "legal_count": int(row["legal_count"]),
    }


def outcome_of(info: dict) -> dict:
    reason = info.get("end_reason") or "unfinished"
    winner = info.get("winner")
    normal = reason == "normal" and winner in (0, 1)
    return {
        "status": "normal" if normal else "incomplete",
        "end_reason": reason,
        "winner": int(winner) if winner in (0, 1) else None,
        "steps": info.get("steps"),
        "after_digest": info.get("after_digest"),
        "final_digest": info.get("digest"),
    }


def unfinished(reason: str, steps=None) -> dict:
    return {
        "status": "incomplete",
        "end_reason": reason,
        "winner": None,
        "steps": steps,
        "after_digest": None,
        "final_digest": None,
    }


def play_branch(env, policy, snapshot: dict, action: int, deadline: float) -> dict:
    if time.perf_counter() >= deadline:
        return unfinished("wall_clock")
    _obs, info = env.restore(snapshot)
    echo = info.get("echo") or {}
    if echo.get("positionDigest") != snapshot.get("positionDigest") or echo.get("bridgeSha") != snapshot.get("bridgeSha"):
        raise ForkStop("bridge_mismatch")
    if echo.get("policyRng") != snapshot.get("policyRng") or echo.get("steps") != snapshot.get("steps"):
        raise ForkStop("bridge_mismatch")
    if echo.get("historyCount") != len(snapshot.get("history") or []):
        raise ForkStop("bridge_mismatch")
    mask = env.action_masks()
    if not bool(mask[int(action)]):
        raise ForkStop("illegal_branch_action")
    try:
        obs, _reward, terminated, truncated, info = env.step(int(action))
        after = info.get("digest")
        while not terminated and not truncated:
            if time.perf_counter() >= deadline:
                row = unfinished("wall_clock", info.get("steps"))
                row["after_digest"] = after
                return row
            mask = env.action_masks()
            if not bool(mask.any()):
                raise ForkStop("empty_mask")
            chosen = act_one(policy, obs, mask)
            obs, _reward, terminated, truncated, info = env.step(chosen)
    except TrainingAbort as error:
        target = OUT / "fault-snapshot.json"
        if Path(error.path).is_file():
            shutil.copy2(error.path, target)
        raise ForkStop("fault") from error
    row = outcome_of(info)
    row["after_digest"] = after
    return row


def continuations_match(left: dict, right: dict) -> bool:
    fields = ("status", "end_reason", "winner", "steps", "after_digest", "final_digest")
    return all(left.get(field) == right.get(field) for field in fields) and left.get("end_reason") != "wall_clock"


def label_pair(attack: dict, nxt: dict, seat: int) -> str:
    if attack.get("status") != "normal" or nxt.get("status") != "normal":
        return "未完成"
    if attack.get("winner") == nxt.get("winner"):
        return "相同"
    if attack.get("winner") == seat:
        return "攻擊較好"
    if nxt.get("winner") == seat:
        return "next 較好"
    return "未完成"


def learner_text(branch: dict, seat: int) -> str:
    if branch.get("status") != "normal":
        return f"未完成（{branch.get('end_reason') or '未記錄'}）"
    if branch.get("winner") == seat:
        return "學習者勝"
    return "學習者負"


def confirm_position(policies, obs, mask, schema, row: dict) -> None:
    if int(mask.sum()) != int(row["legal_count"]):
        raise ForkStop("replay_diverged")
    candidates = parse_candidates(obs, mask, schema)
    kinds = {index: kind for index, kind in candidates}
    attack = int(row["models"]["C-line-3-bc"]["choice"])
    nxt = int(row["models"]["C-line-3-ppo"]["choice"])
    if kinds.get(attack) != "attack" or kinds.get(nxt) != "next":
        raise ForkStop("replay_diverged")
    bc = score_one(policies["C-line-3-bc"], obs, mask, candidates)
    ppo = score_one(policies["C-line-3-ppo"], obs, mask, candidates)
    if bc["choice"] != attack or bc["choice_type"] != "attack":
        raise ForkStop("score_mismatch")
    if ppo["choice"] != nxt or ppo["choice_type"] != "next":
        raise ForkStop("score_mismatch")


def public_branch(branch: dict) -> dict:
    return {
        "status": branch.get("status"),
        "end_reason": branch.get("end_reason"),
        "winner": branch.get("winner"),
        "steps": branch.get("steps"),
    }


def write_report(lock: dict, result: dict) -> None:
    cases = result["cases"]
    counts = Counter(row["label"] for row in cases)
    groups = []
    for row in cases:
        key = (row["driver"], row["seed"], row["seat"], row["first"])
        if not groups or groups[-1]["key"] != key:
            groups.append({"key": key, "rows": [row]})
        else:
            groups[-1]["rows"].append(row)
    lines = []
    for group in groups:
        driver, seed, seat, first = group["key"]
        turn = "學習者先手" if seat == first else "學習者後手"
        lines.append(f"### {driver}，種子 {seed}，座位 {seat}，{turn}")
        lines.append("")
        lines.append("| 決策 | 階段 | 攻擊分支 | next 分支 | 判定 |")
        lines.append("| ---: | --- | --- | --- | --- |")
        for row in group["rows"]:
            lines.append(
                f"| {row['decision_index']} | {row['phase'] or '未記錄'} | "
                f"{learner_text(row['attack'], seat)} | {learner_text(row['next'], seat)} | {row['label']} |"
            )
        lines.append("")
    if not lines:
        lines.append("沒有完成配對。")
        lines.append("")
    check = result.get("consistency") or {}
    if check.get("matched") is True:
        check_text = (
            f"第一個案例在複製後執行同一個攻擊動作兩次，終局都是 {check.get('end_reason')}，"
            f"勝負與步數一致。這次確認沒有計入 62 條分支。"
        )
    elif check.get("matched") is False:
        check_text = "相同狀態與相同動作的兩次續打不一致。配對沒有繼續。"
    else:
        check_text = "相同狀態的續打確認沒有完成。"
    text = f"""# 攻擊與 next 的離線配對

這些案例都來自已記錄的決策：C-line-3 BC 的確定性選擇是 attack，C-line-3 PPO 的確定性選擇是 next。沒有依續打結果挑選。案例前後相依，只作描述，不當成獨立樣本，也不宣告整體棋力提升。第五輪與重驗的棋力判定維持不變。

## 版本鎖

| 項目 | 值 |
| --- | --- |
| 程式 SHA | `{lock['program_sha']}` |
| 引擎版本 | `{lock['engine_version']}` |
| 行為註記 | `{lock['engine_behavior']}` |
| 結算引擎 | 與 `{lock['parent_program_sha'][:12]}` 相同 |
| 續打學習者 | C-line-3 PPO 32768，確定性動作 |
| 對手 | official-v2 |
| 預算 | 最多 31 對、62 條分支，或 10 分鐘 |

複製會保留引擎局面、可見歷史、步數、引擎亂數與橋接亂數。兩條分支只在第一個動作不同。分支結果不寫回重播。

| 模型 | sha256 |
| --- | --- |
| C-line-3 BC | `{lock['weights']['C-line-3']['bc_sha256']}` |
| C-line-3 32768 | `{lock['weights']['C-line-3']['ppo_sha256']}` |

## 完成狀況

開始 {result['started']}，結束 {result['finished']}。牆鐘 {result['wall_min']} 分鐘。已跑配對 {result['recorded_pairs']}／31，其中兩條分支都正常終局 {result['completed_pairs']}。停止原因：{result['stop_text']}。資料狀態：{result['status']}。

{check_text}

| 判定 | 案例數 |
| --- | ---: |
| 攻擊分支較好 | {counts.get('攻擊較好', 0)} |
| next 分支較好 | {counts.get('next 較好', 0)} |
| 兩者結果相同 | {counts.get('相同', 0)} |
| 未完成 | {counts.get('未完成', 0)} |

未完成包含截斷、牆鐘停止與沒有正常勝負的分支。那些結果不算勝敗。

## 逐案結果

{chr(10).join(lines)}
完整引擎與橋接狀態存在這個診斷目錄的快照裡。這份報告只列來源對局、階段與可見勝負。
"""
    (OUT / "REPORT.md").write_text(text, encoding="utf-8")


def load_policies(schema) -> dict:
    from eval_phase2_round5_recheck import specs
    from eval_phase2_strength import registered_lines
    registered = registered_lines()
    by_id = {row["id"]: row for row in specs()}
    policies = {}
    for name in ("C-line-3-bc", "C-line-3-ppo"):
        policies[name] = load_policy(by_id[name], schema, registered)
        policies[name].set_training_mode(False)
    return policies


def preflight(policies) -> None:
    env = make_env("entity", SCHEMA_VERSION)
    other = make_env("entity", SCHEMA_VERSION)
    try:
        obs, _info = env.reset(options=reset_options(PROBE_SEED, 0, 0))
        mask = env.action_masks()
        opening = int(mask.nonzero()[0][0])
        obs, _reward, terminated, truncated, info = env.step(opening)
        if terminated or truncated:
            raise SystemExit("probe ended before the capture check")
        first = env.capture()
        second = env.capture()
        if first["positionDigest"] != second["positionDigest"] or first["bridgeSha"] != second["bridgeSha"]:
            raise SystemExit("two captures of one position differ")
        action = int(env.action_masks().nonzero()[0][0])
        left = play_branch(env, policies["C-line-3-ppo"], first, action, time.perf_counter() + 90)
        right = play_branch(other, policies["C-line-3-ppo"], first, action, time.perf_counter() + 90)
        if not continuations_match(left, right):
            raise SystemExit("the probe continuation was not repeatable")
        if left["end_reason"] == "wall_clock":
            raise SystemExit("the probe continuation did not finish")
    finally:
        env.close()
        other.close()


def replay(rows, cases, policies, schema, deadline: float) -> tuple[list[dict], dict, str]:
    order = []
    grouped = {}
    for row in cases:
        key = game_key(row)
        if key not in grouped:
            grouped[key] = []
            order.append(key)
        grouped[key].append(row)
    replay_env = make_env("entity", SCHEMA_VERSION)
    fork_env = make_env("entity", SCHEMA_VERSION)
    done = []
    consistency = {"matched": None}
    checked = None
    stop = "complete"
    try:
        for key in order:
            if time.perf_counter() >= deadline:
                stop = "wall_clock"
                break
            targets = {int(row["decision_index"]): row for row in grouped[key]}
            last = max(targets)
            game = rows_for(rows, key)
            obs, info = replay_env.reset(options=reset_options(key[1], key[2], key[3]))
            for row in game:
                if int(row["decision_index"]) > last:
                    break
                if time.perf_counter() >= deadline:
                    stop = "wall_clock"
                    break
                if info.get("phase") != row.get("phase") or info.get("turn") != row.get("turn"):
                    raise ForkStop("replay_diverged")
                if int(info.get("legal_count") or -1) != int(row["legal_count"]):
                    raise ForkStop("replay_diverged")
                mask = replay_env.action_masks()
                if not bool(mask[int(row["driver_choice"])]):
                    raise ForkStop("replay_diverged")
                if int(row["decision_index"]) in targets:
                    confirm_position(policies, obs, mask, schema, row)
                    snapshot = replay_env.capture()
                    again = replay_env.capture()
                    if snapshot["positionDigest"] != again["positionDigest"] or snapshot["bridgeSha"] != again["bridgeSha"]:
                        raise ForkStop("bridge_mismatch")
                    attack_action = int(row["models"]["C-line-3-bc"]["choice"])
                    next_action = int(row["models"]["C-line-3-ppo"]["choice"])
                    if checked is None:
                        left = play_branch(fork_env, policies["C-line-3-ppo"], snapshot, attack_action, deadline)
                        right = play_branch(fork_env, policies["C-line-3-ppo"], snapshot, attack_action, deadline)
                        checked = left
                        consistency = {
                            "matched": continuations_match(left, right),
                            "end_reason": left.get("end_reason"),
                            "steps": left.get("steps"),
                            "winner": left.get("winner"),
                        }
                        if not consistency["matched"]:
                            raise ForkStop("continuation_mismatch" if left.get("end_reason") != "wall_clock" else "wall_clock")
                    if time.perf_counter() >= deadline:
                        stop = "wall_clock"
                        break
                    attack = play_branch(fork_env, policies["C-line-3-ppo"], snapshot, attack_action, deadline)
                    if checked is not None and not done and not continuations_match(attack, checked):
                        if attack.get("end_reason") == "wall_clock":
                            done.append(make_case(row, attack, unfinished("wall_clock"), snapshot))
                            stop = "wall_clock"
                            break
                        raise ForkStop("continuation_mismatch")
                    if attack.get("end_reason") == "wall_clock" or time.perf_counter() >= deadline:
                        done.append(make_case(row, attack, unfinished("wall_clock"), snapshot))
                        stop = "wall_clock"
                        break
                    nxt = play_branch(fork_env, policies["C-line-3-ppo"], snapshot, next_action, deadline)
                    done.append(make_case(row, attack, nxt, snapshot))
                    if nxt.get("end_reason") == "wall_clock":
                        stop = "wall_clock"
                        break
                if int(row["decision_index"]) == last:
                    break
                try:
                    obs, _reward, terminated, truncated, info = replay_env.step(int(row["driver_choice"]))
                except TrainingAbort as error:
                    target = OUT / "fault-snapshot.json"
                    if Path(error.path).is_file():
                        shutil.copy2(error.path, target)
                    raise ForkStop("fault") from error
                if (terminated or truncated) and int(row["decision_index"]) < last:
                    raise ForkStop("replay_diverged")
            if stop != "complete":
                break
    except ForkStop as error:
        stop = error.reason
    finally:
        replay_env.close()
        fork_env.close()
    return done, consistency, stop


def make_case(row: dict, attack: dict, nxt: dict, snapshot: dict) -> dict:
    source = visible_source(row)
    seat = source["seat"]
    label = label_pair(attack, nxt, seat)
    case = {
        **source,
        "attack_index": int(row["models"]["C-line-3-bc"]["choice"]),
        "next_index": int(row["models"]["C-line-3-ppo"]["choice"]),
        "attack": public_branch(attack),
        "next": public_branch(nxt),
        "label": label,
    }
    case["_snapshot"] = snapshot
    return case


def main() -> None:
    if (OUT / "lock.json").is_file():
        raise SystemExit("attack-fork lock already exists")
    torch.set_num_threads(1)
    schema = schema_v3()
    policies = load_policies(schema)
    preflight(policies)
    identity = engine_lock()
    weights = weight_lock()
    program = git_sha()
    lock = {
        "locked_before_forks": True,
        "locked_at": taipei_now(),
        "program_sha": program,
        "schema_version": 3,
        "opponent": "official-v2",
        "continuation_actor": "C-line-3-ppo",
        "continuation_mode": "deterministic",
        "selection": "recorded C-line-3 BC attack and C-line-3 PPO next",
        "expected_cases": EXPECTED,
        "max_pairs": EXPECTED,
        "max_branches": EXPECTED * 2,
        "budget_s": BUDGET_S,
        "weights_updated": False,
        "branches_reenter_replay": False,
        "weights": weights,
        **identity,
    }
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / "lock.json").write_text(json.dumps(lock, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    rows = load_rows()
    cases = select_cases(rows)
    started = time.perf_counter()
    started_at = taipei_now()
    done, consistency, stop = replay(rows, cases, policies, schema, started + BUDGET_S)
    finished_at = taipei_now()
    wall_min = round((time.perf_counter() - started) / 60, 2)
    snap_dir = OUT / "snapshots"
    snap_dir.mkdir(parents=True, exist_ok=True)
    public_cases = []
    for index, case in enumerate(done, start=1):
        snapshot = case.pop("_snapshot", None)
        if snapshot is not None:
            payload = {"source": {key: value for key, value in case.items() if key != "position_digest"}, "snapshot": snapshot}
            (snap_dir / f"case-{index:02d}.json").write_text(
                json.dumps(payload, ensure_ascii=False), encoding="utf-8",
            )
        public_cases.append(case)
    completed = sum(1 for case in public_cases if case["attack"]["status"] == "normal" and case["next"]["status"] == "normal")
    status = "完成" if stop == "complete" and len(public_cases) == EXPECTED else "未完成"
    stop_text = {
        "complete": "31 對完成",
        "wall_clock": "牆鐘 10 分鐘",
        "fault": "故障",
        "replay_diverged": "重播與紀錄不一致",
        "score_mismatch": "凍結模型的選擇與紀錄不一致",
        "bridge_mismatch": "複製後的橋接狀態不一致",
        "continuation_mismatch": "相同動作的兩次續打不一致",
        "illegal_branch_action": "分支動作不在合法遮罩裡",
        "empty_mask": "沒有合法動作",
    }.get(stop, stop)
    result = {
        "started": started_at,
        "finished": finished_at,
        "wall_min": wall_min,
        "completed_pairs": completed,
        "recorded_pairs": len(public_cases),
        "stop_reason": stop,
        "stop_text": stop_text,
        "status": status,
        "consistency": {key: value for key, value in consistency.items() if key in ("matched", "end_reason", "steps", "winner")},
        "cases": public_cases,
        "weights_updated": False,
    }
    (OUT / "cases.json").write_text(json.dumps(public_cases, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    (OUT / "result.json").write_text(
        json.dumps({key: value for key, value in result.items() if key != "cases"}, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    write_report(lock, result)
    print(json.dumps({
        "status": status,
        "pairs": len(public_cases),
        "normal_pairs": completed,
        "wall_min": wall_min,
        "stop": stop,
        "counts": dict(Counter(row["label"] for row in public_cases)),
        "consistency": result["consistency"],
    }, ensure_ascii=False), flush=True)


if __name__ == "__main__":
    main()

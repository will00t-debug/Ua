"""Acceptance of the frozen retrain-1 endpoint against official-v2.

No training. The candidate, the v2 weights, the engine, the pack, and the
seed block are locked before the first scored game. The monotonic clock stops
a game that is already in progress; it does not only refuse to deal a new one.
"""

from __future__ import annotations

import json
import os
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path
from zoneinfo import ZoneInfo

PYTHON = Path(__file__).resolve().parent
REPO = PYTHON.parents[2]
os.environ["PYTHONPATH"] = str(PYTHON) + os.pathsep + os.environ.get("PYTHONPATH", "")
os.environ.setdefault("OMP_NUM_THREADS", "1")
sys.path.insert(0, str(PYTHON))
os.chdir(REPO)

from c1_v2_accept_decision import (  # noqa: E402
    CANDIDATE_PATH,
    CANDIDATE_SHA256,
    DEGREES,
    PACK_IDS,
    PACK_VERSION,
    REQUIRED_N,
    V2_PATH,
    V2_SHA256,
    WALL_S,
    choose_seeds,
    deadline_action,
    occupied,
    versus_half,
)
from eval_phase2_round5 import load_policy  # noqa: E402
from eval_phase2_strength import (  # noqa: E402
    WIDTH,
    GameCover,
    StepFault,
    act_one,
    make_env,
    opening_conflicts,
    record_game,
    registered_lines,
    reset_options,
    tasks_for,
    value_leaves_the_action,
)
from gym_union_arena.env import DIAGNOSTICS, FAULTS, TrainingAbort, diagnostic_names, save_round_diagnostics  # noqa: E402
from gym_union_arena.monitor import DecisionTally  # noqa: E402
from gym_union_arena.segment_journal import program_version  # noqa: E402
from train_phase2_c1_seeds import engine_lock, schema_v3  # noqa: E402
from train_phase2_round5 import SCHEMA_VERSION  # noqa: E402
from train_round2 import sha256  # noqa: E402

ORIGINAL = REPO / "training" / "gym-maskable" / "runs" / "phase2-c1-v2-accept"
REPEAT = REPO / "training" / "gym-maskable" / "runs" / "phase2-c1-v2-accept-662"
ROUND = ORIGINAL
LOCK = ROUND / "lock.json"
TZ = ZoneInfo("Asia/Taipei")
STOP_REASONS = set(FAULTS) | {"communication", "missing_digest"}
CANDIDATE = {
    "id": "retrain-1-ppo",
    "name": "retrain-1",
    "kind": "C",
    "line": 1,
    "stage": "ppo",
    "path": REPO / CANDIDATE_PATH,
}
MIRROR = {"id": "v2-mirror", "kind": "v2", "line": 0, "path": None}
PROGRAM_FILES = (
    "training/gym-maskable/python/eval_phase2_c1_v2_accept.py",
    "training/gym-maskable/python/c1_v2_accept_decision.py",
    "dist/universal-v2/engine.mjs",
    "training/gym-maskable/session.mjs",
    "training/white-sword-nn/constants.mjs",
    "dist/universal-v2/white-sword-ai/constants.mjs",
    "training/gym-maskable/entity.mjs",
    "training/gym-maskable/encode.mjs",
    V2_PATH,
    CANDIDATE_PATH,
)


def stamp() -> dict:
    utc = datetime.now(timezone.utc).replace(microsecond=0)
    taipei = utc.astimezone(TZ)
    return {
        "utc": utc.isoformat(),
        "taipei": taipei.strftime("%Y-%m-%d %H:%M:%S 台北時間"),
    }


def write_json(path: Path, payload) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def round4(value):
    if value is None:
        return None
    return round(float(value), 4)


def round6(value):
    if value is None:
        return None
    return round(float(value), 6)


def pack_identity(env) -> dict:
    snapshot = env.capture()
    match = snapshot.get("match") or {}
    found = {
        "packVersion": match.get("packVersion"),
        "packIds": match.get("packIds"),
        "packVersions": match.get("packVersions"),
        "engine_version": match.get("version"),
    }
    if found["packVersion"] != PACK_VERSION or list(found["packIds"] or []) != list(PACK_IDS):
        raise SystemExit(f"pack identity changed: {found}")
    if found["packVersions"] != [PACK_VERSION, PACK_VERSION]:
        raise SystemExit(f"pack versions changed: {found}")
    return found


def rates_for(rows: list[dict], seeds) -> list[dict] | None:
    grouped = {}
    for row in rows:
        grouped.setdefault(int(row["seed"]), []).append(row)
    if set(grouped) != set(seeds):
        return None
    rates = []
    for seed in seeds:
        group = grouped[seed]
        if len(group) != 4 or any(row.get("reason") != "normal" for row in group):
            return None
        wins = sum(float(row.get("reward") or 0) > 0 for row in group)
        rates.append({"seed": int(seed), "wins": wins, "games": 4, "rate": wins / 4})
    return rates


def recompute(games: list[dict], seeds) -> dict:
    rows = [row for row in games if row.get("model") == "retrain-1-ppo"]
    rates = rates_for(rows, seeds)
    if rates is None:
        return versus_half([])
    summary = versus_half([row["rate"] for row in rates])
    summary["rates"] = rates
    summary["wins"] = sum(row["wins"] for row in rates)
    summary["games"] = sum(row["games"] for row in rates)
    return summary


def mirror_summary(games: list[dict]) -> dict:
    rows = [row for row in games if row.get("model") == "v2-mirror"]
    normal = [row for row in rows if row.get("reason") == "normal"]
    payload = {"games": len(rows), "normal": len(normal), "complete": len(normal) == 256 and len(rows) == 256}
    if normal:
        wins = sum(float(row.get("reward") or 0) > 0 for row in normal)
        payload["wins"] = wins
        payload["rate"] = wins / len(normal) if payload["complete"] else None
    return payload


def abort_record(task, reason: str, info, steps: int, digest) -> dict:
    return record_game(
        task, reason, None, info or {}, DecisionTally(), GameCover(), steps, digest, [], [],
    )


def bounded_play(tasks, policy, deadline: float, on_game) -> dict:
    """Play until the monotonic deadline, including games that have already started."""
    envs = [make_env("entity", SCHEMA_VERSION) for _ in range(WIDTH)]
    results = []
    pending = list(tasks)
    active = [None] * WIDTH
    stopped = None
    snapshot = None

    def keep_snapshot(path, reason) -> None:
        nonlocal snapshot
        if snapshot is None and path and (reason in STOP_REASONS or reason == "deadline"):
            snapshot = path

    try:
        while pending or any(item is not None for item in active):
            now = time.perf_counter()
            action = deadline_action(now, deadline, any(item is not None for item in active))
            if action != "continue":
                for slot, item in enumerate(active):
                    if item is None:
                        continue
                    row = abort_record(item["task"], "deadline", item["info"], item["steps"], item["digest"])
                    results.append(row)
                    on_game(row)
                    active[slot] = None
                pending.clear()
                stopped = "deadline"
                break
            remaining = deadline - time.perf_counter()
            for env in envs:
                env.timeout_s = min(180.0, remaining)
            for slot in range(WIDTH):
                if active[slot] is not None or not pending:
                    continue
                if deadline_action(time.perf_counter(), deadline, False) != "continue":
                    stopped = "deadline"
                    pending.clear()
                    break
                task = pending.pop(0)
                try:
                    obs, info = envs[slot].reset(options=reset_options(task["seed"], task["seat"], task["first"]))
                except TrainingAbort as error:
                    reason = "deadline" if time.perf_counter() >= deadline else (error.reason or "communication")
                    keep_snapshot(getattr(error, "path", None), reason)
                    row = abort_record(task, reason, {"error": str(error)}, 0, None)
                    results.append(row)
                    on_game(row)
                    if reason == "deadline" or reason in STOP_REASONS:
                        stopped = reason
                        pending.clear()
                    envs[slot].close()
                    envs[slot] = make_env("entity", SCHEMA_VERSION)
                    continue
                digest = (info or {}).get("digest")
                if not digest:
                    row = abort_record(task, "missing_digest", info, 0, None)
                    results.append(row)
                    on_game(row)
                    stopped = "missing_digest"
                    pending.clear()
                    continue
                active[slot] = {
                    "task": task, "obs": obs, "info": info, "digest": digest, "steps": 0,
                }
            if stopped:
                for slot, item in enumerate(active):
                    if item is None:
                        continue
                    row = abort_record(item["task"], stopped, item["info"], item["steps"], item["digest"])
                    results.append(row)
                    on_game(row)
                    active[slot] = None
                break
            slots = [slot for slot, item in enumerate(active) if item is not None]
            if not slots:
                break
            actions = {}
            failed = {}
            for slot in slots:
                if deadline_action(time.perf_counter(), deadline, True) != "continue":
                    failed[slot] = "deadline"
                    continue
                envs[slot].timeout_s = min(180.0, deadline - time.perf_counter())
                item = active[slot]
                mask = envs[slot].action_masks()
                try:
                    if policy is None:
                        action = int(envs[slot].advise("official-v2"))
                        if not bool(mask[action]):
                            raise TrainingAbort("illegal", "mirror advice left the legal mask")
                    else:
                        action = act_one(policy, item["obs"], mask)
                    actions[slot] = action
                except (TrainingAbort, StepFault, RuntimeError) as error:
                    failed[slot] = "deadline" if time.perf_counter() >= deadline else (getattr(error, "reason", None) or "illegal")
                    keep_snapshot(getattr(error, "path", None), failed[slot])
            for slot, reason in failed.items():
                item = active[slot]
                row = abort_record(item["task"], reason, item["info"], item["steps"], item["digest"])
                results.append(row)
                on_game(row)
                active[slot] = None
                if reason in STOP_REASONS or reason == "deadline":
                    stopped = reason
            if stopped:
                pending.clear()
                for slot, item in enumerate(active):
                    if item is None:
                        continue
                    row = abort_record(item["task"], stopped, item["info"], item["steps"], item["digest"])
                    results.append(row)
                    on_game(row)
                    active[slot] = None
                break
            def step_slot(slot):
                item = active[slot]
                try:
                    if deadline_action(time.perf_counter(), deadline, True) != "continue":
                        return slot, False, None, "deadline", None
                    envs[slot].timeout_s = min(180.0, max(0.05, deadline - time.perf_counter()))
                    return slot, True, envs[slot].step(actions[slot]), None, None
                except TrainingAbort as error:
                    reason = "deadline" if time.perf_counter() >= deadline or error.reason == "deadline" else (error.reason or "communication")
                    return slot, False, None, reason, getattr(error, "path", None)
                except (StepFault, RuntimeError) as error:
                    reason = "deadline" if time.perf_counter() >= deadline else (getattr(error, "reason", None) or "communication")
                    return slot, False, None, reason, getattr(error, "path", None)

            stepped = {}
            if actions:
                with ThreadPoolExecutor(max_workers=len(actions)) as pool:
                    for slot, ok, outcome, reason, path in pool.map(step_slot, list(actions)):
                        stepped[slot] = (ok, outcome, reason, path)
            for slot, (ok, outcome, reason, path) in stepped.items():
                if not ok:
                    keep_snapshot(path, reason)
                item = active[slot]
                if not ok:
                    row = abort_record(item["task"], reason, item["info"], item["steps"], item["digest"])
                    results.append(row)
                    on_game(row)
                    active[slot] = None
                    if reason in STOP_REASONS or reason == "deadline":
                        stopped = reason
                    envs[slot].close()
                    envs[slot] = make_env("entity", SCHEMA_VERSION)
                    continue
                obs, reward, terminated, truncated, info = outcome
                item["steps"] += 1
                item["obs"] = obs
                item["info"] = info
                if not (terminated or truncated):
                    continue
                reason = info.get("end_reason") or ("truncated" if truncated else "normal")
                if reason == "normal" and info.get("winner") not in (0, 1):
                    reason = "unscored"
                row = record_game(
                    item["task"], reason, reward, info, DecisionTally(), GameCover(),
                    item["steps"], item["digest"], [], [],
                )
                results.append(row)
                on_game(row)
                active[slot] = None
                if reason != "normal":
                    stopped = reason
            if stopped:
                pending.clear()
                for slot, item in enumerate(active):
                    if item is None:
                        continue
                    row = abort_record(item["task"], stopped, item["info"], item["steps"], item["digest"])
                    results.append(row)
                    on_game(row)
                    active[slot] = None
                break
        return {"games": results, "stopped": stopped, "snapshot": snapshot}
    finally:
        for env in envs:
            env.close()


def write_report(document: dict) -> None:
    evaluation = document.get("evaluation") or {}
    clocks = evaluation.get("clocks") or {}
    summary = evaluation.get("summary") or {}
    lines = [
        "# retrain-1 對 official-v2",
        "",
        f"狀態：{document['status']}",
        "",
        "候選是看過前輪結果後選定的 retrain-1 32768 終點。這次不評 BC，也不評另外兩份 PPO 終點。主要判準只用這批新種子，不與 #659、#660 合併。",
        "表示層是 PR #662 修補後的編碼。#661 的未完成紀錄、原始對局與程式 SHA 沒有改寫，也沒有把那次的對局接進這次勝率。",
        "",
        "即使標示通過，也只支持這份候選在本次研究引擎、白劍鏡像條件下優於 official-v2。三次重訓仍是未定。這次不表示普遍訓練穩定或自主成長。",
        "",
        "## 鎖定",
        "",
        f"程式 `{document.get('program')}`。候選 `{CANDIDATE_SHA256}`。official-v2 `{V2_SHA256}`。",
        f"引擎 `{document.get('engine', {}).get('engine_version')}`，行為 `{document.get('engine', {}).get('engine_behavior')}`。schema v3。卡包 `{PACK_VERSION}`。",
        f"種子 {document.get('seed_note')}。候選 256 局，同一批種子的 v2 鏡像 256 局。自由度 {DEGREES}。單調時鐘上限 {WALL_S} 秒。",
        "",
        "通過只有一種：64 個種子的資料完整，而且未四捨五入的 95% 勝率區間下限嚴格高於 0.5。鏡像只檢查同一開局是否走得完，不加入候選勝率。",
        "",
        "## 時間",
        "",
        f"開始 {clocks.get('started', {}).get('utc')}（{clocks.get('started', {}).get('taipei')}）。",
        f"結束 {clocks.get('finished', {}).get('utc')}（{clocks.get('finished', {}).get('taipei')}）。",
        f"單調計時 {evaluation.get('monotonic_s')} 秒。",
    ]
    disagreement = evaluation.get("clock_disagreement_s")
    if disagreement is not None and abs(float(disagreement)) > 2:
        lines.append(f"牆鐘跨度與單調計時相差 {disagreement} 秒。兩個數都留下，沒有互相回推。")
    lines.extend(["", "## 候選對 v2", ""])
    if summary.get("label"):
        lines.append(
            f"平均勝率 {round4(summary.get('mean'))}，未四捨五入平均 {summary.get('mean')}，"
            f"95% 區間 [{summary.get('low')}, {summary.get('high')}]，"
            f"對 0.5 的雙側 p {summary.get('p')}，自由度 {summary.get('df')}，標示 {summary.get('label')}。"
        )
        lines.append(
            f"顯示用四位小數是平均 {round4(summary.get('mean'))}、區間 [{round4(summary.get('low'))}, {round4(summary.get('high'))}]、p {round6(summary.get('p'))}。判定用的是未四捨五入的下限。"
        )
    else:
        lines.append("沒有形成 64 個種子的完整勝率。")
    mirror = evaluation.get("mirror") or {}
    lines.extend([
        "",
        f"v2 鏡像 {mirror.get('games')} 局，正常終局 {mirror.get('normal')}，學習者座位勝場 {mirror.get('wins')}。這組數字不進入主要檢定。",
    ])
    if document.get("note"):
        lines.extend(["", document["note"]])
    (ROUND / "REPORT.md").write_text("\n".join(lines) + "\n", encoding="utf-8")


def finish(status: str, **payload) -> dict:
    document = {
        "status": status,
        "candidate": CANDIDATE_SHA256,
        "opponent": V2_SHA256,
        "scope": "retrain-1 endpoint versus official-v2; no new PPO training",
        **payload,
    }
    public = json.loads(json.dumps(document))
    evaluation = public.get("evaluation")
    if isinstance(evaluation, dict):
        summary = evaluation.get("summary")
        if isinstance(summary, dict):
            summary.pop("rates", None)
    write_json(ROUND / "result.json", public)
    write_report(document)
    print(status, flush=True)
    return document


def load_games() -> list[dict]:
    path = ROUND / "games.jsonl"
    if not path.is_file():
        return []
    return [json.loads(line) for line in path.read_text(encoding="utf-8").splitlines() if line.strip()]


def preserve_diagnostics(before: set[str], preferred: str | None = None) -> list[str]:
    """Copy filenames that appeared after `before`. A repeat leaves saved bytes alone.

    The #663 acceptance program stays dd4260a232a6b6fcd8557e27b6b34a7312680c00.
    This selector is a later repair and does not replace that recorded SHA.
    """
    saved = save_round_diagnostics(before, ROUND, preferred, DIAGNOSTICS)
    return list(saved["snapshots"])


def stop_for_fault(reason: str, before: set[str], preferred: str | None = None) -> None:
    """Save this round's snapshots. No new file means no historical stand-in."""
    save_round_diagnostics(before, ROUND, preferred, DIAGNOSTICS, reason)


def use_round(path: Path) -> None:
    """Point the writer at a new directory. The #661 directory stays closed."""
    global ROUND, LOCK
    if path.resolve() == ORIGINAL.resolve():
        raise SystemExit("the #661 directory stays closed")
    ROUND = path
    LOCK = path / "lock.json"


def main() -> None:
    if LOCK.is_file():
        raise SystemExit("acceptance lock exists; this evaluation will not be repeated or extended")
    ROUND.mkdir(parents=True, exist_ok=True)
    ranges, points = occupied()
    seeds, seed_reason = choose_seeds(ranges, points)
    try:
        if sha256(REPO / CANDIDATE_PATH) != CANDIDATE_SHA256:
            raise SystemExit("candidate hash changed")
        if sha256(REPO / V2_PATH) != V2_SHA256:
            raise SystemExit("official-v2 hash changed")
        identity = engine_lock()
        schema = schema_v3()
        if int(schema["version"]) != 3:
            raise SystemExit("schema is not v3")
        check = make_env("entity", SCHEMA_VERSION)
        try:
            obs, _info = check.reset(options=reset_options(1210000, 0, 0))
            pack = pack_identity(check)
            policy = load_policy(CANDIDATE, schema, registered_lines())
            policy.set_training_mode(False)
            value_leaves_the_action(policy, obs, check.action_masks())
            del policy
        finally:
            check.close()
    except (Exception, SystemExit) as error:
        finish(
            "未完成", program=program_version(REPO), engine={}, seeds=list(seeds),
            seed_note=f"{seeds[0]}–{seeds[-1]}（{seed_reason}）",
            evaluation={"clocks": {}, "monotonic_s": 0},
            note=f"開跑前的鎖定檢查沒有通過：{error}。沒有開打。",
        )
        return
    identity["program"] = program_version(REPO)
    program_files = {relative: sha256(REPO / relative) for relative in PROGRAM_FILES}
    started_clock = stamp()
    origin = time.perf_counter()
    deadline = origin + WALL_S
    lock = {
        "evaluation_started": True,
        "training": False,
        "program": identity["program"],
        "program_files": program_files,
        "engine": identity,
        "schema_version": SCHEMA_VERSION,
        "opponent": "official-v2",
        "opponent_sha256": V2_SHA256,
        "opponent_settings": {
            "mode": "blend", "hard_cap": 7, "scale": 6, "explore": 0, "deck": "white-sword",
        },
        "candidate": {"path": CANDIDATE_PATH, "sha256": CANDIDATE_SHA256},
        "actor": "deterministic legal action",
        "pack": pack,
        "eval_seeds": list(seeds),
        "seed_reason": seed_reason,
        "excluded_block": [1230000, 1230063],
        "inventory": {"ranges": len(ranges), "points": len(points)},
        "actor_check_seed": 1210000,
        "seats": [[0, 0], [0, 1], [1, 0], [1, 1]],
        "games": {"candidate": 256, "mirror": 256, "total": 512},
        "degrees_of_freedom": DEGREES,
        "wall_s": WALL_S,
        "clock": "monotonic",
        "criterion": "complete 64-seed data and unrounded 95% lower bound strictly above 0.5",
        "mirror": "process check only",
        "started": started_clock,
    }
    write_json(LOCK, lock)
    print(f"locked {seeds[0]}-{seeds[-1]} {seed_reason}", flush=True)
    handle = (ROUND / "games.jsonl").open("w", encoding="utf-8")
    before_names = diagnostic_names()
    fault = None
    fault_path = None
    played = []
    try:
        registered = registered_lines()
        for spec in (CANDIDATE, MIRROR):
            if deadline_action(time.perf_counter(), deadline, False) != "continue":
                fault = "deadline"
                break
            policy = None if spec.get("path") is None else load_policy(spec, schema, registered)
            if policy is not None:
                policy.set_training_mode(False)

            def on_game(row, model_id=spec["id"]):
                row["model"] = model_id
                row["schema_version"] = SCHEMA_VERSION
                handle.write(json.dumps(row, ensure_ascii=False) + "\n")
                handle.flush()

            print(f"start {spec['id']} elapsed {time.perf_counter() - origin:.1f}s", flush=True)
            outcome = bounded_play(tasks_for(spec, seeds), policy, deadline, on_game)
            del policy
            played.append(spec["id"])
            print(
                f"done {spec['id']} games {len(outcome['games'])} elapsed {time.perf_counter() - origin:.1f}s",
                flush=True,
            )
            if outcome["stopped"]:
                fault = outcome["stopped"]
                fault_path = outcome.get("snapshot") or fault_path
                if fault in STOP_REASONS:
                    stop_for_fault(fault, before_names, fault_path)
                break
            if len(outcome["games"]) != REQUIRED_N * 4:
                fault = "short"
                break
    except (Exception, SystemExit) as error:
        fault = getattr(error, "reason", None) or str(error) or error.__class__.__name__
        fault_path = getattr(error, "path", None) or fault_path
        stop_for_fault(str(fault), before_names, fault_path)
    finally:
        handle.close()
    if fault:
        save_round_diagnostics(before_names, ROUND, fault_path, DIAGNOSTICS, str(fault))
    games = load_games()
    finished_clock = stamp()
    monotonic_s = round(time.perf_counter() - origin, 1)
    wall_span = (
        datetime.fromisoformat(finished_clock["utc"]) - datetime.fromisoformat(started_clock["utc"])
    ).total_seconds()
    changed = [relative for relative, digest in program_files.items() if sha256(REPO / relative) != digest]
    if changed and fault is None:
        fault = "program changed during the run"
    conflicts = opening_conflicts(games) if games else None
    mirror = mirror_summary(games)
    summary = recompute(games, seeds)
    reloaded = recompute(load_games(), seeds)
    if summary.get("label") != reloaded.get("label") or summary.get("low") != reloaded.get("low"):
        fault = fault or "recompute mismatch"
    complete = (
        fault is None
        and len(games) == 512
        and played == ["retrain-1-ppo", "v2-mirror"]
        and all(row.get("reason") == "normal" for row in games)
        and conflicts == 0
        and summary.get("complete")
        and mirror.get("complete")
    )
    evaluation = {
        "games": len(games),
        "expected": 512,
        "played": played,
        "clocks": {"started": started_clock, "finished": finished_clock},
        "monotonic_s": monotonic_s,
        "clock_disagreement_s": round(wall_span - monotonic_s, 1),
        "opening_conflicts": conflicts,
        "mirror": mirror,
        "stopped": fault,
    }
    seed_note = f"{seeds[0]}–{seeds[-1]}（{seed_reason}）"
    if not complete:
        evaluation["summary"] = {"label": "未完成", "n": summary.get("n"), "complete": False}
        write_json(ROUND / "eval.json", evaluation)
        note = "驗收資料不完整。沒有補局、沒有延長、沒有更換種子。"
        if fault == "deadline":
            note = "單調時鐘到達 40 分鐘，包含當時正在進行的對局。沒有補局、沒有延長。"
        elif fault in STOP_REASONS:
            note = f"評估在故障「{fault}」停下，並留下當時的紀錄。沒有補局。"
        finish(
            "未完成", program=identity["program"], engine=identity, seeds=list(seeds),
            seed_note=seed_note, pack=pack, evaluation=evaluation, note=note,
        )
        return
    evaluation["summary"] = summary
    write_json(ROUND / "eval.json", evaluation)
    finish(
        summary["label"], program=identity["program"], engine=identity, seeds=list(seeds),
        seed_note=seed_note, pack=pack, evaluation=evaluation,
        note="標示只描述這份 retrain-1 終點在這 64 個種子、這次研究引擎與白劍鏡像條件下對 official-v2 的種子勝率。#659 與 #660 的未定結論沒有改寫，#661 仍是未完成。",
    )


if __name__ == "__main__":
    if "--repeat" in sys.argv:
        use_round(REPEAT)
    main()

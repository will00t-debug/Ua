"""Frozen check: continue-2 versus the retrain-1 start, both against official-v2.

No PPO update. continue-2 was selected after #668; that round's 未定 label stays.
The actor is the deterministic legal action. The mirror is a process check.
"""

from __future__ import annotations

import json
import subprocess
import time
from pathlib import Path

from continue2_v2_decision import (
    ACTOR_CHECK_SEED,
    CANDIDATE_SHA256,
    CLASSES,
    CONFIRM_RESULT_SHA256,
    CONTINUE_LOCK_SHA256,
    CONTINUE_RESULT_SHA256,
    COST_SEED,
    EVAL_SEEDS,
    FORMAL_GAMES,
    FORMAL_PER_CLASS,
    FORMAL_WALL_S,
    MANIFEST_SHA256,
    ONNX_SHA256,
    PROBE_WALL_S,
    REQUIRED_N,
    RETRAIN_LOCK_SHA256,
    RETRAIN_RESULT_SHA256,
    SELECTION,
    START_SHA256,
    ACCEPT_RESULT_SHA256,
    V2_SHA256,
    check_examples,
    conflicts,
    judge,
    occupied,
    paired_summary,
    probe_accepted,
)
from eval_phase2_round5 import load_policy
from eval_phase2_strength import (
    make_env,
    paired_rate_difference,
    play,
    reset_options,
    taipei_now,
    tasks_for,
    value_leaves_the_action,
)
from gym_union_arena.env import (
    DIAGNOSTICS,
    FAULTS,
    MISSING_SNAPSHOT,
    diagnostic_names,
    save_round_diagnostics,
)
from train_phase2_c1_seeds import REPO, engine_lock, schema_v3, write_json
from train_phase2_round5 import SCHEMA_VERSION
from train_round2 import sha256

SCHEDULED_PROGRAM = "cd2a6a300c764bde955553369a43191ec7632290"
ROUND = REPO / "training" / "gym-maskable" / "runs" / "phase2-c1-continue2-v2"
LOCK = ROUND / "lock.json"
START = REPO / "training/gym-maskable/runs/phase2-c1-retrain/retrain-1/step-32768.zip"
CANDIDATE = REPO / "training/gym-maskable/runs/phase2-c1-continue/continue-2/step-32768.zip"
ONNX = REPO / "training/gym-maskable/prototype/retrain1-32768.onnx"
MANIFEST = REPO / "training/gym-maskable/prototype/manifest.json"
V2_PATH = REPO / "training/white-sword-ai/weights/v2-capped.json"
FROZEN = {
    "start": (START, START_SHA256),
    "candidate": (CANDIDATE, CANDIDATE_SHA256),
    "onnx": (ONNX, ONNX_SHA256),
    "manifest": (MANIFEST, MANIFEST_SHA256),
    "v2": (V2_PATH, V2_SHA256),
    "confirm-result": (
        REPO / "training/gym-maskable/runs/phase2-c1-confirm/result.json",
        CONFIRM_RESULT_SHA256,
    ),
    "accept-result": (
        REPO / "training/gym-maskable/runs/phase2-c1-v2-accept-662/result.json",
        ACCEPT_RESULT_SHA256,
    ),
    "retrain-result": (
        REPO / "training/gym-maskable/runs/phase2-c1-retrain/result.json",
        RETRAIN_RESULT_SHA256,
    ),
    "retrain-lock": (
        REPO / "training/gym-maskable/runs/phase2-c1-retrain/lock.json",
        RETRAIN_LOCK_SHA256,
    ),
    "continue-result": (
        REPO / "training/gym-maskable/runs/phase2-c1-continue/result.json",
        CONTINUE_RESULT_SHA256,
    ),
    "continue-lock": (
        REPO / "training/gym-maskable/runs/phase2-c1-continue/lock.json",
        CONTINUE_LOCK_SHA256,
    ),
}
STOP_REASONS = set(FAULTS) | {"communication", "missing_digest", "unscored"}
SPECS = {
    "start": {"id": "start", "kind": "C", "line": 1, "path": START, "stage": "ppo"},
    "continue-2": {"id": "continue-2", "kind": "C", "line": 1, "path": CANDIDATE, "stage": "ppo"},
    "mirror": {"id": "mirror", "kind": "C", "line": 1, "path": None, "stage": "ppo"},
}


def frozen_drift() -> list[str]:
    found = []
    for name, (path, expected) in FROZEN.items():
        if not path.is_file() or sha256(path) != expected:
            found.append(name)
    confirm = json.loads(FROZEN["confirm-result"][0].read_text(encoding="utf-8"))
    accept = json.loads(FROZEN["accept-result"][0].read_text(encoding="utf-8"))
    previous = json.loads(FROZEN["continue-result"][0].read_text(encoding="utf-8"))
    if confirm.get("status") != "未定":
        found.append("confirm-status")
    if accept.get("status") != "通過":
        found.append("accept-status")
    if previous.get("status") != "未定":
        found.append("continue-status")
    return found


def execution_program(head: str) -> str:
    """The scheduled commit stays on record and is not the SHA that may run."""
    if head == SCHEDULED_PROGRAM:
        raise SystemExit("cd2a6a3 is the scheduled version and is not the execution version")
    return head


def require_execution_tree() -> str:
    status = subprocess.check_output(["git", "status", "--porcelain"], cwd=REPO, text=True)
    if status.strip():
        raise SystemExit("the work tree is dirty; the execution SHA is not locked")
    head = subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=REPO, text=True).strip()
    return execution_program(head)


def clocks(origin: float) -> dict:
    return {
        "monotonic_s": round(time.perf_counter() - origin, 3),
        "wall": taipei_now(),
        "unix_s": time.time(),
    }


def spec_tasks(name: str, seeds):
    return tasks_for(SPECS[name], seeds)


def play_named(name: str, policy, seeds, deadline, handle) -> dict:
    def on_game(row, model_id=name):
        row["model"] = model_id
        handle.write(json.dumps(row, ensure_ascii=False) + "\n")
        handle.flush()

    return play(
        spec_tasks(name, seeds), policy, "entity", SCHEMA_VERSION,
        deadline=deadline, on_game=on_game, stop_reasons=STOP_REASONS,
    )


def load_named(name: str, schema):
    if name == "mirror":
        return None
    policy = load_policy(SPECS[name], schema, {})
    policy.set_training_mode(False)
    return policy


def block_ok(outcome, expected: int) -> bool:
    games = outcome.get("games") or []
    return len(games) == expected and {row.get("reason") for row in games} == {"normal"}


def rates_for(rows: list[dict]):
    grouped = {}
    for row in rows:
        grouped.setdefault(int(row["seed"]), []).append(row)
    if set(grouped) != set(EVAL_SEEDS):
        return None
    rates = []
    for seed in EVAL_SEEDS:
        group = grouped[int(seed)]
        if len(group) != 4 or any(row.get("reason") != "normal" for row in group):
            return None
        wins = sum(float(row.get("reward") or 0) > 0 for row in group)
        rates.append({"seed": int(seed), "wins": wins, "games": 4, "rate": wins / 4})
    return rates


def preflight(program: str) -> dict:
    check_examples()
    drift = frozen_drift()
    if drift:
        raise SystemExit("frozen files changed before the run: " + ", ".join(drift))
    ranges, points = occupied(REPO / "training" / "gym-maskable" / "runs")
    found = conflicts(ranges, points)
    if found:
        raise SystemExit("locked seeds are already used: " + ", ".join(str(item) for item in found[:12]))
    identity = engine_lock()
    if identity["program"] != program:
        raise SystemExit("the engine lock recorded a different program SHA")
    schema = schema_v3()
    return {
        "program": program,
        "engine": identity,
        "schema": schema,
        "ranges": len(ranges),
        "points": len(points),
    }


def write_lock(ready: dict) -> None:
    if ready.get("program") == SCHEDULED_PROGRAM:
        raise SystemExit("cd2a6a3 is the scheduled version and is not the execution version")
    ROUND.mkdir(parents=True, exist_ok=True)
    write_json(LOCK, {
        "round": "phase2-c1-continue2-v2",
        "training": False,
        "evaluation_started": True,
        "scheduled_program": SCHEDULED_PROGRAM,
        "program": ready["program"],
        "engine": ready["engine"],
        "schema_version": 3,
        "opponent": "official-v2",
        "opponent_sha256": V2_SHA256,
        "actor": "deterministic legal action",
        "selection": SELECTION,
        "selected_after_round": 668,
        "start": {
            "path": "training/gym-maskable/runs/phase2-c1-retrain/retrain-1/step-32768.zip",
            "sha256": START_SHA256,
        },
        "candidate": {
            "path": "training/gym-maskable/runs/phase2-c1-continue/continue-2/step-32768.zip",
            "sha256": CANDIDATE_SHA256,
        },
        "onnx_sha256": ONNX_SHA256,
        "manifest_sha256": MANIFEST_SHA256,
        "eval_seeds": list(EVAL_SEEDS),
        "cost_seed": COST_SEED,
        "actor_check_seed": ACTOR_CHECK_SEED,
        "seats": [[0, 0], [0, 1], [1, 0], [1, 1]],
        "probe_games": 12,
        "formal_games": {"start": 256, "continue-2": 256, "mirror": 256, "total": FORMAL_GAMES},
        "probe_wall_s": PROBE_WALL_S,
        "formal_wall_s": FORMAL_WALL_S,
        "clock": "monotonic",
        "wall_clock": "recorded separately",
        "criterion": (
            "paired continue-2-minus-start win rate, df=63; "
            "pass only when the mean is positive, the unrounded 95% lower bound is above 0, and p<0.05"
        ),
        "holm": False,
        "mirror": "process check only",
        "inventory": {"ranges": ready["ranges"], "points": ready["points"]},
        "started": taipei_now(),
        "unix_start": time.time(),
    })


def actor_check(schema) -> None:
    if sha256(START) != START_SHA256 or sha256(CANDIDATE) != CANDIDATE_SHA256:
        raise RuntimeError("a weight hash changed before the actor check")
    env = make_env("entity", SCHEMA_VERSION)
    try:
        obs, _info = env.reset(options=reset_options(ACTOR_CHECK_SEED, 0, 0))
        mask = env.action_masks()
        for name in ("start", "continue-2"):
            policy = load_named(name, schema)
            value_leaves_the_action(policy, obs, mask)
            del policy
    finally:
        env.close()
    if sha256(START) != START_SHA256 or sha256(CANDIDATE) != CANDIDATE_SHA256:
        raise RuntimeError("loading a policy changed a weight file")


def snapshot_path(item, source: Path) -> Path | None:
    """A play() snapshot is a string. A bare filename belongs in the diagnostic directory."""
    if isinstance(item, Path):
        path = item
    elif isinstance(item, str) and item and item not in {"unrecorded", MISSING_SNAPSHOT}:
        path = Path(item)
    else:
        return None
    if not path.is_absolute():
        path = source / path.name
    return path


def preserve_fault(destination: Path, before, snapshots, reason: str, source: Path | None = None) -> dict:
    """Copy this round's new snapshots. An older file is not a substitute, and saving does not raise."""
    folder = DIAGNOSTICS if source is None else Path(source)
    names = set(before or ())
    preferred = None
    for item in snapshots or []:
        path = snapshot_path(item, folder)
        if path is None or not path.is_file() or path.name in names:
            continue
        preferred = str(path)
        break
    try:
        saved = save_round_diagnostics(names, destination, preferred, folder, reason)
    except Exception as error:
        destination.mkdir(parents=True, exist_ok=True)
        kept = []
        diag = destination / "diagnostics"
        if diag.is_dir():
            kept = sorted(path.name for path in diag.glob("*.json") if path.is_file())
        stopped = destination / "stopped.json"
        if not stopped.exists():
            payload = {
                "reason": reason,
                "snapshots": kept,
                "resumable": False,
                "error": str(error),
            }
            if not kept:
                payload["snapshot"] = MISSING_SNAPSHOT
            stopped.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        saved = {
            "snapshots": kept,
            "record": {"snapshot": kept[0] if len(kept) == 1 else MISSING_SNAPSHOT},
            "position": (destination / "fault-position.json").is_file(),
        }
    saved["status"] = "未完成"
    saved["snapshot"] = MISSING_SNAPSHOT if not saved.get("snapshots") else saved["record"].get("snapshot")
    return saved


def close_checked(kind: str, directory: Path, before, snapshots, fault, source: Path | None = None) -> dict:
    """Probe and formal eval share this stop. No fault leaves the diagnostic directory untouched."""
    if kind not in {"probe", "formal"}:
        raise ValueError(kind)
    if not fault:
        return {"status": None, "snapshots": [], "snapshot": None, "flow": kind}
    saved = preserve_fault(directory, before, snapshots, fault, source)
    saved["flow"] = kind
    return saved


def run_probe(schema) -> dict:
    directory = ROUND / "probe"
    directory.mkdir(parents=True)
    origin = time.perf_counter()
    started_at = taipei_now()
    unix_start = time.time()
    deadline = origin + PROBE_WALL_S
    before = diagnostic_names()
    handle = (directory / "games.jsonl").open("w", encoding="utf-8")
    class_seconds = {}
    class_games = {}
    fault = None
    snapshots = []
    preserved = {"status": None, "snapshots": [], "snapshot": None}
    try:
        for name in CLASSES:
            if time.perf_counter() >= deadline:
                fault = "probe-wall"
                break
            started = time.perf_counter()
            policy = load_named(name, schema)
            outcome = play_named(name, policy, [COST_SEED], deadline, handle)
            del policy
            class_seconds[name] = time.perf_counter() - started
            class_games[name] = len(outcome.get("games") or [])
            snapshots.extend(outcome.get("snapshots") or [])
            if not block_ok(outcome, 4):
                fault = "probe-short"
                break
    finally:
        handle.close()
        preserved = close_checked("probe", directory, before, snapshots, fault)
    elapsed = time.perf_counter() - origin
    accepted, projected = probe_accepted(
        elapsed, class_games, class_seconds, fault is None,
    )
    payload = {
        "games": sum(class_games.values()),
        "class_games": class_games,
        "class_seconds": {key: round(value, 6) for key, value in class_seconds.items()},
        "elapsed_s": round(elapsed, 6),
        "projected_s": None if projected is None else projected,
        "accepted": bool(accepted),
        "stopped": fault,
        "snapshot": preserved.get("snapshot"),
        "snapshots": list(preserved.get("snapshots") or []),
        "started_at": started_at,
        "finished_at": taipei_now(),
        "unix_start": unix_start,
        "unix_end": time.time(),
        "weights": "not saved",
    }
    write_json(directory / "probe.json", payload)
    return payload


def run_formal(schema) -> dict:
    directory = ROUND / "eval"
    directory.mkdir(parents=True)
    origin = time.perf_counter()
    started_at = taipei_now()
    unix_start = time.time()
    deadline = origin + FORMAL_WALL_S
    before = diagnostic_names()
    handle = (directory / "games.jsonl").open("w", encoding="utf-8")
    played = []
    fault = None
    snapshots = []
    preserved = {"status": None, "snapshots": [], "snapshot": None}
    try:
        for name in CLASSES:
            if time.perf_counter() >= deadline:
                fault = "wall"
                break
            print(f"eval {name}", flush=True)
            policy = load_named(name, schema)
            outcome = play_named(name, policy, EVAL_SEEDS, deadline, handle)
            del policy
            played.append({"id": name, "games": len(outcome.get("games") or [])})
            snapshots.extend(outcome.get("snapshots") or [])
            if not block_ok(outcome, FORMAL_PER_CLASS):
                reasons = {row.get("reason") for row in outcome.get("games") or []}
                fault = "fault" if STOP_REASONS & reasons else "short"
                break
            if sha256(START) != START_SHA256 or sha256(CANDIDATE) != CANDIDATE_SHA256:
                fault = "weight-hash"
                break
    finally:
        handle.close()
        preserved = close_checked("formal", directory, before, snapshots, fault)
    elapsed = time.perf_counter() - origin
    if elapsed > FORMAL_WALL_S and fault is None:
        fault = "wall"
    games = [
        json.loads(line)
        for line in (directory / "games.jsonl").read_text(encoding="utf-8").splitlines()
        if line.strip()
    ]
    by_model = {}
    for row in games:
        by_model.setdefault(row.get("model"), []).append(row)
    start_rates = rates_for(by_model.get("start", []))
    later_rates = rates_for(by_model.get("continue-2", []))
    mirror_rows = by_model.get("mirror", [])
    mirror_ok = len(mirror_rows) == FORMAL_PER_CLASS and all(row.get("reason") == "normal" for row in mirror_rows)
    summary = {"complete": False, "n": 0, "df": None, "mean": None, "low": None, "high": None, "p": None}
    diffs = []
    if fault is None and start_rates is not None and later_rates is not None and mirror_ok:
        diffs, missing = paired_rate_difference(later_rates, start_rates)
        if not missing and len(diffs) == REQUIRED_N:
            summary = paired_summary(diffs)
        else:
            fault = "pairing"
    elif fault is None:
        fault = "rates"
    if diffs:
        with (directory / "diffs.jsonl").open("w", encoding="utf-8") as handle:
            for row in diffs:
                handle.write(json.dumps(row, ensure_ascii=False) + "\n")
    complete = fault is None and summary.get("complete") and mirror_ok and len(games) == FORMAL_GAMES
    if not complete:
        summary = dict(summary, complete=False, label="未完成")
    else:
        summary["label"] = judge(summary)
    if fault and preserved.get("status") != "未完成":
        preserved = close_checked("formal", directory, before, snapshots, fault)
    return {
        "complete": complete,
        "reason": None if complete else fault,
        "played": played,
        "games": len(games),
        "mirror_games": len(mirror_rows),
        "summary": summary,
        "started_at": started_at,
        "finished_at": taipei_now(),
        "monotonic_s": round(elapsed, 6),
        "unix_start": unix_start,
        "unix_end": time.time(),
        "snapshot": preserved.get("snapshot"),
        "snapshots": list(preserved.get("snapshots") or []),
    }


def fmt(value) -> str:
    if value is None:
        return "—"
    return format(float(value), ".6f")


def write_report(result: dict) -> None:
    summary = (result.get("evaluation") or {}).get("summary") or {}
    probe = result.get("probe") or {}
    lines = [
        "# continue-2 對 official-v2",
        "",
        f"判定：{result.get('status')}",
        "",
        "continue-2 是看過 #668 三條續訓結果後選出的候選。#668 的整組判定維持未定。這份報告單獨成立，不與該輪合併，也不改寫該輪結論。",
        "",
        f"原預定版本：`{SCHEDULED_PROGRAM}`",
        f"執行 SHA：`{result.get('program')}`",
        f"起點 SHA256：`{START_SHA256}`",
        f"候選 SHA256：`{CANDIDATE_SHA256}`",
        "",
        "本輪沒有訓練。對手是凍結的 official-v2。actor 是確定性合法動作。主要比較只有一個：每個種子先合併四種座位，再計算 continue-2 對 v2 的勝率減去起點對 v2 的勝率。沒有套用三項 Holm 校正。鏡像只作流程校驗。",
        "",
        "## 探針",
        "",
        f"12 局，單調時間 {probe.get('elapsed_s')} 秒，正式評估投影 {probe.get('projected_s')} 秒。",
        f"各類秒數：{json.dumps(probe.get('class_seconds') or {}, ensure_ascii=False)}。",
        "",
        "## 正式評估",
        "",
    ]
    evaluation = result.get("evaluation") or {}
    if evaluation:
        lines.append(
            f"對局 {evaluation.get('games')}，其中鏡像 {evaluation.get('mirror_games')}。"
            f"單調時間 {evaluation.get('monotonic_s')} 秒。"
            f"牆鐘 {evaluation.get('started_at')} → {evaluation.get('finished_at')}。"
        )
    else:
        lines.append("正式評估沒有啟動。")
    lines.extend([
        "",
        "## 配對差",
        "",
        f"平均差 {fmt(summary.get('mean'))}，未四捨五入的 95% 區間下限 {summary.get('low')!r}，上限 {summary.get('high')!r}。",
        f"顯示用區間 [{fmt(summary.get('low'))}, {fmt(summary.get('high'))}]，雙側 p {summary.get('p')!r}，自由度 {summary.get('df')}。",
        "",
        "通過需要平均差為正、未四捨五入的區間下限嚴格大於 0，而且 p 小於 0.05。資料完整但未達條件為未定。資料不完整或超時為未完成。",
        "",
        "#668 維持未定。#660 維持未定。#663 維持通過。",
        "本輪不合併，也不部署。",
        "",
    ])
    (ROUND / "REPORT.md").write_text("\n".join(lines), encoding="utf-8")


def execute(ready: dict) -> dict:
    actor_check(ready["schema"])
    probe = run_probe(ready["schema"])
    result = {
        "status": "未完成",
        "program": ready["program"],
        "selection": SELECTION,
        "probe": probe,
        "evaluation": None,
    }
    if not probe.get("accepted"):
        result["reason"] = probe.get("stopped") or "the projected formal eval is not under 60 minutes"
        return result
    if sha256(START) != START_SHA256 or sha256(CANDIDATE) != CANDIDATE_SHA256:
        result["reason"] = "a weight hash changed after the probe"
        return result
    evaluation = run_formal(ready["schema"])
    result["evaluation"] = evaluation
    if evaluation.get("complete"):
        result["status"] = evaluation["summary"]["label"]
    else:
        result["status"] = "未完成"
        result["reason"] = evaluation.get("reason") or "evaluation incomplete"
    return result


def main() -> None:
    if LOCK.is_file():
        raise SystemExit("the confirmation lock exists; this evaluation will not be repeated")
    program = require_execution_tree()
    ready = preflight(program)
    write_lock(ready)
    try:
        result = execute(ready)
    except Exception as error:
        result = {
            "status": "未完成",
            "program": program,
            "selection": SELECTION,
            "reason": str(error),
            "probe": None,
            "evaluation": None,
        }
    drift = frozen_drift()
    if drift:
        result["status"] = "未完成"
        result["frozen_drift"] = drift
    result["confirm_status"] = json.loads(FROZEN["confirm-result"][0].read_text(encoding="utf-8")).get("status")
    result["accept_status"] = json.loads(FROZEN["accept-result"][0].read_text(encoding="utf-8")).get("status")
    result["continue_status"] = json.loads(FROZEN["continue-result"][0].read_text(encoding="utf-8")).get("status")
    result["finished_at"] = taipei_now()
    write_json(ROUND / "result.json", result)
    write_report(result)
    print(json.dumps({"status": result.get("status"), "reason": result.get("reason")}, ensure_ascii=False), flush=True)


if __name__ == "__main__":
    main()

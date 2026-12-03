"""One locked confirmation of the three frozen PPO endpoints from PR #659.

No training. The four weight files, the 64 seeds, schema v3, official-v2,
and the df=63 Holm rule are written to the lock before the first scored game.
The run stops at 90 minutes or at the first engine fault. It does not add
games, change seeds, or replace an endpoint.
"""

from __future__ import annotations

import json
import os
import sys
import time
from datetime import datetime, timezone
from pathlib import Path
from zoneinfo import ZoneInfo

PYTHON = Path(__file__).resolve().parent
REPO = PYTHON.parents[2]
os.environ["PYTHONPATH"] = str(PYTHON) + os.pathsep + os.environ.get("PYTHONPATH", "")
os.environ.setdefault("OMP_NUM_THREADS", "1")
sys.path.insert(0, str(PYTHON))
os.chdir(REPO)

from c1_confirm_decision import (  # noqa: E402
    ACTOR_CHECK_SEED,
    CONFIRM_SEEDS,
    DEGREES,
    LINE_NAMES,
    PASS_LABEL,
    REQUIRED_N,
    WALL_S,
    WEIGHTS,
    confirmation_is_unused,
    judge_confirm,
    line_from_differences,
    student_critical,
)
from c1_seed_decision import BC_SHA256, PPO_SEEDS  # noqa: E402
from eval_phase2_round5 import MIRROR, load_policy  # noqa: E402
from eval_phase2_strength import (  # noqa: E402
    make_env,
    opening_conflicts,
    paired_rate_difference,
    play,
    registered_lines,
    reset_options,
    tasks_for,
    value_leaves_the_action,
)
from gym_union_arena.env import FAULTS, diagnostic_names, save_round_diagnostics  # noqa: E402
from gym_union_arena.segment_journal import program_version  # noqa: E402
from train_phase2_c1_seeds import engine_lock, schema_v3  # noqa: E402
from train_phase2_round5 import SCHEMA_VERSION  # noqa: E402
from train_round2 import sha256  # noqa: E402

ROUND = REPO / "training" / "gym-maskable" / "runs" / "phase2-c1-confirm"
PRIOR = REPO / "training" / "gym-maskable" / "runs" / "phase2-c1-retrain"
LOCK = ROUND / "lock.json"
PROGRAM_FILES = (
    "training/gym-maskable/python/eval_phase2_c1_confirm.py",
    "training/gym-maskable/python/c1_confirm_decision.py",
    "training/gym-maskable/python/eval_phase2_strength.py",
    "dist/universal-v2/engine.mjs",
    "training/gym-maskable/session.mjs",
)
TZ = ZoneInfo("Asia/Taipei")
STOP_REASONS = set(FAULTS) | {"communication", "missing_digest"}
PROCESS_LOG = Path("/tmp/c1-ppo-seeds.log")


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


def clock_of(path: Path) -> dict:
    st = path.stat()

    def conv(ts: float) -> dict:
        utc = datetime.fromtimestamp(ts, timezone.utc).replace(microsecond=0)
        return {
            "utc": utc.isoformat(),
            "taipei": utc.astimezone(TZ).strftime("%Y-%m-%d %H:%M:%S 台北時間"),
        }

    payload = {"mtime": conv(st.st_mtime)}
    birth = getattr(st, "st_birthtime", None)
    if birth:
        payload["birth"] = conv(birth)
    return payload


def process_log_blocks() -> dict:
    if not PROCESS_LOG.is_file():
        return {"present": False, "note": "這台機器上沒有當時的行程輸出。"}
    blocks = []
    current = []
    for line in PROCESS_LOG.read_text(encoding="utf-8").splitlines():
        if not line.startswith("rollout "):
            continue
        number = int(line.split()[1])
        if current and number == 1:
            blocks.append(current)
            current = []
        current.append(line)
    if current:
        blocks.append(current)
    summarized = []
    for block in blocks:
        last = block[-1]
        parts = last.split()
        summarized.append({
            "prints": len(block),
            "last_line": last,
            "last_rollout": int(parts[1]),
            "last_steps": int(parts[3]),
            "last_elapsed_s": int(parts[5][:-1]),
        })
    return {
        "present": True,
        "path": str(PROCESS_LOG),
        "blocks": summarized,
        "note": "這份輸出沒有牆鐘。每一列的 elapsed 是該條線自己的 perf_counter。第一段只有一列，是探針；後面三段是三條正式訓練。",
    }


def clock_audit() -> dict:
    rows = []
    for name in LINE_NAMES:
        directory = PRIOR / name
        train = json.loads((directory / "train.json").read_text(encoding="utf-8"))
        opening = clock_of(directory / "opening.json")
        finished = clock_of(directory / "train.json")
        opening_ts = directory.joinpath("opening.json").stat().st_mtime
        finished_ts = directory.joinpath("train.json").stat().st_mtime
        rows.append({
            "name": name,
            "started_at": train.get("started_at"),
            "finished_at": train.get("finished_at"),
            "wall_s": train.get("wall_s"),
            "opening_file": opening,
            "train_file": finished,
            "file_span_s": round(finished_ts - opening_ts, 3),
        })
    return {
        "read_at": stamp(),
        "source": {
            "started_at": "train.json 的 started_at，來自 taipei_now()，系統牆鐘，只記到分鐘。",
            "finished_at": "train.json 的 finished_at，同一支牆鐘，只記到分鐘。",
            "wall_s": "train_one 裡 time.perf_counter() 的差，單調時鐘，記到 0.1 秒。",
            "file_clock": "opening.json 與 train.json 的檔案 mtime，是另一個牆鐘讀數，記到秒。git 不會保留 mtime，所以這裡把當時讀到的值寫下來。",
        },
        "lines": rows,
        "process_log": process_log_blocks(),
        "cause": "無法釐清",
        "kept_original": True,
        "retrained": False,
    }


def clock_paragraphs(audit: dict) -> list[str]:
    by_name = {row["name"]: row for row in audit["lines"]}
    second = by_name["retrain-2"]
    lines = [
        "## retrain-2 的時間紀錄",
        "",
        "原始 `train.json` 同時寫了兩個數。`started_at` / `finished_at` 是 `taipei_now()`，系統牆鐘，格式只到分鐘。`wall_s` 是同一個函式裡 `time.perf_counter()` 的差，單調時鐘，記到 0.1 秒。",
        "",
        f"retrain-2 的原始值是 {second['started_at']} 到 {second['finished_at']}，`wall_s` {second['wall_s']} 秒。這兩個數都保留，沒有改寫，也沒有用其中一個反推另一個。",
        "",
        "檔案 mtime 是在這次確認開始前，從仍留在這台機器上的原始檔讀到的。git 不保留 mtime。",
        "",
    ]
    for row in audit["lines"]:
        lines.append(
            f"- {row['name']}：標籤 {row['started_at']} → {row['finished_at']}，"
            f"wall_s {row['wall_s']} 秒。opening.json {row['opening_file']['mtime']['taipei']}，"
            f"train.json {row['train_file']['mtime']['taipei']}，檔案跨度 {row['file_span_s']} 秒。"
        )
    log = audit["process_log"]
    lines.append("")
    if log.get("present") and len(log.get("blocks") or []) >= 3:
        training = log["blocks"][1:]
        shown = "、".join(str(block["last_elapsed_s"]) for block in training[:3])
        lines.append(
            f"當時的行程輸出沒有牆鐘。探針之後的三段訓練，最後一列印出的 elapsed 分別是 {shown} 秒。"
            "第二段的 1507 秒與 retrain-2 的 wall_s 1510.9 秒同一量級，差的是存檔那幾秒。"
        )
    else:
        lines.append("當時的行程輸出不在這份紀錄裡。單調計時仍以 train.json 的 wall_s 為準。")
    lines.extend([
        "",
        "retrain-1 與 retrain-3 的檔案跨度與 wall_s 只差數秒。retrain-2 的檔案跨度比 wall_s 長約 16 分 40 秒，分鐘標籤也對不上 1510.9 秒。updates.jsonl 沒有逐步牆鐘，系統日誌裡也沒有對得上這段時間的 NTP 或暫停事件。",
        "",
        "因此兩個原始數字的來源可以分開：一個是單調計時，一個是牆鐘。牆鐘為什麼在這一段多走了約 1000 秒，現存紀錄無法釐清。沒有補造時刻，也沒有因此重訓。",
        "",
    ])
    return lines


def specs() -> list[dict]:
    rows = []
    for name, relative, _digest in WEIGHTS:
        stage = "bc" if name.endswith("-bc") else "ppo"
        line = 1 if stage == "bc" else LINE_NAMES.index(name.replace("-ppo", "")) + 1
        rows.append({
            "id": name,
            "name": "C-line-1" if stage == "bc" else name.replace("-ppo", ""),
            "kind": "C",
            "line": line,
            "stage": stage,
            "path": REPO / relative,
        })
    rows.append(dict(MIRROR))
    return rows


def verify_weights() -> list[dict]:
    found = []
    for name, relative, expected in WEIGHTS:
        path = REPO / relative
        digest = sha256(path)
        if digest != expected:
            raise SystemExit(f"{name} hash is {digest}, not the locked endpoint")
        found.append({"id": name, "path": relative, "sha256": digest})
    return found


def rates_for(rows: list[dict]):
    grouped = {}
    for row in rows:
        grouped.setdefault(int(row["seed"]), []).append(row)
    if set(grouped) != set(CONFIRM_SEEDS):
        return None
    rates = []
    for seed in CONFIRM_SEEDS:
        group = grouped[seed]
        if len(group) != 4 or any(row.get("reason") != "normal" for row in group):
            return None
        wins = sum(float(row.get("reward") or 0) > 0 for row in group)
        rates.append({"seed": int(seed), "wins": wins, "games": 4, "rate": wins / 4})
    return rates


def comparisons(games: list[dict]) -> list[dict]:
    bc = [row for row in games if row["model"] == "C-line-1-bc"]
    bc_rates = rates_for(bc)
    rows = []
    for name, ppo_seed in zip(LINE_NAMES, PPO_SEEDS):
        model = f"{name}-ppo"
        rates = None if bc_rates is None else rates_for([row for row in games if row["model"] == model])
        if rates is None:
            rows.append({"name": name, "ppo_seed": int(ppo_seed), "n": 0, "df": None, "complete": False, "p": None, "mean": None})
            continue
        diffs, missing = paired_rate_difference(rates, bc_rates)
        if missing or len(diffs) != REQUIRED_N:
            rows.append({"name": name, "ppo_seed": int(ppo_seed), "n": len(diffs), "df": None, "complete": False, "p": None, "mean": None})
            continue
        row = line_from_differences(name, diffs)
        row["ppo_seed"] = int(ppo_seed)
        row["ppo_rate"] = float(sum(item["rate"] for item in rates) / len(rates))
        row["bc_rate"] = float(sum(item["rate"] for item in bc_rates) / len(bc_rates))
        row["diffs"] = diffs
        rows.append(row)
    return rows


def mirror_summary(games: list[dict]) -> dict:
    rows = [row for row in games if row["model"] == "v2-mirror"]
    normal = [row for row in rows if row.get("reason") == "normal"]
    payload = {"games": len(rows), "normal": len(normal), "complete": len(rows) == 256 and len(normal) == 256}
    if payload["complete"]:
        wins = sum(float(row.get("reward") or 0) > 0 for row in normal)
        payload["wins"] = wins
        payload["rate"] = wins / 256
    return payload


def round4(value):
    if value is None:
        return None
    return round(float(value), 4)


def round6(value):
    if value is None:
        return None
    return round(float(value), 6)


def write_report(document: dict) -> None:
    audit = document["clock_audit"]
    lines = [
        "# 三份既有終點的獨立確認",
        "",
        f"狀態：{document['status']}",
        "",
        "這次沒有重新訓練。四份權重是 PR #659 留下的共同 C-line-1 BC，以及 retrain-1、retrain-2、retrain-3 的 32768 終點。確認集不與那一輪的 16 個種子合併，也不改寫那一輪的未定結論。",
        "",
        "這次只描述這三份凍結終點在這 64 個新種子上相對該 BC 的勝率差。沒有增加 PPO 重訓次數。即使標示通過，也不表示普遍訓練穩定、自主成長，或勝過正式 v2。",
        "",
    ]
    lines.extend(clock_paragraphs(audit))
    lines.extend([
        "## 鎖定",
        "",
        f"程式 `{document['program']}`。引擎 `{document['engine']['engine_version']}`，行為 `{document['engine']['engine_behavior']}`。schema v3。對手 official-v2。actor 是確定性合法動作。",
        "",
        f"評估種子 {CONFIRM_SEEDS[0]}–{CONFIRM_SEEDS[-1]}，共 {REQUIRED_N} 個。四份模型各 4 種座位，1024 局；同一批種子的 v2 鏡像 256 局；合計 1280 局。自由度 {DEGREES}。牆鐘上限 {WALL_S} 秒。",
        "",
        "通過標示只有一種：三條種子層 PPO−BC 勝率差都為正，而且三個雙側檢定經 Holm 校正後都低於 0.05。鏡像不進入這個判準。",
        "",
    ])
    for row in document["weights"]:
        lines.append(f"- {row['id']}：`{row['sha256']}`")
    evaluation = document.get("evaluation") or {}
    clocks = evaluation.get("clocks") or {}
    lines.extend([
        "",
        "## 這次評估的時間",
        "",
        f"開始 {clocks.get('started', {}).get('utc')}（{clocks.get('started', {}).get('taipei')}）。",
        f"結束 {clocks.get('finished', {}).get('utc')}（{clocks.get('finished', {}).get('taipei')}）。",
        f"單調計時 {evaluation.get('monotonic_s')} 秒。",
    ])
    disagreement = evaluation.get("clock_disagreement_s")
    if disagreement is not None and abs(float(disagreement)) > 2:
        lines.append(
            f"牆鐘跨度與單調計時相差 {disagreement} 秒。兩個數都照實留下，沒有互相回推。"
        )
    lines.extend(["", "## 確認集", ""])
    if not evaluation.get("comparisons"):
        lines.append(document.get("note") or "沒有形成 64 種子的配對差。")
    else:
        for row in evaluation["comparisons"]:
            lines.append(
                f"- {row['name']}：平均差 {round4(row.get('mean'))}，"
                f"95% 區間 [{round4(row.get('low'))}, {round4(row.get('high'))}]，"
                f"自由度 {row.get('df')}，未校正 p {round6(row.get('p'))}，"
                f"Holm {round6(row.get('holm'))}，標示 {row.get('label')}。"
            )
        mirror = evaluation.get("mirror") or {}
        lines.extend([
            "",
            f"v2 鏡像 {mirror.get('games')} 局，正常終局 {mirror.get('normal')}，學習者座位勝場 {mirror.get('wins')}。"
            "鏡像不進入通過判準，也不用來宣稱勝過正式 v2。",
        ])
    if document.get("note"):
        lines.extend(["", document["note"]])
    (ROUND / "REPORT.md").write_text("\n".join(lines) + "\n", encoding="utf-8")


def finish(status: str, **payload) -> dict:
    document = {
        "status": status,
        "bc_sha256": BC_SHA256,
        "scope": "three frozen endpoints from the C-line-1 snapshot; no new PPO training",
        "pass_label": PASS_LABEL,
        "finished_record": stamp(),
        **payload,
    }
    public = json.loads(json.dumps(document))
    evaluation = public.get("evaluation")
    if isinstance(evaluation, dict):
        evaluation.pop("diffs", None)
    write_json(ROUND / "result.json", public)
    write_report(document)
    print(status, flush=True)
    return document


def load_games() -> list[dict]:
    path = ROUND / "games.jsonl"
    if not path.is_file():
        return []
    rows = []
    for line in path.read_text(encoding="utf-8").splitlines():
        if line.strip():
            rows.append(json.loads(line))
    return rows


def stop_for_fault(reason: str, before: set[str], preferred: str | None = None) -> None:
    """Save this round's new snapshots. An older file is not a substitute."""
    save_round_diagnostics(before, ROUND, preferred, reason=reason, extra={"endpoint": False})


def main() -> None:
    if LOCK.is_file():
        raise SystemExit("confirmation lock exists; this evaluation will not be repeated or extended")
    ROUND.mkdir(parents=True, exist_ok=True)
    audit = clock_audit()
    write_json(ROUND / "clock-audit.json", audit)
    used = confirmation_is_unused()
    if used:
        finish("未完成", clock_audit=audit, weights=[], program=program_version(REPO),
               engine={}, evaluation={"clocks": {}, "monotonic_s": 0},
               note=f"確認種子與既有用途重疊：{used[:8]}。沒有開打。")
        return
    try:
        weights = verify_weights()
        identity = engine_lock()
        schema = schema_v3()
    except SystemExit as error:
        finish("未完成", clock_audit=audit, weights=[], program=program_version(REPO),
               engine={}, evaluation={"clocks": {}, "monotonic_s": 0},
               note=f"開跑前的鎖定檢查沒有通過：{error}。沒有開打。")
        return
    critical = student_critical(DEGREES)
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
        "actor": "deterministic legal action; value head is not an input",
        "weights": weights,
        "eval_seeds": list(CONFIRM_SEEDS),
        "actor_check_seed": ACTOR_CHECK_SEED,
        "actor_check_is_not_a_confirmation_seed": True,
        "seats": [[0, 0], [0, 1], [1, 0], [1, 1]],
        "games": {"models": 1024, "mirror": 256, "total": 1280},
        "degrees_of_freedom": DEGREES,
        "t_critical_df63": critical,
        "wall_s": WALL_S,
        "criterion": "three positive seed-level PPO-BC differences and three Holm p values below 0.05 on this 64-seed set",
        "pass_label": PASS_LABEL,
        "prior_16_seed_round": "not merged and not rewritten",
        "started": started_clock,
        "monotonic_origin": origin,
    }
    write_json(LOCK, lock)
    print(f"locked seeds {CONFIRM_SEEDS[0]}-{CONFIRM_SEEDS[-1]} df {DEGREES}", flush=True)
    games_path = ROUND / "games.jsonl"
    handle = games_path.open("w", encoding="utf-8")
    before_diagnostics = diagnostic_names()
    fault = None
    fault_path = None
    played = []
    try:
        check_env = make_env("entity", SCHEMA_VERSION)
        try:
            obs, _info = check_env.reset(options=reset_options(ACTOR_CHECK_SEED, 0, 0))
            mask = check_env.action_masks()
            registered = registered_lines()
            for spec in specs():
                if spec.get("path") is None:
                    continue
                policy = load_policy(spec, schema, registered)
                policy.set_training_mode(False)
                value_leaves_the_action(policy, obs, mask)
                del policy
        finally:
            check_env.close()
        registered = registered_lines()
        for spec in specs():
            if time.perf_counter() >= deadline:
                fault = "wall"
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
            outcome = play(
                tasks_for(spec, CONFIRM_SEEDS), policy, "entity", SCHEMA_VERSION,
                deadline=deadline, on_game=on_game,
                stop_reasons=STOP_REASONS,
            )
            del policy
            played.append(spec["id"])
            returned = outcome.get("snapshots") or []
            if returned:
                fault_path = returned[-1]
            reasons = [row["reason"] for row in outcome["games"] if row["reason"] in STOP_REASONS]
            print(
                f"done {spec['id']} games {len(outcome['games'])} elapsed {time.perf_counter() - origin:.1f}s",
                flush=True,
            )
            if reasons:
                fault = reasons[0]
                stop_for_fault(fault, before_diagnostics, fault_path)
                break
            if len(outcome["games"]) != REQUIRED_N * 4:
                fault = "wall" if time.perf_counter() >= deadline else "short"
                break
    except (Exception, SystemExit) as error:
        fault = getattr(error, "reason", None) or str(error) or error.__class__.__name__
        fault_path = getattr(error, "path", None) or fault_path
        stop_for_fault(str(fault), before_diagnostics, fault_path)
    finally:
        handle.close()
    games = load_games()
    finished_clock = stamp()
    monotonic_s = round(time.perf_counter() - origin, 1)
    started_dt = datetime.fromisoformat(started_clock["utc"])
    finished_dt = datetime.fromisoformat(finished_clock["utc"])
    wall_span = (finished_dt - started_dt).total_seconds()
    disagreement = round(wall_span - monotonic_s, 1)
    evaluation = {
        "games": len(games),
        "expected": 1280,
        "played": played,
        "clocks": {"started": started_clock, "finished": finished_clock},
        "monotonic_s": monotonic_s,
        "clock_disagreement_s": disagreement,
        "program": identity["program"],
        "deterministic_actor": True,
        "opening_conflicts": opening_conflicts(games) if games else None,
    }
    changed = [
        relative for relative, digest in program_files.items()
        if sha256(REPO / relative) != digest
    ]
    if changed and fault is None:
        fault = "program changed during the run"
    expected_ids = [spec["id"] for spec in specs()]
    complete = (
        fault is None
        and len(games) == 1280
        and played == expected_ids
        and all(row.get("reason") == "normal" for row in games)
        and evaluation["opening_conflicts"] == 0
    )
    rows = comparisons(games) if complete else []
    decision = judge_confirm(rows) if complete else {"label": "未完成", "lines": []}
    if complete:
        for row, judged in zip(rows, decision["lines"]):
            row["holm"] = judged["holm"]
            row["label"] = judged["label"]
        evaluation["comparisons"] = [
            {key: value for key, value in row.items() if key != "diffs"} for row in rows
        ]
        evaluation["diffs"] = {row["name"]: row.get("diffs") for row in rows}
        evaluation["mirror"] = mirror_summary(games)
        write_json(ROUND / "eval.json", evaluation)
        note = (
            "標示只適用於這 64 個種子上的三份既有終點。"
            "PR #659 的 16 種子結論仍是未定，沒有併進來，也沒有改寫。"
        )
        finish(decision["label"], clock_audit=audit, weights=weights, program=identity["program"],
               engine=identity, evaluation=evaluation, note=note)
        return
    evaluation["mirror"] = mirror_summary(games)
    evaluation["stopped"] = fault or "incomplete"
    write_json(ROUND / "eval.json", evaluation)
    note = "確認資料不完整。沒有補局、沒有延長、沒有更換種子，也沒有改用中途權重。"
    if fault and fault not in ("wall", "short"):
        note = f"評估在故障「{fault}」停下，並留下當時的紀錄。沒有補局。"
    finish("未完成", clock_audit=audit, weights=weights, program=identity["program"],
           engine=identity, evaluation=evaluation, note=note)


if __name__ == "__main__":
    main()

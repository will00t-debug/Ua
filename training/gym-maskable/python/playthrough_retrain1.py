"""Eight automated page games for the frozen retrain-1 prototype.

This drives the same HTTP interface as the research page. It is not a person
sitting at the board. Strength locks are read and left unchanged.
"""

from __future__ import annotations

import json
import os
import re
import subprocess
import sys
import threading
import urllib.error
import urllib.request
from datetime import datetime, timezone
from http.server import ThreadingHTTPServer
from pathlib import Path
from zoneinfo import ZoneInfo

PYTHON = Path(__file__).resolve().parent
REPO = PYTHON.parents[2]
os.environ["PYTHONPATH"] = str(PYTHON) + os.pathsep + os.environ.get("PYTHONPATH", "")
sys.path.insert(0, str(PYTHON))
os.chdir(REPO)

from retrain1_runtime import (  # noqa: E402
    EXPECTED_SHA256,
    MANIFEST_PATH,
    ONNX_PATH,
    WEIGHT,
    OnnxActor,
    require_weight,
    sha256,
)
from retrain1_prototype_server import make_handler  # noqa: E402

TZ = ZoneInfo("Asia/Taipei")
OUT = REPO / "training/gym-maskable/prototype/playthrough"
UID_RE = re.compile(r"(?<![A-Za-z0-9-])[01]-\d+")
RAW_LABEL = re.compile(r"choose[A-Z]|^(?:[A-Za-z][A-Za-z0-9]*)$")
CASES = (
    (80, "human", 0, 0),
    (81, "human", 0, 1),
    (82, "human", 1, 0),
    (83, "human", 1, 1),
    (84, "mirror", 0, 0),
    (85, "mirror", 0, 1),
    (86, "mirror", 1, 0),
    (87, "mirror", 1, 1),
)
UNTOUCHED = (
    ONNX_PATH,
    MANIFEST_PATH,
    REPO / "training/gym-maskable/prototype/parity.json",
    REPO / "training/gym-maskable/prototype/REPORT.md",
    REPO / "training/gym-maskable/prototype/metrics.json",
    REPO / "training/gym-maskable/runs/phase2-c1-confirm/result.json",
    REPO / "training/gym-maskable/runs/phase2-c1-v2-accept-662/result.json",
)


def program_sha() -> str:
    return subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=REPO, text=True).strip()


def locks() -> dict:
    old = json.loads((REPO / "training/gym-maskable/runs/phase2-c1-confirm/result.json").read_text(encoding="utf-8"))
    passed = json.loads((REPO / "training/gym-maskable/runs/phase2-c1-v2-accept-662/result.json").read_text(encoding="utf-8"))
    if old.get("status") != "未定" or passed.get("status") != "通過":
        raise RuntimeError("strength lock text changed before the playthrough")
    if passed.get("program") != "dd4260a232a6b6fcd8557e27b6b34a7312680c00":
        raise RuntimeError("the passing acceptance program SHA changed")
    return {"confirm": old["status"], "accept": passed["status"], "accept_program": passed["program"]}


def identity() -> dict:
    manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
    weight = require_weight()
    graph = sha256(ONNX_PATH)
    if weight != EXPECTED_SHA256 or manifest.get("weight_sha256") != EXPECTED_SHA256:
        raise RuntimeError("weight hash does not match the frozen retrain-1 zip")
    if graph != manifest.get("onnx_sha256"):
        raise RuntimeError("ONNX hash does not match the manifest")
    if manifest.get("quantized") is not False or manifest.get("policy_changed") is not False:
        raise RuntimeError("manifest no longer describes the unquantized frozen graph")
    return {
        "program_sha": program_sha(),
        "weight_sha256": weight,
        "onnx_sha256": graph,
        "manifest_sha256": sha256(MANIFEST_PATH),
        "onnx_bytes": ONNX_PATH.stat().st_size,
        "quantized": False,
        "locks": locks(),
        "started_taipei": datetime.now(timezone.utc).astimezone(TZ).strftime("%Y-%m-%d %H:%M:%S 台北時間"),
    }


def boundary(payload: dict) -> list[str]:
    problems = []
    if "obs" in payload or "mask" in payload:
        problems.append("頁面回應帶出觀察或合法遮罩")
    blob = json.dumps(payload, ensure_ascii=False)
    if '"uid"' in blob:
        problems.append("頁面回應含有 uid 欄位")
    if UID_RE.search(blob):
        problems.append("頁面回應含有內部 UID")
    players = (payload.get("table") or {}).get("players") or []
    seat = payload.get("modelSeat")
    if isinstance(seat, int) and len(players) == 2 and players[seat].get("hand") is not None:
        problems.append("模型手牌沒有遮蔽")
    viewer = payload.get("viewer")
    if payload.get("mode") == "human" and isinstance(viewer, int) and len(players) == 2:
        if players[viewer].get("hand") is None and not payload.get("fault"):
            problems.append("操作座位的手牌被藏起來")
    for line in payload.get("log") or []:
        if UID_RE.search(str(line)):
            problems.append("操作紀錄含有內部 UID")
            break
    return problems


def button_issues(actions: list[dict]) -> list[str]:
    labels = [str(action.get("label") or "") for action in actions]
    issues = []
    if any(not label for label in labels):
        issues.append("有空白按鈕")
    raw = [label for label in labels if RAW_LABEL.search(label)]
    if raw:
        issues.append("按鈕只顯示內部動作名稱：" + "、".join(dict.fromkeys(raw)))
    orderish = [label for label in labels if label.startswith("先") or "觸發" in label]
    if len(orderish) != len(set(orderish)):
        issues.append("排序或效果選項文字重複：" + "、".join(orderish))
    leaked = [label for label in labels if UID_RE.search(label)]
    if leaked:
        issues.append("按鈕含有內部 UID")
    return issues


def decision_kinds(pending: str, actions: list[dict]) -> set[str]:
    labels = [str(action.get("label") or "") for action in actions]
    found = set()
    if any(label in ("保留這手牌", "重抽") for label in labels):
        found.add("opening")
    if any(label == "不阻擋" or label.startswith("阻擋") for label in labels):
        found.add("block")
    if any(label.startswith("攻擊") for label in labels):
        found.add("attack")
    if pending == "life-trigger" or any("觸發" in label or label.startswith("先處理公開生命") for label in labels):
        found.add("life")
    if any(label.startswith("先結算") or label.startswith("先處理移動") or label.startswith("先處理階段") or label.startswith("先結算退場") for label in labels):
        found.add("effect")
    if pending in ("phase-order", "retirement-order", "effect-move-order") or (
        isinstance(pending, str) and pending.startswith("effect-")
    ):
        found.add("effect")
    if pending == "life-batch-order" and any(label.startswith("先結算登場效果") for label in labels):
        found.add("effect")
    return found


def choose(actions: list[dict], taken: set[str]) -> dict:
    def first(pred):
        for action in actions:
            if pred(str(action.get("label") or "")):
                return action
        return None

    keep = first(lambda label: label == "保留這手牌")
    if keep:
        return keep
    if "block-take" not in taken:
        blocker = first(lambda label: label.startswith("阻擋"))
        if blocker:
            taken.add("block-take")
            return blocker
    decline = first(lambda label: label == "不阻擋")
    if decline:
        return decline
    attack = first(lambda label: label.startswith("攻擊"))
    if attack:
        return attack
    play = first(lambda label: label.startswith("打出") or label.startswith("突襲") or label.startswith("使用事件"))
    if play:
        return play
    nxt = first(lambda label: label == "下一階段")
    if nxt:
        return nxt
    return actions[0]


def you_count(payload: dict, label: str) -> int:
    needle = f"你 {label}"
    return sum(1 for line in payload.get("log") or [] if line == needle)


class Page:
    def __init__(self, actor: OnnxActor):
        self.server = ThreadingHTTPServer(("127.0.0.1", 0), make_handler(actor))
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()
        host, port = self.server.server_address
        self.base = f"http://{host}:{port}"

    def close(self) -> None:
        self.server.shutdown()
        self.thread.join(timeout=5)

    def request(self, path: str, body: dict | None = None, timeout: int = 120) -> tuple[int, dict]:
        data = None if body is None else json.dumps(body).encode("utf-8")
        req = urllib.request.Request(
            self.base + path, data=data,
            headers={"Content-Type": "application/json"} if data is not None else {},
        )
        try:
            with urllib.request.urlopen(req, timeout=timeout) as response:
                return response.status, json.loads(response.read().decode("utf-8"))
        except urllib.error.HTTPError as error:
            return error.code, json.loads(error.read().decode("utf-8"))

    def overlap(self, path: str, body: dict) -> list[tuple[int, dict]]:
        barrier = threading.Barrier(2)
        found: list[tuple[int, dict]] = []
        lock = threading.Lock()

        def run() -> None:
            barrier.wait()
            code, payload = self.request(path, body)
            with lock:
                found.append((code, payload))

        threads = [threading.Thread(target=run) for _ in range(2)]
        for thread in threads:
            thread.start()
        for thread in threads:
            thread.join()
        return found


def play_case(page: Page, seed: int, mode: str, model_seat: int, first: int) -> dict:
    code, state = page.request("/api/match", {
        "mode": mode, "seed": seed, "modelSeat": model_seat, "first": first,
    })
    ops = [{"op": "match", "code": code, "steps": state.get("steps"), "pending": state.get("pending")}]
    issues: list[str] = []
    leaks: list[str] = []
    seen = {name: 0 for name in ("opening", "attack", "block", "life", "effect")}
    probed: set[str] = set()
    taken: set[str] = set()
    if code != 200:
        issues.append(f"開局請求失敗 {code}")
        return pack_case(seed, mode, model_seat, first, state, ops, issues, leaks, seen, False)
    leaks.extend(boundary(state))
    requests = 0
    finished = False
    while requests < 800:
        requests += 1
        if state.get("fault"):
            issues.append("對局故障：" + str(state["fault"].get("reason")))
            break
        if state.get("endReason"):
            finished = True
            break
        leaks.extend(boundary(state))
        if mode == "human" and state.get("yourTurn"):
            actions = state.get("actions") or []
            if not actions:
                issues.append("輪到操作者時沒有按鈕")
                break
            issues.extend(button_issues(actions))
            kinds = decision_kinds(str(state.get("pending") or ""), actions)
            for kind in kinds:
                seen[kind] += 1
            action = choose(actions, taken)
            label = str(action.get("label") or "")
            before = you_count(state, label)
            probe = bool(kinds - probed)
            probed.update(kinds)
            if probe:
                pair = page.overlap("/api/act", {"index": action["index"]})
                codes = sorted(item[0] for item in pair)
                ok = next((payload for status, payload in pair if status == 200), None)
                ops.append({
                    "op": "double", "index": action["index"], "label": label,
                    "pending": state.get("pending"), "codes": codes,
                })
                if codes != [200, 409]:
                    issues.append(f"連點結果是 {codes}，按鈕「{label}」")
                if ok is None:
                    issues.append(f"連點沒有成功的那一次：{label}")
                    break
                grew = you_count(ok, label) - before
                if grew > 1:
                    issues.append(f"連點讓「{label}」執行了 {grew} 次")
                elif grew == 0 and (ok.get("steps") or 0) <= (state.get("steps") or 0):
                    issues.append(f"按鈕「{label}」沒有推進對局")
                state = ok
            else:
                previous_steps = state.get("steps")
                code, state = page.request("/api/act", {"index": action["index"]})
                ops.append({
                    "op": "act", "code": code, "index": action["index"], "label": label,
                    "pending": ops[-1].get("pending"), "steps": state.get("steps"),
                    "next_pending": state.get("pending"),
                })
                if code != 200:
                    issues.append(f"操作失敗 {code}：{label}")
                    break
                if (state.get("steps") or 0) <= (previous_steps or 0) and not state.get("endReason") and not state.get("fault"):
                    issues.append(f"按鈕「{label}」沒有推進對局")
            if state.get("yourTurn") and not state.get("actions") and not state.get("endReason"):
                issues.append("操作完成後沒有恢復可按的按鈕")
            continue
        if state.get("paused"):
            before_steps = state.get("steps")
            if mode == "mirror" and "continue" not in probed:
                probed.add("continue")
                pair = page.overlap("/api/continue", {})
                codes = sorted(item[0] for item in pair)
                ok = next((payload for status, payload in pair if status == 200), None)
                ops.append({"op": "double-continue", "codes": codes, "steps": before_steps})
                if codes != [200, 409]:
                    issues.append(f"連點繼續的結果是 {codes}")
                if ok is None:
                    issues.append("連點繼續沒有成功的那一次")
                    break
                state = ok
            else:
                code, state = page.request("/api/continue", {})
                ops.append({"op": "continue", "code": code, "steps": state.get("steps"), "from": before_steps})
                if code != 200:
                    issues.append(f"繼續失敗 {code}")
                    break
            if not state.get("endReason") and not state.get("fault") and state.get("steps") == before_steps:
                issues.append("繼續之後步數沒有前進")
                break
            continue
        issues.append("頁面既不是輪到操作者，也沒有繼續，也沒有結束")
        break
    else:
        issues.append("請求次數到達上限，這一局沒有結束")
    if state.get("endReason"):
        finished = not state.get("fault")
    leaks.extend(boundary(state))
    return pack_case(seed, mode, model_seat, first, state, ops, issues, leaks, seen, finished)


def pack_case(seed, mode, model_seat, first, state, ops, issues, leaks, seen, finished) -> dict:
    unique_issues = list(dict.fromkeys(issues))
    unique_leaks = list(dict.fromkeys(leaks))
    return {
        "seed": seed,
        "mode": mode,
        "model_seat": model_seat,
        "first": first,
        "finished": finished and not unique_issues and not unique_leaks and not state.get("fault"),
        "end_reason": state.get("endReason"),
        "winner": state.get("winner"),
        "steps": state.get("steps"),
        "buttons": seen,
        "issues": unique_issues,
        "leaks": unique_leaks,
        "fault": state.get("fault"),
        "operations": ops,
    }


def snapshot_orders() -> dict:
    try:
        subprocess.check_call(
            ["node", "--test", "tests/retrain1-order-labels.test.mjs"],
            cwd=REPO, timeout=120,
        )
    except subprocess.CalledProcessError:
        return {"ok": False, "note": "合法排序快照的按鈕測試失敗"}
    return {
        "ok": True,
        "note": "兩張同名公開生命以 RAID 與 COLOR 區分；兩張登場效果分別對到敵方前線 REST 與手牌效果。暗牌與內部 UID 沒有出現。這不是八局完整對局。",
    }


def write_report(header: dict, cases: list[dict], orders: dict) -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    lines = [
        "# retrain-1 完整對局試玩",
        "",
        "這八局用頁面的 HTTP 介面自動打完。不是真人坐在棋盤前操作。",
        "只檢查對局能不能走完、按鈕能不能辨識、手牌有沒有漏。不計算棋力，也不宣告變強。",
        "",
        "## 執行前核對",
        "",
        f"- 程式 SHA：`{header['program_sha']}`",
        f"- 權重 SHA256：`{header['weight_sha256']}`",
        f"- ONNX SHA256：`{header['onnx_sha256']}`（{header['onnx_bytes']} bytes）",
        f"- manifest SHA256：`{header['manifest_sha256']}`，與 ONNX、凍結權重一致，quantized 是 false",
        f"- #660 仍是{header['locks']['confirm']}，#663 仍是{header['locks']['accept']}，驗收程式 `{header['locks']['accept_program']}`",
        f"- 開始時間：{header['started_taipei']}",
        "",
        "## 八個案例",
        "",
        "種子 80–87 對上人機或旁觀、模型座位 0 或 1、先手座位 0 或 1。每一格只打一局。",
        "",
        "| 種子 | 方式 | 模型座位 | 先手 | 終局 | 原因 | 勝者座位 | 步數 | 頁面按鈕 | 操作問題 |",
        "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |",
    ]
    names = {"human": "人機", "mirror": "旁觀"}
    button_names = {"opening": "開局", "attack": "攻擊", "block": "阻擋", "life": "生命", "effect": "效果"}
    for case in cases:
        buttons = "、".join(
            f"{button_names[key]} {case['buttons'][key]}"
            for key in button_names if case["buttons"][key]
        ) or "這一局頁面沒有遇到這些選擇"
        problem = "；".join(case["issues"] + case["leaks"]) or "無"
        ended = "正常終局" if case["finished"] and case["end_reason"] == "normal" else (
            "走到結束" if case["finished"] else "沒有正常終局"
        )
        lines.append(
            f"| {case['seed']} | {names[case['mode']]} | {case['model_seat']} | {case['first']} | {ended} | {case['end_reason'] or '—'} | {case['winner'] if case['winner'] is not None else '—'} | {case['steps']} | {buttons} | {problem} |"
        )
    lines.extend([
        "",
        "## 按鈕與連點",
        "",
        "人機局在開局、攻擊、阻擋、生命觸發、效果選擇第一次出現時各送出兩次相同請求。旁觀局對第一次「繼續」做同樣的事。",
        "預期一次成功、一次被拒，操作紀錄只增加那一次。請求結束後，若仍輪到操作者，回應裡要有下一批按鈕。",
        "",
    ])
    for case in cases:
        doubles = [op for op in case["operations"] if str(op.get("op", "")).startswith("double")]
        if not doubles:
            lines.append(f"- 種子 {case['seed']}：沒有遇到要連點的選擇。")
            continue
        bits = []
        for op in doubles:
            if op["op"] == "double":
                bits.append(f"「{op['label']}」{op['codes']}")
            else:
                bits.append(f"繼續 {op['codes']}")
        lines.append(f"- 種子 {case['seed']}：" + "；".join(bits))
    lines.extend([
        "",
        "## 資訊邊界",
        "",
        "每一步的頁面回應都檢查：模型座位手牌是空的不公開、沒有觀察與遮罩、沒有 uid 欄位、沒有內部 UID、操作紀錄也不含內部 UID。",
        "人機局的操作座位仍看得到自己的手牌。",
        "",
        "## 排序快照",
        "",
        "完整對局以外，另跑既有的合法排序快照。" if orders["ok"] else "排序快照沒有通過。",
        orders["note"],
        "",
        "## 故障與修補",
        "",
    ])
    failed = [case for case in cases if not case["finished"] or case["issues"] or case["leaks"] or case["fault"]]
    if not failed:
        lines.append("八局都沒有故障。沒有修補，也沒有改模型、報告或棋力驗收。")
    else:
        lines.append("下面是這一輪先留下的失敗。修補後只重測受影響的種子，這些紀錄保留。")
        for case in failed:
            lines.append(
                f"- 種子 {case['seed']} {names[case['mode']]}：{'; '.join(case['issues'] + case['leaks']) or case.get('fault')}"
            )
    lines.append("")
    (OUT / "REPORT.md").write_text("\n".join(lines), encoding="utf-8")
    public = []
    for case in cases:
        public.append({key: value for key, value in case.items() if key != "operations"})
        (OUT / "traces").mkdir(parents=True, exist_ok=True)
        (OUT / "traces" / f"seed-{case['seed']}.json").write_text(
            json.dumps({
                "seed": case["seed"], "mode": case["mode"],
                "model_seat": case["model_seat"], "first": case["first"],
                "operations": case["operations"], "fault": case["fault"],
            }, ensure_ascii=False, indent=2) + "\n",
            encoding="utf-8",
        )
    (OUT / "cases.json").write_text(
        json.dumps({"header": header, "cases": public, "orders": orders}, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )


def main() -> None:
    wanted = {int(item) for item in sys.argv[1:]} if len(sys.argv) > 1 else {seed for seed, *_ in CASES}
    before = {path: path.read_bytes() for path in UNTOUCHED}
    header = identity()
    actor = OnnxActor()
    page = Page(actor)
    cases = []
    try:
        html = page.request("/")[1] if False else urllib.request.urlopen(page.base + "/", timeout=10).read().decode("utf-8")
        if "if (busy) return" not in html or "retrain-1／32768 白劍研究對戰" not in html:
            raise RuntimeError("the page no longer disables controls or lost its title")
        for seed, mode, model_seat, first in CASES:
            if seed not in wanted:
                continue
            print(f"play seed {seed} {mode} model {model_seat} first {first}", flush=True)
            case = play_case(page, seed, mode, model_seat, first)
            cases.append(case)
            print(
                f"  end {case['end_reason']} steps {case['steps']} finished {case['finished']} issues {len(case['issues']) + len(case['leaks'])}",
                flush=True,
            )
    finally:
        page.close()
    full = wanted == {seed for seed, *_rest in CASES}
    orders = snapshot_orders() if full else {"ok": True, "note": "這一輪只重測部分案例，排序快照沿用上一份。"}
    if full:
        write_report(header, cases, orders)
    else:
        OUT.mkdir(parents=True, exist_ok=True)
        (OUT / "partial-cases.json").write_text(
            json.dumps({"header": header, "cases": [
                {key: value for key, value in case.items() if key != "operations"} for case in cases
            ], "orders": orders}, ensure_ascii=False, indent=2) + "\n",
            encoding="utf-8",
        )
    after = {path: path.read_bytes() for path in UNTOUCHED}
    if after != before:
        raise RuntimeError("a frozen weight, report, or strength lock was rewritten")
    print("playthrough report written", flush=True)


if __name__ == "__main__":
    main()

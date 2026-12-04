"""Retrain-1's exported graph against the frozen PyTorch policy.

One white-sword game supplies the opening, an attack, a block, and a pending
choice. A differing deterministic action is saved and fails. A small ONNX
Runtime numeric gap is recorded with the position that produced it.
"""

from __future__ import annotations

import json
import os
import re
import sys
import tempfile
import threading
import urllib.error
import urllib.request
from pathlib import Path

import numpy as np

PYTHON = Path(__file__).resolve().parent
REPO = PYTHON.parents[2]
os.environ["PYTHONPATH"] = str(PYTHON) + os.pathsep + os.environ.get("PYTHONPATH", "")
sys.path.insert(0, str(PYTHON))
os.chdir(REPO)

from gym_union_arena.env import UnionArenaSingleDeckEnv
from retrain1_runtime import (
    EXPECTED_SHA256,
    MANIFEST_PATH,
    ONNX_PATH,
    WEIGHT,
    OnnxActor,
    export_graph,
    load_reference,
    require_weight,
    sha256,
)

CASE_DIR = REPO / "training/gym-maskable/prototype/cases"
PROTOTYPE = REPO / "training/gym-maskable/prototype"
RECORDS = (
    ONNX_PATH,
    MANIFEST_PATH,
    PROTOTYPE / "parity.json",
    PROTOTYPE / "REPORT.md",
    PROTOTYPE / "metrics.json",
    CASE_DIR / "worst-logit-gap.json",
    CASE_DIR / "worst-logit-gap.npz",
)
# Measured on this export: legal-logit gaps stayed near 1e-6. A jump past this
# is a different graph, not the recorded runtime gap.
LEGAL_LOGIT_ABS = 1e-4


def attack_indices(env) -> tuple[int, int]:
    for family in env.families:
        if family.get("name") == "board":
            verbs = 8
            slots = int(family["size"]) // verbs
            start = int(family["start"])
            return start, start + slots
    raise RuntimeError("board action family is missing")


def kind_of(info: dict, mask: np.ndarray, attack: tuple[int, int]) -> str | None:
    pending = info.get("pending_kind") or ""
    phase = info.get("phase") or ""
    legal = np.flatnonzero(mask)
    if legal.size < 2:
        return None
    if pending == "opening-mulligan" or phase == "setup":
        return "opening"
    if pending == "block":
        return "block"
    if pending:
        return "pending"
    start, stop = attack
    if np.any((legal >= start) & (legal < stop)):
        return "attack"
    return None


def reference_score(policy, obs, mask):
    import torch as th

    obs_t = th.as_tensor(obs, dtype=th.float32).unsqueeze(0)
    mask_t = th.as_tensor(mask, dtype=th.bool).unsqueeze(0)
    with th.no_grad():
        logits, value = policy.score_observation(obs_t, mask_t)
        distribution = policy.get_distribution(obs_t, mask_t)
        action = int(np.asarray(distribution.get_actions(deterministic=True)).reshape(-1)[0])
        probs = distribution.distribution.probs.detach().numpy().reshape(-1)
    return logits.detach().numpy().reshape(-1), probs, action, float(value.reshape(-1)[0])


def compare_position(policy, actor, obs, mask) -> dict:
    ref_logits, ref_probs, ref_action, ref_value = reference_score(policy, obs, mask)
    chosen = actor.act(obs, mask)
    legal = np.asarray(mask, dtype=bool)
    logit_gap = float(np.max(np.abs(chosen["logits"][legal] - ref_logits[legal])))
    prob_gap = float(np.max(np.abs(chosen["probs"][legal] - ref_probs[legal])))
    return {
        "action": int(chosen["action"]),
        "reference_action": int(ref_action),
        "logit_abs": logit_gap,
        "prob_abs": prob_gap,
        "value": float(chosen["value"]),
        "reference_value": ref_value,
        "value_abs": abs(float(chosen["value"]) - ref_value),
        "elapsed_s": float(chosen["elapsed_s"]),
        "legal": int(legal.sum()),
    }


def walk(policy, actor, seed: int) -> tuple[dict, list[dict], dict | None]:
    env = UnionArenaSingleDeckEnv(
        opponent="official-v2", coverage=False, randomize_first=False,
        max_steps=400, timeout_s=120, debug=False, representation="entity", entity_version=3,
    )
    found = {}
    rows = []
    worst = None
    attack = attack_indices(env)
    try:
        obs, info = env.reset(options={
            "match_seed": seed, "seat": 0, "first": 0,
            "policy_seed": (seed ^ 0xA5A5A5A5) & 0xFFFFFFFF,
        })
        for step in range(400):
            mask = env.action_masks()
            row = compare_position(policy, actor, obs, mask)
            row.update({
                "seed": seed, "step": step, "kind": kind_of(info, mask, attack),
                "phase": info.get("phase") or "", "pending": info.get("pending_kind") or "",
            })
            rows.append(row)
            if worst is None or row["logit_abs"] > worst["logit_abs"]:
                worst = {
                    **row,
                    "obs": np.asarray(obs, dtype=np.float32).copy(),
                    "mask": np.asarray(mask, dtype=bool).copy(),
                }
            kind = row["kind"]
            if kind and kind not in found:
                found[kind] = row
            if info.get("end_reason"):
                break
            action = int(env.advise("official-v2"))
            obs, _reward, terminated, truncated, info = env.step(action)
            if terminated or truncated:
                rows[-1]["end_reason"] = info.get("end_reason")
                break
    finally:
        env.close()
    return found, rows, worst


def record_bytes() -> dict[Path, bytes]:
    return {path: path.read_bytes() for path in RECORDS}


def test_the_committed_graph_matches_pytorch(policy, actor):
    assert require_weight() == EXPECTED_SHA256
    assert sha256(WEIGHT) == EXPECTED_SHA256
    manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
    assert manifest["weight_sha256"] == EXPECTED_SHA256
    assert manifest["quantized"] is False
    assert manifest["policy_changed"] is False
    assert sha256(ONNX_PATH) == manifest["onnx_sha256"]
    old = json.loads((REPO / "training/gym-maskable/runs/phase2-c1-confirm/result.json").read_text(encoding="utf-8"))
    passed = json.loads((REPO / "training/gym-maskable/runs/phase2-c1-v2-accept-662/result.json").read_text(encoding="utf-8"))
    assert old["status"] == "未定"
    assert passed["status"] == "通過"
    assert passed["program"] == "dd4260a232a6b6fcd8557e27b6b34a7312680c00"
    recorded = json.loads((PROTOTYPE / "parity.json").read_text(encoding="utf-8"))
    assert recorded["weight_sha256"] == EXPECTED_SHA256
    assert recorded["onnx_sha256"] == manifest["onnx_sha256"]
    found = {}
    rows = []
    worst = None
    for seed in (80, 81):
        got, walked, candidate = walk(policy, actor, seed)
        rows.extend(walked)
        for key, value in got.items():
            found.setdefault(key, value)
        if worst is None or (candidate and candidate["logit_abs"] > worst["logit_abs"]):
            worst = candidate
        if all(name in found for name in ("opening", "attack", "block", "pending")):
            break
    missing = [name for name in ("opening", "attack", "block", "pending") if name not in found]
    assert not missing, missing
    mismatches = [row for row in rows if row["action"] != row["reference_action"]]
    assert not mismatches, mismatches
    for name in ("opening", "attack", "block", "pending"):
        assert found[name]["legal"] > 1
        assert found[name]["action"] == found[name]["reference_action"]
        assert found[name]["action"] == recorded["kinds"][name]["action"]
        assert found[name]["logit_abs"] < LEGAL_LOGIT_ABS
        assert found[name]["prob_abs"] < LEGAL_LOGIT_ABS
        assert np.isfinite(found[name]["value"])
    assert max(row["logit_abs"] for row in rows) < LEGAL_LOGIT_ABS
    stored = np.load(CASE_DIR / "worst-logit-gap.npz")
    replay = compare_position(policy, actor, stored["obs"], stored["mask"])
    assert replay["action"] == replay["reference_action"] == 520
    assert replay["logit_abs"] < LEGAL_LOGIT_ABS


def test_export_stays_outside_the_committed_files(policy):
    with tempfile.TemporaryDirectory() as tmp:
        folder = Path(tmp)
        graph = folder / "retrain1.onnx"
        manifest = folder / "manifest.json"
        export_graph(graph, manifest)
        assert graph.is_file() and manifest.is_file()
        assert not graph.is_relative_to(PROTOTYPE)
        actor = OnnxActor(graph, manifest)
        stored = np.load(CASE_DIR / "worst-logit-gap.npz")
        replay = compare_position(policy, actor, stored["obs"], stored["mask"])
    assert replay["action"] == replay["reference_action"] == 520
    assert replay["logit_abs"] < LEGAL_LOGIT_ABS


def hidden_from_page(payload: dict) -> None:
    assert "obs" not in payload and "mask" not in payload
    assert payload["fault"] is None
    players = payload["table"]["players"]
    assert players[payload["modelSeat"]]["hand"] is None
    assert players[payload["viewer"]]["hand"]
    blob = json.dumps(payload, ensure_ascii=False)
    assert '"uid"' not in blob
    assert re.search(r'"(?:0|1)-\d+"', blob) is None


def exercise_page(actor) -> None:
    from http.server import ThreadingHTTPServer

    from retrain1_prototype_server import Match, make_handler

    match = Match(actor)
    try:
        state = match.start("human", 80, 0, 0)
        hidden_from_page(state)
        assert state["yourTurn"] is True
        assert state["metrics"]["model_steps"] >= 1
        assert state["metrics"]["load_ms"] > 0
        assert state["metrics"]["last_step_ms"] > 0
        assert state["metrics"]["python_rss_mb"] > 0
        assert state["metrics"]["engine_rss_mb"] > 0
        state = match.act(state["actions"][0]["index"])
        hidden_from_page(state)
        labels = [row["label"] for row in state["actions"]]
        assert "下一階段" in labels and "額外抽牌" in labels
    finally:
        match.close()
    server = ThreadingHTTPServer(("127.0.0.1", 0), make_handler(actor))
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    host, port = server.server_address
    try:
        page = urllib.request.urlopen(f"http://{host}:{port}/", timeout=10).read().decode("utf-8")
        assert "retrain-1／32768 白劍研究對戰" in page
        assert "if (busy) return" in page
        request = urllib.request.Request(
            f"http://{host}:{port}/api/match",
            data=json.dumps({"mode": "human", "seed": 80, "modelSeat": 0, "first": 0}).encode("utf-8"),
            headers={"Content-Type": "application/json"},
        )
        remote = json.loads(urllib.request.urlopen(request, timeout=30).read().decode("utf-8"))
        hidden_from_page(remote)
    finally:
        server.shutdown()
        thread.join(timeout=5)


def parallel_results(call) -> list[tuple[str, object]]:
    barrier = threading.Barrier(2)
    found: list[tuple[str, object]] = []
    lock = threading.Lock()

    def run() -> None:
        barrier.wait()
        try:
            value = call()
        except Exception as error:
            outcome: tuple[str, object] = ("err", f"{type(error).__name__}: {error}")
        else:
            outcome = ("ok", value)
        with lock:
            found.append(outcome)

    threads = [threading.Thread(target=run) for _ in range(2)]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join()
    return found


def test_one_match_rejects_a_second_operation(actor):
    from retrain1_prototype_server import Match, MatchBusy, make_handler
    from http.server import ThreadingHTTPServer

    match = Match(actor)
    try:
        state = match.start("human", 80, 0, 0)
        keep = next(row["index"] for row in state["actions"] if row["label"] == "保留這手牌")
        results = parallel_results(lambda: match.act(keep))
        assert sorted(kind for kind, _value in results) == ["err", "ok"]
        error = next(value for kind, value in results if kind == "err")
        assert isinstance(error, str) and "MatchBusy" in error
        done = next(value for kind, value in results if kind == "ok")
        assert isinstance(done, dict)
        assert done["fault"] is None
        assert sum(1 for line in done["log"] if line.startswith("你 ")) == 1
        assert any(line.startswith("你 保留這手牌") for line in done["log"])
        try:
            match._one()
            match._gate.release()
        except MatchBusy:
            raise AssertionError("the match lock stayed held")
    finally:
        match.close()

    server = ThreadingHTTPServer(("127.0.0.1", 0), make_handler(actor))
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    host, port = server.server_address
    try:
        opener = urllib.request.Request(
            f"http://{host}:{port}/api/match",
            data=json.dumps({"mode": "human", "seed": 80, "modelSeat": 0, "first": 0}).encode("utf-8"),
            headers={"Content-Type": "application/json"},
        )
        opened = json.loads(urllib.request.urlopen(opener, timeout=30).read().decode("utf-8"))
        keep = next(row["index"] for row in opened["actions"] if row["label"] == "保留這手牌")
        body = json.dumps({"index": keep}).encode("utf-8")

        def post() -> dict:
            request = urllib.request.Request(
                f"http://{host}:{port}/api/act", data=body,
                headers={"Content-Type": "application/json"},
            )
            try:
                with urllib.request.urlopen(request, timeout=30) as response:
                    return {"code": response.status, "body": json.loads(response.read().decode("utf-8"))}
            except urllib.error.HTTPError as error:
                return {"code": error.code, "body": json.loads(error.read().decode("utf-8"))}

        results = parallel_results(post)
        codes = sorted(item["code"] for _kind, item in results)
        assert codes == [200, 409], results
        rejected = next(item["body"] for _kind, item in results if item["code"] == 409)
        assert rejected["error"] == "對局正在處理上一個操作"
        accepted = next(item["body"] for _kind, item in results if item["code"] == 200)
        assert accepted["fault"] is None
        assert sum(1 for line in accepted["log"] if line.startswith("你 ")) == 1
    finally:
        server.shutdown()
        thread.join(timeout=5)


if __name__ == "__main__":
    before = record_bytes()
    policy = load_reference()
    actor = OnnxActor()
    test_the_committed_graph_matches_pytorch(policy, actor)
    test_export_stays_outside_the_committed_files(policy)
    exercise_page(actor)
    test_one_match_rejects_a_second_operation(actor)
    assert record_bytes() == before
    print("retrain-1 prototype parity ok")

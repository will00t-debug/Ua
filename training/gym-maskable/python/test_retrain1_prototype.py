"""Retrain-1's exported graph against the frozen PyTorch policy.

One white-sword game supplies the opening, an attack, a block, and a pending
choice. A differing deterministic action is saved and fails. A small ONNX
Runtime numeric gap is recorded with the position that produced it.
"""

from __future__ import annotations

import json
import os
import re
import subprocess
import sys
import threading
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


def test_the_frozen_weight_and_four_decisions_agree():
    assert require_weight() == EXPECTED_SHA256
    assert sha256(WEIGHT) == EXPECTED_SHA256
    old = json.loads((REPO / "training/gym-maskable/runs/phase2-c1-confirm/result.json").read_text(encoding="utf-8"))
    passed = json.loads((REPO / "training/gym-maskable/runs/phase2-c1-v2-accept-662/result.json").read_text(encoding="utf-8"))
    assert old["status"] == "未定"
    assert passed["status"] == "通過"
    assert passed["program"] == "dd4260a232a6b6fcd8557e27b6b34a7312680c00"
    policy = load_reference()
    export_graph()
    actor = OnnxActor()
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
    if mismatches or (worst and worst["logit_abs"] > LEGAL_LOGIT_ABS):
        CASE_DIR.mkdir(parents=True, exist_ok=True)
        if worst is not None:
            np.savez_compressed(
                CASE_DIR / "worst-logit-gap.npz",
                obs=worst["obs"], mask=worst["mask"],
            )
        (CASE_DIR / "mismatches.json").write_text(json.dumps([
            {key: value for key, value in row.items() if key not in ("obs", "mask")}
            for row in mismatches
        ], ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    assert not mismatches
    for name in ("opening", "attack", "block", "pending"):
        assert found[name]["legal"] > 1
        assert found[name]["action"] == found[name]["reference_action"]
        assert found[name]["logit_abs"] < LEGAL_LOGIT_ABS
        assert found[name]["prob_abs"] < LEGAL_LOGIT_ABS
        assert np.isfinite(found[name]["value"])
    summary = {
        "weight_sha256": EXPECTED_SHA256,
        "onnx_sha256": sha256(ONNX_PATH),
        "decisions": len(rows),
        "max_logit_abs": max(row["logit_abs"] for row in rows),
        "max_prob_abs": max(row["prob_abs"] for row in rows),
        "max_value_abs": max(row["value_abs"] for row in rows),
        "max_step_ms": round(max(row["elapsed_s"] for row in rows) * 1000, 3),
        "load_ms": round(actor.load_s * 1000, 3),
        "kinds": {
            name: {key: found[name][key] for key in (
                "seed", "step", "action", "reference_action", "logit_abs", "prob_abs",
                "value_abs", "legal", "phase", "pending",
            )}
            for name in ("opening", "attack", "block", "pending")
        },
    }
    if worst is not None:
        CASE_DIR.mkdir(parents=True, exist_ok=True)
        kept = {key: value for key, value in worst.items() if key not in ("obs", "mask")}
        (CASE_DIR / "worst-logit-gap.json").write_text(
            json.dumps(kept, ensure_ascii=False, indent=2) + "\n", encoding="utf-8",
        )
        np.savez_compressed(CASE_DIR / "worst-logit-gap.npz", obs=worst["obs"], mask=worst["mask"])
    (REPO / "training/gym-maskable/prototype/parity.json").write_text(
        json.dumps(summary, ensure_ascii=False, indent=2) + "\n", encoding="utf-8",
    )
    assert summary["max_logit_abs"] < LEGAL_LOGIT_ABS
    assert json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))["quantized"] is False
    exercise_page(actor)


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
    # The parity process still holds the PyTorch reference. Measure the page
    # in a process that loads only the ONNX graph.
    subprocess.check_call([sys.executable, "-c", """
import json, sys
sys.path.insert(0, "training/gym-maskable/python")
from retrain1_runtime import OnnxActor
from retrain1_prototype_server import Match
actor = OnnxActor()
match = Match(actor)
state = match.start("human", 80, 0, 0)
state = match.act(state["actions"][0]["index"])
match.close()
document = {"seed": 80, "mode": "human", "model_seat": 0, "first": 0, **state["metrics"]}
open("training/gym-maskable/prototype/metrics.json", "w", encoding="utf-8").write(
    json.dumps(document, indent=2) + "\\n")
"""])


if __name__ == "__main__":
    test_the_frozen_weight_and_four_decisions_agree()
    print("retrain-1 prototype parity ok")

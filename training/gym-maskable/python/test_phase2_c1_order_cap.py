"""The order-cap repair keeps frozen weights and stops diagnostic files from colliding."""

from __future__ import annotations

import base64
import hashlib
import json
import os
import subprocess
import sys
import tempfile
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
import torch

PYTHON = Path(__file__).resolve().parent
REPO = PYTHON.parents[2]
os.environ["PYTHONPATH"] = str(PYTHON) + os.pathsep + os.environ.get("PYTHONPATH", "")
sys.path.insert(0, str(PYTHON))
os.chdir(REPO)

from gym_union_arena.env import write_diagnostic_file  # noqa: E402

FROZEN = {
    "before": {
        "action": 36,
        "value_bits": "02a0293f",
        "logits_sha": "070432ff51b566c9b22f1aa826aaa8a57b7ebbc0c8580daf2b0882f91e1ecdca",
    },
    "boundary8": {
        "action": 3608,
        "value_bits": "59bfcf3e",
        "logits_sha": "c6bf139928ef62671eb20c854d64f5785a331739a337f4ba7f85f8956849a4ed",
    },
    "opening": {
        "action": 3,
        "value_bits": "e4f8b13d",
        "logits_sha": "8a09f28d67bad6da9fb6c20b9c20c11684454bb1860f38453dfde16272d3db2c",
    },
}
CASES = (
    {"match_seed": 9001, "seat": 0, "first": 0, "error": "case-a"},
    {"match_seed": 9002, "seat": 1, "first": 0, "error": "case-b"},
    {"match_seed": 9003, "seat": 0, "first": 1, "error": "case-c"},
    {"match_seed": 9004, "seat": 1, "first": 1, "error": "case-d"},
)


def positions():
    raw = subprocess.check_output(
        ["node", "training/gym-maskable/order-cap-case.mjs", "--dump"],
        cwd=REPO,
    )
    return json.loads(raw)


def test_frozen_retrain_reads_the_same_action_logits_and_value():
    from eval_phase2_round5 import load_policy
    from eval_phase2_strength import registered_lines
    from train_phase2_c1_seeds import schema_v3

    schema = schema_v3()
    assert schema["version"] == 3
    assert schema["obsDim"] == 107778
    assert schema["actionDim"] == 4257
    policy = load_policy({
        "id": "retrain-1-ppo",
        "kind": "C",
        "line": 1,
        "stage": "ppo",
        "path": REPO / "training/gym-maskable/runs/phase2-c1-retrain/retrain-1/step-32768.zip",
    }, schema, registered_lines())
    policy.set_training_mode(False)
    width = int(schema["actionDim"])
    for row in positions():
        expected = FROZEN[row["name"]]
        obs = np.frombuffer(base64.b64decode(row["obs"]), dtype=np.float32).copy()
        assert obs.shape == (107778,)
        mask = np.zeros(width, dtype=bool)
        mask[np.asarray(row["indices"], dtype=int)] = True
        with torch.no_grad():
            distribution = policy.get_distribution(
                torch.as_tensor(obs).unsqueeze(0),
                torch.as_tensor(mask).unsqueeze(0),
            )
            action = int(np.asarray(distribution.get_actions(deterministic=True)).reshape(-1)[0])
            logits = distribution.distribution.logits.detach().cpu().numpy().reshape(-1).astype(np.float32)
            value = policy.predict_values(torch.as_tensor(obs).unsqueeze(0)).detach().cpu().numpy().reshape(-1)
        assert action == expected["action"]
        assert bool(mask[action])
        assert hashlib.sha256(logits.tobytes()).hexdigest() == expected["logits_sha"]
        # The actor is bit-stable. The value head can differ in the last bits across CPUs.
        want = np.frombuffer(bytes.fromhex(expected["value_bits"]), dtype="<f4")[0]
        got = np.float32(value[0])
        assert abs(float(got) - float(want)) <= 1e-5, (row["name"], float(got), float(want))


def saved(directory: Path, now, case: dict) -> dict:
    payload = {"reason": "representation", **case}
    path = write_diagnostic_file(directory, "representation", payload, now)
    return json.loads(path.read_text(encoding="utf-8"))


def assert_four(directory: Path):
    files = sorted(directory.glob("*.json"))
    assert len(files) == 4
    assert len({path.name for path in files}) == 4
    found = {}
    for path in files:
        body = json.loads(path.read_text(encoding="utf-8"))
        found[body["match_seed"]] = body
    for case in CASES:
        body = found[case["match_seed"]]
        assert body["seat"] == case["seat"]
        assert body["first"] == case["first"]
        assert body["error"] == case["error"]


def test_same_second_diagnostics_do_not_overwrite():
    moment = time.gmtime(1_700_000_000)
    with tempfile.TemporaryDirectory() as raw:
        directory = Path(raw)
        for case in CASES:
            saved(directory, moment, case)
        assert_four(directory)
    with tempfile.TemporaryDirectory() as raw:
        directory = Path(raw)
        barrier = threading.Barrier(4)

        def one(case):
            barrier.wait()
            saved(directory, moment, case)

        with ThreadPoolExecutor(max_workers=4) as pool:
            list(pool.map(one, CASES))
        assert_four(directory)
    source = (PYTHON / "gym_union_arena" / "env.py").read_text(encoding="utf-8")
    assert "write_diagnostic_file" in source
    assert '{os.getpid()}.json' not in source


if __name__ == "__main__":
    test_frozen_retrain_reads_the_same_action_logits_and_value()
    test_same_second_diagnostics_do_not_overwrite()
    print("order cap repair ok")

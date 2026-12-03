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


def ordered_float32(value) -> int:
    bits = int(np.float32(value).view(np.uint32))
    if bits & 0x80000000:
        return (~bits) & 0xFFFFFFFF
    return bits | 0x80000000


def ulp_distance(actual, expected) -> int:
    return abs(ordered_float32(actual) - ordered_float32(expected))


def ordered_array(values: np.ndarray) -> np.ndarray:
    bits = np.ascontiguousarray(values, dtype=np.float32).view(np.uint32)
    negative = (bits & np.uint32(0x80000000)) != 0
    ordered = np.where(
        negative,
        np.bitwise_xor(bits, np.uint32(0xFFFFFFFF)),
        np.bitwise_or(bits, np.uint32(0x80000000)),
    )
    return ordered.astype(np.int64)


def worst_gap(actual, expected) -> dict:
    left = np.ascontiguousarray(actual, dtype=np.float32).reshape(-1)
    right = np.ascontiguousarray(expected, dtype=np.float32).reshape(-1)
    assert left.shape == right.shape
    ulps = np.abs(ordered_array(left) - ordered_array(right))
    index = int(np.argmax(ulps))
    return {
        "differing": int(np.count_nonzero(ulps)),
        "max_abs": float(np.max(np.abs(left.astype(np.float64) - right.astype(np.float64)))),
        "max_ulp": int(ulps[index]),
        "worst": f"index={index} {value_line('worst', left[index], right[index])}",
    }


# Cross-environment bounds are the measured gap, not a wider allowance.
# Run 47160047616 (AMD EPYC 7763) and run 47160865231 (AMD EPYC 9V74), both
# torch 2.15.0+cpu with 1 thread, produced the same bits: value ULP 1, 2, 1
# and logit ULP 0, 14, 0. The worst logit moved by 1.6689300537109375e-06.
# Same-environment scores were exact on both runners.
CROSS_ENV_VALUE_ULP = 2
CROSS_ENV_LOGIT_ULP = 14


def value_line(name: str, actual, expected) -> str:
    got = np.float32(actual)
    want = np.float32(expected)
    got_bits = int(got.view(np.uint32))
    want_bits = int(want.view(np.uint32))
    return (
        f"value {name} actual={float(got)!r} bits={got_bits:08x} bytes={got.tobytes().hex()} "
        f"expected={float(want)!r} bits={want_bits:08x} bytes={want.tobytes().hex()} "
        f"abs={abs(float(got) - float(want))!r} ulp={ulp_distance(got, want)}"
    )


def runtime_line() -> str:
    cpu = "unknown"
    cpuinfo = Path("/proc/cpuinfo")
    if cpuinfo.exists():
        for line in cpuinfo.read_text(encoding="utf-8", errors="replace").splitlines():
            if line.lower().startswith("model name"):
                cpu = line.split(":", 1)[1].strip()
                break
    return (
        f"runtime torch={torch.__version__} cpu={cpu} "
        f"threads={torch.get_num_threads()} interop={torch.get_num_interop_threads()} "
        f"omp={os.environ.get('OMP_NUM_THREADS')} mkl={os.environ.get('MKL_NUM_THREADS')}"
    )


def observation_and_mask(row: dict, width: int):
    obs = np.frombuffer(base64.b64decode(row["obs"]), dtype=np.float32).copy()
    assert obs.shape == (107778,)
    mask = np.zeros(width, dtype=bool)
    mask[np.asarray(row["indices"], dtype=int)] = True
    return obs, mask


def score_once(policy, obs, mask):
    """One forward. Logits and value come from that same pass."""
    obs_t = torch.as_tensor(obs).unsqueeze(0)
    mask_t = torch.as_tensor(mask).unsqueeze(0)
    with torch.no_grad():
        logits, value = policy.score_observation(obs_t, mask_t)
        distribution = policy._distribution(logits, mask_t)
        action = int(np.asarray(distribution.get_actions(deterministic=True)).reshape(-1)[0])
        logit_np = distribution.distribution.logits.detach().cpu().numpy().reshape(-1).astype(np.float32, copy=False)
        value_np = np.float32(value.detach().cpu().numpy().reshape(-1)[0])
        probs = distribution.distribution.probs.detach().cpu().numpy().reshape(-1).astype(np.float32, copy=False)
    return action, logit_np, value_np, probs


def test_frozen_retrain_reads_the_same_action_logits_and_value():
    from eval_phase2_round5 import load_policy
    from eval_phase2_strength import registered_lines
    from train_phase2_c1_seeds import schema_v3

    print(runtime_line())
    schema = schema_v3()
    assert schema["version"] == 3
    assert schema["obsDim"] == 107778
    assert schema["actionDim"] == 4257
    report = positions()
    assert report["prerepair"] == "87a415b401e38279aa46dfd0fe79eac199c83cbf"
    policy = load_policy({
        "id": "retrain-1-ppo",
        "kind": "C",
        "line": 1,
        "stage": "ppo",
        "path": REPO / "training/gym-maskable/runs/phase2-c1-retrain/retrain-1/step-32768.zip",
    }, schema, registered_lines())
    policy.set_training_mode(False)
    width = int(schema["actionDim"])
    stored_logits = json.loads((PYTHON / "order-cap-logits-ref.json").read_text(encoding="utf-8"))
    problems = []
    for row in report["rows"]:
        reference = FROZEN[row["name"]]
        assert row["equal"] is True
        assert row["mismatch"] == 0
        assert row["obsSha"] == row["beforeObsSha"]
        assert row["maskSha"] == row["beforeMaskSha"]
        obs, mask = observation_and_mask(row, width)
        assert hashlib.sha256(obs.tobytes()).hexdigest() == row["obsSha"]
        # The repaired observation is the pre-repair observation. Score each copy.
        before_action, before_logits, before_value, _before_probs = score_once(policy, obs, mask)
        after_action, after_logits, after_value, _after_probs = score_once(policy, obs.copy(), mask.copy())
        same_value = value_line(f"{row['name']} same-environment", after_value, before_value)
        print(same_value)
        assert before_action == after_action, row["name"]
        assert before_logits.tobytes() == after_logits.tobytes(), row["name"]
        assert before_value.tobytes() == after_value.tobytes(), same_value
        assert after_action == reference["action"], row["name"]
        assert bool(mask[after_action])
        logit_sha = hashlib.sha256(after_logits.tobytes()).hexdigest()
        stored = np.frombuffer(bytes.fromhex(reference["value_bits"]), dtype="<f4")[0]
        other = value_line(f"{row['name']} other-machine-reference", after_value, stored)
        print(other)
        if ulp_distance(after_value, stored) > CROSS_ENV_VALUE_ULP:
            problems.append(other)
        reference_logits = np.frombuffer(base64.b64decode(stored_logits[row["name"]]), dtype=np.float32)
        gap = worst_gap(after_logits, reference_logits)
        logit_line = (
            f"logits {row['name']} other-machine-reference sha={logit_sha} "
            f"expected_sha={reference['logits_sha']} differing={gap['differing']} "
            f"max_abs={gap['max_abs']!r} max_ulp={gap['max_ulp']} {gap['worst']}"
        )
        print(logit_line)
        if gap["max_ulp"] > CROSS_ENV_LOGIT_ULP:
            problems.append(logit_line)
    nine = report["nine"]
    assert nine["oldError"] == "order-cap: 9"
    assert nine["orderChoices"] == 9
    obs, mask = observation_and_mask(nine, width)
    action, logits, value, probs = score_once(policy, obs, mask)
    assert np.isfinite(logits).all()
    assert np.isfinite(value)
    assert np.isfinite(probs).all()
    assert np.all(probs >= 0)
    assert abs(float(probs.sum()) - 1.0) < 1e-6
    assert float(probs[~mask].sum()) == 0.0
    assert bool(mask[action])
    print(
        f"nine-candidate action={action} value={float(value)!r} "
        f"bits={int(np.float32(value).view(np.uint32)):08x} "
        f"prob_sum={float(probs.sum())!r} legal={int(mask.sum())}"
    )
    assert not problems, "\n".join(problems)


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

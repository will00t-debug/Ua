"""Policy checks that do not ask the live engine for a second position."""

from __future__ import annotations

import os
import sys
from pathlib import Path

import numpy as np
import torch as th
from gymnasium import spaces

PYTHON = Path(__file__).resolve().parent
os.environ["PYTHONPATH"] = str(PYTHON) + os.pathsep + os.environ.get("PYTHONPATH", "")
sys.path.insert(0, str(PYTHON))

from gym_union_arena.entity_policy import EntityCandidatePolicy
from gym_union_arena.search_interface import SearchNotConnected, propose_lookahead
from gym_union_arena.value_contract import Round6ValueRefused, assert_not_round6_value


def schema_from_node():
    import json
    import subprocess
    raw = subprocess.check_output(
        ["node", "--input-type=module", "-e",
         "import {schema} from './training/gym-maskable/entity.mjs'; process.stdout.write(JSON.stringify(schema()))"],
        cwd=str(PYTHON.parents[2]),
    )
    return json.loads(raw)


SCHEMA = schema_from_node()


def policy(backbone="transformer", seed=195400):
    th.manual_seed(seed)
    obs_space = spaces.Box(low=-np.inf, high=np.inf, shape=(int(SCHEMA["obsDim"]),), dtype=np.float32)
    act_space = spaces.Discrete(int(SCHEMA["actionDim"]))
    return EntityCandidatePolicy(
        obs_space, act_space, lambda _progress: 1e-4, schema=SCHEMA, backbone=backbone,
    )


def blank_observation(candidates):
    spec = SCHEMA
    obs = np.zeros(int(spec["obsDim"]), dtype=np.float32)
    obs[int(spec["entityCount"])] = 3
    obs[int(spec["candidateCount"])] = len(candidates)
    entity = int(spec["entityDim"])
    # Three distinct entity rows so a pointer change is visible.
    for index in range(3):
        start = int(spec["entities"]) + index * entity
        obs[start] = 1
        obs[start + 1 + index] = 1
        obs[start + 20] = (index + 1) / 5
    cand = int(spec["candidateDim"])
    pointer = int(spec["pointerDim"])
    for slot, (action, source) in enumerate(candidates):
        feat = int(spec["candidates"]) + slot * cand
        obs[feat + (action % cand)] = 1
        obs[feat + cand - 1] = 1
        ptr = int(spec["pointers"]) + slot * pointer
        obs[ptr:ptr + pointer] = -1
        obs[ptr + int(spec["pointerSource"])] = source
        obs[int(spec["actionIndex"]) + slot] = action
    for slot in range(len(candidates), int(spec["maxCandidates"])):
        ptr = int(spec["pointers"]) + slot * pointer
        obs[ptr:ptr + pointer] = -1
        obs[int(spec["actionIndex"]) + slot] = -1
    return obs


def mask_of(candidates):
    mask = np.zeros(int(SCHEMA["actionDim"]), dtype=bool)
    for action, _source in candidates:
        mask[action] = True
    return mask


def test_candidate_reorder_keeps_probabilities():
    model = policy()
    model.set_training_mode(False)
    left_rows = [(4, 0), (11, 1), (90, 2)]
    right_rows = [left_rows[2], left_rows[0], left_rows[1]]
    left = th.as_tensor(blank_observation(left_rows)).unsqueeze(0)
    right = th.as_tensor(blank_observation(right_rows)).unsqueeze(0)
    mask = mask_of(left_rows)
    with th.no_grad():
        first = model.get_distribution(left, mask).distribution.probs
        second = model.get_distribution(right, mask).distribution.probs
    assert th.allclose(first, second, atol=1e-6)
    assert th.isfinite(first).all()


def test_train_and_eval_match_with_dropout_zero():
    model = policy(seed=195401)
    rows = [(3, 0), (8, 2)]
    obs = th.as_tensor(blank_observation(rows)).unsqueeze(0)
    mask = mask_of(rows)
    model.set_training_mode(True)
    train_logits, train_value = model.score_observation(obs, mask)
    model.set_training_mode(False)
    eval_logits, eval_value = model.score_observation(obs, mask)
    assert th.equal(train_logits, eval_logits)
    assert th.equal(train_value, eval_value)


def test_save_load_and_finite_gradient():
    model = policy(seed=195402)
    rows = [(6, 1), (15, 0), (40, 2)]
    obs = th.as_tensor(blank_observation(rows)).unsqueeze(0)
    mask = th.as_tensor(mask_of(rows)).unsqueeze(0)
    actions = th.tensor([15])
    values, log_prob, entropy = model.evaluate_actions(obs, actions, mask)
    assert th.isfinite(values).all()
    assert th.isfinite(log_prob).all()
    assert th.isfinite(entropy).all()
    loss = -log_prob.mean() + values.pow(2).mean()
    loss.backward()
    saw = False
    for name, parameter in model.named_parameters():
        if parameter.grad is None:
            continue
        assert th.isfinite(parameter.grad).all(), name
        if parameter.grad.abs().sum() > 0:
            saw = True
    assert saw
    before = {key: value.detach().clone() for key, value in model.state_dict().items()}
    again = policy(seed=195499)
    again.load_state_dict(before)
    model.set_training_mode(False)
    again.set_training_mode(False)
    with th.no_grad():
        left, left_value = model.score_observation(obs, mask)
        right, right_value = again.score_observation(obs, mask)
    assert th.equal(left, right)
    assert th.equal(left_value, right_value)


def test_mask_mismatch_and_round6_value_are_refused():
    model = policy(seed=195403)
    rows = [(2, 0)]
    obs = th.as_tensor(blank_observation(rows)).unsqueeze(0)
    wrong = np.zeros(int(SCHEMA["actionDim"]), dtype=bool)
    wrong[7] = True
    try:
        model.score_observation(obs, wrong)
    except RuntimeError as error:
        assert "do not match" in str(error)
    else:
        raise AssertionError("a foreign mask was accepted")
    fake = {"mlp_extractor.value_net.0.weight": th.zeros(64, 4982)}
    try:
        assert_not_round6_value(fake)
    except Round6ValueRefused:
        pass
    else:
        raise AssertionError("round-6 value weights were accepted")
    try:
        propose_lookahead({"logits": [0.1]}, 0.2)
    except SearchNotConnected:
        pass
    else:
        raise AssertionError("lookahead was connected")


def test_same_head_on_the_mlp_backbone():
    transformer = policy("transformer", 195404)
    mlp = policy("mlp", 195404)
    assert type(transformer.candidate_head) is type(mlp.candidate_head)
    rows = [(5, 2), (9, 1)]
    obs = th.as_tensor(blank_observation(rows)).unsqueeze(0)
    mask = mask_of(rows)
    with th.no_grad():
        logits, value = mlp.score_observation(obs, mask)
    assert th.isfinite(logits).all() and th.isfinite(value).all()
    assert mlp.value_contract()["not_a_probability"] is True


if __name__ == "__main__":
    test_candidate_reorder_keeps_probabilities()
    test_train_and_eval_match_with_dropout_zero()
    test_save_load_and_finite_gradient()
    test_mask_mismatch_and_round6_value_are_refused()
    test_same_head_on_the_mlp_backbone()
    print("entity policy checks passed")

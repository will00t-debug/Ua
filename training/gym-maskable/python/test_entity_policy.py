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


def fixture():
    import json
    import subprocess
    raw = subprocess.check_output(
        ["node", "training/gym-maskable/hand-swap-fixture.mjs"],
        cwd=str(PYTHON.parents[2]),
    )
    return json.loads(raw)


FIXTURE = None


def load_fixture():
    global FIXTURE
    if FIXTURE is None:
        FIXTURE = fixture()
    return FIXTURE


def decode_obs(payload):
    import base64
    raw = base64.b64decode(payload["obs"])
    obs = np.frombuffer(raw, dtype="<f4").copy()
    mask = np.frombuffer(base64.b64decode(payload["mask"]), dtype=np.uint8).astype(bool).copy()
    return obs, mask


def test_cardless_log_odds_follow_the_position():
    built = load_fixture()["mulligan"]
    assert built["cardless"] is True
    obs, mask = decode_obs(built)
    keep = int(built["keep"])
    redraw = int(built["redraw"])
    assert mask[keep] and mask[redraw]
    start = int(SCHEMA["entities"]) + int(built["handEntity"]) * int(SCHEMA["entityDim"])
    low = obs.copy()
    high = obs.copy()
    high[int(SCHEMA["entities"]) + int(built["energyAt"])] = 1
    card = start + int(built["cardAt"])
    low[card:card + 13] = 0
    low[card] = 1
    high[card:card + 13] = 0
    high[card + 5] = 1
    batch = th.tensor(np.stack([low, high]), dtype=th.float32)
    masks = np.stack([mask, mask])
    target = th.tensor([1.0, -1.0])
    for backbone in ("mlp", "transformer"):
        model = policy(backbone, 195411)
        model.set_training_mode(False)
        leaf = th.tensor(obs, dtype=th.float32).unsqueeze(0)
        leaf.requires_grad_(True)
        logits, _value = model.score_observation(leaf, mask)
        log_odds = logits[0, keep] - logits[0, redraw]
        log_odds.backward()
        grad = leaf.grad[0, start:start + int(SCHEMA["entityDim"])]
        assert th.isfinite(grad).all()
        assert float(grad.abs().sum()) > 1e-4
        changed = obs.copy()
        changed[int(SCHEMA["entities"]) + int(built["energyAt"])] += 1
        with th.no_grad():
            shifted, _value = model.score_observation(th.as_tensor(changed).unsqueeze(0), mask)
        moved = float(shifted[0, keep] - shifted[0, redraw] - log_odds.detach())
        assert abs(moved) > 1e-6
        # A few steps show the position can drive the preference. The untrained
        # sign is not the claim.
        opt = th.optim.Adam([param for name, param in model.named_parameters() if "value" not in name], lr=1e-2)
        model.set_training_mode(True)
        last = None
        for _step in range(40):
            opt.zero_grad()
            fitted, _value = model.score_observation(batch, masks)
            last = fitted[:, keep] - fitted[:, redraw]
            loss = (last - target).pow(2).mean()
            loss.backward()
            opt.step()
        done = last.detach()
        assert float(done[0]) > 0.5 and float(done[1]) < -0.5


def test_hand_reorder_keeps_logits_probs_and_value():
    built = load_fixture()["swap"]
    assert built["handOrderClear"] and built["boardSlotKept"] and built["sourced"]
    before, before_mask = decode_obs(built["before"])
    after, after_mask = decode_obs(built["after"])
    for backbone in ("mlp", "transformer"):
        model = policy(backbone, 195412)
        model.set_training_mode(False)
        with th.no_grad():
            left_logits, left_value = model.score_observation(th.as_tensor(before).unsqueeze(0), before_mask)
            right_logits, right_value = model.score_observation(th.as_tensor(after).unsqueeze(0), after_mask)
            left_probs = model.get_distribution(th.as_tensor(before).unsqueeze(0), before_mask).distribution.probs[0]
            right_probs = model.get_distribution(th.as_tensor(after).unsqueeze(0), after_mask).distribution.probs[0]
        assert th.allclose(left_value, right_value, rtol=1e-4, atol=1e-4)
        for group in built["groups"]:
            for left_row, right_row in (
                (left_logits[0], right_logits[0]),
                (left_probs, right_probs),
            ):
                left_values = th.sort(left_row[group["before"]]).values
                right_values = th.sort(right_row[group["after"]]).values
                assert th.allclose(left_values, right_values, rtol=1e-4, atol=1e-4)


def test_unordered_select_and_ordered_group():
    spec = SCHEMA
    names = spec["entityNames"]

    def built(select, group):
        obs = np.zeros(int(spec["obsDim"]), dtype=np.float32)
        obs[int(spec["entityCount"])] = 3
        obs[int(spec["candidateCount"])] = 1
        entity = int(spec["entityDim"])
        role0 = names.index("role.0")
        card0 = names.index("card.0")
        for index in range(3):
            start = int(spec["entities"]) + index * entity
            obs[start] = 1
            obs[start + role0 + index] = 1
            obs[start + card0 + index] = 1
            obs[start + names.index("currentBp")] = (index + 1) / 5
        obs[int(spec["candidates"])] = 1
        pointer = int(spec["pointerDim"])
        obs[int(spec["pointers"]):int(spec["pointers"]) + pointer] = -1
        for slot, value in enumerate(select):
            obs[int(spec["pointers"]) + int(spec["pointerSelect"]) + slot] = value
        for slot, value in enumerate(group):
            obs[int(spec["pointers"]) + int(spec["pointerGroup"]) + slot] = value
        obs[int(spec["actionIndex"])] = 4
        for slot in range(1, int(spec["maxCandidates"])):
            at = int(spec["pointers"]) + slot * pointer
            obs[at:at + pointer] = -1
            obs[int(spec["actionIndex"]) + slot] = -1
        return obs

    mask = np.zeros(int(spec["actionDim"]), dtype=bool)
    mask[4] = True
    model = policy("mlp", 195413)
    model.set_training_mode(False)
    with th.no_grad():
        same_left, _value = model.score_observation(th.as_tensor(built([1, 2], [])).unsqueeze(0), mask)
        same_right, _value = model.score_observation(th.as_tensor(built([2, 1], [])).unsqueeze(0), mask)
        order_left, _value = model.score_observation(th.as_tensor(built([], [1, 2])).unsqueeze(0), mask)
        order_right, _value = model.score_observation(th.as_tensor(built([], [2, 1])).unsqueeze(0), mask)
    assert th.allclose(same_left, same_right, atol=1e-6)
    assert float((order_left - order_right).abs().max()) > 1e-5


def test_parameter_report_splits_actor_and_value():
    model = policy("transformer", 195414)
    report = model.parameter_report()
    named_value = sum(param.numel() for name, param in model.named_parameters() if "value" in name)
    assert report["value"] == named_value
    assert report["value"] > 0
    assert report["bc_updated"] == report["actor"]
    assert report["total"] == report["actor"] + report["value"]
    assert "value" not in "global_pool"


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
    test_cardless_log_odds_follow_the_position()
    test_hand_reorder_keeps_logits_probs_and_value()
    test_unordered_select_and_ordered_group()
    test_parameter_report_splits_actor_and_value()
    print("entity policy checks passed")

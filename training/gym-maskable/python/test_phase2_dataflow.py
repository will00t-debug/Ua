"""Data-flow checks for the entity env. No PPO run and no official games."""

from __future__ import annotations

import json
import os
import sys
from pathlib import Path

import numpy as np
import torch as th
from stable_baselines3.common.vec_env import SubprocVecEnv

PYTHON = Path(__file__).resolve().parent
REPO = PYTHON.parents[2]
os.environ["PYTHONPATH"] = str(PYTHON) + os.pathsep + os.environ.get("PYTHONPATH", "")
os.environ.setdefault("OMP_NUM_THREADS", "1")
sys.path.insert(0, str(PYTHON))
os.chdir(REPO)
th.set_num_threads(1)

from gym_union_arena.env import (  # noqa: E402
    LegalActionGuard,
    TrainingAbort,
    UnionArenaSingleDeckEnv,
    build_fault_record,
)
from gym_union_arena.paired_data import schema_from_node  # noqa: E402
from gym_union_arena.segment_journal import (  # noqa: E402
    SegmentJournal,
    discard_record,
    label_saved_run,
    resume_record,
    update_record,
)
from train_phase2_bc import make_policy  # noqa: E402
from train_phase2_ppo import actor_view, bc_path, load_bc  # noqa: E402
from train_round2 import sha256  # noqa: E402

SCHEMA2 = schema_from_node(REPO, 2)
SCHEMA3 = schema_from_node(REPO, 3)
OWNER = int(SCHEMA3["entities"]) + SCHEMA3["entityNames"].index("ownerMe")


def make_env(seed: int, *, version: int = 3, max_steps: int = 8, debug: bool = False, seat: int = 0):
    return LegalActionGuard(UnionArenaSingleDeckEnv(
        opponent="rule", representation="entity", entity_version=version,
        randomize_first=False, randomize_seat=False, seat=seat,
        max_steps=max_steps, timeout_s=60, seed_base=seed, debug=debug,
    ))


def legal_index(env) -> int:
    rows = env.catalog() if hasattr(env, "catalog") else env.env.catalog()
    chosen = next((row for row in rows if row["type"] not in ("next", "openingMulligan")), rows[0])
    return int(chosen["index"])


def test_journal_labels_gaps_and_appends():
    saved = json.loads((REPO / "training/gym-maskable/runs/phase2-round4/ppo/B-line-1/train.json").read_text())
    label = label_saved_run(saved)
    assert label["resumed_from"] == 24576
    assert label["unrecorded_before_step"] == 24576
    assert label["interaction_steps"] == "unrecorded"
    assert label["program"] == "unrecorded"
    assert label["recorded_updates"]["first_timesteps"] == 25088
    assert label["recorded_faults"] == []
    whole = label_saved_run(json.loads(
        (REPO / "training/gym-maskable/runs/phase2-round4/ppo/B-line-3/train.json").read_text()
    ))
    assert whole["unrecorded_before_step"] is None
    assert whole["recorded_updates"]["first_timesteps"] == 512
    path = REPO / "training/gym-maskable/runs/phase2-round4/journal-test.jsonl"
    if path.exists():
        path.unlink()
    journal = SegmentJournal(path)
    journal.append(resume_record(24576, [590000], "abc"))
    journal.append(update_record(
        learner_steps=25088, interaction_steps=512, rollout_steps=512,
        seeds=[590000], program="abc", elapsed_s=1.2, cumulative_s=1.2,
    ))
    journal.append(discard_record(
        interaction_steps=4, fault="representation", seeds=[590000], program="abc", cumulative_s=1.5,
    ))
    rows = journal.read()
    assert [row["kind"] for row in rows] == ["resume", "update", "discarded"]
    assert rows[0]["rng"] == "reset" and rows[0]["env_state"] == "reset"
    assert rows[0]["restored_match"] is False
    assert rows[0]["interaction_steps"] == "unrecorded"
    assert rows[0]["cumulative_s"] == "unrecorded"
    assert rows[1]["completed_update_steps"] == 25088
    assert rows[1]["valid_rollout_steps"] == 512
    assert rows[1]["incremental"]["valid_samples"] == "unrecorded"
    assert rows[1]["cumulative"]["model_steps"] == "unrecorded"
    assert rows[2]["discarded"] is True and rows[2]["valid_rollout_steps"] == 0
    explicit = update_record(
        learner_steps=512, interaction_steps=512, rollout_steps=512,
        seeds=[782000], program="abc", elapsed_s=2.0, cumulative_s=2.0,
        segment_id=2, valid_samples_delta=512, model_steps_delta=512,
        discarded_steps_delta=0, interaction_delta=512, elapsed_delta=2.0,
        valid_samples_total=512, model_steps_total=512, discarded_steps_total=0,
        interaction_total=512,
    )
    assert explicit["incremental"]["valid_samples"] == 512
    assert explicit["incremental"]["model_steps"] == 512
    assert explicit["cumulative"]["discarded_steps"] == 0
    assert explicit["cumulative"]["elapsed_s"] == 2.0
    assert explicit["incremental"]["elapsed_s"] == 2.0
    path.unlink()


def test_real_transitions_and_transfer():
    direct = None
    other = None
    finished = None
    vec = None
    try:
        direct = make_env(561100, max_steps=1)
        pre, info = direct.reset(seed=561100)
        assert info["encoded"] is True and info["seat"] == 0
        assert pre[OWNER] == 1.0
        action = legal_index(direct)
        post, reward, terminated, truncated, info = direct.step(action)
        assert reward == 0.0 and truncated and not terminated
        assert info["end_reason"] == "step_cap" and info["encoded"] is True
        assert not np.array_equal(pre, post)
        assert post[OWNER] == 1.0

        other = make_env(561100, max_steps=8, seat=1)
        swapped, swapped_info = other.reset(seed=561100)
        assert swapped_info["seat"] == 1 and swapped[OWNER] == 1.0
        assert not np.array_equal(pre, swapped)

        finished = make_env(561102, max_steps=8, debug=True)
        finished.reset(seed=561102)
        win, win_reward, win_done, win_cut, win_info = finished.debug_finish(finished.env.seat)
        assert win_reward == 1.0 and win_done and not win_cut
        assert win_info["encoded"] is True and win[OWNER] == 1.0
        assert not (win_cut and not win_done)
        loss_env = finished
        loss, loss_reward, loss_done, loss_cut, _loss_info = loss_env.debug_finish(1 - loss_env.env.seat)
        assert loss_reward == -1.0 and loss_done and not loss_cut
        assert np.array_equal(win, loss)

        held = direct.env._obs.copy()
        broken = make_env(561103, max_steps=8, debug=True)
        broken.reset(seed=561103)
        before = broken.env._obs.copy()
        broken.env.fail_next_view("outside-cap")
        try:
            broken.step(legal_index(broken))
            raise AssertionError("a representation failure returned a transition")
        except TrainingAbort as error:
            assert error.reason == "representation"
        assert np.array_equal(broken.env._obs, before)
        assert not np.allclose(broken.env._obs, 0)
        broken.close()
        broken = None

        def factory():
            return make_env(561101, max_steps=1, debug=True)

        vec = SubprocVecEnv([factory], start_method="spawn")
        vec._seeds = [561101]
        opened = np.asarray(vec.reset())
        masks = vec.env_method("action_masks")
        chosen = int(np.flatnonzero(masks[0])[0])
        reset_obs, rewards, dones, infos = vec.step(np.array([chosen]))
        info = infos[0]
        assert bool(dones[0]) and info["TimeLimit.truncated"] is True
        terminal = np.asarray(info["terminal_observation"])
        assert rewards[0] == 0.0
        assert not np.array_equal(terminal, reset_obs[0])
        assert not np.array_equal(terminal, opened[0])
        assert terminal[OWNER] == 1.0 and reset_obs[0][OWNER] == 1.0
        gamma = 0.5

        def value(obs):
            return float(np.sum(obs))

        assert value(terminal) != value(reset_obs[0])
        assert value(terminal) != value(opened[0])
        boot = float(rewards[0]) + gamma * value(terminal)
        assert abs(boot - gamma * value(terminal)) < 1e-6
        assert abs(boot - (gamma * value(reset_obs[0]))) > 1e-3
        assert abs(boot - (gamma * value(opened[0]))) > 1e-3
        normal_target = 1.0
        assert normal_target == win_reward
        assert abs(normal_target - (win_reward + gamma * value(win))) > 1e-3

        vec.env_method("fail_next_view", "outside-cap")
        try:
            vec.step(np.array([chosen]))
            raise AssertionError("the vector env stored a representation failure")
        except EOFError:
            pass
        vec = None
        assert held.shape == pre.shape

        schema_match = schema_from_node(REPO, 2)
        assert schema_match["version"] == 2 and schema_match["actionDim"] == 3815
        assert SCHEMA3["version"] == 3 and SCHEMA3["obsDim"] == SCHEMA2["obsDim"]
        assert SCHEMA3["outsideCap"] == 50 and SCHEMA3["actionDim"] > 3815
        fresh = make_env(561104, version=2, max_steps=8)
        old, _old_info = fresh.reset(seed=561104)
        old_mask = fresh.action_masks()
        fresh.close()
        fresh = make_env(561104, version=3, max_steps=8)
        new, _new_info = fresh.reset(seed=561104)
        assert np.array_equal(old, new)
        mask = fresh.action_masks()
        assert old_mask.shape == (3815,)
        assert mask.shape == (SCHEMA3["actionDim"],)
        assert int(mask.sum()) > 0
        assert np.array_equal(mask[:3815], old_mask)
        narrow = mask[:3815]
        for kind, line in (("B", 1), ("C", 1)):
            blob = load_bc(bc_path(kind, line))
            assert sha256(bc_path(kind, line))
            old_policy = make_policy(kind, SCHEMA2, int(blob["seed"]))
            new_policy = make_policy(kind, SCHEMA3, int(blob["seed"]))
            old_policy.load_state_dict(blob["state"])
            new_policy.load_state_dict(blob["state"])
            left = actor_view(old_policy, old, narrow)
            wide = np.zeros(SCHEMA3["actionDim"], dtype=bool)
            wide[:3815] = narrow
            right = actor_view(new_policy, new, wide)
            assert left["action"] == right["action"]
            assert np.allclose(left["logits"], right["logits"][:3815], rtol=0, atol=1e-5)
            assert np.allclose(right["logits"][3815:], -1e8)
        fresh.close()
        fresh = None
    finally:
        for env in (direct, other, finished):
            if env is not None:
                env.close()
        if vec is not None:
            try:
                vec.close()
            except (EOFError, BrokenPipeError, ConnectionResetError):
                pass


def test_fault_record_keeps_hidden_cards_out_of_the_summary():
    view = {
        "error": "Unproven front rest lock",
        "steps": 120,
        "engineSteps": 5,
        "shapes": ["chooseLifeEffect [key,type]"],
        "decision": "life-batch-order",
        "lastChoice": "chooseLifeEffect [key,type]",
        "obs": "model-observation",
        "debug": {
            "engineVersion": "ua-v2.0",
            "engineBehavior": "front-rest-lock-any-zone",
            "action": {"type": "chooseLifeEffect", "key": "1-36:entry:12"},
            "pending": {"kind": "life-batch-order"},
            "effectQueue": [],
            "rng": 17,
            "policyRng": 9,
            "program": "unrecorded",
            "packVersion": "v2-bleach-port-20261015",
            "before": {
                "version": "ua-v2.0",
                "packVersion": "v2-bleach-port-20261015",
                "rng": 17,
                "players": [{"deck": [{"uid": "1-36", "cardId": "UA08BT/BLC-1-085"}]}],
            },
        },
    }
    record = build_fault_record(view, "engine_error", view["error"], {"program": "abc"})
    assert record["program"] == "abc"
    assert record["debug"]["program"] == "abc"
    assert record["engine_version"] == "ua-v2.0"
    assert record["debug"]["action"]["key"] == "1-36:entry:12"
    assert record["debug"]["rng"] == 17
    assert record["debug"]["before"]["players"][0]["deck"][0]["uid"] == "1-36"
    assert record["debug"]["packVersion"] == "v2-bleach-port-20261015"
    assert "obs" not in record
    summary = json.dumps({key: value for key, value in record.items() if key != "debug"})
    assert "1-36" not in summary
    bare = build_fault_record({}, "engine_error", "", {"program": "abc"})
    assert bare["debug"] == "unrecorded"
    assert bare["program"] == "abc"
    assert bare["engine_version"] == "unrecorded"


if __name__ == "__main__":
    test_journal_labels_gaps_and_appends()
    test_real_transitions_and_transfer()
    test_fault_record_keeps_hidden_cards_out_of_the_summary()
    print("phase2 dataflow ok")

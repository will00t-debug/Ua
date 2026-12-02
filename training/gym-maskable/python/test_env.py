"""Bridge tests. Seeds start at 194120, outside the earlier research blocks."""

import json
import os
import sys
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(Path(__file__).resolve().parent))
os.chdir(ROOT)

from gym_union_arena import TrainingAbort, UnionArenaSingleDeckEnv


def _legal(env):
    mask = env.action_masks()
    picks = np.flatnonzero(mask)
    assert picks.size >= 1
    return int(picks[0])


def test_reset_matches_width_and_mask():
    env = UnionArenaSingleDeckEnv(opponent="rule", randomize_first=False, debug=True)
    obs, info = env.reset(seed=194120, options={"first": 0, "match_seed": 194120, "policy_seed": 7})
    assert obs.shape == env.observation_space.shape
    assert obs.dtype == np.float32
    assert np.isfinite(obs).all()
    mask = env.action_masks()
    assert mask.shape == (env.action_space.n,)
    assert mask.dtype == bool
    assert int(mask.sum()) == info["legal_count"]
    assert info["seat"] == 0
    assert info["first"] == 0
    assert info["fault"] is False
    assert "digest" in info
    env.close()


def test_same_seed_replays_and_seats_differ():
    left = UnionArenaSingleDeckEnv(opponent="rule", randomize_first=False, debug=True)
    right = UnionArenaSingleDeckEnv(opponent="rule", randomize_first=False, debug=True)
    options = {"first": 0, "match_seed": 194121, "policy_seed": 8}
    obs_l, info_l = left.reset(seed=194121, options=options)
    obs_r, info_r = right.reset(seed=194121, options=options)
    assert info_l["digest"] == info_r["digest"]
    assert np.array_equal(obs_l, obs_r)
    action = _legal(left)
    step_l = left.step(action)
    step_r = right.step(action)
    assert step_l[4]["digest"] == step_r[4]["digest"]
    other = UnionArenaSingleDeckEnv(opponent="rule", randomize_first=False, debug=True, seat=1)
    _, info_o = other.reset(seed=194121, options={"first": 0, "match_seed": 194121, "policy_seed": 8, "seat": 1})
    assert info_o["seat"] == 1
    assert info_o["first"] == 0
    assert info_o["digest"] != info_l["digest"]
    for env in (left, right, other):
        env.close()


def test_callable_opponent_sees_the_other_seat():
    actors = []

    def opponent(view):
        actors.append(view["actor"])
        mask = np.frombuffer(__import__("base64").b64decode(view["mask"]), dtype=np.uint8)
        picks = np.flatnonzero(mask[: int(view["actionDim"])])
        assert picks.size >= 1
        return int(picks[0])

    env = UnionArenaSingleDeckEnv(opponent=opponent, randomize_first=False, debug=True)
    env.reset(seed=194122, options={"first": 0, "match_seed": 194122, "policy_seed": 9})
    env.step(_legal(env))
    assert 1 in actors
    assert all(actor == 1 for actor in actors)
    env.close()


def test_illegal_index_is_not_a_win():
    env = UnionArenaSingleDeckEnv(opponent="rule", randomize_first=False, debug=True)
    _, before = env.reset(seed=194123, options={"first": 0, "match_seed": 194123, "policy_seed": 10})
    mask = env.action_masks()
    illegal = int(np.flatnonzero(~mask)[0])
    try:
        env.step(illegal)
    except TrainingAbort as error:
        assert error.reason == "illegal"
        record = json.loads(open(error.path, encoding="utf-8").read())
        assert record["reason"] == "illegal"
        summary = json.dumps({key: value for key, value in record.items() if key != "debug"})
        assert "0-" not in summary and "1-" not in summary
        debug = record["debug"]
        assert debug["engineVersion"] == "ua-v2.0"
        assert isinstance(debug["packVersion"], str) and debug["packVersion"]
        assert debug["packVersion"] == debug["before"]["packVersion"]
        assert debug["program"] == record["program"]
        assert isinstance(debug["before"], dict)
        assert debug["before"]["rng"] == debug["rng"]
        assert "pending" in debug and "effectQueue" in debug
        assert isinstance(debug["rng"], int)
        hidden = debug["before"]["players"][0]["deck"][0]["uid"]
        assert hidden not in summary
    else:
        raise AssertionError("illegal action was returned as a transition")
    info = json.dumps(env._info())
    assert "debug" not in env._info()
    assert "0-" not in info and "1-" not in info
    assert env._view.get("digest") == before["digest"]
    env.close()


def test_named_opponents_act_legally_once():
    env = UnionArenaSingleDeckEnv(opponent="rule", randomize_first=False, timeout_s=30)
    env.reset(seed=194124, options={"first": 0, "match_seed": 194124, "policy_seed": 11})
    for name in ("random", "rule", "frozen-a", "ppo-b", "official-v2"):
        view = env._rpc({"cmd": "one", "policy": name})
        assert view["fault"] is False, view.get("error")
        assert view.get("endReason") in (None, "normal")
    env.close()


def test_two_envs_do_not_share_a_process():
    a = UnionArenaSingleDeckEnv(opponent="random", randomize_first=False, debug=True)
    b = UnionArenaSingleDeckEnv(opponent="random", randomize_first=False, debug=True)
    _, ia = a.reset(seed=194125, options={"first": 0, "match_seed": 194125, "policy_seed": 21})
    _, ib = b.reset(seed=194126, options={"first": 1, "match_seed": 194126, "policy_seed": 22})
    assert a.proc.pid != b.proc.pid
    assert ia["digest"] != ib["digest"]
    a.close()
    b.close()


def test_maskable_ppo_can_read_the_mask():
    from sb3_contrib import MaskablePPO

    env = UnionArenaSingleDeckEnv(opponent="rule", randomize_first=False)
    obs, _info = env.reset(seed=194127, options={"first": 0, "match_seed": 194127, "policy_seed": 12})
    model = MaskablePPO(
        "MlpPolicy", env, n_steps=8, batch_size=8, learning_rate=1e-4,
        gamma=0.995, verbose=0, seed=0,
    )
    action, _state = model.predict(obs, action_masks=env.action_masks(), deterministic=True)
    assert bool(env.action_masks()[int(action)])
    env.close()


def test_engine_total_counts_the_whole_episode():
    from gym_union_arena.monitor import DecisionTally

    env = UnionArenaSingleDeckEnv(opponent="rule", randomize_first=False, max_steps=24)
    env.reset(options={"match_seed": 194700, "first": 0, "seat": 0, "policy_seed": 3})
    tally = DecisionTally()
    seen = False
    for _ in range(12):
        action = int(np.flatnonzero(env.action_masks())[0])
        _obs, _reward, terminated, truncated, info = env.step(action)
        opportunity = info.get("opportunity") or {}
        text = json.dumps(opportunity)
        assert "0-" not in text and "1-" not in text
        assert info["engine_total"] == info["steps"]
        assert info["engine_total"] >= info["engine_steps"]
        choice = info.get("learner_choice") or ""
        assert choice in (opportunity.get("types") or {})
        tally.add(info)
        if opportunity.get("types"):
            seen = True
        if terminated or truncated:
            break
    assert seen
    snap = tally.snapshot()
    assert snap["missing_opportunity"] == 0
    assert snap["learner_decisions"] == sum(row["chosen"] for row in snap["by_type"].values())
    for row in snap["by_type"].values():
        assert row["chosen"] <= row["opportunities"]
    assert info["engine_total"] >= 24 or info["end_reason"] == "normal"
    if info["end_reason"] == "step_cap":
        assert info["engine_total"] >= 24
    env.close()


def test_frozen_opponent_uses_its_own_turn_and_stays_frozen():
    endpoint = ROOT / "training" / "gym-maskable" / "runs" / "round2" / "step-32768.zip"
    env = UnionArenaSingleDeckEnv(
        opponent="rule", opponent_model=str(endpoint), randomize_first=False,
        max_steps=400, timeout_s=60,
    )
    seen_block = False
    seen_trigger = False
    seen_cross = False
    try:
        for seed in range(194710, 194726):
            env.reset(options={"match_seed": seed, "first": seed & 1, "seat": 0, "policy_seed": 9})
            for _ in range(80):
                catalog = env.catalog()
                attack = next((row for row in catalog if row["type"] == "attack"), None)
                other = next((row for row in catalog if row["type"] != "next"), None)
                chosen = attack or other or catalog[0]
                _obs, _reward, terminated, truncated, info = env.step(int(chosen["index"]))
                assert info["learner_choice"]
                if terminated or truncated:
                    break
            report = env.opponent_report()
            seen_block = seen_block or report["by_decision"].get("block", 0) > 0
            seen_trigger = seen_trigger or any(key.startswith("chooseTrigger") for key in report["by_choice"])
            seen_cross = seen_cross or report["cross_turn"] > 0
            if seen_block and seen_trigger and seen_cross:
                break
        report = env.opponent_report()
        assert report["decisions"] > 0
        assert report["unchanged"] is True
        assert seen_block, report
        assert seen_trigger, report
        assert seen_cross, report
        assert "0-" not in json.dumps(report)
    finally:
        env.close()


def test_coverage_and_named_advice_stay_legal():
    env = UnionArenaSingleDeckEnv(
        opponent="rule", randomize_first=False, max_steps=40,
        timeout_s=60, coverage=True, learner_policy="rule",
    )
    try:
        env.reset(options={"match_seed": 194802, "first": 0, "seat": 0, "policy_seed": 5})
        index = env.advise()
        _obs, _reward, terminated, truncated, info = env.step(index)
        coverage = info.get("coverage") or {}
        text = json.dumps(coverage)
        assert "uid" not in text
        assert coverage.get("raid", {}).get("seen") is not None
        assert info["learner_choice"]
        assert not terminated or info["end_reason"] == "normal"
        assert not truncated or info["end_reason"] in ("step_cap", "repeated_position", "normal")
    finally:
        env.close()
    slow = UnionArenaSingleDeckEnv(
        opponent="official-v2", randomize_first=False, max_steps=20,
        timeout_s=60, learner_policy="official-v2",
    )
    try:
        slow.reset(options={"match_seed": 194803, "first": 0, "seat": 0, "policy_seed": 6})
        index = slow.advise()
        assert bool(slow.action_masks()[index])
    finally:
        slow.close()


if __name__ == "__main__":
    test_reset_matches_width_and_mask()
    test_same_seed_replays_and_seats_differ()
    test_callable_opponent_sees_the_other_seat()
    test_illegal_index_is_not_a_win()
    test_named_opponents_act_legally_once()
    test_two_envs_do_not_share_a_process()
    test_maskable_ppo_can_read_the_mask()
    test_engine_total_counts_the_whole_episode()
    test_frozen_opponent_uses_its_own_turn_and_stays_frozen()
    test_coverage_and_named_advice_stay_legal()
    print("python tests passed")

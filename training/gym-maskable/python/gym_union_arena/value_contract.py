"""Value head contract for the entity policies.

The scalar is the acting learner's expected return. It is not a win
probability, and it is not a softmax of the candidate logits.
"""

from __future__ import annotations

VALUE_CONTRACT = {
    "perspective": "learner seat. Every learner observation is encoded with that seat as self, and the pending actor is that seat.",
    "reward": "terminal +1 when the learner seat wins a normal game, -1 when that seat loses. A normal ending does not bootstrap. A step cap or repeated position has reward 0 and bootstraps from the encoded position after the action, for the same learner seat. A representation failure has no post-action observation, so the transition is excluded. The previous observation, a zero vector, and an auto-reset observation are not used as that bootstrap. Engine, timeout, illegal, and communication faults are excluded and are not stored as reward 0.",
    "target": "GAE on that learner-seat return, using the run's gamma and lambda. The bootstrapped value is the same seat's encoding of the post-action position.",
    "not_a_probability": True,
    "logits_are_not_values": True,
    "teacher_search_scores_are_not_values": True,
    "round6_value": "The round-6 value network was left at initialization and is not loaded into this head.",
}


class Round6ValueRefused(RuntimeError):
    pass


def assert_not_round6_value(state_dict) -> None:
    """Refuse the unused round-6 value matrix. Shape 64 by 4982 is that head."""
    weight = state_dict.get("mlp_extractor.value_net.0.weight") if state_dict is not None else None
    if weight is not None and tuple(getattr(weight, "shape", ())) == (64, 4982):
        raise Round6ValueRefused(
            "round-6 value weights are still an initialization and cannot be used as a search value"
        )


def contract() -> dict:
    return dict(VALUE_CONTRACT)

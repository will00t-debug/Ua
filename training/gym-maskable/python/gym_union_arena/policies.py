"""Opponent hooks. Nothing here starts a training job or writes a weight file.

Named policies are applied inside the resident engine. Each one must return an
action that is already in the legal list. A miss is an engine fault, not a
fallback action. Historical nets keep the old per-candidate encoder. The new
observation is only for the learner.
"""

NAMED_OPPONENTS = (
    "random",
    "rule",
    "official-v2",
    "frozen-a",
    "ppo-b",
)

# Design only. A later round can sample this mix when it asks the env for an
# opponent name. This module does not roll it out.
WARMUP_POOL = {
    "rule": 0.60,
    "historical": 0.30,
    "latest-frozen-snapshot": 0.10,
}

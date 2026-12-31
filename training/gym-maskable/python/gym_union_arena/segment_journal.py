"""Append-only training segments.

A crash keeps the lines already flushed. A gap that was never written is
unrecorded. This file does not invent those missing counts.
"""

from __future__ import annotations

import json
import subprocess
from pathlib import Path


def program_version(repo: Path) -> str:
    try:
        raw = subprocess.check_output(
            ["git", "rev-parse", "HEAD"], cwd=str(repo), stderr=subprocess.DEVNULL, text=True
        )
    except (OSError, subprocess.CalledProcessError):
        return "unrecorded"
    text = raw.strip()
    return text or "unrecorded"


class SegmentJournal:
    def __init__(self, path: Path):
        self.path = Path(path)

    def read(self) -> list[dict]:
        if not self.path.is_file():
            return []
        rows = []
        for line in self.path.read_text(encoding="utf-8").splitlines():
            if line.strip():
                rows.append(json.loads(line))
        return rows

    def append(self, row: dict) -> dict:
        self.path.parent.mkdir(parents=True, exist_ok=True)
        with self.path.open("a", encoding="utf-8") as handle:
            handle.write(json.dumps(row, ensure_ascii=False) + "\n")
            handle.flush()
        return row


def _clock(value):
    if value == "unrecorded":
        return "unrecorded"
    return round(float(value), 3)


def resume_record(step: int, seeds: list, program: str, process_s="unrecorded") -> dict:
    """The zip restores weights and the learner step count, not the match or RNG."""
    return {
        "kind": "resume",
        "resumed_from": int(step),
        "rng": "reset",
        "env_state": "reset",
        "restored_match": False,
        "match_seeds": [int(seed) for seed in seeds],
        "program": program,
        "interaction_steps": "unrecorded",
        "valid_rollout_steps": "unrecorded",
        "completed_update_steps": "unrecorded",
        "discarded": False,
        "faults": [],
        "elapsed_s": "unrecorded",
        "process_s": _clock(process_s),
        "cumulative_s": "unrecorded",
        "note": "Steps before this resume were not in the flushed journal and stay unrecorded.",
    }


def update_record(
    *,
    learner_steps: int,
    interaction_steps: int,
    rollout_steps: int,
    seeds: list,
    program: str,
    elapsed_s: float,
    cumulative_s,
    process_s="unrecorded",
) -> dict:
    return {
        "kind": "update",
        "learner_steps": int(learner_steps),
        "interaction_steps": int(interaction_steps),
        "valid_rollout_steps": int(rollout_steps),
        "completed_update_steps": int(learner_steps),
        "discarded": False,
        "faults": [],
        "match_seeds": [int(seed) for seed in seeds],
        "program": program,
        "rng": "continued",
        "env_state": "continued",
        "elapsed_s": _clock(elapsed_s),
        "process_s": _clock(process_s),
        "cumulative_s": _clock(cumulative_s),
    }


def discard_record(
    *,
    interaction_steps: int,
    fault: str,
    seeds: list,
    program: str,
    cumulative_s,
    process_s="unrecorded",
) -> dict:
    return {
        "kind": "discarded",
        "interaction_steps": int(interaction_steps),
        "valid_rollout_steps": 0,
        "completed_update_steps": None,
        "discarded": True,
        "faults": [fault],
        "match_seeds": [int(seed) for seed in seeds],
        "program": program,
        "rng": "reset",
        "env_state": "reset",
        "restored_match": False,
        "elapsed_s": "unrecorded",
        "process_s": _clock(process_s),
        "cumulative_s": _clock(cumulative_s),
        "note": "The unfinished rollout was not kept as a training sample.",
    }


def label_saved_run(record: dict) -> dict:
    """Describe one existing train.json without filling its gaps."""
    updates = list(record.get("updates") or [])
    resumed = record.get("resumed_from")
    first = updates[0]["timesteps"] if updates else None
    last = updates[-1]["timesteps"] if updates else None
    return {
        "name": record.get("name"),
        "endpoint_steps": record.get("steps"),
        "resumed_from": resumed,
        "recorded_updates": {
            "count": len(updates),
            "first_timesteps": first,
            "last_timesteps": last,
        },
        "recorded_endings": dict(record.get("endings") or {}),
        "recorded_faults": list(record.get("faults") or []),
        "recorded_wall_s": record.get("wall_s"),
        "unrecorded_before_step": resumed if resumed else None,
        "interaction_steps": "unrecorded",
        "program": "unrecorded",
        "rng_at_resume": "reset, not restored" if resumed else None,
        "env_state_at_resume": "reset, not restored" if resumed else None,
    }

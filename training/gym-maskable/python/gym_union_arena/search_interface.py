"""Lookahead hook. This round does not call it from any decision."""

from __future__ import annotations


class SearchNotConnected(RuntimeError):
    pass


def propose_lookahead(*_args, **_kwargs):
    """Policy logits and the value scalar are not applied to a live match."""
    raise SearchNotConnected(
        "Phase-2 round 1 keeps the lookahead hook unwired. "
        "Candidate logits, softmax, and teacher search scores are not win rates."
    )

"""Learner-decision tallies shared by training and evaluation.

mean engine steps are the episode total, taken once when the game ends.
A pass counts as a choice only when next is legal beside another action.
A decision whose only legal action is next is a forced phase change.
"""

from __future__ import annotations

from collections import Counter


class DecisionTally:
    def __init__(self):
        self.chosen = Counter()
        self.opportunities = Counter()
        self.instances = Counter()
        self.lines = Counter()
        self.decisions = 0
        self.forced_phase = 0
        self.choice_pass_decisions = 0
        self.choice_pass_chosen = 0
        self.missing_opportunity = 0
        self.block_opportunities = 0
        self.block_assign = 0
        self.block_pass = 0
        self.block_other = 0
        self.block_unrecorded = 0

    def add(self, info: dict) -> None:
        # last_type is the last engine action in the gym step, often the opponent.
        kind = info.get("learner_choice") or ""
        if kind:
            self.chosen[kind] += 1
        line = info.get("learner_line") or ""
        if line:
            self.lines[line] += 1
        opportunity = info.get("opportunity")
        if not opportunity:
            self.missing_opportunity += 1
            return
        self.decisions += 1
        types = opportunity.get("types") or {}
        for key, count in types.items():
            self.opportunities[key] += 1
            self.instances[key] += int(count)
        if opportunity.get("forcedPhase"):
            self.forced_phase += 1
        if opportunity.get("choicePass"):
            self.choice_pass_decisions += 1
            if kind == "next":
                self.choice_pass_chosen += 1
        block = opportunity.get("block") or {}
        if block.get("opportunity"):
            self.block_opportunities += 1
            choice = info.get("learner_block") or ""
            if choice == "assign":
                self.block_assign += 1
            elif choice == "pass":
                self.block_pass += 1
            elif choice == "":
                self.block_unrecorded += 1
            else:
                self.block_other += 1

    def snapshot(self) -> dict:
        decisions = self.decisions or 1
        choice = self.choice_pass_decisions or 1
        rates = {}
        for key in sorted(set(self.opportunities) | set(self.chosen)):
            seen = self.opportunities[key]
            took = self.chosen[key]
            rates[key] = {
                "opportunities": seen,
                "chosen": took,
                "take_when_legal": round(took / seen, 4) if seen else None,
            }
        return {
            "learner_decisions": self.decisions,
            "missing_opportunity": self.missing_opportunity,
            "forced_phase": self.forced_phase,
            "forced_phase_rate": round(self.forced_phase / decisions, 4) if self.decisions else None,
            "choice_pass_decisions": self.choice_pass_decisions,
            "choice_pass_chosen": self.choice_pass_chosen,
            "choice_pass_rate": round(self.choice_pass_chosen / choice, 4) if self.choice_pass_decisions else None,
            "lines": dict(self.lines),
            "by_type": rates,
            "block": {
                "legal_blocker_opportunities": self.block_opportunities,
                "assigned": self.block_assign,
                "passed": self.block_pass,
                "other": self.block_other,
                "unrecorded": self.block_unrecorded,
            },
        }

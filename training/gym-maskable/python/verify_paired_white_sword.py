"""Verify a full independent replication before showing any win rates."""
from __future__ import annotations

import argparse
import json
import math
import re
from collections import defaultdict
from pathlib import Path


def load(path):
    return [json.loads(row) for row in path.read_text().splitlines() if row.strip()]


def key(row):
    return (row['model'], row['seed'], row['seat'], row['first'])


def audit(rows, seeds):
    names = ('start', 'continue-2', 'mirror')
    expected = {(m, s, p, f) for m in names for s in seeds for p in (0, 1) for f in (0, 1)}
    if len(rows) != len(expected) or {key(r) for r in rows} != expected:
        raise ValueError("Missing, duplicated, or unexpected match")
    openings = defaultdict(set)
    mirrors = defaultdict(set)
    for r in rows:
        if r["winner"] not in (0, 1) or r["reason"] != "normal":
            raise ValueError("Abnormal result")
        if not 1 <= r['decisions'] <= r['steps'] <= 600:
            raise ValueError("Decision count")
        if not all(re.fullmatch('[0-9a-f]{64}', r[k]) for k in ('actions', 'opening', 'final')):
            raise ValueError("Incomplete digests")
        openings[r['seed'], r['seat'], r['first']].add(r['opening'])
        if r['model'] == 'mirror':
            mirrors[r['seed'], r['first']].add((r["winner"], r['steps'], r['final']))
    if any(len(v) != 1 for v in openings.values()):
        raise ValueError("Inconsistent opening")
    if any(len(v) != 1 for v in mirrors.values()):
        raise ValueError("Mirror failed to reproduce the same game from the opposite seat")


def reference_check(sample, prior):
    ref = {key(r): r for r in prior}
    if len(sample) != len(prior) or len(ref) != len(prior):
        raise ValueError("Probe sample size")
    for r in sample:
        a = ref[key(r)]
        for x, y in [('winner','winner'), ('steps','engine_total'), ('decisions','gym_steps'),
                     ('reason','reason'), ('opening','opening_digest')]:
            if r[x] != a[y]:
                raise ValueError(f"Probe diverged at {key(r)} in {x}")


def result(directory):
    # Keep imports lazy so the integrity checks can be unit tested on stock Python.
    from paired_white_sword import LOCK, LOCK_DIGEST, check_plan, sha, __file__ as runner
    from continue2_v2_decision import paired_summary
    plan = check_plan()
    timing = json.loads((directory / 'timing.json').read_text())
    if timing['plan_sha256'] != LOCK_DIGEST or timing['runner_sha256'] != sha(Path(runner)):
        raise ValueError("Run provenance mismatch")
    for field, bound in [('probe_s', 'probe_wall_s'), ('elapsed_s', 'formal_wall_s'),
                         ('projection_s', 'formal_wall_s')]:
        if not 0 < timing[field] < plan[bound]:
            raise ValueError("Missing or excessive timing")
    probe = load(directory/'probe.jsonl')
    audit(probe, [plan["cost_seed"]])
    reference_check(probe, load(LOCK.parent/'probe/games.jsonl'))
    games = load(directory/'games.jsonl')
    seeds = plan["eval_seeds"]
    audit(games, seeds)
    if not math.isclose(timing["projection_s"], timing["probe_s"] * len(games)/len(probe)):
        raise ValueError("Projection mismatch")

    stats = {}
    for name in ('start', 'continue-2', 'mirror'):
        subset = [r for r in games if r['model'] == name]
        win = [r for r in subset if r['winner'] == r['seat']]
        stats[name] = dict(wins=len(win), games=len(subset), rate=len(win)/len(subset),
                           first_wins=sum(r['seat'] == r['first'] for r in win),
                           second_wins=sum(r['seat'] != r['first'] for r in win),
                           decisions=sum(r["decisions"] for r in subset))
    scores = {key(r): int(r['winner'] == r['seat']) for r in games}
    differences = []
    for seed in seeds:
        wins = {n: sum(scores[n,seed,p,f] for p in (0,1) for f in (0,1))
                for n in ('start','continue-2')}
        differences.append(dict(seed=seed, difference=(wins['continue-2']-wins['start'])/4, **wins))
    paired = paired_summary(differences)
    if not paired['complete'] or paired['n'] != 64:
        raise ValueError('Missing pairs')
    return dict(stats=stats, paired=paired, probe_agreement=len(probe), normal=len(games),
                matched_openings=len(games)//3, matched_mirrors=len(games)//6,
                game_sha256=sha(directory/'games.jsonl'), differences=differences)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    destination = args.output.resolve()
    print(json.dumps(result(destination), ensure_ascii=False, indent=2, allow_nan=False))

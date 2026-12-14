"""Diagnostics only. Do not append the incomplete rows to the main run."""
from collections import Counter
import hashlib
import json
from pathlib import Path


root = Path(__file__).resolve().parent
prefix = root / "overlap"


def read(path):
    return [json.loads(line) for line in path.read_text().splitlines()]


def match(r):
    return r["seed"], r["seat"], r["first"], r["model"]


a = read(prefix / 'first-737.jsonl')
b = read(root / "results/games.jsonl")
assert len(a) == 737 and len(b) == 768
assert len(set(map(match, b))) == len(b)
assert list(map(match, a)) == list(map(match, b[:len(a)]))
t = json.loads((prefix / "first-timing.json").read_text())
u = json.loads((root / "results/timing.json").read_text())
for key in ("runner_sha256", "plan_sha256", "torch", "numpy", "python", "node"):
    assert t[key] == u[key]
assert 'elapsed_s' not in t
assert hashlib.sha256((root / 'results/games.jsonl').read_bytes()).hexdigest() == json.loads(
    (root / 'results/summary.json').read_text())['game_sha256']
counts, changes = Counter(), []
for first, full in zip(a, b):
    assert first['opening'] == full['opening'] and first['reason'] == full['reason'] == 'normal'
    for key in ('winner', 'steps', 'decisions', 'actions', 'final'):
        counts[key] += int(first[key] == full[key])
    if (first['steps'], first['winner']) != (full['steps'], full['winner']):
        changes.append({**{k: first[k] for k in ('seed', 'seat', 'first', 'model')},
                        "first_run": [first['steps'], first['winner']],
                        "complete_run": [full['steps'], full['winner']]})
print(json.dumps(dict(compared=len(a), used_in_main=0, matches=counts,
                      changed_steps_or_winner=changes), indent=2))

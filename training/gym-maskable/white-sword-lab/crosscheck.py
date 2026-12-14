"""Optional independent SciPy check. Input is the audited directory, never a partial run."""
from collections import Counter
import hashlib
from itertools import product
import json
import math
from pathlib import Path
import sys

import numpy as np
from scipy import stats


def check(directory):
    metadata = json.loads((directory / 'summary.json').read_text())
    logfile = directory / 'games.jsonl'
    assert hashlib.sha256(logfile.read_bytes()).hexdigest() == metadata['game_sha256']
    records = [json.loads(line) for line in logfile.read_text().splitlines()]
    assert all(row['winner'] in (0, 1) and row['reason'] == 'normal' for row in records)
    outcomes = {(r['seed'], r['seat'], r['first'], r['model']): int(r['winner'] == r['seat'])
                for r in records}
    assert len(records) == len(outcomes) == 768
    cells, blocks = {}, {}
    for model in ('start', 'continue-2', 'mirror'):
        x = np.array([[outcomes[seed, p, f, model] for p, f in product(range(2), repeat=2)]
                      for seed in range(1410000, 1410064)])
        assert x.sum() == metadata['stats'][model]['wins']
        assert x[:, [0, 3]].sum() == metadata['stats'][model]['first_wins']
        assert x[:, [1, 2]].sum() == metadata['stats'][model]['second_wins']
        cells[model], blocks[model] = x, x.mean(axis=1)
    assert np.all(blocks['mirror'] == 0.5)
    diff = blocks['continue-2'] - blocks['start']
    independent = stats.ttest_rel(blocks['continue-2'], blocks['start'])
    ci = independent.confidence_interval()
    for k, v in zip(('mean', 'low', 'high', 'p'), (np.mean(diff), ci.low, ci.high, independent.pvalue)):
        if not math.isclose(metadata['paired'][k], v, abs_tol=1e-7):
            raise ValueError(f"Difference in {k}")
    pairs = Counter(zip(cells['start'].ravel(), cells['continue-2'].ravel()))
    return {
        'verified': True, 'pairs': int(sum(pairs.values())),
        'both_won': pairs[1, 1], 'both_lost': pairs[0, 0],
        'continue_only_won': pairs[0, 1], 'start_only_won': pairs[1, 0],
        'seeds_continue_ahead': int((diff > 0).sum()),
        'seeds_equal': int((diff == 0).sum()),
        'seeds_start_ahead': int((diff < 0).sum()),
        'difference': float(diff.mean()), 'ci95': [float(ci.low), float(ci.high)],
        'p_two_sided': float(independent.pvalue)
    }


if __name__ == '__main__':
    root = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).with_name('results')
    print(json.dumps(check(root), indent=2, allow_nan=False))

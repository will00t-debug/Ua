"""Score only the non-padded slices provided by parity.mjs, using the original actor."""
import json
import sys
from pathlib import Path
import base64
import numpy as np
import torch
from sb3_contrib import MaskablePPO

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "python"))
from paired_white_sword import ROOT, check_plan

torch.set_num_threads(1)
plan = check_plan()
policies = [MaskablePPO.load(str(ROOT / plan[k]['path']), device="cpu").policy for k in ("start", "candidate")]
for policy in policies:
    policy.set_training_mode(False)
with torch.no_grad():
    for line in sys.stdin:
        i, n, m, *blocks = json.loads(line)
        p = policies[i]
        s = p.schema
        x = np.zeros(s['obsDim'], dtype=np.float32)
        x[:2] = [n, m]
        for name, block in zip(["entities","candidates","pointers","actionIndex"], blocks, strict=True):
            start = int(s[name])
            y = np.frombuffer(base64.b64decode(block),dtype="<f4")
            x[start:start + y.size] = y
        ids = x[s["actionIndex"]:s["actionIndex"]+m].astype(int)
        mask = np.zeros(s["actionDim"], dtype=bool)
        mask[ids] = True
        raw, _ = p.score_observation(torch.from_numpy(x).unsqueeze(0), mask)
        pred = p.get_distribution(torch.from_numpy(x).unsqueeze(0), mask).get_actions(deterministic=True)
        print(json.dumps([int(pred.item()),{int(k):float(raw[0,k]) for k in ids}]),flush=True)

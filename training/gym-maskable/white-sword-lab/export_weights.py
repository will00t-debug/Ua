"""Export only the actor layers of the two pinned policies for offline JS inference."""
import base64
import hashlib
import io
import json
from pathlib import Path
import zipfile

import numpy as np
import torch


ROOT = Path(__file__).resolve().parents[3]
LAB = Path(__file__).resolve().parent
LOCK = LAB.parent / 'runs/phase2-c1-continue2-v2/lock.json'


def write_actor(tag, spec):
    data = (ROOT / spec["path"]).read_bytes()
    digest = hashlib.sha256(data).hexdigest()
    if digest != spec["sha256"]:
        raise ValueError("wrong policy archive")
    with zipfile.ZipFile(io.BytesIO(data)) as archive:
        policy = torch.load(io.BytesIO(archive.read("policy.pth")), map_location="cpu", weights_only=True)
    layers = {}
    for k, tensor in policy.items():
        if k.startswith("value_head."):
            continue
        x = tensor.detach().numpy().astype("<f4", copy=False)
        if not np.isfinite(x).all():
            raise ValueError(k)
        layers[k] = [list(x.shape), base64.b64encode(x.tobytes()).decode("ascii")]
    output = LAB / (tag + ".json")
    output.write_text(json.dumps(dict(source=digest, layers=layers), separators=(",", ":")) + "\n")
    print(tag, len(layers), output.stat().st_size, digest)


if __name__ == '__main__':
    plan = json.loads(LOCK.read_text())
    write_actor("retrain-1", plan["start"])
    write_actor("continue-2", plan["candidate"])

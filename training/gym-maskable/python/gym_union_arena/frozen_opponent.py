"""A MaskablePPO checkpoint that can sit in the other seat.

The file is loaded inside the environment process. predict() does not train it,
and the parameter fingerprint is the check that the copy stayed frozen.
"""

from __future__ import annotations

import hashlib

import numpy as np
import torch
from sb3_contrib import MaskablePPO


def parameter_fingerprint(model) -> str:
    digest = hashlib.sha256()
    count = 0
    for parameter in model.policy.parameters():
        array = parameter.detach().cpu().contiguous().numpy()
        digest.update(np.int64(array.size).tobytes())
        digest.update(array.tobytes())
        count += 1
    digest.update(np.int64(count).tobytes())
    return digest.hexdigest()


class FrozenPpo:
    def __init__(self, path: str):
        self.path = path
        self.model = MaskablePPO.load(path, device="cpu")
        self.model.policy.set_training_mode(False)
        for parameter in self.model.policy.parameters():
            parameter.requires_grad_(False)
        self.fingerprint = parameter_fingerprint(self.model)

    def act(self, observation: np.ndarray, mask: np.ndarray) -> int:
        if int(observation.shape[0]) != int(self.model.observation_space.shape[0]):
            raise RuntimeError("opponent observation width changed")
        if int(mask.shape[0]) != int(self.model.action_space.n):
            raise RuntimeError("opponent mask width changed")
        with torch.inference_mode():
            action, _state = self.model.predict(
                observation.reshape(1, -1),
                action_masks=mask.reshape(1, -1),
                deterministic=True,
            )
        index = int(np.asarray(action).reshape(-1)[0])
        if not bool(mask[index]):
            raise RuntimeError("frozen opponent chose an illegal action")
        return index

    def unchanged(self) -> bool:
        return parameter_fingerprint(self.model) == self.fingerprint

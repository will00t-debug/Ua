"""Frozen retrain-1 inference for the simulator.

The zip stays the PyTorch reference. The simulator runs an ONNX graph of the
same modules, without quantization and without a new policy. Gather replaces
advanced indexing only inside the exported graph; that rewrite matches the
original indexing on the PyTorch side before export.
"""

from __future__ import annotations

import copy
import hashlib
import json
import time
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[3]
WEIGHT = ROOT / "training/gym-maskable/runs/phase2-c1-retrain/retrain-1/step-32768.zip"
PROTOTYPE = ROOT / "training/gym-maskable/prototype"
ONNX_PATH = PROTOTYPE / "retrain1-32768.onnx"
MANIFEST_PATH = PROTOTYPE / "manifest.json"
EXPECTED_SHA256 = "ece197971e3226d2e94d77c4eed9e437f4dac1e51f44d73576b9591886a81af1"
HUGE_NEG = np.float32(-1e8)
SCHEMA_KEYS = (
    "obsDim", "actionDim", "maxEntities", "maxCandidates", "entityDim", "candidateDim",
    "pointerDim", "entityCount", "candidateCount", "entities", "candidates", "pointers",
    "actionIndex",
)


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1 << 20), b""):
            digest.update(chunk)
    return digest.hexdigest()


def require_weight() -> str:
    if not WEIGHT.is_file():
        raise FileNotFoundError(WEIGHT)
    digest = sha256(WEIGHT)
    if digest != EXPECTED_SHA256:
        raise RuntimeError(f"retrain-1 weight hash is {digest}, expected {EXPECTED_SHA256}")
    return digest


def _take(self, entity_h, index):
    import torch as th
    safe = index.clamp(min=0).long()
    picked = th.gather(entity_h, 1, safe.unsqueeze(-1).expand(-1, -1, entity_h.shape[-1]))
    return th.where((index >= 0).unsqueeze(-1), picked, self.missing)


def _pool(self, entity_h, index, ordered: bool):
    import torch as th
    safe = index.clamp(min=0).long()
    batch, count, width = safe.shape
    flat = safe.reshape(batch, count * width)
    picked = th.gather(
        entity_h, 1, flat.unsqueeze(-1).expand(-1, -1, entity_h.shape[-1]),
    ).reshape(batch, count, width, entity_h.shape[-1])
    valid = index >= 0
    if ordered:
        slot_weight = th.arange(1, width + 1, device=index.device, dtype=entity_h.dtype)
    else:
        slot_weight = th.ones(width, device=index.device, dtype=entity_h.dtype)
    weights = slot_weight.view(1, 1, -1) * valid.to(entity_h.dtype)
    pooled = (picked * weights.unsqueeze(-1)).sum(dim=-2) / weights.sum(dim=-1, keepdim=True).clamp(min=1)
    empty = ~valid.any(dim=-1)
    return th.where(empty.unsqueeze(-1), self.missing.view(1, 1, -1), pooled)


def _score_graph(policy):
    import torch as th
    from torch import nn

    class ScoreGraph(nn.Module):
        def __init__(self):
            super().__init__()
            self.local_encoder = copy.deepcopy(policy.local_encoder)
            self.entity_encoder = copy.deepcopy(policy.entity_encoder)
            self.global_pool = copy.deepcopy(policy.global_pool)
            self.candidate_head = copy.deepcopy(policy.candidate_head)
            self.value_head = copy.deepcopy(policy.value_head)
            self.schema = dict(policy.schema)
            self.candidate_head._take = _take.__get__(self.candidate_head, type(self.candidate_head))
            self.candidate_head._pool = _pool.__get__(self.candidate_head, type(self.candidate_head))

        def forward(self, entities, entity_mask, features, pointers):
            local = self.local_encoder(entities) * entity_mask.unsqueeze(-1).to(dtype=th.float32)
            hidden = self.entity_encoder(local, src_key_padding_mask=~entity_mask)
            hidden = hidden * entity_mask.unsqueeze(-1).to(hidden.dtype)
            global_h = self.global_pool(local, entities, entity_mask)
            cand = self.candidate_head(hidden, features, pointers, self.schema, global_h)
            value = self.value_head(global_h)
            return cand, value

    return ScoreGraph().eval()


def load_reference():
    """The unchanged MaskablePPO policy. Used only to check the exported graph."""
    import torch as th
    from sb3_contrib import MaskablePPO

    require_weight()
    th.set_num_threads(1)
    policy = MaskablePPO.load(str(WEIGHT), device="cpu").policy
    policy.set_training_mode(False)
    return policy


def export_graph(path: Path = ONNX_PATH, manifest: Path = MANIFEST_PATH) -> dict:
    import torch as th

    policy = load_reference()
    graph = _score_graph(policy)
    schema = {key: int(policy.schema[key]) for key in SCHEMA_KEYS}
    # Sequence length is part of the attention reshape. A dynamic axis was
    # constant-folded back to the traced length, so the graph is the full pad.
    entities = th.zeros(1, schema["maxEntities"], schema["entityDim"])
    mask = th.zeros(1, schema["maxEntities"], dtype=th.bool)
    mask[:, 0] = True
    features = th.zeros(1, schema["maxCandidates"], schema["candidateDim"])
    pointers = th.full((1, schema["maxCandidates"], schema["pointerDim"]), -1.0)
    path.parent.mkdir(parents=True, exist_ok=True)
    th.onnx.export(
        graph,
        (entities, mask, features, pointers),
        str(path),
        input_names=["entities", "entity_mask", "features", "pointers"],
        output_names=["cand_logits", "value"],
        opset_version=17,
        dynamo=False,
    )
    try:
        shown = path.relative_to(ROOT).as_posix()
    except ValueError:
        shown = path.name
    document = {
        "weight": WEIGHT.relative_to(ROOT).as_posix(),
        "weight_sha256": EXPECTED_SHA256,
        "onnx": shown,
        "onnx_sha256": sha256(path),
        "opset": 17,
        "quantized": False,
        "policy_changed": False,
        "schema": schema,
    }
    manifest.write_text(json.dumps(document, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return document


def read_manifest(path: Path = MANIFEST_PATH, graph: Path = ONNX_PATH) -> dict:
    document = json.loads(path.read_text(encoding="utf-8"))
    if document.get("weight_sha256") != EXPECTED_SHA256 or document.get("quantized") is not False:
        raise RuntimeError("prototype manifest does not describe the frozen unquantized export")
    if sha256(graph) != document["onnx_sha256"]:
        raise RuntimeError("exported graph hash does not match the manifest")
    require_weight()
    return document


def _manifest() -> dict:
    return read_manifest()


def unpack(obs: np.ndarray, schema: dict) -> dict:
    flat = np.asarray(obs, dtype=np.float32).reshape(-1)
    if flat.shape[0] != int(schema["obsDim"]):
        raise RuntimeError("observation width is not the entity vector")
    if not np.all(np.isfinite(flat)):
        raise RuntimeError("observation is not finite")
    entity_count = int(np.rint(flat[int(schema["entityCount"])]))
    candidate_count = int(np.rint(flat[int(schema["candidateCount"])]))
    max_e = int(schema["maxEntities"])
    max_c = int(schema["maxCandidates"])
    if entity_count < 1 or entity_count > max_e:
        raise RuntimeError("entity count is outside this position")
    if candidate_count < 1 or candidate_count > max_c:
        raise RuntimeError("candidate count is outside this position")
    entity_dim = int(schema["entityDim"])
    candidate_dim = int(schema["candidateDim"])
    pointer_dim = int(schema["pointerDim"])
    entities = flat[int(schema["entities"]):int(schema["entities"]) + max_e * entity_dim]
    features = flat[int(schema["candidates"]):int(schema["candidates"]) + max_c * candidate_dim]
    pointers = flat[int(schema["pointers"]):int(schema["pointers"]) + max_c * pointer_dim]
    action_index = np.rint(action_index_of(flat, schema)[:candidate_count]).astype(np.int64)
    entity_rows = entities.reshape(max_e, entity_dim)
    entity_mask = np.zeros((1, max_e), dtype=bool)
    entity_mask[0, :entity_count] = True
    return {
        "entities": entity_rows[None, :, :],
        "entity_mask": entity_mask,
        "features": features.reshape(max_c, candidate_dim)[None, :, :],
        "pointers": pointers.reshape(max_c, pointer_dim)[None, :, :],
        "action_index": action_index,
        "candidate_count": candidate_count,
    }


def action_index_of(flat: np.ndarray, schema: dict) -> np.ndarray:
    max_c = int(schema["maxCandidates"])
    return flat[int(schema["actionIndex"]):int(schema["actionIndex"]) + max_c]


def scatter(cand: np.ndarray, action_index: np.ndarray, action_dim: int, mask: np.ndarray) -> np.ndarray:
    logits = np.full((action_dim,), HUGE_NEG, dtype=np.float32)
    if action_index.shape[0] != cand.shape[0]:
        raise RuntimeError("candidate scores do not match the stored indices")
    if np.any(action_index < 0) or np.any(action_index >= action_dim):
        raise RuntimeError("a stored candidate action index is outside the stable width")
    if len(set(action_index.tolist())) != action_index.shape[0]:
        raise RuntimeError("two stored candidates share one stable action index")
    logits[action_index] = cand.astype(np.float32, copy=False)
    legal = np.zeros((action_dim,), dtype=bool)
    legal[action_index] = True
    mask = np.asarray(mask, dtype=bool).reshape(-1)
    if mask.shape != legal.shape or not np.array_equal(legal, mask):
        raise RuntimeError("stored candidates do not match the stored action mask")
    return logits


def decide(logits: np.ndarray, mask: np.ndarray) -> dict:
    masked = np.array(logits, dtype=np.float32, copy=True)
    masked[~np.asarray(mask, dtype=bool)] = HUGE_NEG
    if not np.any(np.asarray(mask, dtype=bool)):
        raise RuntimeError("no legal action")
    shift = np.max(masked)
    lifted = np.exp(masked - shift)
    total = np.sum(lifted)
    if not np.isfinite(total) or total <= 0:
        raise RuntimeError("probability mass is not finite")
    probs = lifted / total
    action = int(np.argmax(masked))
    if not bool(mask[action]):
        raise RuntimeError("deterministic actor left the legal mask")
    return {"action": action, "probs": probs, "logits": masked}


class OnnxActor:
    """The simulator's execution path. It does not load the PyTorch policy."""

    def __init__(self, path: Path = ONNX_PATH, manifest: Path = MANIFEST_PATH):
        import onnxruntime as ort

        started = time.perf_counter()
        if path.resolve() == ONNX_PATH.resolve() and manifest.resolve() != MANIFEST_PATH.resolve():
            raise RuntimeError("the committed graph uses its committed manifest")
        document = read_manifest(manifest, path)
        self.schema = document["schema"]
        self.session = ort.InferenceSession(str(path), providers=["CPUExecutionProvider"])
        self.load_s = time.perf_counter() - started
        self.document = document

    def candidate_scores(self, parts: dict) -> tuple[np.ndarray, np.ndarray]:
        cand, value = self.session.run(None, {
            "entities": np.ascontiguousarray(parts["entities"], dtype=np.float32),
            "entity_mask": np.ascontiguousarray(parts["entity_mask"], dtype=bool),
            "features": np.ascontiguousarray(parts["features"], dtype=np.float32),
            "pointers": np.ascontiguousarray(parts["pointers"], dtype=np.float32),
        })
        count = int(parts["candidate_count"])
        return cand[0, :count], value.reshape(-1)

    def act(self, obs: np.ndarray, mask: np.ndarray) -> dict:
        started = time.perf_counter()
        parts = unpack(obs, self.schema)
        cand, value = self.candidate_scores(parts)
        logits = scatter(cand, parts["action_index"], int(self.schema["actionDim"]), mask)
        chosen = decide(logits, mask)
        chosen["value"] = float(value[0])
        chosen["cand"] = cand
        chosen["elapsed_s"] = time.perf_counter() - started
        return chosen

"""Compact paired records: one flat row and one ragged entity row per decision."""

from __future__ import annotations

import json
import struct
from pathlib import Path

import numpy as np

MAGIC = b"UA2P"
HEADER = 20


def schema_from_node(repo: Path, version: int = 2) -> dict:
    import subprocess
    if int(version) not in (2, 3):
        raise ValueError("schema version must be 2 or 3")
    raw = subprocess.check_output(
        ["node", "--input-type=module", "-e",
         "import {schema} from './training/gym-maskable/entity.mjs'; "
         f"process.stdout.write(JSON.stringify(schema({int(version)})))"],
        cwd=str(repo),
    )
    return json.loads(raw)


def read_pair(path: Path, schema: dict) -> dict:
    blob = path.read_bytes()
    if blob[:4] != MAGIC:
        raise SystemExit(f"{path.name} is not a paired record")
    entity_dim, candidate_dim, pointer_dim = struct.unpack_from("<HHH", blob, 4)
    action_dim = struct.unpack_from("<H", blob, 12)[0]
    flat_dim = struct.unpack_from("<I", blob, 14)[0]
    version = struct.unpack_from("<H", blob, 18)[0]
    if (entity_dim, candidate_dim, pointer_dim, action_dim, version) != (
        int(schema["entityDim"]), int(schema["candidateDim"]), int(schema["pointerDim"]),
        int(schema["actionDim"]), int(schema["version"]),
    ):
        raise SystemExit(f"{path.name} was written for a different schema")
    if flat_dim != 4982:
        raise SystemExit(f"{path.name} flat width is {flat_dim}")
    flats, masks, actions = [], [], []
    entity_counts, candidate_counts = [], []
    entities, features, pointers, indices = [], [], [], []
    cursor = HEADER
    while cursor < len(blob):
        (size,) = struct.unpack_from("<I", blob, cursor)
        cursor += 4
        record = blob[cursor:cursor + size]
        cursor += size
        if len(record) != size:
            raise SystemExit(f"{path.name} ended inside a record")
        flat = np.frombuffer(record, dtype="<f4", count=flat_dim, offset=0).copy()
        mask_at = flat_dim * 4
        mask = np.frombuffer(record, dtype=np.uint8, count=action_dim, offset=mask_at).copy()
        action = struct.unpack_from("<i", record, mask_at + action_dim)[0]
        count_at = mask_at + action_dim + 4
        entity_count, candidate_count = struct.unpack_from("<HH", record, count_at)
        data_at = count_at + 4
        entity_values = entity_count * entity_dim
        feature_values = candidate_count * candidate_dim
        pointer_values = candidate_count * pointer_dim
        entity = np.frombuffer(record, dtype="<f4", count=entity_values, offset=data_at).copy()
        feature_at = data_at + entity_values * 4
        feature = np.frombuffer(record, dtype="<f4", count=feature_values, offset=feature_at).copy()
        pointer_at = feature_at + feature_values * 4
        pointer = np.frombuffer(record, dtype="<f4", count=pointer_values, offset=pointer_at).copy()
        index_at = pointer_at + pointer_values * 4
        index = np.frombuffer(record, dtype="<i2", count=candidate_count, offset=index_at).copy()
        if mask[action] != 1:
            raise SystemExit("teacher action was outside its mask")
        legal = np.flatnonzero(mask)
        stored = np.sort(index.astype(np.int32))
        if legal.shape != stored.shape or np.any(legal != stored):
            raise SystemExit("stored candidates do not match the mask")
        flats.append(flat)
        masks.append(mask)
        actions.append(action)
        entity_counts.append(entity_count)
        candidate_counts.append(candidate_count)
        entities.append(entity.reshape(entity_count, entity_dim))
        features.append(feature.reshape(candidate_count, candidate_dim))
        pointers.append(pointer.reshape(candidate_count, pointer_dim))
        indices.append(index.astype(np.int16))
    if not actions:
        raise SystemExit(f"{path.name} has no decisions")
    entity_offset = np.zeros(len(actions) + 1, dtype=np.int64)
    candidate_offset = np.zeros(len(actions) + 1, dtype=np.int64)
    entity_offset[1:] = np.cumsum(entity_counts, dtype=np.int64)
    candidate_offset[1:] = np.cumsum(candidate_counts, dtype=np.int64)
    return {
        "flat": np.stack(flats),
        "mask": np.stack(masks),
        "action": np.array(actions, dtype=np.int32),
        "entity_count": np.array(entity_counts, dtype=np.int16),
        "candidate_count": np.array(candidate_counts, dtype=np.int16),
        "entities": np.concatenate(entities),
        "features": np.concatenate(features),
        "pointers": np.concatenate(pointers),
        "action_index": np.concatenate(indices),
        "entity_offset": entity_offset,
        "candidate_offset": candidate_offset,
    }


def pack_entity_batch(table: dict, pick: np.ndarray, schema: dict) -> np.ndarray:
    """Pad only the rows in this batch. Legal candidates are all copied."""
    obs = np.zeros((len(pick), int(schema["obsDim"])), dtype=np.float32)
    entity_dim = int(schema["entityDim"])
    candidate_dim = int(schema["candidateDim"])
    pointer_dim = int(schema["pointerDim"])
    entity_at = int(schema["entities"])
    candidate_at = int(schema["candidates"])
    pointer_at = int(schema["pointers"])
    index_at = int(schema["actionIndex"])
    for row, index in enumerate(pick):
        entity_count = int(table["entity_count"][index])
        candidate_count = int(table["candidate_count"][index])
        entity_from = int(table["entity_offset"][index])
        candidate_from = int(table["candidate_offset"][index])
        obs[row, int(schema["entityCount"])] = entity_count
        obs[row, int(schema["candidateCount"])] = candidate_count
        entities = table["entities"][entity_from:entity_from + entity_count].reshape(-1)
        features = table["features"][candidate_from:candidate_from + candidate_count].reshape(-1)
        pointers = table["pointers"][candidate_from:candidate_from + candidate_count].reshape(-1)
        indices = table["action_index"][candidate_from:candidate_from + candidate_count].astype(np.float32)
        obs[row, entity_at:entity_at + entities.size] = entities
        obs[row, candidate_at:candidate_at + features.size] = features
        obs[row, pointer_at:pointer_at + pointers.size] = pointers
        obs[row, index_at:index_at + indices.size] = indices
        if candidate_count < int(schema["maxCandidates"]):
            tail = pointer_at + pointers.size
            obs[row, tail:tail + (int(schema["maxCandidates"]) - candidate_count) * pointer_dim] = -1
            obs[row, index_at + candidate_count:index_at + int(schema["maxCandidates"])] = -1
    return obs

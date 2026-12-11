"""Maskable policy: encode entities once, score every legal candidate with one head.

forward, get_distribution, and evaluate_actions all call score_observation.
The observation already holds the candidate features, pointers, and action
indices, so a training replay does not ask the live engine for another position.
"""

from __future__ import annotations

from typing import Any

import numpy as np
import torch as th
from torch import nn

from gym_union_arena.value_contract import VALUE_CONTRACT, assert_not_round6_value
from sb3_contrib.common.maskable.policies import MaskableActorCriticPolicy
from stable_baselines3.common.type_aliases import PyTorchObs, Schedule

HUGE_NEG = -1e8


class GlobalPool(nn.Module):
    """Role pools shared by the MLP and the transformer.

    Context carries resources, phase, and pending. Hand is one pool. Each
    side's front, energy, raid, and under cards are their own pool. Both
    backbones pass this vector into the candidate scorer.
    """

    def __init__(self, d_model: int, schema: dict):
        super().__init__()
        names = list(schema["entityNames"])
        roles = list(schema["roles"])
        self.role_at = names.index("role.0")
        self.role_count = len(roles)
        self.owner_me = names.index("ownerMe")
        self.owner_opp = names.index("ownerOpp")
        self.context = roles.index("context")
        self.hand = roles.index("hand")
        self.board = [roles.index(name) for name in ("board", "raid", "under")]
        self.missing = nn.Parameter(th.zeros(d_model))
        self.mix = nn.Sequential(
            nn.Linear(d_model * 4, d_model),
            nn.Tanh(),
            nn.Linear(d_model, d_model),
        )

    def _mean(self, hidden: th.Tensor, gate: th.Tensor) -> th.Tensor:
        weight = gate.unsqueeze(-1).to(hidden.dtype)
        pooled = (hidden * weight).sum(dim=1) / weight.sum(dim=1).clamp(min=1)
        empty = ~gate.any(dim=1)
        return th.where(empty.unsqueeze(-1), self.missing.unsqueeze(0), pooled)

    def forward(self, hidden: th.Tensor, raw: th.Tensor, entity_mask: th.Tensor) -> th.Tensor:
        role = raw[..., self.role_at:self.role_at + self.role_count]
        context = entity_mask & (role[..., self.context] > 0.5)
        hand = entity_mask & (role[..., self.hand] > 0.5)
        board = entity_mask & (sum(role[..., index] for index in self.board) > 0.5)
        mine = board & (raw[..., self.owner_me] > 0.5)
        theirs = board & (raw[..., self.owner_opp] > 0.5)
        pooled = th.cat([
            self._mean(hidden, context),
            self._mean(hidden, hand),
            self._mean(hidden, mine),
            self._mean(hidden, theirs),
        ], dim=-1)
        return self.mix(pooled)


class SharedCandidateHead(nn.Module):
    """One function of the global position, the entity states, and one candidate.

    The global vector is concatenated inside the tanh, so it changes relative
    scores. An unordered select is a mean. A group keeps pointer order.
    """

    def __init__(self, d_model: int, candidate_dim: int):
        super().__init__()
        self.missing = nn.Parameter(th.zeros(d_model))
        self.cand_proj = nn.Linear(candidate_dim, d_model)
        self.film_gamma = nn.Linear(d_model, d_model)
        self.film_beta = nn.Linear(d_model, d_model)
        self.net = nn.Sequential(
            nn.Linear(d_model * 8, d_model),
            nn.Tanh(),
            nn.Linear(d_model, 1),
        )

    def _take(self, entity_h: th.Tensor, index: th.Tensor) -> th.Tensor:
        safe = index.clamp(min=0).long()
        batch = th.arange(entity_h.shape[0], device=entity_h.device).unsqueeze(1).expand_as(safe)
        picked = entity_h[batch, safe]
        return th.where((index >= 0).unsqueeze(-1), picked, self.missing)

    def _pool(self, entity_h: th.Tensor, index: th.Tensor, ordered: bool) -> th.Tensor:
        safe = index.clamp(min=0).long()
        batch = th.arange(entity_h.shape[0], device=entity_h.device)[:, None, None].expand_as(safe)
        picked = entity_h[batch, safe]
        valid = index >= 0
        width = index.shape[-1]
        if ordered:
            slot_weight = th.arange(1, width + 1, device=index.device, dtype=entity_h.dtype)
        else:
            slot_weight = th.ones(width, device=index.device, dtype=entity_h.dtype)
        weights = slot_weight.view(1, 1, -1) * valid.to(entity_h.dtype)
        pooled = (picked * weights.unsqueeze(-1)).sum(dim=-2) / weights.sum(dim=-1, keepdim=True).clamp(min=1)
        empty = ~valid.any(dim=-1)
        return th.where(empty.unsqueeze(-1), self.missing.view(1, 1, -1), pooled)

    def forward(
        self, entity_h: th.Tensor, features: th.Tensor, pointers: th.Tensor,
        schema: dict, global_h: th.Tensor,
    ) -> th.Tensor:
        cap = int(schema["selectCap"])
        select_at = int(schema["pointerSelect"])
        group_at = int(schema["pointerGroup"])
        source = self._take(entity_h, pointers[..., int(schema["pointerSource"])])
        base = self._take(entity_h, pointers[..., int(schema["pointerBase"])])
        target = self._take(entity_h, pointers[..., int(schema["pointerTarget"])])
        dest = self._take(entity_h, pointers[..., int(schema["pointerDest"])])
        replaced = self._take(entity_h, pointers[..., int(schema["pointerReplaced"])])
        selected = self._pool(entity_h, pointers[..., select_at:select_at + cap], ordered=False)
        group = self._pool(entity_h, pointers[..., group_at:group_at + cap], ordered=True)
        # gamma(position) * candidate is first-order: a shared additive shift cannot do this.
        scale = self.film_gamma(global_h).unsqueeze(1)
        shift = self.film_beta(global_h).unsqueeze(1)
        modulated = self.cand_proj(features) * scale + shift
        parts = th.cat([
            source, base, target, dest, replaced, selected, group, modulated,
        ], dim=-1)
        return self.net(parts).squeeze(-1)


class EntityCandidatePolicy(MaskableActorCriticPolicy):
    """Transformer or per-entity MLP, then the same candidate head scattered into 3815 logits."""

    def __init__(
        self,
        observation_space,
        action_space,
        lr_schedule: Schedule,
        schema: dict,
        backbone: str = "transformer",
        d_model: int = 64,
        n_heads: int = 4,
        n_layers: int = 2,
        dropout: float = 0.0,
        dim_feedforward: int = 128,
        **kwargs: Any,
    ):
        if backbone not in ("transformer", "mlp"):
            raise ValueError("backbone must be transformer or mlp")
        if dropout != 0:
            raise ValueError("this prototype fixes dropout at 0")
        if backbone == "transformer" and (d_model != 64 or n_heads != 4 or n_layers != 2):
            raise ValueError("the transformer prototype is 2 layers, d_model 64, 4 heads")
        if int(schema["actionDim"]) != int(action_space.n):
            raise ValueError("action width does not match the stable index")
        if int(observation_space.shape[0]) != int(schema["obsDim"]):
            raise ValueError("observation is not the entity candidate vector")
        self.schema = dict(schema)
        self.backbone_name = backbone
        self.d_model = int(d_model)
        self.n_heads = int(n_heads)
        self.n_layers = int(n_layers)
        self.dropout_p = float(dropout)
        self.dim_feedforward = int(dim_feedforward)
        super().__init__(observation_space, action_space, lr_schedule, **kwargs)

    def _build(self, lr_schedule: Schedule) -> None:
        schema = self.schema
        d_model = self.d_model
        entity_dim = int(schema["entityDim"])
        candidate_dim = int(schema["candidateDim"])
        # Both backbones encode each entity on its own before any attention.
        # The global pool reads that local encoding, so B is not limited to a
        # single entity and C does not have to recover the position from attention.
        self.local_encoder = nn.Sequential(
            nn.Linear(entity_dim, d_model),
            nn.Tanh(),
            nn.Linear(d_model, d_model),
            nn.Tanh(),
        )
        if self.backbone_name == "transformer":
            layer = nn.TransformerEncoderLayer(
                d_model=d_model,
                nhead=self.n_heads,
                dim_feedforward=self.dim_feedforward,
                dropout=0.0,
                activation="relu",
                batch_first=True,
                norm_first=False,
            )
            self.entity_encoder = nn.TransformerEncoder(layer, num_layers=self.n_layers, enable_nested_tensor=False)
        else:
            self.entity_encoder = nn.Identity()
        self.global_pool = GlobalPool(d_model, schema)
        self.candidate_head = SharedCandidateHead(d_model, candidate_dim)
        self.value_head = nn.Sequential(nn.Linear(d_model, d_model), nn.Tanh(), nn.Linear(d_model, 1))
        self.optimizer = self.optimizer_class(self.parameters(), lr=lr_schedule(1), **self.optimizer_kwargs)

    def _encode_entities(self, entities: th.Tensor, mask: th.Tensor) -> tuple[th.Tensor, th.Tensor]:
        local = self.local_encoder(entities) * mask.unsqueeze(-1).to(dtype=th.float32)
        if self.backbone_name == "transformer":
            hidden = self.entity_encoder(local, src_key_padding_mask=~mask)
        else:
            hidden = self.entity_encoder(local)
        return hidden * mask.unsqueeze(-1).to(hidden.dtype), local

    def value_from_global(self, global_h: th.Tensor) -> th.Tensor:
        """Acting learner's scalar return estimate. Not a probability."""
        return self.value_head(global_h)

    def parameter_report(self) -> dict:
        actor = value = 0
        for name, param in self.named_parameters():
            count = int(param.numel())
            if "value" in name:
                value += count
            else:
                actor += count
        return {
            "actor": actor,
            "value": value,
            "total": actor + value,
            "bc_updated": actor,
        }

    def value_contract(self) -> dict:
        return dict(VALUE_CONTRACT)

    def _counts(self, raw: th.Tensor, cap: int, label: str) -> th.Tensor:
        rounded = th.round(raw)
        if th.any(~th.isfinite(raw)) or th.any(th.abs(raw - rounded) > 1e-4):
            raise RuntimeError(f"{label} count is not an integer")
        count = rounded.long()
        if th.any(count < 0) or th.any(count > cap):
            raise RuntimeError(f"{label} count is outside 0..{cap}")
        return count

    def _parse(self, obs: th.Tensor):
        schema = self.schema
        if obs.dim() == 1:
            obs = obs.unsqueeze(0)
        if obs.shape[-1] != int(schema["obsDim"]):
            raise RuntimeError("observation width is not the entity vector")
        batch = obs.shape[0]
        max_e = int(schema["maxEntities"])
        max_c = int(schema["maxCandidates"])
        entity_dim = int(schema["entityDim"])
        candidate_dim = int(schema["candidateDim"])
        pointer_dim = int(schema["pointerDim"])
        entity_count = self._counts(obs[:, schema["entityCount"]], max_e, "entity")
        candidate_count = self._counts(obs[:, schema["candidateCount"]], max_c, "candidate")
        if th.any(entity_count < 1):
            raise RuntimeError("a position has no entities")
        entities = obs[:, schema["entities"]:schema["entities"] + max_e * entity_dim].view(batch, max_e, entity_dim)
        features = obs[:, schema["candidates"]:schema["candidates"] + max_c * candidate_dim].view(batch, max_c, candidate_dim)
        pointers = obs[:, schema["pointers"]:schema["pointers"] + max_c * pointer_dim].view(batch, max_c, pointer_dim)
        action_index = obs[:, schema["actionIndex"]:schema["actionIndex"] + max_c]
        slots = th.arange(max_c, device=obs.device).unsqueeze(0)
        valid = slots < candidate_count.unsqueeze(1)
        if th.any((action_index < 0) & valid) or th.any((action_index >= schema["actionDim"]) & valid):
            raise RuntimeError("a stored candidate action index is outside the stable width")
        entity_slots = th.arange(max_e, device=obs.device).unsqueeze(0)
        entity_mask = entity_slots < entity_count.unsqueeze(1)
        self._check_pointers(pointers, valid, entity_count, max_e)
        return entities, entity_mask, features, pointers, action_index, valid

    def _check_pointers(self, pointers: th.Tensor, valid: th.Tensor, entity_count: th.Tensor, max_e: int) -> None:
        limit = entity_count.view(-1, 1, 1).to(pointers.dtype)
        used = pointers >= 0
        # The chosen slot is an index into the group, not an entity id.
        entity_part = pointers[..., :-1]
        used = entity_part >= 0
        candidate = valid.unsqueeze(-1)
        too_far = candidate & used & ((entity_part >= limit) | (entity_part >= max_e))
        if th.any(too_far):
            raise RuntimeError("a candidate pointer is outside this position's entities")

    def score_observation(self, obs: PyTorchObs, action_masks: np.ndarray | th.Tensor | None = None):
        """Encode once, score the stored candidates, scatter into the stable action vector."""
        if not isinstance(obs, th.Tensor):
            obs = th.as_tensor(obs, device=self.device, dtype=th.float32)
        else:
            obs = obs.to(self.device)
        entities, entity_mask, features, pointers, action_index, valid = self._parse(obs)
        entity_count = entity_mask.sum(dim=1)
        candidate_count = valid.sum(dim=1)
        limit_e = max(1, int(entity_count.max().item()))
        limit_c = max(1, int(candidate_count.max().item()))
        entities = entities[:, :limit_e]
        entity_mask = entity_mask[:, :limit_e]
        features = features[:, :limit_c]
        pointers = pointers[:, :limit_c]
        action_index = action_index[:, :limit_c]
        valid = valid[:, :limit_c]
        entity_h, local_h = self._encode_entities(entities, entity_mask)
        global_h = self.global_pool(local_h, entities, entity_mask)
        cand_logits = self.candidate_head(entity_h, features, pointers, self.schema, global_h)
        batch, action_dim = cand_logits.shape[0], int(self.schema["actionDim"])
        safe_index = action_index.clamp(min=0).long()
        written = th.zeros(batch, action_dim, device=obs.device)
        contrib = th.zeros(batch, action_dim, device=obs.device)
        write = valid & (action_index >= 0)
        written.scatter_add_(1, safe_index, write.float())
        contrib.scatter_add_(1, safe_index, th.where(write, cand_logits, th.zeros_like(cand_logits)))
        if th.any(written > 1):
            raise RuntimeError("two stored candidates share one stable action index")
        logits = th.where(written > 0, contrib, th.full_like(contrib, HUGE_NEG))
        masks = self._mask_tensor(action_masks, batch, action_dim)
        if masks is not None and not th.equal(written > 0, masks):
            raise RuntimeError("stored candidates do not match the stored action mask")
        value = self.value_from_global(global_h)
        return logits, value

    def _mask_tensor(self, action_masks, batch: int, action_dim: int) -> th.Tensor | None:
        if action_masks is None:
            return None
        mask = th.as_tensor(action_masks, device=self.device, dtype=th.bool)
        if mask.dim() == 1:
            mask = mask.unsqueeze(0)
        if tuple(mask.shape) != (batch, action_dim):
            raise RuntimeError(f"action mask shape {tuple(mask.shape)} does not match the batch")
        return mask

    def _distribution(self, logits: th.Tensor, action_masks):
        distribution = self.action_dist.proba_distribution(action_logits=logits)
        if action_masks is not None:
            distribution.apply_masking(action_masks)
        return distribution

    def forward(self, obs, deterministic: bool = False, action_masks=None):
        logits, values = self.score_observation(obs, action_masks)
        distribution = self._distribution(logits, action_masks)
        actions = distribution.get_actions(deterministic=deterministic)
        log_prob = distribution.log_prob(actions)
        return actions.reshape((-1, *self.action_space.shape)), values, log_prob

    def get_distribution(self, obs: PyTorchObs, action_masks=None):
        logits, _values = self.score_observation(obs, action_masks)
        return self._distribution(logits, action_masks)

    def evaluate_actions(self, obs: th.Tensor, actions: th.Tensor, action_masks=None):
        logits, values = self.score_observation(obs, action_masks)
        distribution = self._distribution(logits, action_masks)
        return values, distribution.log_prob(actions), distribution.entropy()

    def predict_values(self, obs: PyTorchObs) -> th.Tensor:
        _logits, values = self.score_observation(obs, None)
        return values

    def load_state_dict(self, state_dict, strict: bool = True):
        assert_not_round6_value(state_dict)
        return super().load_state_dict(state_dict, strict=strict)

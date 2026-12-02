"""MaskablePPO from the phase-2 B and C behavior-cloning weights.

The opponent stays official v2. The reward is the learner seat's normal
terminal result, +1 or -1. A is not trained. The BC files are read only.
Probe weights are not an endpoint. The comparison is step 0 against step
32768, and a short run is not substituted after the lock.
"""

from __future__ import annotations

import json
import os
import sys
import time
from collections import Counter
from pathlib import Path

import numpy as np
import torch as th

PYTHON = Path(__file__).resolve().parent
REPO = PYTHON.parents[2]
os.environ["PYTHONPATH"] = str(PYTHON) + os.pathsep + os.environ.get("PYTHONPATH", "")
os.environ.setdefault("OMP_NUM_THREADS", "1")
sys.path.insert(0, str(PYTHON))
os.chdir(REPO)
th.set_num_threads(1)

from gym_union_arena.entity_policy import EntityCandidatePolicy
from sb3_contrib import MaskablePPO
from stable_baselines3.common.callbacks import BaseCallback
from stable_baselines3.common.vec_env import SubprocVecEnv

from eval_phase2_strength import reserved_seeds, seed_is_reserved, tree_rss_kb
from gym_union_arena.env import (
    BOOTSTRAP,
    FAULTS,
    LegalActionGuard,
    TrainingAbort,
    UnionArenaSingleDeckEnv,
    sample_disposition,
)
from gym_union_arena.monitor import DecisionTally
from gym_union_arena.paired_data import schema_from_node
from gym_union_arena.segment_journal import (
    SegmentJournal,
    discard_record,
    program_version,
    resume_record,
    update_record,
)
from train_phase2_bc import make_policy
from train_round2 import sha256

ROUND = REPO / "training" / "gym-maskable" / "runs" / "phase2-round4"
BC_DIR = REPO / "training" / "gym-maskable" / "runs" / "phase2-round2" / "bc"
PLAN = ROUND / "seed-plan.json"
PROBE_PATH = ROUND / "probe.json"
LOCK_PATH = ROUND / "train-lock.json"
STEPS = 32768
FEASIBLE_S = 4 * 60 * 60
RSS_CAP_MB = 8192
MATCH_BASE = 590000
MATCH_SPAN = 8000
MATCH_END = MATCH_BASE + 6 * 4 * MATCH_SPAN - 1
PROBE_BASE = 582000
PROBE_STRIDE = 250
PROBE_END = 589999
PPO_SEEDS = {1: 194491, 2: 194492, 3: 194493}
PROBE_ALGO_SEED = 194499
OFFICIAL_SEEDS = list(range(580000, 580016))
EVAL_PROBE_SEEDS = list(range(579800, 579804))
LINES = tuple((kind, line) for kind in ("B", "C") for line in (1, 2, 3))
BC_SHA256 = {
    "B-line-1": "567332bebf5f58dc37ec81366ae1754e3c1359c0dacacdb127cc5e073006e9d5",
    "B-line-2": "f812ac6ed206af09e785774e516f396cea01f300a17dd26d166b8478576c5fba",
    "B-line-3": "c29764e5a23de7855f44e6868f911259f3014b99f8eb18246d7b77d743bfa2ed",
    "C-line-1": "5241677ce37bd5814e36dcaef5c973642559c884638b0737ebf6d5d8d977070e",
    "C-line-2": "c37d43472fcbe5755600513d0529a187aeb9a87a425f347df6a5a607db14bed5",
    "C-line-3": "e7af9fe5449658a1956e7beebf8741030687ecbd40055dfe02c6b431380c84af",
}
CANDIDATES = (
    {"n_envs": 2, "n_steps": 128, "batch_size": 64},
    {"n_envs": 4, "n_steps": 64, "batch_size": 64},
    {"n_envs": 4, "n_steps": 128, "batch_size": 128},
)
HYPER = {
    "learning_rate": 1e-4,
    "gamma": 0.995,
    "gae_lambda": 0.95,
    "clip_range": 0.2,
    "n_epochs": 4,
    "ent_coef": 0.01,
    "vf_coef": 0.5,
    "max_grad_norm": 0.5,
    "target_kl": 0.02,
}
LOG_KEYS = (
    "train/approx_kl",
    "train/entropy_loss",
    "train/value_loss",
    "train/policy_gradient_loss",
    "train/clip_fraction",
    "train/explained_variance",
)
SNAPSHOTS = (8192, 16384, 24576, 32768)


def bc_path(kind: str, line: int) -> Path:
    name = f"{kind}-line-{line}"
    path = BC_DIR / f"{name}.pt"
    digest = sha256(path)
    if digest != BC_SHA256[name]:
        raise SystemExit(f"{name} hash changed; the BC snapshot stays read-only")
    return path


def load_bc(path: Path) -> dict:
    try:
        blob = th.load(path, map_location="cpu", weights_only=True)
    except Exception:
        blob = th.load(path, map_location="cpu", weights_only=False)
    if not isinstance(blob, dict) or "state" not in blob:
        raise SystemExit(f"{path.name} is not a BC checkpoint")
    return blob


def install_bc(policy, state) -> None:
    """Load the actor and the untrained value, then put every parameter in Adam."""
    for _name, param in policy.named_parameters():
        param.requires_grad_(True)
    policy.load_state_dict(state)
    for _name, param in policy.named_parameters():
        param.requires_grad_(True)
    learning_rate = float(policy.optimizer.param_groups[0]["lr"])
    policy.optimizer = policy.optimizer_class(
        [param for param in policy.parameters() if param.requires_grad],
        lr=learning_rate,
        **policy.optimizer_kwargs,
    )


def value_is_trained(policy) -> dict:
    names = []
    opt_ids = {id(param) for group in policy.optimizer.param_groups for param in group["params"]}
    missing = []
    frozen = []
    for name, param in policy.named_parameters():
        if "value" not in name:
            continue
        names.append(name)
        if not param.requires_grad:
            frozen.append(name)
        if id(param) not in opt_ids:
            missing.append(name)
    if not names:
        raise SystemExit("value parameters were not found")
    return {
        "names": names,
        "requires_grad": not frozen,
        "in_optimizer": not missing,
        "frozen": frozen,
        "missing_from_optimizer": missing,
    }


def actor_view(policy, obs: np.ndarray, mask: np.ndarray) -> dict:
    policy.set_training_mode(False)
    obs_t = th.as_tensor(obs, dtype=th.float32).unsqueeze(0)
    mask_t = th.as_tensor(mask, dtype=th.bool).unsqueeze(0)
    with th.no_grad():
        logits, _value = policy.score_observation(obs_t, mask_t)
        legal = mask_t
        masked = logits.masked_fill(~legal, -1e8)
        probs = th.softmax(masked, dim=-1)
        action = int(policy.get_distribution(obs_t, mask_t).get_actions(deterministic=True).reshape(-1)[0].item())
    if not bool(mask[action]):
        raise SystemExit("deterministic action left the legal mask")
    return {
        "logits": logits.squeeze(0).detach().cpu().numpy(),
        "probs": probs.squeeze(0).detach().cpu().numpy(),
        "action": action,
    }


def views_match(left: dict, right: dict) -> bool:
    return (
        left["action"] == right["action"]
        and np.allclose(left["logits"], right["logits"], rtol=0, atol=1e-5)
        and np.allclose(left["probs"], right["probs"], rtol=0, atol=1e-5)
    )


def make_model(env, schema, kind: str, seed: int, hyper: dict):
    kwargs = {
        "schema": schema,
        "backbone": "mlp" if kind == "B" else "transformer",
    }
    return MaskablePPO(
        EntityCandidatePolicy,
        env,
        policy_kwargs=kwargs,
        n_steps=int(hyper["n_steps"]),
        batch_size=int(hyper["batch_size"]),
        n_epochs=int(hyper["n_epochs"]),
        learning_rate=float(hyper["learning_rate"]),
        gamma=float(hyper["gamma"]),
        gae_lambda=float(hyper["gae_lambda"]),
        clip_range=float(hyper["clip_range"]),
        ent_coef=float(hyper["ent_coef"]),
        vf_coef=float(hyper["vf_coef"]),
        max_grad_norm=float(hyper["max_grad_norm"]),
        target_kl=float(hyper["target_kl"]),
        seed=int(seed),
        verbose=0,
        device="cpu",
    )


def make_env(seed_base: int, entity_version: int = 2):
    def _init():
        th.set_num_threads(1)
        return LegalActionGuard(UnionArenaSingleDeckEnv(
            opponent="official-v2",
            representation="entity",
            entity_version=int(entity_version),
            randomize_first=True,
            randomize_seat=True,
            max_steps=600,
            seed_base=int(seed_base),
            timeout_s=180,
        ))
    return _init


def historical_reserved():
    """Older seed records. This round's own plan is not one of them."""
    ranges = []
    points = set()
    root = REPO / "training" / "gym-maskable" / "runs"
    from eval_phase2_strength import PLAN_NAMES, absorb_reserved
    for path in root.rglob("*.json"):
        if path.name not in PLAN_NAMES or "phase2-round3" in path.parts or "phase2-round4" in path.parts:
            continue
        if path.stat().st_size > 1_000_000:
            continue
        absorb_reserved(json.loads(path.read_text(encoding="utf-8")), ranges, points)
    return ranges, points


def assert_seeds_free() -> None:
    ranges, points = historical_reserved()
    wanted = OFFICIAL_SEEDS + EVAL_PROBE_SEEDS + [MATCH_BASE, MATCH_END, PROBE_BASE, PROBE_END]
    for seed in wanted:
        if seed_is_reserved(seed, ranges, points):
            raise SystemExit(f"seed {seed} is already reserved")
    occupied = ((MATCH_BASE, MATCH_END), (PROBE_BASE, PROBE_END), (579800, 580015))
    for low, high in ranges:
        for start, end in occupied:
            if not (high < start or low > end):
                raise SystemExit(f"{start}-{end} overlaps reserved {low}-{high}")


def write_seed_plan() -> None:
    PLAN.parent.mkdir(parents=True, exist_ok=True)
    payload = {
        "round": "phase2-ppo",
        "excluded_match_seeds": [[MATCH_BASE, MATCH_END], [PROBE_BASE, PROBE_END]],
        "probe_seeds": EVAL_PROBE_SEEDS,
        "seeds": [OFFICIAL_SEEDS[0], OFFICIAL_SEEDS[-1]],
        "ppo_algo_seeds": [PPO_SEEDS[1], PPO_SEEDS[2], PPO_SEEDS[3]],
        "probe_algo_seed": PROBE_ALGO_SEED,
        "official_eval_seeds": [OFFICIAL_SEEDS[0], OFFICIAL_SEEDS[-1]],
        "note": "Official eval is the closed pair 580000-580015. Probe seeds are points. Training matches use the excluded range.",
    }
    PLAN.write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8")


def match_bases(n_envs: int) -> dict:
    found = {}
    slot = 0
    for kind, line in LINES:
        chosen = []
        for _env in range(n_envs):
            base = MATCH_BASE + slot * MATCH_SPAN
            if base + MATCH_SPAN - 1 > MATCH_END:
                raise SystemExit("match seed span leaves the reserved range")
            chosen.append(base)
            slot += 1
        found[f"{kind}-line-{line}"] = chosen
    return found


def open_vec(bases: list, entity_version: int = 2):
    return SubprocVecEnv(
        [make_env(base, entity_version) for base in bases], start_method="spawn"
    )


class Trace(BaseCallback):
    def __init__(self, line_dir: Path, wall_cap_s: float, journal: SegmentJournal | None = None,
                 seeds: list | None = None, program: str = "unrecorded", rollout_steps: int = 0,
                 origin: float | None = None, history_complete: bool = False,
                 games_path: Path | None = None, segment_id: int = 0,
                 valid_total: int = 0, discarded_total: int = 0, interaction_base: int = 0):
        super().__init__()
        self.line_dir = line_dir
        self.wall_cap_s = wall_cap_s
        self.journal = journal
        self.seeds = list(seeds or [])
        self.program = program
        self.rollout_steps = int(rollout_steps)
        self.history_complete = bool(history_complete)
        self.started = time.perf_counter()
        self.origin = self.started if origin is None else origin
        self.saved = set()
        self.updates = []
        self.endings = Counter()
        self.tally = DecisionTally()
        self.peak_kb = 0
        self.rollout_s = []
        self.update_s = []
        self._mark = None
        self._rollout_ended = None
        self.stopped = None
        self.interaction = 0
        self.games_path = None if games_path is None else Path(games_path)
        self.segment_id = int(segment_id)
        self.valid_total = int(valid_total)
        self.discarded_total = int(discarded_total)
        self.interaction_base = int(interaction_base)
        self._logged_interaction = 0
        self._logged_steps = 0
        self._logged_at = self.origin
        self.games = []

    def _on_training_start(self) -> None:
        self.started = time.perf_counter()
        self._logged_at = self.started

    def _on_rollout_start(self) -> None:
        now = time.perf_counter()
        if self._rollout_ended is not None:
            self.update_s.append(now - self._rollout_ended)
        self._capture_log()
        self._save_if_needed()
        self._mark = now
        self.peak_kb = max(self.peak_kb, tree_rss_kb())

    def _on_step(self) -> bool:
        infos = self.locals["infos"]
        dones = self.locals["dones"]
        self.interaction += len(infos)
        rewards = self.locals.get("rewards")
        for index, (info, done) in enumerate(zip(infos, dones)):
            if done:
                reward = None
                if rewards is not None and index < len(rewards):
                    reward = float(rewards[index])
                self._append_game(info, reward)
                reason = info.get("end_reason") or "unknown"
                if sample_disposition(reason, bool(info.get("fault"))) == "exclude":
                    self.stopped = f"fault:{reason}"
                    return False
                self.endings[reason] += 1
            self.tally.add(info)
        if time.perf_counter() - self.started > self.wall_cap_s:
            self.stopped = "wall"
            return False
        return True

    def _on_rollout_end(self) -> None:
        self.rollout_s.append(time.perf_counter() - self._mark)
        self._rollout_ended = time.perf_counter()
        self.peak_kb = max(self.peak_kb, tree_rss_kb())
        done = len(self.rollout_s)
        if done == 1 or done % 8 == 0:
            print(
                f"rollout {done} steps {int(self.model.num_timesteps)} "
                f"elapsed {time.perf_counter() - self.started:.0f}s rss {self.peak_kb / 1024:.0f}MB",
                flush=True,
            )

    def _on_training_end(self) -> None:
        self._capture_log()
        self._save_if_needed()
        self.peak_kb = max(self.peak_kb, tree_rss_kb())

    def _capture_log(self) -> None:
        raw = dict(self.model.logger.name_to_value)
        if "train/approx_kl" not in raw:
            return
        row = {"timesteps": int(self.model.num_timesteps)}
        for key in LOG_KEYS:
            value = raw.get(key)
            row[key] = None if value is None else round(float(value), 6)
        if self.updates and self.updates[-1]["timesteps"] == row["timesteps"]:
            return
        self.updates.append(row)
        if self.journal is not None:
            now = time.perf_counter()
            process_s = now - self.origin
            delta_model = int(row["timesteps"]) - self._logged_steps
            delta_interaction = self.interaction - self._logged_interaction
            valid_delta = delta_model if delta_model == delta_interaction and delta_model >= 0 else "unrecorded"
            if valid_delta == "unrecorded":
                valid_total = "unrecorded"
            else:
                self.valid_total += int(valid_delta)
                valid_total = self.valid_total
            self.segment_id += 1
            self.journal.append(update_record(
                learner_steps=row["timesteps"],
                interaction_steps=self.interaction,
                rollout_steps=self.rollout_steps,
                seeds=self.seeds,
                program=self.program,
                elapsed_s=now - self.started,
                process_s=process_s,
                cumulative_s=process_s if self.history_complete else "unrecorded",
                segment_id=self.segment_id,
                valid_samples_delta=valid_delta,
                model_steps_delta=delta_model,
                discarded_steps_delta=0,
                interaction_delta=delta_interaction,
                elapsed_delta=now - self._logged_at,
                valid_samples_total=valid_total,
                model_steps_total=int(row["timesteps"]),
                discarded_steps_total=self.discarded_total,
                interaction_total=self.interaction_base + self.interaction,
            ))
            self._logged_steps = int(row["timesteps"])
            self._logged_interaction = self.interaction
            self._logged_at = now

    def _save_if_needed(self) -> None:
        step = int(self.model.num_timesteps)
        if step not in SNAPSHOTS or step in self.saved:
            return
        path = self.line_dir / f"step-{step}.zip"
        self.model.save(str(path))
        self.saved.add(step)

    def _append_game(self, info: dict, reward) -> None:
        reason = info.get("end_reason") or "unrecorded"
        seat = info.get("seat")
        winner = info.get("winner")
        first = info.get("first")
        if reason == "normal" and seat in (0, 1) and winner in (0, 1):
            result = "win" if winner == seat else "loss"
        elif reason == "unrecorded":
            result = "unrecorded"
        else:
            result = "unscored"
        row = {
            "match_seed": info.get("match_seed") if info.get("match_seed") is not None else "unrecorded",
            "seat": int(seat) if seat in (0, 1) else "unrecorded",
            "first": int(first) if first in (0, 1) else "unrecorded",
            "end_reason": reason,
            "result": result,
            "reward": None if reward is None else round(float(reward), 1),
            "learner_steps": int(self.model.num_timesteps),
        }
        self.games.append(row)
        if self.games_path is None:
            return
        self.games_path.parent.mkdir(parents=True, exist_ok=True)
        with self.games_path.open("a", encoding="utf-8") as handle:
            handle.write(json.dumps(row, ensure_ascii=False) + "\n")
            handle.flush()

    def discard_view(self) -> dict:
        """Steps since the last completed update. They are not a training sample."""
        return {
            "segment_id": self.segment_id + 1,
            "interaction_delta": self.interaction - self._logged_interaction,
            "discarded_steps_delta": self.interaction - self._logged_interaction,
            "valid_samples_total": self.valid_total,
            "model_steps_total": self._logged_steps,
            "discarded_steps_total": self.discarded_total + (self.interaction - self._logged_interaction),
            "interaction_total": self.interaction_base + self.interaction,
        }


def hyper_of(choice: dict) -> dict:
    row = dict(HYPER)
    row.update(choice)
    rollout = int(row["n_steps"]) * int(row["n_envs"])
    if STEPS % rollout != 0:
        raise SystemExit("rollout does not divide 32768")
    if rollout % int(row["batch_size"]) != 0:
        raise SystemExit("batch does not divide the rollout")
    return row


def project_seconds(rollout_s: float, update_s: float, rollout: int) -> float:
    return (STEPS / rollout) * (rollout_s + update_s)


def run_rollout(schema, kind: str, line: int, hyper: dict, bases: list, seed: int,
                entity_version: int = 2, probe_root: Path | None = None) -> dict:
    path = bc_path(kind, line)
    blob = load_bc(path)
    envs = open_vec(bases, entity_version)
    zip_path = (probe_root or (ROUND / "probe")) / f"{kind}-line-{line}-{hyper['n_envs']}x{hyper['n_steps']}.zip"
    zip_path.parent.mkdir(parents=True, exist_ok=True)
    try:
        model = make_model(envs, schema, kind, seed, hyper)
        for _name, param in model.policy.named_parameters():
            if "value" in _name:
                param.requires_grad_(False)
        install_bc(model.policy, blob["state"])
        check = value_is_trained(model.policy)
        if not check["requires_grad"] or not check["in_optimizer"]:
            raise SystemExit(f"value head was not restored into the optimizer: {check}")
        envs._seeds = list(bases)
        obs_batch = np.asarray(envs.reset())
        model._last_obs = obs_batch
        model._last_episode_starts = np.ones((len(bases),), dtype=bool)
        masks = np.stack([np.asarray(item) for item in envs.env_method("action_masks")])
        obs = obs_batch[0]
        mask = masks[0]
        reference = make_policy(kind, schema, int(blob["seed"]))
        reference.load_state_dict(blob["state"])
        reference.set_training_mode(False)
        current = actor_view(model.policy, obs, mask)
        original = actor_view(reference, obs, mask)
        if not views_match(current, original):
            raise SystemExit("0-step actor does not match the BC snapshot")
        model.save(str(zip_path))
        loaded = MaskablePPO.load(str(zip_path), device="cpu")
        restored = actor_view(loaded.policy, obs, mask)
        if not views_match(current, restored):
            raise SystemExit("save/load changed the 0-step actor")
        del loaded
        trace = Trace(zip_path.parent, wall_cap_s=900)
        started = time.perf_counter()
        try:
            model.learn(total_timesteps=int(hyper["n_steps"]) * int(hyper["n_envs"]), callback=trace, progress_bar=False)
        except TrainingAbort as error:
            return {"fault": error.reason, "detail": str(error)}
        elapsed = time.perf_counter() - started
        if trace.stopped:
            return {"fault": trace.stopped, "elapsed_s": round(elapsed, 3)}
        rollout_s = float(np.sum(trace.rollout_s))
        update_s = max(0.0, elapsed - rollout_s)
        return {
            "fault": None,
            "elapsed_s": round(elapsed, 3),
            "rollout_s": round(rollout_s, 3),
            "update_s": round(update_s, 3),
            "rss_mb": round(trace.peak_kb / 1024, 1),
            "endings": dict(trace.endings),
            "updates": trace.updates,
            "actor_matches_bc": True,
            "save_load_matches": True,
            "value": check,
        }
    finally:
        envs.close()
        if zip_path.exists():
            zip_path.unlink()


def choose_lock(schema) -> dict:
    if LOCK_PATH.is_file():
        existing = json.loads(LOCK_PATH.read_text(encoding="utf-8"))
        if existing.get("accepted") and int(existing.get("steps") or 0) == STEPS:
            print("train-lock.json is already accepted", flush=True)
            return {"accepted": True, "selected": {
                "n_envs": existing["hyper"]["n_envs"],
                "n_steps": existing["hyper"]["n_steps"],
            }}
    assert_seeds_free()
    write_seed_plan()
    measurements = []
    cursor = 0
    for choice in CANDIDATES:
        hyper = hyper_of(choice)
        bases = [PROBE_BASE + (cursor + offset) * PROBE_STRIDE for offset in range(hyper["n_envs"])]
        cursor += hyper["n_envs"]
        if bases[-1] + PROBE_STRIDE - 1 > PROBE_END:
            raise SystemExit("probe seeds left the reserved range")
        print(f"probe C {hyper['n_envs']}x{hyper['n_steps']}", flush=True)
        measured = run_rollout(schema, "C", 1, hyper, bases, PROBE_ALGO_SEED)
        rollout = hyper["n_steps"] * hyper["n_envs"]
        row = {"kind": "C", "hyper": hyper, "bases": bases, **measured}
        if not measured.get("fault"):
            per_line = project_seconds(measured["rollout_s"], measured["update_s"], rollout)
            row["projected_line_s"] = round(per_line, 1)
            row["projected_six_s"] = round(per_line * 6, 1)
            row["rss_ok"] = measured["rss_mb"] <= RSS_CAP_MB
        measurements.append(row)
        print(json.dumps({key: row[key] for key in row if key != "updates"}, ensure_ascii=False), flush=True)

    feasible = [
        row for row in measurements
        if not row.get("fault") and row.get("rss_ok") and row.get("projected_six_s", 1e18) <= FEASIBLE_S
    ]
    selected = min(feasible, key=lambda row: row["projected_six_s"]) if feasible else None
    mix = None
    if selected is None:
        ranked = [row for row in measurements if not row.get("fault") and row.get("rss_ok")]
        if ranked:
            fastest = min(ranked, key=lambda row: row["projected_line_s"])
            bases = [PROBE_BASE + (cursor + offset) * PROBE_STRIDE for offset in range(fastest["hyper"]["n_envs"])]
            cursor += fastest["hyper"]["n_envs"]
            if bases[-1] + PROBE_STRIDE - 1 > PROBE_END:
                raise SystemExit("probe seeds left the reserved range")
            print("probe B for the mixed projection", flush=True)
            measured = run_rollout(schema, "B", 1, fastest["hyper"], bases, PROBE_ALGO_SEED)
            rollout = fastest["hyper"]["n_steps"] * fastest["hyper"]["n_envs"]
            if not measured.get("fault"):
                per_b = project_seconds(measured["rollout_s"], measured["update_s"], rollout)
                mixed = 3 * per_b + 3 * fastest["projected_line_s"]
                mix = {
                    "hyper": fastest["hyper"],
                    "b_line_s": round(per_b, 1),
                    "c_line_s": fastest["projected_line_s"],
                    "projected_six_s": round(mixed, 1),
                    "rss_mb": measured["rss_mb"],
                    "fits": mixed <= FEASIBLE_S and measured["rss_mb"] <= RSS_CAP_MB,
                }
                if mix["fits"]:
                    selected = dict(fastest)
                    selected["projected_six_s"] = mix["projected_six_s"]
                    selected["mixed"] = True
    payload = {"measurements": measurements, "mixed": mix, "selected": None}
    if selected is None:
        best = min(
            (row for row in measurements if row.get("projected_six_s")),
            key=lambda row: row["projected_six_s"],
            default=None,
        )
        alternative = None
        if best:
            rollout = best["hyper"]["n_steps"] * best["hyper"]["n_envs"]
            scaled = int(STEPS * FEASIBLE_S / best["projected_six_s"])
            scaled -= scaled % rollout
            alternative = {
                "steps": scaled,
                "hyper": best["hyper"],
                "projected_full_s": best["projected_six_s"],
                "reason": "32768 learner steps on six lines does not fit the 4 hour cap at the measured rate",
            }
        payload["accepted"] = False
        payload["alternative"] = alternative
        PROBE_PATH.write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8")
        return payload

    per_line = selected["projected_six_s"] / 6
    lock = {
        "accepted": True,
        "steps": STEPS,
        "hyper": selected["hyper"],
        "projected_line_s": round(per_line, 1),
        "projected_six_s": selected["projected_six_s"],
        "line_wall_cap_s": round(per_line * 1.75 + 180, 1),
        "rss_cap_mb": RSS_CAP_MB,
        "feasible_s": FEASIBLE_S,
        "ppo_seeds": PPO_SEEDS,
        "match_bases": match_bases(int(selected["hyper"]["n_envs"])),
        "opponent": "official-v2",
        "reward": "learner-seat normal terminal +1/-1; step_cap and repeated_position bootstrap; faults abort",
        "comparison": [0, STEPS],
        "stop": "Stop at 32768. A wall cap or a fault leaves the line short. Do not add steps and do not use an intermediate snapshot as the endpoint.",
        "probe_weights": "deleted",
        "mixed_projection": bool(selected.get("mixed")),
    }
    payload["accepted"] = True
    payload["selected"] = {"n_envs": lock["hyper"]["n_envs"], "n_steps": lock["hyper"]["n_steps"]}
    PROBE_PATH.write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8")
    LOCK_PATH.write_text(json.dumps(lock, indent=2) + "\n", encoding="utf-8")
    return payload


def close_quiet(envs) -> None:
    processes = list(getattr(envs, "processes", []) or [])
    for proc in processes:
        if proc.is_alive():
            proc.terminate()
    for proc in processes:
        proc.join(timeout=5)
    envs.closed = True


def latest_snapshot(line_dir: Path):
    found = []
    for path in line_dir.glob("step-*.zip"):
        step = int(path.stem.split("-")[1])
        if step < STEPS:
            found.append((step, path))
    return max(found) if found else None


def train_locked() -> None:
    if not LOCK_PATH.is_file():
        raise SystemExit("train-lock.json is missing; probe and lock before training")
    lock = json.loads(LOCK_PATH.read_text(encoding="utf-8"))
    if not lock.get("accepted") or int(lock.get("steps")) != STEPS:
        raise SystemExit("the lock does not accept a 32768-step run")
    schema = schema_from_node(REPO)
    hyper = lock["hyper"]
    for kind, line in LINES:
        name = f"{kind}-line-{line}"
        line_dir = ROUND / "ppo" / name
        final = line_dir / f"step-{STEPS}.zip"
        if final.is_file():
            print(f"skip {name}; endpoint already exists", flush=True)
            continue
        line_dir.mkdir(parents=True, exist_ok=True)
        source = bc_path(kind, line)
        blob = load_bc(source)
        bases = [int(item) for item in lock["match_bases"][name]]
        journal = SegmentJournal(line_dir / "segments.jsonl")
        program = program_version(REPO)
        rollout = int(hyper["n_steps"]) * int(hyper["n_envs"])
        history_complete = latest_snapshot(line_dir) is None
        print(f"train {name} bases {bases}", flush=True)
        envs = open_vec(bases)
        faults = []
        traces = []
        resumed_from = None
        started = time.perf_counter()
        try:
            snapshot = latest_snapshot(line_dir)
            if snapshot is None:
                model = make_model(envs, schema, kind, int(lock["ppo_seeds"][str(line)]), hyper)
                install_bc(model.policy, blob["state"])
                check = value_is_trained(model.policy)
                if not check["requires_grad"] or not check["in_optimizer"]:
                    raise SystemExit(f"{name} value head is not in the optimizer")
                envs._seeds = list(bases)
                obs_batch = np.asarray(envs.reset())
                model._last_obs = obs_batch
                model._last_episode_starts = np.ones((len(bases),), dtype=bool)
                mask = np.asarray(envs.env_method("action_masks")[0])
                reference = make_policy(kind, schema, int(blob["seed"]))
                reference.load_state_dict(blob["state"])
                if not views_match(actor_view(model.policy, obs_batch[0], mask), actor_view(reference, obs_batch[0], mask)):
                    raise SystemExit(f"{name} 0-step actor does not match its BC snapshot")
            else:
                resumed_from = snapshot[0]
                model = MaskablePPO.load(str(snapshot[1]), env=envs, device="cpu")
                model.num_timesteps = int(resumed_from)
                envs._seeds = list(bases)
                obs_batch = np.asarray(envs.reset())
                model._last_obs = obs_batch
                model._last_episode_starts = np.ones((len(bases),), dtype=bool)
                journal.append(resume_record(resumed_from, bases, program))
                print(f"resume {name} from step {resumed_from}", flush=True)
            while int(model.num_timesteps) < STEPS and len(faults) <= 3:
                trace = Trace(
                    line_dir, float(lock["line_wall_cap_s"]), journal, bases, program, rollout,
                    origin=started, history_complete=history_complete,
                )
                traces.append(trace)
                try:
                    remaining = STEPS - int(model.num_timesteps)
                    model.learn(
                        total_timesteps=remaining, callback=trace, progress_bar=False,
                        reset_num_timesteps=False,
                    )
                    break
                except (TrainingAbort, EOFError, BrokenPipeError) as error:
                    faults.append({
                        "reason": getattr(error, "reason", "worker-exit"),
                        "detail": str(error)[:500],
                    })
                    journal.append(discard_record(
                        interaction_steps=trace.interaction,
                        fault=faults[-1]["reason"],
                        seeds=bases,
                        program=program,
                        process_s=time.perf_counter() - started,
                        cumulative_s=(time.perf_counter() - started) if history_complete else "unrecorded",
                    ))
                    print(f"{name} excluded a fault ({len(faults)})", flush=True)
                    close_quiet(envs)
                    snapshot = latest_snapshot(line_dir)
                    if snapshot is None or len(faults) > 3:
                        break
                    envs = open_vec(bases)
                    model = MaskablePPO.load(str(snapshot[1]), env=envs, device="cpu")
                    model.num_timesteps = int(snapshot[0])
                    envs._seeds = list(bases)
                    obs_batch = np.asarray(envs.reset())
                    model._last_obs = obs_batch
                    model._last_episode_starts = np.ones((len(bases),), dtype=bool)
                    resumed_from = snapshot[0]
                    journal.append(resume_record(
                        resumed_from, bases, program, process_s=time.perf_counter() - started
                    ))
                    print(f"resume {name} from step {resumed_from}", flush=True)
            elapsed = time.perf_counter() - started
            reached = int(model.num_timesteps)
            stopped = next((item.stopped for item in traces if item.stopped), None)
            if reached == STEPS and stopped is None and len(faults) <= 3:
                model.save(str(final))
                loaded = MaskablePPO.load(str(final), device="cpu")
                if int(loaded.num_timesteps) != STEPS:
                    raise SystemExit(f"{name} saved a different step count")
                del loaded
            endings = Counter()
            block = {"legal_blocker_opportunities": 0, "assigned": 0, "passed": 0, "other": 0, "unrecorded": 0}
            updates = []
            rollout_s = []
            update_s = []
            peak_kb = 0
            for item in traces:
                endings.update(item.endings)
                snap = item.tally.snapshot()["block"]
                for key in block:
                    block[key] += int(snap.get(key) or 0)
                updates.extend(item.updates)
                rollout_s.extend(item.rollout_s)
                update_s.extend(item.update_s)
                peak_kb = max(peak_kb, item.peak_kb)
            record = {
                "name": name,
                "kind": kind,
                "line": line,
                "bc": str(source.relative_to(REPO)),
                "bc_sha256": sha256(source),
                "bc_epoch": int(blob["epoch"]),
                "bc_algo_seed": int(blob["seed"]),
                "ppo_seed": int(lock["ppo_seeds"][str(line)]),
                "steps": reached,
                "complete": final.is_file(),
                "resumed_from": resumed_from,
                "wall_s": round(elapsed, 1),
                "faults": faults,
                "stopped": stopped,
                "endings": dict(endings),
                "block": block,
                "updates": updates,
                "rollout_s": [round(value, 3) for value in rollout_s],
                "update_s": [round(value, 3) for value in update_s],
                "rss_mb": round(peak_kb / 1024, 1),
                "endpoint_sha256": sha256(final) if final.is_file() else None,
                "normal_games": int(endings.get("normal", 0)),
                "bootstrap_games": int(sum(endings.get(reason, 0) for reason in BOOTSTRAP)),
                "excluded_faults": faults,
                "segments": str((line_dir / "segments.jsonl").relative_to(REPO)),
                "program": program,
            }
            (line_dir / "train.json").write_text(json.dumps(record, indent=2) + "\n", encoding="utf-8")
            print(f"done {name} steps {reached} complete {record['complete']}", flush=True)
            if stopped or not record["complete"]:
                raise SystemExit(f"{name} did not reach {STEPS}")
        finally:
            close_quiet(envs)
        if sha256(source) != BC_SHA256[name]:
            raise SystemExit(f"{name} BC file changed during training")


def main() -> None:
    command = sys.argv[1] if len(sys.argv) > 1 else "probe"
    if command == "probe":
        schema = schema_from_node(REPO)
        result = choose_lock(schema)
        if not result.get("accepted"):
            print("infeasible", json.dumps(result.get("alternative"), ensure_ascii=False), flush=True)
            raise SystemExit(2)
        print("locked", result["selected"], flush=True)
    elif command == "train":
        train_locked()
    else:
        raise SystemExit("use probe or train")


if __name__ == "__main__":
    main()

"""Three PPO seeds from one C-line-1 BC snapshot.

The match pool, seat rule, schema, opponent, reward, and round-5
hyperparameters stay fixed. Only the PPO training RNG changes. A cost probe
that includes the new learning record runs first. Official training starts
only when that probe projects inside 30 minutes per line. Probe weights are
deleted and are not resumed.
"""

from __future__ import annotations

import gc
import json
import math
import os
import random
import subprocess
import sys
import time
from pathlib import Path

import numpy as np
import torch as th
import torch.nn.functional as F
from gymnasium import spaces

PYTHON = Path(__file__).resolve().parent
REPO = PYTHON.parents[2]
os.environ["PYTHONPATH"] = str(PYTHON) + os.pathsep + os.environ.get("PYTHONPATH", "")
os.environ.setdefault("OMP_NUM_THREADS", "1")
sys.path.insert(0, str(PYTHON))
th.set_num_threads(1)

from c1_seed_decision import (  # noqa: E402
    ACTOR_CHECK_SEED,
    BC_SHA256,
    EVAL_SEEDS,
    EVAL_WALL_S,
    LINE_WALL_S,
    MATCH_BASES,
    MATCH_SPAN,
    OCCUPIED_ALGO,
    OCCUPIED_RANGES,
    PASS_LABEL,
    PPO_SEEDS,
    PROBE_ALGO_SEED,
    PROBE_BASES,
    PROBE_SAMPLES,
    PROBE_SPAN,
    PROBE_WALL_S,
    STEPS,
    TOTAL_WALL_S,
    check_examples,
    judge,
    probe_accepted,
    seed_conflicts,
    sequence_mismatches,
    sequence_table,
)
from eval_phase2_round5 import MIRROR, load_policy  # noqa: E402
from eval_round6 import student_p, t_stat  # noqa: E402
from eval_phase2_strength import (  # noqa: E402
    PLAN_NAMES,
    absorb_reserved,
    make_env,
    paired_rate_difference,
    play,
    registered_lines,
    reset_options,
    taipei_now,
    tasks_for,
    tree_rss_kb,
    value_leaves_the_action,
    versus_zero,
)
from gym_union_arena.env import (  # noqa: E402
    BOOTSTRAP,
    FAULTS,
    TrainingAbort,
    copy_diagnostics,
    diagnostic_names,
    sample_disposition,
    select_diagnostics,
)
from gym_union_arena.entity_policy import EntityCandidatePolicy  # noqa: E402
from gym_union_arena.paired_data import schema_from_node  # noqa: E402
from gym_union_arena.segment_journal import program_version  # noqa: E402
from sb3_contrib import MaskablePPO  # noqa: E402
from stable_baselines3.common.callbacks import BaseCallback  # noqa: E402
from stable_baselines3.common.utils import explained_variance  # noqa: E402
from train_phase2_bc import make_policy  # noqa: E402
from train_phase2_ppo import (  # noqa: E402
    BC_SHA256 as REGISTERED_BC,
    actor_view,
    bc_path,
    close_quiet,
    install_bc,
    load_bc,
    open_vec,
    value_is_trained,
    views_match,
)
from train_phase2_round5 import (  # noqa: E402
    SCHEMA_VERSION,
    locked_hyper,
    optimizer_tensors,
    stop_line,
)
from train_round2 import sha256  # noqa: E402

ROUND = REPO / "training" / "gym-maskable" / "runs" / "phase2-c1-retrain"
SPEC_SHA = "d9d9332fe9277808321ac5d16635a1991846347d"
ENGINE_PATH = "dist/universal-v2/engine.mjs"
SESSION_PATH = "training/gym-maskable/session.mjs"
LINE_NAMES = ("retrain-1", "retrain-2", "retrain-3")
LEGAL_FULL_CAP = 128
LEGAL_TOP = 32


def r6(value):
    if value is None:
        return None
    value = float(value)
    if not math.isfinite(value):
        return None
    return round(value, 6)


def mean_max(values):
    clean = [float(item) for item in values if item is not None and math.isfinite(float(item))]
    if not clean:
        return None, None
    return sum(clean) / len(clean), max(clean)


def write_json(path: Path, payload) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def read_jsonl(path: Path) -> list:
    if not path.is_file():
        return []
    return [json.loads(line) for line in path.read_text(encoding="utf-8").splitlines() if line.strip()]


def count_lines(path: Path) -> int:
    if not path.is_file():
        return 0
    with path.open(encoding="utf-8") as handle:
        return sum(1 for line in handle if line.strip())


def git_blob(spec: str) -> str:
    return subprocess.check_output(
        ["git", "rev-parse", spec], cwd=REPO, text=True,
    ).strip()


def file_blob(path: str) -> str:
    return subprocess.check_output(
        ["git", "hash-object", str(REPO / path)], cwd=REPO, text=True,
    ).strip()


def engine_lock() -> dict:
    engine_now = file_blob(ENGINE_PATH)
    engine_spec = git_blob(f"{SPEC_SHA}:{ENGINE_PATH}")
    if engine_now != engine_spec:
        raise SystemExit("engine.mjs differs from the locked rules blob")
    session_now = file_blob(SESSION_PATH)
    session_head = git_blob(f"HEAD:{SESSION_PATH}")
    if session_now != session_head:
        raise SystemExit("session.mjs has uncommitted changes")
    text = (REPO / SESSION_PATH).read_text(encoding="utf-8")
    if "engineBehavior:'front-rest-lock-any-zone'" not in text:
        raise SystemExit("the bridge does not record front-rest-lock-any-zone")
    if "this.rng=mulberry32(snapshot.policyRng" not in text.replace(" ", ""):
        raise SystemExit("the bridge RNG restore is not the patched form")
    version = subprocess.check_output(
        ["node", "--input-type=module", "-e", (
            "import {UNIVERSAL_V2_VERSION} from './dist/universal-v2/engine.mjs';"
            "process.stdout.write(UNIVERSAL_V2_VERSION);"
        )],
        cwd=REPO, text=True,
    ).strip()
    if version != "ua-v2.0":
        raise SystemExit(f"engine version string is {version}")
    return {
        "spec_sha": SPEC_SHA,
        "engine_version": version,
        "engine_behavior": "front-rest-lock-any-zone",
        "engine_blob": engine_now,
        "session_blob": session_now,
        "program": program_version(REPO),
    }


def reserved_from_plans() -> tuple[list, set]:
    ranges = list(OCCUPIED_RANGES)
    points = set(OCCUPIED_ALGO)
    root = REPO / "training" / "gym-maskable" / "runs"
    names = set(PLAN_NAMES) | {"train-lock.json"}
    for path in root.rglob("*.json"):
        if path.name not in names or ROUND in path.parents:
            continue
        if path.stat().st_size > 1_000_000:
            continue
        absorb_reserved(json.loads(path.read_text(encoding="utf-8")), ranges, points)
    return ranges, points


def assert_seeds_available() -> dict:
    check_examples()
    ranges, points = reserved_from_plans()
    found = seed_conflicts(ranges, points)
    if found:
        raise SystemExit("locked seeds are already used: " + ", ".join(found[:12]))
    digest = sha256(bc_path("C", 1))
    if digest != BC_SHA256 or REGISTERED_BC["C-line-1"] != BC_SHA256:
        raise SystemExit("C-line-1 hash is not the locked BC snapshot")
    hyper = locked_hyper()
    if abs(float(hyper["ent_coef"]) - 0.01) > 1e-12:
        raise SystemExit("entropy coefficient is not the locked 0.01")
    return {"ranges": len(ranges), "points": len(points), "hyper": hyper}


def schema_v3() -> dict:
    schema = schema_from_node(REPO, SCHEMA_VERSION)
    if int(schema["version"]) != 3 or int(schema["outsideCap"]) != 50:
        raise SystemExit("schema v3 was not loaded")
    return schema


class RecordingPPO(MaskablePPO):
    """MaskablePPO that records the update, without changing the update itself."""

    log_dir: Path | None = None
    measured_before = False
    effective_samples = 0
    pre_update_s = 0.0
    last_update_s = 0.0

    def train(self) -> None:
        if self.log_dir is None:
            raise RuntimeError("the learning record directory is missing")
        self.policy.set_training_mode(True)
        self._update_learning_rate(self.policy.optimizer)
        clip_range = self.clip_range(self._current_progress_remaining)  # type: ignore[operator]
        clip_range_vf = None
        if self.clip_range_vf is not None:
            clip_range_vf = self.clip_range_vf(self._current_progress_remaining)  # type: ignore[operator]
        if not self.measured_before:
            started = time.perf_counter()
            np_state = np.random.get_state()
            py_state = random.getstate()
            th_state = th.random.get_rng_state()
            try:
                with th.no_grad():
                    record = self._epochs(clip_range, clip_range_vf, apply_update=False, epochs=1)
            finally:
                np.random.set_state(np_state)
                random.setstate(py_state)
                th.random.set_rng_state(th_state)
            self.pre_update_s = time.perf_counter() - started
            record["phase"] = "before_first_update"
            record["optimizer_steps"] = 0
            self._write_update(record)
            self.measured_before = True
        started = time.perf_counter()
        record = self._epochs(
            clip_range, clip_range_vf, apply_update=True, epochs=int(self.n_epochs),
        )
        self.last_update_s = time.perf_counter() - started
        record["phase"] = "update"
        self._write_update(record)
        self._log_sb3(record, clip_range, clip_range_vf)
        self.effective_samples = int(self.num_timesteps)

    def _epochs(self, clip_range, clip_range_vf, apply_update: bool, epochs: int) -> dict:
        entropy_losses = []
        pg_losses = []
        value_losses = []
        clip_fractions = []
        kls = []
        entropies = []
        explained = []
        optimizer_steps = 0
        early = False
        continue_training = True
        for _epoch in range(int(epochs)):
            for rollout_data in self.rollout_buffer.get(self.batch_size):
                actions = rollout_data.actions
                if isinstance(self.action_space, spaces.Discrete):
                    actions = rollout_data.actions.long().flatten()
                values, log_prob, entropy = self.policy.evaluate_actions(
                    rollout_data.observations,
                    actions,
                    action_masks=rollout_data.action_masks,
                )
                values = values.flatten()
                advantages = rollout_data.advantages
                if self.normalize_advantage:
                    advantages = (advantages - advantages.mean()) / (advantages.std() + 1e-8)
                ratio = th.exp(log_prob - rollout_data.old_log_prob)
                policy_loss_1 = advantages * ratio
                policy_loss_2 = advantages * th.clamp(ratio, 1 - clip_range, 1 + clip_range)
                policy_loss = -th.min(policy_loss_1, policy_loss_2).mean()
                pg_losses.append(policy_loss.item())
                clip_fraction = th.mean((th.abs(ratio - 1) > clip_range).float()).item()
                clip_fractions.append(clip_fraction)
                if clip_range_vf is None:
                    values_pred = values
                else:
                    values_pred = rollout_data.old_values + th.clamp(
                        values - rollout_data.old_values, -clip_range_vf, clip_range_vf,
                    )
                value_loss = F.mse_loss(rollout_data.returns, values_pred)
                value_losses.append(value_loss.item())
                if entropy is None:
                    entropy_loss = -th.mean(-log_prob)
                    entropy_value = -entropy_loss
                else:
                    entropy_loss = -th.mean(entropy)
                    entropy_value = th.mean(entropy)
                entropy_losses.append(entropy_loss.item())
                entropies.append(float(entropy_value.item()))
                pred = values.detach().flatten().cpu().numpy()
                target = rollout_data.returns.detach().flatten().cpu().numpy()
                explained.append(float(explained_variance(pred, target)))
                with th.no_grad():
                    log_ratio = log_prob - rollout_data.old_log_prob
                    approx_kl = th.mean((th.exp(log_ratio) - 1) - log_ratio).cpu().numpy()
                    kls.append(float(approx_kl))
                if self.target_kl is not None and float(approx_kl) > 1.5 * float(self.target_kl):
                    continue_training = False
                    early = True
                    break
                if apply_update:
                    loss = policy_loss + self.ent_coef * entropy_loss + self.vf_coef * value_loss
                    self.policy.optimizer.zero_grad()
                    loss.backward()
                    th.nn.utils.clip_grad_norm_(self.policy.parameters(), self.max_grad_norm)
                    self.policy.optimizer.step()
                    optimizer_steps += 1
            if apply_update:
                self._n_updates += 1
            if not continue_training:
                break
        buffer_ev = explained_variance(
            np.asarray(self.rollout_buffer.values).flatten(),
            np.asarray(self.rollout_buffer.returns).flatten(),
        )
        kl_mean, kl_max = mean_max(kls)
        ent_mean, ent_max = mean_max(entropies)
        clip_mean, clip_max = mean_max(clip_fractions)
        value_mean, value_max = mean_max(value_losses)
        ev_mean, ev_max = mean_max(explained)
        return {
            "timesteps": int(self.num_timesteps),
            "minibatches": len(kls),
            "optimizer_steps": optimizer_steps,
            "early_stop": early,
            "kl_mean": r6(kl_mean),
            "kl_max": r6(kl_max),
            "entropy_mean": r6(ent_mean),
            "entropy_max": r6(ent_max),
            "entropy_loss_mean": r6(float(np.mean(entropy_losses)) if entropy_losses else None),
            "clip_fraction_mean": r6(clip_mean),
            "clip_fraction_max": r6(clip_max),
            "value_loss_mean": r6(value_mean),
            "value_loss_max": r6(value_max),
            "explained_variance_mean": r6(ev_mean),
            "explained_variance_max": r6(ev_max),
            "explained_variance_buffer": r6(buffer_ev),
            "policy_gradient_loss_mean": r6(float(np.mean(pg_losses)) if pg_losses else None),
            "_pg": pg_losses,
            "_value": value_losses,
            "_entropy_loss": entropy_losses,
            "_kl": kls,
            "_clip": clip_fractions,
        }

    def _write_update(self, record: dict) -> None:
        public = {key: value for key, value in record.items() if not key.startswith("_")}
        path = Path(self.log_dir) / "updates.jsonl"
        with path.open("a", encoding="utf-8") as handle:
            handle.write(json.dumps(public, ensure_ascii=False) + "\n")
            handle.flush()

    def _log_sb3(self, record: dict, clip_range, clip_range_vf) -> None:
        if not record["_kl"]:
            return
        self.logger.record("train/entropy_loss", float(np.mean(record["_entropy_loss"])))
        self.logger.record("train/policy_gradient_loss", float(np.mean(record["_pg"])))
        self.logger.record("train/value_loss", float(np.mean(record["_value"])))
        self.logger.record("train/approx_kl", float(np.mean(record["_kl"])))
        self.logger.record("train/clip_fraction", float(np.mean(record["_clip"])))
        self.logger.record("train/explained_variance", record["explained_variance_buffer"] or 0.0)
        self.logger.record("train/n_updates", self._n_updates, exclude="tensorboard")
        self.logger.record("train/clip_range", clip_range)


class LearnLog(BaseCallback):
    def __init__(self, line_dir: Path, bases: list, span: int, wall_s: float, origin: float):
        super().__init__()
        self.line_dir = Path(line_dir)
        self.line_dir.mkdir(parents=True, exist_ok=True)
        self.bases = [int(item) for item in bases]
        self.span = int(span)
        self.wall_s = float(wall_s)
        self.origin = float(origin)
        self.started = time.perf_counter()
        self.rows = []
        self.step_index = 0
        self.current = [None] * len(self.bases)
        self.interaction = 0
        self.endings = {}
        self.games = 0
        self.wins = 0
        self.losses = 0
        self.rollout_s = []
        self._mark = None
        self.stopped = None
        self.peak_kb = 0
        self._steps = (self.line_dir / "steps.jsonl").open("a", encoding="utf-8")
        self._legal = (self.line_dir / "legal.jsonl").open("a", encoding="utf-8")
        self._games = (self.line_dir / "games.jsonl").open("a", encoding="utf-8")

    def close(self) -> None:
        for handle in (self._steps, self._legal, self._games):
            handle.close()

    def _on_rollout_start(self) -> None:
        self._mark = time.perf_counter()
        self.rows = []
        self.step_index = 0
        self.peak_kb = max(self.peak_kb, tree_rss_kb())

    def _on_step(self) -> bool:
        infos = self.locals["infos"]
        dones = np.asarray(self.locals["dones"], dtype=bool).reshape(-1)
        rewards = np.asarray(self.locals["rewards"], dtype=float).reshape(-1)
        actions = np.asarray(self.locals["actions"]).reshape(-1)
        masks = self.locals.get("action_masks")
        if masks is None:
            self._stop("missing-mask")
            return False
        self.interaction += len(infos)
        base = self.step_index * len(infos)
        for env, info in enumerate(infos):
            reason = info.get("end_reason")
            done = bool(dones[env])
            match_seed = info.get("match_seed")
            if not self._seed_follows(env, match_seed):
                return False
            if done:
                self._game(env, info, float(rewards[env]))
                if sample_disposition(reason, bool(info.get("fault"))) == "exclude":
                    self._stop(f"fault:{reason or 'unknown'}")
                    return False
            row = {
                "step": int(self.step_index),
                "env": int(env),
                "reward": r6(rewards[env]),
                "terminal": bool(done and reason == "normal"),
                "truncated": bool(done and reason in BOOTSTRAP),
                "end_reason": reason,
                "action": int(actions[env]),
                "match_seed": None if match_seed is None else int(match_seed),
            }
            self.rows.append(row)
            if (base + env) % 64 == 0:
                self._legal_record(env, int(actions[env]), masks[env])
        self.step_index += 1
        if time.perf_counter() - self.origin > self.wall_s:
            self._stop("wall")
            return False
        return True

    def _seed_follows(self, env: int, match_seed) -> bool:
        if match_seed is None:
            self._stop("missing-match-seed")
            return False
        seed = int(match_seed)
        previous = self.current[env]
        expected = self.bases[env] if previous is None else previous if seed == previous else previous + 1
        if seed != expected or seed >= self.bases[env] + self.span:
            self._stop("match-sequence")
            return False
        self.current[env] = seed
        return True

    def _game(self, env: int, info: dict, reward: float) -> None:
        reason = info.get("end_reason") or "unrecorded"
        seat = info.get("seat")
        winner = info.get("winner")
        first = info.get("first")
        if reason == "normal" and winner in (0, 1) and seat in (0, 1):
            result = "win" if winner == seat else "loss"
        else:
            result = "unscored"
        self.endings[reason] = self.endings.get(reason, 0) + 1
        self.games += 1
        if result == "win":
            self.wins += 1
        elif result == "loss":
            self.losses += 1
        row = {
            "env": int(env),
            "match_seed": int(info["match_seed"]),
            "seat": int(seat) if seat in (0, 1) else None,
            "first": int(first) if first in (0, 1) else None,
            "end_reason": reason,
            "result": result,
            "reward": r6(reward),
            "learner_steps": int(self.model.num_timesteps),
        }
        self._games.write(json.dumps(row, ensure_ascii=False) + "\n")
        self._games.flush()

    def _legal_record(self, env: int, action: int, mask) -> None:
        obs = self.locals["obs_tensor"][env:env + 1]
        mask_row = np.asarray(mask, dtype=bool).reshape(-1)
        with th.no_grad():
            distribution = self.model.policy.get_distribution(
                obs, th.as_tensor(mask_row, dtype=th.bool).unsqueeze(0),
            )
            probs = distribution.distribution.probs.detach().cpu().numpy().reshape(-1)
        legal = np.flatnonzero(mask_row)
        pairs = [[int(index), r6(probs[index])] for index in legal]
        stored = "legal"
        if len(pairs) > LEGAL_FULL_CAP:
            ranked = sorted(pairs, key=lambda item: item[1], reverse=True)[:LEGAL_TOP]
            if action not in {item[0] for item in ranked}:
                ranked.append([action, r6(probs[action])])
            pairs = ranked
            stored = "top32+chosen"
        record = {
            "step": int(self.step_index),
            "env": int(env),
            "legal_count": int(len(legal)),
            "stored": stored,
            "chosen": int(action),
            "chosen_prob": r6(probs[action]) if 0 <= action < len(probs) else None,
            "candidates": pairs,
        }
        del probs
        self._legal.write(json.dumps(record, ensure_ascii=False) + "\n")
        self._legal.flush()

    def _on_rollout_end(self) -> None:
        self.rollout_s.append(time.perf_counter() - self._mark)
        buffer = self.model.rollout_buffer
        rewards = np.asarray(buffer.rewards)
        if rewards.shape[0] * rewards.shape[1] != len(self.rows):
            raise RuntimeError("the step record does not match the rollout buffer")
        actions = np.asarray(buffer.actions).reshape(rewards.shape[0], rewards.shape[1], -1)
        values = np.asarray(buffer.values).reshape(rewards.shape)
        advantages = np.asarray(buffer.advantages).reshape(rewards.shape)
        returns = np.asarray(buffer.returns).reshape(rewards.shape)
        log_probs = np.asarray(buffer.log_probs).reshape(rewards.shape[0], rewards.shape[1], -1)
        for step in range(rewards.shape[0]):
            for env in range(rewards.shape[1]):
                row = self.rows[step * rewards.shape[1] + env]
                action = int(actions[step, env].reshape(-1)[0])
                if action != int(row["action"]):
                    raise RuntimeError("the recorded action left the rollout buffer order")
                row.update({
                    "gae_reward": r6(rewards[step, env]),
                    "value": r6(values[step, env]),
                    "advantage": r6(advantages[step, env]),
                    "return": r6(returns[step, env]),
                    "log_prob": r6(log_probs[step, env].reshape(-1)[0]),
                    "included_in_update": True,
                })
                self._steps.write(json.dumps(row, ensure_ascii=False) + "\n")
        self._steps.flush()
        self.rows = []
        self.peak_kb = max(self.peak_kb, tree_rss_kb())
        done = len(self.rollout_s)
        if done == 1 or done % 8 == 0:
            print(
                f"rollout {done} steps {int(self.model.num_timesteps)} "
                f"elapsed {time.perf_counter() - self.origin:.0f}s",
                flush=True,
            )

    def _stop(self, reason: str) -> None:
        if self.stopped is None:
            self.stopped = reason
            self._flush_discarded()

    def _flush_discarded(self) -> None:
        for row in self.rows:
            row["included_in_update"] = False
            row["advantage"] = None
            row["return"] = None
            self._steps.write(json.dumps(row, ensure_ascii=False) + "\n")
        self._steps.flush()
        self.rows = []

    def _on_training_end(self) -> None:
        self.peak_kb = max(self.peak_kb, tree_rss_kb())


def make_recording(env, schema, seed: int, hyper: dict) -> RecordingPPO:
    return RecordingPPO(
        EntityCandidatePolicy,
        env,
        policy_kwargs={"schema": schema, "backbone": "transformer"},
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


def opening_of(envs) -> list:
    seeds = envs.env_method("get_wrapper_attr", "match_seed")
    seats = envs.env_method("get_wrapper_attr", "seat")
    firsts = envs.env_method("get_wrapper_attr", "first")
    return [
        {"env": index, "match_seed": int(seeds[index]), "seat": int(seats[index]), "first": int(firsts[index])}
        for index in range(len(seeds))
    ]


def prepare(bases, algo_seed, hyper, schema, log_dir: Path):
    source = bc_path("C", 1)
    blob = load_bc(source)
    envs = open_vec(list(bases), SCHEMA_VERSION)
    try:
        if int(envs.action_space.n) != int(schema["actionDim"]):
            raise RuntimeError("the environment action width is not schema v3")
        model = make_recording(envs, schema, algo_seed, hyper)
        install_bc(model.policy, blob["state"])
        check = value_is_trained(model.policy)
        fresh = optimizer_tensors(model.policy)
        if not check["requires_grad"] or not check["in_optimizer"] or fresh != 0:
            raise RuntimeError(f"the optimizer was not a fresh Adam state: {check} tensors={fresh}")
        if int(model.num_timesteps) != 0:
            raise RuntimeError("training did not start at step 0")
        envs._seeds = list(bases)
        obs_batch = np.asarray(envs.reset())
        model._last_obs = obs_batch
        model._last_episode_starts = np.ones((len(bases),), dtype=bool)
        opening = opening_of(envs)
        for row, base in zip(opening, bases):
            if row["match_seed"] != int(base) or row["seat"] not in (0, 1) or row["first"] not in (0, 1):
                raise RuntimeError("the first reset did not use the shared match base")
        mask = np.asarray(envs.env_method("action_masks")[0])
        reference = make_policy("C", schema, int(blob["seed"]))
        reference.load_state_dict(blob["state"])
        reference.set_training_mode(False)
        if not views_match(
            actor_view(model.policy, obs_batch[0], mask),
            actor_view(reference, obs_batch[0], mask),
        ):
            raise RuntimeError("the 0-step actor does not match the BC snapshot")
        model.log_dir = log_dir
        return envs, model, opening, blob, source, check
    except Exception:
        close_quiet(envs)
        raise


def records_ready(directory: Path, samples: int) -> bool:
    updates = read_jsonl(directory / "updates.jsonl")
    phases = [row.get("phase") for row in updates]
    if phases.count("before_first_update") != 1 or "update" not in phases:
        return False
    required = (
        "kl_mean", "kl_max", "entropy_mean", "entropy_max",
        "clip_fraction_mean", "clip_fraction_max",
        "value_loss_mean", "value_loss_max",
    )
    present = required + (
        "explained_variance_mean", "explained_variance_max", "explained_variance_buffer",
    )
    if any(any(key not in row for key in present) for row in updates):
        return False
    if any(any(row.get(key) is None for key in required) for row in updates):
        return False
    if count_lines(directory / "steps.jsonl") != int(samples):
        return False
    legal = read_jsonl(directory / "legal.jsonl")
    if len(legal) < 1 or any("candidates" not in row for row in legal):
        return False
    return not any(directory.glob("*.zip"))


def run_probe(schema, hyper, identity) -> dict:
    directory = ROUND / "probe"
    if directory.exists():
        raise SystemExit("a probe directory already exists; it will not be resumed")
    directory.mkdir(parents=True)
    started = time.perf_counter()
    started_at = taipei_now()
    before_diagnostics = diagnostic_names()
    envs = None
    log = None
    fault = None
    try:
        envs, model, opening, _blob, _source, value = prepare(
            PROBE_BASES, PROBE_ALGO_SEED, hyper, schema, directory,
        )
        log = LearnLog(directory, PROBE_BASES, PROBE_SPAN, PROBE_WALL_S, started)
        try:
            model.learn(
                total_timesteps=PROBE_SAMPLES, callback=log, progress_bar=False, reset_num_timesteps=False,
            )
        except Exception as error:
            fault = error
        elapsed = time.perf_counter() - started
        if fault is not None or (log and log.stopped):
            selected = select_diagnostics(before_diagnostics, getattr(fault, "path", None))
            copy_diagnostics(selected["paths"], directory / "diagnostics")
            stop_line(
                directory,
                getattr(fault, "reason", None) or (log.stopped if log else "probe"),
                selected["record"],
            )
        samples = int(model.num_timesteps)
        payload = {
            "started_at": started_at,
            "finished_at": taipei_now(),
            "elapsed_s": round(elapsed, 3),
            "samples": samples,
            "effective_samples": int(model.effective_samples),
            "rollout_s": round(float(np.sum(log.rollout_s)), 3) if log else None,
            "pre_update_s": round(float(model.pre_update_s), 3),
            "update_s": round(float(model.last_update_s), 3),
            "opening": opening,
            "value": value,
            "endings": log.endings if log else {},
            "stopped": None if log is None else log.stopped,
            "fault": None if fault is None else getattr(fault, "reason", str(fault)),
            "program": identity["program"],
            "weights": "discarded",
        }
        return payload
    finally:
        if log is not None:
            log.close()
        if envs is not None:
            close_quiet(envs)
        for path in directory.glob("*.zip"):
            path.unlink()
        gc.collect()


def train_one(name, algo_seed, hyper, schema, identity, wall_s: float, reference_opening, reference_table):
    directory = ROUND / name
    directory.mkdir(parents=True, exist_ok=True)
    started = time.perf_counter()
    started_at = taipei_now()
    before_diagnostics = diagnostic_names()
    envs = None
    log = None
    fault = None
    model = None
    try:
        envs, model, opening, blob, source, value = prepare(
            MATCH_BASES, algo_seed, hyper, schema, directory,
        )
        if reference_opening is not None and opening != reference_opening:
            fault = RuntimeError("opening seat sequence differs across PPO seeds")
        else:
            write_json(directory / "opening.json", opening)
            log = LearnLog(directory, MATCH_BASES, MATCH_SPAN, wall_s, started)
            try:
                model.learn(
                    total_timesteps=STEPS, callback=log, progress_bar=False, reset_num_timesteps=False,
                )
            except Exception as error:
                fault = error
        table = None
        mismatch = []
        if log is not None:
            table, sequence_error = sequence_table(read_jsonl(directory / "games.jsonl"), MATCH_BASES, MATCH_SPAN)
            if sequence_error and fault is None:
                fault = RuntimeError(sequence_error)
            if table is not None and reference_table is not None:
                mismatch = sequence_mismatches(reference_table, table)
                if mismatch and fault is None:
                    fault = RuntimeError("a later match seed changed seat or first")
        complete = (
            fault is None and log is not None and log.stopped is None
            and model is not None and int(model.effective_samples) == STEPS
            and int(model.num_timesteps) == STEPS and not mismatch
        )
        endpoint = directory / f"step-{STEPS}.zip"
        logged_steps = count_lines(directory / "steps.jsonl")
        logged_updates = read_jsonl(directory / "updates.jsonl")
        update_count = sum(row.get("phase") == "update" for row in logged_updates)
        before_count = sum(row.get("phase") == "before_first_update" for row in logged_updates)
        legal_count = count_lines(directory / "legal.jsonl")
        complete = complete and logged_steps == STEPS and update_count == STEPS // PROBE_SAMPLES
        complete = complete and before_count == 1 and legal_count >= STEPS // 64
        saved = False
        if complete:
            try:
                model.save(str(endpoint), exclude=["log_dir"])
                saved = True
            except Exception as error:
                complete = False
                fault = error
        if not saved and model is not None:
            try:
                model.save(str(directory / "incomplete-snapshot.zip"), exclude=["log_dir"])
            except Exception:
                pass
            write_json(directory / "endpoint.json", {
                "endpoint": False, "reason": "not the fixed 32768-step endpoint",
            })
        reason = None
        if fault is not None:
            reason = getattr(fault, "reason", None) or str(fault)
        elif log is not None and log.stopped:
            reason = log.stopped
        elif not complete:
            reason = "short"
        if not complete:
            selected = select_diagnostics(before_diagnostics, getattr(fault, "path", None) if fault is not None else None)
            copy_diagnostics(selected["paths"], directory / "diagnostics")
            stop_line(directory, reason or "incomplete", selected["record"])
        record = {
            "name": name,
            "ppo_seed": int(algo_seed),
            "bc_sha256": sha256(source),
            "bc_algo_seed": int(blob["seed"]),
            "optimizer": "new-adam",
            "optimizer_tensors_at_start": 0,
            "value": value,
            "opening": opening,
            "steps": None if model is None else int(model.num_timesteps),
            "effective_samples": None if model is None else int(model.effective_samples),
            "interaction_steps": None if log is None else int(log.interaction),
            "games": None if log is None else int(log.games),
            "wins": None if log is None else int(log.wins),
            "losses": None if log is None else int(log.losses),
            "endings": {} if log is None else log.endings,
            "complete": complete,
            "stopped": reason,
            "wall_s": round(time.perf_counter() - started, 1),
            "started_at": started_at,
            "finished_at": taipei_now(),
            "program": identity["program"],
            "endpoint_sha256": sha256(endpoint) if complete else None,
            "rss_mb": None if log is None else round(log.peak_kb / 1024, 1),
        }
        write_json(directory / "train.json", record)
        return record, opening, table
    except Exception as error:
        if model is not None and not (directory / "incomplete-snapshot.zip").is_file():
            try:
                model.save(str(directory / "incomplete-snapshot.zip"), exclude=["log_dir"])
            except Exception:
                pass
            write_json(directory / "endpoint.json", {
                "endpoint": False, "reason": "not the fixed 32768-step endpoint",
            })
        record = {
            "name": name,
            "ppo_seed": int(algo_seed),
            "complete": False,
            "stopped": str(error),
            "wall_s": round(time.perf_counter() - started, 1),
            "started_at": started_at,
            "finished_at": taipei_now(),
            "program": identity["program"],
            "endpoint_sha256": None,
        }
        write_json(directory / "train.json", record)
        if not (directory / "stopped.json").is_file():
            write_json(directory / "stopped.json", {"reason": str(error), "resumable": False, "endpoint": False})
        return record, None, None
    finally:
        if log is not None:
            log.close()
        if envs is not None:
            close_quiet(envs)
        gc.collect()


def rates_for(rows: list[dict]):
    grouped = {}
    for row in rows:
        grouped.setdefault(int(row["seed"]), []).append(row)
    if set(grouped) != set(EVAL_SEEDS):
        return None, "seeds differ from the locked 16"
    rates = []
    for seed in EVAL_SEEDS:
        group = grouped[seed]
        if len(group) != 4:
            return None, f"seed {seed} does not have 4 games"
        if any(row.get("reason") in FAULTS or row.get("reason") in ("communication", "missing_digest") for row in group):
            return None, f"seed {seed} contains a fault"
        wins = sum(float(row["reward"] or 0) > 0 for row in group)
        rates.append({"seed": int(seed), "wins": wins, "games": 4, "rate": wins / 4})
    return rates, None


def evaluate(schema, identity, endpoints: list[dict]) -> dict:
    started = time.perf_counter()
    started_at = taipei_now()
    deadline = started + EVAL_WALL_S
    registered = registered_lines()
    games = []
    played = []
    check_env = make_env("entity", SCHEMA_VERSION)
    try:
        obs, _info = check_env.reset(options=reset_options(ACTOR_CHECK_SEED, 0, 0))
        policy = load_policy(endpoints[0], schema, registered)
        value_leaves_the_action(policy, obs, check_env.action_masks())
        del policy
    except (Exception, SystemExit) as error:
        return {
            "complete": False, "reason": str(error), "games": 0, "played": [],
            "wall_s": round(time.perf_counter() - started, 1),
        }
    finally:
        check_env.close()
    specs = list(endpoints) + [MIRROR]
    for spec in specs:
        if time.perf_counter() >= deadline:
            return {"complete": False, "reason": "wall", "games": len(games), "played": played}
        policy = None if spec.get("path") is None else load_policy(spec, schema, registered)
        if policy is not None:
            policy.set_training_mode(False)
        outcome = play(tasks_for(spec, EVAL_SEEDS), policy, "entity", SCHEMA_VERSION)
        block = outcome["games"]
        for row in block:
            row["model"] = spec["id"]
            row["schema_version"] = SCHEMA_VERSION
        games.extend(block)
        played.append(spec["id"])
        print(spec["id"], len(block), flush=True)
        del policy
        if time.perf_counter() >= deadline and spec is not specs[-1]:
            break
    path = ROUND / "games.jsonl"
    with path.open("w", encoding="utf-8") as handle:
        for row in games:
            handle.write(json.dumps(row, ensure_ascii=False) + "\n")
    expected = 4 * 64 + 64
    complete = len(games) == expected and set(played) == {spec["id"] for spec in specs}
    return {
        "complete": complete,
        "reason": None if complete else "incomplete",
        "games": len(games),
        "expected": expected,
        "played": played,
        "wall_s": round(time.perf_counter() - started, 1),
        "started_at": started_at,
        "finished_at": taipei_now(),
        "program": identity["program"],
        "deterministic_actor": True,
        "rows": games,
    }


def line_comparisons(games: list[dict]) -> list[dict]:
    bc = [row for row in games if row["model"] == "C-line-1-bc"]
    bc_rates, bc_error = rates_for(bc)
    rows = []
    for index, name in enumerate(LINE_NAMES, start=1):
        ppo = [row for row in games if row["model"] == f"{name}-ppo"]
        rates, error = rates_for(ppo)
        if bc_rates is None or rates is None:
            rows.append({
                "name": name, "mean": None, "p": None, "complete": False, "n": 0,
                "error": error or bc_error,
            })
            continue
        diffs, missing = paired_rate_difference(rates, bc_rates)
        if missing or len(diffs) != 16:
            rows.append({"name": name, "mean": None, "p": None, "complete": False, "n": len(diffs)})
            continue
        summary = versus_zero(diffs)
        raw_mean = float(np.mean([item["difference"] for item in diffs]))
        _rounded_mean, stat = t_stat([item["difference"] for item in diffs])
        if stat is None or not math.isfinite(stat):
            probability = 1.0 if raw_mean == 0 else 0.0
        else:
            probability = float(student_p(abs(stat), len(diffs) - 1))
        rows.append({
            "name": name,
            "ppo_seed": PPO_SEEDS[index - 1],
            "mean": raw_mean,
            "mean_rounded": summary["mean"],
            "low": summary["low"],
            "high": summary["high"],
            "p": probability,
            "p_rounded": summary.get("p"),
            "n": summary["n"],
            "complete": summary["n"] == 16 and probability is not None,
            "seeds_higher": summary["seeds_higher"],
            "seeds_lower": summary["seeds_lower"],
            "seeds_tie": summary["seeds_tie"],
            "ppo_rate": round(float(np.mean([row["rate"] for row in rates])), 4),
            "bc_rate": round(float(np.mean([row["rate"] for row in bc_rates])), 4),
            "diffs": diffs,
        })
    return rows


def mirror_rate(games: list[dict]) -> dict:
    rows = [row for row in games if row["model"] == "v2-mirror"]
    if len(rows) != 64:
        return {"games": len(rows), "complete": False}
    wins = sum(float(row["reward"] or 0) > 0 for row in rows)
    return {"games": 64, "wins": wins, "rate": round(wins / 64, 4), "complete": True}


def write_report(document: dict) -> None:
    lines = [
        "# 固定 C-line-1 BC、三個 PPO 種子",
        "",
        f"狀態：{document['status']}",
        "",
        "起點是 C-line-1 的原始 BC，sha256 "
        f"`{BC_SHA256}`。這個起點是看過前輪結果後選定的，結論只適用於這一份快照，不代表 C 架構整體。",
        "",
        "唯一預先指定的變因是三個 PPO 訓練亂數。三條線共用同一組環境起點、同一條後續對局種子序列，以及同一套座位與先後手抽取規則。超參數、schema v3、official-v2 與終局獎勵沿用第五輪，entropy 係數維持 0.01。每條固定 32768 個有效樣本，只評估這個終點。",
        "",
        "通過標示只有一種：三條的種子層 PPO−BC 勝率差都為正，而且三個雙側配對檢定經 Holm 校正後都低於 0.05。這個標示不表示普遍訓練穩定、自主成長，或勝過正式 v2。第五輪重驗、攻擊機率診斷與攻擊分叉的既有結論都不改寫。",
        "",
    ]
    probe = document.get("probe")
    if probe:
        lines.extend([
            "## 成本探針",
            "",
            f"有效樣本 {probe.get('samples')}，耗時 {probe.get('elapsed_s')} 秒。收集 {probe.get('rollout_s')} 秒，第一次更新前的測量 {probe.get('pre_update_s')} 秒，梯度更新 {probe.get('update_s')} 秒。",
            f"單線投影 {document.get('projected_line_s')} 秒。上限是探針 180 秒、單線 1800 秒、三線 5400 秒。探針權重已丟棄。",
            "",
        ])
    for row in document.get("lines") or []:
        lines.append(
            f"- {row['name']}：PPO 種子 {row.get('ppo_seed')}，有效樣本 {row.get('effective_samples')}，"
            f"互動 {row.get('interaction_steps')}，完成場次 {row.get('games')}，勝 {row.get('wins')}，負 {row.get('losses')}，"
            f"牆鐘 {row.get('wall_s')} 秒，終點 {row.get('endpoint_sha256') or '無'}。"
        )
    evaluation = document.get("evaluation")
    if evaluation and evaluation.get("comparisons"):
        lines.extend(["", "## 凍結評估", ""])
        for row in evaluation["comparisons"]:
            lines.append(
                f"- {row['name']}：平均差 {row.get('mean_rounded', row.get('mean'))}，95% 區間 [{row.get('low')}, {row.get('high')}]，"
                f"未校正 p {row.get('p_rounded')}，Holm {row.get('holm')}，標示 {row.get('label')}。"
            )
        mirror = evaluation.get("mirror") or {}
        lines.extend([
            "",
            f"v2 鏡像 {mirror.get('games')} 局，學習者座位勝場 {mirror.get('wins')}。這組鏡像不進入通過判準，也不用來宣稱勝過正式 v2。",
        ])
    if document.get("note"):
        lines.extend(["", document["note"]])
    (ROUND / "REPORT.md").write_text("\n".join(lines) + "\n", encoding="utf-8")


def finish(status: str, **payload) -> dict:
    document = {
        "status": status,
        "bc_sha256": BC_SHA256,
        "scope": "C-line-1 only",
        "finished_at": taipei_now(),
        **payload,
    }
    write_json(ROUND / "result.json", document)
    write_report(document)
    print(status, flush=True)
    return document


def main() -> None:
    os.chdir(REPO)
    if (ROUND / "lock.json").is_file():
        raise SystemExit("phase2-c1-retrain already has a lock and will not be resumed")
    ROUND.mkdir(parents=True, exist_ok=True)
    checked = assert_seeds_available()
    hyper = checked["hyper"]
    identity = engine_lock()
    schema = schema_v3()
    lock = {
        "accepted_for_probe": True,
        "training_started": False,
        "program": identity["program"],
        "engine": identity,
        "bc_sha256": BC_SHA256,
        "bc_scope": "C-line-1 only; not the C architecture",
        "schema_version": 3,
        "opponent": "official-v2",
        "reward": "learner-seat normal terminal +1/-1; step_cap and repeated_position bootstrap",
        "hyper": hyper,
        "steps": STEPS,
        "ppo_seeds": list(PPO_SEEDS),
        "probe_algo_seed": PROBE_ALGO_SEED,
        "match_bases": list(MATCH_BASES),
        "match_span": MATCH_SPAN,
        "match_rule": "match_seed = base + episode; first and seat continue from the gym seed set to that base on the first reset",
        "probe_bases": list(PROBE_BASES),
        "probe_span": PROBE_SPAN,
        "eval_seeds": list(EVAL_SEEDS),
        "actor_check_seed": ACTOR_CHECK_SEED,
        "seats": [[0, 0], [0, 1], [1, 0], [1, 1]],
        "probe_samples": PROBE_SAMPLES,
        "probe_wall_s": PROBE_WALL_S,
        "line_wall_s": LINE_WALL_S,
        "total_wall_s": TOTAL_WALL_S,
        "eval_wall_s": EVAL_WALL_S,
        "criterion": "three positive seed-level PPO-BC differences and three Holm p values below 0.05",
        "pass_label": PASS_LABEL,
        "reserved_ranges": checked["ranges"],
        "reserved_points": checked["points"],
        "locked_at": taipei_now(),
    }
    if int(hyper["n_envs"]) * int(hyper["n_steps"]) != PROBE_SAMPLES:
        raise SystemExit("the locked rollout is not 512 samples")
    write_json(ROUND / "lock.json", lock)
    try:
        probe = run_probe(schema, hyper, identity)
    except Exception as error:
        finish("未完成", probe={"fault": str(error)}, projected_line_s=None, lines=[],
               note="探針沒有完成。正式三線沒有啟動，也沒有改規格。")
        return
    ready = (
        records_ready(ROUND / "probe", PROBE_SAMPLES)
        and probe["fault"] is None and probe["stopped"] is None
        and (probe.get("rollout_s") or 0) > 0
        and (probe.get("update_s") or 0) > 0
        and (probe.get("pre_update_s") or 0) > 0
    )
    fits, projected = probe_accepted(
        probe["elapsed_s"], probe["effective_samples"], probe["rollout_s"] or 0,
        probe["update_s"] or 0, probe["pre_update_s"] or 0, ready,
    )
    probe["records_ready"] = ready
    probe["fits"] = fits
    probe["projected_line_s"] = None if projected is None else round(projected, 1)
    write_json(ROUND / "probe.json", probe)
    if probe["fault"] or probe["stopped"]:
        finish("未完成", probe=probe, projected_line_s=probe["projected_line_s"], lines=[],
               note="探針發生故障或被牆鐘截斷。正式三線沒有啟動，也沒有改規格。")
        return
    if not fits:
        finish("不可行", probe=probe, projected_line_s=probe["projected_line_s"], lines=[],
               note="探針投影超出單線 30 分鐘或合計 90 分鐘，或者紀錄不完整。正式訓練沒有啟動，規格沒有改。")
        return
    lock["training_started"] = True
    lock["projected_line_s"] = probe["projected_line_s"]
    write_json(ROUND / "lock.json", lock)
    deadline = time.perf_counter() + TOTAL_WALL_S
    trained = []
    reference_opening = None
    reference_table = None
    for name, algo_seed in zip(LINE_NAMES, PPO_SEEDS):
        remaining = deadline - time.perf_counter()
        if remaining < projected:
            finish("未完成", probe=probe, projected_line_s=probe["projected_line_s"], lines=trained,
                   note=f"{name} 剩下的牆鐘少於投影，沒有改跑較短的步數。")
            return
        record, opening, table = train_one(
            name, algo_seed, hyper, schema, identity,
            min(LINE_WALL_S, remaining), reference_opening, reference_table,
        )
        trained.append(record)
        if reference_opening is None:
            reference_opening = opening
            reference_table = table
        if not record["complete"]:
            finish("未完成", probe=probe, projected_line_s=probe["projected_line_s"], lines=trained,
                   note="有一條線沒有到達固定終點，或共同對局序列不一致。沒有用中途權重補評估。")
            return
    endpoints = [{
        "id": "C-line-1-bc", "name": "C-line-1", "kind": "C", "line": 1, "stage": "bc",
        "path": bc_path("C", 1),
    }]
    for index, name in enumerate(LINE_NAMES, start=1):
        endpoints.append({
            "id": f"{name}-ppo", "name": name, "kind": "C", "line": index, "stage": "ppo",
            "path": ROUND / name / f"step-{STEPS}.zip",
        })
    for spec in endpoints:
        if spec["stage"] == "ppo" and sha256(spec["path"]) != next(
            row["endpoint_sha256"] for row in trained if row["name"] == spec["name"]
        ):
            finish("未完成", probe=probe, lines=trained, note="終點雜湊在評估前改變。")
            return
    evaluation = evaluate(schema, identity, endpoints)
    rows = evaluation.pop("rows", [])
    if not evaluation["complete"]:
        finish("未完成", probe=probe, projected_line_s=probe["projected_line_s"], lines=trained,
               evaluation=evaluation, note="評估沒有收齊 320 局。沒有補跑。")
        return
    comparisons = line_comparisons(rows)
    decision = judge(comparisons)
    for row, judged in zip(comparisons, decision["lines"]):
        row["holm"] = None if judged["holm"] is None else round(float(judged["holm"]), 6)
        row["label"] = judged["label"]
    evaluation["comparisons"] = [
        {key: value for key, value in row.items() if key != "diffs"} for row in comparisons
    ]
    evaluation["mirror"] = mirror_rate(rows)
    evaluation["diffs"] = {row["name"]: row.get("diffs") for row in comparisons}
    write_json(ROUND / "eval.json", evaluation)
    public_eval = {key: value for key, value in evaluation.items() if key != "diffs"}
    finish(
        decision["label"], probe=probe, projected_line_s=probe["projected_line_s"],
        lines=trained, evaluation=public_eval,
        note="即使標示通過，也只描述這一份 BC 起點上的這三次重訓。",
    )


if __name__ == "__main__":
    main()

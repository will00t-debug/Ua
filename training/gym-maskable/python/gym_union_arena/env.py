"""One white-sword mirror. The learner is a seat in the JS engine.

The Node process stays up for the episode. reset and step speak length-prefixed
JSON. Opponent turns for a named policy run inside that process. A Python
callable opponent is asked once per decision and must return a legal index.
"""

from __future__ import annotations

import base64
import itertools
import json
import os
import re
import select
import struct
import subprocess
import threading
import time
from collections import Counter
from pathlib import Path

import gymnasium as gym
import numpy as np
from gymnasium import spaces

ROOT = Path(__file__).resolve().parents[4]
SESSION = ROOT / "training" / "gym-maskable" / "session.mjs"
DIAGNOSTICS = ROOT / "training" / "gym-maskable" / "diagnostics"
NAMED = ("random", "rule", "official-v2", "frozen-a", "ppo-b")
FAULTS = ("engine_error", "timeout", "illegal", "representation", "representation_cap")
BOOTSTRAP = ("step_cap", "repeated_position")
DEBUG_FIELDS = (
    "engineVersion", "engineBehavior", "program", "packVersion", "packIds", "packVersions",
    "action", "pending", "effectQueue", "rng", "policyRng", "before",
)
_PROGRAM = None
_DIAGNOSTIC_LOCK = threading.Lock()
_DIAGNOSTIC_SEQ = itertools.count(1)


def program_version() -> str:
    global _PROGRAM
    if _PROGRAM is None:
        try:
            text = subprocess.check_output(
                ["git", "rev-parse", "HEAD"], cwd=ROOT, text=True, stderr=subprocess.DEVNULL,
            ).strip()
            _PROGRAM = text or "unrecorded"
        except (OSError, subprocess.CalledProcessError):
            _PROGRAM = "unrecorded"
    return _PROGRAM


def build_fault_record(view: dict, reason: str, detail: str, context: dict) -> dict:
    """Fault file. The debug snapshot is not a model observation."""
    raw = view.get("debug")
    if isinstance(raw, dict):
        debug = dict(raw)
        for key in DEBUG_FIELDS:
            debug.setdefault(key, "unrecorded")
        if not debug.get("program") or debug.get("program") == "unrecorded":
            debug["program"] = context.get("program") or "unrecorded"
        engine = debug.get("engineVersion") or "unrecorded"
    else:
        debug = "unrecorded"
        engine = "unrecorded"
    summary = {
        "reason": reason,
        "detail": detail or "",
        "program": context.get("program") or "unrecorded",
        "engine_version": engine,
        "engine_behavior": debug.get("engineBehavior") if isinstance(debug, dict) else "unrecorded",
        "match_seed": context.get("match_seed"),
        "seat": context.get("seat"),
        "first": context.get("first"),
        "policy_seed": context.get("policy_seed"),
        "steps": view.get("steps"),
        "engine_steps": view.get("engineSteps"),
        "error": view.get("error"),
        "shapes": view.get("shapes") or [],
        "decision": view.get("decision"),
        "last_choice": view.get("lastChoice"),
        "replay": "debug snapshot is not a model observation",
    }
    text = json.dumps(summary, ensure_ascii=False)
    text = re.sub(r"[01]-\d+", "#", text)
    body = json.loads(text)
    body["debug"] = debug
    return body


def diagnostic_filename(reason: str, now=None) -> str:
    """One name per fault. The same second and process no longer share a file."""
    moment = time.gmtime() if now is None else now
    stamp = time.strftime("%Y%m%dT%H%M%SZ", moment)
    with _DIAGNOSTIC_LOCK:
        seq = next(_DIAGNOSTIC_SEQ)
    return f"{stamp}-{reason}-{os.getpid()}-{seq}.json"


def write_diagnostic_file(directory: Path, reason: str, payload: dict, now=None) -> Path:
    directory.mkdir(parents=True, exist_ok=True)
    path = directory / diagnostic_filename(reason, now)
    flags = os.O_CREAT | os.O_EXCL | os.O_WRONLY
    handle = os.open(path, flags, 0o644)
    try:
        os.write(handle, (json.dumps(payload, ensure_ascii=False, indent=2) + "\n").encode("utf-8"))
    finally:
        os.close(handle)
    return path


MISSING_SNAPSHOT = "未取得快照"


def diagnostic_names(directory: Path | None = None) -> set[str]:
    """Filenames present now. A later round compares this set, not mtimes."""
    folder = DIAGNOSTICS if directory is None else Path(directory)
    if not folder.is_dir():
        return set()
    return {path.name for path in folder.glob("*.json") if path.is_file()}


def new_diagnostic_paths(before: set[str], directory: Path | None = None) -> list[Path]:
    """Files whose names were not in the set taken before this round."""
    folder = DIAGNOSTICS if directory is None else Path(directory)
    if not folder.is_dir():
        return []
    return [path for path in sorted(folder.glob("*.json")) if path.is_file() and path.name not in before]


def copy_once(source: Path, target: Path) -> None:
    """Create target only when it is absent. A second save leaves those bytes alone."""
    payload = source.read_bytes()
    target.parent.mkdir(parents=True, exist_ok=True)
    try:
        handle = os.open(target, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o644)
    except FileExistsError:
        return
    with os.fdopen(handle, "wb") as out:
        out.write(payload)


def copy_diagnostics(paths: list[Path], destination: Path) -> list[str]:
    kept = []
    for path in paths:
        copy_once(path, destination / path.name)
        kept.append(path.name)
    return kept


def _blank_diagnostic(names: list[str]) -> dict:
    return {
        "path": "unrecorded",
        "reason": "unrecorded",
        "match_seed": "unrecorded",
        "seat": "unrecorded",
        "first": "unrecorded",
        "error": "unrecorded",
        "snapshot": MISSING_SNAPSHOT,
        "snapshots": list(names),
    }


def _read_diagnostic(path: Path, names: list[str]) -> dict:
    try:
        payload = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        payload = {}
    if not isinstance(payload, dict):
        payload = {}
    return {
        "path": str(path),
        "reason": payload.get("reason") or "unrecorded",
        "match_seed": payload.get("match_seed", "unrecorded"),
        "seat": payload.get("seat", "unrecorded"),
        "first": payload.get("first", "unrecorded"),
        "error": payload.get("error", "unrecorded"),
        "snapshot": path.name,
        "snapshots": list(names),
    }


def select_diagnostics(before: set[str], preferred: str | None = None, directory: Path | None = None) -> dict:
    """New snapshots are the filename difference. A path returned by the error wins."""
    if not isinstance(before, (set, frozenset)):
        raise TypeError("diagnostic selection takes the filename set from before this round")
    fresh = new_diagnostic_paths(before, directory)
    by_name = {path.name: path for path in fresh}
    chosen = None
    if preferred and preferred != "unrecorded":
        path = Path(preferred)
        if path.is_file() and path.name not in before:
            chosen = path
            if path.name not in by_name:
                fresh.append(path)
                by_name[path.name] = path
    if chosen is None and len(fresh) == 1:
        chosen = fresh[0]
    names = [path.name for path in fresh]
    if chosen is None:
        record = _blank_diagnostic(names)
        if names:
            record["snapshot"] = "多份新快照，沒有錯誤回傳的路徑"
        return {"chosen": None, "paths": fresh, "record": record}
    return {"chosen": chosen, "paths": fresh, "record": _read_diagnostic(chosen, names)}


def save_round_diagnostics(
    before: set[str],
    destination_dir: Path,
    preferred: str | None = None,
    source: Path | None = None,
    reason: str | None = None,
    extra: dict | None = None,
) -> dict:
    """Copy this round's new snapshots. Do not fill a fault file from an older name."""
    selected = select_diagnostics(before, preferred, source)
    destination_dir = Path(destination_dir)
    kept = copy_diagnostics(selected["paths"], destination_dir / "diagnostics") if selected["paths"] else []
    record = selected["record"]
    position = destination_dir / "fault-position.json"
    chosen = selected["chosen"]
    if chosen is not None and chosen.name in set(kept):
        copy_once(chosen, position)
    stopped = destination_dir / "stopped.json"
    if reason is not None and not stopped.exists():
        destination_dir.mkdir(parents=True, exist_ok=True)
        payload = {
            "reason": reason,
            "diagnostic": record,
            "snapshots": kept,
            "resumable": False,
        }
        if not kept:
            payload["snapshot"] = MISSING_SNAPSHOT
        if extra:
            payload.update(extra)
        stopped.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return {"snapshots": kept, "record": record, "position": position.is_file()}


def sample_disposition(end_reason, fault=False) -> str:
    """How a finished episode may enter a rollout.

    A fault or a representation failure is excluded. It is not stored as a
    zero-reward transition. A normal ending is a terminal +1/-1 and does not
    bootstrap. A step cap or repeated position bootstraps from the real
    post-action observation of the learner seat.
    """
    if fault or end_reason in FAULTS or end_reason == "communication":
        return "exclude"
    if end_reason == "normal":
        return "terminal"
    if end_reason in BOOTSTRAP:
        return "bootstrap"
    return "unknown"


class TrainingAbort(RuntimeError):
    """An illegal action, engine error, or broken pipe. Not a zero-reward sample."""

    def __init__(self, reason: str, path: str):
        super().__init__(f"{reason} ({path})")
        self.reason = reason
        self.path = path


def _decode_obs(payload: str) -> np.ndarray:
    return np.frombuffer(base64.b64decode(payload), dtype=np.float32).copy()


def _decode_mask(payload: str, width: int) -> np.ndarray:
    raw = np.frombuffer(base64.b64decode(payload), dtype=np.uint8)
    return raw[:width].astype(bool)


class LegalActionGuard(gym.Wrapper):
    """Refuse a masked-off action before it can become a transition."""

    def action_masks(self) -> np.ndarray:
        return self.env.action_masks()

    def catalog(self):
        return self.env.catalog()

    def fail_next_view(self, code: str = "outside-cap") -> None:
        self.env.fail_next_view(code)

    def debug_finish(self, winner: int):
        return self.env.debug_finish(winner)

    def step(self, action):
        mask = self.env.action_masks()
        if not bool(mask[int(action)]):
            self.env._abort("illegal", "sampler chose a masked action")
        return self.env.step(action)


class UnionArenaSingleDeckEnv(gym.Env):
    """Learner seat defaults to 0. First player is a separate knob."""

    metadata = {"render_modes": []}

    def __init__(
        self,
        opponent="rule",
        opponent_model=None,
        seat=0,
        randomize_first=True,
        randomize_seat=False,
        max_steps=600,
        timeout_s=10.0,
        debug=False,
        seed_base=None,
        coverage=False,
        trace=False,
        learner_policy=None,
        representation="flat",
        entity_version=2,
    ):
        if opponent_model is not None and not isinstance(opponent, str):
            raise ValueError("a frozen model replaces a named opponent")
        if isinstance(opponent, str) and opponent not in NAMED and opponent_model is None:
            raise ValueError("unknown opponent")
        if seat not in (0, 1):
            raise ValueError("seat must be 0 or 1")
        self.opponent_model = None if opponent_model is None else str(opponent_model)
        if self.opponent_model and not Path(self.opponent_model).is_file():
            raise ValueError("opponent model is missing")
        self._frozen = None
        self.opponent_choices: Counter = Counter()
        self.opponent_decisions: Counter = Counter()
        self.opponent_decision_count = 0
        self.opponent_cross_turn = 0
        self.opponent = opponent
        self.seat = seat
        self.randomize_first = randomize_first
        self.randomize_seat = bool(randomize_seat)
        self.max_steps = max_steps
        self.timeout_s = timeout_s
        self.debug = debug
        self.coverage = bool(coverage)
        self.trace = bool(trace)
        if learner_policy is not None and learner_policy not in NAMED:
            raise ValueError("unknown learner policy")
        if representation not in ("flat", "entity"):
            raise ValueError("representation must be flat or entity")
        if entity_version not in (2, 3):
            raise ValueError("entity version must be 2 or 3")
        if representation != "entity" and int(entity_version) != 2:
            raise ValueError("flat observations stay on schema version 2")
        self.representation = representation
        self.entity_version = int(entity_version)
        self.learner_policy = learner_policy
        self.seed_base = None if seed_base is None else int(seed_base)
        self._episode = 0
        self._gym_seeded = False
        self.seeds_used: list[int] = []
        self.families: list[dict] = []
        self._done = False
        self._mask = None
        self._view = None
        self.last_engine_ms = 0.0
        self.last_bytes = 0
        self.proc = subprocess.Popen(
            ["node", str(SESSION), "--stdio"],
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            cwd=str(ROOT),
            bufsize=0,
        )
        self.node_pid = self.proc.pid
        spec = self._rpc({
            "cmd": "spec",
            "version": self.entity_version,
            "entity": self.representation == "entity",
        })
        if not spec.get("ok"):
            raise RuntimeError(spec.get("error") or "spec failed")
        self.families = list(spec.get("families") or [])
        self.schema = dict(spec.get("entity") or {})
        self.action_space = spaces.Discrete(int(spec["actionDim"]))
        obs_dim = int(self.schema["obsDim"] if self.representation == "entity" else spec["obsDim"])
        self.observation_space = spaces.Box(
            low=-np.inf, high=np.inf, shape=(obs_dim,), dtype=np.float32
        )
        self._mask = np.zeros(self.action_space.n, dtype=bool)

    def _read(self, size: int, timeout: float) -> bytes:
        chunks = []
        remaining = size
        deadline = time.monotonic() + timeout
        fd = self.proc.stdout.fileno()
        while remaining:
            left = deadline - time.monotonic()
            if left <= 0:
                self._kill("timeout")
                raise TimeoutError("engine timed out")
            ready, _, _ = select.select([fd], [], [], left)
            if not ready:
                self._kill("timeout")
                raise TimeoutError("engine timed out")
            chunk = os.read(fd, remaining)
            if not chunk:
                err = self.proc.stderr.read().decode("utf-8", "replace")
                raise RuntimeError("engine closed: " + err[-500:])
            chunks.append(chunk)
            remaining -= len(chunk)
        return b"".join(chunks)

    def _rpc(self, payload: dict, timeout: float | None = None) -> dict:
        if self.proc.poll() is not None:
            raise RuntimeError("engine is not running")
        body = json.dumps(payload).encode("utf-8")
        self.proc.stdin.write(struct.pack(">I", len(body)) + body)
        self.proc.stdin.flush()
        limit = self.timeout_s if timeout is None else timeout
        header = self._read(4, limit)
        size = struct.unpack(">I", header)[0]
        raw = self._read(size, limit)
        self.last_bytes = 4 + len(body) + 4 + size
        view = json.loads(raw)
        self.last_engine_ms = float(view.get("engineMs") or 0.0)
        if view.get("ok") is False and "obs" not in view:
            raise RuntimeError(view.get("error") or "engine error")
        return view

    def _write_diagnostic(self, reason: str, detail: str) -> str:
        view = self._view or {}
        payload = build_fault_record(view, reason, detail, {
            "program": program_version(),
            "match_seed": getattr(self, "match_seed", None),
            "seat": self.seat,
            "first": getattr(self, "first", None),
            "policy_seed": getattr(self, "policy_seed", None),
        })
        return str(write_diagnostic_file(DIAGNOSTICS, reason, payload))

    def _abort(self, reason: str, detail: str) -> None:
        path = self._write_diagnostic(reason, detail)
        raise TrainingAbort(reason, path)

    def _require_clean(self, view: dict) -> dict:
        # A position that cannot be encoded after the action is not a sample.
        # The previous observation, a zero vector, and the next reset are not
        # substitutes for that missing post-action position.
        error = str(view.get("error") or "")
        reason = view.get("endReason")
        missing = view.get("encoded") is False or not view.get("obs")
        failed = bool(view.get("fault")) or reason in FAULTS or missing
        if failed:
            self._view = {key: value for key, value in view.items() if key != "obs"}
            self._done = True
            self._abort(reason or "representation", error or reason or "missing post-action observation")
        return view

    def _kill(self, reason: str) -> None:
        if self.proc.poll() is None:
            self.proc.kill()
        self._done = True
        self._view = {"endReason": reason, "fault": True, "winner": None, "status": "error",
                      "actor": None, "steps": 0, "engineSteps": 0, "legalCount": 0, "error": reason}

    def _remember(self, view: dict) -> None:
        self._view = view
        if not view.get("obs"):
            self._abort(view.get("endReason") or "representation", "missing post-action observation")
        obs = _decode_obs(view["obs"])
        if obs.shape != self.observation_space.shape:
            raise RuntimeError("observation width changed")
        self._obs = obs
        if "mask" in view:
            self._mask = _decode_mask(view["mask"], self.action_space.n)
        self._done = bool(view.get("endReason")) or view.get("status") != "playing"

    def _uses_python_opponent(self) -> bool:
        return self.opponent_model is not None or not isinstance(self.opponent, str)

    def _frozen_opponent(self):
        if self._frozen is None:
            from gym_union_arena.frozen_opponent import FrozenPpo
            self._frozen = FrozenPpo(self.opponent_model)
        return self._frozen

    def _opponent_index(self, view: dict) -> int:
        actor = view.get("actor")
        if actor == self.seat or actor not in (0, 1):
            raise RuntimeError("opponent was offered the learner turn")
        observation = _decode_obs(view["obs"])
        mask = _decode_mask(view["mask"], self.action_space.n)
        if self.opponent_model:
            index = self._frozen_opponent().act(observation, mask)
        else:
            index = int(self.opponent(view))
            if not bool(mask[index]):
                raise RuntimeError("callable opponent chose an illegal action")
        self.opponent_decision_count += 1
        decision = view.get("decision") or ""
        if decision:
            self.opponent_decisions[decision] += 1
        if view.get("active") not in (None, actor):
            self.opponent_cross_turn += 1
        return index

    def _advance_until_agent_turn(self, view: dict) -> dict:
        guard = 0
        while view.get("status") == "playing" and not view.get("endReason") and view.get("actor") != self.seat:
            guard += 1
            if guard > 800:
                raise RuntimeError("opponent did not return the turn")
            if not self._uses_python_opponent():
                return self._rpc({"cmd": "advance", "policy": self.opponent})
            index = self._opponent_index(view)
            view = self._require_clean(self._rpc({"cmd": "step", "index": index}))
            choice = view.get("lastType") or ""
            if choice:
                self.opponent_choices[choice] += 1
        return view

    def opponent_report(self) -> dict:
        fingerprint = None
        unchanged = None
        if self.opponent_model and self._frozen is not None:
            fingerprint = self._frozen.fingerprint
            unchanged = self._frozen.unchanged()
        return {
            "decisions": self.opponent_decision_count,
            "cross_turn": self.opponent_cross_turn,
            "by_decision": dict(self.opponent_decisions),
            "by_choice": dict(self.opponent_choices),
            "fingerprint": fingerprint,
            "unchanged": unchanged,
        }

    def capture(self) -> dict:
        """Copy the engine and bridge. The copy is not a model observation."""
        view = self._rpc({"cmd": "capture"}, timeout=self.timeout_s)
        snapshot = view.get("snapshot")
        if not isinstance(snapshot, dict) or view.get("fault"):
            self._abort(view.get("endReason") or "engine_error", view.get("error") or "capture failed")
        return snapshot

    def restore(self, snapshot: dict):
        """Replace the live match with a captured copy. The copy itself is not stepped."""
        view = self._rpc({"cmd": "restore", "snapshot": snapshot}, timeout=self.timeout_s)
        view = self._require_clean(view)
        self._remember(view)
        echo = view.get("echo") or {}
        if "seat" not in echo or "matchSeed" not in echo or "bridgeSha" not in echo:
            self._abort("engine_error", "restore did not echo the bridge")
        self.seat = int(echo["seat"])
        self.first = int(echo["first"])
        self.match_seed = int(echo["matchSeed"])
        self._done = False
        info = self._info()
        info["echo"] = {
            "positionDigest": echo.get("positionDigest"),
            "bridgeSha": echo.get("bridgeSha"),
            "steps": echo.get("steps"),
            "policyRng": echo.get("policyRng"),
            "historyCount": echo.get("historyCount"),
        }
        return self._obs.copy(), info

    def catalog(self) -> list[dict]:
        view = self._rpc({"cmd": "catalog"})
        rows = view.get("catalog") or []
        for row in rows:
            if "uid" in row or any(isinstance(value, str) and "-" in value and value[:1] in "01" for value in row.values()):
                raise RuntimeError("catalog leaked a private id")
        return rows

    def reset(self, *, seed=None, options=None):
        # The gym seed starts the stream once. A later reset, including
        # VecEnv auto-reset, draws a new match instead of replaying it.
        if seed is not None and not self._gym_seeded:
            super().reset(seed=seed)
            self._gym_seeded = True
        else:
            super().reset(seed=None)
        options = options or {}
        if "match_seed" in options:
            match_seed = int(options["match_seed"])
        elif self.seed_base is not None:
            match_seed = int(self.seed_base) + self._episode
            self._episode += 1
        else:
            match_seed = int(self.np_random.integers(0, 2**31 - 1))
        self.seeds_used.append(match_seed)
        if options.get("first") is not None:
            first = int(options["first"])
        elif self.randomize_first:
            first = int(self.np_random.integers(0, 2))
        else:
            first = 0
        if "seat" in options:
            seat = int(options["seat"])
        elif self.randomize_seat:
            seat = int(self.np_random.integers(0, 2))
        else:
            seat = int(self.seat)
        if seat not in (0, 1):
            raise ValueError("seat must be 0 or 1")
        self.seat = seat
        policy_seed = int(options.get("policy_seed", (match_seed ^ 0xA5A5A5A5) & 0xFFFFFFFF))
        self.policy_seed = policy_seed
        self.match_seed = match_seed
        self.first = first
        named = not self._uses_python_opponent()
        view = self._rpc({
            "cmd": "reset", "seed": match_seed, "first": first, "seat": seat,
            "policySeed": policy_seed, "maxSteps": self.max_steps, "debug": self.debug,
            "coverage": self.coverage, "trace": self.trace,
            "advance": named, "policy": self.opponent if named else "rule",
            "entity": self.representation == "entity",
            "entityVersion": self.entity_version,
        })
        view = self._require_clean(view)
        if not named:
            view = self._advance_until_agent_turn(view)
            view = self._require_clean(view)
        self._remember(view)
        return self._obs.copy(), self._info()

    def step(self, action):
        if self._done:
            raise RuntimeError("step called after the episode ended")
        index = int(action)
        named = not self._uses_python_opponent()
        try:
            if named:
                view = self._rpc({"cmd": "turn", "index": index, "policy": self.opponent})
            else:
                view = self._rpc({"cmd": "learner", "index": index})
                if not view.get("endReason") and not view.get("fault"):
                    view = self._advance_until_agent_turn(view)
        except TrainingAbort:
            raise
        except (TimeoutError, RuntimeError, OSError, json.JSONDecodeError) as error:
            self._abort("communication", str(error))
        view = self._require_clean(view)
        self._remember(view)
        return self._obs.copy(), self._reward(), self._terminated(), self._truncated(), self._info()

    def collect_mirror(self, seed: int, first: int, file: str = "", max_steps: int = 600, timeout: float = 180, store: bool = True, paired: bool = False) -> dict:
        view = self._rpc({
            "cmd": "collect", "seed": int(seed), "first": int(first),
            "file": file, "maxSteps": int(max_steps), "store": store,
            "paired": bool(paired),
        }, timeout=timeout)
        if view.get("fault") or view.get("ok") is False:
            self._abort(view.get("endReason") or "illegal", view.get("error") or "collect failed")
        return view

    def reference(self, student_index: int, timeout: float = 120) -> dict:
        view = self._rpc({"cmd": "reference", "index": int(student_index)}, timeout=timeout)
        if view.get("fault") or view.get("ok") is False:
            self._abort(view.get("endReason") or "illegal", view.get("error") or "reference failed")
        text = json.dumps({key: value for key, value in view.items() if key in ("student", "teacher")})
        if "uid" in text:
            raise RuntimeError("reference leaked a private id")
        return view

    def advise(self, policy: str | None = None) -> int:
        chosen = policy or self.learner_policy
        if chosen not in NAMED:
            raise RuntimeError("advice needs a named policy")
        view = self._rpc({"cmd": "advise", "policy": chosen})
        if view.get("fault") or view.get("ok") is False:
            self._abort(view.get("endReason") or "illegal", view.get("error") or "advice failed")
        index = view.get("index")
        if not isinstance(index, int) or not bool(self._mask[index]):
            raise RuntimeError("named learner action was illegal")
        return index

    def debug_finish(self, winner: int):
        """Encode the live position as a normal ending. Debug only, not a played game."""
        if not self.debug:
            raise RuntimeError("normal-end probe requires debug")
        view = self._require_clean(self._rpc({"cmd": "debug-finish", "winner": int(winner)}))
        self._remember(view)
        return self._obs.copy(), self._reward(), self._terminated(), self._truncated(), self._info()

    def fail_next_view(self, code: str = "outside-cap") -> None:
        """Ask the debug engine to fail the next encode. Not used in training."""
        if not self.debug:
            raise RuntimeError("representation probe requires debug")
        view = self._rpc({"cmd": "fail-next-view", "code": code})
        if view.get("ok") is False:
            raise RuntimeError(view.get("error") or "probe refused")

    def action_masks(self) -> np.ndarray:
        return self._mask.copy()

    def _reward(self) -> float:
        view = self._view or {}
        if view.get("endReason") != "normal":
            return 0.0
        return 1.0 if view.get("winner") == self.seat else -1.0

    def _terminated(self) -> bool:
        return (self._view or {}).get("endReason") == "normal"

    def _truncated(self) -> bool:
        reason = (self._view or {}).get("endReason")
        return reason in BOOTSTRAP

    def _info(self) -> dict:
        view = self._view or {}
        info = {
            "end_reason": view.get("endReason"),
            "fault": bool(view.get("fault")),
            "winner": view.get("winner"),
            "actor": view.get("actor"),
            "first": self.first,
            "seat": self.seat,
            "match_seed": self.match_seed,
            "steps": view.get("steps"),
            "engine_steps": view.get("engineSteps"),
            "engine_total": view.get("engineTotal"),
            "opportunity": view.get("opportunity"),
            "learner_choice": view.get("learnerChoice") or "",
            "learner_block": view.get("learnerBlock") or "",
            "learner_line": view.get("learnerLine") or "",
            "learner_decision": view.get("learnerDecision") or "",
            "coverage": view.get("coverage"),
            "trace": view.get("trace"),
            "legal_count": view.get("legalCount"),
            "decision": view.get("decision"),
            "last_choice": view.get("lastChoice"),
            "last_type": view.get("lastType"),
            "last_line": view.get("lastLine"),
            "turn": view.get("turn"),
            "active": view.get("active"),
            "phase": view.get("phase") or "",
            "pending_kind": view.get("pendingKind") or "",
            "encoded": view.get("encoded"),
            "engine_ms": self.last_engine_ms,
            "entity_ms": view.get("entityMs"),
            "wire_bytes": self.last_bytes,
        }
        if self.debug and view.get("digest"):
            info["digest"] = view["digest"]
        if view.get("error"):
            info["error"] = view["error"]
        return info

    def close(self):
        if self.proc.poll() is None:
            self.proc.kill()
            self.proc.wait(timeout=5)

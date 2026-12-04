"""Local white-sword page for the frozen retrain-1 graph.

The page receives one seat's public table. The ONNX actor receives only the
observation and legal mask the engine built for the seat that is about to act.
"""

from __future__ import annotations

import json
import os
import struct
import subprocess
import sys
import threading
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from zoneinfo import ZoneInfo

import numpy as np

PYTHON = Path(__file__).resolve().parent
sys.path.insert(0, str(PYTHON))
os.environ["PYTHONPATH"] = str(PYTHON) + os.pathsep + os.environ.get("PYTHONPATH", "")

from retrain1_runtime import ONNX_PATH, OnnxActor

ROOT = Path(__file__).resolve().parents[3]
SESSION = ROOT / "training/gym-maskable/prototype-session.mjs"
PAGE = ROOT / "training/gym-maskable/prototype/index.html"
FAULTS = ROOT / "training/gym-maskable/prototype/faults.jsonl"
TZ = ZoneInfo("Asia/Taipei")
STEP_LIMIT = 32


def rss_mb(pid: int | None = None) -> float:
    """Peak resident set of this process, in MiB. VmHWM belongs to the pid."""
    status = Path("/proc/self/status" if pid is None else f"/proc/{pid}/status")
    if not status.is_file():
        return 0.0
    for line in status.read_text(encoding="utf-8").splitlines():
        if line.startswith("VmHWM:"):
            return int(line.split()[1]) / 1024
    return 0.0


class MatchBusy(RuntimeError):
    pass


class Engine:
    def __init__(self):
        self.io = threading.Lock()
        self.proc = subprocess.Popen(
            ["node", str(SESSION)],
            stdin=subprocess.PIPE, stdout=subprocess.PIPE, cwd=str(ROOT), bufsize=0,
        )

    def rpc(self, payload: dict) -> dict:
        with self.io:
            return self._rpc(payload)

    def _rpc(self, payload: dict) -> dict:
        if self.proc.poll() is not None:
            raise RuntimeError("engine stopped")
        body = json.dumps(payload).encode("utf-8")
        assert self.proc.stdin is not None and self.proc.stdout is not None
        self.proc.stdin.write(struct.pack(">I", len(body)) + body)
        self.proc.stdin.flush()
        header = self._read(4)
        size = struct.unpack(">I", header)[0]
        if size > 8_000_000:
            raise RuntimeError("engine frame is too large")
        return json.loads(self._read(size))

    def _read(self, size: int) -> bytes:
        assert self.proc.stdout is not None
        chunks = []
        remaining = size
        while remaining:
            chunk = self.proc.stdout.read(remaining)
            if not chunk:
                raise RuntimeError("engine closed")
            chunks.append(chunk)
            remaining -= len(chunk)
        return b"".join(chunks)

    def close(self) -> None:
        with self.io:
            if self.proc.poll() is None:
                self.proc.kill()
                self.proc.wait(timeout=5)


class Match:
    def __init__(self, actor: OnnxActor):
        self.actor = actor
        self.engine = Engine()
        self.mode = "human"
        self.model_seat = 0
        self.viewer = 1
        self.state: dict = {}
        self.log: list[str] = []
        self.steps_ms: list[float] = []
        self.fault: dict | None = None
        self.paused = False
        self._gate = threading.Lock()

    def close(self) -> None:
        self.engine.close()

    def _one(self) -> None:
        if not self._gate.acquire(blocking=False):
            raise MatchBusy("對局正在處理上一個操作")

    def start(self, mode: str, seed: int, model_seat: int, first: int) -> dict:
        self._one()
        try:
            return self._start(mode, seed, model_seat, first)
        finally:
            self._gate.release()

    def _start(self, mode: str, seed: int, model_seat: int, first: int) -> dict:
        if mode not in ("human", "mirror"):
            raise RuntimeError("mode must be human or mirror")
        if model_seat not in (0, 1) or first not in (0, 1):
            raise RuntimeError("seat and first must be 0 or 1")
        self.mode = mode
        self.model_seat = model_seat
        self.viewer = 1 - model_seat
        self.log = []
        self.fault = None
        self.paused = False
        self.state = self.engine.rpc({
            "cmd": "reset", "seed": int(seed), "first": int(first),
            "modelSeat": model_seat, "viewer": self.viewer,
            "policySeed": (int(seed) ^ 0xA5A5A5A5) & 0xFFFFFFFF,
        })
        self._guard_table()
        self._resolve()
        return self.public()

    def act(self, index: int) -> dict:
        self._one()
        try:
            return self._act(index)
        finally:
            self._gate.release()

    def _act(self, index: int) -> dict:
        if self.fault or self.state.get("endReason"):
            raise RuntimeError("the match has stopped")
        if self.state.get("actor") != self.viewer:
            raise RuntimeError("it is not your turn")
        label = next((row["label"] for row in self.state.get("actions") or [] if row["index"] == index), "")
        self.state = self.engine.rpc({"cmd": "step", "index": int(index)})
        self.log.append(f"你 {self.state.get('lastLabel') or label or index}")
        self._guard_table()
        self._resolve()
        return self.public()

    def continue_play(self) -> dict:
        self._one()
        try:
            if self.fault or self.state.get("endReason"):
                raise RuntimeError("the match has stopped")
            self._resolve()
            return self.public()
        finally:
            self._gate.release()

    def _resolve(self) -> None:
        self.paused = False
        for _ in range(STEP_LIMIT):
            if self.fault or self.state.get("fault") or self.state.get("endReason"):
                if self.state.get("fault") and not self.fault:
                    self._record("engine", self.state.get("error") or "engine fault")
                break
            actor = self.state.get("actor")
            if actor == self.model_seat:
                self._model_step()
            elif self.mode == "mirror":
                self.state = self.engine.rpc({"cmd": "mirror"})
                self.log.append(f"official-v2 {self.state.get('lastLabel') or self.state.get('lastChoice') or ''}".strip())
                self._guard_table()
            else:
                break
        yielded = self.mode == "human" and self.state.get("actor") == self.viewer
        self.paused = not self.fault and not self.state.get("endReason") and not yielded

    def _model_step(self) -> None:
        obs_raw = self.state.get("obs") or ""
        mask_raw = self.state.get("mask") or ""
        if not obs_raw or not mask_raw:
            self._record("representation", "the engine did not return this seat's observation")
            return
        obs = np.frombuffer(base64_decode(obs_raw), dtype=np.float32).copy()
        mask = np.frombuffer(base64_decode(mask_raw), dtype=np.uint8).astype(bool)
        try:
            chosen = self.actor.act(obs, mask)
        except Exception as error:
            self._record("inference", str(error))
            return
        self.steps_ms.append(chosen["elapsed_s"] * 1000)
        self.state = self.engine.rpc({"cmd": "step", "index": int(chosen["action"])})
        label = self.state.get("lastLabel") or self.state.get("lastChoice") or str(chosen["action"])
        self.log.append(f"retrain-1 {label}")
        self._guard_table()
        if self.state.get("fault"):
            self._record("engine", self.state.get("error") or "engine fault")

    def _guard_table(self) -> None:
        table = self.state.get("table")
        if not table:
            return
        players = table.get("players") or []
        hidden = players[self.model_seat] if len(players) == 2 else None
        if hidden and hidden.get("hand") is not None:
            self._record("hidden-hand-leak", "the public table included the model seat's hand")
            self.state["table"] = None

    def _record(self, reason: str, detail: str) -> None:
        now = datetime.now(timezone.utc)
        row = {
            "utc": now.isoformat(),
            "taipei": now.astimezone(TZ).strftime("%Y-%m-%d %H:%M:%S 台北時間"),
            "reason": reason,
            "detail": detail,
            "model_seat": self.model_seat,
            "actor": self.state.get("actor"),
            "phase": self.state.get("phase"),
            "pending": self.state.get("pending"),
            "steps": self.state.get("steps"),
        }
        self.fault = row
        FAULTS.parent.mkdir(parents=True, exist_ok=True)
        with FAULTS.open("a", encoding="utf-8") as handle:
            handle.write(json.dumps(row, ensure_ascii=False) + "\n")

    def public(self) -> dict:
        steps = self.steps_ms
        ordered = sorted(steps)
        mid = ordered[len(ordered) // 2] if ordered else None
        table = self.state.get("table")
        actions = self.state.get("actions") if self.state.get("actor") == self.viewer and self.mode == "human" else []
        return {
            "mode": self.mode,
            "modelSeat": self.model_seat,
            "viewer": self.viewer,
            "actor": self.state.get("actor"),
            "phase": self.state.get("phase"),
            "pending": self.state.get("pending"),
            "status": self.state.get("status"),
            "winner": self.state.get("winner"),
            "endReason": self.state.get("endReason"),
            "steps": self.state.get("steps"),
            "yourTurn": self.mode == "human" and self.state.get("actor") == self.viewer and not self.state.get("endReason"),
            "table": table,
            "actions": actions or [],
            "log": self.log[-12:],
            "paused": self.paused,
            "fault": self.fault,
            "metrics": {
                "load_ms": round(self.actor.load_s * 1000, 3),
                "onnx_bytes": ONNX_PATH.stat().st_size,
                "last_step_ms": None if not steps else round(steps[-1], 3),
                "step_p50_ms": None if mid is None else round(mid, 3),
                "model_steps": len(steps),
                "python_rss_mb": round(rss_mb(), 1),
                "engine_rss_mb": round(rss_mb(self.engine.proc.pid), 1),
            },
        }


def base64_decode(payload: str) -> bytes:
    import base64
    return base64.b64decode(payload)


def make_handler(actor: OnnxActor):
    match = {"current": None}
    gate = threading.Lock()

    class Handler(BaseHTTPRequestHandler):
        def log_message(self, fmt: str, *args) -> None:
            return

        def _send(self, code: int, payload: dict | None = None, body: bytes | None = None, content: str = "application/json") -> None:
            data = body if body is not None else json.dumps(payload, ensure_ascii=False).encode("utf-8")
            self.send_response(code)
            self.send_header("Content-Type", content)
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)

        def do_GET(self) -> None:
            if self.path.split("?", 1)[0] != "/":
                self._send(404, {"error": "not found"})
                return
            self._send(200, body=PAGE.read_bytes(), content="text/html; charset=utf-8")

        def do_POST(self) -> None:
            if not gate.acquire(blocking=False):
                self._send(409, {"error": "對局正在處理上一個操作"})
                return
            code, payload = 500, {"error": "未完成"}
            try:
                length = int(self.headers.get("Content-Length") or 0)
                raw = self.rfile.read(length) if length else b"{}"
                request = json.loads(raw.decode("utf-8"))
                if self.path == "/api/match":
                    if match["current"] is not None:
                        match["current"].close()
                    current = Match(actor)
                    match["current"] = current
                    code, payload = 200, current.start(
                        str(request.get("mode") or "human"),
                        int(request.get("seed")),
                        int(request.get("modelSeat")),
                        int(request.get("first")),
                    )
                else:
                    current = match["current"]
                    if current is None:
                        code, payload = 409, {"error": "no match"}
                    elif self.path == "/api/act":
                        code, payload = 200, current.act(int(request.get("index")))
                    elif self.path == "/api/continue":
                        code, payload = 200, current.continue_play()
                    else:
                        code, payload = 404, {"error": "not found"}
            except MatchBusy as error:
                code, payload = 409, {"error": str(error)}
            except Exception as error:
                code, payload = 400, {"error": str(error)}
            finally:
                gate.release()
            self._send(code, payload)

    return Handler


def serve(host: str = "127.0.0.1", port: int = 8765) -> None:
    actor = OnnxActor()
    server = ThreadingHTTPServer((host, port), make_handler(actor))
    print(f"retrain-1 prototype http://{host}:{port}", flush=True)
    server.serve_forever()


if __name__ == "__main__":
    os.environ.setdefault("OMP_NUM_THREADS", "1")
    serve()

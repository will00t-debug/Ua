"""Frozen comparison of each B/C line at BC step 0 and PPO step 32768.

Both play official v2. The actor is deterministic. Training win rate is not
the result. The seed count stays 580000-580015 once the cost probe is inside
the 70 minute budget.
"""

from __future__ import annotations

import json
import os
import sys
import time
from pathlib import Path

import numpy as np

PYTHON = Path(__file__).resolve().parent
REPO = PYTHON.parents[2]
os.environ["PYTHONPATH"] = str(PYTHON) + os.pathsep + os.environ.get("PYTHONPATH", "")
sys.path.insert(0, str(PYTHON))
os.chdir(REPO)

from eval_phase2_strength import (  # noqa: E402
    ALPHA,
    WIDTH,
    complete_seed_rates,
    git_sha,
    load_checked,
    paired_rate_difference,
    play,
    registered_lines,
    reserved_seeds,
    seed_is_reserved,
    taipei_now,
    tasks_for,
    tree_rss_kb,
    value_leaves_the_action,
    versus_half,
    versus_zero,
)
from eval_round6 import holm  # noqa: E402
from gym_union_arena.paired_data import schema_from_node  # noqa: E402
from sb3_contrib import MaskablePPO  # noqa: E402
from train_phase2_ppo import (  # noqa: E402
    BC_DIR,
    BC_SHA256,
    LINES,
    LOCK_PATH,
    OFFICIAL_SEEDS,
    ROUND,
    STEPS,
    bc_path,
)
from train_round2 import sha256  # noqa: E402

EVAL_LOCK = ROUND / "eval-lock.json"
BUDGET_S = 70 * 60
PROBE_SEED = 579800
MIRROR = {
    "id": "v2-mirror", "kind": "v2", "line": 0, "representation": "entity", "path": None,
}


def endpoints() -> list:
    rows = []
    for kind, line in LINES:
        name = f"{kind}-line-{line}"
        rows.append({
            "id": f"{name}-bc", "name": name, "kind": kind, "line": line, "stage": "bc",
            "path": BC_DIR / f"{name}.pt",
        })
        rows.append({
            "id": f"{name}-ppo", "name": name, "kind": kind, "line": line, "stage": "ppo",
            "path": ROUND / "ppo" / name / f"step-{STEPS}.zip",
        })
    return rows


def require_ready(schema) -> dict:
    if int(schema["version"]) != 2:
        raise SystemExit("schema version changed")
    if not LOCK_PATH.is_file():
        raise SystemExit("training lock is missing")
    lock = json.loads(LOCK_PATH.read_text(encoding="utf-8"))
    if not lock.get("accepted") or int(lock.get("steps")) != STEPS:
        raise SystemExit("training lock is not the 32768-step run")
    ranges, points = reserved_seeds()
    for seed in OFFICIAL_SEEDS:
        if not seed_is_reserved(seed, ranges, points):
            raise SystemExit(f"official seed {seed} was not reserved before evaluation")
    if seed_is_reserved(PROBE_SEED, ranges, points) is False:
        raise SystemExit("eval probe seed was not reserved")
    for spec in endpoints():
        if not spec["path"].is_file():
            raise SystemExit(f"missing endpoint {spec['path']}")
        if spec["stage"] == "bc" and sha256(spec["path"]) != BC_SHA256[spec["name"]]:
            raise SystemExit(f"{spec['name']} BC hash changed")
    return lock


def load_policy(spec, schema, registered):
    if spec["stage"] == "bc":
        policy, _meta = load_checked(spec["path"], schema, registered)
        return policy
    model = MaskablePPO.load(str(spec["path"]), device="cpu")
    model.policy.set_training_mode(False)
    return model.policy


def project(samples: dict) -> float:
    per_game = {key: value / 4 for key, value in samples.items()}
    return (
        3 * 64 * per_game["B-bc"] + 3 * 64 * per_game["C-bc"]
        + 3 * 64 * per_game["B-ppo"] + 3 * 64 * per_game["C-ppo"]
        + 64 * per_game["mirror"]
    )


def cost_probe(schema, registered) -> dict:
    by_id = {row["id"]: row for row in endpoints()}
    specs = [
        ("B-bc", by_id["B-line-1-bc"]),
        ("C-bc", by_id["C-line-1-bc"]),
        ("B-ppo", by_id["B-line-1-ppo"]),
        ("C-ppo", by_id["C-line-1-ppo"]),
        ("mirror", MIRROR),
    ]
    walls = {}
    peak = tree_rss_kb()
    for label, spec in specs:
        policy = None if spec["path"] is None else load_policy(spec, schema, registered)
        if policy is not None:
            from eval_phase2_strength import make_env
            env = make_env("entity")
            try:
                obs, _info = env.reset(options={
                    "match_seed": PROBE_SEED, "seat": 0, "first": 0,
                    "policy_seed": (PROBE_SEED ^ 0xA5A5A5A5) & 0xFFFFFFFF,
                })
                value_leaves_the_action(policy, obs, env.action_masks())
            finally:
                env.close()
        started = time.perf_counter()
        played = play(tasks_for({
            "id": spec["id"], "kind": spec["kind"], "line": spec["line"],
        }, [PROBE_SEED]), policy, "entity")
        games = played["games"]
        walls[label] = round(time.perf_counter() - started, 3)
        peak = max(peak, tree_rss_kb(), int(played["peak_tree_rss_mb"] * 1024))
        if any(row["reason"] != "normal" for row in games):
            raise SystemExit(f"probe {label} did not finish four normal games: {[row['reason'] for row in games]}")
    projected = project(walls)
    return {
        "seed": PROBE_SEED,
        "games_per_label": 4,
        "walls_s": walls,
        "projected_s": round(projected, 1),
        "budget_s": BUDGET_S,
        "rss_mb": round(peak / 1024, 1),
        "fits": projected <= BUDGET_S,
    }


def pool(rows, kind, stage):
    return [row for row in rows if row["kind"] == kind and row["stage"] == stage]


def line_rows(rows, name, stage):
    return [row for row in rows if row["model"].startswith(f"{name}-{stage}") or row["model"] == f"{name}-{stage}"]


def summarize_pair(bc_rows, ppo_rows, games_per_seed: int) -> dict:
    bc_rates, bc_skipped = complete_seed_rates(bc_rows, games_per_seed)
    ppo_rates, ppo_skipped = complete_seed_rates(ppo_rows, games_per_seed)
    diffs, missing = paired_rate_difference(ppo_rates, bc_rates)
    gap = versus_zero(diffs)
    return {
        "bc": versus_half(bc_rates),
        "ppo": versus_half(ppo_rates),
        "difference": gap,
        "bc_skipped": bc_skipped,
        "ppo_skipped": ppo_skipped,
        "missing": missing,
        "bc_rates": bc_rates,
        "ppo_rates": ppo_rates,
    }


def reliable(block, skipped) -> bool:
    return (
        not skipped
        and block["n"] == 16
        and block["low"] is not None
        and block["low"] > 0
    )


def beats(block, skipped) -> bool:
    return (
        not skipped
        and block["n"] == 16
        and block["low"] is not None
        and block["low"] > 0.5
    )


def train_diagnostics() -> dict:
    found = {}
    for kind, line in LINES:
        name = f"{kind}-line-{line}"
        path = ROUND / "ppo" / name / "train.json"
        if not path.is_file():
            continue
        row = json.loads(path.read_text(encoding="utf-8"))
        updates = row.get("updates") or []
        def series(key):
            values = [item[key] for item in updates if item.get(key) is not None]
            if not values:
                return None
            return {"first": values[0], "last": values[-1], "mean": round(float(np.mean(values)), 6)}
        rollout = row.get("rollout_s") or []
        update = row.get("update_s") or []
        steps = int(row.get("steps") or 0)
        wall = float(row.get("wall_s") or 0)
        resumed = int(row.get("resumed_from") or 0)
        found[name] = {
            "complete": row.get("complete"),
            "steps": steps,
            "wall_s": wall,
            "steps_per_s": round((steps - resumed) / wall, 3) if wall else None,
            "faults": len(row.get("faults") or []),
            "resumed_from": row.get("resumed_from"),
            "stopped": row.get("stopped"),
            "endings": row.get("endings"),
            "normal_games": row.get("normal_games"),
            "bootstrap_games": row.get("bootstrap_games"),
            "block": row.get("block"),
            "rss_mb": row.get("rss_mb"),
            "kl": series("train/approx_kl"),
            "entropy": series("train/entropy_loss"),
            "value_loss": series("train/value_loss"),
            "rollout_s_mean": round(float(np.mean(rollout)), 3) if rollout else None,
            "update_s_mean": round(float(np.mean(update)), 3) if update else None,
            "bc_sha256": row.get("bc_sha256"),
            "endpoint_sha256": row.get("endpoint_sha256"),
        }
    return found


def fmt_rate(block) -> str:
    if block.get("mean") is None:
        return "無"
    return f"{block['mean']:.4f}（{block['low']:.4f}–{block['high']:.4f}）"


def fmt_gap(block) -> str:
    if block.get("mean") is None or block.get("low") is None:
        return "無"
    return (
        f"{block['mean']:+.4f}（{block['low']:+.4f}–{block['high']:+.4f}，"
        f"p {block['p']:.6f}）"
    )


def write_report(lock, probe, result) -> None:
    improvement = result["improvement"]
    lines = result["lines"]
    beat = result["beats_v2"]
    answers = result["answers"]
    diag = result["diagnostics"]
    rows = []
    for kind in ("B", "C"):
        item = improvement[kind]
        rows.append(
            f"| {kind} | {fmt_rate(item['bc'])} | {fmt_rate(item['ppo'])} | {fmt_gap(item['difference'])} "
            f"| {item['holm']:.6f} | {item['reliable']} |"
        )
    line_rows_md = []
    for name, item in lines.items():
        line_rows_md.append(
            f"| {name} | {fmt_rate(item['bc'])} | {fmt_rate(item['ppo'])} | {fmt_gap(item['difference'])} |"
        )
    beat_rows = []
    for key, item in beat["kinds"].items():
        beat_rows.append(
            f"| {key} PPO | {fmt_rate(item['rate'])} | {item['holm']:.6f} | {item['reliable']} |"
        )
    diag_rows = []
    for name, item in diag.items():
        diag_rows.append(
            f"| {name} | {item['steps_per_s']} | {item['rss_mb']} | {item['normal_games']} | "
            f"{item['bootstrap_games']} | {item['faults']} | "
            f"{None if not item['kl'] else item['kl']['last']} | "
            f"{None if not item['entropy'] else item['entropy']['last']} | "
            f"{None if not item['value_loss'] else item['value_loss']['last']} |"
        )
    block = result["block"]
    text = f"""# 白劍第二階段：B／C 的小型 MaskablePPO

這一輪從 #649 的六條 BC 權重往下訓練，每條最多 {STEPS} 個學習者步。對手固定為 official-v2。獎勵只有學習者座位的正常終局 +1／−1。A 沒有延長。正式 v2、Hard Search 2、規則與網站沒有改。沒有合併、部署或搜尋。

BC 檔案維持唯讀。比較點是 0 步的原快照與 {STEPS} 步的 PPO 終點。中間快照只供診斷，不拿中途最高勝率當結果。訓練勝率不是棋力。

## 鎖定

探針先量了新的 entity 觀察。舊 MLP 的 `n_steps=2048` 單是觀察就會占約 3.4 GB，沒有沿用。採用的設定是環境數 {lock['hyper']['n_envs']}、`n_steps` {lock['hyper']['n_steps']}、batch {lock['hyper']['batch_size']}、學習率 {lock['hyper']['learning_rate']}、gamma {lock['hyper']['gamma']}、gae_lambda {lock['hyper']['gae_lambda']}、clip {lock['hyper']['clip_range']}、epoch {lock['hyper']['n_epochs']}、entropy {lock['hyper']['ent_coef']}、value 係數 {lock['hyper']['vf_coef']}、target KL {lock['hyper']['target_kl']}。

六條線的投影是 {lock['projected_six_s']} 秒，單線牆鐘上限 {lock['line_wall_cap_s']} 秒。PPO 種子依線固定為 194491、194492、194493，B 與 C 的同一條線共用該種子。探針權重已刪除。

評估探針種子 {probe['seed']}，每個標籤四局。牆鐘秒：B-BC {probe['walls_s']['B-bc']}、C-BC {probe['walls_s']['C-bc']}、B-PPO {probe['walls_s']['B-ppo']}、C-PPO {probe['walls_s']['C-ppo']}、v2 鏡像 {probe['walls_s']['mirror']}。832 局投影 {probe['projected_s']} 秒，上限 {probe['budget_s']} 秒。峰值 RSS {probe['rss_mb']} MB。正式種子 580000–580015。實際評估 {result['started']} 到 {result['finished']}，牆鐘 {result['wall_min']} 分鐘。

## 1. PPO 是否比各自的 BC 起點更強？

同一對局種子裡先把三條線與四種座位合在一起，再對 16 個種子做配對差。差是 PPO 對 v2 的勝率減去該組 BC 起點對同一個 v2 的勝率。B 與 C 兩個檢定做 Holm 校正。可靠改善要 95% 區間整個高於 0，而且校正後 p < {ALPHA}。

| 組 | BC 對 v2 | PPO 對 v2 | PPO−BC | Holm p | 可靠改善 |
| --- | --- | --- | --- | ---: | --- |
{chr(10).join(rows)}

{answers['improvement']}

## 2. 三條線是否同一方向？

每條線自己用四種座位、16 個種子。這裡不再另做檢定，用來檢查改善有沒有集中在一個訓練種子。

| 線 | BC 對 v2 | PPO 對 v2 | PPO−BC |
| --- | --- | --- | --- |
{chr(10).join(line_rows_md)}

{answers['lines']}

## 3. 是否有配置可靠超越正式 v2？

超越 v2 要種子勝率的 95% 區間整個高於 0.5。B、C 兩個 PPO 匯總做 Holm。各線的區間列在上一節，不把單一訓練種子的未校正結果當成可靠超越。

| 配置 | 對 v2 | Holm p | 可靠超越 |
| --- | --- | ---: | --- |
{chr(10).join(beat_rows)}

v2 鏡像的種子勝率是 {fmt_rate(result['mirror'])}。同一種子、座位與先後手的開局摘要衝突 {result['opening_conflicts']} 組。正常終局 {result['normal']}／{result['games']}。

{answers['beats']}

## 4. 下一輪要不要加入自我對戰或歷史對手池？

{answers['self_play']}

## 阻擋

#650 的 640 局只存了 `chooseBlock` 的動作種類。指定阻擋者與放行都是這個種類，機會數等於選擇數，無法還原實際阻擋率，標成未記錄。這一輪沒有重跑那 640 局。

這一輪的新對局把三件事分開：有合法阻擋者的機會 {block['legal_blocker_opportunities']}，實際指定 {block['assigned']}，選擇放行 {block['passed']}，其他 {block['other']}，缺少選擇紀錄 {block['unrecorded']}。

## 訓練診斷

Value loss 是訓練紀錄。探針或早期很小的 value loss 不表示估值已經學成，本輪也不從 value loss 約 0.10 推定估值品質。B-line-1 與 B-line-2 的 `train.json` 只涵蓋最後一次恢復之後的更新；恢復前的環境步、丟棄段與程式版本沒有寫進該檔，標成未記錄。這兩條線中途各有一次 `outside-cap` 使子程序退出，該敘述留在當時的執行說明，沒有留在 `faults` 陣列。恢復後的程式把無法編碼的場外上限記成 `representation_cap`，並以動作前的觀察做截斷引導、獎勵 0。紀錄裡 B-line-2 有 1 次，B-line-3 有 1 次，C 三條分別有 3、5、4 次。勝敗表沒有重算。這輪的勝率維持原判定，不歸因於 outside-cap。表上的步／秒是該檔實際涵蓋的步數。切換發生在哪個學習者步，檔內沒有記載。

| 線 | 步／秒 | RSS MB | 正常終局 | 截斷後引導 | 故障 | 最後 KL | 最後 entropy | 最後 value loss |
| --- | ---: | ---: | ---: | ---: | --- | ---: | ---: | ---: |
{chr(10).join(diag_rows)}

評估推論延遲 p50／p95：BC {result['latency']['bc']}，PPO {result['latency']['ppo']}。端到端 p50／p95：BC {result['latency']['bc_e2e']}，PPO {result['latency']['ppo_e2e']}。

git `{result['git']}`。
"""
    (ROUND / "REPORT.md").write_text(text, encoding="utf-8")


def answers_from(improvement, line_stats, beat) -> dict:
    reliable_kinds = [kind for kind, item in improvement.items() if item["reliable"]]
    if len(reliable_kinds) == 2:
        improvement_text = "B 與 C 的匯總都比自己的 BC 起點可靠更高。"
    elif len(reliable_kinds) == 1:
        improvement_text = f"只有 {reliable_kinds[0]} 的匯總比自己的 BC 起點可靠更高。另一組尚無法區分。"
    else:
        improvement_text = "B 與 C 都沒有可靠高於自己的 BC 起點。區間含 0 或校正後不顯著的，標成尚無法區分。不因此加長訓練。"
    signs = []
    for name, item in line_stats.items():
        mean = item["difference"]["mean"]
        signs.append(0 if mean is None else (1 if mean > 0 else (-1 if mean < 0 else 0)))
    if signs and all(sign > 0 for sign in signs):
        line_text = "六條線的點估計都是 PPO 高於自己的 BC 起點。"
    elif signs and all(sign < 0 for sign in signs):
        line_text = "六條線的點估計都是 PPO 低於自己的 BC 起點。"
    elif signs and all(sign == 0 for sign in signs):
        line_text = "六條線的配對差點估計都是 0。"
    else:
        line_text = "六條線的配對差方向不一致，改善沒有在三個訓練種子上呈現同一方向。"
    if any(item["reliable"] for item in beat["kinds"].values()):
        beat_text = "有匯總配置的區間整個高於 0.5，而且 Holm 校正後仍然顯著。"
    else:
        beat_text = "沒有匯總配置可靠超越正式 v2。相對起點的改善不要求先勝過 v2。"
    self_play = (
        "這一輪把對手固定成 official-v2，用來回答勝敗訓練本身有沒有改善起點。"
        "沒有自我對戰或歷史對手池的對照。無論這六條線有沒有變強，這一輪都不能把結果解讀成應該加入對手池。"
        "沒有可靠改善時，維持原判定，不接著加長訓練，也不改對手。本輪在此停止。"
    )
    return {
        "improvement": improvement_text,
        "lines": line_text,
        "beats": beat_text,
        "self_play": self_play,
    }


def opening_conflicts(games) -> int:
    groups = {}
    for row in games:
        key = (int(row["seed"]), int(row["seat"]), int(row["first"]))
        groups.setdefault(key, set()).add(row.get("opening_digest"))
    return sum(len(digests) > 1 for digests in groups.values())


def latency(games, stage: str) -> str:
    chosen = [row for row in games if row.get("stage") == stage]
    infer = [row["infer_ms"]["p50"] for row in chosen if row.get("infer_ms", {}).get("p50") is not None]
    infer95 = [row["infer_ms"]["p95"] for row in chosen if row.get("infer_ms", {}).get("p95") is not None]
    e2e = [row["e2e_ms"]["p50"] for row in chosen if row.get("e2e_ms", {}).get("p50") is not None]
    e2e95 = [row["e2e_ms"]["p95"] for row in chosen if row.get("e2e_ms", {}).get("p95") is not None]
    def pair(left, right):
        if not left or not right:
            return "無"
        return f"{float(np.median(left)):.3f}／{float(np.median(right)):.3f} ms"
    return pair(infer, infer95), pair(e2e, e2e95)


def main() -> None:
    schema = schema_from_node(REPO)
    lock = require_ready(schema)
    registered = registered_lines()
    probe = cost_probe(schema, registered)
    (ROUND / "eval-probe.json").write_text(json.dumps(probe, indent=2) + "\n", encoding="utf-8")
    if not probe["fits"]:
        alternative = {
            "projected_s": probe["projected_s"],
            "budget_s": BUDGET_S,
            "fits_games": int(832 * BUDGET_S / probe["projected_s"]) if probe["projected_s"] else 0,
            "note": "投影超過 70 分鐘。不縮小正式種子，也不在看過勝率後改規格。",
        }
        (ROUND / "eval-cost.json").write_text(json.dumps({
            "accepted": False, "probe": probe, "alternative": alternative,
        }, indent=2) + "\n", encoding="utf-8")
        print("eval infeasible", json.dumps(alternative, ensure_ascii=False), flush=True)
        raise SystemExit(2)
    EVAL_LOCK.write_text(json.dumps({
        "accepted": True,
        "seed_start": OFFICIAL_SEEDS[0],
        "n_seeds": len(OFFICIAL_SEEDS),
        "seeds": [OFFICIAL_SEEDS[0], OFFICIAL_SEEDS[-1]],
        "probe_seeds": [PROBE_SEED],
        "budget_s": BUDGET_S,
        "projected_s": probe["projected_s"],
        "locked_before_games": True,
    }, indent=2) + "\n", encoding="utf-8")
    started = time.perf_counter()
    started_at = taipei_now()
    games = []
    peak = tree_rss_kb()
    for spec in endpoints():
        policy = load_policy(spec, schema, registered)
        played = play(tasks_for(spec, OFFICIAL_SEEDS), policy, "entity")["games"]
        for row in played:
            row["stage"] = spec["stage"]
            row["model"] = spec["id"]
        games.extend(played)
        peak = max(peak, tree_rss_kb())
        print(spec["id"], len(played), flush=True)
    mirror_games = play(tasks_for(MIRROR, OFFICIAL_SEEDS), None, "entity")["games"]
    for row in mirror_games:
        row["stage"] = "mirror"
        row["model"] = "v2-mirror"
    games.extend(mirror_games)
    finished_at = taipei_now()
    wall_min = round((time.perf_counter() - started) / 60, 2)
    with (ROUND / "games.jsonl").open("w", encoding="utf-8") as handle:
        for row in games:
            handle.write(json.dumps(row, ensure_ascii=False) + "\n")
    model_games = [row for row in games if row["stage"] in ("bc", "ppo")]
    improvement = {}
    raw_p = []
    for kind in ("B", "C"):
        summary = summarize_pair(pool(model_games, kind, "bc"), pool(model_games, kind, "ppo"), 12)
        improvement[kind] = summary
        raw_p.append(1.0 if summary["difference"]["p"] is None else float(summary["difference"]["p"]))
    adjusted = holm(raw_p)
    for kind, corrected in zip(("B", "C"), adjusted):
        improvement[kind]["holm"] = round(float(corrected), 6)
        improvement[kind]["reliable"] = bool(
            reliable(improvement[kind]["difference"], improvement[kind]["bc_skipped"] or improvement[kind]["ppo_skipped"])
            and corrected < ALPHA
        )
    line_stats = {}
    for kind, line in LINES:
        name = f"{kind}-line-{line}"
        line_stats[name] = summarize_pair(
            [row for row in model_games if row["model"] == f"{name}-bc"],
            [row for row in model_games if row["model"] == f"{name}-ppo"],
            4,
        )
    beat_raw = []
    beat_kinds = {}
    for kind in ("B", "C"):
        beat_kinds[kind] = {"rate": improvement[kind]["ppo"], "skipped": improvement[kind]["ppo_skipped"]}
        probability = improvement[kind]["ppo"]["p"]
        beat_raw.append(1.0 if probability is None else float(probability))
    beat_holm = holm(beat_raw)
    for kind, corrected in zip(("B", "C"), beat_holm):
        beat_kinds[kind]["holm"] = round(float(corrected), 6)
        beat_kinds[kind]["reliable"] = bool(
            beats(beat_kinds[kind]["rate"], beat_kinds[kind]["skipped"]) and corrected < ALPHA
        )
    mirror_rates, _mirror_skipped = complete_seed_rates(mirror_games, 4)
    block = {
        "legal_blocker_opportunities": 0, "assigned": 0, "passed": 0, "other": 0, "unrecorded": 0,
    }
    for row in model_games:
        item = row.get("block") or {}
        for key in block:
            block[key] += int(item.get(key) or 0)
    bc_infer, bc_e2e = latency(model_games, "bc")
    ppo_infer, ppo_e2e = latency(model_games, "ppo")
    result = {
        "started": started_at,
        "finished": finished_at,
        "wall_min": wall_min,
        "git": git_sha(),
        "games": len(games),
        "normal": sum(row["reason"] == "normal" for row in games),
        "improvement": improvement,
        "lines": line_stats,
        "beats_v2": {"kinds": beat_kinds},
        "mirror": versus_half(mirror_rates),
        "block": block,
        "diagnostics": train_diagnostics(),
        "latency": {"bc": bc_infer, "ppo": ppo_infer, "bc_e2e": bc_e2e, "ppo_e2e": ppo_e2e},
        "rss_mb": round(peak / 1024, 1),
        "opening_conflicts": opening_conflicts(games),
        "answers": {},
    }
    result["answers"] = answers_from(improvement, line_stats, result["beats_v2"])
    # Rates are enough for the report. Drop the per-seed lists from the public json copy below.
    public = json.loads(json.dumps(result, default=str))
    for kind in public["improvement"]:
        public["improvement"][kind].pop("bc_rates", None)
        public["improvement"][kind].pop("ppo_rates", None)
    for name in public["lines"]:
        public["lines"][name].pop("bc_rates", None)
        public["lines"][name].pop("ppo_rates", None)
    (ROUND / "eval.json").write_text(json.dumps(public, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    write_report(lock, probe, result)
    print("eval complete", wall_min, flush=True)


if __name__ == "__main__":
    main()

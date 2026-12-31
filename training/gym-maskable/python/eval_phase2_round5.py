"""Schema v3 comparison of the six BC starts and the six round-5 PPO endpoints.

Both sides play official v2 on seeds 580016-580031. The round-4 games are not
rerun. A missing endpoint is not replaced by an intermediate snapshot.
"""

from __future__ import annotations

import json
import time

from eval_phase2_ppo import (
    beats,
    fmt_gap,
    fmt_rate,
    latency,
    opening_conflicts,
    pool,
    reliable,
    summarize_pair,
)
from eval_phase2_strength import (
    ALPHA,
    git_sha,
    load_checked,
    play,
    registered_lines,
    taipei_now,
    tasks_for,
    tree_rss_kb,
    value_leaves_the_action,
    versus_half,
)
from eval_round6 import holm
from gym_union_arena.paired_data import schema_from_node
from sb3_contrib import MaskablePPO
from train_phase2_ppo import LINES, REPO, STEPS, bc_path
from train_phase2_round5 import (
    EVAL_PROBE,
    OFFICIAL_SEEDS,
    ROUND,
    SCHEMA_VERSION,
)
from train_round2 import sha256

BUDGET_S = 70 * 60
MIRROR = {"id": "v2-mirror", "kind": "v2", "line": 0, "path": None}


def schema_v3() -> dict:
    schema = schema_from_node(REPO, SCHEMA_VERSION)
    if int(schema["version"]) != 3:
        raise SystemExit("round 5 evaluation requires schema v3")
    return schema


def endpoints() -> list:
    rows = []
    for kind, line in LINES:
        name = f"{kind}-line-{line}"
        rows.append({
            "id": f"{name}-bc", "name": name, "kind": kind, "line": line, "stage": "bc",
            "path": bc_path(kind, line),
        })
        rows.append({
            "id": f"{name}-ppo", "name": name, "kind": kind, "line": line, "stage": "ppo",
            "path": ROUND / "ppo" / name / f"step-{STEPS}.zip",
        })
    return rows


def training_summary() -> dict:
    found = {}
    for kind, line in LINES:
        name = f"{kind}-line-{line}"
        path = ROUND / "ppo" / name / "train.json"
        if not path.is_file():
            found[name] = {"recorded": False}
            continue
        row = json.loads(path.read_text(encoding="utf-8"))
        found[name] = {
            "recorded": True,
            "complete": row.get("complete"),
            "steps": row.get("steps"),
            "wall_s": row.get("wall_s"),
            "games": row.get("games"),
            "wins": row.get("wins"),
            "losses": row.get("losses"),
            "unscored": row.get("unscored"),
            "valid_samples": row.get("valid_samples"),
            "discarded_steps": row.get("discarded_steps"),
            "interaction_steps": row.get("interaction_steps"),
            "stopped": row.get("stopped"),
            "endings": row.get("endings"),
            "rss_mb": row.get("rss_mb"),
            "program": row.get("program"),
        }
    return found


def missing_endpoints() -> list[str]:
    return [spec["name"] for spec in endpoints() if spec["stage"] == "ppo" and not spec["path"].is_file()]


def load_policy(spec, schema, registered):
    if spec["stage"] == "bc":
        policy, _meta = load_checked(spec["path"], schema, registered)
        return policy
    model = MaskablePPO.load(str(spec["path"]), device="cpu")
    model.policy.set_training_mode(False)
    return model.policy


def project(samples: dict, b_lines: int, c_lines: int) -> float:
    per_game = {key: value / 4 for key, value in samples.items()}
    return (
        3 * 64 * per_game["B-bc"] + 3 * 64 * per_game["C-bc"]
        + b_lines * 64 * per_game["B-ppo"] + c_lines * 64 * per_game["C-ppo"]
        + 64 * per_game["mirror"]
    )


def cost_probe(schema, registered, missing: list[str]) -> dict:
    by_id = {row["id"]: row for row in endpoints()}
    b_ppo = next(f"B-line-{line}" for line in (1, 2, 3) if f"B-line-{line}" not in missing)
    c_ppo = next(f"C-line-{line}" for line in (1, 2, 3) if f"C-line-{line}" not in missing)
    specs = [
        ("B-bc", by_id["B-line-1-bc"]),
        ("C-bc", by_id["C-line-1-bc"]),
        ("B-ppo", by_id[f"{b_ppo}-ppo"]),
        ("C-ppo", by_id[f"{c_ppo}-ppo"]),
        ("mirror", MIRROR),
    ]
    walls = {}
    peak = tree_rss_kb()
    for label, spec in specs:
        policy = None if spec["path"] is None else load_policy(spec, schema, registered)
        if policy is not None:
            from eval_phase2_strength import make_env
            env = make_env("entity", SCHEMA_VERSION)
            try:
                obs, _info = env.reset(options={
                    "match_seed": EVAL_PROBE, "seat": 0, "first": 0,
                    "policy_seed": (EVAL_PROBE ^ 0xA5A5A5A5) & 0xFFFFFFFF,
                })
                value_leaves_the_action(policy, obs, env.action_masks())
            finally:
                env.close()
        started = time.perf_counter()
        played = play(tasks_for({
            "id": spec["id"], "kind": spec["kind"], "line": spec["line"],
        }, [EVAL_PROBE]), policy, "entity", SCHEMA_VERSION)
        games = played["games"]
        walls[label] = round(time.perf_counter() - started, 3)
        peak = max(peak, tree_rss_kb(), int(played["peak_tree_rss_mb"] * 1024))
        if any(row["reason"] != "normal" for row in games):
            raise SystemExit(f"probe {label} did not finish four normal games")
    b_lines = sum(f"B-line-{line}" not in missing for line in (1, 2, 3))
    c_lines = sum(f"C-line-{line}" not in missing for line in (1, 2, 3))
    projected = project(walls, b_lines, c_lines)
    return {
        "seed": EVAL_PROBE,
        "schema_version": SCHEMA_VERSION,
        "games_per_label": 4,
        "walls_s": walls,
        "projected_s": round(projected, 1),
        "budget_s": BUDGET_S,
        "rss_mb": round(peak / 1024, 1),
        "fits": projected <= BUDGET_S,
    }


def write_report(probe, result, training) -> None:
    improvement = result["improvement"]
    rows = []
    for kind in ("B", "C"):
        item = improvement[kind]
        if item.get("incomplete"):
            rows.append(f"| {kind} | 未完成 | 未完成 | 未完成 | 未計算 | False |")
            continue
        holm = "未計算" if item.get("holm") is None else f"{item['holm']:.6f}"
        rows.append(
            f"| {kind} | {fmt_rate(item['bc'])} | {fmt_rate(item['ppo'])} | {fmt_gap(item['difference'])} "
            f"| {holm} | {item['reliable']} |"
        )
    line_rows = []
    for name, item in result["lines"].items():
        if item.get("incomplete"):
            line_rows.append(f"| {name} | 未完成 | 沒有 32768 終點 | 未計算 |")
            continue
        line_rows.append(
            f"| {name} | {fmt_rate(item['bc'])} | {fmt_rate(item['ppo'])} | {fmt_gap(item['difference'])} |"
        )
    beat_rows = []
    for key, item in result["beats_v2"]["kinds"].items():
        if item.get("incomplete"):
            beat_rows.append(f"| {key} PPO | 未完成 | 未計算 | False |")
            continue
        holm = "未計算" if item.get("holm") is None else f"{item['holm']:.6f}"
        beat_rows.append(
            f"| {key} PPO | {fmt_rate(item['rate'])} | {holm} | {item['reliable']} |"
        )
    train_rows = []
    for name, item in training.items():
        if not item.get("recorded"):
            train_rows.append(f"| {name} | 未記錄 | 未記錄 | 未記錄 | 未記錄 | 未記錄 | 未記錄 |")
            continue
        train_rows.append(
            f"| {name} | {item['steps']} | {item['games']} | {item.get('wins')}／{item.get('losses')} | "
            f"{item['valid_samples']} | {item['discarded_steps']} | {item['interaction_steps']} | {item['wall_s']} |"
        )
    stopped_notes = []
    for name, item in training.items():
        if not item.get("stopped"):
            continue
        detail = ""
        stopped_path = ROUND / "ppo" / name / "stopped.json"
        if stopped_path.is_file():
            detail = json.loads(stopped_path.read_text(encoding="utf-8")).get("error") or ""
        reason = f"{item.get('stopped')}：{detail}" if detail else str(item.get("stopped"))
        stopped_notes.append(
            f"{name} 停在模型步 {item.get('steps')}，有效樣本 {item.get('valid_samples')}，"
            f"丟棄 {item.get('discarded_steps')}，原因 {reason}。"
        )
    stopped_text = " ".join(stopped_notes) if stopped_notes else "六條線都沒有中途故障。"
    text = f"""# 白劍第二階段第五輪：修正後的 v3 MaskablePPO

這一輪回答的是修正後的流程能否改善各自的 BC 起點。六條線都從 #649 的 BC 快照重新開始，schema 固定為 v3，對手是 official-v2，獎勵只有學習者座位的正常終局 +1／−1。每條最多 {STEPS} 步。正式 v2、Hard Search 2、規則、歷史權重與網站沒有改。沒有合併、部署、搜尋或對手池。

第四輪的原判定維持不變：B 的 PPO−BC 是 +0.0104（−0.0671 到 +0.0880，Holm p 0.778565），C 是 +0.0625（−0.0327 到 +0.1577，Holm p 0.364442）。兩邊都沒有可靠高於自己的 BC 起點。這一輪的種子和表示版本都不同，跨輪勝率差不能整段歸因於 outside-cap 的修正。

## 鎖定

超參數沿用第四輪已鎖定的值：環境數 4、`n_steps` 128、batch 128、學習率 0.0001、gamma 0.995、gae_lambda 0.95、clip 0.2、epoch 4、entropy 0.01、value 係數 0.5、target KL 0.02。PPO 種子仍是 194491、194492、194493，optimizer 從 BC 快照重新建立。訓練對局種子 782000–973999。正式評估種子 580016–580031。

評估探針種子 {probe['seed']}，每個標籤四局。牆鐘秒：B-BC {probe['walls_s']['B-bc']}、C-BC {probe['walls_s']['C-bc']}、B-PPO {probe['walls_s']['B-ppo']}、C-PPO {probe['walls_s']['C-ppo']}、v2 鏡像 {probe['walls_s']['mirror']}。這次對局投影 {probe['projected_s']} 秒，上限 {probe['budget_s']} 秒。峰值 RSS {probe['rss_mb']} MB。實際評估 {result['started']} 到 {result['finished']}，牆鐘 {result['wall_min']} 分鐘。缺少 32768 終點的線是 {result['missing_endpoints'] or '無'}。沒有用中途快照補上。

## 1. 修正後的 PPO 是否比各自的 BC 起點更強？

同一對局種子裡先把三條線與四種座位合在一起，再對 16 個種子做配對差。差是 PPO 對 v2 的勝率減去該組 BC 起點對同一個 v2 的勝率。B 與 C 都有 32768 終點時才組成 Holm 家族。只有一邊有終點時，不把剩下的線重算成該組，也不做單邊校正。可靠改善要 95% 區間整個高於 0，而且校正後 p < {ALPHA}。

| 組 | BC 對 v2 | PPO 對 v2 | PPO−BC | Holm p | 可靠改善 |
| --- | --- | --- | --- | ---: | --- |
{chr(10).join(rows)}

{result['answers']['improvement']}

## 2. 六條線

每條線自己用四種座位、16 個種子。單線區間不取代整組，也不拿中途快照當終點。

| 線 | BC 對 v2 | PPO 對 v2 | PPO−BC |
| --- | --- | --- | --- |
{chr(10).join(line_rows)}

{result['answers']['lines']}

## 3. 是否有配置可靠超越正式 v2？

| 配置 | 對 v2 | Holm p | 可靠超越 |
| --- | --- | ---: | --- |
{chr(10).join(beat_rows)}

v2 鏡像的種子勝率是 {fmt_rate(result['mirror'])}。開局摘要衝突 {result['opening_conflicts']} 組。正常終局 {result['normal']}／{result['games']}。

{result['answers']['beats']}

結果不清楚就停在 32768。這一輪沒有加步、沒有加對手池、沒有接搜尋。

{stopped_text}這不是表示上限。已完成的訓練對局沒有 representation_cap。停下來的線沒有改截斷、容量或獎勵，也沒有用中途快照補成 32768。故障局面留在該線的 `fault-position.json`。

## 訓練場次與成本

| 線 | 模型步 | 場次 | 勝／敗 | 有效樣本 | 丟棄步 | 互動步 | 牆鐘秒 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
{chr(10).join(train_rows)}

評估推論延遲 p50／p95：BC {result['latency']['bc']}，PPO {result['latency']['ppo']}。端到端 p50／p95：BC {result['latency']['bc_e2e']}，PPO {result['latency']['ppo_e2e']}。

git `{result['git']}`。
"""
    (ROUND / "REPORT.md").write_text(text, encoding="utf-8")


def answers_from(improvement, line_stats, beat) -> dict:
    if any(item.get("incomplete") for item in improvement.values()):
        improvement_text = "有組別缺少 32768 終點，B／C 的 Holm 家族沒有成立。缺少終點的組別不另用兩條線重算。"
    else:
        reliable_kinds = [kind for kind, item in improvement.items() if item.get("reliable")]
        if len(reliable_kinds) == 2:
            improvement_text = "B 與 C 的匯總都比自己的 BC 起點可靠更高。"
        elif len(reliable_kinds) == 1:
            improvement_text = f"只有 {reliable_kinds[0]} 的匯總比自己的 BC 起點可靠更高。另一組尚無法區分。"
        else:
            improvement_text = "B 與 C 都沒有可靠高於自己的 BC 起點。區間含 0 或校正後不顯著的，標成尚無法區分。停在 32768。"
    scope = "有終點的線" if any(item.get("incomplete") for item in line_stats.values()) else "六條線"
    signs = []
    for _name, item in line_stats.items():
        if item.get("incomplete"):
            continue
        mean = item["difference"]["mean"]
        signs.append(0 if mean is None else (1 if mean > 0 else (-1 if mean < 0 else 0)))
    if signs and all(sign > 0 for sign in signs):
        line_text = f"{scope}的點估計都是 PPO 高於自己的 BC 起點。"
    elif signs and all(sign < 0 for sign in signs):
        line_text = f"{scope}的點估計都是 PPO 低於自己的 BC 起點。"
    elif signs and all(sign == 0 for sign in signs):
        line_text = f"{scope}的配對差點估計都是 0。"
    else:
        line_text = f"{scope}的配對差方向不一致。"
    excluded = [
        name for name, item in line_stats.items()
        if not item.get("incomplete") and item.get("difference", {}).get("excludes_zero")
    ]
    if excluded:
        line_text += "區間整個不含 0 的是 " + "、".join(excluded) + "。這個單線區間不取代整組，也不納入 Holm 家族。"
    if any(item.get("incomplete") for item in beat["kinds"].values()):
        beat_text = "有組別沒有 32768 終點，超越 v2 的 Holm 家族沒有成立。"
    elif any(item.get("reliable") for item in beat["kinds"].values()):
        beat_text = "有匯總配置的區間整個高於 0.5，而且 Holm 校正後仍然顯著。"
    else:
        beat_text = "沒有匯總配置可靠超越正式 v2。"
    return {"improvement": improvement_text, "lines": line_text, "beats": beat_text}


def main() -> None:
    schema = schema_v3()
    missing = missing_endpoints()
    for spec in endpoints():
        if spec["stage"] == "bc" and sha256(spec["path"]) != json.loads(
            (ROUND / "train-lock.json").read_text(encoding="utf-8")
        )["bc_sha256"][spec["name"]]:
            raise SystemExit(f"{spec['name']} BC hash changed")
    registered = registered_lines()
    probe = cost_probe(schema, registered, missing)
    (ROUND / "eval-probe.json").write_text(json.dumps(probe, indent=2) + "\n", encoding="utf-8")
    if not probe["fits"]:
        (ROUND / "eval-cost.json").write_text(json.dumps({
            "accepted": False, "probe": probe,
            "note": "投影超過 70 分鐘。不縮小正式種子，也不改用中途快照。",
        }, indent=2) + "\n", encoding="utf-8")
        raise SystemExit(2)
    (ROUND / "eval-lock.json").write_text(json.dumps({
        "accepted": True,
        "schema_version": SCHEMA_VERSION,
        "seed_start": OFFICIAL_SEEDS[0],
        "n_seeds": len(OFFICIAL_SEEDS),
        "seeds": [OFFICIAL_SEEDS[0], OFFICIAL_SEEDS[-1]],
        "probe_seeds": [EVAL_PROBE],
        "budget_s": BUDGET_S,
        "projected_s": probe["projected_s"],
        "locked_before_games": True,
        "missing_endpoints": missing,
    }, indent=2) + "\n", encoding="utf-8")
    started = time.perf_counter()
    started_at = taipei_now()
    games = []
    peak = tree_rss_kb()
    for spec in endpoints():
        if spec["stage"] == "ppo" and spec["name"] in missing:
            print(f"skip {spec['id']}; no 32768 endpoint", flush=True)
            continue
        policy = load_policy(spec, schema, registered)
        played = play(tasks_for(spec, OFFICIAL_SEEDS), policy, "entity", SCHEMA_VERSION)["games"]
        for row in played:
            row["stage"] = spec["stage"]
            row["model"] = spec["id"]
            row["schema_version"] = SCHEMA_VERSION
        games.extend(played)
        peak = max(peak, tree_rss_kb())
        print(spec["id"], len(played), flush=True)
        del policy
    mirror_games = play(tasks_for(MIRROR, OFFICIAL_SEEDS), None, "entity", SCHEMA_VERSION)["games"]
    for row in mirror_games:
        row["stage"] = "mirror"
        row["model"] = "v2-mirror"
        row["schema_version"] = SCHEMA_VERSION
    games.extend(mirror_games)
    finished_at = taipei_now()
    wall_min = round((time.perf_counter() - started) / 60, 2)
    with (ROUND / "games.jsonl").open("w", encoding="utf-8") as handle:
        for row in games:
            handle.write(json.dumps(row, ensure_ascii=False) + "\n")
    model_games = [row for row in games if row["stage"] in ("bc", "ppo")]
    improvement = {}
    computed = []
    for kind in ("B", "C"):
        names = [f"{kind}-line-{line}" for line in (1, 2, 3)]
        absent = [name for name in names if name in missing]
        if absent:
            improvement[kind] = {"incomplete": True, "missing": absent, "reliable": False, "holm": None}
            continue
        summary = summarize_pair(pool(model_games, kind, "bc"), pool(model_games, kind, "ppo"), 12)
        improvement[kind] = summary
        computed.append(kind)
    if len(computed) == 2:
        adjusted = holm([
            1.0 if improvement[kind]["difference"]["p"] is None else float(improvement[kind]["difference"]["p"])
            for kind in computed
        ])
        for kind, corrected in zip(computed, adjusted):
            improvement[kind]["holm"] = round(float(corrected), 6)
            improvement[kind]["reliable"] = bool(
                reliable(improvement[kind]["difference"], improvement[kind]["bc_skipped"] or improvement[kind]["ppo_skipped"])
                and corrected < ALPHA
            )
    else:
        for kind in computed:
            improvement[kind]["holm"] = None
            improvement[kind]["reliable"] = False
    line_stats = {}
    for kind, line in LINES:
        name = f"{kind}-line-{line}"
        if name in missing:
            line_stats[name] = {"incomplete": True}
            continue
        line_stats[name] = summarize_pair(
            [row for row in model_games if row["model"] == f"{name}-bc"],
            [row for row in model_games if row["model"] == f"{name}-ppo"],
            4,
        )
    beat_kinds = {}
    beat_computed = []
    for kind in ("B", "C"):
        if improvement[kind].get("incomplete"):
            beat_kinds[kind] = {"incomplete": True, "reliable": False, "holm": None}
            continue
        beat_kinds[kind] = {"rate": improvement[kind]["ppo"], "skipped": improvement[kind]["ppo_skipped"]}
        beat_computed.append(kind)
    if len(beat_computed) == 2:
        beat_holm = holm([
            1.0 if beat_kinds[kind]["rate"]["p"] is None else float(beat_kinds[kind]["rate"]["p"])
            for kind in beat_computed
        ])
        for kind, corrected in zip(beat_computed, beat_holm):
            beat_kinds[kind]["holm"] = round(float(corrected), 6)
            beat_kinds[kind]["reliable"] = bool(
                beats(beat_kinds[kind]["rate"], beat_kinds[kind]["skipped"]) and corrected < ALPHA
            )
    else:
        for kind in beat_computed:
            beat_kinds[kind]["holm"] = None
            beat_kinds[kind]["reliable"] = False
    mirror_rates, _skipped = versus_half_rates(mirror_games)
    block = {"legal_blocker_opportunities": 0, "assigned": 0, "passed": 0, "other": 0, "unrecorded": 0}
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
        "schema_version": SCHEMA_VERSION,
        "games": len(games),
        "model_games": len(model_games),
        "normal": sum(row["reason"] == "normal" for row in games),
        "improvement": improvement,
        "lines": line_stats,
        "beats_v2": {"kinds": beat_kinds},
        "mirror": mirror_rates,
        "block": block,
        "latency": {"bc": bc_infer, "ppo": ppo_infer, "bc_e2e": bc_e2e, "ppo_e2e": ppo_e2e},
        "rss_mb": round(peak / 1024, 1),
        "opening_conflicts": opening_conflicts(games),
        "missing_endpoints": missing,
        "answers": {},
    }
    result["answers"] = answers_from(improvement, line_stats, result["beats_v2"])
    public = json.loads(json.dumps(result, default=str))
    for kind in public["improvement"]:
        public["improvement"][kind].pop("bc_rates", None)
        public["improvement"][kind].pop("ppo_rates", None)
    for name in public["lines"]:
        public["lines"][name].pop("bc_rates", None)
        public["lines"][name].pop("ppo_rates", None)
    (ROUND / "eval.json").write_text(json.dumps(public, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    write_report(probe, result, training_summary())
    print("eval complete", wall_min, flush=True)


def versus_half_rates(mirror_games):
    from eval_phase2_strength import complete_seed_rates, versus_half
    rates, skipped = complete_seed_rates(mirror_games, 4)
    return versus_half(rates), skipped


if __name__ == "__main__":
    main()

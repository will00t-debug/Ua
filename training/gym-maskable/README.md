# 白劍 Gymnasium / MaskablePPO 可行性（第一輪）

這一輪只檢查現有 JavaScript Universal V2 引擎能不能接上 Gymnasium 與 sb3-contrib 的 MaskablePPO。沒有正式訓練、沒有自我對戰長跑、沒有改規則、沒有改官方白劍 v2 或 Hard Search 2、沒有覆蓋歷史權重。

學習器固定使用白劍 50 張鏡像對局。它可以選任何合法動作，不經過 Hard cap 7，也不把 v2 的 blend 分數當成策略輸出。

## 安裝

引擎留在 Node。Python 只負責環境與（未來的）MaskablePPO。虛擬環境不要提交。

```bash
python3 -m venv .venv
.venv/bin/pip install torch==2.15.0 --index-url https://download.pytorch.org/whl/cpu
.venv/bin/pip install -r training/gym-maskable/requirements.txt
node --test tests/gym-maskable-feasibility.test.mjs
.venv/bin/python training/gym-maskable/python/test_env.py
```

本輪實測版本：gymnasium 1.4.0、numpy 2.5.5、torch 2.15.0+cpu、sb3-contrib 2.9.2、stable-baselines3 2.9.2。Node 22。

## 與舊白劍網路的差異

| | 舊網路 `training/white-sword-nn` | 這一輪 |
| --- | --- | --- |
| 動作編號 | 當下合法清單裡的第幾個 | 固定 `Discrete(3695)`，編號意義跨步穩定 |
| 策略 | 對當步候選做 softmax | MaskablePPO 的動作遮罩 |
| 手牌 | 張數（相同卡名分不開） | 最多 16 格，逐張 id 與公開特徵 |
| 類別 | type / mode / pending 做雜湊分桶 | 名冊 one-hot，不認識就故障 |
| 棋盤 | 占用、橫置、BP、突襲層數、產生量、id | 另加顏色、關鍵字、限制、突襲疊、公開 BP |
| 公開區 | 對手場外常常只有張數 | 雙方場外、除外、公開生命的 id 計數 |
| 先手 | 沒有獨立欄位 | `me_is_first` 與「是不是回合玩家」分開 |
| 生命指定 | 多半只留第一個索引 | 7 張以內的非空子集，用位元遮罩 |
| 歷史 | 8 步，卡名只分已知或未知 | 8 步，type、mode、公開 id |
| 看過的牌頂 | 舊狀態向量沒有那張牌 | 決策者的視窗格有那張牌 |
| 獎勵 | 各輪實驗自訂 | 這一輪只有終局 +1 / -1 |

舊的 `encode.mjs`、`net.mjs`、`ppo.mjs` 與權重檔都沒改。凍結的 A 與第 616 號 PR 的 B 仍用舊編碼器選動作。

## 可沿用的現有程式

- 對局：`newComparedMatch`、`matchRules('official')`、`getDeck('white-sword')`
- 規則：`legalUniversalActions`、`dispatchUniversalAction`（不在 Python 重寫）
- 公開視野：`universalPublicView`、`universalPrivateChoices`、`observeActor`
- 循環與上限：`noteProgress`、`LOOP_LIMIT`、`MAX_STEPS`（600）
- 歷史對手：`loadNet`、`scoreActions`、`greedyIndex`、`encodeDecision`、`loadOfficialV2`、`chooseWhiteSwordAction`
- 權重只讀：`training/white-sword-nn/weights/round2/a-frozen.json`、`training/white-sword-nn/weights/round6/line-2/actor-after-96.json`、`training/white-sword-ai/weights/v2-capped.json`

## 程序怎麼留著

每一局一個 Node 程序，從 reset 活到 close。一步一殺的做法只拿來量，不進環境。

| 接法 | 實測 |
| --- | --- |
| 常駐 stdio，4 byte 長度加 JSON | ping 0.11 ms。20 個學習器步，牆鐘 120 ms，其中引擎 108 ms |
| 常駐 TCP，同一幀 | ping 0.06 ms。與 stdio 的差距在這次雜訊裡 |
| 每步新開程序 | 8 次 ping 共 9.7 s，約 1.2 s 一次 |

選常駐 stdio。TCP 沒有更快到值得管埠；程序重開比一步的引擎計算慢約兩個數量級。完整一局裡，JSON 與管道約 30 ms，引擎約 220 ms。

## 觀察

`float32`，長度 **4094**。座標以當下決策者為「我」。決策者是 `pending.player`，沒有 pending 才是回合玩家。

- 全域：階段（含起手 `setup`）、我是不是先手、我是不是回合玩家、回合、雙方 AP、能量、生命、手牌與牌庫張數、場外與除外張數、戰鬥與 pending。
- 棋盤：雙方前排 4 與能量 4，共 16 格。占用、橫置、卡牌 id、印刷特徵、公開 BP、產生量、限制、最多 3 層突襲與 3 層下層。
- 手牌與記憶：自己的手牌逐張；雙方場外、除外、公開生命的 id 計數；自己看過的最多 8 張；公開歷史 8 步。

不放進向量的東西：對手暗手、未翻生命、牌庫順序、RNG 種子、任何 UID。終局的勝者只出現在 `info`，不在向量裡。

能量線的「當前 BP」沒有出現在引擎的公開視圖，`bp()` 也沒有匯出。前排用引擎已經算好的 BP。能量線這一格改放印刷 BP，並用一個旗標標明它不是公開的當前值。這是未解的缺口，不是把兩張不同的牌悄悄收成同一個數。超過手牌 16、場外 24、除外 16、視窗 8、層數 3、順序項 8，環境直接故障，不刪牌。

## 動作

`Discrete(3695)`。編號是「哪一張手牌、哪一格、哪一個生命子集」，不是「合法陣列的第 i 個」。

| 族 | 寬度 | 意義 |
| --- | --- | --- |
| nullary | 20 | 結束階段、額外抽、調度、各種跳過 |
| hand | 80 | 手牌上限、棄牌、事件、突襲離場支付 |
| board | 128 | 攻擊、阻擋、移線、退場、橫置、觸發 |
| activate | 16 | `restTwoMove` |
| play | 256 | 手牌 × 線 × 格 × 是否取代 |
| playOutside | 384 | 從場外打出。這副牌的樣本沒打出，編號留著 |
| move / step | 32 / 32 | 能量到前排、前排到能量 |
| raid | 2048 | 手牌 × 基礎格 × 目的格 × 取代 |
| snipe | 64 | 這副牌的樣本沒有狙擊 |
| color / triggerRaid | 256 / 128 | 顏色觸發、生命突襲觸發 |
| lineSlot | 16 | 移線之後的落點 |
| window | 24 | 看過的牌，依原本視窗位置 |
| outside | 24 | 回收場外 |
| life | 127 | 7 張生命的非空子集 |
| selfFront / ap | 4 / 8 | 自己前排空格、AP 卡 |
| order | 40 | 生命、階段、退場、移動效果的順序項 |
| getDeploy | 8 | 觸發的 getDeploy。樣本未出現 |

每一步把全部合法動作編成編號。編不出來是 `unmapped-action`。兩個不同的合法動作編成同一個編號是 `action-collision`。遮罩為 1 的編號恰好對回一個合法動作。遮罩為 0 的編號不會被執行，也沒有替代動作。非終局而沒有合法動作是故障，不是獲勝。

種子 194110–194115、先手 0 與 1 的覆蓋對局裡，實際出現並成功來回編碼的包括：play（含滿線取代）、move、attack、raid、event、activate、block、各種 trigger（含生命突襲與顏色）、attack life（含傷害 2）、手牌上限、調度、移線與落點、rest two、self front、retire、rest lock、AP 回復、牌頂過濾與排序、突襲離場支付。跨回合的阻擋、觸發與 pending 由 `pending.player` 決策，測試裡與原始引擎的局面摘要一致。

這副牌的樣本沒有打出 step、狙擊、從場外打出、兩張一組的棄牌門。前三項有保留編號。兩張一組的棄牌門會故障並寫明，不把兩張牌壓成一個索引。

## 環境

`UnionArenaSingleDeckEnv`：`reset`、`step`、`observation_space`、`action_space`、`action_masks`、`_advance_until_agent_turn`。

學習器的座位預設是 0，可以改成 1。先手每局可隨機，也可以在 `options` 裡單獨指定。座位與先手不是同一個旋鈕。決策者是對手時，具名策略在 Node 裡一直走到學習器再次決策或正常終局。Python callable 則每步收到該決策者自己的視圖。

終局分開記：

| 原因 | terminated | truncated | 獎勵 |
| --- | --- | --- | --- |
| 正常勝敗 | 是 | 否 | 學習器勝 +1，負 -1 |
| 步數上限、重複局面 | 否 | 是 | 0 |
| 引擎錯誤、逾時、非法動作 | 否 | 是 | 0，而且 `info["fault"]` |

執行失敗不會被記成勝敗，也不會改走別的動作。這一輪沒有塑形獎勵。

## 對手（只設計，不開訓）

具名策略都走同一個合法動作介面，選到清單外就是故障：

- `random`：環境自己的亂數，不用對局種子。
- `rule`：在合法編號裡排優先序。這不是強度宣稱。
- `official-v2`：現有的 blend 選擇器，只讀 v2 權重。Hard cap 只留在這個對手裡。
- `frozen-a`：第二輪凍結的模仿起點，舊編碼器、貪心。
- `ppo-b`：第 616 號 PR 裡贏過 A 的那個 actor，舊編碼器、貪心。

測試對每個具名策略只走一步，確認它選到的動作在合法清單裡。沒有用它們跑訓練。以後的快照是再加一個只讀檔名，不覆蓋 A 或 B。

暖機與對手池只留比例，沒有執行：規則 60%、歷史凍結 30%、最新凍結快照 10%。

## 測試

新種子從 194100 起。先前研究用過的區段沒有拿來當這一輪的正式種子。

`node --test tests/gym-maskable-feasibility.test.mjs` 檢查：同一種子與同一動作序列跟原始引擎的局面摘要一致、先手與座位可分開設、pending 決策者可以不是回合玩家、合法動作雙向可逆、對手暗牌與生命順序不會改變向量、非法編號不改局面、兩局狀態與亂數流獨立。

`python training/gym-maskable/python/test_env.py` 檢查橋、遮罩形狀、兩進程獨立、callable 對手看到的是另一個座位，以及 MaskablePPO 的 `predict` 能讀遮罩並選到合法編號。沒有呼叫 `learn()`。

## 並行速度

機器是 4 核。沒有開 16 個環境。學習器步是 Gym 的一步（含對手把回合走回來）。

| 環境數 | 學習器步/秒 | 引擎決策/秒 | RSS | 備註 |
| --- | --- | --- | --- | --- |
| 1 | 214 | 438 | 387 MB | 完整一局約 0.25 s，約 4 局/秒 |
| 2 | 226 | 467 | 731 MB | |
| 4 | 310 | 644 | 1.38 GB | 相對 1 個環境約 1.45 倍，不是 4 倍 |

一個學習器步的引擎時間約 5.5 ms，JSON 與管道約 0.8 ms。16 個環境若每個 Node 約 330 MB，記憶體大約 5–6 GB，這台機器放得下，但 4 核沒有線性加速，所以 16 路的速度還沒有被量到。以量到的 4 環境、每秒 310 個學習器步估計，32,768 步的收集大約 **106 秒**，還沒有算 PPO 更新。

## 下一輪怎麼比（還沒跑）

候選超參數，不是已經證明的最佳值：學習率 1e-4、gamma 0.995、16 環境、`n_steps` 2048、batch 1024、每 50,000 步凍結一次。評估時不改權重。以後的強度比較用凍結模型、新種子、先後手成對、種子層級的信賴區間。

- A：從零開始，只有終局 +1 / -1。
- B：先跟規則機器人，加一點很小的塑形，再改回只有終局獎勵。
- C：先模仿官方 v2，再 MaskablePPO。

以這一輪的 4 環境速度粗算，50,000 步的環境時間約 3 分鐘，500,000 步約 27 分鐘，都還沒有加上梯度更新。16 環境若在更多核心上接近線性，環境時間會再降，但這一輪不能把那個數字當成已經量到。

## 還沒解開的風險

- 能量線當前 BP 沒有從引擎公開出來。
- 同時生效的順序項只以格子區分，鍵裡的 UID 不會進向量。
- 這副牌沒有打出的動作族（step、狙擊、從場外打出、雙張棄牌）還沒有在實局裡走完。
- 4 核上 1 到 4 個環境只加速約 1.45 倍。16 環境的吞吐要在訓練機上再量。
- 固定離散空間是為這副 13 種卡、這組 pending 留的。別的作品打出未登錄的動作會故障，不會被悄悄吃掉。
- 上一輪 PPO 對凍結 A 的 54.5% 仍然只說明那個凍結候選贏過 A，沒有說明它會穩定變強，也沒有贏過官方 v2。

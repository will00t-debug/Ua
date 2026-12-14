# 白劍 AI 試打室

[下載單檔試打版](white-sword-lab.html?raw=1) · [逐局紀錄](results/games.jsonl) · [統計摘要](results/summary.json) · [攻防測試](results/v2-tactics-summary.json)

**主要結果**　兩版分別對白劍 v2 打 256 場，起始版勝率 60.9%，續訓版 64.5%，續訓版多贏 9 場（按未四捨五入的勝率計算，增加 3.52 個百分點）。這批資料還無法確認續訓版比起始版強。

想試新功能，可以在「新對局」選續訓版，開啟「實驗攻防推演」，再看「復盤 → 對白劍 v2 → 案例 1」。

這個分支從 [白劍研究版 a95daba](https://github.com/will00t-debug/Ua/tree/a95daba0a517969d7a396b7098991767d17f3053) 接續開發。這一輪沿用兩份現有 MaskablePPO 權重，新增瀏覽器推論、攻防推演、試打介面與比較工具。範圍限於雙方都用 13 種共 50 張的白劍牌組，沒有修改正式站、引擎或牌組。

## 開一局

下載 `white-sword-lab.html`，用支援 JavaScript 的新版瀏覽器開啟。若看到原始碼，可在 GitHub 檔案頁選 **Download raw file**，再開啟下載的檔案。無須安裝 Python、啟動伺服器或輸入 API 金鑰。重新整理會清掉當局進度。

- **自己打**　你在下方。點手牌或場上的角色可看效果，點操作清單選擇出牌及位置。「看 AI 建議」會列出兩版的首選。使用 v2 當對手時，還會顯示它的首選。
- **看懂不同選擇**　預設牌序 80、下方先手、上方用續訓版、推演關閉。按「AI 代打一步」直到第 5 回合、紀錄顯示 30 步，再看建議。起始版會選日番谷突襲，續訓版會選更木劍八。可以退回這一步改打法，或用相同牌序重開。最多保留 20 次選擇。
- **看兩個 AI 打**　在「新對局」選觀看模式，分別指定上下方 AI、先手及牌序。按「開始播放」或「前進一步」。攻防推演只套用在選定的 PPO 座位。白劍 v2 保持其搜尋與權重混合策略。
- **練最後一張生命**　按「復盤」，先選擋或不擋，再看兩條路的結果。「同版對戰 → 案例 1」的第 9 回合擋下來後，第 11 回合還有第二個關鍵選擇。從開局重播會取代當前練習局。

![同一局面的兩個突襲選擇](practice.png)

## 兩版模型對同一個白劍 v2

| 被測 AI | 勝場／總場 | 勝率 | 先手勝場／128 | 後手勝場／128 |
|---|---:|---:|---:|---:|
| 起始版 retrain-1 | 156／256 | 60.9% | 71 | 85 |
| 續訓版 continue-2 | 165／256 | 64.5% | 78 | 87 |
| 白劍 v2 自我對戰（流程檢查） | 128／256 | 50.0% | 64 | 64 |

對手固定為研究環境中的 `official-v2`（`v2-capped.json`）。勝率代表這個對手、這個版本的引擎和這副牌組下的表現。正式對照採用原始 PyTorch 權重，關閉額外的攻防推演。沒有把對真人、其他牌組或正式站其他難度的表現混入統計。

**勝率差 +3.52 個百分點**，95% 信賴區間為 -3.94 至 +10.97 個百分點，雙尾 p = 0.3495。依預先訂定的標準，判定為「未定」。

把相同牌序、座位和先手的結果一一對齊，兩版都贏 114 次、都輸 49 次，只有續訓版贏 51 次，只有起始版贏 42 次。再按牌序加總，續訓版在 27 組領先，16 組平手，21 組落後。

依照[原先鎖定的比較計畫](../runs/phase2-c1-continue2-v2/lock.json)，使用 1,410,000 至 1,410,063 共 64 個牌序。每個牌序都讓同一版模型坐兩個座位、各打先手及後手。以每個牌序的四局平均勝率為單位，計算「續訓版減起始版」的配對差異。判定進步需同時符合平均差為正、雙尾 95% 信賴區間下界大於零，以及雙尾 p 值小於 0.05。四局共用一個牌序，統計樣本數是 64。

兩版各 256 場，另有 256 場白劍 v2 自我對戰檢查座位與重現性。這 256 場不列入兩版勝率。12 場預跑用來核對舊紀錄，也不計入 768 場。保留原研究的結果檔和判定，這次比較另存於本目錄。

[完整執行紀錄](results/timing.json) 顯示，9 個工作程序在 12.2 分鐘內完成 768 場。所有對局正常結束，256 組對照的開局相符，128 組 v2 自我對戰的勝負、步數及終局也相符。

**為什麼完整重跑**　第一次執行中斷，留存 737 場。環境恢復後，部分逐步紀錄不同，因此從頭用同一套鎖定條件重跑。上表只計入一次連續完成的 768 場。[前後比對](overlap/comparison.json) 顯示相同設定的 737 場中有 736 場勝負一致，734 場步數一致，642 場逐步決策雜湊完全一致。其中 1 場翻轉了勝負，兩次資料不合併。

## 攻防推演有幫助嗎？

[推演程式](tactics.mjs) 會列舉現有前線的攻擊順序、能擋的角色與放行選項，計入強制阻擋、BP、衝擊和衝擊無效。它假設防守方會選傷害較低的阻擋方式，判斷何時該保留阻擋者或繼續進攻。只在引擎允許的操作中選擇。後續生命觸發、臨時加成和新角色都可能改變結果，因此預設關閉。

續訓版對白劍 v2 時，開啟推演後從 82 勝（64.1%）提高到 86 勝（67.2%）。**4 組從輸變贏，0 組從贏變輸，124 組勝負不變。** 這 4 次都與阻擋有關，分散在 4 個不同牌序。其餘 28 個牌序的淨勝場不變。以非平手牌序做探索性雙尾符號檢定，p = 0.125，尚不足以證明有穩定提升。

**復盤推薦**　選「對白劍 v2 → 案例 1」看第 13 回合。此時還有 2 張生命，對手先以 4000 BP、無衝擊的攻擊打向我方。原模型放行，下一次有衝擊的攻擊耗盡最後一張生命。推演版先用前線第 4 格的卯之花烈阻擋，這回合結束時仍有 1 張生命。這是牌序 2850010 的實際結果，不能推廣成每次都要擋。

同一組比較共用牌序、座位、先手和對手。只有第一次推演改變選擇時才複製局面並分別打完，前面完全相同的動作只需執行一次。下表每一列都用不同牌序或不同對手，請分開看。

| 受測模型與對手 | 比較組數 | 推演關閉時勝場 | 推演開啟時勝場 | 改變操作的組數 | 敗轉勝／勝轉敗 |
|---|---:|---:|---:|---:|---:|
| 起始版對起始版 | 64 | 32 | 34 | 20 | 2／0 |
| 續訓版對續訓版 | 64 | 32 | 33 | 17 | 1／0 |
| 續訓版對白劍 v2 | 128 | 82 | 86 | 21 | 4／0 |

前兩列使用 2,820,000 至 2,820,015 共 16 個牌序，每組兩邊都用同一份模型。第三列使用 2,850,000 至 2,850,031 共 32 個獨立牌序，對手換成白劍 v2。這些是額外的瀏覽器版實驗，未用於調整模型權重，也不計入主要比較。

[同版對戰紀錄](tactics.jsonl) · [同版對戰的三個翻盤案例](cases.json) · [對白劍 v2 的紀錄](results/v2-tactics.jsonl) · [對白劍 v2 的四個翻盤案例](v2-cases.json)

## 可信度與限制

- 兩份模型都只匯出決策層。`actor.mjs` 接受編碼後可見的局面及合法候選操作。對手手牌、未翻開的生命和牌庫順序不交給網路。v2 搜尋會以不帶觸發的替代牌處理未知位置，額外的查詢資料不加入 50 張實際牌組。
- 以 6 場共 884 次有多個合法選項的決策核對原始分數。兩個執行環境各有 882 次選到完全相同的操作，其餘 2 次選了同卡號的另一張，分數差低於 0.00001。[初次紀錄](parity.json) 的兩次差異都是登場，[再次核對](results/portable-parity.json) 則是登場和棄牌各一次。動作類型、目標及位置等參數都相同。保留實體牌的差別，沒有把它們列為完全一致。
- [12 場預跑重播](results/probe-replay.jsonl) 另核對了白劍 v2 對手與精簡牌組。預跑中 563 次有多個選項的 PPO 決策與原模型完全一致，12 場的勝負、步數、終局及逐步雜湊均相符。浮點運算會因環境而有細微差異，換平台後未必能逐步重現所有牌局。
- [獨立統計核對](results/crosscheck.json) 用 SciPy 重新對 64 組平均數做配對 t 檢定，檢查雙尾 p 值、信賴區間、先後手勝場和紀錄檔雜湊。
- 離線頁面在 Chromium 檢查 320 至 1360 像素寬度、看建議、退一步、同牌序重開、七個案例、v2 選項、暫停及逐步播放。另實際跑完一局 148 步的人機對戰和兩局案例重播（217 步、192 步），沒有外部 HTTP 請求。尚未在每款實體手機上驗證。

## 重現方式

以下指令從這個分支的專案根目錄執行。只使用離線試打檔的人可略過。

### 網頁與測試

```bash
LAB=training/gym-maskable/white-sword-lab
npm ci
node --test "$LAB"/*.test.mjs
node "$LAB/build.mjs" ./white-sword-lab.html
python3 -m pip install playwright
python3 -m playwright install chromium
python3 "$LAB/browser_smoke.py" ./white-sword-lab.html
```

封裝使用 Node.js 22、esbuild 0.25.11。可將 `CHROMIUM_BIN` 設成現有 Chromium 執行檔。如果要重新匯出資料，先確認引擎與權重版本，再執行 `export_pack.mjs`、`export_reference.mjs` 及 `export_weights.py`，最後重新封裝。

### 模型對照與重播

實測使用 Linux、Node.js 22.24.0、Python 3.12.16、PyTorch 2.15.0 CPU、Gymnasium 1.4.0、SB3 和 sb3-contrib 2.9.2、NumPy 2.3.5。下方列出這輪實測版本，保留專案原本的依賴檔。完整對戰需要足夠的 CPU 和記憶體，預跑估時超過原計畫上限時程式會停止。

```bash
GYM=training/gym-maskable
LAB="$GYM/white-sword-lab"
python3 -m venv .venv
source .venv/bin/activate
python3 -m pip install torch==2.15.0 --index-url https://download.pytorch.org/whl/cpu
python3 -m pip install gymnasium==1.4.0 numpy==2.3.5 stable-baselines3==2.9.2 sb3-contrib==2.9.2 scipy
export OMP_NUM_THREADS=1 MKL_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1
python3 "$GYM/python/test_paired_white_sword.py"
python3 "$GYM/python/verify_paired_white_sword.py" "$LAB/results"
python3 "$LAB/crosscheck.py"
node "$LAB/parity.mjs" 6
node "$LAB/check-reference.mjs"
python3 "$LAB/compare-prefix.py"
```

完整重跑時，請用尚不存在的目錄。程式不覆蓋既有結果。

```bash
OUT=./white-sword-run
python3 "$GYM/python/paired_white_sword.py" "$OUT" --workers 9
python3 "$GYM/python/verify_paired_white_sword.py" "$OUT" > "$OUT/summary.json"
python3 "$LAB/crosscheck.py" "$OUT"
node "$LAB/check-reference.mjs" "$OUT/probe.jsonl"
node "$LAB/compare-tactics.mjs" > "$OUT/tactics.jsonl"
node "$LAB/compare-v2-tactics.mjs" > "$OUT/v2-tactics.jsonl"
node "$LAB/verify-v2-tactics.mjs" "$OUT/v2-tactics.jsonl"
```

要重新產生復盤資料，可在確認對局紀錄完整後執行 `node "$LAB/make-cases.mjs"` 和 `node "$LAB/make-cases.mjs" --v2`。這兩個指令分別讀取本分支的兩組推演紀錄，會在原位置更新案例檔。

每筆主比較紀錄的 `seat` 是被測模型座位，`first` 是先手座位，兩者皆以 0 代表下方、1 代表上方。`winner` 是獲勝座位。`opening`、`actions`、`final` 分別是初次決策前的狀態、逐步決策和終局的 SHA-256 摘要，可用來排查重播差異。`seconds` 為該局耗時。

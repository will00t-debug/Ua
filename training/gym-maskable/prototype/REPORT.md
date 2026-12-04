# retrain-1 獨立對戰原型

這是凍結的 retrain-1／32768 在研究引擎上的執行相容性。沒有重訓，沒有量化，沒有改策略，沒有重跑棋力驗收，也沒有啟動 PPO 或搜尋。正式 v2 仍是原來的權重。#660 維持未定，#663 維持通過，驗收程式仍是 `dd4260a232a6b6fcd8557e27b6b34a7312680c00`。

## 權重

`training/gym-maskable/runs/phase2-c1-retrain/retrain-1/step-32768.zip`

SHA256 `ece197971e3226d2e94d77c4eed9e437f4dac1e51f44d73576b9591886a81af1`

載入方式仍是 MaskablePPO、CPU、eval。這個 zip 只當作對照。模擬器走另一條路。

## 模擬器怎麼跑

執行環境是 ONNX Runtime 1.19.2、CPUExecutionProvider。圖是 ONNX opset 17，708,723 bytes，SHA256 `5cb7b8143da31d480bed239bffe7d46ce230b8a0de10f969b365ab4abaa90c20`。`quantized` 是 false。

匯出用的是政策模組的複本。`EntityCandidatePolicy` 本身沒有改。負的 pointer 在 ONNX 的進階索引裡沒有穩定定義，所以複本裡的取用改成 clamp 之後的 gather。這只存在於匯出圖。

動態序列軸不可用。MultiheadAttention 的 reshape 會把 trace 當下的長度折成常數，換一個長度就在 `/entity_encoder/layers.0/self_attn/Reshape_4` 失敗。因此圖固定成 schema 的滿墊：384 個 entity、256 個候選。執行時 entity mask 只放行實際前綴，候選分數只留下 `candidate_count` 以內的部分，其餘丟棄。非法 logit 仍是 -1e8，決定性動作仍是 argmax。

對戰頁的程序只載入這張圖，不載入 PyTorch。

## 同一觀察的對照

種子 80，白劍，official-v2 把局面往前帶，學習者的每個決定都把同一份 observation、同一張合法遮罩交給 PyTorch 與 ONNX。observation 裡已經是該座位看得到的牌與可見歷史。共 50 個決定。確定性動作全相同。

| 情境 | 步 | 合法數 | 動作 | 合法 logit 絕對差 | 機率絕對差 |
| --- | --- | --- | --- | --- | --- |
| 開局保留或重抽 | 0 | 2 | 2 | 4.77e-7 | 0 |
| 攻擊，兩個合法行動 | 18 | 2 | 220 | 4.77e-7 | 2.33e-10 |
| 阻擋 | 20 | 2 | 236 | 1.19e-6 | 1.79e-7 |
| 生命觸發 | 21 | 2 | 9 | 2.38e-7 | 1.49e-8 |

50 步裡合法 logit 最大絕對差 6.437e-6，機率 4.77e-7，value 2.98e-7。最大的一筆在種子 80 第 37 步，主要階段，6 個合法行動，兩邊都選 520。observation 與遮罩在 `cases/worst-logit-gap.npz`。沒有動作分歧，所以沒有 mismatch 案例。

差距來自 ONNX Runtime 的 CPU kernel 與 PyTorch 在這張滿墊圖上的浮點結果。PyTorch 的 `score_observation` 只把實際張數送進 encoder。兩邊都遮住 padding。這不是規則不同，也沒有用規則把結果改成一樣。測試把 1e-4 當成回歸上限；這次量到的是 6.4e-6。動作只要有一個不同就失敗。

## 白劍入口

```
python3 training/gym-maskable/python/retrain1_prototype_server.py
```

瀏覽器開 `http://127.0.0.1:8765`。可以自己對 retrain-1，也可以旁觀 retrain-1 對 official-v2。模型座位與先手可選。這一頁不取代 `dist/`。

種子 80、模型坐 0、先手坐 0，程序只載入 ONNX。載入 44.438 ms。接著的 6 次模型推論，最近一步 3.168 ms，中位數 3.367 ms。Python 行程峰值駐留 75.8 MB，引擎 node 行程峰值駐留 343.0 MB。圖檔 708,723 bytes。數字寫在 `metrics.json`。同一組種子在瀏覽器裡再走一次，載入 26.266 ms，6 步的中位數 3.083 ms，Python 78.6 MB，引擎 349.6 MB。相容性對照那 50 步的單步最大是 20.213 ms，載入 32.038 ms，那是另一個已載過圖的程序。

## 模型看得到什麼

模型只在輪到它的座位時被呼叫，而且只用引擎為那個座位編成的 observation 與合法遮罩。編碼若發現對手手牌會以 `hidden-hand-leak` 停下。頁面的桌子是另一個座位的公開視圖：模型的手牌是 null，自己的手牌看得到。HTTP 回應沒有 observation、遮罩或 uid。按鈕文字只用公開牌名、種類、路線與格子。

故障寫進 `prototype/faults.jsonl`，頁面上會顯示原因。連續自動行動以 32 步為一段，還沒結束就暫停，要按繼續才往下。這不是故障。

## 這份結果不表示什麼

通過的是這張未量化的圖，在這次研究引擎上，與凍結的 retrain-1 選出相同的決定性動作。它不是新的棋力驗收，不表示穩定，也不表示打過 official-v2。那些結論停在原來的報告。

# retrain-1 完整對局試玩

這八局用頁面的 HTTP 介面自動打完。不是真人坐在棋盤前操作。
只檢查對局能不能走完、按鈕能不能辨識、手牌有沒有漏。不計算棋力，也不宣告變強。

## 執行前核對

- 程式 SHA：`38855ee5e7bc20f364b858db8766dd4bae4d9639`
- 權重 SHA256：`ece197971e3226d2e94d77c4eed9e437f4dac1e51f44d73576b9591886a81af1`
- ONNX SHA256：`5cb7b8143da31d480bed239bffe7d46ce230b8a0de10f969b365ab4abaa90c20`（708723 bytes）
- manifest SHA256：`72192bc802d3f9206e21e0e042aa067077720f14b01f778ab0575c3f39e71f07`，與 ONNX、凍結權重一致，quantized 是 false
- #660 仍是未定，#663 仍是通過，驗收程式 `dd4260a232a6b6fcd8557e27b6b34a7312680c00`
- 開始時間：2026-12-04 10:58:12 台北時間

## 八個案例

種子 80–87 對上人機或旁觀、模型座位 0 或 1、先手座位 0 或 1。每一格只打一局。

| 種子 | 方式 | 模型座位 | 先手 | 終局 | 原因 | 勝者座位 | 步數 | 頁面按鈕 | 操作問題 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 80 | 人機 | 0 | 0 | 沒有正常終局 | normal | 0 | 94 | 開局 1、阻擋 7、生命 6、效果 1 | 同一組選項文字重複：chooseHandLimit 更木 剣八、chooseHandLimit 野晒、chooseHandLimit 卍解、chooseHandLimit 藍染 惣右介、chooseHandLimit 藍染 惣右介、chooseHandLimit 日番谷 冬獅郎、chooseHandLimit 更木 剣八、chooseHandLimit 藍染 惣右介、chooseHandLimit 日番谷 冬獅郎；同一組選項文字重複：chooseHandLimit 野晒、chooseHandLimit 卍解、chooseHandLimit 藍染 惣右介、chooseHandLimit 藍染 惣右介、chooseHandLimit 日番谷 冬獅郎、chooseHandLimit 更木 剣八、chooseHandLimit 藍染 惣右介、chooseHandLimit 日番谷 冬獅郎、chooseHandLimit 更木 剣八；同一組選項文字重複：chooseHandLimit 卍解、chooseHandLimit 藍染 惣右介、chooseHandLimit 藍染 惣右介、chooseHandLimit 日番谷 冬獅郎、chooseHandLimit 更木 剣八、chooseHandLimit 藍染 惣右介、chooseHandLimit 日番谷 冬獅郎、chooseHandLimit 更木 剣八、chooseHandLimit 日番谷 冬獅郎；按鈕只顯示內部動作名稱：chooseDiscardGate；同一組選項文字重複：chooseDiscardGate、chooseDiscardGate 藍染 惣右介、chooseDiscardGate 藍染 惣右介、chooseDiscardGate 日番谷 冬獅郎、chooseDiscardGate 更木 剣八、chooseDiscardGate 藍染 惣右介、chooseDiscardGate 日番谷 冬獅郎、chooseDiscardGate 更木 剣八、chooseDiscardGate 日番谷 冬獅郎；同一組選項文字重複：下一階段、打出 日番谷 冬獅郎 能量區 第2格、打出 日番谷 冬獅郎 能量區 第3格、打出 日番谷 冬獅郎 能量區 第4格、打出 日番谷 冬獅郎 前線 第1格、打出 日番谷 冬獅郎 前線 第2格、打出 日番谷 冬獅郎 前線 第3格、打出 日番谷 冬獅郎 前線 第4格、打出 更木 剣八 能量區 第2格、打出 更木 剣八 能量區 第3格、打出 更木 剣八 能量區 第4格、打出 更木 剣八 前線 第1格、打出 更木 剣八 前線 第2格、打出 更木 剣八 前線 第3格、打出 更木 剣八 前線 第4格、打出 日番谷 冬獅郎 能量區 第2格、打出 日番谷 冬獅郎 能量區 第3格、打出 日番谷 冬獅郎 能量區 第4格、打出 日番谷 冬獅郎 前線 第1格、打出 日番谷 冬獅郎 前線 第2格、打出 日番谷 冬獅郎 前線 第3格、打出 日番谷 冬獅郎 前線 第4格、打出 日番谷 冬獅郎 能量區 第2格、打出 日番谷 冬獅郎 能量區 第3格、打出 日番谷 冬獅郎 能量區 第4格、打出 日番谷 冬獅郎 前線 第1格、打出 日番谷 冬獅郎 前線 第2格、打出 日番谷 冬獅郎 前線 第3格、打出 日番谷 冬獅郎 前線 第4格；同一組選項文字重複：下一階段、打出 更木 剣八 能量區 第3格、打出 更木 剣八 能量區 第4格、打出 更木 剣八 前線 第1格、打出 更木 剣八 前線 第2格、打出 更木 剣八 前線 第3格、打出 更木 剣八 前線 第4格、打出 日番谷 冬獅郎 能量區 第3格、打出 日番谷 冬獅郎 能量區 第4格、打出 日番谷 冬獅郎 前線 第1格、打出 日番谷 冬獅郎 前線 第2格、打出 日番谷 冬獅郎 前線 第3格、打出 日番谷 冬獅郎 前線 第4格、打出 日番谷 冬獅郎 能量區 第3格、打出 日番谷 冬獅郎 能量區 第4格、打出 日番谷 冬獅郎 前線 第1格、打出 日番谷 冬獅郎 前線 第2格、打出 日番谷 冬獅郎 前線 第3格、打出 日番谷 冬獅郎 前線 第4格；頁面回應含有內部 UID |

## 按鈕與連點

人機局在開局、攻擊、阻擋、生命觸發、效果選擇第一次出現時各送出兩次相同請求。旁觀局對第一次「繼續」做同樣的事。
預期一次成功、一次被拒，操作紀錄只增加那一次。請求結束後，若仍輪到操作者，回應裡要有下一批按鈕。

- 種子 80：「保留這手牌」[200, 409]；「不阻擋」[200, 409]；「不使用觸發」[200, 409]；「chooseDiscardGate」[200, 409]

## 資訊邊界

每一步的頁面回應都檢查：模型座位手牌是空的不公開、沒有觀察與遮罩、沒有 uid 欄位、沒有內部 UID、操作紀錄也不含內部 UID。
人機局的操作座位仍看得到自己的手牌。

## 排序快照

完整對局以外，另跑既有的合法排序快照。
這一輪只重測部分案例，排序快照沿用上一份。

## 故障與修補

下面是這一輪先留下的失敗。修補後只重測受影響的種子，這些紀錄保留。
- 種子 80 人機：同一組選項文字重複：chooseHandLimit 更木 剣八、chooseHandLimit 野晒、chooseHandLimit 卍解、chooseHandLimit 藍染 惣右介、chooseHandLimit 藍染 惣右介、chooseHandLimit 日番谷 冬獅郎、chooseHandLimit 更木 剣八、chooseHandLimit 藍染 惣右介、chooseHandLimit 日番谷 冬獅郎; 同一組選項文字重複：chooseHandLimit 野晒、chooseHandLimit 卍解、chooseHandLimit 藍染 惣右介、chooseHandLimit 藍染 惣右介、chooseHandLimit 日番谷 冬獅郎、chooseHandLimit 更木 剣八、chooseHandLimit 藍染 惣右介、chooseHandLimit 日番谷 冬獅郎、chooseHandLimit 更木 剣八; 同一組選項文字重複：chooseHandLimit 卍解、chooseHandLimit 藍染 惣右介、chooseHandLimit 藍染 惣右介、chooseHandLimit 日番谷 冬獅郎、chooseHandLimit 更木 剣八、chooseHandLimit 藍染 惣右介、chooseHandLimit 日番谷 冬獅郎、chooseHandLimit 更木 剣八、chooseHandLimit 日番谷 冬獅郎; 按鈕只顯示內部動作名稱：chooseDiscardGate; 同一組選項文字重複：chooseDiscardGate、chooseDiscardGate 藍染 惣右介、chooseDiscardGate 藍染 惣右介、chooseDiscardGate 日番谷 冬獅郎、chooseDiscardGate 更木 剣八、chooseDiscardGate 藍染 惣右介、chooseDiscardGate 日番谷 冬獅郎、chooseDiscardGate 更木 剣八、chooseDiscardGate 日番谷 冬獅郎; 同一組選項文字重複：下一階段、打出 日番谷 冬獅郎 能量區 第2格、打出 日番谷 冬獅郎 能量區 第3格、打出 日番谷 冬獅郎 能量區 第4格、打出 日番谷 冬獅郎 前線 第1格、打出 日番谷 冬獅郎 前線 第2格、打出 日番谷 冬獅郎 前線 第3格、打出 日番谷 冬獅郎 前線 第4格、打出 更木 剣八 能量區 第2格、打出 更木 剣八 能量區 第3格、打出 更木 剣八 能量區 第4格、打出 更木 剣八 前線 第1格、打出 更木 剣八 前線 第2格、打出 更木 剣八 前線 第3格、打出 更木 剣八 前線 第4格、打出 日番谷 冬獅郎 能量區 第2格、打出 日番谷 冬獅郎 能量區 第3格、打出 日番谷 冬獅郎 能量區 第4格、打出 日番谷 冬獅郎 前線 第1格、打出 日番谷 冬獅郎 前線 第2格、打出 日番谷 冬獅郎 前線 第3格、打出 日番谷 冬獅郎 前線 第4格、打出 日番谷 冬獅郎 能量區 第2格、打出 日番谷 冬獅郎 能量區 第3格、打出 日番谷 冬獅郎 能量區 第4格、打出 日番谷 冬獅郎 前線 第1格、打出 日番谷 冬獅郎 前線 第2格、打出 日番谷 冬獅郎 前線 第3格、打出 日番谷 冬獅郎 前線 第4格; 同一組選項文字重複：下一階段、打出 更木 剣八 能量區 第3格、打出 更木 剣八 能量區 第4格、打出 更木 剣八 前線 第1格、打出 更木 剣八 前線 第2格、打出 更木 剣八 前線 第3格、打出 更木 剣八 前線 第4格、打出 日番谷 冬獅郎 能量區 第3格、打出 日番谷 冬獅郎 能量區 第4格、打出 日番谷 冬獅郎 前線 第1格、打出 日番谷 冬獅郎 前線 第2格、打出 日番谷 冬獅郎 前線 第3格、打出 日番谷 冬獅郎 前線 第4格、打出 日番谷 冬獅郎 能量區 第3格、打出 日番谷 冬獅郎 能量區 第4格、打出 日番谷 冬獅郎 前線 第1格、打出 日番谷 冬獅郎 前線 第2格、打出 日番谷 冬獅郎 前線 第3格、打出 日番谷 冬獅郎 前線 第4格; 頁面回應含有內部 UID

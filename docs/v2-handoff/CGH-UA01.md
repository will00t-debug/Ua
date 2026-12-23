# Code Geass 反叛的魯路修 · 日版 UA01

本批接入線上版 Universal V2，尚未部署。編輯器選「建立新牌組」→「Code Geass 反叛的魯路修」→「載入 UA01ST 預組」。搜尋「預組」或「UA01ST」可查看 18 種卡，搜尋「第一彈」或「UA01BT」可查看 100 種卡。按卡名查看繁中效果摘要、日文名、收錄資訊及日版來源。卡面用本機產生的文字索引，無原卡圖。譯名及摘要供測試，裁定請依日版官方資料。

## 登錄範圍

- 第一彈 001–100，預組另有 101–109。預組共用的 9 種卡及第一彈 28 個異圖版本均會歸回同一卡號。不同版本合併計算每卡上限。083 依日版限用 1 張。
- 主牌共 109 種。預組主牌為 40 張角色、8 張事件、2 張場域。3 張 AP 另計。整副預組按原配比匯出時保留 UA01ST 編號。
- 18 種預組卡均已接入 V2。只有具備對戰設定的卡才可進入對戰。其餘仍可查詢、組卡及儲存。測試涵蓋部分裁定，尚未逐一驗收全部官方問答。

| 顏色 | 已接入對戰／已登錄 | 待補的 CGH-1 卡號 |
|---|---:|---|
| 紫 | 30／42 | 007、013、018、020、021、023、024、025、026、028、031、032 |
| 綠 | 24／34 | 036、040、046、053、054、056、059、064、066、067 |
| 紅 | 24／33 | 070、074、077、083、084、092、094、097、098 |
| 合計 | 78／109 | 31 種 |

## 維護及驗證

- 卡表、印刷版本及預組在 `dist/cgh/`。對戰使用 `dist/universal-v2/cgh-staging-pack.mjs`，各色效果在同層的 `cgh/`。日文原名用於效果判定，編輯器顯示繁中摘要。
- 增加突襲卡時，逐一核對突襲框內外能力及 `raid-box.mjs`。普通登場與疊放突襲需要分開測試。事件必選目標應在付費前判斷。
- 聚焦測試可執行 `node --test tests/v2-cgh-catalog.test.mjs tests/v2-cgh-starter.test.mjs`，涵蓋版本合併、編輯器操作、房間隱私、預組效果及完整鏡像對局。

## 資料核對

[日版第一彈](https://www.unionarena-tcg.com/jp/products/boosters/cgh-1.php) · [日版預組](https://www.unionarena-tcg.com/jp/products/decks/cgh-1.php) · [預組張數交叉比對](https://exburst.dev/ja/ua/starter-decks/cgh) · [018 姓名勘誤](https://www.unionarena-tcg.com/jp/news/058.php) · [063 效果勘誤](https://www.unionarena-tcg.com/jp/news/010.php) · [日版禁限卡](https://www.unionarena-tcg.com/jp/rules/limited.php)

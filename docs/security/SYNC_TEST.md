# DWear-Test 同步驗收

## B.3 · 0.5.0-alpha.4 · 待使用者驗收

B.2 的 10/10 僅為前版基準。B.3 已執行 Chrome 本機模擬及 SQL 靜態檢查，尚未跑真實同步或遠端 SQL。詳見 [移轉與衝突](../DATA_MIGRATION.md)。驗收只使用人工圖、Manual 天氣與測試帳號，不匯入私人備份。

### 不使用雲端

執行 npm.cmd run preview:sync。先開 [Guest](http://127.0.0.1:4213/DWear/?guest#/wardrobe)，新增公開示範衣物及日誌，再開同一瀏覽器的 [Local mock](http://127.0.0.1:4213/DWear/)。兩者共享本機來源。Menu → Data & Storage → Review import，先取消確認沒有自動匯入，再勾選並匯入。服務關閉會失去模擬端資料。自動測試先 build，再執行 npm.cmd run test:sync 與 npm.cmd run test:management。PowerShell 入口的真實主機不可用模擬網址替代。

### DWear-Test 人工驗收

1. 使用下方 B.2 的 -SyncPreview 指令核對專案、登入普通測試 A/B。只操作該工具開出的三個視窗。所有確認的同步都會實際寫入 DWear-Test。臨時視窗不保證關閉後保留本機資料，先做完觀察再關閉。
2. 在 A1 同一視窗切至 http://127.0.0.1:4212/DWear/?guest#/wardrobe ，建立測試資料，再回到 http://127.0.0.1:4212/DWear/ 。檢查 A2 與 B 均看不到尚未匯入的 Guest。檢查預覽數量與帳號，取消一次。再匯入、暫停、重新整理並恢復。確認 A2 收到關聯，B 仍無法存取，Guest 來源仍在。以相同資料再預覽不應重複建立。模擬失敗與完整關閉重開使用本機自動測試，勿刻意破壞遠端服務。
3. 同鍵分別在 A1、A2 編輯，不先刷新 A2。進入 Resolve conflicts，比對兩方並 Decide later。刷新應保留。A1 再改後 A2 確認應重新比較。分次驗證 Keep local、Keep cloud 和僅衣物可用的 Keep both。偏好與同日紀錄不可複製為第二鍵。
4. 先在本機模擬檢查備份所有權、移轉前回復檔與還原保護。真實短效測試視窗禁用下載，勿使用個人備份。若要測試舊衣櫥，僅使用本次測試帳號人工建立的資料。
5. **未審核草案前請在此停止真實測試。** 現有 B.1 不支援墓碑恢復。若之後獲得明確授權並由使用者另行套用測試環境草案，確認三表只有新增 restore_version 欄位權限，RLS 和 Bucket 不變。先跑原 B.1 隔離驗證，再以普通 A 建立人工衣物、收藏及日誌，逐一刪除。A2 舊修改不能直接寫入。A1 重新收藏或重記當日，對比後選 Restore deleted record，檢查同一鍵版本加一、墓碑清除、A2 取得新版本。
6. 以普通帳號和匿名請求驗證缺少恢復欄位、錯誤版本、重放、同時刪除、非墓碑更新、B 操作 A 的鍵、跨帳號外鍵、圖片或偏好恢復均不能修改目標。以 A 讀回檢查版本與內容未變，不能只看 HTTP 狀態。只有明確同版本請求成功。不要保存憑證、完整回應或真實識別資料。

## B.2 · 歷史驗收基準

使用者已於 2026-12-21 在獨立 **DWear-Test** 完成 10/10 項真實手動驗收。依使用者回報，以下項目全部通過。

1. 成功開啟三個隔離視窗。
2. A1 新增衣物與圖片後 A2 成功同步。
3. A2 修改衣物後 A1 取得更新。
4. 收藏、Journal 與個人偏好同步。
5. B 無法存取 A 資料。
6. 重新整理後資料一致。
7. 離線操作後恢復連線並成功同步。
8. 刪除衣物同步，歷史紀錄仍保留。
9. 版本衝突保護正常。
10. 登出及帳號資料隔離正常。

此紀錄依據使用者的手動驗收回報。本次結案僅重跑本機自動化，沒有重新連線驗證。正式 Supabase 尚未完成 migration 與權限驗收，正式同步保持關閉。

## 重測注意事項

B.1 的 14/14 是 DWear-Test 權限驗收。下列操作會把新建立的測試內容實際寫進 DWear-Test。請只用公開示範圖、人工資料及 Manual 溫度，勿選私人相簿、真實定位或個人備份。不要重跑 migration、調整權限或改寫環境檔。

## 只想先看同步介面

在專案目錄執行 npm.cmd run preview:sync，開啟 [Local mock](http://127.0.0.1:4213/DWear/)。右上選單顯示 Local mock。重新整理可保留同一輪資料。服務關閉後模擬端消失，重新啟動時會使用新的模擬身分。一般正式建置預覽在 [4204](http://127.0.0.1:4204/DWear/)，同步關閉。

## 真實測試啟動

使用 Windows PowerShell 5.1、Node.js 24.2+、Chrome 和已安裝的專案依賴。請勿啟用逐字稿、錄製或偵錯輸出。只在自己的終端機輸入，不把輸入值貼入對話或指令歷史。

```powershell
Set-Location -LiteralPath 'D:\Github\DWear'
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\tests\Start-CloudPermissions.ps1 -SyncPreview
```

1. 在 Dashboard 核對專案名稱為 **DWear-Test**，貼上該專案 HTTPS Project URL。工具讀取本機正式設定以排除同一主機。無法識別或配置不唯一時停止。
2. 確認投向獨立專案，輸入 DWear-Test，再逐字重打剛核對的 hostname，不含協定與斜線。不同於正式主機不能單獨證明它就是 DWear-Test，專案名稱必須人工核對。
3. 依序在遮罩提示中輸入該測試專案的 Publishable Key、B.1 一般測試帳號 A 和 B 的密碼。不得使用管理員憑證。不需設定環境變數。工具會透過 Auth 核對身分、時效、專案、一般帳號角色與不同 UUID。
4. 僅使用工具自動開啟的三個 Chrome 視窗，從選單確認 Test A · Device 1、Test A · Device 2、Test B。雖然顯示相同本機網址，這三個瀏覽器環境由 Playwright 攔截請求，與自行打開的 Local mock 完全分開。只允許限定資料表和本人圖片路徑。短效憑證只用於 Node 程序，網頁不接收密碼或 Token。測試視窗不提供其他對外連線。
5. 等候第一次同步。若出現 Sync needs attention，先停止新增，記下視窗標籤、動作及簡短提示。切勿記錄請求內容、帳號識別碼、憑證或完整錯誤回應。不可用刪除資料庫或放寬 RLS 的方式排除問題。

## 建議驗收順序

| 操作 | 預期結果 |
|---|---|
| 在 A1 新增 Tops 和 Bottoms，使用專案 public/demo 的兩張 WebP。等候成功 | 先可在本機看到，再顯示 All changes synced 與上次時間 |
| A2 按 Sync now，切到 My Wardrobe | 可看見正確名稱、圖片與分類。再次同步件數不增加 |
| A2 變更衣物名稱、Manual 溫度與舒適偏好，加入收藏，明確按 Wear today | A1 手動同步後同時看到修改、收藏及 Journal 紀錄 |
| B 按 Sync now，建立另一件名稱不同的測試衣物 | B 看不到 A 的測試內容，A 也看不到 B 的新衣物 |
| A1 和 A2 在連線時各自重新整理 | 畫面先讀本機，完成後與同帳號另一視窗相符 |
| A1 開 Chrome DevTools Network 選 Offline，確認選單出現 Offline 後再修改，切回 No throttling | 先保留本機，恢復後送出。若攔截環境未變更連線狀態，此項記為未測 |
| A2 刪除已穿過的衣物，等候完成後 A1 同步 | 目前衣櫥移除，歷史快照保留，收藏提示不完整 |
| 最後測衝突。A1、A2 先取得同一件衣物，A1 修改並完成，A2 在尚未重新整理或同步前修改該件 | 舊版寫入停止，A2 顯示衝突。A1 仍保留已提交的版本。請勿在衝突視窗繼續新增 |
| 登出其中一個視窗 | 回到獨立 Guest，不顯示上一帳號內容 |

關閉前先完成需要的狀態比對。關閉全部測試視窗或在原 PowerShell 按 Ctrl+C，臨時瀏覽器環境不再保留。本工具不續期，到期後須重新驗證，不可用它驗證跨程序的永久本機保存。測試專案已寫入的資料、Tombstone 和私有物件會保留，本版不自動清除。若需留證，只記錄人工測試名稱、狀態與通過與否。

## 可重跑的離線驗收

```powershell
npm.cmd --offline run typecheck
npm.cmd --offline run build
npm.cmd --offline test
npm.cmd --offline run test:sdk
node tests/check-foundation.mjs
node tests/check-cloud-launch.mjs
node tests/check-cloud-storage.mjs
npm.cmd --offline run test:sync
```

test:sync 會檢查先前建置的正式 dist，再以獨立記憶體建置、Chrome 和模擬回應測試。包含完整關閉重開測試瀏覽器、分頁、錯誤注入、隔離及衝突。它不證明遠端 RLS 或 Storage 實際可用。詳見 [同步架構](../CLOUD_SYNC.md)。

# DWear-Test 同步驗收

## C.3 限定驗收

僅在需重驗時，於無轉錄的本機 PowerShell 執行 `powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\tests\Start-CloudPermissions.ps1 -ReadinessC3`。確認 DWear-Test 網址和主機名稱後，在遮罩提示輸入測試公開金鑰、A 信箱、A 密碼、B 信箱、B 密碼。限兩個不同的 example.com 專用一般帳號。切勿使用正式專案。測試只寫入本輪合成資料，私人圖片和刪除標記會保留。

此模式共用 B.3 的合成資料、同意與裝置隔離程式，略過完整權限矩陣及 SQL 探測。以 A 的兩個獨立 Chrome context 測試匯入、圖片引用、日誌、收藏、Insights、離線重連及刪除衝突，B 查詢本輪資料須為空。成功結束碼為 0。離線版 `node tests/release-b3.mjs --offline-c3` 不驗證真實權限。

## 2026-12-21 · Cloud Sync Launch · 0.5.0-alpha.5

本機候選版已加入正式站專用建置開關、每個帳號與裝置的同意流程、暫停與恢復，以及舊資料移轉審查。正式環境結構與核心權限抽測由使用者完成。新前端尚未部署，正式跨裝置與實機 Safari 待驗收。詳見[啟用方式與驗收](‌../CLOUD_LAUNCH.md)。

## B.3 集中驗收 · 0.5.0-alpha.4

**2026-12-21 已結案。** 使用者在 DWear-Test 套用 20261221000300_restore.sql，修正 Launcher 後執行 -ReleaseB3。以下摘錄來自使用者回報與終端截圖。

~~~text
REAL CHECK PASS Headless workflow complete
Cloud permission tests completed successfully.
B.3 REAL PASS
~~~

- 本輪通過 B.1 資料庫及 Storage 權限回歸、Guest 移轉同意、重複匯入防護、圖片去重、關聯完整性及暫停恢復。
- 衝突處置、CAS、衣物與收藏及同日日誌的同鍵恢復、匿名與跨帳號拒絕、過期版本及重放拒絕均通過。
- 既有 165/165 是本機離線檢查。B.1 的 14/14、B.2 的 10/10 是歷史基準。正式 Supabase 尚未驗收。結案未重跑任何遠端操作。

### 留存操作流程 · 已驗收的專案無須再執行

1. 在 Dashboard 確認專案名稱是 **DWear-Test**，網址與正式專案不同。已通過 B.1 的專案只需在 SQL Editor 執行一次[完整 00300](20261221000300_restore.sql)，整份一起執行。確認最後顯示 `B.3 restore 20261221000300 applied`。跳過 00200 舊草案。如果已執行舊草案或遇到錯誤，請停止，不刪欄位、不手動改版號。可用[唯讀檢查](verify-restore.sql)診斷，詳見[審查報告](RESTORE_REVIEW.md)。
2. 在未開啟轉錄或錄影的 Windows PowerShell 執行下列一行。使用現有 Node 24.2+、npm、已安裝的專案依賴及 Google Chrome。無須啟動網站或操作 Chrome。

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "D:\Github\DWear\tests\Start-CloudPermissions.ps1" -ReleaseB3
```

3. 輸入測試 Project URL，對照 Dashboard，重打純主機名稱確認寫入，再依序輸入測試 Publishable Key、A 信箱與密碼、B 信箱與密碼，全部遮罩。最後只需回傳 **B.3 REAL PASS** 或 **B.3 REAL FAIL / NOT VERIFIED**。失敗時可附最後一行 REAL CHECK 項目名稱。不要傳終端截圖、專案識別、網址、完整錯誤回應或憑證。

### 啟動工具修正 · 0.5.0-alpha.4

首次在 Verified A/B 後因循環匯入發生 unsettled top-level await，尚未進入 REAL CHECK。將 verifyTarget 抽至 cloud-safety.mjs 後，使用者重跑啟動器已通過，未重複套用 SQL。

共用主機驗證已移至 cloud-safety.mjs。ReleaseB3 登入後會印出載入階段，接著是 REAL CHECK。模組載入上限 45 秒，PowerShell 主機檢查上限 30 秒，測試子程序上限 20 分鐘，手動輸入時間不計。逾時會停止，不自動重試。失敗只需回報最後安全階段和退出碼。

離線回歸另執行下列兩項。第一項在記憶體中的啟動器副本注入 Node 測試預載，模擬 Read-Host、Auth、資料及儲存 API 與 B.1 npm 子程序。實際使用 Windows PowerShell、stdin、Node CLI、releaseB3 和無頭 Chrome。檢查模擬 503 回傳 1、成功回傳 0，並確認進入 REAL CHECK。第二項檢查反向依賴及逾時。兩者都不代表真實 Supabase 結果。

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File tests/check-launcher-path.ps1
node tests/check-launch-deadline.mjs
```

### 執行範圍

- 確認主機不同於 .env.local，驗證兩個固定測試信箱、不同 UUID、一般角色及有效期限。只靠網址無法替你驗證 Dashboard 專案名稱，因此仍須比對主機。只有 Node 處理短效登入資料，憑證不傳入 Chrome、參數或輸出檔。此模式不載入正式網站憑證。
- 檢查五表 Data API 能否讀取必要欄位。接著執行既有完整 B.1 權限與 Storage 測試，包含約 50 MiB 超限探測。測試影像、合成紀錄及墓碑會留在 DWear-Test，重跑會增加資料。若剛執行完 SQL 後停在 schema cache，先確認唯讀結果再等待快取更新，無須重跑 SQL。
- 使用記憶體建置、無頭 Chrome、獨立 A1、A2 和 B 環境。瀏覽器只操作本次產生的資料鍵及三個合成圖檔。B.3 的資料清單限於本次測試，排除其他批次與共用偏好鍵。只有本次成功新增的列可以由瀏覽器更新。測試不會掃描個人瀏覽器。
- 透過實際介面取消預覽、確認、暫停、重新載入、繼續與 Decide later。使用應用程式資料與決策函式建立人工資料、執行 Keep local、Keep cloud、Keep both、明確恢復與第二次變更攔截，核對雙端圖片及關聯。離線狀態由測試控制。測試不代表逐一按過所有介面按鈕。
- 衣物、重新收藏、重建同日日誌均使用同鍵。普通 A 讀回每次拒絕後的完整列。B 和無使用者登入的匿名要求不得修改 A。圖片與偏好不得恢復。錯誤分類與限制見審查報告。
- 真實 Google OAuth 互動、Safari 實機、部署後的版面與使用感受仍需人工驗收。這支命令不會開啟正式同步，也不代表正式 RLS 已通過。

### 維護者離線重跑

在專案根目錄執行。以下三項不連 Supabase。原有測試照常保留。

```powershell
node tests/check-restore.mjs
powershell.exe -NoProfile -ExecutionPolicy Bypass -File tests/check-release-launch.ps1
node tests/release-b3.mjs --offline
```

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
3. 依序在遮罩提示中輸入該測試專案的 Publishable Key、B.1 專用測試帳號 A 信箱與密碼、B 信箱與密碼。不得使用管理員憑證。不需設定環境變數。工具會透過 Auth 核對身分、時效、專案、一般帳號角色與不同 UUID。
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

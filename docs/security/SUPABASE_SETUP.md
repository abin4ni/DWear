# DWear · Supabase 人工審查與測試指南

## B.3 同鍵恢復 · DWear-Test 已完成

2026-12-21 使用者已套用 20261221000300_restore.sql 並取得 B.3 REAL PASS。現有測試專案無需重跑，以下僅供日後建立新隔離測試環境參考。

僅在已驗證 B.1 的 DWear-Test 執行[完整 00300](20261221000300_restore.sql)，不套用 00200 舊草案。執行前核對[審查](RESTORE_REVIEW.md)，再依[一次集中驗收](SYNC_TEST.md)操作。可另外查看[唯讀結構檢查](verify-restore.sql)。正式專案維持關閉，發布條件見[上線計畫](../CLOUD_RELEASE.md)。

## B.2 同步驗收

請使用 [DWear-Test 同步指南](SYNC_TEST.md) 的 -SyncPreview。此模式和下方的權限測試彼此獨立，無須重跑 B.1 或執行 SQL。B.2 的本機模擬不代表真實同步通過。正式專案仍未完成 migration 與權限驗收。

## B.1 安全基礎

既有 Google、Redirect URLs、Repository Variables、.env.local 均沿用。**下列操作僅供另行授權的獨立測試專案。不要在正式專案試跑。** B.1 已於 2026-12-21 結案，無須重新執行 migration 或權限測試。

使用者在 DWear-Test 完成資料表安全結構 25/25、Migration 與 Storage 結構 4/4，另確認 29 條 RLS 政策數量符合預期。兩輪真實權限測試合計 14/14。真實 Google OAuth 已另行複驗。**正式 Supabase 的 RLS 與 Storage 未驗證。**

## 1. 檢查目標與備份

1. 在 Supabase Dashboard 核對專案 URL、Project Ref 與組織，確保與正式專案不同。準備兩個一般測試帳號，禁止使用管理員憑證代替使用者。使用乾淨的測試專案，不匯入私人資料。
2. 儲存目前的 schema、政策與權限清單。確認沒有同名資料表、dwear_internal、dwear-private 或 dwear_ 開頭的舊 Storage policies。檢查 Storage 的 objects 和 buckets 已啟用 RLS。若曾套用舊草案，先停止並另案處理，不要清除或覆蓋既有資料。
3. 審查 [migration](../../supabase/migrations/20261220000100_dwear_foundation.sql)。不得同時執行舊版 owner-isolation.draft.sql。確認 Data API 有開放 public schema，且沒有暴露 dwear_internal 或 storage。檢查其他政策、繞過 RLS 的角色和特權函式。

## 2. 先安裝資料庫與政策

- 由測試專案管理員在 SQL Editor → New query 貼入完整 migration，整份執行一次。此步驟只建立結構與政策。權限測試本身必須透過一般用戶端。
- DDL 使用同一筆交易及 advisory lock。成功才寫入 dwear_internal.applied。重跑相同版本會跳過，沒有自動修復 drift。錯誤時確認交易回滾，勿自行移除既有資料。手動 SQL Editor 與 CLI 的 migration 歷史分開管理，請擇一並在變更紀錄保存檔名和 SHA-256。
- 修改既有設計請另開新編號。測試失敗時停止任何同步接入，保留錯誤狀態供調查。提交後需還原時以測試專案快照或經審核的補償 migration 處置。不要直接刪除 Storage 管理表記錄。

## 3. 建立私有圖片 Bucket

安裝政策後才到 Storage → New bucket。名稱與 ID 均為 dwear-private。關閉 Public，將檔案限制設為 26,214,400 bytes（25 MiB），開啟 MIME 限制，僅允許 image/jpeg、image/png、image/webp、image/heic、image/heif。核對全域限制亦允許此大小。測試專案不要開啟物件版本化。不要利用 Dashboard 代替一般使用者上傳測試圖片，該方式可能沒有 owner_id。

在 SQL Editor 執行 [唯讀檢查](verify-foundation.sql)，五張表的所有檢查與第二組四個欄位都應為 true。逐一審查後續列出的 policies。若任一值為 false、NULL 或結果缺失，停止並查明原因。此檢查不等於實際授權驗收。

## 4. 一般帳號權限測試

使用 Windows PowerShell 5.1 及官方 Windows Node.js 24.2 以上版本（含同目錄的 npm.cmd）。在沒有錄影、轉錄或除錯追蹤的獨立視窗中執行。不必在命令列設定環境變數，也不需要自行取出 Token。

### Storage 專用模式與本次驗收結果

第一輪通過 10 組資料表與 2 組 Tombstone，並停在第一個帳號的 Storage 路徑、大小與 MIME 共用檢查。改善測試檔、逾時和逐項診斷後，使用者只重測 Storage，兩個帳號均通過。未改動 SQL 或放寬政策。第一輪缺少單項狀態碼，無法歸因於單一故障。

重測截圖中，非法路徑、超限 PNG 與錯誤 MIME 的 HTTP 狀態皆為 400，API 內層狀態分別為 403、413、415。這些操作符合預期拒絕。匿名與跨帳號列舉及刪除回傳空集合，後續內容比對確認原檔未變。本人刪除後再次下載回傳 API 404。

```powershell
Set-Location D:\Github\DWear
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\tests\Start-CloudPermissions.ps1 -StorageOnly
$LASTEXITCODE
```

依序輸入測試 URL、重新確認 hostname、測試 Publishable Key、A 密碼、B 密碼。確認畫面顯示 Storage only。工具會重新核對兩個帳號，以 `--isolated --storage-only` 執行，並在送出請求前阻止 Data API 呼叫。原有 12 組結果不重建。結束碼 0 且同時有 `PASS Storage A`、`PASS Storage B` 和完成訊息才算這次通過。

- 路徑須為帳號 UUID、sha256 目錄、64 個小寫十六進位字元，無副檔名。每次使用新的合成圖片。政策比對路徑與擁有者，測試端另計算內容雜湊。四種錯誤路徑分開判斷。API 拒絕非法路徑只能證明該請求遭拒，不能單獨證明是哪條 RLS 生效。
- 超限檔為 26,214,401 bytes 的 PNG，含有效 CRC。此項限時 120 秒，兩帳號合計可能上傳約 50 MiB。錯誤 MIME 另用小型 PNG 搭配 text/plain。兩者使用不同的相符雜湊。檢查分別要求大小或格式拒絕的明確證據。
- 每項顯示帳號代號、操作、HTTP 狀態、可用的 API 內層狀態和固定分類。若失敗，只需複製第一行帶具體項目名稱的 `NOT VERIFIED: Storage`。不可貼出 Host、物件路徑、原始回應或憑證。`unexpected-success` 代表原應拒絕的操作成功，請停止重試並檢查政策。逾時、非 JSON 或未知拒絕不算通過。
- 失敗後只嘗試清理由本輪本人成功建立的正常物件。舊測試物件、意外放行的異常物件或中斷前已上傳的資料可能仍存在，不會掃描刪除。
- 可用 `node tests/check-cloud-storage.mjs` 離線模擬，不會存取 Supabase。

### 完整重跑（會新增資料列，本次不需執行）

```powershell
Set-Location D:\Github\DWear
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\tests\Start-CloudPermissions.ps1
$LASTEXITCODE
```

1. 輸入 DWear-Test 的 Project URL，格式為 https:// 加上 20 位英數小寫 project ref 和 .supabase.co。只接受 HTTPS，可帶結尾斜線。啟動工具唯讀檢查 .env.local 的正式網址，讀取失敗、格式不明或主機相同時停止。
2. 對照 Dashboard 確認是 DWear-Test，重新輸入畫面上的完整 hostname，不含 https:// 或斜線。輸入不符即取消。之後會建立合成測試資料。
3. 依序於遮罩提示輸入該測試專案的 sb_publishable_ 金鑰、dwear-test-a@example.com 密碼與 dwear-test-b@example.com 密碼。禁止使用正式帳號、管理員或後端金鑰。若尚未準備好，按 Ctrl+C 停止。
4. 登入前再次檢查目標。使用 Email/Password Auth 逐一登入，禁止 HTTP 重新導向。僅接受時效不超過一小時的 Access Token，核對來源與期限，並向 Auth 的 user 端點確認兩個已驗證 Email、一般使用者角色、非匿名身分以及不同 UUID。通過後才會自動呼叫 `npm.cmd run test:cloud -- --isolated`。
5. 只有結束碼 0 且完整看到 14 組 PASS 和完成訊息才算通過。其他情況視為未驗證。檢查最後一個階段、網路與帳號狀態，勿貼上密碼、金鑰、Token 或原始 Auth 回應。

密碼和金鑰經由本機程序的標準輸入傳遞。下一段管道只傳送測試目標、確認值、公開金鑰與兩個 Access Token。工具不記錄或保存憑證，不傳遞 Refresh Token，不會改動呼叫端環境。僅子程序使用 DWEAR_TEST_STDIN 模式旗標，程序結束即消失。執行時明文會短暫存在程序記憶體。關閉工具不會立即撤銷已核發的 Token。

離線自檢可另執行 `node tests/check-cloud-launch.mjs`，只使用模擬請求和模擬執行器。這不代表雲端權限已通過。

- 工具從 .env.local 取得正式主機作排除比對，缺少目標確認、目標等於正式主機或身分不符時停止。不得修改 .env.local 指向測試專案。使用兩個獨立使用者與匿名請求，驗證五表本人 CRUD、資料版本競爭、複合外鍵、跨帳號讀寫拒絕、不可改 owner_id、禁止實體刪除。
- Storage 測試使用程式產生的 2×1 PNG、錯誤 MIME 與超限測試內容。驗證上傳、下載、列舉、刪除，以及匿名、跨帳號、非法路徑、覆寫、複製、移動、簽名和公開讀取拒絕。完成後再次檢查原檔。超限情境每次執行最多傳送約 50 MiB 額外測試內容。
- 完整模式正常完成應有十組資料表、兩組 tombstone 及兩組 Storage PASS。唯一測試鍵與隨機未來日期供重跑，撞鍵時會失敗而不覆寫。**會留下測試 tombstones**，異常中斷可能留下測試物件。限定使用可拋棄測試環境。不要將安全測試接入一般 npm test、Actions 或正式專案。
- 另外核對其他 Bucket 的既有允許及拒絕操作未變、匿名 Auth 身分（如有啟用）和過期憑證無法存取。上線前需確認版本衝突處理、保留策略與獨立來源。核對成功前不開放私人資料上傳。

## 5. 驗收正式建置的 SDK

專案已固定官方 @supabase/supabase-js 2.120.1。Vite 直接打包 npm 套件，瀏覽器從同一個網站取得 SDK。新工作目錄需先執行 npm.cmd ci。已有套件及 .env.local 時可直接在專案根目錄執行下列指令。

```powershell
npm.cmd ls @supabase/supabase-js --depth=0
npm.cmd run typecheck
npm.cmd run build
npm.cmd test
npm.cmd run test:sdk
npm.cmd run preview -- --port 4204 --strictPort
```

- npm test 包含訪客與模擬 SDK 的帳號隔離回歸，不會改寫正式 dist。
- test:sdk 需要安裝 Chrome 並使用有設定值的正式建置。測試在一次性瀏覽器環境核對套件版本與來源、正式產物及實際 SDK 發出的請求。Auth 回應由測試攔截，不需真人帳號。
- 真實登入請開啟 [本機正式預覽](http://127.0.0.1:4204/DWear/)，選 Menu → Sign in → Continue with Google。確認回到原頁，重新整理仍為同一帳號，Sign out 後回到 Guest。勿複製回傳網址、憑證或個人資料到測試紀錄。

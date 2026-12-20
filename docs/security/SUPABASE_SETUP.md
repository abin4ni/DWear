# DWear V0.5.0-B.1 · Supabase 人工審查與測試指南

既有 Google、Redirect URLs、Repository Variables、.env.local 均沿用。**本版沒有執行遠端 SQL、建立 Bucket 或啟用同步。以下作業僅在日後獲准的獨立、可拋棄測試專案進行。不要在正式專案試跑。**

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

使用 Node.js 24。在獨立 PowerShell 視窗執行下列指令。只使用測試專案的公開 Publishable Key 以及 A、B 各自正常登入取得的短效 access token。不要使用 refresh token、管理員金鑰或正式帳號，不要將值貼入聊天、指令歷史、錄影或 Git。範例透過遮罩輸入，程序執行期間環境變數仍是明文。結束後關閉該視窗。

```powershell
Set-Location D:\Github\DWear
function Read-DWearTestValue([string]$Label) {
    $v = Read-Host $Label -AsSecureString
    return [System.Net.NetworkCredential]::new('', $v).Password
}
try {
    $env:DWEAR_TEST_URL = Read-Host 'Isolated test URL (https, no trailing slash)'
    $env:DWEAR_TEST_CONFIRM = Read-Host 'Retype isolated project hostname only'
    $env:DWEAR_TEST_PUBLISHABLE_KEY = Read-DWearTestValue 'Test publishable key'
    $env:DWEAR_TEST_A = Read-DWearTestValue 'User A access token'
    $env:DWEAR_TEST_B = Read-DWearTestValue 'User B access token'
    npm.cmd run test:cloud -- --isolated
    if ($LASTEXITCODE -ne 0) { throw 'Not verified' }
} finally {
    Remove-Item Env:DWEAR_TEST_URL,Env:DWEAR_TEST_CONFIRM,Env:DWEAR_TEST_PUBLISHABLE_KEY,Env:DWEAR_TEST_A,Env:DWEAR_TEST_B -ErrorAction SilentlyContinue
}
```

- 工具從 .env.local 取得正式主機作排除比對，缺少目標確認、目標等於正式主機或身分不符時停止。不得修改 .env.local 指向測試專案。使用兩個獨立使用者與匿名請求，驗證五表本人 CRUD、資料版本競爭、複合外鍵、跨帳號讀寫拒絕、不可改 owner_id、禁止實體刪除。
- Storage 測試使用程式產生的 2×1 PNG、錯誤 MIME 與超限測試內容。驗證上傳、下載、列舉、刪除，以及匿名、跨帳號、非法路徑、覆寫、複製、移動、簽名和公開讀取拒絕。完成後再次檢查原檔。超限情境每次執行最多傳送約 50 MiB 額外測試內容。
- 正常完成應有十組資料表、兩組 tombstone 及兩組 Storage PASS。唯一測試鍵與隨機未來日期供重跑，撞鍵時會失敗而不覆寫。**會留下測試 tombstones**，異常中斷可能留下測試物件。限定使用可拋棄測試環境。不要將安全測試接入一般 npm test、Actions 或正式專案。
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

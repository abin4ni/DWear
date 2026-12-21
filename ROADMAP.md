# DWear 開發順序

## 2026-12-21 · Cloud Sync Launch · 0.5.0-alpha.5

本機候選版已加入正式站專用建置開關、每個帳號與裝置的同意流程、暫停與恢復，以及舊資料移轉審查。正式環境結構與核心權限抽測由使用者完成。新前端尚未部署，正式跨裝置與實機 Safari 待驗收。詳見[啟用方式與驗收](‌docs/CLOUD_LAUNCH.md)。

## V0.1.0 · 已驗收

已建立展間、每日搭配、示範衣物、Journal 入口和 Pages 部署流程。使用者已確認基本操作與正式站可用。

## V0.2.0 · 個人衣櫥基準

已完成個人衣物管理、照片裁切、單色背景去背、IndexedDB、來源隔離、待洗排除及個人搭配。建議先以非私密照片在常用裝置確認相簿、相機、HEIC、去背品質與瀏覽器重啟。保留原始照片。

## V0.3.0 · Weather Styling 與 Smart Random · 本機待驗收

已建立 Auto 預報、城市搜尋、主動定位、手動溫度計、舒適度與搭配評分。實際 API 連線和實機 Safari 仍需驗收。

## V0.4.0 · Personal Collection, Journal & Data Backup · 本機待驗收

已加入永久收藏、Wear today、日誌月曆與穿搭快照、衣櫥使用率、IndexedDB v2、完整本機備份與還原。優先在實際裝置以非私密資料驗收匯出、選取檔案與取代流程，並保留原始照片。等待本版驗收。

## V0.5.0-A · 0.5.0-alpha.1 · 使用者已驗收 Google 登入與基本操作

已實作登入流程和本機帳號隔離，保留原訪客資料。驗收時請以兩個 Google 帳號及無私人資訊的測試衣物檢查登入、重新整理、切換、跨分頁登出和跨帳號備份拒絕。雲端隔離僅有設計草案，尚未執行。

## V0.5.0-B.1 · 0.5.0-alpha.2 · 2026-12-21 已結案

已整合 npm SDK 2.120.1，使用者已複驗真實 Google OAuth。DWear-Test 完成 migration、25/25 資料表及 4/4 Migration 與 Storage 結構檢查，29 條 RLS 政策數量符合預期。兩次真實測試合計 14/14 組通過，包含修正測試工具後的 Storage A、B。

正式 Supabase 未驗證 RLS 與 Storage。獨立 origin、正式環境權限驗收及私人資料同步均不在這次結案範圍。B.1 已由使用者提交。

## V0.5.0-B.2 · 0.5.0-alpha.3 · 2026-12-21 已結案

完成隔離環境的本機優先同步、待送佇列、私有圖片、版本與衝突保存、離線重試及同步狀態。本機模擬已通過。使用者已完成 [DWear-Test 真實同步手動驗收](docs/security/SYNC_TEST.md) 10/10。正式同步維持關閉，見 [發布條件](docs/CLOUD_SYNC.md)。

## V0.5.0-B.3 · 0.5.0-alpha.4 · 2026-12-21 已結案

本機 165/165。DWear-Test 完成 00300 與[集中驗收](docs/security/SYNC_TEST.md)，移轉、衝突及同鍵恢復通過。正式雲端同步維持關閉。

## Cloud Sync Launch · 規劃中，尚未開始

優先採用 Cloudflare Pages Free 建立獨立 Origin，保留 GitHub Repository。正式資料庫、私有儲存、權限驗收、CSP、OAuth、舊站資料移轉與明確同意、實機 Safari 仍須逐項確認。詳見[發布計畫](docs/CLOUD_RELEASE.md)。

## 後續再評估

進階圖片處理需另行定義。PWA、關頁背景同步與品牌介紹網站均未開始。

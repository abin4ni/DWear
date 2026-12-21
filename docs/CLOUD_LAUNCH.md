# Cloud Sync Launch · 0.5.0-alpha.5

V0.5.0-C.3 · 本機候選版。正式同步關閉。以下操作留待使用者批准後執行。

## 使用與資料範圍

在 https://dwear.pages.dev/ 登入後，開啟 Menu → Data & Storage。確認目前帳號，勾選同意並按 Enable Cloud Sync。每個瀏覽器設定檔與帳號分別決定，重新載入後生效。再次登入同帳號會沿用該裝置的設定。未勾選時僅使用本機衣櫥。Guest 和示範穿搭不會自動移轉。

- 新裝置的空帳號會讀取雲端內容。有既有衣物或偏好時會先停在 Review import。先匯出 .dwear，再核對來源、帳號、項目與圖片容量。要繼續時另行確認 Import collection。若有本機帳號與 Guest 兩份資料，先處理帳號，再選 Guest。Keep local for now 保留原始資料。
- 同步包含衣物、原圖、處理圖、個人收藏、穿搭日誌、系列與天氣設定（含已儲存的位置）。雲端圖片不會因暫停而刪除。Pause sync 停止傳輸，編輯仍排隊。Resume sync 需再次同意，會傳送待處理變更。已送出的請求可能已在伺服器完成。
- 0.5.1 起，回到前景取消 30 秒等待，開啟、編輯、連線恢復與 Sync now 仍會觸發同步。已同步且可見的分頁每 2.5 秒透過 HTTPS 查詢本人最新衣物版本，含刪除標記，發現變更才拉取差異。未使用 Realtime。單獨的收藏與日誌操作沿用既有觸發方式。離線時已登入頁面可排隊，重新開啟若無法驗證帳號會先進入 Guest。無背景常駐服務。
- 同步中在另一裝置編輯同一筆資料，遇到衝突請用 Resolve conflicts。多分頁共用相同帳號的同意設定，切換前先完成未儲存的表單。Web Locks 與 BroadcastChannel 為必要功能。
- GitHub Pages 的 IndexedDB 與新站分開。舊站先匯出並妥善保存備份，在新站以相同擁有者還原，確認成功才移轉。不要先清除舊站。Guest 備份先還原至 Guest，勿繞過身分檢查。

## 正式啟用前

1. 在每個來源與裝置分別核對 Guest 和登入帳號。Menu → Data & Storage → Backup & Restore → Export backup。將 .dwear 離線保存並標明來源、身分與時間。用相符身分 Choose backup 檢查數量後取消。備份不含 outbox、登入或裝置同意。記下待送數和衝突，勿清除網站資料。
2. 先以本版相同提交建立同步關閉的 Cloudflare Production 部署。核對 [C.1 建置設定](CLOUD_RELEASE.md)、登入、四項標頭、備份與同步關閉狀態。記下其部署 ID，作為回滾目標。舊版不一定保護關閉期間的編輯。
3. 開關由 vite.config.ts 在 production build 讀取程序環境。未設、值不符或正式 Supabase 設定不符均不會啟用。設定改變必須重新建置。只在正式根網址的頂層頁面、已驗證身分及該帳號與裝置同意下傳輸。GitHub Pages、開發站、預覽網域均不可同步。

## 發布順序

1. 使用者已回報正式站 OAuth、標頭 4/4、00100、私有 Bucket、00300 最終結構 4/4 與兩個專用帳號的 PRODUCTION SMOKE PASS。權限抽測包含私人 PNG、五張表、CAS、隔離及三種恢復，範圍小於 DWear-Test 全套。不要重跑正式寫入工具或將測試啟動器指向正式站。
2. 使用者自行審查、Commit、Push。保留 Cloudflare Pages 的 npm run build -- --base=/ 與 dist。預設建置不啟用。先在新部署與實機 Safari 確認登入、登出、介面及本機備份，檢查跳轉回正式根網址。GitHub Pages 和預覽網域均不開放同步。
3. Cloudflare Dashboard → Workers & Pages → DWear Pages 專案 → Settings → Variables and Secrets → Production，新增文字變數 `DWEAR_CLOUD_SYNC`，值為 `enabled`。保留兩項 Supabase 公開設定。Preview 與 GitHub Actions 不設此變數。儲存後到 Deployments，核對提交並重新建置同一正式版本。確認新部署成功後重開頁面。[Cloudflare 設定](https://developers.cloudflare.com/pages/functions/bindings/)。
4. 實機先用無私人資料的專用 Google 帳號和合成圖片，在桌機、iPhone Safari 和 iPad 各自啟用。確認一端新增、另一端 Sync now 取得圖片，反向修改、收藏、日誌、離線重連、暫停及登出隔離。確認後再使用個人資料。正式站不含測試登入入口。
5. 在裝置 B 登出並切換另一個專用帳號，確認看不到 A 的圖片、資料及待送紀錄。回到 A，核對佇列為零、Insights 更新、重複同步不新增資料。以合成衣物測試一端離線修改、另一端刪除，重連必須停在 Resolve conflicts。核對後選雲端版本，兩端均不得復活。出現跨帳號可見、靜默覆蓋、圖片錯誤、持續重試或無法備份，立即停用。

**範圍限制** 建置開關會讓所有符合資格的正式站帳號看見同意入口，沒有單一帳號白名單。專用帳號先測是操作順序，無法限制其他帳號加入。若必須封閉試用，維持正式關閉，使用 [DWear-Test](security/SYNC_TEST.md)。

## 停用與回滾

1. 先停止編輯。可正常操作時，各裝置 Pause sync，記錄待送和衝突並另存備份。疑似資料外洩時立即停止傳輸並處理伺服器權限，勿等備份完成。靜態部署無法撤銷權杖、攔下已送出請求或關閉舊分頁。
2. 移除 Production 的 `DWEAR_CLOUD_SYNC`。Deployments → 已驗證的本版關閉部署 → ⋯ → Rollback to this deployment，或用相同提交重新建置關閉版。[Cloudflare 回滾說明](https://developers.cloudflare.com/pages/configuration/rollbacks/)。不要回退資料庫或降到只認 IndexedDB v2 的舊版。
3. 所有裝置關閉舊分頁並重開、驗證原帳號。確認沒有 Enable 或 Resume 操作、沒有同步資料表與 Storage 傳輸。驗證登入仍會使用 Auth。曾同意的帳號在載入關閉版並驗證後轉為 Paused，既有佇列與新編輯保存在同一帳號的 IndexedDB。未載入關閉版的裝置可能仍保留舊同意，重新上線前逐一核對。
4. 已上傳資料、私有圖片及刪除標記留在雲端。不要清空佇列、直接覆蓋或刪除遠端資料。先比對兩端、另存 .dwear，必要時匯出 Export pre-import backup。待送或衝突未處理時禁止整庫還原。修復並重新驗收後，才在單一裝置確認 Resume sync、核對重試和衝突，再恢復其他裝置。

## 本機驗收

- npm.cmd run build 產生預設關閉版本，再執行 npm.cmd test、npm.cmd run test:sdk、npm.cmd run test:sync 和 npm.cmd run test:management。
- 不設定開關，執行 `npm.cmd run build -- --base=/`、`node tests/sdk.mjs cloudflare --rollback`、`node tests/launch.mjs`。啟用情境僅在測試程序記憶體內使用假金鑰、攔截網路並執行前端、SDK 和 IndexedDB。dist 保持關閉。
- npm.cmd run preview:sync 為本機記憶體模擬器，預設 4213，可透過 DWEAR_PREVIEW_PORT 改變。只用合成圖片。此預覽沿用已啟用的試用模式，正式版同意畫面請參閱驗收截圖。

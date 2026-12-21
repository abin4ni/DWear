# Cloud Sync Launch · 0.5.0-alpha.5

2026-12-21 · 本機候選版，尚未部署。舊版本紀錄描述當時的環境。

## 使用與資料範圍

在 https://dwear.pages.dev/ 登入後，開啟 Menu → Data & Storage。確認目前帳號，勾選同意並按 Enable Cloud Sync。每個瀏覽器設定檔與帳號分別決定，重新載入後生效。再次登入同帳號會沿用該裝置的設定。未勾選時僅使用本機衣櫥。Guest 和示範穿搭不會自動移轉。

- 新裝置的空帳號會讀取雲端內容。有既有衣物或偏好時會先停在 Review import。先匯出 .dwear，再核對來源、帳號、項目與圖片容量。要繼續時另行確認 Import collection。若有本機帳號與 Guest 兩份資料，先處理帳號，再選 Guest。Keep local for now 保留原始資料。
- 同步包含衣物、原圖、處理圖、個人收藏、穿搭日誌、系列與天氣設定（含已儲存的位置）。雲端圖片不會因暫停而刪除。Pause sync 停止傳輸，編輯仍排隊。Resume sync 需再次同意，會傳送待處理變更。已送出的請求可能已在伺服器完成。
- 開啟、編輯、連線恢復、回到分頁且距上次同步超過 30 秒、Sync now 均可觸發同步。沒有即時訂閱。離線時已登入頁面可排隊，重新開啟若無法線上驗證帳號會先進入 Guest。恢復網路後重新載入。無背景常駐服務。
- 同步中在另一裝置編輯同一筆資料，遇到衝突請用 Resolve conflicts。多分頁共用相同帳號的同意設定，切換前先完成未儲存的表單。Web Locks 與 BroadcastChannel 為必要功能。
- GitHub Pages 的 IndexedDB 與新站分開。舊站先匯出並妥善保存備份，在新站以相同擁有者還原，確認成功才移轉。不要先清除舊站。Guest 備份先還原至 Guest，勿繞過身分檢查。

## 發布順序

1. 使用者已回報正式站 OAuth、標頭 4/4、00100、私有 Bucket、00300 最終結構 4/4 與兩個專用帳號的 PRODUCTION SMOKE PASS。權限抽測包含私人 PNG、五張表、CAS、隔離及三種恢復，範圍小於 DWear-Test 全套。不要重跑正式寫入工具或將測試啟動器指向正式站。
2. 使用者自行審查、Commit、Push。保留 Cloudflare Pages 的 npm run build -- --base=/ 與 dist。預設建置不啟用。先在新部署與實機 Safari 確認登入、登出、介面及本機備份，檢查跳轉回正式根網址。GitHub Pages 和預覽網域均不開放同步。
3. 確認發布後，僅在 Cloudflare Pages Production 建置環境設 DWEAR_CLOUD_SYNC=enabled，重新建置同一提交。保留既有兩項 Supabase 公開設定。沒有正確的專案、頂層正式根網址、已驗證帳號及裝置同意，不會傳輸。此開關不是權限邊界，伺服器仍須依靠 RLS 和私有 Storage。
4. 實機先用無私人資料的專用 Google 帳號和合成圖片，在桌機、iPhone Safari 和 iPad 各自啟用。確認一端新增、另一端 Sync now 取得圖片，反向修改、收藏、日誌、離線重連、暫停及登出隔離。確認後再使用個人資料。正式站不含測試登入入口。
5. 停用時先暫停各裝置同步、匯出本機備份，移除 Production 變數後重新建置並重新載入所有分頁。建置開關無法即時終止已開啟頁面的請求。重新開啟前核對備份與本機變更，避免不同版本同時編輯。

## 本機驗收

- npm.cmd run build 產生預設關閉版本，再執行 npm.cmd test、npm.cmd run test:sdk、npm.cmd run test:sync 和 npm.cmd run test:management。
- 在獨立 PowerShell 程序將 $env:DWEAR_CLOUD_SYNC 設為 'enabled'，執行 npm.cmd run build -- --base=/ 和 node tests/launch.mjs。測試攔截網路，實際執行建置後的前端、SDK 和 IndexedDB。另執行 node tests/sdk.mjs cloudflare、node tests/cloudflare-headers.mjs。不要將開關寫入 .env.local。
- npm.cmd run preview:sync 為本機記憶體模擬器，預設 4213，可透過 DWEAR_PREVIEW_PORT 改變。只用合成圖片。此預覽沿用已啟用的試用模式，正式版同意畫面請參閱驗收截圖。

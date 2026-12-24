# DWear 版本紀錄

## V0.6-E.1-A · The Garment Studio（開發分支）

- 新增衣物重構為 Capture → Refine → Make it yours 流程，提供預設 Quick Add（照片預覽、去背開關、Name / Category / Color 與可收合 More details）與進階 Studio Edit（Original / Crop / Result、CropBox、容差控制）。
- Quick Add 與 Studio Edit 共用同一編輯 draft（含照片、裁切、去背與所有欄位），切換模式不重新建立 ID 或無故重跑去背。
- Desktop ≥ 860px 採雙欄工作區（左大型預覽舞台、右表單與控制）；iPad / iPhone 採單欄 44px 觸控與 16px 輸入框。既有衣物編輯直入詳情並保留原 ID、照片與歷史快照，未修改核心圖片管線（留待 E.1-B）。

## V0.6-D.2 · The Daily Archive（開發分支）

- Journal 的 Calendar、Stories 與 Insights 共用當地月份及日期。歷史縮圖、詳情與色彩使用原紀錄快照。
- Wear again 依來源與目前可用 ID 精確載入 Today，缺件或待洗時保留歷史並阻擋重穿。
- 月報與全期間統計涵蓋穿著日、使用件數、目前衣櫥使用率、單品排行、色彩與重新探索。未更動儲存與同步格式。

## V0.6-D.1 · The Personal Lookbook（開發分支）

- Collection 以 Lookbook 和 Grid 共用既有收藏，依日期與穩定鍵選出有效精選。
- Look Focus 可查看單品、色票、待洗與缺件狀態，返回衣櫥或精確載入 Today。保留原收藏與日誌資料契約。

## V0.6-C.1 · The Daily Edit & Smart Styling Experience（開發分支）

- Today 改為單套穿搭主視覺，提供單品聚焦、同類替換、真實色票與搭配提示。Explore more looks 最多列出三套不同候選。
- Wardrobe 的 Style this piece 支援上衣、下身、外套與鞋子。候選與鎖定依帳號、來源及本地日期保留，失效時提供復原操作。
- Random 等待圖片解碼後，僅對變動單品執行 Anime.js 過場，支援中斷與減少動態效果。
- 既有收藏精確載入，Wear today 經確認後才寫入 Journal。當日已記錄穿搭與瀏覽候選分開顯示。
- 限本機驗收，未變更雲端、資料格式、正式設定或版本依賴。

## V0.6-B.1 · Personal Showroom & Anime.js Rack Engine（開發分支）

- Wardrobe 改用固定下弧衣桿、夾式衣架與鞋類托架，移除該頁 Daily Pick，保留 Today。
- 既有 Anime.js 5.1.0 控制有限列表的高阻尼吸附。Pointer Events、鍵盤、箭頭與低動態共用選取。
- Rack / Grid 共用分類、查詢、狀態、排序與 ID。Garment Focus 顯示 Journal 穿著紀錄，私人單品沿用現有編輯和刪除確認。
- 僅限本機驗收，實機 Safari、真實跨裝置同步和 B.2 材質精修尚未執行。

## V0.6-A.1 · Design Foundation & App Shell（開發分支）

- Today 改為首頁，新增 Collection。App 與登入返回共用四頁路由，登出仍回 Wardrobe。
- 共用 Header、內容捲動區與手機 Cadenza 浮動導覽。保留品牌、搜尋與帳號選單。
- 全站新增衣物後保留來源頁，提示本機儲存結果。收藏移出 Journal，沿用穿搭載入及刪除。
- Chrome 模擬、模擬登入與雙 base 建置通過。實機 Safari 及正式雲端未測，版本號維持 0.5.2。

## 0.5.2 · Random Styling Optimization

- Wardrobe 與 Today 只需一件可穿的上衣和一件下身（含褲、裙）。只有一套時 Random 仍可使用。缺少必要衣物時提示缺少的類別。
- 外套依氣溫與偏好選配，不再代替上衣。保留舊收藏的回看能力、鎖定與原有推薦評分。兩件式穿搭沿用既有收藏、日誌及同步格式。

## 0.5.1 · Live Cloud Sync Hotfix

- 已同意同步的前景裝置每 2.5 秒查詢本人最新一筆衣物版本，含刪除標記。版本有變才喚醒既有同步引擎，回前景或連線恢復立即檢查。保留 Sync now，無需啟用 Supabase Realtime。
- 登入後若顯示 Cloud Sync · Not enabled，請在每台裝置的 Data & Storage 分別確認啟用。既有本機資料仍須 Review import。

## V0.5.0-C.3 · Cloud Sync 啟用前驗收

- 沿用 0.5.0-alpha.5。正式同步預設關閉。已同意的帳號載入本版關閉建置後改為暫停，保留待送資料、離線編輯和圖片，恢復須重新同意。未更動 UI、資料表或權限。
- 增加 DWear-Test 雙裝置限定驗收、混合資料移轉、圖片引用、Insights 與回滾測試。測試信箱改為遮罩輸入，啟用模擬使用記憶體建置與假金鑰。詳見[啟用與回滾](docs/CLOUD_LAUNCH.md)。

## V0.5.0-C.1 · 部署準備

- 沿用本機 0.5.0-alpha.5 候選版與既有雙路徑建置。新增 [Cloudflare Pages 部署核對](docs/CLOUD_RELEASE.md)，正式同步保持關閉。
- 阻擋網站誤用其他 Supabase 專案，測試工具即使本機設定錯置也拒絕正式主機。新增離線隔離檢查，分開保存本輪回歸紀錄。

## 2026-12-21 · Cloud Sync Launch · 0.5.0-alpha.5

本機候選版已加入正式站專用建置開關、每個帳號與裝置的同意流程、暫停與恢復，以及舊資料移轉審查。正式環境結構與核心權限抽測由使用者完成。新前端尚未部署，正式跨裝置與實機 Safari 待驗收。詳見[啟用方式與驗收](‌docs/CLOUD_LAUNCH.md)。

## 2026-12-21 · Cloudflare Pages 安全標頭（本機待發布）

- 0.5.0-alpha.4。Vite 根目錄 production 建置產生 dist/_headers，限定腳本、API、圖片及 Worker 來源，阻擋嵌入與 MIME 嗅探。保留 GitHub Pages 子路徑，不更動 UI、Supabase 或正式同步開關。
- 新增 Cloudflare 標頭與阻擋測試。SDK 測試套用實際輸出政策。部署後仍需核對正式 HTTP 回應與真實登入。

## 2026-12-21 · Cloudflare Pages 登入相容性（已驗收）

- 使用者已確認在新站成功以 Google 登入。此結果早於 CSP 發布。

- 保持 0.5.0-alpha.4，新增 https://dwear.pages.dev/ 精確登入回呼白名單。保留 GitHub Pages 及本機開發、預覽網址。補上新舊站的 SDK 模擬驗證選項。正式同步維持關閉。

## 0.5.0-alpha.4 · 2026-12-21 · V0.5.0-B.3 已結案

- 本機 165/165（既有 134、發布準備 27、啟動工具修正 4）。使用者在 DWear-Test 套用 20261221000300_restore.sql 後，ReleaseB3 回報 B.3 REAL PASS，包含 B.1 資料庫及 Storage 回歸、移轉、衝突處置、CAS、同鍵恢復與拒絕未授權操作。兩種驗收分開計算。

- Release Launcher Hotfix。移除 release-b3 對 cloud-launch 的反向匯入，保留正式主機排除與遮罩輸入。加入階段診斷、逾時、Windows PowerShell 完整路徑離線成功與錯誤測試。未修改服務或 SQL，修正後已由使用者確認完整流程成功。
- b3612a4 後續發布準備，版本不變。新增獨立 00300、唯讀結構檢查、-ReleaseB3 集中驗收、離線失敗判讀測試與獨立來源發布計畫。保留舊版草案僅供比對。正式環境與前端未修改。

- 基準 027b928。新增 Data & Storage、Guest 與舊帳號預覽、確認匯入、帳號內恢復點與可續傳清單。備份取代前顯示格式、容量與重複或衝突摘要。
- 衝突比較支援保留本機、雲端、衣物另存與稍後決定。主動同鍵恢復需雙版本條件及獨立 SQL 00300。B.1 歷史 migration、RLS 與正式部署未變。
- 新增管理功能模擬驗收，實機 Safari 仍待驗證，未開啟正式同步。

## 0.5.0-alpha.3 · 2026-12-21 · V0.5.0-B.2 已結案

- 以 a7bd1cd 為基準。測試帳號使用 IndexedDB v3，個人資料與待送操作在同一交易保存。舊資料、Guest 與備份還原採保護機制。
- 依 B.1 原有五表及私有 Bucket 整合版本比對、分頁拉取、刪除標記、關聯順序、圖片雜湊與有限重試。發現衝突保留兩邊並停止。
- 帳號選單加入實際狀態、最後同步時間與手動同步。只有隔離測試模式啟用。一般網站及正式建置不啟用同步。
- 新增記憶體模擬與 DWear-Test 人工驗收入口。Chrome 本機回歸 60 項、SDK 6 項、同步模擬 21 組通過。B.1 離線檢查 25/25、PowerShell 啟動保護 4/4 通過。沒有變更既有 SQL、權限或部署。
- 使用者已在 DWear-Test 手動完成 10/10 真實同步驗收，含跨裝置、離線恢復、歷史保留、版本衝突與帳號隔離。結案基準為 958f26e，未重跑遠端測試。正式同步維持關閉。

## 0.5.0-alpha.2 · 2026-12-21 · V0.5.0-B.1 已結案

- 使用者在獨立 DWear-Test 以兩個一般帳號和匿名請求驗證真實權限。第一輪資料表 10/10、Tombstone 2/2，第二輪 Storage 2/2，合計 14/14。另有資料表安全結構 25/25、Migration 與 Storage 結構 4/4，列出 29 條 RLS 政策，符合預期。正式 Supabase 的 RLS 與 Storage 權限未驗證。
- 第一輪在 Storage 路徑、大小與 MIME 共用檢查停止。工具拆分子項，改善測試 PNG、雜湊、逾時及去識別化診斷。使用者透過 `-StorageOnly` 重測，A、B 均通過。排查及重測期間未修改 SQL、RLS、Bucket 或放寬安全政策。舊訊息不足以判定單一原因。
- 使用者已完成真實 Google 登入複驗，另在 DWear-Test 完成 migration、結構檢查、私有 Bucket 和兩個測試帳號。新增 PowerShell 5.1 權限測試啟動工具與離線檢查。先排除正式主機並要求確認，再用兩組遮罩輸入的密碼驗證一般帳號。原有權限測試可經標準輸入接收短效憑證。
- 基準 e430378。使用者已在 A 驗收真實 Google 登入。B.1 沿用登入流程、UI 和本機資料，不開啟同步。正式建置保留 Pages 路徑與既有環境設定，回歸改用獨立訪客建置。
- 12 月 21 日核對使用者完成的 npm 安裝。@supabase/supabase-js 固定 2.120.1，移除 CDN 備援和 Vite 載入來源切換。保留原本的 PKCE、Session、Guest 與帳號資料邊界。
- 新增 npm run test:sdk，以 Chrome 載入正式 dist，使用合成身分及攔截的 Auth 回應檢查 Google 授權參數、S256、單次換碼、工作階段恢復、到期更新與登出。原本 60 項另行執行。
- 新增五表安全 migration、版本衝突與 tombstone、同帳號外鍵、Storage 限制、Dashboard 指南、目錄檢查及隔離測試專案專用權限工具。
- TypeScript、正式建置、60 項本機回歸與 6 項 SDK 檢查通過。使用者已另行完成真實 Google OAuth 複驗。實機 Safari 與真實天氣仍待驗證。結案只更新文件與驗收資料，未重跑遠端測試、部署或啟用同步。

## 0.5.0-alpha.1 · 2026-12-20 · V0.5.0-A 本機待驗收

- 從 50d0f40 接續。新增選用 Google 登入、訪客模式、PKCE 回傳處理、工作階段恢復與登出。選單使用姓名首字及 Cloud Sync · Not enabled。
- 保留 Guest 原有 IndexedDB v2 與偏好。按已核對的帳號 UUID 分開衣物、圖片、日誌、收藏、天氣和搭配。新備份格式 2 限目前擁有者還原，舊備份僅供 Guest 使用。
- 新增公開環境變數範本與 Pages 建置變數。設定齊全時向 jsDelivr 載入官方 @supabase/supabase-js 2.120.1。npm registry DNS 失敗，未在本機安裝 SDK。資料庫和 Private Bucket 安全草案只存於 docs/security，未執行。
- TypeScript、Vite build、npm test 通過。52 項既有檢查與 8 組新檢查使用公開圖片及人工資料。登入測試採模擬 SDK，未驗證實際 CDN、Google、Supabase、真實天氣連線或實機 Safari。未啟用同步，未發布。

## 0.4.0 · 2026-12-20 · Personal Collection, Journal & Data Backup · 本機待驗收

- 以 63d820a 為基準。Today 愛心依來源與完整衣物組合保存，Journal 的 Favorites 顯示日期、載入入口與缺件提示。Wear today 需確認才在裝置本機日期建立或取代一筆日誌。
- Journal 加入月曆、快照預覽與編輯、刪除。Insights 統計個人紀錄、使用率、常穿與未穿衣物、最近日期。保留 Today、Wardrobe 的操作及品牌素材。
- IndexedDB 從 v1 增量升至 v2。新增 favorites、journal 與歷史圖片索引，保留既有衣物與原圖。右上選單新增 Data & Backup，可匯出及完整還原 .dwear v1，含數量預覽、完整性檢查、覆蓋確認與失敗回復。
- npm run build 含型別檢查與 npm test 均通過，52 項檢查涵蓋既有回歸及人工舊版資料、跨日、重啟、歷史保留、故障注入與還原。驗收資料固定在 D:\Github\DWear.local\ProjectArchive\DWear\V0.4.0。沒有新增依賴或修改部署流程。
- 備份為未加密的本機檔案，不提供合併或雲端同步。尚待實機 Safari、iOS 下載與真實天氣連線驗證。完整結果見本版驗收包。

## 0.3.0 · 2026-12-20 · Weather Styling 與 Smart Random · 本機待驗收

- 以 65d5d11 為基準，沿用 Today 天氣入口。支援 Auto 城市搜尋、主動定位、地點時區與日期、更新時間、快取與逾時。Manual 可用雙滑塊或鍵盤調整 −10 至 45°C。設定僅在 Apply 後生效。
- 新增七段溫度評分、三種舒適度、日夜溫差與外套提示。Today 與左右 Daily Pick 優先產生不同搭配，保留單品鎖定、來源隔離和待洗排除。關閉天氣篩選仍可一般 Random。
- 保留 IndexedDB v1。以 localStorage 保存設定、最近天氣及各來源最近一次天氣搭配，重新載入會重新驗證衣物。沒有新增依賴，未修改正式品牌素材或 GitHub Actions。
- npm run build 含 TypeScript 檢查及 npm test 均通過。39 項自動化檢查涵蓋既有回歸、Chrome 重啟、溫度規則、Mock 預報、定位拒絕、跨日、逾時、網路異常、操作取消、觸控、減少動態、正式子路徑及版面。
- 真實城市搜尋與預報連線另測，受環境 DNS 限制未取得回應。Auto 正常回應截圖使用模擬資料。尚未實測 Safari、實機定位及 iOS。外套以建議文字呈現。未部署至正式站。

## 0.2.0 · 2026-12-20 · Personal Digital Wardrobe · 本機待驗收

- 啟用 ＋，支援檔案選擇、拖放、行動裝置拍攝入口、原圖／結果預覽、裁切、壓縮及可調整的單色背景去背。無法處理時提供回退提示。未新增依賴。
- 個人衣物與照片存入 IndexedDB v1。支援去重、交易回滾、編輯衝突提示與刪除無參照圖片。來源偏好保留於 localStorage。
- Wardrobe、Today、搜尋及 Daily Pick 共用目前來源。新增 Shoes、標籤、衣物詳情、待洗狀態、未存變更與刪除確認。Random 排除待洗，保留鎖定與當次收藏。示範衣物不會補入個人搭配。
- npm run build（含 TypeScript）與 npm test 通過。Chrome 七種尺寸既有功能回歸、四種尺寸個人衣櫥、重新開啟瀏覽器、圖片透明度、讀寫刪除錯誤、減少動態及 /DWear/ 路徑驗證通過。未觀察到 Console、執行階段、HTTP 錯誤或外站照片請求。證據留在 .local/v0.2/。
- 僅驗證 Chrome 與裝置模擬。尚未實測 iOS Safari、相機、可解碼 HEIC 或行動裝置記憶體。未修改部署流程、提交或發布。

## 0.1.0 · 2026-12-20 · GitHub Pages 部署設定

- 本機開發維持根路徑，Vite 建置與預覽使用 /DWear/。Logo 和服裝圖片跟隨 Vite 基底路徑，保留原有雜湊路由與介面。
- 新增 main 推送及手動觸發的 GitHub Actions 工作流程，使用 npm ci 安裝依賴，建置通過後只部署 dist/。
- 排除巢狀空白倉庫、壓縮檔與大型工作檔。原巢狀目錄未刪除。
- TypeScript、Vite build、七種尺寸 Chrome 驗收已通過。停用 SPA 回退後，三個頁面重新整理皆回傳 HTTP 200，14 張圖片均可解碼。另已驗證開發服務根路徑及 Random。
- 此次僅完成本機設定與測試。尚未執行遠端工作流程或驗證公開部署結果。

## 0.1.0 · 2026-12-19 · 本機待驗收

- 初始化獨立 main 工作目錄、React、TypeScript、Vite、CSS Modules 與 Git 排除清單。已確認私人倉庫並設定 origin，沒有提交或發布。
- 由使用者正式品牌板擷取透明橫式 Logo 和分頁圖標，建立暖白展間、共用導覽與語意色彩。
- Wardrobe 提供 11 件示範衣物、左右箭頭、鍵盤、滑動、拖曳、篩選、搜尋與左右 Daily Pick。修正圓點區域攔截側邊 Random 的問題。
- Today 提供上下身切換、鎖定、隨機搭配與暫存收藏。Journal 保留路由。新增衣物及天氣保留入口或位置。
- npm run build 內的 tsc --noEmit 與 Vite build 通過。npm test 以本機 Chrome 驗證 1440 × 900、1180 × 820、820 × 1180、1024 × 768、390 × 844、375 × 667、667 × 375。頁面切換、滑鼠、觸控模擬、分類、搜尋、對話框、隨機搭配、鎖定、收藏、減少動態與版面檢查通過。未發現 Console、執行階段或 HTTP 錯誤。
- 桌面 Chrome 裝置模擬未涵蓋實體 iPhone、iPad 或 Safari。截圖在 .local/screenshots/。本次額外保留 .local/DWear-v0.1.html 離線快照，已測試斷網載圖、換衣與 Today 隨機搭配。快照不會隨後續修改自動更新。
- 等待使用者檢視。下一版尚未開始。

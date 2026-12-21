# DWear · Daily Wear

## 2026-12-21 · Cloud Sync Launch · 0.5.0-alpha.5

本機候選版已加入正式站專用建置開關、每個帳號與裝置的同意流程、暫停與恢復，以及舊資料移轉審查。正式環境結構與核心權限抽測由使用者完成。新前端尚未部署，正式跨裝置與實機 Safari 待驗收。詳見[啟用方式與驗收](‌docs/CLOUD_LAUNCH.md)。

## 先前版本紀錄

V0.5.0-B.3（0.5.0-alpha.4）支援選用 Google 登入，並依身分分開儲存資料。延續既有功能，支援持久收藏、穿搭日誌、衣櫥統計與本機備份。可將衣物照片存入瀏覽器，依分類、標籤搜尋，並選擇一般隨機或依天氣搭配。初次開啟顯示 Demo Collection（11 件服裝與 1 雙鞋），可在標題下方切換 My Wardrobe。第一次儲存衣物就會切到自己的衣櫥。兩個來源獨立，記住上次選擇。

## Cloudflare Pages 安全標頭

Cloudflare 維持原建置指令，不用在後台另填標頭。只有 production 且 base 為 / 才輸出 dist/_headers。GitHub Pages 繼續用 /DWear/。Vite preview 會套用本機標頭，開發伺服器不受影響。先測根目錄再建置 GitHub Pages，因為第二次建置會取代 dist。

~~~powershell
npm.cmd run build -- --base=/
node tests/cloudflare-headers.mjs
node tests/sdk.mjs cloudflare
npm.cmd run build
node tests/sdk.mjs pages
~~~

詳見[發布計畫](docs/CLOUD_RELEASE.md)。登入相容性已由使用者確認，正式 Cloud Sync 維持關閉。

## 啟動

建議 Node.js 22.12+ 或 Node.js 24，使用 npm。從專案根目錄執行。首次建立環境或依賴變更時才需要 npm ci。

```powershell
npm.cmd ci
npm.cmd run dev
```

預設網址為 [Wardrobe](http://127.0.0.1:5173/#/wardrobe)、[Today](http://127.0.0.1:5173/#/today) 和 [Journal](http://127.0.0.1:5173/#/journal)。若預設連接埠已被使用，請依終端機實際列出的 Local 網址開啟。按 Ctrl+C 停止該終端機的開發服務。

## B.3 資料管理 · 2026-12-21 已結案

0.5.0-alpha.4 本機檢查 165/165。使用者在 DWear-Test 套用 20261221000300_restore.sql 後，集中驗收得到 **B.3 REAL PASS**。正式 Supabase 尚未完成權限驗收，正式網站的雲端同步保持關閉。

Menu → Data & Storage 可查看帳號、去重圖片容量、待送與衝突數量。登入後使用 Review import 核對 Guest 來源與目的地。一般網站只做本機匯入。原 Data & Backup 入口保留。正式同步關閉。[DWear-Test 集中驗收](docs/security/SYNC_TEST.md) 已完成，無需重跑。另見 [SQL 審查](docs/security/RESTORE_REVIEW.md) 及 [獨立來源發布計畫](docs/CLOUD_RELEASE.md)。

- [移轉、復原點與衝突](docs/DATA_MIGRATION.md)
- [本機與 DWear-Test 操作](docs/security/SYNC_TEST.md)
- 先執行 npm.cmd run build，再執行 npm.cmd run test:management。模擬預覽使用 npm.cmd run preview:sync，先在 [Guest](http://127.0.0.1:4213/DWear/?guest#/wardrobe) 加入示範資料，再開 [模擬帳號](http://127.0.0.1:4213/DWear/)。

## B.2 同步測試

一般開發與正式建置維持 Cloud Sync 關閉。選擇以下獨立入口，請只用人工資料。

- 執行 `npm.cmd run preview:sync`，在 [本機模擬](http://127.0.0.1:4213/DWear/) 的 Menu 查看狀態、上次成功時間及 Sync now。模擬端只存在本機記憶體。
- 先 build 再執行 `npm.cmd run test:sync`，以 Chrome 模擬多裝置、斷線復原、圖片驗證、衝突及帳號隔離。
- [DWear-Test 手動驗收](docs/security/SYNC_TEST.md) 使用受限的 PowerShell 測試入口，僅在核對測試主機與明確同意後寫入測試專案。B.2 已結案。使用者已完成 DWear-Test 真實同步手動驗收 10/10。另行重跑的本機回歸 60/60、SDK 6/6、B.1 離線安全 25/25、同步模擬 21/21 均通過。正式站同步保持關閉。
- [同步架構、狀態及上線前條件](docs/CLOUD_SYNC.md) 說明舊帳號資料與還原備份的保護機制。Guest 不會自動移轉。

## 登入與訪客

1. 未設定 Supabase 時可直接使用 Guest。若要測試登入，在 D:\Github\DWear 將 .env.example 複製為 .env.local（已有檔案時直接編輯，避免覆蓋）。在 VITE_SUPABASE_URL 填入專案 HTTPS URL，VITE_SUPABASE_PUBLISHABLE_KEY 填入公開的 sb_publishable_ 金鑰。只使用這兩項設定，勿放入後端機密。
2. 重新啟動 npm.cmd run dev，開啟 http://127.0.0.1:5173/。正式建置請重新執行 npm.cmd run build 與 npm.cmd run preview -- --port 4204 --strictPort，開啟 http://127.0.0.1:4204/DWear/。另一個可用的正式預覽連接埠是 4173。以 127.0.0.1 開啟，勿換成 localhost 或其他連接埠。
3. 右上 Menu → Sign in → Continue with Google。授權後應回到原本路由，重新整理確認登入仍在。用非私密測試衣物驗收，切換帳號前請 Sign out。Continue as guest 不會搬移訪客資料。Cloud Sync 尚未啟用，同一帳號在不同來源、裝置或瀏覽器不會看到相同衣櫥。
4. GitHub Pages 由使用者於 Settings → Secrets and variables → Actions → Variables 設定同名的兩個 Repository Variables。建置後公開可讀，僅能使用公開值。GitHub Pages 回傳網址為 https://abin4ni.github.io/DWear/。未填變數時仍可部署訪客模式。
5. Cloudflare Pages 使用 npm run build -- --base=/，輸出 dist。Supabase 與程式皆需允許 https://dwear.pages.dev/，保留舊站與本機網址，不加入預覽分支萬用字元。Cloudflare 建置後執行 node tests/sdk.mjs cloudflare，預設 GitHub Pages 建置後執行 node tests/sdk.mjs pages。兩者使用真實 SDK 與模擬 Auth 回應。新舊站的本機資料分開保存，登入不會搬移舊衣櫥或開啟正式同步。
5. 專案固定使用官方 @supabase/supabase-js 2.120.1。Vite 將套件打包為同源 JavaScript，設定有效且瀏覽器在線時載入。登入服務需可連線。授權採 PKCE，回傳在 React 掛載前處理，成功後由 SDK 管理工作階段，登入與還原以服務端 getUser 驗證。詳見 [帳號與安全規劃](docs/security/ACCOUNT_ISOLATION.md)。
6. npm test 另建 guest-test 產物，無須修改 .env.local。tests/auth.mjs 建立記憶體版本，以模擬 SDK 和授權回應測試。正式建置保留現有設定。測試不對正式服務發送私人資料。
7. 已有有效的本機設定時，先執行 npm.cmd run build，再執行 npm.cmd run test:sdk。這會另以 Chrome 載入 dist 的實際 SDK，攔截授權請求並模擬回應，核對 PKCE、工作階段還原、更新與登出。真實 Google 登入請依第 2、3 步另行驗收。

## B.1 安全基礎 · 2026-12-21 已結案

使用者已完成真實 Google OAuth 複驗，並在獨立 **DWear-Test** 完成 14/14 組實際權限驗收。第一輪通過資料表 10 組與 Tombstone 2 組。改善 Storage 測試工具後，A、B 各通過 1 組。重測未修改 SQL 或放寬政策。另通過 25 項資料表安全結構與 4 項 Migration／Storage 結構檢查，29 條 RLS 政策數量符合預期。

**正式 Supabase 的 RLS 與 Storage 權限未驗證。** 私人衣物、圖片、收藏與日誌仍留在本機，雲端同步未啟用。

- 見 [Dashboard 設定與 SDK 安裝](docs/security/SUPABASE_SETUP.md)、[交易式 migration](supabase/migrations/20261220000100_dwear_foundation.sql)、[帳號隔離與同源風險](docs/security/ACCOUNT_ISOLATION.md)。
- 執行 `node tests/check-foundation.mjs`、`node tests/check-cloud-launch.mjs` 與 `node tests/check-cloud-storage.mjs` 可離線檢查工具。[PowerShell 啟動工具](tests/Start-CloudPermissions.ps1) 會寫入合成資料，僅供另行授權的隔離測試環境使用。本次結案無須重跑。

## 使用

1. 按 Wardrobe 的 ＋。選擇或拖放一張 JPEG、PNG、WebP 或瀏覽器可解碼的 HEIC／HEIF（上限 25 MiB）。觸控裝置可按 Take photo，實際選項由系統提供。若 HEIC 無法解碼，請先匯出 JPEG 或 PNG。
2. 在 Original 查看原圖。Crop 可拖曳四角與選取範圍，也可聚焦角點後以方向鍵微調，按 Apply crop 套用。素色背景可試 Remove background 並調整容差。Result 顯示儲存效果。若邊緣不理想，取消勾選可保留裁切，Use original 會重設裁切和去背，也可直接換成透明圖片。
3. 按 Next 選分類，按需填寫名稱、次分類、顏色、袖長、保暖程度與逗號分隔的標籤，按 Save to wardrobe。預設 Medium 與 Available。關閉未儲存的編輯會先詢問。
4. 滑動、拖曳、箭頭、圓點或鍵盤左右鍵可切換。按中央個人衣物或名稱可查看、編輯、標記 Laundry 或確認刪除。搜尋限定目前來源，支援名稱、顏色、分類、狀態及標籤。
5. Today 需要至少一件可用上身（Tops 或 Outerwear）和一件 Bottoms。鞋子可選。Laundry 不參與搭配。只有一套時仍可查看，有其他組合才能 Random。寬螢幕兩側 Daily Pick 可各自換裝並帶入 Today。上身與下身可分別鎖定。愛心可儲存或取消完整搭配。收藏按來源和衣物 ID 去重，改名會同步更新。缺件、分類不相容或送洗時會保留收藏並停用載入。
6. 點 Today 標題下方的天氣圖示開啟 Weather styling。
7. Wear today 顯示日期、衣物與有效的天氣設定。確認才會寫入日誌。裝置本機日期每天共用一筆，切換示範與個人來源也須確認才能取代。開啟 Today、按愛心、Random 都不會新增日誌。
8. 在 Journal 按金點日期查看紀錄，透過 Edit entry 修改衣物或確認刪除。當天要重新記錄天氣與完整搭配時，回 Today 再按 Wear today。Favorites 依來源切換，Load on Today 可載入整套衣物並清除原先的鎖定。
9. Insights 只計算個人穿著。使用率等於現有個人衣物中至少記錄一次的件數除以現有總件數，四捨五入為整數百分比。空衣櫥顯示破折號。已刪除衣物的歷史仍計入日誌筆數，但不列入現在的衣物排行。

## 備份與還原

- 在右上選單開啟 Data & Backup，按 Export backup 取得 DWear-backup-YYYY-MM-DD.dwear。檔案含個人衣物、原始照片、處理圖、收藏、日誌、來源與天氣設定，可能含位置及相片中繼資料。**檔案未加密**，請保存在私人的安全位置，勿放入專案或驗收 ZIP。
- 請關閉其他 DWear 分頁，先匯出現況。Choose backup 選取自己的檔案，核對衣物、圖片、收藏、日誌筆數，按 Review restore 後再按 Replace all data。會完整取代這個瀏覽器的 DWear 資料，沒有合併功能。成功後自動重新載入。如原本設定為 Auto，重新載入後依原有規則更新天氣。
- 格式 v2 索引含 owner，舊 v1 備份僅 Guest 可讀。檔案由 80 位元組標頭、UTF-8 JSON 索引及依序排列的去重圖檔組成。標頭記錄簽名、索引長度與 SHA-256，索引存格式版本、App 版本、建立時間與圖片大小、類型、雜湊值。整檔上限 1 GiB、索引 16 MiB、單圖 25 MiB。僅解析資料，校驗可發現損壞，無法證明來源。HEIF 原圖保留原始位元組，顯示圖需能解碼。
- 先驗證格式、欄位、圖片與參照，再以一筆 IndexedDB 交易取代四個儲存區。原有 localStorage 偏好在提交前寫入，遇錯誤會中止並回復先前值。兩種儲存機制無法保證斷電或其他分頁同時寫入時的跨儲存原子性。大檔受裝置記憶體、可用空間與瀏覽器下載限制。

## Weather Styling 與 Smart Random

1. Auto 可輸入城市後搜尋、選取地點，也可按 Use my location 授權單次定位。定位拒絕或無法連線時可選 Manual。Refresh 會更新已選地點的預報，旅行後請重新定位或改選城市。
2. Manual 在同一溫度計拖曳低溫與高溫，範圍 −10 至 45°C。鍵盤用 Tab 切換控制點、方向鍵微調。起始 18 至 26°C 是手動設定初值。
3. Runs cold、Normal、Runs hot 對推薦溫度分別修正 −3、0、+3°C。顯示的天氣維持原值。開啟 Style outfits for the weather 後按 Apply，天氣旁會出現金點。關閉開關可保留溫度顯示與一般 Random。取消、Escape、點遮罩均捨棄草稿。
4. Today 與左右 Daily Pick 使用同一來源。最高溫決定上身與下身的保暖、袖長評分，次分類與標籤中的羊毛、透氣等關鍵字微調評分。最低溫低於 22°C 或日夜溫差達 8°C 時考慮外套，以文字顯示建議。缺少 Tops 時仍可沿用既有外套作為上身。衣物不足時會選最合適的現有單品或顯示提示。鎖定的上下身優先保留。
5. 天氣模式會依來源、當地日期及有效條件記住當日搭配。重新整理後會再次核對單品是否可用。鎖定僅在本次操作期間有效，愛心收藏會儲存在瀏覽器。

### 天氣資料與隱私

- 預設不定位、不請求天氣。Auto 搜尋時將輸入的地名傳給 Open-Meteo Geocoding，取得預報時只以經緯度和預報參數查詢。裝置經緯度取到小數點後兩位。外部請求不夾帶衣物、照片、標籤或偏好。切換 Manual 並套用會移除已選的自動地點與預報。
- [Open-Meteo](https://open-meteo.com/) 免費端點供非商業用途，無需金鑰。城市資料來源 GeoNames。每日預報依回傳時區判斷日期，正常快取一小時。單次網路請求逾時 9 秒，背景更新失敗後 10 分鐘重試。同日暫用已有快取並顯示提示，跨日失效後回到一般 Random，取得有效預報再恢復。

## 照片與儲存範圍

- 照片在瀏覽器內解碼與處理。工作圖最長邊 1280 px，維持比例，不放大小圖。預覽以 WebP 品質 0.86 編碼，不支援時由瀏覽器回退 PNG。原始檔獨立保留，可能帶有拍攝位置等中繼資料。平色去背的限制見[參考與評估](COMPONENT_REFERENCES.md)。
- IndexedDB `dwear-wardrobe` schema v2 沿用 v1 的 `garments` 與 `images`，由 `onupgradeneeded` 新增 `favorites` 與 `journal`。圖片用 SHA-256 去重。日誌快照保留當時的衣物欄位、處理圖參照與有效天氣。刪除衣物時檢查原圖、處理圖與日誌 `refs` 索引，最後一個參照消失才移除圖片。若要清除歷史圖片，請同時刪除或修改所有引用該圖片的日誌。多分頁修改衝突請先重新整理。
- localStorage 保存來源偏好、天氣設定與最近預報，以及每個來源最近一套天氣搭配的條件與衣物 ID。資料跟隨同一個瀏覽器設定檔與 origin（協定、主機、連接埠）。開發、預覽及正式站的衣櫥各自獨立。同一個 GitHub Pages 網域的其他路徑共用 origin，路徑無法提供私密隔離。請使用 HTTPS 或 localhost／127.0.0.1。
- 正式站沒有同步或雲端備份。請定期匯出並保留相簿原檔。清除網站資料、無痕瀏覽結束或瀏覽器回收空間都可能使衣櫥消失。讀取受阻請允許網站儲存後按 Retry，容量不足請先釋放空間再試。

## 建置與本機驗收

```powershell
npm.cmd run typecheck
npm.cmd run build
npm.cmd test
```

Build 包含 TypeScript 檢查。測試以 playwright-core 啟動已安裝的 Chrome 和臨時 Vite preview，讀取獨立測試建置。若使用 Edge，可先設定 `$env:BROWSER_CHANNEL = 'msedge'`。測試使用獨立設定檔與公開示範圖，本版驗收資料存放於 `D:\Github\DWear.local\ProjectArchive\DWear\V0.5.0-B.3`，與網站專案平行。自動化測試暫存於該版本的 .work/，交付只選取代表性畫面和核准的測試紀錄。npm test 包含可重複的模擬預報，實際連線另執行 `node tests/live-weather.mjs`，使用固定臺北市座標。手動瀏覽可執行 `npm.cmd run preview`。驗收歸檔方式見 AGENTS.md。

## GitHub Pages 部署

開發服務維持根路徑。正式建置和預覽使用 `/DWear/`。執行 `npm.cmd run build` 後再執行 `npm.cmd run preview`，開啟 [本機正式預覽](http://127.0.0.1:4173/DWear/)。使用 `#/today`、`#/wardrobe`、`#/journal` 連結，讓每次重新整理都讀取同一份 index.html。新增 public 素材時，React 內的路徑需加上 `import.meta.env.BASE_URL`。

1. 在 [Settings → Pages](https://github.com/abin4ni/DWear/settings/pages) 將 Build and deployment 的 Source 設為 GitHub Actions。專案已有部署流程，不需另建範本。
2. 使用 GitHub Desktop 開啟含有 package.json 的外層 DWear 專案。檢查 main 的變更，確認包含 .github/workflows/deploy.yml，並排除私人檔案。準備好公開新版時，由使用者 Commit 和 Push。
3. main 收到 Push 後，[Deploy DWear to GitHub Pages](https://github.com/abin4ni/DWear/actions/workflows/deploy.yml) 使用 Node.js 24 執行 npm ci、型別檢查與 Vite 建置，只部署 dist/。手動重跑可在 Actions 對該流程選 Run workflow，分支選 main。
4. 部署成功後開啟 [DWear](https://abin4ni.github.io/DWear/)，分別重新整理三個頁面並確認服裝與 Logo 顯示。

## 目錄與資料

| 位置 | 用途 |
| --- | --- |
| src/App.tsx、src/main.tsx | 初始化、共用導覽、雜湊路由、選取與收藏狀態 |
| src/pages/ | Wardrobe、Today、Journal 的畫面與樣式 |
| src/components/ | 衣架、搭配、來源切換、圖片預覽、裁切與編輯對話框 |
| src/data/ | 衣物型別、示範資料、搭配規則、IndexedDB、快照、統計、備份及狀態管理 |
| src/auth/ | Supabase Client、回傳處理與本機擁有者範圍 |
| src/weather/ | 天氣服務、快取、設定視窗與溫度計 |
| src/images/ | 檔案檢查、解碼、縮放、裁切、壓縮與去背 Worker |
| src/styles/ | 共用色彩、間距、陰影、動態與斷點 |
| public/brand/、public/demo/ | 已確認的透明 Logo 與示範 WebP |
| tests/ | 既有功能回歸、個人衣櫥、推薦、模擬及實際天氣連線、日誌、遷移和備份回復 |
| .local/ | 僅限本機的參考圖，Git 排除 |

只把可公開的靜態素材放進 public/。Vite 會將該資料夾複製到 dist/，即使檔案被 Git 忽略也一樣。私人資料與機密金鑰不得放入公開素材或前端程式。

## 版本

[設計系統](DESIGN_SYSTEM.md) · [參考素材](COMPONENT_REFERENCES.md) · [版本紀錄](CHANGELOG.md) · [後續規劃](ROADMAP.md)

本機開發與驗收。由使用者以 GitHub Desktop 檢視、Commit 及 Push。推送到 main 會觸發公開部署。

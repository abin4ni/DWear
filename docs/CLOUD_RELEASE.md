# DWear 正式同步發布計畫

## V0.5.0-C.1 · Cloudflare Pages 部署核對（同步關閉）

沿用已部署的 [dwear.pages.dev](https://dwear.pages.dev/)。依 alpha.5 交接，Google 登入、正式標頭 4/4、00300 與 PRODUCTION SMOKE PASS 已完成。下方早期規劃為歷史紀錄。本階段不重建專案、不執行 SQL 或權限寫入測試，也不執行 CLOUD_LAUNCH 的啟用步驟。

1. Pages 專案沿用 main、儲存庫根目錄、Node 22.12+ 或 24。Build command 用 `npm run build -- --base=/`，Output directory 用 `dist`。GitHub Pages 保留 `npm run build` 與 `/DWear/`。兩者共用程式碼，本機後一次建置會取代 dist。
2. Production 的 `VITE_SUPABASE_URL` 填 `https://maowwyeuvzlavceyofwv.supabase.co`，`VITE_SUPABASE_PUBLISHABLE_KEY` 用同專案的公開 publishable key。兩者供登入使用。勿填 secret、service role 或 Google secret。Production 和 Preview 都移除 `DWEAR_CLOUD_SYNC`，Preview 不提供正式 Auth 設定。DWear-Test 僅用隔離測試工具。
3. 正式 Supabase 的 Authentication → URL Configuration 核對 [Redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls) 包含 `https://dwear.pages.dev/` 與 `https://abin4ni.github.io/DWear/`，保留尾斜線，不加 hash 或預覽萬用字元。登入後由前端恢復分頁。測試專案不加入正式站網址。
4. 既有 Google 登入已通過，沿用同一 Supabase 專案無須更換 OAuth client。依 [Google 設定](https://supabase.com/docs/guides/auth/social-sign-in/auth-google) 核對 JavaScript origin 為 `https://dwear.pages.dev`，Google redirect URI 維持 `https://maowwyeuvzlavceyofwv.supabase.co/auth/v1/callback`。
5. 使用者日後發布新版後，核對首頁 HTTP 200、CSP、Referrer-Policy、X-Content-Type-Options、X-Frame-Options。切換 Wardrobe、Today、Journal 並重整，確認圖片與 Console。用專用帳號登入、重整、登出，確認返回根網址、Guest 資料保留且同步關閉。用示範資料檢查 Favorites、Insights、Backup。兩站的 IndexedDB 分開，換站前在舊站匯出 .dwear，於相同身分還原並核對，保留舊站資料。

本機隔離檢查用 `node tests/check-deployment.mjs`。兩種建置的 SDK 與 CSP 測試順序見 [README](../README.md)。

## 2026-12-21 · Cloud Sync Launch · 0.5.0-alpha.5

本機候選版已加入正式站專用建置開關、每個帳號與裝置的同意流程、暫停與恢復，以及舊資料移轉審查。正式環境結構與核心權限抽測由使用者完成。新前端尚未部署，正式跨裝置與實機 Safari 待驗收。詳見[啟用方式與驗收](‌CLOUD_LAUNCH.md)。

## 先前版本紀錄

2026-12-21 · 0.5.0-alpha.4 · 使用者已部署 https://dwear.pages.dev/ 並完成 Google 登入驗收。CSP 已在本機整合，正式站套用後仍待驗證。正式同步關閉。

## 目前狀態

- 保留 GitHub Repository 與舊站。Cloudflare 根目錄建置由 Vite 產生靜態資源規則，適用 /*。未採用外部回報端點，以免傳出瀏覽器或 OAuth 網址。先前試驗使用本機 Chrome 強制模式，這次沿用同一政策。下一次主分支自動部署會直接強制執行。若使用 Pages Functions 或另設回應標頭，需重新核對是否套用。
- 腳本、樣式表與 Worker 限本站。啟動畫面只允許 margin:auto 這個樣式屬性雜湊，改動該屬性需同步檢查。圖片限本站、data: 和 blob:。連線限本站、兩個 Open-Meteo API，以及通過驗證的 Supabase 專案來源。登入使用頂層導向，未允許任意第三方腳本。Cloudflare 自動插入的分析腳本可能被擋，先查是否需要該服務。
- 部署後核對首頁 HTTP 回應中的 Content-Security-Policy、Referrer-Policy、X-Content-Type-Options、X-Frame-Options，確認只有一份預期政策。再核對 Google 登入、重新整理、登出、天氣及人工圖片上傳。若出現阻擋，先記錄指令名稱和必要來源，不貼登入網址或憑證。若嚴重影響使用，回復前一份已驗收的 Cloudflare 部署，保留本機衣櫥和備份。
- 參考 https://developers.cloudflare.com/pages/configuration/headers/ 。正式資料庫、Storage、權限及實機 Safari 仍待驗收。

## 初始方案與發布條件（歷史規劃，進度以上方為準）

本機 main 的 .github/workflows/deploy.yml 在 main push 或 workflow_dispatch 使用 Node 24、npm ci、npm run build 及兩個公開 Repository Variables，把 dist 發布到 GitHub Pages。vite.config.ts 正式 base 是 /DWear/，路由用 hash。src/auth/session.ts 有精確可登入網址清單，只有 sync-test 啟用試驗傳輸。這是本機版本庫檢查，未查遠端 Dashboard 或宣稱最新部署已成功。

建議另建 **Cloudflare Pages Free** 的單一 DWear 專案，使用專屬的 https://<project>.pages.dev/。名稱仍需確認，無須購買網域。保留現有 GitHub Repo，僅授權這個 Repo。Pages Git integration 追蹤 main，靜態站可用 _headers。免費方案目前每月 500 次建置，上線前重查限制。前端搬遷不要求升級 Supabase，仍需按實際 Auth、圖片、儲存及流量配額評估。若日後想保留原 GitHub Actions 流程，也可獨立購買網域讓現有 Pages 綁定專用主機，但須另評估 CSP HTTP 標頭與 DNS 維護。

## 分段切換

1. **先用測試站**。新專案設定 Node 24、npm run build、輸出 dist、僅兩個公開變數。先用 DWear-Test 與人工資料，不把測試啟動器、密碼、Session 或私有憑證放上站。新 origin 的建置才改 base 為 /，保留舊站 /DWear/。檢查 Logo、靜態資產、重新整理及 hash 路由。不要發布 sync-test 建置。不要讓預覽分支獲得正式登入權限。
2. **登入與瀏覽器安全**。新正式網址確定後，需另經批准才更新程式 allowed、Supabase Site URL 與完整 Redirect URLs，保留過渡期舊網址。Google OAuth 的授權重新導向仍按 Supabase 控制台核對 Auth callback，若設定 JavaScript origins 另加確切新來源。限制正式回呼，不使用預覽萬用字元。測 PKCE、取消、重放、重新整理、登出和 A/B 隔離。請勿透過 URL 傳送權杖或複製瀏覽器 Session。
3. **安全標頭**。靜態 _headers 先採 Content-Security-Policy-Report-Only，依測試結果再強制。從 default-src 'self'、script-src 'self'、object-src 'none'、base-uri 'none'、frame-ancestors 'none' 起步。connect-src 只准本站、確切 Supabase API、api.open-meteo.com 與 geocoding-api.open-meteo.com。圖片限必要本站、blob: 和必要 data:。檢查現有 inline style、字型、預覽、備份及天氣。不要解除 script 限制或記錄 OAuth 查詢字串。另設 Referrer-Policy no-referrer、X-Content-Type-Options nosniff，測試相機與定位權限。維持 HTTPS，未來 Service Worker 限本站範圍，排除 Auth、私有 API、備份和個人照片的通用快取。本版沒有實作 PWA。
4. **本機資料搬遷**。同一主機的不同路徑共用 origin。新主機不能直接讀取舊站 IndexedDB。先保留舊站和匯出入口，不做強制跳轉。逐裝置、瀏覽器和身分在舊站匯出 .dwear，另存受保護的離線副本。先處理未完成工作與衝突，備份不包含同步佇列或登入狀態。新站已有資料時先備份，勿直接取代。格式 1 只在 Guest 還原，格式 2 須與原 owner 相符。Guest 先以 Guest 還原，再由同一瀏覽器登入並 Review import。帳號資料須登入同一 UUID、核對備份與範圍、在待審查流程確認，逐項核對圖片、衣物、收藏、日誌和偏好。不得自動上傳、跨帳號併入或刪除舊站資料。舊站有多份互異資料時保留各備份，沒有一般合併保證。
5. **放行及回復**。DWear-Test 已於 2026-12-21 取得 B.3 REAL PASS。Cloud Sync Launch 的獨立來源和登入已完成，雲端資料傳輸尚未放行。正式環境須另經授權建立及驗證 B.1、恢復版本與 private bucket，使用受控普通帳號另訂驗收，不能用這支排除正式主機的工具直接測正式站。正式版尚需獨立實作受控的正式傳輸和使用者 opt-in，不能直接翻轉 sync-test。獨立 origin、政策、CSP、OAuth、權限、實機 Safari、備份復原及明確同意全部通過才小量開放。部署後由使用者在網站驗收體驗。失敗時關閉新增同步、保留待送資料與新舊站本機副本，退回可用前端，禁止以舊資料直接覆蓋新站。

## 查核來源

[Git 連接](https://developers.cloudflare.com/pages/configuration/git-integration/) · [標頭](https://developers.cloudflare.com/pages/configuration/headers/) · [方案限制](https://developers.cloudflare.com/pages/platform/limits/) · [Supabase Redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls) · [Google OAuth](https://supabase.com/docs/guides/auth/social-login/auth-google) · [同源政策](https://developer.mozilla.org/en-US/docs/Web/Security/Defenses/Same-origin_policy) · [Service Worker 註冊](https://developer.mozilla.org/en-US/docs/Web/API/ServiceWorkerContainer/register)。

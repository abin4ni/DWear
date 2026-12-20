# DWear · Daily Wear

V0.2.0 可將衣物照片存入瀏覽器，依分類、標籤搜尋及隨機搭配。初次開啟顯示 Demo Collection（11 件服裝與 1 雙鞋），可在標題下方切換 My Wardrobe。第一次儲存衣物就會切到自己的衣櫥。兩個來源獨立，記住上次選擇。

## 啟動

建議 Node.js 22.12+ 或 Node.js 24，使用 npm。從專案根目錄執行。首次建立環境或依賴變更時才需要 npm ci。

```powershell
npm.cmd ci
npm.cmd run dev
```

預設網址為 [Wardrobe](http://127.0.0.1:5173/#/wardrobe)、[Today](http://127.0.0.1:5173/#/today) 和 [Journal](http://127.0.0.1:5173/#/journal)。若預設連接埠已被使用，請依終端機實際列出的 Local 網址開啟。按 Ctrl+C 停止該終端機的開發服務。

## 使用

1. 按 Wardrobe 的 ＋。選擇或拖放一張 JPEG、PNG、WebP 或瀏覽器可解碼的 HEIC／HEIF（上限 25 MiB）。觸控裝置可按 Take photo，實際選項由系統提供。若 HEIC 無法解碼，請先匯出 JPEG 或 PNG。
2. 在 Original 查看原圖。Crop 可拖曳四角與選取範圍，也可聚焦角點後以方向鍵微調，按 Apply crop 套用。素色背景可試 Remove background 並調整容差。Result 顯示儲存效果。若邊緣不理想，取消勾選可保留裁切，Use original 會重設裁切和去背，也可直接換成透明圖片。
3. 按 Next 選分類，按需填寫名稱、次分類、顏色、袖長、保暖程度與逗號分隔的標籤，按 Save to wardrobe。預設 Medium 與 Available。關閉未儲存的編輯會先詢問。
4. 滑動、拖曳、箭頭、圓點或鍵盤左右鍵可切換。按中央個人衣物或名稱可查看、編輯、標記 Laundry 或確認刪除。搜尋限定目前來源，支援名稱、顏色、分類、狀態及標籤。
5. Today 需要至少一件可用上身（Tops 或 Outerwear）和一件 Bottoms。鞋子可選。Laundry 不參與搭配。只有一套時仍可查看，有其他組合才能 Random。寬螢幕兩側 Daily Pick 可各自換裝並帶入 Today。上身與下身可分別鎖定。收藏只在本次頁面有效，受刪除、改分類或送洗影響的組合會移除。
6. Journal 僅保留入口，天氣為預留位置。

## 照片與儲存範圍

- 照片在瀏覽器內解碼與處理。工作圖最長邊 1280 px，維持比例，不放大小圖。預覽以 WebP 品質 0.86 編碼，不支援時由瀏覽器回退 PNG。原始檔獨立保留，可能帶有拍攝位置等中繼資料。平色去背的限制見[參考與評估](COMPONENT_REFERENCES.md)。
- IndexedDB `dwear-wardrobe` schema v1 以 `garments` 存 UUID、分類屬性、狀態、建立與更新時間及原圖／結果鍵。`images` 以 SHA-256 為鍵存 Blob。一次交易寫入，完全相同的內容重用。刪除時透過兩個索引確認最後一筆參照消失才清除圖片。啟動只讀處理圖與衣物資訊。升級在 `onupgradeneeded` 依舊版本逐步執行。多分頁修改衝突請先重新整理。
- localStorage 只存衣櫥來源偏好。資料跟隨同一個瀏覽器設定檔與 origin（協定、主機、連接埠）。開發、預覽及正式站的衣櫥各自獨立。同一個 GitHub Pages 網域的其他路徑共用 origin，路徑無法提供私密隔離。請使用 HTTPS 或 localhost／127.0.0.1。
- 沒有同步、雲端備份或資料匯出。保留相簿原檔。清除網站資料、無痕瀏覽結束或瀏覽器回收空間都可能使衣櫥消失。讀取受阻請允許網站儲存後按 Retry，容量不足請先釋放空間再試。

## 建置與本機驗收

```powershell
npm.cmd run typecheck
npm.cmd run build
npm.cmd test
```

Build 包含 TypeScript 檢查。測試以 playwright-core 啟動已安裝的 Chrome 和臨時 Vite preview，讀取最新 dist/，結束後關閉測試服務。若使用 Edge，可先設定 `$env:BROWSER_CHANNEL = 'msedge'`。示範版截圖在 .local/screenshots/。個人衣櫥測試在 .local/v0.2/ 使用獨立瀏覽器設定檔與公開示範圖，重啟 Chrome 驗證資料後清除測試設定檔，留下截圖與 personal-results.json。手動瀏覽可執行 `npm.cmd run preview`。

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
| src/pages/ | Wardrobe 與 Today 的畫面與樣式 |
| src/components/ | 衣架、搭配、來源切換、圖片預覽、裁切與編輯對話框 |
| src/data/ | 衣物型別、示範資料、搭配規則、IndexedDB 及狀態管理 |
| src/images/ | 檔案檢查、解碼、縮放、裁切、壓縮與去背 Worker |
| src/styles/ | 共用色彩、間距、陰影、動態與斷點 |
| public/brand/、public/demo/ | 已確認的透明 Logo 與示範 WebP |
| tests/smoke.mjs、tests/personal.mjs | 既有功能回歸、個人衣櫥與儲存錯誤情境 |
| .local/ | 僅限本機的參考圖、測試截圖，Git 排除 |

只把可公開的靜態素材放進 public/。Vite 會將該資料夾複製到 dist/，即使檔案被 Git 忽略也一樣。私人資料與金鑰不得放入公開素材或前端程式。

## 版本

[設計系統](DESIGN_SYSTEM.md) · [參考素材](COMPONENT_REFERENCES.md) · [版本紀錄](CHANGELOG.md) · [後續規劃](ROADMAP.md)

本機開發與驗收。由使用者以 GitHub Desktop 檢視、Commit 及 Push。推送到 main 會觸發公開部署。

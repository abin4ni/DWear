# DWear · Daily Wear

個人數位衣櫥的本機示範版。V0.1.0 預設進入 Wardrobe，使用 11 件示範服裝與 1 雙搭配用白鞋。沒有帳號、遠端資料庫或外部 API，所有互動狀態在重新整理後重設。

## 啟動

建議 Node.js 22.12+ 或 Node.js 24，使用 npm。從專案根目錄執行。首次建立環境或依賴變更時才需要 npm ci。

```powershell
npm.cmd ci
npm.cmd run dev
```

預設網址為 [Wardrobe](http://127.0.0.1:5173/#/wardrobe)、[Today](http://127.0.0.1:5173/#/today) 和 [Journal](http://127.0.0.1:5173/#/journal)。若預設連接埠已被使用，請依終端機實際列出的 Local 網址開啟。按 Ctrl+C 停止該終端機的開發服務。

## 使用

1. 在 Wardrobe 左右拖曳或滑動，點箭頭、圓點或兩側衣物也可切換。鍵盤聚焦衣架或箭頭後可按左右鍵。底部分類會同步更新可選衣物。搜尋支援英文名稱、顏色與分類。
2. 寬螢幕左右各有一組 Daily Pick，按 Random 可獨立換裝。點擊整套可帶入 Today。直向平板和手機以主衣物為優先。
3. Today 可單獨切換或鎖住上衣與下身。Random 只變更未鎖定的位置。按愛心後可從右上選單找回這次瀏覽收藏的搭配。
4. 加號目前顯示功能說明。天氣與溫度僅預留位置。Journal 只有路由與空白狀態。

## 建置與本機驗收

```powershell
npm.cmd run typecheck
npm.cmd run build
npm.cmd test
```

Build 會再執行 TypeScript 檢查。測試以 playwright-core 啟動已安裝的 Chrome 和一次性的 Vite preview，讀取最新 dist/，測試結束會關閉測試服務。若使用 Edge，可先設定 `$env:BROWSER_CHANNEL = 'msedge'`。截圖輸出至 .local/screenshots/。若要手動瀏覽已建置版本，執行 `npm.cmd run preview`。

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
| src/components/ | Rack、Pick、Outfit、Panel、Icon 和各自樣式 |
| src/data/wardrobe.ts | 示範資料、分類、循環切換與隨機搭配 |
| src/styles/ | 共用色彩、間距、陰影、動態與斷點 |
| public/brand/、public/demo/ | 已確認的透明 Logo 與示範 WebP |
| tests/smoke.mjs | 本機瀏覽器驗收 |
| .local/ | 僅限本機的參考圖、測試截圖，Git 排除 |

只把可公開的靜態素材放進 public/。Vite 會將該資料夾複製到 dist/，即使檔案被 Git 忽略也一樣。私人資料與金鑰不得放入公開素材或前端程式。

## 版本

[設計系統](DESIGN_SYSTEM.md) · [參考素材](COMPONENT_REFERENCES.md) · [版本紀錄](CHANGELOG.md) · [後續規劃](ROADMAP.md)

本機開發與驗收。由使用者以 GitHub Desktop 檢視、Commit 及 Push。推送到 main 會觸發公開部署。

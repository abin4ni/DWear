# DWear 本機開發規則

- 只使用這個獨立 Git 根目錄。禁止建立巢狀專案或修改其他專案。
- 每次介面工作先讀取 ~/WebDesignStandards/README.md、相關規範與本專案 DESIGN_SYSTEM.md，並遵守已確認的品牌板。若共用規範無法讀取，回報限制。新參考先列在 COMPONENT_REFERENCES.md，再由使用者決定是否採用。
- 維持 React、TypeScript、Vite 和 CSS Modules，優先用 transform。範圍以使用者當次指定版本為準，驗收後停止。
- 私人照片、使用者資料僅留在本機，不放進專案或驗收包。既有 .local/ 僅作受 Git 排除的暫存來源。機密不得放入原始碼或 public/。發佈用圖片只允許審核後的品牌與示範素材。
- 確認遠端存在才設定 origin。不得自行 stage、commit、push、發布 Pages、建立 PR 或合併遠端分支。由使用者透過 GitHub Desktop 處理版本。
- 完成後執行 npm run build 與 npm test。回報本機網址、變更、功能測試、Console、裝置截圖、限制、下一版建議與建議 commit 訊息，更新 CHANGELOG.md。

## 每版驗收資料歸檔

- D:\Github\DWear 只保存網站開發程式碼、公開素材、測試程式及專案文件。正式驗收資料庫固定為 D:\ProjectArchive\DWear，不再使用 D:\Github\DWear.local 作為正式封裝位置。網站開發仍限於專案根目錄，外部歸檔只用於驗收資料。
- 每版完成後自動以實際版本號建立 D:\ProjectArchive\DWear\VX.Y.Z\，內含 Screenshots、TestResults、ReleaseNotes 及 DWear-vX.Y.Z-review.zip。先複製再核對，保留來源與歷史版本，避免同名覆蓋。只整理既有版本時不重跑測試。若寫入受限，明確記錄未歸檔的位置，不能將暫存副本視為已正式歸檔。
- Screenshots 依示範與個人衣櫥測試分組，收錄 Desktop、iPad 橫直向、iPhone 等裝置的 Today、Wardrobe、新增 Modal、原圖、裁切、相同範圍的去背前後、回退、詳細資訊、編輯及版本特有功能畫面。僅使用公開示範素材或合成測試資料。
- TestResults 收錄同版 build.log、tests.log、changes.txt 及相關結果。ReleaseNotes 收錄同版 CHANGELOG.md、開發摘要、已知限制、模擬裝置及未實測項目。標明補拍、引用來源與缺漏，不以其他版本的截圖或日誌補缺。
- 僅封裝清單內核准的檔案，排除私人照片、使用者資料、瀏覽器設定檔與資料庫、資料匯出、API Key、環境變數、node_modules、dist、舊版及暫存檔。不得整批壓縮專案或 .local。ZIP 內保留三個分類目錄，不重複封裝 ZIP。
- 比對來源與副本，重讀 ZIP 並逐檔驗證路徑、數量及 SHA-256。檢查 .gitignore 與 git status，交付報告列出版本資料夾和 ZIP 的完整本機路徑。驗收資料僅存本機。由使用者透過 GitHub Desktop 手動 Commit 與 Push。

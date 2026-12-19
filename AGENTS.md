# DWear 本機開發規則

- 只使用這個獨立 Git 根目錄。禁止建立巢狀專案或修改其他專案。
- 每次介面工作先讀取 ~/WebDesignStandards/README.md、相關規範與本專案 DESIGN_SYSTEM.md，並遵守已確認的品牌板。若共用規範無法讀取，回報限制。新參考先列在 COMPONENT_REFERENCES.md，再由使用者決定是否採用。
- 維持 React、TypeScript、Vite 和 CSS Modules，優先用 transform。範圍以使用者當次指定版本為準，驗收後停止。
- 本機原圖、照片、使用者資料與截圖留在 .local/。機密不得放入原始碼或 public/。發佈用圖片只允許審核後的品牌與示範素材。
- 確認遠端存在才設定 origin。不得自行 stage、commit、push、發布 Pages、建立 PR 或合併遠端分支。由使用者透過 GitHub Desktop 處理版本。
- 完成後執行 npm run build 與 npm test。回報本機網址、變更、功能測試、Console、裝置截圖、限制、下一版建議與建議 commit 訊息，更新 CHANGELOG.md。

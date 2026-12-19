# DWear 版本紀錄

## 0.1.0 · 2026-12-19 · 本機待驗收

- 初始化獨立 main 工作目錄、React、TypeScript、Vite、CSS Modules 與 Git 排除清單。已確認私人倉庫並設定 origin，沒有提交或發布。
- 由使用者正式品牌板擷取透明橫式 Logo 和分頁圖標，建立暖白展間、共用導覽與語意色彩。
- Wardrobe 提供 11 件示範衣物、左右箭頭、鍵盤、滑動、拖曳、篩選、搜尋與左右 Daily Pick。修正圓點區域攔截側邊 Random 的問題。
- Today 提供上下身切換、鎖定、隨機搭配與暫存收藏。Journal 保留路由。新增衣物及天氣保留入口或位置。
- npm run build 內的 tsc --noEmit 與 Vite build 通過。npm test 以本機 Chrome 驗證 1440 × 900、1180 × 820、820 × 1180、1024 × 768、390 × 844、375 × 667、667 × 375。頁面切換、滑鼠、觸控模擬、分類、搜尋、對話框、隨機搭配、鎖定、收藏、減少動態與版面檢查通過。未發現 Console、執行階段或 HTTP 錯誤。
- 桌面 Chrome 裝置模擬未涵蓋實體 iPhone、iPad 或 Safari。截圖在 .local/screenshots/。本次額外保留 .local/DWear-v0.1.html 離線快照，已測試斷網載圖、換衣與 Today 隨機搭配。快照不會隨後續修改自動更新。
- 等待使用者檢視。下一版尚未開始。

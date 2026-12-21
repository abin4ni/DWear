# DWear 參考素材

## V0.6-A.1 · Mobile navigation

使用者指定 Cadenza（abin4ni.github.io，b8ccb3e）index.html:9883–9896、5095–5407、5912–5948、16603–17167。移植 bottom-nav、createPillInteraction、pillMotion 的手機量測、玻璃與手勢至 AppShell、FloatingNav.module.css、pillMotion.ts。排除 Time Ring、學習模式及寬版導覽。圖示、路由、顏色與 dialog 生命週期由 DWear 提供。

## B.2 帳號同步選單

沿用 Account 與 Panel 的現有選單。同步狀態與手動操作的參照為 [狀態說明](docs/CLOUD_SYNC.md)，驗收圖位於本版外部 Screenshots 的 sync-*.png。全部為 Chrome 模擬及人工資料，未引入外部 UI、素材或動畫套件。

## V0.5.0-B.1 · 2026-12-20

- 不新增 UI。沿用 A 版 Google 登入與 Guest 操作。正式建置以 npm 固定 @supabase/supabase-js 2.120.1，由 Vite 打包並從站內載入。
- [Dashboard 指南](docs/security/SUPABASE_SETUP.md) 收錄 Storage、RLS 與同源政策參考。[編號 migration](supabase/migrations/20261220000100_dwear_foundation.sql) 已由使用者在 DWear-Test 套用並驗收，舊草案只供比較。正式 Supabase 權限未驗證。

## V0.5.0-A · 2026-12-20

- Login 與 Account 沿用本機標誌、Dialog、Panel 和既有色彩層級。以人工名稱與示範衣物擷取畫面。
- [Supabase JS 安裝](https://supabase.com/docs/reference/javascript/installing) · [PKCE](https://supabase.com/docs/guides/auth/sessions/pkce-flow) · [安全規劃與驗收矩陣](docs/security/ACCOUNT_ISOLATION.md)。固定 SDK 版本，不設定額外 Google 授權範圍。

## V0.4.0 · 2026-12-20 · Journal 與本機資料

- 依本版需求沿用既有標題、對話框、品牌色及示範衣物。Calendar 使用本機日期與原生按鈕。Favorites 使用來源選擇器與 Photo，Journal 使用 Outfit 及獨立外套縮圖。Insights 僅依穿著快照計算。
- Data & Backup 由內建 Blob、Web Crypto、IndexedDB 與原生檔案選擇器實作。格式及限制見 README。未新增 ZIP、圖表或日期套件。
- 驗收截圖採用專案公開圖與人工資料。驗收根目錄為 D:\Github\DWear.local\ProjectArchive\DWear。

## 已採用 · V0.1

| 素材 | 觀察與採用範圍 |
| --- | --- |
| 本機品牌板 brand-reference.png.png | 唯一正式 Logo 來源。原始圖 1448 × 1086。擷取上方組合，背景轉成透明，另擷取左側圖標。未重畫、未轉 SVG。UI 草圖中的文字 Logo 不沿用。 |
| image.webp，使用者確認的攝影風衣櫥視覺 | 以中央正面外套、後排衣物、左右 Daily Pick、暖白底、斜體標題與底部分類為主。將副標改為示範資料標示與數量。 |
| 螢幕擷取畫面 2026-12-19 233124.webp | 比對縮小版配置、導覽、兩側穿搭與精簡分類。保留衣物攝影質感與正式品牌板。 |
| ScreenRecording_12-19-2026 22-07-57_1.mp4 | 片長約 2.7 秒。抽樣 0.00、0.83、1.67、2.50 秒，觀察分別切換上下身與整套 shuffle。取用操作原則，未引入售價與購物流程。 |
| ScreenRecording_12-19-2026 22-07-16_1.mp4 | 片長約 5.67 秒。0–5 秒抽樣觀看衣物沿橫桿移動、側轉、放大及鏡頭回退。以 2D 素材和 CSS 透視實作，未重現完整 3D 模型與鏡頭軌跡。 |
| public/demo/ | 本次生成的 11 件示範衣物與 1 雙鞋，獨立透明 WebP。未使用使用者私人照片。 |

影片僅分析畫面，沒有逐格量測轉場或處理音訊。保留原始參考檔於本機或使用者原存放位置，不納入版本庫。

## V0.2.0 · 影像與儲存評估 · 2026-12-20

| 方案 | 評估與決定 |
| --- | --- |
| [IMG.LY background-removal-js](https://github.com/imgly/background-removal-js) 與 [Web 套件文件](https://github.com/imgly/background-removal-js/blob/main/packages/web/README.md) | 未採用。套件標示 AGPL-3.0，商用整合需確認授權義務及模型權重條款，其他授權可洽原廠。Web 文件列出約 40 MB、80 MB 的模型，預設另取 WASM 與模型資產，可自行託管。需另評估首載流量、推論記憶體與授權。 |
| [ONNX Runtime Web](https://onnxruntime.ai/docs/get-started/with-javascript/web.html) | 未採用。Chrome、Safari、iOS 的運算後端支援有別。不能假設裝置均可用 WebGPU 或具備跨來源隔離以啟用多執行緒。未在手機上執行模型或量測推論時間。 |
| [Canvas 編碼](https://developer.mozilla.org/en-US/docs/Web/API/HTMLCanvasElement/toBlob) 與 [Web Worker](https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API/Using_web_workers) | 已採用。自寫演算法從邊緣取樣，以各通道中位數估計背景，依容差搜尋四向相連區域並調整透明度。沒有第三方去背程式、模型、商用服務、金鑰或外站下載。Vite 將 Worker 同站打包到 /DWear/assets/。WebP 不支援時原生編碼回退 PNG。 |
| [IndexedDB 與瀏覽器儲存配額](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria) | 已採用。一般模式關閉重開可保留，實際保留時間與容量由瀏覽器及裝置決定。原圖不送至 GitHub 或第三方服務。 |

建議在對比明顯的單色背景拍攝，四周保留背景。圖案、相近色、陰影、封閉孔洞或主體貼邊可能造成殘留或誤刪。邊緣不一致、結果幾乎全空、Worker 失敗或超時會提示並回到未去背的預覽，可還原或上傳透明圖。

工作圖最大 1280 × 1280。此時 Worker 的 RGBA、佇列與訪問標記陣列合計約 14.1 MiB，另有解碼、畫布和預覽記憶體。原圖在縮小前仍需解碼，25 MiB 的檔案限制無法保證手機尖峰記憶體用量。Chrome 本機正式建置測試通過，Safari、iOS 實機、原生 HEIC 成功解碼與相機權限仍需驗收。

## V0.3.0 · 天氣來源與推薦規則 · 2026-12-20

- [Open-Meteo 預報](https://open-meteo.com/en/docs) 取 timezone=auto、forecast_days=1 及每日 temperature_2m_min、temperature_2m_max、weather_code。依日期與時區驗證資料。圖示依 WMO 天氣碼分組。
- [Open-Meteo 城市搜尋](https://open-meteo.com/en/docs/geocoding-api) 使用 GeoNames 地名。設定視窗標示來源並連回 Open-Meteo。使用[免費非商用條款](https://open-meteo.com/en/terms)，商業化前須重新確認授權。
- src/data/styling.ts 集中七段溫度、低溫與 8°C 溫差規則。門檻與舒適度修正是本產品的初始搭配假設，預報服務僅提供天氣資料。

## 新參考收錄方式

記錄來源、日期、觀察到的互動、適用裝置、預期改善和驗收方式。先標示為候選，經使用者確認才調整目前架構。

# V0.5.0-B.3 帳號與資料邊界

所有登入帳號採 v3，只有測試模式能發送同步操作。Guest 的讀取只指向無帳號後綴的固定資料庫。目標只能是當前身分。以明確同意、帳號鎖和生命週期隔離，見 [資料移轉](../DATA_MIGRATION.md)。B.1 原始限制持續有效，[00300 恢復機制](RESTORE_REVIEW.md) 已於 DWear-Test 通過真實驗收，包含匿名、跨帳號、過期版本及重放拒絕。正式 Supabase 未驗收。

## 隔離驗收模式

只有 [測試入口](SYNC_TEST.md) 使用獨立瀏覽器身分和本機 v3 待送佇列。測試者確認的 DWear-Test 主機須與正式設定不同，所有真實請求以個別一般帳號身分執行。預覽工具僅代送同帳號私有物件和五張資料表，伺服器 RLS 仍是必要條件。正式網站沿用原有登入，未開啟同步。不得將測試工具隨站部署。舊帳號資料一律暫停待移轉。參閱 [架構與正式啟用條件](../CLOUD_SYNC.md)。

## 2026-12-21 驗收邊界

使用者已完成真實 Google OAuth 複驗。權限驗收在獨立 DWear-Test 使用一般帳號 A、B 及匿名請求完成，資料表 10/10、Tombstone 2/2、Storage 2/2。正式 Supabase 的 RLS 與 Storage 未驗證。登入成功不能用作正式環境的權限證明。

## 瀏覽器

- 在掛載 React 前先清理回傳參數。每次登入在該分頁記錄返回路由、時間與是否有訪客資料，回傳時先消耗這筆紀錄，再由 SDK 處理一次 PKCE 交換。SDK 保存登入狀態及更新憑證。啟動以 getUser 向服務核對 UUID。驗證失敗時使用 Guest。
- 每份文件只有一個資料擁有者，訪客使用原資料庫 dwear-wardrobe、原設定鍵及 schema v2。帳號以句點和 UUID 作為資料庫與設定鍵後綴。切換時卸載 React 讓圖片 URL 失效，重新載入並驗證後才掛載新衣櫥。不自動複製、改名、刪除或上傳 Guest 資料。
- .dwear 新索引格式 2 增加 owner，只接受目前身分。V0.4.0 格式 1 只有 Guest 能還原。匯出只讀當前資料庫與四個偏好鍵。未加密的備份可能包含 UUID、地點與照片，擁有者標記用於防止誤匯入，不能抵抗人工改寫。
- 此設計隔離應用程式內的操作。同一瀏覽器設定檔的使用者、同源腳本與瀏覽器開發者工具仍可讀取本機資料。GitHub Pages 同網域的其他專案共享 origin。共用電腦請分開瀏覽器設定檔。Guest 為該瀏覽器共用空間。請於還原前關閉其他分頁。
- DWear-Test 的測試資料表與 Bucket 僅供測試工具使用。網站沒有啟用私人資料同步。官方 npm SDK 2.120.1 隨站打包，驗收步驟見設定指南。若服務中斷，僅能使用 Guest，網路恢復後重新載入核對帳號。離線登出會清理本機狀態，無法保證立即撤銷伺服器工作階段。

## GitHub Pages 的同源風險

目前 /DWear/ 與相同協定、主機和連接埠上的其他 Pages 專案共享 origin。路徑、Hash Router、資料庫名稱與 localStorage 前綴只能避免誤用。其他專案的腳本或同源 XSS 仍可接觸此來源的衣物、偏好與登入狀態，並可能以受害者的工作階段呼叫 API。RLS 保護不同使用者，無法辨識同一有效身分下的惡意腳本。

**正式開放私人同步前**應使用 DWear 專用 HTTPS 主機（獨立子網域且不共用其他 app 路徑），核對 DNS 與託管控制權。限制腳本與連線 CSP、移除不必要第三方腳本、檢查同源 Service Worker。更新 Vite base、前端 redirect allowlist、Supabase Site URL 與精確回傳網址並重新測試 PKCE。完成切換後移除舊正式回傳網址、撤銷舊工作階段。舊 origin 的 IndexedDB 不會自動移動。應由使用者在原站匯出，在新站以相同身分主動還原，核對後再決定是否保留舊資料。

## 雲端設計與資料契約

DWear-Test 已使用[編號 migration](../../supabase/migrations/20261220000100_dwear_foundation.sql) 取代舊草案。[操作指南](SUPABASE_SETUP.md) 記載驗收方式及限制。本版沒有把雲端衣櫥資料表接到網站。

- 五張表都以 (owner_id, record_key) 為主鍵。owner_id 預設取 auth.uid()，禁止改鍵。authenticated 限非匿名登入帳號本人。啟用及強制 RLS，restrictive 邊界配合各操作政策。沒有匿名 grant，沒有前端硬刪權限。
- 新增時伺服器給 version 1、updated_at。修改傳 expected_version、欲變更的欄位及精確主鍵條件。行鎖下核對 OLD.version，成功後伺服器加一並清空暫用欄位。版本遺漏、過期或已刪除回 PT409。零筆更新也不是成功。衝突時重新讀取並交由使用者決定，禁止無條件覆寫。updated_at 供排序，不能作為因果次序或唯一同步游標。跨交易提交先後與時鐘順序可能不同。
- 刪除透過 request_delete=true 與 expected_version 執行。保留主鍵、關聯欄位、伺服器 deleted_at，清空 payload。墓碑不可直接復活或重用鍵。包括同一天重新記錄、跨裝置刪除確認、歷史參照清理與最終實體刪除均須另外審核。本機 V0.4.0 日誌操作不受影響。
- dwear_images.record_key 是原始位元組的 64 位小寫 SHA-256 十六進位字串。私有路徑為「本人 UUID/sha256/雜湊」。dwear_garments 的 original_image、processed_image 分別代表原圖與處理圖。完全相同的檔案共用同一鍵。favorites、journal 的 top_key、bottom_key 為必填，outerwear_key、shoes_key 選填。journal 使用裝置日期 YYYY-MM-DD 作為鍵並保留各位置的歷史圖片鍵。preferences 使用穩定偏好名稱。payload 僅存非關聯屬性，不能信任其中的擁有者、路徑或時間。
- 14 個複合外鍵保證實際參照列存在且同帳號，包含歷史 tombstone。前端搭配只能選有效衣物。Storage 與 SQL 不共用原子交易，檔名無法驗證實際內容。正式上傳前另需驗證檔案簽章、摘要、配額、歷史引用與孤立物件清理。本人可透過 API 刪除自己的物件，目前未實作使用中圖片的伺服器端保留鎖。
- 以 JWT 驗證後下載 dwear-private 物件，不儲存永久公開 URL。限制 owner_id、UUID 目錄與雜湊格式。拒絕直接 UPDATE。變更位元組需新鍵，禁止覆蓋舊鍵。實測範圍為 DWear-Test 的 dwear-private，其他 Bucket 的行為不在本次驗收範圍。

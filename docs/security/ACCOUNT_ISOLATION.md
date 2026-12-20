# V0.5.0-A 帳號與資料邊界

## 瀏覽器

- 在掛載 React 前先清理回傳參數。每次登入在該分頁記錄返回路由、時間與是否有訪客資料，回傳時先消耗這筆紀錄，再由 SDK 處理一次 PKCE 交換。SDK 保存登入狀態及更新憑證。啟動以 getUser 向服務核對 UUID。驗證失敗時使用 Guest。
- 每份文件只有一個資料擁有者，訪客使用原資料庫 dwear-wardrobe、原設定鍵及 schema v2。帳號以句點和 UUID 作為資料庫與設定鍵後綴。切換時卸載 React 讓圖片 URL 失效，重新載入並驗證後才掛載新衣櫥。沒有複製、改名、刪除或上傳 Guest 資料。
- .dwear 新索引格式 2 增加 owner，只接受目前身分。V0.4.0 格式 1 只有 Guest 能還原。匯出只讀當前資料庫與四個偏好鍵。未加密的備份可能包含 UUID、地點與照片，擁有者標記用於防止誤匯入，不能抵抗人工改寫。
- 此設計隔離應用程式內的操作。同一瀏覽器設定檔的使用者、同源腳本與瀏覽器開發者工具仍可讀取本機資料。GitHub Pages 同網域的其他專案共享 origin。共用電腦請分開瀏覽器設定檔。Guest 為該瀏覽器共用空間。請於還原前關閉其他分頁。
- 本版未建立雲端資料表或 Bucket。SDK 從固定版本 CDN 取得。若服務中斷，僅能使用 Guest，網路恢復後重新載入核對帳號。離線登出會清理本機狀態，無法保證立即撤銷伺服器工作階段。

## 未執行的雲端驗證計畫

僅供日後在獨立測試專案經授權後執行 owner-isolation.draft.sql。資料結構為草案。先審查現有權限及寬鬆政策。禁止用高權限連線替代一般使用者驗證。

1. 以匿名、A、B 三個獨立用戶端和人工照片建立測試。五張表各測試一次完整矩陣。A 與 B 可分別新增相同 record_key。
2. 驗證本人讀寫成功。匿名及另一帳號直接依鍵讀取、列舉、更新、刪除均須零筆或拒絕。寫入他人 owner_id、改擁有者、跨帳號 upsert 必須失敗。由原擁有者再次核對資料不變。
3. 私有 Bucket 僅允許本人 UUID 目錄與物件擁有者一致。驗證匿名公開網址、他人列舉、下載、覆寫、移動、刪除與簽發下載網址全數失敗。測試錯誤前綴、跨資料夾複製及超限檔案。檢查其他 Bucket 權限不受影響。
4. 測試登出和過期後禁止新讀寫。關聯表若拆分，使用包含 owner_id 的複合外鍵，逐項驗證跨帳號參照被拒。測試紀錄只保留結果，不保存憑證、識別碼或原始檔。

參考 [PKCE](https://supabase.com/docs/guides/auth/sessions/pkce-flow)、[RLS](https://supabase.com/docs/guides/database/postgres/row-level-security)、[Storage](https://supabase.com/docs/guides/storage/security/access-control)。

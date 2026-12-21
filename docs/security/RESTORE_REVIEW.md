# B.3 同鍵恢復 SQL 審查

2026-12-21 · 0.5.0-alpha.4 · 本機基準 b3612a4

**結論**　[00300](20261221000300_restore.sql) 已由使用者在 DWear-Test 套用。2026-12-21 ReleaseB3 真實驗收通過，涵蓋 B.1 權限回歸、三表明確恢復、過期及重放拒絕、匿名與跨帳號拒絕。結案僅核對既有證據。正式專案未完成驗收，正式同步繼續關閉。舊 00200 是歷史草案，不是前置步驟。已套用者需先比對差異，00300 會停止。

## 檢查結果與修正

核對 20261220000100_dwear_foundation.sql、00200、src/sync 下的 engine、queue、remote、resolve、codec 和 migrate。原草案保留雙版本與身分保護，但用文字擷取格式與操作識別，可能接受字串格式或物件型操作識別。未比對恢復內容和關聯鍵，明示 null 的刪除意圖可能避開布林判斷。B.1 在 INSERT 會重設控制欄位。獨立 00300 補上以下限制，沒有改寫 B.1、舊草案或現有資料。

| 項目 | 00300 行為 |
|---|---|
| 共用觸發器 | 保留 BEFORE ROW、SECURITY INVOKER 與固定 pg_catalog 搜尋路徑。只有三表分支讀取並清空 restore_version。五表共用入口，圖片和偏好無此欄位，墓碑一律拒絕。 |
| 寫入邊界 | B.1 已給 authenticated 整表 SELECT 與 INSERT，新增欄位也會涵蓋。只額外授予三表欄位 UPDATE。INSERT 拒絕非空版本要求、刪除或恢復。CHECK 必須為 NULL，請求值不會留在資料列。 |
| 身分 | 保留 FORCE RLS、限制型 owner_boundary、拒絕硬刪除、owner 與 key 不可變。恢復另查 auth.uid() 和匿名宣告。一般帳號不能替其他 owner 恢復。 |
| CAS | 每個 UPDATE 都要求 expected_version 與鎖定列 OLD.version 一致。只有墓碑才接受同版本 restore_version，刪除請求須為 false。成功版本加一並由伺服器計時。先前封包重放或在有效列要求恢復均拒絕。 |
| 內容與關聯 | 恢復要求數值格式 1、UUID v4 op 和物件資料。衣物 ID 和兩種圖鍵、收藏組合鍵與各部位、日誌日期及快照各部位 ID 和圖片鍵逐一比對。14 組複合外鍵沿用相同 owner。應用程式仍需驗證業務欄位和圖片雜湊。 |
| 多裝置 | resolveConflict 先比對最新版本與時間，再持久化決策。Remote.write 仍送版本條件。零列或 PT409 交回同步引擎重新比對。相同 op 的已提交結果可被辨認，不重寫。 |

## 套用與驗證

一次交易取得 B.1 同一把 advisory lock，拒絕重跑或混用草案。缺少舊基準、有同名欄位或檢查不符均停止。交易末檢查五表鍵、觸發器、欄位權限、RLS、外鍵、Storage 政策與私人 Bucket，通過才提交並要求刷新 API 結構。無資料回填、無正式部署、無儲存物件修改。失敗時不要手動續跑片段。成功提交後若需回退，先停止測試寫入並另審向前修正，不直接刪欄位或改版號。

[唯讀檢查](verify-restore.sql) 在 DWear-Test SQL Editor 可選用。五列各五項、第二組四項與最後 b3_structure_ok 應全為 true。中間政策清單供對照 B.1 的 25 條資料表與 4 條 Storage 政策。檢查名稱和目錄屬性不能證明所有政策內容等價，本版 DWear-Test 的[真實測試](SYNC_TEST.md)已通過。

- 直接發送不帶 URL 版本條件的 PATCH 檢驗觸發器。一般更新、過期 CAS、錯誤恢復版本、同時刪除、null 刪除、錯誤 op、錯誤格式、內容鍵不符、重放與有效列恢復須回 409 及 PT409。圖片與偏好的非法欄位要求需回明確的未知欄位錯誤。
- 未登入與 B 對 A 的同一列要求僅接受零列或 401/403 搭配 42501。每次拒絕後都由 A 讀回原列比對。網路中斷、一般唯一性錯誤及任意 4xx 不能算通過。成功恢復另確認控制欄位已清空、版本只增加一、內容相同及 A2 可取得。
- 匿名實測指無登入的 publishable 請求。Supabase Anonymous Sign-In JWT 另有靜態政策檢查，本次不建立匿名帳號。恢復欄位是明確寫入協議，不能證明人類親自按鈕。CAS 防止相同舊版本重放，不是跨版本的全域 op 黑名單。外鍵僅證明同擁有者關聯存在，不保證關聯仍為活躍衣物或私有物件可讀。保留歷史日誌的已刪除衣物參照。

依據 [PostgreSQL 觸發器](https://www.postgresql.org/docs/current/trigger-definition.html)、[列安全性](https://www.postgresql.org/docs/current/ddl-rowsecurity.html) 與 [PostgREST 錯誤](https://docs.postgrest.org/en/stable/references/errors.html)。

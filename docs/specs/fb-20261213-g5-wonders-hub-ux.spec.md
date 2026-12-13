# BA Specification & 5-Axis Test Matrix — `FB-20261213-01`
**Title:** Hoàn thiện 100% SGK IXL Wonders 2023 Grade 5 (19 bài ẩn + Mục lục Unit 1–6 thật) & Tối ưu Bộ lọc UX chọn bài khối G5 trên `LakExerciseHub` + `ThiEducation` ERP  
**Category:** `USER_FEEDBACK` (`FB-20261213-01`)  
**Date:** `2026-12-13`  
**Source:** Yêu cầu thực tế từ Giáo vụ / Giáo viên lớp G5 (*"nhờ anh quét sớm giúp trước em các bài tập IXL G5 nhé ạ, hiện lớp đang chuẩn bị làm tới các bài trên hệ thống rồi ạ"*) & Ảnh chụp màn hình đối soát filter `Wonders Grade 5` của Sếp Bảo.

---

## 1. Bóc Tách Yêu Cầu 1-to-1 (`Requirement Traceability Table`)

| Mã YC | Hiện trạng / Điểm nghẽn thực tế | Giải pháp kỹ thuật chuẩn hóa | Tệp tác động |
| :--- | :--- | :--- | :--- |
| **R1** | Danh mục `/ela/grade-5` đã đủ `225/225` kỹ năng + `19/19` game (`245` bài), nhưng mục lục SGK `ixl.com/ela/skill-plans/wonders-2023-grade-5` có **19 permacode `/ela/grade-5/...` ẩn** (`C2M, TEV, UGM, LQF, ZR9, LZU, UQ5, 6MN, J6R, Y8F, A9N, EMN, W99, GYK, VNS, DJH, 47G, YA5, LDG`) sắp dạy từ `Unit 1 Weeks 3–4` trở đi. | Quét bằng chứng trực tiếp từ IXL chạy ngầm (`--headless=new`), sản xuất đủ 10 câu/bài cho cả 19 bài (`LAK-G5-W23-01..19`), vượt qua đủ **7 cổng `strict_self_auditor.py`** và parser Nested Markdown 2 lượt, nâng kho G5 từ `245` $\rightarrow$ **`264` bài** (tổng kho `3.057` bài). | `LakExerciseHub/data/seed/*`, `src/data/*`, `data/pipeline/evidence/*` |
| **R2** | Nhãn `wondersRef` của khối G5 đang đánh tự động rải vòng lặp (`G5.A.1 -> Unit 1 Week 1`, `G5.A.2 -> Unit 2 Week 1`...), làm ô lọc `All Wonders Units` lệch mục lục SGK `Wonders 2023 Grade 5` thật. | Đồng bộ toàn bộ **`191` kỹ năng (`235` vị trí bài học)** trong cây JSON chính thức `wonders-2023-grade-5` của IXL vào `wondersRef` & `wondersUnits` (`Unit 1 • Weeks 1–2`, `Unit 1 • Weeks 3–4`, `Unit 1 • Week 5` ... `Unit 6`), hỗ trợ lọc đúng từng `Unit 1..6` và tìm kiếm trực tiếp theo tuần học. | `LakExerciseHub/data/seed/activities_public.json`, `src/data/taxonomyIndex.json`, `src/data/verifiedPublicActivities.json` |
| **R3** | Trên `LakExerciseHub` (`SkillCatalogView.jsx` trong ảnh Sếp chụp): (a) khi chọn `Wonders Grade 5`, 6 nút Pillar phía trên vẫn hiện tổng `3,038` toàn trường thay vì số bài thực của G5 (`264`); (b) thẻ `G5.AA.1` nhảy chèn ngay sau `G5.A.5` trước `G5.B.1`. | (a) Tính động số đếm trên 6 nút Pillar theo khối lớp (`selectedLevel`) & `unitFilter` đang chọn; (b) Sắp xếp mã IXL tự nhiên theo độ dài chữ cái rồi thứ tự ABC + số bài (`A.1..A.5` $\rightarrow$ `B.1` $\rightarrow$ ... $\rightarrow$ `Z` $\rightarrow$ `AA.1` $\rightarrow$ `W23` $\rightarrow$ `GAME`). | `LakExerciseHub/src/modules/catalog/SkillCatalogView.jsx` |
| **R4** | Trên `ThiEducation` ERP (`/english-exercises`): khi Giáo viên lớp G5 mở `+ Tạo Bài Tập`, `ExerciseBuilderModal` truyền `preferredLevels` nhưng chưa truyền `defaultLevelFilter`, làm bộ lọc mở ở `'ALL'` (khiến GV G5 từng chọn nhầm bài `[Grade 4]` giao cho lớp 5). | Truyền `defaultLevelFilter={preferredLevels.length === 1 ? preferredLevels[0] : 'ALL'}` từ `ExerciseBuilderModal` xuống `HubCatalogPickerPanel` (và đồng bộ key reset khi mở modal mới), giúp GV dạy 1 khối mở ra lọc sẵn đúng `Wonders Lớp 5 (WONDERS-G5)` ngay lập tức, vẫn cho đổi sang `'ALL'` 1 chạm. | `src/modules/exercises/components/ExerciseBuilderModal.jsx`, `src/shared/practice-hub/HubCatalogPickerPanel.jsx` |
| **R5** | Trên `ThiEducation` ERP (`PracticeHubBannerCard.jsx`): thẻ tag và tiêu đề vẫn hardcode số cũ `2,476 Kỹ năng & Trò chơi` và `(Pre-K – Lớp 6)`. | Đọc số lượng thực tế từ `PracticeHubBridgeService.fetchVerifiedCatalog()` (fallback `3,057`) và cập nhật nhãn song ngữ `EN/VI` sạch sẽ (`Pre-K – Grade 12` / `Pre-K – Lớp 12`), không lộ từ ngữ kỹ thuật. | `src/modules/exercises/components/PracticeHubBannerCard.jsx` |

---

## 2. Đánh Giá Tác Động 4 Chiều & Hàng Rào Chesterton (`Rule 02`)

1. **Data Inflow & Timer/Realtime Graph:**
   - `PracticeHubBridgeService.fetchVerifiedCatalog()` đã có `_catalogMemoryCache` TTL `60s`, vì vậy việc `PracticeHubBannerCard` gọi `fetchVerifiedCatalog()` dùng chung cache bộ nhớ `0` tốn thêm request mạng khi mở `ExerciseBuilderModal`.
   - Không tạo thêm bất kỳ `onSnapshot` listener hay `setInterval` mới nào.
2. **Dirty Input Protection (`localEditsRef`):**
   - Trong `ExerciseBuilderModal`, chỉ thiết lập `defaultLevelFilter` lúc mở modal mới (`!isEditing`), tuyệt đối không reset lựa chọn `selectedHubItems` hay từ khóa `keyword` khi người dùng đang gõ tìm bài.
3. **Chesterton's Fence Guard:**
   - Giữ nguyên `100%` cơ chế `Auth Handoff Guard` (`firebaseAuthReady`, `Promise.allSettled`, `await auth.authStateReady()`) trong `ExercisesPage.jsx` và `PracticeHubBridgeService.js`.
   - Giữ nguyên `100%` phân quyền 7 Roles (`teacher` ẩn Học phí/Zalo/SĐT; `lesson_planner` & `accountant` bị chặn `403` tại `/english-exercises`; `student` chỉ thấy bài được giao của lớp mình).
4. **Cross-Module Consumers (`src/shared/practice-hub/HubCatalogPickerPanel.jsx`):**
   - `HubCatalogPickerPanel` được dùng bởi cả `ExerciseBuilderModal` (`/english-exercises`) và `LessonHubActivitySelector` (`/classroom/:classId` & `/pre-class-prep`).
   - `LessonHubActivitySelector` vốn đã truyền `defaultLevelFilter={defaultLevel}`; việc đồng bộ `useEffect` cập nhật `levelFilter` khi `defaultLevelFilter` đổi và hỗ trợ lọc theo `Unit 1..6` tương thích ngược `100%` cho cả 2 phân hệ.

---

## 3. Ma Trận Kiểm Thử Thực Tế 5 Trục (`5-Axis Real Test Matrix`)

1. **Trục 1 — Dữ Liệu Thật & Bằng Chứng IXL (`Real Payload & IXL Evidence Axis`):**
   - Toàn bộ 19 bài mới có file bằng chứng quét từ IXL thật (`data/pipeline/evidence/LAK-G5-W23-01..19.json`), pass `100%` 7 cổng `strict_self_auditor.py` và unit test AST Nested Markdown trên toàn bộ `3.057` bài (`0` ký tự `*` hay `` ` `` rò rỉ).
2. **Trục 2 — Mạng, CORS & Bridge API (`Network & Bridge Topology Axis`):**
   - Kiểm chứng `/api/practice-bridge/catalog` trả đủ `3.057` bài (riêng `WONDERS-G5` đạt `264` bài) và chấm điểm server-side `POST /api/practice-bridge/attempts/check-item` hoạt động chuẩn `0%` lộ đáp án.
3. **Trục 3 — Phân Quyền 7 Roles (`7-Role RBAC Scoping Axis`):**
   - `teacher` khối G5 (`GV830` / `GV952`): Mở `+ Tạo Bài Tập` tự động chọn sẵn `Wonders Grade 5 / Wonders Lớp 5`, ẩn `100%` Học phí / Zalo / SĐT.
   - `academic` (`ACA404`) / `director` (`DIR505`) / `admin` (`ADM001`): Mở `+ Tạo Bài Tập` mặc định `'ALL'` để quản lý toàn trường, chuyển sang `Wonders Grade 5` thấy đủ bài G5.
   - `student` (`HV311` / `HV151`): Vẫn cô lập theo lớp ghi danh; `accountant` (`ACC330`) & `lesson_planner` (`LP001`) không truy cập trái phép `/english-exercises`.
4. **Trục 4 — Song Ngữ `EN/VI` & Thiết Bị Kép (`Desktop 1366px & Mobile 390px`):**
   - Assert `Zero Overflow-X` (`scrollWidth <= innerWidth`) trên cả `1366px` và `390px` ở cả `EN` lẫn `VI`; ngăn rò rỉ nhãn tiếng Việt khi ở chế độ `EN`; drawer nằm dưới `.lak-local-development-banner` (`26px`).
5. **Trục 5 — Dọn Rác 100% (`Zero Test-Data Residue`):**
   - Khối `finally:` xóa sạch `100%` dữ liệu kiểm thử `[TEST:...]` nếu có tạo tạm; chế độ `--readonly` an toàn tuyệt đối cho cả `DEV` và `PROD`.


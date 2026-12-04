# Đặc Tả BA & Ma Trận Kiểm Thử 5 Trục — Tối Ưu Giao Diện Form Tạo Bài Tập & Sắp Xếp Thư Viện LAK Hub Theo Chủ Đề (`UF-20261204-03`)

- **Mã tác vụ:** `UF-20261204-03`
- **Phân loại:** `USER_FEEDBACK` (Phản hồi trực tiếp từ Sếp Bảo kèm ảnh chụp màn hình Modal `Tạo Bài Tập`)
- **Phân hệ mục tiêu:** `src/modules/exercises/` (`/english-exercises`) & API `listCatalog` (`lakPracticeBridgeController.ts`)
- **Mức ảnh hưởng Module chéo (`Rule 02`):** `Zero Cross-Module Mutation` — Không chạm sang `courses`, `schedules`, `tuition`, `contracts`, `attendance`.

---

## 1. Bảng Bóc Tách 1-to-1 Phản Hồi Người Dùng (`Rule 08 — Luồng C`)

| Mã điểm | Màn hình / Thành phần | Hiện trạng gây bất tiện (Root-Cause) | Thiết kế cải tiến chuẩn UX Enterprise | File xử lý |
| :--- | :--- | :--- | :--- | :--- |
| **`FB-01`** | `HubCatalogPickerPanel` & `listCatalog` API | Sắp xếp theo `localeCompare` bảng chữ cái khiến `IELTS-HIGH` (`G10`, `G11`, `G12`) nhảy lên đầu trước cả `Pre-K`, `GK`, `G1..G5`; dropdown cấp độ thiếu `IELTS-HIGH` (`Lớp 9–12`); mã kỹ năng `AA.1` đứng trước `B.1`. | Sắp xếp sư phạm tự nhiên: `PK → GK → G1..G6 → G7–G8 (IELTS Junior) → G9–G12 (IELTS Academic)` + thứ tự Chủ đề + so sánh mã kỹ năng IXL tự nhiên (`A.1 < B.1 < Z.1 < AA.1 < MM.2`). Bổ sung đủ `IELTS-HIGH` vào bộ lọc cấp độ và gợi ý nhanh `⭐ Cấp độ đang dạy` cho Giáo viên. | `src/modules/exercises/models/hubCatalogSort.model.js`, `lakPracticeBridgeController.ts` |
| **`FB-02`** | `HubCatalogPickerPanel` — Lọc & Nhóm theo Chủ đề | `169` bài tập & game trải phẳng không có bộ lọc Chủ đề và không chia nhóm nên rất khó tra cứu theo kỹ năng dạy trên lớp. | Bổ sung **Thanh Chip Chủ Đề 1 Chạm (6 Nhóm Chủ đề Sư phạm có đếm số lượng)** + chế độ **Gom Nhóm Theo Chủ Đề (`Grouped by Topic`)** có tiêu đề nhóm thu gọn/mở rộng trực quan (`🔤 Ngữ âm`, `💡 Từ vựng`, `📖 Đọc hiểu & Văn bản`, `🧩 Ngữ pháp`, `✍️ Viết & Lập luận`, `🎮 Trò chơi tương tác`). | `src/modules/exercises/models/hubCatalogSort.model.js`, `src/modules/exercises/components/HubCatalogPickerPanel.jsx` |
| **`FB-03`** | Thẻ bài tập trong `HubCatalogPickerPanel` | Mỗi thẻ cao `~115px` (chỉ thấy 4 thẻ trong khung cuộn `300px`, thẻ bị cắt đôi), lộ mã kỹ thuật nội bộ `LAK-G12-A-01` vi phạm `Zero Technical Jargon Invariant`. | Chuyển sang **Thẻ Ngang Tinh Gọn (`~64px`)**, ẩn mã kỹ thuật `LAK-...`, chỉ hiển thị nhãn nghiệp vụ sạch sẽ (`Khối lớp` + `Mã IXL` + `Số câu / 5 cảnh`) cùng cụm nút `[👁 Xem thử]` + `[Chọn]` nằm gọn trên cùng 1 hàng, tăng gấp `2.5×` số bài hiển thị mỗi khung nhìn. | `src/modules/exercises/components/HubCatalogPickerPanel.jsx` |
| **`FB-04`** | Bố cục tổng thể `ExerciseBuilderModal` (`Tạo Bài Tập`) | 3 hộp tiêu đề lồng nhau chiếm `>230px` đầu Modal; ở chế độ `Import LAK Hub` và `Nhập Tay Ghi Chú`, các ô cấu hình xếp chồng dọc bên dưới làm tràn chiều cao màn hình Laptop; ô `Hạn Nộp` phải gõ tay từng con số. | 1) Tinh gọn thanh chọn 3 chế độ ngay sát đầu Modal.<br>2) **Bố cục Studio 2 Cột trên Desktop (`width: 1040px`)** cho `Import LAK Hub` & `Nhập Tay Ghi Chú`: Cột trái (`62%`) chọn/nhập nội dung rộng rãi (`maxHeight: 440px`), Cột phải (`38%`) đặt khung Thiết lập giao bài (Thẻ bài đã chọn + Tên bài + Trạng thái/Số lần làm 50/50 + Chip chọn nhanh Hạn nộp `+1 ngày`, `+3 ngày`, `+7 ngày`, `Tối nay 21:00` + Hướng dẫn gọn) vừa khít **1 màn hình không phải cuộn trang**.<br>3) Ở chế độ `Tự Soạn Câu Hỏi`, gom gọn cấu hình chung lên thanh ngang đầu form để nhường tối đa diện tích cho danh sách câu hỏi và thanh nhảy nhanh `Câu 1..N`. | `src/modules/exercises/components/ExerciseBuilderModal.jsx`, `src/modules/exercises/components/ExerciseMetadataFields.jsx`, `src/modules/exercises/ExercisesPage.jsx` |
| **`FB-05`** | Tương thích ngược & Bảo toàn dữ liệu | Các bộ test E2E tự động (`FT-20261204-01`, `qc_tab3_tab4`) phụ thuộc vào hệ thống `data-testid` và schema `exercises` trên Firestore. | Bảo toàn 100% toàn bộ `data-testid` hiện hữu và cấu trúc lưu Firestore (`hubRef`, `exerciseMode`, `manualContent`, `externalUrl`, `questions`, không chứa `undefined`). | Toàn bộ `components/` & `models/` của `exercises` |

---

## 2. Ma Trận Phân Quyền 7 Roles (`Rule 04`)

| Vai trò (`Role`) | Xem `/english-exercises` | Mở Form `Tạo Bài Tập` (`ExerciseBuilderModal`) | Chọn & Xem thử bài từ `LAK Hub` | Ghi chú Cô lập |
| :--- | :---: | :---: | :---: | :--- |
| **`admin`** | ✅ | ✅ | ✅ | Toàn quyền tạo/sửa mọi bài tập |
| **`director`** | ✅ | ✅ | ✅ | Toàn quyền tạo/sửa bài tập |
| **`academic`** | ✅ | ✅ | ✅ | Toàn quyền tạo/sửa & phân phối bài tập |
| **`teacher`** | ✅ | ✅ | ✅ (Kèm gợi ý nhanh cấp độ lớp mình đang dạy) | Ẩn 100% học phí & Zalo (`Rule 04`) |
| **`student`** | ✅ (Chỉ bài lớp mình) | ❌ (Ẩn 100% nút Tạo/Sửa) | ❌ (Chỉ làm bài được giao) | `0` lỗi toast phân quyền |
| **`lesson_planner`** | ❌ (`403` Route Guard) | ❌ | ❌ | Cô lập khỏi bài nộp điểm số học viên |
| **`accountant`** | ❌ (`403` Route Guard & API Guard) | ❌ | ❌ | Cô lập 100% khỏi phân hệ học thuật |

---

## 3. Ma Trận Kiểm Thử Thực Tế 5 Trục (`5-Axis Real Test Matrix`)

1. **Trục 1 — Unit & Dữ Liệu Thật (`Model + Payload Axis`):**
   - Unit test `node --test src/modules/exercises/models/hubCatalogSort.model.test.js` kiểm chứng: thứ tự cấp lớp `PK < GK < G1..G12`, so sánh mã IXL `G5.A.1 < G5.B.2 < G5.MM.2`, phân loại đủ 6 Nhóm Chủ đề cho toàn bộ `169` bài thật từ `/api/practice-bridge/catalog`, tính mốc Hạn nộp nhanh chính xác.
2. **Trục 2 — Mạng, Bridge API & Preview (`Network Axis`):**
   - Kiểm tra `GET /api/practice-bridge/catalog` trả về `169` bài đã sắp xếp chuẩn sư phạm, lọc theo Chủ đề + Cấp độ + Từ khóa phản hồi `< 5ms`, bấm `[Xem thử]` mở mượt SSO Preview Drawer.
3. **Trục 3 — Phân Quyền 7 Roles (`RBAC Axis`):**
   - `teacher` (`GV952`) mở Modal Tạo Bài Tập thấy gợi ý cấp độ lớp dạy, tạo bài thành công ở cả 3 chế độ; `student` (`HV196`) không thấy nút Tạo Bài Tập và `0` lỗi quyền; `accountant` (`ACC330`) bị chặn `403`.
4. **Trục 4 — Thiết Bị Kép & Song Ngữ (`Responsive + i18n Axis`):**
   - Kiểm tra cả `VI` và `EN` trên Desktop (`1366×850` — bố cục 2 cột gọn trong 1 viewport) và Mobile (`390×844` — tự động xếp dọc 1 cột, `scrollWidth <= innerWidth` `Zero Overflow-X`, nút cảm ứng $\ge 38\text{px}$).
5. **Trục 5 — Dọn Rác 100% (`Zero-Residue Teardown Axis`):**
   - Mọi bản ghi bài tập nháp sinh ra trong quá trình test E2E được xóa cứng trong khối `finally` (`remainingTestDocs === 0`).

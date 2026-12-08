# SPEC: Chuẩn Hóa Độ Rộng Cột Tên Bài Tập Trên 3 Bảng Desktop & Chống Rớt Chữ Nút `Preview / Xem thử` (`FB-20261208-01`)

- **Mã tài liệu:** `FB-20261208-01`
- **Phân loại:** `USER_FEEDBACK` (Tinh chỉnh UI/UX Desktop & Mobile theo chuẩn `Rule 07 / Rule 08.6 — ASSERT No Broken Words & Grid Breathing Room`)
- **Phạm vi:** `src/modules/exercises/ExercisesPage.jsx`, `src/modules/exercises/components/ExerciseMetadataFields.jsx`, `src/shared/practice-hub/HubCatalogPickerPanel.jsx`

---

## 1. Hiện Trạng & Nguyên Nhân Gốc

1. **Cột `Exercise / Bài Tập` trong bảng `Student Submissions` (`submissionColumns`) và `Exercise Bank` (`authorColumns`) bị ép hẹp trên Desktop `1366px`:**
   - Trong `submissionColumns`, 6 cột phụ đã chiếm `840px` trong khi bảng đặt `scroll={{ x: 920 }}` và cột `exerciseTitle` không khai báo `width`, khiến Ant Design chỉ cấp `~80px` cho tên bài tập (bị gãy thành cột chữ dọc hẹp 10–12 dòng).
   - Tương tự ở `authorColumns`, 4 cột phụ chiếm `760px` trên `scroll={{ x: 820 }}` (chỉ còn `~60px` cho cột `title`).
2. **Nút `Preview / Xem thử` trong thẻ tóm tắt `ExerciseMetadataFields.jsx` bị gãy chữ `Previ / ew`:**
   - Quy tắc toàn cục `.ant-btn > span { white-space: normal !important; word-break: break-word; }` trong `src/index.css` ghi đè style inline của nút `type="link"` khi đứng cạnh các Tag chủ đề dài, làm chữ `Preview` bị cắt giữa từ (`Previ` + `ew`).

---

## 2. Giải Pháp Kỹ Thuật

1. **Khai báo `width` thoáng và cân đối `scroll.x` cho cả 3 bảng Desktop trên `ExercisesPage.jsx`:**
   - `authorColumns` (`title`): `width: 280`, bảng `Exercise Bank` `scroll={{ x: 1040 }}`.
   - `submissionColumns` (`exerciseTitle`): `width: 260`, bảng `Student Submissions` `scroll={{ x: 1100 }}`.
   - `studentColumns` (`title`): `width: 260`, bảng Học viên `scroll={{ x: 960 }}`.
2. **Áp lớp chuẩn `.lak-nowrap-btn` (`white-space: nowrap !important; word-break: normal !important;`) và `flexShrink: 0`:**
   - Gắn `className="lak-nowrap-btn"` + `data-testid="btn-preview-selected-single-hub"` cho nút `Preview / Xem thử` và nút `Clear all / Xoá hết` trong `ExerciseMetadataFields.jsx` (cùng `btn-preview-hub-*` & `btn-select-hub-*` trong `HubCatalogPickerPanel.jsx`), bọc cụm nút phải trong `<Space size={4} style={{ flexShrink: 0 }}>`.

---

## 3. Ma Trận Kiểm Thử 5 Trục (`5-Axis Test Matrix`)

1. **Trục 1 — Đo Hình Học DOM Thực Tế (`BoundingBox Assertions`):**
   - Trong `ExerciseBuilderModal` (`1366×850`, cả `EN` & `VI`): nút `btn-preview-selected-single-hub` hiển thị trọn vẹn trên **1 dòng duy nhất** (`height <= 26px`, `scrollHeight <= clientHeight + 2`).
   - Trong bảng `Student Submissions` & `Exercise Bank` (`1366×850`): ô tiêu đề cột `Exercise / Bài Tập` đạt bề rộng thực tế **`>= 220px`**.
2. **Trục 2 — Tương Thích Song Ngữ `EN` & `VI`:** Kiểm tra nhãn `Preview` / `Xem thử` và tiêu đề bảng ở cả 2 ngôn ngữ.
3. **Trục 3 — Phân Quyền 7 Roles:** `teacher` (`GV830` / `GV952`), `admin` (`ADM001`), `student` (`HV196`) giữ nguyên 100% phân quyền.
4. **Trục 4 — Thiết Bị Kép Responsive (`1366×850` & `390×844`):** `Zero Overflow-X` (`scrollWidth <= innerWidth`) trên cả Desktop lẫn Mobile `390px`.
5. **Trục 5 — `qc-test-integrator` & Master Deploy Gate:** Đăng ký `FB-20261208-01`, tích hợp vào `qc_master_pre_post_deploy_suite.py` và vượt qua `npm run build:ci && npm run test:deploy-gate` (`54/54 PASS`).

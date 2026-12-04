# Đặc Tả BA & Ma Trận Kiểm Thử 5 Trục — Multi-Select Thư Viện LAK Hub & Giao Ngay Hàng Loạt Trong 1 Click (`FT-20261204-02`)

- **Mã tính năng:** `FT-20261204-02`
- **Phân loại:** `NEW_FEATURE` (Đã duyệt theo `implementation_plan_multi_select_lak_hub_and_instant_assign.md`)
- **Phân hệ mục tiêu:** `src/modules/exercises/` (`/english-exercises`)
- **Mức ảnh hưởng Module chéo (`Rule 02`):** `Zero Cross-Module Mutation` — Chỉ làm việc nội bộ trong `src/modules/exercises/`.

---

## 1. Mục Tiêu Nghiệp Vụ & Phạm Vi (`Scope`)

- **Bài toán thực tế:** Sau mỗi ca học, Giáo viên / Giáo vụ thường giao đồng thời **2–4 bài luyện kỹ năng kèm Game tương tác** cho 1 hoặc nhiều lớp phụ trách (ví dụ cả `LH004` và `LH002`). Chế độ chọn đơn buộc người dùng lặp lại thao tác *Tạo → Lưu → Mở Modal Giao bài* nhiều lần.
- **Giải pháp Phương án A + Giao ngay 1 Click:**
  1. Cho phép tích chọn nhiều bài tập & game cùng lúc (`Multi-Select`) ngay trên `HubCatalogPickerPanel` khi Tạo mới bài tập (`!initialItem?.id`).
  2. Hiển thị **Giỏ Bài Đã Chọn (`🛒 Đã chọn N bài`)** ở cột phải khi $N \ge 2$ (hỗ trợ xem thử `[👁]`, gỡ lẻ `[×]`, bỏ chọn hết và đặt *Tiền tố đợt giao* tuỳ chọn); khi $N = 1$ giữ nguyên 100% form sửa *Tên Bài Tập* & *Hướng Dẫn* chi tiết.
  3. Bổ sung khối **🚀 Giao Ngay Cho Lớp Học (Tuỳ Chọn)** (`<Select mode="multiple">`) ngay trong cột phải để tạo nguyên tử `N` đề bài tập độc lập **kèm** `N × M` bản ghi phân công `exercise_assignments` trong **1 cú click duy nhất** (`0ms Optimistic UI`), bảo toàn 100% cơ chế chấm điểm tự động từng kỹ năng trên `LakExerciseHub`.
  4. Khi chỉnh sửa đề cũ (`Boolean(initialItem?.id)`), tự động giữ chế độ chọn đơn (`Single-Select`) để cập nhật đúng bản ghi đó.

---

## 2. Ma Trận Phân Quyền 7 Roles (`Rule 04`)

| Vai trò (`Role`) | Tích chọn Multi-Select LAK Hub | Danh sách Lớp trong ô "Giao Ngay Cho Lớp" | Quyền Lưu Lô & Giao Hàng Loạt | Cô lập Dữ liệu |
| :--- | :---: | :--- | :---: | :--- |
| **`admin` / `director` / `academic`** | ✅ | Toàn bộ các lớp đang hoạt động có học sinh ghi danh (`studentCount > 0`) | ✅ | Toàn trường |
| **`teacher`** | ✅ | **CHỈ** các lớp do chính giáo viên đó phụ trách (`LH004`, `LH002` đối với `GV952`) | ✅ | Cấm thấy lớp của GV khác; ẩn 100% Học phí & Zalo |
| **`student`** | ❌ | ❌ | ❌ | Chỉ thấy các bài tập độc lập đã giao cho lớp/mình; làm bài nào chấm điểm ngay bài đó |
| **`lesson_planner`** | ❌ (`403`) | ❌ | ❌ | Cô lập khỏi bài tập chấm điểm học viên |
| **`accountant`** | ❌ (`403`) | ❌ | ❌ | Cô lập 100% khỏi phân hệ học thuật |

---

## 3. Thiết Kế Schema & An Toàn Giao Dịch (`Firestore writeBatch`)

1. **Sinh ID chống va chạm mili-giây (`Collision-Safe IDs`):**
   - `exercises/{id}`: `ex_${timestamp}_${index}_${rand4}`
   - `exercise_assignments/{id}`: `asg_${timestamp}_${index}_${rand4}`
2. **Ghi Lô Nguyên Tử (`Firestore writeBatch`):**
   - `ExerciseAuthoringService.saveBatch(payloads, actor)`: lọc sạch `undefined` (`Zero-Undefined Invariant`), ghi đồng thời toàn bộ `N` đề vào collection `exercises`.
   - `ExerciseAssignmentService.assignBatch(exercises, targetClasses, allStudents, actor, extra)`: ghi đồng thời toàn bộ `N × M` bản ghi vào `exercise_assignments`.

---

## 4. Ma Trận Kiểm Thử Thực Tế 5 Trục (`5-Axis Real Test Matrix`)

1. **Trục 1 — Unit & Model Logic (`hubMultiSelect.model.test.js`):**
   - Kiểm chứng `toggleHubSelection` (chọn cộng dồn, gỡ lẻ, giữ thứ tự, chế độ sửa đơn), sinh 50 ID liên tiếp không trùng 100%, chuẩn hóa payload không có `undefined`, tính sĩ số lớp chính xác.
2. **Trục 2 — Giao Dịch Firestore & Khép Kín SSO (`Bridge Axis`):**
   - Tạo 3 bài từ 3 chủ đề khác nhau (`Ngữ âm`, `Ngữ pháp`, `Game 5 cảnh`) + giao ngay cho `LH004` trong 1 click $\rightarrow$ Học sinh `HV196` mở làm 1 bài đạt `100/100`, điểm tự động đẩy về `exercise_attempts` trong khi 2 bài còn lại vẫn độc lập sẵn sàng làm tiếp.
3. **Trục 3 — Phân Quyền 7 Roles (`RBAC Scoping Axis`):**
   - `GV952` mở dropdown *Giao ngay cho Lớp* chỉ thấy đúng `LH004` và `LH002` (không thấy `LH005`/`LH001` của GV khác); `HV196` không thấy nút Tạo; `ACC330` bị chặn `403`.
4. **Trục 4 — Thiết Bị Kép & Song Ngữ (`VI/EN` + Desktop `1366×850` & Mobile `390×844`):**
   - Kiểm chứng Giỏ bài đã chọn (`N >= 2`) và nút Footer động hiển thị chuẩn cả `VI` và `EN`, đạt `Zero Overflow-X` trên cả Desktop và Mobile `390px`.
5. **Trục 5 — Dọn Rác 100% (`Zero-Residue Teardown Axis`):**
   - Khối `finally` xóa cứng toàn bộ `N` bài tập test, `N × M` bản ghi phân công test và bài nộp test trên cả `lakeducationdb` lẫn `lak-exercise-hub-dev`.

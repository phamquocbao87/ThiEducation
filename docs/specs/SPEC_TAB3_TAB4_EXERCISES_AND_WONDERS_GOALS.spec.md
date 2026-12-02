# SPEC: TAB 3 (ITEM 13), TAB 4 (4 ITEMS) & STUDENT SUBMISSIONS ENGLISH NAME
*(Đặc tả Kỹ thuật & Nghiệp vụ Chuẩn BA - DEV - QC Gateway)*

- **Mã đặc tả:** `SPEC_TAB3_TAB4_EXERCISES_AND_WONDERS_GOALS`
- **Trạng thái:** `APPROVED`
- **Ngày phát hành:** `01/12/2026`
- **Phân hệ chịu tác động:** `exercises`, `classroom`, `lesson-reader`, `dashboard`, `users`, `shared`.

---

## I. PHẠM VI 6 HẠNG MỤC NGHIỆP VỤ

1. **Mục 13 (Thẻ 3) — Chế độ Nhập tay Ghi chú Bài tập (`Manual Homework Note` trong `/english-exercises`):**
   - Bổ sung `EXERCISE_MODES = { INTERACTIVE: 'INTERACTIVE', MANUAL_NOTE: 'MANUAL_NOTE' }` và `isManualNoteExercise(exercise)` tương thích ngược 100% với các đề `questions: []` trên Production.
   - `ExerciseBuilderModal`: Cho phép chọn `📝 Interactive Questions` hoặc `📋 Manual Homework Note` (sử dụng trình soạn thảo đa dòng chuẩn Lesson Plan + phím tắt chèn nhanh IXL / Practice Book + link ngoài tùy chọn).
   - `ExercisesPage`, `ExercisePlayerModal`, `ExerciseReviewModal`: Hiển thị nhãn `📋 Manual Note`, khung hướng dẫn bài tập rõ nét, ô ghi chú hoàn thành của học sinh (`studentCompletionNote`) và xác nhận nộp bài 1 chạm.

2. **Mục 1 (Thẻ 4) — Bổ sung `Ngày giao bài tập` (`Assigned Date`):**
   - Hiển thị cột `Assigned Date` (`Ngày Giao` — lấy từ `assignment.createdAt`, định dạng `DD/MM/YYYY HH:mm` múi giờ `Asia/Ho_Chi_Minh`, `whiteSpace: 'nowrap'`) trên:
     - Bảng Desktop & Thẻ Mobile của Học viên tại `/english-exercises` và `StudentHomeworkTasksCard` trên Dashboard.
     - Cột `Last Assigned` (`Ngày Giao Gần Nhất`) trên Tab `Exercise Bank` và dòng `Assigned` trên Tab `Student Submissions` + `ExerciseAssignmentModal` cho Giáo vụ & Giáo viên dễ kiểm tra theo ca dạy.

3. **Mục 2 (Thẻ 4) — Khu vực `Thông tin tài khoản IXL của bé` (`Student IXL Credentials`):**
   - Lưu trữ `ixlUsername`, `ixlPassword`, `ixlSigninUrl` trên hồ sơ `users/{studentId}`:
     - Cán bộ (`admin`, `director`, `academic`) toàn quyền nhập/chỉnh sửa tại `/user-management/new` và `/user-management/:id/edit`.
     - Học viên (`student`) xem Read-only tài khoản của riêng mình (khóa chỉnh sửa ở cả UI và tầng lưu dữ liệu, ẩn mật khẩu mặc định kèm nút Hiện/Ẩn + Copy 1 chạm + Mở IXL).
   - Hiển thị trực quan qua shared component `StudentIxlAccountBanner` tại đầu trang `/english-exercises` (role `student`), thẻ `IXL Learning` trong `StudentLearningCornerCard`, và bên trong `ExercisePlayerModal` khi bài tập liên quan tới IXL.

4. **Mục 3 (Thẻ 4) — Đổi sang 2 mục `Reading Lesson Goals` và `Writing Lesson Goals`:**
   - Trong `LessonPlanEditorModal`: Thay 2 ô thời lượng tĩnh (`readingDailyTime` / `writingDailyTime`) bằng 2 ô đa dòng `readingLessonGoals` (`📖 Reading Lesson Goals`) và `writingLessonGoals` (`✍️ Writing Lesson Goals`) theo chuẩn sách *McGraw-Hill Wonders Week 1 Planner*.
   - Đồng bộ hiển thị đa dòng (`whiteSpace: 'pre-line'`) trên `ClassroomCurriculumPanel`, `LessonBookReaderModal` và `LessonOverviewCompactCard` (ẩn gọn khi giáo án cũ chưa nhập dữ liệu để không để lại khung rỗng).

5. **Mục 4 (Thẻ 4 / Mục 8 Thẻ 3) — Hỗ trợ xuống dòng cho `Essential Questions` (`lessonTitle`):**
   - Chuyển `lessonTitle` trong `LessonPlanEditorModal` từ `<Input />` 1 dòng sang `<Input.TextArea autoSize={{ minRows: 2, maxRows: 4 }} />` để Giáo vụ nhập 2 dòng (`Text Set 1: ...` xuống dòng `Essential Question: ...`).
   - Hiển thị `whiteSpace: 'pre-line'` tại `ClassroomCurriculumPanel`, `LessonOverviewCompactCard`, `LessonBookReaderModal` và chuẩn hóa nối `' — '` trên nhãn `<Select>` 1 dòng.

6. **Hạng mục R9 (Bảng Giao Việc IT) — Hiển thị `Tên Tiếng Anh` (`englishName`) trong `Student Submissions`:**
   - Ánh xạ ngược từ `allSystemUsers` theo `studentId` (`id` / `code`) và lưu thêm `studentEnglishName` khi nộp bài mới.
   - Trên Tab `Student Submissions` (Desktop Table & Mobile Card) và `ExerciseReviewModal`: Hiển thị nổi bật `englishName` làm tên chính (VD: `Subin`), tên tiếng Việt & mã HV ở dòng phụ (`Ha Thinh Gia Bao • HV196`), hỗ trợ tìm kiếm cả hai tên.

---

## II. MA TRẬN TEST CASE 5 TRỤC THỰC TẾ (5-AXIS REAL TEST MATRIX)

| Mã TC | Trục Kiểm Thử | Kịch Bản & Điều Kiện Assert | Kết Quả Kỳ Vọng |
| :--- | :--- | :--- | :--- |
| **TC-01** | Trục 1: Dữ liệu thật & Tương thích ngược | Kiểm tra 22 đề & 145 bài nộp thật trên Dev + tạo mới 1 đề `MANUAL_NOTE` + lưu giáo án đa dòng | Bài `0 items` hiện `Manual Note`; `HV196` hiện `Subin`; giáo án lưu & hiện đúng 2 dòng `Essential Question` + `Reading/Writing Lesson Goals` |
| **TC-02** | Trục 2: Luồng liên thông IXL & Ngày giao | Giáo vụ (`ACA404`) cấp IXL cho HV $\rightarrow$ HV mở `/english-exercises` & `/dashboard` | Hiện đúng `Assigned Date`, hiện thẻ IXL của bé, Copy/Toggle password hoạt động tức thì |
| **TC-03** | Trục 3: Phân quyền 6 Roles & Privacy | Kiểm tra quyền `student` tại `/my-profile/edit` & quyền `teacher` (`GV952`) tại `/english-exercises` | HV không sửa được IXL do trường cấp, không thấy IXL bạn khác; GV thấy tên tiếng Anh HS, 0% lộ SĐT PH / học phí |
| **TC-04** | Trục 4: Responsive Kép (`1366px` & `390px`) | Quét `scrollWidth <= innerWidth` trên `/english-exercises`, `/dashboard`, `/classroom/LH002` | `Zero Overflow-X` tuyệt đối trên cả Desktop & Mobile, nút bấm $\ge 40\text{px}$, ngày giờ `nowrap` |
| **TC-05** | Trục 5: Zero-Residue Teardown | Khối `finally` dọn toàn bộ đề test, bài nộp test, giáo án test & khôi phục user | `0` bản ghi rác còn sót lại trên `lakeducation-dev` |

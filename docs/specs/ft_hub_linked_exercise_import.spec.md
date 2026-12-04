# Đặc Tả Kỹ Thuật BA & Ma Trận Kiểm Thử 5 Trục — Import Bài Tập & Game Từ `LakExerciseHub` (`HUB_LINKED` • `FT-20261204-01`)

## 1. Mục Tiêu Nghiệp Vụ
- **Mã hạng mục:** `FT-20261204-01` (`NEW_FEATURE`)
- **Phạm vi:** Phân hệ Bài tập Tiếng Anh (`/english-exercises`) trên `ThiEducation` liên thông hai chiều với `LakExerciseHub`.
- **Yêu cầu cốt lõi:**
  1. Cho phép Giáo viên, Giáo vụ, Giám đốc, Admin tạo bài tập mới bằng cách **Import tham chiếu (`HUB_LINKED`)** các Bài tập luyện kỹ năng & Game tương tác đã kiểm định từ `LakExerciseHub` ngay trong `ExerciseBuilderModal`.
  2. **Bảo toàn 100%** toàn bộ các bài tập giáo viên đã tạo trước đây (`INTERACTIVE` & `MANUAL_NOTE`).
  3. Khi Giáo viên bấm `Xem Thử (Preview)` hoặc Học sinh bấm `Làm Bài (Start)` trên bài `HUB_LINKED`, hệ thống cấp vé SSO 60 giây mở thẳng đúng bài tập/game đó trên `LakExerciseHub` (Drawer nhúng trên Desktop `>= 992px`, Toàn màn hình trên Mobile `< 992px`).
  4. Khi Học sinh nộp bài trên `LakExerciseHub`, Server Grader (`lakPracticeBridge`) kiểm tra hạn nộp (`dueAt`) & giới hạn số lượt (`attemptsAllowed`), chấm điểm chuẩn với `activities_secrets`, và **tự động ghi kết quả `GRADED` vào `lakeducationdb/exercise_attempts`** để cập nhật trạng thái hoàn thành của Học sinh và hiển thị ngay trong tab **Bài Nộp Học Viên (`Submissions`)** của Giáo viên.

---

## 2. Phân Quyền 7 Vai Trò RBAC
- `admin`, `director`, `academic`, `teacher`: Mở `ExerciseBuilderModal`, duyệt danh mục `GET /practice-bridge/catalog`, tạo bài `HUB_LINKED`, bấm `Preview` (không lưu điểm rác), giao bài cho lớp phụ trách và xem kết quả tự động trong tab `Submissions`.
- `student`: Chỉ tải lớp học & bài nộp của chính mình (`studentId == currentUser.id`, không phát sinh lỗi `403`), bấm `Làm Bài` mở thẳng bài được giao trên `LakExerciseHub`, nhận điểm tự động ngay sau khi nộp.
- `lesson_planner`, `accountant`: Giữ nguyên ma trận phân quyền hiện hành (`accountant` không truy cập `/english-exercises`).

---

## 3. Ma Trận Kiểm Thử Thực Tế 5 Trục (`5-Axis Real Test Matrix`)
1. **Trục 1 — Chức năng & Chấm điểm Chuẩn Server:**
   - Tạo bài `HUB_LINKED` từ `LAK-G5-PUB-062` (`Put the sentences in order`) $\rightarrow$ Giao cho lớp `LH004` (`attemptsAllowed = 1`) $\rightarrow$ Học sinh `HV196` bấm `Làm Bài` $\rightarrow$ Nộp đạt `100/100` $\rightarrow$ Bài tập chuyển sang `Limit reached (1/1)` / `Completed` $\rightarrow$ Tab `Submissions` của Giáo viên hiển thị `Auto: 100/100 (Graded)`.
   - Cố tình gọi API nộp lần thứ 2 vượt quá `attemptsAllowed = 1` $\rightarrow$ Server Grader từ chối `403`.
2. **Trục 2 — Mạng, CORS & SSO:**
   - `GET /practice-bridge/catalog` trả danh sách bài kiểm định không lộ đáp án; SSO 60s chống replay hoạt động chính xác kèm `assignmentId` & `exerciseId`.
3. **Trục 3 — Phân quyền 7 Roles & Cô lập Dữ liệu:**
   - Học sinh `HV196` mở `/english-exercises` tải sạch 0 lỗi toast `Unable to load exercises data`; các bài cũ của `Teacher Maj` (`K.1`, `T.1` nhập tay) giữ nguyên 100%.
4. **Trục 4 — Thiết bị Kép Responsive (`1366x840` & `390x844`):**
   - `ExerciseBuilderModal` 3 tab (`Interactive` • `Import LAK Hub` • `Manual Note`) hiển thị chuẩn song ngữ VI/EN, `Zero Overflow-X` trên cả Desktop & Mobile `390x844`.
5. **Trục 5 — Zero-Residue Teardown & Master Deploy Gate:**
   - Xóa sạch 100% bản ghi `exercises`, `exercise_assignments`, `exercise_attempts`, `student_practice_summaries`, `practice_attempts`, `skill_mastery` tạo trong quá trình test; vượt qua `npm run test:deploy-gate` (`38/38 PASS`).

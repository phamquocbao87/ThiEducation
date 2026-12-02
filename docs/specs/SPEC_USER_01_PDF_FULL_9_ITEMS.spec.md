# SPEC-USER-01: ĐẶC TẢ BA & MA TRẬN KIỂM THỬ 5 TRỤC TRỌN BỘ 9 ĐIỂM PHẢN HỒI `user-01.pdf`

- **Mã tài liệu:** `SPEC-USER-01-FULL-9-ITEMS`
- **Tài liệu nguồn:** [user-01.pdf](file:///Volumes/DATA/projects/ThiEducation/docs/user-feedback/user-01.pdf) (4 trang • 7 điểm *Role học sinh* + 2 điểm *Role GV*)
- **Trạng thái:** `APPROVED BY SẾP BẢO`
- **Ngày phát hành:** `01/12/2026`
- **Phân hệ tác động:** `shared/utils/scheduleUtils`, `courses`, `schedules`, `attendance`, `dashboard`, `lesson-reader`, `classroom`, `curriculum`.

---

## I. ĐẶC TẢ CHI TIẾT 9 ĐIỂM NGHIỆP VỤ TRONG `user-01.pdf`

### Nhóm A — Role Học Sinh (`student` — 7 Điểm, Trang 1–3)
1. **Điểm 1 (Bảo mật Học phí & SĐT Phụ huynh trên Danh sách Lớp):**
   - Trong `ClassRosterDrawer` (`/courses-classes`), ẩn 100% cột `Tuition Status` và cột `Parent Contact` (tên & SĐT phụ huynh) ở cả danh sách học viên chính thức lẫn danh sách học thử đối với `student`.
2. **Điểm 2 (Ẩn nút `Student Management` tránh lỗi `403` & tinh gọn giao diện Học sinh):**
   - Trên `/courses-classes`, ẩn hoàn toàn nút `[Student Management]`, ẩn 4 thẻ KPI toàn trường và ẩn Tab `Curriculum Levels` đối với `student`.
3. **Điểm 3 (Đồng bộ 100% Tiếng Anh khi bật chế độ `EN`):**
   - Dịch 100% các chuỗi tiếng Việt còn sót khi `isEnglish === true`:
     - Ghi chú lịch sử thời khóa biểu: `Lịch học khởi tạo từ ngày khai giảng lớp` $\rightarrow$ `Initial timetable from class start date`; `Điều chỉnh thời khóa biểu áp dụng từ ngày DD/MM/YYYY` $\rightarrow$ `Timetable updated effective from DD/MM/YYYY`.
     - Ngày nghỉ lễ cấu hình (`HOLIDAY_PRESETS`): `Tết Dương Lịch (01/01)` $\rightarrow$ `New Year's Day (Jan 1)`; `Nghỉ Tết Nguyên Đán (7 - 9 ngày)` $\rightarrow$ `Lunar New Year Holiday (Tet)`...
     - Trạng thái vận hành lớp (`operationStatus`): `Đang học ổn định` $\rightarrow$ `Active & Ongoing`; `Chuẩn bị khai giảng` $\rightarrow$ `Upcoming Start`; `Cần trợ giảng hỗ trợ` $\rightarrow$ `TA Support Needed`; `Tuần ôn tập & Thi thử` $\rightarrow$ `Review & Mock Exam Week`.
4. **Điểm 4 (Chuẩn hóa giờ 12h kiểu Mỹ `7:00 - 9:10pm` trên Lịch Tuần `/zoom-schedules`):**
   - Trên `ScheduleWeeklyCalendar` và `ScheduleTable`, chuyển hiển thị giờ học từ hệ 24h (`19:00 - 21:10`) sang chuẩn 12h Mỹ (`7:00 - 9:10pm`; nếu khác buổi sáng/chiều hiển thị `10:30am - 12:00pm`), đồng bộ tuyệt đối với tên lớp.
5. **Điểm 5 (Chống rớt dòng lẻ chữ `"pm"` trên Thẻ Lớp tại `/attendance`):**
   - View Học sinh dùng Banner rộng 100% (`StudentAttendancePersonalView`).
   - View Giáo viên / Giáo vụ (`ActiveClassCards`): Mở rộng lưới thẻ trên màn hình trung bình (`Col xs={24} md={12} xl={8}`) và bọc `whiteSpace: 'nowrap'` quanh cụm giờ cuối tên lớp (`7:00-9:10 pm`) để chữ `pm` tuyệt đối không bao giờ rớt lẻ xuống dòng dưới.
6. **Điểm 6 (Chuẩn hóa giờ Mỹ `7:00 - 9:10pm` tại dòng `Schedule` trang `/attendance`):**
   - Trong `ActiveClassCards`, dòng `Schedule:` hiển thị qua `formatScheduleForViewer` chuẩn giờ Mỹ (`Mon, Wed, Fri (7:00 - 9:10pm)`), đồng thời dòng `Operating Status:` hiển thị đúng ngôn ngữ đang chọn.
7. **Điểm 7 (Chuẩn hóa giờ Mỹ `7:00 - 9:10pm` trên `Dashboard Overview` `/dashboard`):**
   - Chuẩn hóa tại cả 2 khung khoanh đỏ trên `StudentPortalPanel` (`Upcoming Session` banner & danh sách `Enrolled Classes & Lesson Preparation`), đồng bộ xuyên suốt sang `LessonOverviewCompactCard`, `TeacherWorkspacePanel`, `ClassLiveCard`, `ClassManagementTab`, `ClassRosterDrawer` và `ClassroomInfo`.

### Nhóm B — Role Giáo Viên (`teacher` — 2 Điểm, Trang 4)
8. **Điểm 2 — Role GV (Bảo mật SĐT Phụ huynh & Trạng thái Học phí đối với Giáo viên bản xứ):**
   - Trong `ClassRosterDrawer`, ẩn 100% cột `Tuition Status` và cột `Parent Contact` đối với `teacher`.
9. **Điểm 3 — Role GV (Cô lập Tab `Curriculum Levels` chỉ hiện đúng Level Giáo viên đang dạy):**
   - Khi đăng nhập bằng `teacher` tại `/courses-classes?tab=curriculum` (hoặc `/curriculum-levels`):
     - Tự động đối chiếu danh sách lớp giáo viên đang phụ trách (`teacherId` / `teacherEmail`) và khóa học liên kết (`courseLevel` / `course.level`) sang mã cấp độ chuẩn (`WONDERS-GK`, `WONDERS-G1`..`WONDERS-G6`, `IELTS`...).
     - Ẩn toàn bộ các level khác; số đếm trên nhãn Tab phản ánh đúng số level giáo viên đang dạy (VD: `GV952` Teacher Maj dạy các lớp G5 $\rightarrow$ hiển thị `Curriculum Levels (1)` với duy nhất `WONDERS-G5`).
     - Các vai trò Quản trị (`admin`, `director`, `academic`) giữ nguyên quyền xem và quản lý toàn bộ `8` cấp độ.

---

## II. MA TRẬN KIỂM THỬ THỰC TẾ 5 TRỤC (5-AXIS REAL TEST MATRIX)

| Mã TC | Trục Kiểm Thử | Kịch Bản & Assert Tự Động | Kỳ Vọng |
| :--- | :--- | :--- | :---: |
| **U01-TC01** | Trục 1 — Parser & Time Engine | Kiểm thử `formatTimeRange12h` & `parseScheduleToStructured` với `19:00 - 21:10`, `19:20 - 21:20`, `10:30 - 12:00`, `00:01 - 23:59` và kiểm tra ngược bộ đếm mở phòng `10m`/`15m` | `7:00 - 9:10pm`, `7:20 - 9:20pm`, `10:30am - 12:00pm`, không lệch 1 giây timer |
| **U01-TC02** | Trục 2 — Ngôn Ngữ Thuần Anh (`EN`) | Đăng nhập `student` (`HV196`) bật `EN`, mở `/courses-classes`, `ClassRosterDrawer`, `/zoom-schedules`, `/attendance`, `/dashboard` | `0` chuỗi tiếng Việt rò rỉ (`Lịch học khởi tạo`, `Tết`, `Đang học ổn định`, `Chuẩn bị khai giảng`) |
| **U01-TC03** | Trục 3 — Phân Quyền 6 Roles RBAC | Kiểm tra `student` & `teacher` không thấy `Tuition Status` / `Parent Contact`; `student` không thấy nút `Student Management`; `teacher` (`GV952`) chỉ thấy `WONDERS-G5` (`1` level) trong khi `ACA404` thấy đủ `8` levels | Cô lập 100% đúng vai trò |
| **U01-TC04** | Trục 4 — Responsive & Chống Rớt Chữ | Đo `scrollWidth <= innerWidth` trên Desktop `1366×840` & Mobile `390×844`; kiểm tra bounding box chữ `pm` cùng dòng với giờ học trên `ActiveClassCards` | `Zero Overflow-X`, không rớt lẻ chữ `pm` |
| **U01-TC05** | Trục 5 — Bảo Toàn Dữ Liệu & Zero Residue | Kiểm thử không ghi rác vào Firestore, khôi phục sạch trạng thái sau khi chạy toàn bộ suite | `remainingTestDocs === 0` |
